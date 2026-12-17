import { describe, expect, it } from 'vitest';
import { compileStudio, readStudio } from '../showModel';
import { jumpKeys, jumpTimes } from '../patterns/jumps';
import { lookGroups, lookList, lookRecipes } from '../patterns/looks';
import { JUMP_LOOKS } from '../patterns/readyLooks';
import { buildPatternUnit, defaultOptions } from '../patterns/patternPresets';
import { updateFieldUnit, showBlocks } from '../showBlocks';

const jet = (id, x, type, engineering = {}) => ({ id, name: id, type, x, y: 0, z: 0, engineering, tracks: [{ id: `${id}:p`, type: 'pump_speed' }] });
const lamp = (id, x) => ({ id, name: id, type: 'light_spot', x, y: 0, z: 0, engineering: {}, tracks: [{ id: `${id}:l`, type: 'lighting_master' }] });
const jumpers = [0, 1, 2, 3].map(i => jet(`J${i}`, i, 'nozzle_jumping_jet'));
const straight = [0, 1].map(i => jet(`S${i}`, i + 5, 'nozzle_geyser'));
const lamps = [0, 1, 2, 3].map(i => lamp(`L${i}`, i));
const items = [...jumpers, ...straight, ...lamps];
const G = { id: 'g', name: 'Jumpers', memberFixtureIds: jumpers.map(j => j.id), orderMode: 'left-to-right' };
const M = { ...G, id: 'm', name: 'Mixed', memberFixtureIds: [...jumpers, ...straight].map(j => j.id) };
const LG = { ...G, id: 'l', name: 'Lamps', memberFixtureIds: lamps.map(j => j.id) };
const studioOf = (recipes, groups = [G, M, LG]) => readStudio({ studio: { groups, recipes, legacyClips: [], markers: [] } });
const target = id => lookGroups(studioOf([]), items).jets.find(g => g.id === id);
const lights = lookGroups(studioOf([]), items).lamps.find(g => g.id === 'l');
const look = id => lookList(studioOf([])).find(l => l.id === id);
const place = (id, t, extra = {}, its = items) => compileStudio(studioOf(lookRecipes(look(id), { target: target(t), duration: 12, ...extra }).recipes), its);
const of = (clips, id) => clips.filter(c => c.fixtureId === id);
const clean = keys => { for (let k = 2; k < keys.length; k += 2) if (keys[k + 1] !== keys[k - 1]) expect(keys[k] - keys[k - 2]).toBeLessThanOrEqual(0.021); };

describe('jump curves', () => {
  it('a wave becomes full power or nothing, for the chosen share of the time', () => {
    const wave = Array.from({ length: 201 }, (_, i) => [i / 10, 50 - 50 * Math.cos(i / 10 * Math.PI)]).flat();
    for (const share of [20, 40, 70]) {
      const times = jumpTimes(wave, 20, share);
      expect(times).toHaveLength(10);
      expect(times.reduce((s, [a, b]) => s + b - a, 0) / 20).toBeCloseTo(share / 100, 1);
      clean(jumpKeys(times, 20, 100));
    }
  });
  it('a steady level stays on and zero stays off', () => {
    expect(jumpTimes([0, 80, 9, 80], 9, 40)).toEqual([[0, 9]]);
    expect(jumpTimes([0, 0, 9, 0], 9, 40)).toEqual([]);
  });
});

describe('patterns on jumping jets', () => {
  it('every ready look cuts the water of every jumping jet', () => {
    for (const l of lookList(studioOf([])).filter(x => !x.mine && !x.motion && !x.lamps)) {
      const { clips, issues } = place(l.id, 'g');
      expect(issues, l.id).toEqual([]);
      for (const j of jumpers) for (const c of of(clips, j.id)) {
        expect(new Set(c.keys.filter((_, k) => k % 2 && c.keys[k] !== 0 && c.keys[k] !== c.value)).size, l.id).toBe(0);
        clean(c.keys);
      }
    }
  });
  it('each jump look makes every jet leap more than once in 12 s', () => {
    for (const l of JUMP_LOOKS) {
      const { clips } = place(l.id, 'g');
      for (const j of jumpers) {
        const [c] = of(clips, j.id), v = c.keys.filter((_, k) => k % 2);
        expect(v.filter((x, k) => x > 0 && !(v[k - 1] > 0)).length, `${l.id} ${j.id}`).toBeGreaterThan(1);
        expect(c.value, l.id).toBe(100);
      }
    }
  });
  it('straight jets in the same group keep their smooth wave', () => {
    const { clips } = place('from-middle', 'm');
    expect(new Set(of(clips, 'S0')[0].keys.filter((_, k) => k % 2)).size).toBeGreaterThan(4);
    expect(new Set(of(clips, 'J0')[0].keys.filter((_, k) => k % 2)).size).toBeLessThanOrEqual(2);
  });
  it('the lamps stay on so the water in the air is lit', () => {
    const { clips } = place('jump-run', 'g', { lights, light: { color: '#ff0000', colorMode: 'solid' } });
    const level = of(clips, 'L0').find(c => c.type === 'lighting_master');
    expect(new Set(level.keys.filter((_, k) => k % 2)).size).toBe(1);
  });
  it('jump can be switched on and off on a placed pattern', () => {
    const { recipes } = lookRecipes(look('from-middle'), { target: target('g'), duration: 12 });
    let studio = studioOf(recipes);
    const off = updateFieldUnit(studio, showBlocks(studio, items)[0], { field: { jump: false } });
    expect(new Set(of(compileStudio(off, items).clips, 'J0')[0].keys.filter((_, k) => k % 2)).size).toBeGreaterThan(4);
    const on = updateFieldUnit(off, showBlocks(off, items)[0], { field: { jump: true } });
    clean(of(compileStudio(on, items).clips, 'J0')[0].keys);
  });
  it('an on/off valve of one jet opens and closes with its water', () => {
    const its = [...items.map(i => (i.id === 'J0' ? { ...i, engineering: { solenoidValveId: 'V' } } : i)),
      { id: 'V', name: 'V', type: 'solenoid_valve', x: 0, y: 0, engineering: {}, tracks: [{ id: 'V:o', type: 'solenoid_open' }] }];
    const { clips } = place('jump-together', 'g', {}, its);
    expect(of(clips, 'V').length).toBeGreaterThan(2);
    expect(new Set(of(clips, 'V').map(c => c.id)).size).toBe(of(clips, 'V').length);
  });
  it('builder patterns jump when asked', () => {
    const build = jump => buildPatternUnit(studioOf([]), { preset: 'wave', options: defaultOptions('wave', { start: 0, duration: 12 }), group: G, items, jump });
    expect(build(false).recipes.some(r => r.jump)).toBe(false);
    const made = build(true);
    expect(made.recipes.some(r => r.jump)).toBe(true);
    const { clips } = compileStudio(made.studio, items);
    expect(of(clips, 'J0').length).toBeGreaterThan(0);
    for (const c of of(clips, 'J0')) if (c.keys) clean(c.keys);
  });
});
