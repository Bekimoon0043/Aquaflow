// How water looks in AquaFlow Render: the user settings of falls, rivers, pools and of the picture
// (the sky and the water's colour). One place for their names, ranges, defaults and presets, read by
// the Studio's panels (WaterFlowPanel, BasinListPanel, RenderLookSection) and by AquaFlow Render
// (render/src/waterFeatures.js, engine.js, main.js).
//
// Every setting is optional. Left out (or set back to its default in the Studio) a feature looks
// exactly as before these settings existed, so old projects do not change.
//
//   fall (and the steps of a river: the same keys on the river feature)
//     columns    0..1   rock gaps: how much of the lip is dry rock between columns of water.
//                       Absent = automatic (separate streams 0.8, a lip wider than 5 m 0.4, else 0).
//     glassyLip  0..2   length of the smooth, glassy tongue where the water leaves the edge (× the usual)
//     veils      0..2   the two veils of loose strands in front of and behind the fall (strength and spread, × the usual)
//     footFoam   0..2   white, stirred water where the fall lands (× the usual)
//     footMist   0..2   spray cloud and splashes at the foot (× the usual)
//   river
//     whiteWater 0..2   all of the river's white water (× the usual)
//     stoneFoam  0..2   the collar of froth round stones and the bow wave in front of them
//     wakes      0..2   the white wake and standing waves behind stones
//   basin (engineering.basins[i])
//     clearWater true | false   the bed seen through the water. Absent = automatic: clear when no fountain jet stands in it.
//   picture: render.renderStudio.look (Studio) / renderStudio.look (scripts): AquaFlow Render's look keys
//     sky, sunEl, sunAz, clouds, haze, waterColour, clarity, caustics, wet (see RENDER_LOOK_FIELDS)

