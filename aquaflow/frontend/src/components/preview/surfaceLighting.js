/**
 * surfaceLighting.js — fixture light on buildings, models and the ground, in lux.
 *
 * The water already has its light field (fixtureLightField.js). This does the same for the
 * solid world: every light (emitters of engineering/lightDesign.js: peak candela, round or
 * elliptical beam, soft edge) is packed into a float texture, binned into a 2D cluster grid
 * over the site (fixtureLightField.buildClusters), and evaluated per fragment of every
 * lit material (MeshStandard / Physical / Lambert / Phong) through onBeforeCompile:
 *
 *     E_rgb = Σ  cd_rgb · beam(θ) · max(0, n·l) / max(d², NEAR_D2) · window(d)     (lux)
 *
 * In the normal view the surface gains  albedo · E_rgb · uDLGain  (Lambertian, diffuse only).
 *
 * Three refinements, each per emitter (row 4 of the texture):
 *   • measured light (IES / LDT): beam(θ) is the file's distribution, from a profile atlas
 *     (photometry.js grid layout; the same lookup as photometry.profileFactor);
 *   • shadows: each light (fixture id, up to DL_SHADOW_MAX) has a tile in a shadow atlas holding the
 *     distance from the light to the nearest solid surface (stored as 1 / (1 + d), 0 = nothing); a
 *     surface farther than that is in shadow. Tiles are drawn again only when a light or the scene moves;
 *   • projectors: a light whose beam is a picture (image or video tile of a media atlas): the
 *     rectangle tanA × tanB around the aim, coloured by the picture. In the lux view the surface shows the false
 * colour of E (log scale minLux..maxLux) with contour lines at 1-2-5 steps, so the numbers
 * the lux meter reads (lightDesign.illuminanceAt) are the colours on screen.
 */
import { buildClusters } from "./fixtureLightField.js";
import { NEAR_D2, LUMA, FALSE_COLOR_STOPS } from "../../engineering/lightDesign.js";
import { PROFILE_NG, PROFILE_NC } from "../../engineering/photometry.js";

export const MAX_SURFACE_EMITTERS = 1024;
// 0 pos+range, 1 dir+tanA, 2 rgb cd+tanB, 3 right+soft, 4 profile slot, shadow tile, shadow tan, media slot, 5 shadow origin
export const DL_ROWS = 6;
export const DL_MAX_PROFILES = 32;
export const DL_SHADOW_ATLAS = 2048;
export const DL_SHADOW_TILE = 256;
export const DL_SHADOW_MAX = (DL_SHADOW_ATLAS / DL_SHADOW_TILE) ** 2;   // 64 lights with shadows
/** Widest shadow frustum (half angle, degrees): light beyond it on a surface is not shadowed. */
export const DL_SHADOW_MAX_HALF = 75;
/** The fixture's own housing must not shadow it: the shadow camera starts this far out (m). */
export const DL_SHADOW_NEAR = 0.25;
export const DL_MEDIA_ATLAS = 2048;
export const DL_MEDIA_TILES = 4;                                           // 4 × 4 pictures of 512 px
export const DL_SHADOW_LAYER = 30;
export const DL_CLUSTER_DIM = 32;
export const DL_CLUSTER_K = 16;
/** Lux → display radiance for a Lambertian surface at the night exposure: 100 lx on a 0.5 albedo ≈ 0.8. */
export const DEFAULT_LUX_GAIN = 0.016;

const glslStops = FALSE_COLOR_STOPS.map(([p, c], i) => `  if (t <= ${p.toFixed(3)}) return mix(prev, vec3(${c.map((v) => v.toFixed(3)).join(", ")}), ${i ? `(t - ${FALSE_COLOR_STOPS[i - 1][0].toFixed(3)}) / ${(p - FALSE_COLOR_STOPS[i - 1][0]).toFixed(3)}` : "1.0"});\n  prev = vec3(${c.map((v) => v.toFixed(3)).join(", ")});`).join("\n");

