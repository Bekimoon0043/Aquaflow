// Fountains of Bellagio · Tiësto (2014 medley: Footprints / Rocky / Red Lights), rebuilt on the real layout.
//   vite-node --root . scripts/build-bellagio-tiesto.mjs <template.aquapkg (with the song)> <out.aquapkg> [practice.aquapkg]
// practice.aquapkg: the same fountain, groups, song and section markers with no patterns at all.
//
// Layout, read from the official Bellagio film of this show (YouTube iNQpcDuE6e4, drone shots 0:15–0:33,
// top-down at 2:42) and the front-view film (DS_Z432yaiE): one long curved line of nozzles across the lake,
// a big double ring and two small rings, one on each side of it (film 0:06, 0:55, 4:17, 4:45), tangent to the front of the line, white light only, fog.
// Equipment counts are Bellagio's published ones (Wikipedia, Fountains of Bellagio): 208 oarsmen,
// 798 mini-shooters, 192 super-shooters, 16 extreme-shooters = 1,214 nozzles; reach 100 / 240 / 460 ft.
// Oarsmen are modelled as 1D swing nozzles (one axis): along the line they swing along the line, on the
// rings they swing radially (inward = dome, outward = crown).
// Lamps, read from the film's close shot (1:33–1:36) and 0:24, 0:56: every oarsman, and every tall jet in the
// ring centres, stands in the middle of a SQUARE OF FOUR lamps, its side about 0.22 of the nozzle spacing; the
// shooter rows have single lamps. The four lamps of a cluster work together: a low amber glow that never goes
// out while the group plays, up to full power with their nozzle's own power (see "lighting" below).
// Timing: the song (identical to the film's soundtrack, lag 0.0 s) is 128.02 BPM, first beat 0.239 s;
// section times and hits come from its energy curve and from what the film shows at the same moment.
import fs from "node:fs";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { compileStudio, inventory, newRecipe, readStudio } from "/src/show/showModel.js";
import { getDefaultEngineering } from "/src/data/fixtureLibrary.js";

const [srcPath, out, practiceOut] = process.argv.slice(2);
if (!srcPath || !out) { console.error("usage: vite-node --root . scripts/build-bellagio-tiesto.mjs <template.aquapkg> <out.aquapkg>"); process.exit(1); }

const zip = readZip(fs.readFileSync(srcPath));
const proj = JSON.parse(zipText(zip.get("project.aqua")));
const END = Math.round(Number(proj.show?.duration || 293.15) * 100) / 100;
const BPM = 128.02, BEAT0 = 0.239, BAR = 4 * 60 / BPM;
const bar = (n) => Math.round((BEAT0 + n * BAR) * 100) / 100;

// ─── site ───────────────────────────────────────────────────────────────────
const r2 = (v) => Math.round(v * 100) / 100;
const deg = (rad) => r2((rad * 180) / Math.PI);
// The lake (plan metres; +y = the Strip / audience, −y = the hotel).
const LAKE = [[-170, -30], [-165, 10], [-150, 32], [-110, 42], [-60, 48], [0, 52], [60, 48], [110, 40], [150, 28], [168, 5], [170, -30],
  [150, -60], [90, -78], [40, -70], [0, -82], [-50, -74], [-110, -80], [-155, -62]].map(([x, y]) => ({ x, y }));
// The main line: a 300 m curve, the ends bending back toward the hotel.
const lineY = (x) => -12 - 26 * (x / 148) ** 2;
const LINE = [];
for (let x = -148; x <= 148.0001; x += 0.25) LINE.push({ x, y: lineY(x) });
const cum = [0];
for (let i = 1; i < LINE.length; i++) cum.push(cum[i - 1] + Math.hypot(LINE[i].x - LINE[i - 1].x, LINE[i].y - LINE[i - 1].y));
const LINE_LEN = cum.at(-1);
/** Point, tangent angle and normal at arc length s along the line. */
const along = (s) => {
  let i = cum.findIndex((c) => c >= s); if (i <= 0) i = 1;
  const a = LINE[i - 1], b = LINE[i], u = (s - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]);
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, ang, nx: -Math.sin(ang), ny: Math.cos(ang) };
};
const RING = { cx: 0, cy: lineY(0) + 24, R: 24, Rin: 15 };            // tangent to the line's front
const SMALLS = [["N", -96, "north"], ["S", 96, "south"]].map(([key, cx, side]) => ({ key, side, cx, cy: lineY(cx) + 11, R: 11 }));

const fixtures = [];
const add = (id, type, label, x, y, eng = {}, extra = {}) => {
  fixtures.push({ id, type, label, x: r2(x), y: r2(y), z: 0, rotation: 0, visible: true, owner: "model",
    engineering: { ...getDefaultEngineering(type), ...eng }, ...extra });
  return id;
};
const pad = (n) => String(n).padStart(3, "0");
const OAR = "motion_nozzle_1d_tilt_motor", MINI = "nozzle_comet_jet_dn25", SUPER = "nozzle_comet_jet_dn80", LIGHT = "light_uw_rgb_54w", FOG = "effect_fog_machine";
const oarEng = { jetHeightM: 22, flowLpm: 420, pressureBar: 2.7, angleRangeDeg: 120, tiltRangeDeg: 120, speedDegSec: 90, axisCount: 1,
  fallingWater: "hide",                // the top of a swinging jet melts into mist, no solid arc comes back down (film 1:22)
  equipmentModel: "Oarsman (1D swing jet)" };
const miniEng = { jetHeightM: 30, flowLpm: 520, pressureBar: 3.6, equipmentModel: "Mini-shooter (100 ft)" };
const superEng = { jetHeightM: 73, flowLpm: 2600, pressureBar: 8.5, equipmentModel: "Super-shooter (240 ft)" };
const xtEng = { jetHeightM: 140, flowLpm: 5200, pressureBar: 16, equipmentModel: "Extreme-shooter (460 ft)" };
const WARM = "#ffca82";             // Bellagio's white light reads warm gold on the official film
const AMBER = "#ffb866";            // the same lamps turned down: a dimmed lamp goes amber (film 2:08)
const lampsAt = new Map();          // nozzle id → its lamps (four round an oarsman / extreme-shooter, else one)
/** Four lamps in a square of `side` m round a nozzle, turned with the line or ring (ang, radians). */
const cluster = (key, prefix, label, nozzleId, x, y, ang, side, groupId) => lampsAt.set(nozzleId, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v], k) => {
  const du = (u * side) / 2, dv = (v * side) / 2;
  const id = add(`${prefix}-${k + 1}`, LIGHT, `${label} · lamp ${k + 1} of 4`, x + du * Math.cos(ang) - dv * Math.sin(ang), y + du * Math.sin(ang) + dv * Math.cos(ang),
    { pairedNozzleId: nozzleId, beamAngleDeg: 40 }, { color: WARM, groupId });
  put(key, id);
  return id;
}));
const SIDE = 0.22;                  // side of the lamp square / nozzle spacing, measured on the film
const ids = {};
const put = (k, id) => (ids[k] ||= []).push(id);

