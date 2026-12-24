/**
 * ledFacade.js — LED building facades: pixel strips, linear bars and pixel grids on buildings; what they
 * show on the show clock; and how they are patched to DMX universes.
 *
 * Pure: no three.js, no DOM, no store. AquaFlow Render imports this file as it is.
 *
 * An LED facade is architectural pixel lighting: every pixel has its own colour and is driven by a pixel
 * controller over Art-Net / sACN (E1.31) / DMX512. It is not an LED video screen (a flat panel showing a
 * picture: engineering/mediaSurfaces.js), though a group of facade pixels can show a picture or a video at
 * the resolution its pixels give ("pixel mapping").
 *
 * Saved in the project as `engineering.led_facades`, a list of entries of three kinds (below). World frame,
 * metres: x, y up, z — the frame of the 3D views, of LED screens and of the site models they sit on.
 *
 * ── An element (type "led_facade") ───────────────────────────────────────────────────────
 *   id, type: "led_facade", version: 1, name, on (bool), group (free text: elements of one group are
 *                                programmed together, e.g. "North wall")
 *   shape: "line" | "grid"
 *   line   points: [{ x, y, z, n: [nx, ny, nz] }]   the strip's corners, where the pixels are (already
 *                                standoffM off the wall); n: the way the wall faces at that corner (out)
 *          closed (bool)         the last corner joins the first (a window frame, a wall's border)
 *          pitchM                distance between two pixels along the strip (m)
 *          count                 null, or the exact number of pixels (spread evenly over the length; the
 *                                pitch then follows from it)
 *          reverse (bool)        the data enters at the last corner (pixel 1 is at the end)
 *   grid   origin {x, y, z}      the bottom-left corner as seen from the front (already standoffM off the wall)
 *          s: [x, y, z], t: [x, y, z]   unit vectors: right along the wall, and up it (the front is s × t)
 *          widthM, heightM       size of the rectangle
 *          pitchM, pitchVM       distance between pixels across and up (m)
 *          wiring: "rows" | "columns", snake (bool), start: "bl" | "br" | "tl" | "tr"
 *                                the order of the pixels on the data line: along rows or columns, from that
 *                                corner; snake: every second run goes back (the usual way strings are hung)
 *   standoffM                    how far the pixels stand off the wall (m): informational once placed
 *   pixel: "rgb" | "rgbw" | "mono"      3, 4 or 1 DMX channel(s) a pixel
 *   color                        "#rrggbb": the colour of a single-colour (mono) pixel
 *   cd                           luminous intensity of ONE pixel at full white, straight ahead (candela).
 *                                A pixel dot of three 5050 LEDs is about 5 cd; a 1 W linear-bar segment 15–30 cd.
 *   beam: "dot" | "wash"         dot: a direct-view pixel looking out of the wall (lights what is in front);
 *                                wash: a wall-washer / grazer turned to the wall (lights the wall behind it)
 *   dotMm                        drawn size of a pixel (mm)
 *   content                      what it shows when no cue is running (an effect block, below)
 *   patch: { universe, address, order, perUniverse, gamma, limit, host }      (see "Patch")
 *   attachedTo                   optional: the site model it sits on ({ nodeId, local, at }); the numbers above
 *                                are always the true world pose, a reader may ignore attachedTo.
 *
 * ── An effect block ──────────────────────────────────────────────────────────────────────
 *   effect: "solid" | "gradient" | "chase" | "wave" | "sparkle" | "rainbow" | "wipe" | "breathe" | "media" | "off"
 *   color, color2                "#rrggbb": the colour, and the second colour (gradient end, background)
 *   brightness                   0–1
 *   speed                        chase, wave, rainbow, wipe, gradient: metres a second along the direction;
 *                                sparkle, breathe: times a second
 *   widthM                       chase: length of the lit run; wave, rainbow: length of one wave (m)
 *   gapM                         chase: distance from one run to the next (0: one run over the whole length)
 *   directionDeg                 0 along the strip / left → right, 90 bottom → top, 180 back / right → left,
 *                                270 top → bottom (a line only has along and back)
 *   density                      sparkle: share of the pixels lit at a time (0–1)
 *   mediaId                      media: id of a picture or video of engineering.media_library
 *   fit: "stretch" | "fill" | "fit"; offsetU, offsetV, scale       where the picture sits on the mapping box
 *   mediaSpeed, loop, inS        video: playback speed, repeat, in point (s)
 *
 * ── A cue (type "facade_cue") ────────────────────────────────────────────────────────────
 *   id, type: "facade_cue", name, on
 *   targets: "all" | [element id | "group:<name>"]
 *   startS, durationS (0 = until the end), fadeInS, fadeOutS      on the show clock (s)
 *   space: "each" | "group"      each: the effect runs along every element by itself; group: across all the
 *                                targets together, in their common wall plane (a wipe across a facade, a video
 *                                mapped over all of it). The mapping box is the bounding box of the targets'
 *                                pixels in that plane (mappingOf).
 *   content                      an effect block; its clock starts at the cue's start
 * Cues are laid over the elements' own content in order of their start (a later cue covers an earlier one),
 * each mixed in by its fade.
 *
 * ── The frame ────────────────────────────────────────────────────────────────────────────
 * compileFacades(list) lays out every pixel once; facadeFrame(model, t, { media }) gives the colour of every
 * pixel at show time t: Float32Array, 3 numbers a pixel (r, g, b in 0–1, sRGB-encoded as "#rrggbb" colours
 * are), pixels in data order element after element (model.elements[i].start / .count). It reads no clock and
 * no random numbers: the three viewers, the film render and the hardware output call it with the same t and
 * get the same colours. The only thing it asks from outside is the picture of a media file:
 *   media.info(mediaId) → { duration } | null,  media.sample(mediaId, timeS, { w, h }) → { w, h, data } | null
 *   (data: RGBA bytes, rows from the top; w × h near the size asked).
 *
 * ── Patch ────────────────────────────────────────────────────────────────────────────────
 *   universe                     1-based, as everywhere in AquaFlow (Art-Net sends universe − 1, sACN the number
 *                                itself); 0 = not patched
 *   address                      1–512: DMX address of the first pixel's first channel
 *   order                        "RGB", "GRB", "BRG", "RBG", "GBR", "BGR" (+ a "W" before or after for RGBW)
 *   perUniverse                  pixels in a universe before the string goes on in the next one (0 = as many
 *                                as fit: 170 RGB, 128 RGBW, 512 single colour). A pixel is never split.
 *   gamma                        1 = values as they are (the controller or the pixels do the curve); 2.2 for
 *                                pixels that are plain PWM
 *   limit                        0–1: brightness limit for the real output (power supply, glare)
 *   host                         the controller's IP address ("" = the output's default)
 * patchTable(list) gives the installer's table; packUniverses(plan, rgb) the 512 bytes of every universe.
 *
 * ── Output settings (type "facade_output", at most one) ──────────────────────────────────
 *   protocol: "artnet" | "sacn", host (default controller IP), fps (frames a second), bind (this PC's address
 *   on the lighting network)
 */
import { matrix12, applyPoint, applyDir, invert, sameMatrix, uniformScale, attachmentOf, SAME_M, SAME_DIR } from "./attachment.js";

