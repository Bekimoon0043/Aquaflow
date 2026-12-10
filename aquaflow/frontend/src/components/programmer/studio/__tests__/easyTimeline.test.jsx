// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import useEngineeringStore from '../../../../store/engineeringStore';
import useProjectStore from '../../../../store/projectStore';
import { useICANPreviewStore } from '../../../../store/icanPreviewStore';
import { useStudioHistory } from '../../../../store/studioHistory';
import useShowDocument from '../../../../hooks/useShowDocument';
import { inventory, readStudio } from '../../../../show/showModel';
import { fieldUnitRecipes } from '../../../../show/showBlocks';
import PreviewShowTimeline from '../PreviewShowTimeline';
import StudioTimeline from '../StudioTimeline';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React;
HTMLCanvasElement.prototype.getContext = () => null;

const N = 10;
const ring = (prefix, type, extra = {}) => Array.from({ length: N }, (_, i) => ({ id: `${prefix}-${i}`, label: `${prefix} ${i}`, type,
  x: 10 + 4 * Math.cos((2 * Math.PI * i) / N), y: 10 + 4 * Math.sin((2 * Math.PI * i) / N), z: 0, ...extra }));
const fixtures = [...ring('jet', 'nozzle_straight_dn25', { engineering: { jetHeightM: 2.5 } }), ...ring('lamp', 'light_uw_rgb_18w')];
const items = inventory(fixtures);
const groups = [
  { id: 'jets', name: 'Jets', memberFixtureIds: fixtures.slice(0, N).map(f => f.id), orderMode: 'clockwise' },
  { id: 'lamps', name: 'Lamps', memberFixtureIds: fixtures.slice(N).map(f => f.id), orderMode: 'clockwise' },
];
const unit = (start, duration, name) => fieldUnitRecipes({ kind: 'travelling', start, duration, name, waterGroupId: 'jets', lightGroupId: 'lamps' }).recipes;
const studio = () => useProjectStore.getState().programmer.studio;
const preview = () => useICANPreviewStore.getState();