// Line: 128 oarsmen (swing along the line), 444 mini-shooters a metre in front, 120 super-shooters a metre behind
// (the published totals, less what the second small ring takes).
for (let i = 0; i < 128; i++) {
  const p = along(((i + 0.5) / 128) * LINE_LEN);
  put("lineOar", add(`oar-L-${pad(i + 1)}`, OAR, `Oarsman · line ${i + 1}`, p.x, p.y, oarEng, { rotation: deg(p.ang), groupId: "line_oarsmen" }));
  cluster("lineLight", `light-L-${pad(i + 1)}`, `Lamps · line ${i + 1}`, `oar-L-${pad(i + 1)}`, p.x, p.y, p.ang, (SIDE * LINE_LEN) / 128, "line_lights");
}
for (let i = 0; i < 444; i++) {
  const p = along(((i + 0.5) / 444) * LINE_LEN);
  put("lineMini", add(`mini-L-${pad(i + 1)}`, MINI, `Mini-shooter · line ${i + 1}`, p.x + p.nx * 1, p.y + p.ny * 1, miniEng, { groupId: "line_mini" }));
}
for (let i = 0; i < 120; i++) {
  const p = along(((i + 0.5) / 120) * LINE_LEN);
  put("lineSuper", add(`super-L-${pad(i + 1)}`, SUPER, `Super-shooter · line ${i + 1}`, p.x - p.nx * 1, p.y - p.ny * 1, superEng, { groupId: "line_super" }));
}
// Line ends: 3 extreme-shooters each.
[[0, "N"], [LINE_LEN, "S"]].forEach(([s, end]) => {
  const p = along(Math.min(LINE_LEN - 0.01, Math.max(0.01, s)));
  for (let k = 0; k < 3; k++) put("xtEnds", add(`xt-${end}-${k + 1}`, SUPER, `Extreme-shooter · ${end === "N" ? "north" : "south"} end ${k + 1}`,
    p.x - p.nx * (2 + k * 1.6), p.y - p.ny * (2 + k * 1.6), xtEng, { groupId: "extreme" }));
});
// Rings. Oarsmen swing radially: rotation = their angle round the ring (positive swing = outward).
const ring = (prefix, c, R, n, type, eng, key, label, extra = {}) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI - Math.PI / 2;
    put(key, add(`${prefix}-${pad(i + 1)}`, type, `${label} ${i + 1}`, c.cx + R * Math.cos(a), c.cy + R * Math.sin(a), eng,
      { rotation: deg(a), ...extra }));
  }
};
ring("oar-R", RING, RING.R, 48, OAR, oarEng, "ringOar", "Oarsman · big ring", { groupId: "ring_oarsmen" });
const ringLamps = (key, prefix, label, nozzles, c, R, groupId, side = (SIDE * 2 * Math.PI * R) / nozzles.length) => nozzles.forEach((id, i) => {
  const a = (i / nozzles.length) * 2 * Math.PI - Math.PI / 2;
  cluster(key, `${prefix}-${pad(i + 1)}`, `${label} ${i + 1}`, id, c.cx + R * Math.cos(a), c.cy + R * Math.sin(a), a, side, groupId);
});
ringLamps("ringLight", "light-R", "Lamps · big ring", ids.ringOar, RING, RING.R, "ring_lights");
ring("mini-R", RING, RING.R + 1, 96, MINI, miniEng, "ringMini", "Mini-shooter · big ring", { groupId: "ring_mini" });
ring("super-R", RING, RING.R - 1.5, 32, SUPER, superEng, "ringSuper", "Super-shooter · big ring", { groupId: "ring_super" });
ring("mini-I", RING, RING.Rin, 130, MINI, miniEng, "innerMini", "Mini-shooter · inner ring", { groupId: "inner_mini" });
ring("super-I", RING, RING.Rin - 1.5, 8, SUPER, superEng, "innerSuper", "Super-shooter · inner ring", { groupId: "inner_super" });
ring("xt-R", RING, 3, 6, SUPER, xtEng, "xtRing", "Extreme-shooter · big ring centre", { groupId: "extreme" });
for (const c of SMALLS) {
  const k = c.key, of = (list) => (ids[list] || []).filter((id) => id.includes(`-S${k}-`)), name = `${c.side} small ring`;
  ring(`oar-S${k}`, c, c.R, 16, OAR, oarEng, "smallOar", `Oarsman · ${name}`, { groupId: "small_oarsmen" });
  ringLamps("smallLight", `light-S${k}`, `Lamps · ${name}`, of("smallOar"), c, c.R, "small_lights", 0.6);
  ring(`mini-S${k}`, c, c.R + 1, 64, MINI, miniEng, "smallMini", `Mini-shooter · ${name}`, { groupId: "small_mini" });
  ring(`super-S${k}`, c, c.R - 1.5, 16, SUPER, superEng, "smallSuper", `Super-shooter · ${name}`, { groupId: "small_super" });
  ring(`xt-S${k}`, c, 2, 2, SUPER, xtEng, "xtSmall", `Extreme-shooter · ${name} centre`, { groupId: "extreme" });
}
// Fog: Bellagio's fog system along the line and round the big ring.
// No fog: the user does not want it for this show (Bellagio's fog system is left out).
ids.fogLine = []; ids.fogRing = [];
// The tall jets stand in a cluster of four as well (film 0:56); the shooter rows have one lamp per
// nozzle (film 0:58, 1:36), paired with its jet so the light rides up the stream.
for (const f of fixtures.filter((x) => x.groupId === "extreme")) cluster("xtLight", `light-${f.id}`, `Lamps · ${f.label}`, f.id, f.x, f.y, 0, 0.6, "extreme_lights");
for (const f of fixtures.filter((x) => (x.type === MINI || x.type === SUPER) && x.groupId !== "extreme")) {
  const id = add(`light-${f.id}`, LIGHT, `Light · ${f.label}`, f.x + 0.35, f.y, { pairedNozzleId: f.id, beamAngleDeg: 30 },
    { color: WARM, groupId: `${f.groupId}_lights` });
  lampsAt.set(f.id, [id]);
}

const count = (k) => ids[k]?.length || 0;
const census = {
  oarsmen: count("lineOar") + count("ringOar") + count("smallOar"),
  mini: count("lineMini") + count("ringMini") + count("innerMini") + count("smallMini"),
  super: count("lineSuper") + count("ringSuper") + count("innerSuper") + count("smallSuper"),
  extreme: count("xtEnds") + count("xtRing") + count("xtSmall"),
};
census.nozzles = census.oarsmen + census.mini + census.super + census.extreme;
census.lamps = fixtures.filter((f) => f.type === LIGHT).length;
if (census.lamps !== 4 * (208 + 16) + 990) throw new Error(`lamps ${census.lamps}`);
if (census.oarsmen !== 208 || census.mini !== 798 || census.super !== 192 || census.extreme !== 16) throw new Error(`census ${JSON.stringify(census)}`);

// ─── groups ─────────────────────────────────────────────────────────────────
const G = [];
const group = (id, name, members, color = WARM) => { G.push({ id, name, memberFixtureIds: members, orderMode: "engineering", color, muted: false, solo: false }); return id; };
const halves = (list) => [list.filter((_, i) => i % 2 === 0), list.filter((_, i) => i % 2 === 1)];
const [superA, superB] = halves(ids.lineSuper);
group("lineOar", "Line · oarsmen (water)", ids.lineOar);
group("lineOarSwing", "Line · oarsmen (swing)", ids.lineOar);
const [oarOdd, oarEven] = halves(ids.lineOar);
const xOf = new Map(fixtures.map((f) => [f.id, f.x]));
group("lineOarOdd", "Line · oarsmen odd (swing)", oarOdd);
group("lineOarEven", "Line · oarsmen even (swing)", oarEven);
["A", "B", "C"].forEach((k, t) => group(`lineThird${k}`, `Line · oarsmen ${["north", "middle", "south"][t]} third (swing)`,
  ids.lineOar.filter((_, i) => Math.floor((i * 3) / 128) === t)));
// Bouquets of eight: an upright centre jet, three jets on each side, an upright jet between two bouquets.
const bouquetSide = (from, to) => ids.lineOar.filter((_, i) => i % 8 >= from && i % 8 <= to);
group("lineBouquetL", "Line · bouquets, left sides (swing)", bouquetSide(1, 3));
group("lineBouquetR", "Line · bouquets, right sides (swing)", bouquetSide(5, 7));
group("lineBouquetC", "Line · bouquets, upright centres (swing)", ids.lineOar.filter((_, i) => i % 4 === 0));
const centreMini = ids.lineMini.filter((id) => Math.abs(xOf.get(id)) < 40);
group("lineCentreMini", "Line · centre mini-shooters (singer)", centreMini);
group("lineCentreLight", "Line · centre lights (singer)", ids.lineLight.filter((id) => Math.abs(xOf.get(id)) < 40));
group("lineOarLeft", "Line · oarsmen north half (swing)", ids.lineOar.filter((id) => xOf.get(id) < 0));
group("lineOarRight", "Line · oarsmen south half (swing)", ids.lineOar.filter((id) => xOf.get(id) >= 0));
group("lineMini", "Line · mini-shooters", ids.lineMini);
group("lineSuper", "Line · super-shooters", ids.lineSuper);
group("lineSuperA", "Line · super-shooters A (odd)", superA);
group("lineSuperB", "Line · super-shooters B (even)", superB);
group("ringOar", "Big ring · oarsmen (water)", ids.ringOar);
group("ringOarSwing", "Big ring · oarsmen (swing)", ids.ringOar);
group("ringOarOdd", "Big ring · oarsmen odd (swing)", halves(ids.ringOar)[0]);
group("ringOarEven", "Big ring · oarsmen even (swing)", halves(ids.ringOar)[1]);
group("ringMini", "Big ring · outer mini-shooters", ids.ringMini);
group("innerMini", "Big ring · inner mini-shooters", ids.innerMini);
group("ringSuper", "Big ring · super-shooters", [...ids.ringSuper, ...ids.innerSuper]);
group("smallOar", "Small ring · oarsmen (water)", ids.smallOar);
group("smallOarSwing", "Small ring · oarsmen (swing)", ids.smallOar);
group("smallMini", "Small ring · mini-shooters", ids.smallMini);
group("smallSuper", "Small ring · super-shooters", ids.smallSuper);
group("xtRing", "Extreme · big ring centre", ids.xtRing);
group("xtSmall", "Extreme · small ring centre", ids.xtSmall);
group("xtEnds", "Extreme · line ends", ids.xtEnds);
group("xtAll", "Extreme · all 16", [...ids.xtRing, ...ids.xtSmall, ...ids.xtEnds]);
group("allMini", "All mini-shooters", [...ids.lineMini, ...ids.ringMini, ...ids.innerMini, ...ids.smallMini]);
group("allSuper", "All super-shooters", [...ids.lineSuper, ...ids.ringSuper, ...ids.innerSuper, ...ids.smallSuper]);
group("allOar", "All oarsmen (water)", [...ids.lineOar, ...ids.ringOar, ...ids.smallOar]);
group("lineLight", "Line · oarsman lights", ids.lineLight);
group("ringLight", "Big ring · oarsman lights", ids.ringLight);
group("smallLight", "Small ring · oarsman lights", ids.smallLight);
// The two small rings one by one ("Small ring" names above hold both).
const SMALL_GROUPS = ["smallOar", "smallOarSwing", "smallMini", "smallSuper", "xtSmall", "smallLight"];
for (const { key, side } of SMALLS) for (const id of SMALL_GROUPS) {
  const g = G.find((q) => q.id === id);
  group(`${id}${key}`, `${g.name} · ${side}`, g.memberFixtureIds.filter((f) => f.includes(`-S${key}-`)));
}
for (const id of SMALL_GROUPS) { const g = G.find((q) => q.id === id); g.name = g.name.replace(/small ring/i, "Small rings, both"); }
// Every water group has the matching group of lamps under it.
const LAMP_GROUP = { lineOar: "lineLight", ringOar: "ringLight", smallOar: "smallLight", smallOarN: "smallLightN", smallOarS: "smallLightS" };
for (const g of [...G]) {
  if (LAMP_GROUP[g.id] || /Swing[NS]?$|Bouquet[LRC]$|Third[ABC]$|Odd$|Even$|Left$|Right$/.test(g.id)) continue;
  if (!g.memberFixtureIds.every((id) => lampsAt.has(id))) continue;
  const lamps = g.memberFixtureIds.flatMap((id) => lampsAt.get(id));
  LAMP_GROUP[g.id] = group(`${g.id}Light`, `${g.name.replace(/ \(.*\)$/, "")} · lights`, lamps);
}
group("allLight", "All lights", fixtures.filter((f) => f.type === LIGHT).map((f) => f.id));


