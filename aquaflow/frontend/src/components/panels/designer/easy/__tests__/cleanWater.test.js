// Clean water (render.renderStudio.look.jetLook = "smooth"): the jet's shape, its end at the top, and leans that survive water clips.
import { describe, expect, it } from "vitest";
import { plumeLight, plumeWidth } from "../../../../../engineering/waterGrain";
import { topVanish } from "../EasyScene";
import { createStreamMesh, createStreamWriter } from "../streamRibbons";
import { evaluateShowFrameAt } from "../../../../../show/evaluateShowFrame";

describe("clean water", () => {
  it("opens from a cord into a plume that thins out", () => {
    expect(plumeWidth(0)).toBe(1); expect(plumeWidth(1)).toBeGreaterThan(4); expect(plumeWidth(0.2)).toBeLessThan(2);
    expect(plumeLight(0)).toBe(1); expect(plumeLight(1)).toBeLessThan(0.4);
  });
  it("opens steadily with height, without a flat cap where the water slows at the top", () => {
    const at = (h) => plumeWidth(1 - Math.sqrt(1 - h));   // width at a height, 0..1 of the jet
    for (let h = 0.05; h <= 1.0001; h += 0.05) expect(at(Math.min(1, h)) - at(h - 0.05)).toBeLessThan(0.6);
  });
  it("is whole on the way up and gone at the top, so nothing falls back", () => {
    const vy = 20, top = vy / 9.81;
    expect(topVanish(0.5 * top, vy)).toBe(1); expect(topVanish(top, vy)).toBe(0); expect(topVanish(1.5 * top, vy)).toBe(0);
  });
  it("neighbouring pieces of a stream know each other; a cut separates them", () => {
    const mesh = createStreamMesh(8), w = createStreamWriter(mesh), g = mesh.geometry.attributes;
    w.point(0, 0, 0, 1, 1, 1, 1, 5, 0); w.point(0, 1, 0, 1, 1, 1, 1, 4, 0.5); w.point(1, 2, 0, 1, 1, 1, 1, 3, 1);
    w.cut(); w.point(5, 0, 0, 1, 1, 1, 1); w.point(5, 1, 0, 1, 1, 1, 1);
    expect(w.finish()).toBe(3);
    expect([...g.aAfter.array.slice(0, 3)]).toEqual([1, 2, 0]); expect([...g.aBefore.array.slice(3, 6)]).toEqual([0, 0, 0]);
    expect([...g.aBefore.array.slice(6, 9)]).toEqual([5, 0, 0]);
    expect([...g.aFlow.array.slice(0, 4)]).toEqual([5, 0, 4, 0.5]); expect(g.aFlow.array[9]).toBe(-1);   // plain ribbon
  });
});

describe("a held lean and the water of the same nozzle", () => {
  const fixtures = [{ id: "o", type: "motion_nozzle_1d_tilt_motor", engineering: {} }];
  const lean = { id: "a", fixtureId: "o", type: "motion_angle", start: 0, end: 10, value: -26 };
  const water = { id: "w", fixtureId: "o", type: "motion_intensity", start: 0, end: 10, value: 70, pan: 0, tilt: 0 };
  it("keeps the angle whichever clip comes first", () => {
    for (const clips of [[lean, water], [water, lean]]) expect(evaluateShowFrameAt({ fixtures, clips }, 5).fixtures.o.motion.pan).toBe(-26);
  });
  it("a water clip's own aim still counts without a swing", () => {
    expect(evaluateShowFrameAt({ fixtures, clips: [{ ...water, pan: 12 }] }, 5).fixtures.o.motion.pan).toBe(12);
  });
});
