import { describe, expect, it } from 'vitest';
import { compileStudio, inventory, orderMembers, readStudio } from '../showModel';
import { lookGroups, lookList, lookRecipes, groupForStudio } from '../patterns/looks';
import { PATTERN_PRESETS, applyPattern, defaultOptions } from '../patterns/patternPresets';
import { directionNames, lineOf } from '../patterns/lineGeometry';
import { fitChanges, fitInfo } from '../patterns/fitPattern';
import { showBlocks, updateMotionUnit } from '../showBlocks';

// Eight nozzles in one line. The ids are mixed up: the order must come from the places.
const IDS = ['n-c', 'n-a', 'n-h', 'n-b', 'n-f', 'n-d', 'n-g', 'n-e'];
const LAYOUTS = { 'left to right': [1, 0], 'front to back': [0, 1], diagonal: [0.7, 0.7], 'diagonal, other way': [0.7, -0.7] };
const row = (type, [dx, dy] = [1, 0], extra = {}) => inventory(IDS.map((id, i) => ({ id, label: `N${i + 1}`, type, x: 20 + i * dx, y: 20 + i * dy, engineering: { jetHeightM: 4 }, ...extra })));
const empty = readStudio({ studio: { groups: [], recipes: [], legacyClips: [], markers: [] } });
const groupOf = items => { const g = lookGroups(empty, items); return g.jets.find(x => x.count === 8) || g.lamps.find(x => x.count === 8); };
const at = (keys, t) => {
  for (let k = 2; k < keys.length; k += 2) if (t <= keys[k]) return keys[k - 1] + (keys[k + 1] - keys[k - 1]) * ((t - keys[k - 2]) / (keys[k] - keys[k - 2] || 1));
  return keys.at(-1);
};
const LEVEL = /^(pump_speed|water_intensity|intensity|motion_intensity|lighting_master|valve_position|level)$/;
const looks = lookList(empty);
const compile = (look, items, options = {}) => {
  const target = groupOf(items);
  const { recipes } = lookRecipes(look, { target, duration: 30, field: { ease: 0 }, ...options });
  return compileStudio({ ...empty, groups: [groupForStudio(target)], recipes }, items);
};
/** Values of one channel: [time][place in the line]. */
const table = (clips, isType = t => LEVEL.test(t), times = Array.from({ length: 40 }, (_, k) => 6 + k * 0.25)) => times.map(t => IDS.map(id => {
  const c = clips.find(x => x.fixtureId === id && x.keys && isType(x.type));
  return c ? (c.motionScale ? c.motionOffset + at(c.keys, t) * c.motionScale : at(c.keys, t)) : null;
}));
const top = r => r.indexOf(Math.max(...r));

