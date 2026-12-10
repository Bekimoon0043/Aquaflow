import { COLOR_MODES, usesColours, usesColourSpeed } from '../../../show/patterns/wavePatterns';
import { fitInfo, mostWaves } from '../../../show/patterns/fitPattern';

const START_COLOURS = ['#1f4dff', '#ff3bd0', '#1fe0c8'];
/**
 * Light colours of a pattern: how they move, which colours, and how fast.
 * `onChange(patch, live)`: live = the colour picker or slider is still moving.
 */
export function ColourControl({ value, onChange, label = 'Light colour', className = 'pc-field' }) {
  const mode = value.colorMode || 'solid', colours = value.colors?.length ? value.colors : START_COLOURS;
  const speed = value.rainbowPeriod ?? 10;
  const setOne = (k, hex) => colours.map((c, i) => (i === k ? hex : c));
  const pick = (aria, hex, patch) => <input type="color" key={aria} aria-label={aria} value={hex} onChange={e => onChange(patch(e.target.value), true)} onBlur={e => onChange(patch(e.target.value), false)} />;
  return <>
    <label className={className}><span>Colours</span><select aria-label="Colour mode" value={mode} title={COLOR_MODES.find(([id]) => id === mode)?.[2]}
      onChange={e => onChange({ colorMode: e.target.value, ...(usesColours(e.target.value) && !value.colors?.length ? { colors: colours } : {}) }, false)}>
      {COLOR_MODES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
    {mode === 'solid' && <label className={className}><span>Colour</span>{pick(label, value.color || '#4f8cff', color => ({ color }))}</label>}
    {usesColours(mode) && <div className={className}><span>{mode === 'height' ? 'From low to high' : 'Your colours, in order'}</span><span className="colour-list">
      {colours.map((c, k) => pick(`Sequence colour ${k + 1}`, c, hex => ({ colors: setOne(k, hex) })))}
      <button type="button" onClick={() => onChange({ colors: [...colours, '#ffffff'] }, false)} disabled={colours.length >= 6} aria-label="Add colour" title="Add a colour">+</button>
      <button type="button" onClick={() => onChange({ colors: colours.slice(0, -1) }, false)} disabled={colours.length <= 2} aria-label="Remove colour" title="Remove the last colour">−</button></span></div>}
    {usesColourSpeed(mode) && <label className={className}><span>{speed > 0 ? `One round in ${speed} s` : 'The colours stand still'}</span>
      <input type="range" min={0} max={60} step={1} value={speed} aria-label="Seconds for one round of the colours"
        onChange={e => onChange({ rainbowPeriod: Number(e.target.value) }, true)} onPointerUp={e => onChange({ rainbowPeriod: Number(e.target.value) }, false)} onKeyUp={e => onChange({ rainbowPeriod: Number(e.target.value) }, false)} /></label>}
  </>;
}

/** Too many waves for this number of jets: the water only blinks. */
export function WavesNote({ field, members, className = 'seq-hint seq-warn' }) {
  const most = mostWaves(field, fitInfo(members));
  if (most === null || !(Number(field.crests) > most + 0.01)) return null;
  return <p className={className}>{members.length} jets are few for {field.crests} waves: the wave may blink instead of travel. Up to {most} {most === 1 ? 'is' : 'are'} easy to see.</p>;
}

export function Slider({ label, value, min, max, step = 1, suffix = '', onChange, hint }) {
  return <label className="pc-field" title={hint}><span>{label}</span>
    <span className="pc-num"><input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} aria-label={label} />
      <input type="number" min={min} max={max} step={step} value={value} aria-label={`${label} value`}
        onChange={e => { const v = Number(e.target.value); if (e.target.value !== '' && v >= min && v <= max) onChange(v); }} />
      {suffix && <small>{suffix}</small>}</span></label>;
}

export function Choice({ options, value, onChange, label }) {
  return <div className="pc-choices" role="radiogroup" aria-label={label}>
    {options.map(([id, title, hint]) => <button key={id} role="radio" aria-checked={value === id} className={value === id ? 'on' : ''}
      onClick={() => onChange(id)} title={hint}><b>{title}</b><small>{hint}</small></button>)}
  </div>;
}
