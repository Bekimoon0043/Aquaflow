// Show Studio toolbar entry for DMX straight from this computer: a USB-DMX cable, or an Art-Net /
// sACN node on the network. No PLC. While connected, the real lights (and the pumps, valves and
// nozzles that are on DMX) follow the Studio playhead: they play with the preview and hold the look
// at the playhead when it is paused. The engine goes dark by itself when these reports stop.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiGet, apiPost } from '../../../api/apiClient';
import { CABLE_TYPES, LAYOUTS, MAX_OUTPUTS, MAX_UNIVERSE, WATER_LAYOUTS, autoAddress, checkLights, connectBody, isNetOutput,
  outputProblem, resolveLights, resolveWater, showBody, wireUniverse } from '../../../hardware/usbDmx';
import './patternBuilder.css';
import './siteSync.css';
import './usbLights.css';

const SYNC_MS = 250;
const FRAMES_MS = 500;
const MAX_ROWS = 100;
const readable = error => (/Failed to fetch|NetworkError/i.test(error.message) ? 'The AquaFlow engine is not running.' : error.message.replace(/^HTTP \d+ — /, ''));
const TEST_COLORS = [['Red', '#ff0000'], ['Green', '#00ff00'], ['Blue', '#0000ff'], ['White', '#ffffff']];
const HINT = { light: 'One entry per channel: D dimmer, R G B W colours, or a fixed number 0–255', water: 'One entry per channel: V level, S on / off, or a fixed number 0–255' };

function LayoutField({ label, value, onChange, water = false }) {
  const options = water ? WATER_LAYOUTS : LAYOUTS;
  const preset = options.some(l => l.value === value);
  const [custom, setCustom] = useState(false);
  return <span className="ul-layout">
    <select aria-label={label} value={custom || (value && !preset) ? 'custom' : value} onChange={e => { const own = e.target.value === 'custom'; setCustom(own); if (!own && e.target.value) onChange(e.target.value); }}>
      <option value="">Choose…</option>{options.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}<option value="custom">Other…</option></select>
    {(custom || (value && !preset)) && <input key={value} aria-label={`${label}, channel by channel`} defaultValue={value} placeholder={water ? 'V 0' : 'D R G B 0 0'} title={HINT[water ? 'water' : 'light']} onBlur={e => { const text = e.target.value.trim().toUpperCase(); if (text && text !== value) onChange(text); }} />}
  </span>;
}

/** The address table of the lights, or of the pumps / valves / nozzles. */
function DeviceTable({ name, rows, wrong, setDevice, canTest, onTest, testTitle, water = false }) {
  return <div className="ul-list"><table className="ss-table" aria-label={`${name} addresses`}><thead><tr><th>{name}</th><th>Universe</th><th>Address</th><th>Channels</th><th /></tr></thead>
    <tbody>{rows.slice(0, MAX_ROWS).map(l => <tr key={l.id} className={wrong.has(l.id) ? 'ul-wrong' : ''} title={wrong.get(l.id)}>
      <td>{l.label}</td>
      <td><input aria-label={`${l.label} universe`} type="number" min={1} max={MAX_UNIVERSE} value={l.universe} onChange={e => setDevice(l, { universe: Math.round(Number(e.target.value)) || 1 })} /></td>
      <td><input aria-label={`${l.label} address`} type="number" min={water ? 0 : 1} max={512} value={l.address || ''} placeholder={water ? 'not on DMX' : ''} onChange={e => setDevice(l, { address: Math.round(Number(e.target.value)) || 0 })} /></td>
      <td><LayoutField label={`${l.label} channels`} value={l.layout} water={water} onChange={layout => setDevice(l, { layout })} /></td>
      <td><button disabled={!canTest(l)} onClick={() => onTest(l)} title={testTitle}>Test</button></td></tr>)}</tbody></table></div>;
}

