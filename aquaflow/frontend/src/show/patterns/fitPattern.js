// Make a ready-made wave fit the number of jets that play it. A wave needs at least four jets from
// crest to crest to be seen travelling: with two it only blinks, with fewer it seems to run backwards.
// Only the starting values are fitted; the user can still set any number.
import { lineOf } from './lineGeometry';
import { defaultField } from './wavePatterns';

export const JETS_PER_WAVE = 4;
const ROUND_GROUP = new Set(['travelling', 'finale', 'crossing', 'sets', 'saw', 'packet']);
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** What fitting needs to know about a group: { count, line }. */
export const fitInfo = members => ({ count: members?.length || 0, line: !!lineOf(members) });

/** Jets between the wave's start and its far end, for one unit of `crests`. */
function jetsPerCrest(f, { count, line }) {
  if (ROUND_GROUP.has(f.kind) || (f.kind === 'custom' && (f.path || 'around') === 'around')) return count;
  if (f.kind === 'rolling' || f.kind === 'ripple' || (f.kind === 'custom' && f.path === 'from-point'))
    return line && f.origin !== 'centre' ? count - 1 : count / 2;
  if (f.kind === 'interference') return line ? count / 2 : count / 3;
  return null;
}

/** Most waves that can still be seen travelling on this group, or null when the wave has no such number. */
export function mostWaves(field, info) {
  const jets = info?.count > 1 ? jetsPerCrest(field, info) : null;
  return jets === null ? null : Math.max(1, Math.floor(jets / JETS_PER_WAVE * 100) / 100);
}

/** The settings to change so that the wave can be read on this group ({} = it fits as it is). */
export function fitChanges(field, info) {
  if (!field || !(info?.count > 1)) return {};
  const out = {}, f = field.kind === 'custom' ? field : { ...defaultField(field.kind), ...field };
  const most = mostWaves(f, info);
  if (most !== null && num(f.crests, 1) > most) out.crests = ROUND_GROUP.has(f.kind) || f.path === 'around' ? Math.floor(most) : most;
  const { count, line } = info;
  if (f.kind === 'spiral' && num(f.mode, 3) > count / JETS_PER_WAVE) out.mode = Math.max(1, Math.floor(count / JETS_PER_WAVE));
  if (f.kind === 'standing' && num(f.mode, 2) > count / 2) out.mode = Math.max(1, Math.floor(count / 2));
  if (f.kind === 'seesaw' && num(f.block, 4) > count / 2) out.block = Math.max(1, Math.floor(count / 2));
  // A crest narrower than the space between two jets would disappear between them.
  const gap = f.kind === 'stadium' ? 0.6 / count : f.kind === 'crossing' ? 0.6 / count : f.kind === 'sweep' ? (line ? 0.8 / (count - 1) : 1.6 / count)
    : f.kind === 'spot' ? (line ? 1.6 / (count - 1) : 0) : 0;
  if (gap && num(f.width, 0.1) < gap) out.width = Math.min(0.4, Math.ceil(gap * 100) / 100);
  return out;
}

export const fitField = (field, info) => ({ ...field, ...fitChanges(field, info) });
