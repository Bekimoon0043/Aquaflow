// "Utubaa / Sherere" show for the F1 wide pool: the client's plan, one look a bar.
//   vite-node --root . scripts/build-utubaa-f1.mjs <pool.aquapkg> <out.aquapkg> <blasts.json> [song-with-blasts.mp3]
// Without the song it only writes <blasts.json> (shot times for mix-utubaa-blasts.py); with it, the package.
//
// Client rules: viewers stand at the straight wall (plan +y). Centre blasts 30 m, side blasts 27 m.
// Edge water (E1) is one frame: all 168 go up and down together, curved inward, 3 m at most.
// Rainbows as in the client's own film (from 1:20): they keep running. The centre pair meets at the top and
// makes one arch, 18 m high; the side pair (9 m) starts outside the infinity loop and flows in, 18 m long;
// a third, outer pair (7 m) joins later and lands at the feet of the side pair.
// S1 is a variation nozzle, as in the film: thin column, leaf, ball, one nozzle after the other round the ring.
// No running water under 7 m, except S1 (5 m, client) and the edge frame (3 m at most). Staffs (S4) 12 m. The infinity loop always plays as one sign.
// Lamps run 0.27 s (one "tak") ahead of the water; water is commanded on the beat. Starts green, turns warm.
import fs from "node:fs";
import crypto from "node:crypto";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { compileStudio, inventory, newRecipe } from "/src/show/showModel.js";
import { poolCenter } from "/src/engineering/geometryContract.js";
import { packagedMemberName } from "/src/project/assetManifest.js";
import { solveReachSpeed } from "/src/components/preview/elevatedNozzles.js";
import { RENDER_PHYSICS, SOLVER_DT } from "/src/components/preview/designTrajectory.js";

const [src, out, blastsPath, songPath] = process.argv.slice(2);
const NAME = "F1 Utubaa Show";
const BPM = 78, BEAT = 60 / BPM, BAR = 4 * BEAT, T0 = 0.137, TAK1 = 0.27, TAK2 = 0.56, LEAD = 0.27, END = 351.9;
const r3 = (v) => Math.round(v * 1000) / 1000;
const at = (bar, beat = 0) => T0 + bar * BAR + beat * BEAT;
const DEG = Math.PI / 180, G = 9.81, DRAG = 0.35;      // the Studio look's gravity and sideways drag

const proj = JSON.parse(zipText(readZip(new Uint8Array(fs.readFileSync(src))).get("project.aqua")));
const eng = proj.engineering, fixtures = eng.fixtures;
const byId = new Map(fixtures.map((f) => [f.id, f]));
const of = (prefix) => fixtures.filter((f) => f.id.startsWith(prefix));

// ─── the nozzles: heights and arches ────────────────────────────────────────
// Launch for an arch whose top is `apex` metres up and `dx` metres away (Studio look: speed √(2·g·H)).
function launch(apex, dx, y0 = 0.15) {
  const vy = Math.sqrt(2 * G * (apex - y0)), t = vy / G, vh = dx * DRAG / (1 - Math.exp(-DRAG * t));
  return { H: (vy * vy + vh * vh) / (2 * G), lean: Math.atan2(vh, vy) / DEG, t };
}
function landing(l, y0 = 0.15) {
  const v = Math.sqrt(2 * G * l.H), vy = v * Math.cos(l.lean * DEG), t = (vy + Math.sqrt(vy * vy + 2 * G * y0)) / G;
  return v * Math.sin(l.lean * DEG) * (1 - Math.exp(-DRAG * t)) / DRAG;
}
// The classic view launches for a straight-line reach along the aim: find the reach with the same top.
function classicReach(lean, apex) {
  const { gravity, drag } = RENDER_PHYSICS.water;
  const top = (R) => { const v = solveReachSpeed(R, lean); let u = v * Math.sin(lean * DEG), w = v * Math.cos(lean * DEG), y = 0;
    while (w > 0) { const sp = Math.hypot(u, w); u -= u * drag * sp * SOLVER_DT; w += (-gravity - w * drag * sp) * SOLVER_DT; y += w * SOLVER_DT; } return y; };
  let lo = 0.3, hi = 120;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (top(m) < apex) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
const aim = (f, l, azimuth, apex, runM) => {
  f.rotation = r3(azimuth);
  f.engineering = { ...f.engineering, jetHeightM: r3(l.H), aimDeg: r3(l.lean), aimTiltDeg: r3(l.lean), aimAzimuthDeg: r3(azimuth), reachM: r3(classicReach(l.lean, apex)),
    apexHeightM: apex, throwM: r3(runM), heightNote: `The water rises ${apex} m. jetHeightM is the speed head of the leaning jet, not its height.` };
  if (f.model?.physics) f.model.physics.designHeightM = r3(l.H);
};
/** The launch whose water tops out at `apex` and lands `run` metres away. */
function throwTo(apex, run) { let lo = 0.5, hi = run; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (landing(launch(apex, m)) < run) lo = m; else hi = m; } return launch(apex, lo); }
const FEET = { centre: [8.5, 0.5], side: [24.6, 1.5], outer: [41, 3] };
const outerRun = Math.hypot(FEET.outer[0] - FEET.side[0], FEET.outer[1] - FEET.side[1]), outerTurn = Math.atan2(FEET.side[1] - FEET.outer[1], FEET.outer[0] - FEET.side[0]) / DEG;
const RAIN = { side: throwTo(9, 18), centre: launch(18, 8.5), outer: throwTo(7, outerRun) };
const moveTo = (id, x, y) => {
  const f = byId.get(id), dx = x - f.x, dy = y - f.y;
  for (const l of fixtures) if (l.engineering?.pairedNozzleId === id) { l.x = r3(l.x + dx); l.y = r3(l.y + dy); }
  f.x = x; f.y = y;
};
for (const [l, r, kind, apex, turn] of [["001", "006", "outer", 7, outerTurn], ["002", "005", "side", 9, 0], ["003", "004", "centre", 18, 0]]) {
  const [x, y] = FEET[kind];
  for (const [id, sx, az] of [[l, -1, turn], [r, 1, 180 - turn]]) { moveTo(`S5-Rainbow-${id}`, sx * x, y); aim(byId.get(`S5-Rainbow-${id}`), RAIN[kind], az, apex, landing(RAIN[kind])); }
}

const E1 = of("E1-Edge");
for (const f of E1) {
  const run = Math.max(7, f.engineering.throwM * 3 / 4.2);
  let lo = 0.5, hi = run;                                    // how far out its top is, for this landing point
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (landing(launch(3, m)) < run) lo = m; else hi = m; }
  aim(f, launch(3, lo), f.rotation, 3, run);
}
for (const f of of("S7-AirM")) { f.engineering.jetHeightM = 27; f.model.physics.designHeightM = 27; }
for (const f of of("S7-AirL")) { f.engineering.jetHeightM = 30; f.model.physics.designHeightM = 30; }
for (const [g, h] of [["S3-1D", 20], ["S2-Run", 10], ["S4-Run", 12], ["S1-Var", 5]]) for (const f of of(g)) { f.engineering.jetHeightM = h; f.model.physics.designHeightM = h; }
// The variation nozzle: its cone opens from a thin column (fan_angle 0) to 60 degrees (100).
for (const f of of("S1-Var")) { f.type = f.model.type = "nozzle_vario_jet"; f.engineering = { ...f.engineering, nozzleStyle: "Variation nozzle (variable cone)", group: "Variation jet", sprayAngleDeg: 0, varioSpanDeg: 60, varioBall: true,
  heightNote: "5 m and a 60 degree cone, as the client asked. Flow and pressure above are the old 3 m catalogue values: take the real ones from the supplier." };
  for (const k of ["solenoidVoltage", "wattage", "responseMs", "maxSwitchesPerS", "driver", "referenceSource", "referenceNote"]) delete f.engineering[k]; }

