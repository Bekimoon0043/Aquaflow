import { describe, expect, it } from 'vitest';
import { compileStudio, envelopeValue, inventory, readStudio } from '../../show/showModel';
import { showBlocks, resizeBlock, moveBlock } from '../../show/showBlocks';
import {
  STEP_FULL, STEP_SOFT, barAt, barStart, beatPosition, beatUnit, buildBeatUnit, clipEstimate, loopEnvelope, loopPieces,
  loopSeconds, newBeatSpec, newRow, reshapeSpec, rhythmSteps, rowColors, rowLevel, rowNotes, stepColorIndex,
} from '../beatPattern';

const N = 12;
const fixtures = [
  ...Array.from({ length: N }, (_, i) => ({ id: `jet-${i}`, label: `Jet ${i}`, type: 'nozzle_straight_dn25', x: i, y: 0, z: 0 })),
  ...Array.from({ length: N }, (_, i) => ({ id: `lamp-${i}`, label: `Lamp ${i}`, type: 'light_uw_rgb_18w', x: i, y: 0, z: 0 })),
];
const items = inventory(fixtures, []);
const groups = [
  { id: 'jets', name: 'Jets', memberFixtureIds: Array.from({ length: N }, (_, i) => `jet-${i}`), orderMode: 'engineering', color: '#65d9d0' },
  { id: 'lamps', name: 'Lamps', memberFixtureIds: Array.from({ length: N }, (_, i) => `lamp-${i}`), orderMode: 'engineering', color: '#f5c86b' },
];
const studio0 = () => ({ ...readStudio({}), groups });
// 120 BPM, 4/4, bars start at 0.5 s.
const g = { bpm: 120, beatSec: 0.5, barSec: 2, beatsPerBar: 4, barOrigin: 0.5 };
const spec1 = (rows = r => r) => { const s = newBeatSpec(g); return { ...s, rows: rows([newRow(s, { kind: 'water', groupId: 'jets', rhythm: 'strong' })]) }; };

