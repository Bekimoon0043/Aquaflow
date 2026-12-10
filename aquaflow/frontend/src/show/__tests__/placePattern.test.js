import { describe, expect, it } from 'vitest';
import { compileStudio, inventory, readStudio } from '../showModel';
import { defaultFieldGroups, fieldUnitRecipes, showBlocks } from '../showBlocks';
import { placePattern, placementNote } from '../placePattern';
import { isJetItem, quickGroups } from '../patterns/patternPresets';
import { drawLook, hardwareNote, lookGroups, lookList, lookPreview, lookRecipes, lookStage } from '../patterns/looks';
import { evaluateICANPreview, createICANPreviewPlan } from '../../hardware/icanPatternPreview';

// Twelve jets, each with its solenoid, two pumps and twelve lamps: more hardware than jets.
const N = 12;
const on = (i, r = 4) => ({ x: 10 + r * Math.cos((2 * Math.PI * i) / N), y: 10 + r * Math.sin((2 * Math.PI * i) / N), z: 0 });
const each = make => Array.from({ length: N }, (_, i) => make(i));
const fixtures = [
  ...each(i => ({ id: `jet-${i}`, label: `Jet ${i}`, type: 'nozzle_straight_dn25', ...on(i), engineering: { jetHeightM: 2.5, solenoidValveId: `valve-${i}` } })),
  ...each(i => ({ id: `valve-${i}`, label: `Valve ${i}`, type: 'valve_solenoid_dn25_24v', ...on(i, 5) })),
  ...[0, 1].map(i => ({ id: `pump-${i}`, label: `Pump ${i}`, type: 'pump_submersible_5kw', ...on(i, 1) })),
  ...each(i => ({ id: `lamp-${i}`, label: `Lamp ${i}`, type: 'light_uw_rgb_18w', ...on(i) })),
];
const items = inventory(fixtures);
const ids = prefix => fixtures.filter(f => f.id.startsWith(prefix)).map(f => f.id);
const groups = [
  { id: 'control', name: 'CONTROL · Pumps and solenoids', memberFixtureIds: [...ids('valve'), ...ids('pump')], orderMode: 'clockwise' },
  { id: 'jets', name: 'Jets', memberFixtureIds: ids('jet'), orderMode: 'clockwise' },
  { id: 'lamps', name: 'Lamps', memberFixtureIds: ids('lamp'), orderMode: 'clockwise' },
];
const jets = groups[1], lamps = groups[2];
const unit = (start, duration, name = 'Wave', extra = {}) => fieldUnitRecipes({ kind: 'travelling', start, duration, name, waterGroupId: 'jets', lightGroupId: 'lamps', ...extra }).recipes;
const studioWith = recipes => readStudio({ studio: { groups, recipes } });
const place = (studio, time, extra = {}) => placePattern({ studio, items, blocks: showBlocks(studio), time, water: jets, lights: lamps, ...extra });

describe('water patterns go to the jets', () => {
  it('never picks the pump and solenoid group, even when it is the largest', () => {
    expect(defaultFieldGroups(studioWith([]), items).water.id).toBe('jets');
    expect(quickGroups(items)[0].memberFixtureIds.sort()).toEqual(ids('jet').sort());
    expect(items.filter(isJetItem)).toHaveLength(N);
    expect(lookGroups(studioWith([]), items).jets.map(g => g.id)).not.toContain('control');
  });
  it('keeps the pumps as a group in a design that has no jets', () => {
    const only = inventory(fixtures.filter(f => f.id.startsWith('pump')));
    expect(quickGroups(only)[0].memberFixtureIds).toHaveLength(2);
  });
});

