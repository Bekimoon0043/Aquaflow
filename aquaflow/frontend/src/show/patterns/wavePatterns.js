// Wave-field patterns: parametric water/light waves compiled to one keyed clip per
// fixture. A pattern is stored as a recipe { effect: 'field', field: {...} } so it stays
// editable (kind, heights, speed, crests…) and recompiles on every change.
//
// Member geometry (from the group's member order, usually clockwise around the basin):
//   i  rank, p = i / n          position around the group (0..1)
//   s  0..1                     distance from the origin member along the group; on a
//                               closed ring both directions are mirrored (front → back)
//   line                        place along a straight line (−1..1), when the jets stand on one:
//                               a line has two ends and never closes like a ring
// Each kind returns w(member, t) in 0..1; the level is lo + (hi - lo) · w where lo/hi
// ramp from the origin values (low/high) to the far-end values (lowFar/highFar),
// optionally in `stairs` steps.

import { WAVE_KINDS, libraryWave } from './waveLibrary';
import { lineOf } from './lineGeometry';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;
const r2 = v => Math.round(v * 100) / 100;
const smooth = u => { const x = clamp(u, 0, 1); return x * x * (3 - 2 * x); };
const sinW = x => 0.5 + 0.5 * Math.sin(TAU * x);
const bump = (x, w) => { const d = x - Math.round(x); return Math.exp(-(d * d) / (2 * w * w)); };

export const FIELD_KINDS = [
  { id: 'rolling', label: 'Rolling wave', hint: 'Crests roll from the starting point along both sides to the far end',
    defaults: { period: 6.67, crests: 1.67, origin: 'tip', low: 18, high: 42, lowFar: 32, highFar: 80, stairs: 6 } },
  { id: 'travelling', label: 'Travelling wave', hint: 'Crests travel around the basin; each jet rises just after its neighbour',
    defaults: { period: 5, crests: 4, direction: 1, low: 20, high: 75 } },
  { id: 'seesaw', label: 'See-saw', hint: 'Neighbouring blocks move opposite: one rises while the next lowers',
    defaults: { period: 4, block: 4, drift: 10, low: 22, high: 72 } },
  { id: 'swell', label: 'Grand swell', hint: 'The whole fountain breathes up and down together',
    defaults: { period: 5, lag: 0.6, origin: 'tip', low: 18, high: 80 } },
  { id: 'sweep', label: 'Converge & split', hint: 'One crest runs from the starting point down both sides, meets, and returns',
    defaults: { period: 7.5, width: 0.16, origin: 'tip', low: 18, high: 80 } },
  { id: 'crossing', label: 'Crossing waves', hint: 'Two waves travel in opposite directions and pass through each other',
    defaults: { period: 10, crests: 2, width: 0.12, low: 18, high: 78 } },
  { id: 'stadium', label: 'Stadium wave', hint: 'One crest races around: jets jump up quickly and settle slowly',
    defaults: { period: 7.5, width: 0.05, direction: 1, low: 20, high: 82 } },
  { id: 'finale', label: 'Finale build', hint: 'A travelling wave that grows taller and faster, then settles',
    defaults: { period: 5, crests: 3, accel: 0.00375, direction: 1, low: 20, high: 82 } },
  // The wave library (waveLibrary.js): ripple, spiral, spot, interference, lake, standing,
  // ocean sets, sawtooth, wave packet, bounce, ringdown, surf, bore, firework, flame, heartbeat.
  ...WAVE_KINDS.map(({ id, label, hint, defaults }) => ({ id, label, hint, defaults })),
];
export const fieldKind = id => id === 'custom' ? CUSTOM_KIND : FIELD_KINDS.find(k => k.id === id) || FIELD_KINDS[1];

// ── Custom patterns: built from a shape (one jet over time) and a path (how it spreads) ──
export const CUSTOM_KIND = { id: 'custom', label: 'Custom pattern', hint: 'Your own pattern: a movement shape spread across the jets along a path',
  defaults: { shape: 'sine', path: 'around', motion: 'repeat', period: 5, crests: 1, width: 0.12, rise: 0.15, spread: 0, block: 4, drift: 0,
    direction: 1, origin: 'tip', bothWays: false, grow: false, accel: 0, low: 20, high: 80 } };
