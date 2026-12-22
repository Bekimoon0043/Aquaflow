/**
 * mediaSurfaces.js — LED screens on buildings: the data model and its geometry.
 *
 * Pure: no three.js, no DOM, no imports. AquaFlow Render can import this file as it is.
 *
 * Saved in the project as `engineering.media_surfaces` (an array of screens, below); the media
 * they show (photos, videos) are listed in `engineering.media_library` (components/preview/mediaLibrary.js).
 *
 * ── Frames ───────────────────────────────────────────────────────────────────────────────
 * World: x, y up, z, metres — the frame of the 3D views and of engineering/lightDesign.js (the plan's
 * engineering y is world z). Screens are stored in the world frame, like the site models they sit on.
 *
 * Every screen has its own frame, given by `origin`, `facingDeg`, `tiltDeg`, `rollDeg` (screenFrame):
 *   S  "right"  along the face, left → right as seen by a viewer in front of it
 *   T  "up"     up the face
 *   N  "front"  out of the face toward the viewer (N = S × T)
 *   facingDeg φ is the plan direction of N, degrees from +x toward +z (as lightDesign's aimAzimuthDeg):
 *     N0 = (cos φ, 0, sin φ), S0 = (sin φ, 0, −cos φ), T0 = (0, 1, 0);
 *   tiltDeg τ turns N and T about S (+ the face looks up, its top leans back):
 *     N = N0 cos τ + T0 sin τ,  T = T0 cos τ − N0 sin τ;
 *   rollDeg ρ turns S and T about N (+ counter-clockwise as seen from the front):
 *     S' = S cos ρ + T sin ρ,  T' = T cos ρ − S sin ρ.
 *   A local point (s, t, w) is at world  origin + s·S + t·T + w·N.
 *
 * The face is a "profile" in the (s, w) plane swept up T from t = 0 to t = heightM (every shape
 * but "polygon"). The profile runs left → right; `origin` is the bottom of the profile's midpoint
 * (half of its length along the face), where the profile's tangent is +S and its normal +N. So for
 * a flat screen origin is the bottom-centre of the face; for a cylinder it is the bottom of the
 * middle of the wrap and the axis is at origin − radiusM·N.
 *
 * Turns of the profile: + is convex (the face turns away from its viewer: round an outside corner,
 * round a column), − is concave (it wraps round the viewer: an inside corner, a cinema curve).
 *
 * ── A screen (one entry of engineering.media_surfaces) ───────────────────────────────────
 *   id, type: "led_screen", version: 1, name, on (bool)
 *   shape: "flat" | "curved" | "corner" | "folding" | "cylinder" | "polygon"
 *   heightM                      face height (m); polygon: from its outline
 *   widthM                       flat, curved: length of the face along its surface (m)
 *   curveDeg                     curved: angle the face turns through end to end (+ convex, − concave)
 *   legAM, legBM, cornerRadiusM, cornerDeg
 *                                corner wrap: flat leg, rounded corner of that radius turning cornerDeg
 *                                (+ round an outside corner), flat leg. Face length legA + r·|θ| + legB
 *   panels: [{ widthM, foldDeg }]
 *                                folding: panels left → right; foldDeg is the hinge on the panel's
 *                                left (the first panel's is ignored): + convex (the hinge comes toward
 *                                the viewer and the panels fold back, as round a building's outside
 *                                corner), − concave (the panels fold toward the viewer, a valley)
 *   radiusM, wrapDeg             cylinder / column: face radius and the angle wrapped (360 = all round)
 *   outline: [{ s, t }]          polygon: corners in metres in the face plane (s right of origin, t up)
 *   origin {x, y, z}, facingDeg, tiltDeg, rollDeg      (see Frames)
 *   mountOffsetM                 gap between the back of the screen and the wall (m): brackets
 *   depthM                       cabinet depth (m): the back box behind the face
 *   frameMm                      frame (bezel) round the face (mm)
 *   frameColor                   "#rrggbb" of the back box and frame
 *   led: "cabinet" | "mesh" | "bars"
 *                                cabinet: solid LED cabinets; mesh: see-through LED mesh / curtain
 *                                (horizontal strips); bars: LED line bars (pixel lines) with gaps
 *   kind                         key of SCREEN_KINDS the LED numbers came from (informational)
 *   pixelPitchMm                 centre-to-centre distance of the LEDs (mm). Bars: along the bar
 *   ledFill                      share of a pixel cell the LED itself covers (0.05–1): the dots seen up close
 *   cabinetWMm, cabinetHMm       module / cabinet size (mm): where the seams are
 *   transparency                 mesh: share of the area one sees through (0–0.95)
 *   barDir: "vertical" | "horizontal", barWidthMm, barGapMm
 *                                bars: width of a bar and the clear gap between two (mm)
 *   brightnessNits               luminance it runs at, full white, averaged over the whole face (cd/m²)
 *   maxNits                      the panel's peak luminance (cd/m²): power capacity
 *   whitePointK                  white point (K); 6500 shows the content as it is
 *   gamma                        display gamma (2.2 shows sRGB content as it is)
 *   contrast                     full white : black (e.g. 5000 → black at nits / 5000)
 *   viewingAngleHDeg, viewingAngleVDeg
 *                                full angles at which the brightness has fallen to half
 *   efficacyLmW                  luminous efficacy of the whole screen at full white (lm/W)
 *   content                      what it shows (below); cues: [{ atS, ...content fields }]
 *   attachedTo                   optional: the site model the screen sits on and goes with
 *                                ({ nodeId, local, at }, engineering/attachment.js). The numbers above are
 *                                always the screen's true world pose; a reader may ignore attachedTo.
 *
 * content: {
 *   source: "pattern" | "color" | "media"
 *   pattern: "grid" | "bars" | "gradient" | "checker" | "black"     (test patterns)
 *   color: "#rrggbb"
 *   mediaId                      id of an entry of engineering.media_library (image or video)
 *   fit: "fill" (cover, cropped) | "fit" (whole picture, black borders) | "stretch"
 *        | "crop" (1 media pixel = 1 LED pixel, centred) | "tile" (repeated, one picture the screen's height)
 *   span: "continuous" (across the whole face, over folds and curves) | "panel" (again on each panel / segment)
 *   offsetU, offsetV             shift of the picture, as a share of the screen's width / height
 *   scale                        size of the picture (1 = as the fit makes it)
 *   rotationDeg                  turn of the picture (+ counter-clockwise)
 *   startS                       show time (s) at which the media's in point plays
 *   speed                        playback speed (1 normal, 0 holds the in point)
 *   loop                         repeat between in and out
 *   inS, outS                    in and out points in the media (s); outS null = to the end
 *   beforeStart: "first" | "black"   what shows before startS
 * }
 * Cues switch the content on the show clock: from cue.atS on, the screen shows its base content
 * merged with the last cue's fields (contentAt). A cue that does not give startS starts at atS.
 *
 * ── Light ────────────────────────────────────────────────────────────────────────────────
 * A screen is a Lambertian area source of luminance L = brightnessNits × content (cd/m², linear RGB,
 * averaged over the face). screenLightSamples gives a coarse grid of patches (position, normal, area);
 * a patch lights a surface point p of normal n with
 *     E = L · A · max(0, n_s·l) · max(0, −n·l) / d²     (lux; l = unit vector patch → p, d = distance)
 * (screenIlluminanceAt). Power at full white: P = π · L · A / efficacy (lm → W), plus standby.
 */

const RAD = Math.PI / 180;
const round = (v, k = 1000) => Math.round(v * k) / k;
const num = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : d);
const clamp = (v, [a, b]) => Math.min(b, Math.max(a, v));

export const SCREEN_SHAPES = [
  { key: "flat", label: "Flat", hint: "a flat screen on a wall: click two opposite corners" },
  { key: "curved", label: "Curved", hint: "a screen following a curved facade: click its two ends and a point in the middle" },
  { key: "corner", label: "Corner wrap", hint: "flat – rounded corner – flat: click one face, then the face across the corner" },
  { key: "folding", label: "Folding panels", hint: "panels joined by hinges: click along the facade, one point per hinge" },
  { key: "cylinder", label: "Column wrap", hint: "round a column or a round tower: click the column on two sides (or once and Enter)" },
  { key: "polygon", label: "Free outline", hint: "any outline on a facade: click its corners" },
];

export const LED_TYPES = [
  { key: "cabinet", label: "LED cabinets" },
  { key: "mesh", label: "Transparent mesh" },
  { key: "bars", label: "LED line bars" },
];