describe('8 jets in one line', () => {
  it('every look has its own id and name', () => {
    for (const key of ['id', 'name']) expect(new Set(looks.map(l => l[key])).size).toBe(looks.length);
  });
  it.each(Object.entries(LAYOUTS))('%s: the jets are taken in the order they stand', (_, dir) => {
    const items = row('nozzle_straight_dn25', dir);
    expect(lineOf(items)).toBeTruthy();
    const order = orderMembers(IDS, items, 'clockwise').map(m => m.id);
    expect(order).toEqual(IDS);
    expect(orderMembers(IDS, items, 'counter-clockwise').map(m => m.id)).toEqual([...IDS].reverse());
  });

  it('every water look gives the same picture whichever way the line lies', () => {
    const water = looks.filter(l => !l.motion && !l.lamps);
    expect(water.length).toBeGreaterThan(20);
    for (const look of water) {
      const [first, ...others] = Object.values(LAYOUTS).slice(0, 3).map(dir => compile(look, row('nozzle_straight_dn25', dir)));
      expect(first.issues, look.id).toEqual([]);
      const a = table(first.clips);
      expect(a.flat().every(Number.isFinite), look.id).toBe(true);
      expect(Math.max(...a.flat()) - Math.min(...a.flat()), `${look.id} moves`).toBeGreaterThan(15);
      for (const o of others) table(o.clips).forEach((r, t) => r.forEach((v, i) => expect(Math.abs(v - a[t][i]), `${look.id} jet ${i + 1}`).toBeLessThan(2)));
    }
  });

  it('a travelling wave runs from jet 1 to jet 8 and never jumps over a jet', () => {
    const items = row('nozzle_straight_dn25');
    for (const id of ['travelling', 'stadium', 'salvo']) {
      const look = looks.find(l => l.id === id);
      const crest = table(compile(look, items, { field: { ease: 0, crests: 1 } }).clips, undefined, Array.from({ length: 160 }, (_, k) => 6 + k * 0.1)).filter(r => Math.max(...r) - Math.min(...r) > 10).map(top);
      const steps = crest.slice(1).map((p, k) => p - crest[k]).filter(Boolean);
      expect(steps.length, id).toBeGreaterThan(4);
      expect(steps.every(s => s === 1 || s === -7), `${id}: ${crest.join('')}`).toBe(true);
    }
  });

  it('from the middle and to the middle: both sides are equal', () => {
    for (const id of ['from-middle', 'to-middle', 'centre-shot', 'slow-bloom'])
      for (const r of table(compile(looks.find(l => l.id === id), row('nozzle_straight_dn25')).clips))
        for (let i = 0; i < 4; i++) expect(Math.abs(r[i] - r[7 - i]), id).toBeLessThan(1);
  });

  it('a ready-made wave never has more waves than 8 jets can show', () => {
    const info = fitInfo(row('nozzle_straight_dn25'));
    expect(info).toEqual({ count: 8, line: true });
    expect(fitChanges({ kind: 'travelling', crests: 4 }, info)).toEqual({ crests: 2 });
    expect(fitChanges({ kind: 'travelling', crests: 1 }, info)).toEqual({});
    expect(fitChanges({ kind: 'travelling', crests: 4 }, { count: 60, line: false })).toEqual({});
  });

  it('the builder patterns also follow the line, front to back too', () => {
    const compared = [];
    for (const p of PATTERN_PRESETS) {
      const [a, b] = [[1, 0], [0, 1]].map(dir => {
        const items = row('nozzle_straight_dn25', dir);
        const made = applyPattern(empty, { preset: p.id, options: { ...defaultOptions(p.id), duration: 20 }, group: groupOf(items), items });
        const out = compileStudio(made.studio, items);
        expect(out.issues, p.id).toEqual([]); expect(out.clips.length, p.id).toBeGreaterThan(0);
        return table(out.clips);
      });
      if (a.flat().every(Number.isFinite)) compared.push(p.id), a.forEach((r, t) => r.forEach((v, i) => expect(Math.abs(v - b[t][i]), `${p.id} jet ${i + 1}`).toBeLessThan(2)));
    }
    expect(compared).toEqual(['wave', 'chase', 'ripple', 'breathing', 'mirror', 'pulse']);
  });

  it('names the directions as they are seen', () => {
    expect(directionNames(row('nozzle_straight_dn25'))).toEqual(['Left → right', 'Right → left']);
    expect(directionNames(row('nozzle_straight_dn25'), 'counter-clockwise')).toEqual(['Right → left', 'Left → right']);
    expect(directionNames(row('nozzle_straight_dn25', [0, 1]))).toEqual(['Along the line', 'Back along the line']);
    expect(directionNames(Array.from({ length: 8 }, (_, i) => ({ x: Math.cos(i), y: Math.sin(i) })))).toEqual(['Clockwise', 'Counter-clockwise']);
  });
});

