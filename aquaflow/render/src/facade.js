// LED facades in AquaFlow Render (engineering.led_facades; the Studio's engineering/ledFacade.js is the model).
//
// The same pixels as the Studio's two views, from the same function: ledFacade.facadeFrame(model, t) gives every
// pixel's colour at show time t (effects, cues, a picture or video mapped over a group). Here they are
//   • drawn: one instanced quad a pixel (one draw call for all of them), added to the lit picture before the water,
//     hidden behind what stands nearer (the G-buffer's depth), mirrored into the pool with everything else;
//   • light: patches of pixels (ledFacade.facadeGlowPatches) as Lambertian lights (LIGHT_FRAG type 5, as the LED
//     screens' patches): dots light what is in front of the wall, wall-washers the wall behind them.
//
// Units as the design lights (project.js RENDER_PER_CD): a pixel of `cd` candela with a lit dot of radius r has the
// luminance cd / (π r²) cd/m², drawn at × 0.01; a patch of n pixels is a light of n × cd × 0.01 at full white.
//   • a dot smaller on the picture than FACADE_MIN_PX keeps its light: the same flux over the larger dot;
//   • the film's white is 2 (screens.js SHOULDER_WHITE): the drawn dot stops at FACADE_CORE_MAX and a wall of pixels
//     far away at FACADE_FAR_MAX, colour kept (a red pixel stays red instead of burning out); the glare round a
//     pixel (its halo) and the light it throws follow the true candela.
// The part without WebGL (facadeData, facadeLights, pixelLook, mediaSource) is tested in tests/facade.test.js.
import * as THREE from "three";
import { compileFacades, facadeFrame, facadeGlowPatches, patchLinear, facadeMediaAt } from "@af/engineering/ledFacade.js";

/** Render units per candela (= project.js RENDER_PER_CD; repeated here to keep this file free of the loader). */
export const FACADE_RENDER_PER_CD = 0.01;
/** Patches all facades together light the scene with (a light each). */
export const FACADE_PATCHES = 48;
/** Smallest drawn dot (picture pixels across), the drawn dot's and a far wall's brightest value, halo radius in dot radii. */
export const FACADE_MIN_PX = 1.5, FACADE_CORE_MAX = 2.4, FACADE_FAR_MAX = 1.8, FACADE_HALO = 3;
/** Share of a pixel's luminance in the glare round it, and where that stops. */
export const FACADE_GLARE = 0.012, FACADE_GLARE_MAX = 0.5;
/** A wall-washer is seen as a fixture, not as a pixel: this share of its luminance. */
export const FACADE_WASH_SEEN = 0.12;
/** Long side (pixels) of the copy a mapped picture or video is read from. */
export const FACADE_MEDIA_PX = 256;

/**
 * How one pixel of an element is drawn: { r: dot radius (m), level: luminance at full white in render units,
 * drawn: the same held at FACADE_FAR_MAX for a wall of them (cell = pitch × pitch) }.
 */
export function pixelLook(el) {
  const r = Math.max(0.002, (Number(el.dotMm) || 30) / 2000), area = Math.PI * r * r;
  const level = el.on === false ? 0 : ((Number(el.cd) || 0) / area) * FACADE_RENDER_PER_CD * (el.beam === "wash" ? FACADE_WASH_SEEN : 1);
  const pu = Math.max(0.005, Number(el.pitchM) || 0.1), pv = el.shape === "grid" ? Math.max(0.005, Number(el.pitchVM) || pu) : pu;
  return { r, level, drawn: Math.min(level, (FACADE_FAR_MAX * pu * pv) / area) };
}

/**
 * What the engine needs of a project's facades, or null when there is no pixel:
 *   { list, model (ledFacade.compileFacades), look: Float32Array(count × 3) [dot radius m, drawn level, true level],
 *     patches (ledFacade.facadeGlowPatches), colors: Float32Array(count × 3) the last frame (sRGB 0–1) }
 */
export function facadeData(list, { patches = FACADE_PATCHES } = {}) {
  if (!Array.isArray(list) || !list.length) return null;
  const model = compileFacades(list);
  if (!model.count) return null;
  const look = new Float32Array(model.count * 3);
  for (const E of model.elements) {
    const p = pixelLook(E.el);
    for (let i = E.start; i < E.start + E.count; i++) { look[i * 3] = p.r; look[i * 3 + 1] = p.drawn; look[i * 3 + 2] = p.level; }
  }
  return { list, model, look, patches: facadeGlowPatches(model, { maxTotal: patches }), colors: new Float32Array(model.count * 3) };
}

