/**
 * parkModel.js - a water park project read as the things a park engineer works with, for hydraulics.js,
 * structure.js, cost.js and drawings.js.
 *
 * readPark(engineering) → {
 *   pools:     [{ id, name, use, depth, shallow, deep, area, perimeter, volume, outer, holes, waves?, current? }]
 *   features:  [{ id, name, item, cat, x, y, h, turn, scale, summary, catalog }]   play equipment (plan x, y; turn in degrees)
 *   decor:     [{ id, name, assetId?, primitive?, x, y, h }]                      library models and shapes
 *   surfaces:  [{ id, label, type, area, perimeter, points }]                      ground surfaces
 *   fixtures, pumps, terrain, roads, gardens                                       as stored
 *   box:       { minX, minY, maxX, maxY }                                          the pools and equipment
 * }
 * Plan: x across, y = world z. Pure: no three.js.
 */
import { PLAY_ITEM_BY_ID, playFeatureOf, playFeatureSummary } from "./playFeature.js";
import { surfaceMetrics } from "../siteSurfaces.js";

const num = (v, d = 0) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
export const r2 = (v) => Math.round(v * 100) / 100;
export const r3 = (v) => Math.round(v * 1000) / 1000;

/**
 * What a pool is for: sets its turnover, bather density and the checks on it.
 *   kids     toddler and children's pools, shallow (≤ 0.6 m)
 *   leisure  family / activity pools
 *   wave     wave pools (a beach at the shallow end, a wave machine at the deep end)
 *   river    lazy rivers (a current round a loop)
 *   runout   slide run-out and plunge pools
 *   pad      the collection tank of a splash pad (no standing water)
 */
export const POOL_USES = {
  kids: { label: "Children's pool", turnoverH: 1, m2PerBather: 2.2, depth: 0.35 },
  leisure: { label: "Leisure / family pool", turnoverH: 3, m2PerBather: 3, depth: 1.0 },
  wave: { label: "Wave pool", turnoverH: 2, m2PerBather: 3, depth: 1.2 },
  river: { label: "Lazy river", turnoverH: 2, m2PerBather: 4, depth: 0.9 },
  runout: { label: "Slide run-out pool", turnoverH: 1, m2PerBather: 5, depth: 1.0 },
  pad: { label: "Splash pad tank", turnoverH: 0.5, m2PerBather: 2.2, depth: 0 },
};

/** The use of a pool: its own `use`, else read from its name. */
export function poolUse(basin = {}) {
  if (POOL_USES[basin.use]) return basin.use;
  const n = `${basin.name || ""} ${basin.id || ""}`.toLowerCase();
  if (/wave/.test(n)) return "wave";
  if (/lazy|river/.test(n)) return "river";
  if (/run-?out|plunge|landing|splash ?down/.test(n)) return "runout";
  if (/kid|toddler|child|paddl|baby/.test(n)) return "kids";
  return "leisure";
}

/** Signed area of a ring (x, y points). */
const ringArea = (pts = []) => { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += num(a.x) * num(b.y) - num(b.x) * num(a.y); } return s / 2; };
const ringLength = (pts = []) => { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += Math.hypot(num(b.x) - num(a.x), num(b.y) - num(a.y)); } return s; };
export function pointInRing(p, pts = []) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y || 1e-12) + a.x) inside = !inside;
  }
  return inside;
}

/**
 * A lazy river drawn as one "keyhole" outline (round the outside, back round the island) has a perimeter that
 * counts both banks, and its width is its area over half that.
 */
