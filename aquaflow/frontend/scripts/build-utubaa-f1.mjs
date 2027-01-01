// "Utubaa / Sherere" show for the F1 wide pool: the client's approved 45-pattern plan.
//   vite-node --root . scripts/build-utubaa-f1.mjs <pool.aquapkg> <out.aquapkg> <blasts.json> [song-with-blasts.mp3]
// Without the song it only writes <blasts.json> (shot times for mix-utubaa-blasts.py); with it, the package.
//
// Client rules: viewers stand at the straight wall (plan +y). Centre blasts 30 m, side blasts 27 m.
// Edge water (E1) is one frame: all 168 go up and down together, curved inward, 3 m at most.
// Rainbows as in the client's own film (from 1:20): they keep running. The centre pair meets at the top and
// makes one arch, 18 m high; the side pair (9 m) starts outside the infinity loop and flows in, 18 m long;
// a third, outer pair (7 m) joins later and lands at the feet of the side pair.
// S1 is a variation nozzle, as in the film: thin column, leaf, ball, one nozzle after the other round the ring.
// No running water under 7 m (the edge frame: 3 m at most). The infinity loop always plays as one sign.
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
const NAME = "F1 Utubaa Show - 45 Patterns";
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
for (const [g, h] of [["S3-1D", 20], ["S2-Run", 10], ["S4-Run", 8], ["S1-Var", 8]]) for (const f of of(g)) { f.engineering.jetHeightM = h; f.model.physics.designHeightM = h; }
// The variation nozzle: its cone opens from a thin column (fan_angle 0) to 76 degrees (100).
for (const f of of("S1-Var")) { f.type = f.model.type = "nozzle_vario_jet"; f.engineering = { ...f.engineering, nozzleStyle: "Variation nozzle (variable cone)", group: "Variation jet", sprayAngleDeg: 0, varioSpanDeg: 76, varioBall: true,
  heightNote: "8 m, as in the client's film. Flow and pressure above are the old 3 m catalogue values: take the real ones from the supplier." };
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
for (const [g, h] of [["S1", "0-8"], ["S2", "0-10"], ["S4", "0-8"]]) eng.equipment_schedule.find((r) => r.group === g).height_m = h;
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
const glowBeat = (g, t, d, cyc, env, color, high = 95) => lights.push(base(lampId(g), `${P} · light`, t - LEAD, d, { effect: "curve", cycles: cyc, envelope: pts(env), intensity: high, sampleRate: 25, ease: 0, color }));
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
  lights.push(base(lampId(g), `${P} · light`, t - LEAD, d, { effect: "curve", cycles: cyc, spread: 1, envelope: pts([[0, 1], [0.85, 1], [0.93, 0.15], [0.96, 0.15], [1, 1]]), intensity: 95, sampleRate: 25, ease: 0, color })); };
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
    lights.push(base(lampId(g), `${P} · light`, t - LEAD, 5.2, { effect: "curve", envelope: pts([[0, 1], [0.7, 0.9], [1, 0]]), intensity: 100, sampleRate: 20, ease: 0, color }));
    shots.push({ t: r3(t), group: g, n, big: !/^air[LR]$/.test(g), pan: g === "airL" ? -0.7 : g === "airR" ? 0.7 : 0 });
  }
};
/** Rainbows that keep running from t for d seconds; the lamps change colour bar by bar. */
const arches = (which, t, d, colors) => {
  for (const k of which) { const g = { c: "bowCentre", s: "bowSide", o: "bowOuter" }[k];
    water.push(base(g, `${P} · rainbow`, t, d - 0.5, { effect: "static", intensity: 100 }));
    const n = Math.round(d / BAR);
    for (let i = 0; i < n; i++) lights.push(base(lampId(g), `${P} · rainbow light`, t - LEAD + i * BAR, BAR, { effect: "static", intensity: 100, color: colors[i % colors.length] }));
    lights.push(base(lampId(g), `${P} · rainbow light out`, t - LEAD + d, 2.6, { effect: "curve", envelope: pts([[0, 1], [0.6, 0.8], [1, 0]]), intensity: 100, sampleRate: 20, ease: 0, color: colors[(n - 1) % colors.length] })); }
};
const q = (b, n = 4) => b / n;                                // beats → part of a bar
const HIT = [[0, 1], [0.5, 1], [0.58, 0], [0.97, 0], [1, 1]];   // on for the first half of each cycle
const OFF = [[0, 0], [0.5, 0], [0.54, 1], [0.97, 1], [1, 0]];   // on for the second half
const COMET = [[0, 0], [0.03, 1], [0.16, 0.85], [0.42, 0], [1, 0]];
// A wave along the whole infinity loop: the sign stands 7 m high everywhere, the crest runs through it.
const RIVER = [[0, 0.42], [0.05, 1], [0.2, 0.85], [0.5, 0.42], [1, 0.42]];
const around = (period, dir = 1, crests = 1, env = COMET, high = 100) => drawn(env, { path: "around", period, crests, direction: dir, high });
const bars = (a, b, fn) => { for (let k = a; k < b; k++) fn(k, at(k), k - a); };
const pat = (n, name, a, b, fn) => { P = `${String(n).padStart(2, "0")} ${name}`; PAT.push([n, name, a, b]); fn(at(a), (b - a) * BAR); };
const PAT = [];
/** Draw a list of lamps or jets on, one after the other, and keep them. */
const draw = (d, sweep, rise = 0.25) => { const per = d * 2 + 2; return drawn([[0, 0], [rise / per, 1], [0.7, 1], [0.72, 0], [1, 0]], { path: "around", period: per, crests: sweep / per }); };

