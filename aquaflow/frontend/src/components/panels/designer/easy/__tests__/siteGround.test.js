// Ground drawn on the site (engineering.site_surfaces) in the Studio look: flat pieces in the colour of their kind,
// the pool cut out. Only on a blank site; a project saved before blank sites keeps the look it had.
import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { siteGround, poolShape } from "../sceneData";
import { poolCenter } from "../../../../../engineering/geometryContract";
import { flatGeometry } from "../../../../../engineering/surfaceCut";

const SITE = { width: 12, length: 8, radius: 5, depth: 0.8, siteOrigin: true };
const circle = { type: "circle", center: { x: 25, y: 10 }, radius: 5 };
const paving = { id: "surface-1", label: "Paving 1", type: "paving", color: "#999287", elevation: 0.02, visible: true, points: [{ x: 15, y: 2 }, { x: 35, y: 2 }, { x: 35, y: 18 }, { x: 15, y: 18 }] };
const grass = { id: "surface-2", label: "Grass 1", type: "grass", color: "#4f8a3c", elevation: 0.05, visible: true, points: [{ x: -10, y: -5 }, { x: 0, y: -5 }, { x: 0, y: 5 }, { x: -10, y: 5 }] };
const triArea = (t) => { let a = 0; for (let i = 0; i < t.length; i += 6) a += Math.abs((t[i + 2] - t[i]) * (t[i + 5] - t[i + 1]) - (t[i + 4] - t[i]) * (t[i + 3] - t[i + 1])) / 2; return a; };

describe("site ground for the Studio look", () => {
  const c = poolCenter(circle, SITE, "circular"), pool = poolShape(circle, SITE, "circular", c);

  it("one piece per surface with its kind, colour, roughness and height", () => {
    const g = siteGround([paving, grass], c, true, pool);
    expect(g.map((s) => [s.id, s.type, s.color, s.elevation, s.roughness])).toEqual([["surface-1", "paving", "#999287", 0.02, 0.82], ["surface-2", "grass", "#4f8a3c", 0.05, 0.96]]);
    expect(triArea(g[1].triangles)).toBeCloseTo(100, 6);
  });

  it("the pool is cut out of the ground drawn round it", () => {
    const g = siteGround([paving], c, true, pool), t = g[0].triangles;
    expect(triArea(t)).toBeGreaterThan(20 * 16 - Math.PI * 25 - 0.01);
    expect(triArea(t)).toBeLessThan(20 * 16 - Math.PI * 25 + 0.5);            // the pool as a 48-gon
    for (let i = 0; i < t.length; i += 6) expect(Math.hypot((t[i] + t[i + 2] + t[i + 4]) / 3 - 25, (t[i + 1] + t[i + 3] + t[i + 5]) / 3 - 10)).toBeGreaterThan(4.9);
    // with no pool the surface is whole
    expect(triArea(siteGround([paving], c, true, null)[0].triangles)).toBeCloseTo(320, 6);
    // the mesh the scene builds from it lies flat at the surface's height
    const mesh = flatGeometry(t, 0.02, THREE); mesh.computeBoundingBox();
    expect(mesh.boundingBox.min.x).toBeCloseTo(15); expect(mesh.boundingBox.max.z).toBeCloseTo(18); expect(mesh.boundingBox.max.y).toBeCloseTo(0.02);
  });

  it("hidden surfaces are left out; a project that is not a blank site has no ground pieces", () => {
    expect(siteGround([{ ...paving, visible: false }], c, true, pool)).toEqual([]);
    for (const off of [false, undefined, null, "true"]) expect(siteGround([paving, grass], c, off, pool)).toEqual([]);
    expect(siteGround(null, c, true, pool)).toEqual([]);
  });
});