// One lamp per edge nozzle, so the frame can light up before its water.
const proto = of("S2_Light")[0];
const edgeLamps = E1.map((n, i) => {
  const a = n.rotation * DEG, e = n.engineering;
  return { ...structuredClone(proto), id: `E1_Light-${String(i + 1).padStart(3, "0")}`, label: `E1 Edge lights (168 pcs) · ${i + 1}`,
    x: r3(n.x + 0.25 * Math.cos(a)), y: r3(n.y + 0.25 * Math.sin(a)), groupId: "E1_Light",
    engineering: { ...structuredClone(proto.engineering), pairedNozzleId: n.id, midHole: false, aimDeg: e.aimDeg, aimAzimuthDeg: n.rotation,
      placementBasis: "Added for the Utubaa show: one lamp at each edge nozzle" } };
});
fixtures.push(...edgeLamps);
eng.groups.push({ id: "group-E1_Light", uuid: "group-E1_Light", owner: "model", name: "E1 Edge lights 36W (168)", members: edgeLamps.map((l) => l.id) });
eng.groups.find((g) => g.id === "group-allLights").members.push(...edgeLamps.map((l) => l.id));
eng.groups.find((g) => g.id === "group-allLights").name = "All placed lights (1201)";
Object.assign(eng.equipment_schedule.find((r) => r.group === "E1"), { height_m: "0-3", light_desc: "168 pcs (1 per nozzle)", light_qty: 168, light_w: 36,
  placement: "Full closed edge ring: 168 nozzles, pitch 1.50 m, 1.05 m inside the edge, lands 7-11 m inside" });
Object.assign(eng.equipment_schedule.find((r) => r.group === "S7"), { height_m: "27 / 30" });
Object.assign(eng.equipment_schedule.find((r) => r.group === "S5"), { height_m: "7 (outer pair) / 9 (side pair) / 18 (centre pair)" });
for (const [g, h] of [["S1", "0-5"], ["S2", "0-10"], ["S4", "0-12"]]) eng.equipment_schedule.find((r) => r.group === g).height_m = h;
Object.assign(eng.legend_totals, { light_36w_non_midhole: eng.legend_totals.light_36w_non_midhole + 168, light_36w_total_placed: eng.legend_totals.light_36w_total_placed + 168 });

// ─── groups ─────────────────────────────────────────────────────────────────
const S1 = of("S1-"), S2 = of("S2-"), S3 = of("S3-1D"), S4 = of("S4-"), S8 = of("S8_Light"), AM = of("S7-AirM"), AL = of("S7-AirL");
const lampsFor = new Map();
for (const f of fixtures) { const n = f.engineering?.pairedNozzleId; if (n) (lampsFor.get(n) || lampsFor.set(n, []).get(n)).push(f); }
const SG = [], lampGroup = {};
const group = (id, name, list, color = "#ffcb52") => { if (SG.some((x) => x.id === id)) throw new Error(`group ${id} twice`); SG.push({ id, name, memberFixtureIds: list.map((f) => f.id), orderMode: "engineering", color, muted: false, solo: false }); return id; };
/** A water group and the group of its own lamps, in the same order. */
const pairG = (id, name, list) => { group(id, name, list); lampGroup[id] = group(`${id}-lamps`, `${name} · lamps`, list.flatMap((f) => lampsFor.get(f.id) || [])); };
const ang = (f, cy = 0.5) => Math.atan2(f.y - cy, f.x);
const star = S2.slice().sort((a, b) => ang(a) - ang(b)), ring = S1.slice().sort((a, b) => ang(a, 0.56) - ang(b, 0.56));
const left = (l) => l.filter((f) => f.x < 0), right = (l) => l.filter((f) => f.x > 0), nth = (l, n, k) => l.filter((_, i) => i % n === k);
const upFromFront = (l) => l.slice().sort((a, b) => b.y - a.y);
pairG("edge", "Edge frame · 168", E1);
pairG("ring", "Ring · 14", ring); pairG("ringA", "Ring · odd", nth(ring, 2, 0)); pairG("ringB", "Ring · even", nth(ring, 2, 1));
pairG("ringRev", "Ring · the other way", ring.slice().reverse());
pairG("ringOut", "Ring · from the front", upFromFront(ring));
pairG("star", "Star · 132", star);
pairG("triA", "Star · triangles A", star.filter((_, i) => Math.floor(i / 6) % 2 === 0)); pairG("triB", "Star · triangles B", star.filter((_, i) => Math.floor(i / 6) % 2 === 1));
pairG("loop", "Infinity · 75", S3);
// Crossing jets: one row only, along the front of the loop, each pair far enough apart to read as an X.
const frontRow = S3.filter((f) => f.y > 2.5), nearest = (xs) => xs.map((x) => frontRow.reduce((a, f) => (Math.abs(f.x - x) < Math.abs(a.x - x) ? f : a)));
[[-21.5, -9, 4.3, 14.8], [-14.8, -4.3, 9, 21.5], [-18, -6, 7.5], [-7.5, 6, 18]].forEach((xs, k) => pairG(`x${k}`, `Infinity · crossing ${k + 1}`, nearest(xs)));
pairG("loopA", "Infinity · odd", nth(S3, 2, 0)); pairG("loopB", "Infinity · even", nth(S3, 2, 1));

const staffL = upFromFront(left(S4)), staffR = upFromFront(right(S4)), half = (l, k) => (k ? l.slice(l.length / 2) : l.slice(0, l.length / 2));
pairG("staffs", "Both staffs · 136", S4); pairG("staffL", "Left staff", staffL); pairG("staffR", "Right staff", staffR);
pairG("staffX", "Staffs · left head, right foot", [...half(staffL, 1), ...half(staffR, 0)]); pairG("staffY", "Staffs · left foot, right head", [...half(staffL, 0), ...half(staffR, 1)]);
pairG("bowSide", "Side rainbows", ["002", "005"].map((n) => byId.get(`S5-Rainbow-${n}`)));
pairG("bowCentre", "Centre rainbows", ["003", "004"].map((n) => byId.get(`S5-Rainbow-${n}`)));
pairG("bowOuter", "Outer rainbows", ["001", "006"].map((n) => byId.get(`S5-Rainbow-${n}`)));
pairG("airL", "Side blasts · left 5", left(AM)); pairG("airR", "Side blasts · right 5", right(AM));
pairG("airC", "Centre blasts · all 5", AL);
const tree = upFromFront(S8.filter((f) => Math.abs(f.x) < 15));
group("tree", "Odaa tree · from the roots", tree, "#35c96a"); group("marks", "Staff marks", S8.filter((f) => Math.abs(f.x) > 15), "#35c96a");

// ─── pattern helpers ────────────────────────────────────────────────────────
const C = { g1: "#1fd65a", g2: "#5cf07a", lime: "#a6e23a", yel: "#e6d52e", gold: "#ffbe3a", amb: "#ff9a24", ww: "#ffdca0", red: "#ff4a24" };
const water = [], lights = [], shots = [];
const base = (g, name, start, duration, extra) => ({ ...newRecipe(g, r3(start)), name, start: r3(start), duration: r3(duration), cycles: 1, spread: 0, intensity: 100,
  order: "engineering", color: C.gold, ...extra });