// ─── the 45 patterns ────────────────────────────────────────────────────────
const e1 = LEAD;                                             // the first lamps start at 0:00
pat(1, "Roots", 0, 2, (t, d) => { lights.push(base("tree", `${P} · light`, 0, t + d - LEAD, { effect: "field", color: C.g1, field: { ...draw(d, d * 1.7, 0.6), high: 90 } })); });
pat(2, "Crown", 2, 4, (t, d) => { glow("tree", t, d, C.g1, 90); glowFlow("marks", t, d, draw(d, BAR, 0.5), C.g1, 0, 90); });
pat(3, "Walking ring", 4, 7, (t, d) => { glow("tree", t, d, C.g1, 65); bars(4, 7, (k, s, i) => ballRun(s, BAR, 1, i % 2 ? -1 : 1, C.g2)); });
pat(4, "Breathing ring", 7, 10, (t, d) => { glow("tree", t, d, C.g1, 35); ballAll("ringA", t, d, 3, C.g2); ballAll("ringB", t, d, 3, C.lime, 0.5); });
const FRAME = [[0, 0], [0.03, 1], [0.6, 1], [0.66, 0], [1, 0]];   // the whole edge up for the bar, down for its last beat
pat(5, "The frame wakes", 10, 12, (t, d) => { glow("tree", t, d, C.g1, 80); glow("edge", t, d, C.g2, 75); beat("edge", at(10), BAR, 1, FRAME, 70); beat("edge", at(11), BAR, 1, FRAME, 100); both("ring", t, d, 1, [[0, 0], [0.01, 1], [0.95, 1], [0.97, 0], [1, 0]], 100, C.lime); });
pat(6, "The frame rises", 12, 14, (t, d) => { glow("edge", t, d, C.g2, 95); bars(12, 14, (k, s) => beat("edge", s, BAR, 1, FRAME, 100)); ballAll("ring", t, d, 4, C.lime); });
pat(7, "Staff grows", 14, 17, (t) => {
  run("staffL", t, BAR, { ...draw(BAR, BAR * 0.7, 0.15) }, C.g1, 0); glow("staffR", t, BAR, C.g1, 30);
  run("staffR", at(15), BAR, { ...draw(BAR, BAR * 0.7, 0.15) }, C.g1, 0); glow("staffL", at(15), BAR, C.g1, 30);
  both("staffL", at(16), BAR, 2, HIT, 100, C.g2); both("staffR", at(16), BAR, 2, OFF, 100, C.g2); });
