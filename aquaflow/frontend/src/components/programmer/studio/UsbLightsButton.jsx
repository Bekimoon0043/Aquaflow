// Show Studio toolbar entry for lights on a USB-DMX cable: computer → cable → lights, no Art-Net
// node and no PLC. While connected, the real lights follow the Studio playhead: they play with the
// preview and hold the look at the playhead when it is paused. The engine goes dark by itself when
// these reports stop.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiGet, apiPost } from '../../../api/apiClient';
import { CABLE_TYPES, LAYOUTS, MAX_CABLES, MAX_UNIVERSE, autoAddress, checkLights, resolveLights, showBody } from '../../../hardware/usbDmx';
import './patternBuilder.css';
import './siteSync.css';
import './usbLights.css';

const SYNC_MS = 250;
const MAX_ROWS = 100;
const readable = error => (/Failed to fetch|NetworkError/i.test(error.message) ? 'The AquaFlow engine is not running.' : error.message.replace(/^HTTP \d+ — /, ''));
const TEST_COLORS = [['Red', '#ff0000'], ['Green', '#00ff00'], ['Blue', '#0000ff'], ['White', '#ffffff']];

function LayoutField({ label, value, onChange }) {
  const preset = LAYOUTS.some(l => l.value === value);
  const [custom, setCustom] = useState(false);
  return <span className="ul-layout">
    <select aria-label={label} value={custom || (value && !preset) ? 'custom' : value} onChange={e => { const own = e.target.value === 'custom'; setCustom(own); if (!own && e.target.value) onChange(e.target.value); }}>
      <option value="">Choose…</option>{LAYOUTS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}<option value="custom">Other…</option></select>
    {(custom || (value && !preset)) && <input key={value} aria-label={`${label}, channel by channel`} defaultValue={value} placeholder="D R G B 0 0" title="One entry per channel: D dimmer, R G B W colours, or a fixed number 0–255" onBlur={e => { const text = e.target.value.trim().toUpperCase(); if (text && text !== value) onChange(text); }} />}
  </span>;
}

