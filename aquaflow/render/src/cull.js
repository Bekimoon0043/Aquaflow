// Large planted sites: what the camera cannot see is not drawn. A model's instanced plants (one draw call for a whole river)
// are cut into patches, every patch and mesh is tested against the view, and patches of small plants far away draw only a share of them.
import * as THREE from "three";

/** Only worth it above this many instanced triangles in a mesh. */
export const MIN_TRIANGLES = 20000;
const triangles = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const hash = (i) => { let x = (i + 1) * 2654435761 >>> 0; x ^= x >>> 15; return Math.imul(x, 2246822519) >>> 0; };

/** An InstancedMesh as patches of about `cell` metres that share its geometry data and material; [mesh] when it is small. */
export function patchesOf(o, cell = null) {
  if (!o.isInstancedMesh || o.count < 8 || triangles(o.geometry) * o.count < MIN_TRIANGLES) return [o];
  if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const own = o.geometry.boundingSphere.radius, size = cell ?? Math.max(8, own * 8), m = new THREE.Matrix4(), cells = new Map();
  for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); const k = `${Math.floor(m.elements[12] / size)},${Math.floor(m.elements[14] / size)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
  return [...cells.values()].map((list) => {
    list.sort((a, b) => hash(a) - hash(b));   // any first share of a patch is spread over all of it
    const g = new THREE.BufferGeometry(); g.setIndex(o.geometry.index); for (const [k, a] of Object.entries(o.geometry.attributes)) g.setAttribute(k, a); g.boundingSphere = o.geometry.boundingSphere; g.boundingBox = o.geometry.boundingBox;
    const p = new THREE.InstancedMesh(g, o.material, list.length); list.forEach((i, n) => { o.getMatrixAt(i, m); p.setMatrixAt(n, m); });
    p.name = o.name; p.matrix.copy(o.matrix); p.matrixAutoUpdate = o.matrixAutoUpdate; p.position.copy(o.position); p.quaternion.copy(o.quaternion); p.scale.copy(o.scale); p.frustumCulled = false; p.userData = { ...o.userData }; p.computeBoundingSphere(); p.userData.plantSize = own * 2; p.userData.plants = list.length; return p;
  });
}

/** Share of a patch to draw when one plant is `px` pixels tall: all of it from 14 pixels, never under 15 %. */
export const plantShare = (px) => Math.max(0.15, Math.min(1, px / 14));

const F = new THREE.Frustum(), B = new THREE.Sphere();
/**
 * Hides the meshes outside the view vp (perspective or orthographic) and thins far patches; returns what undoes it.
 * eye: camera position and pixels: picture height / (2 tan(fov / 2)) for the thinning; null (shadow maps): all plants of a patch.
 */
export function cullFor(list, vp, eye = null, pixels = 0) {
  F.setFromProjectionMatrix(vp); const undo = [];
  for (const o of list) {
    if (!o.visible) continue; const s = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere; if (!s || !(s.radius >= 0)) continue; B.copy(s).applyMatrix4(o.matrixWorld);
    if (!F.intersectsSphere(B)) { undo.push([o, 0]); o.visible = false; continue; }
    const n = o.userData.plants; if (!n || !eye) continue; const d = Math.max(0.1, B.center.distanceTo(eye) - B.radius), k = Math.ceil(n * plantShare((o.userData.plantSize * pixels) / d)); if (k < n) { undo.push([o, n]); o.count = k; }
  }
  return () => { for (const [o, n] of undo) if (n) o.count = n; else o.visible = true; };
}