function poolOf(b, zones = []) {
  const use = poolUse(b), outer = (b.outer || []).map((p) => ({ x: num(p.x), y: num(p.y) })), holes = (b.holes || []).map((h) => h.map((p) => ({ x: num(p.x), y: num(p.y) })));
  const area = Math.max(0, Math.abs(ringArea(outer)) - holes.reduce((s, h) => s + Math.abs(ringArea(h)), 0));
  const perimeter = ringLength(outer) + holes.reduce((s, h) => s + ringLength(h), 0);
  // depth: its own, the number in its name ("Kids' pool (0.35 m)"), a depth zone drawn in it, the use's usual
  const named = /\((\d+(?:\.\d+)?)\s*m\)/.exec(b.name || "");
  const zone = zones.find((z) => z.points?.length >= 3 && outer.length >= 3 && pointInRing(z.points.reduce((c, p, _, a) => ({ x: c.x + p.x / a.length, y: c.y + p.y / a.length }), { x: 0, y: 0 }), outer));
  const depth = num(b.params?.depth, 0) > 0 ? num(b.params.depth) : named ? Number(named[1]) : zone && num(zone.depth) > 0 ? num(zone.depth) : POOL_USES[use].depth;
  // a wave pool slopes from a beach (0) to its deep end; others are level, or slope between shallow and deep
  const shallow = num(b.params?.shallow, use === "wave" ? 0 : depth), deep = num(b.params?.deep, use === "wave" ? Math.max(depth, 1.8) : depth);
  const mean = use === "wave" ? (shallow + deep) / 2 : (shallow + deep) / 2;
  const out = { id: b.id, name: b.name || b.id, use, label: POOL_USES[use].label, depth: r3(mean), shallow: r3(shallow), deep: r3(deep), area: r2(area), perimeter: r2(perimeter), volume: r2(area * mean), outer, holes, waterLevel: num(b.waterLevel, 0) };
  if (use === "wave") out.waves = { heightM: num(b.waves?.heightM, 1.0), periodS: num(b.waves?.periodS, 4), front: num(b.waves?.frontM, 0) || null, from: num(b.waves?.from, 0) };
  if (use === "river") out.current = { speedMs: num(b.current?.speedMs, 0.7), widthM: num(b.current?.widthM, 0) || r2(area / Math.max(1, perimeter / 2)) };
  return out;
}

const scaleOf = (s) => (s && typeof s === "object" ? (Math.abs(num(s.x, 1)) + Math.abs(num(s.y, 1)) + Math.abs(num(s.z, 1))) / 3 : Math.abs(num(s, 1)) || 1);

/** The park of a project's engineering object (or of a whole .aqua project: its `engineering`). */
export function readPark(eng = {}) {
  const e = eng.engineering && !eng.basins ? eng.engineering : eng;
  const zones = e.depth_zones || e.depthZones || [];
  const pools = (e.basins || []).filter((b) => (b.outer || []).length >= 3).map((b) => poolOf(b, zones));
  const features = [], decor = [];
  for (const m of e.site_models || []) {
    const t = m.transform || {}, pos = t.position || {}, rot = t.rotation || {}, spec = playFeatureOf(m.props);
    const base = { id: m.id, name: m.name || m.id, x: r3(num(pos.x)), y: r3(num(pos.z)), h: r3(num(pos.y)), turn: r3(-num(rot.y)), scale: scaleOf(t.scale) };
    if (spec) {
      const item = PLAY_ITEM_BY_ID.get(spec.item);
      features.push({ ...base, item: spec.item, cat: item.cat, catalog: item, summary: playFeatureSummary(spec), waterFlow: m.props.waterFlow || null });
    } else decor.push({ ...base, assetId: m.props?.assetId || null, primitive: m.props?.primitive || null, material: m.props?.material || null });
  }
  const surfaces = (e.site_surfaces || []).filter((s) => (s.points || []).length >= 3).map((s) => ({ id: s.id, label: s.label || s.id, type: s.type || "grass", points: s.points, ...surfaceMetrics(s.points) }));
  const fixtures = e.fixtures || [], pumps = fixtures.filter((f) => /^pump/.test(f.type || ""));
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const grow = (x, y) => { box.minX = Math.min(box.minX, x); box.minY = Math.min(box.minY, y); box.maxX = Math.max(box.maxX, x); box.maxY = Math.max(box.maxY, y); };
  for (const p of pools) for (const q of p.outer) grow(q.x, q.y);
  for (const f of features) grow(f.x, f.y);
  if (!Number.isFinite(box.minX)) Object.assign(box, { minX: -10, minY: -10, maxX: 10, maxY: 10 });
  return { name: e.projectName || e.name || "Water park", pools, features, decor, surfaces, fixtures, pumps, terrain: e.terrain || null, roads: e.roads || [], gardens: e.gardens || [], box };
}

/** The pool a plan point stands in, or null. */
export const poolAt = (park, x, y) => park.pools.find((p) => pointInRing({ x, y }, p.outer) && !p.holes.some((h) => pointInRing({ x, y }, h))) || null;
