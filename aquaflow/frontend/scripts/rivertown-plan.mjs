// "Fallowmere": a small river town at night — waterfalls off a rock cliff into a plunge pool, a river with
// boulders and two weirs running through an old town, an arched stone bridge, a plaza with a fountain show.
// Shared by the Blender model (rivertown-model.py, through --write plan.json) and the project builder (build-rivertown.mjs).
// Plan metres: x to the east, y to the south. Levels are metres above datum 0 (nothing in the model goes below 0,
// so the Render's design ground just under 0 never shows through the river bed).
//   node scripts/rivertown-plan.mjs --write <plan.json>
import fs from "node:fs";

const r3 = (v) => Math.round(v * 1000) / 1000;
const DEG = Math.PI / 180;

/** Ground levels. */
export const LEVELS = { street: 5.0, plateau: 14.2, hills: 7.6, pool: 3.4, poolBed: 1.0 };

/** The cliff: an elliptical rock wall round the north of the plunge pool. Angles in degrees, plan (y south): -90 is north. */
export const CLIFF = { cx: -4, cy: -46, rx: 15.5, ry: 9.5, a0: -178, a1: -2, top: 14.3, endTop: 7.4 };
const onCliff = (aDeg, inset = 0) => { const a = aDeg * DEG; return { x: CLIFF.cx + (CLIFF.rx - inset) * Math.cos(a), y: CLIFF.cy + (CLIFF.ry - inset) * Math.sin(a) }; };
/** A straight lip across the cliff at angle a: the water leaves toward the pool (side "right" walking along it). */
function lipAt(aDeg, width, inset) {
  const c = onCliff(aDeg, inset), dx = CLIFF.cx - c.x, dy = CLIFF.cy - c.y, l = Math.hypot(dx, dy), n = { x: dx / l, y: dy / l }, d = { x: n.y, y: -n.x };
  return [{ x: r3(c.x - (d.x * width) / 2), y: r3(c.y - (d.y * width) / 2) }, { x: r3(c.x + (d.x * width) / 2), y: r3(c.y + (d.y * width) / 2) }];
}

/** The plunge pool: a basin at its own level. North half reaches under the cliff; the south half ends at a rocky shore. */
export const POOL_SHAPE = { north: { rx: 16.8, ry: 10.8 }, south: { rx: 16.6, ry: 7.9 }, coreN: { rx: 16.2, ry: 10.3 }, coreS: { rx: 15.0, ry: 7.0 } };
const poolOutline = Array.from({ length: 96 }, (_, i) => {
  const a = (i / 96) * 2 * Math.PI, s = Math.sin(a) < 0 ? POOL_SHAPE.north : POOL_SHAPE.south;
  return { x: r3(CLIFF.cx + s.rx * Math.cos(a)), y: r3(CLIFF.cy + s.ry * Math.sin(a)) };
});

/** The fountain on the plaza. */
export const FOUNTAIN = { x: 21, y: 29, r: 6.5, level: 5.28, coping: 5.55, bed: 4.6 };
const ring = (n, cx, cy, r) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return { x: r3(cx + r * Math.cos(a)), y: r3(cy + r * Math.sin(a)) }; });
export const POOLS = [
  { id: "plunge", name: "Plunge pool", outer: poolOutline, level: LEVELS.pool },
  { id: "fountain", name: "Plaza fountain", outer: ring(96, FOUNTAIN.x, FOUNTAIN.y, FOUNTAIN.r - 0.02), level: FOUNTAIN.level },
];

