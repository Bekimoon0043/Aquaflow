/**
 * lightDesign.js — lighting design in real units (no three.js).
 *
 * A light here is what a lighting designer works with: luminous flux (lm), a beam (full
 * angle in degrees, optionally different across and along the fixture: wall washers and
 * linear grazers), a colour, a dimmer, a position and an aim. From that:
 *
 *   • peak intensity  I (cd)  = BEAM_SHARE · Φ / Ω(beam)          (estimate unless IES)
 *   • illuminance     E (lx)  = I · beam(θ) · cos(incidence) / d²   (inverse-square law)
 *
 * The same emitters feed the 3D view's surface shader (surfaceLighting.js), the lux meter
 * and the lux view, so a number read with the meter is the number the false colours show.
 *
 * Frames: emitters are in the WORLD frame (x, y up, z = plan y − centre). Aim follows
 * elevatedNozzles.aimDirection: aimDeg from vertical (0 up, 90 level, 180 straight down),
 * aimAzimuthDeg in plan degrees from +x toward +y (world +z).
 */

import { profileOf, profileFactor, validPhotometry } from "./photometry.js";

export const DEG = Math.PI / 180;

/** Share of the flux inside the beam (the rest is the soft edge and spill). */
export const BEAM_SHARE = 0.8;
/** LED lm/W when a fixture gives watts and no lumens. */
export const LM_PER_W = 60;
/** Below this the light is not worth carrying to a surface (lux). */
export const MIN_LUX = 0.5;
/** Longest reach of one light (m), so one stadium flood does not cover the whole site's grid. */
export const MAX_RANGE_M = 250;
/** A linear fixture is drawn as one emitter per this many metres. */
export const LINEAR_STEP_M = 0.5;
export const MAX_LINEAR_PARTS = 16;
/** Near-field floor of d² (m²): a surface touching the lens does not reach infinity. */
export const NEAR_D2 = 0.04;
/** Rec. 709 luminance weights (linear RGB). */
export const LUMA = [0.2126, 0.7152, 0.0722];

/**
 * What a user can put down, with real-world defaults. `type` is the catalogue fixture the
 * light becomes (BOM, DMX and the Programmer see an ordinary light); the numbers are a
 * starting point the user changes in the panel.
 *   beamDeg  full beam angle across the fixture (its "right" axis; along the bar for linear)
 *   beam2Deg full beam angle along the aim's vertical plane (null = round beam)
 *   aim      "target" (click what it lights), "up", "down", "out" (along the surface)
 */
export const LIGHT_KINDS = [
  { key: "uplight", label: "Uplight", hint: "in the ground: lights a tree, a column or a wall from below",
    type: "light_spotlight_rgbw_36w", watts: 36, lumens: 2400, beamDeg: 15, beam2Deg: null, aim: "up", lift: 0.05 },
  { key: "wallwasher", label: "Wall washer", hint: "even light spread across a facade",
    type: "light_wall_washer_rgbw_72w", watts: 72, lumens: 4800, beamDeg: 70, beam2Deg: 25, aim: "target", lift: 0.1 },
  { key: "flood", label: "Floodlight", hint: "wide, strong light for a building or a square",
    type: "light_flood_light_rgbw_144w", watts: 144, lumens: 12000, beamDeg: 60, beam2Deg: null, aim: "target", lift: 0.15 },
  { key: "spot", label: "Narrow spot", hint: "a tight beam for a statue, a sign or a detail",
    type: "light_spotlight_rgbw_72w", watts: 72, lumens: 4500, beamDeg: 8, beam2Deg: null, aim: "target", lift: 0.1 },
  { key: "linear", label: "Linear grazer", hint: "a bar at the foot or the top of a wall; grazes its texture",
    type: "light_linear_bar_rgbw_36w", watts: 36, lumens: 2200, beamDeg: 60, beam2Deg: 10, aim: "up", lift: 0.05, lengthM: 1 },
  { key: "wash", label: "Wash light", hint: "soft, even colour over a wide area",
    type: "light_wash_light_rgbw_100w", watts: 100, lumens: 6500, beamDeg: 45, beam2Deg: null, aim: "target", lift: 0.15 },
  { key: "moving", label: "Moving head", hint: "pan, tilt and zoom; can move with the show",
    type: "light_moving_head_350w", watts: 350, lumens: 14000, beamDeg: 8, beam2Deg: null, aim: "target", lift: 0.3, zoom: [4, 45] },
  { key: "pole", label: "Pole light", hint: "on a pole: lights a path or a square from above",
    type: "light_flood_light_rgbw_54w", watts: 54, lumens: 5400, beamDeg: 110, beam2Deg: null, aim: "down", lift: 4 },
  { key: "underwater", label: "Underwater light", hint: "in a pool or a basin, aimed at the water",
    type: "light_underwater_par_rgbw_36w", watts: 36, lumens: 1800, beamDeg: 30, beam2Deg: null, aim: "up", lift: 0 },
  { key: "projector", label: "Projector", hint: "projects a photo or a video on a building (projection mapping)",
    type: "light_video_projector_20k", watts: 1500, lumens: 20000, beamDeg: projectorBeamDeg(1.6), beam2Deg: projectorBeamDeg(1.6, 16 / 9, true),
    aim: "target", lift: 1.2, projector: true, throwRatio: 1.6, aspect: 16 / 9 },
];

