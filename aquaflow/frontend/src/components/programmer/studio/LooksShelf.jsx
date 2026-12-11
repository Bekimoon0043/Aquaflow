// The looks shelf: every ready-made wave and "My pattern" as a moving picture of this
// fountain's own jets. Point at one and it plays in the 3D view; click and it is placed at
// the playhead. It lies over the timeline lanes, so the 3D view stays free.
// With `block` it chooses a layer for that pattern: pictures and 3D show the pattern with the look in it.
import { useEffect, useMemo, useRef, useState } from 'react';
import useEngineeringStore from '../../../store/engineeringStore';
import { useICANPreviewStore } from '../../../store/icanPreviewStore';
import { addLayer, blockLayers, layerFromLook, layerLights } from '../../../show/patterns/layers';
import { MixButtons } from './LayersPanel';
import { LOOK_TABS, blockPreview, drawLook, hardwareNote, lookField, lookList, lookPreview, lookStage, lookTarget, suits } from '../../../show/patterns/looks';

const CARD_W = 128, CARD_H = 66, FRAME_MS = 66, HOVER_MS = 140;
const COLOURS = [['#4f8cff', 'Blue'], ['#35d0c0', 'Turquoise'], ['#ffffff', 'White'], ['#ffb347', 'Amber'], ['#ff3b30', 'Red'], ['#ff4fd8', 'Pink']];

