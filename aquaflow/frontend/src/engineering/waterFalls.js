// Falling water drawn by the designer: a waterfall over an edge (of a model, a rock, a wall, a
// step) and a spout pouring out of a sculpture. Both are the project's "fall" water feature, the
// one AquaFlow Render already draws (render/src/waterFeatures.js):
//   { type: "fall", id, name, lip: [{x, y}], level, drop, flow, side, style, speed?, spout? }
//     lip    the edge the water leaves, plan metres (x right, y down the screen)
//     level  height of that edge above 0 (m);  drop  how far the water falls (m)
//     flow   litres per second per metre of edge (a thin veil .. a heavy fall)
//     side   which side of the edge it pours to, "left" | "right" walking along the lip
//     style  "sheet" (one smooth curtain) | "rain" (separate streams)
//     speed  how fast it leaves the edge (m/s): how far it is thrown. Without it the speed
//            follows from the flow (water running over a weir).
//     spout  true for a spout: a short lip across the direction the water shoots
//     foam   white water, 0 (none) .. 2 (a lot); 1 when absent
//     steps  a cascade: the fall is divided into this many steps of equal height, each standing
//            `stepRun` metres further out (0 or absent: just past where the water lands)
//     columns, glassyLip, veils, footFoam, footMist   how it looks in AquaFlow Render (waterLooks.js)
// Pure geometry (no three.js, no DOM). The Studio draws the sheet from fallSheet(); world frame
// here is {x, z} metres with level up, as in waterFlow.js.

import { FALL_LOOK_KEYS, withLookKeys } from "./waterLooks.js";

const G = 9.81;
const num = (v, d = 0) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round = (v, n = 1000) => Math.round(v * n) / n;

export const FALL_TYPE = "fall";
export const FALL_LIMITS = { drop: [0.1, 80], flow: [2, 300], speed: [0.05, 10], width: [0.03, 4], level: [-10, 300], foam: [0, 2], steps: [1, 20], stepRun: [0, 10] };
export const FALL_DEFAULTS = { flow: 40, style: "sheet", side: "left" };
export const SPOUT_DEFAULTS = { flow: 60, width: 0.15, style: "sheet" };

export const isFall = (f) => f?.type === FALL_TYPE;

/** Speed water has leaving a weir with flow q (litres per second per metre): critical flow. */
export function weirSpeed(flow) { const q = Math.max(0, num(flow, 60)) / 1000; return Math.sqrt(G * Math.cbrt((q * q) / G)); }

/** The speed the water of a fall leaves its edge with (m/s). */
export function fallSpeed(f) { return num(f?.speed) > 0 ? num(f.speed) : weirSpeed(f?.flow); }

/** Time the water takes to fall (s) and how far out it lands (m). */
export function fallReach(f) { const T = Math.sqrt((2 * Math.max(0.01, num(f.drop, 1))) / G); return { T, reach: fallSpeed(f) * T }; }

/** A usable fall with every number in range, or null. Points keep their own frame ({x, y} or {x, z}). */
export function normalizeFall(f) {
  if (!isFall(f)) return null;
  const key = (p) => ("z" in p && !("y" in p) ? "z" : "y");
  const lip = (Array.isArray(f.lip) ? f.lip : []).filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p[key(p)])))
    .map((p) => ({ x: Number(p.x), [key(p)]: Number(p[key(p)]) }));
  if (lip.length < 2) return null;
  const lim = (k, d) => clamp(num(f[k], d), ...FALL_LIMITS[k]);
  const out = { ...f, type: FALL_TYPE, lip, level: lim("level", 0), drop: lim("drop", 1), flow: lim("flow", 60),
    side: f.side === "right" ? "right" : "left", style: f.style === "rain" ? "rain" : "sheet" };
  if (num(f.speed) > 0) out.speed = lim("speed", 1); else delete out.speed;
  if (f.foam !== undefined && f.foam !== null) out.foam = lim("foam", 1);
  withLookKeys(out, f, FALL_LOOK_KEYS);   // how it looks in AquaFlow Render (waterLooks.js); absent = as before
  if (Math.round(num(f.steps, 1)) > 1 && !f.spout) { out.steps = Math.round(lim("steps", 1)); if (num(f.stepRun) > 0) out.stepRun = lim("stepRun", 0); else delete out.stepRun; }
  else { delete out.steps; delete out.stepRun; }
  return out;
}

