// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { compileStudio, inventory, newRecipe, readStudio } from '../../../../show/showModel';
import { autoAddress, checkLights, defaultLayout, parseLayout, resolveLights, showBody } from '../../../../hardware/usbDmx';
import UsbLightsButton from '../UsbLightsButton';

const lamp = (id, engineering = {}, type = 'light_uw_rgb_18w') => ({ id, type, label: id, x: 0, y: 0, engineering });
const fixtures = [lamp('A', { dmxAddress: 1, dmxUniverse: 1, dmxChannels: 4 }), lamp('B', { dmxAddress: 1, dmxUniverse: 1, dmxChannels: 4 }),
  { id: 'jet', type: 'nozzle_straight_dn25', label: 'jet', x: 1, y: 0, engineering: {} }];
const items = inventory(fixtures);

describe('USB light addresses', () => {
  it('reads channel layouts', () => {
    expect(parseLayout('d, r g b 0')).toEqual(['D', 'R', 'G', 'B', '0']);
    for (const bad of ['', 'X', '0 0', 'D 256', 'D -1']) expect(parseLayout(bad)).toBeNull();
    expect(defaultLayout(lamp('x', { dmxChannels: 3 }))).toBe('R G B');
    expect(defaultLayout(lamp('x', { dmxChannels: 4 }, 'light_spotlight_rgbw_36w'))).toBe('R G B W');
    expect(defaultLayout(lamp('x', { dmxChannels: 16 }))).toBe('');          // moving head: never guessed
  });

  it('takes only lights, with the address typed in Engineering', () => {
    const lights = resolveLights(items, {});
    expect(lights.map(l => [l.id, l.universe, l.address, l.layout])).toEqual([['A', 1, 1, 'D R G B'], ['B', 1, 1, 'D R G B']]);
    expect(checkLights(lights, [1]).shared).toBe(2);
  });

  it('gives every light its own address and continues on the next universe', () => {
    const many = Array.from({ length: 130 }, (_, i) => ({ id: `l${i}`, label: `l${i}`, layout: 'D R G B', tokens: ['D', 'R', 'G', 'B'] }));
    const out = autoAddress(many, [3]);
    expect(out.l0).toMatchObject({ universe: 3, address: 1 });
    expect(out.l127).toMatchObject({ universe: 3, address: 509 });
    expect(out.l128).toMatchObject({ universe: 1, address: 1 });
    const check = checkLights(many.map(l => ({ ...l, ...out[l.id] })), [3]);
    expect(check).toMatchObject({ problems: [], shared: 0, elsewhere: 2 });
    expect(check.ready).toHaveLength(128);
  });

  it('leaves out overlapping, out-of-range and unknown lights', () => {
    const l = (id, address, layout = 'D R G B') => ({ id, label: id, universe: 1, address, layout, tokens: parseLayout(layout) });
    const { ready, problems } = checkLights([l('a', 1), l('b', 3), l('c', 510), l('d', 20, '')], [1]);
    expect(ready.map(r => r.id)).toEqual(['a']);
    expect(problems.map(p => p.id)).toEqual(['b', 'c', 'd']);
  });

  it('sends the compiled Studio clips of the patched lights only', () => {
    const studio = { ...readStudio({}), groups: [{ id: 'g', name: 'All', memberFixtureIds: ['A', 'B', 'jet'] }],
      recipes: [{ ...newRecipe('g', 0), duration: 4 }] };
    const { clips } = compileStudio(studio, items);
    expect(clips.some(c => c.fixtureId === 'jet')).toBe(true);
    const body = showBody('s', checkLights(resolveLights(items, {}), [1]).ready.filter(l => l.id === 'A'), clips);
    expect(body.lights).toEqual([{ id: 'A', label: 'A', type: 'light_uw_rgb_18w', universe: 1, address: 1, layout: ['D', 'R', 'G', 'B'] }]);
    expect(body.clips.length).toBeGreaterThan(0);
    expect(body.clips.every(c => c.fixtureId === 'A' && c.type.startsWith('lighting_'))).toBe(true);
  });
});

