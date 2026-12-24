import { describe, expect, it } from "vitest";
import { buildRenderScene, defaultView, siteView } from "../src/project.js";

// A site-origin project (params.siteOrigin, new projects): the pool is drawn where it lies, fixtures keep their
// coordinates, and the first view frames what is there. Without the flag the pool is centred on the origin as before.
const source = { level: () => 1, pan: () => 0, tilt: () => 0, roll: () => 0, color: () => null, fan: () => 90 };
const OLD = { width: 12, length: 8, radius: 5, depth: 0.8 }, SITE = { ...OLD, siteOrigin: true };
const circle = (x, y, r = 5) => ({ type: "circle", center: { x, y }, radius: r });
const jet = (id, x, y) => ({ id, type: "nozzle_vertical_jet", x, y, z: 0, engineering: { jetHeightM: 4 } });
const build = (geometry, params, extra = {}) => buildRenderScene({
  fixtures: [jet("a", 25, 10), jet("b", 27, 11)], geometry, params, poolType: "circular",
  basins: [{ ...geometry, id: "basin-1", name: "Basin 1" }], source, blankSite: true, ...extra,
});
const mid = (outer) => ({ x: (Math.min(...outer.map((p) => p.x)) + Math.max(...outer.map((p) => p.x))) / 2, z: (Math.min(...outer.map((p) => p.z)) + Math.max(...outer.map((p) => p.z))) / 2 });

describe("site origin", () => {
  it("the pool lies where it was drawn and the jets keep their coordinates", () => {
    const sc = build(circle(25, 10), SITE);
    expect(sc.siteOrigin).toBe(true); expect(sc.center).toEqual({ cx: 0, cy: 0 });
    expect(sc.basins).toHaveLength(1);
    const c = mid(sc.basins[0].outer); expect(c.x).toBeCloseTo(25); expect(c.z).toBeCloseTo(10);
    for (const p of sc.basins[0].outer) expect(Math.hypot(p.x - 25, p.z - 10)).toBeCloseTo(5, 6);
    expect(sc.jets.map((j) => [j.x, j.z])).toEqual([[25, 10], [27, 11]]);
    // the ground has the pool cut out where it lies, and the coping stands round it
    const ground = sc.envMeshes.find((m) => m.name === "blank ground");
    expect(ground.geometry.parameters.shapes.holes).toHaveLength(1);
    const coping = sc.envMeshes.find((m) => m.material.name === "stone coping"); coping.geometry.computeBoundingBox();
    expect((coping.geometry.boundingBox.min.x + coping.geometry.boundingBox.max.x) / 2).toBeCloseTo(25, 1);
    expect((coping.geometry.boundingBox.min.z + coping.geometry.boundingBox.max.z) / 2).toBeCloseTo(10, 1);
  });

  it("the first view frames the pool where it is", () => {
    const sc = build(circle(25, 10), SITE), v = defaultView(sc);
    expect(v.target.x).toBeCloseTo(25); expect(v.target.z).toBeCloseTo(10);
    expect(v.position.z).toBeGreaterThan(10); expect(Math.hypot(v.position.x - 25, v.position.z - 10)).toBeLessThan(25);
    expect(siteView(sc)).toEqual(v);
    // a pool on the origin gets the view it always had
    const at0 = buildRenderScene({ fixtures: [], geometry: circle(0, 0), params: SITE, poolType: "circular", basins: [{ ...circle(0, 0), id: "basin-1" }], source, blankSite: true });
    const old0 = buildRenderScene({ fixtures: [], geometry: circle(0, 0), params: OLD, poolType: "circular", basins: [{ ...circle(0, 0), id: "basin-1" }], source, blankSite: true });
    const a = defaultView(at0), b = defaultView(old0);
    for (const k of ["x", "y", "z"]) { expect(a.position[k]).toBeCloseTo(b.position[k], 9); expect(a.target[k]).toBeCloseTo(b.target[k], 9); }
    // an empty site-origin project: nothing to frame, the plain default view
    const empty = buildRenderScene({ fixtures: [], geometry: null, params: SITE, poolType: "rectangular", basins: [], source, blankSite: true });
    expect(siteView(empty)).toBeNull(); expect(defaultView(empty).target).toEqual({ x: 0, y: expect.any(Number), z: 0 });
  });

  it("editing the pool's geometry moves the pool only: the jets stay", () => {
    const before = build(circle(25, 10), SITE), after = build(circle(12, -6), SITE);
    expect(after.jets.map((j) => [j.x, j.z])).toEqual(before.jets.map((j) => [j.x, j.z]));
    const c = mid(after.basins[0].outer); expect(c.x).toBeCloseTo(12); expect(c.z).toBeCloseTo(-6);
  });

  it("without the flag the same data is centred on the origin, as before", () => {
    const sc = build(circle(25, 10), OLD);
    expect(sc.siteOrigin).toBe(false); expect(sc.center).toEqual({ cx: 25, cy: 10 });
    const c = mid(sc.basins[0].outer); expect(c.x).toBeCloseTo(0); expect(c.z).toBeCloseTo(0);
    expect(sc.jets.map((j) => [j.x, j.z])).toEqual([[0, 0], [2, 1]]);
    expect(defaultView(sc).target.x).toBe(0); expect(defaultView(sc).target.z).toBe(0);
    // a single pool given by its geometry alone (no basins list) is centred too
    const alone = buildRenderScene({ fixtures: [], geometry: circle(25, 10), params: OLD, poolType: "circular", basins: [], source });
    const m = mid(alone.basins[0].outer); expect(m.x).toBeCloseTo(0); expect(m.z).toBeCloseTo(0);
    const mine = buildRenderScene({ fixtures: [], geometry: circle(25, 10), params: SITE, poolType: "circular", basins: [], source, blankSite: true });
    const n = mid(mine.basins[0].outer); expect(n.x).toBeCloseTo(25); expect(n.z).toBeCloseTo(10);
  });
});