/** Full beam angle of a projector lens: across the picture (throw ratio = distance / picture width), or up the picture. */
export function projectorBeamDeg(throwRatio, aspect = 16 / 9, vertical = false) {
  const tanA = 1 / (2 * Math.max(0.2, Number(throwRatio) || 1.6));
  const t = vertical ? tanA / Math.max(0.2, Number(aspect) || 16 / 9) : tanA;
  return Math.round(2 * Math.atan(t) / DEG * 10) / 10;
}

/** Solid angle (sr) of a rectangular picture of half tangents tanA × tanB (exact). */
export function rectSolidAngle(tanA, tanB) {
  return 4 * Math.asin(Math.sin(Math.atan(tanA)) * Math.sin(Math.atan(tanB)));
}

export const LIGHT_LIMITS = {
  lumens: [10, 300000], watts: [1, 5000], beamDeg: [2, 170], beam2Deg: [2, 170], softness: [0.02, 0.8],
  dimmer: [0, 1], aimDeg: [0, 180], aimAzimuthDeg: [-180, 180], height: [-20, 400], lift: [0, 60],
  lengthM: [0.1, 30], colorTempK: [1800, 10000], luxMax: [1, 100000], throwRatio: [0.3, 8], aspect: [0.5, 4],
};

export const LIGHT_DEFAULTS = { softness: 0.25, dimmer: 1, color: "#ffffff", colorTempK: 3000 };

/** Recommended maintained illuminance by place (EN 12464-2 / CIE 136 / IES RP-8, rounded). */
export const LUX_TARGETS = [
  { key: "path", label: "Park path", min: 5, max: 10 },
  { key: "plaza", label: "Plaza, square", min: 10, max: 30 },
  { key: "parking", label: "Car park", min: 10, max: 20 },
  { key: "facade_dark", label: "Facade, dark surroundings", min: 20, max: 50 },
  { key: "facade_city", label: "Facade, city centre", min: 50, max: 150 },
  { key: "monument", label: "Monument, sculpture", min: 100, max: 300 },
  { key: "fountain", label: "Fountain feature", min: 100, max: 300 },
  { key: "sport", label: "Sports, recreational", min: 75, max: 200 },
  { key: "stage", label: "Stage, event", min: 300, max: 1500 },
];

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clampTo = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
export const limit = (key, v) => clampTo(num(v, LIGHT_LIMITS[key][0]), LIGHT_LIMITS[key]);

export function lightKind(key) { return LIGHT_KINDS.find((k) => k.key === key) || null; }

/** The kind a fixture was made as (engineering.lightKind), else a guess from its catalogue type. */
export function kindOfFixture(f) {
  const e = f?.engineering || f?.props?.engineering || {};
  if (lightKind(e.lightKind)) return e.lightKind;
  const t = String(f?.type || f?.engineeringType || f?.props?.engineeringType || "").toLowerCase();
  if (t.includes("video_projector")) return "projector";
  if (t.includes("moving")) return "moving";
  if (t.includes("wall_washer")) return "wallwasher";
  if (t.includes("linear")) return "linear";
  if (t.includes("flood")) return "flood";
  if (t.includes("wash")) return "wash";
  if (t.includes("spot")) return "spot";
  if (t.includes("uw") || t.includes("underwater")) return "underwater";
  return "flood";
}

