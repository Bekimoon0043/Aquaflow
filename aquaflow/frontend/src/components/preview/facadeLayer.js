/**
 * facadeLayer.js — LED facades drawn in a 3D view (classic view and Studio look).
 *
 * Built from engineering/ledFacade.js (the project's `engineering.led_facades`): every pixel of every element is
 * one point of ONE draw call, lit with the colour ledFacade.facadeFrame gives it at the show time. 50 000 pixels
 * are one buffer of positions (set when the layout changes) and one of colours (written every frame).
 *   • a pixel is a soft round dot of its real size, never smaller than a few screen pixels, added to the picture
 *     (it glows in the dark and shows by day); bright pixels bloom where the view has bloom;
 *   • a wall-washer pixel is drawn dim (you see the fixture, not its beam): its light is on the wall;
 *   • strips and grid outlines are thin dark lines, so the layout shows with the pixels off;
 *   • glowEmitters(): the light the facade throws on its surroundings, as patches of pixels in the form
 *     surfaceLighting.js takes (the same as LED screens): dots light what is in front of the wall, washers the
 *     wall behind them (ledFacade.facadeGlowPatches).
 *
 * How bright a pixel is drawn: FACADE_DISPLAY_5CD × (cd / 5)^0.5 at its centre (the views are exposed for a
 * night scene; a true 5 cd dot would be plain white). The light it throws uses the true candela.
 *
 * API: new FacadeLayer(THREE, parent, { media, source })
 *   sync(list)                       the project's led_facades list; laid out again only where it changed
 *   update(showT, { playing })       per frame: colours at show time, videos on the show clock
 *   prepareFrame(t) → Promise         videos exactly at show time t (frame-exact video export)
 *   glowEmitters() → emitters         see above
 *   setSelected(id), setDraft(element | null), pickHit(raycaster) → { id, distance } | null, dispose()
 *   count (pixels), model (ledFacade.compileFacades), colors (Float32Array, the last frame)
 */
import { compileFacades, facadeFrame, facadeGlowPatches, patchLinear, facadeMediaAt, facadesOf, normalizeElement, pixelLayout, lineSegments } from "../../engineering/ledFacade.js";
import { mediaLibrary as defaultMedia } from "./mediaLibrary.js";

export const FACADE_DISPLAY_5CD = 2.2;
/** Display level of a pixel of `cd` candela (see the header). */
export const facadeDisplayLevel = (cd) => (cd > 0 ? Math.min(8, Math.max(0.4, FACADE_DISPLAY_5CD * Math.sqrt(cd / 5))) : 0);
/** A pixel is never drawn smaller than this (drawing-buffer pixels across). */
export const MIN_DOT_PX = 3;
/** Patches the facades light the scene with (all elements together). */
export const FACADE_GLOW_PATCHES = 40;
/** How often a video is read again for the pixels (s). */
const SAMPLE_EVERY_S = 1 / 30;

const VERT = /* glsl */ `
attribute vec3 color; attribute vec3 facing; attribute vec2 look;
uniform float uScale; uniform float uMinPx; uniform float uOrtho;
varying vec3 vColor; varying float vCore;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  float px = look.x * uScale / (uOrtho > 0.5 ? 1.0 : max(0.05, -mv.z));
  float size = clamp(max(px, uMinPx), 1.0, 96.0);
  gl_PointSize = size;
  // a dot smaller than the smallest drawn size keeps its light, spread over that size (never below a twelfth: it stays seen)
  float keep = clamp((px * px) / (size * size), 0.085, 1.0);
  // seen from the front: full; from the side: less; from behind the wall: a little spill
  vec3 n = normalize(mat3(modelMatrix) * facing), v = normalize(cameraPosition - wp.xyz);
  float front = smoothstep(-0.25, 0.45, dot(n, v));
  vColor = pow(color, vec3(2.2)) * look.y * keep * (0.06 + 0.94 * front);
  vCore = clamp(size / 6.0, 0.0, 1.0);
}`;

