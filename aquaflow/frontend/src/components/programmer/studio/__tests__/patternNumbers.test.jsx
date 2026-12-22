// @vitest-environment jsdom
// Every pattern block of the 3D show timeline can be edited by numbers in the side panel.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import useEngineeringStore from '../../../../store/engineeringStore';
import useProjectStore from '../../../../store/projectStore';
import { useICANPreviewStore } from '../../../../store/icanPreviewStore';
import { useStudioHistory } from '../../../../store/studioHistory';
import PreviewShowTimeline from '../PreviewShowTimeline';
import { newRecipe, readStudio } from '../../../../show/showModel';
import { fieldUnitRecipes } from '../../../../show/showBlocks';
import { buildPatternUnit, defaultOptions } from '../../../../show/patterns/patternPresets';
import { motionPatternRecipes } from '../../../../show/patterns/motionPatterns';
import { beatUnit, buildBeatUnit, newBeatSpec, newRow } from '../../../../music/beatPattern';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React;
HTMLCanvasElement.prototype.getContext = () => null;

const N = 12;
const around = (prefix, type, extra = {}) => Array.from({ length: N }, (_, i) => ({ id: `${prefix}-${i}`, label: `${prefix} ${i}`, type,
  x: 10 + 4 * Math.cos((2 * Math.PI * i) / N), y: 10 + 3 * Math.sin((2 * Math.PI * i) / N), z: 0, ...extra }));
const fixtures = [...around('jet', 'nozzle_straight_dn25', { engineering: { jetHeightM: 2.5 } }), ...around('lamp', 'light_uw_rgb_18w'),
  ...around('swing', 'motion_nozzle_1d_tilt_motor', { engineering: { jetHeightM: 3 } })];
const groups = ['jet', 'lamp', 'swing'].map(id => ({ id, name: `All ${id}s`, memberFixtureIds: fixtures.filter(f => f.id.startsWith(`${id}-`)).map(f => f.id), orderMode: 'clockwise', color: '#65d9d0' }));
const base = () => ({ ...readStudio({}), groups });
const studio = () => useProjectStore.getState().programmer.studio;
const clips = () => JSON.stringify(useProjectStore.getState().programmer.timelineClips);
const recipe = role => studio().recipes.find(r => (r.pattern?.role || 'water') === role);

function open(made, name) {
  useProjectStore.setState({ programmer: { studio: made } });
  render(<PreviewShowTimeline height={360} />);
  fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Enter' });
  return document.querySelector('aside.seq-inspector');
}
const type = (panel, label, value) => fireEvent.change(within(panel).getByLabelText(`${label} value`), { target: { value: String(value) } });
const has = (panel, label) => within(panel).queryByLabelText(`${label} value`) !== null;

beforeEach(() => {
  globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
  localStorage.clear();
  useStudioHistory.getState().reset();
  useEngineeringStore.setState({ fixtures, siteModels: [], basins: [] });
  useICANPreviewStore.getState().close();
});
afterEach(cleanup);