const RAD = Math.PI / 180;
const round = (v, k = 1000) => Math.round(v * k) / k;
const num = (v, d) => (v !== null && v !== "" && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, [a, b]) => Math.min(b, Math.max(a, v));
const HEX = /^#[0-9a-f]{6}$/i;
const hex = (v, d) => (HEX.test(String(v || "")) ? String(v).toLowerCase() : d);
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const unit = (v) => { const n = Math.hypot(v[0], v[1], v[2]); return n > 1e-12 ? [v[0] / n, v[1] / n, v[2] / n] : null; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vec3 = (v, d = null) => (Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every((n) => Number.isFinite(Number(n))) ? v.slice(0, 3).map(Number) : d);
const pt = (p) => ({ x: num(p?.x, 0), y: num(p?.y, 0), z: num(p?.z, 0) });

export const FACADE_TYPE = "led_facade", CUE_TYPE = "facade_cue", OUTPUT_TYPE = "facade_output";

export const FACADE_SHAPES = [
  { key: "line", label: "Line", hint: "a pixel strip or linear bar: click along an edge, a window frame or a roof line" },
  { key: "grid", label: "Grid", hint: "pixel dots or mesh over a wall: click two opposite corners" },
  { key: "frame", label: "Outline", hint: "a strip round a rectangle (a window, a wall's border): click two opposite corners" },
];
export const PIXEL_TYPES = [
  { key: "rgb", label: "RGB", channels: 3 }, { key: "rgbw", label: "RGBW", channels: 4 }, { key: "mono", label: "Single colour", channels: 1 },
];
export const BEAMS = [
  { key: "dot", label: "Direct view (dot)", hint: "the pixel looks out of the wall: you see the dot, it lights what is in front" },
  { key: "wash", label: "Wall washer", hint: "turned to the wall: it lights the wall behind it" },
];
export const EFFECTS = [
  { key: "solid", label: "Solid colour" }, { key: "gradient", label: "Gradient" }, { key: "chase", label: "Chase (running light)" },
  { key: "wave", label: "Wave" }, { key: "sparkle", label: "Sparkle" }, { key: "rainbow", label: "Rainbow" },
  { key: "wipe", label: "Fill / wipe" }, { key: "breathe", label: "Breathing" }, { key: "media", label: "Picture or video" }, { key: "off", label: "Off (black)" },
];
export const COLOR_ORDERS = { rgb: ["RGB", "GRB", "BRG", "RBG", "GBR", "BGR"], rgbw: ["RGBW", "GRBW", "BRGW", "RBGW", "GBRW", "BGRW", "WRGB", "WGRB"], mono: ["W"] };
export const WIRINGS = [{ key: "rows", label: "Along rows" }, { key: "columns", label: "Along columns" }];
export const STARTS = [{ key: "bl", label: "Bottom left" }, { key: "br", label: "Bottom right" }, { key: "tl", label: "Top left" }, { key: "tr", label: "Top right" }];
export const FITS = ["stretch", "fill", "fit"];

/** Pixels one element may have, and all elements together (above that the list is cut: compileFacades). */
export const MAX_ELEMENT_PIXELS = 100000, MAX_PIXELS = 400000;
export const FACADE_LIMITS = {
  pitchM: [0.005, 20], sizeM: [0.01, 2000], count: [1, MAX_ELEMENT_PIXELS], standoffM: [0, 5], cd: [0.01, 5000], dotMm: [2, 500],
  brightness: [0, 1], speed: [-200, 200], widthM: [0.01, 2000], gapM: [0, 2000], directionDeg: [-360, 360], density: [0, 1],
  offset: [-3, 3], scale: [0.02, 50], mediaSpeed: [0, 16], timeS: [0, 86400], fadeS: [0, 3600],
  universe: [0, 32768], address: [1, 512], perUniverse: [0, 512], gamma: [1, 3.2], limit: [0, 1], fps: [1, 44],
};

export const FX_DEFAULTS = {
  effect: "solid", color: "#ffffff", color2: "#000000", brightness: 1, speed: 2, widthM: 2, gapM: 0, directionDeg: 0, density: 0.15,
  mediaId: null, fit: "fill", offsetU: 0, offsetV: 0, scale: 1, mediaSpeed: 1, loop: true, inS: 0,
};
export const PATCH_DEFAULTS = { universe: 0, address: 1, order: "RGB", perUniverse: 0, gamma: 1, limit: 1, host: "" };
export const FACADE_DEFAULTS = {
  type: FACADE_TYPE, version: 1, on: true, group: "", shape: "line", closed: false, pitchM: 0.1, pitchVM: 0.1, count: null, reverse: false,
  widthM: 4, heightM: 3, wiring: "rows", snake: true, start: "bl", standoffM: 0.05, pixel: "rgb", color: "#ffffff", cd: 5, beam: "dot", dotMm: 30,
};
export const CUE_DEFAULTS = { type: CUE_TYPE, on: true, targets: "all", startS: 0, durationS: 10, fadeInS: 0.5, fadeOutS: 0.5, space: "group" };
export const OUTPUT_DEFAULTS = { id: "facade-output", type: OUTPUT_TYPE, protocol: "artnet", host: "", fps: 40, bind: "" };
/** USB-DMX cables one output can drive (plain DMX512: a cable carries one universe). */
export const MAX_USB_CABLES = 4;
export const USB_CABLE_TYPES = ["auto", "pro", "open"];

export const channelsOf = (el) => (el?.pixel === "rgbw" ? 4 : el?.pixel === "mono" ? 1 : 3);

// ── normalising ──────────────────────────────────────────────────────────────────────────

/** An effect block with every field, values in range. */
export function normalizeFx(c = {}, base = FX_DEFAULTS) {
  const L = FACADE_LIMITS, b = { ...FX_DEFAULTS, ...base }, r = c || {};
  const out = {
    effect: oneOf(r.effect, EFFECTS.map((e) => e.key), b.effect),
    color: hex(r.color, b.color), color2: hex(r.color2, b.color2),
    brightness: clamp(num(r.brightness, b.brightness), L.brightness),
    speed: clamp(num(r.speed, b.speed), L.speed), widthM: clamp(num(r.widthM, b.widthM), L.widthM), gapM: clamp(num(r.gapM, b.gapM), L.gapM),
    directionDeg: clamp(num(r.directionDeg, b.directionDeg), L.directionDeg), density: clamp(num(r.density, b.density), L.density),
    mediaId: r.mediaId ? String(r.mediaId) : (r.mediaId === null ? null : b.mediaId),
    fit: oneOf(r.fit, FITS, b.fit), offsetU: clamp(num(r.offsetU, b.offsetU), L.offset), offsetV: clamp(num(r.offsetV, b.offsetV), L.offset),
    scale: clamp(num(r.scale, b.scale), L.scale), mediaSpeed: clamp(num(r.mediaSpeed, b.mediaSpeed), L.mediaSpeed),
    loop: typeof r.loop === "boolean" ? r.loop : b.loop, inS: clamp(num(r.inS, b.inS), L.timeS),
  };
  if (out.effect === "media" && !out.mediaId) out.effect = "solid";
  return out;
}

export function normalizePatch(p = {}, pixel = "rgb") {
  const L = FACADE_LIMITS, d = PATCH_DEFAULTS, orders = COLOR_ORDERS[pixel] || COLOR_ORDERS.rgb, ch = pixel === "rgbw" ? 4 : pixel === "mono" ? 1 : 3;
  const per = Math.round(clamp(num(p?.perUniverse, d.perUniverse), L.perUniverse));
  const host = String(p?.host || "").trim();
  return {
    universe: Math.round(clamp(num(p?.universe, d.universe), L.universe)),
    address: Math.round(clamp(num(p?.address, d.address), L.address)),
    order: oneOf(String(p?.order || "").toUpperCase(), orders, orders[0]),
    perUniverse: per > 0 ? Math.min(per, Math.floor(512 / ch)) : 0,
    gamma: clamp(num(p?.gamma, d.gamma), L.gamma), limit: clamp(num(p?.limit, d.limit), L.limit),
    host: /^[0-9.]{0,15}$/.test(host) ? host : "",
  };
}

/** An element with every field filled and in range, or null when it is not one. */
export function normalizeElement(raw) {
  if (!raw || typeof raw !== "object" || !raw.id) return null;
  const L = FACADE_LIMITS, d = FACADE_DEFAULTS, r = raw;
  const shape = oneOf(r.shape, ["line", "grid"], d.shape), pixel = oneOf(r.pixel, ["rgb", "rgbw", "mono"], d.pixel);
  const e = {
    id: String(r.id), type: FACADE_TYPE, version: 1, name: String(r.name || (shape === "grid" ? "Grid" : "Line")), on: r.on !== false,
    group: String(r.group || "").slice(0, 60), shape,
    pitchM: clamp(num(r.pitchM, d.pitchM), L.pitchM), standoffM: clamp(num(r.standoffM, d.standoffM), L.standoffM),
    pixel, color: hex(r.color, d.color), cd: clamp(num(r.cd, d.cd), L.cd), beam: oneOf(r.beam, ["dot", "wash"], d.beam),
    dotMm: clamp(num(r.dotMm, d.dotMm), L.dotMm),
  };
  if (shape === "line") {
    const pts = (Array.isArray(r.points) ? r.points : []).map((p) => ({ ...pt(p), n: unit(vec3(p?.n, [0, 0, 1])) || [0, 0, 1] }));
    if (pts.length < 2) return null;
    e.points = pts; e.closed = r.closed === true && pts.length >= 3; e.reverse = r.reverse === true;
    const c = num(r.count, null);
    e.count = c !== null && c >= 1 ? Math.round(clamp(c, L.count)) : null;
  } else {
    let s = unit(vec3(r.s, [1, 0, 0])) || [1, 0, 0], t = unit(vec3(r.t, [0, 1, 0])) || [0, 1, 0];
    // t square to s (a sheared wall after an uneven scale still gives a rectangle)
    const k = dot(s, t); t = unit([t[0] - k * s[0], t[1] - k * s[1], t[2] - k * s[2]]) || [0, 1, 0];
    e.origin = pt(r.origin); e.s = s; e.t = t;
    e.widthM = clamp(num(r.widthM, d.widthM), L.sizeM); e.heightM = clamp(num(r.heightM, d.heightM), L.sizeM);
    e.pitchVM = clamp(num(r.pitchVM, e.pitchM), L.pitchM);
    e.wiring = oneOf(r.wiring, ["rows", "columns"], d.wiring); e.snake = r.snake !== false; e.start = oneOf(r.start, ["bl", "br", "tl", "tr"], d.start);
  }
  e.content = normalizeFx(r.content || {});
  e.patch = normalizePatch(r.patch || {}, pixel);
  if (r.attachedTo && typeof r.attachedTo === "object" && r.attachedTo.nodeId !== undefined && r.attachedTo.nodeId !== null) e.attachedTo = r.attachedTo;
  return e;
}

export function normalizeCue(raw) {
  if (!raw || typeof raw !== "object" || !raw.id) return null;
  const L = FACADE_LIMITS, d = CUE_DEFAULTS;
  const targets = raw.targets === "all" || !Array.isArray(raw.targets) ? "all" : [...new Set(raw.targets.map(String).filter(Boolean))];
  return {
    id: String(raw.id), type: CUE_TYPE, name: String(raw.name || "Cue"), on: raw.on !== false, targets,
    startS: round(clamp(num(raw.startS, d.startS), L.timeS)), durationS: round(clamp(num(raw.durationS, d.durationS), L.timeS)),
    fadeInS: round(clamp(num(raw.fadeInS, d.fadeInS), L.fadeS)), fadeOutS: round(clamp(num(raw.fadeOutS, d.fadeOutS), L.fadeS)),
    space: oneOf(raw.space, ["each", "group"], d.space), content: normalizeFx(raw.content || {}),
  };
}

export function normalizeOutput(raw = {}) {
  const d = OUTPUT_DEFAULTS, ip = (v) => { const s = String(v || "").trim(); return /^[0-9.]{0,15}$/.test(s) ? s : ""; };
  const out = { id: d.id, type: OUTPUT_TYPE, protocol: oneOf(raw?.protocol, ["artnet", "sacn"], d.protocol), host: ip(raw?.host),
    fps: Math.round(clamp(num(raw?.fps, d.fps), FACADE_LIMITS.fps)), bind: ip(raw?.bind) };
  // usb: [{ universe, port, type }]: universes that leave on a USB-DMX cable instead of the network (written only when used)
  const usb = [], seen = new Set();
  for (const c of Array.isArray(raw?.usb) ? raw.usb : []) {
    const universe = Math.round(clamp(num(c?.universe, 1), FACADE_LIMITS.universe)), port = String(c?.port || "").trim().slice(0, 64);
    if (usb.length >= MAX_USB_CABLES || universe < 1 || seen.has(universe) || !/^[\w.:/\- ]*$/.test(port)) continue;
    seen.add(universe); usb.push({ universe, port, type: oneOf(c?.type, USB_CABLE_TYPES, "auto") });
  }
  if (usb.length) out.usb = usb;
  return out;
}

/** Where a universe goes: "usb:<port>" when a USB-DMX cable carries it, else the controller's IP ("" = none given). */
export function universeDestination(out, universe, host = "") {
  const cable = (out?.usb || []).find((c) => c.universe === universe && c.port);
  return cable ? `usb:${cable.port}` : host || out?.host || "";
}

const listOf = (list) => (Array.isArray(list) ? list : []);
/** The elements of a project's led_facades list (normalised; anything else is left out). */
export function facadesOf(list) { return listOf(list).filter((m) => m?.type === FACADE_TYPE).map(normalizeElement).filter(Boolean); }
/** The cues, in order of their start (the order they are laid over each other). */
export function cuesOf(list) {
  return listOf(list).filter((m) => m?.type === CUE_TYPE).map(normalizeCue).filter(Boolean).map((c, i) => [c, i]).sort((a, b) => a[0].startS - b[0].startS || a[1] - b[1]).map((x) => x[0]);
}
export function outputOf(list) { return normalizeOutput(listOf(list).find((m) => m?.type === OUTPUT_TYPE) || {}); }
/** Entries of the list that are none of the three kinds (written by a newer Studio): kept as they are. */
export const othersOf = (list) => listOf(list).filter((m) => ![FACADE_TYPE, CUE_TYPE, OUTPUT_TYPE].includes(m?.type));
/** The list again from its parts (elements, cues, output settings), unknown entries kept. */
export function facadeList(list, { elements = facadesOf(list), cues = cuesOf(list), output = undefined } = {}) {
  const out = output === undefined ? listOf(list).find((m) => m?.type === OUTPUT_TYPE) : output;
  return [...elements, ...cues, ...(out ? [normalizeOutput(out)] : []), ...othersOf(list)];
}

export function newFacadeId(existing = [], prefix = "facade") {
  const ids = new Set((existing || []).map((s) => s?.id));
  for (let i = 0; i < 1000; i++) { const id = `${prefix}-${Math.random().toString(36).slice(2, 8)}`; if (!ids.has(id)) return id; }
  return `${prefix}-${Date.now()}`;
}

// ── layout: where every pixel is ─────────────────────────────────────────────────────────

/** Segments of a line element: [{ a, b, len, n (unit, out of the wall) }], the closing one included. */
export function lineSegments(el) {
  const p = el.points || [], out = [], m = el.closed ? p.length : p.length - 1;
  for (let i = 0; i < m; i++) {
    const a = p[i], b = p[(i + 1) % p.length], len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (len < 1e-9) continue;
    out.push({ a, b, len, n: unit([a.n[0] + b.n[0], a.n[1] + b.n[1], a.n[2] + b.n[2]]) || a.n });
  }
  return out;
}
export const lineLength = (el) => lineSegments(el).reduce((s, g) => s + g.len, 0);

/** How many pixels fit n at pitch p on a length L, centred: { n, pitch, first } (first: the first pixel's distance from the start). */
export function pixelsAlong(L, pitch, count = null) {
  if (count) { const n = Math.max(1, Math.round(count)), p = L / n; return { n, pitch: p, first: p / 2 }; }
  const n = Math.max(1, Math.round(L / Math.max(1e-6, pitch)));
  return { n, pitch, first: Math.max(0, (L - (n - 1) * pitch) / 2) };
}

/**
 * Order of a grid's pixels on the data line: Int32Array, order[k] = row · cols + col of the k-th pixel
 * (rows from the bottom, columns from the left, as seen from the front).
 */
export function gridOrder(cols, rows, { wiring = "rows", snake = true, start = "bl" } = {}) {
  const out = new Int32Array(cols * rows), fromRight = start === "br" || start === "tr", fromTop = start === "tl" || start === "tr";
  let k = 0;
  if (wiring === "columns") {
    for (let i = 0; i < cols; i++) {
      const c = fromRight ? cols - 1 - i : i, back = snake && i % 2 === 1;
      for (let j = 0; j < rows; j++) { const jj = back ? rows - 1 - j : j, r = fromTop ? rows - 1 - jj : jj; out[k++] = r * cols + c; }
    }
  } else {
    for (let j = 0; j < rows; j++) {
      const r = fromTop ? rows - 1 - j : j, back = snake && j % 2 === 1;
      for (let i = 0; i < cols; i++) { const ii = back ? cols - 1 - i : i, c = fromRight ? cols - 1 - ii : ii; out[k++] = r * cols + c; }
    }
  }
  return out;
}

/** Number of pixels of an element (without laying them out). */
export function pixelCount(el) {
  if (el.shape === "grid") return Math.min(MAX_ELEMENT_PIXELS, pixelsAlong(el.widthM, el.pitchM).n * pixelsAlong(el.heightM, el.pitchVM).n);
  return Math.min(MAX_ELEMENT_PIXELS, pixelsAlong(lineLength(el), el.pitchM, el.count).n);
}

/**
 * Every pixel of an element, in data order (pixel 0 is the first on the data line):
 *   { count, cols, rows, W, H (m: the element's own box; a line: W = its length, H = 0), pitchM, pitchVM,
 *     positions (xyz), normals (xyz, out of the wall), x, y (m in the element's box: along / across and up) }
 * `limit`: at most this many pixels (the pitch is widened to fit).
 */
export function pixelLayout(el, limit = MAX_ELEMENT_PIXELS) {
  if (el.shape === "grid") {
    let ax = pixelsAlong(el.widthM, el.pitchM), ay = pixelsAlong(el.heightM, el.pitchVM);
    if (ax.n * ay.n > limit) {
      const k = Math.sqrt((ax.n * ay.n) / Math.max(1, limit));
      ax = pixelsAlong(el.widthM, el.pitchM * k); ay = pixelsAlong(el.heightM, el.pitchVM * k);
      while (ax.n * ay.n > limit) { if (ax.n >= ay.n && ax.n > 1) ax = pixelsAlong(el.widthM, null, ax.n - 1); else ay = pixelsAlong(el.heightM, null, Math.max(1, ay.n - 1)); if (ax.n * ay.n <= 1) break; }
    }
    const cols = ax.n, rows = ay.n, n = cols * rows, o = el.origin, s = el.s, t = el.t, N = unit(cross(s, t)) || [0, 0, 1];
    const order = gridOrder(cols, rows, el);
    const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), x = new Float32Array(n), y = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const g = order[k], c = g % cols, r = (g - c) / cols, px = ax.first + c * ax.pitch, py = ay.first + r * ay.pitch;
      positions[k * 3] = o.x + px * s[0] + py * t[0]; positions[k * 3 + 1] = o.y + px * s[1] + py * t[1]; positions[k * 3 + 2] = o.z + px * s[2] + py * t[2];
      normals[k * 3] = N[0]; normals[k * 3 + 1] = N[1]; normals[k * 3 + 2] = N[2]; x[k] = px; y[k] = py;
    }
    return { count: n, cols, rows, W: el.widthM, H: el.heightM, pitchM: ax.pitch, pitchVM: ay.pitch, positions, normals, x, y };
  }
  const segs = lineSegments(el), L = segs.reduce((s, g) => s + g.len, 0);
  let a = pixelsAlong(L, el.pitchM, el.count);
  if (a.n > limit) a = pixelsAlong(L, null, Math.max(1, limit));
  const n = L > 0 ? a.n : 0, positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), x = new Float32Array(n), y = new Float32Array(n);
  let si = 0, before = 0;
  for (let i = 0; i < n; i++) {
    const d = Math.min(L, a.first + i * a.pitch);
    while (si < segs.length - 1 && d > before + segs[si].len) { before += segs[si].len; si++; }
    const g = segs[si], f = Math.min(1, Math.max(0, (d - before) / g.len)), k = el.reverse ? n - 1 - i : i;
    positions[k * 3] = g.a.x + (g.b.x - g.a.x) * f; positions[k * 3 + 1] = g.a.y + (g.b.y - g.a.y) * f; positions[k * 3 + 2] = g.a.z + (g.b.z - g.a.z) * f;
    normals[k * 3] = g.n[0]; normals[k * 3 + 1] = g.n[1]; normals[k * 3 + 2] = g.n[2]; x[k] = d;
  }
  return { count: n, cols: n, rows: 1, W: L, H: 0, pitchM: a.pitch, pitchVM: a.pitch, positions, normals, x, y };
}

