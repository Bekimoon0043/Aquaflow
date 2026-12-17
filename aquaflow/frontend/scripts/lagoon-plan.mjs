// Plan of the "Lagoon" site (after the client's film B): one round plaza with a large pool, two
// leaf pools in front, a curved colonnade at the back. Metres, origin = plaza centre, x right,
// y toward the audience (= world z). Shared by the model script and the project script.
const DEG = Math.PI / 180, r3 = (v) => Math.round(v * 1000) / 1000, TAU = 2 * Math.PI;
export const POOL_R = 22, PATH = { x: 0, y: 26.5 }, MAIN_CUT = 20.4, LEAF_R = 18.2, ROUND = { x: 6.6, y: 15.6, r: 3.4 };
const arc = (cx, cy, r, a0, a1, step = 0.6) => { const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) * r / step)); return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return { x: r3(cx + r * Math.cos(a)), y: r3(cy + r * Math.sin(a)) }; }); };
/** Angles at which circle (c, r) meets the plaza pool circle: left and right crossing points. */
function cross(r) { const d = PATH.y, y = (POOL_R ** 2 - r ** 2 + d * d) / (2 * d), x = Math.sqrt(POOL_R ** 2 - y * y); return { x, y, a: Math.atan2(y, x), b: Math.atan2(y - d, x) }; }
const m = cross(MAIN_CUT), l = cross(LEAF_R);
const main = [...arc(0, 0, POOL_R, Math.PI - m.a, TAU + m.a), ...arc(PATH.x, PATH.y, MAIN_CUT, m.b, -Math.PI - m.b).slice(1, -1)];
const top = arc(PATH.x, PATH.y, LEAF_R, -Math.PI - l.b, l.b), bottom = arc(0, 0, POOL_R, l.a, Math.PI - l.a);
const out = (p) => Math.hypot(p.x - ROUND.x, p.y - ROUND.y) > ROUND.r;
const leaf = (side) => {
  const keep = (p) => out(p) && (side < 0 ? p.x < ROUND.x : p.x > ROUND.x), t = top.filter(keep), b = bottom.filter(keep);
  const [from, to] = side < 0 ? [t.at(-1), b[0]] : [b.at(-1), t[0]], ang = (p) => Math.atan2(p.y - ROUND.y, p.x - ROUND.x);
  let a0 = ang(from), a1 = ang(to); if (side < 0) { while (a1 > a0) a1 -= TAU; while (a1 < a0 - Math.PI * 1.2) a1 += TAU; if (a0 < 0) { a0 += TAU; } if (a1 < 0) a1 += TAU; } else { while (a1 > a0 + Math.PI) a1 -= TAU; while (a1 < a0 - Math.PI) a1 += TAU; }
  const ring = arc(ROUND.x, ROUND.y, ROUND.r, a0, a1).slice(1, -1);
  return side < 0 ? [...t, ...ring, ...b] : [...t, ...b, ...ring];
};
export const POOLS = { main, left: leaf(-1), right: leaf(1) };
export const COLONNADE = { from: -152, to: -28, inner: 23.3, outer: 25.5, under: 4.5, top: 5.6, columns: 15, bulge: 2.2, bulgeHalf: 15 };
export const PLAZA_R = 31, BAND = [28.4, 29.3], DEGREE = DEG;
/** Points along a closed outline, `inset` metres inside it, about `step` apart. */
export function along(poly, step, inset) {
  let area = 0; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; area += p.x * q.y - q.x * p.y; }); const s = area > 0 ? 1 : -1, L = []; let total = 0;
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], d = Math.hypot(q.x - p.x, q.y - p.y); L.push({ p, q, d, at: total }); total += d; });
  const n = Math.round(total / step); return Array.from({ length: n }, (_, k) => { const u = (k * total) / n, e = L.findLast((x) => x.at <= u), f = e.d ? (u - e.at) / e.d : 0, nx = (-(e.q.y - e.p.y) / (e.d || 1)) * s, ny = ((e.q.x - e.p.x) / (e.d || 1)) * s; return { x: r3(e.p.x + (e.q.x - e.p.x) * f + nx * inset), y: r3(e.p.y + (e.q.y - e.p.y) * f + ny * inset) }; });
}
if (process.argv[2] === "--write") { const fs = await import("node:fs"); fs.writeFileSync(process.argv[3], JSON.stringify({ POOLS, COLONNADE, PLAZA_R, BAND, ROUND })); }
