// The numbers the inline inspector edits on wave patterns: start point in the cycle (offset) on
// every kind, the finale's build-up speed, the shuffle of the random path, and which numbers a
// custom pattern really reads.
import { describe, expect, it } from 'vitest';
import {
  CUSTOM_KIND, FIELD_CONTROLS, FIELD_KINDS, PATHS, SHAPES, customControls, defaultField, fieldGeometry, fieldLevel, fieldWave, memberGeometry, pathPhase,
} from '../wavePatterns';
import { cleanField } from '../customPatterns';
import { cleanLayers } from '../layers';
import { compileStudio, inventory, readStudio } from '../../showModel';
import { fieldUnitRecipes, showBlocks, updateFieldUnit } from '../../showBlocks';

const N = 12;
const ring = Array.from({ length: N }, (_, i) => ({ id: `j${i}`, x: 5 * Math.cos((2 * Math.PI * i) / N), y: 3 * Math.sin((2 * Math.PI * i) / N) }));
const geo = memberGeometry(ring, { origin: 'tip' });
const TIMES = [0, 0.37, 1.1, 2.6, 4.05, 7.3];
const wave = (f, t0 = 0) => geo.flatMap(g => TIMES.map(t => fieldWave(f, g, t + t0)));
const levels = (f, members = ring) => { const g = fieldGeometry(members, f); return g.flatMap(m => TIMES.map(t => fieldLevel({ ...f, ease: 0 }, m, t, 20))); };
const differs = (a, b) => a.some((v, i) => Math.abs(v - b[i]) > 1e-9);

describe('start point in the cycle (offset)', () => {
  it('leaves every ready-made kind exactly as it was while it is not set, or 0', () => {
    for (const kind of FIELD_KINDS) {
      const f = defaultField(kind.id);
      expect(f.offset, kind.id).toBeUndefined();
      expect(wave({ ...f, offset: 0 }), kind.id).toEqual(wave(f));
    }
  });
  it('starts every ready-made kind as if it had already run that long', () => {
    for (const kind of FIELD_KINDS) {
      const f = defaultField(kind.id), shifted = wave({ ...f, offset: 0.9 });
      expect(differs(shifted, wave(f)), kind.id).toBe(true);
      // The finale keeps its build-up on the block's own clock (as a custom pattern does).
      if (kind.id !== 'finale') shifted.forEach((v, i) => expect(v, kind.id).toBeCloseTo(wave(f, 0.9)[i], 9));
    }
  });
  it('moves the finale exactly like the custom pattern it is made of', () => {
    const finale = { ...defaultField('finale'), offset: 1.3 };
    const custom = cleanField({ shape: 'sine', path: 'around', crests: finale.crests, period: finale.period, grow: true, accel: finale.accel, offset: 1.3 });
    wave(finale).forEach((v, i) => expect(v).toBeCloseTo(wave(custom)[i], 9));
  });
  it('is part of the compiled show: the keys change with it and stay the same at 0', () => {
    const jets = ring.map(m => ({ ...m, label: m.id, type: 'nozzle_straight_dn25', z: 0, engineering: { jetHeightM: 2 } }));
    const items = inventory(jets);
    const made = fieldUnitRecipes({ kind: 'stadium', start: 0, duration: 10, waterGroupId: 'g' });
    const studio = readStudio({ studio: { groups: [{ id: 'g', name: 'G', memberFixtureIds: jets.map(j => j.id), orderMode: 'clockwise' }], recipes: made.recipes } });
    const keys = s => compileStudio(s, items).clips.map(c => c.keys);
    const block = showBlocks(studio)[0];
    expect(keys(updateFieldUnit(studio, block, { field: { offset: 0 } }))).toEqual(keys(studio));
    expect(keys(updateFieldUnit(studio, block, { field: { offset: 2.5 } }))).not.toEqual(keys(studio));
  });
});

describe('build-up speed of the finale', () => {
  it('is one of the finale controls and changes the wave; 0 is a steady pace', () => {
    expect(FIELD_CONTROLS.finale).toContain('accel');
    const f = defaultField('finale');
    expect(differs(wave({ ...f, accel: 0.02 }), wave(f))).toBe(true);
    const { accel, ...steady } = f; // eslint-disable-line no-unused-vars
    expect(wave({ ...f, accel: 0 })).toEqual(wave(steady));
  });
});

