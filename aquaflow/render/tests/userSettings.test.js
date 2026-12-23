import { describe, expect, it } from "vitest";
import { buildWaterFeatures, fallLook } from "../src/waterFeatures.js";
import { LOOK, skyLook, waterLook } from "../src/engine/engine.js";
import { POOL_FRAG, POOL_VERT, SHEET_FRAG, SHEET_VERT } from "../src/engine/siteShaders.js";
import { WATER_COLOURS } from "@af/engineering/waterLooks.js";

const fall = (extra = {}) => ({ id: "f", type: "fall", lip: [{ x: 0, z: 0 }, { x: 4, z: 0 }], level: 4, drop: 4, flow: 80, ...extra });
const river = (extra = {}) => ({ id: "r", type: "river", path: [{ x: 0, z: 0, level: 2, width: 4 }, { x: 10, z: 0, level: 1.9, width: 4, drop: 2.5 }, { x: 20, z: 0, level: -0.7, width: 4 }], ...extra });

describe("user settings of falls (waterLooks.js)", () => {
  it("left out, a fall is built exactly as before: automatic columns, glassy lip, veils, foam and mist at 1", () => {
    const a = buildWaterFeatures([fall()]), b = buildWaterFeatures([fall({ columns: undefined, glassyLip: null })]);
    expect(a.sheets[0].look).toEqual({ columns: -1, glassyLip: 1, veils: 1 });
    expect(b.sheets[0].look).toEqual(a.sheets[0].look);
    expect(fallLook({})).toEqual({ columns: -1, glassyLip: 1, veils: 1, footFoam: 1, footMist: 1 });
    // the stirs, splashes and mists of the foot are those of a fall without the settings
    const strip = (w) => ({ stirs: w.stirs.map(({ level01, ...s }) => s), mists: w.mists.map(({ level01, ...s }) => s), splashes: w.splashes.map(({ level01, ...s }) => s) });
    expect(strip(buildWaterFeatures([fall({ footFoam: 1, footMist: 1 })]))).toEqual(strip(a));
    expect(a.stirs.length).toBeGreaterThan(0); expect(a.mists.length).toBeGreaterThan(0); expect(a.splashes.length).toBeGreaterThan(0);
  });
  it("rock gaps, glassy lip and veils go to the sheet; foam and mist at the foot scale its stirs and spray", () => {
    const a = buildWaterFeatures([fall()]), b = buildWaterFeatures([fall({ columns: 0.6, glassyLip: 1.8, veils: 0.4, footFoam: 0.5, footMist: 2 })]);
    expect(b.sheets[0].look).toEqual({ columns: 0.6, glassyLip: 1.8, veils: 0.4 });
    expect(b.stirs.length).toBe(a.stirs.length); b.stirs.forEach((s, i) => { expect(s.k).toBeCloseTo(a.stirs[i].k * 0.5); expect(s.r).toBeCloseTo(a.stirs[i].r); });
    b.mists.forEach((m, i) => expect(m.H).toBeCloseTo(a.mists[i].H * 2)); b.splashes.forEach((m, i) => expect(m.H).toBeCloseTo(a.splashes[i].H * 2));
    const none = buildWaterFeatures([fall({ footFoam: 0, footMist: 0 })]);
    expect(none.stirs.length).toBe(0); expect(none.mists.length).toBe(0); expect(none.splashes.length).toBe(0); expect(none.sheets.length).toBe(1);
  });
  it("a river's steps take the river's fall settings", () => {
    const w = buildWaterFeatures([river({ columns: 0.3, veils: 2, footMist: 0 })]);
    expect(w.sheets[0].look).toEqual({ columns: 0.3, glassyLip: 1, veils: 2 }); expect(w.mists.length).toBe(0);
    expect(buildWaterFeatures([river()]).sheets[0].look).toEqual({ columns: -1, glassyLip: 1, veils: 1 });
  });
});

describe("user settings of rivers", () => {
  it("every vertex of a river carries white water, foam round stones and wakes (1, 1, 1 when left out)", () => {
    const at = (w) => [...w.surfaces[0].geometry.attributes.aLook.array];
    const d = at(buildWaterFeatures([river()])); expect(d.length).toBe(buildWaterFeatures([river()]).surfaces[0].geometry.attributes.position.count * 3); expect(new Set(d)).toEqual(new Set([1]));
    const s = buildWaterFeatures([river({ whiteWater: 1.5, stoneFoam: 0, wakes: 2 })]);
    for (const surf of s.surfaces) { const a = surf.geometry.attributes.aLook.array; for (let i = 0; i < a.length; i += 3) expect([a[i], a[i + 1], a[i + 2]]).toEqual([1.5, 0, 2]); }
    expect(s.surfaces[0].look).toEqual([1.5, 0, 2]);
  });
  it("the shaders read the settings only as multipliers", () => {
    expect(POOL_VERT).toContain("in vec3 aLook"); expect(POOL_FRAG).toContain("in vec3 vLook");
    expect(POOL_FRAG).toContain("cov=min(0.9,cov*vLook.x)"); expect(POOL_FRAG).toContain("wake*=vLook.z");
    expect(SHEET_FRAG).toContain("uniform float uCols, uGlass, uVeils"); expect(SHEET_VERT).toContain("off*=0.5+0.5*uVeils");
  });
});

describe("water colour and clarity (look.waterColour, look.clarity)", () => {
  it("left out, the look is the same object: clear water as before", () => {
    const L = structuredClone(LOOK); expect(waterLook(L)).toBe(L); expect(waterLook({ ...L, clarity: 1 })).toEqual({ ...L, clarity: 1 });
    expect(waterLook({ ...L, waterColour: "clear" }).absorb).toEqual(LOOK.absorb); expect(waterLook({ ...L, waterColour: "clear" }).scatter).toEqual(LOOK.scatter);
    expect(WATER_COLOURS.clear.absorb).toEqual(LOOK.absorb); expect(WATER_COLOURS.clear.scatter).toEqual(LOOK.scatter);
  });
  it("a colour preset sets absorption and scatter; clarity divides the absorption", () => {
    const g = waterLook({ ...LOOK, waterColour: "glacial" }); expect(g.absorb).toEqual(WATER_COLOURS.glacial.absorb); expect(g.scatter).toEqual(WATER_COLOURS.glacial.scatter);
    expect(g.scatter[2]).toBeGreaterThan(LOOK.scatter[2] * 2);   // turquoise: strong blue-green scatter
    const p = waterLook({ ...LOOK, waterColour: "peat" }); expect(p.absorb[2]).toBeGreaterThan(p.absorb[1]); expect(p.absorb[1]).toBeGreaterThan(p.absorb[0]);   // brown: blue goes first
    const c = waterLook({ ...LOOK, clarity: 2 }); c.absorb.forEach((x, i) => expect(x).toBeCloseTo(LOOK.absorb[i] / 2));
    const m = waterLook({ ...LOOK, waterColour: "green", clarity: 0.5 }); m.absorb.forEach((x, i) => expect(x).toBeCloseTo(WATER_COLOURS.green.absorb[i] * 2));
  });
  it("a project's own absorption stays under a preset; skyLook and waterLook combine", () => {
    const own = [0.3, 0.1, 0.05]; expect(waterLook({ ...LOOK, absorb: own, waterColour: "peat" }).absorb).toEqual(own);
    const L = waterLook(skyLook({ ...LOOK, sky: "sunny", waterColour: "glacial", caustics: 1.5 }));
    expect(L.absorb).toEqual(WATER_COLOURS.glacial.absorb); expect(L.caustics).toBe(1.5); expect(L.stars).toBe(0);
  });
});
