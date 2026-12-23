// "River Study": a natural river landscape in daylight for judging realistic water in AquaFlow Render.
// One river runs downhill through five zones modelled on reference photos:
//   E  mossy chute      a narrow chute between big mossy boulders, a 1.1 m step with a smooth tongue, a dark pool
//   D  boulder rapids   a steep reach (about 16 %) with big angular boulders and white water
//   W  upper reach      the river widens into a calm, wide sheet above the ledge
//   A  curtain fall     a 29 m wide, 5 m high rock ledge; the water falls in columns between rock knuckles into a pool
//                       with a flat rock shelf, a tall dark cliff on the south side
//   B  basalt steps     dark layered ledges, a narrow deep channel with five steps, thin water on the ledges pouring in
//   C  pebble reach     a wide (12-18 m), shallow (0.1-0.35 m) river over pebbles and cobbles, a dry gravel bar
// Shared by the Blender model (riverstudy-model.py, through --write plan.json) and the project builder (build-riverstudy.mjs).
// Plan metres: x to the east, y to the south. Levels are metres above datum 0 (nothing in the model goes below 0).
//   node scripts/riverstudy-plan.mjs --write <plan.json>
import fs from "node:fs";

const r3 = (v) => Math.round(v * 1000) / 1000;
let seed = 7; const rnd = (a = 0, b = 1) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return a + ((b - a) * seed) / 4294967296; };

/** Water levels of the still parts. */
export const LEVELS = { pool: 11.4, poolBed: 9.2, upper: 16.4, chutePool: 23.78 };

// ── the river, upstream to downstream; `drop` is a step right after that point ──────────────────
export const CHUTE = { id: "mossy-chute", type: "river", name: "Mossy chute", depth: 0.7, speed: 1.1, flow: 420, zone: "E", path: [
  { x: 100, y: -59, level: 25.8, width: 3.6 }, { x: 78, y: -48, level: 25.35, width: 3.4 }, { x: 70, y: -43.6, level: 25.12, width: 3.0 }, { x: 66, y: -41.2, level: 25.02, width: 2.6 },
  { x: 63.5, y: -39.6, level: 24.95, width: 2.3, drop: 1.12 },                                  // the chute step: a smooth tongue
  { x: 61.6, y: -38.5, level: 23.82, width: 3.0 }, { x: 58.4, y: -36.9, level: 23.79, width: 5.4 }, { x: 55, y: -35.4, level: 23.77, width: 5.6 },
  { x: 52.6, y: -34.5, level: 23.75, width: 4.8, drop: 0.38 },                                  // out of the dark pool
  { x: 50.4, y: -33.7, level: 23.32, width: 4.6 },
] };
export const RAPIDS = { id: "boulder-rapids", type: "river", name: "Boulder rapids", depth: 0.8, speed: 1.9, flow: 320, zone: "D", path: [
  { x: 50.4, y: -33.7, level: 23.32, width: 4.6, speed: 1.6 }, { x: 46, y: -32.5, level: 22.52, width: 6.0, speed: 2.0 },
  { x: 41, y: -31.3, level: 21.62, width: 7.0, speed: 2.2, drop: 0.42 }, { x: 38.6, y: -30.9, level: 21.12, width: 7.4, speed: 2.0 },
  { x: 34, y: -30.5, level: 20.35, width: 7.8, speed: 2.2 }, { x: 29, y: -30.1, level: 19.45, width: 8.2, speed: 2.3 },
  { x: 24, y: -29.6, level: 18.6, width: 8.6, speed: 2.2 }, { x: 19, y: -29.0, level: 17.75, width: 9.2, speed: 2.0 },
  { x: 15, y: -28.4, level: 17.05, width: 10.5, speed: 1.6 }, { x: 11.5, y: -27.6, level: 16.62, width: 13.5, speed: 1.0 },
] };
export const UPPER = { id: "upper-reach", type: "river", name: "Upper reach", depth: 0.9, speed: 0.5, flow: 300, zone: "W", path: [
  { x: 11.5, y: -27.6, level: 16.62, width: 13.5 }, { x: 8, y: -27.1, level: 16.47, width: 20 }, { x: 4, y: -26.6, level: 16.42, width: 26.5 },
  { x: 0.6, y: -26.5, level: 16.41, width: 29.2 }, { x: -2, y: -26.5, level: 16.4, width: 29.6 },
] };

