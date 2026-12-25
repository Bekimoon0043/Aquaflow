import { describe, expect, it } from "vitest";
import { RenderEngine } from "../src/engine/engine.js";
import { buildRenderScene, defaultView, blankGround, BLANK_GROUND_Y } from "../src/project.js";

// A blank site (engineering.blank_site, new projects): only what was drawn or placed is in the picture.
// Without the flag (every project saved before it) nothing changes.
const source = { level: () => 1, pan: () => 0, tilt: () => 0, roll: () => 0, color: () => null, fan: () => 90 };
const params = { width: 12, length: 8, radius: 6, depth: 0.8 };
const sq = (o, s) => [{ x: o - s, y: -s }, { x: o + s, y: -s }, { x: o + s, y: s }, { x: o - s, y: s }];
const build = (extra = {}) => buildRenderScene({ fixtures: [], geometry: null, params, poolType: "rectangular", basins: [], source, ...extra });
const names = (sc) => sc.envMeshes.map((m) => m.name || m.material.name);
const jet = (id, x, y) => ({ id, type: "nozzle_vertical_jet", x, y, z: 0, engineering: { jetHeightM: 4 } });
const rgb = (id, x, y) => ({ id, type: "light_uw_rgb_18w", x, y, z: 0, engineering: {} });

