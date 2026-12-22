import { describe, expect, it } from "vitest";
import { buildWaterFeatures, lipFlow, normalOf, weirsOf } from "../src/waterFeatures.js";
import { buildRenderScene } from "../src/project.js";

const source = { level: () => 1, pan: () => 0, tilt: () => 0, roll: () => 0, color: () => null, fan: () => 90 };

describe("water features", () => {
  it("water leaves a lip at critical depth and speed", () => {
    const { hc, v } = lipFlow(0.06);                 // 60 L/s per metre of lip
    expect(hc).toBeCloseTo(Math.cbrt(0.0036 / 9.81), 6); expect(v).toBeCloseTo(Math.sqrt(9.81 * hc), 6); expect(v * hc).toBeCloseTo(0.06, 6);
  });
  it("a step in a river splits it into two surfaces joined by a fall across the width", () => {
    const river = { id: "r", type: "river", path: [{ x: 0, z: 0, level: 2, width: 4 }, { x: 10, z: 0, level: 1.9, width: 4, drop: 1.5 }, { x: 20, z: 0, level: -0.5, width: 4 }], banks: true };
    const w = buildWaterFeatures([river]);
    expect(w.surfaces.length).toBe(2); expect(w.sheets.length).toBe(1);
    const fall = w.sheets[0]; expect(fall.kind).toBe(0); expect(fall.level).toBeCloseTo(1.9); expect(fall.drop).toBeCloseTo(1.5);
    const span = Math.hypot(fall.lip.at(-1).x - fall.lip[0].x, fall.lip.at(-1).z - fall.lip[0].z); expect(span).toBeCloseTo(4, 1);
    expect(w.stirs.length).toBeGreaterThan(0); expect(w.mists.length).toBeGreaterThan(0);   // 1.5 m drop throws spray
    expect(w.surfaces[1].level).toBeCloseTo(-0.5); expect(w.banks.length).toBe(3);
    // water speeds up where the river is steep
    const f0 = w.surfaces[0].geometry.attributes.aFlow.array, f1 = w.surfaces[1].geometry.attributes.aFlow.array;
    expect(Math.max(...f1.filter((_, i) => i % 3 === 2))).toBeGreaterThan(Math.max(...f0.filter((_, i) => i % 3 === 2)));
  });
  it("wall films run down the face they belong to", () => {
    const w = buildWaterFeatures([{ id: "w", type: "wall", top: [{ x: 0, z: 0 }, { x: 6, z: 0 }], level: 4, height: 4 }]);
    expect(w.sheets[0].kind).toBe(1); expect(w.sheets[0].drop).toBe(4); expect(w.sheets[0].lip.length).toBeGreaterThan(20);
    const n = normalOf([{ x: 0, z: 0 }, { x: 6, z: 0 }], { x: 3, z: 0 }); expect(Math.abs(n.z)).toBeCloseTo(1); expect(n.x).toBeCloseTo(0);
  });
  it("weir fixtures become falls, not bubblers", () => {
    const fixtures = [{ id: "c1", type: "nozzle_cascade_weir", x: 0, y: 0, z: 1.2, rotation: 0, engineering: { widthM: 3 } }];
    const weirs = weirsOf(fixtures, (f) => ({ x: f.x, z: f.y }), () => 0); expect(weirs.length).toBe(1); expect(weirs[0].lip.length).toBe(2);
    const sq = [{ x: -5, y: -5 }, { x: 5, y: -5 }, { x: 5, y: 5 }, { x: -5, y: 5 }];
    const sc = buildRenderScene({ fixtures, geometry: { type: "polygon", closed: true, points: sq }, params: {}, poolType: "polygon", basins: [], source });
    expect(sc.jets.filter((j) => !j.virtual).length).toBe(0); expect(sc.sheets.length).toBe(1);
  });
  it("pools keep their water level and fixtures stand on it", () => {
    const sq = (o, s) => [{ x: o - s, y: -s }, { x: o + s, y: -s }, { x: o + s, y: s }, { x: o - s, y: s }];
    const basins = [{ id: "up", outer: sq(0, 4), waterLevel: 3 }, { id: "low", outer: sq(20, 6), waterLevel: 0 }];
    const fixtures = [{ id: "j1", type: "nozzle_vertical_jet", x: 0, y: 0, z: 0, engineering: { jetHeightM: 4 } }, { id: "j2", type: "nozzle_vertical_jet", x: 20, y: 0, z: 0, engineering: { jetHeightM: 4 } }];
    const sc = buildRenderScene({ fixtures, geometry: { type: "polygon", closed: true, points: sq(10, 20) }, params: {}, poolType: "polygon", basins, source });
    expect(sc.basins.map((b) => b.level)).toEqual([3, 0]);
    const [a, b] = [...sc.jets].sort((p, q) => p.x - q.x); expect(a.water).toBeCloseTo(3); expect(a.y).toBeGreaterThan(3); expect(b.water).toBeCloseTo(0);
  });
  it("an island in a pool is not water, and a thin veil barely stirs the pool", () => {
    const sq = (s) => [{ x: -s, y: -s }, { x: s, y: -s }, { x: s, y: s }, { x: -s, y: s }];
    const basins = [{ id: "moat", outer: sq(10), holes: [sq(6)], waterLevel: 0.4 }];
    const sc = buildRenderScene({ fixtures: [], geometry: { type: "polygon", closed: true, points: sq(12) }, params: {}, poolType: "polygon", basins, source, options: { glows: [{ x: 0, y: 3, z: 0, range: 8, rgb: [6, 2, 0.3] }] } });
    expect(sc.levelAt(8, 0)).toBeCloseTo(0.4); expect(sc.levelAt(0, 0)).not.toBeCloseTo(0.4);
    expect(sc.glows.length).toBe(1);
    const fall = (flow) => buildWaterFeatures([{ id: "f", type: "fall", lip: [{ x: -3, z: 0 }, { x: 3, z: 0 }], level: 1, drop: 1, flow }], { source });
    const veil = fall(7).stirs[0], full = fall(40).stirs[0];
    expect(veil.r).toBeLessThan(full.r * 0.6); expect(veil.k).toBeLessThan(full.k * 0.6);
  });
  it("a fall with its own speed is thrown that far; a cascade is a fall per step, each further out and lower", () => {
    const lip = [{ x: -2, z: 0 }, { x: 2, z: 0 }], one = (f) => buildWaterFeatures([{ id: "f", type: "fall", lip, level: 3, drop: 3, flow: 40, ...f }], { source });
    const slow = one({}).sheets[0], fast = one({ speed: 3 }).sheets[0];
    expect(fast.v).toBe(3); expect(slow.v).toBeLessThan(1.5); expect(slow.v).toBeGreaterThan(0.3);
    const steps = one({ steps: 3, stepRun: 0.8 }).sheets;
    expect(steps.map((s) => s.id)).toEqual(["f", "f~2", "f~3"]);
    expect(steps.map((s) => +s.level.toFixed(3))).toEqual([3, 2, 1]); for (const s of steps) expect(s.drop).toBeCloseTo(1);
    // side "left" of a lip running +x pours toward -z... or +z: the steps go the way the sheet is thrown
    const dz = steps[1].lip[0].z - steps[0].lip[0].z; expect(Math.abs(dz)).toBeCloseTo(0.8); expect(steps[2].lip[0].z - steps[1].lip[0].z).toBeCloseTo(dz);
    expect(steps[1].lip[0].x).toBeCloseTo(-2);
    const other = one({ steps: 3, stepRun: 0.8, side: "right" }).sheets; expect(other[1].lip[0].z).toBeCloseTo(-steps[1].lip[0].z);
  });
});