const srgbOf = (c) => { const n = parseInt(String(c || "#000000").slice(1), 16) || 0; return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

/**
 * Lay out every pixel of the project once.
 *   list: engineering.led_facades (raw or normalised entries)
 * Returns the model facadeFrame works on:
 *   { count, elements: [{ el, index, start, count, cols, rows, W, H, pitchM, pitchVM, mono: [r, g, b] | null }],
 *     positions, normals (Float32Array xyz a pixel), x, y (m, in each element's own box), elementOf (Int32Array),
 *     cues: [{ cue, elements: [element index] }], cut: true when MAX_PIXELS was reached and pixels were left out }
 */
export function compileFacades(list, { maxPixels = MAX_PIXELS } = {}) {
  const els = facadesOf(list), cues = cuesOf(list), parts = [];
  let count = 0, cut = false;
  for (const el of els) {
    const room = Math.max(0, maxPixels - count), want = pixelCount(el);
    if (want > room) cut = true;
    const lay = room > 0 ? pixelLayout(el, Math.min(MAX_ELEMENT_PIXELS, room)) : { count: 0, cols: 0, rows: 0, W: 0, H: 0, pitchM: el.pitchM, pitchVM: el.pitchVM || el.pitchM, positions: new Float32Array(0), normals: new Float32Array(0), x: new Float32Array(0), y: new Float32Array(0) };
    parts.push(lay); count += lay.count;
  }
  const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3), x = new Float32Array(count), y = new Float32Array(count), elementOf = new Int32Array(count);
  const elements = [];
  let at = 0;
  els.forEach((el, i) => {
    const lay = parts[i];
    positions.set(lay.positions, at * 3); normals.set(lay.normals, at * 3); x.set(lay.x, at); y.set(lay.y, at); elementOf.fill(i, at, at + lay.count);
    let mono = null;
    if (el.pixel === "mono") { const c = srgbOf(el.color), m = Math.max(c[0], c[1], c[2]) || 1; mono = [c[0] / m, c[1] / m, c[2] / m]; }
    elements.push({ el, index: i, start: at, count: lay.count, cols: lay.cols, rows: lay.rows, W: lay.W, H: lay.H, pitchM: lay.pitchM, pitchVM: lay.pitchVM, mono });
    at += lay.count;
  });
  const byId = new Map(elements.map((e) => [e.el.id, e.index]));
  const compiledCues = cues.filter((c) => c.on).map((cue) => {
    let idx;
    if (cue.targets === "all") idx = elements.map((e) => e.index);
    else {
      const set = new Set();
      for (const tg of cue.targets) {
        if (tg.startsWith("group:")) { const g = tg.slice(6); for (const e of elements) if (e.el.group === g) set.add(e.index); }
        else if (byId.has(tg)) set.add(byId.get(tg));
      }
      idx = [...set].sort((a, b) => a - b);
    }
    return { cue, elements: idx, mapping: null };
  }).filter((c) => c.elements.length);
  return { count, elements, positions, normals, x, y, elementOf, cues: compiledCues, cut };
}

