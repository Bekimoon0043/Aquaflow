// AquaFlow Render engine: one show frame = the average of many jittered sub-frames in linear,
// floating-point light, then glare and film. Pure function of (scene, show time): no state is
// carried from frame to frame, so any frame can be rendered alone.
import * as THREE from "three";
import { WATER_VERT, WATER_FRAG, CHUNK, CHUNK_TEX_W, OUTLET_TEXELS } from "./waterShader.js";
import * as S from "./siteShaders.js";
import { createWavePatch } from "./waves.js";
import { buildFlowMap, flowBounds } from "@af/engineering/waterFlow.js";
import { riverMeshes, RIVER_VERT, RIVER_FRAG } from "../riverMesh.js";
import { patchesOf, cullFor } from "../cull.js";   // large planted sites: only what the camera sees
import { waterOptics, WATER_COLOURS } from "@af/engineering/waterLooks.js";
import { mediaLayout, mediaKey, slotRect, drawTestGrid, isVideo, MEDIA_ATLAS } from "../media.js";
import { screenGeometry, contentAt, contentTransform, mediaTimeAt } from "@af/engineering/mediaSurfaces.js";
import { ledNumbers, ledPatches, patchLights, patchColor, contentKey, patternSize, drawPattern, linearPixels, linearHex, panelWidthOf, shoulderOf, FACE_ALBEDO, SAMPLE_W, SAMPLE_H } from "../screens.js";
import { createFacade } from "../facade.js";   // LED facades: pixels on the buildings (engineering.led_facades)
import { profileAtlas, planShadowTiles, shadowMatrix, texelTangent, tileKey, SHADOW_ATLAS, SHADOW_INFO_TEXELS, MAX_PROFILES } from "./lightMaps.js";
import { dofSub, lensPoint, lensRadius, shearForLens, viewForLens, eyeForLens, shutterShare, fillShare, fillMax, LENS_FILL_FRAG } from "./lens.js";

// ssr: steps a mirror reflection's ray takes through the picture (REFL_FRAG).
// shadow: the screen-space shadow march of lamps and old spots. smTile: texels a side of a design light's shadow-map tile
// (0 = no shadow maps; 512 halves to 256 when more than 16 lights want one), smPcf: 2×2 filtered taps on surfaces.
export const QUALITY = {
  live:  { sub: 1,  stem: 90000,  drops: 30000,  mist: 5000,  mirror: 0.4, shadow: false, ao: false, smTile: 0,   smPcf: false, ssr: 14 },
  draft: { sub: 4, share: 2,  stem: 160000, drops: 50000,  mist: 9000,  mirror: 0.5, shadow: false, ao: true, smTile: 256, smPcf: false, ssr: 22 },
  good:  { sub: 10, share: 5, stem: 190000, drops: 70000,  mist: 11000,  mirror: 0.6, shadow: true,  ao: true, smTile: 512, smPcf: true, ssr: 30 },
  final: { sub: 24, share: 4, stem: 220000, drops: 90000,  mist: 13000,  mirror: 0.75, shadow: true, ao: true, smTile: 512, smPcf: true, ssr: 36 },
};
export const LOOK = { jetLook: "natural", jetWidth: 1, exposure: 1, bloom: 0.075, wide: 0.03, air: 0.0035, mist: 1, reflect: 1, chop: 1, grain: 0.012, vignette: 0.35,
  site: [0.16, 0.15, 0.138], skyTop: [0.0012, 0.0016, 0.0024], skyLow: [0.0038, 0.0042, 0.0052], ground: [0.006, 0.005, 0.004],
  stars: 0.10, wind: [0.55, 0, 0.2], water: [0.030, 0.085, 0.095], floor: [0.10, 0.12, 0.12], depth: 0.6, absorb: [0.42, 0.13, 0.10], scatter: [0.018, 0.036, 0.032], caustics: 1, shutter: 1 / 48, waterGain: 1, lampGain: 1, wet: 0,   // wet: 0..1, ground after rain (glossy, with puddles)
  sky: "night", sunAz: null, sunEl: null, clouds: null, haze: null };   // sky: "night" | "overcast" | "sunny" | "golden" (SKIES); null: the preset's

/**
 * Daylight presets (look.sky). Each gives the sun's place (sunAz: degrees from north, -z, toward east, +x; sunEl: degrees
 * above the horizon), the clouds (0 clear .. 0.65 broken cumulus .. 1 a closed grey deck), the haze (0..1) the exposure, and how bright the show's own lights are against the day (lampGain).
 * The sun's and the sky's colours follow from those (daylight()).
 */
export const SKIES = {
  overcast: { sunAz: 160, sunEl: 40, clouds: 1, haze: 0.35, exposure: 1.1, lampGain: 0.3 },
  sunny: { sunAz: 125, sunEl: 48, clouds: 0.35, haze: 0.15, exposure: 0.9, lampGain: 0.12 },
  golden: { sunAz: 250, sunEl: 9, clouds: 0.3, haze: 0.25, exposure: 1.35, lampGain: 0.4 },
};
const DAY_KEYS = ["site", "skyTop", "skyLow", "ground", "stars", "exposure", "lampGain"];
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix3 = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
/** Unit vector toward the sun: az degrees from north (-z) toward east (+x), el degrees above the horizon. */
export function sunDirOf(az, el) { const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; }
/**
 * The light of a day sky (linear, the engine's units: a white wall in full sun ≈ 2.6). sun = the sun's direct light, its
 * colour × strength (reddened by the air it crosses, Kasten–Young air mass; nearly gone under a closed deck); site = the
 * site light the other shaders use (the sun's, under a deck the grey sky's); skyTop / skyLow = zenith and horizon,
 * ground = the bounce from the ground. Pure.
 */
export function daylight({ sunEl = 45, clouds = 0, haze = 0 } = {}) {
  const ed = Math.max(1, Math.min(90, sunEl)), s = Math.sin((ed * Math.PI) / 180), m = 1 / (s + 0.50572 * (ed + 6.07995) ** -1.6364);
  const deck = smooth(0.65, 1, clouds), hz = Math.max(0, Math.min(1, haze)), k = 0.3 + 0.7 * smooth(0, 0.45, s);
  const sun = [0.045, 0.085, 0.2].map((t) => 2.6 * Math.exp(-t * m)), g = 0.35 + 0.85 * smooth(0, 0.7, s);
  const site = mix3(sun, [0.95, 0.97, 1.0].map((x) => x * g), deck);
  const hor = mix3([0.55, 0.7, 0.95], [1.0, 0.62, 0.36], 1 - smooth(0.04, 0.35, s)).map((x) => x * k * (1 + 0.2 * hz));
  const zen = mix3([0.05, 0.16, 0.6], hor, hz * 0.3).map((x) => x * k);
  const oHor = [0.6, 0.62, 0.64].map((x) => x * g), oZen = [0.78, 0.8, 0.83].map((x) => x * g);
  const skyTop = mix3(zen, oZen, deck), skyLow = mix3(hor, oHor, deck), avg = mix3(skyLow, skyTop, 0.4);
  const ground = [0.16, 0.15, 0.12].map((a, i) => a * (sun[i] * (1 - 0.94 * deck) * s + avg[i] * 0.7) * 0.6);
  return { site, sun: sun.map((x) => x * (1 - 0.94 * deck)), skyTop, skyLow, ground };
}
/**
 * The look with its sky preset applied (look.sky; "night" or none: the look itself, unchanged). A preset fills the sun's
 * place, clouds and haze where they are null, and replaces site, skyTop, skyLow, ground, stars, exposure and lampGain only where they
 * still hold the night defaults (LOOK): any value a project or the controls set stays. Pure.
 */
export function skyLook(look) {
  const P = SKIES[look?.sky]; if (!P) return look;
  const L = { ...look }; for (const k of ["sunAz", "sunEl", "clouds", "haze"]) if (!Number.isFinite(L[k])) L[k] = P[k];
  const d = { ...daylight(L), stars: 0, exposure: P.exposure, lampGain: P.lampGain };
  for (const k of DAY_KEYS) if (JSON.stringify(L[k]) === JSON.stringify(LOOK[k])) L[k] = d[k];
  return L;
}

/**
 * The look with its water colour and clarity applied (look.waterColour: a WATER_COLOURS preset, used where absorb / scatter
 * still hold LOOK's; look.clarity: the absorption is divided by it). Neither set: the look itself, unchanged. Pure.
 */
export function waterLook(look) {
  const k = Number(look?.clarity);
  if (!WATER_COLOURS[look?.waterColour] && !(Number.isFinite(k) && k > 0 && k !== 1)) return look;
  return { ...look, ...waterOptics(look, LOOK) };
}

const NIGHT_SKY = { day: 0, sunDir: [0.35, 0.65, 0.67], sunC: [0, 0, 0], clouds: 0, haze: 0 }, SUN_REACH = 130;
const SUN_NEAR = 45;
/** Middle of the near shadow map: 25 m before the camera (nearer when it looks at something nearer), in steps of 8 m so a moving camera draws it seldom. */
export function sunFocus(camera) {
  const p = camera?.position, q = camera?.target; if (!p || !q) return null;
  const g = (v, k, i) => Number(Array.isArray(v) ? v[i] : v[k]), dx = g(q, "x", 0) - g(p, "x", 0), dz = g(q, "z", 2) - g(p, "z", 2), l = Math.hypot(dx, dz) || 1, r = Math.min(25, l);
  const at = [g(p, "x", 0) + (dx / l) * r, g(p, "z", 2) + (dz / l) * r].map((v) => Math.round(v / 8) * 8); return at.every(Number.isFinite) ? at : null;
}
const HIST_W = 256, HIST_RATE = 20, KEEP_S = 11.5;
/** Texels a light takes in the light table (LIGHT_VERT reads them); NO_BEAM: the last two of a light without an elliptical beam. */
export const LIGHT_TEXELS = 6;
const NO_BEAM = [0, 0, 0, 0, 0, 0, 0, 0];
const LAMP_DEPTH = 0.25, SLICE = 49152;   // SLICE: whole chunks
const v2 = (x = 0, y = 0) => new THREE.Vector2(x, y), v3 = (a = [0, 0, 0]) => new THREE.Vector3(...a);
const hex = new THREE.Color(), NO_FLOW = new THREE.Vector4();   // NO_FLOW: a flow map box without size = no flows

