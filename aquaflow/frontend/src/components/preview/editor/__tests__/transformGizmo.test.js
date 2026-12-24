import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { TransformGizmo, scaleFactor, MIN_SCALE_FACTOR } from "../transformGizmo";
import { TOOLS } from "../editorSnapping";

/** A gizmo at the origin seen from the front, and a ray through a world point. */
function setup({ orientation = null } = {}) {
  const gizmo = new TransformGizmo(THREE);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  camera.position.set(0, 0, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
  gizmo.setMode(TOOLS.SCALE);
  gizmo.update({ x: 0, y: 0, z: 0 }, camera, orientation);
  gizmo.root.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster();
  const aim = (x, y, z) => { raycaster.set(camera.position.clone(), new THREE.Vector3(x, y, z).sub(camera.position).normalize()); raycaster.camera = camera; return raycaster; };
  const handle = (axis) => gizmo.handles.find((h) => h.userData.gizmo.kind === "scale" && h.userData.gizmo.axis === axis && h.geometry.type === "BoxGeometry");
  return { gizmo, camera, aim, handle, size: gizmo._size };
}

describe("size gizmo", () => {
  it("one arm length outwards doubles, inwards shrinks, never to nothing", () => {
    expect(scaleFactor(0)).toBe(1);
    expect(scaleFactor(1)).toBe(2);
    expect(scaleFactor(-0.5)).toBe(0.5);
    expect(scaleFactor(-5)).toBe(MIN_SCALE_FACTOR);
    expect(scaleFactor(NaN)).toBe(1);
    expect(scaleFactor(0.26, true)).toBeCloseTo(1.3, 9);       // SHIFT: steps of 0.1
    expect(scaleFactor(-5, true)).toBeCloseTo(0.1, 9);
  });

  it("shows its handles only with the Size tool, and only they are picked then", () => {
    const { gizmo, aim, size } = setup();
    expect(gizmo.scaleGroup.visible).toBe(true);
    expect(gizmo.moveGroup.visible).toBe(false);
    expect(gizmo.root.visible).toBe(true);
    expect(gizmo.pick(aim(0.95 * size, 0, 0))?.userData.gizmo).toEqual({ kind: "scale", axis: "x" });
    expect(gizmo.pick(aim(0, 0.95 * size, 0))?.userData.gizmo).toEqual({ kind: "scale", axis: "y" });
    expect(gizmo.pick(aim(0, 0, 0))?.userData.gizmo).toEqual({ kind: "scale", axis: "xyz" });
    gizmo.setMode(TOOLS.MOVE);
    expect(gizmo.scaleGroup.visible).toBe(false);
    expect(gizmo.pick(aim(0.6 * size, 0, 0))?.userData.gizmo.kind).toBe("translate");
    gizmo.setMode(TOOLS.ROTATE);
    expect(gizmo.pick(aim(0.9 * size, 0, 0))?.userData.gizmo.kind).toBe("rotate");
  });

  it("a drag along one handle gives that side's factor", () => {
    const { gizmo, aim, handle, size } = setup();
    expect(gizmo.beginDrag(handle("x"), aim(0.9 * size, 0, 0), { x: 0, y: 0, z: 0 })).toBeTruthy();
    let res = gizmo.updateDrag(aim(1.4 * size, 0, 0), {});
    expect(res.type).toBe("scale");
    expect(res.axis).toBe("x");
    expect(res.factor).toBeCloseTo(1.5, 5);
    expect(res.snap).toBe(false);
    res = gizmo.updateDrag(aim(0.4 * size, 0.3, 0), {});       // sideways movement does not count
    expect(res.factor).toBeCloseTo(0.5, 2);
    res = gizmo.updateDrag(aim(1.43 * size, 0, 0), { snap: true });
    expect(res.factor).toBeCloseTo(1.5, 9);
    expect(res.rawFactor).toBeCloseTo(1.53, 5);
    expect(res.snap).toBe(true);
    gizmo.endDrag();
    expect(gizmo.isDragging()).toBe(false);
  });

  it("the middle cube grows every side: up and to the right is larger", () => {
    const { gizmo, aim, handle, size } = setup();
    expect(gizmo.beginDrag(handle("xyz"), aim(0, 0, 0), { x: 0, y: 0, z: 0 })).toBeTruthy();
    const d = size * 0.5 / Math.SQRT2;
    let res = gizmo.updateDrag(aim(d, d, 0), {});
    expect(res.axis).toBe("xyz");
    expect(res.factor).toBeCloseTo(1.5, 5);
    res = gizmo.updateDrag(aim(-d, -d, 0), {});
    expect(res.factor).toBeCloseTo(0.5, 2);
  });

  it("lies along the object's own sides: on an object turned 90° the X handle points along world -Z", () => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
    const { gizmo, camera, size } = setup({ orientation: q });
    const x = new THREE.Vector3(1, 0, 0).applyQuaternion(gizmo.root.quaternion);
    expect(x.x).toBeCloseTo(0, 6);
    expect(x.z).toBeCloseTo(-1, 6);
    // Seen from the side, a pull along world -Z is a pull along the object's X.
    const side = new THREE.Raycaster();
    const from = new THREE.Vector3(10, 0, 0);
    const aim = (px, py, pz) => { side.set(from.clone(), new THREE.Vector3(px, py, pz).sub(from).normalize()); side.camera = camera; return side; };
    const handle = gizmo.handles.find((h) => h.userData.gizmo.kind === "scale" && h.userData.gizmo.axis === "x" && h.geometry.type === "BoxGeometry");
    gizmo.beginDrag(handle, aim(0, 0, -0.9 * size), { x: 0, y: 0, z: 0 });
    expect(gizmo.updateDrag(aim(0, 0, -1.9 * size), {}).factor).toBeCloseTo(2, 5);
    // Move and Turn stay on the world axes.
    gizmo.setMode(TOOLS.MOVE);
    gizmo.update({ x: 0, y: 0, z: 0 }, camera, q);
    expect(gizmo.root.quaternion.equals(new THREE.Quaternion())).toBe(true);
  });
});
