import { describe, expect, it } from "vitest";
import { buildRenderScene, groundSurfaces } from "../src/project.js";

// Ground drawn on the site (engineering.site_surfaces) in AquaFlow Render: flat, the colour of its kind, pools cut out.
// Only on a blank site; a project saved before blank sites keeps the picture it had.
const source = { level: () => 1, pan: () => 0, tilt: () => 0, roll: () => 0, color: () => null, fan: () => 90 };
const params = { width: 12, length: 8, radius: 5, depth: 0.8, siteOrigin: true };
const circle = { type: "circle", center: { x: 25, y: 10 }, radius: 5 };
const paving = { id: "surface-1", label: "Paving 1", type: "paving", color: "#999287", elevation: 0.02, visible: true, points: [{ x: 15, y: 2 }, { x: 35, y: 2 }, { x: 35, y: 18 }, { x: 15, y: 18 }] };
const grass = { id: "surface-2", label: "Grass 1", type: "grass", color: "#4f8a3c", elevation: 0.05, visible: true, points: [{ x: -10, y: -5 }, { x: 0, y: -5 }, { x: 0, y: 5 }, { x: -10, y: 5 }] };
const build = (extra = {}) => buildRenderScene({ fixtures: [], geometry: circle, params, poolType: "circular", basins: [{ ...circle, id: "basin-1" }], source, blankSite: true, siteSurfaces: [paving, grass], ...extra });
const areaOf = (g) => { const p = g.attributes.position; let a = 0; for (let i = 0; i < p.count; i += 3) a += Math.abs((p.getX(i + 1) - p.getX(i)) * (p.getZ(i + 2) - p.getZ(i)) - (p.getX(i + 2) - p.getX(i)) * (p.getZ(i + 1) - p.getZ(i))) / 2; return a; };

describe("ground drawn on the site", () => {
  it("is one flat matte piece per surface, in the colour of its kind, at its height", () => {
    const sc = build(), ground = sc.envMeshes.filter((m) => m.userData.siteSurface);
    expect(ground.map((m) => m.name)).toEqual(["ground: Paving 1", "ground: Grass 1"]);
    expect(ground.map((m) => m.userData.kind)).toEqual([0, 0]);                 // a plain colour to the engine: no slabs, no blades
    expect(ground[0].material.color.getHexString()).toBe("999287"); expect(ground[1].material.color.getHexString()).toBe("4f8a3c");
    expect(ground[0].material.metalness).toBe(0); expect(ground[0].material.roughness).toBeCloseTo(0.82);
    ground.forEach((m) => m.geometry.computeBoundingBox());
    expect(ground[0].geometry.boundingBox.min.y).toBeCloseTo(0.02); expect(ground[0].geometry.boundingBox.max.y).toBeCloseTo(0.02);
    expect(ground[1].geometry.boundingBox.min.y).toBeCloseTo(0.05);
    expect(ground[1].geometry.boundingBox.min.x).toBeCloseTo(-10); expect(ground[1].geometry.boundingBox.max.z).toBeCloseTo(5);
    expect(ground[0].geometry.attributes.normal.getY(0)).toBe(1);
    // the bare ground and the pool's coping are still there, under and beside it
    expect(sc.envMeshes.some((m) => m.name === "blank ground")).toBe(true);
    expect(sc.envMeshes.some((m) => m.material.name === "stone coping")).toBe(true);
  });

  it("has the pool cut out of it", () => {
    const sc = build(), pave = sc.envMeshes.find((m) => m.name === "ground: Paving 1");
    const poolArea = sc.basins[0].outer.reduce((s, a, i, r) => { const b = r[(i + 1) % r.length]; return s + a.x * b.z - b.x * a.z; }, 0) / 2;
    expect(areaOf(pave.geometry)).toBeCloseTo(20 * 16 - Math.abs(poolArea), 4);
    const p = pave.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
      expect(Math.hypot(cx - 25, cz - 10)).toBeGreaterThan(4.9);
    }
    // a surface wholly inside a pool is not drawn
    const inPool = { ...paving, id: "s3", label: "In pool", points: [{ x: 24, y: 9 }, { x: 26, y: 9 }, { x: 26, y: 11 }, { x: 24, y: 11 }] };
    expect(build({ siteSurfaces: [inPool] }).envMeshes.some((m) => m.userData.siteSurface)).toBe(false);
  });

  it("hidden surfaces and surfaces without an outline are left out", () => {
    const sc = build({ siteSurfaces: [{ ...paving, visible: false }, { ...grass, points: [{ x: 0, y: 0 }] }] });
    expect(sc.envMeshes.some((m) => m.userData.siteSurface)).toBe(false);
    expect(groundSurfaces(null, { cx: 0, cy: 0 })).toEqual([]);
  });

  it("a project that is not a blank site is drawn as before: no ground pieces", () => {
    const old = { width: 12, length: 8, radius: 5, depth: 0.8 };
    for (const blankSite of [false, undefined]) {
      const sc = buildRenderScene({ fixtures: [], geometry: circle, params: old, poolType: "circular", basins: [{ ...circle, id: "basin-1" }], source, blankSite, siteSurfaces: [paving, grass] });
      expect(sc.envMeshes.map((m) => m.name || m.material.name)).toEqual(["paving", "grass", "stone coping"]);
    }
  });

  it("in a project centred on its pool the ground is shifted with everything else", () => {
    const old = { width: 12, length: 8, radius: 5, depth: 0.8 };
    const sc = buildRenderScene({ fixtures: [], geometry: circle, params: old, poolType: "circular", basins: [{ ...circle, id: "basin-1" }], source, blankSite: true, siteSurfaces: [grass] });
    const g = sc.envMeshes.find((m) => m.userData.siteSurface); g.geometry.computeBoundingBox();
    expect(g.geometry.boundingBox.min.x).toBeCloseTo(-35); expect(g.geometry.boundingBox.min.z).toBeCloseTo(-15);
  });
});