export function dataTexture(w, h, fill = 0) {
  const t = new THREE.DataTexture(new Float32Array(w * h * 4).fill(fill), w, h, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}

/**
 * The flow map of the water the designer drew over the site (scene.flows, type "flow"), as two float
 * textures seen from above for the site shader (GEO_FRAG flowAt), or null without flows.
 * box: x0, z0, width, depth of the map in world metres.
 * The map gets 4 cm texels while it stays under FLOW_TEXELS texels, coarser ones on a larger site. A budget of
 * texels, not a longest side: flows that lie far apart along one direction keep fine texels.
 */
const FLOW_TEXELS = 1536 * 1536;
export function flowMapTextures(flows, maxSide = 8192) {
  const list = (flows || []).filter((f) => f && f.amount > 0); if (!list.length) return null;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const f of list) { const b = flowBounds(f, 0.2); x0 = Math.min(x0, b.x0); z0 = Math.min(z0, b.z0); x1 = Math.max(x1, b.x1); z1 = Math.max(z1, b.z1); }
  const cell = Math.max(0.04, Math.sqrt(((x1 - x0) * (z1 - z0)) / FLOW_TEXELS)), long = Math.max(x1 - x0, z1 - z0);
  const map = buildFlowMap(list, { maxSize: Math.min(maxSide, Math.max(1536, Math.ceil(long / cell))) }); if (!map) return null;
  const tex = (data) => { const t = new THREE.DataTexture(data, map.w, map.h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.needsUpdate = true; return t; };
  // White water and wave fronts of each flow (0..2), 8 bit.
  const kd = new Uint8Array(map.w * map.h * 4); for (let i = 0; i < map.w * map.h; i++) { kd[i * 4] = Math.round(Math.min(2, map.c[i * 4]) * 127.5); kd[i * 4 + 1] = Math.round(Math.min(2, map.c[i * 4 + 1]) * 127.5); }
  const k = new THREE.DataTexture(kd, map.w, map.h, THREE.RGBAFormat, THREE.UnsignedByteType); k.minFilter = k.magFilter = THREE.NearestFilter; k.wrapS = k.wrapT = THREE.ClampToEdgeWrapping; k.generateMipmaps = false; k.needsUpdate = true;
  return { a: tex(map.a), b: tex(map.b), k, box: new THREE.Vector4(map.box.x0, map.box.z0, map.box.x1 - map.box.x0, map.box.z1 - map.box.z0), cell: map.cell };
}

/** Tileable value noise (6 octaves), 256². */
function noiseTexture() {
  const n = 256, out = new Uint8Array(n * n * 4); let s = 7;
  const R = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const acc = new Float32Array(n * n); let amp = 1, tot = 0;
  for (let o = 0, c = 4; o < 6; o++, c *= 2) {
    const g = Float32Array.from({ length: c * c }, R);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const fx = (x / n) * c, fy = (y / n) * c, ix = Math.floor(fx), iy = Math.floor(fy); let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const at = (i, j) => g[((iy + j) % c) * c + ((ix + i) % c)];
      acc[y * n + x] += amp * ((at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v);
    }
    tot += amp; amp *= 0.55;
  }
  let lo = 9, hi = 0; for (const a of acc) { lo = Math.min(lo, a); hi = Math.max(hi, a); }
  for (let i = 0; i < n * n; i++) { out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = ((acc[i] - lo) / (hi - lo)) * 255; out[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(out, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/**
 * What the site shaders need of a model's material (a three.js material as GLTFLoader gives it). Pure.
 *   blend    see-through (glTF BLEND, or transmission)
 *   glass    a smooth pane: transmission, a glass name on a see-through material, or a smooth see-through material without
 *            a picture. Drawn by the glass pass: what is behind is multiplied by mix(white, colour, opacity), its mirror
 *            image is added. For a transmission material the opacity is the transmission and the colour its tint.
 *   opacity  of a see-through surface that is not glass: the share of the pixels of each sub-frame it is drawn in
 *   metal    0..1; rough: 0.03..1;  cut: alpha below which a cut-out (glTF MASK, leaves) is a hole
 *   cast     it casts shadows (glass and thin veils do not); shadowCut: the hole threshold of its shadow
 */
export function surfaceOf(m = {}) {
  const c01 = (v, d) => Math.max(0, Math.min(1, Number.isFinite(Number(v)) && v !== null && v !== undefined ? Number(v) : d));
  const tr = c01(m.transmission, 0), op = c01(m.opacity, 1), rough = Math.max(0.03, c01(m.roughness, 0.8)), named = /glass|glazing/i.test(m.name || "");
  const blend = tr > 0.01 || (!!m.transparent && !(m.alphaTest > 0));
  const glass = blend && (tr > 0.01 || named || (rough < 0.3 && !m.map));
  const opacity = tr > 0.01 ? tr : op, veil = blend && !m.map && opacity < 0.7;
  return { blend, glass, opacity, metal: glass ? 0 : c01(m.metalness, 0), rough, cut: blend ? 0 : m.alphaTest || 0.02, cast: !(glass || veil || named), shadowCut: blend ? 0.4 : m.alphaTest || 0.02 };
}

/**
 * A wave pool's swell on its surface (POOL_FRAG): basin.use "wave" (or "wave" in its name), basin.waves { heightM,
 * periodS, dir (plan degrees the waves travel, from +x toward +z) }. Each vertex gets the direction, height and
 * wavelength, the period, and how far it is from the machine (0) to the beach (1). Other pools stay still.
 */
export function swellOf(g, b) {
  if (!(b.use === "wave" || (!b.use && /wave/i.test(b.name || "")))) return false;
  const W = b.waves || {}, H = Number(W.heightM) > 0 ? Number(W.heightM) : 1, T = Number(W.periodS) > 0 ? Number(W.periodS) : 4, a = ((Number(W.dir) || 90) * Math.PI) / 180, dx = Math.cos(a), dz = Math.sin(a);
  const deep = Number(b.params?.deep) > 0 ? Number(b.params.deep) : 1.8, L0 = (9.81 * T * T) / (2 * Math.PI); let L = L0; for (let i = 0; i < 40; i++) L = L0 * Math.tanh((2 * Math.PI * deep) / L);
  const P = g.attributes.position, n = P.count; let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const s = P.getX(i) * dx + P.getZ(i) * dz; lo = Math.min(lo, s); hi = Math.max(hi, s); }
  const A = new Float32Array(n * 4), B = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { A.set([dx, dz, H, L], i * 4); B.set([T, ((P.getX(i) * dx + P.getZ(i) * dz) - lo) / Math.max(1e-6, hi - lo)], i * 2); }
  g.setAttribute("aSwell", new THREE.BufferAttribute(A, 4)); g.setAttribute("aSwellB", new THREE.BufferAttribute(B, 2));
  return true;
}

export class RenderEngine {
  constructor({ canvas, onLog = () => {} } = {}) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    const gl = r.getContext();
    for (const e of ["EXT_color_buffer_float", "OES_texture_float_linear", "EXT_float_blend"]) if (!gl.getExtension(e)) throw new Error(`This graphics card or driver has no ${e}; AquaFlow Render needs it.`);
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false;
    this.aniso = Math.min(8, r.capabilities.getMaxAnisotropy() || 1);
    this.onLog = onLog; this.look = structuredClone(LOOK); this.cam = new THREE.Camera(); this.noise = noiseTexture();
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); this.black.needsUpdate = true;
    this.waveA = createWavePatch({ size: 17, wind: 3.2, rms: 0.085, seed: 3 }); this.waveB = createWavePatch({ size: 3.1, wind: 2.2, rms: 0.115, seed: 8 });
    const wt = (w) => { const t = new THREE.DataTexture(w.data, w.n, w.n, THREE.RGBAFormat, THREE.FloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; return t; };
    this.tWaveA = wt(this.waveA); this.tWaveB = wt(this.waveB);
    this.models = new THREE.Group(); this.geoScene = new THREE.Scene(); this.geoScene.add(this.models); this.poolScene = new THREE.Scene(); this.riverScene = new THREE.Scene(); this.rivers = []; this.screenScene = new THREE.Scene(); this.sheetScene = new THREE.Scene(); this.sheets = []; this.mirrorH = 0; this.clipY = -1;
    this._buildPasses(); this._size = "";
  }

  _mat(vertexShader, fragmentShader, uniforms, o = {}) {
    return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...o });
  }
  _full(fragment, uniforms, o) { const m = this._mat(S.FULL_VERT, fragment, uniforms, o), s = new THREE.Scene(), q = new THREE.Mesh(this._tri || (this._tri = tri()), m); q.frustumCulled = false; s.add(q); s.u = m.uniforms; return s; }
  _inst(vert, frag, uniforms, o) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
    const m = this._mat(vert, frag, uniforms, o), s = new THREE.Scene(), q = new THREE.Mesh(g, m); q.frustumCulled = false; s.add(q); s.u = m.uniforms; s.g = g; return s;
  }
  _buildPasses() {
    const add = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation };
    const over = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    const M = () => new THREE.Matrix4(), no = this.noise;
    this.base = this._full(S.BASE_FRAG, { tPos: null, tNor: null, tAlb: null, tEmi: null, tNoise: no, uVP: M(), uInvVP: M(), uCam: v3(), uSite: v3(), uSiteDir: v3([0.35, 0.65, 0.67]).normalize(), uGround: v3(), uSkyTop: v3(), uSkyLow: v3(), uStars: 0, uTime: 0, uSeed: 0, uAO: 1, uEmisGain: 1, uRes: v2() });
    this.lightPass = this._inst(S.LIGHT_VERT, S.LIGHT_FRAG, { tLights: null, tPos: null, tNor: null, tAlb: null, tEmi: null, tProf: null, tSmap: null, tSmInfo: null, uVP: M(), uInvVP: M(), uCam: v3(), uRight: v3(), uUp: v3(), uMirror: 0, uMH: 0, uRes: v2(), uAir: 0, uSeed: 0, uShadow: 1, uStride: 1, uPhase: 0, uProfH: 1, uSmN: 1, uSmTile: 1, uSmPcf: 0, tMedia: this.black, uMediaN: 1 }, add);
    // Design-light shadow maps: casters drawn with SHADOW_VERT/FRAG into one float atlas, a tile a light (see _shadowMaps).
    this.smVP = M(); this.smLP = v3(); this.smSkip = new THREE.MeshBasicMaterial({ visible: false }); this.smDrawn = new Map(); this.smAim = new Map(); this.smLast = new Map(); this.smPlan = null; this.smInfo = dataTexture(SHADOW_INFO_TEXELS, 64);
    this.noProf = halfTexture(new Uint16Array(1), 1, 1); this.noSmap = dataTexture(1, 1, 1e9);
    this.glowPass = this._inst(S.GLOW_VERT, S.GLOW_FRAG, { tLamp: null, uBox: new THREE.Vector4() }, add);
    this.colVP = M(); this.water = this._inst(WATER_VERT, WATER_FRAG, { tCol: this.black, tCol2: this.black, uColVP: this.colVP, uColOn: 0, tSunMap: no, uSunVP: M(), uSunL: v3(), uSunLP: v3(), uSunOn: 0, uSunTexel: 0.05, uSunSeed: 0, uSunC: v3(), tChunk: null, tOutlet: null, tHist: null, tLamp: null, tPos: null, tNoise: no, uVP: M(), uCam: v3(), uRes: v2(), uTime: 0, uShutter: 0.02, uHistRate: HIST_RATE, uHistW: HIST_W, uMirror: 0, uMH: 0, uSub: 0, uSubN: 1, uMistGain: 1, uSmooth: 0, uFat: 1, uWorkLight: 0.25, uWind: v3(), uAmbient: v3(), uBase: 0, uLens: new THREE.Vector4() }, over);
    this.lens = this._inst(LENS_VERT, LENS_FRAG, { tLamp: null, tPos: null, tWaveB: this.tWaveB, uVP: M(), uRes: v2(), uSeed: 0, uGain: 1 }, add);
    this.poolMat = this._mat(S.POOL_VERT, S.POOL_FRAG, { tMir: null, tMirPos: null, tWaveA: this.tWaveA, tWaveB: this.tWaveB, tGlow: null, tChurn: null, tNoise: no, tScene: null, tPos: null, tContact: null, uCBox: new THREE.Vector4(), uAbsorb: v3(), uScat: v3(), uCaustic: 1, uVP: M(), uVPM: M(), uCam: v3(), uWater: v3(), uFloor: v3(), uBox: new THREE.Vector4(), uPatch: v2(this.waveA.size, this.waveB.size), uMH: 0, uSiteK: v3(), uTime: 0, uSeed: 0, uReflect: 1, uChop: 1, uDepth: 0.6, uSkyTop: v3(), uSkyLow: v3(), uStars: 0 }, { ...over, depthTest: true, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    this.refl = this._full(S.REFL_FRAG, { tPos: null, tNor: null, tAlb: null, tEmi: null, tScene: null, tMir: null, tMirPos: null, tNoise: no, uVP: M(), uVPM: M(), uCam: v3(), uSite: v3(), uGround: v3(), uRes: v2(), uSkyTop: v3(), uSkyLow: v3(), uStars: 0, uTime: 0, uSeed: 0, uMH: 0, uMirror: 0, uPlanar: 0, uReflect: 1, uSteps: 0 }, add);
    this.copy = this._full(S.COPY_FRAG, { tSrc: null, uK: 1 }, add);
    // Daylight: distant air over the finished view (dst × transmittance + haze), and the sun's shadow map (_sunMap).
    this.hazePass = this._full(S.HAZE_FRAG, { tPos: null, tNoise: no, uCam: v3(), uTime: 0, uHaze: 0, uMirror: 0, uMH: 0 }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor });
    this.sunVP = M(); this.sunLP = v3(); this.sunKey = null;
    this.down = this._full(S.DOWN_FRAG, { tSrc: null, uPx: v2() });
    this.up = this._full(S.UP_FRAG, { tSrc: null, uPx: v2(), uK: 1 }, add);
    this.film = this._full(S.FILM_FRAG, { tSrc: null, tBloom: null, tWide: null, tLogo: this.black, tFix: this.black, uExp: 1, uBloom: 0, uWide: 0, uGrain: 0, uVig: 0, uFrame: 0, uLogo: 0, uRes: v2(), uLogoBox: new THREE.Vector4() });
    this.tHist = dataTexture(HIST_W, 1); this.glowRT = rt2(768, 768); this.lights = dataTexture(LIGHT_TEXELS, 1); this.histK = new Int32Array(HIST_W).fill(-1);
  }

  _resize(w, h, ms) {
    const key = `${w}x${h}x${ms}`; if (key === this._size) return; this._size = key;
    for (const t of this._rts || []) t.dispose();
    const g = (W, H) => { const d = new THREE.DepthTexture(W, H, THREE.UnsignedIntType), geo = new THREE.WebGLRenderTarget(W, H, { count: 4, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: d }); geo.textures[0].type = THREE.FloatType; const hdr = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthTexture: d }); return { geo, hdr, W, H, air: rt(Math.ceil(W / 4), Math.ceil(H / 4)) }; };
    this.main = g(w, h); this.mir = g(Math.max(64, Math.round(w * ms)), Math.max(64, Math.round(h * ms)));
    this.accum = rt(w, h, THREE.FloatType); this.mips = []; for (let i = 1; i <= 7; i++) this.mips.push(rt(Math.max(2, w >> i), Math.max(2, h >> i)));
    this.ups = this.mips.map((m) => rt(m.width, m.height)); this.sceneCopy = rt(w, h); this.prev = rt(w, h); this.ledFix = rt(w, h);
    this._rts = [this.ledFix, this.sceneCopy, this.prev, this.main.geo, this.main.hdr, this.mir.geo, this.mir.hdr, this.main.air, this.mir.air, this.accum, ...this.mips, ...this.ups];
  }

  /** scene: see project.js buildRenderScene(). */
  setScene(sc) {
    this.sunKey = null;   // the sun's shadow map is drawn again for the new site
    this._contact(sc);
    this.sc = sc; this.histK.fill(-1);
    this.tHist.dispose(); this.tHist = dataTexture(HIST_W, Math.max(1, sc.rows.length));
    this.tLamp?.dispose(); // Rows: the lamps, the stirred places, then one row per lamp cluster (the light its jet sees; never drawn itself).
    { let row = sc.lamps.length + (sc.stirs || []).length; for (const j of sc.jets) if (j.cluster) j.lampRow = row++; this.tLamp = dataTexture(3, Math.max(1, row)); }
    // Measured lights: one block of rows a distinct profile (photometry.profileOf), sampled by LIGHT_FRAG beamOf() type 3.
    if (this.tProf !== this.noProf) this.tProf?.dispose(); const pa = profileAtlas(sc.spots, MAX_PROFILES); this.profSlots = pa.slots; this.tProf = pa.slots.size ? halfTexture(pa.data, pa.width, pa.height) : this.noProf; this.profH = pa.height;
    this.smPlan = null; this.smDrawn.clear(); this.smAim.clear(); this.smLast.clear();
    // Projector pictures: one tile each of the media atlas (media.js mediaLayout), drawn by _projections().
    this.media = mediaLayout(sc.spots); this.media.list.forEach((m) => { m.drawn = null; });
    // LED screens light the scene from patches of their face (screens.js ledPatches), a light each.
    const ledPatchList = (sc.leds || []).map((s) => ledPatches(s)), ledN = ledPatchList.reduce((a, l) => a + l.length, 0);
    this.lights.dispose(); this.maxLights = Math.max(8, sc.lamps.length + sc.jets.length + sc.spots.length + sc.streetLamps.length + sc.flames.length + (sc.glows || []).length + ledN); this.lights = dataTexture(LIGHT_TEXELS, this.maxLights);
    // LED facades (facade.js): their pixels are drawn in _view, their light is patches of pixels, a light each.
    this.facade?.dispose(); this.facade = createFacade(sc); if (this.facade) { this.lights.dispose(); this.maxLights += this.facade.maxLights; this.lights = dataTexture(LIGHT_TEXELS, this.maxLights); }
    // Water drawn over the site: every site material reads the flow map and wets what lies under a flow.
    this.flowMap?.a.dispose(); this.flowMap?.b.dispose(); this.flowMap?.k.dispose(); this.flowMap = flowMapTextures(sc.flows, Math.min(8192, this.renderer.capabilities.maxTextureSize));
    this.models.clear(); if (sc.models) this.models.add(sc.models);
    this._rivers(sc.models);   // water meshes a model carries (riverMesh.js): taken out of the site before it gets its materials
    this.models.traverse((o) => { if (o.isMesh) this._siteMaterial(o); });
    this._patches();
    for (const o of [...(this.env || [])]) this.geoScene.remove(o); this.env = [];
    for (const m of sc.envMeshes || []) { this._siteMaterial(m); this.geoScene.add(m); this.env.push(m); }
    for (const e of this.ledList || []) { e.tex?.dispose(); e.mat.dispose(); e.fix.dispose(); e.face.geometry.dispose(); e.body.geometry.dispose(); }
    this.nGlass = this._glassScene();
    this.ledFixScene = new THREE.Scene(); this.ledList = (sc.leds || []).map((s, i) => this._led(s, ledPatchList[i]));
    // Every pool at its own water level, every river as its sloping ribbon; reflections are about the main pool.
    this.poolScene.clear(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, big = -1, lo = 1e9; this.mirrorH = 0;
    const surface = (g, outline) => {
      const n0 = g.attributes.position.count;   // still water unless it is a wave pool (swellOf)
      if (!g.attributes.aSwell) g.setAttribute("aSwell", new THREE.BufferAttribute(new Float32Array(n0 * 4), 4));
      if (!g.attributes.aSwellB) g.setAttribute("aSwellB", new THREE.BufferAttribute(new Float32Array(n0 * 2).fill(1), 2));
      const a = new THREE.Mesh(g, this.poolMat); a.frustumCulled = false; this.poolScene.add(a);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0 })); m.userData.kind = 9; this._siteMaterial(m); this.geoScene.add(m); this.env.push(m);
      for (const p of outline) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    };
    for (const b of sc.basins) {
      const sh = new THREE.Shape(b.outer.map((p) => v2(p.x, -p.z))); for (const h of b.holes || []) sh.holes.push(new THREE.Path(h.map((p) => v2(p.x, -p.z))));
      const lv = b.level || 0, g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.translate(0, lv, 0);
      const n = g.attributes.position.count; g.setAttribute("aFlow", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("aFoam", new THREE.BufferAttribute(new Float32Array(n), 1));
      g.setAttribute("aLook", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));   // a pool: the river look settings at 1 (POOL_VERT)
      swellOf(g, b);
      const area = Math.abs(THREE.ShapeUtils.area(sh.getPoints())); if (area > big) { big = area; this.mirrorH = lv; } lo = Math.min(lo, lv);
      surface(g, b.outer);
    }
    for (const r of sc.rivers || []) { surface(r.geometry, r.outline); const ys = r.geometry.attributes.position.array; for (let i = 1; i < ys.length; i += 3) lo = Math.min(lo, ys[i]); }
    this.clipY = (lo < 1e9 ? lo : 0) - 0.05; this.levelMirror = this._polishedGround();
    // No water at all (a blank site without a pool or a river): an empty box (width 0), which _sunMap and the glow pass read as "no water".
    this.box = x1 >= x0 ? new THREE.Vector4(x0 - 1, z0 - 1, x1 - x0 + 2, z1 - z0 + 2) : new THREE.Vector4(0, 0, 0, 0);
    // light under the water: about 4.5 cm a texel, however large the site
    const gn = Math.min(2048, Math.max(768, Math.ceil(Math.max(this.box.z, this.box.w) / 0.045))); if (this.glowRT.width !== gn) { this.glowRT.dispose(); this.glowRT = rt2(gn, gn); }
    this.screenScene.clear(); this.screens = [];
    for (const s of sc.screens || []) {
      const g = new THREE.PlaneGeometry(s.width, s.height); g.translate(0, s.height / 2, 0);
      const m = new THREE.Mesh(g, this._mat(S.SCREEN_VERT, S.SCREEN_FRAG, { tPic: s.texture || this.black, tNoise: this.noise, tPos: null, uVP: new THREE.Matrix4(), uMirror: 0, uMH: 0, uTime: 0, uLevel: 0, uGain: s.gain ?? 2.3, uAspect: s.width / s.height, uTint: v3() }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
      m.position.set(s.x, s.y ?? 0.02, s.z); m.rotation.y = s.rotation || 0; m.frustumCulled = false; this.screenScene.add(m); this.screens.push({ ...s, mesh: m });
    }
    this.sheetScene.clear(); this.sheets = [];
    for (const sh of sc.sheets || []) { const mesh = this._sheet(sh, sc.lamps); this.sheetScene.add(mesh); this.sheets.push({ ...sh, mesh }); }
    // lamps that each jet's spray catches besides its own: the 4 nearest
    for (const j of sc.jets) j.near = sc.lamps.map((l, i) => [i, Math.hypot(l.x - j.x, l.z - j.z)]).filter(([i, d]) => i !== j.lamp && !j.cluster?.includes(i) && d < 7).sort((a, b) => a[1] - b[1]).slice(0, 4).map(([i]) => i);
  }

  /**
   * Where something solid breaks a water surface: stones in a river, rocks under a fall, the foot of a pier or a bank
   * (CONTACT shaders in siteShaders.js). Seen from above over the water's box: the water level map, then every site face
   * near that level, blurred to a near and a wide halo. POOL_FRAG draws a collar of foam, a bow wave and a wake from it;
   * GEO_FRAG wets the stone at the waterline.
   */
  _contact(sc) {
    for (const k of ["level", "map", "bed"]) this.contact?.[k]?.dispose(); this.contact = null;
    const r = this.renderer, waters = [], clear = [];
    for (const b of sc.basins || []) {
      const sh = new THREE.Shape(b.outer.map((p) => v2(p.x, -p.z))); for (const h of b.holes || []) sh.holes.push(new THREE.Path(h.map((p) => v2(p.x, -p.z))));
      const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.translate(0, b.level || 0, 0); waters.push(g); clear.push(b.clear === true);
    }
    for (const rv of sc.rivers || []) { waters.push(rv.geometry); clear.push(true); }
    if (!waters.length || (!sc.models && !(sc.envMeshes || []).length)) return;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const g of waters) { g.computeBoundingBox(); const bb = g.boundingBox; x0 = Math.min(x0, bb.min.x); x1 = Math.max(x1, bb.max.x); z0 = Math.min(z0, bb.min.z); z1 = Math.max(z1, bb.max.z); }
    const box = new THREE.Vector4(x0 - 1, z0 - 1, x1 - x0 + 2, z1 - z0 + 2), n = Math.min(2048, Math.max(256, Math.ceil(Math.max(box.z, box.w) / 0.045))), texel = Math.max(box.z, box.w) / n;
    const level = rt(n, n, THREE.FloatType); level.texture.minFilter = level.texture.magFilter = THREE.NearestFilter;
    const a = rt(n, n), b = rt(n, n), cam = this.cam;
    // the water surfaces' level (b = 1 for clear water: a river, a natural pool; scene.basins[i].clear)
    const ls = new THREE.Scene(), lm = this._mat(S.LEVEL_VERT, S.LEVEL_FRAG, { uBox: box, uClr: 0 }), lc = this._mat(S.LEVEL_VERT, S.LEVEL_FRAG, { uBox: box, uClr: 1 });
    waters.forEach((g, i) => { const m = new THREE.Mesh(g, clear[i] ? lc : lm); m.frustumCulled = false; ls.add(m); });
    r.setRenderTarget(level); r.setClearColor(0, 0); r.clear(true, false, false); r.render(ls, cam);
    // the site near that level
    const cs = new THREE.Scene(), cm = this._mat(S.CONTACT_VERT, S.CONTACT_FRAG, { uBox: box, uPush: texel * 1.5, tLevel: level.texture });
    const parts = [sc.models, ...(sc.envMeshes || [])].filter(Boolean), home = parts.map((o) => o.parent);
    for (const o of parts) cs.add(o);
    cs.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); } });
    cs.updateMatrixWorld(true); cs.overrideMaterial = cm;
    r.setRenderTarget(a); r.clear(true, false, false); r.render(cs, cam);
    // the bed under the water: the highest face up to 12 m below the level (BED_VERT/FRAG, nearest wins by depth)
    const bed = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    let ym = 0, yn = 0; for (const g of waters) { ym += (g.boundingBox.min.y + g.boundingBox.max.y) / 2; yn++; }
    const bm = this._mat(S.BED_VERT, S.BED_FRAG, { uBox: box, uYM: ym / Math.max(1, yn), tLevel: level.texture }, { depthTest: true, depthWrite: true });
    cs.overrideMaterial = bm; r.setRenderTarget(bed); r.clear(true, true, false); r.render(cs, cam); cs.overrideMaterial = null; bm.dispose();
    parts.forEach((o, i) => { cs.remove(o); if (home[i]) home[i].add(o); });
    // near halo about 0.18 m, wide halo about 0.6 m
    const bl = this.cblur || (this.cblur = this._full(S.CBLUR_FRAG, { tSrc: null, uStep: v2(), uSs: 4, uSl: 13, uFirst: 1 })), u = bl.u;
    u.uSs.value = Math.min(5, Math.max(1, 0.18 / texel)); u.uSl.value = Math.min(40, Math.max(2, 0.6 / texel));
    u.tSrc.value = a.texture; u.uStep.value.set(1, 0); u.uFirst.value = 1; this._draw(bl, b, {});
    u.tSrc.value = b.texture; u.uStep.value.set(0, 1); u.uFirst.value = 0; this._draw(bl, a, {});
    b.dispose(); lm.dispose(); lc.dispose(); cm.dispose(); for (const g of waters) if (!(sc.rivers || []).some((rv) => rv.geometry === g)) g.dispose();
    this.contact = { level, map: a, bed, box };
    r.setRenderTarget(null);
  }

  /** A fall or a wall film: lip points × rows down the drop, shaped in the vertex shader. */
  _sheet(sh, lamps) {
    // A fall is three layers of water (a core and two veils of strands in front of and behind it, drifting apart as they drop),
    // so it has depth; a wall film is one.
    const P = sh.lip, n = P.length, rows = sh.kind === 0 ? 28 : 16, layers = sh.kind === 0 ? 3 : 1, pos = [], N = [], US = [], LA = [], idx = []; let u = 0;
    const us = [0]; for (let i = 1; i < n; i++) us.push(us[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z)); u = us[n - 1];
    for (let L = 0; L < layers; L++) {
      const o = pos.length / 3;
      for (let i = 0; i < n; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = (dz / l) * sh.side, nz = (-dx / l) * sh.side;
        for (let r = 0; r <= rows; r++) { const s = (r / rows) ** 1.25; pos.push(P[i].x, sh.level, P[i].z); N.push(nx, nz); US.push(us[i], s); LA.push(L); }
      }
      for (let i = 0; i < n - 1; i++) for (let r = 0; r < rows; r++) { const a = o + i * (rows + 1) + r, b = a + rows + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aN", new THREE.Float32BufferAttribute(N, 2)); g.setAttribute("aUS", new THREE.Float32BufferAttribute(US, 2)); g.setAttribute("aL", new THREE.Float32BufferAttribute(LA, 1)); g.setIndex(idx);
    // the lamps that light it: nearest to any lip point, under or beside the falling water
    const near = lamps.map((l, i) => [i, Math.min(...P.map((p) => Math.hypot(l.x - p.x, l.z - p.z)))]).filter(([, d]) => d < 9).sort((a, b) => a[1] - b[1]).slice(0, 8).map(([i]) => i);
    const m = new THREE.Mesh(g, this._mat(S.SHEET_VERT, S.SHEET_FRAG, { tPos: null, tNoise: this.noise, tLamp: null, uVP: new THREE.Matrix4(), uCam: v3(), uSite: v3(), uMirror: 0, uMH: 0, uKind: sh.kind, uStyle: sh.style, uDrop: sh.drop, uV0: sh.v, uLevel: 1, uTime: 0, uLen: u, uCols: sh.look?.columns ?? -1, uGlass: sh.look?.glassyLip ?? 1, uVeils: sh.look?.veils ?? 1, uSkyTop: v3(), uSkyLow: v3(), uStars: 0, uLampIdx: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => near[k] ?? -1) }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    m.frustumCulled = false; return m;
  }

  /**
   * An LED screen (screens.js): its face drawn by LED_VERT/LED_FRAG into the G-buffer (a material of its own, kept
   * in the entry, not in geoMats), its back box or rails a site material of the frame colour. Both are site meshes:
   * the cabinet face and the body cast design-light shadows; mesh and bar faces let the light through.
   */
  _led(s, patches) {
    const g = screenGeometry(s), n = ledNumbers(s), sh = shoulderOf(s.maxNits), F = g.face, fg = new THREE.BufferGeometry();
    fg.setAttribute("position", new THREE.Float32BufferAttribute(F.positions, 3)); fg.setAttribute("normal", new THREE.Float32BufferAttribute(F.normals, 3));
    fg.setAttribute("uv", new THREE.Float32BufferAttribute(F.uvs, 2)); fg.setAttribute("uvPanel", new THREE.Float32BufferAttribute(F.uvPanels, 2));
    fg.setAttribute("metres", new THREE.Float32BufferAttribute(F.metres, 2)); fg.setAttribute("panelLength", new THREE.Float32BufferAttribute(F.panelLengths, 1)); fg.setIndex(F.indices);
    const mat = this._mat(S.LED_VERT, S.LED_FRAG, { uVP: new THREE.Matrix4(), uCam: v3(), uMirror: 0, uMH: 0, uSub: 0, uSubN: 1, uMap: this.black, uHasMap: 0, uRepeat: 0, uSpanPanel: 0,
      uLevel: n.level, uGammaAdj: n.gammaAdj, uBlack: n.black, uFill: n.fill, uSeam: n.seam, uOn: 1, uSee: n.see ? 1 : 0, uCabVar: s.led === "cabinet" ? 0.03 : 0.015, uAlbedo: FACE_ALBEDO,
      uColor: v3(), uXu: v3([1, 0, 0]), uXv: v3([0, 1, 0]), uWhite: v3(n.white), uUp: v3(n.up), uFace: v2(...n.face), uCell: v2(...n.cell), uStruct: v2(...n.struct), uCab: v2(...n.cab), uViewM: v2(...n.viewM),
      uShK: sh.knee, uShW: sh.white, uShTop: sh.top, uShA: sh.a, tPos: this.black, uFixK: 1 }, { depthTest: true, depthWrite: true });
    // The same face again, after each sub-frame, into ledFix: what its shoulder takes off (the film adds it; the glare keeps the true light).
    const fix = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.LED_VERT, fragmentShader: S.LED_FRAG, uniforms: mat.uniforms, defines: { FIX: 1 }, depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
    mat.userData.cast = n.see ? null : this._mat(S.SHADOW_VERT, S.SHADOW_FRAG, { uSVP: this.smVP, uLP: this.smLP, uUvM: new THREE.Matrix3(), map: this.black, uHasMap: 0, uCut: 0 }, { depthTest: true, depthWrite: true });
    const face = new THREE.Mesh(fg, mat); face.name = `${s.name} (LED face)`; face.frustumCulled = false; face.userData.afr = true;
    const fm = new THREE.Mesh(fg, fix); fm.frustumCulled = false; this.ledFixScene.add(fm);
    const bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.Float32BufferAttribute(g.body.positions, 3)); bg.setIndex(g.body.indices);
    if (g.body.normals?.length === g.body.positions.length) bg.setAttribute("normal", new THREE.Float32BufferAttribute(g.body.normals, 3)); else bg.computeVertexNormals();
    const bm = new THREE.MeshStandardMaterial({ color: s.frameColor, roughness: 0.55, metalness: 0.35 }); bm.name = "led screen frame";
    const body = new THREE.Mesh(bg, bm); body.name = `${s.name} (frame)`; this._siteMaterial(body);
    for (const m of [face, body]) { this.geoScene.add(m); this.env.push(m); }
    return { s, n, mat, fix, face, body, patches, key: null, stamp: null, lights: [] };
  }

  /** Rivers that come as a mesh in a site model (riverMesh.js): drawn by RIVER_FRAG over the lit site, left out of the site itself. */
  _rivers(root) {
    for (const m of this.rivers) m.mesh.material.dispose(); this.rivers = []; this.riverScene.clear(); root?.updateMatrixWorld(true);
    for (const { mesh: o, look } of riverMeshes(root)) {
      o.visible = false; o.userData.afr = true;
      const mat = this._mat(RIVER_VERT, RIVER_FRAG, { tWaveA: this.tWaveA, tWaveB: this.tWaveB, tNoise: this.noise, tScene: null, tPos: null, uVP: new THREE.Matrix4(), uCam: v3(), uSiteK: v3(), uAbsorb: v3(), uScat: v3(), uPatch: v2(this.waveA.size, this.waveB.size), uTime: 0, uSeed: 0, uReflect: 1, uChop: 1, uCaustic: 1, uRipple: look.ripples, uWhite: 1, uSkyTop: v3(), uSkyLow: v3(), uStars: 0 },
        { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthTest: true, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
      const m = new THREE.Mesh(o.geometry, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); this.riverScene.add(m); this.rivers.push({ mesh: m, from: o });
    }
  }
  /** Instanced plants as patches, and the list of what is tested against each view (cull.js). Glass panes keep their mesh. */
  _patches() {
    const all = [], big = []; this.models.updateMatrixWorld(true); this.models.traverse((o) => { if (o.isMesh && o.visible && !o.isSkinnedMesh) all.push(o); });
    for (const o of all) { const p = o.userData.glass ? [o] : patchesOf(o); if (p[0] !== o) { const at = o.parent; at.remove(o); for (const q of p) at.add(q); } big.push(...p); }
    this.models.updateMatrixWorld(true); for (const o of big) if (o.isInstancedMesh) o.computeBoundingSphere(); else if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); this.cullList = big;
  }
  /** The site as seen through vp: what lies outside is not drawn. eye, pixels: see cullFor. */
  _site(vp, eye = null, pixels = 0) { const undo = cullFor(this.cullList || [], vp, eye, pixels); try { this.renderer.render(this.geoScene, this.cam); } finally { undo(); } }
  _siteMaterial(o) {
    if (o.userData.afr) return; o.userData.afr = true; o.frustumCulled = false; o.castShadow = o.receiveShadow = false;
    // A see-through water film a model carries for the Studio's 3D view (material extras.aquaflowFilm): left out here, this engine draws that water itself (props.waterFlow).
    if ([].concat(o.material).some((m) => m?.userData?.aquaflowFilm)) { o.visible = false; return; }
    const conv = (m) => {
      const kind = o.userData.kind ?? (m.userData?.aquaflowLeaf ? 7 : /grass|lawn/i.test(m.name) ? 2 : /paving|pavement/i.test(m.name) && !m.map ? 1 : /concrete|render|stone|plaster/i.test(m.name) && !m.map ? 3 : 0);
      const b = new THREE.Vector3(m.color?.r ?? 1, m.color?.g ?? 1, m.color?.b ?? 1), e = m.emissive ? v3([m.emissive.r, m.emissive.g, m.emissive.b]).multiplyScalar(m.emissiveIntensity ?? 1) : v3();
      // AquaFlow's loader adds a "night fill" (the model's own map as a faint emission). Here real light does that.
      const fill = (m.emissiveMap && m.emissiveMap === m.map) || (!m.map && !m.emissiveMap && (m.emissiveIntensity ?? 1) < 1 && m.emissive?.equals(m.color)); const uvM = new THREE.Matrix3();
      // The pictures of the material: all read with the placement (offset, repeat, turn) of the first one, and filtered sharply at a slant.
      const su = surfaceOf(m), ao = m.aoMap && !(m.aoMap.channel > 0) ? m.aoMap : null, pics = [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.emissiveMap, ao].filter(Boolean);
      if (pics[0]) { pics[0].updateMatrix(); uvM.copy(pics[0].matrix); } for (const t of pics) if (t.anisotropy < this.aniso) { t.anisotropy = this.aniso; t.needsUpdate = true; }
      const wf0 = o.userData.waterFlow, wf = wf0 && (!wf0.materials || wf0.materials.includes(m.name)) ? wf0 : null;
      // Molten rock: "lake" (a lava lake, sized from the mesh) or "flow" (lava running down a slope).
      const lavaKind = m.userData?.aquaflowLava || (/lava lake/i.test(m.name) ? "lake" : /lava (flow|fissure|stream)/i.test(m.name) ? "flow" : null), lavaC = v3();
      if (lavaKind === "lake") { const bb = new THREE.Box3().setFromObject(o); lavaC.set((bb.min.x + bb.max.x) / 2, (bb.min.z + bb.max.z) / 2, Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2); }
      if (su.glass && !o.isInstancedMesh) {
        // A pane of glass: not in the position buffer; two draws over the lit scene (GLASS_FRAG): multiply, then add.
        const U = { uVP: new THREE.Matrix4(), uVPM: new THREE.Matrix4(), uCam: v3(), uMirror: 0, uMH: 0, uClip: 0, uTime: 0, uSeed: 0, uUvM: uvM, uTint: b, uAl: su.opacity, uRough: su.rough, uHasMap: m.map ? 1 : 0, map: m.map || this.black, tNoise: this.noise, tPos: null, tScene: null, tMir: null, tMirPos: null, uSite: v3(), uGround: v3(), uSkyTop: v3(), uSkyLow: v3(), uStars: 0, uPlanar: 0, uReflect: 1, uSteps: 0 };
        const vc = o.geometry.attributes.color ? { VCOL: 1 } : {}, base = { depthTest: true, depthWrite: false, transparent: true, blending: THREE.CustomBlending, vertexColors: !!o.geometry.attributes.color };
        const mul = this._mat(S.GEO_VERT, S.GLASS_FRAG, U, { ...base, defines: vc, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor });
        const add = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.GEO_VERT, fragmentShader: S.GLASS_FRAG, uniforms: mul.uniforms, side: THREE.DoubleSide, ...base, defines: { ...vc, ADD: 1 }, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
        (this.glassMats || (this.glassMats = new Set())).add(mul); panes.push([mul, add]); return this.smSkip;
      }
      panes.push(null);
      const tri = m.map && Number(m.userData?.aquaflowTri?.tile) > 0 ? m.userData.aquaflowTri : null;   // stone textured in world space (GEO_FRAG TRI)
      const mat = this._mat(S.GEO_VERT, S.GEO_FRAG, { uTri: v2(tri ? Number(tri.tile) : 1, tri ? Math.max(0, Math.min(1, Number(tri.moss) || 0)) : 0), uVP: new THREE.Matrix4(), uCam: v3(), uMirror: 0, uMH: 0, uClip: 0, uWet: 0, uFlowSpeed: wf ? wf.speed : 0, uFlowC: wf?.radial ? v3([wf.radial.x, wf.radial.z, 1]) : v3(), uLava: lavaKind === "lake" ? 1 : lavaKind === "flow" ? 2 : 0, uPool: wf?.pools?.includes(m.name) ? 1 : 0, uLavaC: lavaC, uTime: 0, uUvM: uvM, uColor: b, uEmis: fill ? v3() : e, uRough: su.rough, uMetal: su.metal, uOpacity: su.opacity, uBlend: su.blend ? 1 : 0, uSub: 0, uSubN: 1, uLevel: 0, uRain: 0, uKind: kind, uHasMap: m.map ? 1 : 0, uHasEm: !fill && m.emissiveMap ? 1 : 0, uHasN: m.normalMap ? 1 : 0, uNS: v2(m.normalScale?.x ?? 1, m.normalScale?.y ?? 1), uCut: su.cut, uHasRM: m.roughnessMap ? 1 : 0, uHasMM: m.metalnessMap ? 1 : 0, uHasAO: ao ? 1 : 0, uAoK: m.aoMapIntensity ?? 1, map: m.map || this.black, emap: m.emissiveMap || this.black, nmap: m.normalMap || this.black, rmap: m.roughnessMap || this.black, mmap: m.metalnessMap || this.black, aomap: ao || this.black, tNoise: this.noise, tFlowA: this.flowMap?.a || this.black, tFlowB: this.flowMap?.b || this.black, tFlowK: this.flowMap?.k || this.black, uFlowBox: this.flowMap?.box || NO_FLOW, tCLevel: this.black, tCBed: this.black, uCBox: NO_FLOW }, { depthTest: true, depthWrite: true, defines: { ...(o.geometry.attributes.color ? { VCOL: 1 } : {}), ...(o.geometry.attributes._wet ? { WETV: 1 } : {}), ...(tri ? { TRI: 1 } : {}) }, vertexColors: !!o.geometry.attributes.color });
      (this.geoMats || (this.geoMats = new Set())).add(mat); if (wf) mat.userData.wet = wf; mat.userData.polished = su.rough * (m.roughnessMap ? 0.5 : 1) < 0.45;
      // What casts a design light's shadow: solid surfaces, not water surfaces (kind 9) or glass. Cut-outs (leaves) keep their holes.
      mat.userData.cast = kind === 9 || !su.cast ? null : this._mat(S.SHADOW_VERT, S.SHADOW_FRAG, { uSVP: this.smVP, uLP: this.smLP, uUvM: uvM, map: m.map || this.black, uHasMap: m.map ? 1 : 0, uCut: su.shadowCut }, { depthTest: true, depthWrite: true });
      return mat;
    };
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    if (!o.geometry.attributes.uv) o.geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 2), 2));
    const panes = [], many = Array.isArray(o.material); o.material = many ? o.material.map(conv) : conv(o.material);
    if (panes.some(Boolean)) o.userData.glass = [0, 1].map((k) => { const ms = panes.map((p) => (p ? p[k] : this.smSkip)), g = new THREE.Mesh(o.geometry, many ? ms : ms[0]); g.renderOrder = k; g.frustumCulled = false; g.matrixAutoUpdate = false; return g; });
  }
  /** Is there polished level ground from 0.7 m under to 3 m over the mirror plane (the pool's water level)? It reads the mirrored view for its reflections. */
  _polishedGround() {
    let found = false; const e = new THREE.Vector3();
    this.geoScene.traverse((o) => {
      if (found || !o.isMesh || !o.visible || ![].concat(o.material).some((m) => m?.userData?.polished)) return;
      const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, w = o.matrixWorld, nm = new THREE.Matrix3().getNormalMatrix(w), step = Math.max(1, Math.floor(p.count / 4000));
      for (let i = 0; i < p.count && !found; i += step) { if (Math.abs(e.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().y) < 0.92) continue; const hy = e.fromBufferAttribute(p, i).applyMatrix4(w).y - this.mirrorH; if (hy > -0.7 && hy < 3) found = true; }
    });
    return found;
  }
  /**
   * Site models stand elsewhere (object tracks, model clips at another show time; motion.js): what is drawn from them once
   * a scene is drawn again: the sun's shadow map, the design lights' shadow tiles, the glass panes, and with `contact` the
   * waterline maps.
   */
  modelsMoved({ contact = true } = {}) {
    this.sunKey = null; this.smDrawn.clear(); this.geoScene.updateMatrixWorld(true);
    this.geoScene.traverse((o) => { for (const g of o.userData.glass || []) g.matrix.copy(o.matrixWorld); }); for (const r of this.rivers) r.mesh.matrix.copy(r.from.matrixWorld);
    if (contact && this.sc && this.contact) this._contact(this.sc);
  }
  /** The glass passes' own scene: two stand-ins (multiply, add) for every mesh with panes, where the mesh stands. */
  _glassScene() {
    const sc = this.glassScene || (this.glassScene = new THREE.Scene()); sc.clear(); this.geoScene.updateMatrixWorld(true);
    this.geoScene.traverse((o) => { for (const g of o.userData.glass || []) { g.matrix.copy(o.matrixWorld); g.visible = o.visible; sc.add(g); } });
    return sc.children.length;
  }

  // ── show state at time t ──────────────────────────────────────────────────────────────────
  _history(t) {
    const { rows: jets, source } = this.sc, d = this.tHist.image.data; let dirty = false;
    for (let k = Math.max(0, Math.floor((t - KEEP_S) * HIST_RATE)), e = Math.floor(t * HIST_RATE) + 2; k <= e; k++) {
      const c = k % HIST_W; if (this.histK[c] === k) continue; this.histK[c] = k; dirty = true; const tau = k / HIST_RATE;
      for (let j = 0; j < jets.length; j++) { const J = jets[j], o = (j * HIST_W + c) * 4; d[o] = J.levelOf ? J.levelOf(tau) : source.level(J.id, tau); if (J.swing) { d[o + 1] = source.pan(J.id, tau); d[o + 2] = source.tilt(J.id, tau); d[o + 3] = source.roll ? source.roll(J.id, tau) : 0; } }
    }
    if (dirty) this.tHist.needsUpdate = true;
  }
  /** Highest opening of jet j in the time its water can still be in the air. */
  _recent(j, t, back) { const d = this.tHist.image.data; let m = 0; for (let k = Math.max(0, Math.floor((t - back) * HIST_RATE)), e = Math.floor(t * HIST_RATE) + 1; k <= e; k++) m = Math.max(m, d[(j * HIST_W + (k % HIST_W)) * 4]); return m; }

  _lamps(t) {
    const { lamps, jets, spots, streetLamps, flames, source } = this.sc, L = this.look, d = this.tLamp.image.data, o = this.lights.image.data; let n = 0;
    const jl = (j, t) => (j.levelOf ? j.levelOf(t) : source.level(j.id, t));
    // LIGHT_TEXELS texels a light: pos,range | rgb,type | dir,cosIn | cosOut,len,shadow,size | right,tanA | tanB,soft,-,- (type 2: elliptical beam)
    const put = (x, y, z, range, r, g, b, type, dir, cosIn, cosOut, len, shadow, size, ell = NO_BEAM) => { if (n >= this.maxLights || r + g + b < 1e-4) return; o.set([x, y, z, range, r, g, b, type, dir[0], dir[1], dir[2], cosIn, cosOut, len, shadow, size, ...ell], n++ * LIGHT_TEXELS * 4); };
    const lin = (c) => { hex.set(c || "#fff1dc"); return hex; };
    lamps.forEach((l, i) => {
      const k = (l.steady ? 1 : source.level(l.id, t)) * L.lampGain * (l.gain ?? 1) * (l.cluster ? 1 / Math.sqrt(l.cluster) : 1), H = l.H; lin((!l.steady && source.color(l.id, t)) || l.color); const p = k * (l.jet >= 0 ? 0.85 + 0.02 * Math.min(H, 40) : 0.55);
      const w = l.jet >= 0 ? jl(jets[l.jet], t) : 0; l.now = [hex.r * p, hex.g * p, hex.b * p]; l.water = w;
      d.set([l.x, l.y, l.z, H, ...l.now, 1, k > 0.003 ? (l.jet >= 0 ? 2.2 + 0.35 * Math.min(H, 14) : 0.9) : 0, Math.min(1.5, w * (0.35 + 0.10 * Math.min(12, H))) / (l.cluster || 1), l.jet >= 0 ? 1 : 0.55, landRadius(H * w)], i * 12);
    });
    // A jet with several lamps round its nozzle sees them as one light in their middle, as strong as all together.
    jets.forEach((j) => {
      if (!j.cluster) return; const m = j.cluster.map((r) => lamps[r]), s = (f) => m.reduce((a, l) => a + f(l), 0), c = j.clusterLight || (j.clusterLight = { jet: jets.indexOf(j) });
      Object.assign(c, { x: s((l) => l.x) / m.length, y: s((l) => l.y) / m.length, z: s((l) => l.z) / m.length, now: [0, 1, 2].map((i) => s((l) => l.now[i])) });
      d.set([c.x, c.y, c.z, m[0].H, ...c.now, 1, 0, 0, 0, 0], j.lampRow * 12);
    });
    // A lit jet is itself a lamp: white water scatters its light onto everything round it.
    jets.forEach((j) => {
      const lp = j.clusterLight || lamps[j.lamp]; if (!lp || j.virtual) return; const w = jl(j, t); if (w < 0.02) { if (lp.now[0] + lp.now[1] + lp.now[2] > 0.02 && lp.jet >= 0 && jets[lp.jet] === j) { const e = 0.35; put(lp.x, 0.1, lp.z, 3.5, lp.now[0] * e, lp.now[1] * e, lp.now[2] * e, 0, [0, 1, 0], 0, 0, 0, 0, 0.25); } return; }
      const h = j.H * w, e = (0.55 + 0.42 * Math.min(h, 22)) * (j.outletCount > 4 ? 1.5 : 1);
      put(j.x, j.y + Math.min(0.25 + h * 0.3, 5), j.z, Math.min(42, 3.5 + 3.1 * h), lp.now[0] * e, lp.now[1] * e, lp.now[2] * e, 0, [0, 1, 0], 0, 0, Math.min(8, h * 0.55), h > 1.2 ? 1 : 0, 0.35);
    });
    // Spots. A design light (s.design) has power = cd × dimmer × RENDER_PER_CD and an elliptical beam across its right axis.
    for (const s of spots) {
      const k = (s.steady ? 1 : source.level(s.id, t)) * L.lampGain; if (k < 0.003) continue; lin((!s.steady && source.color(s.id, t)) || s.color); let dir = s.dir, right = s.right;
      if (s.moving) { const a = (source.pan(s.id, t) * Math.PI) / 180, b = (source.tilt(s.id, t) * Math.PI) / 180; dir = [Math.sin(b) * Math.cos(a + s.rot), Math.cos(b), Math.sin(b) * Math.sin(a + s.rot)]; right = [-Math.sin(a + s.rot), 0, Math.cos(a + s.rot)]; }
      const e = k * s.power;
      if (s.design) {
        // type 3: a measured light, its profile in slot `slot` of the profile atlas; tile: its shadow-map tile + 1 (0 = none)
        // type 4: a projector, its picture in slot `slot` of the media atlas
        const pic = s.projector ? this.media?.slots.get(mediaKey(s.mediaId)) ?? 0 : -1;
        const slot = pic >= 0 ? pic : s.profile ? this.profSlots?.get(s.profile.key) ?? -1 : -1, tile = this.smPlan?.byId.get(s.id);
        if (tile && !this.smAim.has(s.id)) this.smAim.set(s.id, [dir, right]);
        put(s.x, s.y, s.z, s.range, hex.r * e, hex.g * e, hex.b * e, pic >= 0 ? 4 : slot >= 0 ? 3 : 2, dir, Math.cos(s.half * 0.82), Math.cos(s.half), 0, 1, 0.15, [right[0], right[1], right[2], s.tanA, s.tanB, s.soft, Math.max(0, slot), tile ? tile.index + 1 : 0]);
      }
      else put(s.x, s.y, s.z, s.range, hex.r * e, hex.g * e, hex.b * e, 1, dir, Math.cos(s.half * 0.82), Math.cos(s.half), 0, 1, 0.15);
    }
    // Glows: light from something that burns or glows by itself (lava, embers), flickering.
    for (const g of this.sc.glows || []) { const f = 1 + (g.flicker ?? 0.2) * (0.55 * Math.sin(t * 6.1 + g.x * 3) * Math.sin(t * 2.3 + g.z) + 0.45 * Math.sin(t * 13.7 + g.x + g.z * 2)); put(g.x, g.y, g.z, g.range || 8, g.rgb[0] * f, g.rgb[1] * f, g.rgb[2] * f, 0, [0, 1, 0], 0, 0, 0, g.shadow === false ? 0 : 1, g.size ?? 0.5); }
    for (const s of streetLamps) put(s.x, s.y, s.z, s.range || 14, ...s.rgb, s.dir ? 1 : 0, s.dir || [0, -1, 0], 0.75, 0.2, 0, 1, 0.2);
    for (const f of flames) { const k = source.level(f.id, t); if (k < 0.01) continue; const fl = 0.8 + 0.2 * Math.sin(t * 23 + f.x * 7) * Math.sin(t * 37.1 + f.z); const e = 5 * f.H * k * fl; put(f.x, f.y + 0.5 * f.H * k, f.z, 5 + 5 * f.H, e, e * 0.38, e * 0.08, 0, [0, 1, 0], 0, 0, f.H * k * 0.6, 1, 0.4); }
    // LED screens (type 5): a Lambertian patch, right axis and half sizes in the beam texels, its content's colour now (_ledContent)
    for (const e of this.ledList || []) for (const p of e.lights) put(p.x, p.y, p.z, p.range, p.rgb[0], p.rgb[1], p.rgb[2], 5, p.dir, 0, 0, 0, 1, p.size, [p.right[0], p.right[1], p.right[2], p.halfW, p.halfH, 0, 0, 0]);
    if (this.facade) for (const p of this.facade.lights()) put(p.x, p.y, p.z, p.range, p.rgb[0], p.rgb[1], p.rgb[2], 5, p.dir, 0, 0, 0, 1, p.size, [p.right[0], p.right[1], p.right[2], p.halfW, p.halfH, 0, 0, 0]);   // LED facades: patches of pixels, as the screens'
    (this.sc.stirs || []).forEach((s, k) => d.set([s.x, 0, s.z, 1, 0, 0, 0, 1, s.r, s.k * Math.max(0, Math.min(1, s.level01(t))), 0, 0.6 * s.r], (lamps.length + k) * 12));
    this.tLamp.needsUpdate = true; this.lights.needsUpdate = true; this.nLights = n;
  }

  /** Outlets with water in the air now, and how many particles each gets. */
  _emitters(t, q, all = false) {
    const { jets, flames, outletsFor } = this.sc, rows = [], cls = [[], [], [], []], smooth = this.look.jetLook === "smooth", real = this.look.jetLook === "real";   // smooth streams: no loose drops, no spray
    // A jet tests its water against the collision map only when a model stands within its reach (row[27]).
    const boxes = this.colOn ? this.colBoxes || [] : [], nearJet = (j) => {
      if (!boxes.length) return false; const R = 2.5 * Math.max(0.15, j.H) + 2 + (j.play ? 2 : 0);
      return boxes.some(([x0, z0, x1, z1]) => Math.hypot(Math.max(x0 - j.x, 0, j.x - x1), Math.max(z0 - j.z, 0, j.z - z1)) <= R);
    };
    let near = false;
    const push = (j, ji, ou, k, n) => {
      const H = Math.max(0.15, j.H), flag = ou.sheet ? 1 : j.kind === "mist" ? 2 : j.blast ? 3 : 0, lamp = j.lampRow ?? (j.lamp >= 0 ? j.lamp : -1);
      const foam = ou.foam || j.foam ? 1 : 0, spread = j.blast ? Math.max(0.07, ou.spread) : ou.spread;
      const rad = ou.rad ? ou.rad : j.stemM ? j.stemM / 2 : j.blast ? 0.14 + 0.004 * H : foam ? 0.028 + 0.016 * Math.min(H, 4) : (0.009 + 0.0018 * Math.min(H, 30)) * (n > 6 && !ou.sheet ? 0.8 : 1);
      const lampsNear = [0, 1, 2, 3].map((i) => j.near?.[i] ?? -1), row = rows.length; const g = this.look.waterGain * (ou.sheet ? 0.30 : 1);
      // A play outlet (water play equipment) stands where it is on the body (dx, dy, dz) and flies until it lands: row[26] = 1.
      rows.push([j.x + (ou.dx || 0), j.y + (ou.dy || 0), j.z + (ou.dz || 0), ji, ou.th || 0, ou.ph || 0, spread, j.rot, H, lamp, rad, flag, k, n, ou.splay || 0, j.swing ? 0.22 : 0, g, foam, (ou.mist ? 1.6 / n : 1 / n) * (H > 1.6 || j.kind === "mist" ? 1 : 0.0) * (n > 6 ? 0.6 : 1) * (j.mistK ?? 1), j.swing ? 1 : 0, ...lampsNear, j.water ?? 0, j.hideFall ? 1 : 0, ou.play ? 1 : 0, near ? 1 : 0]);
      const w = Math.min(real ? 24 : 5, Math.max(0.55, H / 5)) * (ou.sheet ? 0.5 : 1) * (foam ? 1.9 : 1) * (j.weight ?? 1);
      if (j.kind !== "mist") { cls[0].push([row, w]); if (!smooth || foam) cls[1].push([row, w * (foam ? 0.5 : 1)]); }
      if ((H > 1.6 && (!smooth || foam)) || j.kind === "mist") cls[2].push([row, ((j.kind === "mist" ? 6 : Math.min(8, 0.6 + H / 5)) / n ** 0.75) * (j.weight ?? 1)]);
    };
    jets.forEach((j, ji) => { if (!all) { const air = 2 * Math.sqrt((2 * j.H) / 9.81) + Math.min(6, 1.6 + 0.17 * j.H); if (this._recent(ji, t, Math.min(KEEP_S, air)) < 0.01) return; } const os = outletsFor(j, t); near = nearJet(j); os.forEach((o, k) => push(j, ji, o, k, os.length)); });
    flames.forEach((f) => { const ji = f.row; if (!all && this._recent(ji, t, 1.5) < 0.01) return; const row = rows.length; rows.push([f.x, f.y, f.z, ji, 0, 0, 0, 0, f.H, -1, 0.05, 0, 0, 1, 0, 0, 1, 0, 0, 0, -1, -1, -1, -1, f.water ?? 0, 0, 0, 0]); cls[3].push([row, 1]); });
    // Shares are of the whole fountain, not of what runs now: a jet keeps its particles when others start or stop.
    if (all) return cls.map((l) => l.reduce((a, e) => a + e[1], 0));
    const sw = this.sc.weights || (this.sc.weights = {}), total = sw[this.look.jetLook] || (sw[this.look.jetLook] = this._emitters(t, q, true));
    const fine = real ? 3.5 : 1, budget = [q.stem * fine, q.drops * Math.min(fine, 1.5), q.mist, Math.min(6000, flames.length * 512)], chunks = [];
    cls.forEach((list, c) => { const W = shareBase(total[c], list.reduce((a, e) => a + e[1], 0)); if (!W) return; for (const [row, w] of list) { const m = Math.max(1, Math.round((budget[c] * w) / W / CHUNK)), n = m * CHUNK; for (let i = 0; i < m; i++) chunks.push(row, i * CHUNK, n, c); } });
    const nC = chunks.length / 4, hC = Math.max(1, Math.ceil(nC / CHUNK_TEX_W));
    if (!this.tChunk || this.tChunk.image.height < hC) { this.tChunk?.dispose(); this.tChunk = dataTexture(CHUNK_TEX_W, hC + 4); }
    if (!this.tOutlet || this.tOutlet.image.height < rows.length) { this.tOutlet?.dispose(); this.tOutlet = dataTexture(OUTLET_TEXELS, rows.length + 64); }
    this.tChunk.image.data.set(chunks); this.tChunk.needsUpdate = true; const od = this.tOutlet.image.data; rows.forEach((r, i) => od.set(r, i * OUTLET_TEXELS * 4)); this.tOutlet.needsUpdate = true;
    this.nWater = nC * CHUNK; this.stats = { outlets: rows.length, particles: nC * CHUNK, lights: this.nLights };
  }

  _draw(scene, target, clear) { const r = this.renderer; r.setRenderTarget(target); if (clear) { r.setClearColor(0, 0); r.clear(clear.color !== false, clear.depth === true, false); } r.render(scene, this.cam); }

  _view(set, vp, cam, mirror, q, t, seed, i) {
    const L = this.look, r = this.renderer, inv = vp.clone().invert(), res = v2(set.W, set.H), g = set.geo.textures;
    const fm = this.flowMap;
    for (const m of this.geoMats || []) { const u = m.uniforms; u.uVP.value = vp; u.uCam.value = cam; u.uMirror.value = mirror; u.uMH.value = this.mirrorH; u.uClip.value = this.clipY; u.uTime.value = t; u.tFlowA.value = fm?.a || this.black; u.tFlowB.value = fm?.b || this.black; u.tFlowK.value = fm?.k || this.black; u.uFlowBox.value = fm?.box || NO_FLOW; u.uSub.value = mirror ? i / 2 : i; u.uSubN.value = mirror ? Math.ceil(q.sub / 2) : q.sub; u.uRain.value = L.wet || 0; u.tCLevel.value = this.contact?.level.texture || this.black; u.tCBed.value = this.contact?.bed.texture || this.black; u.uCBox.value = this.contact?.box || NO_FLOW; u.uLevel.value = this.levelMirror || L.wet > 0.02 ? 1 : 0; if (m.userData.wet) u.uWet.value = m.userData.wet.amount * Math.max(0, Math.min(1, m.userData.wet.level(t))); }
    for (const e of this.ledList || []) { const u = e.mat.uniforms; u.uVP.value = vp; u.uCam.value = cam; u.uMirror.value = mirror; u.uMH.value = this.mirrorH; u.uSub.value = mirror ? i / 2 : i; u.uSubN.value = mirror ? Math.ceil(q.sub / 2) : q.sub; }
    r.setRenderTarget(set.geo); const gl = r.getContext(); r.state.buffers.depth.setMask(true); r.state.buffers.color.setMask(true);
    r.setClearColor(0, 0); r.clear(true, true, false); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 1e4]);
    if (mirror) r.render(this.geoScene, this.cam); else this._site(vp, cam, this._pixels || set.H);
    const set4 = (u) => { u.tPos.value = g[0]; u.tNor && (u.tNor.value = g[1]); u.tAlb && (u.tAlb.value = g[2]); u.tEmi && (u.tEmi.value = g[3]); u.uVP.value = vp; u.uCam.value = cam; u.uRes.value = res; u.uSeed && (u.uSeed.value = seed); };
    const b = this.base.u; set4(b); b.uInvVP.value = inv; b.uSite.value.fromArray(L.site); b.uGround.value.fromArray(L.ground); b.uTime.value = t; b.uAO.value = q.ao && !mirror ? 1 : 0; this._seed = seed; this._sky(b); this._sun(b);
    if (mirror) b.uVP.value = vp; this._draw(this.base, set.hdr);
    const l = this.lightPass.u; set4(l); l.tLights.value = this.lights; l.uInvVP.value = inv; l.uMirror.value = mirror; l.uMH.value = this.mirrorH; l.uAir.value = 0; l.uShadow.value = q.shadow && !mirror ? 1 : 0; const f = this._axes; l.uRight.value = f.r; l.uUp.value = f.u; 
    // Every sub-frame takes another share of the lamps, that much brighter: the average is exact, the work a fraction.
    const K = q.share || 1, ph = (mirror ? i / 2 : i) % K; l.uStride.value = K; l.uPhase.value = ph; this.lightPass.g.instanceCount = Math.max(0, Math.ceil((this.nLights - ph) / K)); this._draw(this.lightPass, set.hdr);
    if (L.air > 0) { l.uAir.value = L.air; l.uRes.value = v2(set.air.width, set.air.height); this._draw(this.lightPass, set.air, {}); this.copy.u.tSrc.value = set.air.texture; this.copy.u.uK.value = 1; this._draw(this.copy, set.hdr); }
    if (!mirror) { this.copy.u.tSrc.value = set.hdr.texture; this.copy.u.uK.value = 1; this._draw(this.copy, this.sceneCopy, {}); }   // the lit scene so far, for reflections
    if (L.reflect > 0) {
      // Mirror reflections of the site (REFL_FRAG). The main view's rays read the finished picture of the sub-frame before
      // (it has the water in it); the first sub-frame has none yet and reads the lit scene so far. The mirrored view only gets sky and ground.
      const rf = this.refl.u; set4(rf); rf.uVPM.value = this._vpm; rf.uSite.value.fromArray(L.site); rf.uGround.value.fromArray(L.ground); rf.uMH.value = this.mirrorH; rf.uMirror.value = mirror; rf.uReflect.value = L.reflect; this._sky(rf);
      rf.tScene.value = mirror ? this.black : i > 0 ? this.prev.texture : this.sceneCopy.texture; rf.tMir.value = mirror ? this.black : this.mir.hdr.texture; rf.tMirPos.value = mirror ? this.black : this.mir.geo.textures[0];
      rf.uPlanar.value = mirror || this._noMirror ? 0 : 1; rf.uSteps.value = mirror ? 0 : q.ssr ?? 30; this._draw(this.refl, set.hdr);
    }
    if (!mirror) {
      const p = this.poolMat.uniforms; p.tScene.value = this.sceneCopy.texture; p.tPos.value = g[0]; p.tMir.value = this.mir.hdr.texture; p.tMirPos.value = this.mir.geo.textures[0]; p.tGlow.value = this.glowRT.textures[0]; p.tContact.value = this.contact?.map.texture || this.black; p.uCBox.value = this.contact?.box || NO_FLOW; p.tChurn.value = this.glowRT.textures[1]; p.uVP.value = vp; p.uVPM.value = this._vpm; p.uCam.value = cam; p.uMH.value = this.mirrorH; p.uSiteK.value.fromArray(L.site); p.uWater.value.fromArray(L.water); p.uFloor.value.fromArray(L.floor); p.uBox.value = this.box; p.uTime.value = t; p.uSeed.value = seed; p.uReflect.value = L.reflect; p.uChop.value = L.chop; p.uDepth.value = L.depth; p.uAbsorb.value.fromArray(L.absorb || LOOK.absorb); p.uScat.value.fromArray(L.scatter || LOOK.scatter); p.uCaustic.value = L.caustics ?? 1; this._sky(p); this._sun(p); this._draw(this.poolScene, set.hdr);
      for (const rv of this.rivers) { const u = rv.mesh.material.uniforms; u.tScene.value = this.sceneCopy.texture; u.tPos.value = g[0]; u.uVP.value = vp; u.uCam.value = cam; u.uSiteK.value.fromArray(L.site); u.uAbsorb.value.fromArray(L.absorb || LOOK.absorb); u.uScat.value.fromArray(L.scatter || LOOK.scatter); u.uTime.value = t; u.uSeed.value = seed; u.uReflect.value = L.reflect; u.uChop.value = L.chop; u.uCaustic.value = L.caustics ?? 1; this._sky(u); this._sun(u); }
      if (this.rivers.length) this._draw(this.riverScene, set.hdr);
      const e = this.lens.u; e.tLamp.value = this.tLamp; e.tPos.value = g[0]; e.uVP.value = vp; e.uRes.value = res; e.uSeed.value = seed; this.lens.g.instanceCount = this.sc.lamps.length; this._draw(this.lens, set.hdr);
    }
    if (this.nGlass) {
      // Panes of glass over the lit scene and the pool, before the water: what is behind them is tinted, their mirror image added.
      for (const m of this.glassMats) { const u = m.uniforms; u.uVP.value = vp; u.uVPM.value = this._vpm; u.uCam.value = cam; u.uMirror.value = mirror; u.uMH.value = this.mirrorH; u.uClip.value = this.clipY; u.uTime.value = t; u.uSeed.value = seed; u.tPos.value = g[0];
        u.tScene.value = mirror ? this.black : i > 0 ? this.prev.texture : this.sceneCopy.texture; u.tMir.value = mirror ? this.black : this.mir.hdr.texture; u.tMirPos.value = mirror ? this.black : this.mir.geo.textures[0];
        u.uSite.value.fromArray(L.site); u.uGround.value.fromArray(L.ground); u.uPlanar.value = mirror ? 0 : 1; u.uSteps.value = mirror ? 0 : q.ssr ?? 30; u.uReflect.value = Math.min(1, L.reflect); this._sky(u); }
      this._draw(this.glassScene, set.hdr);
    }
    if (!mirror && this._lens) this._lensFill(set, g[0], q, seed);   // depth of field: close the gaps between the lens samples (lens.js)
    for (const s of this.screens) { const u = s.mesh.material.uniforms, lv = s.level(t); s.mesh.visible = lv > 0.01; if (!s.mesh.visible) continue; u.uVP.value = vp; u.uMirror.value = mirror; u.uMH.value = this.mirrorH; u.uTime.value = t; u.uLevel.value = lv; u.tPos.value = g[0]; u.tPic.value = s.picture ? s.picture(t) || this.black : s.texture || this.black; u.uTint.value.fromArray(s.tint || [1, 0.62, 0.16]); }
    if (this.screens.length) this._draw(this.screenScene, set.hdr);
    if (this.facade) this.facade.draw(this, set, vp, cam, mirror);   // LED facade pixels, over the lit scene and behind the water
    for (const sh of this.sheets) { const u = sh.mesh.material.uniforms, lv = Math.max(0, Math.min(1, sh.level01(t))); sh.mesh.visible = lv > 0.01; if (!sh.mesh.visible) continue; u.uVP.value = vp; u.uMirror.value = mirror; u.uMH.value = this.mirrorH; u.uTime.value = t; u.uLevel.value = lv; u.tPos.value = g[0]; u.tLamp.value = this.tLamp; u.uCam.value = cam; u.uSite.value.set(L.site[0] * 0.5, L.site[1] * 0.5, L.site[2] * 0.5); this._sky(u); this._sun(u); }
    if (this.sheets.length) this._draw(this.sheetScene, set.hdr);
    const w = this.water.u; set4(w); w.tChunk.value = this.tChunk; w.tOutlet.value = this.tOutlet; w.tHist.value = this.tHist; w.tLamp.value = this.tLamp; w.uTime.value = t; w.uShutter.value = L.shutter; w.uMirror.value = mirror; w.uMH.value = this.mirrorH; w.uSub.value = i; w.uSubN.value = q.sub; w.uMistGain.value = L.mist * 1.1; w.uSmooth.value = L.jetLook === "smooth" ? 1 : L.jetLook === "real" ? 2 : 0; w.uFat.value = Number(L.jetWidth) > 0 ? Number(L.jetWidth) : 1; w.uWind.value.fromArray(L.wind); w.uAmbient.value.set(L.site[0] * 0.10 + 0.002, L.site[1] * 0.10 + 0.002, L.site[2] * 0.10 + 0.003); w.tCol.value = this.colOn ? this.colRT.texture : this.black; w.tCol2.value = this.colOn ? this.colRT2.texture : this.black; w.uColOn.value = this.colOn ? 1 : 0; this._sun(w); (w.uSunC ??= { value: v3() }).value.fromArray(this._day ? this._day.sunC : [0, 0, 0]);
    { const ln = !mirror && this._lens; if (ln) w.uLens.value.set(ln.jx, ln.jy, 1 / ln.focus, 0); else w.uLens.value.set(0, 0, 0, 0); }   // depth of field: each drop's own point of the lens patch
    // By day spray is white in the light of the whole sky and the sun (night: the sky is too dark for this to count).
    { const sl = L.skyLow, st = L.skyTop, dayK = Math.max(0, Math.min(1, (0.3 * sl[0] + 0.55 * sl[1] + 0.15 * sl[2] - 0.05) / 0.35)); if (dayK > 0) w.uAmbient.value.add(v3([0, 1, 2].map((k) => dayK * ((sl[k] * 2.2 + st[k]) * 0.45 + L.site[k] * 0.25)))); }
    
    // In slices: one long submission on a slow card makes Windows reset the graphics driver.
    const gl2 = r.getContext(); for (let at = 0; at < this.nWater; at += SLICE) { w.uBase.value = at; this.water.g.instanceCount = Math.min(SLICE, this.nWater - at); this._draw(this.water, set.hdr); gl2.flush(); }
    if (this._day?.day && L.haze > 0) { const hz = this.hazePass.u; hz.tPos.value = g[0]; hz.uCam.value = cam; hz.uHaze.value = L.haze * 0.008; hz.uMirror.value = mirror; hz.uMH.value = this.mirrorH; this._sky(hz); this._draw(this.hazePass, set.hdr); }
    if (!mirror && L.reflect > 0) { this.copy.u.tSrc.value = set.hdr.texture; this.copy.u.uK.value = 1; this._draw(this.copy, this.prev, {}); }   // the finished picture, for the next sub-frame's reflections
  }
  /**
   * Projector pictures into the media atlas at show time t: each from scene.mediaFor(mediaId, t) (media.js), or the
   * test grid. A still picture is drawn once; a video again whenever t changes (its frame at t).
   */
  async _projections(t) {
    const M = this.media, l = this.lightPass.u;
    if (!M?.list.length) { l.tMedia.value = this.black; l.uMediaN.value = 1; return; }
    if (!this.mediaCanvas) {
      this.mediaCanvas = document.createElement("canvas"); this.mediaCanvas.width = this.mediaCanvas.height = MEDIA_ATLAS; this.mediaCtx = this.mediaCanvas.getContext("2d");
      const tx = this.mediaTex = new THREE.CanvasTexture(this.mediaCanvas); tx.colorSpace = THREE.SRGBColorSpace; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.magFilter = THREE.LinearFilter; tx.generateMipmaps = true; tx.anisotropy = 4;
    }
    let dirty = false;
    for (const [k, m] of M.list.entries()) {
      let src = null;
      if (m.id && this.sc.mediaFor) { try { src = await this.sc.mediaFor(m.id, t); } catch { src = null; } }
      const stamp = src ? (isVideo(src) ? `v${t}` : src) : "grid";
      if (m.drawn === stamp && m.layout === M.perRow) continue;
      const r = slotRect(k, M.perRow), g = this.mediaCtx;
      try { if (src) { g.clearRect(r.x, r.y, r.w, r.h); g.drawImage(src, r.x, r.y, r.w, r.h); } else drawTestGrid(g, r.x, r.y, r.w, r.h); m.drawn = stamp; m.layout = M.perRow; dirty = true; } catch { /* not ready: the grid next time */ }
    }
    if (dirty) this.mediaTex.needsUpdate = true;
    l.tMedia.value = this.mediaTex; l.uMediaN.value = M.perRow;
  }

  /**
   * What every LED screen shows at show time t (mediaSurfaces.contentAt: content and cues): a test pattern, a colour,
   * or a picture or video from scene.mediaFor (a video at its time in the media, mediaTimeAt), drawn into the screen's
   * own canvas texture; where it sits on the face (contentTransform); and the colour of its light patches, the mean of
   * the content over each patch from a small copy of the picture.
   */
  async _ledContent(t) {
    for (const e of this.ledList || []) {
      const s = e.s, u = e.mat.uniforms, { content: c } = contentAt(s, t), key = contentKey(c); let visible = true;
      if (key !== e.key) { e.key = key; e.stamp = null; e.xKey = null; e.size = null; e.sample = null; }
      if (c.source === "pattern") {
        if (!e.stamp) { const z = patternSize(e.n.res); this._ledCanvas(e, z.w, z.h, (g) => drawPattern(g, c.pattern, s, e.n.res, z.w, z.h)); e.stamp = key; }
      } else if (c.source === "color") {
        e.colorLin = linearHex(c.color); u.uColor.value.fromArray(e.colorLin); u.uHasMap.value = 0; e.stamp = key;
      } else {
        const info = this.sc.mediaFor?.info?.(c.mediaId) || null, ask = async (r) => { try { return this.sc.mediaFor ? await this.sc.mediaFor(c.mediaId, r.time) : null; } catch { return null; } };
        let r = mediaTimeAt(c, t, info?.duration ?? null), src = await ask(r);
        // a video's length when the library does not give it; the last frame rather than the loop's first at its end
        if (src && isVideo(src) && Number.isFinite(src.duration) && src.duration > 0) { const r2 = mediaTimeAt(c, t, info?.duration ?? src.duration); r2.time = Math.min(r2.time, src.duration - 0.02); if (Math.abs(r2.time - src.currentTime) > 1e-3) src = await ask(r2); r = r2; }
        visible = r.visible;
        const stamp = src ? (isVideo(src) ? `v${r.time}` : `i${c.mediaId}`) : "none";
        if (stamp !== e.stamp) {
          const w0 = src ? src.videoWidth || src.naturalWidth || src.width || 16 : 16, h0 = src ? src.videoHeight || src.naturalHeight || src.height || 16 : 16, k = Math.min(1, 2048 / Math.max(w0, h0));
          const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
          this._ledCanvas(e, w, h, (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, w, h); if (src) g.drawImage(src, 0, 0, w, h); });
          e.stamp = stamp;
        }
      }
      // where the picture sits on the face
      const panelM = panelWidthOf(s), xKey = JSON.stringify([c.fit, c.span, c.offsetU, c.offsetV, c.scale, c.rotationDeg, e.size, panelM]);
      if (c.source !== "color" && xKey !== e.xKey) {
        e.xKey = xKey; const tr = e.tr = contentTransform(s, c, e.size, { panelM });
        u.uXu.value.set(tr.m[0], tr.m[1], tr.m[2]); u.uXv.value.set(tr.m[3], tr.m[4], tr.m[5]); u.uRepeat.value = tr.repeat ? 1 : 0; u.uSpanPanel.value = c.span === "panel" ? 1 : 0;
        if (e.tex) { const wr = tr.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; if (e.tex.wrapS !== wr) { e.tex.wrapS = e.tex.wrapT = wr; e.tex.needsUpdate = true; } }
      }
      u.uOn.value = s.on && visible ? 1 : 0;
      // the light it throws: the content's mean colour over each patch (span "panel": the patch's place on its panel)
      const np = c.span === "panel" && s.shape === "folding" ? s.panels.length : 1;
      const colorOf = c.source === "color" ? () => e.colorLin : e.sample && e.tr ? (p) => patchColor(e.sample, e.tr, np > 1 ? { u: (p.uv.u * np) % 1, v: p.uv.v } : p.uv, p.du * np, p.dv) : () => [0, 0, 0];
      e.lights = patchLights(e.patches, e.n, u.uOn.value ? e.n.level : 0, colorOf);
    }
  }
  /** Draws a screen's picture into its canvas (w × h) and uploads it; keeps a small colour copy for its light. */
  _ledCanvas(e, w, h, draw) {
    const u = e.mat.uniforms;
    if (!e.canvas) { e.canvas = document.createElement("canvas"); e.small = document.createElement("canvas"); e.small.width = SAMPLE_W; e.small.height = SAMPLE_H; }
    if (e.canvas.width !== w || e.canvas.height !== h || !e.tex) {
      e.canvas.width = w; e.canvas.height = h; e.tex?.dispose();
      const tx = e.tex = new THREE.CanvasTexture(e.canvas); tx.colorSpace = THREE.SRGBColorSpace; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.magFilter = THREE.LinearFilter; tx.generateMipmaps = true; tx.anisotropy = 8;
      e.xKey = null;
    }
    const g = e.canvas.getContext("2d"); draw(g); e.tex.needsUpdate = true; e.size = { width: w, height: h };
    const sg = e.small.getContext("2d", { willReadFrequently: true }); sg.imageSmoothingEnabled = true; sg.imageSmoothingQuality = "high"; sg.drawImage(e.canvas, 0, 0, SAMPLE_W, SAMPLE_H);
    e.sample = linearPixels(sg.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data);
    u.uMap.value = e.tex; u.uHasMap.value = 1;
  }

  /** Which design lights get a shadow tile at this quality (the plan changes only with the scene or the tile size). */
  _plan(q) {
    const tile = q.smTile || 0, key = `${tile}`; this.smAim.clear();
    if (this.smPlan && this.smPlan.key === key) return;
    this.smPlan = Object.assign(planShadowTiles(this.sc.spots, { tile, atlas: SHADOW_ATLAS }), { key }); this.smDrawn.clear();
  }

  /**
   * Draws the shadow-map tiles whose light moved (or all after a scene or quality change): the casters' distance to the
   * light, through a camera at the light along its aim. A still or a film of fixed lights draws them once.
   */
  _shadowMaps(q) {
    const plan = this.smPlan, l = this.lightPass.u, r = this.renderer;
    l.tProf.value = this.tProf; l.uProfH.value = this.profH || 1; l.tSmInfo.value = this.smInfo; l.uSmPcf.value = q.smPcf ? 1 : 0;
    if (!plan?.list.length) { l.tSmap.value = this.noSmap; l.uSmN.value = 1; l.uSmTile.value = 1; this.shadowStats = null; return; }
    if (!this.smRT) { this.smRT = new THREE.WebGLRenderTarget(SHADOW_ATLAS, SHADOW_ATLAS, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, generateMipmaps: false }); this.smDrawn.clear(); }
    l.tSmap.value = this.smRT.texture; l.uSmN.value = plan.perRow; l.uSmTile.value = plan.tile;
    if (this.smInfo.image.height < plan.list.length) { this.smInfo.dispose(); this.smInfo = dataTexture(SHADOW_INFO_TEXELS, plan.list.length); l.tSmInfo.value = this.smInfo; }
    const info = this.smInfo.image.data, todo = [];
    for (const e of plan.list) {
      const [dir, right] = this.smAim.get(e.id) || this.smLast.get(e.id) || [e.dir, e.right], key = tileKey(e, dir, right, plan.tile), m = shadowMatrix(e, dir, right);
      info.set(m.elements, e.index * SHADOW_INFO_TEXELS * 4); info.set([e.x, e.y, e.z, texelTangent(e, plan.tile)], (e.index * SHADOW_INFO_TEXELS + 4) * 4);
      this.smLast.set(e.id, [dir, right]); if (this.smDrawn.get(e.id) !== key) todo.push([e, m, key]);
    }
    this.smInfo.needsUpdate = true; this.shadowStats = { tiles: plan.list.length, drawn: todo.length, tile: plan.tile };
    if (!todo.length) return;
    // Casters only: every site mesh gets its shadow material (or none), then its own back.
    const kept = [];
    this.geoScene.traverse((o) => { if (!o.isMesh || !o.visible) return; kept.push([o, o.material]); o.material = Array.isArray(o.material) ? o.material.map((x) => x?.userData?.cast || this.smSkip) : o.material?.userData?.cast || this.smSkip; });
    const rt = this.smRT, gl = r.getContext();
    try {
      for (const [e, m, key] of todo) {
        const x = (e.index % plan.perRow) * plan.tile, y = Math.floor(e.index / plan.perRow) * plan.tile;
        rt.viewport.set(x, y, plan.tile, plan.tile); rt.scissor.set(x, y, plan.tile, plan.tile); rt.scissorTest = true;
        r.setRenderTarget(rt); r.state.buffers.depth.setMask(true); r.state.buffers.color.setMask(true);
        gl.clearBufferfv(gl.COLOR, 0, [1e9, 0, 0, 1]); r.clear(false, true, false);
        this.smVP.copy(m); this.smLP.set(e.x, e.y, e.z); this._site(m);
        this.smDrawn.set(e.id, key);
      }
    } finally {
      for (const [o, mat] of kept) o.material = mat;
      rt.scissorTest = false; rt.viewport.set(0, 0, SHADOW_ATLAS, SHADOW_ATLAS); rt.scissor.set(0, 0, SHADOW_ATLAS, SHADOW_ATLAS); r.setRenderTarget(null);
    }
  }
  /** The SKY chunk's uniforms (siteShaders.js): creates the ones a material lacks, so call it before every draw that includes SKY. */
  _sky(u) {
    const L = this.look, D = this._day || NIGHT_SKY, f = (k, v) => (u[k] ??= { value: v });
    f("uSkyTop", v3()).value.fromArray(L.skyTop); f("uSkyLow", v3()).value.fromArray(L.skyLow); f("uStars", 0).value = L.stars; f("uTime", 0).value = this._t;
    f("uDay", 0).value = D.day; f("uSunDir", v3()).value.fromArray(D.sunDir); f("uSunC", v3()).value.fromArray(D.sunC); f("uCloud", 0).value = D.clouds; f("uHazeK", 0).value = D.haze;
  }
  /**
   * The SUN chunk's uniforms (siteShaders.js: tSunMap, uSunVP, uSunL, uSunLP, uSunOn, uSunTexel, uSunSeed), created where
   * missing. Call before every draw of a material that includes SUN, after _view has set this._seed (the sub-frame's seed).
   * Without daylight or a map: uSunOn 0 (sunVis = 1).
   */
  _sun(u) {
    const D = this._day || NIGHT_SKY, on = D.day && this.sunRT && this.sunKey ? 1 : 0, f = (k, v) => (u[k] ??= { value: v });
    f("tSunMap", null).value = on ? this.sunRT.texture : this.noSmap; f("uSunVP", new THREE.Matrix4()).value.copy(this.sunVP); f("uSunL", v3()).value.fromArray(D.sunDir);
    f("uSunLP", v3()).value.copy(this.sunLP); f("uSunOn", 0).value = on; f("uSunTexel", 0.05).value = this.sunTexel || 0.05; f("uSunSeed", 0).value = this._seed || 0;
  }
  /**
   * The sun's shadow map: the site's casters (models, env meshes, LED frames; not water or glass) seen along the sun's
   * direction through one orthographic view over the site, at most ±SUN_REACH m round its middle. Drawn once a scene and
   * again only when the sun moves or the size changes (4096², 2048² for the live preview).
   */
  _sunMap(q, camera = null) {
    const D = this._day; if (!D?.day || !this.sc) return;
    const size = q.smTile ? 4096 : 2048, near = this.rivers.length ? sunFocus(camera) : null, key = `${size}|${D.sunDir.map((x) => x.toFixed(4))}${near ? `|${near}` : ""}`; if (key === this.sunKey) return;
    const r = this.renderer, box = new THREE.Box3(), bb = new THREE.Box3(); this.geoScene.updateMatrixWorld(true);
    this.geoScene.traverse((o) => { if (!o.isMesh || !o.visible || ![].concat(o.material).some((m) => m?.userData?.cast)) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); });
    if (box.isEmpty()) { this.sunKey = null; return; }
    const c = box.getCenter(new THREE.Vector3()), w = this.box && this.box.z > 0 ? new THREE.Vector3(this.box.x + this.box.z / 2, c.y, this.box.y + this.box.w / 2) : c;
    // A long river (riverMesh.js): stones need fine shadows, so the map covers what lies before the camera and moves with it.
    if (near) for (const [k, v] of [["x", near[0]], ["z", near[1]]]) { box.min[k] = Math.max(box.min[k], v - SUN_NEAR); box.max[k] = Math.min(box.max[k], v + SUN_NEAR); }
    else for (const k of ["x", "z"]) { box.min[k] = Math.max(box.min[k], w[k] - SUN_REACH); box.max[k] = Math.min(box.max[k], w[k] + SUN_REACH); }
    box.getCenter(c); const rad = Math.max(1, box.getSize(new THREE.Vector3()).length() / 2), L = new THREE.Vector3().fromArray(D.sunDir);
    const cam = new THREE.OrthographicCamera(-rad, rad, rad, -rad, 0.1, rad * 2 + 20); cam.up.set(0, L.y > 0.98 ? 0 : 1, L.y > 0.98 ? -1 : 0);
    cam.position.copy(c).addScaledVector(L, rad + 10); cam.lookAt(c); cam.updateMatrixWorld(true);
    // the box's corners seen from the sun: the view just holds them (square texels: the longer side sets both)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; const p = new THREE.Vector3();
    for (let i = 0; i < 8; i++) { p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(cam.matrixWorldInverse); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const half = Math.max(x1 - x0, y1 - y0) / 2 + 0.5, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    Object.assign(cam, { left: mx - half, right: mx + half, bottom: my - half, top: my + half }); cam.updateProjectionMatrix();
    this.sunVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.sunLP.copy(c).addScaledVector(L, 1000); this.sunTexel = (2 * half) / size;
    if (this.sunRT?.width !== size) { this.sunRT?.dispose(); this.sunRT = new THREE.WebGLRenderTarget(size, size, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, generateMipmaps: false }); }
    const kept = []; this.geoScene.traverse((o) => { if (!o.isMesh || !o.visible) return; kept.push([o, o.material]); o.material = Array.isArray(o.material) ? o.material.map((x) => x?.userData?.cast || this.smSkip) : o.material?.userData?.cast || this.smSkip; });
    try {
      r.setRenderTarget(this.sunRT); r.state.buffers.depth.setMask(true); r.state.buffers.color.setMask(true); const gl = r.getContext();
      gl.clearBufferfv(gl.COLOR, 0, [1e9, 0, 0, 1]); r.clear(false, true, false); this.smVP.copy(this.sunVP); this.smLP.copy(this.sunLP); this._site(this.sunVP);
      this.sunKey = key;
    } finally { for (const [o, m] of kept) o.material = m; r.setRenderTarget(null); }
  }

  /**
   * The collision map of the water (WATER_VERT solidAt): the site's models (the solid ones, as they stand at this show
   * time: buckets tipped, spinners turned) seen from straight above. Per texel the first five surfaces from the top (by
   * depth peeling) and the lowest point (max blending) become up to three solid intervals (COL_PACK_FRAG: close
   * surfaces are one slab, odd slabs pair up; colRT = hi, lo, hi, lo; colRT2 = hi, lo), so the air between a parasol
   * (cloth, ribs) and the floor jet under it stays open, and a post is solid from cap to foot. Not the ground, pools or
   * water surfaces: the water's own level stops it there. Drawn every frame (models move); off without models or with
   * look.collide false.
   */
  _colMap() {
    const r = this.renderer, meshes = [];
    this.models.updateMatrixWorld(true);
    this.models.traverse((o) => { if (o.isMesh && o.visible && [].concat(o.material).some((m) => m?.userData?.cast)) meshes.push(o); });
    this.colOn = 0; this.colBoxes = []; if (!meshes.length || this.look?.collide === false) return;   // look.collide false: the water passes through, as before
    const box = new THREE.Box3(), bb = new THREE.Box3(), boxes = [];
    for (const o of meshes) {   // one box per mesh (models may sit in one wrapper group), for the jets' near test
      if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); bb.copy(o.boundingBox).applyMatrix4(o.matrixWorld); }   // all its copies
      else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); }
      box.union(bb);
      boxes.push([bb.min.x, bb.min.z, bb.max.x, bb.max.z]);
    }
    this.colBoxes = boxes;
    const c = box.getCenter(new THREE.Vector3()), w = this.box && this.box.z > 0 ? new THREE.Vector3(this.box.x + this.box.z / 2, c.y, this.box.y + this.box.w / 2) : c;
    for (const k of ["x", "z"]) { box.min[k] = Math.max(box.min[k], w[k] - SUN_REACH); box.max[k] = Math.min(box.max[k], w[k] + SUN_REACH); }
    if (box.isEmpty()) return;
    box.getCenter(c); const half = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 + 0.5, size = 2048;
    const cam = this._colCam || (this._colCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10));
    Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, near: 0.1, far: box.max.y - box.min.y + 20 });
    cam.up.set(0, 0, -1); cam.position.set(c.x, box.max.y + 10, c.z); cam.lookAt(c.x, box.min.y, c.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    this.colVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const rt = (type, depth) => new THREE.WebGLRenderTarget(size, size, { type, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: depth, generateMipmaps: false });
    if (!this.colRT) {
      this.colPeel = [1, 2, 3, 4, 5].map(() => rt(THREE.FloatType, true)); this.colLow = rt(THREE.HalfFloatType, false);
      const packed = (format) => new THREE.WebGLRenderTarget(size, size, { type: THREE.FloatType, format, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
      this.colRT = packed(THREE.RGBAFormat); this.colRT2 = packed(THREE.RGFormat);
      this.colPeelMat = this._mat(S.COL_VERT, S.COL_PEEL_FRAG, { tPrev: this.black, uPeel: 0 }, { depthTest: true, depthWrite: true });
      this.colLowMat = this._mat(S.COL_VERT, S.COL_LOW_FRAG, {}, { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
      this.colPack = this._full(S.COL_PACK_FRAG, { t1: null, t2: null, t3: null, t4: null, t5: null, tLow: null, uPart: 0 });
    }
    const kept = []; this.models.traverse((o) => { if (!o.isMesh) return; kept.push([o, o.material, o.visible]); if (!meshes.includes(o)) o.visible = false; });
    const auto = r.autoClear, gl = r.getContext(), use = (m) => { for (const o of meshes) o.material = m; };
    try {
      r.autoClear = false; r.state.buffers.color.setMask(true); r.state.buffers.depth.setMask(true);
      const P = this.colPeel, low = this.colLow, pm = this.colPeelMat.uniforms;
      // the first five surfaces from the top: each pass keeps the nearest surface below the last one
      use(this.colPeelMat);
      P.forEach((dst, i) => { const prev = i ? P[i - 1] : null;
        pm.uPeel.value = prev ? 1 : 0; pm.tPrev.value = prev ? prev.texture : this.black;
        r.setRenderTarget(dst); gl.clearBufferfv(gl.COLOR, 0, [-6e4, 0, 0, 1]); r.clear(false, true, false); r.render(this.models, cam);
      });
      // the lowest point: max of -y
      use(this.colLowMat); r.setRenderTarget(low); gl.clearBufferfv(gl.COLOR, 0, [-6e4, 0, 0, 1]); r.render(this.models, cam);
      const u = this.colPack.u; [u.t1, u.t2, u.t3, u.t4, u.t5].forEach((x, i) => { x.value = P[i].texture; }); u.tLow.value = low.texture;
      for (const [o, m, v] of kept) { o.material = m; o.visible = v; } kept.length = 0;
      u.uPart.value = 0; r.setRenderTarget(this.colRT); r.render(this.colPack, this.cam); u.uPart.value = 1; r.setRenderTarget(this.colRT2); r.render(this.colPack, this.cam);
      this.colOn = 1;
    } finally { for (const [o, m, v] of kept) { o.material = m; o.visible = v; } r.setRenderTarget(null); r.autoClear = auto; }
  }

  /**
   * Render show time t into the canvas. camera: { position, target, fov, roll? }.
   * `yieldEvery` lets the window stay responsive between sub-frames.
   */
  async renderFrame(t, camera, opt = {}) {
    this.beforeFrame?.(t);   // the host puts moving models at this show time first (motion.js poseModels)
    this._colMap();   // then the water's collision map of them
    // The look of this frame with its sky preset (skyLook): the engine's own look object is not changed.
    const own = this.look, L = waterLook(skyLook(own)); this.look = L;
    const dl = SKIES[L.sky] ? daylight(L) : null;   // the direct sun follows the site light (its slider): sun × site / preset site
    this._day = dl ? { day: 1, sunDir: sunDirOf(L.sunAz, L.sunEl), sunC: dl.sun.map((x, i) => (x * L.site[i]) / Math.max(1e-6, dl.site[i])), clouds: Math.max(0, Math.min(1, L.clouds)), haze: Math.max(0, Math.min(1, L.haze)) } : null;
    try { if (this._day && this.sc) this._sunMap(typeof opt.quality === "string" || !opt.quality ? QUALITY[opt.quality || "good"] : opt.quality, camera); return await this._renderFrame(t, camera, opt); }
    finally { this.look = own; }
  }
  async _renderFrame(t, camera, { width, height, quality = "good", frame = 0, pause = null, shutterCamera = null } = {}) {
    const q0 = typeof quality === "string" ? QUALITY[quality] : quality, r = this.renderer, L = this.look; this._t = t; r.info.reset();
    // Depth of field (a camera with `aperture` > 0 and a `focus` distance) takes more sub-frames: one place on the lens each (lens.js).
    const lensOn = (c) => c.aperture > 0 && c.focus > 0, dof = q0.sub > 1 && lensOn(camera), q = dof && dofSub(q0.sub) !== q0.sub ? { ...q0, sub: dofSub(q0.sub) } : q0;
    // A moving camera (a film's camera track): shutterCamera(k) gives the camera at share k of the shutter, one per sub-frame.
    const moving = q.sub > 1 && typeof shutterCamera === "function";
    r.setPixelRatio(1); r.setSize(width, height, false); this._resize(width, height, q.mirror);
    if (this.facade) await this.facade.update(t);   // LED facades: every pixel's colour at this show time (ledFacade.facadeFrame)
    this._history(t); this._plan(q); await this._ledContent(t); this._lamps(t); this._emitters(t, q); this._shadowMaps(q); await this._projections(t);
    this.waveA.update(t); this.waveB.update(t); this.tWaveA.needsUpdate = this.tWaveB.needsUpdate = true;
    const gp = this.glowPass.u; gp.tLamp.value = this.tLamp; gp.uBox.value = this.box; this.glowPass.g.instanceCount = this.box.z > 0 ? this.sc.lamps.length + (this.sc.stirs || []).length : 0; this._draw(this.glowPass, this.glowRT, {});
    const camOf = (camera) => {
    const pc = new THREE.PerspectiveCamera(camera.fov || 50, width / height, 0.15, 2000), pos = v3([camera.position.x, camera.position.y, camera.position.z]);
    pc.position.copy(pos); pc.lookAt(camera.target.x, camera.target.y, camera.target.z); if (camera.roll) pc.rotateZ((camera.roll * Math.PI) / 180); pc.updateMatrixWorld(true);
    const view = pc.matrixWorldInverse.clone(), e = pc.matrixWorld.elements; this._axes = { r: v3([e[0], e[1], e[2]]), u: v3([e[4], e[5], e[6]]) };
    return { pc, pos, view, spec: camera }; };
    let { pc, pos, view, spec } = camOf(camera);
    this._draw(this.copy.empty || (this.copy.empty = new THREE.Scene()), this.accum, {}); const leds = (this.ledList || []).length > 0;
    for (let i = 0; i < q.sub; i++) {
      if (moving) ({ pc, pos, view, spec } = camOf(shutterCamera(shutterShare(i, q.sub)) || camera));
      const jx = halton(i + 1, 2) - 0.5, jy = halton(i + 1, 3) - 0.5, P = pc.projectionMatrix.clone(); P.elements[8] += (jx * 2) / width; P.elements[9] += (jy * 2) / height;
      const mirror = i % 2 === 0, M = pc.projectionMatrix.clone(); M.elements[0] /= 1.15; M.elements[5] /= 1.15;
      let eye = pos, v = view; this._lens = null;
      if (dof && lensOn(spec)) {   // this sub-frame's place on the lens: the eye moves, the focus plane stays
        const R = lensRadius(spec.aperture, spec.focus, pc.fov, width / height), [lx, ly] = lensPoint(i, q.sub), dx = lx * R, dy = ly * R;
        shearForLens(P, dx, dy, spec.focus); shearForLens(M, dx, dy, spec.focus); v = viewForLens(view, dx, dy); eye = eyeForLens(pc, dx, dy);
        // for the gaps between the lens samples: blur-disc radius in pixels where |1 − focus / depth| = 1, and the patch of lens one sample stands for
        this._lens = { focus: spec.focus, coc: (width * spec.aperture) / 200, jx: pc.projectionMatrix.elements[0] * R * fillShare(q.sub), jy: pc.projectionMatrix.elements[5] * R * fillShare(q.sub) };
      }
      // The mirrored view is drawn every second sub-frame: the pool reads it with the matrix it was drawn with (the same every sub-frame unless the camera or the lens moves).
      const vp = P.clone().multiply(v), vpm = M.multiply(v); if (mirror || !(dof || moving)) this._vpm = vpm;
      const seed = (i * 0.7548 + frame * 0.569) % 61 + i;
      // The mirrored scene is seen through the waves: a new one every second sub-frame is plenty.
      this._pixels = (height * pc.projectionMatrix.elements[5]) / 2; const flat = this.rivers.length > 0 && !(this.box?.z > 0); this._noMirror = flat;   // a river without a pool: nothing reads the mirrored scene
      if (mirror && !flat) this._view(this.mir, vpm, eye, 1, q, t, seed, i); this._view(this.main, vp, eye, 0, q, t, seed, i);
      if (leds) { for (const e of this.ledList) { const u = e.mat.uniforms; u.tPos.value = this.main.geo.textures[0]; u.uFixK.value = 1 / q.sub; } this._draw(this.ledFixScene, this.ledFix, i === 0 ? {} : null); }
      this.copy.u.tSrc.value = this.main.hdr.texture; this.copy.u.uK.value = 1 / q.sub; this._draw(this.copy, this.accum);
      if (pause) await pause(i);
    }
    let src = this.accum.texture, sw = width, sh = height;
    for (const m of this.mips) { this.down.u.tSrc.value = src; this.down.u.uPx.value.set(1 / sw, 1 / sh); this._draw(this.down, m, {}); src = m.texture; sw = m.width; sh = m.height; }
    const pyr = (from, to, ks) => { for (let i = from; i >= to; i--) { const tgt = this.ups[i]; this.copy.u.tSrc.value = this.mips[i].texture; this.copy.u.uK.value = ks(i); this._draw(this.copy, tgt, {}); if (i < from) { this.up.u.tSrc.value = this.ups[i + 1].texture; this.up.u.uPx.value.set(1 / this.ups[i + 1].width, 1 / this.ups[i + 1].height); this.up.u.uK.value = 1; this._draw(this.up, tgt); } } };
    pyr(6, 0, (i) => [1, 0.9, 0.7, 0.45, 0.25, 0.14, 0.08][i]);
    const f = this.film.u; f.tSrc.value = this.accum.texture; f.tBloom.value = this.ups[0].texture; f.tWide.value = this.mips[5].texture; f.uExp.value = L.exposure; f.uBloom.value = L.bloom; f.uWide.value = L.wide; f.uGrain.value = L.grain; f.uVig.value = L.vignette; f.uFrame.value = frame % 97; f.uRes.value.set(width, height); f.tFix.value = leds ? this.ledFix.texture : this.black;
    if (this.logo) { f.tLogo.value = this.logo.texture; f.uLogo.value = 1; const lh = this.logo.height ?? 0.09, lw = (lh * this.logo.aspect * height) / width; f.uLogoBox.value.set(1 - lw - 0.02, 0.03, lw, lh); } else f.uLogo.value = 0;
    r.setRenderTarget(null); r.render(this.film, this.cam);
    return this.stats;
  }
  /** Depth of field: spreads this sub-frame's solid scene over the patch its lens sample stands for (LENS_FILL_FRAG). this._lens = { focus, coc }. */
  _lensFill(set, tPos, q, seed) {
    const f = this.lensFill || (this.lensFill = this._full(LENS_FILL_FRAG, { tSrc: null, tPos: null, uPx: v2(), uFocus: 1, uCoc: 0, uFill: 0, uMax: 0, uSeed: 0 }));
    this.copy.u.tSrc.value = set.hdr.texture; this.copy.u.uK.value = 1; this._draw(this.copy, this.sceneCopy, {});   // the reflections of this sub-frame are done with it
    const u = f.u; u.tSrc.value = this.sceneCopy.texture; u.tPos.value = tPos; u.uPx.value.set(1 / set.W, 1 / set.H); u.uFocus.value = this._lens.focus; u.uCoc.value = this._lens.coc; u.uFill.value = fillShare(q.sub); u.uMax.value = fillMax(set.H); u.uSeed.value = seed;
    this._draw(f, set.hdr);
  }
  /**
   * Depth in metres along the view of the solid surface the last frame showed at a point of the picture (u, v: 0..1
   * from the top left), or null where there is only sky. Water (jets, spray, falls) is not in it. For "Focus here".
   */
  depthAt(u, v) {
    const g = this.main?.geo; if (!g) return null; const b = new Float32Array(4);
    this.renderer.readRenderTargetPixels(g, Math.max(0, Math.min(g.width - 1, Math.floor(u * g.width))), Math.max(0, Math.min(g.height - 1, Math.floor((1 - v) * g.height))), 1, 1, b);
    return b[3] > 0.1 && b[3] < 5000 ? b[3] : null;
  }
  setLogo(image) { if (!image) { this.logo = null; return; } const t = new THREE.Texture(image); t.needsUpdate = true; t.premultiplyAlpha = false; this.logo = { texture: t, aspect: image.width / image.height }; }
  dispose() { for (const t of this._rts || []) t.dispose(); this.smRT?.dispose(); this.sunRT?.dispose(); this.mediaTex?.dispose(); for (const e of this.ledList || []) e.tex?.dispose(); this.renderer.dispose(); }
}

const LENS_VERT = /* glsl */ `precision highp float; precision highp sampler2D; uniform sampler2D tLamp, tWaveB; uniform mat4 uVP; uniform vec2 uRes; uniform float uSeed; out vec2 vQ; flat out vec3 vC; out float vW;
void main(){ vec4 a=texelFetch(tLamp,ivec2(0,gl_InstanceID),0), c=texelFetch(tLamp,ivec2(1,gl_InstanceID),0), b=texelFetch(tLamp,ivec2(2,gl_InstanceID),0);
  if(b.x<=0.0){ gl_Position=vec4(2,2,2,1); return; }
  // Seen through the waves the lamp dances a little and is smeared over the sub-frames.
  vec2 s=textureLod(tWaveB,a.xz/3.1+fract(uSeed*0.37)*0.02,1.0).xy; vec3 p=vec3(a.x+s.x*0.18,max(a.y,0.015),a.z+s.y*0.18);
  vec4 k=uVP*vec4(p,1.0); float px=0.085*b.z*uRes.y*0.5*length(vec3(uVP[0][1],uVP[1][1],uVP[2][1]))/max(k.w,0.1); float e=1.0; if(px<1.3){ e=px*px/1.69; px=1.3; }
  vQ=position.xy; vC=c.rgb*e*7.0; vW=k.w; k.xy+=position.xy*vec2(1.0,0.72)*px*2.0/uRes*k.w*1.8; gl_Position=k; }`;
const LENS_FRAG = /* glsl */ `precision highp float; precision highp sampler2D; uniform sampler2D tPos; in vec2 vQ; flat in vec3 vC; in float vW; out vec4 outC;
void main(){ float r=dot(vQ,vQ); if(r>1.0||texelFetch(tPos,ivec2(gl_FragCoord.xy),0).w<vW-0.35) discard; outC=vec4(vC*exp(-r*4.5),0.0); }`;

/** Half-float red texture, linearly filtered (core WebGL2): the profile atlas. */
function halfTexture(data, w, h) {
  const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.needsUpdate = true; return t;
}
function tri() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; }
/** Radius (m) of the patch of pool a jet's own water falls back into: it widens with the height the water falls from. */
export function landRadius(heightM) { return 0.3 + 0.075 * Math.max(0, Math.min(16, Number(heightM) || 0)); }
/** The pool's light and stir map: [0] lamp light rgb + how far the waves are stirred (a), [1] where water lands (r): foam. */
function rt2(w, h) { return new THREE.WebGLRenderTarget(w, h, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); }
function rt(w, h, type = THREE.HalfFloatType) { return new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); }
/**
 * What a jet's share of the particles is measured against: the whole fountain, halved as often as
 * the running part still fits. So few jets are drawn densely, and counts change only at a halving.
 */
export function shareBase(total, active) { if (!(active > 0)) return 0; let W = Math.max(total, active); while (W / 2 >= active) W /= 2; return W; }
export function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
export { LAMP_DEPTH };