/** The curtain ledge: a straight lip at x = LIP.x from y0 (north) to y1 (south); the water falls to the west. */
export const LIP = { x: -2, y0: -41.3, y1: -11.7, level: LEVELS.upper, drop: LEVELS.upper - LEVELS.pool };
// Columns of water and rock knuckles between them, north to south.
export const KNUCKLES = [], FALLS = [];
{
  let y = LIP.y0, k = 0; const ys = [];
  while (y < LIP.y1 - 0.5) { const knuckle = k === 0 ? rnd(0.8, 1.1) : rnd(0.3, 1.1); ys.push(["rock", y, Math.min(LIP.y1, y + knuckle)]); y += knuckle; let col = rnd(0.9, 2.7); if (y + col > LIP.y1 - 1.6) { col = LIP.y1 - 0.7 - y; ys.push(["water", y, y + col]); y += col; break; } ys.push(["water", y, y + col]); y += col; k++; }
  ys.push(["rock", y, LIP.y1]);
  for (const [kind, a, b] of ys) {
    if (kind === "rock") { KNUCKLES.push({ y0: r3(a), y1: r3(b), top: r3(LIP.level + rnd(0.08, 0.75)), out: r3(rnd(0.2, 0.9)) }); continue; }
    const n = FALLS.length + 1, rain = n % 4 === 2;
    FALLS.push({ id: `curtain-${String(n).padStart(2, "0")}`, type: "fall", name: `Curtain column ${n}`, lip: [{ x: LIP.x, y: r3(a) }, { x: LIP.x, y: r3(b) }], level: LIP.level, drop: r3(LIP.drop), flow: Math.round(rnd(140, 320)), side: "right", style: rain ? "rain" : "sheet", zone: "A" });
  }
}

/** The plunge pool: a basin at its own level. East side straight under the lip, a rounded west shore. */
export const POOL_OUTLINE = (() => {
  const pts = [], cx = -16.5, cy = -26.2, rx = 14.6, ry = 16.4;
  pts.push({ x: -1.7, y: -10.6 });
  for (let i = 0; i <= 40; i++) {
    const a = Math.PI / 2 + (i / 40) * Math.PI, wob = 1 + 0.05 * Math.sin(a * 5 + 1) + 0.03 * Math.sin(a * 11);
    pts.push({ x: r3(cx + rx * wob * Math.cos(a) * (Math.cos(a) < 0 ? 1 : 0.4)), y: r3(cy + ry * wob * Math.sin(a)) });
  }
  pts.push({ x: -1.7, y: -42.6 });
  return pts.reverse().map((p) => ({ x: r3(p.x), y: r3(p.y) }));
})();
export const POOLS = [{ id: "plunge", name: "Plunge pool", outer: POOL_OUTLINE, level: LEVELS.pool }];
/** The flat rock shelf in the pool (2.png), a little above the water. */
export const SHELF = { x: -17.5, y: -22.5, rx: 6.2, ry: 2.3, turn: -12, top: LEVELS.pool + 0.12 };

/** The tall dark cliff on the south side of the pool and the upper reach (foot line, top height along it). */
export const CLIFF = { foot: [{ x: -33, y: -6.5 }, { x: -24, y: -8.2 }, { x: -14, y: -9.4 }, { x: -2, y: -10.3 }, { x: 6, y: -11.2 }, { x: 13, y: -13.2 }, { x: 19, y: -16.5 }], top: [21, 27, 30.5, 31.5, 30, 27, 23] };