pat(8, "Staffs crossed", 17, 21, (t, d) => { both("staffX", t, d, 4, HIT, 100, C.g1); both("staffY", t, d, 4, OFF, 100, C.lime);
  both("ringA", t, d, 4, OFF, 100, C.lime, 0.1); both("ringB", t, d, 4, HIT, 100, C.lime, 0.1); });
pat(9, "Endless river", 21, 24, () => bars(21, 24, (k, s, i) => run("loop", s, BAR, around(BAR, i % 2 ? -1 : 1, 1, RIVER, 85), C.lime, 45)));
const meet = (inward) => drawn(RIVER, { path: "from-point", origin: "centre", inward, period: BAR, crests: 0.8, high: 90 });
pat(10, "Two rivers meet", 24, 27, () => bars(24, 27, (k, s, i) => run("loop", s, BAR, meet(i % 2 === 0), i ? C.yel : C.lime, 45)));
pat(11, "Star opens", 27, 29, () => bars(27, 29, (k, s, i) => { flow("star", s, BAR, drawn([[0, 0], [0.06, 1], [0.66, 1], [0.72, 0], [1, 0]], { path: "together", period: BAR, origin: "centre", low: 0, high: i ? 100 : 70, lowFar: 0, highFar: i ? 70 : 100 }));
  glowFlow("star", s, BAR, drawn([[0, 0], [0.05, 1], [0.7, 1], [0.95, 0.3], [1, 0.3]], { path: "from-point", origin: "centre", inward: i === 1, period: BAR, crests: 0.2 }), C.yel, 12); }));
const ripple = (high) => drawn([[0, 0.42], [0.12, 1], [0.35, 0.7], [0.6, 0.42], [1, 0.42]], { path: "from-point", origin: "centre", period: 2 * BEAT, crests: 1.5, high });
pat(12, "Ripple", 29, 32, (t, d) => { run("loop", t, d, ripple(85), C.yel, 40); glowFlow("star", t, d, ripple(100), C.gold, 10); });
const BTT = [[0, 1], [0.17, 1], [0.2, 0.15], [0.35, 0.15], [0.37, 0.9], [0.48, 0.9], [0.52, 0.15], [0.7, 0.15], [0.73, 0.9], [0.84, 0.9], [0.88, 0], [0.97, 0], [1, 1]];   // boom, tak, tak inside two half beats
pat(13, "Drum strike", 32, 34, () => { both("staffs", at(32), BAR, 4, BTT, 100, C.gold, 0.35); both("staffL", at(33), BAR, 2, HIT, 100, C.gold, 0.25); both("staffR", at(33), BAR, 2, OFF, 100, C.amb, 0.25); });
pat(14, "Spears left, right", 34, 37, (t, d) => { glow("staffs", t, d, C.amb, 60); shot(["airL"], at(34), C.ww); shot(["airR"], at(35), C.ww); shot(["airL"], at(36), C.ww); });
pat(15, "Shoulder lean", 37, 40, (t, d) => { beat("loop", t, d, 1, [[0, 0], [0.01, 1], [0.97, 1], [1, 0]], 60); lean("loop", t, d, 3, [[0, 0], [0.13, -26], [0.45, -26], [0.63, 26], [0.92, 26], [1, 0]]); glow("loop", t, d, C.ww, 90); });
pat(16, "Open arms", 40, 43, (t, d) => { beat("loop", t, d, 1, [[0, 0], [0.01, 1], [0.96, 1], [1, 0]], 68); fan("loop", t, d, BAR, [[0, 0], [0.16, 1], [0.6, 1], [0.8, 0.1], [1, 0]], 34);
  glow("loop", t, d, C.gold, 85); glowBeat("ring", t, d, 6, HIT, C.ww, 90); });
