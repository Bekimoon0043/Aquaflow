// Beat patterns — a pattern drawn on the beats of the bar (1 · 2 · 3 · 4), like a drum machine:
// one row per group, one cell per beat (or half beat). Pure functions; the Beat pad is the UI.
// The result is ordinary curve recipes sharing one `pattern.id`, so it plays, moves, copies
// and undoes like any other pattern and reopens in the Beat pad.
import { ensureGroup, pruneBuilderGroups } from '../show/patterns/patternPresets';
import { newRecipe, uid } from '../show/showModel';

const r3 = v => Math.round(v * 1000) / 1000;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mod = (a, b) => ((a % b) + b) % b;

export const BEAT_PRESET = 'beat';
export const MAX_END_S = 600;
/** Curve clips keep at most 400 samples at 25 a second: longer runs are cut into pieces. */
export const PIECE_S = 16;
export const SAMPLE_RATE = 25;
export const STEP_OFF = 0, STEP_SOFT = 0.5, STEP_FULL = 1;
/** Water valves should not switch faster than this (seconds between hits that drop to 0 %). */
export const MIN_HIT_GAP_S = 1;

export const BEAT_MOVES = [
  { id: 'hit', water: 'Jump', lights: 'Flash', hint: 'Up on the beat, down again before the next one' },
  { id: 'roll', water: 'Roll', lights: 'Roll', hint: 'The hit runs across the group during the beat' },
  { id: 'hold', water: 'Hold', lights: 'On', hint: 'Stays up for the whole beat; neighbouring beats join' },
];

/** Rhythms for one bar of `beatsPerBar` beats (index = beat, value = strength). */
export const RHYTHMS = [
  { id: 'every', label: 'Every beat', beat: () => STEP_FULL },
  { id: 'strong', label: '1 & 3', beat: (b, n) => (n % 2 === 0 ? (b % 2 === 0 ? STEP_FULL : 0) : b === 0 ? STEP_FULL : 0) },
  { id: 'back', label: '2 & 4', beat: (b, n) => (n % 2 === 0 ? (b % 2 === 1 ? STEP_FULL : 0) : b === n - 1 ? STEP_FULL : 0) },
  { id: 'one', label: 'Only 1', beat: b => (b === 0 ? STEP_FULL : 0) },
  { id: 'accent', label: '1 strong, rest soft', beat: b => (b === 0 ? STEP_FULL : STEP_SOFT) },
  { id: 'clear', label: 'Clear', beat: () => 0 },
];

/** Ready colour sets for a light row (the first is one colour: the row's own). */
export const MAX_ROW_COLORS = 4;
export const COLOR_SETS = [
  { id: 'fire', label: 'Fire', colors: ['#ff2a1a', '#ff8a00', '#ffd23c'] },
  { id: 'ocean', label: 'Ocean', colors: ['#1e4bff', '#00c8ff', '#19e6b4'] },
  { id: 'party', label: 'Party', colors: ['#ff2bd0', '#3d5bff', '#19e68c', '#ffc21a'] },
  { id: 'flag', label: 'Green · yellow · red', colors: ['#12b24a', '#ffd400', '#e8212b'] },
  { id: 'ice', label: 'White & blue', colors: ['#ffffff', '#3d7bff'] },
];
export const COLOR_STEPS = [
  { id: 'hit', label: 'every flash' },
  { id: 'bar', label: 'every bar' },
];