function LookPictures({ looks, stage, lampStage, light, onLamps, host }) {
  useEffect(() => {
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const cards = [...(host.current?.querySelectorAll('canvas[data-look]') || [])].map(canvas => {
      const look = looks.find(l => l.id === canvas.dataset.look);
      canvas.width = CARD_W * dpr; canvas.height = CARD_H * dpr;
      const ctx = canvas.getContext?.('2d');
      ctx?.setTransform?.(dpr, 0, 0, dpr, 0, 0);
      return { canvas, look, ctx };
    }).filter(c => c.ctx && c.look);
    if (!cards.length) return undefined;
    const draw = (t, all = false) => {
      const box = host.current?.getBoundingClientRect();
      for (const { canvas, look, ctx } of cards) {
        const r = canvas.getBoundingClientRect();
        if (!all && box && (r.bottom < box.top || r.top > box.bottom)) continue; // scrolled out
        drawLook(ctx, look.lamps ? lampStage : stage, look, { t, width: CARD_W, height: CARD_H, light, onLamps: onLamps || !!look.lamps });
      }
    };
    draw(1.5, true);
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return undefined;
    const began = performance.now();
    let last = 0, frame = requestAnimationFrame(function tick(now) {
      if (now - last >= FRAME_MS) { last = now; draw(1.5 + (now - began) / 1000); }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [looks, stage, lampStage, light, onLamps, host]);
  return null;
}

/**
 * `choice`: { groupId, lightGroupId ('' = none), light: null | { color, colorMode } }, kept by the timeline.
 * `onPick(look, { target, onLamps, lights, light })` places the look.
 * For a layer: `block` is the pattern, `choice` is { mix, amount, color } and `onPick(look)` adds it.
 */
export default function LooksShelf({ studio, items, groups, choice, onChoice, at, playing, onPick, onClose, block = null }) {
  const fixtures = useEngineeringStore(s => s.fixtures);
  const [tab, setTab] = useState('all');
  const [find, setFind] = useState('');
  const [over, setOver] = useState(null);
  const [trying, setTrying] = useState(null);
  const [problem, setProblem] = useState('');
  const root = useRef(null), list = useRef(null), timer = useRef(null);
  const held = useICANPreviewStore(s => !!s.held);

  const groupId = block ? block.water.groupId : choice.groupId;
  const onLamps = groups.lamps.some(g => g.id === groupId);
  const target = block ? studio.groups.find(g => g.id === groupId) || null : [...groups.jets, ...groups.lamps].find(g => g.id === groupId) || null;
  const lights = block ? layerLights(block) : onLamps ? null : groups.lamps.find(g => g.id === choice.lightGroupId) || null;
  const stage = useMemo(() => lookStage(block?.water.frozenIds ? { memberFixtureIds: block.water.frozenIds } : target, items, block ? block.water.order || target?.orderMode : undefined),
    [target?.id, items, studio.groups]); // eslint-disable-line react-hooks/exhaustive-deps
  const lampGroup = onLamps ? target : lights || groups.lamps[0] || null;
  const lampStage = useMemo(() => (onLamps || !lampGroup ? stage : lookStage(lampGroup, items)), [stage, lampGroup?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Looks made for these nozzles come first. As a layer, a look gives only its movement.
  const everything = useMemo(() => {
    const all = lookList(studio);
    if (block) return [...all.filter(l => l.accent), ...all.filter(l => !l.accent && !l.motion && (!l.lamps || (onLamps && l.field.high > l.field.low)))].map(l => ({ ...l, field: lookField(l, stage.info) }));
    const first = l => (l.mine ? 0 : suits(l, target, onLamps) ? 1 : l.motion || l.lamps ? 3 : 2);
    return all.map((l, i) => [first(l), i, l]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , l]) => l);
  }, [studio.presets, !block, target?.id, onLamps, stage]); // eslint-disable-line react-hooks/exhaustive-deps
  const looks = useMemo(() => {
    const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return everything.filter(l => (block || tab === 'all' || l.tab === tab) && words.every(w => `${l.name} ${l.hint || ''}`.toLowerCase().includes(w)));
  }, [everything, tab, find, !block]);
  // What each picture shows: the look alone, or the pattern with the look as its new layer.
  const pictures = useMemo(() => {
    if (!block) return looks;
    const own = block.water, lamp = lights || own, layers = blockLayers(block);
    return looks.map(look => ({ ...look, mine: true, lamps: false, // drawn exactly as it is, on this pattern's own jets
      light: { color: lamp.color || '#4f8cff', colorMode: lamp.field?.colorMode, colors: lamp.field?.colors, rainbowPeriod: lamp.field?.rainbowPeriod },
      field: { ...own.field, music: undefined, layers: [...layers, layerFromLook(look, choice, layers)] } }));
  }, [looks, block, choice]); // eslint-disable-line react-hooks/exhaustive-deps
  const missing = /^[123]d$/.test(tab) && !groups.jets.some(g => g.axes >= Number(tab[0])) ? `${tab[0]}D` : null;
  const note = useMemo(() => target && !onLamps ? hardwareNote(target, items) : null, [target?.id, onLamps, items]); // eslint-disable-line react-hooks/exhaustive-deps
  const optionsFor = look => ({ target: onLamps && look.motion ? null : lookTarget(look, target, groups, lights), onLamps: onLamps || !!look.lamps, lights: look.lamps ? null : lights, light: choice.light });

  const tryLook = (look, keep = false) => {
    const options = optionsFor(look);
    if (!options.target) return;
    try {
      const pattern = block ? blockPreview(addLayer(studio, block, look, choice), block, items, fixtures, `Trying: ${block.name} + ${look.name}`) : lookPreview(look, options, items, fixtures);
      if (useICANPreviewStore.getState().audition(pattern, { keep })) { setTrying(look.id); setProblem(''); }
    } catch (error) { setProblem(error.message); }
  };
  const point = look => {
    setOver(look);
    clearTimeout(timer.current);
    if (!playing && trying !== look.id) timer.current = setTimeout(() => tryLook(look), HOVER_MS);
  };
  const leave = () => clearTimeout(timer.current);
  useEffect(() => { if (!held) setTrying(null); }, [held]);
  // A new group or colour: show the same look again with it.
  useEffect(() => {
    const look = looks.find(l => l.id === trying);
    if (!look) return undefined;
    if (!block) { tryLook(look); return undefined; }
    const wait = setTimeout(() => tryLook(look, true), 60); // the amount slider sends many steps
    return () => clearTimeout(wait);
  }, [choice]); // eslint-disable-line react-hooks/exhaustive-deps

  // The look plays on while the camera is turned in the 3D view. Any button elsewhere (export,
  // another panel, the timeline) gets the real show back first.
  useEffect(() => {
    root.current?.focus?.({ preventScroll: true });
    const end = () => { clearTimeout(timer.current); useICANPreviewStore.getState().endAudition(); };
    const press = e => { if (!root.current?.contains(e.target) && e.target.closest?.('button, a, input, select, [role=button], [role=menuitem]')) end(); };
    const key = e => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', press, true); document.removeEventListener('keydown', key); end(); };
  }, []);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const pick = look => {
    const options = optionsFor(look);
    if (!options.target) return;
    clearTimeout(timer.current);
    useICANPreviewStore.getState().endAudition();
    onPick(look, options);
  };
  const option = g => <option key={g.id} value={g.id}>{g.name} · {g.count}</option>;
  const setLight = light => onChoice({ ...choice, light });
  const rainbow = choice.light?.colorMode === 'rainbow';
  const tip = problem || (playing ? 'The show is playing: pause it to see looks in the 3D view. Click adds one now.'
    : over ? over.hint : block ? 'Point at a look to see it mixed into this pattern. Click to add it.' : 'Point at a look to see it on your fountain. Click to add it.');

  return <section className="looks" role="dialog" aria-label={block ? 'Choose a layer' : 'Looks'} ref={root} tabIndex={-1}>
    <div className="looks-bar">
      {block ? <>
        <strong className="looks-layer" title={block.name}>Layer on “{block.name}”</strong>
        <MixButtons value={choice.mix} onChange={mix => onChoice({ ...choice, mix })} />
        <label>Amount <input type="range" min={0} max={100} value={choice.amount} aria-label="Amount of the new layer" onChange={e => onChoice({ ...choice, amount: Number(e.target.value) })} /><output>{choice.amount}%</output></label>
        {(lights || onLamps) && choice.mix !== 'cut' && <span className="looks-colours" role="group" aria-label="Layer colour">
          <button aria-pressed={!choice.color} onClick={() => onChoice({ ...choice, color: null })} title="Same colour as the pattern">Same</button>
          {COLOURS.map(([color, name]) => <button key={color} className="looks-swatch" style={{ background: color }} aria-label={name} title={name}
            aria-pressed={choice.color === color} onClick={() => onChoice({ ...choice, color })} />)}
        </span>}
      </> : <>
      <label>Who <select aria-label="Who plays the look" value={choice.groupId} onChange={e => onChoice({ ...choice, groupId: e.target.value })}>
        {!target && <option value="">Choose a group…</option>}
        {groups.jets.length > 0 && <optgroup label="Water">{groups.jets.map(option)}</optgroup>}
        {groups.lamps.length > 0 && <optgroup label="Lights only">{groups.lamps.map(option)}</optgroup>}
      </select></label>
      {!onLamps && groups.lamps.length > 0 && <label>Lights <select aria-label="Lights with the look" value={choice.lightGroupId} onChange={e => onChoice({ ...choice, lightGroupId: e.target.value })}>
        <option value="">No lights</option>{groups.lamps.map(option)}
      </select></label>}
      {(lights || onLamps) && <span className="looks-colours" role="group" aria-label="Light colour">
        <button aria-pressed={!choice.light} onClick={() => setLight(null)} title="Each look's own colour">Own</button>
        {COLOURS.map(([color, name]) => <button key={color} className="looks-swatch" style={{ background: color }} aria-label={name} title={name}
          aria-pressed={!rainbow && choice.light?.color === color} onClick={() => setLight({ color, colorMode: 'solid' })} />)}
        <button className="looks-swatch looks-rainbow" aria-label="Rainbow" title="Moving rainbow" aria-pressed={rainbow} onClick={() => setLight({ color: '#ff66cc', colorMode: 'rainbow' })} />
      </span>}
      </>}
      <span className="looks-tip" role="status">{over && !problem && !playing && <b>{over.name}: </b>}{tip}</span>
      {note && <span className="looks-valves" title={note.text}>ⓘ {note.short}</span>}
      {!block && <span className="looks-at">Adds at <b>{at}</b></span>}
      <button onClick={onClose} aria-label="Close looks">✕</button>
    </div>
    {!block && <div className="looks-tabs" role="tablist" aria-label="Kinds of looks">
      {LOOK_TABS.filter(([id]) => id !== 'mine' || everything.some(l => l.mine)).map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{name} <small>{id === 'all' ? everything.length : everything.filter(l => l.tab === id).length}</small></button>)}
      <input type="search" className="looks-find" aria-label="Find a look" placeholder="Find: wave, red, circle…" value={find} onChange={e => setFind(e.target.value)} />
      {missing && <span className="looks-note">This design has no {missing} nozzles. Add them in Site Design: choose the Nozzle tool, then {missing}.</span>}
    </div>}
    <div className="looks-list" ref={list}>
      {find.trim() && !looks.length && <p className="looks-note">No look has “{find.trim()}” in its name or text. Try another word, or press All.</p>}
      {!target && <p className="looks-note">This design has no water jets or lights that can play a pattern. Add them in Engineering first.</p>}
      {target && looks.map(look => {
        const can = !!optionsFor(look).target;
        return <button key={look.id} className={`look${trying === look.id ? ' on' : ''}`} disabled={!can} aria-label={look.name}
          title={can ? look.hint : look.lamps ? 'This look needs lights; this design has none.' : 'This look needs moving nozzles; this group has none.'}
          onPointerEnter={() => can && point(look)} onPointerLeave={leave} onFocus={() => can && point(look)} onBlur={leave} onClick={() => pick(look)}>
          <canvas data-look={look.id} aria-hidden="true" style={{ width: CARD_W, height: CARD_H }} />
          <span>{look.mine ? '★ ' : ''}{look.name}</span>
        </button>;
      })}
      <LookPictures looks={pictures} stage={stage} lampStage={lampStage} light={block ? null : choice.light} onLamps={onLamps} host={list} />
    </div>
  </section>;
}
