// A site-origin project (params.siteOrigin) in the classic 3D view: every pool is built where it was
// drawn, a round pool stays round, and the things that used to assume "the pool is on the origin"
// (camera bounds, shadows, pool glow, ripples) follow the pools. Without the flag nothing changes.
import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { buildPool, buildWaterSurface, buildSiteSurfaces, sitePoolsWorld, siteWaterGeometry, gridLineOutside } from "../sceneBasin";
import { buildUnderwaterLights, fitShadowCamera } from "../sceneLighting";
import { discWaterGeometry, mergeFlatGeometries } from "../basinGeometry";
import { siteBounds } from "../camera/navMath";
import { designBounds } from "../camera/cameraLaneModel";
import { WaterHeightField } from "../waterHeightField";

const fakeScene = (over = {}) => ({
  THREE, scene: new THREE.Scene(), poolGeometry: null, _blankSite: false,
  _ensureGroundTextures: () => null, _refitShadows() {}, _syncHeightFieldPool() {}, _setWaterPalette() {},
  _fieldLights: { uniforms: {} },
  ...over,
});
const SITE = { width: 12, length: 8, radius: 5, depth: 0.8, siteOrigin: true };
const OLD = { width: 12, length: 8, radius: 5, depth: 0.8 };
const circle = (x, y, r = 5) => ({ type: "circle", center: { x, y }, radius: r });
const config = (geometry, params = SITE, extra = {}) => ({ poolType: geometry?.type === "circle" ? "circular" : "freeform", params, geometry, ...extra });
const boxOf = (o) => new THREE.Box3().setFromObject(o);
const named = (s, name) => s._poolObjects.filter((o) => o.name === name);

describe("pools in world coordinates", () => {
  it("only a site-origin project with something drawn takes this path", () => {
    expect(sitePoolsWorld(config(circle(25, 10), OLD))).toBeNull();
    expect(sitePoolsWorld(config(null))).toBeNull();
    expect(sitePoolsWorld(null)).toBeNull();
  });

  it("a round pool keeps its place and its radius; the focus is the box round the pools", () => {
    const w = sitePoolsWorld(config(circle(25, 10)));
    expect(w.site).toBe(true);
    expect(w.all).toHaveLength(1);
    expect(w.primary.round).toEqual({ x: 25, z: 10, radius: 5 });
    expect(w.primary.outer.length).toBeGreaterThanOrEqual(128);            // smooth, not a 64-gon
    for (const p of w.primary.outer) expect(Math.hypot(p.x - 25, p.y - 10)).toBeCloseTo(5, 6);
    expect(w.focus.x).toBeCloseTo(25); expect(w.focus.z).toBeCloseTo(10); expect(w.focus.halfW).toBeCloseTo(5); expect(w.focus.halfL).toBeCloseTo(5);
    // the splash and collision fields reach from the origin to the far edge of the pool
    expect(w.width).toBeCloseTo(60); expect(w.length).toBeCloseTo(30);
  });

  it("a second pool is one more basin, also where it was drawn", () => {
    const second = { id: "basin-2", name: "Basin 2", type: "freeform", outer: [{ x: -14, y: -4 }, { x: -6, y: -4 }, { x: -6, y: 4 }, { x: -14, y: 4 }], holes: [] };
    const w = sitePoolsWorld(config(circle(25, 10), SITE, { basins: [{ ...circle(25, 10), id: "basin-1", name: "Basin 1" }, second] }));
    expect(w.all).toHaveLength(2);
    expect(w.extra[0].outer[0]).toEqual({ x: -14, y: -4 });
    expect(w.extra[0].round).toBeUndefined();
    expect(w.focus.x).toBeCloseTo((-14 + 30) / 2); expect(w.focus.halfW).toBeCloseTo(22);
  });
});

