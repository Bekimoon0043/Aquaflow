/**
 * terrain.js - the land round a water park: its topography, roads and paths, car parks, planting beds and hedges.
 *
 * Each is a scene-graph node of type "model" whose props carry
 *   landscape: { kind, ... }
 * ModelLayer draws it (components/preview/landscape.js) in the 3D view, the Studio look and AquaFlow Render.
 * Points are plan [x, y] in metres in the node's own frame (y = world z); the node's place moves them all.
 *
 *   terrain  { size: [w, d], cell, relief, slope: [sx, sy] (m per m), seed, level, platform: [[x, y]...], blend }
 *            natural ground with hills (relief m, fractal), on a slope, graded flat to `level` inside the platform
 *            (the park, its car park) and back to the natural ground over `blend` metres round it (the batter)
 *   road     { pts, width, kerb, lines }        asphalt with kerbs and a dashed centre line
 *   path     { pts, width, surface }            a footpath (paving, gravel, timber)
 *   parking  { rows, bays, bayW, bayL, aisle }  a car park: bays both sides of each aisle, white lines
 *   bed      { pts, plants, density, height }   a raised planting bed: soil, shrubs, flowers or grasses
 *   hedge    { pts, height, width }             a clipped hedge along a line
 *
 * Pure: no three.js. Heights here, meshes in landscape.js; quantities for cost.js.
 */
const num = (v, d = 0) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const r2 = (v) => Math.round(v * 100) / 100;

export const LANDSCAPE_KINDS = {
  terrain: { label: "Terrain (site topography)", defaults: { size: [200, 200], cell: 4, relief: 6, slope: [0.01, 0.02], seed: 7, level: 0, platform: [], blend: 25 } },
  road: { label: "Road", defaults: { pts: [[0, 0], [40, 0]], width: 7, kerb: true, lines: true } },
  path: { label: "Footpath", defaults: { pts: [[0, 0], [20, 0]], width: 2.5, surface: "paving" } },
  parking: { label: "Car park", defaults: { rows: 2, bays: 12, bayW: 2.5, bayL: 5, aisle: 6.5 } },
  bed: { label: "Planting bed", defaults: { pts: [[-4, -1.5], [4, -1.5], [4, 1.5], [-4, 1.5]], plants: "shrubs", density: 1.2, height: 0.25 } },
  hedge: { label: "Hedge", defaults: { pts: [[0, 0], [10, 0]], height: 1.2, width: 0.8 } },
};
export const PLANTS = { shrubs: "Shrubs", flowers: "Flowers", grasses: "Ornamental grasses", mixed: "Shrubs and flowers" };
export const PATH_SURFACES = { paving: "Paving slabs", gravel: "Gravel", timber: "Timber boardwalk" };

const pts2 = (v, d) => (Array.isArray(v) && v.length >= 2 ? v.map((p) => [num(p?.[0] ?? p?.x), num(p?.[1] ?? p?.y ?? p?.z)]) : d);