const finite = (v) => v !== null && v !== "" && v !== undefined && Number.isFinite(Number(v));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Settings of a fall (and of a river's steps): [key, label, hint, [min, max], step]. */
export const FALL_LOOK_FIELDS = [
  ["columns", "Rock gaps", "How much of the lip is dry rock between columns of water", [0, 1], 0.05],
  ["glassyLip", "Glassy lip", "How far the water stays smooth and clear after the edge before it breaks white", [0, 2], 0.05],
  ["veils", "Spray veils", "Loose strands of water in front of and behind the fall", [0, 2], 0.05],
  ["footFoam", "Foam at the foot", "White, stirred water where the fall lands", [0, 2], 0.05],
  ["footMist", "Mist at the foot", "The spray cloud and splashes where the fall lands", [0, 2], 0.05],
];
/** Settings of a river. */
export const RIVER_LOOK_FIELDS = [
  ["whiteWater", "White water", "All the river's foam: rapids, below steps, round stones", [0, 2], 0.05],
  ["stoneFoam", "Foam round stones", "The collar of froth hugging each stone and the wave heaped in front of it", [0, 2], 0.05],
  ["wakes", "Wakes behind stones", "White streaks and standing waves the current leaves behind stones", [0, 2], 0.05],
];
export const FALL_LOOK_KEYS = FALL_LOOK_FIELDS.map((f) => f[0]);
export const RIVER_LOOK_KEYS = RIVER_LOOK_FIELDS.map((f) => f[0]);
const LIMITS = Object.fromEntries([...FALL_LOOK_FIELDS, ...RIVER_LOOK_FIELDS].map(([k, , , r]) => [k, r]));
/** The value each setting has when it is left out (columns: null = automatic). */
export const LOOK_DEFAULTS = { columns: null, glassyLip: 1, veils: 1, footFoam: 1, footMist: 1, whiteWater: 1, stoneFoam: 1, wakes: 1 };

/** Ready-made looks of a fall: the fall settings they set (absent keys go back to their defaults). */
export const FALL_PRESETS = [
  { key: "silky", label: "Silky long exposure", hint: "A smooth, glassy curtain: long clear tongue, few strands, soft foot", set: { columns: 0, glassyLip: 1.8, veils: 0.4, footFoam: 0.7, footMist: 0.6 } },
  { key: "natural", label: "Natural", hint: "AquaFlow's own look (every setting at its default)", set: {} },
  { key: "rocky", label: "Broken rocky curtain", hint: "Columns of white water between dry rock, lots of spray", set: { columns: 0.7, glassyLip: 0.5, veils: 1.4, footFoam: 1.4, footMist: 1.5 } },
  { key: "veil", label: "Thin veil", hint: "A light veil of separate strands over the rock, little foam below", set: { columns: 0.5, glassyLip: 0.6, veils: 1.7, footFoam: 0.5, footMist: 0.8 } },
];
/** Ready-made looks of a river: speed (m/s) and the river settings. */
export const RIVER_PRESETS = [
  { key: "calm", label: "Calm", hint: "Slow, smooth water with a little foam at the stones", set: { speed: 0.25, whiteWater: 0.4, stoneFoam: 0.6, wakes: 0.3 } },
  { key: "flowing", label: "Flowing", hint: "A lively stream (AquaFlow's own foam)", set: { speed: 0.8 } },
  { key: "rapids", label: "Rapids", hint: "Fast water breaking white round every stone", set: { speed: 1.6, whiteWater: 1.4, stoneFoam: 1.4, wakes: 1.5 } },
  { key: "whitewater", label: "White-water", hint: "A torrent: foam almost everywhere", set: { speed: 2.4, whiteWater: 2, stoneFoam: 1.8, wakes: 2 } },
];

/**
 * `out` with the look settings `keys` of `src` in range; a setting that is absent, not a number or
 * (columns) "auto" is taken out. Returns out.
 */
export function withLookKeys(out, src, keys) {
  for (const k of keys) {
    const v = src?.[k];
    if (finite(v)) out[k] = clamp(Number(v), ...LIMITS[k]); else delete out[k];
  }
  return out;
}
/** The value of a look setting of a feature (its default when left out). */
export const lookValue = (f, k) => (finite(f?.[k]) ? Number(f[k]) : LOOK_DEFAULTS[k]);
/** The patch a preset makes: its settings, and every other key of `keys` back to its default (undefined = left out). */
export function presetPatch(preset, keys) {
  const p = {}; for (const k of keys) p[k] = undefined;
  return Object.assign(p, preset.set);
}
/** The preset a feature matches (every key of `keys` and the preset's other keys, such as a river's speed), or null. */
export function presetOf(f, presets, keys) {
  const same = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) < 1e-6);
  return presets.find((p) => keys.every((k) => same(lookValue(f, k), k in p.set ? p.set[k] : LOOK_DEFAULTS[k]))
    && Object.keys(p.set).filter((k) => !keys.includes(k)).every((k) => finite(f?.[k]) && same(Number(f[k]), p.set[k])))?.key || null;
}

/**
 * The colour of clear water (AquaFlow Render look.waterColour): absorption per metre (red, green, blue: the colour taken
 * out of the light down to the bed and back) and the colour the water itself scatters toward the eye.
 * "clear" is the Render's own default (LOOK.absorb / LOOK.scatter).
 */
export const WATER_COLOURS = {
  clear: { label: "Clear mountain", absorb: [0.42, 0.13, 0.10], scatter: [0.018, 0.036, 0.032] },
  green: { label: "Green river", absorb: [0.55, 0.19, 0.42], scatter: [0.020, 0.042, 0.016] },
  glacial: { label: "Turquoise glacial", absorb: [0.48, 0.11, 0.09], scatter: [0.026, 0.092, 0.098] },
  peat: { label: "Brown peat", absorb: [1.0, 1.5, 2.9], scatter: [0.016, 0.010, 0.004] },
};
export const SKY_OPTIONS = [["night", "Night"], ["overcast", "Overcast"], ["sunny", "Sunny"], ["golden", "Golden hour"]];
/** The Render's sky presets' sun and clouds (render/src/engine/engine.js SKIES), for the Studio's sliders. */
export const SKY_DEFAULTS = {
  overcast: { sunAz: 160, sunEl: 40, clouds: 1, haze: 0.35 },
  sunny: { sunAz: 125, sunEl: 48, clouds: 0.35, haze: 0.15 },
  golden: { sunAz: 250, sunEl: 9, clouds: 0.3, haze: 0.25 },
};

/**
 * The look of the picture the Studio saves for AquaFlow Render (render.renderStudio.look):
 * [key, label, hint, kind, range | options, step, default, day-only].
 */