/**
 * The mapping box of a set of elements: their pixels projected on their common wall plane.
 *   { origin [x, y, z] (bottom-left), s, t (unit: right and up as seen from the front), n (front), W, H (m),
 *     x, y: Map(element index → Float32Array of the pixel's place in the box, m) }
 */
export function mappingOf(model, elementIdx) {
  let nx = 0, ny = 0, nz = 0;
  for (const i of elementIdx) { const e = model.elements[i]; for (let k = e.start; k < e.start + e.count; k += Math.max(1, Math.floor(e.count / 64))) { nx += model.normals[k * 3]; ny += model.normals[k * 3 + 1]; nz += model.normals[k * 3 + 2]; } }
  let N = unit([nx, ny, nz]) || [0, 0, 1], T, S;
  if (Math.abs(N[1]) > 0.95) { T = [0, 0, -1]; N = [0, N[1] > 0 ? 1 : -1, 0]; }      // a roof or a floor: "up" is away from the viewer standing at +z
  else { const k = N[1]; T = unit([-k * N[0], 1 - k * N[1], -k * N[2]]); }
  S = unit(cross(T, N));
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const xs = new Map(), ys = new Map(), P = model.positions;
  for (const i of elementIdx) {
    const e = model.elements[i], ax = new Float32Array(e.count), ay = new Float32Array(e.count);
    for (let k = 0; k < e.count; k++) {
      const o = (e.start + k) * 3, px = P[o] * S[0] + P[o + 1] * S[1] + P[o + 2] * S[2], py = P[o] * T[0] + P[o + 1] * T[1] + P[o + 2] * T[2];
      ax[k] = px; ay[k] = py; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
    }
    xs.set(i, ax); ys.set(i, ay);
  }
  if (!(x1 >= x0)) { x0 = x1 = y0 = y1 = 0; }
  for (const a of xs.values()) for (let k = 0; k < a.length; k++) a[k] -= x0;
  for (const a of ys.values()) for (let k = 0; k < a.length; k++) a[k] -= y0;
  // the box's corner in the world: the plane through the pixels' mean depth
  let dsum = 0, dn = 0;
  for (const i of elementIdx) { const e = model.elements[i]; for (let k = e.start; k < e.start + e.count; k += Math.max(1, Math.floor(e.count / 64))) { dsum += P[k * 3] * N[0] + P[k * 3 + 1] * N[1] + P[k * 3 + 2] * N[2]; dn++; } }
  const depth = dn ? dsum / dn : 0;
  const origin = [S[0] * x0 + T[0] * y0 + N[0] * depth, S[1] * x0 + T[1] * y0 + N[1] * depth, S[2] * x0 + T[2] * y0 + N[2] * depth];
  return { origin, s: S, t: T, n: N, W: x1 - x0, H: y1 - y0, x: xs, y: ys };
}

