/**
 * drafting/shapeDraft.js — AutoCAD-style shape commands for the Site & Basin Designer.
 *
 * Conventions (same as dynamicInput.js): plan metres, plan y runs DOWN the screen, angles are
 * degrees counter-clockwise ON SCREEN from +x (90° points up the screen). Typed points:
 *   "5"      direct distance along the cursor angle     "5<30"  length at an angle
 *   "@dx,dy" relative to the last point (plan x/y)      "x,y"   absolute plan point
 * Rectangle second corner: "12,8" and "@12,8" are both width,length FROM the first corner in
 * plan axes (+x right, +y down the screen); negative values flip the side.
 *
 * Every command is a plain, serialisable state machine: createDraft → draftClick / draftTyped /
 * draftFinish → { state, done?, error? }. On error the state is returned unchanged. Undo steps
 * back through `state.history`. A standalone arc with closedOnly is closed by its chord.
 *
 * ARC, ELLIPSE and POLYGON follow AutoCAD's prompts, options and sign rules (see each section
 * and docs/research/autocad-arc-ellipse-polygon.md); DRAW_METHODS lists the ribbon methods.
 * Every finished shape carries exact measurements (res.arc / res.ellipse / res.polygon) computed
 * from the true geometry, not from the tessellated outline.
 *
 * Pure — no React, no DOM.
 */
import { polarPoint, angleOf, parseCoordinateInput } from "./dynamicInput";

export const DRAFT_COMMANDS = [
  { key: "pline", label: "Line / Polyline", aliases: ["L", "PL", "LINE", "PLINE", "POLYLINE"], icon: "╱" },
  { key: "rect", label: "Rectangle", aliases: ["REC", "RECT", "RECTANG", "RECTANGLE"], icon: "▭" },
  { key: "circle", label: "Circle", aliases: ["C", "CIRCLE"], icon: "○" },
  { key: "polygon", label: "Polygon", aliases: ["POL", "POLYGON"], icon: "⬡" },
  { key: "ellipse", label: "Ellipse", aliases: ["EL", "ELLIPSE"], icon: "⬭" },
  { key: "arc", label: "Arc", aliases: ["A", "ARC"], icon: "◠" },
];

const FIRST_STEP = { pline: "start", rect: "first", circle: "center", polygon: "sides", ellipse: "first", arc: "start" };
const ARC_STEP_DEG = 5;
const ELLIPSE_SEGMENTS = 72;

// ── small helpers ───────────────────────────────────────────────────────────
const r9 = (v) => { const r = Number(Number(v).toFixed(9)); return r === 0 ? 0 : r; };
const pt = (x, y) => ({ x: r9(x), y: r9(y) });
const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const same = (a, b, tol = 1e-6) => dist(a, b) <= tol;
const mid = (a, b) => pt((a.x + b.x) / 2, (a.y + b.y) / 2);
const norm360 = (d) => ((d % 360) + 360) % 360;
const m3 = (v) => Number(v).toFixed(3);
const sgn = (v) => (v < 0 ? -1 : 1);
const NUM = /^-?(?:\d+\.?\d*|\.\d+)$/;
const parseNum = (t) => (NUM.test(String(t).trim()) ? Number(t) : null);
const BAD = (t) => `Typed value not understood: "${t}" · use 5, 5<30, @dx,dy or x,y`;
const NEED_POSITIVE = "Enter a number greater than 0";
const P = (text, options = []) => ({ text, options });

function next(s, patch) {
  const { history = [], ...snap } = s;
  return { ...snap, ...patch, history: [...history, snap] };
}

/** Resolve a typed point; `from` is the last point (null when there is none yet). */
function resolveTyped(text, from, cursorAngleDeg) {
  const t = String(text).trim();
  const polar = /^@?(-?(?:\d+\.?\d*|\.\d+))\s*<\s*(-?(?:\d+\.?\d*|\.\d+))$/.exec(t);
  if (polar) return from ? { point: polarPoint(from, Number(polar[1]), Number(polar[2])) } : { error: "Click or type x,y for the first point" };
  if (t.includes(",")) {
    const c = parseCoordinateInput(t);
    if (!c) return { error: BAD(t) };
    if (!c.relative) return { point: pt(c.x, c.y) };
    return from ? { point: pt(from.x + c.x, from.y + c.y) } : { error: "Click or type x,y for the first point" };
  }
  const n = parseNum(t);
  if (n !== null) return from ? { point: polarPoint(from, n, cursorAngleDeg ?? 0) } : { error: "Click or type x,y for the first point" };
  return { error: BAD(t) };
}

// ── segments ────────────────────────────────────────────────────────────────
const lineSeg = (from, to) => ({ type: "line", from, to });

function arcSegAt(center, radius, startDeg, sweepDeg) {
  return {
    type: "arc", from: polarPoint(center, radius, startDeg), to: polarPoint(center, radius, startDeg + sweepDeg),
    center: pt(center.x, center.y), radius: r9(radius), startDeg: r9(norm360(startDeg)), sweepDeg: r9(sweepDeg),
  };
}

function arcBetween(center, from, to, sweepDeg) {
  return { ...arcSegAt(center, dist(center, from), angleOf(center, from), sweepDeg), from, to };
}

function endTangent(seg) {
  if (seg.type === "line") return angleOf(seg.from, seg.to);
  return norm360(angleOf(seg.center, seg.to) + (seg.sweepDeg > 0 ? 90 : -90));
}

function tessellate(seg) {
  const steps = Math.max(1, Math.ceil(Math.abs(seg.sweepDeg) / ARC_STEP_DEG - 1e-9));
  const out = [];
  for (let i = 1; i < steps; i++) out.push(polarPoint(seg.center, seg.radius, seg.startDeg + (seg.sweepDeg * i) / steps));
  out.push(seg.to);
  return out;
}

const segLength = (s) => (s.type === "line" ? dist(s.from, s.to) : (s.radius * Math.abs(s.sweepDeg) * Math.PI) / 180);

/** Arc leaving `from` along `tanDeg` and ending at `to`; collinear ahead → a straight line. */
function tangentArc(from, tanDeg, to) {
  const t = (tanDeg * Math.PI) / 180, ux = Math.cos(t), uy = Math.sin(t);
  const dx = to.x - from.x, dY = -(to.y - from.y); // math frame (y up)
  const cross = ux * dY - uy * dx, dot = ux * dx + uy * dY;
  const len = Math.hypot(dx, dY);
  if (Math.abs(cross) < 1e-9 * Math.max(1, len)) {
    return dot > 0 ? { seg: lineSeg(from, to) } : { error: "The arc end point is straight behind the arc direction" };
  }
  const rs = (dx * dx + dY * dY) / (2 * cross);
  const center = pt(from.x - rs * uy, from.y - rs * ux);
  const sweep = (2 * Math.atan2(cross, dot) * 180) / Math.PI;
  return { seg: arcBetween(center, from, to, sweep) };
}

function circumcenter(a, b, c) {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-12) return null;
  const A = a.x * a.x + a.y * a.y, B = b.x * b.x + b.y * b.y, C = c.x * c.x + c.y * c.y;
  return pt((A * (b.y - c.y) + B * (c.y - a.y) + C * (a.y - b.y)) / d, (A * (c.x - b.x) + B * (a.x - c.x) + C * (b.x - a.x)) / d);
}

function threePointArc(a, b, c) {
  const center = circumcenter(a, b, c);
  if (!center) return { error: "The three points are in a line" };
  const a0 = angleOf(center, a), ccw = norm360(angleOf(center, c) - a0), m = norm360(angleOf(center, b) - a0);
  return { seg: arcBetween(center, a, c, m < ccw ? ccw : ccw - 360) };
}