export const SHAPES = [
  ['sine', 'Smooth wave', 'Rises and falls smoothly, like breathing'],
  ['bump', 'Single crest', 'Stays low, then one rounded crest'],
  ['rise-fall', 'Quick rise, slow fall', 'Jumps up fast, settles slowly'],
  ['pulse', 'Pulse', 'Up, hold, down — a flat-topped hit'],
  ['triangle', 'Straight up and down', 'Rises and falls in straight lines to a pointed crest'],
  ['drawn', 'Draw your own', 'Drag the points to draw the movement'],
];
export const PATHS = [
  ['together', 'All together', 'Every jet does the same thing at the same time'],
  ['around', 'Around the basin', 'Each jet starts just after its neighbour, all the way round'],
  ['from-point', 'From a point to both sides', 'Starts at one point and runs down both sides at once'],
  ['alternate', 'Alternating blocks', 'Neighbouring blocks move opposite each other'],
  ['random', 'Random', 'Every jet starts at a random moment (sparkle)'],
];
export const DEFAULT_DRAWN = [{ time: 0, value: 0 }, { time: 0.2, value: 0.9 }, { time: 0.45, value: 0.4 }, { time: 0.7, value: 1 }, { time: 1, value: 0 }];

const drawnValue = (points, x) => {
  const keys = Array.isArray(points) && points.length > 1 ? points : DEFAULT_DRAWN;
  if (x <= keys[0].time) return keys[0].value;
  for (let i = 1; i < keys.length; i++) if (x <= keys[i].time) {
    const a = keys[i - 1], b = keys[i];
    let u = clamp((x - a.time) / Math.max(1e-6, b.time - a.time), 0, 1);
    if (b.ease === 'hold') return a.value;
    if (b.ease === 'smooth') u = smooth(u);
    if (b.ease === 'in') u = u * u;
    if (b.ease === 'out') u = 1 - (1 - u) * (1 - u);
    return a.value + (b.value - a.value) * u;
  }
  return keys.at(-1).value;
};

/** One jet's movement over one cycle: x in [0,1) → 0..1 (smooth wave starts at the middle level, rising). */
export function shapeValue(f, x, wrap = true) {
  // wrap=false (there-and-back): the crest must not reappear from the other end of the cycle.
  const u = wrap ? ((x % 1) + 1) % 1 : Math.min(1, Math.max(0, x));
  if (!wrap && f.shape === 'bump') { const w = clamp(num(f.width, 0.12), 0.02, 0.5), d = x - 0.5; return Math.exp(-(d * d) / (2 * w * w)); }
  const width = clamp(num(f.width, 0.12), 0.02, 0.5);
  switch (f.shape) {
    case 'bump': { const d = u - 0.5; return Math.exp(-(d * d) / (2 * width * width)); }
    case 'rise-fall': { const r = clamp(num(f.rise, 0.15), 0.03, 0.6); return u < r ? smooth(u / r) : 1 - smooth((u - r) / (1 - r)); }
    case 'triangle': { const half = clamp(num(f.width, 0.5), 0.02, 0.5); return Math.max(0, 1 - Math.abs(u - 0.5) / half); }
    case 'pulse': { const half = Math.max(0.04, width * 2); const e = Math.min(0.08, half / 2); const d = Math.abs(u - 0.5);
      return d <= half - e ? 1 : d >= half ? 0 : smooth((half - d) / e); }
    case 'drawn': return clamp(drawnValue(f.points, u), 0, 1);
    case 'sine':
    default: return 0.5 + 0.5 * Math.sin(TAU * u);
  }
}

const hash01 = i => { let h = (i + 1) * 2654435761 >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };

/** Phase offset (in cycles) of one member along the chosen path. */
export function pathPhase(f, g, t) {
  const dir = num(f.direction, 1) < 0 ? -1 : 1;
  const crests = Math.max(0, num(f.crests, 1));
  switch (f.path) {
    case 'together': return num(f.spread, 0) * g.s;
    case 'from-point': return crests * (f.inward ? 1 - g.s : g.s);
    case 'alternate': { const block = Math.max(1, num(f.block, 4)), drift = num(f.drift, 0);
      return 0.5 * (0.5 - 0.5 * Math.cos(Math.PI * (g.i + (drift > 0 ? t * block / drift : 0)) / block)); }
    // `seed` deals the random moments again (0 = the first deal, as before the seed existed).
    case 'random': return hash01(g.i + Math.round(Math.max(0, num(f.seed, 0))) * 7919);
    case 'around':
    default: return dir * crests * g.p;
  }
}

/**
 * Jets moving in groups: every member of a group takes the position of the group's first
 * jet; with `opposite`, every other group runs half a cycle later (complementary heights).
 */
function grouped(f, g) {
  const size = Math.max(1, Math.round(num(f.group, 1)));
  if (size === 1 || g.a === undefined) return { g, shift: f.opposite && g.i % 2 ? 0.5 : 0 };
  const k = Math.floor(g.i / size), i = k * size, d = Math.abs(i - g.a);
  const s = g.n < 2 ? 0 : g.ring ? Math.min(d, g.n - d) / (g.n / 2) : d / Math.max(1, g.far ?? g.n - 1);
  return { g: { ...g, i, p: i / g.n, s: clamp(s, 0, 1) }, shift: f.opposite && k % 2 ? 0.5 : 0 };
}

/** Custom pattern wave value 0..1 at local time t. */
export function customWave(f, member, t) {
  const { g, shift } = grouped(f, member);
  return customWaveAt(f, g, t, shift);
}
function customWaveAt(f, g, t, shift) {
  const period = Math.max(0.2, num(f.period, 5));
  let clock = (t + num(f.offset, 0)) / period + (f.grow ? num(f.accel, 0) * t * t : 0);
  if (f.motion === 'there-and-back') { const u = ((clock % 1) + 1) % 1; clock = u < 0.5 ? 2 * u : 2 - 2 * u; } // 0 → 1 → 0: the crest's position along the path
  const phase = pathPhase(f, g, t) + shift;
  const back = f.motion === 'there-and-back';
  const v = shapeValue(f, clock - phase + (back ? 0.5 : 0), !back);
  if (!f.bothWays) return v;
  const mirror = pathPhase({ ...f, direction: -num(f.direction, 1) }, g, t) + shift;
  return Math.max(v, shapeValue(f, clock - mirror));
}

/**
 * Which settings of a custom pattern have an effect, from what customWaveAt and pathPhase read
 * for its shape, path and switches — the editors hide the rest.
 */
export function customControls(field = {}) {
  const f = field || {}, path = PATHS.some(([id]) => id === f.path) ? f.path : 'around';
  const out = ['period', 'offset', 'motion', 'group', 'opposite', 'grow'];
  if (['around', 'from-point'].includes(path)) out.push('crests');
  if (['bump', 'pulse', 'triangle'].includes(f.shape)) out.push('width');
  if (f.shape === 'rise-fall') out.push('rise');
  if (path === 'together') out.push('spread');
  if (path === 'alternate') out.push('block', 'drift');
  if (path === 'around') out.push('direction');
  if (path === 'from-point') out.push('inward');
  if (path === 'random') out.push('seed');
  // The second, mirrored wave is another wave only around the basin or on the way back.
  if (path === 'around' || f.motion === 'there-and-back' || f.bothWays) out.push('bothWays');
  if (f.grow) out.push('accel');
  // The starting point sets each jet's distance: used by these paths and by a slope to the far end.
  const slope = (f.lowFar !== undefined && Number(f.lowFar) !== Number(f.low)) || (f.highFar !== undefined && Number(f.highFar) !== Number(f.high));
  if (['from-point', 'together'].includes(path) || slope) out.push('origin');
  return out;
}