// ─── pattern helpers (all editable in Show Programming) ────────────────────
const base = (groupId, name, start, duration, extra) => ({ ...newRecipe(groupId, start), name, start: r2(start), duration: r2(duration), cycles: 1, spread: 1,
  intensity: 100, order: "engineering", color: G.find((g) => g.id === groupId)?.color || "#cbd5e1", ...extra });
const hold = (g, name, s, d, level) => base(g, name, s, d, { effect: "static", intensity: level });
const field = (g, name, s, d, f, order = "engineering") => base(g, name, s, d, { effect: "field", order, field: { ease: 0.6, ...f } });
const ramp = (g, name, s, d, from, to) => base(g, name, s, d, { effect: "field", field: { kind: "custom", shape: "drawn", path: "together", motion: "repeat",
  period: d * 2, spread: 0, points: [{ time: 0, value: 0 }, { time: 0.5, value: 1 }, { time: 1, value: 1 }], low: from, high: to, ease: 0 } });
const travel = (dir, crests, period, low, high) => ({ kind: "travelling", crests, period, direction: dir, low, high });
const swell = (period, low, high) => ({ kind: "swell", period, lag: 0, low, high });
const stadium = (period, low, high, dir = 1) => ({ kind: "stadium", period, width: 0.06, direction: dir, low, high });
const converge = (period, low, high) => ({ kind: "sweep", period, width: 0.14, origin: "tip", low, high });
const crossing = (period, low, high) => ({ kind: "crossing", period, crests: 2, width: 0.1, low, high });
const finale = (period, low, high) => ({ kind: "finale", period, crests: 3, accel: 0.004, direction: 1, low, high });
/** The water draws itself along the group over `sweep` s, then holds (each jet rises in `rise` s). */
const drawOn = (g, name, s, d, sweep, high, rise = 1.2) => {
  const P = d * 2 + 2;
  return base(g, name, s, d, { effect: "field", field: { kind: "custom", shape: "drawn", path: "around", motion: "repeat", period: P, crests: sweep / P, direction: 1,
    points: [{ time: 0, value: 0 }, { time: rise / P, value: 1 }, { time: 0.56, value: 1 }, { time: 0.6, value: 0 }, { time: 1, value: 0 }], low: 0, high, ease: 0 } });
};
/**
 * Shooter shot: each jet fires once (fast rise, short top, fall), chased across the group over `sweep` s.
 * An air shooter cannot refire until its receiver refills, so one shot per jet per pattern.
 */
const shot = (g, name, s, sweep, high, top = 0.6) => {
  const d = sweep + 3.2, P = d * 2 + 2;
  return base(g, name, s, d, { effect: "field", field: { kind: "custom", shape: "drawn", path: "around", motion: "repeat", period: P, crests: sweep / P, direction: 1,
    points: [{ time: 0, value: 0 }, { time: 0.35 / P, value: 1 }, { time: (0.35 + top) / P, value: 1 }, { time: (0.35 + top + 2.2) / P, value: 0 }, { time: 1, value: 0 }], low: 0, high, ease: 0 } });
};
/**
 * Power surge (film 1:33–1:36): a burst of power runs along the oarsmen, about 11 nozzles a second. Each one swells
 * from low to full in 0.4 s and sinks back in 0.8 s, water and lamps together, so its four lamps flare as it passes.
 */
const surge = (g, name, s, d, low, high, crests = 3, period = 3.75) => base(g, name, s, d, { effect: "field", field: { kind: "custom", shape: "drawn", path: "around", motion: "repeat",
  period, crests, direction: 1, points: [{ time: 0, value: 0 }, { time: 0.4 / period, value: 1 }, { time: 0.5 / period, value: 1 }, { time: 0.8 / period, value: 0.4 }, { time: 1.3 / period, value: 0 }, { time: 1, value: 0 }], low, high, ease: 0 } });
const fall = (g, name, s, d, from) => ramp(g, name, s, d, from, 0);
// Oarsman swing (motion_angle): 0..100 → −45°..+45°. Sweeps are keyed curves; spread phases them along the group.
const A = (degrees) => r2((degrees + 45) / 0.9);
// Timed on the film (1:22, 1:29, 3:18): the nozzle slows at each end and turns softly, so the water bends in an S.
// The water keeps the angle it left with, so a swing at constant speed would draw a sharp corner at every turn.
const SWING_PTS = 24;
const TWO_BARS = 3.75;              // one swing there and back
const swing = (g, name, s, d, cycles, amp, spread = 0, centre = 0) => base(g, name, s, d, { effect: "curve", attribute: "motion_angle", cycles, spread, intensity: 100, ease: 0,
  envelope: Array.from({ length: SWING_PTS + 1 }, (_, i) => ({ time: Math.round((i / SWING_PTS) * 1e4) / 1e4, value: Math.round(A(centre + amp * Math.sin((2 * Math.PI * i) / SWING_PTS)) * 100) / 1e4 })) });
/** Turn softly from upright to an angle in `turn` s, hold it, and turn back upright at the end, so the next pattern can take over. */
const lean = (g, name, s, d, degrees, turn = 1.4) => {
  const ease = Array.from({ length: 9 }, (_, i) => [((i / 8) * turn) / d, Math.round(A(degrees * (0.5 - 0.5 * Math.cos((Math.PI * i) / 8))) * 100) / 1e4]);
  return base(g, name, s, d, { effect: "curve", attribute: "motion_angle", spread: 0, intensity: 100, ease: 0,
    envelope: [...ease, ...ease.map(([t, v]) => [1 - t, v]).reverse()].map(([t, value]) => ({ time: Math.round(t * 1e5) / 1e5, value })) });
};
/**
 * 1D oarsman dances along the line (one swing axis each, along the line), as on the film:
 *   bouquets  eight jets round an upright one: both sides lean in to a tent, cross and bow outward (1:22, 2:30)
 *   flow      a lean that travels along the line, each jet a little after its neighbour (1:29, 1:38, 3:20)
 *   cross     neighbours swing in mirror image: they cross and bow apart, pair by pair (4:21)
 *   fan       the two halves of the line lean together and open again (4:10)
 *   rowing    the whole line leans together, back and forth, like oars (3:40)
 */
const bouquets = (name, s, cycles, amp) => [swing("lineBouquetL", `${name} (left sides)`, s, cycles * TWO_BARS, cycles, amp), swing("lineBouquetR", `${name} (right sides)`, s, cycles * TWO_BARS, cycles, -amp),
  base("lineBouquetC", `${name} (upright centres)`, s, cycles * TWO_BARS, { effect: "static", attribute: "motion_angle", intensity: 50 })];
// The wave is about 45 jets long on the film, so each third of the line carries one. A jet starts upright when the wave
// reaches it and ends upright: `cycles` swings each, the last jet one swing after the first.
const flow = (name, s, d, cycles, amp, order = "engineering") => ["A", "B", "C"].map((k, t) => {
  const whole = cycles + 1, n = cycles * SWING_PTS;
  return base(`lineThird${k}`, `${name} (${["north", "middle", "south"][t]} third)`, s, d, { effect: "curve", attribute: "motion_angle", cycles: 1, spread: r2(1 / whole), order, intensity: 100, ease: 0,
    envelope: [...Array.from({ length: n + 1 }, (_, i) => ({ time: Math.round((i / SWING_PTS / whole) * 1e5) / 1e5, value: Math.round(A(amp * Math.sin((2 * Math.PI * i) / SWING_PTS)) * 100) / 1e4 })), { time: 1, value: 0.5 }] });
});
const cross = (name, s, d, cycles, amp, spread = 0) => [swing("lineOarOdd", `${name} (odd)`, s, d, cycles, amp, spread), swing("lineOarEven", `${name} (even)`, s, d, cycles, -amp, spread)];
const fan = (name, s, d, cycles, amp) => [swing("lineOarLeft", `${name} (north half)`, s, d, cycles, amp), swing("lineOarRight", `${name} (south half)`, s, d, cycles, -amp)];
const rowing = (name, s, d, cycles, amp, spread = 0) => [swing("lineOarSwing", name, s, d, cycles, amp, spread)];
const LAMP = 85;

