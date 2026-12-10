// Where a new pattern goes: at the playhead, on the beat, and no longer than the free room
// before the next pattern on the same jets or lights.
import { resolveMembers } from './showModel';

const r3 = v => Math.round(v * 1000) / 1000;
const MAX_END = 600;
export const DEFAULT_LENGTH = 15;
const SHORTEST = 4; // a gap shorter than this is not worth squeezing a pattern into
const EDGE = 0.05;

/** Snap a time to the song's beats (when the music has a beat grid), else to quarter seconds. */
export function snapToMusic(t, g) {
  if (!g) return Math.round(t / 0.25) * 0.25;
  return r3(g.beatOrigin + Math.round((t - g.beatOrigin) / g.beatSec) * g.beatSec);
}

/** The fixtures each block drives, from its groups and its recorded cues. */
function blockFixtures(studio, items) {
  const groups = new Map(studio.groups.map(g => [g.id, g]));
  const recipes = new Map(studio.recipes.map(r => [r.id, r]));
  const legacy = new Map(studio.legacyClips.map(c => [c.id, c.fixtureId]));
  const cache = new Map();
  const members = id => {
    if (!cache.has(id)) cache.set(id, resolveMembers(groups.get(id), items));
    return cache.get(id);
  };
  return block => new Set([
    ...block.recipeIds.flatMap(id => { const r = recipes.get(id); return !r || r.muted ? [] : r.frozenIds || members(r.groupId); }),
    ...block.legacyIds.map(id => legacy.get(id)),
  ]);
}

/**
 * Start, length and neighbours for a new pattern.
 * `water` / `lights`: the groups it will use. `grid`: the song's beat grid, or null.
 * `length`: seconds the user chose (kept as it is); without it the length fits the free room.
 * Returns { start, duration, shortened, water: [block names], lights: [block names] } where the
 * two lists are the patterns that will play on the same jets / lamps at the same time.
 */
export function placePattern({ studio, items, blocks, time, water = null, lights = null, grid = null, length = null }) {
  let start = snapToMusic(Math.max(0, time), grid);
  if (start < 0) start = r3(start + (grid?.beatSec || 0.25));
  // With music, a whole number of bars close to the usual length.
  let duration = length || (grid?.barSec > 0 ? r3(Math.max(1, Math.round(DEFAULT_LENGTH / grid.barSec)) * grid.barSec) : DEFAULT_LENGTH);
  start = r3(Math.max(0, Math.min(start, MAX_END - duration)));
  const jets = new Set(water ? resolveMembers(water, items) : []), lamps = new Set(lights ? resolveMembers(lights, items) : []);
  const fixturesOf = blockFixtures(studio, items);
  const shared = blocks.filter(b => !b.background && !b.muted && b.start + b.duration > start + EDGE && b.start < start + duration - EDGE)
    .map(block => { const ids = [...fixturesOf(block)]; return { block, water: ids.some(id => jets.has(id)), lights: ids.some(id => lamps.has(id)) }; })
    .filter(x => x.water || x.lights);
  // Free here, busy later: stop where the next pattern starts.
  const next = Math.min(Infinity, ...shared.map(x => x.block.start).filter(t => t > start + EDGE));
  const busyNow = shared.some(x => x.block.start <= start + EDGE);
  const shortened = !length && !busyNow && Number.isFinite(next) && next - start >= SHORTEST;
  if (shortened) duration = r3(next - start);
  const during = shared.filter(x => x.block.start < start + duration - EDGE);
  return { start, duration, shortened, water: during.filter(x => x.water).map(x => x.block.name), lights: during.filter(x => x.lights).map(x => x.block.name) };
}

const quote = names => `“${names[0]}”${names.length > 1 ? ` and ${names.length - 1} more` : ''}`;

/** One plain sentence about where the pattern went and what else plays there. */
export function placementNote(name, place) {
  const at = `${Math.floor(place.start / 60)}:${(place.start % 60).toFixed(1).padStart(4, '0')}`;
  const parts = [`Added “${name}” at ${at}`];
  if (place.shortened) parts.push(`${Math.round(place.duration * 10) / 10} s long, up to the next pattern`);
  if (place.water.length) parts.push(`plays together with ${quote(place.water)}: the higher water wins`);
  if (place.lights.length) parts.push(`${place.water.length ? '' : `shares lights with ${quote(place.lights)}: `}the PLC takes one light pattern at a time, so move or delete one before sending`);
  return parts.join(' · ');
}