// ── the frame: every pixel's colour at show time t ───────────────────────────────────────

/** A whole number → 0..1, the same every time (no Math.random: the frame must repeat exactly). */
export function hash01(a, b = 0) {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297a2d39) >>> 0; h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const mod = (a, m) => ((a % m) + m) % m;
const hueRgb = (h, o) => {
  const x = mod(h, 1) * 6, k = Math.floor(x), f = x - k;
  switch (k) { case 0: o[0] = 1; o[1] = f; o[2] = 0; break; case 1: o[0] = 1 - f; o[1] = 1; o[2] = 0; break; case 2: o[0] = 0; o[1] = 1; o[2] = f; break;
    case 3: o[0] = 0; o[1] = 1 - f; o[2] = 1; break; case 4: o[0] = f; o[1] = 0; o[2] = 1; break; default: o[0] = 1; o[1] = 0; o[2] = 1 - f; }
};

/** How much of a cue shows at show time t (0–1): inside its time, with its fades. */
export function cueWeight(cue, t) {
  const tau = t - cue.startS, dur = cue.durationS > 0 ? cue.durationS : Infinity;
  if (tau < 0 || tau >= dur) return 0;
  let w = 1;
  if (cue.fadeInS > 0) w = Math.min(w, tau / cue.fadeInS);
  if (cue.fadeOutS > 0 && Number.isFinite(dur)) w = Math.min(w, (dur - tau) / cue.fadeOutS);
  return Math.max(0, Math.min(1, w));
}

/** Where a video is, tau seconds after its effect started: seconds into the media (it loops, or holds its last frame). */
export function fxMediaTime(fx, tau, duration = null) {
  const inS = Math.max(0, fx.inS || 0), local = Math.max(0, tau) * (fx.mediaSpeed ?? 1);
  if (!(duration > inS)) return inS + (Number.isFinite(duration) && duration > 0 ? 0 : local);
  const seg = duration - inS;
  return fx.loop !== false ? inS + mod(local, seg) : Math.min(duration, inS + local);
}

/** Box (u, v in 0–1, v up) → picture (u, v) for a fit; null = outside the picture (black). */
export function fitUv(fx, u, v, boxAspect, mediaAspect) {
  const sc = fx.scale || 1;
  let a = (u - 0.5 - (fx.offsetU || 0)) / sc, b = (v - 0.5 - (fx.offsetV || 0)) / sc;
  const ra = boxAspect > 0 && Number.isFinite(boxAspect) ? boxAspect : 1, ma = mediaAspect > 0 ? mediaAspect : 1;
  if (fx.fit === "fill") { if (ma > ra) a *= ra / ma; else b *= ma / ra; }
  else if (fx.fit === "fit") { if (ma > ra) b *= ma / ra; else a *= ra / ma; }
  a += 0.5; b += 0.5;
  return a < 0 || a > 1 || b < 0 || b > 1 ? null : [a, b];
}

const C = [0, 0, 0];   // the colour an effect gives for the pixel in hand (reused: nothing is allocated per pixel)

/**
 * An effect ready to run over a box of W × H metres at effect time tau:
 *   paint(i, x, y) puts the colour of pixel i (its number on the data line) at (x, y) in the box into C.
 */
function painter(fx, W, H, tau, media, hint) {
  const c1 = srgbOf(fx.color), c2 = srgbOf(fx.color2), B = fx.brightness;
  const a = fx.directionDeg * RAD, ca = Math.abs(Math.cos(a)) < 1e-9 ? 0 : Math.cos(a), sa = Math.abs(Math.sin(a)) < 1e-9 ? 0 : Math.sin(a);
  // distance along the direction, from 0 at the side the effect comes from to D at the far side
  const D = Math.abs(W * ca) + Math.abs(H * sa), d0 = Math.min(0, W * ca) + Math.min(0, H * sa);
  const along = (x, y) => x * ca + y * sa - d0;
  const set = (r, g, b) => { C[0] = r * B; C[1] = g * B; C[2] = b * B; };
  const mix = (k) => set(c2[0] + (c1[0] - c2[0]) * k, c2[1] + (c1[1] - c2[1]) * k, c2[2] + (c1[2] - c2[2]) * k);
  switch (fx.effect) {
    case "off": return () => { C[0] = C[1] = C[2] = 0; };
    case "gradient": {
      const shift = fx.speed * tau;
      return (i, x, y) => {
        let s = D > 0 ? along(x, y) / D : 0;
        if (shift) { s = mod(s - shift / Math.max(1e-6, D), 2); if (s > 1) s = 2 - s; }      // moving: there and back, no jump
        mix(1 - s);
      };
    }
    case "chase": {
      const w = Math.max(1e-6, fx.widthM), period = fx.gapM > 0 ? w + fx.gapM : Math.max(D + w, w * 2), head = fx.speed * tau;
      return (i, x, y) => { const p = mod(head - along(x, y), period); mix(p < w ? 1 - p / w : 0); };            // bright head, fading tail
    }
    case "wave": {
      const w = Math.max(1e-6, fx.widthM), ph = fx.speed * tau;
      return (i, x, y) => mix(0.5 + 0.5 * Math.cos((2 * Math.PI * (along(x, y) - ph)) / w));
    }
    case "rainbow": {
      const w = Math.max(1e-6, fx.widthM), ph = fx.speed * tau;
      return (i, x, y) => { hueRgb((along(x, y) - ph) / w, C); C[0] *= B; C[1] *= B; C[2] *= B; };
    }
    case "sparkle": {
      const rate = Math.abs(fx.speed), dens = fx.density;
      return (i) => {
        const tt = tau * rate + hash01(i, 7), cell = Math.floor(tt), f = tt - cell;
        mix(hash01(i, cell + 101) < dens ? Math.sin(Math.PI * f) : 0);
      };
    }
    case "wipe": {
      const front = Math.abs(fx.speed) * tau, back = fx.speed < 0;
      return (i, x, y) => { const d = along(x, y); mix((back ? D - d : d) <= front ? 1 : 0); };
    }
    case "breathe": {
      const k = 0.5 - 0.5 * Math.cos(2 * Math.PI * fx.speed * tau);
      return () => mix(k);
    }
    case "media": {
      const info = media?.info?.(fx.mediaId) || null;
      const pic = media?.sample ? media.sample(fx.mediaId, fxMediaTime(fx, tau, info?.duration ?? null), hint) : null;
      if (!pic || !pic.data || !(pic.w > 0) || !(pic.h > 0)) return () => { C[0] = C[1] = C[2] = 0; };
      const mw = info?.width > 0 ? info.width : pic.w, mh = info?.height > 0 ? info.height : pic.h, box = H > 1e-6 ? W / H : 1e6, d = pic.data, pw = pic.w, ph = pic.h;
      return (i, x, y) => {
        const uv = fitUv(fx, W > 1e-9 ? x / W : 0.5, H > 1e-9 ? y / H : 0.5, box, mw / mh);
        if (!uv) { C[0] = C[1] = C[2] = 0; return; }
        // the picture at that place, between its four nearest pixels
        const fx_ = Math.min(pw - 1, Math.max(0, uv[0] * pw - 0.5)), fy = Math.min(ph - 1, Math.max(0, (1 - uv[1]) * ph - 0.5));
        const x0 = Math.floor(fx_), y0 = Math.floor(fy), x1 = Math.min(pw - 1, x0 + 1), y1 = Math.min(ph - 1, y0 + 1), tx = fx_ - x0, ty = fy - y0;
        const o00 = (y0 * pw + x0) * 4, o10 = (y0 * pw + x1) * 4, o01 = (y1 * pw + x0) * 4, o11 = (y1 * pw + x1) * 4;
        for (let k = 0; k < 3; k++) C[k] = (((d[o00 + k] * (1 - tx) + d[o10 + k] * tx) * (1 - ty) + (d[o01 + k] * (1 - tx) + d[o11 + k] * tx) * ty) / 255) * B;
      };
    }
    default: return () => set(c1[0], c1[1], c1[2]);
  }
}

/** Size of the picture copy an effect over a box needs: about a picture pixel a facade pixel, 8–512 a side. */
const hintOf = (W, H, pitchM, pitchVM) => ({ w: Math.round(clamp(W / Math.max(1e-3, pitchM), [8, 512])), h: Math.round(clamp(H / Math.max(1e-3, pitchVM), [8, 512])) });