const pts = (list) => list.map(([time, value]) => ({ time, value }));
let P = "";                                                  // current pattern name
/** All jets of a group together: `cyc` cycles of an envelope over the bars. */
const beat = (g, t, d, cyc, env, high, { spread = 0, color } = {}) => water.push(base(g, P, t, d, { effect: "curve", cycles: cyc, spread, envelope: pts(env), intensity: high, sampleRate: 25, ease: 0, ...(color ? { color } : {}) }));
const field = (f) => ({ ease: 0, low: 0, high: 100, music: { rate: 1, values: [1, 1], floor: 1 }, ...f });
const drawn = (env, f) => field({ kind: "custom", shape: "drawn", motion: "repeat", points: pts(env), ...f });
const flow = (g, t, d, f) => water.push(base(g, P, t, d, { effect: "field", field: f }));
/** Lamps of a water group (or a lamp group), one tak ahead of the time given. */
const lampId = (g) => lampGroup[g] || g;
const glow = (g, t, d, color, level = 70) => lights.push(base(lampId(g), `${P} · light`, t - LEAD, d, { effect: "static", intensity: level, color }));
const glowBeat = (g, t, d, cyc, env, color, high = 95) => lights.push(base(lampId(g), `${P} · light`, t - LEAD, d, { effect: "curve", cycles: cyc, envelope: pts(env), intensity: high, sampleRate: 12, ease: 0, color }));
const glowFlow = (g, t, d, f, color, low = 8, high = 95) => lights.push(base(lampId(g), `${P} · light`, t - LEAD, d, { effect: "field", color, field: { ...f, low, high, lowFar: low, highFar: high, stairs: 0 } }));
/** Water and its own lamps in one go; the lamps keep a little light for the falling water. */
const both = (g, t, d, cyc, env, high, color, floor = 0.3) => { beat(g, t, d, cyc, env, high); glowBeat(g, t, d, cyc, env.map(([x, v]) => [x, Math.max(floor, v > 0.05 ? 1 : 0)]), color); };
const run = (g, t, d, f, color, low = 10) => { flow(g, t, d, f); glowFlow(g, t, d, f, color, low); };
// The variation nozzle's action in the film: a thin column stands, a leaf opens from its foot, grows into a ball, is gone.
const BALL = [[0, 0], [0.01, 1], [0.4, 1], [0.43, 0], [1, 0]], OPEN = [[0, 0], [0.2, 0], [0.4, 1], [0.46, 1], [0.5, 0], [1, 0]];
const cone = (g, t, d, cyc, env, spread = 0) => water.push(base(g, `${P} · cone`, t, d, { effect: "curve", attribute: "fan_angle", cycles: cyc, spread, envelope: pts(env), intensity: 100, sampleRate: 25, ease: 0 }));
/** Ball after ball round the ring. */
const ballRun = (t, d, cyc, dir, color) => { const g = dir > 0 ? "ring" : "ringRev";
  beat(g, t, d, cyc, BALL, 100, { spread: 1 }); cone(g, t, d, cyc, OPEN, 1);
  lights.push(base(lampId(g), `${P} · light`, t - LEAD, d, { effect: "curve", cycles: cyc, spread: 1, envelope: pts([[0, 1], [0.85, 1], [0.93, 0.15], [0.96, 0.15], [1, 1]]), intensity: 95, sampleRate: 12, ease: 0, color })); };
/** Balls together, or column only (`open` false). */
const ballAll = (g, t, d, cyc, color, shift = 0) => { const s = (env) => (shift ? [[0, 0], [shift, 0], ...env.slice(1).map(([x, v]) => [shift + x * (1 - shift), v])] : env);
  beat(g, t, d, cyc, s(BALL), 100); cone(g, t, d, cyc, s(OPEN)); glow(g, t, d, color, 90); };
const lean = (g, t, d, cyc, deg, spread = 0) => water.push(base(g, `${P} · lean`, t, d, { effect: "curve", attribute: "motion_angle", cycles: cyc, spread, intensity: 100, sampleRate: 20, ease: 0,
  envelope: pts(deg.map(([x, a]) => [x, (a + 45) / 90])) }));
/** Lean in proportion to the distance from the middle: + opens, − closes. `v` runs −1…1. */
const fan = (g, t, d, period, v, amp) => water.push(base(g, `${P} · fan`, t, d, { effect: "motion", attribute: "motion",
  field: { kind: "custom", shape: "drawn", path: "together", motion: "repeat", period, points: pts(v.map(([x, a]) => [x, (a + 1) / 2])) },
  motion: { axes: 1, sides: "fan", amplitudeDeg: amp, centreDeg: 0 } }));
const shot = (groups, t, color) => {                          // an air blast: fast up, a short top, a fall
  for (const g of groups) {
    const n = SG.find((x) => x.id === g).memberFixtureIds.length, d = 2.6;
    water.push(base(g, `${P} · blast`, t, d, { effect: "curve", envelope: pts([[0, 0], [0.04, 1], [0.34, 1], [0.95, 0], [1, 0]]), intensity: 100, sampleRate: 25, ease: 0 }));
    lights.push(base(lampId(g), `${P} · light`, t - LEAD, 5.2, { effect: "curve", envelope: pts([[0, 1], [0.7, 0.9], [1, 0]]), intensity: 100, sampleRate: 12, ease: 0, color }));
    shots.push({ t: r3(t), group: g, n, big: !/^air[LR]$/.test(g), pan: g === "airL" ? -0.7 : g === "airR" ? 0.7 : 0 });
  }
};
/** Rainbows that keep running from t for d seconds; the lamps change colour bar by bar. */
const arches = (which, t, d, colors) => {
  for (const k of which) { const g = { c: "bowCentre", s: "bowSide", o: "bowOuter" }[k];
    water.push(base(g, `${P} · rainbow`, t, d - 0.5, { effect: "static", intensity: 100 }));
    const n = Math.round(d / BAR);
    for (let i = 0; i < n; i++) lights.push(base(lampId(g), `${P} · rainbow light`, t - LEAD + i * BAR, BAR, { effect: "static", intensity: 100, color: colors[i % colors.length] }));
    lights.push(base(lampId(g), `${P} · rainbow light out`, t - LEAD + d, 2.6, { effect: "curve", envelope: pts([[0, 1], [0.6, 0.8], [1, 0]]), intensity: 100, sampleRate: 12, ease: 0, color: colors[(n - 1) % colors.length] })); }
};
const q = (b, n = 4) => b / n;                                // beats → part of a bar
const HIT = [[0, 1], [0.5, 1], [0.58, 0], [0.97, 0], [1, 1]];   // on for the first half of each cycle
const OFF = [[0, 0], [0.5, 0], [0.54, 1], [0.97, 1], [1, 0]];   // on for the second half
const COMET = [[0, 0], [0.03, 1], [0.16, 0.85], [0.42, 0], [1, 0]];
// A wave along the whole infinity loop: the sign stands 7 m high everywhere, the crest runs through it.
const RIVER = [[0, 0.42], [0.05, 1], [0.2, 0.85], [0.5, 0.42], [1, 0.42]];
const around = (period, dir = 1, crests = 1, env = COMET, high = 100) => drawn(env, { path: "around", period, crests, direction: dir, high });
/** Draw a list of lamps or jets on, one after the other, and keep them. */
const draw = (d, sweep, rise = 0.25) => { const per = d * 2 + 2; return drawn([[0, 0], [rise / per, 1], [0.7, 1], [0.72, 0], [1, 0]], { path: "around", period: per, crests: sweep / per }); };