/** The falls among a project's water features, normalised. */
export function fallsOf(features) { return (features || []).map(normalizeFall).filter(Boolean); }

const nextName = (features, word) => {
  const ids = new Set((features || []).map((f) => f?.id)), names = new Set((features || []).map((f) => f?.name));
  let n = 1, k = 1; while (ids.has(`fall-${n}`)) n++; while (names.has(`${word} ${k}`)) k++;
  return { id: `fall-${n}`, name: `${word} ${k}` };
};

/**
 * A new waterfall over the edge the designer clicked (plan points with the level of each click).
 * settings: { drop, side, flow, style, speed }.
 */
export function createFall(points, features = [], settings = {}) {
  const level = points.reduce((s, p) => s + num(p.level), 0) / Math.max(1, points.length);
  return normalizeFall({ type: FALL_TYPE, ...nextName(features, "Waterfall"), lip: points.map((p) => ({ x: round(p.x), y: round(p.y) })),
    level: round(level), drop: 1, ...FALL_DEFAULTS, ...settings });
}

/**
 * A new spout: water shooting out at `from` and landing at `to` (plan points with levels).
 * The speed is the one that carries it exactly there.
 */
export function createSpout(from, to, features = [], settings = {}) {
  const dx = to.x - from.x, dy = to.y - from.y, dist = Math.hypot(dx, dy);
  if (!(dist > 1e-3)) return null;
  const { width: wanted, ...rest } = settings;
  const hx = dx / dist, hy = dy / dist, width = clamp(num(wanted, SPOUT_DEFAULTS.width), ...FALL_LIMITS.width);
  const drop = clamp(num(from.level) - num(to.level), 0.15, FALL_LIMITS.drop[1]), speed = clamp(dist / Math.sqrt((2 * drop) / G), ...FALL_LIMITS.speed);
  // The lip runs across the heading so that its "left" is the way the water shoots.
  const lx = -hy, ly = hx, half = width / 2;
  return normalizeFall({ type: FALL_TYPE, ...nextName(features, "Spout"), spout: true,
    lip: [{ x: round(from.x - lx * half), y: round(from.y - ly * half) }, { x: round(from.x + lx * half), y: round(from.y + ly * half) }],
    level: round(num(from.level)), drop: round(drop), flow: SPOUT_DEFAULTS.flow, style: SPOUT_DEFAULTS.style, ...rest, speed: round(speed), side: "left" });
}

/** Width of a two-point lip (a spout), m. */
export function lipWidth(f) { const a = f.lip[0], b = f.lip.at(-1), k = "z" in a && !("y" in a) ? "z" : "y"; return Math.hypot(b.x - a.x, b[k] - a[k]); }

/** The same fall with its lip scaled about its middle to a new width (for a spout). */
export function withLipWidth(f, width) {
  const w = clamp(num(width, lipWidth(f)), ...FALL_LIMITS.width), now = lipWidth(f) || 1, k = "z" in f.lip[0] && !("y" in f.lip[0]) ? "z" : "y";
  const cx = f.lip.reduce((s, p) => s + p.x, 0) / f.lip.length, cy = f.lip.reduce((s, p) => s + p[k], 0) / f.lip.length;
  return { ...f, lip: f.lip.map((p) => ({ x: round(cx + (p.x - cx) * (w / now)), [k]: round(cy + (p[k] - cy) * (w / now)) })) };
}

/** A fall in the world frame: lip points {x, z}. toWorld({x, y}) → {x, z}. */
export function fallInWorld(f, toWorld) {
  const n = normalizeFall(f); if (!n) return null;
  return { ...n, lip: n.lip.map((p) => { const w = toWorld({ x: p.x, y: p.y }); return { x: w.x, z: w.z }; }) };
}

/** Points along a polyline every `step` metres (ends kept), each with the distance run `u`. */
function resample(line, step) {
  const out = []; let u = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 1e-9) continue;
    const n = Math.max(1, Math.ceil(l / step));
    for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n, u: u + (l * k) / n, nx: (b.z - a.z) / l, nz: -(b.x - a.x) / l });
    u += l;
  }
  const a = line.at(-2), b = line.at(-1), l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  out.push({ x: b.x, z: b.z, u, nx: (b.z - a.z) / l, nz: -(b.x - a.x) / l });
  return out;
}

