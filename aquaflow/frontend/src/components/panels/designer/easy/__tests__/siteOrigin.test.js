// A site-origin project (params.siteOrigin, new projects) in the Studio look and the Easy renderer: the pool is
// drawn where it lies and the fixtures keep their coordinates. Without the flag the scene data is what it always was.
import { describe, it, expect } from "vitest";
import { poolShape, sitePool, basinPolygon, sceneItems } from "../sceneData";
import { poolCenter } from "../../../../../engineering/geometryContract";

const OLD = { width: 12, length: 8, radius: 5, depth: 0.8 }, SITE = { ...OLD, siteOrigin: true };
const circle = (x, y, r = 5) => ({ type: "circle", center: { x, y }, radius: r });
const rect = (x0, y0, w, l) => ({ type: "rectangle", closed: true, points: [{ x: x0, y: y0 }, { x: x0 + w, y: y0 }, { x: x0 + w, y: y0 + l }, { x: x0, y: y0 + l }] });
const shape = (g, p, t) => poolShape(g, p, t, poolCenter(g, p, t));

describe("the pool of a site-origin project", () => {
  it("a round pool away from the origin keeps its place", () => {
    expect(shape(circle(25, 10), SITE, "circular")).toEqual({ shape: "circle", radius: 5, x: 25, z: 10, site: true });
    expect(shape({ type: "ellipse", center: { x: 25, y: 10 }, rx: 7, ry: 4 }, SITE, "elliptical")).toEqual({ shape: "ellipse", rx: 7, ry: 4, x: 25, z: 10, site: true });
    const ring = basinPolygon(shape(circle(25, 10), SITE, "circular"));
    for (const [x, z] of ring) expect(Math.hypot(x - 25, z - 10)).toBeCloseTo(5, 6);
  });

  it("a round pool on the origin has no offset", () => {
    expect(shape(circle(0, 0), SITE, "circular")).toEqual({ shape: "circle", radius: 5, site: true });
  });

  it("a drawn outline keeps its points", () => {
    const s = shape(rect(20, 6, 12, 8), SITE, "rectangular");
    expect(s.site).toBe(true);
    expect(s.points).toEqual([{ x: 20, z: 6 }, { x: 32, z: 6 }, { x: 32, z: 14 }, { x: 20, z: 14 }]);
    expect(basinPolygon(s)).toEqual([[20, 6], [32, 6], [32, 14], [20, 14]]);
  });

  it("fixtures keep their coordinates", () => {
    const items = sceneItems([{ id: "j", type: "nozzle_straight_dn15", x: 27, y: 11, engineering: { jetHeightM: 3 } }], poolCenter(circle(25, 10), SITE, "circular"));
    expect(items[0].x).toBeCloseTo(27); expect(items[0].z).toBeCloseTo(11);
  });

  it("nothing drawn: no pool on a blank site, no site mark on a stand-in pool", () => {
    expect(sitePool(null, SITE, "rectangular", poolCenter(null, SITE, "rectangular"), true)).toBeNull();
    expect(shape(null, SITE, "circular")).toEqual({ shape: "circle", radius: 5 });
  });
});

describe("a project without the flag", () => {
  it("has exactly the scene data it always had: the pool on the origin, fixtures shifted by its centre", () => {
    expect(shape(circle(25, 10), OLD, "circular")).toEqual({ shape: "circle", radius: 5 });
    expect(shape({ type: "ellipse", center: { x: 25, y: 10 }, rx: 7, ry: 4 }, OLD, "elliptical")).toEqual({ shape: "ellipse", rx: 7, ry: 4 });
    expect(shape(rect(20, 6, 12, 8), OLD, "rectangular")).toEqual({ shape: "poly", points: [{ x: -6, z: -4 }, { x: 6, z: -4 }, { x: 6, z: 4 }, { x: -6, z: 4 }] });
    const items = sceneItems([{ id: "j", type: "nozzle_straight_dn15", x: 27, y: 11, engineering: { jetHeightM: 3 } }], poolCenter(circle(25, 10), OLD, "circular"));
    expect(items[0].x).toBeCloseTo(2); expect(items[0].z).toBeCloseTo(1);
    const ring = basinPolygon(shape(circle(25, 10), OLD, "circular"));
    for (const [x, z] of ring) expect(Math.hypot(x, z)).toBeCloseTo(5, 6);
  });
});
