import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { riverMeshes, riverLook, RIVER_VERT, RIVER_FRAG } from "../src/riverMesh.js";
import { GEO_VERT, GEO_FRAG } from "../src/engine/siteShaders.js";
import { RenderEngine, sunFocus } from "../src/engine/engine.js";

const mesh = (attrs, extras) => {
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(9), 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(9).fill(1), 3));
  for (const [k, n] of Object.entries(attrs)) g.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(3 * n), n));
  const m = new THREE.MeshStandardMaterial(); Object.assign(m.userData, extras); return new THREE.Mesh(g, m);
};

describe("a river carried by a site model", () => {
  it("is found by its material and its flow attributes", () => {
    const root = new THREE.Group(), river = mesh({ _flow: 3, _foam: 4 }, { aquaflowRiver: { ripples: 1.4 } }); root.add(river, mesh({}, {}));
    expect(riverMeshes(root).map((r) => [r.mesh === river, r.look.ripples])).toEqual([[true, 1.4]]);
  });
  it("without the attributes stays an ordinary material, and no model at all is no river", () => {
    const root = new THREE.Group(); root.add(mesh({}, { aquaflowRiver: true }), mesh({ _flow: 3 }, { aquaflowRiver: true }));
    expect(riverMeshes(root)).toEqual([]); expect(riverMeshes(null)).toEqual([]);
  });
  it("limits its settings", () => { expect(riverLook({ userData: { aquaflowRiver: { ripples: 9 } } }).ripples).toBe(2); expect(riverLook({ userData: { aquaflowRiver: true } }).ripples).toBe(1); expect(riverLook({ userData: {} })).toBeNull(); });
  it("turns its current with the model", () => { expect(RIVER_VERT).toContain("m*vec3(_flow.x,0.0,_flow.y)"); });
  it("each piece of water reflects and refracts what lies round it, not one mirror plane", () => { expect(RIVER_FRAG).not.toContain("tMir"); expect(RIVER_FRAG).toContain("texture(tScene,rs)"); });
  it("follows a moved model", () => { expect(RenderEngine.prototype.modelsMoved.toString()).toContain("r.from.matrixWorld"); });
});

describe("wet stone a model carries", () => {
  it("is only compiled for meshes that have it", () => {
    for (const s of [GEO_VERT, GEO_FRAG]) { const i = s.indexOf("vWet"); expect(i).toBeGreaterThan(-1); expect(s.lastIndexOf("#ifdef WETV", i)).toBeGreaterThan(s.lastIndexOf("#endif", i)); }
  });
});

describe("the sun's shadows on a long river", () => {
  it("cover what lies before the camera and stay put for small moves", () => {
    const at = (x, d = 40) => sunFocus({ position: { x, y: 2, z: 0 }, target: { x: x + d, y: 1, z: 0 } });
    expect(at(0)).toEqual([24, 0]); expect(at(1)).toEqual([24, 0]); expect(at(0, 4)).toEqual([8, 0]); expect(sunFocus(null)).toBeNull();
  });
  it("only change for scenes with a river mesh", () => { expect(RenderEngine.prototype._sunMap.toString()).toContain("this.rivers.length ? sunFocus(camera) : null"); });
});
