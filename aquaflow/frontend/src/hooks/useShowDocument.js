import { useEffect, useRef, useState } from 'react';
import useProjectStore from '../store/projectStore';
import { useStudioHistory } from '../store/studioHistory';
import { compileStudio, readStudio } from '../show/showModel';

export default function useShowDocument(items) {
  const revision = useProjectStore(s => s.loadRevision);
  const savedProgrammer = useProjectStore(s => s.programmer);
  const [studio, setStudio] = useState(() => readStudio(useProjectStore.getState().programmer));
  const [resolved, setResolved] = useState({ clips: [], issues: [], pending: true });
  // Undo steps are shared with the 3D show timeline (studioHistory.js).
  const canUndo = useStudioHistory(s => s.undo.length > 0), canRedo = useStudioHistory(s => s.redo.length > 0);
  const current = useRef(studio);
  current.current = studio;
  const loaded = useRef(revision);
  const worker = useRef(null), request = useRef(0);
  const [workerReady, setWorkerReady] = useState(0);
  useEffect(() => {
    if (typeof Worker !== 'undefined') {
      worker.current = new Worker(new URL('../show/compile.worker.js', import.meta.url), { type: 'module' });
      setWorkerReady(n => n + 1);
    }
    return () => worker.current?.terminate();
  }, []);
  useEffect(() => {
    if (loaded.current === revision) return;
    loaded.current = revision;
    request.current++;
    const next = readStudio(useProjectStore.getState().programmer);
    current.current = next;
    setStudio(next);
  }, [revision]);
  // The 3D Preview embeds the same editable arrangement timeline. If it changes
  // the project while the full Show Programming workspace is kept alive offscreen,
  // hydrate that external edit instead of letting this local draft overwrite it.
  useEffect(() => {
    const next = readStudio(savedProgrammer);
    // Edits from the 3D show timeline keep their undo steps; any other change starts afresh.
    useStudioHistory.getState().follow(savedProgrammer);
    if (JSON.stringify(next) === JSON.stringify(current.current)) return;
    request.current++;
    current.current = next;
    setStudio(next);
  }, [savedProgrammer]);
  useEffect(() => {
    // On project replacement the hydration effect must commit before persisting.
    if (revision !== loaded.current || studio !== current.current) return;
    const id = ++request.current;
    let active = true;
    setResolved(previous => ({ ...previous, pending: true }));
    const receive = result => {
      if (!active || request.current !== id || useProjectStore.getState().loadRevision !== revision) return;
      setResolved({ ...result, pending: false });
      const project = useProjectStore.getState();
      project.rememberProgrammer({ ...project.programmer, studio, timelineClips: result.clips,
        audioDuration: Math.max(30, ...result.clips.map(c => c.startTime + c.duration)) });
    };
    if (worker.current) {
      const currentWorker = worker.current;
      const handler = event => { if (event.data.id === id) receive(event.data); };
      const failed = () => receive({ clips: [], issues: ['Pattern resolution failed. Reopen Show Programming to retry.'] });
      currentWorker.addEventListener('message', handler);
      currentWorker.addEventListener('error', failed);
      currentWorker.postMessage({ id, studio, items });
      return () => { active = false; currentWorker.removeEventListener('message', handler); currentWorker.removeEventListener('error', failed); };
    }
    const timer = setTimeout(() => receive(compileStudio(studio, items)), 0);
    return () => { active = false; clearTimeout(timer); };
  }, [studio, items, workerReady]);

  const persist = (next, previous = null) => {
    current.current = next;
    useStudioHistory.getState().wrote(next, previous);
    const project = useProjectStore.getState();
    project.rememberProgrammer({ ...project.programmer, studio: next });
    setStudio(next);
  };
  const change = action => {
    const previous = current.current;
    const next = typeof action === 'function' ? action(previous) : action;
    // Persist editable sources immediately; resolved clips follow from the worker.
    persist(next, previous);
  };
  const step = direction => {
    const next = useStudioHistory.getState().step(direction, current.current);
    if (next) persist(next);
  };
  const undo = () => step('undo');
  const redo = () => step('redo');
  const layout = patch => setStudio(previous => ({ ...previous, layout: { ...previous.layout, ...patch } }));
  return { studio, change, layout, undo, redo, canUndo, canRedo, ...resolved };
}