describe('USB lights dialog', () => {
  let calls, engine;
  const cable = { port: 'COM7', type: 'pro', universe: 1, ok: true, error: '' };
  const post = path => calls.filter(c => c.path === path).map(c => c.body);
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    calls = []; engine = { connected: false, show: '', blocked: '', error: '' };
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      const path = String(url).split('/usb-dmx')[1], body = init?.body ? JSON.parse(init.body) : null;
      calls.push({ path, body });
      if (path === '/connect') engine.connected = true;
      if (path === '/disconnect') engine.connected = false;
      if (path === '/show') engine.show = body.show_id;
      if (path === '/blackout') engine.blocked = 'Blackout.';
      if (path === '/resume') engine.blocked = '';
      const json = path === '/ports' ? { ports: [{ port: 'COM7', description: 'USB Serial Port (COM7)', likely_dmx: true }] }
        : { connected: engine.connected, current: body?.show_id === engine.show, blocked: engine.blocked, error: engine.error, cables: engine.connected ? [cable] : [] };
      return { ok: true, json: async () => json };
    }));
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

  const clips = [{ id: 'c', fixtureId: 'A', type: 'lighting_master', startTime: 0, duration: 5, value: 100, color: '#ff0000' }];
  function Host(props) {
    const [studio, change] = useState(() => readStudio({}));
    return <UsbLightsButton items={items} studio={studio} change={change} clips={clips} {...props} />;
  }
  const settle = (ms = 0) => act(async () => { vi.advanceTimersByTime(ms); for (let i = 0; i < 20; i++) await Promise.resolve(); });
  const openAndConnect = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'USB lights' })); await settle();
    fireEvent.change(screen.getByLabelText('Cable 1 port'), { target: { value: 'COM7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' })); await settle(); await settle(250);
  };

  it('connects, sends the show once, and reports the playhead', async () => {
    const view = render(<Host time={1} playing={false} />);
    expect(calls).toEqual([]);                                  // nothing happens until the user asks
    await openAndConnect();
    expect(post('/connect')).toEqual([{ cables: [{ port: 'COM7', type: 'auto', universe: 1 }] }]);
    expect(post('/show')).toHaveLength(1);
    expect(post('/sync').at(-1)).toMatchObject({ position: 1, playing: false });
    expect(screen.getByRole('status').textContent).toContain('follow the playhead');
    view.rerender(<Host time={2} playing />);
    await settle(250);
    const last = post('/sync').at(-1);
    expect(last.playing).toBe(true);
    expect(last.position).toBeCloseTo(2.25, 1);                 // runs on although no new time was drawn
    expect(post('/show')).toHaveLength(1);
    view.unmount();
    expect(post('/disconnect')).toHaveLength(1);
  });

  it('sends the show again after addressing the lights', async () => {
    render(<Host />);
    await openAndConnect();
    fireEvent.click(screen.getByRole('button', { name: 'Give every light its own address' }));
    await settle(250);
    expect(post('/show')).toHaveLength(2);
    expect(post('/show')[1].lights.map(l => l.address)).toEqual([1, 5]);
  });

  it('changing the channels of all lights keeps typed addresses', async () => {
    render(<Host />);
    fireEvent.click(screen.getByRole('button', { name: 'USB lights' })); await settle();
    fireEvent.change(screen.getByLabelText('B address'), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText('Channels of all lights'), { target: { value: 'R G B' } });
    expect(screen.getByLabelText('B address').value).toBe('40');
    expect(screen.getByLabelText('B channels').value).toBe('R G B');
  });

  it('shows blackout, and turns the lights on again only on request', async () => {
    render(<Host />);
    await openAndConnect();
    fireEvent.click(screen.getByRole('button', { name: 'Blackout' })); await settle(250);
    expect(screen.getByRole('button', { name: 'USB lights · dark' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lights on again' })); await settle(250);
    expect(screen.getByRole('button', { name: 'USB lights · on' })).toBeTruthy();
  });

  it('says so when the engine is not running', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<Host />);
    fireEvent.click(screen.getByRole('button', { name: 'USB lights' })); await settle();
    expect(screen.getByRole('status').textContent).toContain('engine is not running');
  });
});