export default function UsbLightsButton({ items = [], studio, change, clips = [], time = 0, playing = false }) {
  const [open, setOpen] = useState(false), [ports, setPorts] = useState(null), [busy, setBusy] = useState(false);
  const [live, setLive] = useState(null);        // engine status while connected, else null
  const [note, setNote] = useState(''), [linkError, setLinkError] = useState(''), [search, setSearch] = useState('');
  const saved = studio?.site?.usbDmx;
  const cables = saved?.cables?.length ? saved.cables : [{ port: '', type: 'auto', universe: 1 }];
  const patch = useCallback(next => change?.(s => ({ ...s, site: { ...(s.site || {}), usbDmx: { ...(s.site?.usbDmx || {}), ...next } } })), [change]);
  const lights = useMemo(() => resolveLights(items, saved), [items, saved]);
  // Connected cables decide what is sent; before connecting, the cables chosen in the dialog.
  const universes = (live ? live.cables : cables).map(c => Number(c.universe)).join(',');
  const check = useMemo(() => checkLights(lights, universes.split(',').map(Number)), [lights, universes]);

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
        if (!status.connected) { setLive(null); setNote('The cable was disconnected.'); return; }
        // Re-render only when something the user sees has changed, not on every report.
        setLive(old => (old && old.blocked === status.blocked && old.error === status.error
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
  const connect = () => run(async () => setLive(await apiPost('/usb-dmx/connect', { cables: cables.map(c => ({ port: c.port, type: c.type || 'auto', universe: Number(c.universe) })) })));
  const disconnect = () => run(async () => { await apiPost('/usb-dmx/disconnect'); setLive(null); });
  const test = (ids, color) => run(() => apiPost('/usb-dmx/test', { light_ids: ids, color }));
  const setCable = (index, next) => patch({ cables: cables.map((c, i) => (i === index ? { ...c, ...next } : c)) });
  const setLight = (light, next) => patch({ lights: { ...(saved?.lights || {}), [light.id]: { universe: light.universe, address: light.address, layout: light.layout, ...next } } });
  const setAllLayouts = layout => patch({ lights: Object.fromEntries(lights.map(l => [l.id, { universe: l.universe, address: l.address, layout }])) });
  const addressAll = () => patch({ lights: { ...(saved?.lights || {}), ...autoAddress(lights, cables.map(c => Number(c.universe))) } });

  const failed = live?.cables.find(c => c.error);
  const state = !live ? 'off' : failed || live.error || linkError ? 'problem' : live.blocked ? 'dark' : 'on';
  const rows = useMemo(() => { const q = search.trim().toLowerCase(); return q ? lights.filter(l => `${l.label} ${l.address} ${l.type}`.toLowerCase().includes(q)) : lights; }, [lights, search]);
  const wrong = useMemo(() => new Map(check.problems.map(p => [p.id, p.text])), [check]);

  return <>
    <button onClick={() => setOpen(v => !v)} aria-pressed={open} className={state === 'on' ? 'sp-primary' : ''} title="Play the lights straight from this computer through a USB-DMX cable">
      {{ off: 'USB lights', on: 'USB lights · on', dark: 'USB lights · dark', problem: 'USB lights · problem' }[state]}</button>
    {open && <div className="pattern-builder site-sync usb-lights" role="dialog" aria-label="USB lights">
      <div className="pb-head"><strong>USB lights · computer → cable → lights</strong><span className="sp-grow" /><button onClick={() => setOpen(false)} aria-label="Close">×</button></div>
      <fieldset className="ss-group"><legend>1 · Cable</legend>
        {cables.map((cable, i) => <div key={i} className="ul-row">
          <select aria-label={`Cable ${i + 1} port`} value={cable.port} disabled={connected} onChange={e => setCable(i, { port: e.target.value })}>
            <option value="">{ports === null ? 'Looking for cables…' : ports.length ? 'Choose the cable…' : 'No USB cable found'}</option>
            {cable.port && !ports?.some(p => p.port === cable.port) && <option value={cable.port}>{cable.port} (not plugged in)</option>}
            {(ports || []).map(p => <option key={p.port} value={p.port}>{p.description.includes(p.port) ? p.description : `${p.description} (${p.port})`}{p.likely_dmx ? ' · likely DMX' : ''}</option>)}</select>
          <select aria-label={`Cable ${i + 1} type`} value={cable.type || 'auto'} disabled={connected} onChange={e => setCable(i, { type: e.target.value })}>{CABLE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
          <label>Universe <input aria-label={`Cable ${i + 1} universe`} type="number" min={1} max={MAX_UNIVERSE} value={cable.universe} disabled={connected} onChange={e => setCable(i, { universe: Math.min(MAX_UNIVERSE, Math.max(1, Math.round(Number(e.target.value)) || 1)) })} /></label>
          {cables.length > 1 && <button disabled={connected} onClick={() => patch({ cables: cables.filter((_, n) => n !== i) })}>Remove</button>}
        </div>)}
        <div className="ul-row">
          {connected ? <button onClick={disconnect} disabled={busy}>Disconnect</button> : <button className="sp-primary" onClick={connect} disabled={busy || cables.some(c => !c.port)}>Connect</button>}
          <button onClick={loadPorts} disabled={connected}>Look again</button>
          <button disabled={connected || cables.length >= MAX_CABLES} onClick={() => patch({ cables: [...cables, { port: '', type: 'auto', universe: Math.min(MAX_UNIVERSE, Math.max(...cables.map(c => Number(c.universe))) + 1) }] })} title="One cable carries 512 channels: about 128 lights with 4 channels">+ Cable</button>
        </div>
      </fieldset>
      <div className="ss-result" role="status">
        <strong>{failed ? failed.error : note || linkError || live?.error || (!live ? 'Not connected.' : live.blocked ? `Lights are dark: ${live.blocked}` : 'Connected. The lights follow the playhead.')}</strong>
        {live && <small>This is real output: the cable drives the real lights, also while the top banner says “simulated output only”.</small>}
        <small>{check.ready.length} of {lights.length} lights ready{check.elsewhere ? ` · ${check.elsewhere} on a universe without a cable` : ''}{check.shared ? ` · ${check.shared} share an address and will do the same` : ''}</small>
        {check.problems.length > 0 && <small className="ul-wrong">{check.problems.length} light{check.problems.length === 1 ? '' : 's'} left out. {check.problems[0].text}</small>}
      </div>
      <fieldset className="ss-group"><legend>2 · Lights</legend>
        <div className="ul-row"><label>All lights <LayoutField label="Channels of all lights" value="" onChange={setAllLayouts} /></label>
          <button onClick={addressAll} title="Numbers the lights one after the other. Set the same address on each real light.">Give every light its own address</button>
          <input aria-label="Find a light" placeholder="Find a light…" value={search} onChange={e => setSearch(e.target.value)} /></div>
        <div className="ul-list"><table className="ss-table" aria-label="Light addresses"><thead><tr><th>Light</th><th>Universe</th><th>Address</th><th>Channels</th><th /></tr></thead>
          <tbody>{rows.slice(0, MAX_ROWS).map(l => <tr key={l.id} className={wrong.has(l.id) ? 'ul-wrong' : ''} title={wrong.get(l.id)}>
            <td>{l.label}</td>
            <td><input aria-label={`${l.label} universe`} type="number" min={1} max={MAX_UNIVERSE} value={l.universe} onChange={e => setLight(l, { universe: Math.round(Number(e.target.value)) || 1 })} /></td>
            <td><input aria-label={`${l.label} address`} type="number" min={1} max={512} value={l.address || ''} onChange={e => setLight(l, { address: Math.round(Number(e.target.value)) || 0 })} /></td>
            <td><LayoutField label={`${l.label} channels`} value={l.layout} onChange={layout => setLight(l, { layout })} /></td>
            <td><button disabled={!connected || busy || !check.ready.some(r => r.id === l.id)} onClick={() => test([l.id], '#ffffff')} title="White for 10 seconds">Test</button></td></tr>)}</tbody></table></div>
        {rows.length > MAX_ROWS && <small>Showing {MAX_ROWS} of {rows.length}. Use “Find a light” for the others.</small>}
        {!lights.length && <small>The design has no lights yet. Add them in Engineering.</small>}
      </fieldset>
      <fieldset className="ss-group"><legend>3 · Test</legend><div className="ul-row">
        {TEST_COLORS.map(([name, color]) => <button key={name} disabled={!connected || busy} onClick={() => test(null, color)} title="All lights for 10 seconds">{name}</button>)}
        {live?.blocked ? <button disabled={busy} onClick={() => run(async () => setLive(await apiPost('/usb-dmx/resume')))}>Lights on again</button>
          : <button disabled={!connected || busy} onClick={() => run(async () => setLive(await apiPost('/usb-dmx/blackout')))}>Blackout</button>}
      </div></fieldset>
    </div>}
  </>;
}