/** Kinds of LED screen: the numbers a kind brings (all of them can be changed afterwards). */
export const SCREEN_KINDS = [
  { key: "outdoor_p10", label: "Outdoor billboard P10", led: "cabinet", pixelPitchMm: 10, ledFill: 0.35, cabinetWMm: 960, cabinetHMm: 960, maxNits: 6500, brightnessNits: 1200, viewingAngleHDeg: 140, viewingAngleVDeg: 120, contrast: 5000, depthM: 0.16, efficacyLmW: 28 },
  { key: "outdoor_p6", label: "Outdoor fine P6.67", led: "cabinet", pixelPitchMm: 6.67, ledFill: 0.35, cabinetWMm: 960, cabinetHMm: 960, maxNits: 6000, brightnessNits: 1100, viewingAngleHDeg: 140, viewingAngleVDeg: 120, contrast: 5000, depthM: 0.14, efficacyLmW: 25 },
  { key: "fine_p3", label: "Fine pitch P3.9", led: "cabinet", pixelPitchMm: 3.91, ledFill: 0.45, cabinetWMm: 500, cabinetHMm: 500, maxNits: 4500, brightnessNits: 900, viewingAngleHDeg: 160, viewingAngleVDeg: 140, contrast: 6000, depthM: 0.09, efficacyLmW: 20 },
  { key: "flex_p4", label: "Flexible modules P4 (curves, columns)", led: "cabinet", pixelPitchMm: 4, ledFill: 0.45, cabinetWMm: 320, cabinetHMm: 160, maxNits: 4000, brightnessNits: 900, viewingAngleHDeg: 160, viewingAngleVDeg: 140, contrast: 4000, depthM: 0.06, efficacyLmW: 20 },
  { key: "mesh_p25", label: "Media mesh P25 (see-through)", led: "mesh", pixelPitchMm: 25, ledFill: 0.25, cabinetWMm: 1000, cabinetHMm: 500, transparency: 0.7, maxNits: 5000, brightnessNits: 1000, viewingAngleHDeg: 140, viewingAngleVDeg: 100, contrast: 3000, depthM: 0.04, efficacyLmW: 30 },
  { key: "glass_p7", label: "Transparent glass LED P7.8", led: "mesh", pixelPitchMm: 7.8, ledFill: 0.3, cabinetWMm: 1000, cabinetHMm: 500, transparency: 0.6, maxNits: 4500, brightnessNits: 900, viewingAngleHDeg: 140, viewingAngleVDeg: 140, contrast: 3000, depthM: 0.02, efficacyLmW: 25 },
  { key: "bars_p50", label: "LED line bars (pixel lines)", led: "bars", pixelPitchMm: 50, ledFill: 0.6, cabinetWMm: 1000, cabinetHMm: 1000, barDir: "vertical", barWidthMm: 60, barGapMm: 240, maxNits: 3000, brightnessNits: 1000, viewingAngleHDeg: 120, viewingAngleVDeg: 120, contrast: 2000, depthM: 0.05, efficacyLmW: 35 },
];
export const screenKind = (key) => SCREEN_KINDS.find((k) => k.key === key) || null;

export const SCREEN_LIMITS = {
  widthM: [0.2, 400], heightM: [0.2, 400], curveDeg: [-340, 340], legM: [0, 400], cornerRadiusM: [0, 60], cornerDeg: [-179, 179],
  panelWidthM: [0.1, 100], foldDeg: [-170, 170], panels: [1, 64], radiusM: [0.1, 150], wrapDeg: [1, 360],
  facingDeg: [-180, 180], tiltDeg: [-90, 90], rollDeg: [-180, 180], mountOffsetM: [0, 10], depthM: [0, 1.5], frameMm: [0, 500],
  pixelPitchMm: [0.9, 300], ledFill: [0.05, 1], cabinetMm: [50, 4000], transparency: [0, 0.95], barWidthMm: [3, 1000], barGapMm: [0, 10000],
  brightnessNits: [0, 12000], maxNits: [50, 12000], whitePointK: [2700, 12000], gamma: [1, 3.2], contrast: [50, 1e6],
  viewingAngleDeg: [10, 180], efficacyLmW: [3, 120],
  offset: [-3, 3], scale: [0.02, 50], rotationDeg: [-360, 360], startS: [-86400, 86400], speed: [0, 16], mediaS: [0, 86400],
};

export const PATTERNS = [
  { key: "grid", label: "Grid and circles" }, { key: "bars", label: "Colour bars" }, { key: "gradient", label: "Grey ramp" },
  { key: "checker", label: "Checker" }, { key: "black", label: "Black (off)" },
];
export const FITS = ["fill", "fit", "stretch", "crop", "tile"];

export const CONTENT_DEFAULTS = {
  source: "pattern", pattern: "grid", color: "#ffffff", mediaId: null, fit: "fill", span: "continuous",
  offsetU: 0, offsetV: 0, scale: 1, rotationDeg: 0, startS: 0, speed: 1, loop: true, inS: 0, outS: null, beforeStart: "first",
};

export const SCREEN_DEFAULTS = {
  type: "led_screen", version: 1, on: true, shape: "flat", heightM: 4, widthM: 8, curveDeg: 30,
  legAM: 4, legBM: 4, cornerRadiusM: 1, cornerDeg: 90, radiusM: 2, wrapDeg: 360,
  facingDeg: 90, tiltDeg: 0, rollDeg: 0, mountOffsetM: 0.15, frameMm: 20, frameColor: "#1b1e22",
  kind: "outdoor_p10", led: "cabinet", pixelPitchMm: 10, ledFill: 0.35, cabinetWMm: 960, cabinetHMm: 960, transparency: 0.7,
  barDir: "vertical", barWidthMm: 60, barGapMm: 240, brightnessNits: 1200, maxNits: 6500, whitePointK: 6500, gamma: 2.2,
  contrast: 5000, viewingAngleHDeg: 140, viewingAngleVDeg: 120, depthM: 0.16, efficacyLmW: 28,
};

/** Standby power (receiving cards, power supplies, fans) per m² of face (W/m²). */
export const STANDBY_W_PER_M2 = { cabinet: 25, mesh: 12, bars: 8 };
/** What spec sheets usually give as maximum power per m² (W/m²), for comparison. */
export const TYPICAL_MAX_W_PER_M2 = { cabinet: 750, mesh: 400, bars: 300 };
/** Share of the maximum a screen draws on average with video content. */
export const TYPICAL_CONTENT_LOAD = 0.35;
/** Mass per m² of face (kg/m²), for loads on the facade. */
export const TYPICAL_KG_PER_M2 = { cabinet: 32, mesh: 14, bars: 11 };

// ── normalising ──────────────────────────────────────────────────────────────────────────

const HEX = /^#[0-9a-f]{6}$/i;
const hex = (v, d) => (HEX.test(String(v || "")) ? String(v).toLowerCase() : d);
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const vec = (p, d = { x: 0, y: 0, z: 0 }) => ({ x: num(p?.x, d.x), y: num(p?.y, d.y), z: num(p?.z, d.z) });
const wrap180 = (a) => { let v = ((Number(a) + 180) % 360 + 360) % 360 - 180; if (v === -180) v = 180; return v; };

/** A content block with every field, values in range. */
export function normalizeContent(c = {}, base = CONTENT_DEFAULTS) {
  const L = SCREEN_LIMITS, b = { ...CONTENT_DEFAULTS, ...base };
  const out = {
    source: oneOf(c.source, ["pattern", "color", "media"], b.source),
    pattern: oneOf(c.pattern, PATTERNS.map((p) => p.key), b.pattern),
    color: hex(c.color, b.color),
    mediaId: c.mediaId ? String(c.mediaId) : (c.mediaId === null ? null : b.mediaId),
    fit: oneOf(c.fit, FITS, b.fit),
    span: oneOf(c.span, ["continuous", "panel"], b.span),
    offsetU: clamp(num(c.offsetU, b.offsetU), L.offset), offsetV: clamp(num(c.offsetV, b.offsetV), L.offset),
    scale: clamp(num(c.scale, b.scale), L.scale), rotationDeg: clamp(num(c.rotationDeg, b.rotationDeg), L.rotationDeg),
    startS: clamp(num(c.startS, b.startS), L.startS), speed: clamp(num(c.speed, b.speed), L.speed),
    loop: typeof c.loop === "boolean" ? c.loop : b.loop,
    inS: clamp(num(c.inS, b.inS), L.mediaS),
    outS: c.outS === null || c.outS === undefined || c.outS === "" ? (c.outS === undefined ? b.outS : null) : clamp(num(c.outS, 0), L.mediaS),
    beforeStart: oneOf(c.beforeStart, ["first", "black"], b.beforeStart),
  };
  if (out.source === "media" && !out.mediaId) out.source = "pattern";
  if (out.outS !== null && out.outS <= out.inS) out.outS = null;
  return out;
}

const normalizeCue = (cue) => {
  const atS = num(cue?.atS, NaN);
  if (!Number.isFinite(atS)) return null;
  const fields = {};
  for (const k of Object.keys(CONTENT_DEFAULTS)) if (cue[k] !== undefined) fields[k] = cue[k];
  // A cue keeps only the fields it sets; they are checked against the full content's ranges.
  const full = normalizeContent(fields), kept = {};
  for (const k of Object.keys(fields)) kept[k] = full[k];
  if (kept.source === "media" && !fields.mediaId) delete kept.source;
  return { atS: round(clamp(atS, SCREEN_LIMITS.startS)), ...kept };
};

