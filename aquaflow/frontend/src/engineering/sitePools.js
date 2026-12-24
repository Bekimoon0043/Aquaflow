/**
 * sitePools.js: pools drawn and edited by numbers (the pool tool of the 3D workspace).
 *
 * It writes the same data the 2D Site & basin designer writes: the first pool is the project's
 * `geometry` (+ pool type and sizes in `params`), every further pool is one more entry of `basins`
 * (engineering/basins.js). Everything here is in the plan frame (engineering x, y; metres) and pure:
 * a function takes the engineering state and returns the patch for `updateEngineering`.
 *
 *   poolFromShape(shape)            a drawn rectangle / circle / outline → { geometry, poolType, size }
 *   listPools(state)                what the panel shows: one row of numbers per pool
 *   addPoolPatch(state, shape)      → { patch, id }
 *   editPoolPatch(state, id, edit)  → { patch, movedFixtures }   (moving a pool takes the fixtures in it along)
 *   removePoolPatch(state, id)      → { patch }
 */
import { basinArea, basinOuterPoints, basinToGeometry, nextBasinId, reconcileBasins, tessellateGeometry, zonesForBasin } from "./basins.js";
import { pointInGeometry } from "./poolGeometry.js";

/** Limits of the numbers a pool is edited by (metres). */
export const POOL_LIMITS = {
  size: [0.5, 500], radius: [0.25, 250], position: [-5000, 5000],
  floorLevel: [-10, -0.05], wallHeight: [0.05, 10], waterLevel: [-5, 50],
};
/** A drawn shape smaller than this is a slip of the hand, not a pool (m). */
export const MIN_POOL_M = 0.3;

const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const r3 = (v) => Math.round(v * 1000) / 1000;
const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
const pt = (p) => ({ x: r3(Number(p.x)), y: r3(Number(p.y)) });
const boundsOf = (points) => {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  return { minX, maxX, minY, maxY, width: maxX - minX, length: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
};

/** Corner points of the rectangle between two plan points. */
export const rectPoints = (a, b) => {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }].map(pt);
};

/** Points of a closed outline without repeats (a double click gives the last point twice). */
export function cleanOutline(points = [], tolerance = 0.01) {
  const out = [];
  for (const p of points) {
    if (!Number.isFinite(Number(p?.x)) || !Number.isFinite(Number(p?.y))) continue;
    const q = pt(p), last = out[out.length - 1];
    if (!last || Math.hypot(q.x - last.x, q.y - last.y) > tolerance) out.push(q);
  }
  if (out.length > 2 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) <= tolerance) out.pop();
  return out;
}

/**
 * A drawn shape → the pool's data, or null when it is too small to be one.
 *   { kind: "rect", a, b }             two opposite corners
 *   { kind: "circle", center, radius } centre and radius
 *   { kind: "outline", points }        three or more corner points
 * Returns { geometry, poolType, size: { width, length, radius } }.
 */
export function poolFromShape(shape) {
  if (!shape) return null;
  if (shape.kind === "circle") {
    const radius = r3(Number(shape.radius));
    if (!(radius >= MIN_POOL_M / 2) || !shape.center) return null;
    return { geometry: { type: "circle", center: pt(shape.center), radius }, poolType: "circular", size: { width: r3(radius * 2), length: r3(radius * 2), radius } };
  }
  const points = shape.kind === "rect" ? (shape.a && shape.b ? rectPoints(shape.a, shape.b) : []) : cleanOutline(shape.points);
  if (points.length < 3) return null;
  const b = boundsOf(points);
  if (!(b.width >= MIN_POOL_M) || !(b.length >= MIN_POOL_M)) return null;
  const size = { width: r3(b.width), length: r3(b.length), radius: r3(Math.max(b.width, b.length) / 2) };
  return shape.kind === "rect"
    ? { geometry: { type: "rectangle", points, closed: true }, poolType: "rectangular", size }
    : { geometry: { type: "freeform", points, closed: true }, poolType: "freeform", size };
}

/** Every pool of the project as a basin (basins[0] is the project's `geometry`). */
export function poolsOf(state = {}) {
  if (Array.isArray(state.basins) && state.basins.length) return state.basins;
  return state.geometry ? reconcileBasins({ basins: [], geometry: state.geometry, poolType: state.poolType, params: state.params }) : [];
}

const isCircle = (b) => b?.type === "circle" && b.center && Number(b.radius) > 0;
const isEllipse = (b) => b?.type === "ellipse" && b.center && Number(b.rx) > 0 && Number(b.ry) > 0;
function isRect(b) {
  const o = b?.outer || [];
  if (isCircle(b) || isEllipse(b) || o.length !== 4) return false;
  const xs = new Set(o.map((p) => r3(p.x))), ys = new Set(o.map((p) => r3(p.y)));
  return xs.size === 2 && ys.size === 2;
}
/** "circle" | "ellipse" | "rect" | "outline" */
export const poolKind = (b) => (isCircle(b) ? "circle" : isEllipse(b) ? "ellipse" : isRect(b) ? "rect" : "outline");

