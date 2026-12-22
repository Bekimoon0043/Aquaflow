// LED screens on buildings (engineering.media_surfaces; the Studio's engineering/mediaSurfaces.js is the model).
//
// What the engine needs of a screen, kept free of WebGL so it can be tested:
//   • ledNumbers(s): the face shader's numbers: LED cell and structure (mesh strips, line bars), LED fill, cabinet
//     size, viewing-angle exponents, white point, gamma, black level, luminance in render units;
//   • drawPattern(): the Studio's test patterns (screenLayer.js), drawn the same;
//   • the light a screen throws: patches from mediaSurfaces.screenLightSamples, each a Lambertian emitter of the
//     content's mean colour over the patch × brightnessNits × area (LIGHT_FRAG type 5).
// Units as the design lights (project.js RENDER_PER_CD): a surface of luminance L cd/m² is drawn at L × 0.01, a patch
// of area A at luminance L is an intensity of L·A·cos cd, power L·A × 0.01.
import { screensOf, screenResolution, screenLightSamples, contentTransform, applyTransform, whiteRgb, ledCoverage, screenFrame } from "@af/engineering/mediaSurfaces.js";

/** Render units per cd/m² of a screen face (= project.js RENDER_PER_CD; repeated here to keep this file free of the loader). */
export const SCREEN_RENDER_PER_NIT = 0.01;
/** Patches a screen lights the scene with, and their size (m) when the screen is small. */
export const SCREEN_PATCHES = 16, SCREEN_PATCH_M = 2;
/** Colour copy of the content the patches read their mean colour from (pixels). */
export const SAMPLE_W = 32, SAMPLE_H = 18;
/** Linear colour of the LED face when dark: black mask, a little sheen. */
export const FACE_ALBEDO = 0.02;

export const ledScreensOf = (list) => screensOf(list).filter((s) => s.heightM > 0);

/** Numbers of the face shader (uniforms of LED_FRAG) that follow the screen's settings, not its content. */
export function ledNumbers(s) {
  const pitch = s.pixelPitchMm / 1000, res = screenResolution(s);
  let cell = [pitch, pitch], struct = [1, 1];
  if (s.led === "bars") {
    const period = (s.barWidthMm + s.barGapMm) / 1000, share = s.barWidthMm / Math.max(1e-6, s.barWidthMm + s.barGapMm);
    if (s.barDir === "vertical") { cell = [period, pitch]; struct = [share, 1]; } else { cell = [pitch, period]; struct = [1, share]; }
  } else if (s.led === "mesh") struct = [1, Math.max(0.05, 1 - s.transparency)];
  const half = (deg) => (Math.min(89.5, deg / 2) * Math.PI) / 180, m = (deg) => Math.log(0.5) / Math.log(Math.cos(half(deg)));
  const f = screenFrame(s);
  return {
    cell, struct, fill: s.ledFill, cab: [s.cabinetWMm / 1000, s.cabinetHMm / 1000], seam: 0.0015,
    viewM: [m(s.viewingAngleHDeg), m(s.viewingAngleVDeg)], up: [f.T.x, f.T.y, f.T.z],
    white: whiteRgb(s.whitePointK), gammaAdj: s.gamma / 2.2, black: 1 / s.contrast,
    level: (s.on ? s.brightnessNits : 0) * SCREEN_RENDER_PER_NIT, coverage: ledCoverage(s), see: s.led !== "cabinet",
    face: [Math.max(1e-3, res.faceLengthM), Math.max(1e-3, res.heightM)], res,
  };
}

/** Mean panel width of a folding screen (contentTransform's panelM for span "panel"), else null. */
export const panelWidthOf = (s) => (s.shape === "folding" && s.panels?.length ? s.panels.reduce((a, p) => a + p.widthM, 0) / s.panels.length : null);

/** What decides the picture of a content block (a change means drawing it again). */
export const contentKey = (c) => JSON.stringify([c.source, c.pattern, c.color, c.mediaId]);

/** Size (pixels) of a test-pattern canvas for a screen: its resolution, at most 2048 a side. */
export function patternSize(res) {
  const aspect = res.pixelsWide / Math.max(1, res.pixelsHigh);
  let w = Math.min(2048, Math.max(64, res.pixelsWide)), h = Math.round(w / aspect);
  if (h > 2048) { h = 2048; w = Math.max(16, Math.round(h * aspect)); }
  return { w, h: Math.max(16, h) };
}

/** The Studio's test patterns (screenLayer.js patternCanvas) into a 2D context of w × h. */
export function drawPattern(g, kind, screen, res, w, h) {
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
}

const lin8 = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
/** sRGB bytes (RGBA, w × h, rows from the top) → linear Float32Array RGB: the colour copy the patches read. */
export function linearPixels(data, w = SAMPLE_W, h = SAMPLE_H) {
  const px = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) { px[i * 3] = lin8(data[i * 4]); px[i * 3 + 1] = lin8(data[i * 4 + 1]); px[i * 3 + 2] = lin8(data[i * 4 + 2]); }
  return { px, w, h };
}
/** Linear colour of a "#rrggbb". */
export const linearHex = (c) => { const n = parseInt(String(c || "#000000").slice(1), 16) || 0; return [lin8((n >> 16) & 255), lin8((n >> 8) & 255), lin8(n & 255)]; };

/**
 * Mean linear colour of the content over a patch: 3 × 3 taps over the patch's uv box through the content transform,
 * nearest texel of the colour copy (rows from the top; picture v runs up). Outside the picture (fit, crop) is black.
 */