// ─── the score: one look a bar (3.08 s); only rainbows, the walk-off and the fade last two bars ──
const FRAME = [[0, 0], [0.03, 1], [0.6, 1], [0.66, 0], [1, 0]];     // the whole edge up, down for the last beat
const STAND = [[0, 0], [0.01, 1], [0.86, 1], [0.88, 0], [1, 0]];    // down before the next look starts
const J2 = [[0, 0], [0.03, 1], [0.42, 1], [0.47, 0], [1, 0]];
const BTT = [[0, 1], [0.17, 1], [0.2, 0.15], [0.35, 0.15], [0.37, 0.9], [0.48, 0.9], [0.52, 0.15], [0.7, 0.15], [0.73, 0.9], [0.84, 0.9], [0.88, 0], [0.97, 0], [1, 1]];   // boom, tak, tak inside two half beats
const D = BAR;
const meet = (inward) => drawn(RIVER, { path: "from-point", origin: "centre", inward, period: BAR, crests: 0.8, high: 90 });
const ripple = (high, n = 2) => drawn([[0, 0.42], [0.12, 1], [0.35, 0.7], [0.6, 0.42], [1, 0.42]], { path: "from-point", origin: "centre", period: n * BEAT, crests: 1.5, high });
const RUNNER = [[0, 0.75], [0.03, 1], [0.15, 0.95], [0.4, 0.75], [1, 0.75]];
const hill = (mid, far) => drawn(STAND, { path: "together", period: BAR, origin: "centre", low: 0, high: mid, lowFar: 0, highFar: far });
// Light play: the water stands, a second colour moves through it (the brighter lamp wins).
const BAND = [[0, 0], [0.04, 1], [0.28, 1], [0.34, 0], [1, 0]];
const lightRun = (g, t, d, a, b, { dir = 1, crests = 2, beats = 2 } = {}) => { glow(g, t, d, a, 45); lights.push(base(lampId(g), `${P} · running light`, t - LEAD, d, { effect: "field", color: b, field: { ...drawn(BAND, { path: "around", period: beats * BEAT, crests, direction: dir }), low: 0, high: 100, lowFar: 0, highFar: 100, stairs: 0 } })); };
const lightSwap = (g, t, d, a, b, n = 2) => { glowBeat(g, t, d, n, HIT, a); glowBeat(g, t, d, n, OFF, b); };
/** Balls whose colour changes when the column opens. */
const ballTurn = (t, d, dir, a, b) => { const g = dir > 0 ? "ring" : "ringRev"; beat(g, t, d, 1, BALL, 100, { spread: 1 }); cone(g, t, d, 1, OPEN, 1);
  for (const [c, env] of [[a, [[0, 1], [0.2, 1], [0.24, 0], [0.9, 0], [0.94, 1], [1, 1]]], [b, [[0, 0], [0.2, 0], [0.24, 1], [0.7, 1], [0.85, 0], [1, 0]]]])
    lights.push(base(lampId(g), `${P} · light`, t - LEAD, d, { effect: "curve", cycles: 1, spread: 1, envelope: pts(env), intensity: 100, sampleRate: 12, ease: 0, color: c })); };
const ballsOddEven = (t, a, b) => { ballAll("ringA", t, D, 2, a); ballAll("ringB", t, D, 2, b, 0.5); };
const stand = (g, t, lvl) => beat(g, t, D, 1, STAND, lvl);
const sway = (t, lvl, deg, color, light = 75) => { stand("loop", t, lvl); lean("loop", t, D, 1, deg); glow("loop", t, D, color, light); };
const open = (t, lvl, v, amp, color) => { stand("loop", t, lvl); fan("loop", t, D, BAR, v, amp); glow("loop", t, D, color, 75); };
const jump = (g, t, n, lvl, color) => { beat(g, t, D, n, J2, lvl); glow(g, t, D, color, 90); };
/** Crossed sticks: a few jets only, so each X is clear; the other lamps of the loop glow low. */
const sticks = (t, k, a, b) => { glow("loop", t, D, C.amb, 16);
  for (const [g, s, c] of [[`x${k}`, 1, a], [`x${k + 1}`, -1, b]]) { water.push(base(g, P, t, D - 0.4, { effect: "static", intensity: 62 })); lean(g, t, D, 1, [[0, 24 * s], [1, 24 * s]]); glow(g, t, D, c, 70); } };
const rise = (g, t, color) => run(g, t, D, { ...draw(D, D * 0.55, 0.12) }, color, 0);

const PAT = [], look = {};
let bar = 0;
/** n bars of one look. view: the camera; what: the line for the beat sheet. */
const pat = (n, view, name, what, fn) => { const i = PAT.length + 1; P = `${String(i).padStart(2, "0")} ${name}`; PAT.push([i, name, bar, bar + n, view, what]); fn(at(bar), n * BAR); bar += n; };