// ── basalt steps ───────────────────────────────────────────────────────────────────────────────
export const CHANNEL = { id: "basalt-channel", type: "river", name: "Basalt channel", depth: 1.5, speed: 1.3, flow: 260, zone: "B", path: [
  { x: -27, y: -26.0, level: 11.4, width: 5.0 }, { x: -31, y: -26.0, level: 11.38, width: 4.2, drop: 0.7 },
  { x: -34.5, y: -25.6, level: 10.68, width: 3.8, drop: 0.52 }, { x: -38, y: -24.8, level: 10.16, width: 3.6, drop: 0.92 },
  { x: -42, y: -23.6, level: 9.24, width: 3.8, drop: 0.47 }, { x: -46, y: -21.8, level: 8.77, width: 4.2, drop: 0.62 },
  { x: -50, y: -19.0, level: 8.15, width: 5.5 }, { x: -53, y: -15.0, level: 8.1, width: 8 },
] };
/** Ledge tops between the steps (segment k runs from step k-1 to step k; segment 0 is the pool rim). */
export const LEDGE_TOPS = [11.33, 11.0, 10.5, 9.75, 9.2, 8.6];
/** Thin water over the ledges beside the channel, offset to the north (+1) and the south (-1); it pours into the channel. */
function ledgeStream(side, name) {
  const P = CHANNEL.path, off = 5.3, out = [];   // side +1: left of the flow (south, the flow runs west)
  const at = (i, t = 0) => {   // a point beside the channel, t of the way from P[i] to P[i + 1]
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy), nx = dy / l, ny = -dx / l;
    const q = P[Math.min(P.length - 1, i + 1)], x = P[i].x + (q.x - P[i].x) * t, y = P[i].y + (q.y - P[i].y) * t;
    const o = off + rnd(-1.0, 1.0); return { x: r3(x + nx * o * side), y: r3(y + ny * o * side) };
  };
  out.push({ ...at(0, 0.62), level: 11.38, width: 3.4 });                                   // the pool spills over its rim here
  for (let i = 1; i <= 5; i++) out.push({ ...at(i), level: r3(LEDGE_TOPS[i - 1] + 0.05), width: r3(rnd(1.6, 3.4)), drop: r3(LEDGE_TOPS[i - 1] - LEDGE_TOPS[i]) });
  out[1].level = 11.38; out[1].drop = r3(11.38 - (LEDGE_TOPS[1] + 0.05));
  out.push({ ...at(6), level: r3(LEDGE_TOPS[5] + 0.04), width: 3.6, drop: r3(LEDGE_TOPS[5] + 0.04 - 8.12) });   // off the last ledge into the pebble reach
  const e = at(6, 0.6); out.push({ x: e.x, y: e.y, level: 8.11, width: 5 });
  return { id: `ledge-${side > 0 ? "south" : "north"}`, type: "river", name, depth: 0.12, speed: 0.7, flow: 70, zone: "B", path: out };
}
export const LEDGE_N = ledgeStream(-1, "Ledge water north"), LEDGE_S = ledgeStream(1, "Ledge water south");
/** Water pouring off the ledges into the channel: short lips along the channel banks. */
export const SIDE_FALLS = [];
{
  const P = CHANNEL.path;
  for (let i = 1; i < P.length - 2; i++) {
    const a = P[i], b = P[i + 1], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy), tx = dx / l, ty = dy / l, nx = ty, ny = -tx;
    const ledge = LEDGE_TOPS[Math.min(LEDGE_TOPS.length - 1, i)] + 0.05, water = P[i].level - (P[i].drop || 0);
    for (const side of [1, -1]) {
      let s = rnd(0.8, 2.6);
      while (s < l - 0.8) {
        const len = rnd(0.35, 1.2), e = Math.min(l - 0.4, s + len), off = P[i].width / 2 + 0.15 + (side > 0 ? 0 : 0);
        const p0 = { x: r3(a.x + tx * s + nx * off * side), y: r3(a.y + ty * s + ny * off * side) }, p1 = { x: r3(a.x + tx * e + nx * off * side), y: r3(a.y + ty * e + ny * off * side) };
        // walking along +t, "left" is +n (north of the flow): water pours toward the channel, i.e. -n * side
        SIDE_FALLS.push({ id: `ledge-fall-${SIDE_FALLS.length + 1}`, type: "fall", name: `Ledge spill ${SIDE_FALLS.length + 1}`, lip: [p0, p1], level: r3(ledge), drop: r3(ledge - water), flow: Math.round(rnd(25, 70)), side: side > 0 ? "right" : "left", style: rnd() < 0.4 ? "rain" : "sheet", zone: "B" });
        s = e + rnd(1.6, 4.2);
      }
    }
  }
}