describe("the classic 3D view", () => {
  it("builds the pool at (25, 10): wall, coping, floor and water stand there, not on the origin", () => {
    const s = fakeScene({ _blankSite: true, poolGeometry: config(circle(25, 10)) });
    buildPool(s); buildWaterSurface(s); buildUnderwaterLights(s);
    expect(s._noPool).toBe(false);
    expect(s._siteFocus.x).toBeCloseTo(25); expect(s._siteFocus.z).toBeCloseTo(10);
    expect(s._basinMask.contains(25, 10)).toBe(true);
    expect(s._basinMask.contains(0, 0)).toBe(false);
    expect(s._basinMask.contains(25 + 4.9, 10)).toBe(true);
    expect(s._basinMask.contains(25 + 5.1, 10)).toBe(false);
    // the water is a disc on the pool
    s.waterSurface.updateMatrixWorld(true);
    const wb = boxOf(s.waterSurface);
    expect(wb.min.x).toBeCloseTo(20, 1); expect(wb.max.x).toBeCloseTo(30, 1); expect(wb.min.z).toBeCloseTo(5, 1); expect(wb.max.z).toBeCloseTo(15, 1);
    // the pool glow sits in the pool
    expect(s._uwGroup.position.x).toBeCloseTo(25); expect(s._uwGroup.position.z).toBeCloseTo(10);
    // a blank site keeps its bare ground, floor grid and axes round the pool
    expect(named(s, "Empty ground")).toHaveLength(1);
    expect(named(s, "Floor grid")).toHaveLength(1);
  });

  it("a round pool is built round: one cylinder wall and a ring coping, no straight segments", () => {
    const s = fakeScene({ _blankSite: true, poolGeometry: config(circle(25, 10)) });
    buildPool(s);
    const round = [];
    s.scene.traverse((o) => { if (o.isMesh && (o.geometry.type === "CylinderGeometry" || o.geometry.type === "RingGeometry")) round.push(o); });
    expect(round.some((o) => o.geometry.type === "CylinderGeometry" && Math.abs(o.geometry.parameters.radiusTop - 5) < 1e-9)).toBe(true);
    expect(round.some((o) => o.geometry.type === "RingGeometry")).toBe(true);
    const boxes = [];
    s.scene.traverse((o) => { if (o.isMesh && o.geometry.type === "BoxGeometry") boxes.push(o); });
    expect(boxes).toHaveLength(0);
    for (const o of round) { o.updateWorldMatrix(true, false); const p = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); expect(p.x).toBeCloseTo(25); expect(p.z).toBeCloseTo(10); }
  });

  it("a pool on the origin of a site-origin project is built the same way", () => {
    const s = fakeScene({ _blankSite: true, poolGeometry: config(circle(0, 0)) });
    buildPool(s); buildWaterSurface(s);
    expect(s._siteFocus).toEqual({ x: 0, z: 0, halfW: 5, halfL: 5 });
    expect(s._basinMask.contains(0, 0)).toBe(true);
  });

  it("a project without the flag is built as before: analytic round pool on the origin, no site focus", () => {
    const s = fakeScene({ poolGeometry: config(circle(25, 10), OLD) });
    buildPool(s); buildWaterSurface(s); buildUnderwaterLights(s);
    expect(s._sitePools).toBeNull(); expect(s._siteFocus).toBeNull();
    expect(s._poolType).toBe("circular"); expect(s._poolRadius).toBe(5);
    expect(s._uwGroup.position.x).toBe(0); expect(s._uwGroup.position.z).toBe(0);
  });

  it("the shadow frustum follows the pools and returns when they are on the origin again", () => {
    const light = new THREE.DirectionalLight(0xffffff, 1);
    light.position.set(10, 20, 5);
    const s = { THREE, sunLight: light, moonLight: null, keyLight: null, _poolType: "freeform", _poolW: 60, _poolL: 30, _siteFocus: { x: 25, z: 10, halfW: 5, halfL: 5 } };
    fitShadowCamera(s, light);
    expect(light.position.toArray()).toEqual([35, 20, 15]);
    expect(light.target.position.toArray()).toEqual([25, 0, 10]);
    expect(light.shadow.camera.right).toBeCloseTo(Math.max(14, 5 * 2.2 + 8));   // sized by the pools, not by their distance from the origin
    s._siteFocus = null;
    fitShadowCamera(s, light);
    expect(light.position.toArray()).toEqual([10, 20, 5]);
    expect(light.target.position.toArray()).toEqual([0, 0, 0]);
  });
});

