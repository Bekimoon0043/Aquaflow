// Jets in a straight line. "Clockwise" has no meaning on a line (every jet is at 0° or 180° from
// the middle), so a line gets its own order: from its left end to its right end (a line that
// runs away from the viewer: from its first end to its last), and it has two ends instead of
// closing like a ring.
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const FLAT = 0.06; // how far the jets may stand beside the line, as a part of its length

/**
 * The line these members ({ x, y }) stand on, or null when they do not stand on one.
 * `at(member)` is the place along it: −1 at the first end … 1 at the last end.
 */
export function lineOf(members) {
  const n = members?.length || 0;
  if (n < 2) return null;
  const cx = members.reduce((s, m) => s + num(m.x), 0) / n, cy = members.reduce((s, m) => s + num(m.y), 0) / n;
  let xx = 0, yy = 0, xy = 0;
  for (const m of members) { const x = num(m.x) - cx, y = num(m.y) - cy; xx += x * x; yy += y * y; xy += x * y; }
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
  let ux = Math.cos(angle), uy = Math.sin(angle);
  if (ux < -1e-6 || (Math.abs(ux) <= 1e-6 && uy < 0)) { ux = -ux; uy = -uy; }
  let lo = Infinity, hi = -Infinity, left = Infinity, right = -Infinity;
  for (const m of members) {
    const x = num(m.x) - cx, y = num(m.y) - cy, along = x * ux + y * uy, beside = y * ux - x * uy;
    lo = Math.min(lo, along); hi = Math.max(hi, along); left = Math.min(left, beside); right = Math.max(right, beside);
  }
  const length = hi - lo;
  if (!(length > 1e-6) || right - left > FLAT * length) return null;
  const middle = (lo + hi) / 2, at = m => ((num(m.x) - cx) * ux + (num(m.y) - cy) * uy - middle) / (length / 2);
  return { ux, uy, length, at };
}

/** Sort value of a member for an order along the line, or null when the order is not a direction. */
export function lineOrder(line, order) {
  switch (order) {
    case 'clockwise': case 'left-to-right': return line.at;
    case 'counter-clockwise': case 'right-to-left': return m => -line.at(m);
    // A line that runs left–right has no front and back: take it from its first end.
    case 'front-to-back': return Math.abs(line.uy) < 0.2 || line.uy > 0 ? line.at : m => -line.at(m);
    default: return null;
  }
}

/** The names of a pattern's two directions on this group, when it runs over the group in this order. */
export function directionNames(members, order = 'clockwise') {
  const line = lineOf(members);
  const names = !line ? ['Clockwise', 'Counter-clockwise'] : Math.abs(line.ux) >= 0.35 ? ['Left → right', 'Right → left'] : ['Along the line', 'Back along the line'];
  return ['counter-clockwise', 'right-to-left'].includes(order) ? names.reverse() : names;
}

/**
 * Place of each member in a centre → out pattern, 0..1. Jets at the same distance from the centre
 * (the two sides of a line, one ring of a fountain) move together. `members` are sorted centre-out.
 */
export function centreOutPhases(members) {
  const n = members.length;
  const cx = members.reduce((s, m) => s + num(m.x), 0) / (n || 1), cy = members.reduce((s, m) => s + num(m.y), 0) / (n || 1);
  const away = members.map(m => Math.hypot(num(m.x) - cx, num(m.y) - cy));
  const near = 0.02 * Math.max(...away, 1e-9);
  const first = away.map((d, i) => { let k = i; while (k > 0 && Math.abs(away[k - 1] - d) <= near) k--; return k; });
  // One single ring: nothing is nearer the centre, so the jets keep their own turns.
  return first.every(k => k === 0) ? members.map((_, i) => i / n) : first.map(k => k / n);
}