// ── pebble reach ───────────────────────────────────────────────────────────────────────────────
export const PEBBLE = { id: "pebble-reach", type: "river", name: "Pebble reach", depth: 0.34, speed: 0.75, flow: 60, zone: "C", path: [
  { x: -53, y: -15, level: 8.1, width: 8 }, { x: -57, y: -3, level: 8.02, width: 12 }, { x: -56, y: 10, level: 7.95, width: 15 },
  { x: -49, y: 22, level: 7.86, width: 17 }, { x: -37, y: 31, level: 7.77, width: 18 }, { x: -21, y: 37, level: 7.68, width: 18 },
  { x: -4, y: 41, level: 7.6, width: 17 }, { x: 13, y: 44, level: 7.52, width: 16 }, { x: 29, y: 47, level: 7.44, width: 16 },
  { x: 45, y: 49.5, level: 7.36, width: 15 }, { x: 61, y: 51.5, level: 7.28, width: 14 }, { x: 80, y: 54, level: 7.2, width: 14 },
  { x: 112, y: 58, level: 7.05, width: 14 },
] };
/** The dry gravel bar on the inside (north) of the bend: from path index i0 to i1, reaching `wide` metres from the water. */
export const GRAVEL_BAR = { i0: 3, i1: 8, wide: 9 };

export const RIVERS = [CHUTE, RAPIDS, UPPER, CHANNEL, LEDGE_N, LEDGE_S, PEBBLE];
export const FEATURES = [...RIVERS, ...FALLS, ...SIDE_FALLS];

// ── views: plan point, eye height above the ground there (or absolute `z`), target with its own height ─────────
export const VIEWS = [
  { id: "curtain", name: "Curtain fall", at: { x: -45, y: -45.5 }, eye: 1.7, to: { x: -2, y: -24.5, z: 13.6 }, fov: 50 },
  { id: "basalt", name: "Basalt steps", at: { x: -52, y: -23 }, eye: 1.9, to: { x: -31, y: -26, z: 10.6 }, fov: 55 },
  { id: "pebbles", name: "Pebble reach", at: { x: -20, y: 25.8 }, eye: 1.35, to: { x: 20, y: 43.5, z: 8.5 }, fov: 72 },
  { id: "rapids", name: "Boulder rapids", at: { x: 16.5, y: -23.0 }, eye: 1.7, to: { x: 40, y: -31.2, z: 21.4 }, fov: 58 },
  { id: "chute", name: "Mossy chute", at: { x: 50.2, y: -36.7 }, eye: 1.7, to: { x: 63.2, y: -39.7, z: 24.2 }, fov: 50 },
  { id: "closeup", name: "Narrow chute close-up", at: { x: 59.4, y: -38.6 }, z: 26.7, to: { x: 63.1, y: -39.8, z: 23.5 }, fov: 50 },
  { id: "overview", name: "Overview", at: { x: -62, y: 72 }, z: 72, to: { x: 4, y: -12, z: 14 }, fov: 50 },
];

if (process.argv[2] === "--write") {
  fs.writeFileSync(process.argv[3], JSON.stringify({ LEVELS, CHUTE, RAPIDS, UPPER, LIP, KNUCKLES, FALLS, POOL_OUTLINE, POOLS, SHELF, CLIFF, CHANNEL, LEDGE_TOPS, LEDGE_N, LEDGE_S, SIDE_FALLS, PEBBLE, GRAVEL_BAR, RIVERS, FEATURES, VIEWS }, null, 1));
  console.log("plan ->", process.argv[3], `${FALLS.length} curtain columns, ${KNUCKLES.length} knuckles, ${SIDE_FALLS.length} ledge spills, ${FEATURES.length} water features`);
}