export const RENDER_LOOK_FIELDS = [
  ["sky", "Sky", "Night, or daylight with sun and clouds", "select", SKY_OPTIONS, null, "night", false],
  ["sunEl", "Sun height", "Degrees above the horizon: low sun = long shadows, warm light", "range", [1, 90], 1, null, true],
  ["sunAz", "Sun direction", "Where the sun stands: 0 north, 90 east, 180 south, 270 west", "range", [0, 360], 5, null, true],
  ["clouds", "Clouds", "0 clear sky, 0.65 broken clouds, 1 a closed grey deck", "range", [0, 1], 0.05, null, true],
  ["haze", "Haze", "Hazy air that softens and brightens what is far away", "range", [0, 1], 0.05, null, true],
  ["jetLook", "Jets", "Natural: drops and spray. Real water: a full jet that tears into spray at the top and rains back down, lit by its lamps. Clean: a bright cord that opens into a fine plume and ends at its highest point, without loose drops, mist or falling water (also in the Studio look)", "select", [["natural", "Natural (drops and spray)"], ["real", "Real water (falls back as rain)"], ["smooth", "Clean water (ends at the top)"]], null, "natural", false],
  ["jetWidth", "Jet thickness", "How thick the real or clean jets are drawn", "range", [0.5, 6], 0.05, 1, false],
  ["mist", "Spray mist", "Fine spray hanging round the jets: 0 is clear air", "range", [0, 2.5], 0.05, 1, false],
  ["waterColour", "Water colour", "The colour of natural water (rivers, natural pools) over its bed", "select", Object.entries(WATER_COLOURS).map(([k, v]) => [k, v.label]), null, "clear", false],
  ["clarity", "Water clarity", "How far you see into the water: below 1 murkier, above 1 clearer", "range", [0.2, 3], 0.05, 1, false],
  ["caustics", "Caustics", "The net of sunlight the waves focus on the bed (sun only)", "range", [0, 2], 0.05, 1, false],
  ["wet", "Wet ground", "Ground after rain: glossy, with puddles", "range", [0, 1], 0.05, 0, false],
];

/**
 * The look with one setting changed: value null / undefined / "" ("As the project") takes the key out, so a look left at
 * its defaults is empty. Choosing another sky drops the sun and clouds set for the old one.
 */
export function setRenderLook(look, key, value) {
  const next = { ...(look || {}) }, field = RENDER_LOOK_FIELDS.find((f) => f[0] === key);
  if (!field) return next;
  const [, , , kind, range] = field;
  if (value === null || value === undefined || value === "") delete next[key];
  else if (kind === "select") next[key] = String(value);
  else if (finite(value)) next[key] = clamp(Number(value), range[0], range[1]); else delete next[key];
  if (key === "sky" && (look?.sky || "night") !== (next.sky || "night")) for (const k of ["sunEl", "sunAz", "clouds", "haze"]) delete next[k];
  return next;
}
/** The value a look control shows: the saved one, the sky preset's for the day settings, else the default ("" for a select). */
export function renderLookValue(look, key) {
  const field = RENDER_LOOK_FIELDS.find((f) => f[0] === key); if (!field) return null;
  const v = look?.[key]; if (v !== undefined && v !== null) return v;
  if (field[3] === "select") return "";
  if (field[7]) return SKY_DEFAULTS[look?.sky]?.[key] ?? null;
  return field[6];
}

/**
 * Absorption and scatter of the water for a look (AquaFlow Render): the colour preset (look.waterColour) where the look
 * still holds the default colour, then the absorption divided by look.clarity. `base` holds the defaults (LOOK). Pure.
 */
export function waterOptics(look, base = { absorb: WATER_COLOURS.clear.absorb, scatter: WATER_COLOURS.clear.scatter }) {
  const P = WATER_COLOURS[look?.waterColour], same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  let absorb = look?.absorb || base.absorb, scatter = look?.scatter || base.scatter;
  if (P && same(absorb, base.absorb)) absorb = P.absorb;
  if (P && same(scatter, base.scatter)) scatter = P.scatter;
  const k = finite(look?.clarity) && Number(look.clarity) > 0 ? Number(look.clarity) : 1;
  return { absorb: k === 1 ? absorb : absorb.map((x) => x / k), scatter };
}
