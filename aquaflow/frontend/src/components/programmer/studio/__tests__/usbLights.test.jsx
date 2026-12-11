// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { compileStudio, inventory, newRecipe, readStudio } from '../../../../show/showModel';
import { autoAddress, checkLights, connectBody, defaultLayout, outputProblem, parseLayout, resolveLights, resolveWater, showBody } from '../../../../hardware/usbDmx';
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

describe('water and network outputs', () => {
  const pump = { id: 'P1', type: 'pump_dmx_submersible_2kw', label: 'P1', x: 0, y: 0, engineering: {} };
  const valve = { id: 'V1', type: 'valve_solenoid_dn25_24v', label: 'V1', x: 0, y: 0, engineering: {} };
  const all = inventory([...fixtures, pump, valve, { id: 'fire', type: 'sfx_flame_jet', label: 'fire', x: 0, y: 0, engineering: {} },
    { id: 'beam', type: 'laser_rgb_5w', label: 'beam', x: 0, y: 0, engineering: {} }]);

  it('reads water layouts and never mixes them with light channels', () => {
    expect(parseLayout('v')).toEqual(['V']);
    expect(parseLayout('S 0 255')).toEqual(['S', '0', '255']);
    for (const bad of ['D V', 'R G B S', 'V X']) expect(parseLayout(bad)).toBeNull();
  });

  it('offers pumps, valves and nozzles, off DMX until they get an address', () => {
    const water = resolveWater(all, { lights: { P1: { universe: 1, address: 100, layout: 'V' } } });
    expect(water.map(w => [w.id, w.address, w.layout])).toEqual([['jet', 0, 'V'], ['P1', 100, 'V'], ['V1', 0, 'S']]);
    expect(resolveLights(all, {}).map(l => l.id)).toEqual(['A', 'B']);                // no flame, no laser
    // A light layout typed on a pump is refused, and the other way round.
    expect(resolveWater(all, { lights: { P1: { address: 100, layout: 'D R G B' } } }).find(w => w.id === 'P1').tokens).toBeNull();
    expect(resolveLights(all, { lights: { A: { layout: 'V' } } })[0].tokens).toBeNull();
  });

  it('keeps the lights off the channels of the pumps when addressing', () => {
    const lights = resolveLights(all, {}), taken = [{ universe: 1, address: 3, tokens: ['V'] }];
    const out = autoAddress(lights, [1], taken);
    expect([out.A.address, out.B.address]).toEqual([4, 8]);
    const mixed = [...lights.map(l => ({ ...l, ...out[l.id] })), { id: 'P1', label: 'P1', water: true, universe: 1, address: 3, layout: 'V', tokens: ['V'] }];
    expect(checkLights(mixed, [1])).toMatchObject({ problems: [], shared: 0 });
    expect(checkLights([...mixed, { id: 'V1', label: 'V1', water: true, universe: 1, address: 5, layout: 'S', tokens: ['S'] }], [1]).problems.map(p => p.id)).toEqual(['V1']);
  });

  it('sends a pump its water clips, never colour or aim', () => {
    const ready = [{ id: 'P1', label: 'P1', type: pump.type, water: true, universe: 1, address: 100, tokens: ['V'] }];
    const clip = type => ({ id: type, fixtureId: 'P1', type, startTime: 0, duration: 1, value: 50 });
    const body = showBody('s', ready, ['pump_speed', 'device_intensity', 'lighting_master', 'motion_pan', 'motion_intensity'].map(clip));
    expect(body.clips.map(c => c.type)).toEqual(['pump_speed', 'device_intensity', 'motion_intensity']);
    expect(body.lights[0]).toMatchObject({ id: 'P1', layout: ['V'], address: 100 });
  });

  it('builds network outputs: Art-Net counts from 0, sACN from 1', () => {
    const cables = [{ type: 'artnet', host: ' 192.168.1.50 ', universe: 1 }, { type: 'sacn', universe: 2 },
      { type: 'artnet', host: '', universe: 3, net_universe: 7, bind: '192.168.1.10' }, { type: 'pro', port: 'COM7', universe: 4, host: 'ignored' }];
    expect(outputProblem(cables)).toBe('');
    expect(connectBody(cables).cables).toEqual([
      { type: 'artnet', universe: 1, host: '192.168.1.50', net_universe: 0, bind: '' },
      { type: 'sacn', universe: 2, host: '', net_universe: 2, bind: '' },
      { type: 'artnet', universe: 3, host: '', net_universe: 7, bind: '192.168.1.10' },
      { port: 'COM7', type: 'pro', universe: 4 }]);
    expect(outputProblem([{ type: 'auto', port: '', universe: 1 }])).toContain('choose the cable');
    expect(outputProblem([{ type: 'artnet', host: 'node.local', universe: 1 }])).toContain('not an address');
    expect(outputProblem([{ type: 'sacn', universe: 1, net_universe: 0 }])).toContain('1 to 63999');
    expect(outputProblem([{ type: 'artnet', universe: 1 }, { type: 'sacn', universe: 1 }])).toContain('own universe');
  });
});