pat(17, "Morning star", 43, 46, (t, d) => { glow("tree", t, d, C.gold, 85); arches("cs", t, d, [C.ww, C.gold, C.gold]); bars(43, 46, (k, s, i) => ballRun(s, BAR, 1, i % 2 ? -1 : 1, C.ww)); });
pat(18, "Crossed sticks", 46, 49, (t, d) => { const X = [[0, 0], [0.14, 28], [0.44, 28], [0.64, -28], [0.94, -28], [1, 0]];
  for (const [g, s, c] of [["loopA", 1, C.ww], ["loopB", -1, C.amb]]) { beat(g, t, d, 1, [[0, 0], [0.01, 1], [0.97, 1], [1, 0]], 60); lean(g, t, d, 3, X.map(([x, a]) => [x, a * s])); glow(g, t, d, c, 85); } });
const RUNNER = [[0, 0.7], [0.03, 1], [0.15, 0.95], [0.4, 0.7], [1, 0.7]];
pat(19, "Two runners", 49, 51, (t, d) => { bars(49, 51, (k, s, i) => run("star", s, BAR, around(BAR, i ? -1 : 1, 2, RUNNER), C.amb, 20)); ballRun(t, d, 2, 1, C.ww); });
pat(20, "Stamping feet", 51, 53, (t, d) => { both("triA", t, d, 4, HIT, 100, C.red, 0.3); both("triB", t, d, 4, OFF, 100, C.red, 0.3); both("ringA", t, d, 4, OFF, 100, C.ww, 0.2); both("ringB", t, d, 4, HIT, 100, C.ww, 0.2); });
const BOW = (s) => [[0, 0], [0.12, 0], [0.35, 28 * s], [0.62, 28 * s], [0.88, 0], [1, 0]];
const STAND = [[0, 0], [0.01, 1], [0.95, 1], [0.97, 0], [1, 0]];
pat(21, "Men bow", 53, 56, (t, d) => { both("staffL", t, d, 1, STAND, 100, C.ww); glow("staffR", t, d, C.red, 65); beat("loop", t, d, 1, STAND, 58); lean("loop", t, d, 3, BOW(1)); glow("loop", t, d, C.gold, 85); });
pat(22, "Women answer", 56, 58, (t, d) => { both("staffR", t, d, 1, STAND, 100, C.red); glow("staffL", t, d, C.ww, 60); beat("loop", t, d, 1, STAND, 58); lean("loop", t, d, 2, BOW(-1)); glow("loop", t, d, C.amb, 85); });
pat(23, "They meet", 58, 60, (t, d) => { flow("loop", t, d, drawn([[0, 0], [0.01, 1], [0.9, 1], [0.95, 0], [1, 0]], { path: "together", period: d, origin: "centre", low: 0, high: 90, highFar: 60 }));
  fan("loop", t, d, BAR, [[0, 0], [0.2, -1], [0.65, -1], [0.95, 0], [1, 0]], 36); glow("loop", t, d, C.gold, 85); glow("staffL", t, d, C.ww, 55); glow("staffR", t, d, C.red, 55); });
pat(24, "Stairs", 60, 64, (t, d) => { bars(60, 64, (k, s, i) => run("loop", s, BAR, { ...drawn([[0, 0.65], [0.04, 1], [0.5, 1], [0.58, 0.65], [1, 0.65]], { path: "from-point", origin: "centre", inward: i % 2 === 0, period: BAR, crests: 0.35, high: 100, highFar: 56 }), stairs: 5, lowFar: 0 }, C.gold, 12));
  both("ring", t, d, 8, HIT, 100, C.ww, 0.15); });