/** Minor arc of radius r from `from` to `to`, turning the way the tangent points (left if none). */
function radiusArc(from, to, r, tanDeg) {
  const L = dist(from, to);
  if (r < L / 2 - 1e-9) return { error: `Radius ${m3(r)} m is too small for that end point (needs ≥ ${m3(L / 2)} m)` };
  const dx = to.x - from.x, dY = -(to.y - from.y);
  let s = 1;
  if (tanDeg !== null && tanDeg !== undefined) {
    const t = (tanDeg * Math.PI) / 180;
    s = sgn(Math.cos(t) * dY - Math.sin(t) * dx);
  }
  const h = Math.sqrt(Math.max(0, r * r - (L / 2) ** 2));
  const mp = mid(from, to);
  const center = pt(mp.x + (s * h * -dY) / L, mp.y - (s * h * dx) / L);
  return { seg: arcBetween(center, from, to, (s * 2 * Math.asin(Math.min(1, L / (2 * r))) * 180) / Math.PI) };
}

function pathPoints(segments, closed) {
  if (!segments.length) return [];
  const out = [segments[0].from];
  for (const s of segments) {
    for (const p of s.type === "arc" ? tessellate(s) : [s.to]) if (!same(p, out[out.length - 1])) out.push(p);
  }
  if (closed && out.length > 1 && same(out[0], out[out.length - 1])) out.pop();
  return out;
}

const result = (kind, segments, closed, summary) => ({ kind, points: pathPoints(segments, closed), closed, segments, summary });

function polygonArea(points) {
  let a = 0;
  for (let i = 0; i < points.length; i++) { const p = points[i], q = points[(i + 1) % points.length]; a += p.x * q.y - q.x * p.y; }
  return Math.abs(a) / 2;
}

// ── polyline ────────────────────────────────────────────────────────────────
const plineLast = (s) => (s.segments.length ? s.segments[s.segments.length - 1].to : s.points[0]);
const closable = (segs) => segs.length >= 3 || (segs.length >= 2 && segs.some((g) => g.type === "arc"));
const canClose = (s) => s.segments.length >= 2 || (s.segments.length >= 1 && (s.mode === "arc" || s.segments.some((g) => g.type === "arc")));
const plineTangent = (s, fallback) => (s.segments.length ? endTangent(s.segments[s.segments.length - 1]) : fallback ?? 90);

function plineSeg(s, from, to, tangentDeg) {
  if (s.mode !== "arc") return { seg: lineSeg(from, to) };
  if (s.arcSub === "secondEnd") return threePointArc(from, s.arcSecond, to);
  if (s.arcSub === "radiusEnd") return radiusArc(from, to, s.arcRadius, s.segments.length ? plineTangent(s) : null);
  return tangentArc(from, plineTangent(s, tangentDeg), to);
}

function plineResult(s, closed) {
  const per = s.segments.reduce((sum, g) => sum + segLength(g), 0);
  const res = result("pline", s.segments, closed, "");
  res.summary = closed
    ? `Closed shape · ${s.segments.length} sides · perimeter ${m3(per)} m · area ${m3(polygonArea(res.points))} m²`
    : `Polyline · ${s.segments.length} segment${s.segments.length === 1 ? "" : "s"} · length ${m3(per)} m`;
  const last = s.segments[s.segments.length - 1];
  if (!closed && last) res.tail = { point: last.to, tangentDeg: endTangent(last) };
  return res;
}

function plineCloseWith(s, tangentDeg) {
  const start = s.points[0], last = plineLast(s);
  if (same(last, start)) return closable(s.segments) ? { state: s, done: plineResult(s, true) } : { state: s, error: "Need at least 3 points to close" };
  const r = plineSeg(s, last, start, tangentDeg);
  if (r.error) return { state: s, error: r.error };
  const segs = [...s.segments, r.seg];
  if (!closable(segs)) return { state: s, error: "Need at least 3 points to close" };
  const ns = next(s, { segments: segs, arcSub: null, arcSecond: null });
  return { state: ns, done: plineResult(ns, true) };
}

const pline = {
  point(s, p, { closeTolerance = 0.15, tangentDeg } = {}) {
    if (s.step === "start") return { state: next(s, { step: "next", points: [p] }) };
    if (s.arcSub === "radius") return { state: s, error: "Type the arc radius first" };
    const last = plineLast(s);
    if (same(p, last)) return { state: s };
    if (s.mode === "arc" && s.arcSub === "second") return { state: next(s, { arcSub: "secondEnd", arcSecond: p }) };
    const start = s.points[0];
    if (closeTolerance > 0 && dist(p, start) <= closeTolerance) {
      const r = plineSeg(s, last, start, tangentDeg);
      if (r.seg && closable([...s.segments, r.seg])) {
        const ns = next(s, { segments: [...s.segments, r.seg], arcSub: null, arcSecond: null });
        return { state: ns, done: plineResult(ns, true) };
      }
    }
    const r = plineSeg(s, last, p, tangentDeg);
    if (r.error) return { state: s, error: r.error };
    return { state: next(s, { segments: [...s.segments, r.seg], arcSub: null, arcSecond: null }) };
  },
  typed(s, t, opts) {
    if (s.arcSub === "radius") {
      const n = parseNum(t);
      return n > 0 ? { state: next(s, { arcSub: "radiusEnd", arcRadius: n }) } : { state: s, error: NEED_POSITIVE };
    }
    if (t.toUpperCase() === "C") return { state: s, error: "Need at least 3 points to close" };
    const last = s.step === "start" ? null : plineLast(s);
    const angle = opts.cursorAngleDeg ?? (opts.cursor && last && !same(opts.cursor, last) ? angleOf(last, opts.cursor) : last && s.segments.length ? plineTangent(s) : 0);
    const r = resolveTyped(t, last, angle);
    if (r.error) return { state: s, error: r.error };
    return pline.point(s, r.point, { closeTolerance: 1e-6, tangentDeg: opts.cursorAngleDeg });
  },
  option(s, key, opts) {
    if (key === "A") return { state: next(s, { mode: "arc", arcSub: null }) };
    if (key === "L") return { state: next(s, { mode: "line", arcSub: null }) };
    if (key === "S") return { state: next(s, { arcSub: "second" }) };
    if (key === "R") return { state: next(s, { arcSub: "radius" }) };
    if (key === "U") return { state: draftUndo(s) };
    return plineCloseWith(s, opts.cursorAngleDeg);
  },
  prompt(s) {
    if (s.step === "start") return P("Specify start point");
    const undo = { key: "U", label: "Undo" };
    if (s.arcSub === "second") return P("Specify second point of arc", [undo]);
    if (s.arcSub === "secondEnd" || s.arcSub === "radiusEnd") return P("Specify end point of arc", [undo]);
    if (s.arcSub === "radius") return P("Specify radius of arc", [undo]);
    const close = canClose(s) ? [{ key: "C", label: "Close" }] : [];
    if (s.mode === "arc") return P("Specify end point of arc or", [{ key: "L", label: "Line" }, { key: "S", label: "Second pt" }, { key: "R", label: "Radius" }, ...close, undo]);
    return P("Specify next point or", [{ key: "A", label: "Arc" }, ...close, undo]);
  },
  finish(s) {
    if (s.step === "start") return { state: s, error: s.closedOnly ? "Need at least 3 points for a closed shape" : "Need at least 2 points" };
    const start = s.points[0], last = plineLast(s);
    if (s.closedOnly) {
      const segs = same(last, start) ? s.segments : [...s.segments, lineSeg(last, start)];
      if (!closable(segs)) return { state: s, error: "Need at least 3 points for a closed shape" };
      const ns = segs === s.segments ? s : next(s, { segments: segs, arcSub: null });
      return { state: ns, done: plineResult(ns, true) };
    }
    if (!s.segments.length) return { state: s, error: "Need at least 2 points" };
    return { state: s, done: plineResult(s, same(last, start) && closable(s.segments)) };
  },
};

