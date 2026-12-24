import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import useEngineeringStore from '../../../store/engineeringStore';
import useProjectStore from '../../../store/projectStore';
import { useStudioHistory } from '../../../store/studioHistory';
import { useICANPreviewStore } from '../../../store/icanPreviewStore';
import { poolCenter } from '../../../engineering/geometryContract';
import { createFullShowPreview } from '../../../show/fullShowPreview';
import { animationLength, blankShowPlan } from '../../preview/animation/showClock';
import { clipModelCount, subscribeClipModels } from '../../preview/animation/objectTrackStore';
import StudioTimeline from './StudioTimeline';
import PreviewSequence from './PreviewSequence';
import PatternBuilder, { VisibilityBadge } from './PatternBuilder';
import BeatPad, { TransportBeat } from './BeatPad';
import { BEAT_PRESET } from '../../../music/beatPattern';
import { useProgrammerSong } from '../../../music/musicSync';
import { usePreviewSongPlayback } from '../../../music/previewAudio';
import {
  compileStudio, copyStudioClips, editableClip, groupFlag, inventory,
  moveStudioClips, newRecipe, pasteStudioClips, readStudio, uid,
} from '../../../show/showModel';
import './showStudio.css';

const clock = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${(value % 60).toFixed(2).padStart(5, '0')}`;

export const canPlayPreview = (resolved, plan) => !resolved?.issues?.length
  && Boolean(resolved?.clips?.length || plan?.visualClips?.length);

export default function PreviewShowTimeline({ height = 300 }) {
  const fixtures = useEngineeringStore(s => s.fixtures);
  const models = useEngineeringStore(s => s.siteModels);
  const geometry = useEngineeringStore(s => s.geometry);
  const params = useEngineeringStore(s => s.params);
  const poolType = useEngineeringStore(s => s.poolType);
  const projectName = useEngineeringStore(s => s.projectName);
  const programmer = useProjectStore(s => s.programmer);
  const rememberProgrammer = useProjectStore(s => s.rememberProgrammer);
  const navigate = useProjectStore(s => s.setActivePanel);
  const preview = useICANPreviewStore();
  // While a look is tried on the fountain, the show waits at its own position.
  const position = preview.held ? preview.held.position : preview.position;
  const playing = !preview.held && preview.playback === 'playing';
  const [selectedIds, setSelectedIds] = useState([]);
  const [loop, setLoop] = useState(true);
  const [message, setMessage] = useState('');
  const [note, setNote] = useState(''); // what the last add / import / export did
  // 'sequence' = the patterns as they play (default); 'programming' = group/channel rows.
  const [view, setView] = useState('sequence');
  // null = closed; { key, editId } = open (editId reopens a builder-made pattern).
  const [builder, setBuilder] = useState(null);
  // The Beat pad: a pattern ticked on the beats of the bar. Beat patterns reopen in it.
  const [beatPad, setBeatPad] = useState(null);
  const openBeatPad = (editId = null) => { setBuilder(null); setBeatPad({ key: Date.now(), editId }); };
  const openBuilder = (editId = null) => {
    if (editId && isBeatRecipe(editId)) { openBeatPad(editId); return; }
    setBeatPad(null); setBuilder({ key: Date.now(), editId });
  };
  // The show's song plays with the 3D preview. The preview sidebar's own player takes
  // over while it is open (it plays the same file), so the song never doubles up.
  const song = useProgrammerSong();
  usePreviewSongPlayback(song, { yieldTo: state => state.audioFile === song && useProjectStore.getState().render?.sidebarOpen !== false });
  const clipboard = useRef(null);
  // Undo steps are shared with Show Programming (studioHistory.js): one entry per commit.
  const canUndo = useStudioHistory(s => s.undo.length > 0), canRedo = useStudioHistory(s => s.redo.length > 0);
  useEffect(() => { useStudioHistory.getState().follow(programmer); }, [programmer]);

  const studio = useMemo(() => readStudio(programmer), [programmer]);
  const isBeatRecipe = id => studio.recipes.find(r => r.id === id)?.pattern?.preset === BEAT_PRESET;
  const items = useMemo(
    () => inventory(fixtures, models, poolCenter(geometry, params, poolType)),
    [fixtures, models, geometry, params, poolType],
  );
  const resolved = useMemo(() => compileStudio(studio, items), [studio, items]);
  // A project with movement (animated objects, camera keys) but no patterns yet still gets a clock,
  // so its playhead can be moved and played (animation/showClock.js).
  const objectTracks = useEngineeringStore(s => s.objectTracks);
  const cameraTrack = useProjectStore(s => s.render?.cameraTrack);
  const clipModels = useSyncExternalStore(subscribeClipModels, clipModelCount);      // models that play a clip of their file
  const animationSeconds = useMemo(() => animationLength(objectTracks, cameraTrack) || (clipModels > 0 ? 30 : 0), [objectTracks, cameraTrack, clipModels]);
  const animationOnly = !resolved.clips.length && !resolved.issues.length && animationSeconds > 0;
  const end = Math.max(1, animationOnly ? animationSeconds : 0, ...resolved.clips.map(c => c.startTime + c.duration));

  // Always edit the saved document, so two edits in one click both count.
  const latest = () => readStudio(useProjectStore.getState().programmer);
  const commit = (next, record = true) => {
    useStudioHistory.getState().wrote(next, record ? latest() : null);
    const compiled = compileStudio(next, items);
    rememberProgrammer({
      ...(useProjectStore.getState().programmer || {}),
      studio: next,
      timelineClips: compiled.clips,
      audioDuration: Math.max(30, ...compiled.clips.map(c => c.startTime + c.duration)),
    });
    setMessage(compiled.issues.length ? `${compiled.issues.length} programming issue(s)` : '3D preview updated');
  };
  const change = action => {
    const next = typeof action === 'function' ? action(latest()) : action;
    if (gesture.current) { gesture.current = false; commit(next, false); } else commit(next);
  };
  // Slider drags: the first live step records one undo entry, later steps and the release don't.
  const gesture = useRef(false);
  const changeLive = action => {
    const next = typeof action === 'function' ? action(latest()) : action;
    commit(next, !gesture.current);
    gesture.current = true;
  };
  const step = direction => {
    const next = useStudioHistory.getState().step(direction, latest());
    gesture.current = false;
    setNote('');
    if (next) commit(next, false);
  };
  const undo = () => step('undo');
  const redo = () => step('redo');
  const onKeyDown = e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.target.closest?.('input:not([type=range]), textarea, select')) return;
    const key = e.key.toLowerCase(), back = key === 'z' && !e.shiftKey, forward = key === 'y' || (key === 'z' && e.shiftKey);
    if (!back && !forward) return;
    e.preventDefault(); e.stopPropagation();
    back ? undo() : redo();
  };
  const showLength = Math.round(Math.max(30, ...studio.recipes.map(r => r.start + r.duration),
    ...studio.legacyClips.map(c => c.startTime + c.duration)) * 10) / 10;

  useEffect(() => {
    if (!resolved.clips.length || resolved.issues.length) return;
    try {
      // Channels the 3D view cannot draw are skipped rather than blocking the whole show.
      preview.replace(createFullShowPreview(resolved.clips, fixtures, projectName || '3D show preview', { skipUnsupported: true }), 1, song || null, 'show_programmer');
      setMessage('');
    } catch (error) {
      setMessage(error.message);
    }
  }, [resolved.clips, resolved.issues, fixtures, projectName, song]);

  useEffect(() => {
    if (!animationOnly) return;
    try { preview.replace(blankShowPlan(animationSeconds, projectName || 'Animation'), 1, song || null, 'show_programmer'); setMessage(''); } catch (error) { setMessage(error.message); }
  }, [animationOnly, animationSeconds, projectName, song]);

  useEffect(() => {
    if (!loop || preview.playback !== 'complete') return;
    preview.seek(0);
    preview.play();
  }, [loop, preview.playback]);

  useEffect(() => {
    const valid = new Set([...studio.recipes, ...studio.legacyClips].map(c => c.id));
    setSelectedIds(old => old.filter(id => valid.has(id)));
  }, [studio.recipes, studio.legacyClips]);

  const select = (id, _legacy, additive = false) => setSelectedIds(old => (
    additive ? (old.includes(id) ? old.filter(value => value !== id) : [...old, id]) : [id]
  ));
  const remove = () => change(s => ({
    ...s,
    recipes: s.recipes.filter(c => !selectedIds.includes(c.id) || !editableClip(s, c)),
    legacyClips: s.legacyClips.filter(c => !selectedIds.includes(c.id) || !editableClip(s, c)),
  }));
  const copy = () => { clipboard.current = copyStudioClips(studio, selectedIds); };
  const paste = (source = clipboard.current, at = position) => {
    const result = pasteStudioClips(studio, source, at);
    if (!result.selectedIds.length) return;
    commit(result.studio);
    setSelectedIds(result.selectedIds);
  };
  const duplicate = () => {
    const source = copyStudioClips(studio, selectedIds);
    const clips = [...source.recipes, ...source.legacyClips];
    if (clips.length) paste(source, Math.max(...clips.map(c => (c.start ?? c.startTime) + c.duration)));
  };
  const addPattern = (groupId, start = position) => {
    const group = studio.groups.find(g => g.id === groupId);
    if (!group || groupFlag(studio.groups, groupId, 'locked')) return;
    const recipe = { ...newRecipe(groupId, Math.min(592, start)), order: group.orderMode || 'left-to-right' };
    change(s => ({ ...s, recipes: [...s.recipes, recipe] }));
    setSelectedIds([recipe.id]);
  };
  const patchRecipe = (id, patch) => change(s => ({ ...s, recipes: s.recipes.map(recipe => (
    recipe.id === id && editableClip(s, recipe) ? { ...recipe, ...patch } : recipe
  )) }));
  const patchLegacy = (id, patch) => change(s => ({ ...s, legacyClips: s.legacyClips.map(clip => (
    clip.id === id && editableClip(s, clip) ? { ...clip, ...patch } : clip
  )) }));
  const patchGroup = (id, patch) => change(s => ({ ...s, groups: s.groups.map(group => group.id === id ? { ...group, ...patch } : group) }));

  const editable = selectedIds.length === 1 ? studio.recipes.find(r => r.id === selectedIds[0] && r.pattern) : null;
  const showPlan = preview.held ? preview.held.plan : preview.plan;
  const play = () => {
    if (!animationOnly && !canPlayPreview(resolved, showPlan)) return;
    if (position >= end || preview.playback === 'complete') preview.seek(0);
    playing ? preview.pause() : preview.play();
  };

  return <div className="show-studio preview-show-timeline" style={{ height, '--sp-timeline': `${Math.max(160, height - 45)}px` }} onKeyDown={onKeyDown}>
    <div className="sp-transport preview-timeline-transport">
      <span className="preview-timeline-title"><i />3D SHOW TIMELINE</span>
      <button onClick={() => preview.stop()} title="Stop preview">■</button>
      <button className="sp-play" onClick={play} disabled={!animationOnly && !canPlayPreview(resolved, showPlan)}>
        {playing ? 'Ⅱ Pause' : '▶ Play preview'}
      </button>
      <output>{clock(position)}</output>
      <TransportBeat studio={studio} time={position} />
      <button onClick={undo} disabled={!canUndo} title="Undo the last show edit, also one made in Show Programming (Ctrl+Z)">↶ Undo</button>
      <button onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Y)">↷ Redo</button>
      <button aria-pressed={loop} onClick={() => setLoop(value => !value)}>Loop</button>
      <span className="sp-divider" />
      <span className="preview-timeline-cues">{resolved.clips.length} resolved cues</span>
      {song && <span className="preview-timeline-song" title={`${song.name} plays with the preview`}>♪ {song.name}</span>}
      {editable && <button onClick={() => openBuilder(editable.id)} title="Open this pattern in the editor that made it">✦ Edit pattern</button>}
      {resolved.issues.length > 0 && <span className="preview-timeline-error">{resolved.issues.length} issue(s)</span>}
      {message && <span className="preview-timeline-message">{message}</span>}
      {note ? <span className="preview-timeline-note" role="status" title={note}>{note}</span> : <span className="sp-grow" />}
      <button onClick={() => navigate('show_programmer')}>Open full Show Programming ↗</button>
    </div>
    {view === 'sequence' ? <PreviewSequence
      studio={studio} items={items} definitions={programmer?.patternDefinitions || []} time={position}
      playing={playing} showLength={showLength} onSeek={preview.seek}
      onChange={change} onChangeLive={changeLive}
      onEditInBuilder={id => openBuilder(id)} onPatternBuilder={() => openBuilder()} onBeatPad={() => openBeatPad()} onProgrammingView={() => setView('programming')} onNote={setNote}
      extras={<VisibilityBadge studio={studio} items={items} params={params} />}
    /> : <>
    <div className="seq-bar"><strong>PROGRAMMING VIEW</strong><span className="seq-muted">Group / channel rows, as in Show Programming</span>
      <span className="sp-grow" /><button onClick={() => setView('sequence')}>← Show patterns</button></div>
    <StudioTimeline
      studio={studio} items={items} time={position} audioBuffer={null} selectedIds={selectedIds}
      onSelect={select}
      onSelectMany={(ids, additive) => setSelectedIds(old => additive ? [...new Set([...old, ...ids])] : ids)}
      onMoveSelection={(ids, delta) => change(s => moveStudioClips(s, ids, delta))}
      onCopy={copy} onPaste={() => paste()} onDuplicate={duplicate} onDelete={remove}
      onAddPattern={addPattern}
      onChangeRecipe={patchRecipe} onChangeLegacy={patchLegacy}
      onSeek={preview.seek} onDropGroup={addPattern} onGroupPatch={patchGroup}
      onPatternBuilder={() => openBuilder()} onEditPattern={id => openBuilder(id)}
      stripExtras={<VisibilityBadge studio={studio} items={items} params={params} />}
      onMarker={position => change(s => ({ ...s, markers: [...s.markers, { id: uid('marker'), name: `Cue ${s.markers.length + 1}`, time: position }] }))}
    />
    </>}
    {builder && <PatternBuilder key={builder.key} editRecipeId={builder.editId} studio={studio} items={items} params={params} showLength={showLength}
      onChange={next => change(next)} onUndo={undo} onClose={() => setBuilder(null)} />}
    {beatPad && <BeatPad key={beatPad.key} editRecipeId={beatPad.editId} studio={studio} items={items} showLength={showLength}
      time={position} playing={playing} onSeek={preview.seek} onTogglePlay={play}
      onChange={next => change(next)} onUndo={undo} onClose={() => setBeatPad(null)} />}
  </div>;
}