pat(1, "near", "Roots", "Light grows from the roots of the tree. No water.", (t) => lights.push(base("tree", `${P} · light`, 0, t + D - LEAD, { effect: "field", color: C.g1, field: { ...draw(D, D * 0.85, 0.3), high: 90 } })));
pat(1, "near", "Crown", "The whole tree glows, the staff marks light up. No water.", (t) => { glow("tree", t, D, C.g1, 90); glowFlow("marks", t, D, draw(D, D * 0.7, 0.3), C.g1, 0, 90); });
pat(1, "high", "Balls walk", "S1 balls open one after another round the ring.", (t) => { glow("tree", t, D, C.g1, 60); ballRun(t, D, 1, 1, C.g2); });
pat(1, "high", "Balls walk back", "The other way; each one turns from green to lime as it opens.", (t) => { glow("tree", t, D, C.g1, 60); ballTurn(t, D, -1, C.g1, C.lime); });
pat(1, "high", "Balls answer", "Every second S1 opens, then the others.", (t) => { glow("tree", t, D, C.g1, 40); ballsOddEven(t, C.g2, C.lime); });
pat(1, "high", "Ring of light", "S1 stands 5 m high; a lime light runs round it.", (t) => { stand("ring", t, 100); lightRun("ring", t, D, C.g1, C.yel, { crests: 2 }); });
pat(1, "high", "Star wakes", "The star stands 8 m high; light runs round it.", (t) => { stand("star", t, 80); lightRun("star", t, D, C.g1, C.lime, { crests: 2 }); });
pat(1, "frame", "The frame wakes", "The whole edge rises together. The star stands.", (t) => { glow("edge", t, D, C.g2, 80); beat("edge", t, D, 1, FRAME, 80); stand("star", t, 80); glow("star", t, D, C.lime, 80); });
pat(1, "frame", "The frame rises", "Edge up to 3 m. All S1 balls open together, the star jumps.", (t) => { glow("edge", t, D, C.g2, 95); beat("edge", t, D, 1, FRAME, 100); ballAll("ring", t, D, 2, C.lime); jump("star", t, 1, 90, C.g1); });
pat(1, "near", "Left staff grows", "Light, then water, climbs the left staff to 12 m.", (t) => { rise("staffL", t, C.g1); glow("staffR", t, D, C.g1, 25); });
pat(1, "near", "Right staff grows", "The right staff answers.", (t) => { rise("staffR", t, C.g1); glow("staffL", t, D, C.g1, 25); });
pat(1, "near", "Staffs of light", "Both staffs stand 12 m high; yellow bands of light run along them.", (t) => { stand("staffs", t, 100); for (const [g, d] of [["staffL", 1], ["staffR", 1]]) lightRun(g, t, D, C.g1, C.yel, { dir: d, crests: 2 }); });
pat(1, "near", "Staffs crossed", "Left head with right foot, then they change.", (t) => { both("staffX", t, D, 1, HIT, 100, C.g1); both("staffY", t, D, 1, OFF, 100, C.lime); });
pat(1, "near", "Staffs and balls", "The change is twice as fast; S1 answers.", (t) => { both("staffX", t, D, 2, HIT, 100, C.lime); both("staffY", t, D, 2, OFF, 100, C.g2); ballsOddEven(t, C.yel, C.lime); });
pat(1, "near", "Endless river", "A 17 m crest runs along the whole infinity sign.", (t) => run("loop", t, D, around(BAR, 1, 1, RIVER, 85), C.lime, 45));
pat(1, "near", "River turns", "The crest runs back, two crests now.", (t) => run("loop", t, D, around(BAR, -1, 2, RIVER, 85), C.lime, 35));
pat(1, "near", "Rivers meet", "Crests run from both ends to the centre.", (t) => run("loop", t, D, meet(true), C.yel, 40));
pat(1, "near", "Rivers part", "And back out again.", (t) => run("loop", t, D, meet(false), C.yel, 40));
pat(1, "near", "Sign of light", "The infinity sign stands 12 m high; gold light runs along it.", (t) => { stand("loop", t, 60); lightRun("loop", t, D, C.lime, C.gold, { crests: 3 }); });
pat(1, "near", "Star points", "The star is high at its points.", (t) => { flow("star", t, D, hill(75, 100)); lightSwap("star", t, D, C.yel, C.gold); });
pat(1, "near", "Star runner", "Two crests race round the star.", (t) => run("star", t, D, around(BAR, 1, 2, RUNNER), C.yel, 20));
pat(1, "near", "Ripple", "Rings of water spread from the centre.", (t) => run("loop", t, D, ripple(85), C.yel, 40));
pat(1, "near", "Star and balls", "The triangles change places; S1 balls go round.", (t) => { both("triA", t, D, 2, HIT, 100, C.gold, 0.25); both("triB", t, D, 2, OFF, 100, C.yel, 0.25); ballRun(t, D, 1, 1, C.ww); });
pat(1, "near", "Hill", "The infinity sign climbs in steps to 20 m in the centre.", (t) => run("loop", t, D, { ...hill(100, 45), stairs: 5 }, C.gold, 40));
pat(1, "near", "Valley", "Now the sides are 20 m high and the centre low.", (t) => { flow("loop", t, D, hill(40, 100)); glow("loop", t, D, C.yel, 85); });
pat(1, "near", "Staffs run", "A crest of water runs along both staffs.", (t) => { for (const g of ["staffL", "staffR"]) run(g, t, D, around(2 * BEAT, 1, 1, [[0, 0.9], [0.05, 1], [0.4, 1], [0.45, 0], [0.9, 0], [1, 0.9]]), C.gold, 25); });
pat(1, "near", "Lean and sway", "The whole sign leans left, then right.", (t) => sway(t, 62, [[0, 0], [0.12, -24], [0.42, -24], [0.62, 24], [0.9, 24], [1, 0]], C.gold));
pat(1, "near", "Two jumps", "The whole sign jumps twice.", (t) => { jump("loop", t, 2, 90, C.gold); });
pat(1, "near", "Balls in gold", "S1 balls go round; they turn from white to gold.", (t) => { glow("tree", t, D, C.gold, 70); ballTurn(t, D, 1, C.ww, C.gold); stand("star", t, 75); glow("star", t, D, C.amb, 55); });
pat(1, "near", "Star middle", "The star jumps on every second beat.", (t) => { jump("star", t, 2, 100, C.amb); });
pat(1, "near", "Arms open", "The sign opens from the middle.", (t) => open(t, 68, [[0, 0], [0.2, 1], [0.7, 1], [0.95, 0.2], [1, 0]], 30, C.gold));
pat(1, "near", "Arms and light", "Staffs stand; white light runs up, the ring answers.", (t) => { stand("staffs", t, 100); for (const g of ["staffL", "staffR"]) lightRun(g, t, D, C.amb, C.ww, { crests: 1, beats: 1 }); ballAll("ring", t, D, 2, C.gold); });
pat(1, "near", "Drum strike", "Both staffs hit boom, tak, tak.", (t) => both("staffs", t, D, 4, BTT, 100, C.gold, 0.35));
pat(1, "near", "Drum left, right", "Left staff, right staff, in turn.", (t) => { both("staffL", t, D, 2, HIT, 100, C.gold, 0.25); both("staffR", t, D, 2, OFF, 100, C.red, 0.25); });
// bars 34–36
pat(1, "wide", "Left spears", "Five side blasts on the left, 27 m.", (t) => { glow("staffs", t, D, C.amb, 55); shot(["airL"], t, C.ww); });
pat(1, "wide", "Right spears", "Five side blasts on the right.", (t) => { glow("staffs", t, D, C.red, 55); shot(["airR"], t, C.ww); });
pat(1, "wide", "Left again", "The left spears once more; the star stands.", (t) => { glow("staffs", t, D, C.amb, 55); shot(["airL"], t, C.ww); stand("star", t, 80); glow("star", t, D, C.red, 60); });
pat(1, "near", "Shoulder left", "The sign leans to the left.", (t) => sway(t, 62, [[0, 0], [0.2, -25], [0.8, -25], [1, 0]], C.ww));
pat(1, "near", "Shoulder right", "And to the right, in red.", (t) => sway(t, 62, [[0, 0], [0.2, 25], [0.8, 25], [1, 0]], C.red));
pat(1, "near", "Stamp", "Star triangles change places on the beat.", (t) => { both("triA", t, D, 2, HIT, 100, C.red, 0.25); both("triB", t, D, 2, OFF, 100, C.ww, 0.25); });
pat(1, "near", "River in gold", "A 17 m crest runs along the sign.", (t) => run("loop", t, D, around(BAR, 1, 2, RIVER, 85), C.gold, 35));
pat(1, "near", "Ring and star light", "Star 9 m, S1 balls odd and even; the star changes colour.", (t) => { stand("star", t, 90); lightSwap("star", t, D, C.gold, C.red); ballsOddEven(t, C.ww, C.gold); });
pat(1, "near", "Small hill", "The centre of the sign grows.", (t) => { flow("loop", t, D, hill(95, 42)); glow("loop", t, D, C.amb, 75); });
pat(2, "arch", "Rainbows", "The centre arch and the two side rainbows. S1 balls go round under them.", (t, d) => { glow("tree", t, d, C.gold, 85); arches("cs", t, d, [C.ww, C.gold]); ballRun(t, D, 1, 1, C.ww); ballTurn(t + D, D, -1, C.ww, C.red); });
pat(1, "near", "Balls together", "All S1 balls open twice, white and red.", (t) => { glow("tree", t, D, C.gold, 85); ballAll("ring", t, D, 2, C.red); });
pat(1, "near", "Crossed sticks", "A few jets cross like sticks: white and red, clear to see.", (t) => sticks(t, 0, C.ww, C.red));
pat(1, "near", "Sticks change", "Other jets cross; the colours change sides.", (t) => sticks(t, 2, C.red, C.gold));
pat(1, "near", "Staffs flash", "Staffs 12 m; gold and red change along them.", (t) => { stand("staffs", t, 100); lightSwap("staffX", t, D, C.gold, C.red); lightSwap("staffY", t, D, C.red, C.gold); });
pat(1, "near", "Two runners", "Two crests race round the star.", (t) => run("star", t, D, around(BAR, 1, 2, RUNNER), C.amb, 20));
pat(1, "near", "Runners turn", "They run back; S1 balls go the other way.", (t) => { run("star", t, D, around(BAR, -1, 2, RUNNER), C.red, 20); ballRun(t, D, 1, 1, C.ww); });
pat(1, "near", "Stamping feet", "Triangles change on every tak.", (t) => { both("triA", t, D, 4, HIT, 100, C.red, 0.3); both("triB", t, D, 4, OFF, 100, C.gold, 0.3); });
pat(1, "near", "Feet and staffs", "Star and staffs stamp in turn.", (t) => { both("star", t, D, 2, HIT, 100, C.red, 0.2); both("staffs", t, D, 2, OFF, 100, C.ww, 0.2); });
pat(1, "near", "Men bow", "Left staff stands, the whole sign bows right.", (t) => { both("staffL", t, D, 1, STAND, 100, C.ww); sway(t, 58, [[0, 0], [0.25, 26], [0.75, 26], [1, 0]], C.gold); });
pat(1, "near", "Women answer", "Right staff stands, the whole sign bows back.", (t) => { both("staffR", t, D, 1, STAND, 100, C.red); sway(t, 58, [[0, 0], [0.25, -26], [0.75, -26], [1, 0]], C.amb); });
pat(1, "near", "They meet", "The sign closes like two hands, 18 m in the centre.", (t) => { flow("loop", t, D, hill(90, 60)); fan("loop", t, D, BAR, [[0, 0], [0.25, -1], [0.7, -1], [0.95, 0], [1, 0]], 32); glow("loop", t, D, C.gold, 75); });
pat(1, "near", "Hands open", "And opens.", (t) => open(t, 72, [[0, 0], [0.25, 1], [0.75, 1], [1, 0]], 26, C.ww));
pat(1, "frame", "Frame and star", "Edge up once, the star jumps twice.", (t) => { both("edge", t, D, 1, FRAME, 100, C.amb, 0.4); jump("star", t, 2, 100, C.ww); });
pat(1, "frame", "Frame and staffs", "Edge up, then staffs up.", (t) => { both("edge", t, D, 1, J2, 100, C.ww, 0.4); both("staffs", t, D, 1, [[0, 0], [0.48, 0], [0.5, 1], [0.9, 1], [0.93, 0], [1, 0]], 100, C.red, 0.4); });
pat(1, "near", "Red balls", "S1 balls go round, white to red.", (t) => { ballTurn(t, D, -1, C.ww, C.red); stand("star", t, 80); lightRun("star", t, D, C.amb, C.ww, { crests: 1 }); });
pat(1, "near", "Stairs up", "Steps climb to 20 m in the centre.", (t) => run("loop", t, D, { ...hill(100, 42), stairs: 5 }, C.gold, 40));
pat(1, "near", "Stairs out", "The steps climb at the sides.", (t) => run("loop", t, D, { ...hill(42, 100), stairs: 5 }, C.amb, 40));
pat(1, "near", "Fast ripple", "Quick rings spread from the centre.", (t) => run("loop", t, D, ripple(90, 1.5), C.gold, 35));
pat(1, "near", "Light on the wall", "The sign stands 14 m high; red light runs along it.", (t) => { stand("loop", t, 70); lightRun("loop", t, D, C.gold, C.red, { crests: 3, beats: 1.5 }); });
pat(1, "near", "Deep valley", "20 m at the sides; the star stands in the valley.", (t) => { flow("loop", t, D, hill(38, 100)); glow("loop", t, D, C.amb, 75); stand("star", t, 75); glow("star", t, D, C.ww, 75); });
pat(1, "near", "Spiral", "The star climbs round the circle.", (t) => run("star", t, D, around(BAR, 1, 1, [[0, 0.75], [0.9, 1], [0.93, 0.75], [1, 0.75]]), C.ww, 30));
pat(1, "near", "Spiral back", "The other way, with red balls.", (t) => { run("star", t, D, around(BAR, -1, 1, [[0, 0.75], [0.9, 1], [0.93, 0.75], [1, 0.75]]), C.gold, 30); ballRun(t, D, 1, 1, C.red); });
pat(1, "near", "Staffs race", "Water runs along both staffs.", (t) => { for (const g of ["staffL", "staffR"]) run(g, t, D, around(2 * BEAT, 1, 1, [[0, 0.9], [0.05, 1], [0.4, 1], [0.45, 0], [0.9, 0], [1, 0.9]]), C.ww, 25); });
pat(1, "near", "Staffs race back", "Back, in red; S1 balls answer.", (t) => { for (const g of ["staffL", "staffR"]) run(g, t, D, around(2 * BEAT, -1, 1, [[0, 0.9], [0.05, 1], [0.4, 1], [0.45, 0], [0.9, 0], [1, 0.9]]), C.red, 25); ballsOddEven(t, C.ww, C.gold); });
pat(1, "near", "Three drums", "Ring, star and staffs on the drum.", (t) => { both("star", t, D, 2, HIT, 100, C.gold, 0.2); both("staffs", t, D, 2, OFF, 100, C.red, 0.2); });
pat(1, "near", "The wall jumps", "Every jet of the sign jumps to 20 m.", (t) => jump("loop", t, 1, 100, C.ww));
pat(1, "near", "Wall and staffs", "The staffs answer the wall.", (t) => { both("loop", t, D, 1, [[0, 0], [0.02, 1], [0.3, 1], [0.34, 0], [1, 0]], 92, C.ww, 0.4); both("staffs", t, D, 1, [[0, 0], [0.48, 0], [0.5, 1], [0.9, 1], [0.93, 0], [1, 0]], 100, C.gold, 0.3); });
pat(1, "near", "Double jump", "Two jumps in one bar.", (t) => jump("loop", t, 2, 90, C.gold));
// The song stops at 3:47.1: the last jump falls into the dark.
pat(1, "near", "Last jump", "One last jump, then all goes dark.", (t) => { beat("loop", t, 1.9 * BEAT, 1, [[0, 0], [0.04, 1], [0.5, 1], [0.56, 0], [1, 0]], 100); glow("loop", t, 227.1 - t + LEAD, C.ww, 100); });
// bars 74–78. All five centre blasts together every time (client). They fire twice 6.15 s apart (74-76 and 104-106), but the
// OASE AirNozzle 50 E data sheet says 25 s to refill: the real plant needs a faster refill or a second set.
pat(1, "wide", "UTUBAA", "All five centre blasts together, 30 m, alone.", (t) => shot(["airC"], t, C.ww));
pat(1, "wide", "Echo", "S1 balls run round in gold under the falling water.", (t) => { glow("tree", t, D, C.gold, 90); ballRun(t, D, 1, 1, C.gold); });
pat(2, "low", "The house", "Five centre blasts through the arch; then the outer rainbows join.", (t, d) => { glow("tree", t, d, C.gold, 95); shot(["airC"], t, C.ww); arches("cs", t, d, [C.gold, C.ww]); arches("o", t + D, D, [C.ww]); ballTurn(t + D, D, 1, C.ww, C.gold); });
pat(1, "frame", "Frame and balls", "The edge jumps twice, the balls open inside it, the star stands.", (t) => { both("edge", t, D, 2, J2, 100, C.ww, 0.4); ballAll("ring", t, D, 2, C.gold); stand("star", t, 78); glow("star", t, D, C.amb, 60); });
pat(1, "frame", "The frame jumps", "Edge and star jump in turn.", (t) => { both("edge", t, D, 2, J2, 100, C.ww, 0.4); both("star", t, D, 2, OFF, 100, C.red, 0.2); });
pat(1, "frame", "Frame, then staffs", "Edge up, staffs down, then they change.", (t) => { both("edge", t, D, 2, J2, 100, C.amb, 0.4); both("staffs", t, D, 2, OFF, 100, C.red, 0.3); });
pat(1, "frame", "Frame of light", "The staffs stand; light runs round the whole edge without water.", (t) => { lightRun("edge", t, D, C.amb, C.ww, { crests: 4 }); stand("staffs", t, 100); lightSwap("staffs", t, D, C.red, C.gold); });
pat(1, "near", "The caller", "The sign calls from its centre, 19 m high.", (t) => run("loop", t, D, drawn([[0, 0.4], [0.04, 1], [0.5, 1], [0.58, 0.4], [1, 0.4]], { path: "from-point", origin: "centre", period: BAR, crests: 0.12, high: 95 }), C.red, 40));
pat(1, "near", "The crowd", "Star and S1 answer together.", (t) => { both("star", t, D, 2, HIT, 100, C.ww, 0.3); ballAll("ring", t, D, 2, C.gold); });
pat(1, "near", "Caller again", "He calls from the sides.", (t) => run("loop", t, D, drawn([[0, 0.4], [0.04, 1], [0.5, 1], [0.58, 0.4], [1, 0.4]], { path: "from-point", origin: "centre", inward: true, period: BAR, crests: 0.12, high: 95 }), C.amb, 40));
pat(1, "near", "Crowd with staffs", "Staffs and star answer.", (t) => { both("staffs", t, D, 2, HIT, 100, C.red, 0.3); both("star", t, D, 2, OFF, 100, C.ww, 0.3); });
pat(1, "near", "Chase", "The crest runs one way, the balls the other.", (t) => { run("loop", t, D, around(BAR, -1, 2, RIVER, 85), C.amb, 35); ballRun(t, D, 1, 1, C.ww); });
pat(1, "near", "Arms wide", "The sign opens wide.", (t) => open(t, 72, [[0, 0], [0.2, 1], [0.75, 1], [1, 0]], 32, C.red));
pat(1, "near", "Lights on the star", "The star stands 10 m high; white light runs round it fast.", (t) => { stand("star", t, 100); lightRun("star", t, D, C.red, C.ww, { crests: 3, beats: 1.5 }); });
pat(1, "near", "Shoulder dance", "Left, right, quick.", (t) => sway(t, 60, [[0, 0], [0.1, -22], [0.24, -22], [0.38, 22], [0.5, 22], [0.62, -22], [0.74, -22], [0.88, 22], [1, 0]], C.ww));
pat(1, "near", "Last ball", "One last turn of S1 balls before the stop.", (t) => { glow("tree", t, D, C.gold, 90); ballRun(t, D * 0.96, 1, -1, C.gold); });
pat(1, "near", "Stop", "Only the gold tree stays while the drums stop.", (t) => glow("tree", t, D, C.gold, 95));
pat(1, "near", "Lion crouches", "The sign shakes at 8 m, in red.", (t) => { both("loopA", t, D, 4, HIT, 40, C.red, 0.4); both("loopB", t, D, 4, OFF, 40, C.red, 0.4); });
pat(1, "near", "Lion waits", "The staffs stand; red light runs along them.", (t) => { stand("staffs", t, 100); for (const g of ["staffL", "staffR"]) lightRun(g, t, D, C.amb, C.red, { crests: 2, beats: 1 }); });
pat(1, "wide", "Lion jumps", "Ten side blasts, 27 m; the sign jumps.", (t) => { shot(["airL", "airR"], t, C.ww); jump("loop", t, 1, 90, C.red); });
pat(1, "wide", "Lion opens", "The sign opens.", (t) => open(t, 75, [[0, 0], [0.25, 1], [0.8, 1], [1, 0]], 26, C.red));
pat(1, "wide", "Lion jumps again", "Ten side blasts again; the star stands.", (t) => { shot(["airL", "airR"], t, C.ww); stand("star", t, 90); glow("star", t, D, C.gold, 75); });
pat(1, "near", "The mane", "The sign fans out like a mane.", (t) => open(t, 64, [[0, 0.2], [0.25, 1], [0.5, 0.4], [0.75, 1], [1, 0.2]], 32, C.gold));
// The song stops at 5:03 for 0.8 s: the water drops with it and comes back.
pat(1, "near", "Mane stops", "Star and staffs drop with the music and come back.", (t) => { const a = (303 - t) / D, b = (303.8 - t) / D, M = [[0, 0], [0.01, 1], [a, 1], [a + 0.02, 0], [b, 0], [b + 0.02, 1], [0.98, 1], [1, 0]]; both("star", t, D, 1, M, 100, C.gold, 0.1); both("staffs", t, D, 1, M, 100, C.red, 0.1); });
pat(1, "frame", "The frame calls", "Edge up once; the staffs answer.", (t) => { both("edge", t, D, 1, J2, 100, C.amb, 0.5); both("staffs", t, D, 1, [[0, 0], [0.48, 0], [0.5, 1], [0.9, 1], [0.93, 0], [1, 0]], 100, C.ww, 0.3); });
pat(1, "frame", "Frame and star again", "Edge and star jump together twice.", (t) => { both("edge", t, D, 2, J2, 100, C.ww, 0.4); jump("star", t, 2, 100, C.red); });
pat(1, "near", "Star answers", "The star jumps, white then red.", (t) => { beat("star", t, D, 2, J2, 100); lightSwap("star", t, D, C.ww, C.red, 1); });
pat(1, "near", "Balls answer again", "S1 balls odd and even, the staffs stand.", (t) => { ballsOddEven(t, C.ww, C.red); stand("staffs", t, 100); glow("staffs", t, D, C.gold, 65); });
pat(1, "near", "The shield", "Star, S1 and staffs make a shield.", (t) => { stand("ring", t, 100); glow("ring", t, D, C.red, 90); stand("star", t, 85); glow("star", t, D, C.gold, 80); stand("staffs", t, 100); glow("staffs", t, D, C.red, 80); });
pat(1, "wide", "All spears", "Fifteen blasts together: centre 30 m, sides 27 m.", (t) => shot(["airC", "airL", "airR"], t, C.ww));
pat(1, "wide", "Red echo", "S1 balls run under the falling water.", (t) => { ballTurn(t, D, 1, C.ww, C.red); glow("tree", t, D, C.gold, 90); });
pat(2, "low", "House of all", "The peak: five centre blasts, all six rainbows, star and red balls.", (t, d) => { shot(["airC"], t, C.ww); arches("cso", t, d, [C.gold, C.ww]); both("star", t + D, D, 2, HIT, 78, C.amb, 0.35); ballRun(t, d, 2, 1, C.red); });
pat(1, "near", "Last dance", "Sign, staffs and S1 once more together.", (t) => { open(t, 70, [[0, 0], [0.2, 1], [0.75, 1], [1, 0]], 28, C.gold); stand("staffs", t, 100); glow("staffs", t, D, C.red, 75); ballAll("ring", t, D, 2, C.ww); });
pat(2, "near", "Dancers leave", "The S1 jets go out one after another.", (t, d) => { glow("tree", t, d, C.gold, 90);
  const ids = SG.find((g) => g.id === "ringOut").memberFixtureIds;
  ids.forEach((id, i) => { const g = `ringOut${i + 1}`, n = Math.max(0.5, ((i + 1) / ids.length) * (d - 0.4)); pairG(g, `Ring jet ${i + 1}`, [byId.get(id)]); beat(g, t, n, 1, [[0, 0], [0.01, 1], [0.95, 1], [0.97, 0], [1, 0]], 100); glow(g, t, n + 0.5, C.ww, 85); }); });