pat(25, "Valley", 64, 67, (t, d) => { flow("loop", t, d, drawn([[0, 0], [0.04, 1], [0.7, 1], [0.76, 0], [1, 0]], { path: "together", period: BAR, origin: "centre", low: 0, high: 40, lowFar: 0, highFar: 100 }));
  glow("loop", t, d, C.amb, 85); glowBeat("star", t, d, 6, HIT, C.ww, 85); });
const SAW = [[0, 0.1], [0.9, 1], [0.93, 0.05], [1, 0.1]];
pat(26, "Spiral", 67, 70, (t, d) => { run("star", t, d, around(BAR, 1, 1, [[0, 0.7], [0.9, 1], [0.93, 0.7], [1, 0.7]]), C.ww, 30); ballRun(t, d, 3, -1, C.red); });
pat(27, "The wall jumps", 70, 74, () => { const J = [[0, 0], [0.02, 1], [0.24, 1], [0.27, 0], [1, 0]];
  beat("loop", at(70), 2 * BAR, 2, J, 100); beat("loop", at(72), BAR, 2, [[0, 0], [0.04, 1], [0.48, 1], [0.54, 0], [1, 0]], 90); beat("loop", at(73), 1.9 * BEAT, 1, [[0, 0], [0.04, 1], [0.5, 1], [0.56, 0], [1, 0]], 100);
  glow("loop", at(70), 3 * BAR, C.ww, 95); glow("loop", at(73), 227.1 - at(73) + LEAD, C.ww, 100); });
pat(28, "UTUBAA", 74, 76, () => shot(["airC"], at(74), C.ww));
pat(29, "The house", 76, 79, (t, d) => { glow("tree", t, d, C.gold, 95); shot(["airC"], t, C.ww); arches("cs", t, d, [C.gold, C.ww, C.amb]); arches("o", at(77), 2 * BAR, [C.ww, C.amb]); ballRun(at(77), 2 * BAR, 2, 1, C.gold); });
pat(30, "The frame jumps", 79, 81, (t, d) => { glow("edge", t, d, C.ww, 95); beat("edge", t, d, 4, [[0, 0], [0.03, 1], [0.45, 1], [0.5, 0], [1, 0]], 100); ballAll("ring", t, d, 4, C.gold); });
pat(31, "Frame and staffs", 81, 84, (t, d) => { both("edge", t, d, 3, [[0, 0], [0.02, 1], [0.44, 1], [0.48, 0], [1, 0]], 100, C.amb, 0.4); both("staffs", t, d, 3, [[0, 0], [0.5, 0], [0.52, 1], [0.94, 1], [0.97, 0], [1, 0]], 100, C.red, 0.5); });
const CALL = (high) => drawn([[0, 0.4], [0.04, 1], [0.5, 1], [0.58, 0.4], [1, 0.4]], { path: "from-point", origin: "centre", period: BAR, crests: 0.12, high });
pat(32, "The caller", 84, 86, (t, d) => { run("loop", at(84), BAR, CALL(95), C.red, 40); run("loop", at(85), BAR, CALL(95), C.amb, 40); glow("star", t, d, C.ww, 50); });
pat(33, "The crowd", 86, 88, (t, d) => { both("star", t, d, 4, HIT, 100, C.ww, 0.3); both("ring", t, d, 4, HIT, 100, C.gold, 0.3); glow("loop", t, d, C.red, 35); });
pat(34, "Chase", 88, 90, (t, d) => { ballRun(t, d, 2, 1, C.ww); run("loop", t, d, around(BAR, -1, 2, RIVER, 85), C.amb, 40); });
pat(35, "Stop", 90, 92, (t, d) => glow("tree", t, d, C.gold, 95));
pat(36, "Lion crouches", 92, 94, (t, d) => { both("loopA", t, d, 8, HIT, 38, C.red, 0.5); both("loopB", t, d, 8, OFF, 38, C.red, 0.5); both("staffs", t, d, 1, STAND, 100, C.amb); });
pat(37, "Lion jumps", 94, 97, (t, d) => { beat("loop", t, d, 3, [[0, 0], [0.03, 1], [0.4, 1], [0.46, 0], [1, 0]], 93); fan("loop", t, d, BAR, [[0, 0], [0.04, 0], [0.3, 1], [0.5, 1], [0.9, 0], [1, 0]], 24); glow("loop", t, d, C.red, 95);
  shot(["airL", "airR"], at(94), C.ww); shot(["airL", "airR"], at(96), C.ww); });