describe('custom wave blocks: movement numbers in the side panel', () => {
  const custom = field => ({ ...base(), recipes: fieldUnitRecipes({ kind: 'custom', name: 'My crest', start: 2, duration: 12, waterGroupId: 'jet', lightGroupId: 'lamp', field }).recipes });

  it('shows the numbers this shape and path read, and a typed number reaches the 3D show', () => {
    const panel = open(custom({ shape: 'bump', path: 'from-point' }), 'My crest');
    for (const label of ['Seconds per cycle', 'Start point in the cycle', 'Waves', 'Crest width (part of the cycle)', 'Jets per group (move together)', 'Soft start / stop']) expect(has(panel, label), label).toBe(true);
    for (const label of ['Rise time (part of the cycle)', 'Delay to the far end (cycles)', 'Jets per block', 'Shuffle (another random order)', 'Build-up speed (0 = steady pace)']) expect(has(panel, label), label).toBe(false);
    expect(within(panel).getByLabelText(/Run inwards/)).toBeTruthy();
    expect(within(panel).queryByLabelText(/Both directions at once/)).toBeNull();
    expect(within(panel).getByLabelText('Waves value').value).toBe('1');          // the wave's own starting values
    expect(within(panel).getByLabelText('Jets per group (move together) value').value).toBe('1');

    const before = clips();
    type(panel, 'Start point in the cycle', 1.5);
    expect(recipe('water').field.offset).toBe(1.5);
    expect(recipe('lights').field.offset).toBe(1.5); // the lights follow the same movement
    expect(clips()).not.toBe(before);
    type(panel, 'Jets per group (move together)', 3);
    fireEvent.click(within(panel).getByLabelText(/Every other group opposite/));
    expect(recipe('water').field).toMatchObject({ group: 3, opposite: true, offset: 1.5 });
    fireEvent.click(screen.getByRole('button', { name: /Undo/ }));
    expect(recipe('water').field.opposite).toBeFalsy();
  });

  it('follows the path and the shape: other numbers appear when they start to count', () => {
    const panel = open(custom({ shape: 'sine', path: 'around' }), 'My crest');
    expect(has(panel, 'Crest width (part of the cycle)')).toBe(false);
    fireEvent.change(within(panel).getByLabelText('Shape'), { target: { value: 'rise-fall' } });
    type(panel, 'Rise time (part of the cycle)', 0.4);
    expect(recipe('water').field).toMatchObject({ shape: 'rise-fall', rise: 0.4 });

    fireEvent.change(within(panel).getByLabelText('Path'), { target: { value: 'random' } });
    expect(has(panel, 'Waves')).toBe(false);
    const dealt = clips();
    type(panel, 'Shuffle (another random order)', 7);
    expect(recipe('water').field).toMatchObject({ path: 'random', seed: 7 });
    expect(clips()).not.toBe(dealt);

    fireEvent.change(within(panel).getByLabelText('Path'), { target: { value: 'alternate' } });
    type(panel, 'Jets per block', 2);
    type(panel, 'Drift (seconds per step, 0 = still)', 6);
    fireEvent.change(within(panel).getByLabelText('Path'), { target: { value: 'together' } });
    type(panel, 'Delay to the far end (cycles)', 0.25);
    expect(recipe('water').field).toMatchObject({ block: 2, drift: 6, spread: 0.25 });

    // Build up: its speed is a number too (shown ×1000).
    fireEvent.click(within(panel).getByLabelText(/Build up/));
    expect(recipe('water').field).toMatchObject({ grow: true, accel: 0.00375 });
    expect(within(panel).getByLabelText('Build-up speed (0 = steady pace) value').value).toBe('3.75');
    type(panel, 'Build-up speed (0 = steady pace)', 10);
    expect(recipe('water').field.accel).toBeCloseTo(0.01, 9);
    fireEvent.change(within(panel).getByLabelText('Each cycle'), { target: { value: 'there-and-back' } });
    expect(has(panel, 'Seconds there and back')).toBe(true);
  });

  it('a typed number is one undo step: leaving the box does not send it again', () => {
    const panel = open(custom({ shape: 'sine', path: 'around' }), 'My crest');
    const box = within(panel).getByLabelText('Waves value');
    fireEvent.change(box, { target: { value: '3' } });
    fireEvent.blur(box);
    expect(recipe('water').field.crests).toBe(3);
    expect(useStudioHistory.getState().undo).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Undo/ }));
    expect(recipe('water').field.crests).toBe(1);
    // A number outside the range is brought inside it when the box is left.
    fireEvent.change(box, { target: { value: '40' } });
    expect(recipe('water').field.crests).toBe(1);
    fireEvent.blur(box);
    expect(recipe('water').field.crests).toBe(12);
    // Looking at a box and leaving it changes nothing.
    const steps = useStudioHistory.getState().undo.length;
    fireEvent.focus(box); fireEvent.blur(box);
    expect(useStudioHistory.getState().undo).toHaveLength(steps);
  });

  it('a slider drag is one live change with one undo step', () => {
    const panel = open(custom({ shape: 'sine', path: 'around' }), 'My crest');
    const slider = within(panel).getByLabelText('Start point in the cycle');
    fireEvent.change(slider, { target: { value: '1' } });
    fireEvent.change(slider, { target: { value: '2' } });
    expect(recipe('water').field.offset).toBe(2);
    fireEvent.pointerUp(slider);
    fireEvent.click(screen.getByRole('button', { name: /Undo/ }));
    expect(recipe('water').field.offset).toBeUndefined();
  });

  it('Lowest and Highest mean the whole group until the far end gets its own height', () => {
    // As the pattern creator saves a flat pattern: the far end equals the near end.
    const panel = open(custom({ shape: 'sine', path: 'from-point', low: 20, high: 80, lowFar: 20, highFar: 80, stairs: 0 }), 'My crest');
    expect(has(panel, 'Lowest at far end')).toBe(false);
    type(panel, 'Lowest', 35);
    type(panel, 'Highest', 90);
    expect(recipe('water').field).toMatchObject({ low: 35, lowFar: 35, high: 90, highFar: 90 });
    fireEvent.click(within(panel).getByLabelText(/Different height at the far end/));
    type(panel, 'Highest at far end', 50);
    type(panel, 'Stair steps (0 = smooth slope)', 4);
    expect(recipe('water').field).toMatchObject({ high: 90, highFar: 50, stairs: 4 });
    type(panel, 'Highest', 70); // with a slope the two ends are set on their own
    expect(recipe('water').field).toMatchObject({ high: 70, highFar: 50 });
    fireEvent.click(within(panel).getByLabelText(/Different height at the far end/));
    expect(recipe('water').field).toMatchObject({ lowFar: 35, highFar: 70, stairs: 0 });
  });
});

