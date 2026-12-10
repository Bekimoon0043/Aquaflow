import { describe, expect, it } from 'vitest';
import { compileStudio, inventory, readStudio } from '../../showModel';
import { exportPatterns, fieldUnitRecipes, importPatterns, showBlocks, updateFieldUnit } from '../../showBlocks';
import { checkPlcLimits } from '../../../hardware/plcLimits';
import { clipLevel } from '../../../hardware/hardwareFollow';
import { defaultField, fieldGeometry, fieldLevel, layeredWave, memberGeometry } from '../wavePatterns';
import { addLayer, blockLayers, canLayer, cleanLayers, layerFromLook, MAX_LAYERS, setLayers } from '../layers';
import { cleanType } from '../customPatterns';
import { blockPreview, lookList } from '../looks';

const N = 12;
const ring = (prefix, type) => Array.from({ length: N }, (_, i) => ({ id: `${prefix}-${i}`, label: `${prefix} ${i}`, type,
  x: 10 + 4 * Math.cos((2 * Math.PI * i) / N), y: 10 + 4 * Math.sin((2 * Math.PI * i) / N), z: 0 }));
const fixtures = [...ring('jet', 'nozzle_straight_dn25'), ...ring('lamp', 'light_uw_rgb_18w')];
const items = inventory(fixtures);
const groups = ['jet', 'lamp'].map(p => ({ id: `${p}s`, name: `${p}s`, memberFixtureIds: fixtures.filter(f => f.id.startsWith(p)).map(f => f.id), orderMode: 'clockwise' }));
const { recipes } = fieldUnitRecipes({ kind: 'travelling', start: 10, duration: 12, name: 'Wave', waterGroupId: 'jets', lightGroupId: 'lamps', light: { color: '#0000ff', low: 5, high: 60 } });
const studio = readStudio({ studio: { groups, recipes } });
const blockOf = s => showBlocks(s)[0];
const look = id => lookList(studio).find(l => l.id === id);
const geometry = field => fieldGeometry(items.slice(0, N), field);
const times = Array.from({ length: 60 }, (_, k) => k * 0.2);

describe('mixing', () => {
  const base = { ...defaultField('travelling'), ease: 0, low: 20, high: 70 }, sparkle = look('sparkle').field;
  const mixed = (mix, amount = 100, extra = {}) => ({ ...base, ...extra, layers: [{ id: 'a', name: 'S', field: sparkle, mix, amount }] });
  const each = (f, check) => geometry(f).forEach(g => times.forEach(t => check(layeredWave(f, g, t, 12), layeredWave(base, g, t, 12), layeredWave(sparkle, g, t, 12), fieldLevel(f, g, t, 12))));

  it('highest, add and cut out do what they say and stay inside lowest…highest', () => {
    each(mixed('max'), (w, a, b) => expect(w).toBeCloseTo(Math.max(a, b)));
    each(mixed('add', 50), (w, a, b) => expect(w).toBeCloseTo(Math.min(1, a + b / 2)));
    each(mixed('cut'), (w, a, b) => expect(w).toBeCloseTo(a * (1 - b)));
    for (const mix of ['max', 'add', 'cut']) each(mixed(mix), (_, _a, _b, level) => { expect(level).toBeGreaterThanOrEqual(20 - 1e-9); expect(level).toBeLessThanOrEqual(70 + 1e-9); });
  });
  it('the main wave can be lower; a layer that is off, or at 0 %, changes nothing', () => {
    each(mixed('max', 0, { mainAmount: 40 }), (w, a) => expect(w).toBeCloseTo(a * 0.4));
    each({ ...base, layers: [{ ...mixed('cut').layers[0], off: true }] }, (w, a) => expect(w).toBe(a));
    each(mixed('cut', 0), (w, a) => expect(w).toBeCloseTo(a));
  });
  it('each layer keeps its own starting point', () => {
    const f = { ...base, origin: 'left', layers: [{ id: 'a', field: defaultField('sweep', { origin: 'right' }), mix: 'max', amount: 100 }] };
    expect(geometry(f).map(g => g.layers[0].s)).toEqual(memberGeometry(items.slice(0, N), { origin: 'right' }).map(g => g.s));
    expect(geometry(f).map(g => g.s)).not.toEqual(geometry(f).map(g => g.layers[0].s));
  });
});

