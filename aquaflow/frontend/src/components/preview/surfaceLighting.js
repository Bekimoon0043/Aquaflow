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
 * In the normal view the surface gains  albedo · E_rgb · uDLGain  (Lambertian, diffuse only;
 * no shadows: light passes through walls). In the lux view the surface shows the false
 * colour of E (log scale minLux..maxLux) with contour lines at 1-2-5 steps, so the numbers
 * the lux meter reads (lightDesign.illuminanceAt) are the colours on screen.
 */
import { buildClusters } from "./fixtureLightField.js";
import { NEAR_D2, LUMA, FALSE_COLOR_STOPS } from "../../engineering/lightDesign.js";

export const MAX_SURFACE_EMITTERS = 1024;
export const DL_ROWS = 4;        // 0 pos+range, 1 dir+tanA, 2 rgb cd+tanB, 3 right+soft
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
varying vec3 vDLWorldPos;

vec4 dlTexel(float idx, float row){
  return texture2D(uDLTex, vec2((idx + 0.5) / ${MAX_SURFACE_EMITTERS}.0, (row + 0.5) / ${DL_ROWS}.0));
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
  vec3 ld = -l;
  float c = dot(ld, r1.xyz);
  if (c <= 1e-4) return vec3(0.0);
  vec3 up = cross(r3.xyz, r1.xyz);
  float r = length(vec2(dot(ld, r3.xyz) / (c * r1.w), dot(ld, up) / (c * r2.w)));
  float beam = 1.0 - smoothstep(1.0 - r3.w, 1.0 + r3.w, r);
  float win = 1.0 - smoothstep(0.8 * r0.w, r0.w, d);
  return r2.rgb * (beam * ndl * win / max(d2, ${NEAR_D2.toFixed(3)}));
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
    this.uniforms = {
      uDLTex: { value: this.tex }, uDLCluster: { value: this.clusterTex },
      uDLBounds: { value: new T.Vector4(0, 0, 1, 1) }, uDLDim: { value: DL_CLUSTER_DIM },
      uDLCount: { value: 0 }, uDLGain: { value: DEFAULT_LUX_GAIN }, uDLMode: { value: 0 },
      uDLLuxRange: { value: new T.Vector2(1, 500) },
    };
    this.emitters = [];
    this._key = "";
    this.stats = { emitters: 0, maxPerCell: 0, dropped: 0 };
  }

  /** Upload emitters (lightDesign.emittersOf). Colours every call; the grid only when one moves or its reach changes. */
  setEmitters(list = []) {
    const n = Math.min(list.length, this.max), W = this.max, d = this.data;
    this.emitters = list.slice(0, n);
    let key = "";
    for (let i = 0; i < n; i++) {
      const e = list[i];
      let o = i * 4;
      d[o] = e.x; d[o + 1] = e.y; d[o + 2] = e.z; d[o + 3] = e.range;
      o = (W + i) * 4; d[o] = e.dir[0]; d[o + 1] = e.dir[1]; d[o + 2] = e.dir[2]; d[o + 3] = e.tanA;
      o = (2 * W + i) * 4; d[o] = e.rgb[0]; d[o + 1] = e.rgb[1]; d[o + 2] = e.rgb[2]; d[o + 3] = e.tanB;
      o = (3 * W + i) * 4; d[o] = e.right[0]; d[o + 1] = e.right[1]; d[o + 2] = e.right[2]; d[o + 3] = e.soft;
      // Range is bucketed so a dimmer moving every frame does not rebuild the grid every frame.
      key += `${e.x.toFixed(2)},${e.y.toFixed(2)},${e.z.toFixed(2)},${Math.ceil(e.range / 4)};`;
    }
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
      this.stats = { emitters: n, maxPerCell: cl.maxPerCell, dropped: cl.dropped };
    }
    this.uniforms.uDLCount.value = n;
  }

  /** "light" | "lux"; lux range of the false colour. */
  setMode(mode, { minLux, maxLux } = {}) {
    this.uniforms.uDLMode.value = mode === "lux" ? 1 : 0;
    if (Number(maxLux) > 0) this.uniforms.uDLLuxRange.value.y = Number(maxLux);
    if (Number(minLux) > 0) this.uniforms.uDLLuxRange.value.x = Number(minLux);
  }

  dispose() { this.tex.dispose(); this.clusterTex.dispose(); }
}

const LIT = new Set(["MeshStandardMaterial", "MeshPhysicalMaterial", "MeshLambertMaterial", "MeshPhongMaterial"]);

/** Can this material take surface light? (lit, not transparent glass of the water, not opted out) */
export function canSurfaceLight(material) {
  return !!material && LIT.has(material.type) && material.userData?.noSurfaceLight !== true;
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
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${SURFACE_LIGHT_GLSL}`)
      .replace("#include <opaque_fragment>", `{
    vec3 dlN = normalize(inverseTransformDirection(normal, viewMatrix));
    vec3 dlE = dlIlluminance(vDLWorldPos, dlN);
    vec3 dlAlb = ${alb};
    if (uDLMode > 0.5) outgoingLight = dlLuxView(dot(dlE, vec3(${LUMA.join(", ")})), dlAlb);
    else outgoingLight += dlAlb * dlE * uDLGain;
  }
  #include <opaque_fragment>`);
  };
  const prevKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${prevKey ? prevKey() : ""}|surfaceLight1|${albedoOf(material)}`;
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