// ── colour ─────────────────────────────────────────────────────────────────
/** sRGB "#rrggbb" → linear [r, g, b] 0..1. */
export function hexToLinear(hex) {
  const s = String(hex || "#ffffff").replace("#", "");
  const full = s.length === 3 ? s.split("").map((c) => c + c).join("") : s.padEnd(6, "f").slice(0, 6);
  return [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
}

export function linearToHex([r, g, b]) {
  const enc = (c) => {
    const v = Math.max(0, Math.min(1, c));
    const s = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
    return Math.round(s * 255).toString(16).padStart(2, "0");
  };
  return `#${enc(r)}${enc(g)}${enc(b)}`;
}

/** White of a colour temperature (K) as "#rrggbb" (Tanner Helland's fit of the Planckian locus). */
export function cctToHex(kelvin) {
  const t = limit("colorTempK", kelvin) / 100;
  let r, g, b;
  if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; }
  else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); }
  if (t >= 66) b = 255; else if (t <= 19) b = 0; else b = 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const h = (v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

// ── photometry ─────────────────────────────────────────────────────────────
/** Solid angle (sr) of a beam: round of full angle a, or elliptical a × b. */
export function beamSolidAngle(beamDeg, beam2Deg = null) {
  const a = clampTo(num(beamDeg, 30), LIGHT_LIMITS.beamDeg) * DEG / 2;
  const b = beam2Deg ? clampTo(num(beam2Deg), LIGHT_LIMITS.beam2Deg) * DEG / 2 : a;
  // An elliptical cone is close to a round one of the geometric-mean half angle.
  const h = Math.min(Math.PI / 2 - 1e-3, Math.sqrt(a * b));
  return 2 * Math.PI * (1 - Math.cos(h));
}

/** Peak luminous intensity (cd) from flux and beam. */
export function peakCandela(lumens, beamDeg, beam2Deg = null) {
  return BEAM_SHARE * Math.max(0, num(lumens)) / beamSolidAngle(beamDeg, beam2Deg);
}

/** Flux of a fixture: engineering.lumens, else watts × LM_PER_W, else the watts in its type key. */
export function lumensOf(f) {
  const e = f?.engineering || {};
  if (num(e.lumens) > 0) return num(e.lumens);
  const w = num(e.wattage) || num(f?.electrical?.powerW) || num((String(f?.type || "").match(/(\d+)w\b/i) || [])[1]);
  return (w > 0 ? w : 18) * LM_PER_W;
}

/** Watts of a fixture (engineering.wattage, electrical.powerW or its type key). */
export function wattsOf(f) {
  const e = f?.engineering || {};
  return num(e.wattage) || num(f?.electrical?.powerW) || num((String(f?.type || "").match(/(\d+)w\b/i) || [])[1]) || 0;
}

// ── aim ────────────────────────────────────────────────────────────────────
/** Unit aim (world) of aimDeg from vertical toward plan azimuth (as elevatedNozzles.aimDirection). */
export function aimVector(aimDeg, azimuthDeg = 0) {
  const a = num(aimDeg) * DEG, p = num(azimuthDeg) * DEG;
  return [Math.sin(a) * Math.cos(p), Math.cos(a), Math.sin(a) * Math.sin(p)];
}

/** The aim from one world point to another: { aimDeg, aimAzimuthDeg } (rounded to 0.1°). */
export function aimBetween(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const d = Math.hypot(dx, dy, dz) || 1;
  const aimDeg = Math.acos(Math.max(-1, Math.min(1, dy / d))) / DEG;
  const az = Math.hypot(dx, dz) > 1e-6 ? Math.atan2(dz, dx) / DEG : 0;
  return { aimDeg: Math.round(aimDeg * 10) / 10, aimAzimuthDeg: Math.round(az * 10) / 10 };
}

/** The aim a kind starts with on a surface of this normal (world): up, down, or out of the surface. */
export function aimForKind(kind, normal) {
  const k = lightKind(kind) || LIGHT_KINDS[0];
  const n = normal && Math.hypot(normal.x, normal.y, normal.z) > 1e-6 ? normal : { x: 0, y: 1, z: 0 };
  const az = Math.hypot(n.x, n.z) > 0.05 ? Math.round(Math.atan2(n.z, n.x) / DEG * 10) / 10 : 0;
  if (k.aim === "down") return { aimDeg: 180, aimAzimuthDeg: 0 };
  if (k.aim === "up" || Math.abs(n.y) > 0.9) return { aimDeg: n.y < -0.5 ? 180 : 0, aimAzimuthDeg: az };
  // On a wall: out of it and a little up.
  return { aimDeg: 70, aimAzimuthDeg: az };
}

/** Horizontal axis across the beam (the bar's length for a linear fixture), turned by rollDeg about the aim. */
export function rightVector(aimDeg, azimuthDeg = 0, rollDeg = 0) {
  const p = num(azimuthDeg) * DEG;
  const r = [-Math.sin(p), 0, Math.cos(p)];
  if (!num(rollDeg)) return r;
  const d = aimVector(aimDeg, azimuthDeg), u = cross(d, r), c = Math.cos(num(rollDeg) * DEG), s = Math.sin(num(rollDeg) * DEG);
  return [r[0] * c + u[0] * s, r[1] * c + u[1] * s, r[2] * c + u[2] * s];
}

function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

// ── emitters ───────────────────────────────────────────────────────────────
/**
 * One light record (world frame) → emitters for the surface field. A light:
 *   { id, x, y, z, lumens, beamDeg, beam2Deg?, softness?, aimDeg, aimAzimuthDeg, rollDeg?,
 *     lengthM?, color: [r,g,b] linear (or "#hex"), level: 0..1 }
 * Emitter: { id, x, y, z, dir, right, tanA, tanB, soft, cd, rgb: cd × linear colour, range }.
 * A linear light becomes one emitter per LINEAR_STEP_M along its right axis.
 */
export function emittersOf(light) {
  const level = Math.max(0, num(light.level, 1));
  // A measured light (IES / LDT): its own distribution; lumens, when given, scale the file's flux.
  const prof = light.profile || (light.photometry ? profileOf(light.photometry) : null);
  const lm = Math.max(0, num(light.lumens) > 0 ? num(light.lumens) : (prof ? prof.lumens : 0)) * level;
  if (!(lm > 0)) return [];
  // A projector: its picture is a rectangle of tanA × tanB (lens throw ratio, aspect); its lumens (ANSI) all land in it.
  const pj = light.projector ? { tanA: 1 / (2 * limit("throwRatio", light.throwRatio ?? 1.6)) } : null;
  if (pj) pj.tanB = pj.tanA / limit("aspect", light.aspect ?? 16 / 9);
  const beamA = pj ? 2 * Math.atan(pj.tanA) / DEG : prof ? Math.min(170, Math.max(1, prof.beamC0)) : clampTo(num(light.beamDeg, 30), LIGHT_LIMITS.beamDeg);
  const beamB = pj ? 2 * Math.atan(pj.tanB) / DEG : prof ? Math.min(170, Math.max(1, prof.beamC90)) : light.beam2Deg ? clampTo(num(light.beam2Deg), LIGHT_LIMITS.beam2Deg) : beamA;
  const dir = Array.isArray(light.dir) ? normalize(light.dir) : aimVector(light.aimDeg, light.aimAzimuthDeg);
  const right = Array.isArray(light.right) ? normalize(light.right) : orthoRight(dir, rightVector(num(light.aimDeg), num(light.rightAzimuthDeg ?? light.aimAzimuthDeg), light.rollDeg));
  const rgbLin = whiteBalanced(Array.isArray(light.color) ? light.color : hexToLinear(light.color));
  const len = num(light.lengthM) > 0 ? clampTo(num(light.lengthM), LIGHT_LIMITS.lengthM) : 0;
  const parts = len > 0 ? Math.min(MAX_LINEAR_PARTS, Math.max(1, Math.ceil(len / LINEAR_STEP_M))) : 1;
  const cd = pj ? lm / rectSolidAngle(pj.tanA, pj.tanB) : prof ? prof.peakCd * (lm / prof.lumens) / parts : peakCandela(lm / parts, beamA, light.beam2Deg ? beamB : null);
  const peakLum = cd * (rgbLin[0] * LUMA[0] + rgbLin[1] * LUMA[1] + rgbLin[2] * LUMA[2]);
  const range = Math.min(MAX_RANGE_M, Math.max(1, Math.sqrt(Math.max(cd, peakLum) / MIN_LUX)));
  const soft = prof || pj ? 0 : clampTo(num(light.softness, LIGHT_DEFAULTS.softness), LIGHT_LIMITS.softness);
  const out = [];
  for (let i = 0; i < parts; i++) {
    const t = parts > 1 ? (i + 0.5) / parts - 0.5 : 0;
    out.push({
      id: light.id, x: num(light.x) + right[0] * t * len, y: num(light.y) + right[1] * t * len, z: num(light.z) + right[2] * t * len,
      dir, right, tanA: pj ? pj.tanA : Math.tan(Math.min(85, beamA / 2) * DEG), tanB: pj ? pj.tanB : Math.tan(Math.min(85, beamB / 2) * DEG), soft,
      cd, rgb: [cd * rgbLin[0], cd * rgbLin[1], cd * rgbLin[2]], range,
      ...(prof && !pj ? { profile: prof } : {}),
      ...(pj ? { projector: true, ...(light.mediaId ? { mediaId: String(light.mediaId) } : {}) } : {}),
    });
  }
  return out;
}

/** r made perpendicular to d (Gram-Schmidt), or any perpendicular when r runs along d. */
function orthoRight(d, r) {
  const k = r[0] * d[0] + r[1] * d[1] + r[2] * d[2];
  let o = [r[0] - k * d[0], r[1] - k * d[1], r[2] - k * d[2]];
  if (Math.hypot(o[0], o[1], o[2]) < 1e-4) o = Math.abs(d[1]) < 0.9 ? cross([0, 1, 0], d) : cross(d, [1, 0, 0]);
  return normalize(o);
}

/**
 * A fixture's lumens are rated at its white. A white of any temperature (and a pale tint) keeps that
 * flux: scaled to luminance 1. A saturated colour gives only its share of the RGB mix (pure blue
 * ≈ 7 %), as the LEDs do. Between the two (min/max channel 0.01 … 0.06, linear) it blends.
 */
export function whiteBalanced(rgb) {
  const mx = Math.max(rgb[0], rgb[1], rgb[2]);
  if (!(mx > 0)) return [0, 0, 0];
  const lum = rgb[0] * LUMA[0] + rgb[1] * LUMA[1] + rgb[2] * LUMA[2];
  const k = smooth(0.01, 0.06, Math.min(rgb[0], rgb[1], rgb[2]) / mx);
  const scale = 1 + (1 / Math.max(lum, 1e-4) - 1) * k;
  return [rgb[0] * scale, rgb[1] * scale, rgb[2] * scale];
}

function normalize(v) { const n = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / n, v[1] / n, v[2] / n]; }

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / ((b - a) || 1e-6))); return t * t * (3 - 2 * t); };

