/**
 * screenLayer.js — LED screens drawn in a 3D view (classic view and Studio look).
 *
 * Built from the data model of engineering/mediaSurfaces.js (screens of `engineering.media_surfaces`);
 * the pictures and videos come from mediaLibrary.js. Each screen is
 *   • its face: a ShaderMaterial that shows the content at the screen's luminance, with the LED pixel grid
 *     up close (round LEDs at the pixel pitch, cabinet seams), see-through gaps for mesh and line bars,
 *     brightness falling off with the viewing angle, white point, gamma and black level;
 *   • its body: back box and frame (cabinets) or rails (mesh, bars), and brackets to the wall.
 * Face and body carry userData.screenId; the face also userData.noSurfaceLight (fixture light must not
 * light the emissive face itself).
 *
 * How bright a screen is drawn: the views are exposed for a night scene (surfaceLighting's lux gain: a 100 lx
 * wall shows about 0.8). A true 1000-nit screen is ~60 times brighter than such a wall and would be plain white
 * after tone mapping, so the preview draws it at SCREEN_DISPLAY_1000 × (nits / 1000)^SCREEN_DISPLAY_POWER
 * (a camera exposed for the screen); its colours stay and the brightest screens bloom. Render can use the
 * true luminance (brightnessNits) in its own HDR.
 *
 * API: new ScreenLayer(THREE, parent, { media, source })
 *   sync(screens)                    the project's screens (normalised); rebuilt only where they changed
 *   update(showT, { playing })       per frame: content at show time (cues), video clocks, uniforms
 *   prepareFrame(t) → Promise         videos exactly at show time t (frame-exact video export)
 *   lightSamples() → [{ screenId, position, normal, areaM2, uv, nits, rgbNits: [r, g, b] }]
 *                                     patches of every lit screen with the luminance (cd/m², linear RGB) of the
 *                                     content there (mediaSurfaces.screenIlluminanceAt gives lux from them)
 *   setSelected(id), setDraft(screen | null), pick(raycaster) → screenId, pickHit(raycaster) → { id, distance }, dispose()
 */
import {
  screenGeometry, screenResolution, contentAt, contentTransform, mediaTimeAt, whiteRgb, screenLightSamples, applyTransform, ledCoverage,
} from "../../engineering/mediaSurfaces.js";
import { mediaLibrary as defaultMedia } from "./mediaLibrary.js";

export const SCREEN_DISPLAY_1000 = 1.4;
export const SCREEN_DISPLAY_POWER = 0.5;
/** Display level of a screen running at `nits` (see the header). */
export const screenDisplayLevel = (nits) => (nits > 0 ? SCREEN_DISPLAY_1000 * Math.pow(nits / 1000, SCREEN_DISPLAY_POWER) : 0);
/** Colour of the LED face when dark (linear): black mask with a little sheen. */
const FACE_BLACK = 0.012;
/** How often a video's colours are read again for the light it throws (s). */
const SAMPLE_EVERY_S = 0.25;