/** Which settings each kind uses — the editor hides the rest. Every kind also has `offset`. */
export const FIELD_CONTROLS = {
  rolling: ['period', 'crests', 'origin', 'ramp'],
  travelling: ['period', 'crests', 'direction'],
  seesaw: ['period', 'block', 'drift'],
  swell: ['period', 'lag', 'origin'],
  sweep: ['period', 'width', 'origin'],
  crossing: ['period', 'crests', 'width'],
  stadium: ['period', 'width', 'direction'],
  finale: ['period', 'crests', 'direction', 'accel'],
  ...Object.fromEntries(WAVE_KINDS.map((k) => [k.id, k.controls])),
};
export const ORIGINS = [['centre', 'Centre of the group'], ['tip', 'Tip (farthest point)'], ['top', 'Plan top'], ['bottom', 'Plan bottom'], ['left', 'Plan left'], ['right', 'Plan right'], ['first', 'First jet']];

export function defaultField(kind, extra = {}) {
  if (kind === 'custom') return { kind: 'custom', ease: 1, ...CUSTOM_KIND.defaults, ...extra };
  const k = fieldKind(kind);
  return { kind: k.id, ease: 1, ...k.defaults, ...extra };
}

/** Rank/position/distance geometry for ordered members ({ id, x, y }). */
export function memberGeometry(members, { origin = 'tip', ring = true } = {}) {
  const n = members.length;
  if (!n) return [];
  const line = lineOf(members);
  if (line) ring = false;
  const cx = members.reduce((s, m) => s + num(m.x), 0) / n, cy = members.reduce((s, m) => s + num(m.y), 0) / n;
  const score = m => origin === 'top' ? num(m.y) : origin === 'bottom' ? -num(m.y) : origin === 'left' ? -num(m.x)
    : origin === 'right' ? num(m.x) : Math.hypot(num(m.x) - cx, num(m.y) - cy);
  let a = 0;
  if (origin !== 'first') {
    // Centre of the members sharing the best score (a flat "tip" row starts from its middle).
    const scores = members.map(score), best = Math.max(...scores);
    const span = Math.max(...scores) - Math.min(...scores) || 1;
    const top = scores.map((v, i) => [v, i]).filter(([v]) => best - v <= span * 0.01).map(([, i]) => i);
    a = top[Math.floor(top.length / 2)];
    // On a line the "tip" is its first end, and a start in the middle lies between the two middle jets.
    const across = { top: 'uy', bottom: 'uy', left: 'ux', right: 'ux' }[origin]; // "plan top" of a line that lies left–right: its middle
    if (line) a = origin === 'tip' ? 0 : origin === 'centre' || (across && Math.abs(line[across]) < 0.2) ? (n - 1) / 2 : a;
  }
  const far = line ? Math.max(a, n - 1 - a) : n - 1;
  const half = n / 2;
  // Real plan geometry for the wave library: position about the group's centre (−1..1), radius,
  // angle, and the real distance from the start jet (0..1).
  const xs = members.map(m => num(m.x)), ys = members.map(m => num(m.y));
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
  const R = Math.max(1e-6, ...members.map(m => Math.hypot(num(m.x) - mx, num(m.y) - my)));
  const from = members[Math.floor(a)], to = members[Math.ceil(a)];
  const ax = (num(from.x) + num(to.x)) / 2, ay = (num(from.y) + num(to.y)) / 2;
  const RO = Math.max(1e-6, ...members.map(m => Math.hypot(num(m.x) - ax, num(m.y) - ay)));
  // "Centre of the group" on several rings or a field of jets: the real distance from the centre.
  const radii = members.map(m => Math.hypot(num(m.x) - mx, num(m.y) - my) / R), inner = Math.min(...radii);
  const radial = origin === 'centre' && !line && 1 - inner > 0.2;
  return members.map((m, i) => {
    const d = Math.abs(i - a);
    const s = n < 2 ? 0 : radial ? (radii[i] - inner) / (1 - inner) : ring ? Math.min(d, n - d) / half : d / Math.max(1, far);
    const nx = (num(m.x) - mx) / R, ny = (num(m.y) - my) / R;
    return { id: m.id, i, n, p: i / n, s: clamp(s, 0, 1), a, far, ring, ...(line ? { line: Math.round(line.at(m) * 1e4) / 1e4 } : {}),
      nx: Math.round(nx * 1e4) / 1e4, ny: Math.round(ny * 1e4) / 1e4, r: Math.round(Math.hypot(nx, ny) * 1e4) / 1e4,
      th: Math.atan2(ny, nx), ro: Math.round((Math.hypot(num(m.x) - ax, num(m.y) - ay) / RO) * 1e4) / 1e4 };
  });
}