// ── rectangle ───────────────────────────────────────────────────────────────
function rectResult(a, b, fillet) {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  const w = x1 - x0, h = y1 - y0, r = Math.min(Math.max(0, Number(fillet) || 0), w / 2, h / 2);
  const segs = [];
  const add = (g) => { if (g.type === "arc" || !same(g.from, g.to)) segs.push(g); };
  add(lineSeg(pt(x0 + r, y0), pt(x1 - r, y0)));
  if (r > 0) add(arcSegAt(pt(x1 - r, y0 + r), r, 90, -90));
  add(lineSeg(pt(x1, y0 + r), pt(x1, y1 - r)));
  if (r > 0) add(arcSegAt(pt(x1 - r, y1 - r), r, 0, -90));
  add(lineSeg(pt(x1 - r, y1), pt(x0 + r, y1)));
  if (r > 0) add(arcSegAt(pt(x0 + r, y1 - r), r, 270, -90));
  add(lineSeg(pt(x0, y1 - r), pt(x0, y0 + r)));
  if (r > 0) add(arcSegAt(pt(x0 + r, y0 + r), r, 180, -90));
  return result("rect", segs, true, `Rectangle ${m3(w)} × ${m3(h)} m${r > 0 ? `, fillet ${m3(r)} m` : ""}`);
}

function rectDone(s, corner) {
  const f = s.points[0];
  if (Math.abs(corner.x - f.x) < 1e-9 || Math.abs(corner.y - f.y) < 1e-9) return { state: s, error: "Rectangle needs a width and a length" };
  return { state: next(s, { step: "done", points: [f, corner] }), done: rectResult(f, corner, s.fillet) };
}

const rectSidePoint = (s, p) => {
  const f = s.points[0];
  return pt(f.x + Math.abs(s.width) * sgn(p.x - f.x), f.y + Math.abs(s.length) * sgn(p.y - f.y));
};

const rect = {
  point(s, p) {
    if (s.step === "first") return { state: next(s, { step: "second", points: [p] }) };
    if (s.step === "second") return rectDone(s, p);
    if (s.step === "side") return rectDone(s, rectSidePoint(s, p));
    return { state: s, error: "Type a value" };
  },
  typed(s, t, opts) {
    const f = s.points[0], n = parseNum(t);
    if (s.step === "first" || s.step === "side") {
      const r = resolveTyped(t, s.step === "side" ? f : null, opts.cursorAngleDeg);
      return r.error ? { state: s, error: r.error } : rect.point(s, r.point);
    }
    if (s.step === "fillet") return n !== null && n >= 0 ? { state: next(s, { fillet: n, step: s.returnStep }) } : { state: s, error: "Enter a radius of 0 or more" };
    if (s.step === "width") return n ? { state: next(s, { width: n, step: "length", dimFlow: true }) } : { state: s, error: "Enter a non-zero width" };
    if (s.step === "length") {
      if (!n) return { state: s, error: "Enter a non-zero length" };
      if (s.dimFlow) return { state: next(s, { length: n, step: "side" }) };
      const dx = opts.cursor ? sgn(opts.cursor.x - f.x) : 1, dy = opts.cursor ? sgn(opts.cursor.y - f.y) : 1;
      return rectDone({ ...s, length: n }, pt(f.x + s.width * dx, f.y + n * dy));
    }
    // second corner
    if (n !== null) return n ? { state: next(s, { width: n, step: "length", dimFlow: false }) } : { state: s, error: "Enter a non-zero width" };
    if (t.includes(",")) {
      const c = parseCoordinateInput(t.startsWith("@") ? t : `@${t}`);
      return c ? rectDone(s, pt(f.x + c.x, f.y + c.y)) : { state: s, error: BAD(t) };
    }
    const r = resolveTyped(t, f, opts.cursorAngleDeg);
    return r.error ? { state: s, error: r.error } : rectDone(s, r.point);
  },
  option(s, key) {
    if (key === "D") return { state: next(s, { step: "width" }) };
    return { state: next(s, { step: "fillet", returnStep: s.step }) };
  },
  prompt(s) {
    const fillet = { key: "F", label: s.fillet ? `Fillet (${m3(s.fillet)})` : "Fillet" };
    if (s.step === "first") return P("Specify first corner point or", [fillet]);
    if (s.step === "second") return P("Specify other corner point or", [{ key: "D", label: "Dimensions" }, fillet]);
    if (s.step === "fillet") return P("Specify fillet radius for the corners");
    if (s.step === "width") return P("Specify width");
    if (s.step === "length") return P("Specify length");
    if (s.step === "side") return P("Click the side for the rectangle");
    return P("Rectangle done");
  },
  finish(s) {
    if (s.step === "side") return rectDone(s, rectSidePoint(s, { x: Infinity, y: Infinity }));
    return null;
  },
};

// ── circle ──────────────────────────────────────────────────────────────────
function circleDone(s, c, r) {
  if (!(r > 1e-9)) return { state: s, error: "Radius must be greater than 0" };
  return { state: next(s, { step: "done", points: [c] }), done: result("circle", [arcSegAt(c, r, 0, 360)], true, `Circle R ${m3(r)} m (Ø ${m3(2 * r)} m)`) };
}

const circle = {
  point(s, p) {
    const [a, b] = s.points;
    switch (s.step) {
      case "center": return { state: next(s, { step: "radius", points: [p] }) };
      case "radius": return circleDone(s, a, dist(a, p));
      case "diameter": return circleDone(s, a, dist(a, p) / 2);
      case "2p1": return { state: next(s, { step: "2p2", points: [p] }) };
      case "2p2": return circleDone(s, mid(a, p), dist(a, p) / 2);
      case "3p1": return { state: next(s, { step: "3p2", points: [p] }) };
      case "3p2": return same(a, p) ? { state: s } : { state: next(s, { step: "3p3", points: [a, p] }) };
      case "3p3": {
        const c = circumcenter(a, b, p);
        return c ? circleDone(s, c, dist(c, a)) : { state: s, error: "The three points are in a line" };
      }
      default: return { state: s };
    }
  },
  typed(s, t, opts) {
    if (s.step === "radius" || s.step === "diameter") {
      const n = parseNum(t);
      if (n !== null) return n > 0 ? circleDone(s, s.points[0], s.step === "diameter" ? n / 2 : n) : { state: s, error: NEED_POSITIVE };
    }
    const r = resolveTyped(t, s.points[s.points.length - 1] || null, opts.cursorAngleDeg);
    return r.error ? { state: s, error: r.error } : circle.point(s, r.point);
  },
  option(s, key) {
    return { state: next(s, { step: { D: "diameter", "2P": "2p1", "3P": "3p1" }[key] }) };
  },
  prompt(s) {
    const texts = { "2p1": "Specify first end point of diameter", "2p2": "Specify second end point of diameter",
      "3p1": "Specify first point on circle", "3p2": "Specify second point on circle", "3p3": "Specify third point on circle", diameter: "Specify diameter" };
    if (s.step === "center") return P("Specify center point or", [{ key: "2P", label: "2 points" }, { key: "3P", label: "3 points" }]);
    if (s.step === "radius") return P("Specify radius or", [{ key: "D", label: "Diameter" }]);
    return P(texts[s.step] || "Circle done");
  },
};