/** A screen with every field filled and in range, or null when it is not a screen. */
export function normalizeScreen(raw) {
  if (!raw || typeof raw !== "object" || !raw.id) return null;
  const L = SCREEN_LIMITS, d = SCREEN_DEFAULTS, r = raw;
  const shape = oneOf(r.shape, SCREEN_SHAPES.map((s) => s.key), d.shape);
  const led = oneOf(r.led, ["cabinet", "mesh", "bars"], d.led);
  const s = {
    id: String(r.id), type: "led_screen", version: 1, name: String(r.name || "Screen"), on: r.on !== false, shape,
    heightM: clamp(num(r.heightM, d.heightM), L.heightM),
    widthM: clamp(num(r.widthM, d.widthM), L.widthM),
    curveDeg: clamp(num(r.curveDeg, d.curveDeg), L.curveDeg),
    legAM: clamp(num(r.legAM, d.legAM), L.legM), legBM: clamp(num(r.legBM, d.legBM), L.legM),
    cornerRadiusM: clamp(num(r.cornerRadiusM, d.cornerRadiusM), L.cornerRadiusM), cornerDeg: clamp(num(r.cornerDeg, d.cornerDeg), L.cornerDeg),
    panels: (Array.isArray(r.panels) && r.panels.length ? r.panels : [{ widthM: 2, foldDeg: 0 }, { widthM: 2, foldDeg: 30 }, { widthM: 2, foldDeg: -30 }])
      .slice(0, L.panels[1]).map((p, i) => ({ widthM: clamp(num(p?.widthM, 2), L.panelWidthM), foldDeg: i ? clamp(num(p?.foldDeg, 0), L.foldDeg) : 0 })),
    radiusM: clamp(num(r.radiusM, d.radiusM), L.radiusM), wrapDeg: clamp(num(r.wrapDeg, d.wrapDeg), L.wrapDeg),
    outline: Array.isArray(r.outline) ? r.outline.map((p) => ({ s: num(p?.s, 0), t: num(p?.t, 0) })) : [],
    origin: vec(r.origin),
    facingDeg: wrap180(num(r.facingDeg, d.facingDeg)), tiltDeg: clamp(num(r.tiltDeg, d.tiltDeg), L.tiltDeg), rollDeg: clamp(num(r.rollDeg, d.rollDeg), L.rollDeg),
    mountOffsetM: clamp(num(r.mountOffsetM, d.mountOffsetM), L.mountOffsetM), depthM: clamp(num(r.depthM, d.depthM), L.depthM),
    frameMm: clamp(num(r.frameMm, d.frameMm), L.frameMm), frameColor: hex(r.frameColor, d.frameColor),
    kind: String(r.kind || d.kind), led,
    pixelPitchMm: clamp(num(r.pixelPitchMm, d.pixelPitchMm), L.pixelPitchMm), ledFill: clamp(num(r.ledFill, d.ledFill), L.ledFill),
    cabinetWMm: clamp(num(r.cabinetWMm, d.cabinetWMm), L.cabinetMm), cabinetHMm: clamp(num(r.cabinetHMm, d.cabinetHMm), L.cabinetMm),
    transparency: clamp(num(r.transparency, d.transparency), L.transparency),
    barDir: oneOf(r.barDir, ["vertical", "horizontal"], d.barDir),
    barWidthMm: clamp(num(r.barWidthMm, d.barWidthMm), L.barWidthMm), barGapMm: clamp(num(r.barGapMm, d.barGapMm), L.barGapMm),
    maxNits: clamp(num(r.maxNits, d.maxNits), L.maxNits),
    brightnessNits: 0, whitePointK: clamp(num(r.whitePointK, d.whitePointK), L.whitePointK), gamma: clamp(num(r.gamma, d.gamma), L.gamma),
    contrast: clamp(num(r.contrast, d.contrast), L.contrast),
    viewingAngleHDeg: clamp(num(r.viewingAngleHDeg, d.viewingAngleHDeg), L.viewingAngleDeg), viewingAngleVDeg: clamp(num(r.viewingAngleVDeg, d.viewingAngleVDeg), L.viewingAngleDeg),
    efficacyLmW: clamp(num(r.efficacyLmW, d.efficacyLmW), L.efficacyLmW),
    content: normalizeContent(r.content || {}),
    cues: (Array.isArray(r.cues) ? r.cues : []).map(normalizeCue).filter(Boolean).sort((a, b) => a.atS - b.atS),
  };
  s.brightnessNits = clamp(num(r.brightnessNits, Math.min(d.brightnessNits, s.maxNits)), [0, s.maxNits]);
  if (shape === "polygon") {
    if (s.outline.length < 3) s.outline = [{ s: -s.widthM / 2, t: 0 }, { s: s.widthM / 2, t: 0 }, { s: s.widthM / 2, t: s.heightM }, { s: -s.widthM / 2, t: s.heightM }];
    const ts = s.outline.map((p) => p.t), ss = s.outline.map((p) => p.s);
    s.heightM = Math.max(0.01, Math.max(...ts) - Math.min(...ts)); s.widthM = Math.max(0.01, Math.max(...ss) - Math.min(...ss));
  }
  // The site model the screen sits on (engineering/attachment.js); kept as it is, never read here.
  if (r.attachedTo && typeof r.attachedTo === "object" && r.attachedTo.nodeId !== undefined && r.attachedTo.nodeId !== null) s.attachedTo = r.attachedTo;
  return s;
}

/** The screens of a project's media_surfaces list (anything else is left out). */
export function screensOf(list) { return (Array.isArray(list) ? list : []).filter((m) => m?.type === "led_screen").map(normalizeScreen).filter(Boolean); }

export function newScreenId(existing = []) {
  const ids = new Set((existing || []).map((s) => s?.id));
  for (let i = 0; i < 1000; i++) {
    const id = `screen-${Math.random().toString(36).slice(2, 8)}`;
    if (!ids.has(id)) return id;
  }
  return `screen-${Date.now()}`;
}

/** Apply a kind of LED screen (SCREEN_KINDS) to a screen: the LED numbers, not the shape. */
export function withKind(screen, kindKey) {
  const k = screenKind(kindKey); if (!k) return screen;
  const { key, label, ...numbers } = k;
  return normalizeScreen({ ...screen, ...numbers, kind: key });
}

/** A screen ready for the geometry: normalised unless it already is. */
function asScreen(screen) {
  if (screen && screen.type === "led_screen" && screen.version === 1 && screen.content && Array.isArray(screen.panels) && Array.isArray(screen.outline)) return screen;
  return normalizeScreen({ id: "screen", ...(screen || {}) });
}

// ── the frame ────────────────────────────────────────────────────────────────────────────

/** origin, S (right), T (up), N (front) of a screen in the world frame (see the header). */
export function screenFrame(screen) {
  const f = num(screen.facingDeg, 90) * RAD, t = num(screen.tiltDeg, 0) * RAD, r = num(screen.rollDeg, 0) * RAD;
  const N0 = [Math.cos(f), 0, Math.sin(f)], S0 = [Math.sin(f), 0, -Math.cos(f)], T0 = [0, 1, 0];
  const N1 = N0.map((v, i) => v * Math.cos(t) + T0[i] * Math.sin(t)), T1 = T0.map((v, i) => v * Math.cos(t) - N0[i] * Math.sin(t));
  const S = S0.map((v, i) => v * Math.cos(r) + T1[i] * Math.sin(r)), T = T1.map((v, i) => v * Math.cos(r) - S0[i] * Math.sin(r));
  const o = vec(screen.origin);
  const v3 = (a) => ({ x: a[0], y: a[1], z: a[2] });
  return { origin: o, S: v3(S), T: v3(T), N: v3(N1) };
}

/** Local (s, t, w) → world {x, y, z}. */
export function toWorld(frame, s, t, w = 0) {
  const { origin: o, S, T, N } = frame;
  return { x: o.x + s * S.x + t * T.x + w * N.x, y: o.y + s * S.y + t * T.y + w * N.y, z: o.z + s * S.z + t * T.z + w * N.z };
}
/** Local direction (s, t, w) → world. */
export function dirToWorld(frame, s, t, w) {
  const { S, T, N } = frame;
  return { x: s * S.x + t * T.x + w * N.x, y: s * S.y + t * T.y + w * N.y, z: s * S.z + t * T.z + w * N.z };
}

// ── the profile ──────────────────────────────────────────────────────────────────────────

/** Turtle steps of a shape: line(len), arc(len, turnDeg), turn(deg) (a sharp hinge). + turns are convex. */
function stepsOf(s) {
  switch (s.shape) {
    case "curved": return [{ arc: s.widthM, turn: s.curveDeg, panel: 0 }];
    case "corner": {
      const th = s.cornerDeg, len = s.cornerRadiusM * Math.abs(th) * RAD;
      return [{ line: s.legAM, panel: 0 }, ...(len > 1e-6 ? [{ arc: len, turn: th, panel: 1 }] : [{ hinge: th }]), { line: s.legBM, panel: len > 1e-6 ? 2 : 1 }];
    }
    case "folding": return s.panels.flatMap((p, i) => [...(i ? [{ hinge: p.foldDeg }] : []), { line: p.widthM, panel: i }]);
    case "cylinder": return [{ arc: s.radiusM * s.wrapDeg * RAD, turn: s.wrapDeg, panel: 0 }];
    default: return [{ line: s.widthM, panel: 0 }];
  }
}

/** The exact pose {x, y, h} of the turtle at distance l along the steps. */
function poseAt(steps, l) {
  let x = 0, y = 0, h = 0, at = 0;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    if (st.hinge !== undefined) {
      if (Math.abs(at - l) < 1e-9) return { x, y, h: h - (st.hinge * RAD) / 2 };
      h -= st.hinge * RAD; continue;
    }
    const len = st.line !== undefined ? st.line : st.arc, go = Math.min(len, Math.max(0, l - at));
    if (st.line !== undefined) { x += Math.cos(h) * go; y += Math.sin(h) * go; }
    else {
      const dh = -(st.turn * RAD) * (len > 0 ? go / len : 0);
      if (Math.abs(dh) < 1e-12) { x += Math.cos(h) * go; y += Math.sin(h) * go; }
      else { const r = go / dh; x += r * (Math.sin(h + dh) - Math.sin(h)); y += -r * (Math.cos(h + dh) - Math.cos(h)); }
      h += dh;
    }
    at += go;
    if (l - at < 1e-12 && !(steps[i + 1]?.hinge !== undefined && Math.abs(at - l) < 1e-9)) return { x, y, h };
  }
  return { x, y, h };
}

