// "River Park": the shapes and water levels of the demo site, shared by the Blender model
// (riverpark-model.py, through --write plan.json) and the project builder (build-riverpark.mjs).
// Plan metres: x to the east, y to the south (towards the visitor). Levels are metres above the lake.
//   node scripts/riverpark-plan.mjs --write <plan.json>
import fs from "node:fs";

const r3 = (v) => Math.round(v * 1000) / 1000;
const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * 2 * Math.PI)).map(({ x, y }) => ({ x: r3(x), y: r3(y) }));
const rect = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

/** Ground: the terrace the building stands on, the plaza round the lake, the slopes between. */
export const GROUND = { terrace: 4.45, plaza: 0.3, terraceEdge: -24, slopeEnd: -10, plungeHalf: 16, plunge: 1.5 };

/** The building with a water wall on its facade. */
export const BUILDING = { x0: -22, x1: 22, y0: -50, y1: -34.5, height: 16, panel: { x0: -7.5, x1: 7.5, top: 13.6 } };

// Pools, each at its own water level. Bowls of the sculpture first: a point is in the first pool that holds it.
export const SCULPTURE = { x: -6, y: 7, bowls: [{ r: 0.85, h: 3.35 }, { r: 1.5, h: 2.45 }, { r: 2.2, h: 1.4 }], spout: 3.75 };
const bowl = (b) => ring(48, (a) => ({ x: SCULPTURE.x + (b.r - 0.07) * Math.cos(a), y: SCULPTURE.y + (b.r - 0.07) * Math.sin(a) }));
const lake = ring(120, (a) => {
  const rx = 24, ry = 13.5, w = 1 + 0.07 * Math.sin(3 * a + 0.6) + 0.05 * Math.cos(5 * a + 1.3);
  return { x: -4 + rx * w * Math.cos(a), y: 8 + ry * w * Math.sin(a) * (Math.sin(a) < 0 ? 1.12 : 1) };
});
export const POOLS = [
  { id: "bowl-top", name: "Sculpture · top bowl", outer: bowl(SCULPTURE.bowls[0]), level: SCULPTURE.bowls[0].h, rim: false },
  { id: "bowl-mid", name: "Sculpture · middle bowl", outer: bowl(SCULPTURE.bowls[1]), level: SCULPTURE.bowls[1].h, rim: false },
  { id: "bowl-low", name: "Sculpture · low bowl", outer: bowl(SCULPTURE.bowls[2]), level: SCULPTURE.bowls[2].h, rim: false },
  { id: "terrace", name: "Terrace pool", outer: rect(-14, -34.45, 14, -24), level: 4.25, rim: true },
  { id: "plunge", name: "Plunge pool", outer: rect(-14.5, -24, 14.5, -15.5), level: 1.2, rim: true },
  { id: "trough", name: "Wall trough", outer: [{ x: -38.6, y: -3 }, { x: -37.4, y: -3 }, { x: -37.4, y: 13 }, { x: -38.6, y: 13 }], level: 0.42, rim: true },
  { id: "lake", name: "Lake", outer: lake, level: 0, rim: true },
];