/** Relative intensity of an emitter toward unit direction ld (from the light): 1 inside, soft edge, 0 behind. */
export function beamFactor(e, ld) {
  const c = ld[0] * e.dir[0] + ld[1] * e.dir[1] + ld[2] * e.dir[2];
  const up = cross(e.right, e.dir);
  if (e.projector) {
    // a projector lights the rectangle of its picture (the picture's colours are the scene's business)
    if (c <= 1e-4) return 0;
    const tx = (ld[0] * e.right[0] + ld[1] * e.right[1] + ld[2] * e.right[2]) / c, ty = (ld[0] * up[0] + ld[1] * up[1] + ld[2] * up[2]) / c;
    return Math.abs(tx) < e.tanA && Math.abs(ty) < e.tanB ? 1 : 0;
  }
  if (e.lambert) return Math.max(c, 0); // Lambertian area patch (an LED screen's glow): cd·cos
  if (e.profile) {
    // measured: the file's intensity toward ld, in the fixture frame (right = C 0°, up = C 90°, dir = γ 0°)
    return profileFactor(e.profile, ld[0] * e.right[0] + ld[1] * e.right[1] + ld[2] * e.right[2], ld[0] * up[0] + ld[1] * up[1] + ld[2] * up[2], c);
  }
  if (c <= 1e-4) return 0;
  const tx = (ld[0] * e.right[0] + ld[1] * e.right[1] + ld[2] * e.right[2]) / c;
  const ty = (ld[0] * up[0] + ld[1] * up[1] + ld[2] * up[2]) / c;
  const r = Math.hypot(tx / e.tanA, ty / e.tanB);
  // r = 1 is the beam edge (half intensity); the edge is `soft` wide either side.
  return 1 - smooth(1 - e.soft, 1 + e.soft, r);
}

