/**
 * animation/objectLaneModel.js — pure helpers behind the Objects lanes of the show timeline and the
 * Movement section of the Inspector: the rows, dragging a key in time (with the timeline's snap, so the
 * beat grid counts for keys as it does for patterns), copying, deleting and changing a key.
 */
import { copyObjectKey, moveObjectKey, normalizeObjectTracks, removeObjectKey, updateObjectKey, withTrack } from "./objectTrack";

export const OBJECT_ROW_HEIGHT = 26;

/** Plain words for the eases (the stored values are those of the camera track). */
export const EASE_LABELS = {
  smooth: "Smooth", linear: "Even speed", easeIn: "Start slowly", easeOut: "End slowly", hold: "Wait, then jump", cut: "Jump",
};
export const EASE_HINT = "How the object goes from this key to the next: Smooth eases in and out (and glides through keys between), Even speed is constant, Wait then jump stays here until the next key's time.";

/** One row per animated object, by name: [{ id, name, track }]. nameOf(id) → the object's name (or nothing). */
export function laneRows(tracks, nameOf = () => "") {
  const all = normalizeObjectTracks(tracks);
  return Object.keys(all)
    .map((id) => ({ id, name: String(nameOf(id) || id), track: all[id] }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id));
}

/** Height of the lanes: one row per animated object, one row (the hint) when there is none; 0 when closed. */
export const lanesHeight = (open, count) => (open ? Math.max(1, count) * OBJECT_ROW_HEIGHT : 0);

/**
 * Time of a key dragged by dx pixels from startT at `zoom` pixels per second. `snap` is the timeline's
 * own rounding (a tenth of a second, or the beat grid when Beat snap is on); never before 0.
 */
export function dragKeyTime(startT, dx, zoom, snap = (t) => Math.round(t * 20) / 20) {
  const raw = Math.max(0, (Number(startT) || 0) + (Number(dx) || 0) / Math.max(1e-6, Number(zoom) || 1));
  const t = Number(snap(raw));
  return Math.max(0, Number.isFinite(t) ? t : raw);
}

/** tracks with one key moved in time (a key already there is replaced). */
export const moveKey = (tracks, nodeId, keyId, t) => (tracks?.[nodeId] ? withTrack(tracks, nodeId, moveObjectKey(tracks[nodeId], keyId, t)) : tracks);

/** tracks with one key removed (the last key takes the track with it). */
export const removeKey = (tracks, nodeId, keyId) => (tracks?.[nodeId] ? withTrack(tracks, nodeId, removeObjectKey(tracks[nodeId], keyId)) : tracks);

/** tracks with fields of one key changed (ease, a channel's value, null to take a channel off). */
export const changeKey = (tracks, nodeId, keyId, patch) => (tracks?.[nodeId] ? withTrack(tracks, nodeId, updateObjectKey(tracks[nodeId], keyId, patch)) : tracks);

/** A copy of a key at time t: { tracks, id } with the new key's id (null when there was nothing to copy). */
export function copyKeyTo(tracks, nodeId, keyId, t) {
  const from = tracks?.[nodeId]?.keys?.find((k) => k.id === keyId);
  if (!from || Math.abs(from.t - Number(t)) <= 1e-3) return { tracks, id: null };       // onto itself: nothing to copy
  const { track, id } = copyObjectKey(tracks[nodeId], keyId, t);
  return id ? { tracks: withTrack(tracks, nodeId, track), id } : { tracks, id: null };
}

/** The key before / after time t in a track (for the ◀ ▶ buttons), or null. */
export function neighbourKey(track, t, direction) {
  const keys = track?.keys || [];
  if (direction < 0) { for (let i = keys.length - 1; i >= 0; i -= 1) if (keys[i].t < t - 1e-3) return keys[i]; return null; }
  return keys.find((k) => k.t > t + 1e-3) || null;
}
