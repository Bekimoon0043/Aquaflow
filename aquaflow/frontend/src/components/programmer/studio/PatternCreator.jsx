// Guided water / 1D / 2D / 3D creator with editable temporal curves, spatial paths,
// group timing, water and light layers. Assets open as independent remixes; custom types
// stay in the project and computer library and use the existing portable type format.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ORIGINS, PATHS, SHAPES, fieldGeometry, fieldLevel, shapeValue } from '../../../show/patterns/wavePatterns';
import { EXAMPLES, cleanType, exportTypes, importTypes, loadMyTypes, myTypes, saveMyTypes, saveTypeToProject, upsertType } from '../../../show/patterns/customPatterns';
import { jumps } from '../../../show/patterns/jumps';
import { defaultFieldGroups, fieldUnitRecipes, resizeBlock, updateFieldUnit, updateMotionUnit } from '../../../show/showBlocks';
import { MOTION_MODES, cleanMotion, motionAxesOf, motionPatternRecipes } from '../../../show/patterns/motionPatterns';
import { placementNote } from '../../../show/placePattern';
import MotionDesigner from './MotionDesigner';
import CurveGraph from './CurveGraph';
import { Choice, ColourControl, Slider, WavesNote } from './patternControls';
import { cssColour } from '../../../show/patterns/looks';
import { directionNames } from '../../../show/patterns/lineGeometry';
import { fitChanges, fitInfo } from '../../../show/patterns/fitPattern';
import { orderMembers } from '../../../show/showModel';
import { builderGroups, isJetItem, isLightItem, isWaterItem } from '../../../show/patterns/patternPresets';

const PREVIEW_JETS = 48;
const DRAW_POINTS = 9;

// A small triangle of jets (tip at the top) so every path previews like the real basin.
const previewMembers = (() => {
  const corners = [[0, -1], [1, 0.75], [-1, 0.75]];
  const out = [];
  for (let i = 0; i < PREVIEW_JETS; i++) {
    const u = (i / PREVIEW_JETS) * 3, k = Math.floor(u), t = u - k;
    const a = corners[k], b = corners[(k + 1) % 3];
    out.push({ id: `p${i}`, x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t });
  }
  return out;
})();

function resample(points) {
  return Array.from({ length: DRAW_POINTS }, (_, i) => {
    const time = i / (DRAW_POINTS - 1);
    return { time, value: Math.round(shapeValue({ shape: 'drawn', points }, time) * 100) / 100 };
  });
}

const PREVIEW_LIMIT = 60;
/** A group without a special order: along the line, or around the ring, as the ready-made looks do. */
const runOrder = group => (!group?.orderMode || group.orderMode === 'engineering' ? 'clockwise' : group.orderMode);
/** Real jets on the picture: centred, as wide as the picture allows. */
function picture(members) {
  const xs = members.map(m => Number(m.x) || 0), ys = members.map(m => Number(m.y) || 0);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const size = Math.max(1e-6, (Math.max(...xs) - Math.min(...xs)) / 2, (Math.max(...ys) - Math.min(...ys)) / 2);
  return members.map(m => ({ id: m.id, x: ((Number(m.x) || 0) - cx) / size, y: ((Number(m.y) || 0) - cy) / size }));
}

