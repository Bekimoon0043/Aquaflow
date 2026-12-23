// A river drawn by the designer: a body of water laid over a river bed (an imported model with
// its stones, or bare ground), the project's "river" water feature that AquaFlow Render draws
// (render/src/waterFeatures.js):
//   { type: "river", id, name, path: [{x, y, level, width, drop?, bed?}], depth, speed, flow, banks, fixtureId? }
//     path   plan metres (x right, y down the screen, as everywhere in AquaFlow), from where the water
//            comes from to where it goes
//     level  height of the water surface there above 0 (m);  width  of the river there (m)
//     drop   a step right after that point (m): the water falls across the full width (Render draws a fall)
//     bed    height of the bed clicked there (m). Only the Studio reads it: the water stands `depth` above it.
//            Rivers written by scripts have none; their levels are kept as written.
//     depth  water depth above the bed (m; Render: the depth of the bed it builds with `banks`)
//     speed  surface speed on flat stretches (m/s)
//     flow   amount of water (L/s; Render pours it over the steps)
//     banks  Render builds simple stone banks and a bed (for a river on bare ground)
//     whiteWater, stoneFoam, wakes; and for its steps columns, glassyLip, veils, footFoam, footMist
//            how it looks in AquaFlow Render (waterLooks.js); absent = as before
// Pure geometry: no three.js, no DOM. World frame here is {x, z} metres with level up, as in waterFlow.js.

import { FALL_LOOK_KEYS, RIVER_LOOK_KEYS, withLookKeys } from "./waterLooks.js";

const num = (v, d = 0) => (v !== null && v !== "" && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round = (v, n = 1000) => Math.round(v * n) / n;

export const RIVER_TYPE = "river";
export const RIVER_LIMITS = { width: [0.2, 200], depth: [0.02, 20], speed: [0.02, 8], flow: [1, 100000], drop: [0, 100], level: [-50, 1000] };
export const RIVER_DEFAULTS = { width: 3, depth: 0.35, speed: 0.8, flow: 100 };
/** A fall between two points of more than this (m) is offered as a step. */
export const STEP_MIN = 0.3;
/** Width Render gives a point without one (m). */
const RENDER_WIDTH = 3;

export const isRiver = (f) => f?.type === RIVER_TYPE;

/** A point in its own frame ({x, y} plan or {x, z} world). */
const frameKey = (p) => ("z" in p && !("y" in p) ? "z" : "y");

/**
 * A usable river, or null. Numbers are read as numbers; levels, widths and steps are kept as they
 * are (a river a script wrote means the same after a save). Fields the Studio does not know are kept.
 */
export function normalizeRiver(f) {
  if (!isRiver(f)) return null;
  const path = (Array.isArray(f.path) ? f.path : []).filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p[frameKey(p)])))
    .map((p) => {
      const k = frameKey(p), q = { ...p, x: Number(p.x), [k]: Number(p[k]), level: num(p.level), width: clamp(num(p.width, RENDER_WIDTH), ...RIVER_LIMITS.width) };
      if (num(p.drop) > 0) q.drop = clamp(num(p.drop), ...RIVER_LIMITS.drop); else delete q.drop;
      if (p.bed === undefined || p.bed === null || !Number.isFinite(Number(p.bed))) delete q.bed; else q.bed = Number(p.bed);
      return q;
    });
  if (path.length < 2) return null;
  const out = { ...f, type: RIVER_TYPE, path, depth: clamp(num(f.depth, 0.6), ...RIVER_LIMITS.depth), speed: clamp(num(f.speed, 0.6), ...RIVER_LIMITS.speed), banks: !!f.banks };
  if (f.flow !== undefined && f.flow !== null) out.flow = clamp(num(f.flow, 90), ...RIVER_LIMITS.flow);
  withLookKeys(out, f, [...RIVER_LOOK_KEYS, ...FALL_LOOK_KEYS]);   // how it and its steps look in AquaFlow Render (waterLooks.js)
  return out;
}

/** The rivers among a project's water features, normalised. */
export function riversOf(features) { return (features || []).map(normalizeRiver).filter(Boolean); }

/**
 * Water does not run uphill: each point's level is at most the level the water has before it
 * (the previous point's, less its step). Returns { path, clamped: [indices held down] }.
 */