/** A complete landscape spec, or null. */
export function normalizeLandscape(spec) {
  const def = spec && LANDSCAPE_KINDS[spec.kind];
  if (!def) return null;
  const d = def.defaults, out = { kind: spec.kind };
  switch (spec.kind) {
    case "terrain": Object.assign(out, { size: [Math.max(10, num(spec.size?.[0], d.size[0])), Math.max(10, num(spec.size?.[1], d.size[1]))], cell: Math.max(0.5, Math.min(20, num(spec.cell, d.cell))), relief: Math.max(0, Math.min(80, num(spec.relief, d.relief))),
      slope: [num(spec.slope?.[0], d.slope[0]), num(spec.slope?.[1], d.slope[1])], seed: Math.round(num(spec.seed, d.seed)), level: num(spec.level, 0), platform: pts2(spec.platform, []), blend: Math.max(1, num(spec.blend, d.blend)) }); break;
    case "road": Object.assign(out, { pts: pts2(spec.pts, d.pts), width: Math.max(2, num(spec.width, d.width)), kerb: spec.kerb !== false, lines: spec.lines !== false }); break;
    case "path": Object.assign(out, { pts: pts2(spec.pts, d.pts), width: Math.max(0.6, num(spec.width, d.width)), surface: PATH_SURFACES[spec.surface] ? spec.surface : "paving" }); break;
    case "parking": Object.assign(out, { rows: Math.max(1, Math.min(10, Math.round(num(spec.rows, d.rows)))), bays: Math.max(1, Math.min(60, Math.round(num(spec.bays, d.bays)))), bayW: Math.max(2, num(spec.bayW, d.bayW)), bayL: Math.max(4, num(spec.bayL, d.bayL)), aisle: Math.max(3, num(spec.aisle, d.aisle)) }); break;
    case "bed": Object.assign(out, { pts: pts2(spec.pts, d.pts), plants: PLANTS[spec.plants] ? spec.plants : "shrubs", density: Math.max(0.1, Math.min(6, num(spec.density, d.density))), height: Math.max(0, Math.min(1, num(spec.height, d.height))) }); break;
    case "hedge": Object.assign(out, { pts: pts2(spec.pts, d.pts), height: Math.max(0.3, Math.min(4, num(spec.height, d.height))), width: Math.max(0.3, Math.min(3, num(spec.width, d.width))) }); break;
    default: return null;
  }
  return out;
}

/** The landscape of a node's props, or null. */
export const landscapeOf = (props) => (props && !props.assetId ? normalizeLandscape(props.landscape) : null);
/** Text that changes exactly when the drawn landscape changes. */
export const landscapeKey = (spec) => { const s = normalizeLandscape(spec); return s ? JSON.stringify(s) : ""; };
/** A new node's spec (SceneEditor.addAtFocus). */
export const landscapeSpec = (kind, index = 0, extra = {}) => (LANDSCAPE_KINDS[kind] ? { type: "model", name: `${LANDSCAPE_KINDS[kind].label}${index > 0 ? ` ${index}` : ""}`, props: { landscape: { kind, ...structuredClone(LANDSCAPE_KINDS[kind].defaults), ...extra } } } : null);

// ── terrain heights ──────────────────────────────────────────────────────────────────────────────
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Distance from a plan point to a polygon's outline (negative inside). */
export function polygonDistance(x, y, poly = []) {
  if (poly.length < 3) return Infinity;
  let d = Infinity, inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay || 1e-12) + ax) inside = !inside;
    const ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t));
  }
  return inside ? -d : d;
}

/** The natural ground (no grading) at a plan point: hills of `relief` metres on the slope. */
export function naturalHeight(t, x, y) {
  let h = 0, amp = 1, f = 1 / 60, tot = 0;
  for (let o = 0; o < 5; o++) { h += amp * (vnoise(x * f, y * f, t.seed + o) - 0.5); tot += amp * 0.5; amp *= 0.5; f *= 2; }
  return (h / tot) * t.relief + t.slope[0] * x + t.slope[1] * y;
}

/** The finished ground at a plan point: flat on the platform, natural beyond the batter, a smooth slope between. */
export function terrainHeight(spec, x, y) {
  const t = normalizeLandscape({ kind: "terrain", ...spec });
  if (!t) return 0;
  const d = polygonDistance(x, y, t.platform);
  if (d <= 0) return t.level;
  const n = naturalHeight(t, x, y), k = Math.min(1, d / t.blend), s = k * k * (3 - 2 * k);
  return t.level + (n - t.level) * s;
}

/** The terrain as a grid: { nx, ny, x0, y0, cell, h: Float32Array (row-major, ny rows of nx) }. */
export function terrainGrid(spec) {
  const t = normalizeLandscape({ kind: "terrain", ...spec }), nx = Math.ceil(t.size[0] / t.cell) + 1, ny = Math.ceil(t.size[1] / t.cell) + 1;
  const x0 = -t.size[0] / 2, y0 = -t.size[1] / 2, h = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = terrainHeight(t, x0 + i * t.cell, y0 + j * t.cell);
  return { nx, ny, x0, y0, cell: t.cell, h, level: t.level, platform: t.platform };
}