// The song stops at 5:03 for 0.8 s: the water drops with it and comes back.
pat(38, "The mane", 97, 99, (t, d) => { const a = 303 - t, b = 303.8 - t, M = [[0, 0], [0.01, 1], [a / d, 1], [a / d + 0.01, 0], [b / d, 0], [b / d + 0.01, 1], [0.97, 1], [1, 0]];
  both("star", t, d, 1, M, 100, C.gold); beat("loop", t, d, 1, M, 60); fan("loop", t, d, BAR, [[0, 0.2], [0.2, 1], [0.5, 0.4], [0.75, 1], [1, 0.2]], 36); glow("loop", t, d, C.amb, 85); });
pat(39, "The frame calls", 99, 101, (t, d) => { both("edge", t, d, 1, [[0, 0], [0.015, 1], [0.45, 1], [0.48, 0], [1, 0]], 100, C.amb, 0.5); glow("star", t, d, C.ww, 50); ballAll("ring", t, d, 2, C.ww); });
pat(40, "Star answers", 101, 103, (t, d) => { glow("edge", t, d, C.amb, 50); both("star", at(101), BAR, 2, HIT, 100, C.ww, 0.3); both("star", at(102), BAR, 2, HIT, 100, C.red, 0.3); });
pat(41, "The shield", 103, 104, (t, d) => { both("ring", t, d, 1, STAND, 100, C.red); both("star", t, d, 1, STAND, 80, C.gold); both("staffs", t, d, 1, STAND, 100, C.red); });
// The client wants all five centre blasts together every time. They fire twice 6.15 s apart (28-29 and 42-43), but the
// OASE AirNozzle 50 E data sheet says 25 s to refill: the real plant needs a faster refill or a second set.
pat(42, "All spears", 104, 106, (t) => shot(["airC", "airL", "airR"], t, C.ww));
// As the film from 1:25: all six rainbows run, the five blasts go up through the arch, the star and the balls play inside.
pat(43, "House of all", 106, 109, (t, d) => { shot(["airC"], t, C.ww); arches("cso", t, d, [C.gold, C.ww, C.amb]); both("star", at(107), 2 * BAR, 4, HIT, 75, C.amb, 0.35); ballRun(t, d, 3, 1, C.red); });
pat(44, "Dancers leave", 109, 111, (t, d) => { glow("tree", t, d, C.gold, 90); const per = d * 2 + 2, off = (x) => drawn([[0, 0], [0.005, 1], [x, 1], [x + 0.02, 0], [1, 0]], { path: "together", period: per });
  ringOut(t, d, off); });
function ringOut(t, d) {                                     // one jet after another goes down, the front ones first
  const ids = SG.find((g) => g.id === "ringOut").memberFixtureIds;
  ids.forEach((id, i) => { const g = `ringOut${i + 1}`, n = Math.max(0.5, ((i + 1) / ids.length) * (d - 0.4)); pairG(g, `Ring jet ${i + 1}`, [byId.get(id)]); beat(g, t, n, 1, STAND, 100); glow(g, t, n + 0.5, C.ww, 85); });
}
pat(45, "Last light", 111, 114, (t, d) => { const per = d * 2 + 2;   // the crown goes dark first, the roots last
  lights.push(base("tree", `${P} · light`, t - LEAD, d + LEAD, { effect: "field", color: C.amb, field: { ...drawn([[0, 0], [0.001, 1], [0.44, 1], [0.48, 0], [1, 0]], { path: "around", period: per, direction: -1, crests: (d * 0.8) / per, offset: 0 }), high: 85 } })); });
