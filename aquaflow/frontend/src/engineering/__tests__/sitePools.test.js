// Pools drawn and edited by numbers (engineering/sitePools.js): the data of the 3D pool tool.
import { describe, it, expect } from "vitest";
import { addPoolPatch, cleanOutline, editPoolPatch, fixturesInPool, listPools, poolFromShape, poolKind, poolsOf, removePoolPatch } from "../sitePools";
import { reconcileBasins } from "../basins";

/** What the store does with a patch: merge it and keep basins[0] in step with the geometry. */
function apply(state, patch) {
  const next = { ...state, ...patch };
  if ("geometry" in patch || "basins" in patch) {
    const source = "basins" in patch ? patch.basins : state.basins;
    next.basins = next.geometry ? reconcileBasins({ basins: source, geometry: next.geometry, poolType: next.poolType, params: next.params, depthZones: next.depthZones }) : [];
  }
  return next;
}
const empty = () => ({ geometry: null, basins: [], poolType: "rectangular", params: { width: 12, length: 8, radius: 6, depth: 0.8, siteOrigin: true }, fixtures: [], depthZones: [] });

describe("a drawn shape becomes a pool", () => {
  it("round: centre and radius", () => {
    const p = poolFromShape({ kind: "circle", center: { x: 25, y: 10 }, radius: 5 });
    expect(p.geometry).toEqual({ type: "circle", center: { x: 25, y: 10 }, radius: 5 });
    expect(p.poolType).toBe("circular");
    expect(p.size).toEqual({ width: 10, length: 10, radius: 5 });
  });
  it("rectangle: two corners in any order", () => {
    const p = poolFromShape({ kind: "rect", a: { x: 8, y: 6 }, b: { x: 2, y: 1 } });
    expect(p.geometry).toEqual({ type: "rectangle", closed: true, points: [{ x: 2, y: 1 }, { x: 8, y: 1 }, { x: 8, y: 6 }, { x: 2, y: 6 }] });
    expect(p.poolType).toBe("rectangular");
    expect(p.size).toMatchObject({ width: 6, length: 5 });
  });
  it("outline: the corners clicked, without the repeat of a double click", () => {
    const pts = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 4 }, { x: 2, y: 7 }, { x: 2, y: 7 }];
    expect(cleanOutline(pts)).toHaveLength(4);
    const p = poolFromShape({ kind: "outline", points: pts });
    expect(p.geometry.type).toBe("freeform");
    expect(p.geometry.points).toHaveLength(4);
    expect(p.poolType).toBe("freeform");
  });
  it("too small a shape is no pool", () => {
    expect(poolFromShape({ kind: "circle", center: { x: 0, y: 0 }, radius: 0.05 })).toBeNull();
    expect(poolFromShape({ kind: "rect", a: { x: 0, y: 0 }, b: { x: 0.1, y: 5 } })).toBeNull();
    expect(poolFromShape({ kind: "outline", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }] })).toBeNull();
  });
});

