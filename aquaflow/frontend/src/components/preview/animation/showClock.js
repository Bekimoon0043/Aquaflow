/**
 * animation/showClock.js — the show time the 3D views play at, and moving it.
 *
 * The 3D show timeline runs on the preview clock (icanPreviewStore) once it holds a plan; without one
 * the show's own playhead (showStore) is the time. The LED screens follow the same rule (PreviewPanel
 * screenClock), so screens, object movement and model clips always agree.
 */
import { useICANPreviewStore } from "../../../store/icanPreviewStore";
import { useShowStore } from "../../../store/showStore";

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Show time in seconds, live while the show plays. */
export function showClockTime() {
  const site = useICANPreviewStore.getState();
  if (site.active && site.plan) {
    const t = site.playback === "playing" ? Math.min(site.plan.duration, site.anchorPosition + (now() - site.anchorTime) / 1000) : site.position;
    return Number(t) || 0;
  }
  return Number(useShowStore.getState().playhead) || 0;
}

/** True while the show is playing. */
export function showClockPlaying() {
  const site = useICANPreviewStore.getState();
  return site.active && site.plan ? site.playback === "playing" : useShowStore.getState().playbackState === "playing";
}

/** Move the playhead to t seconds (the preview clock clamps it to its plan's length). */
export function seekShowClock(t) {
  const time = Math.max(0, Number(t) || 0);
  const site = useICANPreviewStore.getState();
  if (site.active && site.plan) site.seek(time);
  else useShowStore.getState().setPlayhead(time);
}

/**
 * A preview plan with no water in it: the clock of a project that has movement (camera keys, animated
 * objects) but no show patterns yet, so its timeline can be scrubbed and played. `seconds` long.
 */
export function blankShowPlan(seconds, name = "Animation") {
  const steps = [];
  let remaining = Math.max(100, Math.ceil(Math.min(600, Math.max(1, Number(seconds) || 30)) * 1000));
  while (remaining > 60000) { steps.push({ duration_ms: 60000, groups: {} }); remaining -= 60000; }
  if (remaining < 100 && steps.length) { steps.at(-1).duration_ms -= 100 - remaining; remaining = 100; }
  steps.push({ duration_ms: remaining, groups: {} });
  return { id: "animation-only-preview", name, steps, visualClips: [] };
}

/**
 * Seconds of timeline a project needs for its movement alone: 0 when nothing is keyed (no object
 * tracks, no camera keys), else the last key plus ten seconds of room, at least 30 and at most 600.
 */
export function animationLength(objectTracks, cameraTrack) {
  let last = -1;
  for (const track of Object.values(objectTracks || {})) for (const key of track?.keys || []) last = Math.max(last, Number(key?.t) || 0);
  for (const key of cameraTrack?.keys || []) last = Math.max(last, Number(key?.t) || 0);
  return last < 0 ? 0 : Math.min(600, Math.max(30, Math.ceil(last + 10)));
}