// ── polygon (AutoCAD POLYGON) ───────────────────────────────────────────────
// Number of sides <n> → Center of polygon or [Edge] → [Inscribed in circle / Circumscribed
// about circle] <I> → radius. Inscribed: the radius is the circle through every vertex;
// circumscribed: the radius is the apothem (centre to the middle of each side). A picked radius
// sets size AND rotation; a typed radius draws the bottom edge level (snap angle 0°), as in
// AutoCAD. Edge: two end points of one side; the polygon is built counter-clockwise from the
// first to the second, i.e. on the left of that edge (left-to-right edge → polygon above it).
function polygonMeasure(n, side) {
  const R = side / (2 * Math.sin(Math.PI / n)), apothem = side / (2 * Math.tan(Math.PI / n));
  return { sides: n, side: r9(side), circumradius: r9(R), apothem: r9(apothem), perimeter: r9(n * side), area: r9((n * side * apothem) / 2) };
}

function polygonResult(s, vertices, how, side) {
  const n = vertices.length;
  const segs = vertices.map((p, i) => lineSeg(p, vertices[(i + 1) % n]));
  const res = result("polygon", segs, true, "");
  const m = polygonMeasure(n, side); // exact, not re-measured from rounded vertices
  res.polygon = { ...m, method: how };
  res.summary = `Polygon ${n} sides (${how}) · side ${m3(m.side)} m · R ${m3(m.circumradius)} m · apothem ${m3(m.apothem)} m`
    + ` · perimeter ${m3(m.perimeter)} m · area ${m3(m.area)} m²`;
  res.measure = `side ${m3(m.side)} m · R ${m3(m.circumradius)} m`;
  return { state: next(s, { step: "done" }), done: res };
}

/** rotDeg: direction of the first vertex (inscribed) or of the first side's midpoint (circumscribed). */
function polygonDone(s, r, rotDeg) {
  if (!(r > 1e-9)) return { state: s, error: "Radius must be greater than 0" };
  const n = s.sides, c = s.points[0];
  const R = s.inscribed ? r : r / Math.cos(Math.PI / n), a0 = s.inscribed ? rotDeg : rotDeg + 180 / n;
  const v = Array.from({ length: n }, (_, i) => polarPoint(c, R, a0 + (360 * i) / n));
  return polygonResult(s, v, s.inscribed ? "inscribed" : "circumscribed", 2 * R * Math.sin(Math.PI / n));
}

/** A typed radius: the bottom side is level (AutoCAD draws it at the snap rotation angle, 0°). */
const levelBottomRotation = (s) => (s.inscribed ? 270 - 180 / s.sides : 270);

function polygonEdge(s, a, b) {
  if (same(a, b)) return { state: s, error: "The edge needs a length" };
  const n = s.sides, side = dist(a, b), dir = angleOf(a, b);
  const v = [a, b];
  for (let k = 1; k < n - 1; k++) v.push(polarPoint(v[k], side, dir + (360 * k) / n));
  return polygonResult(s, v, "edge", side);
}

const polygon = {
  point(s, p) {
    if (s.step === "sides" && s.auto?.center === "E") return { state: next(s, { step: "edge2", points: [p] }) };
    if (s.step === "sides" || s.step === "center") return { state: next(s, { step: "type", points: [p] }) };
    if (s.step === "type" || s.step === "radius") return polygonDone(s, dist(s.points[0], p), angleOf(s.points[0], p));
    if (s.step === "edge1") return { state: next(s, { step: "edge2", points: [p] }) };
    if (s.step === "edge2") return polygonEdge(s, s.points[0], p);
    return { state: s };
  },
  typed(s, t, opts) {
    const n = parseNum(t);
    if (s.step === "sides") {
      return Number.isInteger(n) && n >= 3 && n <= 1024 ? { state: next(s, { sides: n, step: "center" }) } : { state: s, error: "Number of sides must be a whole number from 3 to 1024" };
    }
    if ((s.step === "type" || s.step === "radius") && n !== null) return n > 0 ? polygonDone(s, n, levelBottomRotation(s)) : { state: s, error: NEED_POSITIVE };
    const from = s.step === "type" || s.step === "radius" || s.step === "edge2" ? s.points[0] : null;
    const angle = opts.cursorAngleDeg ?? (opts.cursor && from && !same(opts.cursor, from) ? angleOf(from, opts.cursor) : 0);
    const r = resolveTyped(t, from, angle);
    return r.error ? { state: s, error: r.error } : polygon.point(s, r.point);
  },
  option(s, key) {
    if (key === "E") return { state: next(s, { step: "edge1" }) };
    return { state: next(s, { inscribed: key === "I", step: s.step === "type" ? "radius" : s.step }) };
  },
  prompt(s) {
    if (s.step === "sides") return P(`Enter number of sides <${s.sides}>`);
    if (s.step === "center") return P("Specify center of polygon or", [{ key: "E", label: "Edge" }]);
    if (s.step === "type") return P(`Enter an option <${s.inscribed ? "I" : "C"}> or pick the radius`, [{ key: "I", label: "Inscribed in circle" }, { key: "C", label: "Circumscribed about circle" }]);
    if (s.step === "radius") return P(`Specify radius of circle (${s.inscribed ? "inscribed · centre to vertex" : "circumscribed · centre to mid-side"})`);
    if (s.step === "edge1") return P("Specify first endpoint of edge");
    if (s.step === "edge2") return P("Specify second endpoint of edge");
    return P("Polygon done");
  },
  finish(s) {
    if (s.step === "sides") return { state: next(s, { step: "center" }) };
    if (s.step === "type") return { state: next(s, { step: "radius" }) };
    return null;
  },
};

// ── ellipse (AutoCAD ELLIPSE) ───────────────────────────────────────────────
// Default: Axis endpoint → other endpoint of that axis → distance to other axis or [Rotation].
// [Center]: centre → endpoint of the first axis → distance to other axis or [Rotation].
// [Arc]: the same ellipse, then start angle or [Parameter] → end angle or [Parameter/Included].
// The first axis may be the major or the minor axis. "Distance to other axis" is the second
// semi-axis (centre to its end point; a picked point counts at right angles to the first axis).
// Rotation turns a circle about the first axis: other semi-axis = first × cos(rotation),
// 0 to 89.4° (AutoCAD's range). Arc angles are measured counter-clockwise from the first axis
// (centre → its first end point picked); in Angle mode they are true polar angles, in
// Parameter mode they are the u of p(u) = c + a·cos(u)·û + b·sin(u)·v̂. The arc always runs
// counter-clockwise from start to end; a negative included angle runs clockwise.
const RAD = Math.PI / 180;
const ROTATION_MAX = 89.4;

function ellipseFrame(s) {
  const c = s.ec, a = dist(c, s.ea), th = angleOf(c, s.ea);
  return { c, a, b: s.eb, th };
}

function ellipsePoint({ c, a, b, th }, uDeg) {
  const u = uDeg * RAD, t = th * RAD;
  const X = a * Math.cos(u) * Math.cos(t) - b * Math.sin(u) * Math.sin(t);
  const Y = a * Math.cos(u) * Math.sin(t) + b * Math.sin(u) * Math.cos(t);
  return pt(c.x + X, c.y - Y);
}

/** True polar angle (from the first axis) → parameter u, both in degrees, same quadrant. */
function trueToParam(phiDeg, a, b) {
  return norm360(Math.atan2(a * Math.sin(phiDeg * RAD), b * Math.cos(phiDeg * RAD)) / RAD);
}

