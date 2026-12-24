/**
 * ModelLayer plays object tracks and the clips of model files at the SHOW time: the same layer draws the models of
 * the classic 3D view, the Studio look, the film bake and AquaFlow Render, so this is their one implementation.
 */
import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { ModelLayer } from "../../modelLibrary";
import { SceneGraph } from "../../editor/sceneGraph";
import { importSiteModels } from "../../editor/fixtureBridge";
import { sampleObjectTrack } from "../objectTrack";
import { importMessage } from "../../../../project/modelImportText";

const r3 = (v) => Math.round(v * 1000) / 1000;
const node = (id, x, props) => ({ id, name: id, type: "model", parentId: null, visible: true, locked: false,
  transform: { position: { x, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 }, props });
const box = (id, x) => node(id, x, { primitive: { kind: "box", width: 1, depth: 1, height: 1 } });
const quat = (deg) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), deg * Math.PI / 180).toArray();

/** A model file as the loader hands it over: a post with a skeleton whose middle bone bends, and a second clip. */
function animatedTemplate() {
  const geo = new THREE.BoxGeometry(0.4, 2, 0.4, 1, 2, 1); geo.translate(0, 1, 0);
  const n = geo.attributes.position.count, idx = [], wts = [];
  for (let i = 0; i < n; i++) { const top = geo.attributes.position.getY(i) > 1.5; idx.push(top ? 1 : 0, 0, 0, 0); wts.push(1, 0, 0, 0); }
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(idx, 4)); geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(wts, 4));
  const b0 = new THREE.Bone(), b1 = new THREE.Bone(); b0.name = "Root"; b1.name = "Bend"; b1.position.y = 1; b0.add(b1);
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial()); mesh.name = "Post"; mesh.add(b0); mesh.bind(new THREE.Skeleton([b0, b1]));
  const wrapper = new THREE.Group(); wrapper.add(mesh); wrapper.skinned = true;
  wrapper.animations = [
    new THREE.AnimationClip("Sway", 2, [new THREE.QuaternionKeyframeTrack("Bend.quaternion", [0, 1, 2], [...quat(0), ...quat(90), ...quat(0)])]),
    new THREE.AnimationClip("Nod", 1, [new THREE.QuaternionKeyframeTrack("Bend.quaternion", [0, 1], [...quat(0), ...quat(-40)])]),
  ];
  return wrapper;
}
/** Degrees the Bend bone of an instance is turned about z. */
const bend = (layer, id) => { const b = layer.instances.get(id).object.getObjectByName("Bend"); return r3(2 * Math.atan2(b.quaternion.z, b.quaternion.w) * 180 / Math.PI); };

async function layerWith(models, tracks = null) {
  const layer = new ModelLayer(THREE, new THREE.Scene()), graph = new SceneGraph();
  layer.templates.set("post", Promise.resolve(animatedTemplate()));
  layer.setTracks(tracks);
  importSiteModels(graph, models); await layer.syncGraph(graph);
  return { layer, graph };
}

describe("ModelLayer: object tracks at show time", () => {
  const TRACKS = { a: { keys: [{ t: 0, position: { x: 0, y: 0, z: 0 } }, { t: 4, position: { x: 8, y: 0, z: 0 } }] } };
  it("no tracks: advance() with a show time changes nothing and reports nothing", async () => {
    const { layer } = await layerWith([box("a", 3), box("b", 6)]);
    let told = 0; layer.onPosed = () => { told++; };
    for (const t of [0, 1, 7]) layer.advance(0.016, t);
    expect(layer.instances.get("a").object.matrix.elements[12]).toBe(3);
    expect(layer.posedRevision).toBe(0); expect(told).toBe(0);
  });
  it("puts animated objects at the show time, tells its host which moved, and rests while the time stands", async () => {
    const { layer } = await layerWith([box("a", 3), box("b", 6)], TRACKS);
    const told = []; layer.onPosed = (ids) => told.push(ids.join());
    expect(layer.instances.get("a").object.matrix.elements[12]).toBe(0);          // placed at show time 0 at once
    layer.advance(0.016, 2);
    expect(r3(layer.instances.get("a").object.matrix.elements[12])).toBe(r3(sampleObjectTrack(TRACKS.a, 2).position.x));
    expect(layer.instances.get("b").object.matrix.elements[12]).toBe(6);
    layer.advance(0.016, 2); layer.advance(0.016, 2);
    expect(told).toEqual(["a"]);
    layer.advance(0.016, 4); expect(layer.instances.get("a").object.matrix.elements[12]).toBe(8);
    layer.advance(0.016, 9); expect(told.length).toBe(2);                         // past the last key: it stands, nothing is told
  });
  it("does not pull an object back while its host says it is being dragged", async () => {
    const { layer, graph } = await layerWith([box("a", 3)], TRACKS);
    layer.advance(0, 2);
    layer.suspend = () => true;
    graph.get("a").transform.position = { x: 5, y: 0, z: 1 };                     // the gizmo moves it
    layer.advance(0, 2.5);
    expect(graph.get("a").transform.position).toEqual({ x: 5, y: 0, z: 1 });
    layer.suspend = () => false;
    layer.advance(0, 2.5);
    expect(graph.get("a").transform.position.x).toBe(sampleObjectTrack(TRACKS.a, 2.5).position.x);
  });
});