/** Degrees per arc sample. */
const ARC_STEP = 4;

/**
 * The face's profile in the (s, w) plane, from left to right, centred (see the header):
 * { points: [{ s, w, ns, nw, l, panel }], length, panels: [{ startM, endM }], heading(l) }.
 * A sharp hinge appears as two points at the same place and the same l, one with each panel's
 * normal, so the content runs on across the fold without a jump (l is the distance along the face).
 */
export function screenProfile(screen) {
  const s = asScreen(screen);
  if (s.shape === "polygon") {
    const ss = s.outline.map((p) => p.s), a = Math.min(...ss), b = Math.max(...ss);
    return { points: [{ s: a, w: 0, ns: 0, nw: 1, l: 0, panel: 0 }, { s: b, w: 0, ns: 0, nw: 1, l: b - a, panel: 0 }], length: b - a, panels: [{ startM: 0, endM: b - a }], start: a };
  }
  const pts = [], panels = [];
  let x = 0, y = 0, h = 0, l = 0;
  const push = (panel) => pts.push({ s: x, w: y, ns: -Math.sin(h), nw: Math.cos(h), l, panel, h });
  for (const st of stepsOf(s)) {
    if (st.hinge !== undefined) { h -= st.hinge * RAD; continue; }
    const p0 = panels[st.panel] || (panels[st.panel] = { startM: l, endM: l });
    push(st.panel);
    if (st.line !== undefined) {
      x += Math.cos(h) * st.line; y += Math.sin(h) * st.line; l += st.line; push(st.panel);
    } else {
      const n = Math.max(1, Math.ceil(Math.abs(st.turn) / ARC_STEP)), dl = st.arc / n, dh = -(st.turn * RAD) / n;
      for (let i = 0; i < n; i++) {
        // exact chord of the arc step
        if (Math.abs(dh) < 1e-9) { x += Math.cos(h) * dl; y += Math.sin(h) * dl; }
        else { const r = dl / dh; x += r * (Math.sin(h + dh) - Math.sin(h)); y += -r * (Math.cos(h + dh) - Math.cos(h)); }
        h += dh; l += dl; push(st.panel);
      }
    }
    p0.endM = l;
  }
  // Drop the duplicate made where two steps of the same panel meet (same place, same heading).
  // (Where two panels meet smoothly both points stay: each carries its own panel for the per-panel uv.)
  const clean = pts.filter((p, i) => !(i && p.panel === pts[i - 1].panel && Math.abs(p.l - pts[i - 1].l) < 1e-9 && Math.abs(p.h - pts[i - 1].h) < 1e-9));
  const length = l;
  // The middle, exactly (on the arc, not on a chord): position and heading; on a sharp hinge at the
  // middle, halfway between the two panels' headings.
  const { x: mx, y: my, h: mh } = poseAt(stepsOf(s), length / 2);
  // The middle is a point of the profile (the face passes exactly through the origin).
  if (!clean.some((p) => Math.abs(p.l - length / 2) < 1e-9)) {
    const k = clean.findIndex((p) => p.l > length / 2);
    if (k > 0) clean.splice(k, 0, { s: mx, w: my, ns: -Math.sin(mh), nw: Math.cos(mh), l: length / 2, panel: clean[k].panel, h: mh });
  }
  const c = Math.cos(-mh), sn = Math.sin(-mh);
  const points = clean.map((p) => {
    const dx = p.s - mx, dy = p.w - my;
    return { s: dx * c - dy * sn, w: dx * sn + dy * c, ns: p.ns * c - p.nw * sn, nw: p.ns * sn + p.nw * c, l: p.l, panel: p.panel };
  });
  return { points, length, panels: panels.filter(Boolean), start: points[0]?.s ?? 0 };
}

/** Point and normal of the profile at distance l along the face (local s, w; ns, nw). */
export function profileAt(profile, l) {
  const pts = profile.points;
  if (!pts.length) return { s: 0, w: 0, ns: 0, nw: 1, panel: 0 };
  if (l <= pts[0].l) return pts[0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (l > b.l + 1e-9) continue;
    if (b.l - a.l < 1e-9) return b;
    const k = (l - a.l) / (b.l - a.l);
    const ns = a.ns + (b.ns - a.ns) * k, nw = a.nw + (b.nw - a.nw) * k, m = Math.hypot(ns, nw) || 1;
    return { s: a.s + (b.s - a.s) * k, w: a.w + (b.w - a.w) * k, ns: ns / m, nw: nw / m, panel: b.panel };
  }
  return pts[pts.length - 1];
}

// ── sizes, pixels, power ─────────────────────────────────────────────────────────────────

/** Share of the face that is LED (cabinet 1, mesh 1 − transparency, bars bar / (bar + gap)). */
export function ledCoverage(s) {
  if (s.led === "mesh") return 1 - s.transparency;
  if (s.led === "bars") return s.barWidthMm / Math.max(1e-6, s.barWidthMm + s.barGapMm);
  return 1;
}

/** Area of a polygon (shoelace), m². */
function polygonArea(outline) {
  let a = 0;
  for (let i = 0; i < outline.length; i++) { const p = outline[i], q = outline[(i + 1) % outline.length]; a += p.s * q.t - q.s * p.t; }
  return Math.abs(a) / 2;
}

/**
 * Size, resolution and modules of a screen:
 * { faceLengthM, heightM, areaM2, pixelsWide, pixelsHigh, pixels, cabinetsWide, cabinetsHigh, cabinets,
 *   coverage, bars (bars only), pitchMm }.
 * Bars: one pixel across each vertical bar (pixelsWide = bars) or along each horizontal one (pixelsHigh = bars).
 */
export function screenResolution(screen) {
  const s = asScreen(screen);
  const L = screenProfile(s).length, H = s.heightM, pitch = s.pixelPitchMm / 1000;
  const area = s.shape === "polygon" ? polygonArea(s.outline) : L * H;
  let wide = Math.max(1, Math.round(L / pitch)), high = Math.max(1, Math.round(H / pitch)), bars = null;
  if (s.led === "bars") {
    const span = (s.barDir === "vertical" ? L : H) * 1000, step = s.barWidthMm + s.barGapMm;
    bars = Math.max(1, Math.floor((span + s.barGapMm) / step));
    if (s.barDir === "vertical") wide = bars; else high = bars;
  }
  const share = s.shape === "polygon" ? area / Math.max(1e-9, L * H) : 1;
  const cw = Math.ceil(L * 1000 / s.cabinetWMm - 1e-6), ch = Math.ceil(H * 1000 / s.cabinetHMm - 1e-6);
  return {
    faceLengthM: round(L), heightM: round(H), areaM2: round(area), pitchMm: s.pixelPitchMm,
    pixelsWide: wide, pixelsHigh: high, pixels: Math.round(wide * high * share), bars,
    cabinetsWide: cw, cabinetsHigh: ch, cabinets: Math.ceil(cw * ch * share - 1e-6), coverage: round(ledCoverage(s)),
  };
}

/**
 * Power (W) of a screen: from its luminance, P = π · L · A / efficacy, plus standby.
 * { atBrightnessW (full white at brightnessNits), maxW (full white at maxNits), typicalW (video content at
 *   brightnessNits), standbyW, maxWPerM2, typicalMaxWPerM2 (spec-sheet figure for the kind of LED), weightKg }.
 */
export function screenPower(screen) {
  const s = asScreen(screen);
  const { areaM2 } = screenResolution(s);
  const lm = (nits) => Math.PI * nits * areaM2;
  const standby = (STANDBY_W_PER_M2[s.led] || 20) * areaM2;
  const at = lm(s.brightnessNits) / s.efficacyLmW + standby, max = lm(s.maxNits) / s.efficacyLmW + standby;
  return {
    atBrightnessW: Math.round(at), maxW: Math.round(max), standbyW: Math.round(standby),
    typicalW: Math.round(standby + (at - standby) * TYPICAL_CONTENT_LOAD),
    maxWPerM2: Math.round(max / Math.max(1e-9, areaM2)), typicalMaxWPerM2: TYPICAL_MAX_W_PER_M2[s.led] || 600,
    weightKg: Math.round((TYPICAL_KG_PER_M2[s.led] || 30) * areaM2),
  };
}

// ── geometry ─────────────────────────────────────────────────────────────────────────────

/** Ear-clipping triangulation of a simple polygon [{s, t}] → index triples (counter-clockwise). */
export function triangulate(outline) {
  const n = outline.length; if (n < 3) return [];
  let area = 0;
  for (let i = 0; i < n; i++) { const p = outline[i], q = outline[(i + 1) % n]; area += p.s * q.t - q.s * p.t; }
  const idx = [...Array(n).keys()]; if (area < 0) idx.reverse();
  const out = [], cross = (a, b, c) => (b.s - a.s) * (c.t - a.t) - (b.t - a.t) * (c.s - a.s);
  const inside = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
      const a = outline[ia], b = outline[ib], c = outline[ic];
      if (cross(a, b, c) <= 1e-12) continue;
      if (idx.some((j) => j !== ia && j !== ib && j !== ic && inside(outline[j], a, b, c))) continue;
      out.push(ia, ib, ic); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) break;                       // not simple: fan the rest
  }
  for (let i = 1; i + 1 < idx.length; i++) out.push(idx[0], idx[i], idx[i + 1]);
  return out;
}