/** Ramanujan's second approximation; error below 1e-9·perimeter for any practical ratio. */
function ellipsePerimeter(a, b) {
  const A = Math.max(a, b), B = Math.min(a, b), h = ((A - B) / (A + B)) ** 2;
  return Math.PI * (A + B) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
}

/** Arc length of the ellipse between parameters u0 and u0 + sweep (degrees), Simpson's rule. */
function ellipseArcLength(a, b, u0Deg, sweepDeg) {
  const N = 1024, h = (sweepDeg * RAD) / N, u0 = u0Deg * RAD;
  const f = (u) => Math.hypot(a * Math.sin(u), b * Math.cos(u));
  let sum = f(u0) + f(u0 + N * h);
  for (let i = 1; i < N; i++) sum += (i % 2 ? 4 : 2) * f(u0 + i * h);
  return Math.abs((h / 3) * sum);
}

function ellipseResult(s, b, arcSpec = null) {
  if (!(b > 1e-9)) return { state: s, error: "The other axis must be greater than 0" };
  const f = { ...ellipseFrame(s), b };
  const major = Math.max(f.a, b), minor = Math.min(f.a, b);
  const majorDeg = norm360(f.a >= b ? f.th : f.th + 90) % 180;
  const level = Math.abs(Math.sin(2 * f.th * RAD)) < 1e-9;
  const info = { center: f.c, a: r9(f.a), b: r9(b), firstAxisDeg: r9(norm360(f.th)), majorRadius: r9(major), minorRadius: r9(minor), majorAxisDeg: r9(majorDeg),
    axisAligned: level, rx: level ? r9(Math.abs(Math.cos(f.th * RAD)) > 0.5 ? f.a : b) : null, ry: level ? r9(Math.abs(Math.cos(f.th * RAD)) > 0.5 ? b : f.a) : null };
  const size = `${m3(2 * major)} × ${m3(2 * minor)} m`;
  if (!arcSpec) {
    const v = Array.from({ length: ELLIPSE_SEGMENTS }, (_, i) => ellipsePoint(f, (360 * i) / ELLIPSE_SEGMENTS));
    const res = result("ellipse", v.map((p, i) => lineSeg(p, v[(i + 1) % v.length])), true, "");
    const area = Math.PI * f.a * b, per = ellipsePerimeter(f.a, b);
    res.ellipse = { ...info, full: true, area: r9(area), perimeter: r9(per) };
    res.summary = `Ellipse ${size} (major × minor) · area ${m3(area)} m² · perimeter ${m3(per)} m`;
    res.measure = `${size}`;
    return { state: next(s, { step: "done", eb: b }), done: res };
  }
  const { u0, sweep } = arcSpec;
  const n = Math.max(2, Math.ceil((ELLIPSE_SEGMENTS * Math.abs(sweep)) / 360 - 1e-9));
  const v = Array.from({ length: n + 1 }, (_, i) => ellipsePoint(f, u0 + (sweep * i) / n));
  const segs = v.slice(1).map((p, i) => lineSeg(v[i], p));
  if (s.closedOnly) segs.push(lineSeg(v[n], v[0]));
  const res = result("ellipse", segs, s.closedOnly, "");
  const len = ellipseArcLength(f.a, b, u0, sweep), chord = dist(v[0], v[n]);
  const d = Math.abs(sweep) * RAD, segArea = ((f.a * b) / 2) * (d - Math.sin(d));
  res.ellipse = { ...info, full: false, startParamDeg: r9(norm360(u0)), sweepParamDeg: r9(sweep), arcLength: r9(len), chord: r9(chord), area: s.closedOnly ? r9(segArea) : null };
  res.summary = `Elliptical arc on ${size} · ${m3(Math.abs(sweep))}° (parameter) ${sweep > 0 ? "CCW" : "CW"} · length ${m3(len)} m · chord ${m3(chord)} m`
    + (s.closedOnly ? ` · area ${m3(segArea)} m² (closed by its chord)` : "");
  res.measure = `length ${m3(len)} m`;
  const tail = ellipsePoint(f, u0 + sweep), before = ellipsePoint(f, u0 + sweep - Math.sign(sweep) * 1e-4);
  res.tail = { point: v[n], tangentDeg: angleOf(before, tail) };
  return { state: next(s, { step: "done", eb: b }), done: res };
}

function ellipseShaped(s, b) {
  if (!(b > 1e-9)) return { state: s, error: "The other axis must be greater than 0" };
  if (!s.eArc) return ellipseResult(s, b);
  return { state: next(s, { step: "startAngle", eb: b }) };
}

/** Angle in the current mode (degrees from the first axis) → parameter u. */
const toParam = (s, deg) => (s.eParam ? norm360(deg) : trueToParam(norm360(deg), dist(s.ec, s.ea), s.eb));
const pickAngle = (s, p) => norm360(angleOf(s.ec, p) - angleOf(s.ec, s.ea));

function ellipseEnd(s, endDeg) {
  const u1 = toParam(s, endDeg), sweep = norm360(u1 - s.eU0);
  if (sweep < 1e-9) return { state: s, error: "The end angle is the start angle · give a different end" };
  return ellipseResult(s, s.eb, { u0: s.eU0, sweep });
}

function ellipseIncluded(s, inc) {
  if (!inc || Math.abs(inc) >= 360) return { state: s, error: "Included angle must be between -360° and 360°, not 0" };
  if (s.eParam) return ellipseResult(s, s.eb, { u0: s.eU0, sweep: inc });
  const u1 = toParam(s, s.eStartDeg + inc);
  const sweep = inc > 0 ? norm360(u1 - s.eU0) : -norm360(s.eU0 - u1);
  return ellipseResult(s, s.eb, { u0: s.eU0, sweep });
}