export function PatternPreview({ field, light, mode = 'water', members = null, order = 'clockwise' }) {
  const real = members?.length > 1 && members.length <= PREVIEW_LIMIT;
  const jets = useMemo(() => (real ? picture(members) : previewMembers), [real, members]);
  const [t, setT] = useState(1.2);
  useEffect(() => {
    let alive = true, last = performance.now(), handle;
    const raf = globalThis.requestAnimationFrame || (fn => setTimeout(() => fn(performance.now()), 50));
    const cancel = globalThis.cancelAnimationFrame || clearTimeout;
    const tick = now => { if (!alive) return; setT(v => (v + (now - last) / 1000) % 600); last = now; handle = raf(tick); };
    handle = raf(tick);
    return () => { alive = false; cancel(handle); };
  }, []);
  const geo = useMemo(() => fieldGeometry(jets, field, { ring: /clockwise/.test(order) }), [jets, order, field.origin, field.layers]); // eslint-disable-line react-hooks/exhaustive-deps
  const span = Math.max(4, field.period * 2);
  const local = 1.2 + (t % span);
  const levels = geo.map(g => fieldLevel({ ...field, ease: 0 }, g, local, local + 100));
  const W = 300, H = 120;
  const colour = i => cssColour(field, light, geo[i], local);
  return <div className="pc-preview">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={mode === 'light' ? 'Live preview of the lights' : 'Live preview of the jets'}>
      {jets.map((m, i) => {
        const cx = W / 2 + m.x * 120, cy = 58 + m.y * 46, h = levels[i] / 100 * 34;
        return <g key={m.id}>{mode === 'light'
          ? <circle cx={cx} cy={cy} r={3 + levels[i] / 28} fill={colour(i)} opacity={0.2 + levels[i] / 125} />
          : <><line x1={cx} x2={cx} y1={cy} y2={cy - h} stroke={colour(i)} strokeWidth="3" strokeLinecap="round" opacity={0.35 + levels[i] / 160} />
            <circle cx={cx} cy={cy} r="1.6" fill="#7f95a8" /></>}</g>;
      })}
    </svg>
    <small>{mode === 'light' ? 'Live light preview: dot size and opacity show brightness and colour' : real ? `Live preview: your ${jets.length} jets — taller line = higher water` : `Live preview: ${PREVIEW_JETS} jets around a triangle (tip at the top) — taller line = higher water`}</small>
  </div>;
}

const EXAMPLE_FOR_KIND = { rolling: 'Rolling wave', travelling: 'Travelling wave', seesaw: 'See-saw', swell: 'Grand swell',
  sweep: 'Converge & split', crossing: 'Crossing waves', stadium: 'Stadium wave', finale: 'Rainbow finale' };

/** The pattern creator's version of a block: custom blocks as they are, ready-made ones as their recipe. */
export function creatorTypeFromBlock(block) {
  const w = block.water.field || {}, lights = block.lights;
  const lamp = lights?.field || w; // a wave on lamps keeps its colours itself
  const light = { color: lights?.color || block.water.color, colorMode: lamp.colorMode, colors: lamp.colors, rainbowPeriod: lamp.rainbowPeriod, low: lights?.field?.low, high: lights?.field?.high };
  if (block.motion) return cleanType({ name: block.name, patternKind: 'motion', axes: block.motion.motion?.axes || 1,
    field: { ...(block.motion.field || w), layers: w.layers, mainAmount: w.mainAmount }, motion: block.motion.motion, light });
  if (w.kind === 'custom') return cleanType({ name: block.name, field: w, light });
  const example = EXAMPLES.find(x => x.name === EXAMPLE_FOR_KIND[w.kind]) || EXAMPLES[1];
  const same = {};
  for (const k of ['period', 'crests', 'width', 'origin', 'direction', 'block', 'drift', 'low', 'high', 'lowFar', 'highFar', 'stairs', 'accel', 'offset', 'ease', 'layers', 'mainAmount']) if (w[k] !== undefined) same[k] = w[k];
  if (w.kind === 'swell') same.spread = (Number(w.lag) || 0) / Math.max(0.2, Number(w.period) || 5);
  if (w.kind === 'sweep' || w.kind === 'stadium') delete same.crests;
  return cleanType({ name: block.name, field: { ...example.field, ...same }, light: { ...example.light, ...light } });
}