beforeEach(() => {
  globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
  localStorage.clear();
  useStudioHistory.getState().reset();
  useEngineeringStore.setState({ fixtures, siteModels: [] });
  useProjectStore.setState({ programmer: { studio: { groups, recipes: [...unit(0, 20, 'Opening'), ...unit(90, 30, 'End')] } } });
  preview().close();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const openLooks = () => { fireEvent.click(screen.getByRole('button', { name: '+ Add pattern' })); return screen.getByRole('dialog', { name: 'Looks' }); };

describe('looks shelf', () => {
  it('plays a look in 3D on pointing, keeps the playhead, and adds it there on click', () => {
    vi.useFakeTimers();
    render(<PreviewShowTimeline height={320} />);
    act(() => preview().seek(60));
    const shelf = openLooks();
    expect(within(shelf).getByText('1:00.0')).toBeTruthy();
    const card = within(shelf).getByRole('button', { name: 'Grand swell' });
    fireEvent.pointerEnter(card);
    act(() => vi.advanceTimersByTime(300));
    expect(preview().plan.name).toBe('Trying: Grand swell');
    expect(preview().held.position).toBe(60);
    expect(studio().recipes).toHaveLength(4); // trying changes nothing in the show
    expect(document.querySelector('.preview-timeline-transport output').textContent).toBe('01:00.00');
    fireEvent.click(card);
    expect(preview().held).toBeNull();
    expect(preview().position).toBe(60);
    const added = studio().recipes.slice(4);
    expect(added.map(r => [r.groupId, r.start, r.duration])).toEqual([['jets', 60, 15], ['lamps', 60, 15]]);
    expect(screen.queryByRole('dialog', { name: 'Looks' })).toBeNull();
    expect(screen.getByText('Added “Grand swell” at 1:00.0')).toBeTruthy();
  });

  it('gives the show back on Escape and on any button elsewhere', () => {
    vi.useFakeTimers();
    render(<><PreviewShowTimeline height={320} /><button>Export video</button></>);
    act(() => preview().seek(60));
    const point = () => { fireEvent.pointerEnter(within(screen.getByRole('dialog', { name: 'Looks' })).getByRole('button', { name: 'Grand swell' })); act(() => vi.advanceTimersByTime(300)); };
    openLooks(); point();
    expect(preview().held).toBeTruthy();
    fireEvent.pointerDown(document.querySelector('.looks'));
    expect(preview().held).toBeTruthy();
    fireEvent.pointerDown(screen.getByText('Export video'));
    expect(preview().held).toBeNull();
    point();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(preview().held).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Looks' })).toBeNull();
  });

  it('does not interrupt a playing show', () => {
    vi.useFakeTimers();
    render(<PreviewShowTimeline height={320} />);
    act(() => preview().play());
    const shelf = openLooks();
    fireEvent.pointerEnter(within(shelf).getByRole('button', { name: 'Grand swell' }));
    act(() => vi.advanceTimersByTime(300));
    expect(preview().held).toBeNull();
    expect(within(shelf).getByRole('status').textContent).toMatch(/pause it to see looks/);
  });

  it('adds a lights-only look in the chosen colour', () => {
    render(<PreviewShowTimeline height={320} />);
    act(() => preview().seek(60));
    const shelf = openLooks();
    fireEvent.change(within(shelf).getByLabelText('Who plays the look'), { target: { value: 'lamps' } });
    fireEvent.click(within(shelf).getByRole('button', { name: 'Red' }));
    fireEvent.click(within(shelf).getByRole('button', { name: 'Travelling wave' }));
    expect(studio().recipes.slice(4).map(r => [r.groupId, r.color])).toEqual([['lamps', '#ff3b30']]);
    expect(screen.getByText('Brightness')).toBeTruthy();
  });
});

describe('layers', () => {
  const select = name => fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Enter' });
  const layers = () => studio().recipes.slice(0, 2).map(r => r.field.layers);

  it('shows the mix in 3D on pointing and adds the look to the pattern, not to the timeline', () => {
    vi.useFakeTimers();
    render(<PreviewShowTimeline height={320} />);
    act(() => preview().seek(5));
    select('Opening');
    fireEvent.click(screen.getByRole('button', { name: '＋ Add layer' }));
    const shelf = screen.getByRole('dialog', { name: 'Choose a layer' });
    fireEvent.click(within(shelf).getByRole('button', { name: 'Add' }));
    fireEvent.click(within(shelf).getByRole('button', { name: 'White' }));
    const card = within(shelf).getByRole('button', { name: 'Sparkle' });
    fireEvent.pointerEnter(card);
    act(() => vi.advanceTimersByTime(300));
    expect(preview().plan.name).toBe('Trying: Opening + Sparkle');
    expect(layers()).toEqual([undefined, undefined]);
    fireEvent.click(card);
    expect(preview().held).toBeNull();
    expect(preview().position).toBe(5);
    expect(studio().recipes).toHaveLength(4);
    for (const list of layers()) expect(list).toMatchObject([{ name: 'Sparkle', mix: 'add', amount: 100, color: '#ffffff' }]);
    fireEvent.click(screen.getByRole('button', { name: /Undo/ }));
    expect(layers()).toEqual([undefined, undefined]);
  });

  it('watches the pattern while a layer is tuned, and gives the show back', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    render(<><PreviewShowTimeline height={320} /><button>Export video</button></>);
    act(() => preview().seek(5));
    select('Opening');
    fireEvent.click(screen.getByRole('button', { name: '＋ Add layer' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Choose a layer' })).getByRole('button', { name: 'Sparkle' }));
    fireEvent.click(screen.getByRole('button', { name: '▶ Watch' }));
    expect(preview().plan.name).toBe('Watching: Opening');
    const first = preview().plan;
    act(() => useICANPreviewStore.setState({ anchorPosition: 8 }));
    const amount = screen.getByLabelText('Amount of Sparkle');
    fireEvent.pointerDown(amount);
    fireEvent.change(amount, { target: { value: '60' } });
    fireEvent.change(amount, { target: { value: '30' } });
    expect(layers().map(l => l[0].amount)).toEqual([100, 100]); // the show waits for the release
    act(() => vi.advanceTimersByTime(100));
    expect(preview().plan).not.toBe(first);
    expect(preview().position).toBeGreaterThanOrEqual(8); // goes on, does not start over
    fireEvent.pointerUp(amount);
    fireEvent.blur(amount);
    expect(layers().map(l => l[0].amount)).toEqual([30, 30]);
    fireEvent.pointerDown(screen.getByText('Export video'));
    expect(preview().held).toBeNull();
    expect(preview().position).toBe(5);
    expect(screen.getByRole('button', { name: '▶ Watch' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Undo/ })); // the whole drag is one step
    expect(layers().map(l => l[0].amount)).toEqual([100, 100]);
    // A colour that was just chosen is kept when another pattern is selected.
    fireEvent.change(screen.getByLabelText('Colour of Sparkle'), { target: { value: '#ff0000' } });
    select('End');
    expect(layers().map(l => l[0].color)).toEqual(['#ff0000', '#ff0000']);
  });
});

describe('one undo history for both timelines', () => {
  it('undoes in Show Programming what the 3D timeline did, and redoes it in the 3D timeline', () => {
    const doc = renderHook(() => useShowDocument(items));
    const { unmount } = render(<PreviewShowTimeline height={320} />);
    act(() => preview().seek(60));
    fireEvent.click(within(openLooks()).getByRole('button', { name: 'Grand swell' }));
    expect(studio().recipes).toHaveLength(6);
    unmount();
    expect(doc.result.current.canUndo).toBe(true);
    act(() => doc.result.current.undo());
    expect(studio().recipes).toHaveLength(4);
    expect(doc.result.current.studio.recipes).toHaveLength(4);
    render(<PreviewShowTimeline height={320} />);
    fireEvent.click(screen.getByRole('button', { name: /Redo/ }));
    expect(studio().recipes).toHaveLength(6);
    fireEvent.keyDown(screen.getByRole('button', { name: '+ Add pattern' }), { key: 'z', ctrlKey: true });
    expect(studio().recipes).toHaveLength(4);
    act(() => doc.result.current.redo());
    expect(studio().recipes).toHaveLength(6);
  });

  it('keeps steps made in Show Programming when the 3D timeline opens, and drops them for another show', () => {
    const doc = renderHook(() => useShowDocument(items));
    act(() => doc.result.current.change(s => ({ ...s, recipes: s.recipes.slice(2) })));
    render(<PreviewShowTimeline height={320} />);
    fireEvent.click(screen.getByRole('button', { name: /Undo/ }));
    expect(studio().recipes).toHaveLength(4);
    act(() => useProjectStore.setState({ programmer: { studio: { groups, recipes: unit(5, 5, 'Other show') } } }));
    expect(screen.getByRole('button', { name: /Undo/ }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: /Redo/ }).disabled).toBe(true);
    expect(doc.result.current.canUndo).toBe(false);
  });
});

describe('Show Programming rows', () => {
  const many = [...Array.from({ length: 12 }, (_, i) => ({ id: `e${i}`, name: `Empty ${i}`, memberFixtureIds: [] })), ...groups,
    { id: 'parent', name: 'Parent', memberFixtureIds: [] }, { id: 'quiet', name: 'Quiet child', parentId: 'parent', memberFixtureIds: [] },
    { id: 'child', name: 'Child', parentId: 'parent', memberFixtureIds: ['jet-0'] }];
  const noop = () => {};
  const timeline = doc => <StudioTimeline studio={readStudio({ studio: doc })} items={items} time={0} audioBuffer={null} selectedIds={[]}
    onSelect={noop} onSelectMany={noop} onMoveSelection={noop} onCopy={noop} onPaste={noop} onDuplicate={noop} onDelete={noop} onAddPattern={noop}
    onChangeRecipe={noop} onChangeLegacy={noop} onSeek={noop} onDropGroup={noop} onGroupPatch={noop} onMarker={noop} />;
  const names = () => [...document.querySelectorAll('.sp-track-label > span')].map(x => x.textContent);

  it('shows groups with patterns first and folds the empty ones away', () => {
    const recipes = [...unit(0, 10, 'A'), { ...unit(0, 10, 'B')[0], groupId: 'child' }];
    const { rerender } = render(timeline({ groups: many, recipes }));
    expect(names()).toEqual(['Jets', 'Lamps', 'Parent', 'Child', 'Groups without patterns (13)']);
    // A group made now stays in view for its first pattern.
    rerender(timeline({ groups: [...many, { id: 'new', name: 'New group', memberFixtureIds: ['jet-1'] }], recipes }));
    expect(names()).toContain('New group');
    fireEvent.click(screen.getByRole('button', { name: 'Show groups without patterns' }));
    expect(names()).toContain('Empty 0');
  });
  it('shows every group while the show is still empty', () => {
    render(timeline({ groups: many.slice(0, 3), recipes: [] }));
    expect(names()).toEqual(['Empty 0', 'Empty 1', 'Empty 2']);
  });
});