function meshBuilder() {
  const m = { positions: [], normals: [], indices: [] };
  m.vert = (p, n) => { m.positions.push(p.x, p.y, p.z); m.normals.push(n.x, n.y, n.z); return m.positions.length / 3 - 1; };
  m.quad = (a, b, c, d) => m.indices.push(a, b, c, a, c, d);
  return m;
}

/** The profile moved along its normals by d (exact on arcs; mitred at sharp hinges). */
function offsetProfile(points, d) {
  return points.map((p, i) => {
    let ns = p.ns, nw = p.nw;
    // At a hinge the two coincident points each keep their own panel's normal: the panel moves along
    // its normal, and the corner of the offset panel is where the two offset lines meet.
    const twin = points[i + 1] && Math.abs(points[i + 1].l - p.l) < 1e-9 ? points[i + 1] : points[i - 1] && Math.abs(points[i - 1].l - p.l) < 1e-9 ? points[i - 1] : null;
    if (twin) {
      const bs = p.ns + twin.ns, bw = p.nw + twin.nw, m = Math.hypot(bs, bw) || 1, c = (bs / m) * p.ns + (bw / m) * p.nw;
      return { ...p, s: p.s + (bs / m) * d / Math.max(0.05, c), w: p.w + (bw / m) * d / Math.max(0.05, c) };
    }
    return { ...p, s: p.s + ns * d, w: p.w + nw * d };
  });
}

/**
 * Everything to draw a screen, as plain arrays (world frame):
 * { face: { positions, normals, uvs, uvPanels, metres, panelLengths, indices },   the LED face (one-sided, toward N)
 *   body: { positions, normals, indices },                            back box and frame, or rails, and brackets
 *   faceLengthM, heightM, frame, profile }
 * uvs: u = distance along the face / its length (continuous over folds and curves), v = height share;
 * uvPanels: u again from 0 to 1 on each panel or segment; metres: (distance along the face, height) in m;
 * panelLengths: length (m) of the panel or segment the vertex belongs to (its uvPanels u runs over that length).
 */
export function screenGeometry(screen) {
  const s = asScreen(screen);
  const frame = screenFrame(s), prof = screenProfile(s), H = s.heightM, L = Math.max(1e-6, prof.length);
  const face = { positions: [], normals: [], uvs: [], uvPanels: [], metres: [], panelLengths: [], indices: [] };
  const fv = (sl, t, w, ns, nw, u, up, ml, pl = L) => {
    const p = toWorld(frame, sl, t, w), n = dirToWorld(frame, ns, 0, nw);
    face.positions.push(p.x, p.y, p.z); face.normals.push(n.x, n.y, n.z);
    face.uvs.push(u, t / H); face.uvPanels.push(up, t / H); face.metres.push(ml, t); face.panelLengths.push(pl);
    return face.positions.length / 3 - 1;
  };
  if (s.shape === "polygon") {
    const ss = s.outline.map((p) => p.s), a = Math.min(...ss), w = Math.max(1e-6, Math.max(...ss) - a);
    const ts = s.outline.map((p) => p.t), b = Math.min(...ts), h = Math.max(1e-6, Math.max(...ts) - b);
    for (const p of s.outline) {
      const pt = toWorld(frame, p.s, p.t, 0), n = frame.N;
      face.positions.push(pt.x, pt.y, pt.z); face.normals.push(n.x, n.y, n.z);
      const u = (p.s - a) / w, v = (p.t - b) / h;
      face.uvs.push(u, v); face.uvPanels.push(u, v); face.metres.push(p.s - a, p.t - b); face.panelLengths.push(w);
    }
    face.indices.push(...triangulate(s.outline));
  } else {
    const panelRange = (p) => prof.panels[p.panel] || { startM: 0, endM: L };
    const cols = prof.points.map((p) => {
      const r = panelRange(p), pl = Math.max(1e-6, r.endM - r.startM), up = (p.l - r.startM) / pl;
      return [fv(p.s, 0, p.w, p.ns, p.nw, p.l / L, up, p.l, pl), fv(p.s, H, p.w, p.ns, p.nw, p.l / L, up, p.l, pl)];
    });
    for (let i = 1; i < cols.length; i++) {
      const a = prof.points[i - 1], b = prof.points[i];
      if (b.l - a.l < 1e-9) continue;                      // the two sides of a hinge
      face.indices.push(cols[i - 1][0], cols[i][0], cols[i][1], cols[i - 1][0], cols[i][1], cols[i - 1][1]);
    }
  }
  return { face, body: screenBody(s, frame, prof), faceLengthM: prof.length, heightM: H, frame, profile: prof };
}

/** Back box + frame (cabinets), or rails (mesh, bars), and brackets to the wall. */
function screenBody(s, frame, prof) {
  const m = meshBuilder(), H = s.heightM, f = s.frameMm / 1000, gap = 0.002;
  const box = s.led === "cabinet";
  const depth = Math.max(0.01, box ? s.depthM : Math.min(0.08, Math.max(0.03, s.depthM)));
  const W = (sl, t, w) => toWorld(frame, sl, t, w), D = (a, b, c) => dirToWorld(frame, a, b, c);
  // A strip along the profile between heights t0..t1 at offset w (front-facing sign: +1 out, −1 back).
  const sweep = (pts, t0, t1, wOff, sign) => {
    const off = offsetProfile(pts, wOff);
    let prev = null;
    for (let i = 0; i < off.length; i++) {
      const p = off[i], n = D(p.ns * sign, 0, p.nw * sign);
      const a = m.vert(W(p.s, t0, p.w), n), b = m.vert(W(p.s, t1, p.w), n);
      if (prev && pts[i].l - pts[i - 1].l > 1e-9) { if (sign > 0) m.quad(prev[0], a, b, prev[1]); else m.quad(a, prev[0], prev[1], b); }
      prev = [a, b];
    }
  };
  // A cap at height t across the band wFront..wBack, facing up (sign +1) or down (−1).
  const cap = (pts, t, wFront, wBack, sign) => {
    const fr = offsetProfile(pts, wFront), bk = offsetProfile(pts, wBack), n = D(0, sign, 0);
    let prev = null;
    for (let i = 0; i < fr.length; i++) {
      const a = m.vert(W(fr[i].s, t, fr[i].w), n), b = m.vert(W(bk[i].s, t, bk[i].w), n);
      if (prev && pts[i].l - pts[i - 1].l > 1e-9) { if (sign > 0) m.quad(prev[0], a, b, prev[1]); else m.quad(prev[0], prev[1], b, a); }
      prev = [a, b];
    }
  };
  // An end of the band (left end: sign −1 along the tangent).
  const end = (p, tangent, t0, t1, wFront, wBack) => {
    const n = D(tangent.s, 0, tangent.w);
    const pf = offsetProfile([p], wFront)[0], pb = offsetProfile([p], wBack)[0];
    const a = m.vert(W(pf.s, t0, pf.w), n), b = m.vert(W(pb.s, t0, pb.w), n), c = m.vert(W(pb.s, t1, pb.w), n), d = m.vert(W(pf.s, t1, pf.w), n);
    if (tangent.s * pf.nw - tangent.w * pf.ns > 0) m.quad(a, b, c, d); else m.quad(a, d, c, b);
  };
  if (s.shape === "polygon") {
    // A prism behind the outline: back face and sides.
    const o = s.outline, back = -depth, base = m.positions.length / 3;
    for (const p of o) m.vert(W(p.s, p.t, back), D(0, 0, -1));
    const tri = triangulate(o);
    for (let i = 0; i < tri.length; i += 3) m.indices.push(base + tri[i], base + tri[i + 2], base + tri[i + 1]);
    let area2 = 0;
    for (let i = 0; i < o.length; i++) area2 += o[i].s * o[(i + 1) % o.length].t - o[(i + 1) % o.length].s * o[i].t;
    const ring = area2 >= 0 ? o : [...o].reverse();          // counter-clockwise: the sides face out
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], ds = q.s - p.s, dt = q.t - p.t, len = Math.hypot(ds, dt) || 1, n = D(dt / len, -ds / len, 0);
      const a = m.vert(W(p.s, p.t, -gap), n), b = m.vert(W(q.s, q.t, -gap), n), c = m.vert(W(q.s, q.t, back), n), d = m.vert(W(p.s, p.t, back), n);
      m.quad(a, d, c, b);
    }
    return m;
  }
  // The profile with the frame added at both ends (along the end tangents).
  const pts = prof.points, first = pts[0], last = pts[pts.length - 1];
  const tan = (p) => ({ s: p.nw, w: -p.ns });                 // left → right
  const ext = (p, k) => ({ ...p, s: p.s + tan(p).s * k, w: p.w + tan(p).w * k });
  const full = f > 0 ? [{ ...ext(first, -f), l: first.l - f }, ...pts, { ...ext(last, f), l: last.l + f }] : pts;
  if (box) {
    // Frame round the face (in a plane just behind it), then the box back to `depth`.
    if (f > 0) {
      sweep(full, -f, 0, -gap, 1); sweep(full, H, H + f, -gap, 1);
      for (const [p, k] of [[first, -1], [last, 1]]) {
        const q = ext(p, k * f), a0 = ext(p, 0);
        const lo = k < 0 ? q : a0, hi = k < 0 ? a0 : q;
        const strip = [{ ...lo, l: 0 }, { ...hi, l: 1 }];
        sweep(strip, 0, H, -gap, 1);
      }
    }
    sweep(full, -f, H + f, -depth, -1);                       // the back
    cap(full, H + f, -gap, -depth, 1); cap(full, -f, -gap, -depth, -1);
    end(full[0], { s: -tan(full[0]).s, w: -tan(full[0]).w }, -f, H + f, -gap, -depth);
    end(full[full.length - 1], tan(full[full.length - 1]), -f, H + f, -gap, -depth);
  } else {
    // Mesh and bars: a rail along the top and the bottom, and a post at each end.
    const rail = Math.min(0.08, H * 0.05), rd = depth;
    for (const [t0, t1] of [[-rail, 0], [H, H + rail]]) {
      sweep(full, t0, t1, 0, 1); sweep(full, t0, t1, -rd, -1); cap(full, t1, 0, -rd, 1); cap(full, t0, 0, -rd, -1);
    }
    for (const [p, k] of [[full[0], -1], [full[full.length - 1], 1]]) {
      const q = ext(p, k * rail), lo = k < 0 ? q : p, hi = k < 0 ? p : q;
      sweep([{ ...lo, l: 0 }, { ...hi, l: 1 }], 0, H, 0, 1);
      sweep([{ ...lo, l: 0 }, { ...hi, l: 1 }], 0, H, -rd, -1);
    }
  }
  // Brackets from the back to the wall, about every 3 m along the face, near the top and the bottom.
  if (s.mountOffsetM > 0.01) {
    const n = Math.max(2, Math.round(prof.length / 3) + 1), b = 0.04, back = -(box ? s.depthM : depth);
    for (let i = 0; i < n; i++) {
      const p = profileAt(prof, (prof.length * (i + 0.5)) / n);
      for (const t of [H * 0.15, H * 0.85]) {
        const lo = { ...p, s: p.s - p.nw * b, w: p.w + p.ns * b, l: 0 }, hi = { ...p, s: p.s + p.nw * b, w: p.w - p.ns * b, l: 1 };
        cap([lo, hi], t + b, back, back - s.mountOffsetM, 1); cap([lo, hi], t - b, back, back - s.mountOffsetM, -1);
        end(lo, { s: -p.nw, w: p.ns }, t - b, t + b, back, back - s.mountOffsetM);
        end(hi, { s: p.nw, w: -p.ns }, t - b, t + b, back, back - s.mountOffsetM);
      }
    }
  }
  return m;
}