/** Open any portable asset as an independent, editable creator template. */
export function creatorTypeFromAsset(asset) {
  const recipes = asset.recipes || [];
  const motion = recipes.find(r => r.effect === 'motion');
  const water = recipes.find(r => ['water', 'motion-water'].includes(r.role)) || recipes.find(r => r.effect === 'field') || recipes[0];
  const lights = recipes.find(r => r.role === 'lights');
  if (motion || water?.attribute === 'motion_angle') {
    const source = motion || water;
    return cleanType({ name: asset.name, patternKind: 'motion', axes: source.motion?.axes || 1,
      field: source.field || { shape: 'drawn', points: source.envelope, path: 'around', period: source.duration / Math.max(1, source.cycles || 1), low: 35, high: 100, ease: 0 },
      motion: source.motion || { axes: 1, amplitudeDeg: 45, centreDeg: 0 }, light: { color: lights?.color || asset.color } });
  }
  if (water?.effect === 'field') return creatorTypeFromBlock({ name: asset.name, water, lights });
  const points = water?.envelope || [{ time: 0, value: 1 }, { time: 1, value: 1 }];
  return cleanType({ name: asset.name, field: { shape: 'drawn', points, path: 'together', period: water?.duration || asset.duration,
    low: 0, high: water?.intensity || 100, ease: 0 }, light: { color: lights?.color || asset.color } });
}

