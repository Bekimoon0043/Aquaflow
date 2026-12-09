// Beat pad — make a pattern by ticking the beats of the bar. Each column is one beat
// (1 · 2 · 3 · 4), each row is a group of jets or lights; the column under the music lights
// up as the song plays, so the pattern is made by watching the beats move.
import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveMembers } from '../../../show/showModel';
import { QUICK_LIGHTS, QUICK_WATER, builderGroups, isLightItem, isWaterItem } from '../../../show/patterns/patternPresets';
import { designGroups, readFountainDesign } from '../../../show/generator/fountainDesign';
import { grid } from '../../../music/beatSync';
import { useSongBeats } from '../../../music/musicSync';
import { useMusicLanes } from './MusicLanes';
import { DEFAULT_METER, applyMeter } from '../../../music/musicMeter';
import { songAnalysis } from '../../../music/deepMerge';
import {
  BEAT_MOVES, COLOR_SETS, COLOR_STEPS, MAX_ROW_COLORS, RHYTHMS, STEP_FULL, STEP_SOFT, rowColors, stepColorIndex, barAt, barStart, beatPosition, beatUnit, buildBeatUnit, clipEstimate,
  loopSeconds, loopsFor, newBeatSpec, newRow, reshapeSpec, rhythmSteps, rowLevel, rowNotes, stepCount, stepSeconds,
} from '../../../music/beatPattern';
import './beatPad.css';

const mod = (a, b) => ((a % b) + b) % b;
const r3 = v => Math.round(v * 1000) / 1000;
const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const LOOPS = [1, 2, 4, 8, 16, 32];

/** The show's beat grid: the song's (with the user's meter) or the tempo map's (120 BPM by default). */
export function useBeatGrid(studio) {
  const beats = useSongBeats();
  const cached = useMusicLanes().analysis;
  const raw = beats.analysis || cached;
  const song = useMemo(() => (raw ? applyMeter(songAnalysis(raw), studio.meter) : null), [raw, studio.meter]);
  const g = useMemo(() => {
    const fromSong = song ? grid(song) : null;
    if (fromSong) return { ...fromSong, fromSong: true };
    const bpm = Number(studio.tempo?.[0]?.bpm) >= 20 ? Number(studio.tempo[0].bpm) : 120;
    const beatSec = 60 / bpm, barSec = beatSec * 4;
    return { bpm, beatSec, barSec, beatsPerBar: 4, barOrigin: mod(Number(studio.tempo?.[0]?.time) || 0, barSec), fromSong: false };
  }, [song, studio.tempo]);
  return { g, song, beats };
}

/** 1 · 2 · 3 · 4 — the beat of the bar under the playhead. */
export function BeatCounter({ g, time, bar: showBar = true }) {
  const pos = beatPosition(time, g);
  return <span className="bp-counter" role="img" aria-label={`Bar ${pos.bar}, beat ${pos.beat + 1} of ${g.beatsPerBar}`} title={`Bar ${pos.bar} · beat ${pos.beat + 1} of ${g.beatsPerBar} · ${Math.round(g.bpm)} BPM`}>
    {showBar && <small>BAR {pos.bar}</small>}
    {Array.from({ length: g.beatsPerBar }, (_, i) => <i key={i} className={`${i === pos.beat ? 'now' : ''}${i === 0 ? ' one' : ''}`}>{i + 1}</i>)}
  </span>;
}

/** The counter for a transport bar: shown once the song's beats are known. */
export function TransportBeat({ studio, time }) {
  const { g } = useBeatGrid(studio);
  return g.fromSong ? <BeatCounter g={g} time={time} /> : null;
}

const NEXT_COLOR = ['#4f8cff', '#ff2bd0', '#19e68c', '#ffc21a'];