describe('placing a new pattern', () => {
  it('starts at the playhead with the usual length when there is room', () => {
    expect(place(studioWith([]), 60)).toMatchObject({ start: 60, duration: 15, shortened: false, water: [], lights: [] });
    expect(place(studioWith(unit(0, 20)), 60.1)).toMatchObject({ start: 60, duration: 15 });
  });
  it('lands on the beat and lasts whole bars when the song has a grid', () => {
    const grid = { beatSec: 0.5, barSec: 2, beatOrigin: 0.1, barOrigin: 0.1 };
    const p = place(studioWith([]), 60.2, { grid });
    expect(p.start).toBeCloseTo(60.1); expect(p.duration).toBe(16);
  });
  it('stops where the next pattern on the same jets starts', () => {
    const p = place(studioWith(unit(68, 20, 'Later')), 60);
    expect(p).toMatchObject({ start: 60, duration: 8, shortened: true, water: [], lights: [] });
    expect(placementNote('Swell', p)).toBe('Added “Swell” at 1:00.0 · 8 s long, up to the next pattern');
  });
  it('says what plays together when the time is taken, and keeps a chosen length', () => {
    const studio = studioWith(unit(50, 30, 'Opening'));
    const p = place(studio, 60);
    expect(p).toMatchObject({ duration: 15, shortened: false, water: ['Opening'], lights: ['Opening'] });
    expect(placementNote('Swell', p)).toMatch(/plays together with “Opening”: the higher water wins · the PLC takes one light pattern at a time/);
    expect(place(studioWith(unit(68, 20)), 60, { length: 12 })).toMatchObject({ duration: 12, shortened: false, water: ['Wave'] });
  });
  it('ignores patterns on other fixtures and stays inside the ten-minute limit', () => {
    expect(place(studioWith(unit(50, 30, 'Lamps', { waterGroupId: null })), 60, { lights: null })).toMatchObject({ duration: 15, lights: [] });
    expect(place(studioWith([]), 598).start).toBe(585);
  });
});

describe('looks', () => {
  const studio = studioWith([]);
  it('every look moves water on the chosen jets only, the same as it is placed', () => {
    for (const look of lookList(studio).filter(l => !l.mine && !l.motion && !l.lamps)) {
      const plan = createICANPreviewPlan(lookPreview(look, { target: jets, lights: lamps, light: { color: '#ff3b30', colorMode: 'solid' } }, items, fixtures));
      const seen = [1, 2.3, 3.9, 6.1, 9].map(t => evaluateICANPreview(plan, t, fixtures));
      expect(seen.some(s => s.active > 0), look.id).toBe(true);
      const heights = seen.flatMap(s => Object.values(s.fixtureIntensities));
      expect(Math.max(...heights) - Math.min(...heights), look.id).toBeGreaterThan(0);
      const placed = compileStudio(studioWith(lookRecipes(look, { target: jets, lights: lamps, start: 30, duration: 12 }).recipes), items);
      expect(placed.issues, look.id).toEqual([]);
    }
  });
  it('a lights-only look runs over the lamps and drives no water', () => {
    const look = lookList(studio).find(l => l.id === 'travelling');
    const options = { target: lamps, onLamps: true, light: { color: '#ff66cc', colorMode: 'rainbow' } };
    const { clips, issues } = compileStudio(studioWith(lookRecipes(look, { ...options, start: 0, duration: 10 }).recipes), items);
    expect(issues).toEqual([]);
    expect(clips.every(c => c.fixtureId.startsWith('lamp-'))).toBe(true);
    expect(new Set(clips.map(c => c.type))).toEqual(new Set(['lighting_master', 'lighting_red', 'lighting_green', 'lighting_blue']));
  });
  it('can be tried on a muted group', () => {
    expect(() => lookPreview(lookList(studio)[0], { target: { ...jets, muted: true } }, items, fixtures)).not.toThrow();
  });
  it('is honest about on/off valves', () => {
    expect(hardwareNote(jets, items).text).toMatch(/on\/off valves/);
    const free = inventory(fixtures.filter(f => f.id.startsWith('jet')).map(f => ({ ...f, engineering: { jetHeightM: 2 } })));
    expect(hardwareNote(jets, free)).toBeNull();
  });
  it('draws the real layout, one line per jet', () => {
    const lines = [];
    const ctx = { clearRect() {}, beginPath() {}, stroke() {}, fill() {}, arc() {}, moveTo: (x, y) => lines.push([x, y]), lineTo() {} };
    drawLook(ctx, lookStage(jets, items), lookList(studio).find(l => l.id === 'swell'), { t: 1, width: 128, height: 66 });
    expect(lines).toHaveLength(N);
    expect(Math.min(...lines.map(p => p[0]))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...lines.map(p => p[0]))).toBeLessThanOrEqual(128);
    expect(new Set(lines.map(p => Math.round(p[0]))).size).toBeGreaterThan(4);
  });
});