/**
 * The way a fall pours at each point of its lip: unit direction (xz), to the left of the walking
 * direction for side "left" (the convention of AquaFlow Render's falls).
 */
export function lipPoints(fall, step = 0.15) {
  const s = fall.side === "right" ? -1 : 1;
  return resample(fall.lip, step).map((p) => ({ ...p, nx: p.nx * s, nz: p.nz * s }));
}

/** A lip moved `d` metres the way the fall pours (corners kept sharp). Works in either frame. */
function offsetLip(lip, d, side) {
  const k = "z" in lip[0] && !("y" in lip[0]) ? "z" : "y", s = side === "right" ? -1 : 1, seg = [];
  for (let i = 0; i < lip.length - 1; i++) { const a = lip[i], b = lip[i + 1], l = Math.hypot(b.x - a.x, b[k] - a[k]) || 1; seg.push([((b[k] - a[k]) / l) * s, (-(b.x - a.x) / l) * s]); }
  return lip.map((p, i) => {
    const s0 = seg[Math.max(0, i - 1)], s1 = seg[Math.min(seg.length - 1, i)], nx = s0[0] + s1[0], ny = s0[1] + s1[1], l = Math.hypot(nx, ny) || 1;
    const m = d / Math.max(0.5, (nx / l) * s1[0] + (ny / l) * s1[1]);
    return { x: round(p.x + (nx / l) * m), [k]: round(p[k] + (ny / l) * m) };
  });
}

/** How far each step of a cascade stands out from the one above (m): as set, else just past where the water lands. */
export function stepRunOf(f) {
  const n = Math.max(1, Math.round(num(f.steps, 1)));
  if (num(f.stepRun) > 0) return num(f.stepRun);
  return round(fallReach({ ...f, drop: num(f.drop, 1) / n }).reach + 0.3, 100);
}

/** How far out from its edge the water of a fall ends up (m): the throw, plus the steps of a cascade. */
export function fallRun(f) {
  const n = Math.max(1, Math.round(num(f.steps, 1)));
  return (n - 1) * (n > 1 ? stepRunOf(f) : 0) + fallReach({ ...f, drop: num(f.drop, 1) / n }).reach;
}

/**
 * A cascade as its single falls, top first (a plain fall: itself). Each step falls drop / steps and
 * its edge stands `stepRun` further out; `footTo` says how far the water lies on the step below.
 * Works in either frame; the first keeps the id.
 */
export function fallTiers(f) {
  const n = Math.max(1, Math.round(num(f.steps, 1)));
  if (n <= 1 || f.spout) return [f];
  const run = stepRunOf(f), drop = num(f.drop, 1) / n, { steps: _s, stepRun: _r, ...plain } = f;
  return Array.from({ length: n }, (_, i) => ({ ...plain, id: i ? `${f.id}~${i + 1}` : f.id, lip: i ? offsetLip(f.lip, i * run, f.side) : f.lip,
    level: num(f.level) - i * drop, drop, ...(i < n - 1 ? { footTo: run } : {}) }));
}