describe("the first pool is the project's geometry, the next ones are basins", () => {
  it("writes what the 2D designer writes", () => {
    let s = empty();
    const a = addPoolPatch(s, { kind: "circle", center: { x: 25, y: 10 }, radius: 5 });
    expect(a.id).toBe("basin-1");
    expect(Object.keys(a.patch).sort()).toEqual(["geometry", "params", "poolType"]);
    expect(a.patch.params).toMatchObject({ radius: 5, width: 10, length: 10, depth: 0.8, siteOrigin: true });   // the project's rule stays in params
    s = apply(s, a.patch);
    expect(s.basins).toHaveLength(1);
    expect(s.basins[0]).toMatchObject({ id: "basin-1", type: "circle", center: { x: 25, y: 10 }, radius: 5 });

    const b = addPoolPatch(s, { kind: "rect", a: { x: -10, y: -4 }, b: { x: -4, y: 2 } });
    expect(b.id).toBe("basin-2");
    expect(Object.keys(b.patch)).toEqual(["basins"]);
    s = apply(s, b.patch);
    expect(s.basins.map((x) => x.id)).toEqual(["basin-1", "basin-2"]);
    expect(s.geometry.type).toBe("circle");                    // the first pool is untouched
    expect(s.basins[1]).toMatchObject({ name: "Basin 2", type: "rectangle", poolType: "rectangular", holes: [] });
    expect(s.basins[1].outer).toHaveLength(4);

    const rows = listPools(s);
    expect(rows.map((r) => r.kind)).toEqual(["circle", "rect"]);
    expect(rows[0]).toMatchObject({ x: 25, y: 10, radius: 5, width: 10, clearWater: "auto", waterLevel: 0, floorLevel: null, wallHeight: null });
    expect(rows[1]).toMatchObject({ x: -7, y: -1, width: 6, length: 6 });
  });
  it("lists the pool of a project that only has a geometry", () => {
    const s = { geometry: { type: "circle", center: { x: 3, y: 4 }, radius: 2 }, poolType: "circular", params: {} };
    expect(poolsOf(s)).toHaveLength(1);
    expect(listPools(s)[0]).toMatchObject({ kind: "circle", x: 3, y: 4, radius: 2 });
  });
});

describe("edit a pool by numbers", () => {
  const withPool = () => {
    let s = empty();
    s = apply(s, addPoolPatch(s, { kind: "circle", center: { x: 25, y: 10 }, radius: 5 }).patch);
    s.fixtures = [{ id: "j1", type: "nozzle_jet", x: 24, y: 10 }, { id: "j2", type: "nozzle_jet", x: 27, y: 12 }, { id: "out", type: "nozzle_jet", x: 40, y: 10 }];
    return s;
  };
  it("radius: the pool stays where it is, the fixtures stay", () => {
    let s = withPool();
    const e = editPoolPatch(s, "basin-1", { radius: 7.5 });
    expect(e.movedFixtures).toBe(0);
    expect(e.patch.fixtures).toBeUndefined();
    s = apply(s, e.patch);
    expect(s.geometry).toMatchObject({ type: "circle", center: { x: 25, y: 10 }, radius: 7.5 });
    expect(s.params).toMatchObject({ radius: 7.5, width: 15, length: 15, siteOrigin: true });
    expect(s.basins[0].outer).toHaveLength(64);
    expect(Math.max(...s.basins[0].outer.map((p) => p.x))).toBeCloseTo(32.5, 6);
  });
  it("position: the fixtures standing in the pool move with it, the others stay", () => {
    let s = withPool();
    const e = editPoolPatch(s, "basin-1", { x: 12, y: -6 });
    expect(e.movedFixtures).toBe(2);
    s = apply(s, e.patch);
    expect(s.geometry.center).toEqual({ x: 12, y: -6 });
    expect(s.fixtures.map((f) => [f.id, f.x, f.y])).toEqual([["j1", 11, -6], ["j2", 14, -4], ["out", 40, 10]]);
    expect(listPools(s)[0]).toMatchObject({ x: 12, y: -6, radius: 5 });
  });
  it("levels and clear water are the pool's own; a blank level is the standard one again", () => {
    let s = withPool();
    s = apply(s, editPoolPatch(s, "basin-1", { floorLevel: -1.2, wallHeight: 1.5, waterLevel: 0.3, clearWater: "on" }).patch);
    expect(s.geometry).toMatchObject({ floorLevel: -1.2, wallHeight: 1.5, waterLevel: 0.3, clearWater: true });
    expect(s.basins[0]).toMatchObject({ floorLevel: -1.2, wallHeight: 1.5, waterLevel: 0.3, clearWater: true });
    expect(listPools(s)[0]).toMatchObject({ floorLevel: -1.2, wallHeight: 1.5, waterLevel: 0.3, clearWater: "on" });
    s = apply(s, editPoolPatch(s, "basin-1", { floorLevel: null, clearWater: "auto" }).patch);
    expect(s.geometry.floorLevel).toBeUndefined();
    expect(s.basins[0].floorLevel).toBeUndefined();
    expect(s.basins[0].clearWater).toBeUndefined();
    expect(s.basins[0].wallHeight).toBe(1.5);
  });
  it("a rectangle is resized about its centre; an outline is scaled", () => {
    let s = empty();
    s = apply(s, addPoolPatch(s, { kind: "rect", a: { x: 20, y: 6 }, b: { x: 32, y: 14 } }).patch);
    s = apply(s, editPoolPatch(s, "basin-1", { width: 6 }).patch);
    expect(s.geometry.points).toEqual([{ x: 23, y: 6 }, { x: 29, y: 6 }, { x: 29, y: 14 }, { x: 23, y: 14 }]);
    expect(s.poolType).toBe("rectangular");
    expect(s.params).toMatchObject({ width: 6, length: 8 });
  });
  it("the second pool is edited in the basins, the first one is left alone", () => {
    let s = withPool();
    s = apply(s, addPoolPatch(s, { kind: "rect", a: { x: -10, y: -4 }, b: { x: -4, y: 2 } }).patch);
    s.fixtures = [...s.fixtures, { id: "k", type: "nozzle_jet", x: -7, y: 0 }];
    const e = editPoolPatch(s, "basin-2", { x: 0, y: 0 });
    expect(Object.keys(e.patch).sort()).toEqual(["basins", "fixtures"]);
    s = apply(s, e.patch);
    expect(listPools(s)[1]).toMatchObject({ x: 0, y: 0, width: 6, length: 6 });
    expect(s.fixtures.find((f) => f.id === "k")).toMatchObject({ x: 0, y: 1 });
    expect(s.geometry.center).toEqual({ x: 25, y: 10 });
  });
  it("no change gives no patch", () => {
    const s = withPool();
    expect(editPoolPatch(s, "basin-1", { radius: 5 })).toBeNull();
    expect(editPoolPatch(s, "nope", { radius: 9 })).toBeNull();
  });
  it("fixtures on the rim count as standing in the pool", () => {
    const s = withPool();
    expect(fixturesInPool([{ id: "rim", x: 30, y: 10 }, { id: "off", x: 30.2, y: 10 }], s.basins[0]).map((f) => f.id)).toEqual(["rim"]);
    expect(poolKind(s.basins[0])).toBe("circle");
  });
});

