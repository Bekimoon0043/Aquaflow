// One undo / redo history for the show document. Show Programming and the 3D show timeline
// edit the same studio, so they share it: an edit made in one can be undone in the other.
import { create } from 'zustand';
import useProjectStore from './projectStore';
import { readStudio } from '../show/showModel';

const LIMIT = 60;
// Panel sizes and the chosen view are not part of the show.
const content = studio => { const { layout, ...rest } = readStudio({ studio }); return JSON.stringify(rest); };

export const useStudioHistory = create((set, get) => ({
  undo: [], redo: [],
  known: null, // the studio as the last editor wrote it
  /** An editor is about to write `next`. `previous` (when given) becomes an undo step. */
  wrote: (next, previous = null) => set(s => previous
    ? { undo: [...s.undo.slice(1 - LIMIT), previous], redo: [], known: next }
    : { known: next }),
  /** Step back / forward from `current`. Returns the studio to write (current layout kept), or null. */
  step: (direction, current) => {
    const other = direction === 'undo' ? 'redo' : 'undo';
    const stack = get()[direction], target = stack.at(-1);
    if (!target) return null;
    const next = { ...target, layout: current.layout };
    set(s => ({ [direction]: stack.slice(0, -1), [other]: [...s[other].slice(1 - LIMIT), current], known: next }));
    return next;
  },
  /** The show now in the project. Unless an editor wrote it, the old steps no longer fit: drop them. */
  follow: programmer => {
    const { known } = get();
    if (known && programmer?.studio === known) return;
    const studio = programmer?.studio || readStudio(programmer);
    set(known && content(studio) === content(known) ? { known: studio } : { known: studio, undo: [], redo: [] });
  },
  reset: () => set({ undo: [], redo: [], known: null }),
}));

useProjectStore.subscribe((state, previous) => {
  if (state.loadRevision !== previous.loadRevision) useStudioHistory.getState().reset();
});