function tierSheet(fall, { step = null, rows = 26, foot = 6, maxCols = 400 } = {}) {
  const width = fall.lip.reduce((s, p, i) => (i ? s + Math.hypot(p.x - fall.lip[i - 1].x, p.z - fall.lip[i - 1].z) : 0), 0);
  const st = step || clamp(width / 24, 0.02, 0.18), pts = lipPoints(fall, Math.max(st, width / maxCols));
  const { T, reach } = fallReach(fall), v = fallSpeed(fall), pos = [], uv = [], idx = [], cols = pts.length;
  const footIn = Math.min(reach, 0.25);
  // The white water at the foot: a little past the landing line, or as far as the edge of the step it lies on.
  const footOut = fall.footTo > reach + 0.1 ? fall.footTo - reach : Math.min(1.2, 0.35 + 0.12 * fall.drop);
  for (let j = 0; j <= rows + foot; j++) for (const p of pts) {
    if (j <= rows) {
      const s = j / rows, t = s * T;
      pos.push(p.x + p.nx * v * t, fall.level - 0.5 * G * t * t, p.z + p.nz * v * t); uv.push(p.u, s);
    } else {
      // the foot: from a little before the landing line to a little past it, lying flat
      const k = (j - rows) / foot, d = reach - footIn + (footIn + footOut) * k;
      pos.push(p.x + p.nx * d, fall.level - fall.drop + 0.02, p.z + p.nz * d); uv.push(p.u, 1 + k);
    }
  }
  for (let j = 0; j < rows + foot; j++) {
    if (j === rows) continue;                                    // the sheet and its foot are not joined
    for (let k = 0; k < cols - 1; k++) { const a = j * cols + k, b = a + cols; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  return { pos, uv, idx, length: width, T, reach, cols, rows, foot };
}

/**
 * The sheet of a world-frame fall, as a grid: the water leaves the lip level and falls in a parabola.
 * Rows below the sheet (s from 1 to 2) lie flat where it lands: the white water at its foot.
 * A cascade is all its steps in one mesh.
 * Returns { positions, uvs, indices, length, T, drop, tiers }: uv = (distance along the lip in m, s) where
 * s 0..1 is the fall from lip to landing (time s * T after leaving the lip); T and drop are one step's.
 */
export function fallSheet(fall, options = {}) {
  const tiers = fallTiers(fall), pos = [], uv = [], idx = []; let first = null;
  for (const t of tiers) {
    const sh = tierSheet(t, tiers.length > 1 ? { rows: 14, maxCols: 200, ...options } : options), base = pos.length / 3;
    for (const v of sh.pos) pos.push(v); for (const v of sh.uv) uv.push(v); for (const v of sh.idx) idx.push(v + base);
    first = first || sh;
  }
  return { positions: new Float32Array(pos), uvs: new Float32Array(uv), indices: new Uint32Array(idx), length: first.length, T: first.T, reach: first.reach,
    cols: first.cols, rows: first.rows, foot: first.foot, drop: tiers[0].drop, tiers: tiers.length };
}

/**
 * Which way a new waterfall pours and how far it falls, from the ground on both sides of the edge.
 * surface(x, z) → height of what lies there under the edge's level, or NaN.
 * hints.face: the way the surface clicked faces, in plan ({x, z}; an edge drawn on a wall pours out of
 * the wall); hints.view: the way to the viewer ({x, z}), which decides where the ground does not.
 * Returns { side, drop, found }: the side it pours to (out of the face clicked, else to the lower
 * ground, else toward the viewer) and the drop down to the ground there (to height 0 where nothing
 * lies there). found is false on level ground, where there is nothing to fall from.
 */
export function probeFall(lipWorld, level, surface, { face = null, view = null } = {}) {
  const fall = { lip: lipWorld, side: "left" }, pts = lipPoints(fall, Math.max(0.2, 0.25)), ground = { left: [], right: [] };
  for (const p of pts) for (const d of [0.35, 0.7, 1.2]) for (const [name, s] of [["left", 1], ["right", -1]]) {
    const y = surface ? surface(p.x + p.nx * s * d, p.z + p.nz * s * d) : NaN;
    ground[name].push(Number.isFinite(y) ? Math.min(y, level) : Math.min(0, level));
  }
  const low = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length * 0.25)] ?? 0; };   // the lower quarter: a ledge half way does not count
  const l = low(ground.left), r = low(ground.right);
  // "left" as one direction for the whole edge, to hold the hints against
  const lx = pts.reduce((s, p) => s + p.nx, 0), lz = pts.reduce((s, p) => s + p.nz, 0);
  const by = (v) => (v && Math.hypot(v.x, v.z) > 0.35 && Math.abs(v.x * lx + v.z * lz) > 1e-6 ? (v.x * lx + v.z * lz > 0 ? "left" : "right") : null);
  const side = by(face) || (Math.abs(l - r) > 0.05 ? (r < l ? "right" : "left") : by(view) || "left"), drop = level - (side === "left" ? l : r);
  return { side, drop: round(clamp(drop > 0.12 ? drop : 1, ...FALL_LIMITS.drop)), found: drop > 0.12 };
}