void e1; void q; void TAK1;

// The cone of S1 stays closed (a thin column) whenever no pattern opens it.
{ let from = 0;
  const cones = water.filter((w) => w.attribute === "fan_angle").map((w) => [w.start, w.start + w.duration]).sort((a, b) => a[0] - b[0]);
  P = "S1"; for (const [a, b] of [...cones, [END, END]]) { if (a - from > 0.05) water.push(base("ring", "S1 · closed cone", from, a - from, { effect: "static", attribute: "fan_angle", intensity: 0 })); from = Math.max(from, b); } }

// Lamps stay on for the water still falling after a pattern, unless the same lamps have a new cue.
const membersOf = new Map(SG.map((g) => [g.id, new Set(g.memberFixtureIds)]));
const TAIL = 1.3;
for (const a of lights.slice()) {
  if (a.start < 0) { a.duration = r3(a.duration + a.start); a.start = 0; }
  const end = a.start + a.duration, me = membersOf.get(a.groupId);
  if (Math.abs(end - 227.1) < 0.3 || /blast|rainbow/.test(a.name)) continue;      // the song stops: all dark
  const next = lights.some((b) => b !== a && b.start + b.duration > end + 0.1 && b.start < end + TAIL && [...membersOf.get(b.groupId)].some((id) => me.has(id)));
  if (!next) lights.push({ ...base(a.groupId, `${a.name} out`, end, TAIL, { effect: "curve", envelope: pts([[0, 1], [0.5, 0.8], [1, 0]]), intensity: 60, sampleRate: 20, ease: 0, color: a.color }) });
}

// ─── checks the client's rules ──────────────────────────────────────────────
const fail = [];
PAT.forEach(([n, , a], i) => { if (n !== i + 1 || a !== (i ? PAT[i - 1][3] : 0)) fail.push(`pattern ${n} out of order`); });
if (PAT.length !== 45 || PAT.at(-1)[3] !== 114) fail.push("not 45 patterns / 114 bars");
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
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], audioDuration: END, notes: "Utubaa / Sherere, 45 patterns. Blast sounds are mixed into the song.",
  audioFileReference: { name: songName, size: song.length, type: "audio/mpeg", path: null }, patternDefinitions: [{ id: "f1-utubaa-45", name: NAME, duration: END }] };
proj.show = { ...proj.show, id: "f1-utubaa-show", name: NAME, bpm: BPM, duration: END, loop: false };
proj.project = { ...proj.project, id: "project-f1-utubaa", name: NAME, revision: 1, createdAt: now, modifiedAt: now };
eng.name = NAME; proj.savedAt = now;
const { cx, cy } = poolCenter(eng.geometry, eng.params, eng.pool_type);
const W = (x, y, h) => ({ x: r3(x - cx), y: h, z: r3(y - cy) });
// Seen from the straight wall. Wide for the frame and the blasts, closer for the rest.
const VIEW = { wide: [W(0, 78, 27), W(0, 0, 9), 50], frame: [W(0, 72, 30), W(0, 2, 2), 54], near: [W(0, 54, 20), W(0, 0, 5), 48], high: [W(0, 46, 27), W(0, 1, 1), 48], low: [W(0, 62, 11), W(0, 0, 10.5), 50], arch: [W(0, 50, 22), W(0, 0, 6), 50] };
const useView = (n) => ([14, 28, 29, 37, 42, 43].includes(n) ? (n === 29 || n === 43 ? "low" : "wide") : [5, 6, 30, 31, 39, 40].includes(n) ? "frame" : [3, 4].includes(n) ? "high" : n === 17 ? "arch" : "near");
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