export const SURFACE_LIGHT_GLSL = /* glsl */ `
uniform sampler2D uDLTex;
uniform sampler2D uDLCluster;
uniform vec4  uDLBounds;
uniform float uDLDim;
uniform int   uDLCount;
uniform float uDLGain;
uniform float uDLMode;       // 0 light, 1 lux view
uniform vec2  uDLLuxRange;   // min, max lux of the false colour
uniform sampler2D uDLProfiles;
uniform sampler2D uDLShadow;
uniform float uDLShadowOn;
uniform sampler2D uDLMedia;
varying vec3 vDLWorldPos;

vec4 dlTexel(float idx, float row){
  return texture2D(uDLTex, vec2((idx + 0.5) / ${MAX_SURFACE_EMITTERS}.0, (row + 0.5) / ${DL_ROWS}.0));
}

/** Measured intensity (0..1 of peak) toward ld: photometry.profileFactor on the GPU. */
float dlProfile(float slot, vec3 ld, vec3 dir, vec3 right, vec3 up){
  float c = clamp(dot(ld, dir), -1.0, 1.0);
  float x = sqrt(acos(c) / 3.14159265) * ${PROFILE_NG - 1}.0 + 0.5;
  float C = fract(atan(dot(ld, up), dot(ld, right)) / 6.28318531 + 1.0);
  float y = slot * ${PROFILE_NC + 1}.0 + C * ${PROFILE_NC}.0 + 0.5;
  return texture2D(uDLProfiles, vec2(x / ${PROFILE_NG}.0, y / ${(PROFILE_NC + 1) * DL_MAX_PROFILES}.0)).r;
}

/** Share of the light reaching p (1 lit, 0 in shadow), 2×2 taps in the light's tile. */
float dlShadow(float tile, float tanS, vec3 o, vec3 p, vec3 dir, vec3 right, vec3 up){
  if (uDLShadowOn < 0.5 || tile < 0.0) return 1.0;
  vec3 v = p - o;
  float z = dot(v, dir);
  if (z <= ${DL_SHADOW_NEAR.toFixed(2)}) return 1.0;
  vec2 q = vec2(dot(v, right), dot(v, up)) / (z * tanS);
  if (abs(q.x) >= 1.0 || abs(q.y) >= 1.0) return 1.0;
  float n = ${DL_SHADOW_ATLAS / DL_SHADOW_TILE}.0;
  vec2 t0 = vec2(mod(tile, n), floor(tile / n));
  float d = length(v);
  float bias = 0.04 + d * tanS * ${(2 / DL_SHADOW_TILE * 2.0).toFixed(5)};
  float px = 1.0 / ${DL_SHADOW_TILE}.0, lit = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 off = vec2(i == 1 || i == 3 ? 0.5 : -0.5, i >= 2 ? 0.5 : -0.5) * px;
    vec2 uv = clamp(q * 0.5 + 0.5 + off, vec2(0.5 * px), vec2(1.0 - 0.5 * px));
    float s = texture2D(uDLShadow, (t0 + uv) / n).r;
    float occ = s > 0.0 ? 1.0 / s - 1.0 : 1e9;
    lit += d - bias <= occ ? 0.25 : 0.0;
  }
  return lit;
}

vec3 dlOne(float id, vec3 p, vec3 n){
  vec4 r0 = dlTexel(id, 0.0);
  vec3 L = r0.xyz - p;
  float d2 = dot(L, L);
  float d = sqrt(d2);
  if (d >= r0.w || d < 1e-5) return vec3(0.0);
  vec3 l = L / d;
  float ndl = dot(n, l);
  if (ndl <= 0.0) return vec3(0.0);
  vec4 r1 = dlTexel(id, 1.0);
  vec4 r2 = dlTexel(id, 2.0);
  vec4 r3 = dlTexel(id, 3.0);
  vec4 r4 = dlTexel(id, 4.0);
  vec3 ld = -l;
  float c = dot(ld, r1.xyz);
  vec3 up = cross(r3.xyz, r1.xyz);
  vec3 tint = vec3(1.0);
  float beam;
  if (r4.w >= 0.0) {
    // projector: the picture fills tanA × tanB around the aim
    if (c <= 1e-4) return vec3(0.0);
    vec2 q = vec2(dot(ld, r3.xyz) / (c * r1.w), dot(ld, up) / (c * r2.w));
    if (abs(q.x) >= 1.0 || abs(q.y) >= 1.0) return vec3(0.0);
    float m = ${DL_MEDIA_TILES}.0;
    vec2 uv = (vec2(mod(r4.w, m), floor(r4.w / m)) + clamp(q * 0.5 + 0.5, 0.002, 0.998)) / m;
    tint = texture2D(uDLMedia, uv).rgb;
    beam = 1.0;
  } else if (r4.x >= 0.0) {
    beam = dlProfile(r4.x, ld, r1.xyz, r3.xyz, up);
  } else if (r3.w < 0.0) {
    // Lambertian area patch (the glow of an LED screen): intensity cd·cos toward the face's normal
    beam = max(c, 0.0);
  } else {
    if (c <= 1e-4) return vec3(0.0);
    float r = length(vec2(dot(ld, r3.xyz) / (c * r1.w), dot(ld, up) / (c * r2.w)));
    beam = 1.0 - smoothstep(1.0 - r3.w, 1.0 + r3.w, r);
  }
  if (beam <= 0.0) return vec3(0.0);
  if (r4.y >= 0.0) {
    vec4 r5 = dlTexel(id, 5.0);
    beam *= dlShadow(r4.y, r4.z, r5.xyz, p + n * 0.02, r1.xyz, r3.xyz, up);
    if (beam <= 0.0) return vec3(0.0);
  }
  float win = 1.0 - smoothstep(0.8 * r0.w, r0.w, d);
  // a Lambertian patch is a disk of area A near by: d² + A/π (exact on its axis, never above π·L)
  float near = r3.w < 0.0 ? d2 + r1.w : d2;
  return r2.rgb * tint * (beam * ndl * win / max(near, ${NEAR_D2.toFixed(3)}));
}

vec3 dlIlluminance(vec3 p, vec3 n){
  if (uDLCount <= 0) return vec3(0.0);
  vec2 cuv = (p.xz - uDLBounds.xy) * uDLBounds.zw;
  if (cuv.x < 0.0 || cuv.y < 0.0 || cuv.x >= 1.0 || cuv.y >= 1.0) return vec3(0.0);
  vec2 cell = min(floor(cuv * uDLDim), vec2(uDLDim - 1.0));
  float u = (cell.y * uDLDim + cell.x + 0.5) / (uDLDim * uDLDim);
  vec3 acc = vec3(0.0);
  for (int k = 0; k < ${DL_CLUSTER_K / 4}; k++) {
    vec4 ids = texture2D(uDLCluster, vec2(u, (float(k) + 0.5) / ${DL_CLUSTER_K / 4}.0));
    if (ids.x < 0.5) break;
    acc += dlOne(ids.x - 1.0, p, n);
    if (ids.y < 0.5) break;
    acc += dlOne(ids.y - 1.0, p, n);
    if (ids.z < 0.5) break;
    acc += dlOne(ids.z - 1.0, p, n);
    if (ids.w < 0.5) break;
    acc += dlOne(ids.w - 1.0, p, n);
  }
  return acc;
}

vec3 dlFalseColor(float t){
  vec3 prev = vec3(${FALSE_COLOR_STOPS[0][1].map((v) => v.toFixed(3)).join(", ")});
${glslStops}
  return prev;
}

/** Lux-view colour of illuminance (lux) with 1-2-5 contour lines. */
vec3 dlLuxView(float lux, vec3 albedo){
  float lo = max(uDLLuxRange.x, 0.01), hi = max(uDLLuxRange.y, lo * 1.01);
  float t = lux > lo ? clamp(log(lux / lo) / log(hi / lo), 0.0, 1.0) : 0.0;
  vec3 col = dlFalseColor(t);
  // Contours at 1, 2, 5 × 10^n lux: thin dark lines where the log value crosses one.
  float lg = log(max(lux, 1e-3)) / log(10.0);
  float line = 0.0;
  for (int i = 0; i < 3; i++) {
    float off = i == 0 ? 0.0 : (i == 1 ? 0.30103 : 0.69897);
    float v = lg - off;
    float w = fwidth(v);
    float f = abs(fract(v + 0.5) - 0.5);
    line = max(line, 1.0 - smoothstep(0.0, w * 1.2, f));
  }
  float shade = 0.8 + 0.2 * clamp(dot(albedo, vec3(${LUMA.join(", ")})) * 2.2, 0.0, 1.0);
  return mix(col * shade, vec3(0.05), line * step(lo, lux) * 0.75);
}
`;