/**
 * Earthworks of the grading: cut and fill (m³) between the natural ground and the finished ground, over the
 * terrain's grid. Cut is ground taken away, fill is ground brought in.
 */
export function earthworks(spec) {
  const t = normalizeLandscape({ kind: "terrain", ...spec }), g = terrainGrid(t), a = g.cell * g.cell;
  let cut = 0, fill = 0;
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const x = g.x0 + i * g.cell, y = g.y0 + j * g.cell, dz = g.h[j * g.nx + i] - naturalHeight(t, x, y); if (dz > 0) fill += dz * a; else cut -= dz * a; }
  return { cutM3: Math.round(cut), fillM3: Math.round(fill), areaM2: Math.round(t.size[0] * t.size[1]) };
}

// ── lines and areas ──────────────────────────────────────────────────────────────────────────────
export const lineLength = (pts = []) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
export const polyArea = (pts = []) => Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

/**
 * The two edges of a strip of `width` along a line: [{ l: [x, y], r: [x, y], u (distance along) }...], mitred at
 * the bends.
 */
export function stripEdges(pts = [], width = 1) {
  const out = [], hw = width / 2;
  let u = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    let k = 1;
    if (i > 0 && i < pts.length - 1) { const d1 = [p[0] - a[0], p[1] - a[1]], l1 = Math.hypot(...d1) || 1, n1 = [-d1[1] / l1, d1[0] / l1]; k = 1 / Math.max(0.35, n1[0] * -dy + n1[1] * dx); }
    if (i) u += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    out.push({ l: [p[0] - dy * hw * k, p[1] + dx * hw * k], r: [p[0] + dy * hw * k, p[1] - dx * hw * k], u });
  }
  return out;
}

/** The bays of a car park in its own frame: [{ x, y, turn }] (centres), and its outline { w, d }. */
export function parkingBays(spec) {
  const s = normalizeLandscape({ kind: "parking", ...spec }), w = s.bays * s.bayW, rowD = 2 * s.bayL + s.aisle, d = s.rows * rowD, bays = [];
  for (let r = 0; r < s.rows; r++) for (const side of [0, 1]) for (let b = 0; b < s.bays; b++) bays.push({ x: -w / 2 + (b + 0.5) * s.bayW, y: -d / 2 + r * rowD + (side ? s.bayL + s.aisle + s.bayL / 2 : s.bayL / 2), turn: side ? 180 : 0 });
  return { bays, w, d };
}

/** Quantities of one landscape node, for cost.js: { kind, label, areaM2?, lengthM?, count?, ... }. */
export function landscapeQuantities(spec) {
  const s = normalizeLandscape(spec);
  if (!s) return null;
  switch (s.kind) {
    case "terrain": { const e = earthworks(s); return { kind: s.kind, areaM2: e.areaM2 - Math.round(polyArea(s.platform)), cutM3: e.cutM3, fillM3: e.fillM3, platformM2: Math.round(polyArea(s.platform)) }; }
    case "road": { const L = lineLength(s.pts); return { kind: s.kind, lengthM: r2(L), areaM2: r2(L * s.width), kerbM: s.kerb ? r2(2 * L) : 0, lineM: s.lines ? r2(L / 2) : 0 }; }
    case "path": { const L = lineLength(s.pts); return { kind: s.kind, surface: s.surface, lengthM: r2(L), areaM2: r2(L * s.width) }; }
    case "parking": { const p = parkingBays(s); return { kind: s.kind, bays: p.bays.length, areaM2: r2(p.w * p.d), lineM: r2(p.bays.length * (s.bayL + 0.5)) }; }
    case "bed": { const A = polyArea(s.pts); return { kind: s.kind, plants: s.plants, areaM2: r2(A), count: Math.round(A * s.density), edgingM: r2(lineLength([...s.pts, s.pts[0]])) }; }
    case "hedge": { const L = lineLength(s.pts); return { kind: s.kind, lengthM: r2(L), count: Math.ceil(L * 3) }; }
    default: return null;
  }
}
