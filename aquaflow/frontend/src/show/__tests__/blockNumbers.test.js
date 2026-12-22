// The numbers the inline inspector edits on builder, curve and beat blocks:
// updateBuilderUnit / builderUnitInfo, the fade (ease) of updateRecipeBlock, and the beat rows.
import { describe, expect, it } from 'vitest';
import { compileStudio, inventory, newRecipe, readStudio } from '../showModel';
import { PATTERN_PRESETS, PRESET_CONTROLS, builderGroups, builderStateFromUnit, buildPatternUnit, defaultOptions, patternUnit, quickGroups } from '../patterns/patternPresets';
import { blockEase, builderUnitInfo, moveBlock, resizeBlock, showBlocks, updateBuilderUnit, updateRecipeBlock } from '../showBlocks';
import { beatUnit, buildBeatUnit, newBeatSpec, newRow, pieceEase, setBeatEase, updateBeatRow } from '../../music/beatPattern';

const ring = (prefix, n, radius, extra) => Array.from({ length: n }, (_, i) => ({
  id: `${prefix}-${i + 1}`, label: `${prefix} ${i + 1}`,
  x: 10 + radius * Math.cos((2 * Math.PI * i) / n), y: 10 + radius * Math.sin((2 * Math.PI * i) / n), ...extra,
}));
const items = inventory([
  ...ring('jet', 12, 4, { type: 'nozzle_straight_dn25', engineering: { jetHeightM: 2.5 } }),
  ...ring('lamp', 6, 3, { type: 'light_uw_rgb_18w', engineering: {} }),
], []);
const [water, lights] = quickGroups(items);
const hand = { ...newRecipe('none', 0), id: 'hand', name: 'Hand made' };
const tail = { ...hand, id: 'tail' };

/** A studio with one builder unit between two hand-made recipes. */
function made(preset, options = {}, { lit = true, tag = {} } = {}) {
  const base = { ...readStudio({}), recipes: [hand, tail] };
  const unit = buildPatternUnit(base, { preset, options: { ...defaultOptions(preset, { start: 4, duration: 24 }), ...options }, group: water, items,
    lights: lit ? { group: lights, level: 30, color: '#4f8cff' } : null, tag });
  // Put the unit between the two hand-made recipes, to see that it keeps its place.
  const own = new Set(unit.recipeIds);
  const studio = { ...unit.studio, recipes: [hand, ...unit.studio.recipes.filter(r => own.has(r.id)), tail] };
  return { studio, unit, block: () => showBlocks(studio).find(b => b.type === 'builder') };
}
const blockOf = studio => showBlocks(studio).find(b => b.type === 'builder');
const clipsOf = studio => compileStudio(studio, items).clips.map(c => [c.fixtureId, c.type, c.startTime, c.duration, c.value, c.keys || null]);
const shape = r => [r.id, r.groupId, r.effect, r.start, r.duration, r.cycles, r.spread, r.intensity, r.order, r.seed, r.envelope, r.color, r.name, r.pattern?.role, r.pattern?.id];