export function clampLevels(path) {
  const out = [], clamped = [];
  for (let i = 0; i < path.length; i++) {
    const p = { ...path[i] };
    if (i) {
      const prev = out[i - 1], cap = round(num(prev.level) - num(prev.drop));
      if (num(p.level) > cap + 1e-6) { p.level = cap; clamped.push(i); }
    }
    out.push(p);
  }
  return { path: out, clamped };
}

/**
 * Where the water drops more than STEP_MIN between two points without a step there:
 * [{ index (the upper point), drop (m) }].
 */
export function stepCandidates(path, min = STEP_MIN) {
  const out = [];
  for (let i = 0; i < path.length - 1; i++) {
    const d = num(path[i].level) - num(path[i].drop) - num(path[i + 1].level);
    if (d > min + 1e-6) out.push({ index: i, drop: round(d, 100) });
  }
  return out;
}

/** A step (a fall) right after point `index`, as high as the water drops to the next point; or no step (drop 0). */
export function setStep(river, index, on = true) {
  const path = river.path.map((p) => ({ ...p }));
  const p = path[index], q = path[index + 1]; if (!p || !q) return river;
  if (on) { const d = round(num(p.level) - num(q.level), 100); if (d > 0.02) p.drop = d; else delete p.drop; }
  else delete p.drop;
  return { ...river, path };
}

/** Points that were held down by clampLevels: their water lies above the clicked bed by more than the depth. */
export function heldPoints(river) {
  const out = [];
  river.path.forEach((p, i) => { if (Number.isFinite(p.bed) && num(p.level) < p.bed + river.depth - 0.005) out.push({ index: i, bed: p.bed, level: num(p.level) }); });
  return out;
}

/** Levels from the beds (where the points have one) and the depth, held so that the water does not run uphill. */
export function relevel(river) {
  const path = river.path.map((p) => (Number.isFinite(p.bed) ? { ...p, level: round(p.bed + river.depth) } : { ...p }));
  // A step stays only where the water still drops after it.
  const { path: held } = clampLevels(path);
  for (let i = 0; i < held.length - 1; i++) if (held[i].drop && num(held[i].level) - num(held[i + 1].level) < 0.02) delete held[i].drop;
  return { ...river, path: held };
}

/**
 * A new river from clicked points on the bed (plan frame: {x, y, level = height of the bed, onSurface?}).
 * Each point's water stands `depth` above the bed, never higher than the water before it.
 * settings: { width, depth, speed, flow, banks }. banks: when not set, on for a river clicked on bare
 * ground only (Render then builds banks and a bed; a model has its own).
 */
export function createRiver(points, features = [], settings = {}) {
  if (!Array.isArray(points) || points.length < 2) return null;
  const ids = new Set((features || []).map((f) => f?.id)), names = new Set((features || []).map((f) => f?.name));
  let n = 1, k = 1; while (ids.has(`river-${n}`)) n++; while (names.has(`River ${k}`)) k++;
  const s = { ...RIVER_DEFAULTS, ...settings }, depth = clamp(num(s.depth, RIVER_DEFAULTS.depth), ...RIVER_LIMITS.depth);
  const width = clamp(num(s.width, RIVER_DEFAULTS.width), ...RIVER_LIMITS.width);
  const banks = typeof settings.banks === "boolean" ? settings.banks : !points.some((p) => p.onSurface);
  const path = points.map((p) => ({ x: round(num(p.x)), y: round(num(p.y)), level: round(num(p.level) + depth), width: round(num(p.width, width), 100), bed: round(num(p.level)) }));
  return normalizeRiver({ type: RIVER_TYPE, id: `river-${n}`, name: `River ${k}`, path: clampLevels(path).path, depth,
    speed: clamp(num(s.speed, RIVER_DEFAULTS.speed), ...RIVER_LIMITS.speed), flow: clamp(num(s.flow, RIVER_DEFAULTS.flow), ...RIVER_LIMITS.flow), banks });
}

/** Mean width of a river (m). */
export function riverWidth(river) { return river.path.reduce((s, p) => s + num(p.width, RENDER_WIDTH), 0) / Math.max(1, river.path.length); }

