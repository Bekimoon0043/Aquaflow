import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { patchesOf, cullFor, plantShare } from "../src/cull.js";
const field = (n = 2000) => { const o = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial(), n), m = new THREE.Matrix4(); for (let i = 0; i < n; i++) o.setMatrixAt(i, m.makeTranslation((i % 100) * 2 - 100, 0, Math.floor(i / 100) * 2 - 20)); o.updateMatrixWorld(true); return o; };
const view = (from, to) => { const c = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 5000); c.position.set(...from); c.lookAt(...to); c.updateMatrixWorld(true); return c.projectionMatrix.clone().multiply(c.matrixWorldInverse); };
describe("cull", () => {
  it("cuts a field into patches that hold every plant once and share the geometry data", () => {
    const o = field(), p = patchesOf(o), seen = new Set(), m = new THREE.Matrix4(); expect(p.length).toBeGreaterThan(5);
    for (const q of p) { expect(q.geometry.attributes.position).toBe(o.geometry.attributes.position); expect(q.material).toBe(o.material); for (let i = 0; i < q.count; i++) { q.getMatrixAt(i, m); seen.add(`${m.elements[12]},${m.elements[14]}`); } }
    expect(seen.size).toBe(2000); expect(p.reduce((s, q) => s + q.count, 0)).toBe(2000);
  });
  it("leaves small sets and plain meshes as they are", () => { const o = field(20); expect(patchesOf(o)).toEqual([o]); const m = new THREE.Mesh(); expect(patchesOf(m)).toEqual([m]); });
  it("hides only what lies outside the view, and puts everything back", () => {
    const p = patchesOf(field()); for (const q of p) q.updateMatrixWorld(true); const eye = new THREE.Vector3(0, 1, 0), undo = cullFor(p, view([0, 1, 0], [50, 1, 0]), eye, 800), on = p.filter((q) => q.visible); expect(on.length).toBeGreaterThan(0); expect(on.length).toBeLessThan(p.length * 0.7);
    for (const q of p) if (q.boundingSphere.center.x < -10) expect(q.visible).toBe(false); expect(on.some((q) => q.boundingSphere.center.x > 30)).toBe(true);
    undo(); expect(p.every((q) => q.visible && q.count === q.userData.plants)).toBe(true);
  });
  it("draws every near plant, and all of them for a shadow map", () => {
    expect(plantShare(200)).toBe(1); expect(plantShare(1)).toBe(0.15); const p = patchesOf(field()); for (const q of p) q.updateMatrixWorld(true);
    cullFor(p, view([0, 1, 40], [0, 0, 0]), null); expect(p.filter((q) => q.visible).every((q) => q.count === q.userData.plants)).toBe(true);
  });
});