describe('shuffle of the random path (seed)', () => {
  const random = cleanField({ shape: 'triangle', path: 'random', period: 2 });
  it('keeps the first deal without a seed and deals again with one', () => {
    expect(random.seed).toBeUndefined();
    const first = geo.map(g => pathPhase(random, g, 0));
    expect(geo.map(g => pathPhase({ ...random, seed: 0 }, g, 0))).toEqual(first);
    const second = geo.map(g => pathPhase({ ...random, seed: 4 }, g, 0));
    expect(second).not.toEqual(first);
    expect(second.every(v => v >= 0 && v < 1)).toBe(true);
    expect(geo.map(g => pathPhase({ ...random, seed: 5 }, g, 0))).not.toEqual(second);
  });
  it('survives a save as "my pattern" and a use as a layer', () => {
    expect(cleanField({ ...random, seed: 7 }).seed).toBe(7);
    expect(cleanField({ ...random, seed: 500 }).seed).toBe(99);
    expect(cleanLayers([{ field: { ...random, seed: 7 } }])[0].field.seed).toBe(7);
  });
});

describe('which numbers a custom pattern reads (customControls)', () => {
  const CHANGES = { crests: 3, width: 0.31, rise: 0.4, spread: 0.5, block: 2, drift: 5, seed: 5, direction: -1, inward: true, bothWays: true, accel: 0.01, origin: 'top' };
  const shapes = SHAPES.map(([id]) => id), paths = PATHS.map(([id]) => id);

  it('hides a number only when changing it changes nothing', () => {
    for (const shape of shapes) for (const path of paths) for (const motion of ['repeat', 'there-and-back']) for (const grow of [false, true]) {
      const f = { ...cleanField({ shape, path, motion, grow, accel: grow ? 0.004 : 0, period: 3 }), ease: 0 };
      const shown = new Set(customControls(f));
      for (const [key, value] of Object.entries(CHANGES)) {
        if (shown.has(key)) continue;
        expect(differs(levels({ ...f, [key]: value }), levels(f)), `${shape} / ${path} / ${motion} / grow ${grow}: ${key}`).toBe(false);
      }
    }
  });
  it('shows the numbers each shape and path use', () => {
    const has = (field, key) => customControls(field).includes(key);
    for (const key of ['period', 'offset', 'group', 'opposite', 'grow', 'motion']) for (const path of paths) expect(has({ path }, key)).toBe(true);
    expect(paths.filter(path => has({ path }, 'crests'))).toEqual(['around', 'from-point']);
    expect(shapes.filter(shape => has({ shape }, 'width'))).toEqual(['bump', 'pulse', 'triangle']);
    expect(shapes.filter(shape => has({ shape }, 'rise'))).toEqual(['rise-fall']);
    expect(paths.filter(path => has({ path }, 'spread'))).toEqual(['together']);
    expect(paths.filter(path => has({ path }, 'block') && has({ path }, 'drift'))).toEqual(['alternate']);
    expect(paths.filter(path => has({ path }, 'direction'))).toEqual(['around']);
    expect(paths.filter(path => has({ path }, 'inward'))).toEqual(['from-point']);
    expect(paths.filter(path => has({ path }, 'seed'))).toEqual(['random']);
    expect(paths.filter(path => has({ path }, 'origin'))).toEqual(['together', 'from-point']);
    expect(has({ path: 'alternate', low: 20, high: 80, lowFar: 40, highFar: 80 }, 'origin')).toBe(true); // a slope runs from the starting point
    expect(has({ path: 'around' }, 'accel')).toBe(false);
    expect(has({ path: 'around', grow: true }, 'accel')).toBe(true);
  });
  it('every number it shows changes the wave on a matching pattern', () => {
    const cases = [
      [{ shape: 'sine', path: 'around' }, { period: 9, offset: 1, crests: 3, group: 3, opposite: true, direction: -1, bothWays: true, grow: true }],
      [{ shape: 'bump', path: 'from-point', crests: 1 }, { width: 0.3, crests: 2.5, inward: true, origin: 'top' }],
      [{ shape: 'rise-fall', path: 'together', spread: 0.3 }, { rise: 0.45, spread: 0.8, origin: 'top' }],
      [{ shape: 'pulse', path: 'alternate' }, { width: 0.2, block: 2, drift: 6 }],
      [{ shape: 'triangle', path: 'random' }, { width: 0.2, seed: 3 }],
      [{ shape: 'sine', path: 'around', grow: true, accel: 0.004 }, { accel: 0.02 }],
    ];
    for (const [base, changes] of cases) {
      const f = { ...cleanField({ period: 3, ...base }), ease: 0 };
      for (const [key, value] of Object.entries(changes)) {
        expect(customControls(f), `${base.shape} / ${base.path}`).toContain(key);
        expect(differs(levels({ ...f, [key]: value }), levels(f)), `${base.shape} / ${base.path}: ${key}`).toBe(true);
      }
    }
  });
  it('the starting values the inspector shows are the ones the wave falls back to', () => {
    const bare = { kind: 'custom', shape: 'bump', path: 'alternate', ease: 0 };
    expect(levels({ ...bare, ...CUSTOM_KIND.defaults, shape: 'bump', path: 'alternate', group: 1, offset: 0, seed: 0 })).toEqual(levels(bare));
  });
});