/** Length of a river along its points (plan or world frame), m. */
export function riverLength(river) {
  let l = 0; const k = frameKey(river.path[0]);
  for (let i = 1; i < river.path.length; i++) l += Math.hypot(river.path[i].x - river.path[i - 1].x, river.path[i][k] - river.path[i - 1][k]);
  return l;
}

/** A river in the world frame: path points {x, z, level, width, drop?}. toWorld({x, y}) → {x, z}. */
export function riverInWorld(f, toWorld) {
  const n = normalizeRiver(f); if (!n) return null;
  return { ...n, path: n.path.map((p) => { const w = toWorld({ x: p.x, y: p.y }); const { y: _y, ...rest } = p; return { ...rest, x: w.x, z: w.z }; }) };
}

/** Points every `step` metres along a world path, numbers in between interpolated (steps only on the original points). */
function resample(pts, step) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(l / step));
    for (let k = 0; k < n; k++) { const t = k / n; out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, level: a.level + (b.level - a.level) * t, width: a.width + (b.width - a.width) * t }); }
  }
  const e = pts.at(-1); out.push({ x: e.x, z: e.z, level: e.level, width: e.width });
  return out;
}

/** Rounds the corners (Chaikin), keeping the ends. */
function smooth(pts, n = 2) {
  let p = pts;
  for (let r = 0; r < n && p.length > 2; r++) {
    const o = [p[0]], mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, level: a.level + (b.level - a.level) * t, width: a.width + (b.width - a.width) * t });
    for (let i = 0; i < p.length - 1; i++) o.push(mix(p[i], p[i + 1], 0.25), mix(p[i], p[i + 1], 0.75));
    o.push(p.at(-1)); p = o;
  }
  return p;
}

/**
 * The runs of a world-frame river between its steps, as Render cuts them: each run is a sloped
 * surface; after a step the next run starts at the step's foot. Returns { runs: [[points]], steps: [fall] }:
 * a step is a world-frame fall feature ({lip, level, drop, flow, side}) across the river (waterFalls.js fallSheet).
 */
export function riverRuns(river) {
  const path = river.path.map((p) => ({ x: p.x, z: p.z, level: num(p.level), width: num(p.width, RENDER_WIDTH), drop: num(p.drop) }));
  const runs = [], steps = []; let run = [];
  for (let i = 0; i < path.length; i++) {
    const p = path[i]; run.push(p);
    if (p.drop > 0 && i < path.length - 1) {
      if (run.length >= 2) runs.push(run);
      const q = path[i + 1], d = Math.hypot(q.x - p.x, q.z - p.z) || 1, dx = (q.x - p.x) / d, dz = (q.z - p.z) / d, w = p.width / 2;
      // The lip runs across the river so that its "left" is downstream (as Render's step falls).
      steps.push({ type: "fall", id: `${river.id}~step${i}`, lip: [{ x: p.x + dz * w, z: p.z - dx * w }, { x: p.x - dz * w, z: p.z + dx * w }],
        level: p.level, drop: p.drop, flow: num(river.flow, 90), side: "left", style: "sheet", index: i });
      run = [{ ...p, level: p.level - p.drop, drop: 0 }];
    }
  }
  if (run.length >= 2) runs.push(run);
  return { runs, steps };
}

/**
 * The water surface of a world-frame river as ribbons at its levels, one per run between steps.
 * Returns [{ positions, uvs, fades, indices }]: uv = (across in m, along in m), fade 1 in the body, 0 at the banks.
 */
export function riverRibbons(river, { step = 0.4, across = 8, lift = 0 } = {}) {
  const out = [];
  for (const run of riverRuns(river).runs) {
    const pts = smooth(resample(run, step)), pos = [], uv = [], fade = [], idx = [];
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, tx = dx / l, tz = dz / l, w = pts[i].width / 2;
      if (i) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      for (let k = 0; k <= across; k++) {
        const o = (k / across) * 2 - 1;
        pos.push(pts[i].x - tz * w * o, pts[i].level + lift, pts[i].z + tx * w * o); uv.push(o * w, s); fade.push(Math.min(1, (1 - Math.abs(o)) * 4 + 0.25));
      }
    }
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < across; k++) { const a = i * (across + 1) + k, b = a + across + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    out.push({ positions: new Float32Array(pos), uvs: new Float32Array(uv), fades: new Float32Array(fade), indices: new Uint32Array(idx) });
  }
  return out;
}