/** Wave value 0..1 of one member at local time t (seconds from the pattern start). */
export function fieldWave(field, g, t) {
  const f = field || {};
  const lib = libraryWave(f, g, t);
  if (lib !== null) return lib;
  if (f.kind === 'custom') return customWave(f, g, t);
  return builtInWave(f, g, t + num(f.offset, 0), t);
}

/** The eight first kinds. `t` already holds the start point in the cycle (`offset`); `raw` does not. */
function builtInWave(f, g, t, raw) {
  const period = Math.max(0.2, num(f.period, 5));
  const dir = num(f.direction, 1) < 0 ? -1 : 1;
  const width = clamp(num(f.width, 0.1), 0.01, 0.5);
  switch (f.kind) {
    case 'rolling': return sinW(t / period - g.s * num(f.crests, 1.67));
    case 'seesaw': {
      const block = Math.max(1, num(f.block, 4)), drift = num(f.drift, 0);
      return 0.5 + 0.5 * Math.sin(TAU * (g.i / (2 * block) - (drift > 0 ? t / drift : 0))) * Math.cos(TAU * t / period);
    }
    case 'swell': return 0.5 - 0.5 * Math.cos(TAU * (t - num(f.lag, 0) * g.s) / period);
    case 'sweep': { const u = (t / period) % 1, c = u < 0.5 ? u * 2 : 2 - u * 2; return Math.exp(-((g.s - c) ** 2) / (2 * width * width)); }
    case 'crossing': { const c = Math.max(1, num(f.crests, 2));
      return Math.max(bump(c * (g.p - t / period), width * c), bump(c * (g.p + t / period), width * c)); }
    case 'stadium': {
      let d = (t / period - dir * g.p) % 1; if (d < 0) d += 1; if (d > 0.5) d -= 1;
      return d < 0 ? Math.exp(-(d * d) / (2 * width * width)) : Math.exp(-d / (width * 2.4));
    }
    case 'finale': {
      const phase = t / period + num(f.accel, 0) * raw * raw; // as a custom pattern: the start point moves the cycle, not the build-up
      return sinW(phase - dir * num(f.crests, 3) * g.p);
    }
    case 'travelling':
    default: return sinW(t / period - dir * num(f.crests, 1) * g.p);
  }
}

/** Gain envelope of the finale kind (grows, then settles in the last 20 %). */
const finaleGain = (t, duration) => {
  const peak = duration * 0.8;
  return t < peak ? 0.4 + 0.6 * smooth(t / peak) : 1 - 0.5 * smooth((t - peak) / Math.max(0.1, duration - peak));
};

const builds = f => f.kind === 'finale' || (f.kind === 'custom' && f.grow);
const ownWave = (f, g, t, duration) => { const w = fieldWave(f, g, t); return builds(f) ? 0.5 + (w - 0.5) * finaleGain(t, duration) : w; };
const share = v => clamp(num(v, 100), 0, 100) / 100;