/**
 * A coarse grid of patches on the face, for the light a screen throws on its surroundings:
 * [{ position: {x,y,z}, normal: {x,y,z}, areaM2, uv: {u, v}, nits }] (world frame; uv = the patch centre in
 * the face's continuous uv; nits = brightnessNits, 0 when the screen is off). cellM: patch size (m); max: most patches.
 */
export function screenLightSamples(screen, { cellM = 1.5, max = 48 } = {}) {
  const s = asScreen(screen);
  const frame = screenFrame(s), prof = screenProfile(s), L = prof.length, H = s.heightM;
  let nu = Math.max(1, Math.round(L / cellM)), nv = Math.max(1, Math.round(H / cellM));
  while (nu * nv > max) { if (nu >= nv && nu > 1) nu--; else if (nv > 1) nv--; else break; }
  const area = s.shape === "polygon" ? polygonArea(s.outline) : L * H;
  const out = [], nits = s.on ? s.brightnessNits : 0;
  // A free polygon: a denser grid over its bounding box, only the cells whose centre lies inside it.
  const poly = s.shape === "polygon" ? polygonCells(s.outline, max) : null;
  if (poly) { nu = poly.nu; nv = poly.nv; }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const u = (i + 0.5) / nu, v = (j + 0.5) / nv;
    let pos, nrm;
    if (poly) {
      const ps = poly.a + u * poly.w, pt = poly.b + v * poly.h;
      if (!insideOutline(s.outline, ps, pt)) continue;
      pos = toWorld(frame, ps, pt, 0); nrm = frame.N;
    } else {
      const p = profileAt(prof, u * L);
      pos = toWorld(frame, p.s, v * H, p.w); nrm = dirToWorld(frame, p.ns, 0, p.nw);
    }
    out.push({ position: pos, normal: nrm, areaM2: area / (nu * nv), uv: { u, v }, nits });
  }
  if (poly && out.length) for (const o of out) o.areaM2 = area / out.length;
  return out;
}

/** Grid over a polygon's bounding box with at most `max` cells inside it: { nu, nv, a, b, w, h }. */
function polygonCells(outline, max) {
  const ss = outline.map((p) => p.s), ts = outline.map((p) => p.t);
  const a = Math.min(...ss), b = Math.min(...ts), w = Math.max(...ss) - a || 1e-3, h = Math.max(...ts) - b || 1e-3;
  const fill = Math.min(1, Math.max(0.05, polygonArea(outline) / (w * h)));
  const cells = Math.max(1, Math.floor(max / fill));
  let nu = Math.max(1, Math.round(Math.sqrt(cells * w / h))), nv = Math.max(1, Math.round(cells / nu));
  const count = () => { let k = 0; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (insideOutline(outline, a + (i + 0.5) / nu * w, b + (j + 0.5) / nv * h)) k++; return k; };
  while (nu * nv > 1 && count() > max) { if (nu >= nv && nu > 1) nu--; else nv--; }
  return { nu, nv, a, b, w, h };
}

/** Is (s, t) inside the outline (even–odd rule)? */
function insideOutline(outline, s, t) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const p = outline[i], q = outline[j];
    if ((p.t > t) !== (q.t > t) && s < ((q.s - p.s) * (t - p.t)) / (q.t - p.t) + p.s) inside = !inside;
  }
  return inside;
}

/**
 * Illuminance (lux) at p on a surface of normal n (null: facing the patch) from light samples with
 * their luminance: samples [{ position, normal, areaM2, nits | rgbNits: [r, g, b] }]. Returns { lux, rgb }.
 */
export function screenIlluminanceAt(samples, p, n = null) {
  const rgb = [0, 0, 0];
  for (const smp of samples || []) {
    const dx = p.x - smp.position.x, dy = p.y - smp.position.y, dz = p.z - smp.position.z, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < 1e-6) continue;
    const d = Math.sqrt(d2), lx = dx / d, ly = dy / d, lz = dz / d;
    const cs = smp.normal.x * lx + smp.normal.y * ly + smp.normal.z * lz;
    const cr = n ? -(n.x * lx + n.y * ly + n.z * lz) : 1;
    if (cs <= 0 || cr <= 0) continue;
    const k = (smp.areaM2 * cs * cr) / Math.max(d2, smp.areaM2 * 0.25);
    const L = smp.rgbNits || [smp.nits || 0, smp.nits || 0, smp.nits || 0];
    rgb[0] += L[0] * k; rgb[1] += L[1] * k; rgb[2] += L[2] * k;
  }
  return { lux: 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2], rgb };
}

// ── content ──────────────────────────────────────────────────────────────────────────────

/** The content showing at show time t: base content merged with the last cue at or before t. */
export function contentAt(screen, t) {
  const base = screen.content || CONTENT_DEFAULTS;
  let cue = null;
  for (const c of screen.cues || []) if (c.atS <= t + 1e-9) cue = c;
  if (!cue) return { content: base, cue: -1 };
  const { atS, ...fields } = cue;
  const merged = normalizeContent({ ...base, startS: atS, ...fields });
  return { content: merged, cue: (screen.cues || []).indexOf(cue) };
}

/**
 * Where a video is at show time t: { time (s into the media), visible, playing }.
 * duration: the media's length (s) or null when not known yet.
 */
export function mediaTimeAt(content, t, duration = null) {
  const c = { ...CONTENT_DEFAULTS, ...content }, inS = Math.max(0, c.inS || 0);
  const end = c.outS !== null && c.outS > inS ? (Number.isFinite(duration) ? Math.min(c.outS, duration) : c.outS) : (Number.isFinite(duration) ? duration : null);
  if (t < c.startS) return { time: inS, visible: c.beforeStart !== "black", playing: false };
  const local = (t - c.startS) * c.speed;
  if (end === null || end <= inS) return { time: inS + local, visible: true, playing: c.speed > 0 };
  const seg = end - inS;
  if (c.loop) return { time: inS + (((local % seg) + seg) % seg), visible: true, playing: c.speed > 0 };
  return local >= seg ? { time: end, visible: true, playing: false } : { time: inS + local, visible: true, playing: c.speed > 0 };
}

/**
 * Screen uv → picture uv for a content block: { m: [a, b, c, d, e, f] (mu = a·u + b·v + c, mv = d·u + e·v + f),
 * repeat (tile: wrap; else outside 0..1 is black) }. media: { width, height } in pixels (unknown: square).
 * The face is (faceLengthM × heightM), or one panel's width when span is "panel" (panelM).
 */