/** One pool as the panel shows it: its place, size and levels (blank level = the standard one). */
export function poolRow(b, index = 0) {
  const kind = poolKind(b), box = boundsOf(basinOuterPoints(b));
  const c = kind === "circle" || kind === "ellipse" ? { x: Number(b.center.x), y: Number(b.center.y) } : { x: box.cx, y: box.cy };
  return {
    id: b.id, index, name: b.name || `Pool ${index + 1}`, kind,
    x: r3(c.x), y: r3(c.y), width: r3(box.width), length: r3(box.length),
    radius: kind === "circle" ? r3(Number(b.radius)) : r3(Math.max(box.width, box.length) / 2),
    floorLevel: num(b.floorLevel), wallHeight: num(b.wallHeight), waterLevel: num(b.waterLevel) ?? 0,
    clearWater: b.clearWater === true ? "on" : b.clearWater === false ? "off" : "auto",
    islands: (b.holes || []).length, area: r3(basinArea(b)),
  };
}

export const listPools = (state) => poolsOf(state).map(poolRow);

/**
 * World box ({minX, maxX, minZ, maxZ}) round every pool of a site-origin project, where plan
 * and world coordinates are the same; null for any other project (its pool is centred on the origin).
 */
export function sitePoolsBox(state = {}) {
  if (state.params?.siteOrigin !== true) return null;
  const pts = poolsOf(state).flatMap((b) => basinOuterPoints(b));
  if (!pts.length) return null;
  const b = boundsOf(pts);
  return { minX: b.minX, maxX: b.maxX, minZ: b.minY, maxZ: b.maxY };
}

const outlineOf = (b) => (isCircle(b) || isEllipse(b) ? basinToGeometry(b) : { points: basinOuterPoints(b) });
/** Fixtures standing inside the pool's outline (its islands included). */
export function fixturesInPool(fixtures = [], basin) {
  if (!basin) return [];
  const g = outlineOf(basin);
  return (fixtures || []).filter((f) => Number.isFinite(Number(f?.x)) && Number.isFinite(Number(f?.y)) && pointInGeometry({ x: Number(f.x), y: Number(f.y) }, g));
}

const shiftRing = (ring, dx, dy) => (ring || []).map((p) => ({ ...p, x: r3(Number(p.x) + dx), y: r3(Number(p.y) + dy) }));
const scaleRing = (ring, c, sx, sy) => (ring || []).map((p) => ({ ...p, x: r3(c.x + (Number(p.x) - c.x) * sx), y: r3(c.y + (Number(p.y) - c.y) * sy) }));

/** The basin moved by (dx, dy): outline, islands and centre. */
export function moveBasin(b, dx, dy) {
  const n = { ...b, outer: shiftRing(b.outer, dx, dy), holes: (b.holes || []).map((h) => shiftRing(h, dx, dy)) };
  if (b.center) n.center = { ...b.center, x: r3(Number(b.center.x) + dx), y: r3(Number(b.center.y) + dy) };
  if (Array.isArray(b.depthZones)) n.depthZones = b.depthZones.map((z) => ({ ...z, points: shiftRing(z.points, dx, dy) }));
  return n;
}

/** The basin with a new size: a circle its radius, a rectangle / ellipse / outline its width and length about its centre. */
export function resizeBasin(b, { width, length, radius } = {}) {
  const kind = poolKind(b);
  if (kind === "circle") {
    const r = num(radius) ?? (num(width) != null ? num(width) / 2 : null);
    if (r == null) return b;
    const next = { ...b, radius: r3(clamp(r, POOL_LIMITS.radius)) };
    return { ...next, outer: tessellateGeometry(next) };
  }
  const box = boundsOf(basinOuterPoints(b)), c = kind === "ellipse" ? { x: Number(b.center.x), y: Number(b.center.y) } : { x: box.cx, y: box.cy };
  const w = num(width) != null ? clamp(num(width), POOL_LIMITS.size) : box.width, l = num(length) != null ? clamp(num(length), POOL_LIMITS.size) : box.length;
  const sx = box.width > 1e-9 ? w / box.width : 1, sy = box.length > 1e-9 ? l / box.length : 1;
  if (kind === "ellipse") { const next = { ...b, rx: r3(w / 2), ry: r3(l / 2) }; return { ...next, outer: tessellateGeometry(next) }; }
  return { ...b, outer: scaleRing(b.outer, c, sx, sy), holes: (b.holes || []).map((h) => scaleRing(h, c, sx, sy)) };
}

const setOrDrop = (o, key, value) => { if (value === undefined || value === null) delete o[key]; else o[key] = value; };

/** Pool type and sizes the project keeps beside the first pool's outline. */
function legacyOf(basin, params = {}) {
  const kind = poolKind(basin), box = boundsOf(basinOuterPoints(basin));
  const keepType = basin.poolType && !["rectangular", "circular", "elliptical"].includes(basin.poolType) ? basin.poolType : "freeform";
  const poolType = kind === "circle" ? "circular" : kind === "ellipse" ? "elliptical" : kind === "rect" && (basin.type === "rectangle" || basin.poolType === "rectangular") ? "rectangular" : keepType;
  return { poolType, params: { ...params, width: r3(box.width), length: r3(box.length), radius: kind === "circle" ? r3(Number(basin.radius)) : r3(Math.max(box.width, box.length) / 2) } };
}

