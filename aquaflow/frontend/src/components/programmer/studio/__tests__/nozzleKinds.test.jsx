// @vitest-environment jsdom
// 8 nozzles of each kind in a line: the looks shelf, the side panel and the pattern creator.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import useEngineeringStore from '../../../../store/engineeringStore';
import useProjectStore from '../../../../store/projectStore';
import { useICANPreviewStore } from '../../../../store/icanPreviewStore';
import { useStudioHistory } from '../../../../store/studioHistory';
import PreviewShowTimeline from '../PreviewShowTimeline';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React;
HTMLCanvasElement.prototype.getContext = () => null;

const line = (id, type, y, engineering) => Array.from({ length: 8 }, (_, i) => ({ id: `${id}-${i}`, label: `${id} ${i + 1}`, type, x: 4 + i, y, z: 0, engineering }));
const fixtures = [...line('jet', 'nozzle_straight_dn25', 4, { jetHeightM: 3 }), ...line('one', 'motion_nozzle_1d_tilt_motor', 6, { jetHeightM: 3 }),
  ...line('three', 'motion_nozzle_3d_robotic_module', 8, { jetHeightM: 3 }), ...line('lamp', 'light_uw_rgb_18w', 4)];
const groups = ['jet', 'one', 'three', 'lamp'].map(id => ({ id, name: `Row ${id}`, memberFixtureIds: fixtures.filter(f => f.id.startsWith(`${id}-`)).map(f => f.id), orderMode: 'clockwise' }));
const recipes = () => useProjectStore.getState().programmer.studio.recipes;

beforeEach(() => {
  globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
  localStorage.clear();
  useStudioHistory.getState().reset();
  useEngineeringStore.setState({ fixtures, siteModels: [] });
  useProjectStore.setState({ programmer: { studio: { groups, recipes: [] } } });
  useICANPreviewStore.getState().close();
  render(<PreviewShowTimeline height={320} />);
});
afterEach(cleanup);

const add = (who, tab, name) => {
  fireEvent.click(screen.getByRole('button', { name: '+ Add pattern' }));
  const shelf = screen.getByRole('dialog', { name: 'Looks' });
  fireEvent.change(within(shelf).getByLabelText('Who plays the look'), { target: { value: who } });
  fireEvent.click(within(shelf).getByRole('tab', { name: new RegExp(`^${tab}`) }));
  act(() => { fireEvent.click(within(shelf).getByRole('button', { name })); });
};

describe('patterns for each kind of nozzle', () => {
  it('finds looks by a word, inside the chosen tab', () => {
    fireEvent.click(screen.getByRole('button', { name: '+ Add pattern' }));
    const shelf = screen.getByRole('dialog', { name: 'Looks' });
    const find = within(shelf).getByLabelText('Find a look');
    fireEvent.change(find, { target: { value: 'red' } });
    expect(within(shelf).getByRole('button', { name: 'Red heartbeat' })).toBeTruthy();
    expect(within(shelf).queryByRole('button', { name: 'Domino' })).toBeNull();
    fireEvent.click(within(shelf).getByRole('tab', { name: /^Water/ }));
    expect(within(shelf).queryByRole('button', { name: 'Red heartbeat' })).toBeNull();
    fireEvent.change(find, { target: { value: 'zzz' } });
    expect(within(shelf).getByText(/No look has “zzz”/)).toBeTruthy();
  });
  it('a travelling wave on 8 jets starts with two waves and warns when there are too many', () => {
    add('jet', 'Water', 'Travelling wave');
    const water = () => recipes().find(r => r.pattern.role === 'water');
    expect(water().field.crests).toBe(2);
    expect(screen.getByRole('option', { name: 'Left → right' })).toBeTruthy();
    expect(screen.queryByText(/the wave may blink/)).toBeNull();
    act(() => useProjectStore.setState({ programmer: { studio: { ...useProjectStore.getState().programmer.studio,
      recipes: recipes().map(r => ({ ...r, field: { ...r.field, crests: 4 } })) } } }));
    expect(screen.getByText(/8 jets are few for 4 waves/)).toBeTruthy();
  });
  it('a 1D swing can be changed in the side panel', () => {
    add('one', '1D', 'Swing together');
    const motion = () => recipes().find(r => r.effect === 'motion');
    expect(motion()).toMatchObject({ groupId: 'one', motion: { axes: 1, amplitudeDeg: 35, sides: 'same' } });
    fireEvent.change(screen.getByLabelText('Left and right side'), { target: { value: 'mirror' } });
    expect(motion().motion).toMatchObject({ sides: 'mirror', amplitudeDeg: 35 });
    fireEvent.click(screen.getByLabelText(/One nozzle after another/));
    expect(motion().field.path).toBe('around');
  });
  it('says when a swing throws water outside the pool, and makes it smaller on request', () => {
    act(() => useEngineeringStore.setState({ basins: [{ id: 'a', outer: [{ x: 2, y: 0 }, { x: 13, y: 0 }, { x: 13, y: 12 }, { x: 2, y: 12 }], holes: [] }] }));
    add('one', '1D', 'Swing together');
    expect(screen.getByText(/nozzles throw water outside the pool/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Make the swing smaller' }));
    expect(recipes().find(r => r.effect === 'motion').motion.amplitudeDeg).toBeLessThan(35);
    expect(screen.queryByText(/outside the pool/)).toBeNull();
    act(() => useEngineeringStore.setState({ basins: [] }));
  });
  it('a 3D look goes to the 3D nozzles', () => {
    add('three', '3D', 'Propeller');
    expect(recipes().find(r => r.effect === 'motion')).toMatchObject({ groupId: 'three', motion: { axes: 3, rollMode: 'spin' } });
  });
  it('a light look runs on the lamps; its colours change in the panel and in the creator', () => {
    add('lamp', 'Lights', 'Running colours');
    const lamp = () => recipes().find(r => r.groupId === 'lamp');
    expect(recipes()).toHaveLength(1);
    expect(lamp().field).toMatchObject({ colorMode: 'run', colors: ['#1f4dff', '#ff3bd0', '#1fe0c8'] });
    fireEvent.change(screen.getByLabelText('Colour mode'), { target: { value: 'alternate' } });
    expect(lamp().field.colorMode).toBe('alternate');
    fireEvent.click(screen.getByRole('button', { name: /^✎ Edit/ }));
    const creator = screen.getByRole('dialog', { name: 'Pattern creator' });
    expect(within(creator).getByLabelText('Pattern target group').value).toBe('lamp');
    fireEvent.change(within(creator).getByLabelText('Colour mode'), { target: { value: 'fade' } });
    fireEvent.click(within(creator).getByRole('button', { name: 'Update pattern' }));
    expect(within(creator).getByRole('status').textContent).toBe('Pattern updated');
    expect(lamp().field).toMatchObject({ colorMode: 'fade', colors: ['#1f4dff', '#ff3bd0', '#1fe0c8'] });
    fireEvent.click(within(creator).getByRole('button', { name: /Save as my pattern/ }));
    expect(useProjectStore.getState().programmer.studio.presets.at(-1)).toMatchObject({ lamps: true, light: { colorMode: 'fade' } });
  });
});