describe("delete a pool", () => {
  it("the last pool leaves an empty site; fixtures stay", () => {
    let s = empty();
    s = apply(s, addPoolPatch(s, { kind: "circle", center: { x: 0, y: 0 }, radius: 5 }).patch);
    s.fixtures = [{ id: "j1", x: 1, y: 1 }];
    const r = removePoolPatch(s, "basin-1");
    expect(r.patch.fixtures).toBeUndefined();
    s = apply(s, r.patch);
    expect(s.geometry).toBeNull();
    expect(s.basins).toEqual([]);
    expect(s.params.siteOrigin).toBe(true);
  });
  it("deleting the first of two makes the second the project's pool", () => {
    let s = empty();
    s = apply(s, addPoolPatch(s, { kind: "circle", center: { x: 0, y: 0 }, radius: 5 }).patch);
    s = apply(s, addPoolPatch(s, { kind: "rect", a: { x: 10, y: 0 }, b: { x: 16, y: 4 } }).patch);
    s = apply(s, removePoolPatch(s, "basin-1").patch);
    expect(s.basins).toHaveLength(1);
    expect(s.geometry.type).toBe("rectangle");
    expect(s.poolType).toBe("rectangular");
    expect(s.params).toMatchObject({ width: 6, length: 4 });
    expect(listPools(s)[0]).toMatchObject({ kind: "rect", x: 13, y: 2 });
  });
});