/**
 * Illuminance at world point p on a surface of unit normal n (null = facing the light):
 * { lux, rgb } with rgb the per-channel lux (rgb luminance-weighted = lux). Mirrors the shader.
 * visible(e, p, d), optional: share of emitter e's light that reaches p (shadows).
 */
export function illuminanceAt(emitters, p, n = null, visible = null) {
  const rgb = [0, 0, 0];
  for (const e of emitters) {
    const lx = e.x - p.x, ly = e.y - p.y, lz = e.z - p.z;
    const d2 = lx * lx + ly * ly + lz * lz, d = Math.sqrt(d2);
    if (d >= e.range || d < 1e-6) continue;
    const l = [lx / d, ly / d, lz / d];
    const ndl = n ? l[0] * n.x + l[1] * n.y + l[2] * n.z : 1;
    if (ndl <= 0) continue;
    // A Lambertian patch of area A is a disk near by: d² + A/π keeps E under π·L (exact on its axis).
    const near = e.lambert ? d2 + (Number(e.areaM2) || 0) / Math.PI : d2;
    let k = beamFactor(e, [-l[0], -l[1], -l[2]]) * ndl * rangeWindow(d, e.range) / Math.max(near, NEAR_D2);
    if (k <= 0) continue;
    // visible(e, p, d): share of the light that reaches p (0 in a shadow); null = nothing blocks light.
    if (visible) { k *= Math.max(0, Math.min(1, Number(visible(e, p, d)) || 0)); if (k <= 0) continue; }
    rgb[0] += e.rgb[0] * k; rgb[1] += e.rgb[1] * k; rgb[2] += e.rgb[2] * k;
  }
  return { lux: rgb[0] * LUMA[0] + rgb[1] * LUMA[1] + rgb[2] * LUMA[2], rgb };
}