/** The patch that writes `basins` (first = the project's geometry) back to the engineering state. */
function writeBasins(state, basins) {
  if (!basins.length) return { geometry: null, basins: [] };
  const primary = basins[0], legacy = legacyOf(primary, state.params || {});
  const first = { ...primary, poolType: legacy.poolType };
  return { geometry: basinToGeometry(first), poolType: legacy.poolType, params: legacy.params, basins: [first, ...basins.slice(1)] };
}

/** Add a drawn pool: the first one is the project's pool, the next ones are further basins. Returns { patch, id } or null. */
export function addPoolPatch(state = {}, shape) {
  const made = poolFromShape(shape); if (!made) return null;
  const pools = poolsOf(state);
  if (!pools.length) {
    return { id: "basin-1", patch: { geometry: made.geometry, poolType: made.poolType, params: { ...(state.params || {}), ...made.size } } };
  }
  const id = nextBasinId(pools), n = Number(id.split("-").pop()) || pools.length + 1;
  const { points, ...rest } = made.geometry;
  const basin = {
    ...rest, id, name: `Basin ${n}`, outer: points || tessellateGeometry(made.geometry), holes: [], depthZones: [],
    poolType: made.poolType, params: { ...made.size, depth: Number(state.params?.depth) || 0.8 },
  };
  return { id, patch: { basins: [...pools, basin] } };
}

/**
 * Edit pool `id` by numbers. `edit` may hold: name, x, y (its centre), width, length, radius,
 * floorLevel, wallHeight, waterLevel (a blank level = the standard one), clearWater ("auto" | "on" | "off").
 * Moving the pool moves the fixtures standing in it and its depth zones with it.
 * Returns { patch, movedFixtures } or null when nothing changes.
 */
export function editPoolPatch(state = {}, id, edit = {}) {
  const pools = poolsOf(state), i = pools.findIndex((b) => b.id === id);
  if (i < 0) return null;
  const old = pools[i], row = poolRow(old, i);
  let next = { ...old };
  if (edit.name !== undefined) next.name = String(edit.name || old.id);
  if (edit.width !== undefined || edit.length !== undefined || edit.radius !== undefined) next = resizeBasin(next, edit);
  const tx = num(edit.x), ty = num(edit.y);
  const dx = tx != null ? r3(clamp(tx, POOL_LIMITS.position) - row.x) : 0, dy = ty != null ? r3(clamp(ty, POOL_LIMITS.position) - row.y) : 0;
  const moved = Math.abs(dx) > 1e-9 || Math.abs(dy) > 1e-9;
  if (moved) next = moveBasin(next, dx, dy);
  for (const key of ["floorLevel", "wallHeight", "waterLevel"]) {
    if (!(key in edit)) continue;
    const v = num(edit[key]);
    setOrDrop(next, key, v == null ? undefined : r3(clamp(v, POOL_LIMITS[key])));
  }
  if ("clearWater" in edit) setOrDrop(next, "clearWater", edit.clearWater === "on" || edit.clearWater === true ? true : edit.clearWater === "off" || edit.clearWater === false ? false : undefined);
  if (JSON.stringify(next) === JSON.stringify(old)) return null;

  const basins = pools.map((b, k) => (k === i ? next : b));
  const patch = i === 0 ? writeBasins(state, basins) : { basins };
  let movedFixtures = 0;
  if (moved) {
    const inside = new Set(fixturesInPool(state.fixtures, old).map((f) => f.id));
    movedFixtures = inside.size;
    if (inside.size) patch.fixtures = (state.fixtures || []).map((f) => (inside.has(f.id) ? { ...f, x: r3(Number(f.x) + dx), y: r3(Number(f.y) + dy) } : f));
    const mine = new Set(zonesForBasin(state.depthZones || [], old.id, pools[0].id));
    if (mine.size) patch.depthZones = (state.depthZones || []).map((z) => (mine.has(z) ? { ...z, points: shiftRing(z.points, dx, dy) } : z));
  }
  return { patch, movedFixtures, dx, dy };
}

/** Delete pool `id`. The fixtures in it stay where they are. Returns { patch } or null. */
export function removePoolPatch(state = {}, id) {
  const pools = poolsOf(state), i = pools.findIndex((b) => b.id === id);
  if (i < 0) return null;
  const basins = pools.filter((_, k) => k !== i);
  // Depth zones drawn in the pool go with it; the zone presets (no points) stay.
  const mine = new Set(zonesForBasin(state.depthZones || [], id, pools[0].id));
  const patch = i === 0 || !basins.length ? writeBasins(state, basins) : { basins };
  if (mine.size) patch.depthZones = (state.depthZones || []).map((z) => (mine.has(z) ? { ...z, points: [] } : z));
  return { patch };
}