describe("ModelLayer: the clips of a model file at show time", () => {
  it("a model with clips plays its first one in a loop; the bones are where the show time puts them", async () => {
    const { layer } = await layerWith([node("p", 0, { assetId: "post" })]);
    expect(layer.clipsOf("p")).toEqual([{ name: "Sway", duration: 2 }, { name: "Nod", duration: 1 }]);
    expect(layer.clipCount).toBe(1);
    for (const [t, deg] of [[0, 0], [0.5, 45], [1, 90], [1.5, 45], [2, 0], [2.5, 45], [7, 90], [0.5, 45]]) { layer.advance(0, t); expect(bend(layer, "p")).toBeCloseTo(deg, 1); }
  });
  it("speed, start, once and which clip (props.clip)", async () => {
    const { layer, graph } = await layerWith([node("p", 0, { assetId: "post", clip: { name: "Sway", speed: 2, offset: 1 } })]);
    layer.advance(0, 1.25); expect(bend(layer, "p")).toBeCloseTo(45, 1);          // 0.25 s after its start at double speed
    graph.setProps("p", { clip: { name: "Nod", loop: false } }); await layer.syncGraph(graph);
    layer.advance(0, 0.5); expect(bend(layer, "p")).toBeCloseTo(-20, 1);
    layer.advance(0, 30); expect(bend(layer, "p")).toBeCloseTo(-40, 1);           // played once: it stays on its last frame
    graph.setProps("p", { clip: { play: false } }); await layer.syncGraph(graph);
    layer.advance(0, 31);
    expect(bend(layer, "p")).toBe(0); expect(layer.clipCount).toBe(0);            // as it was modelled
    graph.setProps("p", { clip: undefined }); await layer.syncGraph(graph);
    layer.advance(0, 0.5); expect(bend(layer, "p")).toBeCloseTo(45, 1); expect(layer.clipCount).toBe(1);
  });
  it("copies of a figure with a skeleton move on their own bones", async () => {
    const { layer } = await layerWith([node("p", 0, { assetId: "post" }), node("q", 3, { assetId: "post", clip: { offset: 0.5 } })]);
    layer.advance(0, 1);
    expect(bend(layer, "p")).toBeCloseTo(90, 1); expect(bend(layer, "q")).toBeCloseTo(45, 1);
    const a = layer.instances.get("p").object.getObjectByProperty("isSkinnedMesh", true), b = layer.instances.get("q").object.getObjectByProperty("isSkinnedMesh", true);
    expect(a.skeleton).not.toBe(b.skeleton); expect(a.skeleton.bones[1]).toBe(layer.instances.get("p").object.getObjectByName("Bend"));
    let counts = []; layer.onClips = (n) => counts.push(n);
    const graph = layer.graph; graph.remove("q"); await layer.syncGraph(graph);
    expect(layer.clipCount).toBe(1); expect(counts.at(-1)).toBe(1);
  });
});

describe("the import message", () => {
  it("says when a model brings animations", () => {
    const base = { format: "glb", converted: false, materials: 2, textures: 0 };
    expect(importMessage({ name: "Flag", report: { ...base, animations: 2 } })).toMatch(/2 animations \(it plays with the show\)/);
    expect(importMessage({ name: "Flag", report: { ...base, animations: 1 } })).toMatch(/1 animation \(it plays with the show\)/);
    expect(importMessage({ name: "Flag", report: base })).not.toMatch(/animation/);
  });
});