describe('Pattern builder blocks: numbers in the inline inspector', () => {
  it('reads every preset back and a rebuild with no change is the same pattern', () => {
    for (const { id } of PATTERN_PRESETS) {
      const { studio } = made(id);
      const info = builderUnitInfo(studio, blockOf(studio), items);
      expect(info, id).toMatchObject({ preset: id, exact: true, options: { start: 4, duration: 24 } });
      expect(info.lights).toMatchObject({ enabled: true, level: 30, color: '#4f8cff' });
      const same = updateBuilderUnit(studio, blockOf(studio), {}, items);
      expect(same.recipes.map(shape), id).toEqual(studio.recipes.map(shape));
      expect(same.groups.map(g => g.id), id).toEqual(studio.groups.map(g => g.id));
      expect(clipsOf(same), id).toEqual(clipsOf(studio));
    }
  });

  it('every number changes the compiled show and keeps the block where it is', () => {
    const changes = { wave: { lapSeconds: 4, minLevel: 10, maxLevel: 60, crests: 3, smoothness: 'sharp', order: 'counter-clockwise' },
      chase: { lapSeconds: 3, minLevel: 40, maxLevel: 70, crests: 2, order: 'left-to-right' },
      ripple: { lapSeconds: 12, minLevel: 5, maxLevel: 80, crests: 2, smoothness: 'medium' },
      breathing: { lapSeconds: 4, minLevel: 60, maxLevel: 50, smoothness: 'sharp', fade: 'out' },
      mirror: { lapSeconds: 4, minLevel: 0, maxLevel: 75, crests: 2, smoothness: 'medium', order: 'outward', axis: 'front-back' },
      sparkle: { lapSeconds: 4, maxLevel: 55, seed: 9 },
      pulse: { lapSeconds: 6, minLevel: 60, maxLevel: 80 } };
    for (const [preset, numbers] of Object.entries(changes)) {
      const { studio } = made(preset);
      const before = blockOf(studio), index = studio.recipes.findIndex(r => r.pattern);
      for (const [key, value] of Object.entries(numbers)) {
        const next = updateBuilderUnit(studio, before, { [key]: value }, items);
        const after = blockOf(next);
        expect(clipsOf(next), `${preset}: ${key}`).not.toEqual(clipsOf(studio));
        expect(after, `${preset}: ${key}`).toMatchObject({ id: before.id, start: 4, duration: 24, recipeIds: before.recipeIds });
        expect(next.recipes.findIndex(r => r.pattern)).toBe(index);
        expect(next.recipes.at(-1).id).toBe('tail');
        expect(compileStudio(next, items).issues).toEqual(compileStudio(studio, items).issues);
        // What the inspector shows next is the value that was set (speed: the nearest whole number of laps).
        const info = builderUnitInfo(next, after, items);
        expect(info.exact).toBe(true);
        if (key === 'lapSeconds') expect(info.options.lapSeconds).toBeCloseTo(24 / Math.round(24 / value), 3);
        else if (key === 'fade') expect(info.options.fade).toBe(value);
        else if (key !== 'minLevel' || numbers.maxLevel === undefined) expect(info.options[key]).toBe(value);
      }
    }
  });

  it('keeps lowest under highest, and changes the matching lights', () => {
    const { studio } = made('wave', { minLevel: 50, maxLevel: 90 });
    const low = updateBuilderUnit(studio, blockOf(studio), { maxLevel: 30 }, items);
    expect(builderUnitInfo(low, blockOf(low), items).options).toMatchObject({ minLevel: 30, maxLevel: 30 });
    const high = updateBuilderUnit(studio, blockOf(studio), { minLevel: 95 }, items);
    expect(builderUnitInfo(high, blockOf(high), items).options).toMatchObject({ minLevel: 90, maxLevel: 90 });
    const lit = updateBuilderUnit(studio, blockOf(studio), { lights: { level: 70, color: '#ff0000' } }, items);
    const lamp = lit.recipes.find(r => r.pattern?.role === 'lights');
    expect(lamp).toMatchObject({ intensity: 70, color: '#ff0000' });
    expect(lit.recipes.find(r => r.pattern?.role === 'water').intensity).toBe(90);
    expect(clipsOf(lit)).not.toEqual(clipsOf(studio));
  });

  it('a block moved and stretched on the timeline keeps its place and its laps', () => {
    let { studio } = made('wave', { lapSeconds: 8 }); // 3 laps in 24 s
    studio = moveBlock(studio, blockOf(studio), 40);
    studio = resizeBlock(studio, blockOf(studio), 36);
    const info = builderUnitInfo(studio, blockOf(studio), items);
    expect(info).toMatchObject({ exact: true, laps: 3, options: { start: 40, duration: 36, lapSeconds: 12 } });
    const next = updateBuilderUnit(studio, blockOf(studio), { maxLevel: 50 }, items);
    expect(blockOf(next)).toMatchObject({ start: 40, duration: 36 });
    expect(next.recipes.filter(r => r.pattern).every(r => r.start === 40 && r.duration === 36 && r.cycles === 3)).toBe(true);
    // The builder reopens the block where it stands now too.
    expect(builderStateFromUnit(patternUnit(studio, blockOf(studio).recipeIds[0]), builderGroups(studio, items)).options).toMatchObject({ start: 40, duration: 36 });
  });

  it('keeps what the builder did not make: names, mute, fades, tags and hardware following', () => {
    const { studio: plain } = made('chase', {}, { tag: { music: 'fill-1', section: 'chorus' } });
    const studio = { ...plain, recipes: plain.recipes.map(r => (!r.pattern ? r : { ...r, name: r.pattern.role === 'lights' ? 'My chase · lights' : 'My chase',
      muted: r.pattern.role === 'lights', ...(r.pattern.role === 'water' ? { hardware: 'hits', hardwareCap: 80, jump: true } : {}), ease: { in: 1, out: 2, floor: 0.3 } })) };
    expect(builderUnitInfo(studio, blockOf(studio), items).exact).toBe(true);
    const next = updateBuilderUnit(studio, blockOf(studio), { crests: 2 }, items);
    const waterRecipe = next.recipes.find(r => r.pattern?.role === 'water'), lamp = next.recipes.find(r => r.pattern?.role === 'lights');
    expect(waterRecipe).toMatchObject({ name: 'My chase', muted: false, hardware: 'hits', hardwareCap: 80, jump: true, ease: { in: 1, out: 2, floor: 0.3 } });
    expect(waterRecipe.pattern).toMatchObject({ music: 'fill-1', section: 'chorus', preset: 'chase', options: { crests: 2 } });
    expect(lamp).toMatchObject({ name: 'My chase · lights', muted: true, ease: { in: 1, out: 2, floor: 0.3 } });
    expect(lamp.hardware).toBeUndefined();
  });

  it('says when a pattern was changed by hand, and leaves other blocks alone', () => {
    const { studio } = made('wave');
    const edited = { ...studio, recipes: studio.recipes.map(r => (r.pattern?.role === 'water' ? { ...r, envelope: [{ time: 0, value: 0 }, { time: 0.5, value: 1 }, { time: 1, value: 0 }] } : r)) };
    expect(builderUnitInfo(edited, blockOf(edited), items).exact).toBe(false);
    // Not a builder block: nothing to read, nothing changed.
    const curve = { ...readStudio({}), groups: [{ id: 'g', name: 'G', memberFixtureIds: ['jet-1'] }], recipes: [{ ...newRecipe('g', 0), effect: 'curve' }] };
    const block = showBlocks(curve)[0];
    expect(block.type).toBe('recipe');
    expect(builderUnitInfo(curve, block, items)).toBeNull();
    expect(updateBuilderUnit(curve, block, { maxLevel: 10 }, items)).toBe(curve);
    // A mirror whose whole group is gone cannot be rebuilt from one of its halves.
    const mirror = made('mirror').studio, halves = mirror.recipes.filter(r => r.pattern).map(r => r.groupId);
    const lost = builderUnitInfo(mirror, blockOf(mirror), items, mirror.groups.filter(g => halves.includes(g.id)));
    expect(lost).toBeNull();
  });

  it('only shows the numbers a preset uses (the same list as the builder)', () => {
    expect(PRESET_CONTROLS.sparkle).toMatchObject({ minLevel: false, crests: false });
    expect(PRESET_CONTROLS.wave).toMatchObject({ direction: true, crests: true, smoothness: true, minLevel: true });
  });
});