export default function PatternCreator({ studio, items, start = 0, editBlock = null, asset = null, place = null, onChange, onAdded, onClose, onExportFile }) {
  const startsOnJumpingJets = () => {
    const ids = new Set(defaultFieldGroups(studio, items).water?.memberFixtureIds || []);
    return items.some(i => ids.has(i.id) && jumps(i));
  };
  const initial = editBlock ? creatorTypeFromBlock(editBlock) : asset ? creatorTypeFromAsset(asset) : cleanType({ name: 'My pattern', field: { shape: 'sine', path: 'around', ...(startsOnJumpingJets() ? { jump: true } : {}) } });
  const [type, setType] = useState(initial);
  const [farEnd, setFarEnd] = useState(initial.field.lowFar !== undefined && (initial.field.lowFar !== initial.field.low || initial.field.highFar !== initial.field.high));
  const [note, setNote] = useState('');
  const [library, setLibrary] = useState(() => myTypes(studio));
  const importRef = useRef(null);
  const f = type.field, L = type.light;
  const set = patch => setType(t => cleanType({ ...t, field: { ...t.field, ...patch } }));
  const setLight = patch => setType(t => cleanType({ ...t, light: { ...t.light, ...patch } }));
  const effective = farEnd ? f : { ...f, lowFar: f.low, highFar: f.high, stairs: 0 };
  const [groupId, setGroupId] = useState(() => editBlock?.motion?.groupId || editBlock?.water?.groupId || defaultFieldGroups(studio, items).water?.id || '');
  const [lightGroupId, setLightGroupId] = useState(() => editBlock?.lights?.groupId || defaultFieldGroups(studio, items).lights?.id || '');
  const [duration, setDuration] = useState(editBlock?.duration || 15);
  const [includeLights, setIncludeLights] = useState(() => !!editBlock?.lights || !!defaultFieldGroups(studio, items).lights);
  const allGroups = builderGroups(studio, items), byId = new Map(items.map(i => [i.id, i]));
  const membersOf = group => (group?.memberFixtureIds || []).map(id => byId.get(id)).filter(Boolean);
  const waterGroups = allGroups.filter(g => { const m = membersOf(g); return m.every(isWaterItem) && m.some(isJetItem); });
  const lightGroups = allGroups.filter(g => { const m = membersOf(g); return m.length && m.every(isLightItem); });
  const axes = type.patternKind === 'motion' ? type.motion?.axes || 1 : 0;
  const motionGroups = waterGroups.filter(g => { const m = membersOf(g); return m.every(item => motionAxesOf(item) >= axes); });
  const targetGroup = allGroups.find(g => g.id === groupId);
  const targetMembers = membersOf(targetGroup);
  const setMode = id => {
    if (id === 'water') { setType(t => cleanType({ ...t, patternKind: 'water', motion: undefined })); return; }
    const nextAxes = MOTION_MODES.find(m => m.id === id)?.axes || 1;
    setType(t => cleanType({ ...t, patternKind: 'motion', motion: cleanMotion({ ...t.motion, axes: nextAxes }, nextAxes) }, nextAxes));
    if (!motionGroups.some(g => g.id === groupId && membersOf(g).every(item => motionAxesOf(item) >= nextAxes))) {
      const next = allGroups.find(g => { const m = membersOf(g); return m.length && m.every(item => isWaterItem(item) && motionAxesOf(item) >= nextAxes); });
      if (next) setGroupId(next.id);
    }
  };

  const onLamps = !axes && lightGroups.some(g => g.id === groupId);
  // The jets in the order the pattern will run over them.
  const edited = editBlock?.motion || editBlock?.water;
  const order = (edited && groupId === edited.groupId && edited.order) || runOrder(targetGroup);
  const pictured = useMemo(() => orderMembers(targetMembers.filter(i => isJetItem(i) || isLightItem(i)).map(i => i.id), items, order), [groupId, items, order]); // eslint-disable-line react-hooks/exhaustive-deps
  const load = example => { setType(cleanType({ ...example, field: EXAMPLES.includes(example) ? { ...example.field, ...fitChanges(example.field, fitInfo(pictured)) } : example.field })); setFarEnd(example.field.lowFar !== undefined && example.field.lowFar !== example.field.low); setNote(`Loaded “${example.name}” — change any piece to make it yours.`); };
  const add = () => {
    const motionMode = type.patternKind === 'motion';
    const selected = allGroups.find(g => g.id === groupId);
    if (!selected || !(motionMode ? motionGroups : [...waterGroups, ...lightGroups]).some(g => g.id === groupId)) {
      setNote(motionMode ? `Choose a compatible ${axes}D moving-nozzle group.` : 'Choose a group of jets or lights for this pattern.'); return;
    }
    const lightGroup = includeLights && !onLamps ? allGroups.find(g => g.id === lightGroupId) : null;
    // A pattern on lamps keeps its colours itself; on jets they belong to the matching lights.
    const field = onLamps ? { ...effective, colorMode: L.colorMode, colors: L.colors, rainbowPeriod: L.rainbowPeriod } : effective;
    if (editBlock) {
      onChange(s => {
        const patch = { name: type.name, field: { layers: undefined, mainAmount: undefined, ...field }, groupId, lightGroupId: lightGroup?.id || null,
          light: { color: L.color, low: L.low, high: L.high, colorMode: L.colorMode, colors: L.colors, rainbowPeriod: L.rainbowPeriod } };
        let updated = editBlock.motion ? updateMotionUnit(s, editBlock, { ...patch, motion: type.motion, order })
          : updateFieldUnit(s, editBlock, { ...patch, kind: 'custom', order });
        if (lightGroup && !editBlock.lights) {
          const addedLight = fieldUnitRecipes({ kind: 'custom', start: editBlock.start, duration, name: type.name, waterGroupId: null,
            lightGroupId: lightGroup.id, field: effective, light: L, order, unitId: editBlock.unitId });
          updated = { ...updated, recipes: [...updated.recipes, ...addedLight.recipes] };
        }
        const missing = [selected, lightGroup].filter(g => g && !s.groups.some(x => x.id === g.id)).map(({ source, quick, ...g }) => g);
        updated = { ...updated, groups: [...updated.groups, ...missing] };
        return resizeBlock(updated, editBlock, duration);
      });
      setNote('Pattern updated'); return;
    }
    const spot = place?.(selected, lightGroup, duration);
    if (spot) start = spot.start;
    const made = motionMode ? motionPatternRecipes({ start, duration, name: type.name, groupId, lightGroupId: lightGroup?.id,
      field: effective, motion: type.motion, light: L, order })
      : fieldUnitRecipes({ kind: 'custom', start, duration, name: type.name, field,
        waterGroupId: groupId, lightGroupId: lightGroup?.id, light: L, order });
    const missing = [selected, lightGroup].filter(g => g && !studio.groups.some(x => x.id === g.id)).map(({ source, quick, ...g }) => g);
    onChange(s => ({ ...s, groups: [...s.groups, ...missing], recipes: [...s.recipes, ...made.recipes] }));
    onAdded?.(made.unitId);
    setNote(spot ? placementNote(type.name, spot) : `Added “${type.name}” to the timeline at ${start.toFixed(1)} s`);
  };
  const save = () => {
    const clean = cleanType({ ...type, field: effective, lamps: onLamps });
    onChange(s => saveTypeToProject(s, clean));
    const lib = upsertType(loadMyTypes(), clean); saveMyTypes(lib);
    setLibrary([...myTypes({ presets: [...(studio.presets || []).filter(p => !(p.kind === 'field-type' && p.name === clean.name)), { ...clean, kind: 'field-type' }] })]);
    setNote(`Saved “${clean.name}” to My patterns — it is now in + Add pattern`);
  };
  const exportAll = () => {
    const list = library.length ? library : [cleanType({ ...type, field: effective })];
    onExportFile(`${list.length === 1 ? list[0].name.replace(/\W+/g, '_') : 'my_pattern_types'}.aqtypes.json`, exportTypes(list));
    setNote(`Exported ${list.length} pattern type${list.length === 1 ? '' : 's'}`);
  };
  const importFile = async file => {
    if (!file) return;
    try {
      const text = typeof file.text === 'function' ? await file.text() : await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsText(file); });
      const incoming = importTypes(text);
      const lib = incoming.reduce(upsertType, loadMyTypes()); saveMyTypes(lib);
      onChange(s => incoming.reduce(saveTypeToProject, s));
      setLibrary(myTypes({ presets: [...(studio.presets || []), ...incoming.map(t => ({ ...t, kind: 'field-type' }))] }));
      setNote(`Imported ${incoming.length} pattern type${incoming.length === 1 ? '' : 's'}`);
    } catch (error) { setNote(error.message); }
  };

  return <div className="pc" role="dialog" aria-label="Pattern creator">
    <header className="pc-head">
      <strong>✎ {editBlock ? 'Edit pattern' : asset ? 'Customize pattern asset' : 'Create pattern'}</strong>
      <label className="pc-name"><span>Name</span><input value={type.name} onChange={e => setType(t => ({ ...t, name: e.target.value }))} aria-label="Pattern name" /></label>
      <label className="pc-name"><span>Start from</span>
        <select aria-label="Start from" value="" onChange={e => { const x = [...EXAMPLES, ...library].find(t => t.id === e.target.value); if (x) load(x); }}>
          <option value="">— a blank or an example —</option>
          <optgroup label="How the Lebu patterns are made">{EXAMPLES.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
          {library.length > 0 && <optgroup label="My patterns">{library.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>}
        </select></label>
      <span className="sp-grow" />
      <button onClick={onClose} aria-label="Close pattern creator">✕</button>
    </header>
    <div className="pc-body">
      <div className="pc-steps">
        <section className="pc-pattern-mode"><h4>Pattern type</h4>
          <Choice label="Pattern type" value={axes ? `${axes}d` : 'water'} onChange={setMode} options={MOTION_MODES.map(m => [m.id, m.label, m.hint])} />
          <p className="pc-hint">Start with a simple look, then change any curve, path, group or timing value. Nothing is locked after you add it.</p>
          <div className="pc-targets">
            <label className="pc-field"><span>{axes ? `${axes}D nozzle group` : 'Jets or lights'}</span><select aria-label="Pattern target group" value={groupId} onChange={e => setGroupId(e.target.value)}>
              <option value="">Choose a group…</option>{(axes ? motionGroups : waterGroups).map(g => <option key={g.id} value={g.id}>{g.name} · {membersOf(g).length}</option>)}
              {!axes && lightGroups.length > 0 && <optgroup label="Lights only">{lightGroups.map(g => <option key={g.id} value={g.id}>{g.name} · {membersOf(g).length}</option>)}</optgroup>}
            </select></label>
            <label className="pc-field"><span>Pattern length</span><input type="number" min={1} max={120} step={0.5} value={duration} onChange={e => setDuration(Math.max(1, Math.min(120, Number(e.target.value) || 1)))} aria-label="Pattern length value" /></label>
          </div>
        </section>
        {axes > 0 && <MotionDesigner motion={type.motion} field={f} duration={duration} members={pictured} order={order} onMotion={motion => setType(t => cleanType({ ...t, motion }))} onField={set} onDuration={setDuration} />}
        {!axes && <>
        <section><h4>1 · How one jet moves</h4>
          <Choice label="Shape" options={SHAPES} value={f.shape} onChange={shape => set(shape === 'drawn' && !f.points ? { shape, points: resample(undefined) } : { shape })} />
          <CurveGraph field={f} onDraw={points => set({ points })} />
          {f.shape === 'drawn' && <p className="pc-hint">Drag the dots up and down to draw the movement of one jet during one cycle.</p>}
          {['bump', 'pulse', 'triangle'].includes(f.shape) && <Slider label="Crest width" value={f.width} min={0.02} max={0.5} step={0.01} onChange={width => set({ width })}
            hint={f.shape === 'triangle' ? 'Half the base of the pointed crest, as a part of the cycle (0.5 = straight up and down with no flat part)' : 'How long the jet stays up, as a part of the cycle'} />}
          {f.shape === 'rise-fall' && <Slider label="Rise time" value={f.rise} min={0.03} max={0.6} step={0.01} onChange={rise => set({ rise })} hint="Part of the cycle used to rise; the rest is the slow fall" />}
        </section>
        <section><h4>2 · How it spreads across the jets</h4>
          <Choice label="Path" options={PATHS} value={f.path} onChange={path => set({ path })} />
          {['around', 'from-point'].includes(f.path) && <Slider label="Waves" value={f.crests} min={f.path === 'from-point' ? 0.25 : 1} max={12} step={f.path === 'from-point' ? 0.01 : 1} onChange={crests => set({ crests })} hint="How many crests are on the jets at the same time" />}
          <WavesNote field={{ ...f, kind: 'custom' }} members={pictured} className="pc-hint" />
          {f.path === 'from-point' && <label className="pc-check"><input type="checkbox" checked={!!f.inward} onChange={e => set({ inward: e.target.checked })} /> Run inwards, to the starting point</label>}
          {f.path === 'around' && <label className="pc-field"><span>Direction</span><select aria-label="Direction" value={f.direction} onChange={e => set({ direction: Number(e.target.value) })}>{directionNames(pictured, order).map((name, k) => <option key={k} value={k ? -1 : 1}>{name}</option>)}</select></label>}
          {['from-point', 'together'].includes(f.path) && <label className="pc-field"><span>Starts from</span><select aria-label="Starts from" value={f.origin} onChange={e => set({ origin: e.target.value })}>{ORIGINS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>}
          {f.path === 'together' && <Slider label="Delay to the far end" value={f.spread} min={0} max={1} step={0.01} onChange={spread => set({ spread })} hint="0 = every jet exactly together; higher = the far end follows a little later" />}
          {f.path === 'alternate' && <><Slider label="Jets per block" value={f.block} min={1} max={20} onChange={block => set({ block })} />
            <Slider label="Drift" value={f.drift} min={0} max={60} step={0.5} suffix="s" onChange={drift => set({ drift })} hint="Seconds for the blocks to move one step around (0 = they stay in place)" /></>}
          {f.path === 'random' && <Slider label="Shuffle (another random order)" value={f.seed || 0} min={0} max={99} onChange={seed => set({ seed })} hint="Deals the random moments again: every number is another order" />}
          <Slider label="Jets per group" value={f.group} min={1} max={20} onChange={group => set({ group })} hint="Neighbouring jets that move exactly together (1 = every jet on its own)" />
          <label className="pc-check"><input type="checkbox" checked={f.opposite} onChange={e => set({ opposite: e.target.checked })} /> Every other {f.group > 1 ? 'group' : 'jet'} opposite (one rises while the next falls)</label>
        </section>
        <section><h4>3 · Timing</h4>
          <Slider label={f.motion === 'there-and-back' ? 'Seconds there and back' : 'Seconds per cycle'} value={f.period} min={0.5} max={30} step={0.1} suffix="s" onChange={period => set({ period })} />
          <Slider label="Start point in the cycle" value={Math.min(f.offset || 0, f.period)} min={0} max={f.period} step={0.05} suffix="s" onChange={offset => set({ offset })} hint="Where in its cycle the movement is when the pattern starts" />
          <Choice label="Motion" value={f.motion} onChange={motion => set({ motion })} options={[['repeat', 'Repeat', 'The movement repeats every cycle'], ['there-and-back', 'There and back', 'Runs to the far end, then comes back']]} />
          <label className="pc-check"><input type="checkbox" checked={f.bothWays} onChange={e => set({ bothWays: e.target.checked })} /> Both directions at once (crossing)</label>
          <label className="pc-check"><input type="checkbox" checked={f.grow} onChange={e => set({ grow: e.target.checked, accel: e.target.checked && !f.accel ? 0.00375 : f.accel })} /> Build up (grows taller and faster, then settles)</label>
        </section>
        </>}
        <section><h4>{axes ? 'Water layer' : onLamps ? '4 · Brightness' : '4 · Water height'}</h4>
          <Slider label="Lowest" value={f.low} min={0} max={100} suffix="%" onChange={low => set({ low })} />
          <Slider label="Highest" value={f.high} min={0} max={100} suffix="%" onChange={high => set({ high })} />
          {!axes && !onLamps && <label className="pc-check"><input type="checkbox" checked={!!f.jump} onChange={e => set({ jump: e.target.checked, ...(e.target.checked ? { high: 100, highFar: 100 } : {}) })} /> Jump: jumping jets cut the water into leaps</label>}
          {!axes && !onLamps && f.jump && <Slider label="Length of each leap" value={f.jumpShare ?? 40} min={5} max={95} step={5} suffix="%" onChange={jumpShare => set({ jumpShare })} />}
          <label className="pc-check"><input type="checkbox" checked={farEnd} onChange={e => { setFarEnd(e.target.checked); if (e.target.checked && f.lowFar === undefined) set({ lowFar: f.low, highFar: f.high, stairs: 0 }); }} /> Different height at the far end (slope or stairs)</label>
          {farEnd && <><Slider label="Lowest at far end" value={f.lowFar ?? f.low} min={0} max={100} suffix="%" onChange={lowFar => set({ lowFar })} />
            <Slider label="Highest at far end" value={f.highFar ?? f.high} min={0} max={100} suffix="%" onChange={highFar => set({ highFar })} />
            <Slider label="Stair steps (0 = smooth slope)" value={f.stairs ?? 0} min={0} max={12} onChange={stairs => set({ stairs })} /></>}
        </section>
        <section><h4>{axes ? 'Light layer (optional)' : '5 · Lights'}</h4>
          {onLamps && <ColourControl value={L} onChange={setLight} />}
          {!onLamps && <label className="pc-check"><input type="checkbox" checked={includeLights} onChange={e => setIncludeLights(e.target.checked)} /> Include a matching light pattern</label>}
          {includeLights && !onLamps && <>
          <label className="pc-field"><span>Light group</span><select aria-label="Pattern light group" value={lightGroupId} onChange={e => setLightGroupId(e.target.value)}>
            <option value="">No light group</option>{lightGroups.map(g => <option key={g.id} value={g.id}>{g.name} · {membersOf(g).length}</option>)}</select></label>
          <ColourControl value={L} onChange={setLight} />
          <Slider label="Lights lowest" value={L.low} min={0} max={100} suffix="%" onChange={low => setLight({ low })} />
          <Slider label="Lights highest" value={L.high} min={0} max={100} suffix="%" onChange={high => setLight({ high })} />
          </>}
        </section>
      </div>
      <aside className="pc-side">
        <PatternPreview field={effective} light={L} mode={onLamps ? 'light' : 'water'} members={pictured} order={order} />
        <div className="pc-actions">
          <button className="sp-primary" onClick={add}>{editBlock ? 'Update pattern' : '+ Add to timeline'}</button>
          <button onClick={save} title="Keep this pattern type in this project and on this computer">★ Save as my pattern</button>
          <button onClick={exportAll} title="Save your pattern types to a file">⤓ Export types</button>
          <button onClick={() => importRef.current?.click()} title="Add pattern types from a file">⤒ Import types</button>
          <input ref={importRef} type="file" accept=".json,application/json" hidden aria-label="Import pattern types file" onChange={e => { importFile(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        {note && <p className="pc-note" role="status">{note}</p>}
      </aside>
    </div>
  </div>;
}
