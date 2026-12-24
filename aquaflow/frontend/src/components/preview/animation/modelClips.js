/**
 * animation/modelClips.js — the animation a model file brings along (a walking figure, a flag, a door).
 *
 * Pure: no three.js. A placed model plays one clip of its file, set in the node's props:
 *   props.clip = { name, play, loop, speed, offset }
 *     name    which clip of the file ("" or unknown: the first one)
 *     play    false = the model stands as it was modelled
 *     loop    true = over and over; false = once, then it stays on the last frame
 *     speed   1 = as made, 2 = twice as fast, negative = backwards
 *     offset  show time (s) at which the clip starts; for a looping clip this shifts the step, so
 *             copies of one figure do not move alike
 * A model without props.clip plays its first clip in a loop. The clip's time is a pure function of the
 * SHOW time (clipTime), so scrubbing, the film bake and every viewer show the same frame.
 */

export const DEFAULT_CLIP = Object.freeze({ name: "", play: true, loop: true, speed: 1, offset: 0 });
export const MAX_CLIP_SPEED = 20;

/** The clip settings of a node, with defaults; `names` = the clips of its model file (to settle the name). */
export function normalizeClip(clip, names = null) {
  const c = clip && typeof clip === "object" ? clip : {};
  const speed = Number(c.speed), offset = Number(c.offset);
  let name = typeof c.name === "string" ? c.name : "";
  if (Array.isArray(names)) name = names.includes(name) ? name : (names[0] ?? "");
  return {
    name,
    play: c.play !== false,
    loop: c.loop !== false,
    speed: Number.isFinite(speed) ? Math.max(-MAX_CLIP_SPEED, Math.min(MAX_CLIP_SPEED, speed)) : 1,
    offset: Number.isFinite(offset) ? offset : 0,
  };
}

/** props.clip to store: undefined when everything is the default (the project keeps no key for it). */
export function clipProps(clip) {
  const c = normalizeClip(clip);
  const plain = c.name === "" && c.play && c.loop && c.speed === 1 && c.offset === 0;
  return plain ? undefined : c;
}

/**
 * Time inside a clip of length `duration` (s) at show time `showTime` (s): always within [0, duration].
 * Looping wraps (also backwards); a clip played once holds its first frame before it starts and its
 * last frame after it ends (played backwards: the other way round).
 */
export function clipTime(clip, duration, showTime) {
  const c = normalizeClip(clip), d = Number(duration);
  if (!(d > 0)) return 0;
  const local = ((Number(showTime) || 0) - c.offset) * c.speed;
  if (c.loop) { const m = local % d; return m < 0 ? m + d : m; }
  if (c.speed < 0) return Math.max(0, Math.min(d, d + local));     // backwards: starts on the last frame
  return Math.max(0, Math.min(d, local));
}

/** A stable key of the settings that change which clip plays and how. */
export const clipKey = (clip) => { const c = normalizeClip(clip); return `${c.name}|${c.play ? 1 : 0}|${c.loop ? 1 : 0}|${c.speed}|${c.offset}`; };
