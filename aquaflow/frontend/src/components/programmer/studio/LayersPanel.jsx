// Layers of the selected pattern: the main wave and the looks mixed into it, each with how it
// mixes, how much, and (with lights) its colour. "Watch" loops this pattern in the 3D view
// while the settings change.
import { useEffect, useRef, useState } from 'react';
import useEngineeringStore from '../../../store/engineeringStore';
import { useICANPreviewStore } from '../../../store/icanPreviewStore';
import { MIXES, fieldKind } from '../../../show/patterns/wavePatterns';
import { MAX_LAYERS, blockLayers, layerLights, setLayers } from '../../../show/patterns/layers';
import { blockPreview } from '../../../show/patterns/looks';

/** How a layer mixes: three buttons. */
export function MixButtons({ value, onChange, label = 'How it mixes' }) {
  return <span className="layer-mix" role="group" aria-label={label}>
    {MIXES.map(([id, name, hint]) => <button key={id} aria-pressed={value === id} title={hint} onClick={() => onChange(id)}>{name}</button>)}
  </span>;
}

function Amount({ label, value, onChange, onRelease }) {
  return <label className="layer-amount"><input type="range" min={0} max={100} step={1} value={value} aria-label={label}
    onChange={e => onChange(Number(e.target.value))} onPointerUp={onRelease} onKeyUp={onRelease} onBlur={onRelease} />
    <output>{value}%</output></label>;
}

export default function LayersPanel({ studio, items, block, onLamps, playing, onChange, onAdd }) {
  const fixtures = useEngineeringStore(s => s.fixtures);
  const held = useICANPreviewStore(s => !!s.held);
  const [watching, setWatching] = useState(false);
  const [problem, setProblem] = useState('');
  const root = useRef(null), shown = useRef(false);
  // While a slider or the colour moves, only this pattern is worked out again; the show gets
  // the result once, on release (a large show takes about a second to compile).
  const [draft, setDraft] = useState(null); // { layers, mainAmount }
  const pending = useRef(null);
  const saved = { layers: blockLayers(block), mainAmount: block.water.field?.mainAmount ?? 100 };
  const { layers, mainAmount: main } = draft || saved;
  const coloured = onLamps || !!layerLights(block);

  // Play this pattern alone, and again with each change, without starting over.
  useEffect(() => {
    if (!watching) return undefined;
    const show = () => {
      try {
        const on = useICANPreviewStore.getState().audition(blockPreview(draft ? setLayers(studio, block, draft) : studio, block, items, fixtures), { keep: shown.current });
        shown.current = on; setProblem('');
        if (!on) setWatching(false);
      } catch (error) { setProblem(error.message); setWatching(false); }
    };
    if (!shown.current) { show(); return undefined; }
    const timer = setTimeout(show, 60);
    return () => clearTimeout(timer);
  }, [watching, draft, studio, items, fixtures]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!held) { shown.current = false; setWatching(false); } }, [held]);
  // Any button outside the pattern's own settings gets the real show back first.
  useEffect(() => {
    if (!watching) return undefined;
    const end = () => { shown.current = false; useICANPreviewStore.getState().endAudition(); };
    const press = e => { if (!root.current?.closest('.seq-inspector')?.contains(e.target) && e.target.closest?.('button, a, input, select, [role=button], [role=menuitem]')) end(); };
    document.addEventListener('pointerdown', press, true);
    return () => { document.removeEventListener('pointerdown', press, true); end(); };
  }, [watching]);

  // `live`: still moving. The release writes the last value, and nothing when nothing moved.
  const write = (next, live) => {
    if (live) { pending.current = next; setDraft(next); return; }
    pending.current = null; setDraft(null);
    onChange(s => setLayers(s, block, next));
  };
  const release = () => { if (pending.current) write(pending.current, false); };
  const now = () => pending.current || saved;
  // Choosing another pattern can close this panel before the colour field loses its focus.
  const releaseRef = useRef(release);
  releaseRef.current = release;
  useEffect(() => () => releaseRef.current(), []);
  const patch = (layer, p, live = false) => write({ ...now(), layers: now().layers.map(l => (l.id === layer.id ? { ...l, ...p } : l)) }, live);

  return <div className="layers" ref={root} role="group" aria-label="Layers">
    <div className="layers-head"><span className="seq-section">Layers</span>
      <button disabled={layers.length >= MAX_LAYERS} onClick={() => { release(); onAdd(); }} title="Mix another look into this pattern">＋ Add layer</button>
      <button onClick={() => setWatching(w => !w)} aria-pressed={watching} disabled={playing} title={playing ? 'Pause the show first' : 'Loop only this pattern in the 3D view while you change it'}>{watching ? '■ Stop' : '▶ Watch'}</button></div>
    {[...layers].reverse().map(layer => <div key={layer.id} className={`layer${layer.off ? ' off' : ''}`}>
      <div className="layer-head">
        <button aria-label={`${layer.off ? 'Show' : 'Hide'} ${layer.name}`} aria-pressed={!layer.off} title={layer.off ? 'This layer is off. Click to use it.' : 'Turn this layer off without deleting it'} onClick={() => patch(layer, { off: !layer.off })}>{layer.off ? '○' : '●'}</button>
        <b title={layer.name}>{layer.name}</b>
        {coloured && layer.mix !== 'cut' && <>
          {layer.color && <button title="Use the colour of the pattern" aria-label={`Pattern colour for ${layer.name}`} onClick={() => patch(layer, { color: null })}>↺</button>}
          <input type="color" aria-label={`Colour of ${layer.name}`} title={layer.color ? 'Light colour of this layer' : 'Same colour as the pattern. Click to choose another.'}
            className={layer.color ? '' : 'same'} value={layer.color || (layerLights(block) || block.water).color || '#4f8cff'}
            onChange={e => patch(layer, { color: e.target.value }, true)} onBlur={release} /></>}
        <button aria-label={`Remove ${layer.name}`} title="Remove this layer" onClick={() => write({ ...now(), layers: now().layers.filter(l => l.id !== layer.id) }, false)}>✕</button>
      </div>
      <MixButtons label={`How ${layer.name} mixes`} value={layer.mix} onChange={mix => patch(layer, { mix })} />
      <Amount label={`Amount of ${layer.name}`} value={layer.amount} onChange={amount => patch(layer, { amount }, true)} onRelease={release} />
    </div>)}
    {layers.length > 0 && <div className="layer main">
      <div className="layer-head"><b>{fieldKind(block.water.field?.kind).label}</b><small>main wave</small></div>
      <Amount label="Amount of the main wave" value={main} onChange={mainAmount => write({ ...now(), mainAmount }, true)} onRelease={release} />
    </div>}
    <p className="seq-hint">{problem || (layers.length >= MAX_LAYERS ? `A pattern can have ${MAX_LAYERS} layers.`
      : layers.length ? `The result stays between the pattern's lowest and highest ${onLamps ? 'brightness' : 'water'}.`
        : 'Put another look on top of this one, for example sparkle on a wave.')}
      {layers.length > 0 && block.lights && !layerLights(block) && ' The lights of this pattern keep their own curve.'}</p>
  </div>;
}