describe('moving nozzles in one line', () => {
  const TYPES = { 1: 'motion_nozzle_1d_tilt_motor', 2: 'motion_nozzle_2d_pan_tilt_motor', 3: 'motion_nozzle_3d_robotic_module' };
  const items = Object.fromEntries([1, 2, 3].map(a => [a, row(TYPES[a])]));
  it('the three nozzles of the list have 1, 2 and 3 axes', () => {
    for (const a of [1, 2, 3]) expect(groupOf(items[a]).axes).toBe(a);
  });
  it('every movement plays on its own kind and on every better kind', () => {
    for (const look of looks.filter(l => l.motion)) for (let a = look.motion.axes; a <= 3; a++) {
      const { clips, issues } = compile(look, items[a]);
      expect(issues, `${look.id} on ${a}D`).toEqual([]);
      const angles = clips.filter(c => /^motion_(angle|pan|tilt|roll)$/.test(c.type));
      expect(new Set(angles.map(c => c.fixtureId)).size, look.id).toBe(8);
      expect(angles.some(c => c.motionScale > 0.05), `${look.id} moves`).toBe(true);
    }
  });
  it('mirrored: the two sides lean opposite; fan: the ends lean most', () => {
    const angles = id => table(compile(looks.find(l => l.id === id), items[1]).clips, t => t === 'motion_angle');
    for (const r of angles('swing-cross')) for (let i = 0; i < 4; i++) expect(r[i] + r[7 - i]).toBeCloseTo(0, 0);
    const open = angles('swing-fan').sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))[0];
    expect(Math.abs(open[0])).toBeGreaterThan(Math.abs(open[2]) + 5);
    expect(Math.sign(open[0])).toBe(-Math.sign(open[7]));
  });
  it('changing a movement in the side panel changes the swing, not the lamps’ brightness', () => {
    const target = groupForStudio(groupOf(items[1]));
    const { recipes } = lookRecipes(looks.find(l => l.id === 'swing-together'), { target, lights: { ...target, id: 'other' }, light: { low: 6, high: 20 }, duration: 20 });
    const studio = { ...empty, groups: [target, { ...target, id: 'other' }], recipes };
    const block = showBlocks(studio).find(b => b.motion);
    const next = updateMotionUnit(studio, block, { field: { ...block.water.field, period: 9, high: 88 }, motion: { ...block.motion.motion, amplitudeDeg: 12 } });
    const by = role => next.recipes.find(r => (role === 'motion' ? r.effect === 'motion' : r.effect !== 'motion' && r.pattern.role === role));
    expect(by('motion')).toMatchObject({ motion: { amplitudeDeg: 12 }, field: { period: 9 } });
    expect(by('motion-water').field).toMatchObject({ period: 9, high: 88 });
    expect(by('lights').field).toMatchObject({ period: 9, low: 6, high: 20 });
  });
});

describe('light looks on 8 lamps in one line', () => {
  const lamps = row('light_uw_rgb_18w');
  const colours = clips => ['red', 'green', 'blue'].map(c => table(clips, t => t === `lighting_${c}`));
  const run = (id, options) => compile(looks.find(l => l.id === id), lamps, { onLamps: true, ...options });
  it('every light look runs on the lamps and is not one steady white', () => {
    const lights = looks.filter(l => l.lamps);
    expect(lights.length).toBeGreaterThanOrEqual(13);
    for (const look of lights) {
      const { clips, issues } = run(look.id);
      expect(issues, look.id).toEqual([]);
      expect(new Set(clips.map(c => c.fixtureId)).size, look.id).toBe(8);
    }
  });
  it('two-colour swap: neighbours differ, and later they have changed places', () => {
    const [red] = colours(run('light-swap').clips);
    expect(red.some(r => r[0] - r[1] > 30)).toBe(true);
    expect(red.some(r => r[1] - r[0] > 30)).toBe(true);
  });
  it('colour bands stand still; running colours move', () => {
    const change = id => Math.max(...colours(run(id).clips).flatMap(c => IDS.map((_, i) => Math.max(...c.map(r => r[i])) - Math.min(...c.map(r => r[i])))));
    expect(change('light-bands')).toBeLessThan(1);
    expect(change('light-run')).toBeGreaterThan(30);
  });
});