// The river: centre line, water level and width; `drop` is a weir right after that point.
export const RIVER = { id: "river", type: "river", name: "River Fallow", depth: 1.0, speed: 0.85, flow: 260, path: [
  { x: -3, y: -38.8, level: 3.4, width: 10 }, { x: -1, y: -31, level: 3.37, width: 9.5 }, { x: 2, y: -23, level: 3.32, width: 9 },
  { x: 3.8, y: -15.5, level: 3.27, width: 8.4, drop: 0.7 }, { x: 3.6, y: -12, level: 2.5, width: 8.2 }, { x: 3, y: -6, level: 2.4, width: 8 },
  { x: 1.6, y: 0, level: 2.36, width: 8 }, { x: 0.6, y: 6, level: 2.34, width: 8 }, { x: 0, y: 12.5, level: 2.32, width: 8, drop: 0.55 },
  { x: 0, y: 16, level: 1.72, width: 8.4 }, { x: 0.6, y: 24, level: 1.63, width: 8.6 }, { x: 2.5, y: 34, level: 1.57, width: 8.6 },
  { x: 5.5, y: 46, level: 1.51, width: 8.6 }, { x: 8, y: 62, level: 1.45, width: 8.6 },
] };
/** Where the river has stone quay walls (town); upstream of this it has natural rocky banks. */
export const TOWN_FROM_Y = -19.5;

/** The stream on the cliff top that feeds the main fall. */
export const UPPER = { id: "upper-stream", type: "river", name: "Stream above the falls", depth: 0.6, speed: 0.7, flow: 300, path: [
  { x: -4, y: -78, level: 13.74, width: 5.4 }, { x: -2.6, y: -68, level: 13.68, width: 5.6 }, { x: -4.2, y: -60, level: 13.63, width: 6.2 }, { x: -4, y: -55.0, level: 13.6, width: 6.2 },
] };

export const FALLS = [
  { id: "main-fall", type: "fall", name: "Main fall", lip: [{ x: -7, y: -55.0 }, { x: -1, y: -55.0 }], level: 13.6, drop: 10.2, flow: 300, side: "right", style: "sheet" },
  { id: "west-fall", type: "fall", name: "West veil", lip: lipAt(-130, 2.4, 0.6), level: 12.1, drop: 8.7, flow: 70, side: "right", style: "rain" },
  { id: "east-cascade", type: "fall", name: "East cascade", lip: lipAt(-38, 2.8, 0.6), level: 11.2, drop: 7.8, flow: 160, side: "right", style: "sheet", steps: 3, stepRun: 1.4 },
];
/** For the model: the angle of each fall on the cliff and the rock level under its lip. */
export const FALL_ROCK = [
  { id: "main-fall", a: -90, half: 3.0, rock: 13.48, flatLip: -55.0 },
  { id: "west-fall", a: -130, half: 1.2, rock: 11.98 },
  { id: "east-cascade", a: -38, half: 1.4, rock: 11.08 },
];

/** The arched bridge: across the river at y, deck width, arch springing and crown. */
export const BRIDGE = { y: 6, half: 3.2, cx: 0.6, span: 8.6, spring: 2.66, crown: 4.55, deckEnd: 5.0, deckTop: 5.38, reach: 8.5 };

/** The plaza on the east bank, and its building with the LED screen. */
export const PLAZA = { x0: 4, x1: 34, y0: 18, y1: 40 };

