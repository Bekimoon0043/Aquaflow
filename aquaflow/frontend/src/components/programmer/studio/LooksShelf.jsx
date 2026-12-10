// The looks shelf: every ready-made wave and "My pattern" as a moving picture of this
// fountain's own jets. Point at one and it plays in the 3D view; click and it is placed at
// the playhead. It lies over the timeline lanes, so the 3D view stays free.
import { useEffect, useMemo, useRef, useState } from 'react';
import useEngineeringStore from '../../../store/engineeringStore';
import { useICANPreviewStore } from '../../../store/icanPreviewStore';
import { drawLook, hardwareNote, lookList, lookPreview, lookStage, lookTarget } from '../../../show/patterns/looks';

const CARD_W = 128, CARD_H = 66, FRAME_MS = 66, HOVER_MS = 140;
const COLOURS = [['#4f8cff', 'Blue'], ['#35d0c0', 'Turquoise'], ['#ffffff', 'White'], ['#ffb347', 'Amber'], ['#ff3b30', 'Red'], ['#ff4fd8', 'Pink']];

function LookPictures({ looks, stage, light, onLamps, host }) {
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
        drawLook(ctx, stage, look, { t, width: CARD_W, height: CARD_H, light, onLamps });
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
  }, [looks, stage, light, onLamps, host]);
  return null;
}

/**
 * `choice`: { groupId, lightGroupId ('' = none), light: null | { color, colorMode } }, kept by the timeline.
 * `onPick(look, { target, onLamps, lights, light })` places the look.
 */
export default function LooksShelf({ studio, items, groups, choice, onChoice, at, playing, onPick, onClose }) {
  const fixtures = useEngineeringStore(s => s.fixtures);
  const looks = useMemo(() => lookList(studio), [studio.presets]); // eslint-disable-line react-hooks/exhaustive-deps
  const [over, setOver] = useState(null);
  const [trying, setTrying] = useState(null);
  const [problem, setProblem] = useState('');
  const root = useRef(null), list = useRef(null), timer = useRef(null);
  const held = useICANPreviewStore(s => !!s.held);

  const onLamps = groups.lamps.some(g => g.id === choice.groupId);
  const target = [...groups.jets, ...groups.lamps].find(g => g.id === choice.groupId) || null;
  const lights = onLamps ? null : groups.lamps.find(g => g.id === choice.lightGroupId) || null;
  const stage = useMemo(() => lookStage(target, items), [target?.id, items, studio.groups]); // eslint-disable-line react-hooks/exhaustive-deps
  const note = useMemo(() => target && !onLamps ? hardwareNote(target, items) : null, [target?.id, onLamps, items]); // eslint-disable-line react-hooks/exhaustive-deps
  const optionsFor = look => ({ target: onLamps && look.motion ? null : lookTarget(look, target, groups), onLamps, lights, light: choice.light });

  const tryLook = look => {
    const options = optionsFor(look);
    if (!options.target) return;
    try {
      if (useICANPreviewStore.getState().audition(lookPreview(look, options, items, fixtures))) { setTrying(look.id); setProblem(''); }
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
  useEffect(() => { const look = looks.find(l => l.id === trying); if (look) tryLook(look); }, [choice]); // eslint-disable-line react-hooks/exhaustive-deps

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
    : over ? over.hint : 'Point at a look to see it on your fountain. Click to add it.');

  return <section className="looks" role="dialog" aria-label="Looks" ref={root} tabIndex={-1}>
    <div className="looks-bar">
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
      <span className="looks-tip" role="status">{over && !problem && !playing && <b>{over.name}: </b>}{tip}</span>
      {note && <span className="looks-valves" title={note.text}>ⓘ {note.short}</span>}
      <span className="looks-at">Adds at <b>{at}</b></span>
      <button onClick={onClose} aria-label="Close looks">✕</button>
    </div>
    <div className="looks-list" ref={list}>
      {!target && <p className="looks-note">This design has no water jets or lights that can play a pattern. Add them in Engineering first.</p>}
      {target && looks.map(look => {
        const can = !!optionsFor(look).target;
        return <button key={look.id} className={`look${trying === look.id ? ' on' : ''}`} disabled={!can} aria-label={look.name}
          title={can ? look.hint : 'This look needs moving nozzles; this group has none.'}
          onPointerEnter={() => can && point(look)} onPointerLeave={leave} onFocus={() => can && point(look)} onBlur={leave} onClick={() => pick(look)}>
          <canvas data-look={look.id} aria-hidden="true" style={{ width: CARD_W, height: CARD_H }} />
          <span>{look.mine ? '★ ' : ''}{look.name}</span>
        </button>;
      })}
      <LookPictures looks={looks} stage={stage} light={choice.light} onLamps={onLamps} host={list} />
    </div>
  </section>;
}