describe('DMX output dialog', () => {
  let calls, engine;
  const cable = { port: 'COM7', type: 'pro', universe: 1, ok: true, error: '' };
  const post = path => calls.filter(c => c.path === path).map(c => c.body);
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    calls = []; engine = { connected: false, show: '', blocked: '', error: '', water: '', manual: {} };
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      const path = String(url).split('/usb-dmx')[1], body = init?.body ? JSON.parse(init.body) : null;
      calls.push({ path, body });
      if (path === '/connect') engine.connected = true;
      if (path === '/disconnect') engine.connected = false;
      if (path === '/show') engine.show = body.show_id;
      if (path === '/blackout') engine.blocked = 'Blackout.';
      if (path === '/resume') engine.blocked = '';
      if (path === '/channels') Object.assign(engine.manual, body.values);
      if (path === '/channels' && engine.refuse) return { ok: false, status: 400, statusText: 'Bad Request', json: async () => ({ detail: engine.refuse }), text: async () => JSON.stringify({ detail: engine.refuse }) };
      const frame = Array(512).fill(0); frame[0] = 255;
      for (const [address, value] of Object.entries(engine.manual)) if (value !== null) frame[address - 1] = value;
      const json = path === '/ports' ? { ports: [{ port: 'COM7', description: 'USB Serial Port (COM7)', likely_dmx: true }] }
        : path === '/frames' ? { universes: { 1: frame }, manual: Object.entries(engine.manual).filter(([, v]) => v !== null).map(([a]) => ({ universe: 1, address: Number(a) })) }
        : { connected: engine.connected, current: body?.show_id === engine.show, blocked: engine.blocked, error: engine.error, water_blocked: engine.water, fps: 40,
          cables: engine.connected ? (engine.cables || [cable]) : [] };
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
    fireEvent.click(screen.getByRole('button', { name: 'DMX output' })); await settle();
    fireEvent.change(screen.getByLabelText('Output 1 port'), { target: { value: 'COM7' } });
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
    fireEvent.click(screen.getByRole('button', { name: 'DMX output' })); await settle();
    fireEvent.change(screen.getByLabelText('B address'), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText('Channels of all lights'), { target: { value: 'R G B' } });
    expect(screen.getByLabelText('B address').value).toBe('40');
    expect(screen.getByLabelText('B channels').value).toBe('R G B');
  });

  it('shows blackout, and turns the lights on again only on request', async () => {
    render(<Host />);
    await openAndConnect();
    fireEvent.click(screen.getByRole('button', { name: 'Blackout' })); await settle(250);
    expect(screen.getByRole('button', { name: 'DMX output · dark' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lights on again' })); await settle(250);
    expect(screen.getByRole('button', { name: 'DMX output · on' })).toBeTruthy();
  });

  it('connects to an Art-Net node without any cable', async () => {
    engine.cables = [{ port: 'Art-Net 192.168.1.50 · universe 0', type: 'artnet', universe: 1, ok: true, error: '' }];
    render(<Host />);
    fireEvent.click(screen.getByRole('button', { name: 'DMX output' })); await settle();
    expect(screen.getByRole('button', { name: 'Connect' }).disabled).toBe(true);              // no cable chosen yet
    fireEvent.click(screen.getByRole('button', { name: '+ Network node' }));
    fireEvent.change(screen.getByLabelText('Output 1 node address'), { target: { value: '192.168.1.50' } });
    expect(screen.queryByLabelText('Output 1 port')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Connect' })); await settle(); await settle(250);
    expect(post('/connect')).toEqual([{ cables: [{ type: 'artnet', universe: 1, host: '192.168.1.50', net_universe: 0, bind: '' }] }]);
    expect(screen.getByRole('status').textContent).toContain('does not answer');
    expect(post('/show')[0].lights.map(l => l.id)).toEqual(['A', 'B']);
  });

  it('puts a nozzle on DMX only when it gets an address, and tests it at the chosen level', async () => {
    render(<Host />);
    await openAndConnect();
    expect(post('/show')[0].lights.map(l => l.id)).toEqual(['A', 'B']);
    expect(screen.getByRole('button', { name: 'Red' }).title).toContain('Never the water');
    const row = screen.getByLabelText('jet address').closest('tr');
    expect(row.querySelector('button').disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('jet address'), { target: { value: '100' } }); await settle(250);
    expect(post('/show').at(-1).lights.at(-1)).toMatchObject({ id: 'jet', address: 100, layout: ['V'] });
    expect(screen.getByRole('status').textContent).toContain('1 of 1 pumps / valves / nozzles on DMX ready');
    fireEvent.change(screen.getByLabelText('Water test level'), { target: { value: '20' } });
    fireEvent.click(row.querySelector('button')); await settle();
    expect(post('/test').at(-1)).toEqual({ light_ids: ['jet'], color: '#ffffff', level: 0.2 });
    engine.water = 'Water stays off: the water permit is not given.'; await settle(250);
    expect(screen.getByRole('status').textContent).toContain('water permit is not given');
    expect(row.querySelector('button').disabled).toBe(true);
  });

  it('shows what the channels send and sets one by hand', async () => {
    render(<Host />);
    await openAndConnect();
    fireEvent.click(screen.getByRole('button', { name: 'Show the channels' })); await settle();
    expect(screen.getByRole('button', { name: 'Channel 1' }).title).toBe('Channel 1: 255');
    fireEvent.click(screen.getByRole('button', { name: 'Channel 7' }));
    fireEvent.click(screen.getByRole('button', { name: 'Full' })); await settle();
    expect(post('/channels')).toEqual([{ universe: 1, values: { 7: 255 }, unpatched_ok: false }]);
    expect(screen.getByRole('button', { name: 'Channel 7' }).title).toBe('Channel 7: 255 (by hand)');
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Give back' })); await settle();
    expect(post('/channels').at(-1)).toEqual({ universe: 1, values: { 7: null }, unpatched_ok: true });
    engine.refuse = 'No device is patched on channel 7.';
    fireEvent.click(screen.getByRole('button', { name: 'Full' })); await settle();
    expect(screen.getByRole('status').textContent).toContain('No device is patched on channel 7');
  });

  it('says so when the engine is not running', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<Host />);
    fireEvent.click(screen.getByRole('button', { name: 'DMX output' })); await settle();
    expect(screen.getByRole('status').textContent).toContain('engine is not running');
  });
});