const R = [];
const sec = (...list) => R.push(...list);

// 0 – 6.2  · the lake waits; the rings glow
sec(hold("ringLight", "Ring glows in the dark", 0, 6.2, 18), hold("smallLight", "Small ring glows", 0, 6.2, 12));
// 6.2 hit · two columns: every tall shooter of the two small rings at once (film 0:06)
sec(shot("smallSuper", "Opening hit · both small rings", 6.24, 0.2, 95, 1.2),
  hold("ringLight", "Columns lit", 6.2, 6.8, 70), hold("smallLight", "Columns lit", 6.2, 6.8, 60));
// 13 – 24 · the big ring draws itself clockwise, inner ring rises; second column on the 12.96 hit
sec(drawOn("ringMini", "Ring draws clockwise", 12.96, 11, 4.5, 38), shot("xtRing", "Second column", 12.96, 0.2, 75, 1),
  drawOn("innerMini", "Inner ring rises", 16.97, 7, 3, 30), drawOn("ringLight", "Ring lights draw on", 12.96, 11, 4.5, LAMP));
// 24 – 37 · dome: ring oarsmen lean in (film 0:22–0:25); the line draws from the north end to the ring and on
sec(lean("ringOarSwing", "Dome: ring oarsmen lean in", 24.36, 12.8, -26), drawOn("ringOar", "Dome rises", 24.36, 12.8, 2.5, 72),
  drawOn("lineOar", "Line draws north → south", 27.2, 9.9, 7, 45), drawOn("lineLight", "Line lights draw on", 27.2, 9.9, 7, LAMP),
  ramp("innerMini", "Inner ring settles", 24, 2, 30, 18), hold("innerMini", "Inner ring low", 26, 11, 18));
// 37 – 60 · build: X-crossing on the ring, rotating crown, small ring and shooters wake (44.7, 56.7 hits)
sec(swing("ringOarOdd", "Ring oarsmen sway in turn (odd)", 37.1, 7.5, 2, 20), swing("ringOarEven", "Ring oarsmen sway in turn (even)", 37.1, 7.5, 2, -20), field("ringOar", "Ring swells", 37.1, 7.5, swell(3.75, 40, 70)),
  field("ringMini", "Crown rotates clockwise", 44.6, 12, travel(1, 4, 3.75, 15, 70)), swing("ringOarSwing", "Ring oarsmen roll", 44.6, 12, 3, 20, 0),
  field("ringOar", "Ring oarsmen roll", 44.6, 12, travel(1, 2, 3.75, 35, 75)),
  field("lineOar", "Oarsmen full for the cross", 37.1, 19.5, swell(7.5, 65, 85)), ...cross("Cross · X lattice along the line", 37.1, 19.5, 5, 22),
  drawOn("smallMini", "Small ring draws on", 44.71, 12, 3, 45), drawOn("smallOar", "Small ring oarsmen", 44.71, 12, 3, 60),
  lean("smallOarSwing", "Small ring crown", 44.71, 12, 25), hold("smallLight", "Small ring lit", 44.71, 27.3, LAMP),
  shot("smallSuper", "Small ring shooters", 56.72, 1.2, 80), shot("ringSuper", "Big ring shooters", 56.72, 1.5, 70),
  hold("ringLight", "Ring lit", 24, 48, LAMP), hold("lineLight", "Line lit", 37.1, 35, LAMP * 0.8));
// 60 – 72 · the line becomes a curtain (film 1:00–1:12)
sec(drawOn("lineMini", "Curtain rises along the line", 59.9, 12, 3.5, 70), field("lineOar", "Oarsmen inside the curtain", 59.9, 12, swell(3.75, 55, 75)),
  swing("lineOarSwing", "Oarsmen comb the curtain", 59.9, 11.25, 3, 14), field("ringMini", "Ring holds high", 59.9, 12, swell(3.75, 45, 70)));
// 72 – 76 · IMPACT: every super-shooter and the ring extremes, fog rolls in (film 1:12)
sec(shot("allSuper", "Impact · all super-shooters", 71.9, 1.4, 92), shot("xtRing", "Impact · ring extremes", 72.05, 0.2, 100, 1.5),
  shot("xtEnds", "Impact · end extremes", 72.2, 0.4, 95, 1.2), fall("lineMini", "Curtain drops for the shot", 71.9, 1.5, 70),
  hold("fogAll", "Fog rolls in", 72, 12, 70), hold("allLight", "Impact light", 71.9, 4, 100));
// 76 – 120 · Footprints groove: oarsmen sweep in waves, curtains chase (hits 75.9, 80.5, 110, 114.1)
// (three blocks of two bars-of-surge each: a longer field block is sampled too coarsely for the 0.4 s swell)
sec(...[0, 7.5, 15].map((o) => surge("lineOar", "Power surges run along the line", 75.85 + o, 7.5, 30, 85)),
  ...bouquets("Bouquets · tents cross and bow open", 75.85, 3, 20),
  ...flow("Leaning wave travels south", 87.1, 11.25, 2, 20),

  field("lineMini", "Curtain chase", 95.9, 14, stadium(3.75, 12, 72)), field("lineOar", "Oarsmen high for the scissors", 98.35, 21.6, swell(3.75, 60, 85)),
  ...flow("Leaning wave travels north", 98.35, 11.25, 2, 20, "right-to-left"),
  ...cross("Pairs cross and bow apart", 109.6, 10.3, 3, 20),
  // The film shows the line alone until 1:34, then the ring; from 1:44 its oarsmen dance without the shooters.
  field("ringMini", "Ring ripples", 94.6, 9.4, travel(-1, 2, 7.5, 18, 55)), lean("ringOarSwing", "Ring dome (oarsmen lean in)", 94.6, 25.3, -26),
  field("ringOar", "Ring dome breathes", 94.6, 15.25, swell(7.5, 40, 70)),
  hold("fogRing", "Fog round the ring", 109.9, 10, 80), shot("ringSuper", "Ring shooters in the fog", 110, 1.5, 80),
  shot("smallSuper", "Small ring answers", 114.06, 1, 80), hold("allLight", "Groove light", 75.9, 44, LAMP));
// 120 – 134 · DROP: everything on the beat; shooters fire in alternating halves (receivers refill)
sec(field("lineMini", "Drop · line pumps on the beat", 119.9, 14, travel(1, 8, 1.875, 25, 85)),
  field("lineOar", "Drop · oarsmen full", 119.9, 14, swell(0.94, 60, 90)), ...cross("Drop · pairs cross", 119.9, 15, 4, 22),
  shot("lineSuperA", "Drop shot · odd shooters", 121.77, 0.8, 90), shot("lineSuperB", "Drop shot · even shooters", 125.5, 0.8, 90),
  shot("lineSuperA", "Drop shot · odd shooters", 129.25, 0.8, 90), shot("xtEnds", "Drop · end extremes", 127.4, 0.4, 100, 1),
  field("ringMini", "Drop · ring spins", 119.9, 14, travel(1, 6, 1.875, 25, 85)), field("innerMini", "Drop · inner ring counter-spins", 119.9, 14, travel(-1, 6, 1.875, 20, 80)),
  swing("ringOarSwing", "Drop · ring breathes in and out", 119.9, 14, 4, 20), field("ringOar", "Drop · ring oarsmen", 119.9, 14, swell(1.875, 55, 85)),
  field("smallMini", "Drop · small ring", 119.9, 14, swell(0.94, 30, 80)), hold("allLight", "Drop light", 119.9, 14, 100));
// 134 – 150 · breakdown: fog over the lake, the ring alone, slow columns in the haze
sec(hold("fogAll", "Breakdown fog", 133.9, 16, 90), fall("lineMini", "Line falls", 133.9, 2, 60), fall("lineOar", "Line oarsmen fall", 133.9, 3, 70),
  field("ringOar", "Ring low in the fog", 133.9, 16, swell(7.5, 18, 40)), lean("ringOarSwing", "Ring dome in the fog", 133.9, 15.6, -28, 2),
  drawOn("innerMini", "Inner ring columns in the haze", 137.6, 12.4, 6, 55), ramp("allLight", "Light dims to the ring", 133.9, 2, 100, 30),
  hold("ringLight", "Ring glows in the fog", 135.9, 14, 70));
// 150 – 180 · walls and tall shooters (film 2:24–3:00); hits 149.5, 157.4
sec(drawOn("lineMini", "The wall rises", 149.5, 22.5, 2, 80), field("lineOar", "Leaning arcs on the wall", 150.5, 21.5, travel(1, 2, 7.5, 50, 80)),
  ...bouquets("Wall · bouquets", 150.5, 2, 20), ...flow("Wall · leaning wave", 158, 7.5, 1, 22), ...bouquets("Wall · bouquets again", 165.5, 2, 20), shot("lineSuper", "Shooters race the line", 157.4, 5, 85),
  field("ringMini", "Ring wall", 149.5, 22.5, swell(3.75, 50, 80)), field("ringOar", "Ring crown high", 149.5, 22.5, swell(3.75, 60, 85)),
  lean("ringOarSwing", "Crown out", 149.5, 30.4, 22, 2), hold("allLight", "Wall light", 149.5, 30.5, LAMP),
  shot("lineSuperA", "Tall shooters behind the wall", 172, 3, 90), shot("lineSuperB", "Tall shooters behind the wall", 176, 3, 90),
  hold("lineMini", "Wall holds", 172, 7.9, 80), fall("lineMini", "Wall falls", 179.9, 2.5, 80));
