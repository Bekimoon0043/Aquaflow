import { describe, expect, it } from "vitest";
import { FALL_LOOK_KEYS, FALL_PRESETS, RIVER_LOOK_KEYS, RIVER_PRESETS, WATER_COLOURS, lookValue, presetOf, presetPatch, renderLookValue, setRenderLook, waterOptics, withLookKeys } from "../waterLooks";
import { normalizeFall } from "../waterFalls";
import { normalizeRiver } from "../waterRivers";
import { composeActiveBasin, reconcileBasins } from "../basins";

const FALL = { type: "fall", id: "f", lip: [{ x: 0, y: 0 }, { x: 4, y: 0 }], level: 3, drop: 2, flow: 40 };
const RIVER = { type: "river", id: "r", path: [{ x: 0, y: 0, level: 1, width: 3 }, { x: 5, y: 0, level: 0.8, width: 3 }], depth: 0.4, speed: 0.8 };

describe("water look settings", () => {
  it("a fall or river without them keeps no look keys after normalising (old projects unchanged)", () => {
    const f = normalizeFall(FALL), r = normalizeRiver(RIVER);
    for (const k of FALL_LOOK_KEYS) expect(k in f).toBe(false);
    for (const k of [...RIVER_LOOK_KEYS, ...FALL_LOOK_KEYS]) expect(k in r).toBe(false);
  });
  it("keeps set values in range and drops what is not a number", () => {
    const f = normalizeFall({ ...FALL, columns: 3, glassyLip: -1, veils: "1.5", footFoam: "auto", footMist: null });
    expect(f).toMatchObject({ columns: 1, glassyLip: 0, veils: 1.5 }); expect("footFoam" in f).toBe(false); expect("footMist" in f).toBe(false);
    const r = normalizeRiver({ ...RIVER, whiteWater: 5, wakes: 0.5, columns: 0.2 });
    expect(r).toMatchObject({ whiteWater: 2, wakes: 0.5, columns: 0.2 });
    expect(withLookKeys({ a: 1, veils: 2 }, {}, ["veils"])).toEqual({ a: 1 });
  });
  it("defaults: columns automatic (null), every other setting 1", () => {
    expect(lookValue({}, "columns")).toBe(null); expect(lookValue({ columns: 0 }, "columns")).toBe(0);
    for (const k of ["glassyLip", "veils", "footFoam", "footMist", "whiteWater", "stoneFoam", "wakes"]) expect(lookValue({}, k)).toBe(1);
  });
  it("presets set their keys, reset the others, and are recognised", () => {
    const rocky = FALL_PRESETS.find((p) => p.key === "rocky"), natural = FALL_PRESETS.find((p) => p.key === "natural");
    const patch = presetPatch(rocky, FALL_LOOK_KEYS); expect(patch).toEqual(rocky.set);
    expect(presetOf(normalizeFall({ ...FALL, ...patch }), FALL_PRESETS, FALL_LOOK_KEYS)).toBe("rocky");
    expect(Object.values(presetPatch(natural, FALL_LOOK_KEYS)).every((v) => v === undefined)).toBe(true);
    expect(presetOf(FALL, FALL_PRESETS, FALL_LOOK_KEYS)).toBe("natural");
    expect(presetOf({ ...FALL, veils: 1.33 }, FALL_PRESETS, FALL_LOOK_KEYS)).toBe(null);
    expect(presetOf(RIVER, RIVER_PRESETS, RIVER_LOOK_KEYS)).toBe("flowing");
    expect(presetOf({ ...RIVER, speed: 1.6, whiteWater: 1.4, stoneFoam: 1.4, wakes: 1.5 }, RIVER_PRESETS, RIVER_LOOK_KEYS)).toBe("rapids");
    expect(presetOf({ ...RIVER, speed: 1.2 }, RIVER_PRESETS, RIVER_LOOK_KEYS)).toBe(null);
  });
});

describe("the picture's look for AquaFlow Render (render.renderStudio.look)", () => {
  it("a setting set back to the default is taken out: a look left alone is empty", () => {
    let L = setRenderLook({}, "sky", "sunny"); expect(L).toEqual({ sky: "sunny" });
    L = setRenderLook(L, "sunEl", 20); L = setRenderLook(L, "clarity", 9); expect(L).toEqual({ sky: "sunny", sunEl: 20, clarity: 3 });
    L = setRenderLook(L, "clarity", null); L = setRenderLook(L, "sunEl", undefined); expect(L).toEqual({ sky: "sunny" });
    expect(setRenderLook(L, "sky", "")).toEqual({});
    expect(setRenderLook({}, "nonsense", 1)).toEqual({});
  });
  it("another sky drops the sun and clouds of the old one; night can be chosen on purpose", () => {
    expect(setRenderLook({ sky: "sunny", sunEl: 20, clouds: 0.2, wet: 0.5 }, "sky", "golden")).toEqual({ sky: "golden", wet: 0.5 });
    expect(setRenderLook({}, "sky", "night")).toEqual({ sky: "night" });
  });
  it("controls show the saved value, else the sky preset's sun, else the default", () => {
    expect(renderLookValue({}, "sky")).toBe(""); expect(renderLookValue({ sky: "golden" }, "sunEl")).toBe(9);
    expect(renderLookValue({ sky: "golden", sunEl: 30 }, "sunEl")).toBe(30); expect(renderLookValue({}, "clarity")).toBe(1); expect(renderLookValue({}, "wet")).toBe(0);
  });
  it("water colours: clear is AquaFlow Render's own default; clarity divides the absorption", () => {
    expect(waterOptics({})).toEqual({ absorb: [0.42, 0.13, 0.10], scatter: [0.018, 0.036, 0.032] });
    expect(waterOptics({ waterColour: "peat", clarity: 2 }).absorb).toEqual(WATER_COLOURS.peat.absorb.map((x) => x / 2));
    expect(Object.keys(WATER_COLOURS)).toEqual(["clear", "green", "glacial", "peat"]);
  });
});

describe("a basin's clear water (basin.clearWater)", () => {
  const pts = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }], geometry = { type: "polygon", points: pts, closed: true };
  it("is kept when basin 1 is rebuilt from the legacy geometry, and absent stays absent", () => {
    const list = reconcileBasins({ basins: [{ id: "b1", name: "A", outer: pts, clearWater: true }, { id: "b2", name: "B", outer: pts.map((p) => ({ x: p.x + 9, y: p.y })), clearWater: false }], geometry });
    expect(list.map((b) => b.clearWater)).toEqual([true, false]);
    expect("clearWater" in reconcileBasins({ basins: [{ id: "b1", outer: pts }], geometry })[0]).toBe(false);
    expect(composeActiveBasin([{ id: "b1", name: "A", outer: pts, clearWater: false }], 0, { geometry })[0].clearWater).toBe(false);
  });
});
