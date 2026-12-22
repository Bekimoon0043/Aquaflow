/**
 * projectorMedia.js — the pictures projectors throw (surfaceLighting.js setMediaResolver), from the
 * media library (mediaLibrary.js), with their videos on the show clock.
 *
 *   const pm = createProjectorMedia();
 *   field.setMediaResolver(pm.resolve);      // mediaId → img / video once it can be drawn, else null (test grid)
 *   pm.sync(showT, playing, { source })      // per frame when no screen layer syncs the media clocks
 *   await pm.prepareFrame(t)                 // frame-exact video export: every projector video exactly at t
 *   pm.sweep()                               // per frame: lets go of pictures no projector asked for lately
 *
 * One element per picture on channel "projector:<mediaId>" (two projectors with the same video show the
 * same frame). A video runs at the show time, looping over its length.
 */
import { mediaLibrary } from "./mediaLibrary.js";

/** Pictures no projector asked for in this long are let go (s). */
export const PROJECTOR_MEDIA_IDLE_S = 2;

export function createProjectorMedia(media = mediaLibrary, { now = () => (globalThis.performance?.now?.() ?? Date.now()) / 1000 } = {}) {
  const bound = new Map();               // mediaId → { unbind, usedAt }
  const channelOf = (id) => `projector:${id}`;
  const timeOf = (id, t) => {
    const d = Number(media.mediaInfo?.(id)?.duration);
    const x = Math.max(0, Number(t) || 0);
    return d > 0 ? x % d : x;
  };

  function resolve(id) {
    if (!id) return null;
    let b = bound.get(id);
    if (!b) {
      b = { unbind: media.bindMediaClock(id, channelOf(id), (t) => ({ time: timeOf(id, t), playing: true })), usedAt: 0 };
      bound.set(id, b);
    }
    b.usedAt = now();
    const el = media.mediaElement(id, channelOf(id));
    if (!el) return null;
    if (String(el.tagName).toUpperCase() === "VIDEO") return el.readyState >= 2 ? el : null;
    return el.complete !== false && (el.naturalWidth ?? 1) > 0 ? el : null;
  }

  const active = () => bound.size > 0;

  function sync(showT, playing = false, { source = "main" } = {}) {
    if (!bound.size) return false;
    return media.syncMedia(showT ?? 0, !!playing, { source });
  }

  async function prepareFrame(t) {
    const jobs = [];
    for (const id of bound.keys()) {
      if (media.mediaInfo?.(id)?.kind === "image") continue;
      jobs.push(Promise.resolve(media.seekMediaExact?.(id, channelOf(id), timeOf(id, t))).catch(() => null));
    }
    await Promise.all(jobs);
  }

  function sweep() {
    const at = now();
    for (const [id, b] of bound) {
      if (at - b.usedAt <= PROJECTOR_MEDIA_IDLE_S) continue;
      b.unbind(); bound.delete(id);
      const el = media.mediaElement(id, channelOf(id));
      if (el && String(el.tagName).toUpperCase() === "VIDEO" && !el.paused) el.pause?.();
    }
  }

  function dispose() { for (const b of bound.values()) b.unbind(); bound.clear(); }

  return { resolve, active, sync, prepareFrame, sweep, dispose, ids: () => [...bound.keys()] };
}