/** A projector's picture until the user picks one: a white grid with a circle and the centre cross (alignment chart). */
let gridCanvas = null;
function testGrid() {
  if (gridCanvas || typeof document === "undefined") return gridCanvas;
  const c = document.createElement("canvas"); c.width = 512; c.height = 288;
  const g = c.getContext?.("2d"); if (!g) return null;
  g.fillStyle = "#141414"; g.fillRect(0, 0, 512, 288);
  g.strokeStyle = "#f2f2f2"; g.lineWidth = 2;
  for (let x = 0; x <= 512; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 288); g.stroke(); }
  for (let y = 0; y <= 288; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  g.lineWidth = 5; g.beginPath(); g.arc(256, 144, 120, 0, 2 * Math.PI); g.stroke();
  g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 288); g.moveTo(0, 144); g.lineTo(512, 144); g.stroke();
  g.strokeRect(3, 3, 506, 282);
  gridCanvas = c;
  return c;
}

/** CPU packing of emitters into the textures. */
export class SurfaceLightField {
  constructor(THREE, { maxEmitters = MAX_SURFACE_EMITTERS } = {}) {
    const T = this.T = THREE;
    this.max = maxEmitters;
    this.data = new Float32Array(maxEmitters * DL_ROWS * 4);
    this.tex = new T.DataTexture(this.data, maxEmitters, DL_ROWS, T.RGBAFormat, T.FloatType);
    this.clusterData = new Float32Array(DL_CLUSTER_DIM * DL_CLUSTER_DIM * DL_CLUSTER_K);
    this.clusterTex = new T.DataTexture(this.clusterData, DL_CLUSTER_DIM * DL_CLUSTER_DIM, DL_CLUSTER_K / 4, T.RGBAFormat, T.FloatType);
    for (const tx of [this.tex, this.clusterTex]) {
      tx.minFilter = tx.magFilter = T.NearestFilter; tx.generateMipmaps = false;
      if (T.NoColorSpace) tx.colorSpace = T.NoColorSpace;
      tx.needsUpdate = true;
    }
    // Measured light: one block of NC + 1 rows per profile (photometry.js grid), half floats, filtered.
    this.profileData = new Uint16Array(PROFILE_NG * (PROFILE_NC + 1) * DL_MAX_PROFILES);
    this.profileTex = new T.DataTexture(this.profileData, PROFILE_NG, (PROFILE_NC + 1) * DL_MAX_PROFILES, T.RedFormat, T.HalfFloatType);
    this.profileTex.minFilter = this.profileTex.magFilter = T.LinearFilter;
    this.profileTex.generateMipmaps = false; if (T.NoColorSpace) this.profileTex.colorSpace = T.NoColorSpace;
    this.profileTex.needsUpdate = true;
    this.profileSlots = new Map();
    // Until the first shadow tile is drawn: a 1 × 1 "nothing in the way".
    this.noShadow = new T.DataTexture(new Float32Array(4), 1, 1, T.RGBAFormat, T.FloatType); this.noShadow.needsUpdate = true;
    this.noMedia = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, T.RGBAFormat); this.noMedia.needsUpdate = true;
    this.uniforms = {
      uDLTex: { value: this.tex }, uDLCluster: { value: this.clusterTex },
      uDLBounds: { value: new T.Vector4(0, 0, 1, 1) }, uDLDim: { value: DL_CLUSTER_DIM },
      uDLCount: { value: 0 }, uDLGain: { value: DEFAULT_LUX_GAIN }, uDLMode: { value: 0 },
      uDLLuxRange: { value: new T.Vector2(1, 500) },
      uDLProfiles: { value: this.profileTex },
      uDLShadow: { value: this.noShadow }, uDLShadowOn: { value: 1 },
      uDLMedia: { value: this.noMedia },
    };
    this.emitters = [];
    this._key = "";
    this.stats = { emitters: 0, maxPerCell: 0, dropped: 0, profiles: 0, shadowed: 0, shadowTilesDrawn: 0, media: 0 };
    // Shadows: fixture id → { tile, key, dirty, origin, dir, right, tanS, range }
    this.shadowsOn = true;
    this.shadowLights = new Map();
    this._sceneKey = "";
    this._sceneCheckedAt = -1e9;
    this.casters = [];
    // Projectors: media key → { slot, source }
    this.mediaSlots = new Map();
  }

  /** Slot of a profile in the atlas (uploaded on first use), or -1 when the atlas is full. */
  _profileSlot(prof) {
    if (!prof) return -1;
    if (this.profileSlots.has(prof.key)) return this.profileSlots.get(prof.key);
    const slot = this.profileSlots.size;
    if (slot >= DL_MAX_PROFILES) return -1;
    const toHalf = this.T.DataUtils.toHalfFloat, n = PROFILE_NG * (PROFILE_NC + 1), o = slot * n;
    for (let i = 0; i < n; i++) this.profileData[o + i] = toHalf(prof.grid[i]);
    this.profileTex.needsUpdate = true;
    this.profileSlots.set(prof.key, slot);
    this.stats.profiles = this.profileSlots.size;
    return slot;
  }

  /** Slot of a projector picture (emitter.media = { key, source }) in the media atlas, or -1. */
  _mediaSlot(media) {
    if (!media?.key || !media.source) return -1;
    const have = this.mediaSlots.get(media.key);
    if (have) { have.source = media.source; have.used = true; return have.slot; }
    const used = new Set([...this.mediaSlots.values()].map((m) => m.slot));
    let slot = 0; while (used.has(slot)) slot++;
    if (slot >= DL_MEDIA_TILES * DL_MEDIA_TILES) return -1;
    this.mediaSlots.set(media.key, { slot, source: media.source, used: true, drawnAt: -1 });
    this.stats.media = this.mediaSlots.size;
    return slot;
  }

  /** mediaId → drawable (HTMLImageElement / HTMLVideoElement / canvas) for projectors; see the media library. */
  setMediaResolver(fn) { this.mediaResolver = typeof fn === "function" ? fn : null; }

  /** The picture of a projector emitter: its own, the media library's, else a test grid. */
  _mediaOf(e) {
    if (e.media) return e.media;
    if (!e.projector) return null;
    let src = null;
    if (e.mediaId && this.mediaResolver) { try { src = this.mediaResolver(e.mediaId); } catch { src = null; } }
    if (src) return { key: `m:${e.mediaId}`, source: src };
    const grid = testGrid();
    return grid ? { key: "grid", source: grid } : null;
  }

  /**
   * Share of a projector's light at world point p: luminance (linear) of its picture's pixel there,
   * read from the media atlas (1 when the picture is not drawn yet). For the lux meter.
   */
  mediaShare(e, p) {
    if (!e.projector) return 1;
    const m = this.mediaSlots.get(this._mediaOf(e)?.key);
    if (!m || !this.mediaCtx || m.drawnAt < 0) return 1;
    const v = [p.x - e.x, p.y - e.y, p.z - e.z], c = v[0] * e.dir[0] + v[1] * e.dir[1] + v[2] * e.dir[2];
    if (c <= 0) return 0;
    const up = [e.right[1] * e.dir[2] - e.right[2] * e.dir[1], e.right[2] * e.dir[0] - e.right[0] * e.dir[2], e.right[0] * e.dir[1] - e.right[1] * e.dir[0]];
    const qx = (v[0] * e.right[0] + v[1] * e.right[1] + v[2] * e.right[2]) / (c * e.tanA), qy = (v[0] * up[0] + v[1] * up[1] + v[2] * up[2]) / (c * e.tanB);
    if (Math.abs(qx) >= 1 || Math.abs(qy) >= 1) return 0;
    const tile = DL_MEDIA_ATLAS / DL_MEDIA_TILES, x0 = (m.slot % DL_MEDIA_TILES) * tile, y0 = Math.floor(m.slot / DL_MEDIA_TILES) * tile;
    const px = Math.min(tile - 1, Math.floor((qx * 0.5 + 0.5) * tile)), py = Math.min(tile - 1, Math.floor((qy * 0.5 + 0.5) * tile));
    try {
      const [r, g, b] = this.mediaCtx.getImageData(x0 + px, DL_MEDIA_ATLAS - (y0 + py) - 1, 1, 1).data;
      const lin = (c8) => { const c1 = c8 / 255; return c1 <= 0.04045 ? c1 / 12.92 : Math.pow((c1 + 0.055) / 1.055, 2.4); };
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    } catch { return 1; }
  }

  /** Upload emitters (lightDesign.emittersOf). Colours every call; the grid only when one moves or its reach changes. */
  setEmitters(list = []) {
    const n = Math.min(list.length, this.max), W = this.max, d = this.data;
    this.emitters = list.slice(0, n);
    for (const m of this.mediaSlots.values()) m.used = false;
    // Shadows per fixture: the parts of a linear bar share one tile drawn from the bar's centre.
    const groups = new Map();
    for (let i = 0; i < n; i++) {
      const e = list[i];
      if (e.lambert) continue; // a screen's glow patches cast no shadows (many soft patches; a tile each would be wasted)
      const g = groups.get(e.id);
      if (g) { g.x += e.x; g.y += e.y; g.z += e.z; g.n++; g.cd += e.cd || 0; g.range = Math.max(g.range, e.range); }
      else groups.set(e.id, { x: e.x, y: e.y, z: e.z, n: 1, cd: e.cd || 0, range: e.range, e });
    }
    this._assignShadowTiles(groups);
    let key = "";
    for (let i = 0; i < n; i++) {
      const e = list[i];
      let o = i * 4;
      d[o] = e.x; d[o + 1] = e.y; d[o + 2] = e.z; d[o + 3] = e.range;
      o = (W + i) * 4; d[o] = e.dir[0]; d[o + 1] = e.dir[1]; d[o + 2] = e.dir[2]; d[o + 3] = e.lambert ? (Number(e.areaM2) || 0) / Math.PI : e.tanA; // a patch keeps A/π here
      o = (2 * W + i) * 4; d[o] = e.rgb[0]; d[o + 1] = e.rgb[1]; d[o + 2] = e.rgb[2]; d[o + 3] = e.tanB;
      o = (3 * W + i) * 4; d[o] = e.right[0]; d[o + 1] = e.right[1]; d[o + 2] = e.right[2]; d[o + 3] = e.lambert ? -1 : e.soft;
      const sh = this.shadowLights.get(e.id);
      o = (4 * W + i) * 4;
      d[o] = this._profileSlot(e.profile); d[o + 1] = sh ? sh.tile : -1; d[o + 2] = sh ? sh.tanS : 1; d[o + 3] = this._mediaSlot(this._mediaOf(e));
      o = (5 * W + i) * 4;
      d[o] = sh ? sh.origin[0] : e.x; d[o + 1] = sh ? sh.origin[1] : e.y; d[o + 2] = sh ? sh.origin[2] : e.z; d[o + 3] = 0;
      // Range is bucketed so a dimmer moving every frame does not rebuild the grid every frame.
      key += `${e.x.toFixed(2)},${e.y.toFixed(2)},${e.z.toFixed(2)},${Math.ceil(e.range / 4)};`;
    }
    for (const [k, m] of this.mediaSlots) if (!m.used) this.mediaSlots.delete(k);
    this.tex.needsUpdate = true;
    if (key !== this._key) {
      this._key = key;
      // Bin by the bucketed (larger) reach so the grid stays valid until the bucket changes.
      const binned = this.emitters.map((e) => ({ x: e.x, z: e.z, range: Math.ceil(e.range / 4) * 4 }));
      const cl = buildClusters(binned, DL_CLUSTER_DIM, DL_CLUSTER_K);
      const cells = DL_CLUSTER_DIM * DL_CLUSTER_DIM;
      for (let cell = 0; cell < cells; cell++) {
        for (let k = 0; k < DL_CLUSTER_K; k++) {
          this.clusterData[((k >> 2) * cells + cell) * 4 + (k & 3)] = cl.cells[cell * DL_CLUSTER_K + k];
        }
      }
      this.clusterTex.needsUpdate = true;
      this.uniforms.uDLBounds.value.set(...cl.bounds);
      this.clusters = cl;
      Object.assign(this.stats, { emitters: n, maxPerCell: cl.maxPerCell, dropped: cl.dropped });
    }
    this.uniforms.uDLCount.value = n;
  }

  /**
   * Tiles for the brightest DL_SHADOW_MAX lights; a light keeps its tile while it stays, and its
   * tile is marked to draw again when it moves, turns or its frustum changes.
   */
  _assignShadowTiles(groups) {
    const want = [...groups.entries()].sort((a, b) => b[1].cd - a[1].cd).slice(0, DL_SHADOW_MAX);
    const keep = new Set(want.map(([id]) => id));
    for (const id of [...this.shadowLights.keys()]) if (!keep.has(id)) this.shadowLights.delete(id);
    const used = new Set([...this.shadowLights.values()].map((s) => s.tile));
    for (const [id, g] of want) {
      const e = g.e, origin = [g.x / g.n, g.y / g.n, g.z / g.n];
      const half = e.profile ? Math.max(e.profile.fieldC0, e.profile.fieldC90) / 2 + 3
        : Math.atan(Math.max(e.tanA, e.tanB) * (1 + (e.soft || 0))) / (Math.PI / 180) + 2;
      const tanS = Math.tan(Math.min(DL_SHADOW_MAX_HALF, Math.max(2, half)) * Math.PI / 180);
      const key = `${origin.map((v) => v.toFixed(2))}|${e.dir.map((v) => v.toFixed(3))}|${e.right.map((v) => v.toFixed(3))}|${tanS.toFixed(3)}|${Math.ceil(g.range / 4)}`;
      let sh = this.shadowLights.get(id);
      if (!sh) {
        let tile = 0; while (used.has(tile)) tile++;
        used.add(tile);
        sh = { tile, key: "", dirty: true };
        this.shadowLights.set(id, sh);
      }
      if (sh.key !== key) { Object.assign(sh, { key, dirty: true, origin, dir: e.dir, right: e.right, tanS, range: Math.min(g.range, 250) }); }
    }
    this.stats.shadowed = this.shadowLights.size;
  }

  /** Shadows on or off (the lux meter follows: see visibleFrom). */
  setShadows(on) { this.shadowsOn = !!on; this.uniforms.uDLShadowOn.value = on ? 1 : 0; return this.shadowsOn; }

  /**
   * Solid things that block light: visible meshes with a lit, opaque material (not the water, glass,
   * particles or the screens), not marked userData.noShadowCast (on them or a parent).
   */
  collectCasters(root) {
    const out = [];
    const walk = (o) => {
      if (!o || o.visible === false || o.userData?.noShadowCast) return;
      if (o.isMesh && !o.isSkinnedMesh) {
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (canSurfaceLight(m) && !(m.transparent && !(m.alphaTest > 0)) && m.visible !== false && !o.userData?.noSurfaceLight) out.push(o);
      }
      for (const c of o.children) walk(c);
    };
    walk(root);
    return out;
  }

  /**
   * Draw the shadow tiles that need it (at most `budget` a call) with the scene's solid geometry.
   * Call once a frame before the scene is drawn. The scene is checked for moved objects every
   * `recheck` seconds; anything moved marks every tile to draw again.
   */
  updateShadows(renderer, scene, { budget = 6, recheck = 0.5, now = (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000 } = {}) {
    if (!renderer || !scene || !this.shadowsOn || !this.shadowLights.size || renderer.xr?.isPresenting) return 0;
    const T = this.T;
    if (now - this._sceneCheckedAt > recheck || !this.casters.length) {
      this._sceneCheckedAt = now;
      this.casters = this.collectCasters(scene);
      let h = this.casters.length;
      for (const o of this.casters) { const m = o.matrixWorld.elements; h += m[12] * 1.3 + m[13] * 1.7 + m[14] * 2.1 + m[0] + m[5] * 0.5 + (o.geometry?.id || 0) * 0.01 + (o.isInstancedMesh ? o.count : 0); }
      const key = h.toFixed(3);
      if (key !== this._sceneKey) { this._sceneKey = key; for (const s of this.shadowLights.values()) s.dirty = true; }
    }
    const todo = [...this.shadowLights.values()].filter((s) => s.dirty).slice(0, budget);
    if (!todo.length) return 0;
    if (!this.shadowRT) {
      this.shadowRT = new T.WebGLRenderTarget(DL_SHADOW_ATLAS, DL_SHADOW_ATLAS, { type: T.FloatType, format: T.RGBAFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: true, generateMipmaps: false });
      this.shadowMat = new T.ShaderMaterial({
        uniforms: { uO: { value: new T.Vector3() } },
        vertexShader: /* glsl */ `
          #include <common>
          varying vec3 vW;
          void main(){
            #include <begin_vertex>
            vec4 wp = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              wp = instanceMatrix * wp;
            #endif
            #ifdef USE_BATCHING
              wp = batchingMatrix * wp;
            #endif
            wp = modelMatrix * wp;
            vW = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uO; varying vec3 vW;
          void main(){ gl_FragColor = vec4(1.0 / (1.0 + length(vW - uO))); }`,
        side: T.DoubleSide, fog: false, toneMapped: false,
      });
      this.shadowCam = new T.PerspectiveCamera(90, 1, DL_SHADOW_NEAR, 250);
      this.shadowCam.layers.set(DL_SHADOW_LAYER);
      this.shadowRT.texture.generateMipmaps = false;
      // A fresh atlas: every tile must be drawn once
      for (const s of this.shadowLights.values()) s.dirty = true;
    }
    // Save what drawing a tile changes.
    const prevRT = renderer.getRenderTarget(), prevAuto = renderer.autoClear, prevAlpha = renderer.getClearAlpha();
    const prevColor = renderer.getClearColor(new T.Color()), prevBg = scene.background, prevOverride = scene.overrideMaterial;
    const prevShadowAuto = renderer.shadowMap?.autoUpdate;
    const layerOn = [];
    for (const o of this.casters) if (!o.layers.isEnabled(DL_SHADOW_LAYER)) { o.layers.enable(DL_SHADOW_LAYER); layerOn.push(o); }
    try {
      if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
      renderer.autoClear = false; renderer.setClearColor(0x000000, 0);
      scene.background = null; scene.overrideMaterial = this.shadowMat;
      const cam = this.shadowCam, n = DL_SHADOW_ATLAS / DL_SHADOW_TILE, up = new T.Vector3(), tmp = new T.Vector3();
      for (const s of todo) {
        const tx = s.tile % n, ty = Math.floor(s.tile / n);
        this.shadowRT.viewport.set(tx * DL_SHADOW_TILE, ty * DL_SHADOW_TILE, DL_SHADOW_TILE, DL_SHADOW_TILE);
        this.shadowRT.scissor.copy(this.shadowRT.viewport); this.shadowRT.scissorTest = true;
        renderer.setRenderTarget(this.shadowRT);
        renderer.clear(true, true, false);
        cam.fov = 2 * Math.atan(s.tanS) * 180 / Math.PI; cam.far = Math.max(1, s.range); cam.updateProjectionMatrix();
        cam.position.set(...s.origin);
        // camera right = light right, camera up = cross(right, dir) (the shader's axes)
        const [dx, dy, dz] = s.dir, [rx, ry, rz] = s.right;
        up.set(ry * dz - rz * dy, rz * dx - rx * dz, rx * dy - ry * dx);
        cam.up.copy(up); cam.lookAt(tmp.set(s.origin[0] + dx, s.origin[1] + dy, s.origin[2] + dz));
        cam.updateMatrixWorld();
        this.shadowMat.uniforms.uO.value.set(...s.origin);
        renderer.render(scene, cam);
        s.dirty = false;
        this.stats.shadowTilesDrawn++;
      }
    } finally {
      for (const o of layerOn) o.layers.disable(DL_SHADOW_LAYER);
      scene.background = prevBg; scene.overrideMaterial = prevOverride;
      this.shadowRT.scissorTest = false;
      renderer.setRenderTarget(prevRT); renderer.autoClear = prevAuto; renderer.setClearColor(prevColor, prevAlpha);
      if (renderer.shadowMap) renderer.shadowMap.autoUpdate = prevShadowAuto;
    }
    this.uniforms.uDLShadow.value = this.shadowRT.texture;
    return todo.length;
  }

  /**
   * Share of emitter e's light that reaches world point p (for the lux meter): 0 when a caster lies
   * between, as the shadow tiles do. Uses a three.js Raycaster on the casters of the last update.
   */
  visibleFrom(e, p, n = null, root = null) {
    if (!this.shadowsOn) return 1;
    const T = this.T;
    if (root && !this.casters.length) this.casters = this.collectCasters(root);
    if (!this.casters.length) return 1;
    const o = new T.Vector3(p.x, p.y, p.z);
    if (n) o.add(new T.Vector3(n.x, n.y, n.z).multiplyScalar(0.02));
    const to = new T.Vector3(e.x, e.y, e.z).sub(o), d = to.length();
    if (d < DL_SHADOW_NEAR + 0.05) return 1;
    const rc = this._rc || (this._rc = new T.Raycaster());
    rc.set(o, to.normalize()); rc.near = 0.01; rc.far = d - DL_SHADOW_NEAR;
    return rc.intersectObjects(this.casters, false).length ? 0 : 1;
  }

  /**
   * Draw projector pictures into the media atlas (images once, videos every call). Call once a frame.
   * A source is anything canvas drawImage takes (HTMLImageElement, HTMLVideoElement, canvas, ImageBitmap).
   */
  updateMedia() {
    if (!this.mediaSlots.size || typeof document === "undefined") return 0;
    const T = this.T;
    if (!this.mediaCanvas) {
      this.mediaCanvas = document.createElement("canvas");
      this.mediaCanvas.width = this.mediaCanvas.height = DL_MEDIA_ATLAS;
      this.mediaCtx = this.mediaCanvas.getContext("2d");
      this.mediaTex = new T.CanvasTexture(this.mediaCanvas);
      this.mediaTex.colorSpace = T.SRGBColorSpace; this.mediaTex.generateMipmaps = false;
      this.mediaTex.minFilter = this.mediaTex.magFilter = T.LinearFilter;
      this.uniforms.uDLMedia.value = this.mediaTex;
    }
    const tile = DL_MEDIA_ATLAS / DL_MEDIA_TILES; let drawn = 0;
    for (const m of this.mediaSlots.values()) {
      const src = m.source, video = typeof HTMLVideoElement !== "undefined" && src instanceof HTMLVideoElement;
      if (video ? src.readyState < 2 : (m.drawnAt >= 0 && m.drawnSource === src)) continue;
      if (!video && src.complete === false) continue;
      const x = (m.slot % DL_MEDIA_TILES) * tile, y = Math.floor(m.slot / DL_MEDIA_TILES) * tile;
      // The texture is uploaded with flipY, so the shader's tile row y (from the bottom) is canvas rows from the top
      // DL_MEDIA_ATLAS − y − tile; the picture is drawn upright.
      try { this.mediaCtx.drawImage(src, x, DL_MEDIA_ATLAS - y - tile, tile, tile); drawn++; m.drawnAt = Date.now(); m.drawnSource = src; } catch { /* not ready */ }
    }
    if (drawn) this.mediaTex.needsUpdate = true;
    return drawn;
  }

  /** "light" | "lux"; lux range of the false colour. */
  setMode(mode, { minLux, maxLux } = {}) {
    this.uniforms.uDLMode.value = mode === "lux" ? 1 : 0;
    if (Number(maxLux) > 0) this.uniforms.uDLLuxRange.value.y = Number(maxLux);
    if (Number(minLux) > 0) this.uniforms.uDLLuxRange.value.x = Number(minLux);
  }

  dispose() {
    this.tex.dispose(); this.clusterTex.dispose(); this.profileTex.dispose(); this.noShadow.dispose(); this.noMedia.dispose();
    this.shadowRT?.dispose(); this.shadowMat?.dispose(); this.mediaTex?.dispose();
  }
}