// Buildings: facade line x (plan), from y0 to y1 along the street, depth back from the facade,
// facing +1 (east) or -1 (west). style: plaster colour or brick; roof "eaves" (ridge along the street) or "gable" (gable to the river).
export const BUILDINGS = [
  { id: "W1", x: -11, y0: -18, y1: -8.6, depth: 11, face: 1, floors: 4, wall: "plaster", tint: [0.86, 0.66, 0.40], roof: "eaves", shop: true, balcony: [2] },
  { id: "W2", x: -11, y0: -7.6, y1: 0.6, depth: 11, face: 1, floors: 3, wall: "brick", roof: "gable", shop: false, balcony: [] },
  { id: "W3", x: -11, y0: 10.6, y1: 19.6, depth: 12, face: 1, floors: 5, wall: "plaster", tint: [0.84, 0.58, 0.52], roof: "eaves", shop: true, balcony: [1, 3] },
  { id: "W4", x: -9, y0: 20.8, y1: 28.4, depth: 11, face: 1, floors: 3, wall: "brick", roof: "gable", shop: true, balcony: [1] },
  { id: "W5", x: -9, y0: 29.4, y1: 40, depth: 12, face: 1, floors: 4, wall: "plaster", tint: [0.90, 0.84, 0.70], roof: "eaves", shop: true, balcony: [2] },
  { id: "W6", x: -9, y0: 41, y1: 50, depth: 11, face: 1, floors: 3, wall: "plaster", tint: [0.66, 0.72, 0.74], roof: "gable", shop: false, balcony: [1] },
  { id: "E1", x: 13, y0: -18, y1: -9.4, depth: 11, face: -1, floors: 3, wall: "brick", roof: "eaves", shop: false, balcony: [1] },
  { id: "E2", x: 13, y0: -8.4, y1: 1.6, depth: 12, face: -1, floors: 4, wall: "plaster", tint: [0.92, 0.78, 0.55], roof: "gable", shop: true, balcony: [2] },
  { id: "E3", x: 13, y0: 10.6, y1: 17, depth: 11, face: -1, floors: 4, wall: "plaster", tint: [0.80, 0.50, 0.40], roof: "eaves", shop: true, balcony: [] },
  { id: "P1", x: 34, y0: 19, y1: 37.5, depth: 12, face: -1, floors: 4, wall: "plaster", tint: [0.78, 0.76, 0.72], roof: "eaves", shop: true, balcony: [], screen: true },
  { id: "E4", x: 16, y0: 41, y1: 50, depth: 11, face: -1, floors: 3, wall: "brick", roof: "gable", shop: true, balcony: [2] },
];
/** The LED screen on P1's facade (plan centre, bottom height above the street, size). */
export const SCREEN = { y: 28.25, bottom: 5.4, width: 9.6, height: 5.4 };

// Promenades: street lamps (posts with lanterns), trees, benches, along both quays.
const centreAt = (y) => { const p = RIVER.path; for (let i = 0; i < p.length - 1; i++) if (y >= p[i].y && y <= p[i + 1].y) { const t = (y - p[i].y) / (p[i + 1].y - p[i].y); return { x: p[i].x + (p[i + 1].x - p[i].x) * t, w: p[i].width + (p[i + 1].width - p[i].width) * t }; } return { x: p.at(-1).x, w: p.at(-1).width }; };
export const LAMPS = [], TREES = [], BENCHES = [];
for (let y = -17; y <= 55; y += 9) {
  if (Math.abs(y - BRIDGE.y) < 5) continue;
  const c = centreAt(y);
  LAMPS.push({ x: r3(c.x - c.w / 2 - 1.0), y }, ...(y > PLAZA.y0 - 1 && y < PLAZA.y1 + 1 ? [] : [{ x: r3(c.x + c.w / 2 + 1.0), y }]));
  const yt = y + 4.5; if (Math.abs(yt - BRIDGE.y) < 6 || yt > 52) continue;
  const ct = centreAt(yt);
  const westRoom = (yt < 20 ? -11 : -9) - (ct.x - ct.w / 2);
  if (westRoom < -6.5) TREES.push({ x: r3(ct.x - ct.w / 2 - 3.6), y: r3(yt), planter: true });
  BENCHES.push({ x: r3(ct.x - ct.w / 2 - 1.6), y: r3(yt - 2.2), face: 1 });
  const eastRoom = (yt > PLAZA.y0 && yt < PLAZA.y1 ? 30 : yt > 40 ? 16 : 13) - (ct.x + ct.w / 2);
  if (eastRoom > 6.5 && !(yt > PLAZA.y0 && yt < PLAZA.y1)) TREES.push({ x: r3(ct.x + ct.w / 2 + 3.6), y: r3(yt), planter: true });
  if (!(yt > PLAZA.y0 && yt < PLAZA.y1)) BENCHES.push({ x: r3(ct.x + ct.w / 2 + 1.6), y: r3(yt - 2.2), face: -1 });
}
// A path along the natural river upstream of the town: a few lamps on the banks.
for (const [y, side] of [[-24, -1], [-31, -1], [-37.5, -1], [-27.5, 1], [-34, 1]]) { const c = centreAt(y); LAMPS.push({ x: r3(c.x + side * (c.w / 2 + 2.6)), y, path: true }); }
// Plaza: lamps round the fountain, trees at its edges, benches facing the fountain.
for (const a of [30, 150, 210, 330]) LAMPS.push({ x: r3(FOUNTAIN.x + 9.5 * Math.cos(a * DEG)), y: r3(FOUNTAIN.y + 9.5 * Math.sin(a * DEG)) });
TREES.push({ x: 30.5, y: 20.5, planter: true }, { x: 30.5, y: 37.5, planter: true }, { x: 12.5, y: 19.8, planter: true });
for (const a of [90, 270, 0]) BENCHES.push({ x: r3(FOUNTAIN.x + 8.3 * Math.cos(a * DEG)), y: r3(FOUNTAIN.y + 8.3 * Math.sin(a * DEG)), turn: r3(a + 180) });
// Trees on the hills round the pool and on the cliff top (natural ground, no planter).
export const WILD_TREES = [[-28, -40], [-31, -33], [-25, -30], [-36, -45], [-30, -52], [-22, -58], [-14, -64], [6, -64], [16, -58], [22, -49], [25, -40], [20, -32], [15, -27],
  [-20, -27], [-34, -24], [30, -28], [-10, -70], [10, -72], [-40, -60], [34, -55], [-24, -66], [24, -66],
  [-60, -40], [-62, -10], [-58, 20], [-61, 45], [60, -45], [62, -15], [59, 12], [63, 40], [-45, -84], [-20, -88], [20, -86], [45, -82], [-30, 60], [30, 62], [0, 66], [-50, 62], [52, 60]].map(([x, y]) => ({ x, y }));