const VERT = /* glsl */ `
attribute vec2 uvPanel;
attribute vec2 metres;
attribute float panelLength;
varying vec2 vUv; varying vec2 vUvP; varying vec2 vM; varying float vPL; varying vec3 vWPos; varying vec3 vWN;
#include <fog_pars_vertex>
void main() {
  vUv = uv; vUvP = uvPanel; vM = metres; vPL = panelLength;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWPos = wp.xyz; vWN = normalize(mat3(modelMatrix) * normal);
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap; uniform float uHasMap; uniform vec3 uColor; uniform float uRepeat;
uniform vec3 uXu; uniform vec3 uXv; uniform float uSpanPanel; uniform vec2 uFace;
uniform float uLevel; uniform vec3 uWhite; uniform float uGammaAdj; uniform float uBlack;
uniform vec2 uCell; uniform vec2 uStruct; uniform float uFill; uniform vec2 uCab; uniform float uSeam;
uniform vec2 uViewM; uniform vec3 uUp; uniform float uOn; uniform float uSee; uniform float uBase;
varying vec2 vUv; varying vec2 vUvP; varying vec2 vM; varying float vPL; varying vec3 vWPos; varying vec3 vWN;
#include <fog_pars_fragment>
void main() {
  vec2 uv = mix(vUv, vUvP, uSpanPanel);
  // LED cells in metres along / up the face.
  vec2 cell = vM / uCell;
  vec2 fw = max(fwidth(cell), vec2(1e-5));
  float far = smoothstep(0.22, 0.7, max(fw.x, fw.y));          // 0: cells several screen pixels wide, 1: below a pixel
  vec2 f = fract(cell) - 0.5;
  // Structure: mesh strips and line bars cover uStruct of the cell on each axis (1: all of it).
  vec2 inStrip = 1.0 - smoothstep(uStruct * 0.5 - fw, uStruct * 0.5 + fw, abs(f));
  inStrip = mix(inStrip, uStruct, far);
  inStrip = mix(inStrip, vec2(1.0), step(0.999, uStruct));
  float alpha = inStrip.x * inStrip.y;
  float coverage = uStruct.x * uStruct.y;
  // Round LEDs filling uFill of the lit part of the cell; the mean over a cell stays 1.
  vec2 p = f / max(uStruct, vec2(1e-3));
  float rr = sqrt(uFill / 3.14159265);
  float pw = max(fw.x / uStruct.x, fw.y / uStruct.y);
  float dm = 1.0 - smoothstep(rr - pw, rr + pw, length(p));
  float dots = mix(dm / (3.14159265 * rr * rr), 1.0, max(far, step(0.999, uFill)));
  // Cabinet seams: a thin dark line where modules meet, seen up close.
  vec2 cm = abs(fract(vM / uCab + 0.5) - 0.5) * uCab;
  vec2 cfw = max(fwidth(vM), vec2(1e-6));
  float seam = 1.0 - 0.6 * (1.0 - smoothstep(uSeam, uSeam + cfw.x * 1.5, min(cm.x, cm.y))) * (1.0 - far);
  // Each LED shows the content at its centre up close; far away the content is filtered.
  vec2 snapped = (floor(cell) + 0.5) * uCell - vM;
  vec2 uvQ = uv + snapped * vec2(1.0 / max(1e-4, mix(uFace.x, vPL, uSpanPanel)), 1.0 / max(1e-4, uFace.y)) * (1.0 - far);
  vec2 muvC = vec2(dot(uXu, vec3(uv, 1.0)), dot(uXv, vec3(uv, 1.0)));
  vec2 muv = vec2(dot(uXu, vec3(uvQ, 1.0)), dot(uXv, vec3(uvQ, 1.0)));
  vec3 c = uColor;
  if (uHasMap > 0.5) {
    vec2 tuv = uRepeat > 0.5 ? fract(muv) : muv;
    float inside = uRepeat > 0.5 ? 1.0 : step(0.0, muv.x) * step(muv.x, 1.0) * step(0.0, muv.y) * step(muv.y, 1.0);
    c = textureGrad(uMap, tuv, dFdx(muvC), dFdy(muvC)).rgb * inside;
  }
  c = pow(max(c, vec3(0.0)), vec3(uGammaAdj)) * uWhite;
  c = uBlack + (1.0 - uBlack) * c;
  // Brightness falls with the angle it is seen at, across and up the face.
  vec3 n = normalize(vWN), v = normalize(cameraPosition - vWPos);
  float dw = dot(v, n);
  vec3 sd = normalize(cross(uUp, n));
  float ds = dot(v, sd), dt = dot(v, uUp);
  float view = dw > 0.0 ? pow(dw / max(1e-4, length(vec2(ds, dw))), uViewM.x) * pow(dw / max(1e-4, length(vec2(dt, dw))), uViewM.y) : 0.0;
  if (!gl_FrontFacing) view = 0.0;
  vec3 emit = c * uLevel * uOn * view * dots * seam;
  // Premultiplied: the dark face where there is structure, plus the light of the LEDs on it.
  vec3 col = vec3(uBase) * alpha + emit * (alpha / max(1e-3, coverage));
  gl_FragColor = vec4(col, uSee > 0.5 ? alpha : 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// ── test patterns ────────────────────────────────────────────────────────────────────────
function patternCanvas(kind, screen, res) {
  if (typeof document === "undefined") return null;
  const aspect = res.pixelsWide / Math.max(1, res.pixelsHigh);
  let w = Math.min(2048, Math.max(64, res.pixelsWide)), h = Math.round(w / aspect);
  if (h > 2048) { h = 2048; w = Math.max(16, Math.round(h * aspect)); }
  h = Math.max(16, h);
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext?.("2d"); if (!g) return null;
  const bars = ["#c0c0c0", "#c0c000", "#00c0c0", "#00c000", "#c000c0", "#c00000", "#0000c0"];
  if (kind === "bars") {
    bars.forEach((c, i) => { g.fillStyle = c; g.fillRect(Math.floor((i * w) / 7), 0, Math.ceil(w / 7) + 1, h * 0.7); });
    ["#0000c0", "#131313", "#c000c0", "#131313", "#00c0c0", "#131313", "#c0c0c0"].forEach((c, i) => { g.fillStyle = c; g.fillRect(Math.floor((i * w) / 7), h * 0.7, Math.ceil(w / 7) + 1, h * 0.08); });
    const ramp = g.createLinearGradient(0, 0, w, 0); ramp.addColorStop(0, "#000"); ramp.addColorStop(1, "#fff");
    g.fillStyle = ramp; g.fillRect(0, h * 0.78, w, h * 0.22);
  } else if (kind === "gradient") {
    ["#ffffff", "#ff0000", "#00ff00", "#0000ff"].forEach((c, i) => {
      const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "#000"); gr.addColorStop(1, c);
      g.fillStyle = gr; g.fillRect(0, (i * h) / 4, w, h / 4 + 1);
    });
  } else if (kind === "checker") {
    const n = Math.max(2, Math.round(h / 8));
    for (let y = 0; y < h; y += n) for (let x = 0; x < w; x += n) { g.fillStyle = ((x / n + y / n) & 1) ? "#f2f2f2" : "#101010"; g.fillRect(x, y, n, n); }
  } else if (kind === "black") {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
  } else {
    // Grid: lines every 1/8 of the height, a circle, diagonals, colour bars and the screen's numbers.
    g.fillStyle = "#151a22"; g.fillRect(0, 0, w, h);
    const step = Math.max(4, Math.round(h / 8)), lw = Math.max(1, Math.round(h / 200));
    g.strokeStyle = "#d8dde6"; g.lineWidth = lw;
    for (let x = (w / 2) % step; x <= w; x += step) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = (h / 2) % step; y <= h; y += step) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = "#ffcf40"; g.lineWidth = lw * 2;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, h * 0.42, 0, Math.PI * 2); g.stroke();
    bars.forEach((c, i) => { g.fillStyle = c.replace(/c0/g, "ff"); g.fillRect(w / 2 - h * 0.6 + (i * h * 1.2) / 7, h * 0.36, (h * 1.2) / 7 + 1, h * 0.12); });
    g.fillStyle = "#ffffff"; g.font = `bold ${Math.max(8, Math.round(h * 0.07))}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(String(screen.name || "Screen").slice(0, 40), w / 2, h * 0.6);
    g.font = `${Math.max(7, Math.round(h * 0.05))}px sans-serif`;
    g.fillText(`${res.pixelsWide} × ${res.pixelsHigh} px · P${screen.pixelPitchMm} · ${res.faceLengthM} × ${res.heightM} m`, w / 2, h * 0.7);
    g.strokeStyle = "#ff3030"; g.lineWidth = lw * 3; g.strokeRect(lw * 1.5, lw * 1.5, w - lw * 3, h - lw * 3);
  }
  return cv;
}