export function contentTransform(screen, content, media = null, { panelM = null } = {}) {
  const c = { ...CONTENT_DEFAULTS, ...content };
  const res = screenResolution(screen);
  const W = Math.max(1e-6, c.span === "panel" && panelM ? panelM : res.faceLengthM), H = Math.max(1e-6, res.heightM);
  const mw = Number(media?.width) > 0 ? Number(media.width) : 1, mh = Number(media?.height) > 0 ? Number(media.height) : 1, ma = mw / mh;
  const R = c.rotationDeg * RAD, quarter = Math.abs(Math.round(c.rotationDeg / 90)) % 2 === 1 && Math.abs(c.rotationDeg % 90) < 1e-6;
  // The box the picture is fitted into: the face, turned with the picture when it is turned a quarter.
  const bw = quarter ? H : W, bh = quarter ? W : H;
  let cw, ch;
  switch (c.fit) {
    case "stretch": cw = bw; ch = bh; break;
    case "fit": { const k = Math.min(bw / ma, bh); cw = k * ma; ch = k; break; }
    case "crop": { const p = screen.pixelPitchMm / 1000; cw = mw * p; ch = mh * p; break; }
    case "tile": cw = bh * ma; ch = bh; break;
    default: { const k = Math.max(bw / ma, bh); cw = k * ma; ch = k; }
  }
  cw *= c.scale; ch *= c.scale;
  const ox = c.offsetU * W, oy = c.offsetV * H, cr = Math.cos(R), sr = Math.sin(R);
  const x0 = -0.5 * W - ox, y0 = -0.5 * H - oy;
  return {
    m: [cr * W / cw, sr * H / cw, 0.5 + (cr * x0 + sr * y0) / cw, -sr * W / ch, cr * H / ch, 0.5 + (-sr * x0 + cr * y0) / ch],
    repeat: c.fit === "tile", sizeM: { width: cw, height: ch },
  };
}

/** Apply a contentTransform to a screen uv. */
export const applyTransform = (t, u, v) => ({ u: t.m[0] * u + t.m[1] * v + t.m[2], v: t.m[3] * u + t.m[4] * v + t.m[5] });

/** RGB multipliers (max channel 1) of a white point, normalised so 6500 K is (1, 1, 1). */
export function whiteRgb(kelvin) {
  const k = (K) => {
    const t = clamp(K, [1000, 40000]) / 100;
    const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
    const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
    return [r, g, b].map((v) => clamp(v, [0, 255]) / 255);
  };
  const ref = k(6500), c = k(kelvin), out = c.map((v, i) => v / Math.max(1e-6, ref[i])), m = Math.max(...out);
  return out.map((v) => round(v / m, 10000));
}

/**
 * Relative brightness seen from a direction (unit vector from the screen to the viewer, local s, t, w):
 * cos^m falloff that halves at half the viewing angle, separately across and up the face.
 */
export function viewFalloff(screen, ds, dt, dw) {
  if (dw <= 0) return 0;
  const f = (x, full) => {
    const half = Math.min(89.5, full / 2) * RAD, m = Math.log(0.5) / Math.log(Math.cos(half));
    return Math.pow(Math.max(0, Math.cos(Math.atan2(Math.abs(x), dw))), m);
  };
  return f(ds, screen.viewingAngleHDeg) * f(dt, screen.viewingAngleVDeg);
}

// ── placing from clicks ──────────────────────────────────────────────────────────────────

const azimuth = (x, z) => Math.atan2(z, x) / RAD;
const planNormal = (n, view) => {
  const h = Math.hypot(n?.x || 0, n?.z || 0);
  if (h > 0.2) return { x: n.x / h, z: n.z / h };
  const vh = Math.hypot(view?.x || 0, view?.z || 0);
  return vh > 1e-6 ? { x: view.x / vh, z: view.z / vh } : { x: 0, z: 1 };
};

/**
 * Put a screen so that the left end of its face, at the bottom, is at `start` (world) and runs along
 * the plan direction `alongDeg` (azimuth of the face's right, at its left end). Returns { origin, facingDeg }.
 */
export function placeByStart(screen, start, alongDeg) {
  const s = normalizeScreen({ ...screen, tiltDeg: 0, rollDeg: 0, facingDeg: 90, origin: { x: 0, y: 0, z: 0 } });
  const prof = screenProfile(s), p0 = prof.points[0];
  const h0 = Math.atan2(-p0.ns, p0.nw) / RAD;                 // heading of the profile at its start (local)
  const facing = wrap180(alongDeg + 90 - h0);
  const fr = screenFrame({ facingDeg: facing, tiltDeg: 0, rollDeg: 0, origin: { x: 0, y: 0, z: 0 } });
  const o = toWorld(fr, p0.s, 0, p0.w);
  return { origin: { x: round(start.x - o.x), y: round(start.y), z: round(start.z - o.z) }, facingDeg: round(facing, 100) };
}

/**
 * A flat screen between two opposite corners clicked on a wall. a, b: {x, y, z, normal?, view?}.
 * gapM: how far the face stands in front of the wall (mount offset + depth). defaultHeightM: used when
 * both clicks are at about the same height. Returns { origin, facingDeg, tiltDeg, widthM, heightM }.
 */
export function flatFromCorners(a, b, { gapM = 0.3, defaultHeightM = 4 } = {}) {
  const n0 = { x: ((a.normal?.x || 0) + (b.normal?.x || 0)) / 2, y: ((a.normal?.y || 0) + (b.normal?.y || 0)) / 2, z: ((a.normal?.z || 0) + (b.normal?.z || 0)) / 2 };
  const nl = Math.hypot(n0.x, n0.y, n0.z);
  let facing, tilt;
  if (nl > 0.3 && Math.hypot(n0.x, n0.z) / nl > 0.25) {
    facing = azimuth(n0.x, n0.z); tilt = Math.asin(clamp(n0.y / nl, [-1, 1])) / RAD;
    if (Math.abs(tilt) < 3) tilt = 0;                         // a wall: upright
  } else {
    // Level ground or a flat roof: the screen stands up, facing the viewer.
    const pn = planNormal(null, a.view); facing = azimuth(pn.x, pn.z); tilt = 0;
  }
  const fr = screenFrame({ facingDeg: facing, tiltDeg: tilt, rollDeg: 0, origin: a });
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const ds = d.x * fr.S.x + d.y * fr.S.y + d.z * fr.S.z, dt = d.x * fr.T.x + d.y * fr.T.y + d.z * fr.T.z;
  const height = Math.abs(dt) > 0.3 ? Math.abs(dt) : defaultHeightM;
  const bottom = Math.abs(dt) > 0.3 ? Math.min(0, dt) : 0;
  const o = toWorld(fr, ds / 2, bottom, gapM);
  return { origin: { x: round(o.x), y: round(o.y), z: round(o.z) }, facingDeg: round(facing, 100), tiltDeg: round(tilt, 100), widthM: round(Math.max(0.2, Math.abs(ds))), heightM: round(height) };
}

/** Plan points along a wall line, offset by gap toward the front (mitred), left → right as seen from the front. */
function offsetPlanPolyline(points, front, gap) {
  const P = points.map((p) => ({ x: p.x, z: p.z }));
  // Left → right: the right of a viewer facing the wall (looking along −front) is (front.z, −front.x).
  const right = { x: front.z, z: -front.x };
  const along = { x: P[P.length - 1].x - P[0].x, z: P[P.length - 1].z - P[0].z };
  const flipped = along.x * right.x + along.z * right.z < 0;
  // Turn the click order so the screen reads left → right from the front.
  if (flipped) P.reverse();
  // The face's normal on each segment: the side of the front.
  const segN = [];
  for (let i = 1; i < P.length; i++) {
    const dx = P[i].x - P[i - 1].x, dz = P[i].z - P[i - 1].z, l = Math.hypot(dx, dz) || 1;
    let nx = -dz / l, nz = dx / l;
    if (nx * front.x + nz * front.z < 0) { nx = -nx; nz = -nz; }
    segN.push({ x: nx, z: nz });
  }
  const out = P.map((p, i) => {
    if (i === 0) return { x: p.x + segN[0].x * gap, z: p.z + segN[0].z * gap };
    if (i === P.length - 1) return { x: p.x + segN[i - 1].x * gap, z: p.z + segN[i - 1].z * gap };
    const a = segN[i - 1], b = segN[i], bx = a.x + b.x, bz = a.z + b.z, m = Math.hypot(bx, bz) || 1, c = (bx / m) * a.x + (bz / m) * a.z;
    return { x: p.x + (bx / m) * gap / Math.max(0.05, c), z: p.z + (bz / m) * gap / Math.max(0.05, c) };
  });
  return { points: out, flipped };
}

/**
 * A folding screen along points clicked on a facade (one per hinge, plus both ends): panel widths and
 * fold angles from the clicks, standing gapM in front of the wall. Returns { panels, origin, facingDeg }.
 */
export function foldingFromPoints(points, { gapM = 0.3 } = {}) {
  if (!points || points.length < 2) return null;
  const n = points.reduce((s, p) => ({ x: s.x + (p.normal?.x || 0), z: s.z + (p.normal?.z || 0) }), { x: 0, z: 0 });
  const front = planNormal(Math.hypot(n.x, n.z) > 0.2 * points.length ? { x: n.x, y: 0, z: n.z } : null, points[0].view);
  const { points: P, flipped } = offsetPlanPolyline(points, front, gapM);
  const ys = points.map((p) => p.y), bottom = Math.min(...ys);
  const panels = [];
  let prevAz = null;
  for (let i = 1; i < P.length; i++) {
    const dx = P[i].x - P[i - 1].x, dz = P[i].z - P[i - 1].z, len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const az = azimuth(dx, dz);
    // Convex (+) when the face turns away from its front: the plan azimuth goes down.
    const fold = prevAz === null ? 0 : -wrap180(az - prevAz);
    panels.push({ widthM: round(len), foldDeg: round(fold, 100) });
    prevAz = az;
  }
  if (!panels.length) return null;
  const startAz = azimuth(P[1].x - P[0].x, P[1].z - P[0].z);
  const placed = placeByStart({ shape: "folding", id: "tmp", panels }, { x: P[0].x, y: bottom, z: P[0].z }, startAz);
  return { panels, ...placed, flipped };
}