describe("helpers", () => {
  it("floor grid lines stop at the pool edge", () => {
    const ring = [{ x: 2, y: 2 }, { x: 6, y: 2 }, { x: 6, y: 6 }, { x: 2, y: 6 }];
    expect(gridLineOutside([], 4, 10, true)).toEqual([[-10, 10]]);
    expect(gridLineOutside([ring], 4, 10, true)).toEqual([[-10, 2], [6, 10]]);     // the line x = 4 running along z
    expect(gridLineOutside([ring], 4, 10, false)).toEqual([[-10, 2], [6, 10]]);    // the line z = 4 running along x
    expect(gridLineOutside([ring], 8, 10, true)).toEqual([[-10, 10]]);             // a line that misses the pool is whole
  });

  it("the water disc of a round pool is a true disc on the pool", () => {
    const g = discWaterGeometry(THREE, { x: 25, z: 10, radius: 5 });
    g.computeBoundingBox();
    // built flat in x / y like a plane (the mesh is laid down afterwards): plan z is -y
    expect(g.boundingBox.min.x).toBeCloseTo(20); expect(g.boundingBox.max.x).toBeCloseTo(30);
    expect(g.boundingBox.min.y).toBeCloseTo(-15); expect(g.boundingBox.max.y).toBeCloseTo(-5);
    expect(discWaterGeometry(THREE, { x: 0, z: 0, radius: 0 })).toBeNull();
    const two = mergeFlatGeometries(THREE, [g, discWaterGeometry(THREE, { x: -10, z: 0, radius: 2 })]);
    two.computeBoundingBox();
    expect(two.boundingBox.min.x).toBeCloseTo(-12); expect(two.boundingBox.max.x).toBeCloseTo(30);
    expect(two.index.count).toBe(g.index.count + discWaterGeometry(THREE, { x: -10, z: 0, radius: 2 }).index.count);
    expect(siteWaterGeometry(THREE, [{ outer: [], holes: [], round: { x: 25, z: 10, radius: 5 } }], null)).toBeTruthy();
  });

  it("camera bounds use the box round the pools when one is given", () => {
    const b = siteBounds({ poolType: "freeform", width: 60, length: 30, box: { minX: 20, maxX: 30, minZ: 5, maxZ: 15 } }, []);
    expect(b.center.x).toBeCloseTo(25); expect(b.center.z).toBeCloseTo(10);
    expect(b.min.x).toBeCloseTo(20); expect(b.max.z).toBeCloseTo(15);
    // without a box: the pool centred on the origin, as before
    const old = siteBounds({ poolType: "circular", radius: 5 }, []);
    expect(old.center.x).toBeCloseTo(0); expect(old.min.x).toBeCloseTo(-5);
    const d = designBounds({ poolType: "circular", params: SITE, fixtures: [], box: { minX: 20, maxX: 30, minZ: 5, maxZ: 15 } });
    expect(d.center.x).toBeCloseTo(25); expect(d.size.x).toBeCloseTo(10);
    expect(designBounds({ poolType: "circular", params: OLD, fixtures: [] }).center.x).toBeCloseTo(0);
  });

  it("the ripple field can cover a pool away from the origin at full detail", () => {
    const mask = { contains: (x, z) => Math.hypot(x - 25, z - 10) <= 5 };
    const f = new WaterHeightField({ extent: 16, resolution: 48 });
    f.setCenter(25, 10);
    f.setPool({ type: "polygon", mask });
    expect(f.disturb(25, 10, 0.05)).toBe(true);      // a landing in the pool raises a ripple
    expect(f.disturb(0, 0, 0.05)).toBe(false);       // the origin is far outside the field
    expect(f.mask.reduce((a, b) => a + b, 0)).toBeGreaterThan(48 * 48 * 0.25);   // the pool fills a good part of the grid
    // centred on the origin it behaves as it always did
    const o = new WaterHeightField({ extent: 16, resolution: 48 });
    o.setPool({ type: "circular", radius: 5 });
    expect(o.centerX).toBe(0); expect(o.centerZ).toBe(0);
    expect(o.disturb(0, 0, 0.05)).toBe(true);
  });
});

describe("ground drawn on the site, in the classic 3D view", () => {
  const paving = { id: "surface-1", label: "Paving 1", type: "paving", color: "#999287", elevation: 0.02, visible: true,
    points: [{ x: 15, z: 2 }, { x: 35, z: 2 }, { x: 35, z: 18 }, { x: 15, z: 18 }] };
  const withSurfaces = (over) => { const s = fakeScene({ _siteSurfaces: [paving], _disposeSiteSurfaces() { if (this._siteSurfaceGroup) this.scene.remove(this._siteSurfaceGroup); this._siteSurfaceGroup = null; }, ...over }); s._buildSiteSurfaces = () => buildSiteSurfaces(s); return s; };
  const areaOf = (m) => { m.updateMatrixWorld(true); const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, p = g.attributes.position, v = [0, 1, 2].map(() => new THREE.Vector3()); let a = 0;
    for (let i = 0; i < p.count; i += 3) { v.forEach((q, k) => q.fromBufferAttribute(p, i + k).applyMatrix4(m.matrixWorld)); a += Math.abs((v[1].x - v[0].x) * (v[2].z - v[0].z) - (v[2].x - v[0].x) * (v[1].z - v[0].z)) / 2; } return a; };

  it("a site-origin project has its pools cut out of the ground, and the ground follows a pool that moves", () => {
    const s = withSurfaces({ _blankSite: true, poolGeometry: config(circle(25, 10)) });
    buildPool(s); buildWaterSurface(s);                                    // the water pass lays the ground again for the new pools
    const mesh = () => s._siteSurfaceGroup.children.find((c) => c.isMesh);
    expect(mesh().name).toBe("Paving 1");
    expect(areaOf(mesh())).toBeGreaterThan(320 - Math.PI * 25 - 0.01); expect(areaOf(mesh())).toBeLessThan(320 - Math.PI * 25 + 0.1);
    expect(mesh().position.y).toBeCloseTo(0.032);
    s.poolGeometry = config(circle(100, 100));                              // the pool is moved off the paving
    buildPool(s); buildWaterSurface(s);
    expect(areaOf(mesh())).toBeCloseTo(320, 4);
  });

  it("a project without the flag keeps the plain outline it always had", () => {
    const s = withSurfaces({ poolGeometry: config(circle(25, 10), OLD) });
    buildPool(s); buildWaterSurface(s); buildSiteSurfaces(s);
    const mesh = s._siteSurfaceGroup.children.find((c) => c.isMesh);
    expect(mesh.geometry.type).toBe("ShapeGeometry");
    expect(mesh.rotation.x).toBeCloseTo(-Math.PI / 2);
    expect(areaOf(mesh)).toBeCloseTo(320, 4);
  });
});
