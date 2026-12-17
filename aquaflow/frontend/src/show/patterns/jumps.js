// Jumps: a jumping jet throws its water at full power or not at all. A wave that only lowers the
// level pulls the arc back over the ground; cut on and off, every piece of water flies the same
// arc and lands in the same place.
//
// recipe.field.jump (wave patterns) or recipe.jump (preset patterns) turns it on. Only the jumping
// jets of the group are cut; other jets in it keep their smooth wave. jumpShare = the part of each
// wave (in %) during which the water is on: small = short darts, large = long ropes.
import { nozzleKind } from '../generator/fountainDesign';

export const JUMP_SHARE = 40;
const CUT_S = 0.01;   // time of a cut in the keyed curve
const MIN_S = 0.08;   // shorter pieces of water are too short to see (and for a cutter to make)
const r2 = v => Math.round(v * 100) / 100;

export const jumps = item => nozzleKind(item).id === 'jumping' && !/light|valve|pump/i.test(String(item?.type || ''));
export const jumpOf = recipe => (recipe?.field?.jump ? { share: recipe.field.jumpShare } : recipe?.jump ? { share: recipe.jumpShare } : null);

/** The wave height (0..1) above which the water is on. A smooth wave is then on for `share` % of the time. */
export const jumpEdge = share => {
  const s = Math.min(95, Math.max(5, Number.isFinite(Number(share)) ? Number(share) : JUMP_SHARE)) / 100;
  return 0.5 + 0.5 * Math.cos(Math.PI * s);
};

/** Keyed curve [t0, v0, …] → the times [from, to] in which the water is on. */
export function jumpTimes(keys, duration, share) {
  const n = keys.length / 2, values = keys.filter((_, k) => k % 2);
  const lo = Math.min(...values), hi = Math.max(...values);
  if (!(hi > 0)) return [];
  if (hi - lo < 1) return [[0, duration]];
  const edge = lo + (hi - lo) * jumpEdge(share), out = [];
  let from = values[0] >= edge ? 0 : null;
  for (let i = 1; i < n; i++) {
    const t0 = keys[2 * i - 2], a = values[i - 1], t1 = keys[2 * i], b = values[i];
    if ((a >= edge) === (b >= edge)) continue;
    const t = t0 + (t1 - t0) * (edge - a) / (b - a);
    if (b >= edge) from = t; else { out.push([from, t]); from = null; }
  }
  if (from !== null) out.push([from, duration]);
  return out.reduce((list, [a, b]) => {
    const last = list.at(-1);
    if (last && a - last[1] < MIN_S) last[1] = b; else list.push([a, b]);
    return list;
  }, []).filter(([a, b]) => b - a >= MIN_S);
}

/** On times → a keyed curve with clean cuts. */
export function jumpKeys(times, duration, level) {
  const keys = [];
  const put = (t, v) => { const at = r2(t); if (!keys.length || at > keys.at(-2)) keys.push(at, v); else keys[keys.length - 1] = v; };
  put(0, times[0]?.[0] < 2 * CUT_S ? level : 0);
  for (const [a, b] of times.map(t => t.map(r2))) { // rounded first, so that a cut keeps its two keys
    if (a >= 2 * CUT_S) { put(a - CUT_S, 0); put(a, level); }
    if (b < duration - 2 * CUT_S) { put(b, level); put(b + CUT_S, 0); }
  }
  put(duration, times.at(-1)?.[1] >= duration - 2 * CUT_S ? level : 0);
  return keys;
}

/**
 * Cut the clips of patterns that jump. `clips` are compiled clips; those of jumping jets get on/off
 * curves, and an on/off valve that feeds just one of them opens and closes with its jet.
 */
export function cutJumps(clips, recipes, items) {
  const on = new Map(recipes.map(r => [r.id, jumpOf(r)]).filter(([, j]) => j));
  if (!on.size) return clips;
  const byId = new Map(items.map(i => [i.id, i]));
  const fed = new Map();
  for (const i of items) { const v = i.engineering?.solenoidValveId; if (v) fed.set(v, (fed.get(v) || 0) + 1); }
  const valveTimes = new Map();
  const cut = clips.map(clip => {
    const jump = on.get(clip.studioRecipeId), item = jump && byId.get(clip.fixtureId);
    if (!item || !jumps(item) || !/pump_speed|intensity|level/.test(clip.type)) return clip;
    const { duration } = clip;
    // Preset clips without a curve are already one piece of water: only their soft ends go.
    const times = clip.keys ? jumpTimes(clip.keys, duration, jump.share) : clip.value > 0 ? [[0, duration]] : [];
    const valve = item.engineering?.solenoidValveId;
    if (valve && fed.get(valve) === 1) valveTimes.set(`${clip.studioRecipeId}:${valve}:open`, times);
    if (!clip.keys) return { ...clip, fadeIn: 0, fadeOut: 0 };
    const { keyMode, ...rest } = clip; // eslint-disable-line no-unused-vars
    const level = times.length ? clip.value : 0;
    return { ...rest, value: level, keys: jumpKeys(times, duration, level) };
  });
  return cut.flatMap(clip => {
    const times = valveTimes.get(clip.id);
    return times ? times.map(([a, b], k) => ({ ...clip, id: `${clip.id}:${k}`, startTime: r2(clip.startTime + a), duration: r2(b - a) })) : [clip];
  });
}