describe('ready-made wave kinds', () => {
  const kind = id => ({ ...base(), recipes: fieldUnitRecipes({ kind: id, name: 'Ready wave', start: 0, duration: 12, waterGroupId: 'jet' }).recipes });

  it('every kind has a start point in the cycle', () => {
    const panel = open(kind('stadium'), 'Ready wave');
    const before = clips();
    type(panel, 'Start point in the cycle', 2);
    expect(recipe('water').field.offset).toBe(2);
    expect(clips()).not.toBe(before);
    expect(has(panel, 'Build-up speed (0 = steady pace)')).toBe(false);
  });
  it('the finale has its build-up speed', () => {
    const panel = open(kind('finale'), 'Ready wave');
    expect(within(panel).getByLabelText('Build-up speed (0 = steady pace) value').value).toBe('3.75');
    const before = clips();
    type(panel, 'Build-up speed (0 = steady pace)', 12);
    expect(recipe('water').field.accel).toBeCloseTo(0.012, 9);
    expect(clips()).not.toBe(before);
  });
});

describe('Pattern builder blocks: numbers without opening the builder', () => {
  const builder = (preset, options = {}) => buildPatternUnit(base(), { preset, options: { ...defaultOptions(preset, { start: 2, duration: 24 }), ...options },
    group: groups[0], items: [], lights: { group: groups[1], level: 30, color: '#4f8cff' }, name: 'Built wave' }).studio;

  it('shows the builder numbers and rebuilds the pattern in place', () => {
    const panel = open(builder('wave'), 'Built wave');
    expect(within(panel).getByText('Pattern numbers')).toBeTruthy();
    expect(within(panel).getByRole('button', { name: '✦ Edit in builder' })).toBeTruthy();
    for (const label of ['Speed (seconds per lap)', 'Lowest', 'Highest', 'Crests', 'Lights brightness', 'Fade in', 'Fade out']) expect(has(panel, label), label).toBe(true);
    expect(has(panel, 'Shuffle (another random order)')).toBe(false);
    const ids = studio().recipes.map(r => r.id), before = clips();

    type(panel, 'Highest', 60);
    expect(recipe('water')).toMatchObject({ intensity: 60, start: 2, duration: 24, name: 'Built wave' });
    expect(recipe('water').pattern.options.maxLevel).toBe(60);
    expect(studio().recipes.map(r => r.id)).toEqual(ids);
    expect(clips()).not.toBe(before);
    expect(screen.getByRole('button', { name: 'Built wave' }).getAttribute('aria-pressed')).toBe('true'); // still selected

    type(panel, 'Speed (seconds per lap)', 6);
    expect(recipe('water').cycles).toBe(4);
    type(panel, 'Crests', 3);
    fireEvent.change(within(panel).getByLabelText('Shape of the crest'), { target: { value: 'sharp' } });
    fireEvent.change(within(panel).getByLabelText('Direction'), { target: { value: 'counter-clockwise' } });
    expect(recipe('water')).toMatchObject({ order: 'counter-clockwise', pattern: { options: { crests: 3, smoothness: 'sharp', lapSeconds: 6 } } });
    type(panel, 'Lights brightness', 55);
    expect(recipe('lights').intensity).toBe(55);
    expect(recipe('water').intensity).toBe(60);

    fireEvent.click(screen.getByRole('button', { name: /Undo/ }));
    expect(recipe('lights').intensity).toBe(30);
  });

  it('sparkle has its shuffle and breathing its fade over the block', () => {
    let panel = open(builder('sparkle'), 'Built wave');
    expect(has(panel, 'Lowest')).toBe(false);
    expect(has(panel, 'Fade in')).toBe(false); // sparkle is not a keyed curve
    type(panel, 'Shuffle (another random order)', 9);
    expect(recipe('water').seed).toBe(9);
    cleanup();
    panel = open(builder('breathing'), 'Built wave');
    fireEvent.change(within(panel).getByLabelText('Over the whole block'), { target: { value: 'out' } });
    expect(recipe('water')).toMatchObject({ cycles: 1, pattern: { options: { fade: 'out' } } });
    fireEvent.change(within(panel).getByLabelText('Over the whole block'), { target: { value: 'none' } });
    expect(recipe('water').pattern.options.fade).toBeUndefined();
    expect(recipe('water').cycles).toBe(3);
  });

  it('fades a builder block in and out', () => {
    const panel = open(builder('chase'), 'Built wave');
    expect(has(panel, 'Level at the faded ends (0 = from nothing)')).toBe(false);
    const before = clips();
    type(panel, 'Fade in', 2);
    type(panel, 'Fade out', 3);
    type(panel, 'Level at the faded ends (0 = from nothing)', 10);
    expect(recipe('water').ease).toEqual({ in: 2, out: 3, floor: 0.1 });
    expect(recipe('lights').ease).toEqual({ in: 2, out: 3, floor: 0.1 });
    expect(clips()).not.toBe(before);
    type(panel, 'Highest', 70); // a number change keeps the fade
    expect(recipe('water')).toMatchObject({ intensity: 70, ease: { in: 2, out: 3, floor: 0.1 } });
  });
});

