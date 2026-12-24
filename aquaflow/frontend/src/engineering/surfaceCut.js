/**
 * surfaceCut.js: a flat piece of ground with the pools cut out of it.
 *
 * A site surface (grass, paving, ...) may be drawn round a pool or across it. The viewers draw the
 * surface as triangles, so the pool's outline is taken out of it here: cutPolygon() returns the convex
 * pieces of `outline` that lie outside every hole. Holes may lie inside the outline, cross its edge or
 * miss it; outline and holes may be concave. Plan coordinates, [x, y] pairs.
 *
 * Method: both are split into triangles; a triangle is taken out of a convex piece by clipping the
 * piece against the triangle's three edges in turn (the part outside an edge is kept, the part inside
 * goes on to the next edge). Only half-plane clips of convex polygons, so there are no special cases
 * for shared corners or edges; slivers thinner than EPS are dropped.
 */
import * as THREE from "three";

const { ShapeUtils, Vector2 } = THREE;

const EPS = 1e-9;
const area2 = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s; };
const box = (p) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const q of p) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; } return [x0, y0, x1, y1]; };
const apart = (a, b) => a[2] <= b[0] + EPS || b[2] <= a[0] + EPS || a[3] <= b[1] + EPS || b[3] <= a[1] + EPS;

/** A ring without repeated or non-finite points (a closing repeat of the first point included). */
function clean(ring) {
  const out = [];
  for (const p of ring || []) {
    const x = Number(Array.isArray(p) ? p[0] : p?.x), y = Number(Array.isArray(p) ? p[1] : (p?.y ?? p?.z));
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const last = out[out.length - 1];
    if (!last || Math.abs(last[0] - x) > EPS || Math.abs(last[1] - y) > EPS) out.push([x, y]);
  }
  if (out.length > 1 && Math.abs(out[0][0] - out[out.length - 1][0]) <= EPS && Math.abs(out[0][1] - out[out.length - 1][1]) <= EPS) out.pop();
  return out;
}

/** Counter-clockwise triangles of a simple polygon. */
export function triangulate(ring) {
  const pts = clean(ring);
  if (pts.length < 3) return [];
  const faces = ShapeUtils.triangulateShape(pts.map(([x, y]) => new Vector2(x, y)), []);
  const out = [];
  for (const [a, b, c] of faces) {
    const t = [pts[a], pts[b], pts[c]], s = area2(t);
    if (Math.abs(s) <= EPS) continue;
    out.push(s > 0 ? t : [t[0], t[2], t[1]]);
  }
  return out;
}

/** The part of convex `poly` on the left of the line a → b (`left`), or on its right. */
function clip(poly, a, b, left) {
  const dx = b[0] - a[0], dy = b[1] - a[1], sign = left ? 1 : -1, out = [];
  const side = (p) => (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) * sign;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], sp = side(p), sq = side(q);
    if (sp >= 0) out.push(p);
    if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
}
const real = (p) => p.length >= 3 && Math.abs(area2(p)) > EPS;

/** Convex piece A minus the counter-clockwise triangle B: convex pieces. */
function minusTriangle(A, B) {
  let inter = A;
  for (let i = 0; i < 3 && real(inter); i++) inter = clip(inter, B[i], B[(i + 1) % 3], true);
  if (!real(inter)) return [A];                    // they do not overlap: the piece stays whole
  const pieces = [];
  let rest = A;
  for (let i = 0; i < 3 && real(rest); i++) {
    const a = B[i], b = B[(i + 1) % 3], out = clip(rest, a, b, false);
    if (real(out)) pieces.push(out);
    rest = clip(rest, a, b, true);
  }
  return pieces;
}

/**
 * The convex pieces of `outline` outside every ring of `holes`. Points are [x, y] or {x, y | z}.
 * With no hole in reach the pieces are the outline's own triangles.
 */
export function cutPolygon(outline, holes = []) {
  let pieces = triangulate(outline);
  if (!pieces.length) return [];
  const reach = box(pieces.flat());
  for (const hole of holes || []) {
    const ring = clean(hole);
    if (ring.length < 3 || apart(box(ring), reach)) continue;
    for (const tri of triangulate(ring)) {
      const tb = box(tri), next = [];
      for (const p of pieces) { if (apart(box(p), tb)) next.push(p); else next.push(...minusTriangle(p, tri)); }
      pieces = next;
    }
  }
  return pieces;
}

/** Flat list of triangle corners [x0, y0, x1, y1, x2, y2, ...] (counter-clockwise) for convex pieces. */
export function pieceTriangles(pieces) {
  const out = [];
  for (const p of pieces) for (let i = 1; i + 1 < p.length; i++) out.push(p[0][0], p[0][1], p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]);
  return out;
}

/** Area of a list of convex pieces (m²). */
export const piecesArea = (pieces) => pieces.reduce((s, p) => s + Math.abs(area2(p)) / 2, 0);

/**
 * A flat mesh geometry at height `y` from pieceTriangles() output (plan x, y → world x, z), facing up,
 * with the plan position in metres as uv. `T`: the three.js the viewer uses.
 */
export function flatGeometry(triangles, y = 0, T = THREE) {
  const n = triangles.length / 2, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let t = 0; t + 5 < triangles.length; t += 6) {
    // counter-clockwise in the plan is clockwise seen from above in the world (plan y is world z): swap two corners
    const order = [0, 2, 1];
    for (let k = 0; k < 3; k++) {
      const i = t / 2 + k, x = triangles[t + order[k] * 2], z = triangles[t + order[k] * 2 + 1];
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; nor[i * 3 + 1] = 1; uv[i * 2] = x; uv[i * 2 + 1] = z;
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(pos, 3));
  g.setAttribute("normal", new T.BufferAttribute(nor, 3));
  g.setAttribute("uv", new T.BufferAttribute(uv, 2));
  return g;
}

/** The mesh geometry of a piece of ground at height y with the holes cut out, or null when nothing is left of it. */
export function cutGroundGeometry(points, holes = [], y = 0, T = THREE) {
  const triangles = pieceTriangles(cutPolygon(points, holes));
  return triangles.length ? flatGeometry(triangles, y, T) : null;
}