// 180 – 196 · quiet bass section: fog, dome, a slow swell on the line (film top-down shots)
sec(hold("fogAll", "Fog bank", 179.9, 15.7, 85), lean("ringOarSwing", "Deep dome", 179.9, 15.7, -28), field("ringOar", "Dome breathes with the bass", 179.9, 15.7, swell(3.75, 35, 65)),
  field("lineOar", "Line ripples slowly", 182, 13.6, travel(1, 1.5, 7.5, 15, 40)), ...flow("Slow rocking", 182, 13.6, 2, 16),
  drawOn("innerMini", "Inner ring rises in the fog", 187.5, 8, 4, 45), hold("allLight", "Low light", 179.9, 15.7, 45));
// 195.6 BIG HIT · then build and drop (hits 204.1, 209.7, 216.2 flash, 222.8, 227.2)
sec(shot("allSuper", "Big hit · all super-shooters", 195.63, 1.6, 95), shot("xtAll", "Big hit · all extremes", 195.75, 0.8, 100, 1.3),
  hold("allLight", "Big hit light", 195.6, 2, 100),
  field("lineOar", "Arcs across the line", 197.8, 18.4, travel(1, 3, 3.75, 40, 85)), ...flow("Long arcs lean along the line", 197.8, 18.75, 4, 28),
  field("lineMini", "Line pulses", 197.8, 18.4, travel(-1, 4, 1.875, 20, 70)),
  shot("lineSuperA", "Chase · odd shooters", 204.09, 2.5, 85), shot("lineSuperB", "Chase · even shooters", 209.69, 2.5, 85),
  hold("fogAll", "Fog before the flash", 207, 9, 80), field("ringMini", "Ring builds", 197.8, 18.4, finale(3.75, 25, 80)),
  hold("allLight", "Build light", 197.6, 18.6, LAMP), hold("allLight", "FLASH", 216.24, 0.35, 100),
  shot("xtAll", "Flash · extremes", 216.24, 0.3, 100, 0.8), ramp("allLight", "After the flash", 216.6, 1, 100, LAMP),
  field("allMini", "Converge & split", 216.6, 10.7, converge(5.6, 15, 80)),
  ...rowing("Rowing · the whole line leans together", 216.6, 11.25, 3, 28), field("lineOar", "Oarsmen high", 216.6, 10.7, swell(1.875, 60, 90)),
  shot("ringSuper", "Ring shooters", 222.78, 1.5, 90), shot("smallSuper", "Small ring shooters", 227.24, 1, 90));
// 227 – 250 · the double ring (film 3:51–4:06), then the dip with fog
sec(field("ringMini", "Outer ring spins", 227.2, 10, travel(1, 3, 3.75, 30, 85)), field("innerMini", "Inner ring spins the other way", 227.2, 10, travel(-1, 3, 3.75, 30, 85)),
  lean("ringOarSwing", "Tall crown", 227.2, 9.9, 18), field("ringOar", "Tall crown", 227.2, 10, swell(3.75, 65, 92)),
  field("lineMini", "Line under the rings", 227.2, 10, swell(3.75, 15, 45)), fall("lineOar", "Line oarsmen rest", 227.2, 3, 80),
  hold("fogRing", "Fog in the ring", 237.1, 13, 85), ramp("ringMini", "Ring settles", 237.1, 3, 85, 30), field("ringOar", "Ring low", 237.1, 13, swell(7.5, 20, 45)),
  lean("ringOarSwing", "Ring dome", 237.1, 13, -26, 2), hold("allLight", "Rings lit", 227.2, 22.9, LAMP));
// 250 – 270 · Red Lights: the line rises again, rings with shooters, a finale build
sec(drawOn("lineOar", "Line returns", 250, 20.4, 5, 80), ...fan("Fan · the halves lean together and open", 250, 7.5, 2, 26), ...cross("Pairs bow apart and cross", 257.5, 13.12, 4, 20),
  field("lineMini", "Finale build", 255.6, 14.8, finale(3.75, 15, 75)), shot("ringSuper", "Rings with shooters", 255.6, 1.5, 80),
  shot("smallSuper", "Small ring shooters", 258, 1, 80), field("smallMini", "Small ring", 255.6, 14.8, swell(3.75, 30, 70)),
  hold("allLight", "Red Lights", 250, 20.4, LAMP));
// 270.5 FINALE · everything, shooters in waves, peak 286, last shot 289.2, then the lake goes still
sec(shot("allSuper", "Finale · super-shooter wave", 270.49, 4, 95), shot("xtAll", "Finale · extremes", 270.6, 1.2, 100, 1.5),
  field("lineMini", "Finale · full line", 270.4, 18.7, travel(1, 6, 1.875, 45, 92)), field("lineOar", "Finale · oarsmen", 270.4, 18.7, swell(0.94, 70, 95)),
  ...cross("Finale · crossing sweeps", 270.62, 18.75, 5, 22),
  field("ringMini", "Finale · ring", 270.4, 18.7, travel(1, 6, 1.875, 45, 92)), field("innerMini", "Finale · inner ring", 270.4, 18.7, travel(-1, 6, 1.875, 40, 90)),
  lean("ringOarSwing", "Finale crown", 270.4, 18.7, 22), field("ringOar", "Finale crown", 270.4, 18.7, swell(0.94, 70, 95)),
  field("smallMini", "Finale · small ring", 270.4, 18.7, swell(0.94, 50, 90)), field("smallOar", "Finale · small oarsmen", 270.4, 18.7, swell(0.94, 60, 90)),
  shot("lineSuperB", "Peak · even shooters", 280.2, 1.5, 95), shot("lineSuperA", "Peak · odd shooters", 285.8, 1, 100),
  shot("smallSuper", "Both small rings shoot", bar(151), 0.4, 100, 1.2),
  shot("xtAll", "Last shot", 289.18, 0.6, 100, 1.4), hold("fogAll", "Finale fog", 280, 9, 75), hold("allLight", "Finale light", 270.4, 18.8, 100),
  fall("lineMini", "Line falls", 289.1, 2.5, 92), fall("lineOar", "Oarsmen fall", 289.1, 2.5, 95), fall("ringMini", "Ring falls", 289.1, 2.5, 92),
  fall("innerMini", "Inner ring falls", 289.1, 2.5, 90), fall("ringOar", "Ring oarsmen fall", 289.1, 2.5, 95), fall("smallMini", "Small ring falls", 289.1, 2.5, 90),
  fall("smallOar", "Small oarsmen fall", 289.1, 2.5, 90), ramp("allLight", "Lights fade", 289.2, 3.5, 100, 0));
// ─── the water sings: one pattern per sung phrase, a pulse on every sung word ──
// Phrases and word onsets: scripts/data/bellagio-tiesto-vocals.json (estimated from the song's
// centre channel, 250–3500 Hz voiced frames). The film starts its ring and crown on the vocal
// entries (12.7 s, 24.4 s), so the singer groups follow the words.
const VOCALS = JSON.parse(fs.readFileSync("scripts/data/bellagio-tiesto-vocals.json", "utf8")).phrases;
const singerFor = (t) => t < 60 ? { water: "innerMini", light: "ringLight", high: 62, glow: 22 }
  : t < 160 ? { water: t < 100 ? "smallMini" : "lineCentreMini", light: t < 100 ? "smallLight" : "lineCentreLight", high: 70, glow: 25 }
    : { water: "lineCentreMini", light: "lineCentreLight", high: 78, glow: 28 };
/** A drawn level curve over one phrase: each word spikes, settles to a glow, the phrase end falls. */
const sungCurve = (phrase, P) => {
  const pts = [{ time: 0, value: 0 }];
  for (const w of phrase.words) {
    const u = (w - phrase.start) / P;
    const prev = pts.at(-1);
    if (u - 0.0005 > prev.time) pts.push({ time: u - 0.0005, value: Math.max(0.36, Math.min(prev.value, 0.36)) });
    pts.push({ time: u + 0.08 / P, value: 1 }, { time: u + 0.32 / P, value: 0.38 });
  }
  const end = (phrase.end - phrase.start) / P;
  pts.push({ time: Math.max(pts.at(-1).time + 0.001, end), value: 0.36 }, { time: end + 0.6 / P, value: 0 }, { time: 1, value: 0 });
  // Round, then keep strictly increasing times inside the pattern (the compiler requires it).
  const out = [];
  for (const p of pts) {
    const time = Math.min(1, Math.round(p.time * 10000) / 10000);
    if (!out.length || time > out.at(-1).time) out.push({ time, value: r2(Math.max(0, Math.min(1, p.value))) });
  }
  return out;
};
VOCALS.forEach((phrase, i) => {
  // Keyed curves sampled 20×/s (a field pattern this long would be sampled only every 0.25 s and
  // blur the words); a small spread ripples each word out from the group's centre.
  const d = phrase.end - phrase.start + 0.8, who = singerFor(phrase.start);
  const envelope = sungCurve(phrase, d);
  const sing = (g, high, label) => base(g, `${label} ${i + 1} · ${phrase.words.length} words`, phrase.start, d,
    { effect: "curve", envelope, intensity: high, sampleRate: 20, spread: 0.03, order: "center-out", ease: 0 });
  R.push(sing(who.water, who.high, "Sung line"));
});

