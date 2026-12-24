// A blank site (engineering.blank_site, new projects) in the Studio look and the Easy renderer:
// only what was drawn or placed is shown. Without the flag (every project saved before it) nothing changes.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sitePool, poolShape, basinPolygon, sceneItems, showJets } from "../sceneData";
import { EasyScene } from "../EasyScene";
import { poolCenter } from "../../../../../engineering/geometryContract";
import { createDefaultEngineeringProject, normalizeEngineeringProject } from "../../../../../engineering/engineeringProject";

const params = { width: 12, length: 8, radius: 6, depth: 0.8 };
const drawn = { type: "polygon", closed: true, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6 }, { x: 0, y: 6 }] };
const centre = (g) => poolCenter(g, params, "rectangular");

describe("the pool of a blank site", () => {
  it("a blank site without a drawn basin has no pool; with the flag off it keeps the stand-in pool", () => {
    expect(sitePool(null, params, "rectangular", centre(null), true)).toBeNull();
    expect(basinPolygon(sitePool(null, params, "rectangular", centre(null), true))).toBeNull();   // no laser safety basin either
    const standIn = poolShape(null, params, "rectangular", centre(null));
    expect(standIn.shape).toBe("poly");
    for (const off of [false, undefined, null, "true", 1]) expect(sitePool(null, params, "rectangular", centre(null), off)).toEqual(standIn);
    expect(sitePool(null, params, "rectangular", centre(null))).toEqual(standIn);
    // a round stand-in pool too
    expect(sitePool(null, params, "circular", { cx: 0, cy: 0 }, true)).toBeNull();
    expect(sitePool(null, params, "circular", { cx: 0, cy: 0 }, false)).toEqual({ shape: "circle", radius: 6 });
  });

  it("a drawn basin is the pool, blank site or not", () => {
    const c = centre(drawn), pool = poolShape(drawn, params, "polygon", c);
    expect(sitePool(drawn, params, "polygon", c, true)).toEqual(pool);
    expect(sitePool(drawn, params, "polygon", c, false)).toEqual(pool);
    expect(sitePool({ type: "circle", center: { x: 3, y: 3 }, radius: 4 }, params, "circular", { cx: 3, cy: 3 }, true)).toEqual({ shape: "circle", radius: 4 });
  });

  it("follows the project's flag: a new project is blank, a file saved without the key is not", () => {
    const fresh = normalizeEngineeringProject(createDefaultEngineeringProject()), old = normalizeEngineeringProject({ pool_type: "rectangular", params });
    expect(sitePool(fresh.geometry, fresh.params, fresh.pool_type, centre(null), fresh.blank_site)).toBeNull();
    expect(sitePool(old.geometry, old.params, old.pool_type, centre(null), old.blank_site)).toBeTruthy();
  });

  it("fixtures placed without a pool are still drawn where every viewer puts them", () => {
    const fixtures = [{ id: "j", type: "nozzle_straight_dn15", x: 6, y: 4, engineering: { jetHeightM: 3 } }, { id: "l", type: "light_uw_rgb_36w", x: 6, y: 4.2, engineering: {} }];
    const items = sceneItems(fixtures, centre(null));
    expect(items.map((i) => i.id)).toEqual(["j", "l"]);
    expect(items[0].x).toBeCloseTo(0); expect(items[0].z).toBeCloseTo(0); expect(items[0].elevation).toBe(0);   // on the ground at the origin
    expect(showJets(fixtures).map((j) => j.id)).toEqual(["j"]);
  });

  it("the three views that draw the Easy scene take the pool from sitePool with the store's flag", () => {
    const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../..");
    for (const file of ["components/preview/studio/StudioShowView.jsx", "components/programmer/studio/StudioPreview.jsx", "components/panels/designer/EasyFountainPanel.jsx"]) {
      const text = fs.readFileSync(path.join(src, file), "utf8");
      expect(text, file).toMatch(/useEngineeringStore\(\(?s\)? => s\.blankSite\)/);
      expect(text, file).toContain("sitePool(geometry, params, poolType, center, blankSite)");
      expect(text, file).not.toMatch(/\bpoolShape\(/);
    }
  });
});

describe("the Easy scene without a pool", () => {
  // The scene's own methods on a bare object: no WebGL in the tests.
  const bare = (extra = {}) => {
    const s = Object.create(EasyScene.prototype);
    const calls = { target: null, position: null };
    Object.assign(s, {
      basin: { children: [], remove() {} }, grid: { visible: false }, realistic: true, baking: false, framed: false, data: { items: [], jets: [] },
      controls: { target: { set: (...a) => { calls.target = a; } }, update() {} }, camera: { position: { set: (...a) => { calls.position = a; } } },
      waterMirror: { stale: true }, poolSize: 26, ...extra,
    });
    return { s, calls };
  };

  it("draws no water and no rim, forgets the mirror and the pool's size, and shows the floor grid of an empty space", () => {
    const { s } = bare();
    s._buildBasin(null);
    expect(s.basin.children).toHaveLength(0); expect(s.noPool).toBe(true);
    expect(s.waterMirror).toBeNull(); expect(s.poolSize).toBe(0);
    expect(s.grid.visible).toBe(true);
  });

  it("keeps the floor grid out of a baked film, and out of the rendered look of a project with a pool", () => {
    const { s } = bare({ noPool: true });
    s._syncGrid(); expect(s.grid.visible).toBe(true);
    s.baking = true; s._syncGrid(); expect(s.grid.visible).toBe(false);
    s.baking = false; s.noPool = false; s._syncGrid(); expect(s.grid.visible).toBe(false);   // a pool: as before, no grid in the rendered look
    s.realistic = false; s._syncGrid(); expect(s.grid.visible).toBe(true);                    // the working view always has it
    s.baking = true; s._syncGrid(); expect(s.grid.visible).toBe(true);
  });

  it("frames what was placed when there is no pool, and the pool as before when there is one", () => {
    const empty = bare({ noPool: true, poolSize: 0 });
    empty.s.frameAll();
    expect(empty.calls.target).toEqual([0, 1, 0]); expect(empty.calls.position).toEqual([12 * 0.12, 12 * 0.55 + 2.5, 12 * 0.85 + 3]);
    const placed = bare({ noPool: true, poolSize: 0, data: { items: [{ x: 10, z: 0 }, { x: 30, z: 4 }], jets: [{ nominalHeightM: 4 }] } });
    placed.s.frameAll();
    expect(placed.calls.target).toEqual([20, 1, 2]);
    const size = 30;   // 1.5 × the 20 m the fixtures span
    expect(placed.calls.position[0]).toBeCloseTo(20 + size * 0.12); expect(placed.calls.position[1]).toBeCloseTo(size * 0.55 + 2.5); expect(placed.calls.position[2]).toBeCloseTo(2 + size * 0.85 + 3);
    // a project with a pool: its size about the origin, whatever was placed
    const pool = bare({ noPool: false, poolSize: 26, data: { items: [{ x: 10, z: 0 }, { x: 30, z: 4 }], jets: [] } });
    pool.s.frameAll();
    expect(pool.calls.target).toEqual([0, 1, 0]); expect(pool.calls.position).toEqual([26 * 0.12, 26 * 0.55 + 2.5, 26 * 0.85 + 3]);
  });
});