describe('fade in and out (ease) of curve, builder and beat blocks', () => {
  const keysOf = (studio, id) => compileStudio(studio, items).clips.find(c => c.studioRecipeId === id && c.keys).keys;

  it('a hand-made curve fades at its ends; 0 s leaves it as it was', () => {
    const recipe = { ...newRecipe('g', 2), id: 'curve', effect: 'curve', duration: 10, cycles: 2, intensity: 80, spread: 0, envelope: [{ time: 0, value: 1 }, { time: 1, value: 1 }] };
    const studio = { ...readStudio({}), groups: [{ id: 'g', name: 'G', memberFixtureIds: ['jet-1', 'jet-2'], orderMode: 'engineering' }], recipes: [recipe] };
    const block = showBlocks(studio)[0];
    expect(blockEase(studio, block)).toEqual({ in: 0, out: 0, floor: 0.45, longest: 10 });
    const none = updateRecipeBlock(studio, block, { ease: { in: 0, out: 0 } });
    expect(none.recipes[0].ease).toBeUndefined();
    expect(keysOf(none, 'curve')).toEqual(keysOf(studio, 'curve'));

    const faded = updateRecipeBlock(studio, block, { ease: { in: 2 } });
    expect(faded.recipes[0].ease).toEqual({ in: 2, out: 0 });
    const keys = keysOf(faded, 'curve');
    expect(keys[1]).toBeCloseTo(80 * 0.45, 1);            // starts at the default floor (45 % of the level)
    expect(keys.at(-1)).toBe(80);                         // no fade out
    expect(blockEase(faded, showBlocks(faded)[0])).toMatchObject({ in: 2, out: 0, floor: 0.45 });

    const both = updateRecipeBlock(faded, showBlocks(faded)[0], { ease: { out: 3, floor: 0 } });
    expect(both.recipes[0].ease).toEqual({ in: 2, out: 3, floor: 0 });
    expect(keysOf(both, 'curve')[1]).toBe(0);
    expect(keysOf(both, 'curve').at(-1)).toBe(0);
    // A fade is never longer than the block, and other values of the patch still land.
    const long = updateRecipeBlock(studio, block, { ease: { in: 99 }, intensity: 50 });
    expect(long.recipes[0]).toMatchObject({ intensity: 50, ease: { in: 10, out: 0 } });
    // Back to no fade: the recipe is as it was.
    const off = updateRecipeBlock(faded, showBlocks(faded)[0], { ease: { in: 0 } });
    expect(off.recipes[0].ease).toBeUndefined();
  });

  it('blocks without a keyed curve have nothing to fade', () => {
    const studio = { ...readStudio({}), groups: [{ id: 'g', name: 'G', memberFixtureIds: ['jet-1'] }], recipes: [{ ...newRecipe('g', 0), effect: 'static' }] };
    expect(blockEase(studio, showBlocks(studio)[0])).toBeNull();
    expect(updateRecipeBlock(studio, showBlocks(studio)[0], { ease: { in: 2 } }).recipes[0].ease).toBeUndefined();
  });

  it('a builder block keeps its fade when a number changes and when the builder rebuilds it', () => {
    const { studio } = made('wave');
    const faded = updateRecipeBlock(studio, blockOf(studio), { ease: { in: 3, out: 1.5, floor: 0.2 } });
    const unit = faded.recipes.filter(r => r.pattern);
    expect(unit.every(r => r.ease.in === 3 && r.ease.out === 1.5 && r.pattern.options.ease.floor === 0.2)).toBe(true);
    expect(clipsOf(faded)).not.toEqual(clipsOf(studio));
    expect(builderUnitInfo(faded, blockOf(faded), items).exact).toBe(true);
    // Inline number change.
    const inline = updateBuilderUnit(faded, blockOf(faded), { crests: 2 }, items);
    expect(inline.recipes.filter(r => r.pattern).every(r => r.ease.in === 3 && r.ease.out === 1.5)).toBe(true);
    // The builder's own Update (patternUnit → builderStateFromUnit → buildPatternUnit).
    const u = patternUnit(faded, unit[0].id), state = builderStateFromUnit(u, builderGroups(faded, items));
    const rebuilt = buildPatternUnit(faded, { preset: state.preset, options: { ...state.options, maxLevel: 70 }, group: faded.groups.find(g => g.id === state.groupId), items,
      lights: { group: faded.groups.find(g => g.id === state.lights.groupId), color: state.lights.color, level: state.lights.level }, unitId: u.id, replaceIds: u.recipeIds });
    expect(rebuilt.recipes.every(r => r.ease.in === 3 && r.ease.out === 1.5 && r.ease.floor === 0.2)).toBe(true);
  });

  const g = { bpm: 120, beatSec: 0.5, barSec: 2, beatsPerBar: 4, barOrigin: 0 };
  const beatStudio = (loops = 20) => { // 20 loops of 2 s = 40 s: three pieces (16 + 16 + 8 s)
    const s = newBeatSpec(g);
    const spec = { ...s, rows: [{ ...newRow(s, { kind: 'water', groupId: water.id, rhythm: 'every' }), low: 20, high: 100 }, newRow(s, { kind: 'lights', groupId: lights.id, rhythm: 'strong' })] };
    return buildBeatUnit(readStudio({}), { spec, groups: [water, lights], start: 4, loops, name: 'Beats' });
  };

  it('a beat block fades in on its first piece and out on its last, and keeps the fade', () => {
    const built = beatStudio();
    const block = showBlocks(built.studio)[0];
    expect(block).toMatchObject({ kindLabel: 'Beat pattern', start: 4, duration: 40 });
    expect(blockEase(built.studio, block)).toMatchObject({ in: 0, out: 0, longest: 40 });
    const faded = updateRecipeBlock(built.studio, block, { ease: { in: 2, out: 4, floor: 0.1 } });
    expect(faded.recipes.map(r => r.id)).toEqual(built.studio.recipes.map(r => r.id)); // the recipes stay
    const waterPieces = faded.recipes.filter(r => r.pattern.role === 'water');
    expect(waterPieces.map(r => r.ease)).toEqual([{ in: 2, out: 0, floor: 0.1 }, undefined, { in: 0, out: 4, floor: 0.1 }]);
    expect(clipsOf(faded)).not.toEqual(clipsOf(built.studio));
    expect(compileStudio(faded, items).issues).toEqual([]);
    expect(beatUnit(faded, faded.recipes[0].id).spec.ease).toEqual({ in: 2, out: 4, floor: 0.1 });
    expect(blockEase(faded, showBlocks(faded)[0])).toMatchObject({ in: 2, out: 4, floor: 0.1 });
    // A change of length rebuilds the pieces: the fade moves to the new end.
    const longer = resizeBlock(faded, showBlocks(faded)[0], 50);
    const pieces = longer.recipes.filter(r => r.pattern.role === 'water');
    expect(pieces[0].ease).toEqual({ in: 2, out: 0, floor: 0.1 });
    expect(pieces.at(-1).ease).toEqual({ in: 0, out: 4, floor: 0.1 });
    expect(pieces.map(r => r.duration)).toEqual([16, 16, 16, 2]);
    expect(pieces[2].ease).toEqual({ in: 0, out: 4, floor: 0.1, trail: 2 }); // the last piece is 2 s: the fade starts in the one before
    expect(pieces[1].ease).toBeUndefined();
    // No fade: exactly the recipes without it.
    const off = setBeatEase(faded, faded.recipes[0].id, { in: 0, out: 0, floor: null });
    expect(off.recipes.every(r => r.ease === undefined)).toBe(true);
    expect(clipsOf(setBeatEase(built.studio, built.recipeIds[0], { in: 0, out: 0 }))).toEqual(clipsOf(built.studio));
  });

  it('a long fade runs over the pieces of a beat block as one fade', () => {
    const built = beatStudio(); // 40 s: 16 + 16 + 8 s
    const faded = setBeatEase(built.studio, built.recipeIds[0], { out: 12, floor: 0 });
    const pieces = faded.recipes.filter(r => r.pattern.role === 'water');
    expect(pieces.map(r => r.ease)).toEqual([undefined, { in: 0, out: 12, floor: 0, trail: 8 }, { in: 0, out: 12, floor: 0 }]);
    expect(pieceEase({ in: 20, out: 0 }, 16, 16, 40)).toEqual({ in: 20, out: 0, lead: 16 });
    expect(pieceEase({ in: 99, out: 0 }, 0, 16, 40)).toEqual({ in: 40, out: 0 }); // never longer than the block
    // The level is the same on both sides of the cut: 8 s of the 12 s fade are left there.
    const level = (studio, recipe, last) => { const keys = compileStudio(studio, items).clips.find(c => c.studioRecipeId === recipe.id && c.keys).keys; return last ? keys.at(-1) : keys[1]; };
    const plain = built.studio.recipes.filter(r => r.pattern.role === 'water');
    const gain = (8 / 12) ** 2 * (3 - 2 * (8 / 12));
    expect(level(faded, pieces[1], true) / level(built.studio, plain[1], true)).toBeCloseTo(gain, 2);
    expect(level(faded, pieces[2], false) / level(built.studio, plain[2], false)).toBeCloseTo(gain, 2);
    expect(level(faded, pieces[2], true)).toBe(0);
    expect(level(faded, pieces[0], false)).toBe(level(built.studio, plain[0], false));
  });

  it('a beat row changes how low and how high it goes', () => {
    const built = beatStudio(4);
    const row = built.spec.rows[0];
    const next = updateBeatRow(built.studio, built.recipeIds[0], row.id, { high: 60 });
    expect(showBlocks(next)[0]).toMatchObject({ id: showBlocks(built.studio)[0].id, start: 4, duration: 8 });
    expect(next.recipes.find(r => r.pattern.role === 'water').intensity).toBe(60);
    expect(beatUnit(next, next.recipes[0].id).spec.rows[0]).toMatchObject({ low: 20, high: 60 });
    expect(clipsOf(next)).not.toEqual(clipsOf(built.studio));
    const low = updateBeatRow(next, next.recipes[0].id, row.id, { low: 90 });
    expect(beatUnit(low, low.recipes[0].id).spec.rows[0]).toMatchObject({ low: 60, high: 60 }); // lowest stays under highest
    expect(updateBeatRow(built.studio, built.recipeIds[0], 'no-such-row', { high: 10 })).toBe(built.studio);
  });
});