/**
 * The patches as lights at this frame (the engine's `put` of a type 5 light): { x, y, z, dir, right, halfW, halfH,
 * rgb (render power: linear mean colour × the patch's candela × 0.01), range, size }. size² = A/π as the LED screens'
 * patches; range: where the patch at full white still gives about 0.3 lx.
 */
export function facadeLights(data, colors = data?.colors, pushM = 0.04) {
  const out = [], c = [0, 0, 0];
  for (const p of data?.patches || []) {
    if (!(p.cd > 0)) continue;
    patchLinear(p, colors, c);
    const k = p.cd * FACADE_RENDER_PER_CD, n = p.normal;
    if ((c[0] + c[1] + c[2]) * k < 1e-5) continue;
    out.push({ x: p.position.x + n[0] * pushM, y: p.position.y + n[1] * pushM, z: p.position.z + n[2] * pushM, dir: [n[0], n[1], n[2]], right: p.right, halfW: p.halfW, halfH: p.halfH,
      rgb: [c[0] * k, c[1] * k, c[2] * k], range: Math.min(80, Math.max(2, Math.sqrt(p.cd / 0.3))), size: Math.sqrt(p.areaM2 / Math.PI) });
  }
  return out;
}

/**
 * Pictures and videos for ledFacade.facadeFrame from the scene's media resolver (media.js: mediaFor(id, t) → drawable,
 * mediaFor.info(id)). prepare(list, t) reads every picture or video shown at t into a small copy; sample() then
 * gives it at once. draw: (source, w, h) → RGBA bytes (a canvas in the browser; given in tests).
 */
export function mediaSource(mediaFor, { draw = canvasBytes } = {}) {
  const pics = new Map(), stamps = new Map();
  const info = (id) => mediaFor?.info?.(id) || null;
  return {
    info,
    sample: (id) => pics.get(String(id)) || null,
    async prepare(list, t) {
      if (!mediaFor) return 0;
      let n = 0; const seen = new Set();
      for (const v of facadeMediaAt(list, t, info)) {
        const id = String(v.mediaId || ""); if (!id || seen.has(id)) continue;      // one frame a video a picture frame
        seen.add(id);
        let src = null; try { src = await mediaFor(id, v.timeS); } catch { src = null; }
        if (!src) { pics.delete(id); stamps.delete(id); continue; }
        const video = typeof HTMLVideoElement !== "undefined" && src instanceof HTMLVideoElement, stamp = video ? `v${src.currentTime}` : "i";
        if (stamps.get(id) === stamp && pics.has(id)) continue;
        const w0 = src.videoWidth || src.naturalWidth || src.width || 16, h0 = src.videoHeight || src.naturalHeight || src.height || 16, k = Math.min(1, FACADE_MEDIA_PX / Math.max(w0, h0));
        const w = Math.max(2, Math.round(w0 * k)), h = Math.max(2, Math.round(h0 * k)), data = draw(src, w, h);
        if (data) { pics.set(id, { w, h, data }); stamps.set(id, stamp); n++; }
      }
      return n;
    },
    dispose() { pics.clear(); stamps.clear(); },
  };
}
let cv = null;
function canvasBytes(src, w, h) {
  try {
    if (!cv) cv = document.createElement("canvas");
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const g = cv.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.clearRect(0, 0, w, h); g.drawImage(src, 0, 0, w, h);
    return g.getImageData(0, 0, w, h).data;
  } catch { return null; }
}