pat(1, "near", "Gold tree", "Only the tree. Its light changes from gold to amber.", (t) => { glowBeat("tree", t, D, 1, [[0, 1], [0.5, 0.9], [1, 0.2]], C.gold); glow("tree", t, D, C.amb, 60); });
pat(2, "near", "Last light", "The tree goes dark, the roots last.", (t, d) => { const per = d * 2 + 2;
  lights.push(base("tree", `${P} · light`, t - LEAD, d + LEAD, { effect: "field", color: C.amb, field: { ...drawn([[0, 0], [0.001, 1], [0.44, 1], [0.48, 0], [1, 0]], { path: "around", period: per, direction: -1, crests: (d * 0.8) / per, offset: 0 }), high: 85 } })); });

// The cone of S1 stays closed (a thin column) whenever no pattern opens it.
{ let from = 0;
  const cones = water.filter((w) => w.attribute === "fan_angle").map((w) => [w.start, w.start + w.duration]).sort((a, b) => a[0] - b[0]);
  P = "S1"; for (const [a, b] of [...cones, [END, END]]) { if (a - from > 0.05) water.push(base("ring", "S1 · closed cone", from, a - from, { effect: "static", attribute: "fan_angle", intensity: 0 })); from = Math.max(from, b); } }

// Lamps stay on for the water still falling after a pattern, unless the same lamps have a new cue.
const membersOf = new Map(SG.map((g) => [g.id, new Set(g.memberFixtureIds)]));
const TAIL = BEAT;
for (const a of lights.slice()) {
  if (a.start < 0) { a.duration = r3(a.duration + a.start); a.start = 0; }
  const end = a.start + a.duration, me = membersOf.get(a.groupId);
  if (Math.abs(end - 227.1) < 0.3 || /blast|rainbow/.test(a.name)) continue;      // the song stops: all dark
  const next = lights.some((b) => b !== a && b.start + b.duration > end + 0.1 && b.start < end + TAIL && [...membersOf.get(b.groupId)].some((id) => me.has(id)));
  if (!next && (a.effect === "static" || (a.effect === "field" && a.field.path !== "together"))) a.duration = r3(a.duration + TAIL);      // one clip, off on the beat
  else if (!next) lights.push({ ...base(a.groupId, `${a.name} out`, end, TAIL, { effect: "curve", envelope: pts([[0, 1], [0.5, 0.8], [1, 0]]), intensity: 60, sampleRate: 12, ease: 0, color: a.color }) });
}