// ── Layers: more waves mixed into one pattern ──────────────────────────────────
// field.layers = [{ id, name, field, mix, amount, color, off }], field.mainAmount = the main wave's share (%).
// The waves are mixed as 0..1 before low…high, so the result is one curve per jet or lamp and
// never leaves the pattern's own lowest…highest.
export const MIXES = [
  ['max', 'Highest wins', 'Each jet follows the higher of the two waves'],
  ['add', 'Add', 'The two waves are added together, up to the highest level of the pattern'],
  ['cut', 'Cut out', 'Where this layer is high, the water goes down'],
];

/** memberGeometry for a field and its layers (each layer has its own starting point). */
export function fieldGeometry(members, field, { ring = true } = {}) {
  const own = memberGeometry(members, { origin: field?.origin || 'tip', ring });
  if (!field?.layers?.length) return own;
  const sets = field.layers.map(layer => fieldGeometry(members, layer.field, { ring }));
  return own.map((g, i) => ({ ...g, layers: sets.map(set => set[i]) }));
}

/** The mixed wave 0..1 of a field with its layers. `onLayer(layer, part)`: how much of the result is this layer. */
export function layeredWave(f, g, t, duration, onLayer = null) {
  let w = ownWave(f, g, t, duration);
  if (!f.layers?.length) return w;
  w *= share(f.mainAmount);
  f.layers.forEach((layer, k) => {
    if (layer.off) return;
    const v = layeredWave(layer.field || {}, g.layers?.[k] || g, t, duration) * share(layer.amount);
    if (layer.mix === 'cut') { w *= 1 - v; return; }
    // Its colour shows where the layer really rises, not in its faint edges.
    onLayer?.(layer, v > 0 ? smooth(2 * v) * v * v / (v * v + w * w) : 0);
    w = layer.mix === 'add' ? Math.min(1, w + v) : Math.max(w, v);
  });
  return w;
}

