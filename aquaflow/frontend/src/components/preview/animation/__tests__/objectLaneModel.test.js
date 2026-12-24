import { describe, it, expect } from "vitest";
import { addObjectKey, normalizeObjectTracks } from "../objectTrack";
import { snapBeat } from "../../../../show/showModel";
import { OBJECT_ROW_HEIGHT, changeKey, copyKeyTo, dragKeyTime, laneRows, lanesHeight, moveKey, neighbourKey, removeKey } from "../objectLaneModel";
import { animationLength, blankShowPlan } from "../showClock";
import { createICANPreviewPlan, evaluateICANPreview } from "../../../../hardware/icanPatternPreview";

const key = (id, t, x) => ({ id, t, position: { x, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } });
const tracks = () => normalizeObjectTracks({
  box: { keys: [key("a", 0, 0), key("b", 5, 10), key("c", 8, 4)] },
  "model-10": { keys: [key("m", 2, 1)] },
  "model-2": { keys: [key("n", 1, 1)] },
});

describe("object lanes: rows", () => {
  it("one row per animated object, by name (numbers in order)", () => {
    const names = { box: "Kiosk", "model-10": "Boat 10", "model-2": "Boat 2" };
    expect(laneRows(tracks(), (id) => names[id]).map((r) => r.name)).toEqual(["Boat 2", "Boat 10", "Kiosk"]);
    expect(laneRows(tracks())[0].track.keys.length).toBeGreaterThan(0);
    expect(laneRows({}).length).toBe(0);
    expect(laneRows(null).length).toBe(0);
  });
  it("height: a row each, one row for the hint when nothing is animated, none when closed", () => {
    expect(lanesHeight(true, 3)).toBe(3 * OBJECT_ROW_HEIGHT);
    expect(lanesHeight(true, 0)).toBe(OBJECT_ROW_HEIGHT);
    expect(lanesHeight(false, 3)).toBe(0);
  });
});

describe("object lanes: dragging a key", () => {
  it("pixels to seconds at the timeline's zoom, never before 0", () => {
    expect(dragKeyTime(5, 40, 20, (t) => t)).toBeCloseTo(7);
    expect(dragKeyTime(5, -400, 20, (t) => t)).toBe(0);
  });
  it("snaps like the patterns: a tenth of a second, or the beat grid with Beat snap", () => {
    const tenth = (v) => Math.max(0, Math.round(v * 10) / 10);
    expect(dragKeyTime(5, 13, 20, tenth)).toBeCloseTo(5.7);          // 5.65 → 5.7
    const tempo = [{ time: 0, bpm: 120 }];                           // 120 bpm: a beat every 0.5 s, the grid is its quarters
    const beats = (v) => snapBeat(Math.max(0, v), tempo);
    const t = dragKeyTime(5, 13, 20, beats);
    expect(t).toBe(snapBeat(5.65, tempo));
    expect(t).toBeCloseTo(5.625, 6);
  });
  it("moves the key in its track and keeps the keys in time order", () => {
    const next = moveKey(tracks(), "box", "a", 6);
    expect(next.box.keys.map((k) => [k.id, k.t])).toEqual([["b", 5], ["a", 6], ["c", 8]]);
    expect(moveKey(tracks(), "nobody", "a", 6)).toEqual(tracks());
  });
  it("a key dropped on another replaces it", () => {
    const next = moveKey(tracks(), "box", "a", 5);
    expect(next.box.keys.map((k) => k.id)).toEqual(["a", "c"]);
    expect(next.box.keys[0].position.x).toBe(0);
  });
});

describe("object lanes: copy, delete, change", () => {
  it("copies a key to another time with its pose", () => {
    const { tracks: next, id } = copyKeyTo(tracks(), "box", "a", 12);
    expect(id).toBeTruthy();
    expect(next.box.keys.length).toBe(4);
    const copy = next.box.keys.find((k) => k.id === id);
    expect(copy.t).toBe(12);
    expect(copy.position).toEqual({ x: 0, y: 0, z: 0 });
    expect(next.box.keys.find((k) => k.id === "a").t).toBe(0);      // the original stays
  });
  it("a copy onto itself or of a missing key does nothing", () => {
    const all = tracks();
    expect(copyKeyTo(all, "box", "a", 0)).toEqual({ tracks: all, id: null });
    expect(copyKeyTo(all, "box", "zz", 3)).toEqual({ tracks: all, id: null });
    expect(copyKeyTo(all, "nobody", "a", 3)).toEqual({ tracks: all, id: null });
  });
  it("deleting the last key takes the track with it", () => {
    expect(removeKey(tracks(), "box", "b").box.keys.map((k) => k.id)).toEqual(["a", "c"]);
    expect(removeKey(tracks(), "model-2", "n")["model-2"]).toBeUndefined();
  });
  it("changes how a key moves on", () => {
    expect(changeKey(tracks(), "box", "b", { ease: "hold" }).box.keys[1].ease).toBe("hold");
  });
  it("previous and next key from the playhead", () => {
    const t = tracks().box;
    expect(neighbourKey(t, 5, -1).id).toBe("a");
    expect(neighbourKey(t, 5, 1).id).toBe("c");
    expect(neighbourKey(t, 0, -1)).toBeNull();
    expect(neighbourKey(t, 8, 1)).toBeNull();
    expect(neighbourKey(null, 1, 1)).toBeNull();
  });
});

describe("the clock of a project that has movement but no patterns", () => {
  it("is as long as the movement needs", () => {
    expect(animationLength({}, null)).toBe(0);
    expect(animationLength(null, { keys: [] })).toBe(0);
    expect(animationLength(tracks(), null)).toBe(30);
    expect(animationLength({ box: addObjectKey(tracks().box, key("z", 47.2, 0)) }, null)).toBe(58);
    expect(animationLength({}, { keys: [{ t: 0 }, { t: 95 }] })).toBe(105);
    expect(animationLength({}, { keys: [{ t: 5000 }] })).toBe(600);
  });
  it("is a plan the preview clock accepts, with no water in it", () => {
    for (const seconds of [1, 30, 58, 60, 60.05, 105, 600, 5000]) {
      const plan = createICANPreviewPlan(blankShowPlan(seconds), 1);
      expect(plan.duration).toBeCloseTo(Math.min(600, Math.max(1, seconds)), 1);
      expect(plan.visualClips).toEqual([]);
    }
    const plan = createICANPreviewPlan(blankShowPlan(30), 1);
    expect(() => evaluateICANPreview(plan, 12, [], false)).not.toThrow();
  });
});