/** Fades the last 20 % of an emitter's reach to zero so the cluster cut never shows. */
export function rangeWindow(d, range) { return 1 - smooth(0.8 * range, range, d); }

/** Statistics of illuminance over points (a grid on a surface): { min, avg, max, uniformity (min/avg) }. */
export function luxStats(values) {
  const v = values.filter((x) => Number.isFinite(x));
  if (!v.length) return { min: 0, avg: 0, max: 0, uniformity: 0 };
  const min = Math.min(...v), max = Math.max(...v), avg = v.reduce((s, x) => s + x, 0) / v.length;
  return { min, avg, max, uniformity: avg > 0 ? min / avg : 0 };
}

/** How a lux value sits against a target band: "low" | "ok" | "high". */
export function judgeLux(lux, target) {
  if (!target) return null;
  return lux < target.min ? "low" : lux > target.max * 3 ? "high" : "ok";
}

// ── false colour (lux view) ────────────────────────────────────────────────
/** Ramp stops (position on the log scale 0..1 → linear-ish display colour). Mirrors the shader. */
export const FALSE_COLOR_STOPS = [
  [0.0, [0.02, 0.02, 0.12]], [0.18, [0.05, 0.15, 0.85]], [0.36, [0.0, 0.75, 0.9]], [0.52, [0.1, 0.85, 0.2]],
  [0.68, [0.95, 0.9, 0.1]], [0.84, [1.0, 0.35, 0.05]], [1.0, [1.0, 1.0, 1.0]],
];

/** Position of a lux value on the view's log scale from minLux to maxLux. */
export function luxScale(lux, maxLux = 500, minLux = 1) {
  if (!(lux > minLux)) return 0;
  return Math.min(1, Math.log(lux / minLux) / Math.log(Math.max(minLux * 1.01, maxLux) / minLux));
}

export function falseColor(t) {
  const x = Math.min(1, Math.max(0, t));
  for (let i = 1; i < FALSE_COLOR_STOPS.length; i++) {
    const [p1, c1] = FALSE_COLOR_STOPS[i], [p0, c0] = FALSE_COLOR_STOPS[i - 1];
    if (x <= p1) { const k = (x - p0) / (p1 - p0); return c0.map((c, j) => c + (c1[j] - c) * k); }
  }
  return FALSE_COLOR_STOPS.at(-1)[1];
}