describe('curve, beat and moving-nozzle blocks', () => {
  it('a hand-made curve fades in and out', () => {
    const curve = { ...newRecipe('jet', 1), name: 'Hand curve', effect: 'curve', duration: 10, cycles: 1, envelope: [{ time: 0, value: 1 }, { time: 1, value: 1 }] };
    const panel = open({ ...base(), recipes: [curve] }, 'Hand curve');
    const before = clips();
    type(panel, 'Fade in', 2.5);
    expect(studio().recipes[0].ease).toEqual({ in: 2.5, out: 0 });
    expect(clips()).not.toBe(before);
  });

  it('a beat block shows the levels of its rows and fades as a whole', () => {
    const s = newBeatSpec({ bpm: 120, beatSec: 0.5, beatsPerBar: 4 });
    const spec = { ...s, rows: [newRow(s, { kind: 'water', groupId: 'jet', rhythm: 'every' })] };
    const panel = open(buildBeatUnit(base(), { spec, groups, start: 0, loops: 10, name: 'My beats' }).studio, 'My beats');
    expect(within(panel).getByRole('button', { name: '♩ Edit the beats' })).toBeTruthy();
    const before = clips();
    type(panel, 'All jets: highest', 70);
    expect(studio().recipes.every(r => r.intensity === 70)).toBe(true);
    expect(clips()).not.toBe(before);
    type(panel, 'Fade out', 4);
    expect(beatUnit(readStudio({ studio: studio() }), studio().recipes[0].id).spec.ease).toEqual({ in: 0, out: 4 });
    expect(studio().recipes.at(-1).ease).toMatchObject({ out: 4 });
    expect(screen.getByRole('button', { name: 'My beats' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('a moving-nozzle block has its centre angle and start point', () => {
    const made = motionPatternRecipes({ start: 0, duration: 12, name: 'Swing', groupId: 'swing', field: { shape: 'sine', path: 'together', period: 4, low: 40, high: 90 }, motion: { axes: 1, amplitudeDeg: 30 } });
    const panel = open({ ...base(), recipes: made.recipes }, 'Swing');
    const motion = () => studio().recipes.find(r => r.effect === 'motion');
    const before = clips();
    type(panel, 'Swing centre (0 = straight up)', 12);
    expect(motion().motion).toMatchObject({ centreDeg: 12, amplitudeDeg: 30 });
    expect(clips()).not.toBe(before);
    type(panel, 'Start point in the cycle', 1);
    type(panel, 'Nozzles per group (move together)', 2);
    expect(motion().field).toMatchObject({ offset: 1, group: 2 });
    fireEvent.click(within(panel).getByLabelText(/Slow the group to the nozzles' rated speed/));
    expect(motion().motion.limitSpeed).toBe(false);
  });
});