/** What every universe is sending now, and single channels by hand (to find out what is on an address). */
function Channels({ live, setNote }) {
  const universes = live.cables.map(c => Number(c.universe));
  const [universe, setUniverse] = useState(universes[0]), [data, setData] = useState(null);
  const [picked, setPicked] = useState(null), [unpatched, setUnpatched] = useState(false);
  const shown = universes.includes(universe) ? universe : universes[0];
  const load = useCallback(async () => { try { setData(await apiGet('/usb-dmx/frames')); } catch { /* the status line already says when the engine is gone */ } }, []);
  useEffect(() => { load(); const timer = setInterval(load, FRAMES_MS); return () => clearInterval(timer); }, [load]);
  const frame = data?.universes?.[shown] || [];
  const manual = useMemo(() => new Set((data?.manual || []).filter(m => m.universe === shown).map(m => m.address)), [data, shown]);
  const send = async (path, body) => { try { await apiPost(path, body); setNote(''); load(); } catch (error) { setNote(readable(error)); } };
  const set = value => send('/usb-dmx/channels', { universe: shown, values: { [picked]: value }, unpatched_ok: unpatched });
  return <>
    <div className="ul-row">
      <label>Universe <select aria-label="Universe shown" value={shown} onChange={e => { setUniverse(Number(e.target.value)); setPicked(null); }}>{universes.map(u => <option key={u} value={u}>{u}</option>)}</select></label>
      <small>{frame.filter(v => v > 0).length} of 512 channels above 0 · click a channel to set it by hand</small>
    </div>
    <div className="ul-grid" role="group" aria-label="Channels">{Array.from({ length: 512 }, (_, i) => {
      const value = frame[i] || 0, address = i + 1;
      return <button key={address} aria-label={`Channel ${address}`} aria-pressed={picked === address} title={`Channel ${address}: ${value}${manual.has(address) ? ' (by hand)' : ''}`}
        className={manual.has(address) ? 'ul-hand' : ''} style={{ '--v': value / 255 }} onClick={() => setPicked(address)} />;
    })}</div>
    {picked && <div className="ul-row">
      <label>Channel {picked} <input aria-label={`Channel ${picked} value`} type="range" min={0} max={255} value={frame[picked - 1] || 0} onChange={e => set(Number(e.target.value))} /></label>
      <span>{frame[picked - 1] || 0}</span>
      <button onClick={() => set(255)}>Full</button><button onClick={() => set(0)}>0</button>
      <button disabled={!manual.has(picked)} onClick={() => set(null)} title="The show drives this channel again">Give back</button>
      <button disabled={!data?.manual?.length} onClick={() => send('/usb-dmx/channels/clear')}>Give all back</button>
    </div>}
    <label className="ul-row"><input type="checkbox" checked={unpatched} onChange={e => setUnpatched(e.target.checked)} />
      Also channels with no device in the tables. I checked: no pump, valve or flame is wired to this universe on those channels.</label>
    <small>A channel set by hand goes back to the show after 30 seconds. A pump or valve channel needs the water permit.</small>
  </>;
}