// ─── checks the client's rules ──────────────────────────────────────────────
const fail = [];
PAT.forEach(([n, , a], i) => { if (n !== i + 1 || a !== (i ? PAT[i - 1][3] : 0)) fail.push(`pattern ${n} out of order`); });
if (PAT.at(-1)[3] !== 114) fail.push(`${PAT.at(-1)[3]} bars, not 114`);
if (PAT.some(([, , a, b]) => b - a > 2)) fail.push("a pattern is longer than two bars");
const last = new Map();
for (const s of shots.sort((a, b) => a.t - b.t)) { const wait = 6, p = last.get(s.group); if (p !== undefined && s.t - p < wait) fail.push(`${s.group} fires again after ${r3(s.t - p)} s`); else if (s.big && p !== undefined && s.t - p < 25) console.log(`note: centre blasts fire again after ${r3(s.t - p)} s (data sheet: 25 s)`); last.set(s.group, s.t); }
for (const w of water) { const g = lampGroup[w.groupId] ? w.groupId : null; if (g && /^edge$/.test(g) && (w.effect !== "curve" || w.spread)) fail.push("edge water must move together"); }

const studio = { ...proj.programmer.studio, groups: SG, recipes: [...water, ...lights].sort((a, b) => a.start - b.start), tempo: [{ time: 0, bpm: BPM }], legacyClips: [],
  markers: PAT.map(([n, name, a]) => ({ id: `p${n}`, time: r3(n === 1 ? 0 : at(a)), name: `${n} ${name}`, label: `${n} ${name}` })) };