/** Legend for the lux view: [{ lux, hex }] at round values between minLux and maxLux. */
export function luxLegend(maxLux = 500, minLux = 1) {
  const steps = [1, 2, 5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000, 10000, 20000, 50000, 100000];
  const inRange = steps.filter((s) => s >= minLux && s <= maxLux);
  const pick = inRange.length > 8 ? inRange.filter((_, i) => i % Math.ceil(inRange.length / 8) === 0 || i === inRange.length - 1) : inRange;
  return pick.map((lux) => ({ lux, hex: linearToHex(falseColor(luxScale(lux, maxLux, minLux))) }));
}

// ── project totals ─────────────────────────────────────────────────────────
/** Count, watts and lumens of the lights among fixtures (isLight decides what a light is). */
export function lightTotals(fixtures = [], isLight = (f) => /^light_/i.test(String(f?.type || ""))) {
  let count = 0, watts = 0, lumens = 0;
  for (const f of fixtures) {
    if (!isLight(f)) continue;
    count++; watts += wattsOf(f); lumens += lumensOf(f);
  }
  return { count, watts: Math.round(watts), lumens: Math.round(lumens), lmPerW: watts > 0 ? Math.round(lumens / watts) : 0 };
}

/**
 * A light designed in real units: made with the Light tool (engineering.lightKind) or given a flux
 * (engineering.lumens). Only these light buildings, models and the ground, so older projects keep
 * their look until a light gets a light output.
 */
export function isDesignLight(f) {
  const e = f?.engineering || f?.props?.engineering || {};
  return !!(lightKind(e.lightKind) || num(e.lumens) > 0 || validPhotometry(e.photometry));
}

/**
 * The design numbers of a light fixture, with defaults from its kind:
 * { kind, design, photometry (IES / LDT, or null), lumens, watts, beamDeg, beam2Deg, softness, dimmer, colorTempK, lengthM, rollDeg }.
 * With a photometric file the lumens default to the file's flux (engineering.lumens scales it).
 */
export function lightSpecOf(f) {
  const e = f?.engineering || f?.props?.engineering || {};
  const k = lightKind(kindOfFixture(f)) || LIGHT_KINDS[0];
  const photometry = validPhotometry(e.photometry);
  const prof = photometry ? profileOf(photometry) : null;
  return {
    kind: k.key,
    design: isDesignLight(f),
    photometry: prof ? photometry : null,
    // A projector's type name carries no wattage ("_20k" is lumens): with no lumens set it is the kind's own.
    lumens: num(e.lumens) > 0 ? num(e.lumens) : prof ? Math.round(prof.lumens) : k.projector ? k.lumens : lumensOf({ ...f, engineering: e }),
    watts: num(e.wattage) || k.watts,
    beamDeg: k.projector ? projectorBeamDeg(e.throwRatio ?? k.throwRatio) : prof ? Math.round(prof.beamC0 * 10) / 10 : num(e.beamAngleDeg) > 0 ? num(e.beamAngleDeg) : k.beamDeg,
    beam2Deg: k.projector ? projectorBeamDeg(e.throwRatio ?? k.throwRatio, e.aspect ?? k.aspect, true) : prof ? (Math.abs(prof.beamC0 - prof.beamC90) > 0.5 ? Math.round(prof.beamC90 * 10) / 10 : null) : num(e.beamHeightDeg) > 0 ? num(e.beamHeightDeg) : k.beam2Deg,
    softness: num(e.beamSoftness, LIGHT_DEFAULTS.softness),
    dimmer: e.dimmer == null ? 1 : clampTo(num(e.dimmer), LIGHT_LIMITS.dimmer),
    colorTempK: num(e.colorTempK) || null,
    lengthM: num(e.lengthM) > 0 ? num(e.lengthM) : (k.lengthM || 0),
    rollDeg: num(e.rollDeg),
    ...(k.projector ? {
      projector: true, throwRatio: limit("throwRatio", e.throwRatio ?? k.throwRatio), aspect: limit("aspect", e.aspect ?? k.aspect),
      mediaId: e.projection?.mediaId || null,
    } : {}),
  };
}