/**
 * The colour of every pixel at show time t (s): Float32Array of model.count × 3 (r, g, b in 0–1, sRGB-encoded).
 *   model   compileFacades(list)
 *   media   { info(mediaId), sample(mediaId, timeS, { w, h }) }: pictures and videos (see the header); optional
 *   out     an array to fill instead of a new one
 * A single-colour pixel carries its level times its own colour (its DMX value is the highest of the three).
 */
export function facadeFrame(model, t, { media = null, out = null } = {}) {
  const n = model.count, rgb = out && out.length === n * 3 ? out : new Float32Array(n * 3);
  const time = Number(t) || 0;
  for (const E of model.elements) {
    const s = E.start, e = s + E.count;
    if (!E.el.on) { rgb.fill(0, s * 3, e * 3); continue; }
    const paint = painter(E.el.content, E.W, E.H, time, media, hintOf(E.W, E.H, E.pitchM, E.pitchVM));
    for (let k = s, i = 0; k < e; k++, i++) { paint(i, model.x[k], model.y[k]); const o = k * 3; rgb[o] = C[0]; rgb[o + 1] = C[1]; rgb[o + 2] = C[2]; }
  }
  for (const cc of model.cues) {
    const w = cueWeight(cc.cue, time);
    if (w <= 0) continue;
    const tau = time - cc.cue.startS, group = cc.cue.space === "group";
    if (group && !cc.mapping) cc.mapping = mappingOf(model, cc.elements);
    let pitch = Infinity;
    if (group) for (const i of cc.elements) pitch = Math.min(pitch, model.elements[i].pitchM, model.elements[i].pitchVM);
    const shared = group ? painter(cc.cue.content, cc.mapping.W, cc.mapping.H, tau, media, hintOf(cc.mapping.W, cc.mapping.H, pitch, pitch)) : null;
    for (const i of cc.elements) {
      const E = model.elements[i];
      if (!E.el.on) continue;
      const paint = shared || painter(cc.cue.content, E.W, E.H, tau, media, hintOf(E.W, E.H, E.pitchM, E.pitchVM));
      const xs = group ? cc.mapping.x.get(i) : null, ys = group ? cc.mapping.y.get(i) : null, s = E.start;
      for (let k = 0; k < E.count; k++) {
        const g = s + k, o = g * 3;
        if (group) paint(g, xs[k], ys[k]); else paint(k, model.x[g], model.y[g]);
        rgb[o] += (C[0] - rgb[o]) * w; rgb[o + 1] += (C[1] - rgb[o + 1]) * w; rgb[o + 2] += (C[2] - rgb[o + 2]) * w;
      }
    }
  }
  for (const E of model.elements) {
    if (!E.mono || !E.el.on) continue;
    for (let k = E.start, e = E.start + E.count; k < e; k++) { const o = k * 3, v = Math.max(rgb[o], rgb[o + 1], rgb[o + 2]); rgb[o] = v * E.mono[0]; rgb[o + 1] = v * E.mono[1]; rgb[o + 2] = v * E.mono[2]; }
  }
  return rgb;
}

/** Media ids the facades show at any time (so a viewer can load them before they are needed). */
export function facadeMediaIds(list) {
  const ids = new Set();
  for (const e of facadesOf(list)) if (e.content.effect === "media" && e.content.mediaId) ids.add(e.content.mediaId);
  for (const c of cuesOf(list)) if (c.content.effect === "media" && c.content.mediaId) ids.add(c.content.mediaId);
  return [...ids];
}

/** The videos (and pictures) showing at show time t: [{ mediaId, timeS }] — what a frame-exact render must seek first. */
export function facadeMediaAt(list, t, info = () => null) {
  const out = [], time = Number(t) || 0;
  for (const e of facadesOf(list)) if (e.on && e.content.effect === "media") out.push({ mediaId: e.content.mediaId, timeS: fxMediaTime(e.content, time, info(e.content.mediaId)?.duration ?? null) });
  for (const c of cuesOf(list)) if (c.on && c.content.effect === "media" && cueWeight(c, time) > 0) out.push({ mediaId: c.content.mediaId, timeS: fxMediaTime(c.content, time - c.startS, info(c.content.mediaId)?.duration ?? null) });
  return out;
}

// ── the light a facade throws ────────────────────────────────────────────────────────────

const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));

/**
 * Patches of pixels a viewer lights its scene with (a light a patch instead of a light a pixel):
 *   [{ element, pixels: Int32Array (up to `taps` pixel numbers the colour is read from), n (pixels in the patch),
 *      position {x, y, z}, normal [x, y, z] (the way the light goes: out of the wall for dots, into it for
 *      washers), right [x, y, z], areaM2, cd (all its pixels at full white), wash (bool), halfW, halfH (m) }]
 * A washer's patch stands back from the wall by about half its length, turned to the wall, so neighbouring
 * patches join into one band of light on it.
 */
export function facadeGlowPatches(model, { maxTotal = 48, maxPerElement = 16, taps = 48 } = {}) {
  const live = model.elements.filter((E) => E.el.on && E.count > 0), out = [];
  if (!live.length) return out;
  const totalLen = live.reduce((s, E) => s + Math.max(1, E.W + E.H), 0);
  for (const E of live) {
    const share = Math.max(1, Math.min(maxPerElement, Math.round((maxTotal * Math.max(1, E.W + E.H)) / totalLen)));
    let cx, cy;
    if (E.el.shape === "grid") { const asp = E.W / Math.max(1e-6, E.H); cx = Math.max(1, Math.min(E.cols, Math.round(Math.sqrt(share * asp)))); cy = Math.max(1, Math.min(E.rows, Math.round(share / cx))); }
    else { cx = Math.max(1, Math.min(E.count, share)); cy = 1; }
    const cells = Array.from({ length: cx * cy }, () => []);
    for (let k = 0; k < E.count; k++) {
      const g = E.start + k, ix = Math.min(cx - 1, Math.floor((model.x[g] / Math.max(1e-9, E.W)) * cx)), iy = cy > 1 ? Math.min(cy - 1, Math.floor((model.y[g] / Math.max(1e-9, E.H)) * cy)) : 0;
      cells[iy * cx + ix].push(g);
    }
    const wash = E.el.beam === "wash", cellW = E.W / cx, cellH = E.el.shape === "grid" ? E.H / cy : Math.max(0.05, E.el.dotMm / 1000);
    for (const cell of cells) {
      if (!cell.length) continue;
      let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0;
      for (const g of cell) { px += model.positions[g * 3]; py += model.positions[g * 3 + 1]; pz += model.positions[g * 3 + 2]; nx += model.normals[g * 3]; ny += model.normals[g * 3 + 1]; nz += model.normals[g * 3 + 2]; }
      const m = cell.length, N = unit([nx, ny, nz]) || [0, 0, 1];
      const step = Math.max(1, Math.floor(m / taps)), pix = new Int32Array(Math.ceil(m / step));
      for (let i = 0, j = 0; i < m; i += step, j++) pix[j] = cell[i];
      const back = wash ? Math.min(1.5, Math.max(0.3, 0.5 * Math.max(cellW, cellH))) : 0;
      const dir = wash ? [-N[0], -N[1], -N[2]] : N;
      const r = unit(Math.abs(N[1]) < 0.9 ? [N[2], 0, -N[0]] : [1, 0, 0]);
      out.push({
        element: E.index, pixels: pix, n: m, wash,
        position: { x: px / m + N[0] * back, y: py / m + N[1] * back, z: pz / m + N[2] * back },
        normal: dir, right: r, areaM2: Math.max(1e-4, cellW * cellH), cd: m * E.el.cd, halfW: cellW / 2, halfH: cellH / 2,
      });
    }
  }
  return out;
}

/** Linear colour of a patch now, 0–1 per channel (the mean of its pixels in the frame `rgb`). */
export function patchLinear(patch, rgb, out = [0, 0, 0]) {
  let r = 0, g = 0, b = 0; const p = patch.pixels, n = p.length || 1;
  for (let i = 0; i < p.length; i++) { const o = p[i] * 3; r += lin(rgb[o]); g += lin(rgb[o + 1]); b += lin(rgb[o + 2]); }
  out[0] = r / n; out[1] = g / n; out[2] = b / n;
  return out;
}

// ── patch: pixels → DMX universes ────────────────────────────────────────────────────────

/** Pixels of an element that go into one universe (never a split pixel). */
export function pixelsPerUniverse(el) {
  const ch = channelsOf(el), fit = Math.floor(512 / ch), per = el.patch?.perUniverse > 0 ? Math.min(el.patch.perUniverse, fit) : fit;
  return Math.max(1, per);
}