const LIT = new Set(["MeshStandardMaterial", "MeshPhysicalMaterial", "MeshLambertMaterial", "MeshPhongMaterial"]);

/** Can this material take surface light? (lit, not transparent glass of the water, not opted out) */
export function canSurfaceLight(material) {
  if (!material || material.userData?.noSurfaceLight === true) return false;
  // An unlit (MeshBasic) surface takes design light only when it says how much it reflects (userData.dlAlbedo):
  // the night venue draws its ground unlit so it stays legible, but a light on it must still show.
  return LIT.has(material.type) || (material.type === "MeshBasicMaterial" && Array.isArray(material.userData?.dlAlbedo));
}

/**
 * Add the surface light to a lit material (once). The material keeps any onBeforeCompile it had.
 * Shares `field.uniforms` (same objects), so one upload reaches every patched material.
 */
/** The reflectance design light sees: material.userData.dlAlbedo ([r, g, b] linear, 0..1) when a
 *  material is drawn darker than the real surface (a night ground), else the material's colour. */
function albedoOf(material) {
  const a = material?.userData?.dlAlbedo;
  if (!Array.isArray(a) || a.length < 3) return "diffuseColor.rgb";
  return `vec3(${a.slice(0, 3).map((v) => Math.min(1, Math.max(0, Number(v) || 0)).toFixed(4)).join(", ")})`;
}