const rgbOf = hex => [1, 3, 5].map(k => parseInt(String(hex).slice(k, k + 2), 16) / 2.55);
/** Does a layer bring its own light colour? */
export const hasLayerColour = f => !!f?.layers?.some(l => !l.off && l.mix !== 'cut' && /^#[0-9a-f]{6}$/i.test(l.color || ''));
/** The light colour [r, g, b] (0..100) once the coloured layers are mixed into `base`. */
export function layeredColour(f, g, t, duration, base) {
  let colour = base;
  layeredWave(f, g, t, duration, (layer, part) => {
    if (!hasLayerColour({ layers: [layer] })) return;
    const own = rgbOf(layer.color);
    colour = colour.map((v, c) => v + (own[c] - v) * part);
  });
  return colour;
}
const shortestPeriod = f => Math.min(num(f.period, 5), ...(f.layers || []).filter(l => !l.off).map(l => shortestPeriod(l.field || {})));

/** Level 0..100 of one member at local time t, with the layers, the ramp/stairs and the soft edges. */
export function fieldLevel(field, g, t, duration) {
  const f = field || {};
  const stairs = Math.round(num(f.stairs, 0));
  const ramp = stairs > 1 ? Math.min(stairs - 1, Math.floor(g.s * stairs)) / (stairs - 1) : g.s;
  const low = num(f.low, 20), high = num(f.high, 80);
  const lo = low + (num(f.lowFar, low) - low) * ramp;
  const hi = high + (num(f.highFar, high) - high) * ramp;
  const w = layeredWave(f, g, t, duration);
  let v = lo + (hi - lo) * w;
  const ease = Math.max(0, num(f.ease, 1));
  if (ease > 0) { // soft start/stop toward the middle level, so patterns hand over smoothly
    const mid = (lo + hi) / 2, k = smooth(Math.min(t, duration - t) / ease);
    v = mid + (v - mid) * k;
  }
  // Music envelope (optional): the stem this wave follows scales its height moment by moment —
  // the wave keeps its shape, the music decides how much of it rises (floor … full).
  const m = musicGain(f.music, t);
  if (m !== null) v *= m;
  return clamp(v, 0, 100);
}

/** f.music = { rate, values: [0..1 from the pattern start], floor } → gain 0..1 at t, or null. */
export function musicGain(music, t) {
  const vals = music?.values;
  if (!Array.isArray(vals) || !vals.length) return null;
  const x = Math.max(0, t) * num(music.rate, 10), i = Math.floor(x);
  const a = vals[Math.min(vals.length - 1, i)], b = vals[Math.min(vals.length - 1, i + 1)];
  const env = clamp(a + (b - a) * (x - i), 0, 1);
  const floor = clamp(num(music.floor, 0.15), 0, 1);
  return floor + (1 - floor) * env;
}

/** Sample a function over [0, duration] and keep only keys linear interpolation needs. */
export function sampleKeys(fn, duration, step, tolerance = 0.4, precision = 2) {
  const round = v => Math.round(v * 10 ** precision) / 10 ** precision;
  const n = Math.max(1, Math.min(2400, Math.round(duration / step)));
  const pts = [];
  for (let k = 0; k <= n; k++) { const t = Math.min(duration, k * duration / n); pts.push([round(t), round(clamp(fn(Math.min(t, duration - 1e-6)), 0, 100))]); }
  const keep = [pts[0]];
  let anchor = 0;
  for (let k = 1; k < pts.length - 1; k++) {
    const a = pts[anchor], c = pts[k + 1];
    let ok = true;
    for (let m = anchor + 1; m <= k && ok; m++) {
      const [t, v] = pts[m];
      ok = Math.abs(a[1] + (c[1] - a[1]) * (t - a[0]) / (c[0] - a[0]) - v) <= tolerance;
    }
    if (!ok) { keep.push(pts[k]); anchor = k; }
  }
  keep.push(pts.at(-1));
  // Strictly increasing times (rounding can collapse two very close samples).
  return keep.filter((p, k) => k === 0 || p[0] > keep[k - 1][0]).flat();
}

const hsv = h => { const f = n => { const k = (n + h * 6) % 6; return 100 * (1 - Math.max(0, Math.min(k, 4 - k, 1))); }; return [f(5), f(3), f(1)]; };

// ── Light colours ───────────────────────────────────────────────────────────────
// `field.colors` are the colours, `field.rainbowPeriod` the seconds for one round (0 = they stand still).
export const COLOR_MODES = [
  ['solid', 'One colour', 'Every lamp has the same colour'],
  ['rainbow', 'Moving rainbow', 'All colours of the rainbow run along the lamps'],
  ['run', 'Colours running along', 'Your colours stand next to each other and run along the lamps'],
  ['fade', 'Colours fading', 'All lamps change softly from one of your colours to the next'],
  ['alternate', 'Every other lamp', 'Neighbouring lamps have different colours and swap them'],
  ['height', 'Colour follows the height', 'Low water has the first colour, high water the last one'],
  ['sequence', 'Colour sequence', "The pattern's time is shared equally between your colours"],
];
export const usesColours = mode => ['run', 'fade', 'alternate', 'height', 'sequence'].includes(mode);
export const usesColourSpeed = mode => ['rainbow', 'run', 'fade', 'alternate'].includes(mode);
const mod1 = x => ((x % 1) + 1) % 1;
const mixRgb = (a, b, u) => a.map((v, c) => v + (b[c] - v) * u);
/** Place x (0..1, round) in a ring of colours; each colour is held, then blends into the next. */
const ringColour = (colours, x, blend) => {
  const at = mod1(x) * colours.length, k = Math.floor(at) % colours.length;
  return mixRgb(colours[k], colours[(k + 1) % colours.length], smooth((at - Math.floor(at) - (1 - blend)) / blend));
};

/** Light colour [r, g, b] (0..100) of one lamp at local time t, before the layers. `solid`: its own colour. */
export function lampColour(f, g, t, duration, solid) {
  const speed = num(f.rainbowPeriod, 10), turn = speed > 0 ? t / Math.max(1, speed) : 0;
  const colours = usesColours(f.colorMode) ? sequenceColours(f).map(rgbOf) : [];
  if (usesColours(f.colorMode) && !colours.length) return solid;
  switch (f.colorMode) {
    case 'rainbow': return hsv(mod1(g.p - turn));
    case 'run': return ringColour(colours, g.p - turn, 0.35);
    case 'fade': return ringColour(colours, turn, 0.6);
    case 'alternate': return ringColour(colours, g.i / colours.length + turn, 0.15);
    case 'height': { const x = clamp(layeredWave(f, g, t, duration), 0, 1) * (colours.length - 1), k = Math.min(colours.length - 1, Math.floor(x));
      return mixRgb(colours[k], colours[Math.min(colours.length - 1, k + 1)], x - k); }
    case 'sequence': return colours[Math.min(colours.length - 1, Math.floor(t / duration * colours.length))];
    default: return solid;
  }
}

const sequenceColours = f => (Array.isArray(f.colors) && f.colors.length ? f.colors : ['#ff0000', '#00ff00', '#0000ff']).filter(c => /^#[0-9a-f]{6}$/i.test(c));

/**
 * Channel curves for one member: [{ type, keys, color }]. Water and solid-colour lights
 * get one level curve; rainbow lights add red/green/blue curves that move around.
 */
export function fieldChannels(recipe, g, item) {
  const f = recipe.field || {};
  const duration = num(recipe.duration, 10);
  const step = f.music?.values ? 0.1 : clamp(Math.min(0.25, shortestPeriod(f) / 16), 0.05, 0.25);
  const levels = sampleKeys(t => fieldLevel(f, g, t, duration), duration, step);
  const tracks = item.tracks || [];
  // Waves drive jets and lights only; pumps and valves in the group keep their own clips.
  // Some jet types expose their level as pump_speed (same as the pattern builder uses).
  if (/pump|valve|solenoid/i.test(String(item.type || ''))) return [];
  const level = tracks.find(tr => /^(device_intensity|lighting_master|motion_intensity)$/.test(tr.type))
    || tracks.find(tr => tr.type === 'pump_speed') || null;
  if (!level) return [];
  const out = [{ type: level.type, trackId: level.id, keys: levels, color: recipe.color }];
  if (level.type === 'lighting_master' && (hasLayerColour(f) || ['run', 'fade', 'alternate', 'height'].includes(f.colorMode))) {
    // Layers with their own colour: the lamp's colour moves between the pattern's and the layers'.
    const solid = rgbOf(/^#[0-9a-f]{6}$/i.test(recipe.color || '') ? recipe.color : '#ffffff');
    const base = t => lampColour(f, g, t, duration, solid);
    ['lighting_red', 'lighting_green', 'lighting_blue'].forEach((type, c) => {
      const track = tracks.find(tr => tr.type === type);
      if (track) out.push({ type, trackId: track.id, keys: sampleKeys(t => layeredColour(f, g, t, duration, base(t))[c], duration, step, 1), color: recipe.color });
    });
    return out;
  }
  if (f.colorMode === 'sequence' && level.type === 'lighting_master') {
    // Colour sequence: the pattern's time is split evenly between the colours (held steps).
    const colors = sequenceColours(f);
    const part = duration / colors.length;
    ['lighting_red', 'lighting_green', 'lighting_blue'].forEach((type, c) => {
      const track = tracks.find(tr => tr.type === type);
      if (!track) return;
      const keys = colors.flatMap((hex, k) => [Math.round(k * part * 100) / 100, Math.round(parseInt(hex.slice(1 + 2 * c, 3 + 2 * c), 16) / 2.55 * 100) / 100]);
      out.push({ type, trackId: track.id, keys, keyMode: 'step', color: colors[0] });
    });
  }
  if (f.colorMode === 'rainbow' && level.type === 'lighting_master') {
    ['lighting_red', 'lighting_green', 'lighting_blue'].forEach((type, c) => {
      const track = tracks.find(tr => tr.type === type);
      if (track) out.push({ type, trackId: track.id, keys: sampleKeys(t => lampColour(f, g, t, duration)[c], duration, 0.5, 1), color: recipe.color });
    });
  }
  return out;
}