/**
 * The runs of an element's pixels through the universes: [{ first, last (pixel numbers from 1), universe, address, channels }].
 * The first universe holds what fits from the start address; every next universe starts at address 1.
 */
export function patchRuns(el, count = pixelCount(el)) {
  const p = el.patch || PATCH_DEFAULTS, ch = channelsOf(el), runs = [];
  if (!(p.universe > 0) || !(count > 0)) return runs;
  const per = pixelsPerUniverse(el);
  let done = 0, universe = p.universe, address = p.address;
  while (done < count) {
    const fit = Math.min(per, Math.floor((512 - address + 1) / ch));
    if (fit <= 0) { universe++; address = 1; continue; }
    const n = Math.min(fit, count - done);
    runs.push({ first: done + 1, last: done + n, universe, address, channels: n * ch });
    done += n; universe++; address = 1;
  }
  return runs;
}

/**
 * The installer's patch table: a row a run.
 *   rows: [{ elementId, element (name), group, string (run number in the element), first, last, pixels, universe, address,
 *            lastAddress, channels, order, host }]
 *   problems: [text]            two elements on the same channels of the same controller, an element not patched
 *   universes: sorted list of the universes in use; channels: all DMX channels in use
 */
export function patchTable(list, { counts = null } = {}) {
  const els = facadesOf(list), out = outputOf(list), rows = [], problems = [], used = new Map();
  let channels = 0;
  els.forEach((el, i) => {
    const n = counts ? counts[i] : pixelCount(el);
    if (!(el.patch.universe > 0)) { problems.push(`${el.name}: not patched.`); return; }
    patchRuns(el, n).forEach((r, k) => {
      const dest = universeDestination(out, r.universe, el.patch.host), host = dest.startsWith("usb:") ? `USB ${dest.slice(4)}` : dest;
      rows.push({ elementId: el.id, element: el.name, group: el.group, string: k + 1, first: r.first, last: r.last, pixels: r.last - r.first + 1,
        universe: r.universe, address: r.address, lastAddress: r.address + r.channels - 1, channels: r.channels, order: el.patch.order, host });
      channels += r.channels;
      const key = `${host}|${r.universe}`, spans = used.get(key) || [];
      for (const s of spans) if (s.id !== el.id && r.address <= s.b && s.a <= r.address + r.channels - 1) { const text = `${el.name} and ${s.name} share channels in universe ${r.universe}.`; if (!problems.includes(text)) problems.push(text); }
      spans.push({ a: r.address, b: r.address + r.channels - 1, name: el.name, id: el.id }); used.set(key, spans);
    });
  });
  return { rows, problems, universes: [...new Set(rows.map((r) => r.universe))].sort((a, b) => a - b), channels };
}

/**
 * Patch every element one after the other from `fromUniverse`.
 *   pack: false (default) every element starts a new universe at address 1 (an element = a controller port);
 *         true: the next element follows straight after the last pixel of the one before
 * Returns the elements (normalised) with their new patch; order, gamma, limit and host stay.
 */
export function autoPatch(list, { fromUniverse = 1, pack = false, counts = null } = {}) {
  let universe = Math.max(1, Math.round(fromUniverse)), address = 1;
  return facadesOf(list).map((el, i) => {
    const ch = channelsOf(el), n = counts ? counts[i] : pixelCount(el);
    if (pack && address + ch - 1 > 512) { universe++; address = 1; }
    const next = { ...el, patch: { ...el.patch, universe, address: pack ? address : 1 } };
    const runs = patchRuns(next, n), last = runs.at(-1);
    if (last) {
      if (pack) { universe = last.universe; address = last.address + last.channels; if (address > 512) { universe++; address = 1; } }
      else { universe = last.universe + 1; address = 1; }
    }
    return next;
  });
}

/** The patch table as CSV (one row a run; a header row first). */
export function patchCsv(rows) {
  const q = (v) => { const s = String(v ?? ""); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ["Element", "Group", "String", "First pixel", "Last pixel", "Pixels", "Universe", "Art-Net universe", "Start address", "Last address", "Channels", "Colour order", "Controller IP"];
  const lines = rows.map((r) => [r.element, r.group, r.string, r.first, r.last, r.pixels, r.universe, r.universe - 1, r.address, r.lastAddress, r.channels, r.order, r.host].map(q).join(","));
  return [head.join(","), ...lines].join("\r\n") + "\r\n";
}

/**
 * The patch ready to pack frames with:
 *   { universes: [{ universe, host }] (sorted by host, then universe), slot: Int32Array (model.count: index of the pixel's
 *     universe in `universes`, −1 not patched), offset: Int32Array (its first channel, 0-based), elements: per element
 *     { map: [index of r, g, b, (w) in the pixel's channels], channels, lut: Uint8Array(256) (limit and gamma) } }
 */
export function compilePatch(model, list) {
  const out = outputOf(list), slot = new Int32Array(model.count).fill(-1), offset = new Int32Array(model.count), keys = new Map(), universes = [], elements = [];
  for (const E of model.elements) {
    const el = E.el, ch = channelsOf(el);
    for (const r of patchRuns(el, E.count)) {
      const host = universeDestination(out, r.universe, el.patch.host);
      const key = `${host}|${r.universe}`;
      if (!keys.has(key)) { keys.set(key, universes.length); universes.push({ universe: r.universe, host }); }
      const u = keys.get(key);
      for (let k = r.first - 1; k < r.last; k++) { slot[E.start + k] = u; offset[E.start + k] = r.address - 1 + (k - (r.first - 1)) * ch; }
    }
    const lut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) lut[i] = Math.round(255 * Math.pow(i / 255, el.patch.gamma) * el.patch.limit);
    const order = el.patch.order;
    elements.push({ channels: ch, lut, r: order.indexOf("R"), g: order.indexOf("G"), b: order.indexOf("B"), w: order.indexOf("W") });
  }
  // sorted, and the pixels' slots renumbered to match
  const sorted = universes.map((u, i) => ({ ...u, i })).sort((a, b) => (a.host < b.host ? -1 : a.host > b.host ? 1 : a.universe - b.universe));
  const renum = new Int32Array(universes.length); sorted.forEach((u, k) => { renum[u.i] = k; });
  for (let i = 0; i < slot.length; i++) if (slot[i] >= 0) slot[i] = renum[slot[i]];
  return { universes: sorted.map(({ universe, host }) => ({ universe, host })), slot, offset, elements, elementOf: model.elementOf, count: model.count };
}

const byte = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));

/**
 * The DMX bytes of every universe of the patch for one frame: Uint8Array of plan.universes.length × 512
 * (universe k at k × 512). RGBW: the white part of the colour goes to W and comes off R, G and B.
 * Single colour: the highest of the three. Where two pixels share a channel the higher value wins.
 */
export function packUniverses(plan, rgb, out = null) {
  const buf = out && out.length === plan.universes.length * 512 ? out : new Uint8Array(plan.universes.length * 512);
  buf.fill(0);
  for (let i = 0; i < plan.count; i++) {
    const u = plan.slot[i]; if (u < 0) continue;
    const E = plan.elements[plan.elementOf[i]], base = u * 512 + plan.offset[i], o = i * 3, lut = E.lut;
    let r = rgb[o], g = rgb[o + 1], b = rgb[o + 2];
    if (E.channels === 1) { const v = lut[byte(Math.max(r, g, b))]; if (v > buf[base]) buf[base] = v; continue; }
    if (E.channels === 4) {
      const w = Math.min(r, g, b); r -= w; g -= w; b -= w;
      const vw = lut[byte(w)]; if (vw > buf[base + E.w]) buf[base + E.w] = vw;
    }
    const vr = lut[byte(r)], vg = lut[byte(g)], vb = lut[byte(b)];
    if (vr > buf[base + E.r]) buf[base + E.r] = vr;
    if (vg > buf[base + E.g]) buf[base + E.g] = vg;
    if (vb > buf[base + E.b]) buf[base + E.b] = vb;
  }
  return buf;
}

// ── from clicks ──────────────────────────────────────────────────────────────────────────

const nrm = (p) => unit(vec3([p?.normal?.x, p?.normal?.y, p?.normal?.z], null) || [0, 0, 0]);

/** The way a clicked point's surface faces; level ground or a missing normal: up. */
const clickNormal = (p) => nrm(p) || [0, 1, 0];

/**
 * A line through clicked points: { points: [{ x, y, z, n }] }, every point standoffM off its surface.
 * points: [{ x, y, z, normal? {x, y, z} }] (world).
 */