const ellipse = {
  point(s, p) {
    switch (s.step) {
      case "first": return { state: next(s, { step: "axis2", points: [p] }) };
      case "axis2": {
        const a = s.points[0];
        if (same(p, a)) return { state: s, error: "The axis needs a length" };
        return { state: next(s, { step: "other", points: [a, p], ec: mid(a, p), ea: a }) };
      }
      case "center": return { state: next(s, { step: "axisEnd", points: [p], ec: p }) };
      case "axisEnd": return same(p, s.ec) ? { state: s, error: "The axis needs a length" } : { state: next(s, { step: "other", points: [s.ec, p], ea: p }) };
      case "other": {
        const c = s.ec, e = s.ea, a = dist(c, e), ux = (e.x - c.x) / a, uy = (e.y - c.y) / a;
        return ellipseShaped(s, Math.abs(ux * (p.y - c.y) - uy * (p.x - c.x)));
      }
      case "rotation": return { state: s, error: `Type the rotation angle, 0 to ${ROTATION_MAX}°` };
      case "startAngle": {
        const deg = pickAngle(s, p);
        return { state: next(s, { step: "endAngle", eStartDeg: deg, eU0: toParam(s, deg) }) };
      }
      case "endAngle": return ellipseEnd(s, pickAngle(s, p));
      case "included": {
        const inc = norm360(pickAngle(s, p) - s.eStartDeg);
        return ellipseIncluded(s, inc);
      }
      default: return { state: s };
    }
  },
  typed(s, t, opts) {
    const n = parseNum(t);
    if (s.step === "other" && n !== null) return n > 0 ? ellipseShaped(s, n) : { state: s, error: NEED_POSITIVE };
    if (s.step === "rotation") {
      if (n === null || n < 0 || n > ROTATION_MAX) return { state: s, error: `Rotation must be from 0 to ${ROTATION_MAX}°` };
      return ellipseShaped(s, dist(s.ec, s.ea) * Math.cos(n * RAD));
    }
    if (s.step === "startAngle" && n !== null) return { state: next(s, { step: "endAngle", eStartDeg: norm360(n), eU0: toParam(s, n) }) };
    if (s.step === "endAngle" && n !== null) return ellipseEnd(s, n);
    if (s.step === "included") return n === null ? { state: s, error: "Enter the included angle in degrees" } : ellipseIncluded(s, n);
    const from = s.step === "axis2" ? s.points[0] : s.step === "first" || s.step === "center" ? null : s.ec;
    const angle = opts.cursorAngleDeg ?? (opts.cursor && from && !same(opts.cursor, from) ? angleOf(from, opts.cursor) : 0);
    const r = resolveTyped(t, from, angle);
    return r.error ? { state: s, error: r.error } : ellipse.point(s, r.point);
  },
  option(s, key) {
    if (s.step === "first") return key === "A" ? { state: next(s, { eArc: true }) } : { state: next(s, { step: "center" }) };
    if (s.step === "other") return { state: next(s, { step: "rotation" }) };
    if (key === "P") return { state: next(s, { eParam: true }) };
    if (key === "A") return { state: next(s, { eParam: false }) };
    if (key === "I") return { state: next(s, { step: "included" }) };
    return { state: s };
  },
  prompt(s) {
    const what = s.eArc ? "elliptical arc" : "ellipse";
    const mode = s.eParam ? { key: "A", label: "Angle" } : { key: "P", label: "Parameter" };
    switch (s.step) {
      case "first": return P(`Specify axis endpoint of ${what} or`, s.eArc ? [{ key: "C", label: "Center" }] : [{ key: "A", label: "Arc" }, { key: "C", label: "Center" }]);
      case "axis2": return P("Specify other endpoint of axis");
      case "center": return P(`Specify center of ${what}`);
      case "axisEnd": return P("Specify endpoint of axis");
      case "other": return P("Specify distance to other axis or", [{ key: "R", label: "Rotation" }]);
      case "rotation": return P(`Specify rotation around major axis (0–${ROTATION_MAX}°)`);
      case "startAngle": return P(`Specify start ${s.eParam ? "parameter" : "angle"} or`, [mode]);
      case "endAngle": return P(`Specify end ${s.eParam ? "parameter" : "angle"} or`, [mode, { key: "I", label: "Included angle" }]);
      case "included": return P("Specify included angle for arc");
      default: return P("Ellipse done");
    }
  },
};

// ── arc (AutoCAD ARC) ───────────────────────────────────────────────────────
// Start point or [Center] (Enter = continue tangent from the last line/arc)
//   start → second point or [Center/End]
//     point → end point                                    3-Point
//     C → center → end point or [Angle/chord Length]       Start, Center, End / Angle / Length
//     E → end point → center point or [Angle/Direction/Radius]
//                                                          Start, End, Center / Angle / Direction / Radius
//   C → center → start point → end point or [Angle/chord Length]   Center, Start, End / Angle / Length
// AutoCAD rules kept exactly: arcs run counter-clockwise; holding Ctrl switches to clockwise.
// Start-Center-End: the end point only sets the end ray (the arc need not pass through it).
// A negative included angle draws clockwise. Chord length: + = minor arc, − = major arc
// (both counter-clockwise). Radius: + = minor arc, − = major arc. Direction = the tangent at
// the start point. "Length" is the CHORD, not the arc length.
const flipSweep = (sw) => (sw > 0 ? sw - 360 : sw + 360);

function arcFromCenter(c, start, sweep) {
  const seg = arcSegAt(c, dist(c, start), angleOf(c, start), sweep);
  return { ...seg, from: start };
}

function sweepToRay(c, start, through, ctrl) {
  const sw = norm360(angleOf(c, through) - angleOf(c, start));
  if (sw < 1e-9) return { error: "The end point is on the start ray · pick another end point" };
  return { seg: arcFromCenter(c, start, ctrl ? flipSweep(sw) : sw) };
}

function includedAtCenter(c, start, angle, ctrl) {
  if (!angle || Math.abs(angle) >= 360) return { error: "Included angle must be between -360° and 360°, not 0" };
  return { seg: arcFromCenter(c, start, ctrl ? -angle : angle) };
}

function chordAtCenter(c, start, L, ctrl) {
  const r = dist(c, start);
  if (!L) return { error: "Chord length cannot be 0" };
  if (Math.abs(L) > 2 * r + 1e-9) return { error: `Chord ${m3(Math.abs(L))} m is longer than the diameter ${m3(2 * r)} m` };
  const minor = (2 * Math.asin(Math.min(1, Math.abs(L) / (2 * r)))) / RAD;
  const sw = L > 0 ? minor : 360 - minor;
  return { seg: arcFromCenter(c, start, ctrl ? -sw : sw) };
}

/** Arc from `a` to `b` turning `theta` degrees (+ CCW, − CW, |theta| < 360). */
function arcBySweep(a, b, theta) {
  if (!theta || Math.abs(theta) >= 360) return { error: "Included angle must be between -360° and 360°, not 0" };
  const L = dist(a, b);
  if (L < 1e-9) return { error: "Start and end points are the same" };
  const d = (L / 2) / Math.tan((Math.abs(theta) * RAD) / 2), sg = theta > 0 ? 1 : -1;
  const dx = b.x - a.x, dy = b.y - a.y, m = mid(a, b);
  const c = pt(m.x + (sg * d * dy) / L, m.y - (sg * d * dx) / L);
  return { seg: arcBetween(c, a, b, theta) };
}

function arcByRadius(a, b, r, ctrl) {
  const L = dist(a, b);
  if (!r) return { error: "Radius cannot be 0" };
  if (Math.abs(r) < L / 2 - 1e-9) return { error: `Radius ${m3(Math.abs(r))} m is too small for that end point (needs ≥ ${m3(L / 2)} m)` };
  const minor = (2 * Math.asin(Math.min(1, L / (2 * Math.abs(r))))) / RAD;
  const theta = r > 0 ? minor : 360 - minor;
  return arcBySweep(a, b, ctrl ? -theta : theta);
}

function arcByDirection(a, b, dirDeg) {
  const r = tangentArc(a, dirDeg, b);
  if (r.seg?.type === "line") return { error: "The end point is straight ahead of that direction · no arc" };
  return r;
}

function arcResult(s, r, points) {
  if (r.error) return { state: s, error: r.error };
  const seg = r.seg;
  const segs = s.closedOnly ? [seg, lineSeg(seg.to, seg.from)] : [seg];
  const res = result("arc", segs, s.closedOnly, "");
  const sw = Math.abs(seg.sweepDeg), len = segLength(seg), chord = dist(seg.from, seg.to);
  const segArea = (seg.radius ** 2 / 2) * (sw * RAD - Math.sin(sw * RAD));
  res.arc = { center: seg.center, radius: seg.radius, startDeg: seg.startDeg, sweepDeg: seg.sweepDeg, includedDeg: r9(sw),
    direction: seg.sweepDeg > 0 ? "ccw" : "cw", length: r9(len), chord: r9(chord), area: s.closedOnly ? r9(segArea) : null };
  res.summary = `Arc R ${m3(seg.radius)} m · ${m3(sw)}° ${seg.sweepDeg > 0 ? "CCW" : "CW"} · length ${m3(len)} m · chord ${m3(chord)} m`
    + ` · centre ${m3(seg.center.x)}, ${m3(seg.center.y)}${s.closedOnly ? ` · area ${m3(segArea)} m² (closed by its chord)` : ""}`;
  res.measure = `R ${m3(seg.radius)} m · ${m3(sw)}°`;
  res.tail = { point: seg.to, tangentDeg: endTangent(seg) };
  return { state: next(s, { step: "done", points }), done: res };
}