// ─── lighting ────────────────────────────────────────────────────────────────
// Bellagio is lit from under the water: a lamp below each jet, white light only (warm gold on
// camera). As on the real lake a lamp burns only while its own jet runs (plus the seconds its
// water is still in the air), so the light draws every water pattern; shooters blast at full;
// the house level follows the song (dimmed for the breakdown and the bass section). In some
// passages the light itself dances over the water (chases, beat flicker, breathing, strobes,
// spinning rings) and in a few the lamps play alone on a still lake. On the biggest hits every
// lamp punches to full and settles back (the film's 3:36 flash).
// The two small rings mirror each other: every small-ring pattern becomes one per ring, played at the same moment.
for (let i = R.length - 1; i >= 0; i--) if (R[i] && SMALL_GROUPS.includes(R[i].groupId)) {
  const r = R[i];
  R.splice(i, 1, ...SMALLS.map(({ key, side }) => ({ ...r, id: newRecipe(r.groupId, r.start).id, groupId: `${r.groupId}${key}`, name: `${r.name} (${side})` })));
}
for (let i = R.length - 1; i >= 0; i--) if (R[i] && /Light$/.test(R[i].groupId)) R.splice(i, 1);
const items = inventory(fixtures);
const STEP = 0.1, NS = Math.ceil(END / STEP) + 1;
const waterRecipes = R.filter((r) => r && r.groupId && r.duration > 0 && !/^fog/.test(r.groupId));
const waterClips = compileStudio({ ...readStudio({}), groups: G, recipes: waterRecipes, tempo: [{ time: 0, bpm: BPM }] }, items).clips;
const nozzleOf = new Map(fixtures.filter((f) => f.type !== LIGHT).map((f) => [f.id, f]));
const levelAt = (c, t) => {
  if (!c.keys) return Number(c.value) || 0;
  const k = c.keys;
  if (t <= k[0]) return k[1];
  for (let i = 2; i < k.length; i += 2) if (t <= k[i]) return k[i - 1] + ((k[i + 1] - k[i - 1]) * (t - k[i - 2])) / Math.max(1e-6, k[i] - k[i - 2]);
  return k[k.length - 1];
};
const waterLevel = new Map();
for (const c of waterClips) {
  if (!nozzleOf.has(c.fixtureId) || /motion_(angle|pan|tilt|roll|position)|solenoid|enable/.test(c.type)) continue;
  const arr = waterLevel.get(c.fixtureId) || waterLevel.set(c.fixtureId, new Float32Array(NS)).get(c.fixtureId);
  for (let i = Math.max(0, Math.floor(c.startTime / STEP)); i < NS && i * STEP <= c.startTime + c.duration; i++) {
    const v = levelAt(c, i * STEP - c.startTime) / 100;
    if (v > arr[i]) arr[i] = v;
  }
}
const HOUSE = [[0, 133.9, 90], [133.9, 149.5, 50], [149.5, 179.9, 95], [179.9, 195.63, 55], [195.63, 300, 100]];
const houseAt = (t) => HOUSE.find(([s, e]) => t >= s && t < e)?.[2] ?? 90;
// Light-play windows: the lamps of these groups follow a light pattern instead of their water.
const lampsOf = (list) => list.flatMap((id) => lampsAt.get(id));
group("lineLightOdd", "Line · oarsman lights odd", lampsOf(oarOdd));
group("lineLightEven", "Line · oarsman lights even", lampsOf(oarEven));
const together = (g, name, s, d, period, points, high = 100, low = 0) => base(g, name, s, d, { effect: "field", field: { kind: "custom", shape: "drawn",
  path: "together", motion: "repeat", period, spread: 0, points, low, high, ease: 0 } });
const BEAT = 60 / BPM;
const ALT_A = [{ time: 0, value: 1 }, { time: 0.45, value: 1 }, { time: 0.5, value: 0 }, { time: 0.95, value: 0 }, { time: 1, value: 1 }];
const ALT_B = [{ time: 0, value: 0 }, { time: 0.45, value: 0 }, { time: 0.5, value: 1 }, { time: 0.95, value: 1 }, { time: 1, value: 0 }];
const KICK = [{ time: 0, value: 1 }, { time: 0.12, value: 1 }, { time: 0.45, value: 0.25 }, { time: 1, value: 0.25 }];
const WINDOWS = [
  [0, 6.2, ["ringMiniLight", "innerMiniLight"], [
    field("ringMiniLight", "Light only · the ring's lamps circle in the dark", 0, 6.2, travel(1, 2, 3.1, 0, 45)),
    field("innerMiniLight", "Light only · inner lamps circle the other way", 0, 6.2, travel(-1, 2, 3.1, 0, 35))]],
  [59.9, 71.9, ["lineMiniLight", "lineLight"], [
    field("lineMiniLight", "Light dance · bands of light run along the curtain", 59.9, 12, travel(1, 3, 3.75, 12, 100)),
    field("lineLight", "Light dance · oarsman lights run the other way", 59.9, 12, travel(-1, 2, 3.75, 20, 100))]],
  [94.6, 109.85, ["ringLight"], [0, 7.5].map((o, i) =>
    base("ringLight", "Light dance · single clusters flare round the ring", 94.6 + o, i ? 7.75 : 7.5, { effect: "field", field: { kind: "custom", shape: "bump", width: 0.3,
      path: "random", motion: "repeat", period: 3.75, group: 4, seed: 7 + i, low: 0, high: 95, ease: 0 } }))],
  [98.35, 119.9, ["lineLightOdd", "lineLightEven", "lineLight"], [
    together("lineLightOdd", "Light dance · odd oarsmen flash on the beat", 98.35, 21.55, 2 * BEAT, ALT_A),
    together("lineLightEven", "Light dance · even oarsmen answer", 98.35, 21.55, 2 * BEAT, ALT_B)]],
  [133.9, 149.5, ["ringLight", "innerMiniLight", "lineLight"], [
    field("ringLight", "Light dance · the ring breathes", 133.9, 15.6, swell(7.5, 15, 90)),
    field("innerMiniLight", "Light dance · slow glow round the inner ring", 133.9, 15.6, travel(1, 1, 7.5, 10, 85)),
    field("lineLight", "Light only · a running light along the still line", 135, 14.5, travel(1, 1, 3.75, 0, 60))]],
  [179.9, 195.63, ["ringLight", "innerMiniLight", "lineLight", "lineMiniLight"], [
    together("ringLight", "Light dance · ring lamps kick with the bass", 179.9, 15.73, BEAT, KICK),
    field("innerMiniLight", "Light dance · inner ring spins", 179.9, 15.73, travel(-1, 2, 3.75, 10, 90)),
    field("lineLight", "Light dance · slow wave of light on the line", 179.9, 15.73, travel(1, 1.5, 7.5, 10, 80)),
    field("lineMiniLight", "Light only · light waves over the still curtain row", 179.9, 15.73, travel(1, 1, 7.5, 0, 40))]],
  [197.8, 216.24, ["lineMiniLight", "lineLight"], [
    field("lineMiniLight", "Light dance · strobe build to the flash", 197.8, 18.44, finale(3.75, 10, 100)),
    field("lineLight", "Light dance · oarsman strobe build", 197.8, 18.44, finale(3.75, 15, 100))]],
  [227.2, 237.1, ["ringMiniLight", "innerMiniLight", "ringLight"], [
    field("ringMiniLight", "Light dance · outer ring spins", 227.2, 9.9, travel(1, 3, 1.875, 10, 100)),
    field("innerMiniLight", "Light dance · inner ring spins back", 227.2, 9.9, travel(-1, 3, 1.875, 10, 100)),
    field("ringLight", "Light dance · crown pulses", 227.2, 9.9, swell(2 * BEAT, 30, 100))]],
  [250, 270.4, ["lineLight", "lineMiniLight"], [
    field("lineLight", "Light dance · crossing light", 250, 20.4, crossing(3.75, 10, 100)),
    field("lineMiniLight", "Light dance · fast chase", 250, 20.4, travel(1, 4, 1.875, 10, 100))]],
];
const inWindow = new Map();
for (const [s, e, groups] of WINDOWS) for (const g of groups) for (const id of G.find((x) => x.id === g).memberFixtureIds)
  (inWindow.get(id) || inWindow.set(id, []).get(id)).push([s, e]);