/** Colours of a row: one for water and plain light rows, up to four for a colour-changing light row. */
export function rowColors(row) {
  const list = row.kind === 'lights' && Array.isArray(row.colors) ? row.colors.filter(c => /^#[0-9a-f]{6}$/i.test(c || '')).slice(0, MAX_ROW_COLORS) : [];
  return list.length > 1 ? list : [list[0] || row.color];
}

/**
 * Which of the row's colours step `step` shows, counting from the pattern's first step
 * (`step` may run past one loop: the colours keep turning from loop to loop).
 */
export function stepColorIndex(row, spec, step) {
  const colors = rowColors(row).length, n = row.steps.length;
  if (colors < 2 || !n) return 0;
  if (row.colorStep === 'bar') return Math.floor(step / (spec.beatsPerBar * spec.div)) % colors;
  // Every flash: the colour moves on with each ticked step (an empty step keeps the last one).
  const perLoop = row.steps.filter(Boolean).length;
  const loop = Math.floor(step / n), inLoop = step % n;
  let rank = -1;
  for (let i = 0; i <= inLoop; i += 1) if (row.steps[i]) rank += 1;
  return mod(loop * perLoop + rank, colors);
}

export const stepCount = spec => spec.bars * spec.beatsPerBar * spec.div;
export const loopSeconds = spec => spec.bars * spec.beatsPerBar * spec.beatSec;
export const stepSeconds = spec => spec.beatSec / spec.div;

/** Steps of a row for a named rhythm (set on the beats; half-beat steps stay empty). */
export function rhythmSteps(spec, rhythmId) {
  const rhythm = RHYTHMS.find(r => r.id === rhythmId) || RHYTHMS[0];
  return Array.from({ length: stepCount(spec) }, (_, i) => (i % spec.div ? 0 : rhythm.beat(Math.floor(i / spec.div) % spec.beatsPerBar, spec.beatsPerBar)));
}

export function newRow(spec, { kind = 'water', groupId = '', rhythm = 'strong', color } = {}) {
  return { id: uid('row'), kind, groupId, move: 'hit', steps: rhythmSteps(spec, rhythm),
    low: kind === 'lights' ? 10 : 25, high: 100, color: color || (kind === 'lights' ? '#4f8cff' : '#65d9d0') };
}

/** Empty spec on a beat grid ({ bpm, beatSec, beatsPerBar }). */
export function newBeatSpec(g, { bars = 1, div = 1 } = {}) {
  return { bpm: r3(g.bpm), beatSec: r3(g.beatSec), beatsPerBar: g.beatsPerBar || 4, bars, div, rows: [] };
}

/** Change bars / steps per beat, keeping what was drawn (new bars repeat the first). */
export function reshapeSpec(spec, { bars = spec.bars, div = spec.div } = {}) {
  const next = { ...spec, bars, div };
  const perBarOld = spec.beatsPerBar * spec.div;
  return { ...next, rows: spec.rows.map(row => ({ ...row, steps: Array.from({ length: stepCount(next) }, (_, i) => {
    const bar = Math.floor(i / (spec.beatsPerBar * div)), inBar = i % (spec.beatsPerBar * div);
    const beat = Math.floor(inBar / div), sub = inBar % div;
    // The same musical position in the old grid, if it exists there.
    const oldSub = (sub * spec.div) / div;
    if (!Number.isInteger(oldSub)) return 0;
    const oldBar = bar < spec.bars ? bar : bar % spec.bars;
    return row.steps[oldBar * perBarOld + beat * spec.div + oldSub] || 0;
  }) })) };
}

/**
 * Level of a row at loop position `u` (0..1), as 0..1 of the row's top level.
 *   hit / roll   reaches full height on the beat, holds, then falls back before the next step
 *   hold         up for the whole step; neighbouring steps join without a dip
 */
export function rowLevel(row, u) {
  const steps = row.steps, n = steps.length;
  if (!n) return 0;
  const high = clamp(Number(row.high) || 0, 0, 100), low = clamp(Number(row.low) || 0, 0, high);
  const floor = high > 0 ? low / high : 0;
  const at = v => floor + (1 - floor) * v;
  const x = mod(u, 1) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i;
  const here = steps[i] || 0, next = steps[(i + 1) % n] || 0;
  if (row.move === 'hold') {
    // Glide to the next step's level over the last 15 % of this step.
    return at(f < 0.85 ? here : here + (next - here) * ((f - 0.85) / 0.15));
  }
  const RISE = 0.12, HOLD = 0.4, FALL = 0.82;
  const tail = f < HOLD ? here : f < FALL ? here * (1 - (f - HOLD) / (FALL - HOLD)) : 0;
  // The rise happens just before the beat, so the water is up when the beat lands.
  const lead = f > 1 - RISE ? next * ((f - (1 - RISE)) / RISE) : 0;
  return at(Math.max(tail, lead));
}

/** One loop as a recipe envelope (time 0..1, value 0..1 of the top level). */
export function loopEnvelope(row) {
  const n = Math.max(1, row.steps.length), count = Math.min(1024, n * 25);
  return Array.from({ length: count + 1 }, (_, k) => ({ time: r3(k / count), value: r3(rowLevel(row, k / count)) }))
    .filter((p, i, list) => i === 0 || p.time > list[i - 1].time);
}

/**
 * A colour-changing light row over `loops` loops from loop `first`: one envelope per colour over
 * the whole stretch. The light is always in exactly one colour — the colour of the flash that is
 * up now (or coming up), and between flashes the colour of the last one — and a colour keeps its
 * level a moment into the next one, so the highest-wins mix never dips at a change.
 * Returns [{ color, index, envelope }] for the colours that light up in this stretch.
 */
export function colorEnvelopes(row, spec, first, loops) {
  const colors = rowColors(row), n = row.steps.length, total = n * loops;
  const count = Math.min(1024, total * 25);
  const overlap = Math.max(1, Math.ceil((1.5 / SAMPLE_RATE) / ((loops * loopSeconds(spec)) / count)));
  const colorAt = step => stepColorIndex(row, spec, first * n + step);
  // Colour before the first step of this stretch: the last ticked step before it (wrapping in the loop).
  const lastTicked = step => { for (let k = 0; k < n; k += 1) { const j = step - k; if (row.steps[mod(j, n)]) return j; } return step; };
  const owner = Array.from({ length: count + 1 }, (_, k) => {
    const x = Math.min(total - 1e-9, (k / count) * total), i = Math.floor(x), f = x - i;
    const here = row.steps[i % n] || 0, next = row.steps[(i + 1) % n] || 0;
    if (row.move === 'hold') return here ? colorAt(i) : mod(colorAt(lastTicked(i)), colors.length);
    const tail = f < 0.4 ? here : f < 0.82 ? here * (1 - (f - 0.4) / 0.42) : 0;
    const lead = f > 0.88 ? next * ((f - 0.88) / 0.12) : 0;
    if (lead > tail) return colorAt(i + 1);
    return here ? colorAt(i) : colorAt(lastTicked(i));
  });
  return colors.map((color, index) => {
    if (!owner.includes(index)) return null;
    const envelope = owner.map((_, k) => {
      let mine = false;
      for (let b = 0; b <= overlap && !mine; b += 1) mine = owner[Math.max(0, k - b)] === index;
      return { time: r3(k / count), value: mine ? r3(rowLevel(row, (k / count) * loops)) : 0 };
    }).filter((p, i, list) => i === 0 || p.time > list[i - 1].time);
    return { color, index, envelope };
  }).filter(Boolean);
}

/** How the loops are cut into recipes: whole loops per piece, pieces no longer than PIECE_S. */
export function loopPieces(spec, loops) {
  const loop = loopSeconds(spec), per = clamp(Math.floor(PIECE_S / loop), 1, 32);
  const out = [];
  for (let done = 0; done < loops; done += per) out.push({ offset: r3(done * loop), loops: Math.min(per, loops - done) });
  return out;
}

/** Whole loops that fit from `start` (at least 1, inside the 10-minute show). */
export function loopsFor(spec, start, seconds) {
  const loop = loopSeconds(spec);
  return clamp(Math.round(seconds / loop), 1, Math.max(1, Math.floor((MAX_END_S - start + 1e-6) / loop)));
}

/** A clean fade ({ in, out, floor }: seconds, seconds, 0..1 of the level) or null for no fade. */
export function cleanEase(ease, longest = MAX_END_S) {
  if (!ease) return null;
  const seconds = v => r3(clamp(Number(v) || 0, 0, Math.max(0, longest)));
  const out = { in: seconds(ease.in), out: seconds(ease.out) };
  if (ease.floor !== undefined && ease.floor !== null && Number.isFinite(Number(ease.floor))) out.floor = r3(clamp(Number(ease.floor), 0, 1));
  return out.in > 0 || out.out > 0 || out.floor !== undefined ? out : null;
}

/**
 * The part of a block's fade one recipe carries. A block is cut into pieces, and a fade may run
 * over more than one of them: `lead` / `trail` tell a piece how much of the fade lies outside it
 * (showModel.js edgeEase), so the block fades as one.
 */
export function pieceEase(ease, offset, length, total) {
  const e = cleanEase(ease, total);
  if (!e) return null;
  const end = offset + length;
  const fin = offset < e.in - 1e-3 ? e.in : 0, fout = end > total - e.out + 1e-3 ? e.out : 0;
  if (!(fin > 0 || fout > 0)) return null;
  return { in: fin, out: fout, ...(e.floor !== undefined ? { floor: e.floor } : {}),
    ...(fin > 0 && offset > 1e-3 ? { lead: r3(offset) } : {}), ...(fout > 0 && total - end > 1e-3 ? { trail: r3(total - end) } : {}) };
}

/**
 * Recipes of one beat pattern (no studio change). Rows without a group or without hits are skipped.
 * `spec.ease` = { in, out, floor } fades the whole pattern in and out at its ends.
 */
export function beatRecipes(spec, { start, loops, unitId, name = 'Beat pattern' }) {
  const loop = loopSeconds(spec), duration = r3(loops * loop);
  const recipes = [];
  for (const row of spec.rows) {
    if (!row.groupId || !row.steps.some(Boolean)) continue;
    const lights = row.kind === 'lights';
    const head = () => (recipes.length ? {} : { beat: { spec, start: r3(start), loops, duration, name } });
    if (lights && rowColors(row).length > 1) {
      // Colour-changing lights: each piece is drawn out in full, one recipe per colour.
      let done = 0;
      loopPieces(spec, loops).forEach((piece, k) => {
        for (const layer of colorEnvelopes(row, spec, done, piece.loops)) recipes.push({
          ...newRecipe(row.groupId, r3(start + piece.offset)), name: `${name} · lights`, effect: 'curve',
          duration: r3(piece.loops * loop), cycles: 1, intensity: clamp(Math.round(Number(row.high) || 0), 0, 100),
          spread: row.move === 'roll' ? r3(1 / (row.steps.length * piece.loops)) : 0, order: 'engineering', color: layer.color,
          envelope: layer.envelope, sampleRate: SAMPLE_RATE,
          pattern: { preset: BEAT_PRESET, id: unitId, role: 'lights', row: row.id, piece: k, colour: layer.index, ...head() },
        });
        done += piece.loops;
      });
      continue;
    }
    const envelope = loopEnvelope(row);
    loopPieces(spec, loops).forEach((piece, k) => recipes.push({
      ...newRecipe(row.groupId, r3(start + piece.offset)), name: lights ? `${name} · lights` : name, effect: 'curve',
      duration: r3(piece.loops * loop), cycles: piece.loops, intensity: clamp(Math.round(Number(row.high) || 0), 0, 100),
      spread: row.move === 'roll' ? r3(1 / row.steps.length) : 0, order: 'engineering', color: row.color, envelope, sampleRate: SAMPLE_RATE,
      pattern: { preset: BEAT_PRESET, id: unitId, role: lights ? 'lights' : 'water', row: row.id, piece: k,
        // The whole pattern rides on its first recipe, so the pad can reopen it.
        ...(recipes.length ? {} : { beat: { spec, start: r3(start), loops, duration, name } }) },
    }));
  }
  for (const recipe of recipes) {
    const ease = pieceEase(spec.ease, recipe.start - start, recipe.duration, duration);
    if (ease) recipe.ease = ease;
  }
  return recipes;
}

/**
 * Add (or replace) a beat pattern. `groups` are the groups offered by the pad: quick and
 * Engineering groups a row uses are copied into the show first.
 * Returns { studio, recipes, recipeIds, unitId, spec }.
 */
export function buildBeatUnit(studio, { spec, groups = [], start, loops, unitId = null, replaceIds = [], name }) {
  const replace = new Set(replaceIds);
  const removed = studio.recipes.filter(r => replace.has(r.id));
  const firstIndex = studio.recipes.findIndex(r => replace.has(r.id));
  const kept = studio.recipes.filter(r => !replace.has(r.id));
  const index = firstIndex < 0 ? kept.length : studio.recipes.slice(0, firstIndex).filter(r => !replace.has(r.id)).length;
  let next = { ...studio, recipes: kept };
  const rows = spec.rows.map(row => {
    const group = groups.find(g => g.id === row.groupId) || next.groups.find(g => g.id === row.groupId);
    if (!group) return { ...row, groupId: '' };
    const ensured = ensureGroup(next, group);
    next = ensured.studio;
    return { ...row, groupId: ensured.groupId };
  });
  const saved = { ...spec, rows };
  const id = unitId || uid('pattern');
  const s = r3(clamp(Number(start) || 0, 0, MAX_END_S - loopSeconds(saved)));
  const added = beatRecipes(saved, { start: s, loops: loopsFor(saved, s, loops * loopSeconds(saved)), unitId: id, name });
  if (!added.length) throw new Error('Tick at least one beat on a row that has a group');
  next = pruneBuilderGroups({ ...next, recipes: [...kept.slice(0, index), ...added, ...kept.slice(index)] }, removed.map(r => r.groupId));
  return { studio: next, recipes: added, recipeIds: added.map(r => r.id), unitId: id, spec: saved };
}

/** The beat pattern a recipe belongs to: { id, recipeIds, spec, start, loops, name } or null. */
export function beatUnit(studio, recipeId) {
  const recipe = studio.recipes.find(r => r.id === recipeId);
  if (recipe?.pattern?.preset !== BEAT_PRESET) return null;
  const recipes = studio.recipes.filter(r => r.pattern?.preset === BEAT_PRESET && r.pattern.id === recipe.pattern.id);
  const head = recipes.find(r => r.pattern.beat);
  if (!head) return null;
  // The block may have been dragged on the timeline: the recipes say where it starts now.
  const start = Math.min(...recipes.map(r => r.start));
  return { id: recipe.pattern.id, recipeIds: recipes.map(r => r.id), spec: head.pattern.beat.spec, start: r3(start),
    loops: head.pattern.beat.loops, name: head.pattern.beat.name || 'Beat pattern' };
}

/** Change a beat pattern's length from the timeline: whole loops, re-cut into pieces. */
export function resizeBeatUnit(studio, recipeId, duration) {
  const unit = beatUnit(studio, recipeId);
  if (!unit) return studio;
  return buildBeatUnit(studio, { spec: unit.spec, start: unit.start, loops: loopsFor(unit.spec, unit.start, duration),
    unitId: unit.id, replaceIds: unit.recipeIds, name: unit.name }).studio;
}

/**
 * Fade a beat pattern in and out from the timeline: `patch` = { in, out, floor } (any of them).
 * The recipes stay as they are (ids, mute); the fade is kept in the spec, so the Beat pad and a
 * change of length keep it.
 */
export function setBeatEase(studio, recipeId, patch) {
  const unit = beatUnit(studio, recipeId);
  if (!unit) return studio;
  const mine = new Set(unit.recipeIds), recipes = studio.recipes.filter(r => mine.has(r.id));
  const end = Math.max(...recipes.map(r => r.start + r.duration)), total = r3(end - unit.start);
  const ease = cleanEase({ ...(unit.spec.ease || {}), ...patch }, total);
  const { ease: old, ...bare } = unit.spec; // eslint-disable-line no-unused-vars
  const spec = ease ? { ...bare, ease } : bare;
  return { ...studio, recipes: studio.recipes.map(r => {
    if (!mine.has(r.id)) return r;
    const { ease: was, ...next } = r; // eslint-disable-line no-unused-vars
    const own = pieceEase(ease, r.start - unit.start, r.duration, total);
    if (own) next.ease = own;
    if (r.pattern.beat) next.pattern = { ...r.pattern, beat: { ...r.pattern.beat, spec } };
    return next;
  }) };
}

/** Change one row's numbers (lowest / highest level) from the timeline; the pattern is rebuilt in place. */
export function updateBeatRow(studio, recipeId, rowId, patch) {
  const unit = beatUnit(studio, recipeId);
  if (!unit || !unit.spec.rows.some(row => row.id === rowId)) return studio;
  const rows = unit.spec.rows.map(row => {
    if (row.id !== rowId) return row;
    const next = { ...row };
    if (Number.isFinite(patch.high)) next.high = clamp(Math.round(patch.high), 0, 100);
    if (Number.isFinite(patch.low)) next.low = clamp(Math.round(patch.low), 0, 100);
    next.low = Math.min(next.low, next.high);
    return next;
  });
  try {
    return buildBeatUnit(studio, { spec: { ...unit.spec, rows }, start: unit.start, loops: unit.loops, unitId: unit.id, replaceIds: unit.recipeIds, name: unit.name }).studio;
  } catch { return studio; }
}

/** Advice for one row (shown under it): [{ code, text, fix? }]. */
export function rowNotes(row, spec) {
  const notes = [];
  const on = row.steps.map((v, i) => (v ? i : -1)).filter(i => i >= 0);
  if (!row.groupId) notes.push({ code: 'group', text: 'Choose a group for this row' });
  if (row.groupId && !on.length) notes.push({ code: 'empty', text: 'Tick the beats where this row should move' });
  if (row.kind === 'water' && row.move !== 'hold' && on.length > 1 && Number(row.low) <= 0) {
    const n = row.steps.length;
    const gap = Math.min(...on.map((s, k) => mod(on[(k + 1) % on.length] - s, n) || n)) * stepSeconds(spec);
    if (gap < MIN_HIT_GAP_S) notes.push({ code: 'fast', fix: 'low',
      text: `Hits are ${gap.toFixed(2)} s apart and drop to 0 %: valves cannot open and close that fast. Keep some water between hits.` });
  }
  return notes;
}

/** Timed clips this pattern will add (one per fixture and piece), for the 50,000 limit. */
export function clipEstimate(spec, loops, memberCount) {
  const pieces = loopPieces(spec, loops).length;
  return spec.rows.reduce((sum, row) => sum + (row.groupId && row.steps.some(Boolean)
    ? pieces * (memberCount(row.groupId) || 0) * rowColors(row).length : 0), 0);
}

/** Where the playhead is on a beat grid: bar number (from 1), beat in the bar (from 0). */
export function beatPosition(time, g) {
  const t = Number(time) || 0;
  const beats = Math.floor((t - g.barOrigin) / g.beatSec + 1e-6);
  return { bar: Math.floor(beats / g.beatsPerBar) + 1, beat: mod(beats, g.beatsPerBar), phase: mod((t - g.barOrigin) / g.beatSec, 1) };
}

/** Start of bar `bar` (from 1) and the bar under a time. */
export const barStart = (bar, g) => r3(Math.max(0, g.barOrigin + (bar - 1) * g.barSec));
export const barAt = (time, g) => Math.max(1, Math.floor(((Number(time) || 0) - g.barOrigin) / g.barSec + 1e-6) + 1);