export const FACADE_VERT = /* glsl */ `precision highp float;
in vec3 iPos; in vec3 iNor; in vec3 iLook; in vec3 iCol;
uniform mat4 uVP, uInvVP; uniform vec3 uCam; uniform vec2 uRes; uniform float uMirror, uMH, uMinPx, uHalo, uCoreMax, uGlare, uGlareMax;
out vec2 vP; out vec3 vC; out vec3 vH; out float vW;
void main(){
  vec3 w=iPos, n=iNor; if(uMirror>0.5){ w.y=2.0*uMH-w.y; n.y=-n.y; }
  vec4 c=uVP*vec4(w,1.0);
  // picture pixels a metre here (the length of the projection's y row is its scale)
  float k=0.5*uRes.y*length(vec3(uVP[0][1],uVP[1][1],uVP[2][1]))/max(c.w,1e-3);
  float rTrue=iLook.x*k, rCore=max(rTrue,0.5*uMinPx), keep=(rTrue*rTrue)/(rCore*rCore);
  // seen from the front: full; from the side: less; from behind the wall: nothing
  float front=smoothstep(-0.2,0.5,dot(n,normalize(uCam-w)));
  vec3 lin=mix(iCol/12.92,pow((iCol+0.055)/1.055,vec3(2.4)),step(vec3(0.04045),iCol));
  vC=lin*min(iLook.y*keep*front,uCoreMax); vH=lin*min(iLook.z*keep*front*uGlare,uGlareMax);
  vP=position.xy;
  vec2 px=position.xy*rCore*uHalo*2.0/uRes;
  gl_Position=vec4(c.xy+px*c.w,c.z,c.w);
  // the depth of this corner as a point of the pixel's own plane (the dot lies flat on its wall, however large it is
  // drawn): where the view ray through the corner meets the plane through the pixel with its normal
  vec2 q=c.xy/c.w+px; vec4 a=uInvVP*vec4(q,-1.0,1.0), b=uInvVP*vec4(q,1.0,1.0); vec3 p0=a.xyz/a.w, d=b.xyz/b.w-p0;
  float dn=dot(d,n); vW=c.w;
  if(abs(dn)>1e-6*length(d)){ float s=dot(w-p0,n)/dn; vec4 h=uVP*vec4(p0+s*d,1.0); if(h.w>0.0) vW=clamp(h.w,0.5*c.w,2.0*c.w); }
  if(c.w<0.05||iLook.z*front<1e-5) gl_Position=vec4(2.0,2.0,2.0,1.0);
}`;
export const FACADE_FRAG = /* glsl */ `precision highp float; precision highp sampler2D;
in vec2 vP; in vec3 vC; in vec3 vH; in float vW; out vec4 outC;
uniform sampler2D tPos; uniform float uHalo;
void main(){
  float rho=length(vP)*uHalo; if(rho>uHalo) discard;                  // in dot radii
  float core=1.0-smoothstep(0.7,1.0,rho), halo=pow(max(0.0,1.0-rho/uHalo),2.0);
  vec3 c=vC*core+vH*halo;
  // hidden behind what stands nearer than the pixel's plane (a pillar, a balcony): gone 8 mm behind it
  c*=clamp((texelFetch(tPos,ivec2(gl_FragCoord.xy),0).w-vW)/0.008+1.0,0.0,1.0);
  outC=vec4(c,0.0);
}`;

/**
 * The engine's facade: created for a scene (engine.setScene), null when the project has no facade pixel.
 *   maxLights            lights it may add (the engine sizes its light table with it)
 *   update(t) → Promise  colours at show time t (videos read at their frame first)
 *   lights()             the patches as lights now (engine._lamps)
 *   draw(engine, set, vp, cam, mirror)   the pixels into set.hdr (engine._view, before the water)
 */
export function createFacade(sc) {
  const data = facadeData(sc?.facades);
  if (!data) return null;
  const n = data.model.count, media = mediaSource((id, t) => sc.mediaFor?.(id, t));
  media.info = (id) => sc.mediaFor?.info?.(id) || null;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute("iPos", new THREE.InstancedBufferAttribute(data.model.positions, 3));
  g.setAttribute("iNor", new THREE.InstancedBufferAttribute(data.model.normals, 3));
  g.setAttribute("iLook", new THREE.InstancedBufferAttribute(data.look, 3));
  const bytes = new Uint8Array(n * 3), col = new THREE.InstancedBufferAttribute(bytes, 3, true); col.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("iCol", col); g.instanceCount = n;
  const u = { tPos: { value: null }, uVP: { value: new THREE.Matrix4() }, uInvVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uRes: { value: new THREE.Vector2(1, 1) }, uMirror: { value: 0 }, uMH: { value: 0 },
    uMinPx: { value: FACADE_MIN_PX }, uHalo: { value: FACADE_HALO }, uCoreMax: { value: FACADE_CORE_MAX }, uGlare: { value: FACADE_GLARE }, uGlareMax: { value: FACADE_GLARE_MAX } };
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FACADE_VERT, fragmentShader: FACADE_FRAG, uniforms: u, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(mesh);
  let lights = [], at = null;
  return {
    data, count: n, maxLights: data.patches.length,
    async update(t) {
      const moved = await media.prepare(data.list, t);
      if (at === t && !moved) return;
      at = t;
      const c = facadeFrame(data.model, t, { media, out: data.colors });
      for (let i = 0; i < c.length; i++) { const v = c[i]; bytes[i] = v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0; }
      col.needsUpdate = true;
      lights = facadeLights(data);
    },
    lights: () => lights,
    draw(engine, set, vp, cam, mirror) {
      u.tPos.value = set.geo.textures[0]; u.uVP.value = vp; u.uInvVP.value.copy(vp).invert(); u.uCam.value.copy(cam); u.uRes.value.set(set.W, set.H); u.uMirror.value = mirror ? 1 : 0; u.uMH.value = engine.mirrorH || 0;
      engine._draw(scene, set.hdr);
    },
    dispose() { g.dispose(); mat.dispose(); media.dispose(); },
  };
}