// ── the four lamps of an oarsman play with its power ──
// Every water pattern of an oarsman group is played by its lamp clusters too: the same wave, at the same moment, between
// a low glow and the section's full power. Where a light-play window owns the lamps for that time, the window plays.
const CLUSTERS = { lineOar: "lineLight", ringOar: "ringLight", smallOarN: "smallLightN", smallOarS: "smallLightS" };
const GLOW = 14;                    // lamps turned down (%): never out while the group plays
const PR = [];
for (const [water, lamps] of Object.entries(CLUSTERS)) {
  const spans = [];
  for (const r of waterRecipes.filter((x) => x.groupId === water && x.attribute !== "motion_angle").sort((a, b) => a.start - b.start)) {
    const end = r.start + r.duration, last = spans.at(-1);
    if (last && r.start - last[1] < 6) last[1] = Math.max(last[1], end); else spans.push([r.start, end]);
    const covered = WINDOWS.filter(([, , groups]) => groups.includes(lamps)).reduce((a, [s, e]) => a + Math.max(0, Math.min(e, end) - Math.max(s, r.start)), 0);
    if (covered > 0.5 * r.duration || (r.duration <= 3 && r.field?.high === 0)) continue;   // water shut off: the glow below sees it out
    const full = houseAt(r.start + 0.1), top = Math.max(r.field?.low ?? 0, r.field?.high ?? 0);
    const power = (v) => (v <= 0 ? 0 : v >= top ? full : GLOW);
    const { id, ...rest } = r;
    PR.push({ ...newRecipe(lamps, r.start), ...rest, groupId: lamps, name: `Lamp power · ${r.name}`, color: WARM,
      ...(r.field ? { field: { ...r.field, low: power(r.field.low), high: power(r.field.high) } } : { intensity: full }) });
  }
  // The glow between the surges, and for the 4 s the last water is still in the air.
  // One long clip per lamp (the app holds at most 50,000 clips a show).
  for (const [s, e] of spans) PR.push({ ...hold(lamps, "Lamp clusters glow low", s, Math.min(END, e + 4) - s, GLOW), color: AMBER });
}
// Each shooter lamp's own timeline: on while its water runs and is still in the air, gaps under 2 s kept.
const signature = new Map();
for (const lamp of fixtures.filter((f) => f.type === LIGHT)) {
  const noz = nozzleOf.get(lamp.engineering.pairedNozzleId);
  if (noz?.type === OAR) continue;   // the clusters above
  const w = waterLevel.get(noz?.id);
  if (!w) continue;
  const H = Number(noz.engineering.jetHeightM) || 20;
  const tail = Math.round((2 * Math.sqrt((2 * H) / 9.81)) / STEP);
  const blast = noz.type === SUPER;
  const lv = new Float32Array(NS);
  let last = -1e9;
  for (let i = 0; i < NS; i++) {
    if (w[i] > 0.03) last = i;
    if (i - last <= tail) lv[i] = blast ? 100 : houseAt(i * STEP);
  }
  for (const [s, e] of inWindow.get(lamp.id) || []) for (let i = Math.floor(s / STEP); i < Math.min(NS, Math.ceil(e / STEP)); i++) lv[i] = 0;
  const segs = [];
  for (let i = 0; i < NS;) {
    let j = i;
    while (j < NS && lv[j] === lv[i]) j++;
    if (lv[i] > 0) segs.push([r2(i * STEP), r2(Math.min(END, j * STEP)), lv[i]]);
    i = j;
  }
  // Half-second edges: lamps that behave alike share one editable group.
  for (const sg of segs) { sg[0] = Math.floor(sg[0] * 2) / 2; sg[1] = Math.min(END, Math.ceil(sg[1] * 2) / 2); }
  for (let k = segs.length - 1; k > 0; k--) {
    if (segs[k][0] - segs[k - 1][1] < 2 && segs[k][2] === segs[k - 1][2]) { segs[k - 1][1] = segs[k][1]; segs.splice(k, 1); }
    else if (segs[k][0] < segs[k - 1][1]) segs[k][0] = segs[k - 1][1];
  }
  for (let k = segs.length - 1; k >= 0; k--) if (segs[k][1] - segs[k][0] < 0.05) segs.splice(k, 1);
  const key = JSON.stringify(segs);
  (signature.get(key) || signature.set(key, { segs, lamps: [], family: lamp.groupId }).get(key)).lamps.push(lamp.id);
}
const LR = [];
let follow = 0;
for (const { segs, lamps, family } of signature.values()) {
  const gid = group(`litWithWater${++follow}`, `Lit with its water · ${String(family).replace(/_lights?$/, "").replace(/_/g, " ")} (${lamps.length})`, lamps);
  for (const [s, e, level] of segs) LR.push(hold(gid, level === 100 && s > 0 ? "Lamps blast with their water" : `Lamps follow their water · ${level} %`, s, e - s, level));
}
for (const [, , , patterns] of WINDOWS) LR.push(...patterns);
// The biggest hits: every lamp blasts to full for a moment, idle ones too (a flat clip per lamp
// keeps the show small).
const flash = (name, s, holdS) => hold("allLight", name, s, holdS + 0.15, 100);
LR.push(flash("Impact flash", 71.9, 0.2), flash("FLASH", 216.24, 0.4), flash("Finale flash", 270.49, 0.25));
for (const r of LR) r.color = WARM;
LR.push(...PR);
R.push(...LR);
const recipes = R.filter((r) => r && r.groupId && r.duration > 0 && !/^fog/.test(r.groupId));
// Swings after the water they aim: an older program lets the later of the two set the nozzle's angle.
recipes.sort((a, b) => (a.attribute === "motion_angle") - (b.attribute === "motion_angle"));
// Every clip repeats its pattern's id three times: short ids keep the file small enough to open.
recipes.forEach((r, i) => { r.id = `p${i + 1}`; });

const markers = [[0, "Intro · the lake waits"], [6.24, "Opening columns"], [12.96, "Ring draws on"], [24.36, "Crown · line draws on"], [37.1, "Build"],
  [59.9, "Curtain"], [71.9, "Impact"], [75.85, "Footprints groove"], [119.9, "Drop"], [133.9, "Breakdown · fog"], [149.5, "Walls"],
  [179.9, "Bass section"], [195.63, "Big hit"], [216.24, "Flash"], [227.2, "Double ring"], [250, "Red Lights"], [270.49, "Finale"], [289.18, "Last shot"]]
  .map(([time, name], i) => ({ id: `m${i + 1}`, name, label: name, time, kind: "section", color: "#ffd9a6" }));

// ─── compile + checks ───────────────────────────────────────────────────────
const silent = items.filter((i) => !(i.tracks || []).length);
if (silent.length) throw new Error(`${silent.length} fixtures have no channels: ${silent.slice(0, 3).map((i) => i.type)}`);
const prev = proj.programmer?.studio || {};
const studio = { ...readStudio({}), version: prev.version, groups: G, recipes, tempo: [{ time: 0, bpm: BPM }], markers, layout: { ...(prev.layout || {}) } };
const { clips, issues } = compileStudio(studio, items);
if (issues.length) { console.log("issues:", issues.slice(0, 12)); throw new Error("compile issues"); }

// Shooter refill rule: a super / extreme shooter may not fire again within 3.5 s of its last shot.
const shots = new Map();
for (const c of clips) {
  if (!/^(super|xt)-/.test(c.fixtureId) || !c.keys) continue;
  for (let k = 1; k < c.keys.length; k += 2) if (c.keys[k] >= 50 && (k < 2 || c.keys[k - 2] < 50)) {
    const t = c.startTime + c.keys[k - 1];
    const list = shots.get(c.fixtureId) || shots.set(c.fixtureId, []).get(c.fixtureId);
    list.push(t);
  }
}
let refillViolations = 0;
for (const list of shots.values()) { list.sort((a, b) => a - b); for (let i = 1; i < list.length; i++) if (list[i] - list[i - 1] < 3.5) refillViolations++; }
// Swing drive limit: no oarsman may be asked to turn faster than its drive (90°/s).
let worstSwing = 0, worstSwingAt = "";
for (const c of clips) {
  if (c.type !== "motion_angle" || !c.keys) continue;
  for (let k = 2; k < c.keys.length; k += 2) {
    const dt = c.keys[k] - c.keys[k - 2];
    if (dt <= 0) continue;
    const rate = ((c.motionScale ?? 0.9) * Math.abs(c.keys[k + 1] - c.keys[k - 1])) / dt;
    if (rate > worstSwing) { worstSwing = rate; worstSwingAt = `${c.name} @ ${r2(c.startTime + c.keys[k])} s`; }
  }
}
// A nozzle cannot jump: where one swing pattern hands over to the next while the water runs, the angle must carry on.
const angleClips = new Map();
for (const c of clips) if (c.type === "motion_angle") (angleClips.get(c.fixtureId) || angleClips.set(c.fixtureId, []).get(c.fixtureId)).push(c);
const angleAt = (list, t) => { let a = 0; for (const c of list) if (t >= c.startTime && t < c.startTime + c.duration) a = c.keys ? (c.motionOffset ?? -45) + (c.motionScale ?? 0.9) * levelAt(c, t - c.startTime) : c.value; return a; };
const jumps = new Map();
for (const [id, list] of angleClips) for (const t of new Set(list.flatMap((c) => [c.startTime, c.startTime + c.duration]))) {
  if (t <= 0.01 || (waterLevel.get(id)?.[Math.min(NS - 1, Math.round(t / STEP))] || 0) < 0.08) continue;
  const d = Math.abs(angleAt(list, t + 0.005) - angleAt(list, t - 0.005));
  if (d > 6) { const q = jumps.get(r2(t)) || jumps.set(r2(t), { n: 0, worst: 0, f: id }).get(r2(t)); q.n += 1; q.worst = Math.max(q.worst, Math.round(d)); }
}
console.log("angle jumps with the water on", JSON.stringify([...jumps].sort((a, b) => a[0] - b[0])));
console.log("fastest swing", Math.round(worstSwing), "°/s", worstSwingAt);
if (worstSwing > 90 * 1.05) throw new Error(`swing faster than the 90°/s drive: ${Math.round(worstSwing)}°/s (${worstSwingAt})`);
console.log("census", census, "fixtures", fixtures.length, "groups", G.length, "patterns", recipes.length, "clips", clips.length, "refill violations", refillViolations);

