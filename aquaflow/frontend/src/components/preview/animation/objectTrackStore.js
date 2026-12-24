/**
 * animation/objectTrackStore.js — reading and writing the project's object tracks.
 *
 * The tracks live in the engineering store (objectTracks, saved as engineering.object_tracks). Every
 * edit made here is one step of the shared undo history (engineering/drafting/commands.js), the one the
 * 3D editor and the 2D designer undo with, so Ctrl+Z in either takes a key back.
 *
 * While a 3D editor is open its ObjectAnimation (objectAnimation.js) registers here: edits then go
 * through it, so a change it has not saved yet (an auto key of a move in progress) is not lost.
 */
import useEngineeringStore from "../../../store/engineeringStore";
import { sharedDraftingHistory } from "../../../engineering/drafting/commands";
import { normalizeObjectTracks } from "./objectTrack";

let active = null;
/** The ObjectAnimation of the open 3D editor, or null. */
export const activeAnimation = () => active;
export function setActiveAnimation(animation) { active = animation || null; }
export function clearActiveAnimation(animation) { if (active === animation) active = null; }

const EMPTY = Object.freeze({});
/** The project's tracks as they stand now (with what the open editor has not saved yet). */
export function readObjectTracks(store = useEngineeringStore) {
  return active ? active.tracks() : store.getState().objectTracks || EMPTY;
}

/** Write the tracks as one undo step. `label` is what Undo shows. */
export function commitObjectTracks(next, label = "Edit movement", store = useEngineeringStore) {
  if (active) return active.commit(next, label);
  return writeObjectTracks(store, next, label);
}

export function writeObjectTracks(store, next, label, history = sharedDraftingHistory) {
  const before = { objectTracks: store.getState().objectTracks || {} };
  const after = { objectTracks: normalizeObjectTracks(next) };
  if (JSON.stringify(before.objectTracks) === JSON.stringify(after.objectTracks)) return false;
  store.getState().updateEngineering(after);
  history.record({ label, source: "3d", before, after });
  return true;
}

// ── models that play a clip of their file ────────────────────────────────────
// How many placed models are playing an animation of their own (ModelLayer.clipCount of the open 3D
// view). The show timeline gives such a project a clock even when nothing else is on it.
let clipModels = 0;
const clipListeners = new Set();
export const clipModelCount = () => clipModels;
export function setClipModels(n) {
  const next = Math.max(0, Number(n) || 0);
  if (next === clipModels) return;
  clipModels = next;
  for (const fn of clipListeners) { try { fn(); } catch { /* a listener never breaks the 3D view */ } }
}
export function subscribeClipModels(fn) { clipListeners.add(fn); return () => clipListeners.delete(fn); }