// Rivers: points with water level and width; `drop` makes a step (a fall across the river).
export const RIVER = { id: "river", type: "river", name: "River", depth: 0.7, speed: 0.75, flow: 110, banks: true, path: [
  { x: 12.5, y: -20, level: 1.2, width: 4.2 }, { x: 19, y: -19.4, level: 1.16, width: 4.4 }, { x: 25, y: -16, level: 1.1, width: 4.8 },
  { x: 28.6, y: -10.5, level: 1.02, width: 5.2, drop: 0.6 }, { x: 29.6, y: -5, level: 0.4, width: 5 }, { x: 28.5, y: 0.5, level: 0.36, width: 4.4 },
  { x: 25.8, y: 5.5, level: 0.1, width: 3.6 }, { x: 22, y: 9.2, level: 0.02, width: 4.4 }, { x: 18, y: 10.5, level: 0, width: 5 },
] };
export const RILL = { id: "rill", type: "river", name: "Rill down the slope", depth: 0.3, speed: 0.5, flow: 45, banks: true, path: [
  { x: -18.5, y: -28, level: 4.3, width: 1.3 }, { x: -19, y: -24, level: 4.25, width: 1.3, drop: 0.68 }, { x: -19.6, y: -21, level: 3.55, width: 1.3, drop: 0.68 },
  { x: -20.3, y: -18, level: 2.85, width: 1.3, drop: 0.68 }, { x: -20.8, y: -15, level: 2.15, width: 1.3, drop: 0.68 }, { x: -21.1, y: -12, level: 1.45, width: 1.3, drop: 0.68 },
  { x: -21.2, y: -9, level: 0.75, width: 1.3, drop: 0.4 }, { x: -21, y: -6.5, level: 0.33, width: 1.4 }, { x: -20.6, y: -3.2, level: 0.02, width: 1.8 },
] };
/** Boulders in the rapids (plan x, y, radius). */
export const BOULDERS = [[29.3, -2, 0.55], [27.9, 1.6, 0.45], [26.6, 4.2, 0.6], [24.9, 6.2, 0.4], [27.2, 7.0, 0.35], [30.6, -6.6, 0.4], [26.9, -8.6, 0.3]];

/** Lamp posts (plan x, y): round the lake, along the river and on the terrace. */
export const POSTS = [
  ...Array.from({ length: 11 }, (_, i) => { const a = (-0.15 + (i / 10) * 1.3) * Math.PI; return { x: r3(-4 + 30.5 * Math.cos(a)), y: r3(8 + 18.5 * Math.sin(a)) }; }).filter((p) => p.y > -3),
  { x: 33.5, y: -14 }, { x: 34, y: -2 }, { x: 21, y: -25 }, { x: -26, y: -27 }, { x: -24, y: -40 }, { x: 26, y: -40 },
];

/** A wall of stone in the plaza, water running down its east face into a trough. */
export const WALL = { x: -38.9, y0: -3.2, y1: 13.2, top: 3.3, thick: 0.6 };

const circleLip = (r, n = 64) => Array.from({ length: n + 1 }, (_, i) => ({ x: r3(SCULPTURE.x + r * Math.cos((i / n) * 2 * Math.PI)), y: r3(SCULPTURE.y + r * Math.sin((i / n) * 2 * Math.PI)) }));
export const FEATURES = [
  RIVER, RILL,
  { id: "terrace-fall", type: "fall", name: "Terrace fall", lip: [{ x: -11, y: -23.95 }, { x: 11, y: -23.95 }], level: 4.25, drop: 3.05, flow: 120, side: "right", style: "sheet" },
  { id: "facade-wall", type: "wall", name: "Facade water wall", top: [{ x: -7, y: -34.4 }, { x: 7, y: -34.4 }], level: BUILDING.panel.top, height: r3(BUILDING.panel.top - 4.25), flow: 30, side: "right" },
  { id: "plaza-wall", type: "wall", name: "Plaza water wall", top: [{ x: WALL.x + WALL.thick / 2, y: WALL.y0 + 0.2 }, { x: WALL.x + WALL.thick / 2, y: WALL.y1 - 0.2 }], level: WALL.top, height: r3(WALL.top - 0.42), flow: 25, side: "left" },   // walked to the south: "left" is east, the face with the trough
  // Water over the sculpture's bowls: circles walked counter-clockwise, so "left" is outwards.
  ...SCULPTURE.bowls.map((b, i) => ({ id: `bowl-fall-${i + 1}`, type: "fall", name: `Sculpture bowl ${i + 1}`, lip: circleLip(b.r), level: b.h, drop: r3(b.h - (SCULPTURE.bowls[i + 1]?.h ?? 0)), flow: 22, side: "left", style: i === 2 ? "rain" : "sheet" })),
];

if (process.argv[2] === "--write") {
  fs.writeFileSync(process.argv[3], JSON.stringify({ GROUND, BUILDING, SCULPTURE, POOLS, RIVER, RILL, BOULDERS, WALL, POSTS, FEATURES }, null, 1));
  console.log("plan ->", process.argv[3]);
}
