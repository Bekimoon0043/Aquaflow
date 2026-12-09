// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import useEngineeringStore from '../../../../store/engineeringStore';
import useProjectStore from '../../../../store/projectStore';
import { useICANPreviewStore } from '../../../../store/icanPreviewStore';
import PreviewShowTimeline from '../PreviewShowTimeline';
import { compileStudio, inventory, readStudio } from '../../../../show/showModel';
import { beatUnit } from '../../../../music/beatPattern';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React;

const N = 8;
const fixtures = [
  ...Array.from({ length: N }, (_, i) => ({ id: `jet-${i}`, label: `Jet ${i}`, type: 'nozzle_straight_dn25', x: i, y: 0, z: 0, engineering: { jetHeightM: 2.5 } })),
  ...Array.from({ length: N }, (_, i) => ({ id: `lamp-${i}`, label: `Lamp ${i}`, type: 'light_uw_rgb_18w', x: i, y: 0, z: 0 })),
];
const groups = [
  { id: 'jets', name: 'Jets', memberFixtureIds: Array.from({ length: N }, (_, i) => `jet-${i}`), orderMode: 'engineering', color: '#65d9d0' },
  { id: 'lamps', name: 'Lamps', memberFixtureIds: Array.from({ length: N }, (_, i) => `lamp-${i}`), orderMode: 'engineering', color: '#f5c86b' },
];
const studioNow = () => readStudio(useProjectStore.getState().programmer);

describe('Beat pad in the 3D show timeline', () => {
  beforeEach(() => {
    globalThis.ResizeObserver = class { observe() {} disconnect() {} };
    useEngineeringStore.setState({ fixtures, siteModels: [], projectName: 'Beat test' });
    useProjectStore.getState().rememberProgrammer({ studio: { ...readStudio({}), groups }, timelineClips: [] });
    useICANPreviewStore.getState().stop?.();
  });
  afterEach(cleanup);

  it('makes a pattern from ticked beats, updates it in place and reopens it', () => {
    render(<PreviewShowTimeline height={360} />);
    fireEvent.click(screen.getByRole('button', { name: '♩ Beat pattern' }));
    const pad = screen.getByRole('dialog', { name: 'Beat pattern' });
    // No song: the tempo map's 120 BPM, one bar of four beats, water on 1 & 3 and lights on every beat.
    expect(within(pad).getByText('♩ 120 BPM')).toBeTruthy();
    const water = within(within(pad).getByRole('group', { name: 'All water jets beats' })).getAllByRole('button');
    expect(water.map(b => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'true', 'false']);
    expect(within(within(pad).getByRole('group', { name: 'All lights beats' })).getAllByRole('button')).toHaveLength(4);

    // Tick beat 2: once = strong, again = soft, again = off.
    fireEvent.click(water[1]);
    expect(water[1].className).toContain('full');
    fireEvent.click(water[1]);
    expect(water[1].className).toContain('soft');

    fireEvent.click(within(pad).getByRole('button', { name: 'Add to the show' }));
    let studio = studioNow();
    expect(studio.recipes).toHaveLength(2);
    expect(compileStudio(studio, inventory(fixtures, [])).issues).toEqual([]);
    let unit = beatUnit(studio, studio.recipes[0].id);
    expect(unit.spec.rows[0].steps).toEqual([1, 0.5, 1, 0]);
    expect(unit).toMatchObject({ start: 0, loops: 8 });         // 8 bars at 120 BPM = 16 s
    expect(studio.recipes[0]).toMatchObject({ start: 0, duration: 16, cycles: 8 });

    // A second Apply is an Update of the same pattern.
    fireEvent.click(water[3]);
    fireEvent.click(within(pad).getByRole('button', { name: 'Update' }));
    studio = studioNow();
    expect(studio.recipes).toHaveLength(2);
    expect(beatUnit(studio, studio.recipes[0].id).spec.rows[0].steps).toEqual([1, 0.5, 1, 1]);
    fireEvent.click(within(pad).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog', { name: 'Beat pattern' })).toBeNull();

    // The block on the timeline reopens in the Beat pad (not the pattern builder).
    fireEvent.doubleClick(screen.getByRole('button', { name: 'Beat pattern' }));
    const again = screen.getByRole('dialog', { name: 'Beat pattern' });
    expect(within(again).getByText('editing')).toBeTruthy();
    expect(within(within(again).getByRole('group', { name: 'All water jets beats' })).getAllByRole('button').map(b => b.getAttribute('aria-pressed'))).toEqual(['true', 'true', 'true', 'true']);
    expect(screen.queryByRole('dialog', { name: 'Pattern builder' })).toBeNull();
  });

  it('two bars of half beats give sixteen squares, and a ready rhythm fills the row', () => {
    render(<PreviewShowTimeline height={360} />);
    fireEvent.click(screen.getByRole('button', { name: '♩ Beat pattern' }));
    const pad = screen.getByRole('dialog', { name: 'Beat pattern' });
    fireEvent.click(within(pad).getByRole('radio', { name: '2 bars' }));
    fireEvent.click(within(pad).getByRole('radio', { name: 'Half beats' }));
    const cells = () => within(within(pad).getByRole('group', { name: 'All water jets beats' })).getAllByRole('button');
    expect(cells()).toHaveLength(16);
    fireEvent.change(within(pad).getByLabelText('All water jets rhythm'), { target: { value: 'back' } });
    expect(cells().map(b => (b.getAttribute('aria-pressed') === 'true' ? 1 : 0)).join('')).toBe('0010001000100010');
  });
  it('a light row takes a colour set: each flash is in the next colour', () => {
    render(<PreviewShowTimeline height={360} />);
    fireEvent.click(screen.getByRole('button', { name: '♩ Beat pattern' }));
    const pad = screen.getByRole('dialog', { name: 'Beat pattern' });
    const colours = within(pad).getByRole('group', { name: 'All lights colours' });
    expect(within(colours).getAllByLabelText(/All lights colour \d/)).toHaveLength(1);
    fireEvent.change(within(colours).getByLabelText('All lights colour set'), { target: { value: 'fire' } });
    expect(within(colours).getAllByLabelText(/All lights colour \d/).map(x => x.value)).toEqual(['#ff2a1a', '#ff8a00', '#ffd23c']);
    // The beats show the colour each flash gets: 1 red, 2 orange, 3 yellow, 4 red again.
    const cells = within(within(pad).getByRole('group', { name: 'All lights beats' })).getAllByRole('button');
    expect(cells.map(b => b.style.getPropertyValue('--bp-color'))).toEqual(['#ff2a1a', '#ff8a00', '#ffd23c', '#ff2a1a']);
    fireEvent.click(within(pad).getByRole('button', { name: 'Add to the show' }));
    const studio = studioNow();
    const lights = studio.recipes.filter(r => r.pattern.role === 'lights');
    expect(lights.map(r => r.color)).toEqual(['#ff2a1a', '#ff8a00', '#ffd23c']);
    expect(compileStudio(studio, inventory(fixtures, [])).issues).toEqual([]);
    // Removing colours goes back to a one-colour row.
    fireEvent.click(within(colours).getByRole('button', { name: 'Remove colour 3' }));
    fireEvent.click(within(colours).getByRole('button', { name: 'Remove colour 2' }));
    fireEvent.click(within(pad).getByRole('button', { name: 'Update' }));
    expect(studioNow().recipes.filter(r => r.pattern.role === 'lights').map(r => [r.color, r.cycles])).toEqual([['#ff2a1a', 8]]);
  });
});
