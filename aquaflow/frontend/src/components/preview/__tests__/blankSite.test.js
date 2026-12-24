// A blank site (engineering.blank_site) shows only what was drawn or placed: no stand-in pool,
// demo jets or surroundings. New projects are blank; files saved before the key existed are not.
import { describe, it, expect, beforeEach } from "vitest";
import * as THREE from "three";
import { buildPool, buildWaterSurface } from "../sceneBasin";
import { buildUnderwaterLights } from "../sceneLighting";
import { createDefaultEngineeringProject, normalizeEngineeringProject } from "../../../engineering/engineeringProject";
import useEngineeringStore from "../../../store/engineeringStore";

const fakeScene = (over = {}) => ({
  THREE, scene: new THREE.Scene(), poolGeometry: null, _blankSite: false,
  _ensureGroundTextures: () => null, _refitShadows() {}, _syncHeightFieldPool() {}, _setWaterPalette() {},
  _fieldLights: { uniforms: {} },
  ...over,
});
const names = (s) => s._poolObjects.map((o) => o.name);

describe("blank site: the project file", () => {
  it("a new project is blank; a file saved before the key existed is not", () => {
    expect(createDefaultEngineeringProject().blank_site).toBe(true);
    expect(normalizeEngineeringProject(createDefaultEngineeringProject()).blank_site).toBe(true);
    expect(normalizeEngineeringProject({ pool_type: "rectangular", fixtures: [] }).blank_site).toBe(false);
    expect(normalizeEngineeringProject({ blank_site: false }).blank_site).toBe(false);
    expect(normalizeEngineeringProject({ blankSite: true }).blank_site).toBe(true);
  });

  describe("store round trip", () => {
    beforeEach(() => useEngineeringStore.getState().resetProject());
    it("reset gives a blank site and the flag is saved with the project", () => {
      expect(useEngineeringStore.getState().blankSite).toBe(true);
      expect(useEngineeringStore.getState().getProjectPayload().blank_site).toBe(true);
    });
    it("an older file stays as it was, also after saving it again", () => {
      useEngineeringStore.getState().loadProject({ pool_type: "circular", params: { radius: 5 }, fixtures: [] });
      expect(useEngineeringStore.getState().blankSite).toBe(false);
      const saved = useEngineeringStore.getState().getProjectPayload();
      expect(saved.blank_site).toBe(false);
      useEngineeringStore.getState().loadProject(saved);
      expect(useEngineeringStore.getState().blankSite).toBe(false);
    });
  });
});

describe("blank site: the 3D view", () => {
  it("with no pool drawn there is only bare ground, the floor grid and the axes", () => {
    const s = fakeScene({ _blankSite: true, poolGeometry: { poolType: "rectangular", params: { width: 12, length: 8 }, geometry: null } });
    buildPool(s);
    expect(s._noPool).toBe(true);
    expect(names(s)).toEqual(["Empty ground", "Floor grid"]);
    expect(s._floorGrid.children.map((c) => c.name)).toEqual(["Grid 1 m", "Grid 10 m", "X axis", "Z axis"]);
    expect(s._floorGrid.visible).toBe(true);
    // the stand-in size still frames the camera and sizes the splash field
    expect([s._poolW, s._poolL]).toEqual([12, 8]);
  });

  it("the water surface and the pool glow are not drawn while there is no pool", () => {
    const s = fakeScene({ _blankSite: true });
    buildPool(s); buildWaterSurface(s); buildUnderwaterLights(s);
    expect(s.waterSurface.parent.name).toBe("No pool");
    expect(s.waterSurface.parent.visible).toBe(false);
    expect(s._uwGroup.visible).toBe(false);
  });

  it("a drawn pool shows as usual on a blank site", () => {
    const s = fakeScene({ _blankSite: true, poolGeometry: { poolType: "circular", params: { radius: 5 }, geometry: { type: "circle", center: { x: 0, y: 0 }, radius: 5 } } });
    buildPool(s); buildWaterSurface(s); buildUnderwaterLights(s);
    expect(s._noPool).toBe(false);
    expect(s._floorGrid).toBe(null);
    expect(names(s)).not.toContain("Empty ground");
    expect(s._poolObjects.length).toBeGreaterThan(3);
    expect(s.waterSurface.parent).toBe(s.scene);
    expect(s._uwGroup.visible).toBe(true);
  });

  it("the floor grid can be switched off and stays off when the ground is rebuilt", () => {
    const s = fakeScene({ _blankSite: true, _floorGridWanted: false });
    buildPool(s);
    expect(s._floorGrid.visible).toBe(false);
  });

  it("a project that is not blank keeps its stand-in pool", () => {
    const s = fakeScene({ poolGeometry: { poolType: "rectangular", params: { width: 12, length: 8 }, geometry: null } });
    buildPool(s); buildWaterSurface(s); buildUnderwaterLights(s);
    expect(s._noPool).toBe(false);
    expect(s._floorGrid).toBe(null);
    expect(names(s)).not.toContain("Empty ground");
    expect(s.waterSurface.parent).toBe(s.scene);
    expect(s._uwGroup.visible).toBe(true);
  });
});