// ─── write the project ──────────────────────────────────────────────────────
const byTrack = new Map();
for (const c of clips) (byTrack.get(c.trackId) || byTrack.set(c.trackId, []).get(c.trackId)).push(c);
proj.timelineTracks = items.flatMap((it) => (it.tracks || []).map((t) => ({ id: t.id, fixtureId: it.id, deviceId: it.id, label: `${it.label} · ${String(t.type).replace(/_/g, " ")}`,
  type: t.type, color: t.color || "#ffd9a6", muted: false, solo: false, clips: byTrack.get(t.id) || [] })));
const xs = LAKE.map((p) => p.x), ys = LAKE.map((p) => p.y);
proj.engineering = {
  ...proj.engineering, name: "Fountains of Bellagio · Tiësto", pool_type: "freeform",
  params: { width: Math.max(...xs) - Math.min(...xs), length: Math.max(...ys) - Math.min(...ys), radius: 170, depth: 4.5, units: "m" },
  geometry: { type: "polygon", closed: true, points: LAKE }, basins: [], fixtures, manualPipes: [], pipes: [], groups: [],
  site_surfaces: [], guide_paths: [],
};
const name = "Fountains of Bellagio · Tiësto (Footprints / Rocky / Red Lights)";
const now = new Date().toISOString();
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], audioDuration: END, patternDefinitions: [{ id: "bellagio-tiesto", name, duration: END }] };
proj.show = { ...proj.show, name, bpm: 128, duration: END, loop: false };
proj.project = { ...proj.project, name, modifiedAt: now };
// Cameras (world: x = plan x, z = plan y − centre; the audience on the Strip is +z). Keys follow the film's angles.
const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
const W = (x, y, h) => ({ x, y: h, z: y - cy });
const RINGC = W(RING.cx, RING.cy, 8);
// A film edit: each section is one moving shot (glide, orbit, crane, push-in), cut to the next on
// the music; every camera stays at least 3 m above the water.
const cameraKeys = [];
const camShot = (t0, t1, frames) => frames.forEach(([pos, tgt, fov], i) => {
  const t = r2(t0 + ((t1 - t0 - 0.04) * i) / Math.max(1, frames.length - 1));
  cameraKeys.push({ id: `cam-${cameraKeys.length + 1}`, t, position: pos, target: tgt, fov, roll: 0,
    ease: i === frames.length - 1 && t1 < END ? "cut" : "smooth" });
});
const orbit = (c, R, h, a0, a1, n, tgt, fov) => Array.from({ length: n }, (_, i) => {
  const a = ((a0 + ((a1 - a0) * i) / (n - 1)) * Math.PI) / 180;
  return [W(c.cx + R * Math.cos(a), c.cy + R * Math.sin(a), h), tgt, fov];
});
camShot(0, 6.24, [[W(150, 140, 85), W(0, 5, 0), 45], [W(95, 95, 48), W(0, 8, 0), 45]]);                    // the dark lake, ring lamps circling
camShot(6.24, 12.96, [[W(45, 165, 30), W(0, -10, 28), 62], [W(20, 150, 42), W(0, -5, 30), 62]]);            // both small rings shoot
camShot(12.96, 24.36, orbit(RING, 40, 9, 70, 150, 4, RINGC, 50));                                        // orbit as the ring draws on
camShot(24.36, 37.1, [[W(-158, 8, 5), W(-40, -14, 10), 48], [W(-78, 16, 7), W(30, -14, 11), 48]]);         // track the line drawing on
camShot(37.1, 59.9, [[W(-30, 62, 5), W(-60, -15, 9), 55], [W(30, 58, 6), W(10, -14, 11), 55]]);           // low glide past the X lattice
camShot(59.9, 71.9, [[W(0, 128, 6), W(0, -15, 15), 60], [W(0, 80, 8), W(0, -15, 16), 60]]);               // push in on the curtain
camShot(71.9, 75.85, [[W(0, 92, 3), W(0, -15, 42), 64], [W(0, 106, 26), W(0, -15, 45), 64]]);             // impact: crane up with the shot
camShot(75.85, 98.35, [[W(-160, 20, 6), W(-60, -15, 10), 50], [W(-60, 40, 7), W(30, -15, 10), 50]]);       // side tracking with the arcs
camShot(98.35, 119.9, [[W(-70, 28, 3), W(30, -18, 9), 50], [W(-25, 36, 4), W(60, -20, 10), 50]]);           // close and low for the scissors
camShot(119.9, 133.9, orbit(RING, 56, 10, 30, 120, 4, W(0, 0, 12), 55));                                  // drop: sweep round the ring
camShot(133.9, 149.5, [[W(35, 75, 25), RINGC, 48], [W(70, 130, 60), RINGC, 48]]);                          // breakdown: slow drone pull-back
camShot(149.5, 165, [[W(0, 115, 4), W(0, -15, 20), 60], [W(0, 95, 14), W(0, -15, 22), 60]]);               // walls rise: front crane
camShot(165, 179.9, [[W(125, 25, 4), W(0, -15, 15), 55], [W(85, 45, 6), W(-20, -15, 18), 55]]);            // tall shooters from the side
camShot(179.9, 195.63, [[W(0, 12, 170), W(0, -10, 0), 55], [W(25, 2, 140), W(0, -12, 0), 55]]);           // bass: above, turning slowly
camShot(195.63, 216.24, [[W(0, 88, 3), W(0, -15, 38), 62], [W(35, 80, 9), W(0, -15, 30), 62]]);           // big hit from the water's edge
camShot(216.24, 227.2, [[W(155, 6, 5), W(0, -16, 10), 45], [W(115, 16, 6), W(-20, -16, 10), 45]]);         // flash, then along the rowing line
camShot(227.2, 250, orbit(RING, 40, 13, 200, 20, 5, RINGC, 50));                                         // double ring: half orbit
camShot(250, 270.4, [[W(155, 10, 5), W(60, -15, 10), 50], [W(60, 32, 6), W(-30, -15, 10), 50]]);           // glide from the south end
camShot(270.4, END, [[W(-85, 110, 6), W(0, -15, 25), 62], [W(0, 124, 9), W(0, -15, 26), 62], [W(85, 110, 7), W(0, -15, 25), 62]]); // finale arc
if (cameraKeys.some((k) => k.position.y < 3)) throw new Error("camera key below 3 m");
proj.render = { ...proj.render, environment: "night", cameraMode: "animated", activeCameraView: null, laserHaze: 0.35, studioMist: false,
  // Clean, slightly thicker water: no loose drops, no spray, no haze over the lake.
  renderStudio: { ...proj.render?.renderStudio, look: { ...proj.render?.renderStudio?.look, jetLook: "smooth", jetWidth: 2, mist: 0, air: 0.0006, chop: 0.45, exposure: 0.55 } },
  cameraTrack: { enabled: true, keys: cameraKeys },
  cameraViews: [
    { id: "strip", name: "From the Strip (front)", position: W(0, 125, 6), target: W(0, -15, 18), fov: 60 },
    { id: "drone", name: "Drone · south-east (film 0:22)", position: W(150, 120, 80), target: W(0, -10, 0), fov: 45 },
    { id: "ring", name: "Big ring close", position: W(30, 75, 20), target: RINGC, fov: 45 },
    { id: "top", name: "Top view", position: W(0, -10, 320), target: W(0, -10.01, 0), fov: 55 },
  ] };
proj.savedAt = now;
const entries = [{ name: "project.aqua", data: JSON.stringify(proj) }, { name: "manifest.json", data: JSON.stringify(proj.assetManifest || {}, null, 2) }];
for (const [k, v] of zip) if (k.startsWith("assets/")) entries.push({ name: k, data: v });
fs.writeFileSync(out, createZip(entries));
console.log(`→ ${out} · ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);

// ─── the practice file: the same design with an empty timeline ─────────────
if (practiceOut) {
  const empty = structuredClone({ ...proj, timelineTracks: undefined, programmer: { ...proj.programmer, timelineClips: undefined, studio: undefined } });
  const title = "Fountains of Bellagio · practice (no patterns)";
  empty.timelineTracks = proj.timelineTracks.map((t) => ({ ...t, clips: [] }));
  empty.programmer = { ...empty.programmer, timelineClips: [], cues: [], patternDefinitions: [],
    studio: { ...studio, recipes: [], groups: G.filter((g) => !/^litWithWater/.test(g.id)) } };   // those groups only served the show's own lamp timing
  empty.show = { ...empty.show, name: title };
  empty.project = { ...empty.project, name: title };
  empty.engineering.name = title;
  empty.render = { ...empty.render, cameraMode: "named", activeCameraView: "strip", cameraTrack: { enabled: false, keys: [] } };
  fs.writeFileSync(practiceOut, createZip([{ name: "project.aqua", data: JSON.stringify(empty) }, ...entries.slice(1)]));
  console.log(`→ ${practiceOut} · ${(fs.statSync(practiceOut).size / 1048576).toFixed(1)} MB · ${empty.programmer.studio.groups.length} groups, no patterns`);
}