export function lineFromPoints(points, { standoffM = 0.05, closed = false } = {}) {
  const pts = (points || []).map((p) => { const n = clickNormal(p); return { x: round(p.x + n[0] * standoffM, 1e4), y: round(p.y + n[1] * standoffM, 1e4), z: round(p.z + n[2] * standoffM, 1e4), n: n.map((v) => round(v, 1e5)) }; });
  return pts.length >= 2 ? { shape: "line", points: pts, closed: !!closed && pts.length >= 3 } : null;
}

/**
 * The rectangle on a wall between two opposite corners clicked on it: { origin, s, t, widthM, heightM, n }.
 * a, b: { x, y, z, normal?, view? }. A wall: s level, t up the wall. Level ground or a roof: s across the view, t away.
 */
export function rectFromCorners(a, b, { standoffM = 0.05 } = {}) {
  const na = nrm(a), nb = nrm(b);
  let N = unit([(na?.[0] || 0) + (nb?.[0] || 0), (na?.[1] || 0) + (nb?.[1] || 0), (na?.[2] || 0) + (nb?.[2] || 0)]) || [0, 1, 0], S, T;
  if (Math.abs(N[1]) > 0.9) {
    // lying flat: "right" across the way the designer looks, "up" away from them
    const v = unit([a.view?.x || 0, 0, a.view?.z || 0]) || [0, 0, 1];
    N = [0, N[1] >= 0 ? 1 : -1, 0]; T = [-v[0], 0, -v[2]]; S = unit(cross(T, N));
  } else {
    const k = N[1]; T = unit([-k * N[0], 1 - k * N[1], -k * N[2]]); S = unit(cross(T, N));
    if (Math.abs(N[1]) < 0.05) { N = unit([N[0], 0, N[2]]); T = [0, 1, 0]; S = unit(cross(T, N)); }       // a wall: upright
  }
  const d = [b.x - a.x, b.y - a.y, b.z - a.z], ds = dot(d, S), dt = dot(d, T);
  const w = Math.abs(ds), h = Math.abs(dt);
  if (w < 0.02 || h < 0.02) return null;
  const s0 = Math.min(0, ds), t0 = Math.min(0, dt);
  const origin = { x: round(a.x + S[0] * s0 + T[0] * t0 + N[0] * standoffM, 1e4), y: round(a.y + S[1] * s0 + T[1] * t0 + N[1] * standoffM, 1e4), z: round(a.z + S[2] * s0 + T[2] * t0 + N[2] * standoffM, 1e4) };
  return { origin, s: S.map((v) => round(v, 1e6)), t: T.map((v) => round(v, 1e6)), n: N, widthM: round(w), heightM: round(h) };
}

/** A grid between two corners clicked on a wall. */
export function gridFromCorners(a, b, opts = {}) {
  const r = rectFromCorners(a, b, opts);
  return r ? { shape: "grid", origin: r.origin, s: r.s, t: r.t, widthM: r.widthM, heightM: r.heightM } : null;
}

/** A closed strip round the rectangle between two corners clicked on a wall (a window frame, a wall's border). */
export function frameFromCorners(a, b, opts = {}) {
  const r = rectFromCorners(a, b, opts); if (!r) return null;
  const o = r.origin, at = (u, v) => ({ x: round(o.x + r.s[0] * u + r.t[0] * v, 1e4), y: round(o.y + r.s[1] * u + r.t[1] * v, 1e4), z: round(o.z + r.s[2] * u + r.t[2] * v, 1e4), n: r.n.map((v2) => round(v2, 1e5)) });
  return { shape: "line", closed: true, points: [at(0, 0), at(r.widthM, 0), at(r.widthM, r.heightM), at(0, r.heightM)] };
}

/** Middle of an element (world), and the way it faces. */
export function facadeCenter(el) {
  if (el.shape === "grid") { const o = el.origin, u = el.widthM / 2, v = el.heightM / 2; return { x: o.x + el.s[0] * u + el.t[0] * v, y: o.y + el.s[1] * u + el.t[1] * v, z: o.z + el.s[2] * u + el.t[2] * v, n: unit(cross(el.s, el.t)) || [0, 0, 1] }; }
  const p = el.points, c = { x: 0, y: 0, z: 0 }, n = [0, 0, 0];
  for (const q of p) { c.x += q.x / p.length; c.y += q.y / p.length; c.z += q.z / p.length; n[0] += q.n[0]; n[1] += q.n[1]; n[2] += q.n[2]; }
  return { ...c, n: unit(n) || [0, 0, 1] };
}

/** The element moved by (dx, dy, dz). */
export function moveFacade(el, d) {
  const mv = (p) => ({ ...p, x: round(p.x + (d.x || 0), 1e4), y: round(p.y + (d.y || 0), 1e4), z: round(p.z + (d.z || 0), 1e4) });
  return el.shape === "grid" ? { ...el, origin: mv(el.origin) } : { ...el, points: el.points.map(mv) };
}

// ── on a site model: an element goes where its building goes ─────────────────────────────
// As engineering/attachment.js does for lights and screens: `local` is the pose in the model's frame, `at` the
// model's matrix when the world numbers were last in line with it. Line: local.points [{x, y, z}], local.dirs [[3]]
// (the corners and their normals); grid: local.points [origin], local.dirs [s, t].

const posePoints = (el) => (el.shape === "grid" ? [el.origin] : el.points.map((p) => ({ x: p.x, y: p.y, z: p.z })));
const poseDirs = (el) => (el.shape === "grid" ? [el.s, el.t] : el.points.map((p) => p.n));

/** attachedTo for an element (its world pose) on the model `nodeId` whose world matrix is M; null when M cannot be inverted. */
export function attachFacade(el, nodeId, M) {
  const m = matrix12(M), inv = m && invert(m);
  if (!inv) return null;
  const dirs = poseDirs(el).map((d) => unit(applyDir(inv, d)));
  if (dirs.some((d) => !d)) return null;
  return { nodeId, local: { points: posePoints(el).map((p) => applyPoint(inv, p)), dirs }, at: m };
}

function poseOn(el, local, m, k = 1) {
  const pts = (local.points || []).map((p) => applyPoint(m, p)), dirs = (local.dirs || []).map((d) => unit(applyDir(m, d)));
  if (dirs.some((d) => !d) || !pts.length) return null;
  const r6 = (p) => ({ x: round(p.x, 1e6), y: round(p.y, 1e6), z: round(p.z, 1e6) });
  if (el.shape === "grid") {
    if (dirs.length < 2) return null;
    return { ...el, origin: r6(pts[0]), s: dirs[0], t: dirs[1], widthM: el.widthM * k, heightM: el.heightM * k };
  }
  if (pts.length !== el.points.length) return null;
  return { ...el, points: pts.map((p, i) => ({ ...r6(p), n: dirs[i] || el.points[i].n })) };
}

const samePose = (a, b) => {
  const pa = posePoints(a), pb = posePoints(b), da = poseDirs(a), db = poseDirs(b);
  if (pa.length !== pb.length) return false;
  for (let i = 0; i < pa.length; i++) if (Math.hypot(pa[i].x - pb[i].x, pa[i].y - pb[i].y, pa[i].z - pb[i].z) > SAME_M) return false;
  for (let i = 0; i < da.length; i++) if (Math.hypot(da[i][0] - db[i][0], da[i][1] - db[i][1], da[i][2] - db[i][2]) > SAME_DIR) return false;
  return true;
};

/**
 * Bring an attached element in line with its model at M (the rule of engineering/attachment.js):
 * in place → nothing; the model moved and the element did not → it goes with the model (a grid grows with a
 * model scaled alike on all axes; a line's corners simply follow); the element itself was moved → it stays
 * and its place on the model is taken again. Returns null when nothing changes, else the new element.
 */
export function followFacade(el, M) {
  const att = attachmentOf(el), m = matrix12(M), A = matrix12(att?.at);
  if (!att || !m || !A) return null;
  const moved = !sameMatrix(A, m);
  const here = poseOn(el, att.local, m);
  if (!moved) { if (here && samePose(el, here)) return null; }
  else {
    const was = poseOn(el, att.local, A);
    if ((here && samePose(el, here)) || (was && samePose(el, was))) {
      const from = uniformScale(A), to = uniformScale(m), k = from && to ? to / from : 1;
      const next = poseOn(el, att.local, m, Math.abs(k - 1) < 1e-9 ? 1 : k);
      if (next) return { ...next, attachedTo: { ...att, at: m } };
    }
  }
  const again = attachFacade(el, att.nodeId, m);
  return again ? { ...el, attachedTo: { ...att, ...again } } : null;
}
