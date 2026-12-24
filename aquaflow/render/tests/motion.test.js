import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { ModelLayer } from "@af/components/preview/modelLibrary.js";
import { SceneGraph } from "@af/components/preview/editor/sceneGraph.js";
import { importSiteModels } from "@af/components/preview/editor/fixtureBridge.js";
import { sampleObjectTrack } from "@af/components/preview/animation/objectTrack.js";
import { poseModels, useObjectTracks } from "../src/motion.js";
import { GEO_VERT, SHADOW_VERT } from "../src/engine/siteShaders.js";

// Moving objects (the Studio's object tracks) in AquaFlow Render: every frame and still shows them at its show time, and
// what the engine draws from the models once is drawn again when they moved. A project without tracks does nothing.
const box = (id, x, z) => ({ id, name: id, type: "model", parentId: null, visible: true, locked: false,
  transform: { position: { x, y: 0, z }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 }, props: { primitive: { kind: "box", width: 1, depth: 1, height: 1 } } });
const TRACKS = { boat: { keys: [{ t: 0, position: { x: -4, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } }, { t: 8, position: { x: 4, y: 0, z: 0 } }] } };
async function project(tracks, models = [box("boat", -4, 0), box("crate", 30, 0)]) {
  const layer = new ModelLayer(THREE, new THREE.Scene()), graph = new SceneGraph();
  const count = useObjectTracks(layer, tracks);
  importSiteModels(graph, models); await layer.syncGraph(graph); layer.root.updateMatrixWorld(true);
  return { layer, graph, count };
}
const engine = (water = new THREE.Vector4(-7, -5, 14, 10)) => { const calls = []; return { calls, contact: water ? { box: water } : null, modelsMoved: (o) => calls.push(o) }; };
const at = (layer, id) => { const e = layer.instances.get(id).object; e.updateWorldMatrix(true, false); return [e.matrixWorld.elements[12], e.matrixWorld.elements[13], e.matrixWorld.elements[14]].map((v) => Math.round(v * 1000) / 1000); };

describe("moving objects in AquaFlow Render", () => {
  it("a project without tracks does nothing at any time", async () => {
    for (const none of [undefined, null, {}]) {
      const prj = await project(none), eng = engine();
      expect(prj.count).toBe(0); expect(prj.layer.tracks).toBeNull();
      for (const t of [0, 3, 9]) expect(poseModels(prj, eng, t)).toBe(false);
      expect(eng.calls).toEqual([]);
      expect(at(prj.layer, "boat")).toEqual([-4, 0, 0]); expect(at(prj.layer, "crate")).toEqual([30, 0, 0]);
    }
    expect(poseModels(null, engine(), 1)).toBe(false); expect(poseModels({}, engine(), 1)).toBe(false);
  });

  it("the models are placed at show time 0 when the project opens, whatever place was saved", async () => {
    const prj = await project(TRACKS, [box("boat", 2.5, 1), box("crate", 30, 0)]);
    expect(prj.count).toBe(1);
    expect(at(prj.layer, "boat")).toEqual([-4, 0, 0]);
  });

  it("every frame shows the objects at its own show time, in any order of times", async () => {
    const prj = await project(TRACKS), eng = engine();
    for (const t of [3, 8, 1.5, 0, 20, 3]) {
      poseModels(prj, eng, t);
      const want = sampleObjectTrack(TRACKS.boat, t).position;
      expect(at(prj.layer, "boat")).toEqual([want.x, want.y, want.z].map((v) => Math.round(v * 1000) / 1000));
      expect(at(prj.layer, "crate")).toEqual([30, 0, 0]);
    }
  });

  it("tells the engine only when something stands elsewhere", async () => {
    const prj = await project(TRACKS), eng = engine();
    expect(poseModels(prj, eng, 0)).toBe(false);          // already there since the project opened
    expect(poseModels(prj, eng, 2)).toBe(true);
    expect(poseModels(prj, eng, 2)).toBe(false);          // the same time again: a still drawn twice, the sub-frames of one frame
    expect(poseModels(prj, eng, 12)).toBe(true);
    expect(poseModels(prj, eng, 30)).toBe(false);         // past the last key: it stands still
    expect(eng.calls.length).toBe(2);
  });

  it("the waterline maps are drawn again only while a mover is at the water, and once more when it has left", async () => {
    // the boat crosses a pool; a second scene has the water far away
    const prj = await project(TRACKS), eng = engine();
    poseModels(prj, eng, 2); poseModels(prj, eng, 4);
    expect(eng.calls).toEqual([{ contact: true }, { contact: true }]);
    const far = await project(TRACKS), dry = engine(new THREE.Vector4(100, 100, 10, 10));
    poseModels(far, dry, 2); poseModels(far, dry, 4); poseModels(far, dry, 6);
    expect(dry.calls).toEqual([{ contact: true }, { contact: false }, { contact: false }]);   // once to be sure, then never
    const none = await project(TRACKS), noWater = engine(null);
    poseModels(none, noWater, 2); poseModels(none, noWater, 4);
    expect(noWater.calls).toEqual([{ contact: true }, { contact: false }]);
  });

  it("the site shaders move the vertices of a model with a skeleton, and are unchanged for every other mesh", () => {
    for (const src of [GEO_VERT, SHADOW_VERT]) {
      expect(src).toContain("#include <skinning_pars_vertex>");
      expect(src).toContain("#include <skinning_vertex>");
      const plain = src.split("#else")[1].split("#endif")[0];
      expect(plain).toContain("vec4 w=m*vec4(position,1.0);");
    }
    expect(GEO_VERT).toContain("#include <skinnormal_vertex>");
  });
});