export default function BeatPad({ studio, items, time = 0, playing = false, showLength = 30, onChange, onUndo, onSeek, onTogglePlay, onClose, editRecipeId = null }) {
  const { g, song, beats } = useBeatGrid(studio);
  const design = useMemo(() => readFountainDesign(items), [items]);
  const groups = useMemo(() => [...designGroups(design), ...builderGroups(studio, items)], [design, studio, items]);
  const byId = useMemo(() => new Map(items.map(i => [i.id, i])), [items]);
  const kinds = useMemo(() => new Map(groups.map(group => {
    const members = resolveMembers(group, items).map(id => byId.get(id)).filter(Boolean);
    return [group.id, { count: members.length, water: members.some(isWaterItem), lights: members.some(isLightItem) }];
  })), [groups, items, byId]);
  const offered = kind => groups.filter(group => kinds.get(group.id)?.[kind]);
  const firstGroup = kind => (offered(kind).find(group => group.id === (kind === 'water' ? QUICK_WATER : QUICK_LIGHTS)) || offered(kind)[0])?.id || '';

  const [edit] = useState(() => (editRecipeId ? beatUnit(studio, editRecipeId) : null));
  const [spec, setSpec] = useState(() => {
    if (edit) return edit.spec;
    const fresh = newBeatSpec(g);
    const rows = [newRow(fresh, { kind: 'water', groupId: firstGroup('water'), rhythm: 'strong' })];
    if (firstGroup('lights')) rows.push(newRow(fresh, { kind: 'lights', groupId: firstGroup('lights'), rhythm: 'every' }));
    return { ...fresh, rows };
  });
  const [start, setStart] = useState(() => (edit ? edit.start : barStart(barAt(time, g), g)));
  const [loops, setLoops] = useState(() => (edit ? edit.loops : loopsFor(spec, start, 8 * g.barSec)));
  const [name, setName] = useState(edit?.name || 'Beat pattern');
  const [applied, setApplied] = useState([]);
  const base = useRef(edit ? { recipeIds: edit.recipeIds, unitId: edit.id } : null);
  const [note, setNote] = useState(edit ? 'Editing this beat pattern' : '');
  const editing = !!base.current || applied.length > 0;

  // The song's beats were found (or corrected) while the pad is open: a new pattern follows them.
  const gridKey = `${r3(g.bpm)}|${g.beatsPerBar}|${r3(g.barOrigin)}`;
  const firstGrid = useRef(gridKey);
  useEffect(() => {
    if (firstGrid.current === gridKey || editing) return;
    firstGrid.current = gridKey;
    setSpec(s => {
      const next = { ...s, bpm: r3(g.bpm), beatSec: r3(g.beatSec), beatsPerBar: g.beatsPerBar };
      return g.beatsPerBar === s.beatsPerBar ? next : { ...next, rows: s.rows.map(row => ({ ...row, steps: rhythmSteps(next, row.kind === 'lights' ? 'every' : 'strong') })) };
    });
    setStart(t => barStart(barAt(t + 0.01, g), g));
  }, [gridKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Watch the beat": the pad's own clock, used while the show is not playing.
  const [watch, setWatch] = useState(false);
  const [clock, setClock] = useState(0);
  useEffect(() => {
    if (!watch || playing) return undefined;
    let alive = true, last = performance.now(), handle;
    const raf = globalThis.requestAnimationFrame || (fn => setTimeout(() => fn(performance.now()), 40));
    const cancel = globalThis.cancelAnimationFrame || clearTimeout;
    const tick = now => { if (!alive) return; setClock(c => c + (now - last) / 1000); last = now; handle = raf(tick); };
    handle = raf(tick);
    return () => { alive = false; cancel(handle); };
  }, [watch, playing]);

  const loop = loopSeconds(spec), steps = stepCount(spec), perBar = spec.beatsPerBar * spec.div;
  const moving = playing || watch;
  const sinceStart = playing ? time - start : clock;
  const phase = moving ? mod(sinceStart, loop) / loop : null;
  const nowStep = phase == null ? -1 : Math.min(steps - 1, Math.floor(phase * steps));
  const counterTime = playing ? time : start + (watch ? mod(clock, loop) : 0);
  const end = r3(start + loops * loop);
  const clips = clipEstimate(spec, loops, id => kinds.get(id)?.count || 0);

  const setRow = (id, patch) => setSpec(s => ({ ...s, rows: s.rows.map(row => (row.id === id ? { ...row, ...patch } : row)) }));
  const tick = (row, i) => {
    const v = row.steps[i] || 0;
    setRow(row.id, { steps: row.steps.map((x, k) => (k === i ? (v === 0 ? STEP_FULL : v === STEP_FULL ? STEP_SOFT : 0) : x)) });
  };
  const addRow = kind => setSpec(s => ({ ...s, rows: [...s.rows, newRow(s, { kind, groupId: firstGroup(kind), rhythm: kind === 'lights' ? 'every' : 'strong' })] }));
  const reshape = patch => {
    const totalBars = loops * spec.bars;
    const next = reshapeSpec(spec, patch);
    setSpec(next);
    setLoops(loopsFor(next, start, totalBars * g.barSec));
  };

  const meter = { ...DEFAULT_METER, ...(studio.meter || {}) };
  const setMeter = patch => onChange({ ...studio, meter: { ...meter, ...patch } });
  const nudge = by => setMeter({ nudgeS: r3((meter.nudgeS || 0) + by) });
  const beatOneHere = () => { const pos = beatPosition(time, g); if (pos.beat) setMeter({ downbeat: (meter.downbeat || 0) + pos.beat }); };

  // A pattern made before the song's beats were found (or corrected) sits beside the song's bars.
  const songBar = barStart(Math.max(1, Math.round((start - g.barOrigin) / g.barSec) + 1), g);
  const offSong = g.fromSong && (Math.abs(start - songBar) > 0.03 || Math.abs(spec.beatSec - g.beatSec) > 0.002);
  const followSong = () => {
    setSpec(s => ({ ...s, bpm: r3(g.bpm), beatSec: r3(g.beatSec) }));
    setStart(Math.min(songBar, 600 - loop));
    setNote('Now on the song’s bars — press Update to keep it');
  };

  const section = song?.sections?.find(s => start >= s.start - 0.05 && start < s.end - 0.05) || null;
  const toSectionEnd = () => section && setLoops(loopsFor(spec, start, section.end - start));
  const wholeSong = () => { const s = barStart(1, g); setStart(s); setLoops(loopsFor(spec, s, (song?.duration || showLength) - s)); };

  const apply = () => {
    try {
      const previous = applied.at(-1) || base.current;
      const result = buildBeatUnit(studio, { spec, groups, start, loops, name: name.trim() || 'Beat pattern',
        unitId: previous?.unitId || null, replaceIds: previous?.recipeIds || [] });
      onChange({ ...result.studio, ...(g.fromSong ? { tempo: [{ time: r3(mod(g.barOrigin, g.beatSec)), bpm: r3(g.bpm) }] } : {}) });
      setSpec(result.spec);
      setApplied(list => [...list, { recipeIds: result.recipeIds, unitId: result.unitId }]);
      setNote(`${previous ? 'Updated' : 'Added'} · bars ${barAt(start + 0.01, g)}–${barAt(end - 0.01, g)} · ${mmss(start)}–${mmss(end)}`);
    } catch (error) { setNote(error.message); }
  };
  const undo = () => { onUndo?.(); setApplied(list => list.slice(0, -1)); setNote('Undone'); };
  const playIt = () => { setWatch(false); onSeek?.(start); if (!playing) onTogglePlay?.(); };

  return <div className="beat-pad" role="dialog" aria-label="Beat pattern">
    <div className="bp-head">
      <strong>Beat pattern</strong>{editing && <span className="bp-tag" title="Update replaces this pattern in place">editing</span>}
      <input className="bp-name" aria-label="Pattern name" value={name} maxLength={60} onChange={e => setName(e.target.value)} />
      <span className="bp-grow" />
      <BeatCounter g={g} time={counterTime} bar={playing} />
      <output className="bp-bpm" title={g.fromSong ? 'Tempo of the show song' : 'No song beats yet: the tempo map is used'}>♩ {Math.round(g.bpm)} BPM</output>
      {!g.fromSong && beats.file && <button className="sp-primary" onClick={() => beats.analyze()} disabled={beats.status === 'working'} title="Find the tempo and the bars of the show song">{beats.status === 'working' ? 'Listening…' : 'Find the beats'}</button>}
      <button onClick={onClose} aria-label="Close beat pattern" title="Close">✕</button>
    </div>
    <p className="bp-help">Each column is one beat of the bar. Click a square where the water or the lights should move: once = strong, twice = soft, three times = off.
      Press ▶ and the lit column shows which beat is playing.{!g.fromSong ? (beats.file ? ' First press “Find the beats” so the squares sit on the song’s real beats.' : ' Load the show song to follow its real beats.') : ''}</p>

    <div className="bp-tools">
      <button className="bp-watch" aria-pressed={watch && !playing} disabled={playing} onClick={() => { setClock(0); setWatch(w => !w); }}
        title="Run the beats here, without playing the show">{watch && !playing ? '■ Stop' : '▶ Watch the beats'}</button>
      <span className="bp-label">Pattern is</span>
      <div className="bp-seg" role="radiogroup" aria-label="Pattern length in bars">
        {[1, 2, 4].map(n => <button key={n} role="radio" aria-checked={spec.bars === n} className={spec.bars === n ? 'active' : ''} onClick={() => reshape({ bars: n })}>{n} bar{n > 1 ? 's' : ''}</button>)}
      </div>
      <span className="bp-label">Squares</span>
      <div className="bp-seg" role="radiogroup" aria-label="Squares per beat">
        {[[1, 'Beats'], [2, 'Half beats']].map(([n, label]) => <button key={n} role="radio" aria-checked={spec.div === n} className={spec.div === n ? 'active' : ''} onClick={() => reshape({ div: n })}>{label}</button>)}
      </div>
      <span className="bp-grow" />
      {g.fromSong && <span className="bp-fix" title="When the lit beat is not where you hear the beat, correct the song's beat grid here">
        <span className="bp-label">Beats look off?</span>
        <button onClick={() => nudge(-0.02)} title="Beats 20 ms earlier" aria-label="Beats earlier">◀</button>
        <button onClick={() => nudge(0.02)} title="Beats 20 ms later" aria-label="Beats later">▶</button>
        <button onClick={beatOneHere} disabled={!playing} title="While the song plays, press on the first beat of a bar: the count restarts from here">This is beat 1</button>
      </span>}
    </div>

    <div className="bp-grid" style={{ '--bp-steps': steps }}>
      <div className="bp-row bp-ruler" aria-hidden="true">
        <div className="bp-row-head" />
        <div className="bp-cells">{Array.from({ length: steps }, (_, i) => <span key={i}
          className={`${i % perBar === 0 ? 'bar' : ''}${i % spec.div === 0 ? ' beat' : ''}${i === nowStep ? ' now' : ''}`}>{i % spec.div === 0 ? (Math.floor(i / spec.div) % spec.beatsPerBar) + 1 : '·'}</span>)}</div>
        <div className="bp-row-tail" />
      </div>
      {spec.rows.map(row => {
        const group = groups.find(x => x.id === row.groupId);
        const label = group?.name || (row.kind === 'lights' ? 'Lights' : 'Water');
        const level = phase == null ? 0 : rowLevel(row, phase) * (Number(row.high) || 0);
        const notes = rowNotes(row, spec);
        const colors = rowColors(row), lights = row.kind === 'lights';
        const setColors = list => setRow(row.id, { color: list[0], colors: list.length > 1 ? list : undefined });
        return <div className="bp-row-wrap" key={row.id}>
          <div className={`bp-row bp-${row.kind}`} style={{ '--bp-color': row.color }}>
            <div className="bp-row-head">
              <span className="bp-meter" title="What this row is doing right now"><i style={{ height: `${Math.round(level)}%` }} /></span>
              {lights ? <span className="bp-chip" aria-hidden="true" style={{ background: colors.length > 1 ? `linear-gradient(90deg, ${colors.join(', ')})` : colors[0] }} />
                : <input type="color" aria-label={`${label} colour`} value={row.color} onChange={e => setRow(row.id, { color: e.target.value })} title="Colour on the timeline" />}
              <select aria-label={`${row.kind === 'lights' ? 'Light' : 'Water'} group`} value={row.groupId} onChange={e => setRow(row.id, { groupId: e.target.value })}>
                {!group && <option value="">Choose a group…</option>}
                {offered(row.kind).map(x => <option key={x.id} value={x.id}>{row.kind === 'lights' ? '☀ ' : '≈ '}{x.name} ({kinds.get(x.id)?.count || 0})</option>)}
              </select>
              <div className="bp-seg" role="radiogroup" aria-label={`${label} move`}>
                {BEAT_MOVES.map(m => <button key={m.id} role="radio" aria-checked={row.move === m.id} className={row.move === m.id ? 'active' : ''} title={m.hint} onClick={() => setRow(row.id, { move: m.id })}>{m[row.kind]}</button>)}
              </div>
            </div>
            <div className="bp-cells" role="group" aria-label={`${label} beats`}>
              {row.steps.map((v, i) => {
                const beat = Math.floor(i / spec.div) % spec.beatsPerBar, barNo = Math.floor(i / perBar) + 1;
                return <button key={i} aria-pressed={!!v} aria-label={`${label}: bar ${barNo} beat ${beat + 1}${i % spec.div ? ' and a half' : ''}${v === STEP_SOFT ? ' (soft)' : ''}`}
                  className={`bp-cell${v === STEP_FULL ? ' full' : v ? ' soft' : ''}${i % perBar === 0 ? ' bar' : ''}${i % spec.div === 0 ? ' beat' : ''}${i === nowStep ? ' now' : ''}`}
                  style={colors.length > 1 ? { '--bp-color': colors[stepColorIndex(row, spec, i)] } : undefined}
                  onClick={() => tick(row, i)}><i /></button>;
              })}
            </div>
            <div className="bp-row-tail">
              <select aria-label={`${label} rhythm`} value="" onChange={e => e.target.value && setRow(row.id, { steps: rhythmSteps(spec, e.target.value) })} title="Fill this row with a ready rhythm">
                <option value="">Rhythm…</option>{RHYTHMS.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
              <label title={row.kind === 'lights' ? 'Brightness between the beats' : 'Water height between the beats'}><span>Low</span>
                <input type="number" aria-label={`${label} low level`} min={0} max={100} step={5} value={row.low} onChange={e => setRow(row.id, { low: Math.max(0, Math.min(Number(e.target.value) || 0, row.high)) })} /></label>
              <label title={row.kind === 'lights' ? 'Brightness on a strong beat' : 'Water height on a strong beat'}><span>High</span>
                <input type="number" aria-label={`${label} high level`} min={5} max={100} step={5} value={row.high} onChange={e => { const high = Math.max(5, Math.min(100, Number(e.target.value) || 5)); setRow(row.id, { high, low: Math.min(row.low, high) }); }} /></label>
              <button aria-label={`Remove the ${label} row`} title="Remove this row" onClick={() => setSpec(s => ({ ...s, rows: s.rows.filter(x => x.id !== row.id) }))}>×</button>
            </div>
          </div>
          {lights && <div className="bp-colors" role="group" aria-label={`${label} colours`}>
            <span className="bp-label">Colours</span>
            {colors.map((c, k) => <span className="bp-swatch" key={k}>
              <input type="color" aria-label={`${label} colour ${k + 1}`} value={c} onChange={e => setColors(colors.map((x, j) => (j === k ? e.target.value : x)))} />
              {colors.length > 1 && <button aria-label={`Remove colour ${k + 1}`} title="Remove this colour" onClick={() => setColors(colors.filter((_, j) => j !== k))}>×</button>}
            </span>)}
            {colors.length < MAX_ROW_COLORS && <button title="The lights change colour from flash to flash" onClick={() => setColors([...colors, NEXT_COLOR[colors.length] || '#ffffff'])}>＋ Colour</button>}
            <select aria-label={`${label} colour set`} value="" title="Ready colour sets" onChange={e => { const set = COLOR_SETS.find(x => x.id === e.target.value); if (set) setColors(set.colors); }}>
              <option value="">Colour set…</option>{COLOR_SETS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
            </select>
            {colors.length > 1 && <label>changes
              <select aria-label={`${label} colour change`} value={row.colorStep === 'bar' ? 'bar' : 'hit'} onChange={e => setRow(row.id, { colorStep: e.target.value })}>
                {COLOR_STEPS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
              </select></label>}
            {colors.length > 1 && <span className="bp-label">The beats above show which colour each flash gets.</span>}
          </div>}
          {notes.map(n => <p key={n.code} className={`bp-note-row bp-${n.code}`}>{n.code === 'fast' ? '⚠ ' : ''}{n.text}
            {n.fix === 'low' && <button onClick={() => setRow(row.id, { low: Math.min(25, row.high) })}>Keep 25 % between hits</button>}</p>)}
        </div>;
      })}
    </div>

    <div className="bp-add">
      <button onClick={() => addRow('water')} disabled={!offered('water').length} title="Another group of jets with its own beats">＋ Water row</button>
      <button onClick={() => addRow('lights')} disabled={!offered('lights').length} title="A group of lights with its own beats">＋ Light row</button>
      {!offered('water').length && !offered('lights').length && <small>This design has no programmable jets or lights yet.</small>}
    </div>

    <div className="bp-place">
      <span className="bp-label">Starts at bar</span>
      <button aria-label="One bar earlier" onClick={() => setStart(s => barStart(Math.max(1, barAt(s + 0.01, g) - 1), g))}>◀</button>
      <output aria-label="Start bar" title={`${mmss(start)} in the song`}>{barAt(start + 0.01, g)}</output>
      <button aria-label="One bar later" onClick={() => setStart(s => Math.min(barStart(barAt(s + 0.01, g) + 1, g), 600 - loop))}>▶</button>
      <button onClick={() => setStart(barStart(barAt(time, g), g))} title="Start in the bar where the playhead is">At the playhead</button>
      <span className="bp-label">plays for</span>
      <select aria-label="Plays for" value={loops} onChange={e => setLoops(loopsFor(spec, start, Number(e.target.value) * loop))}>
        {[...new Set([...LOOPS, loops])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n * spec.bars} bar{n * spec.bars > 1 ? 's' : ''}</option>)}
      </select>
      {section && <button onClick={toSectionEnd} title={`Until the ${section.label} ends at ${mmss(section.end)}`}>To the end of the {section.label}</button>}
      <button onClick={wholeSong} title="From the first bar to the end">{song ? 'Whole song' : 'Whole show'}</button>
      <span className="bp-grow" />
      <small className={clips > 20000 ? 'bp-heavy' : ''} title="Timed clips this pattern adds (a show holds 50,000). Shorter runs or smaller groups need fewer.">{mmss(start)}–{mmss(end)} · {clips.toLocaleString()} clips{clips > 20000 ? ' — heavy' : ''}</small>
    </div>

    {offSong && <p className="bp-note-row bp-fast" role="note">⚠ This pattern is not on the song’s bars (it was made at {Math.round(spec.bpm)} BPM starting at {mmss(start)}).
      <button onClick={followSong}>Move it onto the song’s beats</button></p>}

    <div className="bp-foot">
      {note && <span className="bp-status" role="status">{note}</span>}
      <span className="bp-grow" />
      <button onClick={undo} disabled={!applied.length} title="Undo the last change made here">↶ Undo</button>
      <button className="sp-primary" onClick={apply} disabled={!spec.rows.length}>{editing ? 'Update' : 'Add to the show'}</button>
      {onSeek && <button onClick={playIt} disabled={!editing} title="Play the show from this pattern's first bar">▶ Play it</button>}
      <button onClick={onClose}>Done</button>
    </div>
  </div>;
}