export function patchColor(sample, tr, uv, du, dv) {
  const c = [0, 0, 0];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    let { u, v } = applyTransform(tr, uv.u + ((i - 1) / 3) * du, uv.v + ((j - 1) / 3) * dv);
    if (tr.repeat) { u -= Math.floor(u); v -= Math.floor(v); } else if (u < 0 || u > 1 || v < 0 || v > 1) continue;
    const x = Math.min(sample.w - 1, Math.floor(u * sample.w)), y = Math.min(sample.h - 1, Math.floor((1 - v) * sample.h)), k = (y * sample.w + x) * 3;
    c[0] += sample.px[k]; c[1] += sample.px[k + 1]; c[2] += sample.px[k + 2];
  }
  return [c[0] / 9, c[1] / 9, c[2] / 9];
}

/** Linear content colour → the screen's light colour at full brightness 1 (gamma, white point, black level, as LED_FRAG). */
export function displayed(c, n) {
  return [0, 1, 2].map((i) => n.black + (1 - n.black) * Math.pow(Math.max(0, c[i]), n.gammaAdj) * n.white[i]);
}

/** The light patches of a screen (geometry only; the colour is set per frame): screenLightSamples + the face's right axis and size. */
export function ledPatches(s, { max = SCREEN_PATCHES, cellM = SCREEN_PATCH_M } = {}) {
  const smp = screenLightSamples({ ...s, on: true }, { cellM, max });
  const us = new Set(smp.map((p) => p.uv.u.toFixed(5))), vs = new Set(smp.map((p) => p.uv.v.toFixed(5)));
  const T = screenFrame(s).T, res = screenResolution(s), du = 1 / Math.max(1, us.size), dv = 1 / Math.max(1, vs.size);
  return smp.map((p) => {
    const n = p.normal, r = [T.y * n.z - T.z * n.y, T.z * n.x - T.x * n.z, T.x * n.y - T.y * n.x], rl = Math.hypot(...r) || 1;
    return { position: p.position, normal: [n.x, n.y, n.z], right: r.map((x) => x / rl), uv: p.uv, du, dv, areaM2: p.areaM2,
      halfW: (res.faceLengthM * du) / 2, halfH: (res.heightM * dv) / 2 };
  });
}

/**
 * The patches as lights at this frame: { x, y, z (5 cm in front), dir, right, halfW, halfH, rgb (render power:
 * linear luminance × area × 0.01, per unit cosine), range, size }. size² = A/π: LIGHT_FRAG divides by d² + size², so a
 * patch gives E = I·cos·cosθ / (d² + A/π), as the Studio: exact on the axis of a disk of area A, never above π·L. colorOf(patch) → linear colour 0..1 of the content
 * there (before gamma etc.), level = brightnessNits × SCREEN_RENDER_PER_NIT × (on and visible).
 */
export function patchLights(patches, n, level, colorOf, pushM = 0.05) {
  if (!(level > 0)) return [];
  return patches.map((p) => {
    const c = displayed(colorOf(p), n), k = level * p.areaM2, peak = (n.level / SCREEN_RENDER_PER_NIT) * p.areaM2;
    return { x: p.position.x + p.normal[0] * pushM, y: p.position.y + p.normal[1] * pushM, z: p.position.z + p.normal[2] * pushM,
      dir: p.normal, right: p.right, halfW: p.halfW, halfH: p.halfH, rgb: [c[0] * k, c[1] * k, c[2] * k],
      // where a full-white patch still gives about 0.3 lx
      range: Math.min(80, Math.max(2, Math.sqrt(peak / 0.3))), size: Math.sqrt(p.areaM2 / Math.PI) };
  }).filter((l) => l.rgb[0] + l.rgb[1] + l.rgb[2] > 1e-5);
}

/**
 * How the LED face is drawn (not the light it throws): a hue- and saturation-keeping shoulder, so a screen at its
 * kind's default luminance shows its colours through the film's curve instead of going white. On the brightest channel
 * m (render units): unchanged up to `knee` (1 = 100 cd/m²); above, m' = knee + (white − knee)·ln(1 + a(m − knee)) /
 * ln(1 + a(top − knee)), top = maxNits × 0.01, `a` such that the slope is 1 at the knee (smooth), white at the top;
 * the colour scaled by m'/m, and toward white only above 0.9 of top (full white still clips white). Bloom and haze
 * keep the true luminance (engine: the face's difference goes into a target the film adds after the glare is made).
 */
export const SHOULDER_KNEE = 1, SHOULDER_WHITE = 2;
export function shoulderOf(maxNits, { knee = SHOULDER_KNEE, white = SHOULDER_WHITE } = {}) {
  const top = maxNits * SCREEN_RENDER_PER_NIT;
  if (!(top > white)) return { knee, white, top, a: 0 };            // never brighter than the film's white: as it is
  const slope = (a) => ((white - knee) * a) / Math.log1p(a * (top - knee));
  let lo = 1e-9, hi = 1e6;
  for (let i = 0; i < 200; i++) { const mid = Math.sqrt(lo * hi); if (slope(mid) < 1) lo = mid; else hi = mid; }
  return { knee, white, top, a: Math.sqrt(lo * hi) };
}
export function faceShoulder(e, sh) {
  const m = Math.max(e[0], e[1], e[2]);
  if (!(sh.a > 0) || m <= sh.knee) return e.slice();
  const m2 = sh.knee + ((sh.white - sh.knee) * Math.log1p(sh.a * (m - sh.knee))) / Math.log1p(sh.a * (sh.top - sh.knee));
  const x = Math.min(1, Math.max(0, (m / sh.top - 0.9) / 0.1)), d = x * x * (3 - 2 * x);
  return e.map((v) => (v / m + (1 - v / m) * d) * m2);
}
