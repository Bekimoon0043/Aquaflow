import { describe, it, expect } from "vitest";
import { DEFAULT_CLIP, MAX_CLIP_SPEED, clipKey, clipProps, clipTime, normalizeClip } from "../modelClips";

describe("model clips: settings", () => {
  it("a model without settings plays its first clip in a loop at its own speed", () => {
    expect(normalizeClip(undefined)).toEqual({ ...DEFAULT_CLIP });
    expect(normalizeClip(null, ["Walk", "Wave"]).name).toBe("Walk");
    expect(normalizeClip({ name: "Wave" }, ["Walk", "Wave"]).name).toBe("Wave");
    expect(normalizeClip({ name: "Gone" }, ["Walk", "Wave"]).name).toBe("Walk");    // the file changed: fall back to the first clip
    expect(normalizeClip({ name: "Gone" }, []).name).toBe("");
  });
  it("keeps the numbers sane", () => {
    expect(normalizeClip({ speed: "fast", offset: "soon" })).toMatchObject({ speed: 1, offset: 0 });
    expect(normalizeClip({ speed: 500 }).speed).toBe(MAX_CLIP_SPEED);
    expect(normalizeClip({ speed: -500 }).speed).toBe(-MAX_CLIP_SPEED);
    expect(normalizeClip({ play: false, loop: false })).toMatchObject({ play: false, loop: false });
  });
  it("stores nothing for the defaults, so an untouched model saves as before", () => {
    expect(clipProps({})).toBeUndefined();
    expect(clipProps({ name: "", speed: 1, offset: 0, play: true, loop: true })).toBeUndefined();
    expect(clipProps({ speed: 2 })).toEqual({ name: "", play: true, loop: true, speed: 2, offset: 0 });
    expect(JSON.parse(JSON.stringify(clipProps({ name: "Wave", loop: false, offset: 3 })))).toEqual({ name: "Wave", play: true, loop: false, speed: 1, offset: 3 });
  });
  it("the key changes with every setting", () => {
    const keys = [{}, { name: "a" }, { play: false }, { loop: false }, { speed: 2 }, { offset: 1 }].map(clipKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(clipKey({ speed: 1 })).toBe(clipKey(undefined));
  });
});

describe("model clips: time inside the clip is a function of the show time", () => {
  it("loops", () => {
    expect(clipTime({}, 2, 0)).toBe(0);
    expect(clipTime({}, 2, 0.5)).toBeCloseTo(0.5);
    expect(clipTime({}, 2, 2.5)).toBeCloseTo(0.5);
    expect(clipTime({}, 2, 7)).toBeCloseTo(1);
  });
  it("speed", () => {
    expect(clipTime({ speed: 2 }, 2, 0.5)).toBeCloseTo(1);
    expect(clipTime({ speed: 0.5 }, 2, 3)).toBeCloseTo(1.5);
    expect(clipTime({ speed: 0 }, 2, 9)).toBe(0);
  });
  it("offset shifts the start; a looping clip is already running before it", () => {
    expect(clipTime({ offset: 3 }, 2, 3)).toBeCloseTo(0);
    expect(clipTime({ offset: 3 }, 2, 3.5)).toBeCloseTo(0.5);
    expect(clipTime({ offset: 3 }, 2, 2.5)).toBeCloseTo(1.5);      // wrapped, never negative
    expect(clipTime({ offset: 0.5 }, 2, 0)).toBeCloseTo(1.5);
  });
  it("played once: waits on the first frame, then holds the last", () => {
    const once = { loop: false, offset: 3 };
    expect(clipTime(once, 2, 0)).toBe(0);
    expect(clipTime(once, 2, 3)).toBe(0);
    expect(clipTime(once, 2, 4)).toBeCloseTo(1);
    expect(clipTime(once, 2, 5)).toBe(2);
    expect(clipTime(once, 2, 60)).toBe(2);
  });
  it("backwards", () => {
    expect(clipTime({ speed: -1 }, 2, 0.5)).toBeCloseTo(1.5);
    expect(clipTime({ speed: -1, loop: false }, 2, 0)).toBe(2);     // starts on the last frame
    expect(clipTime({ speed: -1, loop: false }, 2, 0.5)).toBeCloseTo(1.5);
    expect(clipTime({ speed: -1, loop: false }, 2, 9)).toBe(0);
  });
  it("is always inside the clip and the same for the same show time", () => {
    for (const clip of [{}, { speed: -3.3, offset: 1.7 }, { loop: false, speed: 2.5, offset: -4 }]) {
      for (let t = -5; t < 40; t += 0.37) {
        const a = clipTime(clip, 1.3, t);
        expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThanOrEqual(1.3);
        expect(clipTime(clip, 1.3, t)).toBe(a);
      }
    }
    expect(clipTime({}, 0, 5)).toBe(0);
    expect(clipTime({}, NaN, 5)).toBe(0);
  });
});
