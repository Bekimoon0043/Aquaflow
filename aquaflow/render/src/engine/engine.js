// AquaFlow Render engine: one show frame = the average of many jittered sub-frames in linear,
// floating-point light, then glare and film. Pure function of (scene, show time): no state is
// carried from frame to frame, so any frame can be rendered alone.
import * as THREE from "three";
import { WATER_VERT, WATER_FRAG, CHUNK, CHUNK_TEX_W, OUTLET_TEXELS } from "./waterShader.js";
import * as S from "./siteShaders.js";
import { createWavePatch } from "./waves.js";
import { buildFlowMap, flowBounds } from "@af/engineering/waterFlow.js";

export const QUALITY = {
  live:  { sub: 1,  stem: 90000,  drops: 30000,  mist: 5000,  mirror: 0.4, shadow: false, ao: false },
  draft: { sub: 4, share: 2,  stem: 160000, drops: 50000,  mist: 9000,  mirror: 0.5, shadow: false, ao: true },
  good:  { sub: 10, share: 5, stem: 190000, drops: 70000,  mist: 11000,  mirror: 0.6, shadow: true,  ao: true },
  final: { sub: 24, share: 4, stem: 220000, drops: 90000,  mist: 13000,  mirror: 0.75, shadow: true, ao: true },
};
export const LOOK = { exposure: 1, bloom: 0.075, wide: 0.03, air: 0.0035, mist: 1, reflect: 1, chop: 1, grain: 0.012, vignette: 0.35,
  site: [0.16, 0.15, 0.138], skyTop: [0.0012, 0.0016, 0.0024], skyLow: [0.0038, 0.0042, 0.0052], ground: [0.006, 0.005, 0.004],
  stars: 0.10, wind: [0.55, 0, 0.2], water: [0.030, 0.085, 0.095], floor: [0.10, 0.12, 0.12], depth: 0.6, shutter: 1 / 48, waterGain: 1, lampGain: 1 };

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