const contentKey = (c) => JSON.stringify([c.source, c.pattern, c.color, c.mediaId]);
const mediaIdsOf = (s) => [s.content, ...(s.cues || [])].filter((c) => c && (c.source === "media" || (c.mediaId && c.source !== "pattern" && c.source !== "color"))).map((c) => c.mediaId).filter(Boolean);

export class ScreenLayer {
  constructor(THREE, parent, { media = defaultMedia, source = "classic" } = {}) {
    this.T = THREE; this.media = media; this.source = source;
    this.root = new THREE.Group(); this.root.name = "LED screens";
    parent?.add(this.root);
    this.entries = new Map();       // id → entry
    this.selectedId = null;
    this.draft = null;
    this.time = 0;
    this._lastT = null;
  }

  /** The project's screens (normalised, mediaSurfaces.screensOf). */
  sync(screens = []) {
    const seen = new Set();
    for (const s of screens) {
      if (!s?.id) continue;
      seen.add(s.id);
      const e = this.entries.get(s.id);
      const geoKey = JSON.stringify([s.shape, s.heightM, s.widthM, s.curveDeg, s.legAM, s.legBM, s.cornerRadiusM, s.cornerDeg, s.panels, s.radiusM, s.wrapDeg, s.outline,
        s.origin, s.facingDeg, s.tiltDeg, s.rollDeg, s.mountOffsetM, s.depthM, s.frameMm, s.led]);
      if (e && e.geoKey === geoKey) { e.screen = s; this._configure(e); continue; }
      if (e) this._remove(s.id);
      this._build(s, geoKey);
    }
    for (const id of [...this.entries.keys()]) if (!seen.has(id)) this._remove(id);
    this.setSelected(this.selectedId);
  }