/** Where two plan lines (point + direction) meet, or null when they are parallel. */
function meet(p, d, q, e) {
  const den = d.x * e.z - d.z * e.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((q.x - p.x) * e.z - (q.z - p.z) * e.x) / den;
  return { x: p.x + d.x * t, z: p.z + d.z * t };
}

/**
 * A corner wrap from a click on each face across a corner (a, b: {x, y, z, normal}): the faces' lines meet at
 * the corner; the legs run from the clicks to the rounded corner of radius radiusM. Returns
 * { legAM, legBM, cornerDeg, cornerRadiusM, heightM?, origin, facingDeg } or null when the faces are parallel.
 */
export function cornerFromClicks(a, b, { gapM = 0.3, radiusM = 1, defaultHeightM = 4 } = {}) {
  let A = a, B = b;
  let nA = planNormal(A.normal, A.view), nB = planNormal(B.normal, B.view);
  // Left → right as seen from face A's front: B must lie to A's right.
  const rightA = { x: nA.z, z: -nA.x };
  if ((B.x - A.x) * rightA.x + (B.z - A.z) * rightA.z < 0) { [A, B] = [B, A]; [nA, nB] = [nB, nA]; }
  const pA = { x: A.x + nA.x * gapM, z: A.z + nA.z * gapM }, pB = { x: B.x + nB.x * gapM, z: B.z + nB.z * gapM };
  const dA = { x: nA.z, z: -nA.x }, dB = { x: nB.z, z: -nB.x };
  const V = meet(pA, dA, pB, dB);
  if (!V) return null;
  // The turn from face A's direction to face B's: convex (+) when the azimuth goes down.
  const turn = -wrap180(azimuth(dB.x, dB.z) - azimuth(dA.x, dA.z));
  if (Math.abs(turn) < 5) return null;
  const r = Math.max(0, radiusM), cut = r * Math.tan((Math.abs(turn) * RAD) / 2);
  const legA = Math.max(0, (V.x - pA.x) * dA.x + (V.z - pA.z) * dA.z - cut);
  const legB = Math.max(0, (pB.x - V.x) * dB.x + (pB.z - V.z) * dB.z - cut);
  const dy = Math.abs(b.y - a.y), heightM = dy > 0.3 ? round(dy) : defaultHeightM;
  const bottom = Math.min(a.y, b.y);
  const shape = { shape: "corner", legAM: round(legA), legBM: round(legB), cornerDeg: round(turn, 100), cornerRadiusM: r, heightM };
  return { ...shape, ...placeByStart({ ...shape, id: "tmp" }, { x: pA.x, y: bottom, z: pA.z }, azimuth(dA.x, dA.z)) };
}

/**
 * A curved screen through three points clicked along a curved facade (start, middle, end): the circle
 * through them, offset gapM in front. Returns { widthM, curveDeg, origin, facingDeg } (curveDeg 0: flat).
 */
export function curvedFromPoints(a, m, b, { gapM = 0.3 } = {}) {
  const n = { x: (a.normal?.x || 0) + (m.normal?.x || 0) + (b.normal?.x || 0), z: (a.normal?.z || 0) + (m.normal?.z || 0) + (b.normal?.z || 0) };
  const front = planNormal(Math.hypot(n.x, n.z) > 0.5 ? { x: n.x, y: 0, z: n.z } : null, a.view);
  let A = a, B = b;
  const right = { x: front.z, z: -front.x };
  if ((B.x - A.x) * right.x + (B.z - A.z) * right.z < 0) [A, B] = [B, A];
  const bottom = Math.min(a.y, m.y, b.y);
  // Circle through A, M, B (plan).
  const ax = A.x, az = A.z, bx = m.x, bz = m.z, cx = B.x, cz = B.z;
  const d = 2 * (ax * (bz - cz) + bx * (cz - az) + cx * (az - bz));
  if (Math.abs(d) < 1e-6) {
    const fl = flatFromCorners({ ...A, y: bottom, normal: { x: front.x, y: 0, z: front.z } }, { ...B, y: bottom, normal: { x: front.x, y: 0, z: front.z } }, { gapM, defaultHeightM: 1 });
    return { widthM: fl.widthM, curveDeg: 0, origin: fl.origin, facingDeg: fl.facingDeg };
  }
  const ux = ((ax * ax + az * az) * (bz - cz) + (bx * bx + bz * bz) * (cz - az) + (cx * cx + cz * cz) * (az - bz)) / d;
  const uz = ((ax * ax + az * az) * (cx - bx) + (bx * bx + bz * bz) * (ax - cx) + (cx * cx + cz * cz) * (bx - ax)) / d;
  const R = Math.hypot(ax - ux, az - uz);
  // Convex when the centre lies behind the face (on the side away from the front).
  const convex = (ux - m.x) * front.x + (uz - m.z) * front.z < 0;
  const Rf = convex ? R + gapM : Math.max(0.1, R - gapM);
  // Angle swept from A to B through M.
  const ang = (p) => Math.atan2(p.z - uz, p.x - ux);
  let a0 = ang(A), a1 = ang(B), am = ang(m);
  const norm = (x) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let sweep = norm(a1 - a0);
  if (norm(am - a0) > sweep) sweep -= 2 * Math.PI;           // M is on the other way round
  const theta = Math.abs(sweep) / RAD;
  const curve = convex ? theta : -theta;
  const start = { x: ux + Math.cos(a0) * Rf, z: uz + Math.sin(a0) * Rf };
  // Tangent at the start, toward B along the arc.
  const dir = sweep > 0 ? 1 : -1, tx = -Math.sin(a0) * dir, tz = Math.cos(a0) * dir;
  const shape = { shape: "curved", id: "tmp", widthM: round(Rf * Math.abs(sweep)), curveDeg: round(curve, 100) };
  return { widthM: shape.widthM, curveDeg: shape.curveDeg, ...placeByStart(shape, { x: start.x, y: bottom, z: start.z }, azimuth(tx, tz)) };
}

/**
 * A column wrap from clicks on the column: two clicks (each with its surface normal) give the axis and the
 * radius; one click uses radiusM. The face is gapM out from the column. Returns { radiusM, origin, facingDeg }.
 */
export function cylinderFromClicks(points, { gapM = 0.1, radiusM = 2 } = {}) {
  const a = points[0]; if (!a) return null;
  const na = planNormal(a.normal, a.view);
  let center = null, R = radiusM;
  if (points[1]) {
    const b = points[1], nb = planNormal(b.normal, b.view);
    const c = meet({ x: a.x, z: a.z }, na, { x: b.x, z: b.z }, nb);
    if (c) {
      const ra = Math.hypot(a.x - c.x, a.z - c.z), rb = Math.hypot(b.x - c.x, b.z - c.z);
      if (ra > 0.05 && ra < 200 && Math.abs(ra - rb) < Math.max(0.5, ra * 0.5)) { center = c; R = (ra + rb) / 2; }
    }
  }
  if (!center) center = { x: a.x - na.x * R, z: a.z - na.z * R };
  const Rf = R + gapM, dir = { x: a.x - center.x, z: a.z - center.z }, l = Math.hypot(dir.x, dir.z) || 1;
  const bottom = Math.min(...points.map((p) => p.y));
  return {
    radiusM: round(Rf), facingDeg: round(azimuth(dir.x / l, dir.z / l), 100),
    origin: { x: round(center.x + (dir.x / l) * Rf), y: round(bottom), z: round(center.z + (dir.z / l) * Rf) },
    axis: { x: round(center.x), z: round(center.z) },
  };
}

/**
 * A free outline from points clicked on a facade: the plane of their mean normal, the outline in it.
 * Returns { outline, origin, facingDeg, tiltDeg }.
 */
export function polygonFromPoints(points, { gapM = 0.3 } = {}) {
  if (!points || points.length < 3) return null;
  const n = points.reduce((s, p) => ({ x: s.x + (p.normal?.x || 0), y: s.y + (p.normal?.y || 0), z: s.z + (p.normal?.z || 0) }), { x: 0, y: 0, z: 0 });
  const flat = flatFromCorners({ ...points[0], normal: n }, { ...points[0], normal: n }, { gapM: 0, defaultHeightM: 1 });
  const fr = screenFrame({ facingDeg: flat.facingDeg, tiltDeg: flat.tiltDeg, rollDeg: 0, origin: points[0] });
  const loc = points.map((p) => { const d = { x: p.x - points[0].x, y: p.y - points[0].y, z: p.z - points[0].z }; return { s: d.x * fr.S.x + d.y * fr.S.y + d.z * fr.S.z, t: d.x * fr.T.x + d.y * fr.T.y + d.z * fr.T.z }; });
  const ss = loc.map((p) => p.s), ts = loc.map((p) => p.t), cs = (Math.min(...ss) + Math.max(...ss)) / 2, ct = Math.min(...ts);
  const o = toWorld(fr, cs, ct, gapM);
  return { outline: loc.map((p) => ({ s: round(p.s - cs), t: round(p.t - ct) })), origin: { x: round(o.x), y: round(o.y), z: round(o.z) }, facingDeg: flat.facingDeg, tiltDeg: flat.tiltDeg };
}
