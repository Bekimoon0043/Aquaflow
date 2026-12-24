// Where a render goes: numbered frames of an image sequence, how a stopped one continues, file names. Pure.
import { fileStem } from "./camera.js";

/** Digits of a frame number: at least 5 (as the Studio's PNG sequences: name_00000.png, counted from 0). */
export function frameDigits(total) { return Math.max(5, String(Math.max(0, total - 1)).length); }
/** "Lagoon", 7, 1547 → "Lagoon_00007.png". */
export function frameName(prefix, index, total) { return `${prefix}_${String(index).padStart(frameDigits(total), "0")}.png`; }
/** The file beside the frames that says what they were rendered with: a render into the same folder continues only when it matches. */
export function sidecarName(prefix) { return `${prefix}_sequence.json`; }
export const sequencePrefix = (name) => fileStem(name, "AquaFlow").slice(0, 40);

/** A short stable key of any plain value (settings, look, camera): FNV-1a over its JSON with sorted keys. */
export function settingsKey(value) {
  const norm = (v) => (Array.isArray(v) ? v.map(norm) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined && typeof v[k] !== "function").map((k) => [k, norm(v[k])])) : typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v);
  return fnv(new TextEncoder().encode(JSON.stringify(norm(value))));
}
/** FNV-1a (32 bit, hex) of bytes: tells whether the project file is the same one as last time. */
export function fnv(bytes) { let h = 0x811c9dc5; for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, "0"); }

/**
 * Where a render into a folder starts. files: [{ name, size }] already there; sidecar: the parsed sidecar file or
 * null; key: this render's settings key; frames: how many it has.
 *   { start, done, resumed, clash }
 * start: the first frame still to render (frames: all are there); resumed: it continues an earlier render with the
 * same settings; clash: the folder holds frames with this name that were rendered with other settings (or with none
 * on record): they are rendered over, from frame 0. Only a frame file that is there and not empty counts as done, and
 * only the unbroken run from frame 0: the first gap is where the earlier render stopped.
 */
export function planResume({ files = [], sidecar = null, key, frames, prefix }) {
  const have = new Map((files || []).map((f) => [f.name, Number(f.size) || 0])), there = (i) => have.get(frameName(prefix, i, frames)) > 0;
  const any = [...have.keys()].some((n) => n.startsWith(`${prefix}_`) && /_\d{5,}\.png$/.test(n));
  if (!sidecar || sidecar.key !== key || sidecar.frames !== frames) return { start: 0, done: 0, resumed: false, clash: any };
  let start = 0; while (start < frames && there(start)) start++;
  return { start, done: start, resumed: start > 0, clash: false };
}
/** The sidecar's content. */
export function sidecarOf({ key, project, plan, quality, view, done }) {
  return { app: "AquaFlow Render", kind: "image sequence", key, project, width: plan.width, height: plan.height, fps: plan.fps, from: plan.startS, to: plan.startS + plan.durationS, frames: plan.frames, quality, view, done, updated: new Date().toISOString() };
}
/** The note written beside the frames: what they are and how to make a film of them. */
export function sequenceNote({ prefix, plan, quality, audioName = null }) {
  const d = frameDigits(plan.frames);
  return [
    "AquaFlow Render image sequence",
    `Frames:     ${frameName(prefix, 0, plan.frames)} … ${frameName(prefix, plan.frames - 1, plan.frames)} (${plan.frames} frames)`,
    `Size/rate:  ${plan.width}x${plan.height} @ ${plan.fps} fps`,
    `Show time:  ${plan.startS.toFixed(2)} s → ${(plan.startS + plan.durationS).toFixed(2)} s`,
    `Quality:    ${quality}`,
    audioName ? `Audio:      ${audioName} (starts with frame 0)` : "Audio:      none",
    "",
    `ffmpeg:     ffmpeg -framerate ${plan.fps} -start_number 0 -i ${prefix}_%0${d}d.png${audioName ? ` -i ${audioName}` : ""} -c:v libx264 -pix_fmt yuv420p${audioName ? " -c:a aac -shortest" : ""} ${prefix}.mp4`,
    "",
  ].join("\r\n");
}
/** 16-bit PCM WAV bytes from planar Float32 channels. */
export function wavBytes(channels, sampleRate) {
  const ch = Math.max(1, channels.length), len = channels[0]?.length || 0, data = len * ch * 2, v = new DataView(new ArrayBuffer(44 + data));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + data, true); str(8, "WAVE"); str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, data, true);
  let o = 44; for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { const x = Math.max(-1, Math.min(1, channels[c]?.[i] || 0)); v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); o += 2; }
  return new Uint8Array(v.buffer);
}