export function patchSurfaceMaterial(material, field) {
  if (!canSurfaceLight(material) || material.userData.surfaceLight === field) return false;
  const prev = material.userData.surfaceLight ? material.userData.dlPrevCompile : material.onBeforeCompile;
  material.userData.dlPrevCompile = prev;
  material.userData.surfaceLight = field;
  material.onBeforeCompile = function (shader, renderer) {
    if (typeof prev === "function") prev.call(this, shader, renderer);
    Object.assign(shader.uniforms, field.uniforms);
    const alb = albedoOf(this);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDLWorldPos;")
      .replace("#include <project_vertex>", `#include <project_vertex>
  {
    vec4 dlp = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      dlp = instanceMatrix * dlp;
    #endif
    #ifdef USE_BATCHING
      dlp = batchingMatrix * dlp;
    #endif
    vDLWorldPos = (modelMatrix * dlp).xyz;
  }`);
    // MeshBasic has no normal: the face's own (flat), turned toward the viewer.
    const basic = this.type === "MeshBasicMaterial";
    const normalCode = basic
      ? "vec3 dlN = normalize(cross(dFdx(vDLWorldPos), dFdy(vDLWorldPos))); if (dot(dlN, cameraPosition - vDLWorldPos) < 0.0) dlN = -dlN;"
      : "vec3 dlN = normalize(inverseTransformDirection(normal, viewMatrix));";
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${SURFACE_LIGHT_GLSL}`)
      .replace("#include <opaque_fragment>", `{
    ${normalCode}
    vec3 dlE = dlIlluminance(vDLWorldPos, dlN);
    vec3 dlAlb = ${alb};
    if (uDLMode > 0.5) outgoingLight = dlLuxView(dot(dlE, vec3(${LUMA.join(", ")})), dlAlb);
    else outgoingLight += dlAlb * dlE * uDLGain;
  }
  #include <opaque_fragment>`);
  };
  const prevKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${prevKey ? prevKey() : ""}|surfaceLight2|${albedoOf(material)}`;
  material.needsUpdate = true;
  return true;
}

/** Patch every lit material under root (skipping objects with userData.noSurfaceLight). Returns how many. */
export function patchSurfaceObject(root, field) {
  let n = 0;
  root?.traverse?.((o) => {
    if (!o.isMesh || o.userData?.noSurfaceLight) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) if (patchSurfaceMaterial(m, field)) n++;
  });
  return n;
}
