import { describe, expect, it } from "vitest";
import { frameDigits, frameName, sidecarName, sequencePrefix, settingsKey, fnv, planResume, sidecarOf, sequenceNote, wavBytes } from "../src/output.js";

const prefix = "Lagoon", files = (n, extra = []) => [...Array.from({ length: n }, (_, i) => ({ name: frameName(prefix, i, 48), size: 1000 + i })), ...extra];

describe("image sequence: names", () => {
  it("numbers frames from 0 with at least five digits, as the Studio's sequences", () => {
    expect(frameName("Lagoon", 0, 1547)).toBe("Lagoon_00000.png"); expect(frameName("Lagoon", 1546, 1547)).toBe("Lagoon_01546.png");
    expect(frameDigits(100000)).toBe(5); expect(frameDigits(100001)).toBe(6); expect(frameName("x", 7, 250000)).toBe("x_000007.png");
    expect(sidecarName("Lagoon")).toBe("Lagoon_sequence.json");
  });
  it("makes a prefix that is safe as a file name", () => {
    expect(sequencePrefix("Odaa & Gadaa · 3Obsa — ten patterns")).toBe("Odaa_Gadaa_3Obsa_ten_patterns"); expect(sequencePrefix("")).toBe("AquaFlow"); expect(sequencePrefix("x".repeat(90))).toHaveLength(40);
  });
});

describe("image sequence: continuing a stopped render", () => {
  const key = settingsKey({ width: 1920, quality: "good" }), sidecar = { key, frames: 48 };
  it("an empty folder starts at frame 0", () => {
    expect(planResume({ files: [], sidecar: null, key, frames: 48, prefix })).toEqual({ start: 0, done: 0, resumed: false, clash: false });
  });
  it("the same settings continue after the last finished frame", () => {
    expect(planResume({ files: files(17), sidecar, key, frames: 48, prefix })).toEqual({ start: 17, done: 17, resumed: true, clash: false });
  });
  it("a gap or an empty file ends the finished run: the render continues there", () => {
    const gap = files(20).filter((f) => f.name !== frameName(prefix, 9, 48)); expect(planResume({ files: gap, sidecar, key, frames: 48, prefix }).start).toBe(9);
    const empty = files(20).map((f) => (f.name === frameName(prefix, 12, 48) ? { ...f, size: 0 } : f)); expect(planResume({ files: empty, sidecar, key, frames: 48, prefix }).start).toBe(12);
  });
  it("a finished sequence has nothing left to render", () => {
    expect(planResume({ files: files(48), sidecar, key, frames: 48, prefix })).toMatchObject({ start: 48, resumed: true });
  });
  it("other settings, another length or no record: starts over and says the folder holds other frames", () => {
    expect(planResume({ files: files(17), sidecar: { key: "other", frames: 48 }, key, frames: 48, prefix })).toEqual({ start: 0, done: 0, resumed: false, clash: true });
    expect(planResume({ files: files(17), sidecar: { key, frames: 96 }, key, frames: 48, prefix }).clash).toBe(true);
    expect(planResume({ files: files(17), sidecar: null, key, frames: 48, prefix }).clash).toBe(true);
    // other files in the folder are no clash: another project's frames, the song, a half-written frame
    expect(planResume({ files: [{ name: "River_00000.png", size: 5 }, { name: "Lagoon_audio.wav", size: 5 }, { name: "Lagoon_00003.png.part", size: 5 }], sidecar: null, key, frames: 48, prefix }).clash).toBe(false);
  });
  it("the settings key is the same for the same settings in any order, and changes with any of them", () => {
    const a = settingsKey({ width: 1920, look: { exposure: 1, site: [0.16, 0.15, 0.138] }, view: [{ t: 0, position: { x: 1, y: 2, z: 3 } }] });
    expect(settingsKey({ view: [{ position: { z: 3, y: 2, x: 1 }, t: 0 }], look: { site: [0.16, 0.15, 0.138], exposure: 1 }, width: 1920 })).toBe(a);
    expect(settingsKey({ width: 1920, look: { exposure: 1.05, site: [0.16, 0.15, 0.138] }, view: [{ t: 0, position: { x: 1, y: 2, z: 3 } }] })).not.toBe(a);
    expect(settingsKey({ width: 1920, look: { exposure: 1, site: [0.16, 0.15, 0.138] }, view: [{ t: 0, position: { x: 1, y: 2, z: 3.5 } }] })).not.toBe(a);
    expect(settingsKey({ a: 1, skip: undefined, fn: () => 1 })).toBe(settingsKey({ a: 1 })); expect(a).toMatch(/^[0-9a-f]{8}$/);
  });
  it("the project's digest tells one file from another", () => {
    expect(fnv(new Uint8Array([1, 2, 3]))).toBe(fnv(new Uint8Array([1, 2, 3]))); expect(fnv(new Uint8Array([1, 2, 3]))).not.toBe(fnv(new Uint8Array([1, 2, 4]))); expect(fnv(new Uint8Array(0))).toBe("811c9dc5");
  });
});

describe("image sequence: what lies beside the frames", () => {
  const plan = { width: 1920, height: 1080, fps: 24, frames: 48, startS: 12, durationS: 2 };
  it("the record says what the frames were rendered with", () => {
    expect(sidecarOf({ key: "abc", project: "Lagoon", plan, quality: "good", view: "Camera track of the show", done: 17 })).toMatchObject({ key: "abc", frames: 48, width: 1920, height: 1080, fps: 24, from: 12, to: 14, quality: "good", done: 17 });
  });
  it("the note names the first and last frame and the ffmpeg line that joins them with the song", () => {
    const n = sequenceNote({ prefix, plan, quality: "good", audioName: "Lagoon_audio.wav" });
    expect(n).toContain("Lagoon_00000.png … Lagoon_00047.png (48 frames)"); expect(n).toContain("ffmpeg -framerate 24 -start_number 0 -i Lagoon_%05d.png -i Lagoon_audio.wav"); expect(n).toContain("-shortest Lagoon.mp4");
    expect(sequenceNote({ prefix, plan, quality: "good" })).toContain("Audio:      none");
  });
  it("writes the song as 16-bit WAV", () => {
    const w = wavBytes([new Float32Array([0, 1, -1, 0.5]), new Float32Array([0, -1, 1, 2])], 48000), v = new DataView(w.buffer);
    expect(String.fromCharCode(...w.slice(0, 4))).toBe("RIFF"); expect(String.fromCharCode(...w.slice(8, 12))).toBe("WAVE"); expect(w.length).toBe(44 + 4 * 2 * 2);
    expect(v.getUint16(22, true)).toBe(2); expect(v.getUint32(24, true)).toBe(48000); expect(v.getUint16(34, true)).toBe(16);
    expect([v.getInt16(44, true), v.getInt16(48, true), v.getInt16(50, true), v.getInt16(52, true), v.getInt16(58, true)]).toEqual([0, 32767, -32768, -32768, 32767]);
  });
});