/** Design lights round the plunge pool: warm floods on the rock, white-blue spots on the falls (heights from the model). */
const footLight = (id, aDeg, inset, to, e) => { const p = onCliff(aDeg, inset); return { id, x: r3(p.x), y: r3(p.y), z: LEVELS.pool + 0.35, to, ...e }; };
const faceAt = (aDeg, z) => { const p = onCliff(aDeg, -0.3); return { x: r3(p.x), y: r3(p.y), z }; };
export const CLIFF_LIGHTS = [
  ...[-172, -162, -152, -142, -118, -108, -72, -62, -50, -22, -12, -4].map((a, i) => footLight(`rock-${i + 1}`, a, 2.6, faceAt(a, 9.5), { kind: "flood", lumens: 3600, beam: 36, beamH: 64, color: i % 3 === 1 ? "#ffc890" : "#ffb878" })),
  footLight("fall-main-w", -100, 3.4, { x: -4.6, y: -55.3, z: 9 }, { kind: "spot", lumens: 6500, beam: 24, color: "#dcecff" }),
  footLight("fall-main-e", -80, 3.4, { x: -3.4, y: -55.3, z: 9 }, { kind: "spot", lumens: 6500, beam: 24, color: "#dcecff" }),
  footLight("fall-west", -137, 3.0, faceAt(-130, 7), { kind: "spot", lumens: 4000, beam: 22, color: "#d2e6ff" }),
  footLight("fall-east", -31, 3.2, faceAt(-38, 7.5), { kind: "spot", lumens: 4000, beam: 22, color: "#d2e6ff" }),
];

export const FEATURES = [RIVER, UPPER, ...FALLS];

if (process.argv[2] === "--write") {
  fs.writeFileSync(process.argv[3], JSON.stringify({ LEVELS, CLIFF, POOL_SHAPE, FOUNTAIN, POOLS, RIVER, TOWN_FROM_Y, UPPER, FALLS, FALL_ROCK, BRIDGE, PLAZA, BUILDINGS, SCREEN, LAMPS, TREES, BENCHES, WILD_TREES, CLIFF_LIGHTS, FEATURES }, null, 1));
  console.log("plan ->", process.argv[3], `${LAMPS.length} lamps, ${TREES.length} trees, ${BENCHES.length} benches`);
}
