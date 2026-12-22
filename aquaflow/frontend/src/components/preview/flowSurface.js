// What lies under a water flow: a height grid filled from the meshes of the scene (site models),
// so the water can follow terraces, steps and slopes. See engineering/waterFlow.js.
import { createHeightGrid, rasterTriangle, heightAt } from "../../engineering/waterFlow";

/** True for a mesh that is itself running water (a film a model carries), which is no surface. */
const isFilm = (o) => [].concat(o.material || []).some((m) => m?.userData?.aquaflowFilm || m?.userData?.aquaflowWaterFlow);

/**
 * Height grid of the surfaces under one world-frame flow.
 * objects: Object3D roots to read (their visible meshes, in world space).
 */
export function surfaceGrid(T, flow, objects, options) {
  const grid = createHeightGrid(flow, options), box = new T.Box3();
  for (const root of objects || []) {
    if (!root || root.visible === false) continue;
    root.updateWorldMatrix?.(true, true);
    root.traverse((o) => {
      const p = o.geometry?.attributes?.position;
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible || !p || isFilm(o)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      if (box.max.x < grid.x0 || box.min.x > grid.x1 || box.max.z < grid.z0 || box.min.z > grid.z1) return;
      const e = o.matrixWorld.elements, n = p.count, w = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        w[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; w[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; w[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
      const idx = o.geometry.index, m = idx ? idx.count : n;
      for (let i = 0; i + 2 < m; i += 3) {
        const a = (idx ? idx.getX(i) : i) * 3, b = (idx ? idx.getX(i + 1) : i + 1) * 3, c = (idx ? idx.getX(i + 2) : i + 2) * 3;
        rasterTriangle(grid, w[a], w[a + 1], w[a + 2], w[b], w[b + 1], w[b + 2], w[c], w[c + 1], w[c + 2]);
      }
    });
  }
  return grid;
}

/** surface(x, z) for drapeFlow, or null when nothing lies under the flow. */
export function surfaceUnder(T, flow, objects, options) {
  const grid = surfaceGrid(T, flow, objects, options);
  return grid.hits ? (x, z) => heightAt(grid, x, z) : null;
}
