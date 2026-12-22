import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { WaterFlowLayer, flowNoise } from "../waterFlowLayer";
import { surfaceGrid, surfaceUnder } from "../flowSurface";
import { FLOW_LIFT } from "../../../engineering/waterFlow";

const stream = (over = {}) => ({ type: "flow", id: "f1", name: "Stream 1", shape: "path", width: 2, radius: 3, speed: 0.6, amount: 0.8,
  path: [{ x: -4, z: 0, level: 1 }, { x: 4, z: 0, level: 1 }], ...over });
/** A model: a 12 m slab with its top at y = 1, moved by its parent like a placed GLB. */
function slab(y = 1) {
  const root = new THREE.Group(), mesh = new THREE.Mesh(new THREE.BoxGeometry(12, 0.4, 12), new THREE.MeshStandardMaterial());
  mesh.position.y = -0.2; root.add(mesh); root.position.y = y; return root;
}
const ys = (mesh) => { const p = mesh.geometry.attributes.position, out = []; for (let i = 0; i < p.count; i++) out.push(p.getY(i)); return out; };

describe("surface under a flow", () => {
  it("reads the top of a placed model in world space", () => {
    const grid = surfaceGrid(THREE, stream(), [slab(1)]);
    expect(grid.hits).toBeGreaterThan(0);
    expect(surfaceUnder(THREE, stream(), [slab(1)])(0, 0)).toBeCloseTo(1, 4);
  });
  it("ignores hidden models, water films and what is overhead", () => {
    const hidden = slab(1); hidden.visible = false;
    expect(surfaceUnder(THREE, stream(), [hidden])).toBeNull();
    const film = slab(1); film.children[0].material.userData.aquaflowFilm = true;
    expect(surfaceUnder(THREE, stream(), [film])).toBeNull();
    expect(surfaceUnder(THREE, stream(), [slab(6)])).toBeNull();          // a roof 5 m above the clicked level
  });
});

describe("water flow layer", () => {
  it("lays each flow on the surface and follows changes", () => {
    const scene = new THREE.Scene(), layer = new WaterFlowLayer(THREE, scene), model = slab(1);
    layer.setSurfaces(() => [model]);
    layer.sync([stream()]);
    const mesh = layer.entries.get("f1").mesh;
    expect(mesh.geometry.index.count).toBeGreaterThan(300);
    for (const y of ys(mesh)) expect(y).toBeCloseTo(1 + FLOW_LIFT, 4);
    expect(mesh.material.transparent).toBe(true); expect(mesh.material.depthWrite).toBe(false);
    // speed and amount are applied without laying the flow again
    const before = mesh.geometry;
    layer.sync([stream({ speed: 1.5, amount: 0.4 })]);
    expect(mesh.geometry).toBe(before);
    expect(mesh.material.uniforms.uSpeed.value).toBe(1.5); expect(mesh.material.uniforms.uAmount.value).toBe(0.4);
    // a new width lays it again
    layer.sync([stream({ width: 4 })]);
    expect(mesh.geometry).not.toBe(before);
    // time moves the water; a video frame sets it exactly
    layer.advance(0.5); layer.advance(0.25); expect(mesh.material.uniforms.uTime.value).toBeCloseTo(0.75, 6);
    layer.setTime(12); expect(mesh.material.uniforms.uTime.value).toBe(12);
    layer.sync([]); expect(layer.entries.size).toBe(0); expect(layer.root.children.length).toBe(0);
    layer.dispose(); expect(scene.children.length).toBe(0);
  });
  it("lies flat on open ground and closes a spring's ring of noise", () => {
    const scene = new THREE.Scene(), layer = new WaterFlowLayer(THREE, scene);
    layer.sync([stream({ path: [{ x: 0, z: 0, level: 0 }, { x: 5, z: 0, level: 0 }] }), stream({ id: "s", shape: "spread", path: [{ x: 9, z: 9, level: 0.5 }] })]);
    for (const y of ys(layer.entries.get("f1").mesh)) expect(y).toBeCloseTo(FLOW_LIFT, 5);
    const u = layer.entries.get("s").mesh.material.uniforms.uAround.value;
    expect(Number.isInteger(u)).toBe(true); expect(u).toBeGreaterThanOrEqual(3);
    expect(layer.entries.get("f1").mesh.material.uniforms.uAround.value).toBe(0);
  });
  it("marks the selected flow and shows a draft, and picks a flow under a ray", () => {
    const scene = new THREE.Scene(), layer = new WaterFlowLayer(THREE, scene);
    layer.sync([stream({ path: [{ x: 0, z: 0, level: 0 }, { x: 5, z: 0, level: 0 }] })]);
    layer.setSelected("f1"); expect(layer.outline.children.length).toBe(1);
    layer.setSelected(null); expect(layer.outline).toBeNull();
    layer.setDraft({ shape: "path", points: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }], hover: { x: 2, y: 0, z: 1 }, width: 1.2 });
    expect(layer.draftRoot.children.length).toBe(4);        // the line, two dots, the width ring
    layer.setDraft(null); expect(layer.draftRoot.children.length).toBe(0);
    const ray = new THREE.Raycaster(new THREE.Vector3(2, 5, 0), new THREE.Vector3(0, -1, 0));
    expect(layer.pick(ray)).toBe("f1");
    ray.set(new THREE.Vector3(2, 5, 9), new THREE.Vector3(0, -1, 0)); expect(layer.pick(ray)).toBeNull();
  });
  it("makes tileable noise", () => {
    const n = flowNoise(64); expect(n.length).toBe(64 * 64 * 4);
    let lo = 255, hi = 0; for (let i = 0; i < n.length; i += 4) { lo = Math.min(lo, n[i]); hi = Math.max(hi, n[i]); }
    expect([lo, hi]).toEqual([0, 255]);
  });
});