describe("blank site", () => {
  it("an empty blank project is bare ground and sky: no stand-in pool, no paving, grass or coping, no lights", () => {
    const sc = build({ blankSite: true });
    expect(sc.basins).toEqual([]); expect(sc.pool).toBeNull(); expect(sc.blankSite).toBe(true);
    expect(sc.jets).toHaveLength(0); expect(sc.lamps).toHaveLength(0); expect(sc.spots).toHaveLength(0); expect(sc.rivers).toHaveLength(0);
    expect(sc.streetLamps).toEqual([]); expect(sc.glows).toEqual([]);
    expect(names(sc)).toEqual(["blank ground"]);
    const g = sc.envMeshes[0];
    // plain and matte: a flat colour to the engine (kind 0: no slabs, no grass, no weathering), no pool cut out, just under level 0
    expect(g.userData.kind).toBe(0); expect(g.material.roughness).toBe(1); expect(g.material.map).toBeNull();
    expect(g.geometry.parameters.shapes.holes).toHaveLength(0);
    g.geometry.computeBoundingBox(); expect(g.geometry.boundingBox.max.y).toBeCloseTo(BLANK_GROUND_Y); expect(g.geometry.boundingBox.min.y).toBeCloseTo(BLANK_GROUND_Y);
    // a neutral grey of about 18 % reflectance
    const c = g.material.color; expect(c.r).toBeCloseTo(c.g, 6); expect(c.g).toBeCloseTo(c.b, 6); expect(c.r).toBeGreaterThan(0.15); expect(c.r).toBeLessThan(0.22);
    expect(sc.levelAt(3, 2)).toBe(0);
  });

  it("without the flag an undrawn pool is still the stand-in pool of the params, on paving and grass", () => {
    for (const old of [build(), build({ blankSite: false }), build({ blankSite: undefined }), build({ blankSite: "true" })]) {
      expect(old.basins).toHaveLength(1); expect(old.pool).toEqual({ shape: "poly", points: [{ x: -6, z: -4 }, { x: 6, z: -4 }, { x: 6, z: 4 }, { x: -6, z: 4 }] });
      expect(old.basins[0].outer).toEqual([{ x: -6, z: -4 }, { x: 6, z: -4 }, { x: 6, z: 4 }, { x: -6, z: 4 }]);
      expect(names(old)).toEqual(["paving", "grass", "stone coping"]); expect(old.blankSite).toBe(false);
    }
  });

  it("jets and lights placed without a pool still play: they stand on the ground, no water under them", () => {
    const fixtures = [jet("j1", 6, 4), jet("j2", 16, 4), rgb("l1", 6, 4.2), rgb("far", 30, 4)];
    const sc = build({ blankSite: true, fixtures });
    expect(sc.basins).toEqual([]); expect(sc.jets.map((j) => j.id)).toEqual(["j1", "j2"]);
    // the world is still centred as the Studio centres it (the params' centre), so every viewer puts a fixture at the same place
    expect(sc.jets[0].x).toBeCloseTo(0); expect(sc.jets[0].z).toBeCloseTo(0); expect(sc.jets[1].x).toBeCloseTo(10);
    for (const j of sc.jets) { expect(j.y).toBeCloseTo(0.06); expect(j.water).toBe(0); }
    // the light beside a jet is that jet's lamp; a light on its own lights the site
    expect(sc.lamps.map((l) => l.id)).toEqual(["l1"]); expect(sc.jets[0].lamp).toBe(0);
    expect(sc.spots.map((s) => s.id)).toEqual(["far"]);
    expect(names(sc)).toEqual(["blank ground"]);
    // the same fixtures in an older project stand in the stand-in pool
    expect(build({ fixtures }).basins).toHaveLength(1);
  });

  it("a jet with four lamps round its nozzle is lit by all of them", () => {
    const pair = (id, x, y) => { const l = rgb(id, x, y); return { ...l, engineering: { ...l.engineering, pairedNozzleId: "j1" } }; };
    const sc = build({ blankSite: true, fixtures: [jet("j1", 6, 4), pair("a", 5.7, 3.7), pair("b", 6.3, 3.7), pair("c", 6.3, 4.3), pair("d", 5.7, 4.3)] });
    expect(sc.jets[0].cluster).toEqual([0, 1, 2, 3]);
    for (const l of sc.lamps) expect(l).toMatchObject({ cluster: 4, jet: 0 });
  });

  it("the first view frames what was placed when there is no pool", () => {
    const v0 = defaultView(build({ blankSite: true })), v1 = defaultView(build({ blankSite: true, fixtures: [jet("j1", 6, 4), jet("j2", 46, 4)] }));
    expect(v0.position.z).toBeCloseTo(4 * 1.75 + 1); expect(v1.position.z).toBeCloseTo(40 * 1.75 + 2);
    // an older project is framed by its pool, as always
    const old = defaultView(build({ fixtures: [jet("j1", 6, 4), jet("j2", 46, 4)] })); expect(old.position.z).toBeCloseTo(Math.hypot(6, 4) * 1.75 + 2);
  });

  it("a basin drawn on a blank site is a pool with its coping, on the bare ground", () => {
    const basins = [{ id: "a", outer: sq(0, 4), waterLevel: 0 }];
    const sc = build({ blankSite: true, geometry: { type: "polygon", closed: true, points: sq(0, 4) }, poolType: "polygon", basins, fixtures: [jet("j1", 0, 0)] });
    expect(sc.basins).toHaveLength(1); expect(sc.pool).toBeTruthy();
    expect(names(sc)).toEqual(["blank ground", "stone coping"]);
    expect(sc.envMeshes[0].geometry.parameters.shapes.holes).toHaveLength(1);   // the pool is cut out of the ground
    // the coping stands on the ground: its outer face goes down to it (an older project's stops at 0, under its paving)
    const lowOuter = (m) => { const p = m.geometry.attributes.position; let lo = Infinity; for (let i = 0; i < p.count; i++) if (Math.max(Math.abs(p.getX(i)), Math.abs(p.getZ(i))) > 4.2) lo = Math.min(lo, p.getY(i)); return lo; };
    expect(lowOuter(sc.envMeshes[1])).toBeCloseTo(BLANK_GROUND_Y);
    const old = build({ geometry: { type: "polygon", closed: true, points: sq(0, 4) }, poolType: "polygon", basins });
    expect(names(old)).toEqual(["paving", "grass", "stone coping"]); expect(lowOuter(old.envMeshes[2])).toBe(0);
    // a drawn pool whose basin list is empty (an old single-pool file) is still that pool
    const single = build({ blankSite: true, geometry: { type: "polygon", closed: true, points: sq(0, 4) }, poolType: "polygon" });
    expect(single.basins).toHaveLength(1); expect(single.basins[0].outer).toHaveLength(4); expect(single.pool).toBeTruthy();
  });

  it("with site models a blank site keeps its ground; a model that stands around a pool brings that pool's surround", () => {
    const basins = [{ id: "a", outer: sq(0, 4), waterLevel: 0 }, { id: "b", outer: sq(30, 3), waterLevel: 0 }], geometry = { type: "polygon", closed: true, points: sq(0, 4) };
    const tree = { x0: 6, x1: 9, z0: -1, z1: 2 }, plaza = { x0: -10, x1: 10, z0: -10, z1: 10 };
    const beside = build({ blankSite: true, geometry, poolType: "polygon", basins, hasModels: true, modelBoxes: [tree] });
    expect(names(beside)).toEqual(["blank ground", "stone coping", "stone coping"]);
    const around = build({ blankSite: true, geometry, poolType: "polygon", basins, hasModels: true, modelBoxes: [tree, plaza] });
    expect(names(around)).toEqual(["blank ground", "stone coping"]);   // pool a is in the plaza model; pool b keeps its own coping
    // models and no pool: still only the ground
    expect(names(build({ blankSite: true, hasModels: true, modelBoxes: [plaza] }))).toEqual(["blank ground"]);
    // an older project with models: nothing of its own, as always
    expect(names(build({ geometry, poolType: "polygon", basins, hasModels: true, modelBoxes: [tree] }))).toEqual([]);
    // no site at all when the caller asks for none
    expect(names(build({ blankSite: true, options: { environment: false } }))).toEqual([]);
  });

  it("the ground of a blank site is not drawn as paving, grass or concrete by the engine", () => {
    const g = blankGround([]);
    expect(g.material.name).not.toMatch(/grass|lawn|paving|pavement|concrete|render|stone|plaster/i);
    expect(g.userData.kind).toBe(0);
  });

  it("the engine draws a scene without any water: an empty water box, no light under a surface", () => {
    const src = RenderEngine.prototype.setScene.toString();
    expect(src).toMatch(/x1 >= x0 \? new [\w.]+Vector4\(x0 - 1, z0 - 1, x1 - x0 \+ 2, z1 - z0 \+ 2\) : new [\w.]+Vector4\(0, 0, 0, 0\)/);
    expect(RenderEngine.prototype._renderFrame.toString()).toContain("this.box.z > 0 ? this.sc.lamps.length + (this.sc.stirs || []).length : 0");
  });
});