describe('beat patterns: a pattern ticked on the beats of the bar', () => {
  it('ready rhythms fill the beats of one bar', () => {
    const s = newBeatSpec(g);
    expect(rhythmSteps(s, 'every')).toEqual([1, 1, 1, 1]);
    expect(rhythmSteps(s, 'strong')).toEqual([1, 0, 1, 0]);
    expect(rhythmSteps(s, 'back')).toEqual([0, 1, 0, 1]);
    expect(rhythmSteps(s, 'accent')).toEqual([STEP_FULL, STEP_SOFT, STEP_SOFT, STEP_SOFT]);
    // With half-beat squares the rhythm stays on the beats.
    expect(rhythmSteps({ ...s, div: 2 }, 'strong')).toEqual([1, 0, 0, 0, 1, 0, 0, 0]);
    // 3/4: "1 & 3" has no pair of strong beats, so only beat 1.
    expect(rhythmSteps({ ...s, beatsPerBar: 3 }, 'strong')).toEqual([1, 0, 0]);
  });

  it('a jump is fully up exactly on its beat and back down before the next beat', () => {
    const row = { ...newRow(newBeatSpec(g), { rhythm: 'strong' }), low: 20, high: 100 };
    expect(rowLevel(row, 0)).toBeCloseTo(1, 6);            // beat 1
    expect(rowLevel(row, 0.5)).toBeCloseTo(1, 6);          // beat 3
    expect(rowLevel(row, 0.25)).toBeCloseTo(0.2, 6);       // beat 2: resting at the low level
    expect(rowLevel(row, 0.24)).toBeCloseTo(0.2, 6);       // already down before beat 2
    expect(rowLevel(row, 0.49)).toBeGreaterThan(0.5);      // rising just before beat 3
    expect(rowLevel(row, 0.999)).toBeGreaterThan(0.9);     // and before the loop comes round to beat 1
    // A soft beat reaches half way between low and high.
    expect(rowLevel({ ...row, steps: [STEP_SOFT, 0, 0, 0] }, 0)).toBeCloseTo(0.6, 6);
  });

  it('hold stays up for the whole beat and joins neighbouring beats without a dip', () => {
    const row = { ...newRow(newBeatSpec(g)), move: 'hold', steps: [1, 1, 0, 0], low: 0, high: 80 };
    for (const u of [0, 0.1, 0.24, 0.26, 0.4]) expect(rowLevel(row, u)).toBeCloseTo(1, 6);
    expect(rowLevel(row, 0.5)).toBeCloseTo(0, 6);
    expect(rowLevel(row, 0.74)).toBeCloseTo(0, 6);
  });

  it('the loop envelope is a valid curve that follows the row', () => {
    const row = newRow(newBeatSpec(g), { rhythm: 'strong' });
    const env = loopEnvelope(row);
    expect(env[0].time).toBe(0); expect(env.at(-1).time).toBe(1);
    expect(env.every((p, i) => p.value >= 0 && p.value <= 1 && (i === 0 || p.time > env[i - 1].time))).toBe(true);
    expect(envelopeValue(env, 0.5)).toBeCloseTo(1, 2);
    expect(envelopeValue(env, 0.25)).toBeCloseTo(0.25, 2);
  });

  it('adds one editable pattern: water and lights on the bars, cut into short pieces', () => {
    const s = newBeatSpec(g);
    const spec = { ...s, rows: [newRow(s, { kind: 'water', groupId: 'jets', rhythm: 'strong' }), { ...newRow(s, { kind: 'lights', groupId: 'lamps', rhythm: 'every' }), color: '#ff0000' }] };
    expect(loopSeconds(spec)).toBe(2);
    // 16 bars = 32 s: two 16-second pieces per row, so hits stay sharp.
    expect(loopPieces(spec, 16)).toEqual([{ offset: 0, loops: 8 }, { offset: 16, loops: 8 }]);
    const made = buildBeatUnit(studio0(), { spec, groups, start: barStart(3, g), loops: 16 });
    expect(made.recipes).toHaveLength(4);
    expect(made.recipes.map(r => [r.groupId, r.start, r.duration, r.cycles])).toEqual([['jets', 4.5, 16, 8], ['jets', 20.5, 16, 8], ['lamps', 4.5, 16, 8], ['lamps', 20.5, 16, 8]]);
    expect(made.recipes[2].color).toBe('#ff0000');
    const { clips, issues } = compileStudio(made.studio, items);
    expect(issues).toEqual([]);
    expect(clips).toHaveLength(4 * N);
    expect(clipEstimate(spec, 16, id => (id ? N : 0))).toBe(4 * N);
    // The jets are at their top level on beat 1 of every bar and low on beat 2.
    const clip = clips.find(c => c.fixtureId === 'jet-0');
    const at = t => { const k = clip.keys; for (let i = 0; i < k.length; i += 2) if (Math.abs(k[i] - t) < 1e-6) return k[i + 1]; return null; };
    expect(at(0)).toBe(100); expect(at(2)).toBe(100); expect(at(1)).toBe(100);   // beats 1, 1 (next bar) and 3
    expect(at(0.52)).toBe(25); expect(at(1.52)).toBe(25);                        // beats 2 and 4
    // One block on the timeline, named as a beat pattern.
    const blocks = showBlocks(made.studio);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ type: 'builder', kindLabel: 'Beat pattern', start: 4.5, duration: 32 });
  });

  it('a light row with several colours changes colour from flash to flash and never dips at a change', () => {
    const s = newBeatSpec(g);
    const row = { ...newRow(s, { kind: 'lights', groupId: 'lamps', rhythm: 'every' }), colors: ['#ff0000', '#00ff00', '#0000ff'], low: 20 };
    const spec = { ...s, rows: [row] };
    expect(rowColors(row)).toEqual(['#ff0000', '#00ff00', '#0000ff']);
    expect(rowColors({ ...row, colors: undefined, color: '#abcdef' })).toEqual(['#abcdef']);
    // 4 flashes a bar, 3 colours: the colours keep turning across the bars.
    expect([0, 1, 2, 3, 4, 5, 6].map(i => stepColorIndex(row, spec, i))).toEqual([0, 1, 2, 0, 1, 2, 0]);
    expect([0, 3, 4, 8].map(i => stepColorIndex({ ...row, colorStep: 'bar' }, spec, i))).toEqual([0, 0, 1, 2]);
    const made = buildBeatUnit(studio0(), { spec, groups, start: 0.5, loops: 16 });
    // Two 16-second pieces, three colours each; still one block that reopens.
    expect(made.recipes).toHaveLength(6);
    expect(showBlocks(made.studio)).toHaveLength(1);
    expect(beatUnit(made.studio, made.recipeIds[3]).spec.rows[0].colors).toEqual(row.colors);
    const { clips, issues } = compileStudio(made.studio, items);
    expect(issues).toEqual([]);
    expect(clips).toHaveLength(6 * N);
    expect(clipEstimate(spec, 16, () => N)).toBe(6 * N);
    const mine = clips.filter(c => c.fixtureId === 'lamp-0');
    const level = (c, t) => {
      const x = t - c.startTime, k = c.keys;
      if (x < 0 || x > c.duration) return 0;
      for (let i = 2; i < k.length; i += 2) if (x <= k[i] + 1e-9) return k[i - 1] + (k[i + 1] - k[i - 1]) * ((x - k[i - 2]) / (k[i] - k[i - 2] || 1));
      return k[k.length - 1];
    };
    const top = t => mine.map(c => ({ color: c.color, v: level(c, t) })).sort((a, b) => b.v - a.v)[0];
    const names = ['#ff0000', '#00ff00', '#0000ff'];
    // Every beat for 32 s (across the piece boundary at 16.5 s): full, in the next colour
    // (curves are sampled 25 times a second, so look one sample after the beat).
    for (let beat = 0; beat < 62; beat += 1) {
      const now = top(0.5 + beat * 0.5 + 0.04);
      expect(now.v).toBeCloseTo(100, 0);
      expect(now.color).toBe(names[beat % 3]);
    }
    // Between the flashes the light never falls under its low level (no black gap at a colour change).
    for (let t = 0.6; t < 32.4; t += 0.01) expect(top(t).v).toBeGreaterThanOrEqual(19.5);
  });

  it('roll runs the hit across the group within one beat', () => {
    const spec = spec1(rows => rows.map(r => ({ ...r, move: 'roll', steps: [1, 0, 0, 0], low: 0 })));
    const made = buildBeatUnit(studio0(), { spec, groups, start: 0.5, loops: 2 });
    expect(made.recipes[0].spread).toBe(0.25);
    const { clips } = compileStudio(made.studio, items);
    const peakAt = id => { const k = clips.find(c => c.fixtureId === id).keys; let best = 0; for (let i = 0; i < k.length; i += 2) if (k[i] > 0.3 && k[i] < 2.3 && k[i + 1] > k[best + 1]) best = i; return k[best]; };
    // The last jet peaks later than the first, but within the same beat (0.5 s).
    expect(peakAt('jet-11') - peakAt('jet-6')).toBeGreaterThan(0.15);
    expect(peakAt('jet-11') - peakAt('jet-6')).toBeLessThan(0.5);
  });

  it('reopens, updates in place, follows a drag and resizes in whole loops', () => {
    const first = buildBeatUnit(studio0(), { spec: spec1(), groups, start: 0.5, loops: 4, name: 'Chorus hits' });
    const unit = beatUnit(first.studio, first.recipeIds[0]);
    expect(unit).toMatchObject({ id: first.unitId, start: 0.5, loops: 4, name: 'Chorus hits' });
    expect(unit.spec.rows[0].steps).toEqual([1, 0, 1, 0]);
    // Update: same unit, same recipe count, new beats.
    const spec2 = { ...unit.spec, rows: unit.spec.rows.map(r => ({ ...r, steps: [1, 1, 1, 1] })) };
    const second = buildBeatUnit(first.studio, { spec: spec2, groups, start: unit.start, loops: unit.loops, unitId: unit.id, replaceIds: unit.recipeIds });
    expect(second.studio.recipes).toHaveLength(1);
    expect(beatUnit(second.studio, second.recipeIds[0]).spec.rows[0].steps).toEqual([1, 1, 1, 1]);
    // Dragged on the timeline: the pad reopens where the block is now.
    const block = showBlocks(second.studio)[0];
    const moved = moveBlock(second.studio, block, 10.5);
    expect(beatUnit(moved, moved.recipes[0].id).start).toBe(10.5);
    // Resized on the timeline: whole loops, pieces re-cut.
    const longer = resizeBlock(moved, showBlocks(moved)[0], 39);
    const again = beatUnit(longer, longer.recipes[0].id);
    expect(again.loops).toBe(20);
    expect(longer.recipes.map(r => [r.start, r.duration])).toEqual([[10.5, 16], [26.5, 16], [42.5, 8]]);
    expect(compileStudio(longer, items).issues).toEqual([]);
  });

  it('quick groups are copied into the show and a row with no beats is refused', () => {
    const quick = { id: 'quick:water', name: 'All water jets', quick: true, memberFixtureIds: groups[0].memberFixtureIds, orderMode: 'clockwise' };
    const made = buildBeatUnit({ ...readStudio({}) }, { spec: spec1(rows => rows.map(r => ({ ...r, groupId: 'quick:water' }))), groups: [quick], start: 0, loops: 1 });
    expect(made.studio.groups).toHaveLength(1);
    expect(made.recipes[0].groupId).toBe(made.studio.groups[0].id);
    expect(made.spec.rows[0].groupId).toBe(made.studio.groups[0].id);
    expect(() => buildBeatUnit(studio0(), { spec: spec1(rows => rows.map(r => ({ ...r, steps: [0, 0, 0, 0] }))), groups, start: 0, loops: 1 })).toThrow(/Tick at least one beat/);
  });

  it('changing bars or squares keeps what was drawn', () => {
    const spec = spec1(rows => rows.map(r => ({ ...r, steps: [1, 0, 0.5, 0] })));
    const two = reshapeSpec(spec, { bars: 2 });
    expect(two.rows[0].steps).toEqual([1, 0, 0.5, 0, 1, 0, 0.5, 0]);
    const halves = reshapeSpec(spec, { div: 2 });
    expect(halves.rows[0].steps).toEqual([1, 0, 0, 0, 0.5, 0, 0, 0]);
    expect(reshapeSpec(halves, { div: 1 }).rows[0].steps).toEqual([1, 0, 0.5, 0]);
  });

  it('warns when water hits drop to zero faster than valves can switch', () => {
    const spec = spec1();
    const fast = { ...spec.rows[0], steps: [1, 1, 1, 1], low: 0 };
    expect(rowNotes(fast, spec).map(n => n.code)).toEqual(['fast']);
    expect(rowNotes({ ...fast, low: 25 }, spec)).toEqual([]);
    expect(rowNotes({ ...fast, steps: [1, 0, 1, 0] }, spec)).toEqual([]);      // 1 s apart
    expect(rowNotes({ ...fast, kind: 'lights' }, spec)).toEqual([]);           // lights can
    expect(rowNotes({ ...fast, groupId: '' }, spec)[0].code).toBe('group');
  });

  it('counts the beats of the bar under the playhead', () => {
    expect(beatPosition(0.5, g)).toMatchObject({ bar: 1, beat: 0 });
    expect(beatPosition(1.25, g)).toMatchObject({ bar: 1, beat: 1 });
    expect(beatPosition(2.49, g)).toMatchObject({ bar: 1, beat: 3 });
    expect(beatPosition(2.5, g)).toMatchObject({ bar: 2, beat: 0 });
    expect(barAt(4.6, g)).toBe(3);
    expect(barStart(3, g)).toBe(4.5);
  });
});