const items = inventory(fixtures);
const { clips, issues } = compileStudio(studio, items);
if (issues.length) fail.push(...issues.slice(0, 8));
if (fail.length) { console.error("FAILED\n" + fail.join("\n")); process.exit(1); }
fs.writeFileSync(blastsPath, JSON.stringify(shots, null, 1));
const kinds = (l) => l.map((x) => [x.groupId]).length;
console.log(`${PAT.length} patterns · ${kinds(water)} water + ${kinds(lights)} light cues · ${clips.length} clips · ${shots.length} blast cues, ${shots.reduce((a, s) => a + s.n, 0)} shots`);
for (const [k, l] of Object.entries(RAIN)) console.log(`${k} rainbow: lean ${r3(l.lean)}°, top after ${r3(l.t)} s, lands ${r3(landing(l))} m out`);
if (!songPath) process.exit(0);

// Studio draws straight lines between the stored levels: levels already on the line are not stored.
const thin = (k) => { const out = [k[0], k[1]]; let i = 0;
  const on = (a, b) => { for (let q = a + 2; q < b; q += 2) if (Math.abs(k[a + 1] + (k[b + 1] - k[a + 1]) * (k[q] - k[a]) / (k[b] - k[a]) - k[q + 1]) > 0.25) return false; return true; };
  while (i < k.length - 2) { let n = i + 2; while (n + 2 < k.length && on(i, n + 2)) n += 2; out.push(k[n], k[n + 1]); i = n; } return out; };
if (!process.env.FULL_KEYS) for (const c of clips) if (c.keys) c.keys = thin(c.keys);

// ─── project ────────────────────────────────────────────────────────────────
const byTrack = new Map();
for (const c of clips) (byTrack.get(c.trackId) || byTrack.set(c.trackId, []).get(c.trackId)).push(c);
proj.timelineTracks = items.flatMap((it) => (it.tracks || []).map((t) => ({ id: t.id, fixtureId: it.id, deviceId: it.id, label: `${it.label} · ${String(t.type).replace(/_/g, " ")}`,
  type: t.type, color: t.color || "#65d9d0", muted: false, solo: false, clips: byTrack.get(t.id) || [] })));
const now = new Date().toISOString(), song = fs.readFileSync(songPath), songName = "Utubaa_with_Blasts.mp3";
const sha256 = crypto.createHash("sha256").update(song).digest("hex");
const asset = { ...proj.assetManifest.assets[0], name: songName, size: song.length, sha256 };
asset.packaged = packagedMemberName(asset);
proj.assetManifest = { ...proj.assetManifest, generatedAt: now, assets: [asset] };
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], audioDuration: END, notes: "Utubaa / Sherere, one look a bar. Blast sounds are mixed into the song.",
  audioFileReference: { name: songName, size: song.length, type: "audio/mpeg", path: null }, patternDefinitions: [{ id: "f1-utubaa", name: NAME, duration: END }] };
proj.show = { ...proj.show, id: "f1-utubaa-show", name: NAME, bpm: BPM, duration: END, loop: false };
proj.project = { ...proj.project, id: "project-f1-utubaa", name: NAME, revision: 1, createdAt: now, modifiedAt: now };
eng.name = NAME; proj.savedAt = now;
const { cx, cy } = poolCenter(eng.geometry, eng.params, eng.pool_type);
const W = (x, y, h) => ({ x: r3(x - cx), y: h, z: r3(y - cy) });
// Seen from the straight wall. Wide for the frame and the blasts, closer for the rest.
const VIEW = { wide: [W(0, 78, 27), W(0, 0, 9), 50], frame: [W(0, 72, 30), W(0, 2, 2), 54], near: [W(0, 54, 20), W(0, 0, 5), 48], high: [W(0, 46, 27), W(0, 1, 1), 48], low: [W(0, 62, 11), W(0, 0, 10.5), 50], arch: [W(0, 50, 22), W(0, 0, 6), 50] };
const useView = (n) => PAT[n - 1][4];
const keys = [];
PAT.forEach(([n, , a, b], i) => { const v = VIEW[useView(n)], s = i ? at(a) : 0, e = Math.min(END, at(b));
  const key = (t) => keys.push({ id: `cam-${keys.length + 1}`, t: r3(t), position: v[0], target: v[1], fov: v[2], roll: 0, ease: "smooth" });
  const prev = i ? useView(PAT[i - 1][0]) : null, nx = PAT[i + 1] ? useView(PAT[i + 1][0]) : null;
  if (prev !== useView(n)) key(s); if (nx !== useView(n)) key(e - 1.3); });
proj.render = { ...proj.render, environment: "night", cameraMode: "animated", activeCameraView: null, studioLook: true, includeMusic: true, bakeDuration: 352, cameraTrack: { enabled: true, keys },
  cameraViews: [{ id: "front", name: "Front, wide", position: VIEW.wide[0], target: VIEW.wide[1], fov: VIEW.wide[2] }, { id: "near", name: "Front, closer", position: VIEW.near[0], target: VIEW.near[1], fov: 50 },
    { id: "guest", name: "Front, guest height", position: W(0, 62, 4), target: W(0, 0, 11), fov: 55 }, ...proj.render.cameraViews.filter((c) => c.id === "plan")] };
fs.writeFileSync(out, createZip([{ name: "project.aqua", data: JSON.stringify(proj) }, { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) }, { name: asset.packaged, data: new Uint8Array(song) }]));
console.log(`→ ${out} · ${(fs.statSync(out).size / 1048576).toFixed(1)} MB · ${fixtures.length} fixtures`);
const mm = (x) => `${Math.floor(x / 60)}:${(x % 60).toFixed(1).padStart(4, "0")}`;
fs.writeFileSync(blastsPath.replace(/\.json$/, "") + "-score.json", JSON.stringify(PAT.map(([n, name, a, b, , what]) => ({ n, name, a: n === 1 ? 0 : r3(at(a)), b: r3(at(b)), time: `${mm(n === 1 ? 0 : at(a))} to ${mm(at(b))}`, what }))));