const ANGLE_STEPS = new Set(["scAngle", "seAngle"]);

const arc = {
  point(s, p, opts = {}) {
    const ctrl = Boolean(opts.ctrl);
    const [a, b] = s.points;
    switch (s.step) {
      case "start": return { state: next(s, { step: "second", points: [p] }) };
      case "second": return same(p, a) ? { state: s } : { state: next(s, { step: "end3p", points: [a, p] }) };
      case "end3p": return same(p, b) ? { state: s } : arcResult(s, threePointArc(a, b, p), [a, b, p]);
      case "center": return same(p, a) ? { state: s, error: "The centre cannot be the start point" } : { state: next(s, { step: "sc", points: [a, p] }) };
      case "cCenter": return { state: next(s, { step: "cStart", points: [p] }) };
      case "cStart": return same(p, a) ? { state: s, error: "The start point cannot be the centre" } : { state: next(s, { step: "sc", points: [p, a] }) };
      case "sc": return arcResult(s, sweepToRay(b, a, p, ctrl), [a, b, p]);
      case "scAngle": {
        const A = norm360(angleOf(b, p) - angleOf(b, a));
        return arcResult(s, includedAtCenter(b, a, A, ctrl), [a, b, p]);
      }
      case "scLength": return arcResult(s, chordAtCenter(b, a, dist(a, p), ctrl), [a, b, p]);
      case "endpt": return same(p, a) ? { state: s, error: "The end point cannot be the start point" } : { state: next(s, { step: "se", points: [a, p] }) };
      case "se": {
        if (same(p, a)) return { state: s, error: "The centre cannot be the start point" };
        return arcResult(s, sweepToRay(p, a, b, ctrl), [a, b, p]);
      }
      case "seAngle": return arcResult(s, arcBySweep(a, b, ctrl ? -norm360(angleOf(a, p)) : norm360(angleOf(a, p))), [a, b, p]);
      case "seDir": return same(p, a) ? { state: s } : arcResult(s, arcByDirection(a, b, angleOf(a, p)), [a, b, p]);
      case "seRadius": return arcResult(s, arcByRadius(a, b, dist(b, p), ctrl), [a, b, p]);
      case "cont": return same(p, a) ? { state: s } : arcResult(s, arcByDirection(a, p, s.continueFrom.tangentDeg), [a, p]);
      default: return { state: s };
    }
  },
  typed(s, t, opts) {
    const n = parseNum(t), ctrl = Boolean(opts.ctrl);
    const [a, b] = s.points;
    if (ANGLE_STEPS.has(s.step)) {
      if (n === null) return { state: s, error: "Enter the included angle in degrees (negative = clockwise)" };
      const A = ctrl ? -n : n;
      return arcResult(s, s.step === "scAngle" ? includedAtCenter(b, a, A, false) : arcBySweep(a, b, A), [a, b]);
    }
    if (s.step === "scLength") return n === null ? { state: s, error: "Enter the chord length (negative = major arc)" } : arcResult(s, chordAtCenter(b, a, n, ctrl), [a, b]);
    if (s.step === "seRadius") return n === null ? { state: s, error: "Enter the radius (negative = major arc)" } : arcResult(s, arcByRadius(a, b, n, ctrl), [a, b]);
    if (s.step === "seDir" && n !== null) return arcResult(s, arcByDirection(a, b, n), [a, b]);
    const from = draftAnchor(s);
    const angle = opts.cursorAngleDeg ?? (opts.cursor && from && !same(opts.cursor, from) ? angleOf(from, opts.cursor) : 0);
    const r = resolveTyped(t, from, angle);
    return r.error ? { state: s, error: r.error } : arc.point(s, r.point, opts);
  },
  option(s, key) {
    const to = {
      start: { C: "cCenter" }, second: { C: "center", E: "endpt" },
      sc: { A: "scAngle", L: "scLength" }, se: { A: "seAngle", D: "seDir", R: "seRadius" },
    }[s.step]?.[key];
    return to ? { state: next(s, { step: to }) } : { state: s };
  },
  prompt(s) {
    const ctrl = " (hold Ctrl to switch direction)";
    switch (s.step) {
      case "start": return P(`Specify start point of arc${s.continueFrom ? " (Enter = continue from the last line/arc)" : ""} or`, [{ key: "C", label: "Center" }]);
      case "second": return P("Specify second point of arc or", [{ key: "C", label: "Center" }, { key: "E", label: "End" }]);
      case "end3p": return P("Specify end point of arc");
      case "center": case "cCenter": return P("Specify center point of arc");
      case "cStart": return P("Specify start point of arc");
      case "sc": return P(`Specify end point of arc${ctrl} or`, [{ key: "A", label: "Angle" }, { key: "L", label: "chord Length" }]);
      case "scAngle": case "seAngle": return P(`Specify included angle${ctrl}`);
      case "scLength": return P(`Specify length of chord${ctrl} (negative = major arc)`);
      case "endpt": return P("Specify end point of arc");
      case "se": return P(`Specify center point of arc${ctrl} or`, [{ key: "A", label: "Angle" }, { key: "D", label: "Direction" }, { key: "R", label: "Radius" }]);
      case "seDir": return P("Specify tangent direction for the start point of arc");
      case "seRadius": return P(`Specify radius of arc${ctrl} (negative = major arc)`);
      case "cont": return P("Specify end point of arc (tangent to the last line/arc)");
      default: return P("Arc done");
    }
  },
  finish(s) {
    if (s.step !== "start") return null;
    if (!s.continueFrom) return { state: s, error: "Nothing to continue from · draw an open line or arc first" };
    return { state: next(s, { step: "cont", points: [s.continueFrom.point] }) };
  },
};

const HANDLERS = { pline, rect, circle, polygon, ellipse, arc };

// ── AutoCAD drawing methods (the ribbon's Arc / Ellipse / Polygon drop-downs) ───────────────
// Each method is the plain command with its options answered for you as the prompts come up,
// so typing the options by hand gives exactly the same result.
export const DRAW_METHODS = {
  arc: [
    { key: "3p", label: "3-Point", auto: {} },
    { key: "sce", label: "Start, Center, End", auto: { second: "C" } },
    { key: "sca", label: "Start, Center, Angle", auto: { second: "C", sc: "A" } },
    { key: "scl", label: "Start, Center, Length", auto: { second: "C", sc: "L" } },
    { key: "sea", label: "Start, End, Angle", auto: { second: "E", se: "A" } },
    { key: "sed", label: "Start, End, Direction", auto: { second: "E", se: "D" } },
    { key: "ser", label: "Start, End, Radius", auto: { second: "E", se: "R" } },
    { key: "cse", label: "Center, Start, End", auto: { start: "C" } },
    { key: "csa", label: "Center, Start, Angle", auto: { start: "C", sc: "A" } },
    { key: "csl", label: "Center, Start, Length", auto: { start: "C", sc: "L" } },
    { key: "cont", label: "Continue (tangent)", auto: {}, continueLast: true },
  ],
  ellipse: [
    { key: "center", label: "Center", auto: { first: "C" } },
    { key: "axis", label: "Axis, End", auto: {} },
    { key: "arc", label: "Elliptical Arc", auto: { first: "A" } },
  ],
  polygon: [
    { key: "inscribed", label: "Center · Inscribed", auto: { type: "I" } },
    { key: "circumscribed", label: "Center · Circumscribed", auto: { type: "C" } },
    { key: "edge", label: "Edge", auto: { center: "E" } },
  ],
};