export default function UsbLightsButton({ items = [], studio, change, clips = [], time = 0, playing = false }) {
  const [open, setOpen] = useState(false), [ports, setPorts] = useState(null), [busy, setBusy] = useState(false);
  const [live, setLive] = useState(null);        // engine status while connected, else null
  const [note, setNote] = useState(''), [linkError, setLinkError] = useState(''), [search, setSearch] = useState('');
  const [waterSearch, setWaterSearch] = useState(''), [level, setLevel] = useState(30), [channels, setChannels] = useState(false);
  const saved = studio?.site?.usbDmx;
  const cables = saved?.cables?.length ? saved.cables : [{ port: '', type: 'auto', universe: 1 }];
  const patch = useCallback(next => change?.(s => ({ ...s, site: { ...(s.site || {}), usbDmx: { ...(s.site?.usbDmx || {}), ...next } } })), [change]);
  const lights = useMemo(() => resolveLights(items, saved), [items, saved]);
  const water = useMemo(() => resolveWater(items, saved), [items, saved]);
  const onDmx = useMemo(() => water.filter(w => w.address > 0), [water]);   // the others run from the PLC
  const devices = useMemo(() => [...lights, ...onDmx], [lights, onDmx]);
  // Connected cables decide what is sent; before connecting, the cables chosen in the dialog.
  const universes = (live ? live.cables : cables).map(c => Number(c.universe)).join(',');
  const check = useMemo(() => checkLights(devices, universes.split(',').map(Number)), [devices, universes]);
  const blocker = outputProblem(cables);

  const loadPorts = useCallback(async () => {
    try { setPorts((await apiGet('/usb-dmx/ports')).ports); setNote(''); } catch (error) { setPorts([]); setNote(readable(error)); }
  }, []);
  useEffect(() => { if (open) loadPorts(); }, [open, loadPorts]);

  // ── live link ──────────────────────────────────────────────────────────────
  const connected = Boolean(live);
  // A new id whenever the clips or the addresses change: the engine then asks for the show again.
  const version = useRef(0);
  const showNow = useMemo(() => ({ id: `studio-${Date.now()}-${++version.current}`, ready: check.ready, clips }), [check.ready, clips]);
  const show = useRef(showNow);
  show.current = showNow;
  const head = useRef({ time, playing, at: 0 });
  useEffect(() => { head.current = { time, playing, at: performance.now() }; }, [time, playing]);
  useEffect(() => {
    if (!connected) return undefined;
    let alive = true, working = false;
    const report = async () => {
      if (working) return;
      working = true;
      try {
        const current = show.current;
        const send = () => {
          const h = head.current;
          // The picture stops being drawn when the window is hidden, but the music goes on.
          return apiPost('/usb-dmx/sync', { show_id: current.id, playing: h.playing, position: h.time + (h.playing ? (performance.now() - h.at) / 1000 : 0) });
        };
        let status = await send();
        if (status.connected && !status.current) { await apiPost('/usb-dmx/show', showBody(current.id, current.ready, current.clips)); status = await send(); }
        if (!alive) return;
        if (!status.connected) { setLive(null); setNote('The DMX output was disconnected.'); return; }
        // Re-render only when something the user sees has changed, not on every report.
        setLive(old => (old && old.blocked === status.blocked && old.error === status.error && old.water_blocked === status.water_blocked
          && (old.fps < 30) === (status.fps < 30)
          && JSON.stringify(old.cables.map(c => [c.port, c.error])) === JSON.stringify(status.cables.map(c => [c.port, c.error])) ? old : status));
        setLinkError('');
      } catch (error) { if (alive) setLinkError(readable(error)); }
      finally { working = false; }
    };
    report();
    const timer = setInterval(report, SYNC_MS);
    return () => { alive = false; clearInterval(timer); setLinkError(''); };
  }, [connected]);
  const wasConnected = useRef(false);
  wasConnected.current = connected;
  useEffect(() => () => { if (wasConnected.current) apiPost('/usb-dmx/disconnect').catch(() => {}); }, []);

  const run = async action => { setBusy(true); setNote(''); try { await action(); } catch (error) { setNote(readable(error)); } finally { setBusy(false); } };
  const connect = () => run(async () => setLive(await apiPost('/usb-dmx/connect', connectBody(cables))));
  const disconnect = () => run(async () => { await apiPost('/usb-dmx/disconnect'); setLive(null); });
  const test = (ids, color, testLevel) => run(() => apiPost('/usb-dmx/test', { light_ids: ids, color, ...(testLevel ? { level: testLevel } : {}) }));
  const setCable = (index, next) => patch({ cables: cables.map((c, i) => (i === index ? { ...c, ...next } : c)) });
  const setLight = (light, next) => patch({ lights: { ...(saved?.lights || {}), [light.id]: { universe: light.universe, address: light.address, layout: light.layout, ...next } } });
  const setAllLayouts = layout => patch({ lights: Object.fromEntries(lights.map(l => [l.id, { universe: l.universe, address: l.address, layout }])) });
  const addressAll = () => patch({ lights: { ...(saved?.lights || {}), ...autoAddress(lights, cables.map(c => Number(c.universe)), onDmx) } });
  const nextUniverse = Math.min(MAX_UNIVERSE, Math.max(...cables.map(c => Number(c.universe))) + 1);

  const failed = live?.cables.find(c => c.error);
  const state = !live ? 'off' : failed || live.error || linkError ? 'problem' : live.blocked ? 'dark' : 'on';
  const rows = useMemo(() => { const q = search.trim().toLowerCase(); return q ? lights.filter(l => `${l.label} ${l.address} ${l.type}`.toLowerCase().includes(q)) : lights; }, [lights, search]);
  const wrong = useMemo(() => new Map(check.problems.map(p => [p.id, p.text])), [check]);
  // Pumps and valves that are on DMX come first; the long list of the others is found by name.
  const waterRows = useMemo(() => { const q = waterSearch.trim().toLowerCase();
    const list = q ? water.filter(l => `${l.label} ${l.address} ${l.type}`.toLowerCase().includes(q)) : water;
    return [...list].sort((a, b) => (b.address > 0) - (a.address > 0)); }, [water, waterSearch]);
  const ready = useMemo(() => new Set(check.ready.map(r => r.id)), [check]);
  const readyWater = check.ready.filter(r => r.water).length, readyLights = check.ready.length - readyWater;
  const leftOut = check.problems.length;

  return <>
    <button onClick={() => setOpen(v => !v)} aria-pressed={open} className={state === 'on' ? 'sp-primary' : ''} title="Play the show on DMX straight from this computer: USB-DMX cable, Art-Net or sACN">
      {{ off: 'DMX output', on: 'DMX output · on', dark: 'DMX output · dark', problem: 'DMX output · problem' }[state]}</button>
    {open && <div className="pattern-builder site-sync usb-lights" role="dialog" aria-label="DMX output">
      <div className="pb-head"><strong>DMX output · computer → cable or network → lights and water</strong><span className="sp-grow" /><button onClick={() => setOpen(false)} aria-label="Close">×</button></div>
      <fieldset className="ss-group"><legend>1 · Outputs (one per universe)</legend>
        {cables.map((cable, i) => <div key={i} className="ul-row">
          <select aria-label={`Output ${i + 1} type`} value={cable.type || 'auto'} disabled={connected} onChange={e => setCable(i, { type: e.target.value })}>{CABLE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
          {isNetOutput(cable) ? <>
            <input aria-label={`Output ${i + 1} node address`} className="ul-ip" value={cable.host || ''} disabled={connected} placeholder={cable.type === 'artnet' ? 'node address (empty = all nodes)' : 'node address (empty = multicast)'} title="The IP address of the Art-Net / sACN node, like 192.168.1.50" onChange={e => setCable(i, { host: e.target.value })} />
            <label title={cable.type === 'artnet' ? 'Art-Net counts its universes from 0' : 'sACN counts its universes from 1'}>On the network <input aria-label={`Output ${i + 1} universe on the network`} type="number" min={cable.type === 'artnet' ? 0 : 1} value={cable.net_universe ?? ''} placeholder={String(wireUniverse({ ...cable, net_universe: '' }))} disabled={connected} onChange={e => setCable(i, { net_universe: e.target.value === '' ? '' : Math.round(Number(e.target.value)) })} /></label>
            <input aria-label={`Output ${i + 1} this computer's address`} className="ul-ip" value={cable.bind || ''} disabled={connected} placeholder="this computer's address (optional)" title="Only when this computer has several network cards: its own address on the lighting network" onChange={e => setCable(i, { bind: e.target.value })} />
          </> : <select aria-label={`Output ${i + 1} port`} value={cable.port} disabled={connected} onChange={e => setCable(i, { port: e.target.value })}>
            <option value="">{ports === null ? 'Looking for cables…' : ports.length ? 'Choose the cable…' : 'No USB cable found'}</option>
            {cable.port && !ports?.some(p => p.port === cable.port) && <option value={cable.port}>{cable.port} (not plugged in)</option>}
            {(ports || []).map(p => <option key={p.port} value={p.port}>{p.description.includes(p.port) ? p.description : `${p.description} (${p.port})`}{p.likely_dmx ? ' · likely DMX' : ''}</option>)}</select>}
          <label>Universe <input aria-label={`Output ${i + 1} universe`} type="number" min={1} max={MAX_UNIVERSE} value={cable.universe} disabled={connected} onChange={e => setCable(i, { universe: Math.min(MAX_UNIVERSE, Math.max(1, Math.round(Number(e.target.value)) || 1)) })} /></label>
          {cables.length > 1 && <button disabled={connected} onClick={() => patch({ cables: cables.filter((_, n) => n !== i) })}>Remove</button>}
        </div>)}
        <div className="ul-row">
          {connected ? <button onClick={disconnect} disabled={busy}>Disconnect</button> : <button className="sp-primary" onClick={connect} disabled={busy || Boolean(blocker)} title={blocker}>Connect</button>}
          <button onClick={loadPorts} disabled={connected}>Look again</button>
          <button disabled={connected || cables.length >= MAX_OUTPUTS} onClick={() => patch({ cables: [...cables, { port: '', type: 'auto', universe: nextUniverse }] })} title="One output carries one universe: 512 channels, about 128 lights with 4 channels">+ Output</button>
          <button disabled={connected || cables.length >= MAX_OUTPUTS} onClick={() => patch({ cables: [...cables.filter(c => isNetOutput(c) || c.port), { type: 'artnet', host: '', universe: cables.some(c => isNetOutput(c) || c.port) ? nextUniverse : 1 }] })} title="An Art-Net node on the network. Change the type for sACN.">+ Network node</button>
        </div>
      </fieldset>
      <div className="ss-result" role="status">
        <strong>{failed ? failed.error : note || linkError || live?.error || (!live ? 'Not connected.' : live.blocked ? `Lights are dark: ${live.blocked}` : 'Connected. The lights follow the playhead.')}</strong>
        {live && !live.blocked && readyWater > 0 && <strong className={live.water_blocked ? 'ul-wrong' : ''}>{live.water_blocked || 'The pumps and valves on DMX follow too.'}</strong>}
        {live && <small>This is real output: it drives the real lights, pumps and valves, also while the top banner says “simulated output only”.</small>}
        {live?.cables.some(isNetOutput) && <small>A network node does not answer. “Connected” means the data leaves this computer; check with a real light.</small>}
        {live && live.fps > 0 && live.fps < 30 && <small className="ul-wrong">Slow: {live.fps} frames a second. This show has many devices for one computer.</small>}
        <small>{readyLights} of {lights.length} lights ready{onDmx.length ? ` · ${readyWater} of ${onDmx.length} pumps / valves / nozzles on DMX ready` : ''}{check.elsewhere ? ` · ${check.elsewhere} on a universe without an output` : ''}{check.shared ? ` · ${check.shared} share an address and will do the same` : ''}</small>
        {leftOut > 0 && <small className="ul-wrong">{leftOut} device{leftOut === 1 ? '' : 's'} left out. {check.problems[0].text}</small>}
      </div>
      <fieldset className="ss-group"><legend>2 · Lights</legend>
        <div className="ul-row"><label>All lights <LayoutField label="Channels of all lights" value="" onChange={setAllLayouts} /></label>
          <button onClick={addressAll} title="Numbers the lights one after the other. Set the same address on each real light.">Give every light its own address</button>
          <input aria-label="Find a light" placeholder="Find a light…" value={search} onChange={e => setSearch(e.target.value)} /></div>
        <DeviceTable name="Light" rows={rows} wrong={wrong} setDevice={setLight} canTest={l => connected && !busy && ready.has(l.id)} onTest={l => test([l.id], '#ffffff')} testTitle="White for 10 seconds" />
        {rows.length > MAX_ROWS && <small>Showing {MAX_ROWS} of {rows.length}. Use “Find a light” for the others.</small>}
        {!lights.length && <small>The design has no lights yet. Add them in Engineering.</small>}
      </fieldset>
      {water.length > 0 && <fieldset className="ss-group"><legend>3 · Water on DMX (pumps, valves, nozzles)</legend>
        <div className="ul-row"><small>Give an address only to what is really wired to DMX. Water runs only while the safety system gives the water permit; without it these channels stay 0.</small></div>
        <div className="ul-row"><input aria-label="Find a pump, valve or nozzle" placeholder="Find a pump, valve or nozzle…" value={waterSearch} onChange={e => setWaterSearch(e.target.value)} />
          <label title="How far a Test opens a level channel. An on / off channel always goes fully on.">Test at <input aria-label="Water test level" type="number" min={1} max={100} value={level} onChange={e => setLevel(Math.min(100, Math.max(1, Math.round(Number(e.target.value)) || 1)))} /> %</label></div>
        <DeviceTable name="Device" water rows={waterRows} wrong={wrong} setDevice={setLight} canTest={l => connected && !busy && ready.has(l.id) && !live?.water_blocked} onTest={l => test([l.id], '#ffffff', level / 100)} testTitle="Runs this one device for 10 seconds. Keep people away from the water." />
        {waterRows.length > MAX_ROWS && <small>Showing {MAX_ROWS} of {waterRows.length}. Use the search for the others.</small>}
      </fieldset>}
      <fieldset className="ss-group"><legend>{water.length ? 4 : 3} · Test the lights</legend><div className="ul-row">
        {TEST_COLORS.map(([name, color]) => <button key={name} disabled={!connected || busy} onClick={() => test(null, color)} title="All lights for 10 seconds. Never the water.">{name}</button>)}
        {live?.blocked ? <button disabled={busy} onClick={() => run(async () => setLive(await apiPost('/usb-dmx/resume')))}>Lights on again</button>
          : <button disabled={!connected || busy} onClick={() => run(async () => setLive(await apiPost('/usb-dmx/blackout')))} title="Everything to 0: lights and water">Blackout</button>}
      </div></fieldset>
      <fieldset className="ss-group"><legend>{water.length ? 5 : 4} · Channels</legend>
        <div className="ul-row"><button aria-pressed={channels} disabled={!connected} onClick={() => setChannels(v => !v)}>{channels ? 'Hide the channels' : 'Show the channels'}</button>
          {!connected && <small>Connect first. Then you see what each channel sends, and can set a channel by hand.</small>}</div>
        {channels && live && <Channels live={live} setNote={setNote} />}
      </fieldset>
    </div>}
  </>;
}