export class RenderEngine {
  constructor({ canvas, onLog = () => {} } = {}) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    const gl = r.getContext();
    for (const e of ["EXT_color_buffer_float", "OES_texture_float_linear", "EXT_float_blend"]) if (!gl.getExtension(e)) throw new Error(`This graphics card or driver has no ${e}; AquaFlow Render needs it.`);
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false;
    this.onLog = onLog; this.look = structuredClone(LOOK); this.cam = new THREE.Camera(); this.noise = noiseTexture();
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); this.black.needsUpdate = true;
    this.waveA = createWavePatch({ size: 17, wind: 3.2, rms: 0.085, seed: 3 }); this.waveB = createWavePatch({ size: 3.1, wind: 2.2, rms: 0.115, seed: 8 });
    const wt = (w) => { const t = new THREE.DataTexture(w.data, w.n, w.n, THREE.RGBAFormat, THREE.FloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; return t; };
    this.tWaveA = wt(this.waveA); this.tWaveB = wt(this.waveB);
    this.models = new THREE.Group(); this.geoScene = new THREE.Scene(); this.geoScene.add(this.models); this.poolScene = new THREE.Scene(); this.screenScene = new THREE.Scene(); this.sheetScene = new THREE.Scene(); this.sheets = []; this.mirrorH = 0; this.clipY = -1;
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
    this.lightPass = this._inst(S.LIGHT_VERT, S.LIGHT_FRAG, { tLights: null, tPos: null, tNor: null, tAlb: null, uVP: M(), uInvVP: M(), uCam: v3(), uRight: v3(), uUp: v3(), uMirror: 0, uMH: 0, uRes: v2(), uAir: 0, uSeed: 0, uShadow: 1, uStride: 1, uPhase: 0 }, add);
    this.glowPass = this._inst(S.GLOW_VERT, S.GLOW_FRAG, { tLamp: null, uBox: new THREE.Vector4() }, add);
    this.water = this._inst(WATER_VERT, WATER_FRAG, { tChunk: null, tOutlet: null, tHist: null, tLamp: null, tPos: null, tNoise: no, uVP: M(), uCam: v3(), uRes: v2(), uTime: 0, uShutter: 0.02, uHistRate: HIST_RATE, uHistW: HIST_W, uMirror: 0, uMH: 0, uSub: 0, uSubN: 1, uMistGain: 1, uWorkLight: 0.25, uWind: v3(), uAmbient: v3(), uBase: 0 }, over);
    this.lens = this._inst(LENS_VERT, LENS_FRAG, { tLamp: null, tPos: null, tWaveB: this.tWaveB, uVP: M(), uRes: v2(), uSeed: 0, uGain: 1 }, add);
    this.poolMat = this._mat(S.POOL_VERT, S.POOL_FRAG, { tMir: null, tMirPos: null, tWaveA: this.tWaveA, tWaveB: this.tWaveB, tGlow: null, tNoise: no, tScene: null, tPos: null, uVP: M(), uVPM: M(), uCam: v3(), uWater: v3(), uFloor: v3(), uBox: new THREE.Vector4(), uPatch: v2(this.waveA.size, this.waveB.size), uMH: 0, uSiteK: v3(), uTime: 0, uSeed: 0, uReflect: 1, uChop: 1, uDepth: 0.6, uSkyTop: v3(), uSkyLow: v3(), uStars: 0 }, { ...add, depthTest: true, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    this.copy = this._full(S.COPY_FRAG, { tSrc: null, uK: 1 }, add);
    this.down = this._full(S.DOWN_FRAG, { tSrc: null, uPx: v2() });
    this.up = this._full(S.UP_FRAG, { tSrc: null, uPx: v2(), uK: 1 }, add);
    this.film = this._full(S.FILM_FRAG, { tSrc: null, tBloom: null, tWide: null, tLogo: this.black, uExp: 1, uBloom: 0, uWide: 0, uGrain: 0, uVig: 0, uFrame: 0, uLogo: 0, uRes: v2(), uLogoBox: new THREE.Vector4() });
    this.tHist = dataTexture(HIST_W, 1); this.glowRT = rt(768, 768); this.lights = dataTexture(LIGHT_TEXELS, 1); this.histK = new Int32Array(HIST_W).fill(-1);
  }

  _resize(w, h, ms) {
    const key = `${w}x${h}x${ms}`; if (key === this._size) return; this._size = key;
    for (const t of this._rts || []) t.dispose();
    const g = (W, H) => { const d = new THREE.DepthTexture(W, H, THREE.UnsignedIntType), geo = new THREE.WebGLRenderTarget(W, H, { count: 4, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: d }); geo.textures[0].type = THREE.FloatType; const hdr = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthTexture: d }); return { geo, hdr, W, H, air: rt(Math.ceil(W / 4), Math.ceil(H / 4)) }; };
    this.main = g(w, h); this.mir = g(Math.max(64, Math.round(w * ms)), Math.max(64, Math.round(h * ms)));
    this.accum = rt(w, h, THREE.FloatType); this.mips = []; for (let i = 1; i <= 7; i++) this.mips.push(rt(Math.max(2, w >> i), Math.max(2, h >> i)));
    this.ups = this.mips.map((m) => rt(m.width, m.height)); this.sceneCopy = rt(w, h);
    this._rts = [this.sceneCopy, this.main.geo, this.main.hdr, this.mir.geo, this.mir.hdr, this.main.air, this.mir.air, this.accum, ...this.mips, ...this.ups];
  }

  /** scene: see project.js buildRenderScene(). */
  setScene(sc) {
    this.sc = sc; this.histK.fill(-1);
    this.tHist.dispose(); this.tHist = dataTexture(HIST_W, Math.max(1, sc.rows.length));
    this.tLamp?.dispose(); this.tLamp = dataTexture(3, Math.max(1, sc.lamps.length + (sc.stirs || []).length));
    this.lights.dispose(); this.maxLights = Math.max(8, sc.lamps.length + sc.jets.length + sc.spots.length + sc.streetLamps.length + sc.flames.length + (sc.glows || []).length); this.lights = dataTexture(LIGHT_TEXELS, this.maxLights);
    // Water drawn over the site: every site material reads the flow map and wets what lies under a flow.
    this.flowMap?.a.dispose(); this.flowMap?.b.dispose(); this.flowMap?.k.dispose(); this.flowMap = flowMapTextures(sc.flows, Math.min(8192, this.renderer.capabilities.maxTextureSize));
    this.models.clear(); if (sc.models) this.models.add(sc.models); this.models.traverse((o) => { if (o.isMesh) this._siteMaterial(o); });
    for (const o of [...(this.env || [])]) this.geoScene.remove(o); this.env = [];
    for (const m of sc.envMeshes || []) { this._siteMaterial(m); this.geoScene.add(m); this.env.push(m); }
    // Every pool at its own water level, every river as its sloping ribbon; reflections are about the main pool.
    this.poolScene.clear(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, big = -1, lo = 1e9; this.mirrorH = 0;
    const surface = (g, outline) => {
      const a = new THREE.Mesh(g, this.poolMat); a.frustumCulled = false; this.poolScene.add(a);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0 })); m.userData.kind = 9; this._siteMaterial(m); this.geoScene.add(m); this.env.push(m);
      for (const p of outline) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    };
    for (const b of sc.basins) {
      const sh = new THREE.Shape(b.outer.map((p) => v2(p.x, -p.z))); for (const h of b.holes || []) sh.holes.push(new THREE.Path(h.map((p) => v2(p.x, -p.z))));
      const lv = b.level || 0, g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.translate(0, lv, 0);
      const n = g.attributes.position.count; g.setAttribute("aFlow", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("aFoam", new THREE.BufferAttribute(new Float32Array(n), 1));
      const area = Math.abs(THREE.ShapeUtils.area(sh.getPoints())); if (area > big) { big = area; this.mirrorH = lv; } lo = Math.min(lo, lv);
      surface(g, b.outer);
    }
    for (const r of sc.rivers || []) { surface(r.geometry, r.outline); const ys = r.geometry.attributes.position.array; for (let i = 1; i < ys.length; i += 3) lo = Math.min(lo, ys[i]); }
    this.clipY = (lo < 1e9 ? lo : 0) - 0.05;
    this.box = new THREE.Vector4(x0 - 1, z0 - 1, x1 - x0 + 2, z1 - z0 + 2);
    // light under the water: about 4.5 cm a texel, however large the site
    const gn = Math.min(2048, Math.max(768, Math.ceil(Math.max(this.box.z, this.box.w) / 0.045))); if (this.glowRT.width !== gn) { this.glowRT.dispose(); this.glowRT = rt(gn, gn); }
    this.screenScene.clear(); this.screens = [];
    for (const s of sc.screens || []) {
      const g = new THREE.PlaneGeometry(s.width, s.height); g.translate(0, s.height / 2, 0);
      const m = new THREE.Mesh(g, this._mat(S.SCREEN_VERT, S.SCREEN_FRAG, { tPic: s.texture || this.black, tNoise: this.noise, tPos: null, uVP: new THREE.Matrix4(), uMirror: 0, uMH: 0, uTime: 0, uLevel: 0, uGain: s.gain ?? 2.3, uAspect: s.width / s.height, uTint: v3() }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
      m.position.set(s.x, s.y ?? 0.02, s.z); m.rotation.y = s.rotation || 0; m.frustumCulled = false; this.screenScene.add(m); this.screens.push({ ...s, mesh: m });
    }
    this.sheetScene.clear(); this.sheets = [];
    for (const sh of sc.sheets || []) { const mesh = this._sheet(sh, sc.lamps); this.sheetScene.add(mesh); this.sheets.push({ ...sh, mesh }); }
    // lamps that each jet's spray catches besides its own: the 4 nearest
    for (const j of sc.jets) j.near = sc.lamps.map((l, i) => [i, Math.hypot(l.x - j.x, l.z - j.z)]).filter(([i, d]) => i !== j.lamp && d < 7).sort((a, b) => a[1] - b[1]).slice(0, 4).map(([i]) => i);
  }

  /** A fall or a wall film: lip points × rows down the drop, shaped in the vertex shader. */
  _sheet(sh, lamps) {
    const P = sh.lip, n = P.length, rows = sh.kind === 0 ? 28 : 16, pos = [], N = [], US = [], idx = []; let u = 0;
    for (let i = 0; i < n; i++) {
      if (i) u += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z);
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = (dz / l) * sh.side, nz = (-dx / l) * sh.side;
      for (let r = 0; r <= rows; r++) { const s = (r / rows) ** 1.25; pos.push(P[i].x, sh.level, P[i].z); N.push(nx, nz); US.push(u, s); }
    }
    for (let i = 0; i < n - 1; i++) for (let r = 0; r < rows; r++) { const a = i * (rows + 1) + r, b = a + rows + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aN", new THREE.Float32BufferAttribute(N, 2)); g.setAttribute("aUS", new THREE.Float32BufferAttribute(US, 2)); g.setIndex(idx);
    // the lamps that light it: nearest to any lip point, under or beside the falling water
    const near = lamps.map((l, i) => [i, Math.min(...P.map((p) => Math.hypot(l.x - p.x, l.z - p.z)))]).filter(([, d]) => d < 9).sort((a, b) => a[1] - b[1]).slice(0, 8).map(([i]) => i);
    const m = new THREE.Mesh(g, this._mat(S.SHEET_VERT, S.SHEET_FRAG, { tPos: null, tNoise: this.noise, tLamp: null, uVP: new THREE.Matrix4(), uCam: v3(), uSite: v3(), uMirror: 0, uMH: 0, uKind: sh.kind, uStyle: sh.style, uDrop: sh.drop, uV0: sh.v, uLevel: 1, uTime: 0, uLen: u, uLampIdx: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => near[k] ?? -1) }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    m.frustumCulled = false; return m;
  }

  _siteMaterial(o) {
    if (o.userData.afr) return; o.userData.afr = true; o.frustumCulled = false; o.castShadow = o.receiveShadow = false;
    // A see-through water film a model carries for the Studio's 3D view (material extras.aquaflowFilm): left out here, this engine draws that water itself (props.waterFlow).
    if ([].concat(o.material).some((m) => m?.userData?.aquaflowFilm)) { o.visible = false; return; }
    const conv = (m) => {
      const kind = o.userData.kind ?? (/grass|lawn/i.test(m.name) ? 2 : /paving|pavement/i.test(m.name) && !m.map ? 1 : /concrete|render|stone|plaster/i.test(m.name) && !m.map ? 3 : 0);
      const b = new THREE.Vector3(m.color?.r ?? 1, m.color?.g ?? 1, m.color?.b ?? 1), e = m.emissive ? v3([m.emissive.r, m.emissive.g, m.emissive.b]).multiplyScalar(m.emissiveIntensity ?? 1) : v3();
      // AquaFlow's loader adds a "night fill" (the model's own map as a faint emission). Here real light does that.
      const fill = (m.emissiveMap && m.emissiveMap === m.map) || (!m.map && !m.emissiveMap && (m.emissiveIntensity ?? 1) < 1 && m.emissive?.equals(m.color)); const uvM = new THREE.Matrix3(); if (m.map) { m.map.updateMatrix(); uvM.copy(m.map.matrix); }
      const wf0 = o.userData.waterFlow, wf = wf0 && (!wf0.materials || wf0.materials.includes(m.name)) ? wf0 : null;
      // Molten rock: "lake" (a lava lake, sized from the mesh) or "flow" (lava running down a slope).
      const lavaKind = m.userData?.aquaflowLava || (/lava lake/i.test(m.name) ? "lake" : /lava (flow|fissure|stream)/i.test(m.name) ? "flow" : null), lavaC = v3();
      if (lavaKind === "lake") { const bb = new THREE.Box3().setFromObject(o); lavaC.set((bb.min.x + bb.max.x) / 2, (bb.min.z + bb.max.z) / 2, Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2); }
      const mat = this._mat(S.GEO_VERT, S.GEO_FRAG, { uVP: new THREE.Matrix4(), uCam: v3(), uMirror: 0, uMH: 0, uClip: 0, uWet: 0, uFlowSpeed: wf ? wf.speed : 0, uFlowC: wf?.radial ? v3([wf.radial.x, wf.radial.z, 1]) : v3(), uLava: lavaKind === "lake" ? 1 : lavaKind === "flow" ? 2 : 0, uPool: wf?.pools?.includes(m.name) ? 1 : 0, uLavaC: lavaC, uTime: 0, uUvM: uvM, uColor: b, uEmis: fill ? v3() : e, uRough: m.roughness ?? 0.8, uKind: kind, uHasMap: m.map ? 1 : 0, uHasEm: !fill && m.emissiveMap ? 1 : 0, uHasN: m.normalMap ? 1 : 0, uNScale: m.normalScale?.x ?? 1, uCut: m.alphaTest || (m.transparent && m.map ? 0.4 : 0.02), map: m.map || this.black, emap: m.emissiveMap || this.black, nmap: m.normalMap || this.black, tNoise: this.noise, tFlowA: this.flowMap?.a || this.black, tFlowB: this.flowMap?.b || this.black, tFlowK: this.flowMap?.k || this.black, uFlowBox: this.flowMap?.box || NO_FLOW }, { depthTest: true, depthWrite: true, defines: o.geometry.attributes.color ? { VCOL: 1 } : {}, vertexColors: !!o.geometry.attributes.color });
      (this.geoMats || (this.geoMats = new Set())).add(mat); if (wf) mat.userData.wet = wf; return mat;
    };
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    if (!o.geometry.attributes.uv) o.geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 2), 2));
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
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
      const k = (l.steady ? 1 : source.level(l.id, t)) * L.lampGain * (l.gain ?? 1), H = l.H; lin((!l.steady && source.color(l.id, t)) || l.color); const p = k * (l.jet >= 0 ? 0.85 + 0.02 * Math.min(H, 40) : 0.55);
      const w = l.jet >= 0 ? jl(jets[l.jet], t) : 0; l.now = [hex.r * p, hex.g * p, hex.b * p]; l.water = w;
      d.set([l.x, l.y, l.z, H, ...l.now, 1, k > 0.003 ? (l.jet >= 0 ? 2.2 + 0.35 * Math.min(H, 14) : 0.9) : 0, Math.min(1.5, w * (0.35 + 0.10 * Math.min(12, H))), l.jet >= 0 ? 1 : 0.55, 0], i * 12);
    });
    // A lit jet is itself a lamp: white water scatters its light onto everything round it.
    jets.forEach((j) => {
      const lp = lamps[j.lamp]; if (!lp || j.virtual) return; const w = jl(j, t); if (w < 0.02) { if (lp.now[0] + lp.now[1] + lp.now[2] > 0.02 && lp.jet >= 0 && jets[lp.jet] === j) { const e = 0.35; put(lp.x, 0.1, lp.z, 3.5, lp.now[0] * e, lp.now[1] * e, lp.now[2] * e, 0, [0, 1, 0], 0, 0, 0, 0, 0.25); } return; }
      const h = j.H * w, e = (0.55 + 0.42 * Math.min(h, 22)) * (j.outletCount > 4 ? 1.5 : 1);
      put(j.x, j.y + Math.min(0.25 + h * 0.3, 5), j.z, Math.min(42, 3.5 + 3.1 * h), lp.now[0] * e, lp.now[1] * e, lp.now[2] * e, 0, [0, 1, 0], 0, 0, Math.min(8, h * 0.55), h > 1.2 ? 1 : 0, 0.35);
    });
    // Spots. A design light (s.design) has power = cd × dimmer × RENDER_PER_CD and an elliptical beam across its right axis.
    for (const s of spots) {
      const k = (s.steady ? 1 : source.level(s.id, t)) * L.lampGain; if (k < 0.003) continue; lin((!s.steady && source.color(s.id, t)) || s.color); let dir = s.dir, right = s.right;
      if (s.moving) { const a = (source.pan(s.id, t) * Math.PI) / 180, b = (source.tilt(s.id, t) * Math.PI) / 180; dir = [Math.sin(b) * Math.cos(a + s.rot), Math.cos(b), Math.sin(b) * Math.sin(a + s.rot)]; right = [-Math.sin(a + s.rot), 0, Math.cos(a + s.rot)]; }
      const e = k * s.power;
      if (s.design) put(s.x, s.y, s.z, s.range, hex.r * e, hex.g * e, hex.b * e, 2, dir, Math.cos(s.half * 0.82), Math.cos(s.half), 0, 1, 0.15, [right[0], right[1], right[2], s.tanA, s.tanB, s.soft, 0, 0]);
      else put(s.x, s.y, s.z, s.range, hex.r * e, hex.g * e, hex.b * e, 1, dir, Math.cos(s.half * 0.82), Math.cos(s.half), 0, 1, 0.15);
    }
    // Glows: light from something that burns or glows by itself (lava, embers), flickering.
    for (const g of this.sc.glows || []) { const f = 1 + (g.flicker ?? 0.2) * (0.55 * Math.sin(t * 6.1 + g.x * 3) * Math.sin(t * 2.3 + g.z) + 0.45 * Math.sin(t * 13.7 + g.x + g.z * 2)); put(g.x, g.y, g.z, g.range || 8, g.rgb[0] * f, g.rgb[1] * f, g.rgb[2] * f, 0, [0, 1, 0], 0, 0, 0, g.shadow === false ? 0 : 1, g.size ?? 0.5); }
    for (const s of streetLamps) put(s.x, s.y, s.z, s.range || 14, ...s.rgb, s.dir ? 1 : 0, s.dir || [0, -1, 0], 0.75, 0.2, 0, 1, 0.2);
    for (const f of flames) { const k = source.level(f.id, t); if (k < 0.01) continue; const fl = 0.8 + 0.2 * Math.sin(t * 23 + f.x * 7) * Math.sin(t * 37.1 + f.z); const e = 5 * f.H * k * fl; put(f.x, f.y + 0.5 * f.H * k, f.z, 5 + 5 * f.H, e, e * 0.38, e * 0.08, 0, [0, 1, 0], 0, 0, f.H * k * 0.6, 1, 0.4); }
    (this.sc.stirs || []).forEach((s, k) => d.set([s.x, 0, s.z, 1, 0, 0, 0, 1, s.r, s.k * Math.max(0, Math.min(1, s.level01(t))), 0, 0], (lamps.length + k) * 12));
    this.tLamp.needsUpdate = true; this.lights.needsUpdate = true; this.nLights = n;
  }

  /** Outlets with water in the air now, and how many particles each gets. */
  _emitters(t, q, all = false) {
    const { jets, flames, outletsFor } = this.sc, rows = [], cls = [[], [], [], []];
    const push = (j, ji, ou, k, n) => {
      const H = Math.max(0.15, j.H), flag = ou.sheet ? 1 : j.kind === "mist" ? 2 : j.blast ? 3 : 0, lamp = j.lamp >= 0 ? j.lamp : -1;
      const foam = ou.foam || j.foam ? 1 : 0, spread = j.blast ? Math.max(0.07, ou.spread) : ou.spread;
      const rad = j.stemM ? j.stemM / 2 : j.blast ? 0.14 + 0.004 * H : foam ? 0.028 + 0.016 * Math.min(H, 4) : (0.009 + 0.0018 * Math.min(H, 30)) * (n > 6 && !ou.sheet ? 0.8 : 1);
      const near = [0, 1, 2, 3].map((i) => j.near?.[i] ?? -1), row = rows.length; const g = this.look.waterGain * (ou.sheet ? 0.30 : 1);
      rows.push([j.x, j.y, j.z, ji, ou.th || 0, ou.ph || 0, spread, j.rot, H, lamp, rad, flag, k, n, ou.splay || 0, j.swing ? 0.22 : 0, g, foam, (ou.mist ? 1.6 / n : 1 / n) * (H > 1.6 || j.kind === "mist" ? 1 : 0.0) * (n > 6 ? 0.6 : 1) * (j.mistK ?? 1), j.swing ? 1 : 0, ...near, j.water ?? 0, j.hideFall ? 1 : 0, 0, 0]);
      const w = Math.min(5, Math.max(0.55, H / 5)) * (ou.sheet ? 0.5 : 1) * (foam ? 1.9 : 1) * (j.weight ?? 1);
      if (j.kind !== "mist") { cls[0].push([row, w]); cls[1].push([row, w * (foam ? 0.5 : 1)]); }
      if (H > 1.6 || j.kind === "mist") cls[2].push([row, ((j.kind === "mist" ? 6 : Math.min(8, 0.6 + H / 5)) / n ** 0.75) * (j.weight ?? 1)]);
    };
    jets.forEach((j, ji) => { if (!all) { const air = 2 * Math.sqrt((2 * j.H) / 9.81) + Math.min(6, 1.6 + 0.17 * j.H); if (this._recent(ji, t, Math.min(KEEP_S, air)) < 0.01) return; } const os = outletsFor(j, t); os.forEach((o, k) => push(j, ji, o, k, os.length)); });
    flames.forEach((f) => { const ji = f.row; if (!all && this._recent(ji, t, 1.5) < 0.01) return; const row = rows.length; rows.push([f.x, f.y, f.z, ji, 0, 0, 0, 0, f.H, -1, 0.05, 0, 0, 1, 0, 0, 1, 0, 0, 0, -1, -1, -1, -1, f.water ?? 0, 0, 0, 0]); cls[3].push([row, 1]); });
    // Shares are of the whole fountain, not of what runs now: a jet keeps its particles when others start or stop.
    if (all) return cls.map((l) => l.reduce((a, e) => a + e[1], 0));
    const total = this.sc.weights || (this.sc.weights = this._emitters(t, q, true));
    const budget = [q.stem, q.drops, q.mist, Math.min(6000, flames.length * 512)], chunks = [];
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
    for (const m of this.geoMats || []) { const u = m.uniforms; u.uVP.value = vp; u.uCam.value = cam; u.uMirror.value = mirror; u.uMH.value = this.mirrorH; u.uClip.value = this.clipY; u.uTime.value = t; u.tFlowA.value = fm?.a || this.black; u.tFlowB.value = fm?.b || this.black; u.tFlowK.value = fm?.k || this.black; u.uFlowBox.value = fm?.box || NO_FLOW; if (m.userData.wet) u.uWet.value = m.userData.wet.amount * Math.max(0, Math.min(1, m.userData.wet.level(t))); }
    r.setRenderTarget(set.geo); const gl = r.getContext(); r.state.buffers.depth.setMask(true); r.state.buffers.color.setMask(true);
    r.setClearColor(0, 0); r.clear(true, true, false); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 1e4]); r.render(this.geoScene, this.cam);
    const set4 = (u) => { u.tPos.value = g[0]; u.tNor && (u.tNor.value = g[1]); u.tAlb && (u.tAlb.value = g[2]); u.tEmi && (u.tEmi.value = g[3]); u.uVP.value = vp; u.uCam.value = cam; u.uRes.value = res; u.uSeed && (u.uSeed.value = seed); };
    const b = this.base.u; set4(b); b.uInvVP.value = inv; b.uSite.value.fromArray(L.site); b.uGround.value.fromArray(L.ground); b.uTime.value = t; b.uAO.value = q.ao && !mirror ? 1 : 0; this._sky(b);
    if (mirror) b.uVP.value = vp; this._draw(this.base, set.hdr);
    const l = this.lightPass.u; set4(l); l.tLights.value = this.lights; l.uInvVP.value = inv; l.uMirror.value = mirror; l.uMH.value = this.mirrorH; l.uAir.value = 0; l.uShadow.value = q.shadow && !mirror ? 1 : 0; const f = this._axes; l.uRight.value = f.r; l.uUp.value = f.u; 
    // Every sub-frame takes another share of the lamps, that much brighter: the average is exact, the work a fraction.
    const K = q.share || 1, ph = (mirror ? i / 2 : i) % K; l.uStride.value = K; l.uPhase.value = ph; this.lightPass.g.instanceCount = Math.max(0, Math.ceil((this.nLights - ph) / K)); this._draw(this.lightPass, set.hdr);
    if (L.air > 0) { l.uAir.value = L.air; l.uRes.value = v2(set.air.width, set.air.height); this._draw(this.lightPass, set.air, {}); this.copy.u.tSrc.value = set.air.texture; this.copy.u.uK.value = 1; this._draw(this.copy, set.hdr); }
    if (!mirror) {
      // the lit scene so far, for reflections of water that is not on the mirror plane
      this.copy.u.tSrc.value = set.hdr.texture; this.copy.u.uK.value = 1; this._draw(this.copy, this.sceneCopy, {});
      const p = this.poolMat.uniforms; p.tScene.value = this.sceneCopy.texture; p.tPos.value = g[0]; p.tMir.value = this.mir.hdr.texture; p.tMirPos.value = this.mir.geo.textures[0]; p.tGlow.value = this.glowRT.texture; p.uVP.value = vp; p.uVPM.value = this._vpm; p.uCam.value = cam; p.uMH.value = this.mirrorH; p.uSiteK.value.fromArray(L.site); p.uWater.value.fromArray(L.water); p.uFloor.value.fromArray(L.floor); p.uBox.value = this.box; p.uTime.value = t; p.uSeed.value = seed; p.uReflect.value = L.reflect; p.uChop.value = L.chop; p.uDepth.value = L.depth; this._sky(p); this._draw(this.poolScene, set.hdr);
      const e = this.lens.u; e.tLamp.value = this.tLamp; e.tPos.value = g[0]; e.uVP.value = vp; e.uRes.value = res; e.uSeed.value = seed; this.lens.g.instanceCount = this.sc.lamps.length; this._draw(this.lens, set.hdr);
    }
    for (const s of this.screens) { const u = s.mesh.material.uniforms, lv = s.level(t); s.mesh.visible = lv > 0.01; if (!s.mesh.visible) continue; u.uVP.value = vp; u.uMirror.value = mirror; u.uMH.value = this.mirrorH; u.uTime.value = t; u.uLevel.value = lv; u.tPos.value = g[0]; u.tPic.value = s.picture ? s.picture(t) || this.black : s.texture || this.black; u.uTint.value.fromArray(s.tint || [1, 0.62, 0.16]); }
    if (this.screens.length) this._draw(this.screenScene, set.hdr);
    for (const sh of this.sheets) { const u = sh.mesh.material.uniforms, lv = Math.max(0, Math.min(1, sh.level01(t))); sh.mesh.visible = lv > 0.01; if (!sh.mesh.visible) continue; u.uVP.value = vp; u.uMirror.value = mirror; u.uMH.value = this.mirrorH; u.uTime.value = t; u.uLevel.value = lv; u.tPos.value = g[0]; u.tLamp.value = this.tLamp; u.uCam.value = cam; u.uSite.value.set(L.site[0] * 0.5, L.site[1] * 0.5, L.site[2] * 0.5); }
    if (this.sheets.length) this._draw(this.sheetScene, set.hdr);
    const w = this.water.u; set4(w); w.tChunk.value = this.tChunk; w.tOutlet.value = this.tOutlet; w.tHist.value = this.tHist; w.tLamp.value = this.tLamp; w.uTime.value = t; w.uShutter.value = L.shutter; w.uMirror.value = mirror; w.uMH.value = this.mirrorH; w.uSub.value = i; w.uSubN.value = q.sub; w.uMistGain.value = L.mist * 1.1; w.uWind.value.fromArray(L.wind); w.uAmbient.value.set(L.site[0] * 0.10 + 0.002, L.site[1] * 0.10 + 0.002, L.site[2] * 0.10 + 0.003); 
    // In slices: one long submission on a slow card makes Windows reset the graphics driver.
    const gl2 = r.getContext(); for (let at = 0; at < this.nWater; at += SLICE) { w.uBase.value = at; this.water.g.instanceCount = Math.min(SLICE, this.nWater - at); this._draw(this.water, set.hdr); gl2.flush(); }
  }
  _sky(u) { const L = this.look; u.uSkyTop.value.fromArray(L.skyTop); u.uSkyLow.value.fromArray(L.skyLow); u.uStars.value = L.stars; u.uTime.value = this._t; }

  /**
   * Render show time t into the canvas. camera: { position, target, fov, roll? }.
   * `yieldEvery` lets the window stay responsive between sub-frames.
   */
  async renderFrame(t, camera, { width, height, quality = "good", frame = 0, pause = null } = {}) {
    const q = typeof quality === "string" ? QUALITY[quality] : quality, r = this.renderer, L = this.look; this._t = t; r.info.reset();
    r.setPixelRatio(1); r.setSize(width, height, false); this._resize(width, height, q.mirror);
    this._history(t); this._lamps(t); this._emitters(t, q);
    this.waveA.update(t); this.waveB.update(t); this.tWaveA.needsUpdate = this.tWaveB.needsUpdate = true;
    const gp = this.glowPass.u; gp.tLamp.value = this.tLamp; gp.uBox.value = this.box; this.glowPass.g.instanceCount = this.sc.lamps.length + (this.sc.stirs || []).length; this._draw(this.glowPass, this.glowRT, {});
    const pc = new THREE.PerspectiveCamera(camera.fov || 50, width / height, 0.15, 2000), pos = v3([camera.position.x, camera.position.y, camera.position.z]);
    pc.position.copy(pos); pc.lookAt(camera.target.x, camera.target.y, camera.target.z); if (camera.roll) pc.rotateZ((camera.roll * Math.PI) / 180); pc.updateMatrixWorld(true);
    const view = pc.matrixWorldInverse.clone(), e = pc.matrixWorld.elements; this._axes = { r: v3([e[0], e[1], e[2]]), u: v3([e[4], e[5], e[6]]) };
    this._draw(this.copy.empty || (this.copy.empty = new THREE.Scene()), this.accum, {});
    for (let i = 0; i < q.sub; i++) {
      const jx = halton(i + 1, 2) - 0.5, jy = halton(i + 1, 3) - 0.5, P = pc.projectionMatrix.clone(); P.elements[8] += (jx * 2) / width; P.elements[9] += (jy * 2) / height;
      const mirror = i % 2 === 0, vp = P.clone().multiply(view), M = pc.projectionMatrix.clone(); M.elements[0] /= 1.15; M.elements[5] /= 1.15; const vpm = M.multiply(view); this._vpm = vpm;
      const seed = (i * 0.7548 + frame * 0.569) % 61 + i;
      // The mirrored scene is seen through the waves: a new one every second sub-frame is plenty.
      if (mirror) this._view(this.mir, vpm, pos, 1, q, t, seed, i); this._view(this.main, vp, pos, 0, q, t, seed, i);
      this.copy.u.tSrc.value = this.main.hdr.texture; this.copy.u.uK.value = 1 / q.sub; this._draw(this.copy, this.accum);
      if (pause) await pause(i);
    }
    let src = this.accum.texture, sw = width, sh = height;
    for (const m of this.mips) { this.down.u.tSrc.value = src; this.down.u.uPx.value.set(1 / sw, 1 / sh); this._draw(this.down, m, {}); src = m.texture; sw = m.width; sh = m.height; }
    const pyr = (from, to, ks) => { for (let i = from; i >= to; i--) { const tgt = this.ups[i]; this.copy.u.tSrc.value = this.mips[i].texture; this.copy.u.uK.value = ks(i); this._draw(this.copy, tgt, {}); if (i < from) { this.up.u.tSrc.value = this.ups[i + 1].texture; this.up.u.uPx.value.set(1 / this.ups[i + 1].width, 1 / this.ups[i + 1].height); this.up.u.uK.value = 1; this._draw(this.up, tgt); } } };
    pyr(6, 0, (i) => [1, 0.9, 0.7, 0.45, 0.25, 0.14, 0.08][i]);
    const f = this.film.u; f.tSrc.value = this.accum.texture; f.tBloom.value = this.ups[0].texture; f.tWide.value = this.mips[5].texture; f.uExp.value = L.exposure; f.uBloom.value = L.bloom; f.uWide.value = L.wide; f.uGrain.value = L.grain; f.uVig.value = L.vignette; f.uFrame.value = frame % 97; f.uRes.value.set(width, height);
    if (this.logo) { f.tLogo.value = this.logo.texture; f.uLogo.value = 1; const lh = this.logo.height ?? 0.09, lw = (lh * this.logo.aspect * height) / width; f.uLogoBox.value.set(1 - lw - 0.02, 0.03, lw, lh); } else f.uLogo.value = 0;
    r.setRenderTarget(null); r.render(this.film, this.cam);
    return this.stats;
  }
  setLogo(image) { if (!image) { this.logo = null; return; } const t = new THREE.Texture(image); t.needsUpdate = true; t.premultiplyAlpha = false; this.logo = { texture: t, aspect: image.width / image.height }; }
  dispose() { for (const t of this._rts || []) t.dispose(); this.renderer.dispose(); }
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

function tri() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; }
function rt(w, h, type = THREE.HalfFloatType) { return new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); }
/**
 * What a jet's share of the particles is measured against: the whole fountain, halved as often as
 * the running part still fits. So few jets are drawn densely, and counts change only at a halving.
 */
export function shareBase(total, active) { if (!(active > 0)) return 0; let W = Math.max(total, active); while (W / 2 >= active) W /= 2; return W; }
export function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
export { LAMP_DEPTH };