const FRAG = /* glsl */ `
varying vec3 vColor; varying float vCore;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  // a bright core with a soft edge; a very small dot is all core
  float a = mix(1.0 - r2, exp(-3.2 * r2) * (1.0 - r2 * r2) * 1.35, vCore);
  gl_FragColor = vec4(vColor * a, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const key = (v) => JSON.stringify(v);

/** Pictures and videos for ledFacade.facadeFrame, read from the media library's elements (a small copy a frame). */
export function createFacadeMedia(media, channel) {
  const copies = new Map();     // `${id}|${w}x${h}` → { canvas, ctx, pic, at, stamp }
  const ready = (el) => el && (el.tagName === "VIDEO" ? el.readyState >= 2 : el.complete && el.naturalWidth > 0);
  return {
    channel,
    info: (id) => media.mediaInfo?.(id) || null,
    element: (id) => media.mediaElement?.(id, channel) || null,
    /** Forget the copies (after an exact seek: the next sample reads the video again). */
    stale() { for (const c of copies.values()) c.at = -1e9; },
    sample(id, _timeS, hint = {}) {
      if (!id || typeof document === "undefined") return null;
      const el = media.mediaElement?.(id, channel);
      if (!ready(el)) return null;
      const w = Math.max(2, Math.min(512, Math.round(hint.w || 64))), h = Math.max(2, Math.min(512, Math.round(hint.h || 36)));
      const k = `${id}|${w}x${h}`, video = el.tagName === "VIDEO", now = (globalThis.performance?.now?.() ?? Date.now()) / 1000;
      let c = copies.get(k);
      if (!c) { c = { canvas: document.createElement("canvas"), pic: null, at: -1e9, el: null }; c.canvas.width = w; c.canvas.height = h; copies.set(k, c); }
      if (c.pic && c.el === el && (!video || now - c.at < SAMPLE_EVERY_S)) return c.pic;
      try {
        const g = c.ctx || (c.ctx = c.canvas.getContext("2d", { willReadFrequently: true }));
        if (!g) return null;
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
        g.drawImage(el, 0, 0, w, h);
        c.pic = { w, h, data: g.getImageData(0, 0, w, h).data }; c.at = now; c.el = el;
        return c.pic;
      } catch { return null; }
    },
    dispose() { copies.clear(); },
  };
}

export class FacadeLayer {
  constructor(THREE, parent, { media = defaultMedia, source = "classic" } = {}) {
    this.T = THREE; this.media = media; this.source = source;
    this.root = new THREE.Group(); this.root.name = "LED facades";
    parent?.add(this.root);
    this.sampler = createFacadeMedia(media, `facade:${source}`);
    this.list = []; this.model = null; this.colors = new Float32Array(0);
    this.layoutKey = null; this.contentKey = null;
    this.points = null; this.lines = null; this.outline = null; this.draft = null;
    this.patches = []; this.selectedId = null; this.time = 0; this._lastT = null; this._hasMedia = false; this._dirty = true;
  }

  /** Pixels drawn. */
  get count() { return this.model?.count || 0; }

  /** The project's led_facades list (engineering.led_facades), raw or normalised. */
  sync(list = []) {
    const els = facadesOf(list);
    // What decides where the pixels are; everything else (content, cues, patch) only changes their colours.
    const layoutKey = key(els.map((e) => [e.id, e.shape, e.points, e.closed, e.count, e.reverse, e.origin, e.s, e.t, e.widthM, e.heightM, e.pitchM, e.pitchVM, e.wiring, e.snake, e.start, e.on, e.cd, e.beam, e.dotMm]));
    this.list = Array.isArray(list) ? list : [];
    this.model = compileFacades(this.list);
    this._hasMedia = facadeMediaAt(this.list, 0).length > 0 || this.list.some((m) => m?.content?.effect === "media");
    this._dirty = true;
    if (layoutKey !== this.layoutKey) { this.layoutKey = layoutKey; this._build(); }
    this.setSelected(this.selectedId);
  }

  _clear() {
    for (const o of [this.points, this.lines]) if (o) { this.root.remove(o); o.geometry.dispose(); o.material.dispose(); }
    this.points = null; this.lines = null;
  }

  _build() {
    const T = this.T, m = this.model;
    this._clear();
    this.colors = new Float32Array(m.count * 3); this.bytes = new Uint8Array(m.count * 3);
    this.patches = facadeGlowPatches(m, { maxTotal: FACADE_GLOW_PATCHES });
    if (!m.count) return;
    const look = new Float32Array(m.count * 2);
    for (const E of m.elements) {
      const size = E.el.dotMm / 1000, level = facadeDisplayLevel(E.el.cd) * (E.el.beam === "wash" ? 0.3 : 1);
      for (let k = E.start; k < E.start + E.count; k++) { look[k * 2] = size; look[k * 2 + 1] = level; }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(m.positions, 3));
    geo.setAttribute("facing", new T.BufferAttribute(m.normals, 3));
    geo.setAttribute("look", new T.BufferAttribute(look, 2));
    this.colorAttr = new T.BufferAttribute(this.bytes, 3, true); this.colorAttr.setUsage(T.DynamicDrawUsage);
    geo.setAttribute("color", this.colorAttr);
    geo.computeBoundingSphere();
    const mat = new T.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: { uScale: { value: 600 }, uMinPx: { value: MIN_DOT_PX }, uOrtho: { value: 0 } },
      transparent: true, depthWrite: false, depthTest: true, blending: T.AdditiveBlending, toneMapped: true,
    });
    const pts = new T.Points(geo, mat);
    pts.name = "LED facade pixels"; pts.renderOrder = 6; pts.frustumCulled = false;
    pts.userData = { facade: true, noSurfaceLight: true };
    pts.raycast = () => {};                 // never in the way of a click on the building behind (pickHit finds an element)
    // the size of a dot on the picture follows the camera and the drawing buffer of whoever draws it
    pts.onBeforeRender = (renderer, _scene, camera) => {
      const h = renderer.getDrawingBufferSize(this._size || (this._size = new T.Vector2())).y;
      // perspective: pixels a metre at 1 m; a plan / elevation view: pixels a metre
      mat.uniforms.uOrtho.value = camera.isOrthographicCamera ? 1 : 0;
      mat.uniforms.uScale.value = (h * camera.projectionMatrix.elements[5]) / 2;
      mat.uniforms.uMinPx.value = MIN_DOT_PX * Math.max(1, h / 1080);
    };
    this.points = pts; this.root.add(pts);
    // the strips and the grids' borders: dark lines, seen with the pixels off
    const seg = [];
    for (const E of m.elements) for (const [a, b] of outlineOf(E.el)) seg.push(a.x, a.y, a.z, b.x, b.y, b.z);
    if (seg.length) {
      const lg = new T.BufferGeometry(); lg.setAttribute("position", new T.Float32BufferAttribute(seg, 3));
      this.lines = new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x2a3038, transparent: true, opacity: 0.85, depthWrite: false }));
      this.lines.name = "LED facade strips"; this.lines.userData = { facade: true, noSurfaceLight: true }; this.lines.frustumCulled = false; this.lines.raycast = () => {};
      this.root.add(this.lines);
    }
  }

  /** Per frame. showT: show time (s) or null when no show runs; playing: the show clock runs. */
  update(showT, { playing = false } = {}) {
    const m = this.model;
    if (!m?.count) return;
    const t = this.media.previewTime?.() ?? (showT ?? 0);
    this.time = t;
    if (this._hasMedia) {
      const running = !!playing || this.media.previewTime?.() != null;
      for (const v of facadeMediaAt(this.list, t, this.sampler.info)) {
        if (this.sampler.info(v.mediaId)?.kind === "video" || this.sampler.element(v.mediaId)?.tagName === "VIDEO") this.media.setMediaTime?.(v.mediaId, this.sampler.channel, { time: v.timeS, playing: running, rate: 1 });
      }
    }
    if (!this._dirty && !this._hasMedia && t === this._lastT) return;      // nothing moved: the picture stands
    this._paint(t);
  }

  _paint(t) {
    const m = this.model, c = this.colors, b = this.bytes;
    facadeFrame(m, t, { media: this.sampler, out: c });
    for (let i = 0; i < c.length; i++) { const v = c[i]; b[i] = v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0; }
    if (this.colorAttr) this.colorAttr.needsUpdate = true;
    this._lastT = t; this._dirty = false; this._glow = null;
  }

  /** Every video exactly at show time t (paused), then the pixels' colours: for a frame-exact video export. */
  async prepareFrame(t) {
    if (!this.model?.count) return;
    if (this._hasMedia) {
      const jobs = [];
      for (const v of facadeMediaAt(this.list, t, this.sampler.info)) {
        if (this.sampler.info(v.mediaId)?.kind === "image") continue;
        jobs.push(Promise.resolve(this.media.seekMediaExact?.(v.mediaId, this.sampler.channel, v.timeS)).catch(() => {}));
      }
      await Promise.all(jobs);
      this.sampler.stale();
    }
    this.time = t;
    this._paint(t);
  }

  /**
   * The facades' light on their surroundings: emitters in surfaceLighting's form (`lambert: true`, as the LED
   * screens' glow): a patch of pixels each, cd = all its pixels at full white, rgb = their linear colour now × cd.
   */
  glowEmitters({ pushM = 0.04 } = {}) {
    if (this._glow) return this._glow;
    const out = [], c = [0, 0, 0];
    for (const p of this.patches) {
      patchLinear(p, this.colors, c);
      if (c[0] + c[1] + c[2] < 1e-4 || !(p.cd > 0)) continue;
      const n = p.normal;
      out.push({
        id: `facade:${p.element}`, x: p.position.x + n[0] * pushM, y: p.position.y + n[1] * pushM, z: p.position.z + n[2] * pushM,
        dir: [n[0], n[1], n[2]], right: p.right, tanA: 1, tanB: 1, soft: 0, lambert: true, areaM2: p.areaM2,
        cd: p.cd, rgb: [c[0] * p.cd, c[1] * p.cd, c[2] * p.cd], range: Math.min(80, Math.max(1.5, 4 * Math.sqrt(p.cd))),
      });
    }
    this._glow = out;
    return out;
  }

  setSelected(id) {
    const T = this.T;
    this.selectedId = id || null;
    if (this.outline) { this.root.remove(this.outline); this.outline.geometry.dispose(); this.outline.material.dispose(); this.outline = null; }
    const E = this.model?.elements.find((e) => e.el.id === this.selectedId);
    if (!E) return;
    this.outline = lineObject(T, outlineOf(E.el), 0xffd24a, 1);
    this.outline.renderOrder = 7; this.outline.material.depthTest = false;
    this.root.add(this.outline);
  }

  /** The element being drawn by the tool (its line or rectangle and its first pixels), or null. */
  setDraft(el) {
    const T = this.T;
    if (this.draft) { this.root.remove(this.draft); this.draft.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.draft = null; }
    const e = el && normalizeElement({ id: "draft", ...el });
    if (!e) return;
    try {
      const grp = new T.Group(); grp.userData = { draft: true };
      const ln = lineObject(T, outlineOf(e), 0x66d9ff, 1); ln.material.depthTest = false; ln.renderOrder = 8; grp.add(ln);
      const lay = pixelLayout(e, 6000);
      if (lay.count) {
        const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(lay.positions, 3));
        const p = new T.Points(g, new T.PointsMaterial({ color: 0x9be7ff, size: 3, sizeAttenuation: false, depthTest: false, transparent: true, opacity: 0.9, toneMapped: false }));
        p.renderOrder = 8; p.frustumCulled = false; grp.add(p);
      }
      this.draft = grp; this.root.add(grp);
    } catch { /* an impossible draft shows nothing */ }
  }

  /** The nearest element under a ray: { id, distance } or null. A strip is hit within a hand's width of it. */
  pickHit(raycaster) {
    const ray = raycaster?.ray; if (!ray || !this.model) return null;
    const o = ray.origin, d = ray.direction;
    let best = null;
    for (const E of this.model.elements) {
      const el = E.el;
      if (el.shape === "grid") {
        const n = [el.s[1] * el.t[2] - el.s[2] * el.t[1], el.s[2] * el.t[0] - el.s[0] * el.t[2], el.s[0] * el.t[1] - el.s[1] * el.t[0]];
        const den = d.x * n[0] + d.y * n[1] + d.z * n[2]; if (Math.abs(den) < 1e-9) continue;
        const k = ((el.origin.x - o.x) * n[0] + (el.origin.y - o.y) * n[1] + (el.origin.z - o.z) * n[2]) / den; if (k <= 0) continue;
        const p = [o.x + d.x * k - el.origin.x, o.y + d.y * k - el.origin.y, o.z + d.z * k - el.origin.z];
        const u = p[0] * el.s[0] + p[1] * el.s[1] + p[2] * el.s[2], v = p[0] * el.t[0] + p[1] * el.t[1] + p[2] * el.t[2];
        if (u >= 0 && u <= el.widthM && v >= 0 && v <= el.heightM && (!best || k < best.distance)) best = { id: el.id, distance: k };
      } else {
        for (const g of lineSegments(el)) {
          const h = raySegment(o, d, g.a, g.b);
          if (h && h.gap <= 0.12 + h.along * 0.012 && (!best || h.along < best.distance)) best = { id: el.id, distance: h.along };
        }
      }
    }
    return best;
  }

  dispose() {
    this._clear(); this.setDraft(null);
    if (this.outline) { this.root.remove(this.outline); this.outline.geometry.dispose(); this.outline.material.dispose(); this.outline = null; }
    this.sampler.dispose();
    this.root.parent?.remove(this.root);
  }
}

/** The lines that show an element with its pixels off: [[a, b]] (world points). */
export function outlineOf(el) {
  if (el.shape === "grid") {
    const o = el.origin, at = (u, v) => ({ x: o.x + el.s[0] * u + el.t[0] * v, y: o.y + el.s[1] * u + el.t[1] * v, z: o.z + el.s[2] * u + el.t[2] * v });
    const c = [at(0, 0), at(el.widthM, 0), at(el.widthM, el.heightM), at(0, el.heightM)];
    return [[c[0], c[1]], [c[1], c[2]], [c[2], c[3]], [c[3], c[0]]];
  }
  return lineSegments(el).map((g) => [g.a, g.b]);
}

function lineObject(T, segs, color, opacity) {
  const arr = [];
  for (const [a, b] of segs) arr.push(a.x, a.y, a.z, b.x, b.y, b.z);
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(arr, 3));
  const l = new T.LineSegments(g, new T.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false }));
  l.frustumCulled = false; l.userData = { facade: true, noSurfaceLight: true }; l.raycast = () => {};
  return l;
}

/** Closest approach of a ray (origin o, unit direction d) to the segment a–b: { gap (m), along (m along the ray) } or null behind the ray. */
export function raySegment(o, d, a, b) {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, wx = o.x - a.x, wy = o.y - a.y, wz = o.z - a.z;
  const A = d.x * d.x + d.y * d.y + d.z * d.z, B = d.x * ux + d.y * uy + d.z * uz, Cc = ux * ux + uy * uy + uz * uz;
  const D = d.x * wx + d.y * wy + d.z * wz, E = ux * wx + uy * wy + uz * wz, den = A * Cc - B * B;
  let s = den > 1e-12 ? (A * E - B * D) / den : 0;
  s = Math.min(1, Math.max(0, s));
  const t = (B * s - D) / A;
  if (t <= 0) return null;
  const gx = o.x + d.x * t - (a.x + ux * s), gy = o.y + d.y * t - (a.y + uy * s), gz = o.z + d.z * t - (a.z + uz * s);
  return { gap: Math.hypot(gx, gy, gz), along: t };
}
