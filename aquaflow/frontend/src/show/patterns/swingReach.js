// Where the water of a moving pattern lands. A leaning jet falls down beside its nozzle: at 35° and
// 4 m height about 7 m away, which can be outside the pool. Air drag is not counted, so the real
// water lands a little nearer.
import { pointInAnyBasin } from '../../engineering/basins';
import { motionLimits } from '../evaluateShowFrame';
import { cleanMotion, motionPoint } from './motionPatterns';
import { fieldGeometry, fieldLevel } from './wavePatterns';

const RAD = Math.PI / 180, STEPS = 48;
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const clamp = (v, lim) => Math.max(-lim, Math.min(lim, v));

/** Landing point on the plan of a jet that leaves `item` with this lean, at this part of its height. */
export function landingPoint(item, pan, tilt, level) {
  const lim = motionLimits(item), a = clamp(pan, lim.pan) * RAD, b = clamp(tilt, lim.tilt) * RAD, rot = num(item.rotation) * RAD;
  const x0 = Math.sin(a), z0 = Math.sin(b), up = Math.cos(a) * Math.cos(b), n = Math.hypot(x0, z0, up) || 1;
  const reach = 4 * num(item.engineering?.jetHeightM) * level * (up / n) / n; // v² = 2gH; distance = 2·v²·up·side/g
  return { x: num(item.x) + reach * (x0 * Math.cos(rot) - z0 * Math.sin(rot)), y: num(item.y) + reach * (x0 * Math.sin(rot) + z0 * Math.cos(rot)) };
}

/** How many nozzles that stand in a pool throw water outside every pool. */
export function outsideCount(motion, field, members, basins, order = 'clockwise') {
  if (!basins?.length) return 0;
  const m = cleanMotion(motion), f = { ...field, ease: 0 }, period = Math.max(0.2, num(f.period) || 5);
  const geo = fieldGeometry(members, f, { ring: /clockwise/.test(order) });
  return members.filter((item, i) => {
    if (!(num(item.engineering?.jetHeightM) > 0) || !pointInAnyBasin(basins, { x: num(item.x), y: num(item.y) })) return false;
    for (let k = 0; k < STEPS; k++) {
      const t = period * (2 + k / STEPS), aim = motionPoint(m, f, geo[i], t);
      const level = Math.max(0, Math.min(100, fieldLevel(f, geo[i], t, 1e6))) / 100;
      if (!pointInAnyBasin(basins, landingPoint(item, aim.pan, aim.tilt, level))) return true;
    }
    return false;
  }).length;
}

const ANGLES = ['amplitudeDeg', 'centreDeg', 'panAmplitudeDeg', 'tiltAmplitudeDeg', 'centrePanDeg', 'centreTiltDeg'];
const scaled = (m, k) => ({ ...m, ...Object.fromEntries(ANGLES.map(key => [key, Math.trunc(m[key] * k * 10) / 10])) });
/** The same movement with the largest swing that keeps the water in the pool; null = only a swing too small to see would. */
export function swingInside(motion, field, members, basins, order) {
  const m = cleanMotion(motion), fits = k => outsideCount(scaled(m, k), field, members, basins, order) === 0;
  let lo = 0.1, hi = 1;
  if (!fits(lo)) return null;
  for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
  return scaled(m, lo);
}