/** Answer the method's preset option for the step just reached (no extra undo step). */
function autoAnswer(r) {
  let out = r;
  for (let guard = 0; guard < 4 && out.state && !out.done && !out.error; guard++) {
    const s = out.state, key = s.auto?.[s.step];
    if (!key || (s.autoUsed || []).includes(s.step)) break;
    const o = HANDLERS[s.command].option(s, key, {});
    if (!o?.state || o.error) break;
    out = { ...out, state: { ...o.state, autoUsed: [...(s.autoUsed || []), s.step], history: s.history } };
  }
  return out;
}

// ── public API ──────────────────────────────────────────────────────────────
export function commandForAlias(text) {
  const t = String(text || "").trim().toUpperCase();
  if (!t) return null;
  const c = DRAFT_COMMANDS.find((cmd) => cmd.key.toUpperCase() === t || cmd.aliases.includes(t));
  return c ? c.key : null;
}

/**
 * opts.closedOnly (default true): arcs are closed by their chord, polylines must close.
 * opts.method: a DRAW_METHODS key for the command (e.g. "ser" = arc Start, End, Radius).
 * opts.continueFrom: { point, tangentDeg } of the last open line/arc (ARC + Enter continues it).
 */
export function createDraft(command, { closedOnly = true, method = null, continueFrom = null } = {}) {
  const key = commandForAlias(command);
  if (!key) throw new Error(`Unknown drawing command: ${command}`);
  const m = method ? (DRAW_METHODS[key] || []).find((x) => x.key === method) : null;
  if (method && !m) throw new Error(`Unknown ${key} method: ${method}`);
  const cont = continueFrom && continueFrom.point ? { point: pt(continueFrom.point.x, continueFrom.point.y), tangentDeg: Number(continueFrom.tangentDeg) || 0 } : null;
  let s = { command: key, closedOnly, step: FIRST_STEP[key], points: [], segments: [], mode: "line", arcSub: null, arcSecond: null, arcRadius: null,
    sides: 6, inscribed: true, fillet: 0, width: null, length: null, dimFlow: false, returnStep: null, history: [],
    method: m ? m.key : null, auto: m ? m.auto : null, autoUsed: [], continueFrom: cont,
    ec: null, ea: null, eb: null, eArc: false, eParam: false, eU0: null, eStartDeg: null };
  if (m?.continueLast && cont) s = { ...s, step: "cont", points: [cont.point] };
  return autoAnswer({ state: s }).state;
}

export function draftPrompt(state) {
  return HANDLERS[state.command].prompt(state);
}

/** opts: { closeTolerance = 0.15 m (polyline click-to-close), tangentDeg (first polyline arc, default 90°), ctrl (arc: clockwise) } */
export function draftClick(state, point, opts = {}) {
  return autoAnswer(HANDLERS[state.command].point(state, pt(point.x, point.y), opts));
}

export function draftTyped(state, text, opts = {}) {
  const t = String(text ?? "").trim();
  if (!t) return draftFinish(state);
  const key = t.toUpperCase();
  const option = draftPrompt(state).options.find((o) => o.key === key);
  const h = HANDLERS[state.command];
  if (option && h.option) return autoAnswer(h.option(state, option.key, opts));
  return autoAnswer(h.typed(state, t, opts));
}

export function draftFinish(state) {
  const r = HANDLERS[state.command].finish?.(state);
  if (r) return autoAnswer(r);
  const text = draftPrompt(state).text.replace(/ or$/, "");
  return { state, error: `Not finished · ${text.charAt(0).toLowerCase()}${text.slice(1)}` };
}

export function draftUndo(state) {
  const h = state.history || [];
  if (!h.length) return state;
  return { ...h[h.length - 1], history: h.slice(0, -1) };
}

function currentPath(s) {
  if (s.command === "pline") return s.segments.length ? pathPoints(s.segments, false) : s.points.slice(0, 1);
  if (s.command === "ellipse" && s.eb > 0 && s.ec && s.ea) {
    const f = { ...ellipseFrame(s) };
    return Array.from({ length: ELLIPSE_SEGMENTS + 1 }, (_, i) => ellipsePoint(f, (360 * i) / ELLIPSE_SEGMENTS));
  }
  return s.points.slice();
}

/** The point the rubber band and polar tracking run from (null before the first point). */
export function draftAnchor(s) {
  if (s.command === "pline") return s.step === "start" ? null : plineLast(s);
  if (s.command === "ellipse") return s.step === "axis2" ? s.points[0] : s.ec || null;
  if (s.command === "polygon") return s.step === "edge1" || s.step === "sides" || s.step === "center" ? null : s.points[0] || null;
  if (s.command === "circle" && (s.step === "radius" || s.step === "diameter")) return s.points[0] || null;
  if (s.command === "arc") {
    const [a, b] = s.points;
    switch (s.step) {
      case "start": case "cCenter": return null;
      case "sc": case "scAngle": return b || null; // centre
      case "scLength": case "seDir": case "endpt": case "center": case "second": return a || null; // start
      case "cStart": return a || null; // centre
      case "seRadius": case "se": case "seAngle": return b || null; // end point
      default: return s.points[s.points.length - 1] || null;
    }
  }
  return s.points[s.points.length - 1] || null;
}

/** Rubber-band preview of what a click at `cursor` would draw, with live length/angle labels. */
export function draftPreview(state, cursor, { cursorAngleDeg, tangentDeg, ctrl = false } = {}) {
  if (!cursor) return { points: currentPath(state), closed: false, guides: [], labels: [] };
  const c = pt(cursor.x, cursor.y);
  const sim = draftClick(state, c, { closeTolerance: 0, tangentDeg: tangentDeg ?? cursorAngleDeg, ctrl });
  const shape = sim.done ? { points: sim.done.points, closed: sim.done.closed } : { points: currentPath(sim.state), closed: false };
  const anchor = draftAnchor(state);
  const guides = [], labels = [];
  if (anchor && !same(anchor, c)) {
    guides.push({ from: anchor, to: c });
    if (state.command === "rect" && state.step === "second") {
      labels.push({ x: (anchor.x + c.x) / 2, y: anchor.y, text: `${m3(Math.abs(c.x - anchor.x))} m` });
      labels.push({ x: c.x, y: (anchor.y + c.y) / 2, text: `${m3(Math.abs(c.y - anchor.y))} m` });
    } else {
      const m = mid(anchor, c);
      const radial = state.command === "circle" && state.step === "radius";
      labels.push({ x: m.x, y: m.y, text: `${radial ? "R " : ""}${m3(dist(anchor, c))} m` });
      labels.push({ x: c.x, y: c.y, text: `${Math.round(angleOf(anchor, c))}°` });
    }
  }
  // Arc / ellipse / polygon: the live measurement of what the click would make.
  if (sim.done?.measure && ["arc", "ellipse", "polygon"].includes(state.command)) {
    const ctr = sim.done.arc?.center || sim.done.ellipse?.center;
    const at = ctr || c;
    labels.push({ x: at.x, y: at.y, text: sim.done.measure });
  }
  return { ...shape, guides, labels };
}

/** Where ARC + Enter (Continue) carries on from after `done`; null when the shape has no open end. */
export function draftTail(done) {
  if (!done || !done.tail) return null;
  return { point: { ...done.tail.point }, tangentDeg: r9(norm360(done.tail.tangentDeg)) };
}