describe('layers in the show', () => {
  it('water and lights get the layer, as one clip per output that the PLC accepts', () => {
    const before = compileStudio(studio, items), next = addLayer(studio, blockOf(studio), look('sparkle'), { mix: 'max', amount: 80 });
    const after = compileStudio(next, items);
    expect(after.issues).toEqual([]);
    expect(after.clips.map(c => c.id)).toEqual(before.clips.map(c => c.id));
    expect(after.clips.every((c, i) => JSON.stringify(c.keys) !== JSON.stringify(before.clips[i].keys))).toBe(true);
    const site = { channels: fixtures.slice(N).map(f => ({ id: f.id, kind: 'light', name: f.id })) };
    expect(checkPlcLimits(after.clips, site).counts.error).toBe(0);
    expect(blockOf(next).kindLabel).toBe('Travelling wave + Sparkle');
  });
  it('a coloured layer moves the lamp between the two colours', () => {
    const next = addLayer(studio, blockOf(studio), look('sparkle'), { color: '#ffffff' });
    const { clips } = compileStudio(next, items);
    const lamp = type => clips.find(c => c.fixtureId === 'lamp-3' && c.type === type);
    const at = (type, t) => clipLevel(lamp(type), 10 + t);
    const reds = times.map(t => at('lighting_red', t));
    expect(Math.min(...reds)).toBeLessThan(5);       // the wave alone: blue
    expect(Math.max(...reds)).toBeGreaterThan(45);   // the sparkle: towards white
    expect(times.every(t => at('lighting_blue', t) > 99)).toBe(true);
    expect(clips.filter(c => c.fixtureId.startsWith('jet'))).toHaveLength(N);
  });
  it('can be changed, limited and removed without a trace', () => {
    let s = studio;
    for (let i = 0; i < MAX_LAYERS + 2; i++) s = addLayer(s, blockOf(s), look('pulse'));
    expect(new Set(blockLayers(blockOf(s)).map(l => l.id)).size).toBe(MAX_LAYERS);
    s = setLayers(s, blockOf(s), { mainAmount: 55 });
    expect(s.recipes.map(r => r.field.mainAmount)).toEqual([55, 55]);
    expect(blockLayers(blockOf(s))).toHaveLength(MAX_LAYERS);
    s = setLayers(s, blockOf(s), { layers: [] });
    expect(s.recipes).toEqual(studio.recipes);
  });
  it('stays when the main wave changes, and travels in pattern files and My patterns', () => {
    const s = addLayer(studio, blockOf(studio), look('ripple'), { mix: 'add', amount: 40 });
    const changed = updateFieldUnit(s, blockOf(s), { kind: 'swell' });
    expect(blockLayers(blockOf(changed))).toEqual(blockLayers(blockOf(s)));
    const copy = importPatterns(studio, JSON.stringify(exportPatterns(s, showBlocks(s))), items, { at: 60 }).studio;
    expect(blockLayers(showBlocks(copy).at(-1))).toEqual(blockLayers(blockOf(s)));
    const type = cleanType({ name: 'Mine', field: { kind: 'custom', path: 'around', layers: blockLayers(blockOf(s)) } });
    expect(type.field.layers).toEqual(blockLayers(blockOf(s)));
    expect(cleanType({ name: 'Plain', field: {} }).field).not.toHaveProperty('layers');
    expect(layerFromLook({ name: 'Mine', field: type.field }).field.layers).toHaveLength(1); // a layered look as a layer
    expect(cleanLayers([null, { mix: 'x', amount: 900, color: 'red', field: { kind: '?', period: 'a' } }])).toMatchObject([{ mix: 'max', amount: 100, color: null }]);
  });
  it('watches one pattern alone, from its start, even when muted', () => {
    const s = { ...studio, recipes: studio.recipes.map(r => ({ ...r, muted: true })) };
    const plan = blockPreview(s, blockOf(s), items, fixtures);
    expect([Math.min(...plan.visualClips.map(c => c.start)), Math.max(...plan.visualClips.map(c => c.end))]).toEqual([0, 12]);
  });
  it('is offered for waves only', () => {
    expect(canLayer(blockOf(studio))).toBe(true);
    expect(canLayer({ type: 'recorded' })).toBe(false);
    expect(canLayer({ water: { effect: 'curve' } })).toBe(false);
  });
});