  _build(s, geoKey) {
    const T = this.T, g = screenGeometry(s);
    const faceGeo = new T.BufferGeometry();
    faceGeo.setAttribute("position", new T.Float32BufferAttribute(g.face.positions, 3));
    faceGeo.setAttribute("normal", new T.Float32BufferAttribute(g.face.normals, 3));
    faceGeo.setAttribute("uv", new T.Float32BufferAttribute(g.face.uvs, 2));
    faceGeo.setAttribute("uvPanel", new T.Float32BufferAttribute(g.face.uvPanels, 2));
    faceGeo.setAttribute("metres", new T.Float32BufferAttribute(g.face.metres, 2));
    faceGeo.setAttribute("panelLength", new T.Float32BufferAttribute(g.face.panelLengths, 1));
    faceGeo.setIndex(g.face.indices);
    faceGeo.computeBoundingSphere(); faceGeo.computeBoundingBox();
    const see = s.led !== "cabinet";
    const mat = new T.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, fog: true, toneMapped: true,
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, {
        uMap: { value: null }, uHasMap: { value: 0 }, uColor: { value: new T.Color(0, 0, 0) }, uRepeat: { value: 0 },
        uXu: { value: new T.Vector3(1, 0, 0) }, uXv: { value: new T.Vector3(0, 1, 0) }, uSpanPanel: { value: 0 }, uFace: { value: new T.Vector2(1, 1) },
        uLevel: { value: 1 }, uWhite: { value: new T.Vector3(1, 1, 1) }, uGammaAdj: { value: 1 }, uBlack: { value: 0 },
        uCell: { value: new T.Vector2(0.01, 0.01) }, uStruct: { value: new T.Vector2(1, 1) }, uFill: { value: 0.35 }, uCab: { value: new T.Vector2(0.5, 0.5) }, uSeam: { value: 0.0015 },
        uViewM: { value: new T.Vector2(1, 1) }, uUp: { value: new T.Vector3(0, 1, 0) }, uOn: { value: 1 }, uSee: { value: see ? 1 : 0 }, uBase: { value: FACE_BLACK },
      }]),
      side: see ? T.DoubleSide : T.FrontSide, transparent: see, depthWrite: !see,
      ...(see ? { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor } : {}),
    });
    const face = new T.Mesh(faceGeo, mat);
    face.name = `${s.name} (LED face)`;
    face.userData = { screenId: s.id, noSurfaceLight: true, screenFace: true };
    face.renderOrder = see ? 2 : 0;
    const bodyGeo = new T.BufferGeometry();
    bodyGeo.setAttribute("position", new T.Float32BufferAttribute(g.body.positions, 3));
    bodyGeo.setIndex(g.body.indices);
    bodyGeo.computeVertexNormals();
    const body = new T.Mesh(bodyGeo, new T.MeshStandardMaterial({ color: s.frameColor, roughness: 0.55, metalness: 0.35, side: T.DoubleSide }));
    body.name = `${s.name} (frame)`;
    body.userData = { screenId: s.id, screenBody: true };
    const group = new T.Group(); group.name = s.name; group.userData = { screenId: s.id };
    group.add(face, body);
    this.root.add(group);
    const e = { screen: s, geoKey, group, face, body, mat, frame: g.frame, faceLengthM: g.faceLengthM, texture: null, texKey: null, outline: null, unbind: [], sampler: null, samplesAt: -1e9 };
    this.entries.set(s.id, e);
    this._outlineOf(e, g);
    this._configure(e);
  }

  /** Uniforms that follow the screen's numbers (not its shape). */
  _configure(e) {
    const s = e.screen, u = e.mat.uniforms, res = screenResolution(s);
    e.res = res;
    const pitch = s.pixelPitchMm / 1000;
    if (s.led === "bars") {
      const period = (s.barWidthMm + s.barGapMm) / 1000, share = s.barWidthMm / Math.max(1e-6, s.barWidthMm + s.barGapMm);
      if (s.barDir === "vertical") { u.uCell.value.set(period, pitch); u.uStruct.value.set(share, 1); }
      else { u.uCell.value.set(pitch, period); u.uStruct.value.set(1, share); }
    } else if (s.led === "mesh") { u.uCell.value.set(pitch, pitch); u.uStruct.value.set(1, Math.max(0.05, 1 - s.transparency)); }
    else { u.uCell.value.set(pitch, pitch); u.uStruct.value.set(1, 1); }
    u.uFill.value = s.ledFill;
    u.uCab.value.set(s.cabinetWMm / 1000, s.cabinetHMm / 1000);
    u.uFace.value.set(Math.max(1e-3, res.faceLengthM), Math.max(1e-3, res.heightM));
    const half = (deg) => Math.min(89.5, deg / 2) * Math.PI / 180;
    u.uViewM.value.set(Math.log(0.5) / Math.log(Math.cos(half(s.viewingAngleHDeg))), Math.log(0.5) / Math.log(Math.cos(half(s.viewingAngleVDeg))));
    u.uUp.value.set(e.frame.T.x, e.frame.T.y, e.frame.T.z);
    const w = whiteRgb(s.whitePointK); u.uWhite.value.set(w[0], w[1], w[2]);
    u.uGammaAdj.value = s.gamma / 2.2;
    u.uBlack.value = 1 / s.contrast;
    u.uLevel.value = screenDisplayLevel(s.brightnessNits);
    u.uOn.value = s.on ? 1 : 0;
    e.coverage = ledCoverage(s);
    // Media used by the screen (its content and its cues): their videos follow the show clock.
    for (const off of e.unbind) off(); e.unbind = [];
    const media = this.media;
    for (const id of new Set(mediaIdsOf(s))) {
      const channel = `screen:${s.id}`;
      e.unbind.push(media.bindMediaClock(id, channel, (t) => {
        const c = contentAt(e.screen, t).content;
        if (c.source !== "media" || c.mediaId !== id) return null;
        const r = mediaTimeAt(c, t, media.mediaInfo(id)?.duration ?? null);
        return { time: r.time, playing: r.playing, rate: c.speed };
      }));
    }
    e.texKey = null;              // the content is set again on the next update
  }

  _outlineOf(e, g) {
    const T = this.T, pos = g.face.positions, n = g.face.normals, pts = [];
    if (e.screen.shape === "polygon") {
      for (let i = 0; i < pos.length / 3; i++) pts.push(new T.Vector3(pos[i * 3] + n[i * 3] * 0.02, pos[i * 3 + 1] + n[i * 3 + 1] * 0.02, pos[i * 3 + 2] + n[i * 3 + 2] * 0.02));
      pts.push(pts[0].clone());
    } else {
      const cols = pos.length / 6, P = (i, top) => { const k = (i * 2 + (top ? 1 : 0)) * 3; return new T.Vector3(pos[k] + n[k] * 0.02, pos[k + 1] + n[k + 1] * 0.02, pos[k + 2] + n[k + 2] * 0.02); };
      for (let i = 0; i < cols; i++) pts.push(P(i, false));
      for (let i = cols - 1; i >= 0; i--) pts.push(P(i, true));
      pts.push(P(0, false));
    }
    const line = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0xffb020, depthTest: false, transparent: true, toneMapped: false }));
    line.renderOrder = 9100; line.visible = false; line.userData = { screenId: e.screen.id, outline: true };
    e.outline = line; e.group.add(line);
  }

  /** The content showing at show time t on a screen: texture, transform, uniforms. */
  _content(e, t) {
    const s = e.screen, { content: c } = contentAt(s, t), u = e.mat.uniforms, T = this.T;
    const key = contentKey(c);
    if (key !== e.texKey) {
      e.texKey = key;
      if (e.texture && e.ownTexture) e.texture.dispose();
      e.texture = null; e.ownTexture = false; e.mediaEl = null; e.picture = null; e.pictureAt = -1e9;
      if (c.source === "pattern") {
        const cv = patternCanvas(c.pattern, s, e.res);
        if (cv) { e.texture = new T.CanvasTexture(cv); e.ownTexture = true; e.picture = cv; }
        else u.uColor.value.set(c.pattern === "black" ? 0x000000 : 0x808080);
        e.mediaSize = { width: cv?.width || e.res.pixelsWide, height: cv?.height || e.res.pixelsHigh };
      } else if (c.source === "color") {
        u.uColor.value.set(c.color);
      } else {
        u.uColor.value.set(0x000000);
        e.mediaId = c.mediaId;
      }
      if (e.texture) { e.texture.colorSpace = T.SRGBColorSpace; e.texture.anisotropy = 4; }
      u.uMap.value = e.texture; u.uHasMap.value = e.texture ? 1 : 0;
      e.xKey = null;
    }
    // A picture or a video: its element appears once the library has read it.
    if (c.source === "media" && !e.texture) {
      const el = this.media.mediaElement(c.mediaId, `screen:${s.id}`);
      const ready = el && (el.tagName === "VIDEO" ? el.readyState >= 2 : el.complete && el.naturalWidth > 0);
      if (ready) {
        e.texture = el.tagName === "VIDEO" ? new T.VideoTexture(el) : new T.Texture(el);
        e.texture.colorSpace = T.SRGBColorSpace; e.texture.anisotropy = 4; e.texture.needsUpdate = true; e.ownTexture = true;
        e.mediaEl = el; e.picture = el;
        e.mediaSize = { width: el.videoWidth || el.naturalWidth || 1, height: el.videoHeight || el.naturalHeight || 1 };
        u.uMap.value = e.texture; u.uHasMap.value = 1; e.xKey = null;
      }
    }
    // Where the picture sits on the face.
    const panelM = s.shape === "folding" ? s.panels.reduce((a, p) => a + p.widthM, 0) / s.panels.length : null;
    const xKey = JSON.stringify([c.fit, c.span, c.offsetU, c.offsetV, c.scale, c.rotationDeg, e.mediaSize, e.res.faceLengthM, e.res.heightM, s.pixelPitchMm, panelM]);
    if (xKey !== e.xKey) {
      e.xKey = xKey;
      const tr = contentTransform(s, c, e.mediaSize || null, { panelM });
      u.uXu.value.set(tr.m[0], tr.m[1], tr.m[2]); u.uXv.value.set(tr.m[3], tr.m[4], tr.m[5]);
      u.uRepeat.value = tr.repeat ? 1 : 0; u.uSpanPanel.value = c.span === "panel" ? 1 : 0;
      e.transform = tr;
      if (e.texture && tr.repeat) { e.texture.wrapS = e.texture.wrapT = T.RepeatWrapping; e.texture.needsUpdate = true; }
    }
    // Before its start time a video can show black.
    const visible = c.source !== "media" || mediaTimeAt(c, t, this.media.mediaInfo(c.mediaId)?.duration ?? null).visible;
    u.uOn.value = s.on && visible ? 1 : 0;
    e.content = c;
  }

  /** Per frame. showT: show time (s) or null when no show is running; playing: the show clock runs. */
  update(showT, { playing = false } = {}) {
    if (!this.entries.size) return;
    const media = this.media;
    media.syncMedia?.(showT ?? 0, !!playing, { source: this.source });
    const t = media.previewTime?.() ?? (showT ?? 0);
    this.time = t;
    for (const e of this.entries.values()) this._content(e, t);
  }

  /** Every video exactly at show time t (paused): for a frame-exact video export. */
  async prepareFrame(t) {
    const jobs = [];
    for (const e of this.entries.values()) {
      this._content(e, t);
      const c = e.content;
      if (c?.source !== "media") continue;
      const info = this.media.mediaInfo(c.mediaId);
      if (info && info.kind !== "video") continue;
      const r = mediaTimeAt(c, t, info?.duration ?? null);
      jobs.push(Promise.resolve(this.media.seekMediaExact?.(c.mediaId, `screen:${e.screen.id}`, r.time)).then(() => {
        this._content(e, t);
        if (e.texture) e.texture.needsUpdate = true;
      }).catch(() => {}));
    }
    await Promise.all(jobs);
    this.time = t;
  }

  /** Read the content's colours small (for the light it throws), at most every SAMPLE_EVERY_S for videos. */
  _readColors(e) {
    const pic = e.picture, now = (globalThis.performance?.now?.() ?? Date.now()) / 1000;
    if (!pic || typeof document === "undefined") return null;
    const video = pic.tagName === "VIDEO";
    if (e.sampler && (!video || now - e.samplesAt < SAMPLE_EVERY_S) && e.samplerPic === pic) return e.sampler;
    try {
      const cv = e.samplerCanvas || (e.samplerCanvas = document.createElement("canvas"));
      cv.width = 32; cv.height = 18;
      const g = cv.getContext("2d", { willReadFrequently: true }); if (!g) return null;
      g.drawImage(pic, 0, 0, 32, 18);
      const d = g.getImageData(0, 0, 32, 18).data, lin = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
      const px = new Float32Array(32 * 18 * 3);
      for (let i = 0; i < 32 * 18; i++) { px[i * 3] = lin(d[i * 4]); px[i * 3 + 1] = lin(d[i * 4 + 1]); px[i * 3 + 2] = lin(d[i * 4 + 2]); }
      e.sampler = px; e.samplesAt = now; e.samplerPic = pic;
      return px;
    } catch { return null; }
  }

  /**
   * Patches of every lit screen with the luminance of its content there (cd/m², linear RGB):
   * [{ screenId, position, normal, areaM2, uv, nits, rgbNits }]. See mediaSurfaces.screenLightSamples.
   */
  lightSamples({ cellM = 1.5, max = 48 } = {}) {
    const out = [];
    for (const e of this.entries.values()) {
      const s = e.screen, u = e.mat.uniforms;
      if (!s.on || !u.uOn.value || !(s.brightnessNits > 0)) continue;
      const key = JSON.stringify([e.geoKey, cellM, max]);
      if (e.samplesKey !== key) { e.samplesKey = key; e.samples = screenLightSamples(s, { cellM, max }); }
      const px = u.uHasMap.value ? this._readColors(e) : null, white = u.uWhite.value, g = u.uGammaAdj.value;
      for (const smp of e.samples) {
        let c = [u.uColor.value.r, u.uColor.value.g, u.uColor.value.b];
        if (px && e.transform) {
          // The patch's colour: the content where the patch's centre is (nearest of a 32 × 18 copy).
          let { u: mu, v: mv } = applyTransform(e.transform, smp.uv.u, smp.uv.v);
          if (e.transform.repeat) { mu -= Math.floor(mu); mv -= Math.floor(mv); }
          if (mu < 0 || mu > 1 || mv < 0 || mv > 1) c = [0, 0, 0];
          else { const x = Math.min(31, Math.floor(mu * 32)), y = Math.min(17, Math.floor((1 - mv) * 18)), k = (y * 32 + x) * 3; c = [px[k], px[k + 1], px[k + 2]]; }
        } else if (u.uHasMap.value) c = [0.5, 0.5, 0.5];
        const L = smp.nits;
        out.push({ screenId: s.id, position: smp.position, normal: smp.normal, areaM2: smp.areaM2, uv: smp.uv, nits: L,
          rgbNits: [Math.pow(c[0], g) * white.x * L, Math.pow(c[1], g) * white.y * L, Math.pow(c[2], g) * white.z * L] });
      }
    }
    return out;
  }

  /**
   * The screens' glow as surface-light emitters (lightDesign emitter form, `lambert: true`: cd·max(cos, 0)
   * about the patch normal). Up to `maxPerScreen` patches a screen; cd = peak luminance × area (stable reach),
   * rgb = the content's linear colour there × area (videos are read again every SAMPLE_EVERY_S).
   */
  glowEmitters({ maxPerScreen = 16, cellM = 2, pushM = 0.05 } = {}) {
    const out = [];
    for (const smp of this.lightSamples({ cellM, max: maxPerScreen })) {
      const n = smp.normal, A = smp.areaM2, cd = smp.nits * A;
      if (!(cd > 0)) continue;
      // any unit vector perpendicular to the normal
      const r = Math.abs(n.y) < 0.9 ? [n.z, 0, -n.x] : [0, -n.z, n.y], rl = Math.hypot(r[0], r[1], r[2]) || 1;
      out.push({
        id: smp.screenId, x: smp.position.x + n.x * pushM, y: smp.position.y + n.y * pushM, z: smp.position.z + n.z * pushM,
        dir: [n.x, n.y, n.z], right: [r[0] / rl, r[1] / rl, r[2] / rl], tanA: 1, tanB: 1, soft: 0, lambert: true, areaM2: A,
        cd, rgb: [smp.rgbNits[0] * A, smp.rgbNits[1] * A, smp.rgbNits[2] * A], range: Math.min(120, Math.max(1, 4 * Math.sqrt(cd))),
      });
    }
    return out;
  }

  setSelected(id) {
    this.selectedId = id || null;
    for (const e of this.entries.values()) if (e.outline) e.outline.visible = e.screen.id === this.selectedId;
  }

  /** The screen being drawn by the tool (outline and a faint face), or null. */
  setDraft(screen) {
    const T = this.T;
    if (this.draft) { this.root.remove(this.draft); this.draft.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.draft = null; }
    if (!screen) return;
    try {
      const g = screenGeometry(screen), geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(g.face.positions, 3)); geo.setIndex(g.face.indices);
      const grp = new T.Group();
      grp.add(new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0x58c7ff, transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false, toneMapped: false })));
      const e = { screen, group: grp };
      this._outlineOf(e, g); e.outline.visible = true; e.outline.material.color.set(0x66d9ff);
      grp.userData = { draft: true };
      this.draft = grp; this.root.add(grp);
    } catch { /* an impossible draft shows nothing */ }
  }

  /** The screen under a ray (picking in the viewport), or null. */
  pick(raycaster) { return this.pickHit(raycaster)?.id || null; }

  /** The nearest screen under a ray and how far it is: { id, distance } or null. */
  pickHit(raycaster) {
    const meshes = [];
    for (const e of this.entries.values()) meshes.push(e.face, e.body);
    const hit = meshes.length ? raycaster.intersectObjects(meshes, false)[0] : null;
    return hit ? { id: hit.object.userData.screenId, distance: hit.distance } : null;
  }

  _remove(id) {
    const e = this.entries.get(id); if (!e) return;
    for (const off of e.unbind) off();
    this.root.remove(e.group);
    e.face.geometry.dispose(); e.mat.dispose(); e.body.geometry.dispose(); e.body.material.dispose();
    e.outline?.geometry.dispose(); e.outline?.material.dispose();
    if (e.texture && e.ownTexture) e.texture.dispose();
    this.entries.delete(id);
  }

  get count() { return this.entries.size; }

  dispose() {
    for (const id of [...this.entries.keys()]) this._remove(id);
    this.setDraft(null);
    this.root.parent?.remove(this.root);
  }
}
