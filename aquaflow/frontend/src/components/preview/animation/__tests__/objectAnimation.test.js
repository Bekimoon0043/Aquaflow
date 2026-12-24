// @vitest-environment jsdom
/**
 * Animated objects in the 3D editor: the real SceneEditor, SceneGraph, ObjectAnimation and engineering
 * store, wired the way PreviewPanel_v5 wires them (the graph is published to the store, the store's
 * changes come back into the graph, the shared undo history), with a clock the test moves.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as THREE from "three";
import useEngineeringStore from "../../../../store/engineeringStore";
import { createDefaultEngineeringProject, normalizeEngineeringProject } from "../../../../engineering/engineeringProject";
import { sharedDraftingHistory } from "../../../../engineering/drafting/commands";
import { poolCenter } from "../../../../engineering/geometryContract";
import { SceneGraph, NODE_TYPES } from "../../editor/sceneGraph";
import { SceneEditor } from "../../editor/sceneEditor";
import { createPlanFrame, createStoreSceneHistory } from "../../editor/engineeringDraftingBridge";
import { importEngineeringFixtures, importSiteModels, graphToEngineeringFixtures, graphToSiteModels, reconcileEngineeringGraph } from "../../editor/fixtureBridge";
import { ObjectAnimation } from "../objectAnimation";
import { applyObjectTracks, withDescendants } from "../objectAnimator";
import { sampleObjectTrack } from "../objectTrack";
import { activeAnimation, commitObjectTracks, readObjectTracks } from "../objectTrackStore";
import { moveKey } from "../objectLaneModel";

const tick = () => new Promise((r) => setTimeout(r, 0));
const model = (id, x, z, props = { primitive: { kind: "box", width: 2, depth: 2, height: 2 } }) => ({ id, name: id, type: "model", parentId: null, visible: true, locked: false,
  transform: { position: { x, y: 0, z }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 }, props });

/** A stand-in for ModelLayer: the tracks it was given, posed at the clock like the real one. */
class FakeLayer {
  constructor(graph, clock) { this.graph = graph; this.clock = clock; this.tracks = {}; this.onPosed = null; this.suspend = null; this.last = null; this.dirty = true; }
  setTracks(tracks) { this.tracks = tracks || {}; this.dirty = true; }
  invalidatePose() { this.dirty = true; }
  frame() {
    const t = this.clock();
    if (t === this.last && !this.dirty) return;
    if (this.suspend?.()) { this.dirty = true; return; }
    this.last = t; this.dirty = false;
    const changed = applyObjectTracks(this.graph, this.tracks, t);
    if (changed.length) this.onPosed?.(changed);
  }
}

function makeStudio(project = {}) {
  sharedDraftingHistory.clear("load");
  useEngineeringStore.getState().loadProject({ ...createDefaultEngineeringProject(), site_models: [model("box", 0, 0), model("crate", 20, 0)], ...project });
  const store = useEngineeringStore, graph = new SceneGraph();
  const centre = () => { const s = store.getState(); return poolCenter(s.geometry, s.params, s.poolType); };
  importEngineeringFixtures(graph, store.getState().fixtures, { center: centre() });
  importSiteModels(graph, store.getState().siteModels);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  camera.position.set(0, 30, 40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  let publish = () => {};
  const history = createStoreSceneHistory(store, { flush: () => publish() });
  const editor = new SceneEditor({ THREE, scene, camera, renderer: null, canvas: document.createElement("canvas"), graph, history });
  editor.setPlanFrame(createPlanFrame(store));
  editor.setEnabled(true);
  const time = { t: 0 };
  const layer = new FakeLayer(graph, () => time.t);
  const animation = new ObjectAnimation({ editor, store, layer: () => layer, clock: () => time.t, seek: (t) => { time.t = t; }, playing: () => false });
  let publishing = false, dirty = false;
  publish = () => {
    if (!dirty) return;
    dirty = false;
    const s = store.getState();
    const before = { fixtures: s.fixtures || [], siteModels: s.siteModels || [], ...animation.publishBefore() };
    const after = { fixtures: graphToEngineeringFixtures(graph, s.fixtures, { center: centre() }), siteModels: graphToSiteModels(graph), ...animation.publishAfter() };
    publishing = true;
    try { s.updateEngineering(after); } finally { publishing = false; }
    history.recordPublish(before, after);
  };
  const offModels = graph.subscribe((reason) => {
    if (["add", "remove", "transform", "visibility", "reparent", "group", "ungroup", "props", "rename", "lock", "history"].includes(reason)) dirty = true;
  });
  const offStore = store.subscribe((next, prev) => {
    if (publishing) return;
    if (next.fixtures === prev.fixtures && next.siteModels === prev.siteModels && next.geometry === prev.geometry && next.params === prev.params
      && next.poolType === prev.poolType && next.loadRevision === prev.loadRevision) return;
    dirty = false;
    reconcileEngineeringGraph(graph, { fixtures: next.fixtures, siteModels: next.siteModels, center: poolCenter(next.geometry, next.params, next.poolType) });
  });
  const settle = async () => { publish(); await tick(); publish(); layer.frame(); };
  const at = (t) => { time.t = t; layer.frame(); };
  const pos = (id) => { const p = graph.get(id).transform.position; return [p.x, p.y, p.z].map((v) => Math.round(v * 1000) / 1000); };
  const world = (id) => { const p = graph.worldPosition(id); return [p.x, p.y, p.z].map((v) => Math.round(v * 1000) / 1000); };
  return { store, graph, editor, animation, layer, history, time, settle, at, pos, world, publish,
    tracks: () => store.getState().objectTracks,
    select: (...ids) => graph.select(ids),
    /** Key the box at 0 s where it stands and at 5 s at x = 10. */
    async travel(id = "box") {
      graph.select([id]);
      at(0); animation.addKey();
      at(5); editor.setNodeTransform(id, { position: { x: graph.get(id).transform.position.x + 10, y: 0, z: graph.get(id).transform.position.z } });
      await settle();
      animation.addKey();
      await settle();
    },
    dispose() { offModels(); offStore(); animation.dispose(); editor.dispose(); history.dispose(); } };
}

describe("keying an object in the 3D editor", () => {
  let st;
  beforeEach(() => { st = makeStudio(); });
  afterEach(() => st.dispose());

  it("K stores place and turn at the playhead; a second key at another time makes it travel", async () => {
    st.select("box");
    expect(st.editor.command("anim:key")).toBe(true);
    expect(st.tracks().box.keys.length).toBe(1);
    expect(st.tracks().box.keys[0]).toMatchObject({ t: 0, position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } });
    expect(st.tracks().box.keys[0].scale).toBeUndefined();          // size is keyed only when asked
    st.at(5);
    st.editor.setNodeTransform("box", { position: { x: 10, y: 0, z: 0 } });
    await st.settle();
    // One key so far and auto key on: the move at 5 s was keyed by itself.
    expect(st.tracks().box.keys.map((k) => k.t)).toEqual([0, 5]);
    st.at(2.5);
    expect(st.pos("box")[0]).toBeGreaterThan(3); expect(st.pos("box")[0]).toBeLessThan(7);
    st.at(0); expect(st.pos("box")).toEqual([0, 0, 0]);
    st.at(5); expect(st.pos("box")).toEqual([10, 0, 0]);
    st.at(60); expect(st.pos("box")).toEqual([10, 0, 0]);           // holds after the last key
    expect(st.tracks().crate).toBeUndefined();
  });

  it("the saved place of an animated object is not the pose of the moment", async () => {
    await st.travel();
    st.at(2.5);
    // Posing is no edit: nothing was published, the project's record still holds the last edited place.
    const saved = st.store.getState().siteModels.find((m) => m.id === "box");
    expect(saved.transform.position.x).toBe(10);
  });

  it("without auto key a move lasts until the time changes; K keeps it", async () => {
    await st.travel();
    st.animation.setAutoKey(false);
    st.at(2);
    st.editor.setNodeTransform("box", { position: { x: 4, y: 0, z: 9 } });
    await st.settle();
    expect(st.tracks().box.keys.length).toBe(2);
    expect(st.animation.offTrack("box")).toBe(true);
    expect(st.pos("box")).toEqual([4, 0, 9]);                       // stays while the time stands
    st.at(2.1);
    expect(st.pos("box")[2]).toBe(0);                               // back on its path
    st.at(2);
    st.editor.setNodeTransform("box", { position: { x: 4, y: 0, z: 9 } });
    st.animation.addKey();
    await st.settle();
    expect(st.tracks().box.keys.map((k) => k.t)).toEqual([0, 2, 5]);
    st.at(3); st.at(2);
    expect(st.pos("box")).toEqual([4, 0, 9]);
    st.animation.setAutoKey(true);
  });

  it("auto key writes the key in the same undo step as the move", async () => {
    await st.travel();
    st.at(2);
    st.editor.setNodeTransform("box", { position: { x: 4, y: 0, z: 9 } });
    await st.settle();
    expect(st.tracks().box.keys.map((k) => k.t)).toEqual([0, 2, 5]);
    st.editor.undo(); await st.settle();
    expect(st.tracks().box.keys.map((k) => k.t)).toEqual([0, 5]);
    st.at(2.01); st.at(2);
    expect(st.pos("box")[2]).toBe(0);
    st.editor.redo(); await st.settle();
    expect(st.tracks().box.keys.map((k) => k.t)).toEqual([0, 2, 5]);
  });

  it("undo and redo take keys back and forth through the shared history", async () => {
    await st.travel();
    expect(st.tracks().box.keys.length).toBe(2);
    st.editor.undo(); await st.settle();
    st.editor.undo(); await st.settle();
    st.editor.undo(); await st.settle();
    expect(st.tracks().box).toBeUndefined();
    st.editor.redo(); await st.settle();
    st.editor.redo(); await st.settle();
    st.editor.redo(); await st.settle();
    expect(st.tracks().box.keys.map((k) => k.t)).toEqual([0, 5]);
    st.at(1); st.at(5);
    expect(st.pos("box")).toEqual([10, 0, 0]);
  });

  it("a key moved in the timeline goes through the open editor and is one undo step", async () => {
    await st.travel();
    expect(activeAnimation()).toBe(st.animation);
    const id = st.tracks().box.keys[1].id;
    commitObjectTracks(moveKey(readObjectTracks(), "box", id, 8), "Move key");
    expect(st.tracks().box.keys.map((k) => k.t)).toEqual([0, 8]);
    st.at(5); expect(st.pos("box")[0]).toBeLessThan(10);
    st.editor.undo(); await st.settle();
    expect(st.tracks().box.keys.map((k) => k.t)).toEqual([0, 5]);
  });

  it("the size is keyed when asked, and then with every key", async () => {
    await st.travel();
    st.at(5);
    expect(st.animation.setKeyChannel("box", "scale", true)).toBe(true);
    expect(st.tracks().box.keys[1].scale).toBe(1);
    st.at(0);
    st.editor.setNodeTransform("box", { scale: 3 });
    await st.settle();
    expect(st.tracks().box.keys[0].scale).toBe(3);
    st.at(2.5);
    expect(st.graph.get("box").transform.scale).toBeGreaterThan(1);
    expect(st.graph.get("box").transform.scale).toBeLessThan(3);
    expect(st.animation.setKeyChannel("box", "scale", false)).toBe(false);      // no key at 2.5 s
  });

  it("nozzles and lights cannot be animated; groups of models can", () => {
    const nozzle = st.graph.add({ type: NODE_TYPES.NOZZLE, name: "jet", transform: { position: { x: 1, y: 0, z: 1 } } });
    expect(st.animation.canAnimate(nozzle.id).ok).toBe(false);
    expect(st.animation.canAnimate(nozzle.id).why).toMatch(/stay where the plan puts them/);
    st.select(nozzle.id);
    expect(st.animation.addKey()).toEqual([]);
    expect(st.tracks()[nozzle.id]).toBeUndefined();
    const group = st.graph.group(["box", "crate"]);
    expect(st.animation.canAnimate(group.id).ok).toBe(true);
    const mixed = st.graph.group([group.id, nozzle.id]);
    expect(st.animation.canAnimate(mixed.id).ok).toBe(false);
  });

  it("Remove movement leaves the object where it stands", async () => {
    await st.travel();
    st.at(2.5);
    const here = st.pos("box");
    st.animation.clear(["box"]);
    await st.settle();
    expect(st.tracks().box).toBeUndefined();
    st.at(4);
    expect(st.pos("box")).toEqual(here);
  });
});

describe("copies and deletion of an animated object", () => {
  let st;
  beforeEach(() => { st = makeStudio(); });
  afterEach(() => st.dispose());

  it("Duplicate copies the track, set aside like the copy, with keys of its own", async () => {
    await st.travel();
    st.select("box");
    const [copy] = st.editor.duplicateSelection();
    await st.settle();
    const a = st.tracks().box, b = st.tracks()[copy.id];
    expect(b.keys.map((k) => k.t)).toEqual([0, 5]);
    const dx = b.keys[0].position.x - a.keys[0].position.x, dz = b.keys[0].position.z - a.keys[0].position.z;
    expect(dx).toBeGreaterThan(0); expect(dz).toBeGreaterThan(0);
    expect(b.keys[1].position.x - a.keys[1].position.x).toBeCloseTo(dx);
    expect(new Set([...a.keys, ...b.keys].map((k) => k.id)).size).toBe(4);
    st.at(2.5);
    expect(st.pos(copy.id)[0] - st.pos("box")[0]).toBeCloseTo(dx);
    // One undo step: the copy and its track go together.
    st.editor.undo(); await st.settle();
    expect(st.graph.get(copy.id)).toBeFalsy();
    expect(st.tracks()[copy.id]).toBeUndefined();
    expect(st.tracks().box.keys.length).toBe(2);
  });

  it("Delete takes the track along and undo brings both back", async () => {
    await st.travel();
    st.select("box");
    st.editor.deleteSelection();
    await st.settle();
    expect(st.graph.get("box")).toBeFalsy();
    expect(st.tracks().box).toBeUndefined();
    expect(st.store.getState().getProjectPayload().object_tracks).toBeUndefined();
    st.editor.undo(); await st.settle();
    expect(st.graph.get("box")).toBeTruthy();
    expect(st.tracks().box.keys.map((k) => k.t)).toEqual([0, 5]);
  });

  it("an object without a track is copied and deleted exactly as before", async () => {
    st.select("crate");
    const [copy] = st.editor.duplicateSelection();
    await st.settle();
    expect(st.tracks()).toEqual({});
    st.select(copy.id);
    st.editor.deleteSelection();
    await st.settle();
    expect(st.tracks()).toEqual({});
    expect(st.store.getState().getProjectPayload().object_tracks).toBeUndefined();
  });
});

describe("animated groups", () => {
  let st;
  beforeEach(() => { st = makeStudio(); });
  afterEach(() => st.dispose());

  it("the children travel with their group", async () => {
    st.select("box", "crate");
    const group = st.editor.groupSelection();
    await st.settle();
    const gid = group?.id || st.graph.selected()[0];
    const before = { box: st.world("box"), crate: st.world("crate") };
    st.select(gid);
    st.at(0); st.animation.addKey();
    st.at(4);
    const p = st.graph.get(gid).transform.position;
    st.editor.setNodeTransform(gid, { position: { x: p.x, y: p.y + 6, z: p.z } });
    await st.settle();
    expect(st.tracks()[gid].keys.map((k) => k.t)).toEqual([0, 4]);
    st.at(4);
    expect(st.world("box")[1]).toBeCloseTo(before.box[1] + 6);
    expect(st.world("crate")[1]).toBeCloseTo(before.crate[1] + 6);
    st.at(0);
    expect(st.world("box")).toEqual(before.box);
    expect([...withDescendants(st.graph, [gid])].sort()).toEqual(["box", "crate", gid].sort());
  });

  it("an animated group is saved with its frame and comes back with its track", async () => {
    st.select("box", "crate");
    const group = st.editor.groupSelection();
    await st.settle();
    const gid = group?.id || st.graph.selected()[0];
    st.select(gid);
    st.at(0); st.animation.addKey();
    st.at(4);
    const p = st.graph.get(gid).transform.position;
    st.editor.setNodeTransform(gid, { position: { x: p.x + 5, y: p.y, z: p.z }, rotation: { x: 0, y: 90, z: 0 } });
    await st.settle();
    const payload = JSON.parse(JSON.stringify(st.store.getState().getProjectPayload()));
    expect(payload.object_tracks[gid].keys.length).toBe(2);
    expect(payload.site_models.every((m) => m.group)).toBe(true);
    st.at(4);
    const world4 = { box: st.world("box"), crate: st.world("crate") };
    st.dispose();
    // Reopen.
    st = makeStudio(payload);
    expect(st.graph.get(gid)?.type).toBe(NODE_TYPES.GROUP);
    expect(st.graph.get("box").parentId).toBe(gid);
    expect(st.tracks()[gid].keys.length).toBe(2);
    st.at(4);
    expect(st.world("box")).toEqual(world4.box);
    expect(st.world("crate")).toEqual(world4.crate);
  });

  it("an animated object put into a group keeps its path where it is in the world", async () => {
    await st.travel();
    st.at(5);
    const there = st.world("box");
    st.select("box", "crate");
    st.editor.groupSelection();
    await st.settle();
    st.at(4.99); st.at(5);
    expect(st.world("box")).toEqual(there);
    st.at(0);
    expect(st.world("box")).toEqual([0, 0, 0]);
  });
});

describe("tracks in the project file", () => {
  afterEach(() => { sharedDraftingHistory.clear("load"); });

  it("are saved with the project and come back the same", async () => {
    const st = makeStudio();
    await st.travel();
    st.animation.setTrackOptions("box", { alongPath: true, turnDeg: 90 });
    const payload = JSON.parse(JSON.stringify(st.store.getState().getProjectPayload()));
    st.dispose();
    expect(payload.object_tracks.box).toMatchObject({ alongPath: true, turnDeg: 90 });
    expect(payload.object_tracks.box.keys.map((k) => k.t)).toEqual([0, 5]);
    useEngineeringStore.getState().loadProject(payload);
    expect(useEngineeringStore.getState().objectTracks).toEqual(payload.object_tracks);
    expect(JSON.parse(JSON.stringify(useEngineeringStore.getState().getProjectPayload())).object_tracks).toEqual(payload.object_tracks);
    const s = sampleObjectTrack(useEngineeringStore.getState().objectTracks.box, 2.5);
    expect(s.heading).toBeCloseTo(180);                // travelling along +x (90°) plus the 90° turn
  });

  it("a project without tracks loads and saves exactly as before", () => {
    const legacy = { ...createDefaultEngineeringProject(), site_models: [model("box", 0, 0)] };
    expect("object_tracks" in normalizeEngineeringProject(legacy)).toBe(false);
    expect("object_tracks" in normalizeEngineeringProject({ ...legacy, object_tracks: {} })).toBe(false);
    expect("object_tracks" in normalizeEngineeringProject({ ...legacy, object_tracks: { box: { keys: [] } } })).toBe(false);
    useEngineeringStore.getState().loadProject(legacy);
    expect(useEngineeringStore.getState().objectTracks).toEqual({});
    const payload = useEngineeringStore.getState().getProjectPayload();
    expect("object_tracks" in payload).toBe(false);
    expect(payload.site_models[0].group).toBeUndefined();
    // Opening a project after an animated one leaves no tracks behind.
    useEngineeringStore.getState().loadProject({ ...legacy, object_tracks: { box: { keys: [{ t: 1, position: { x: 1, y: 0, z: 0 } }] } } });
    expect(Object.keys(useEngineeringStore.getState().objectTracks)).toEqual(["box"]);
    useEngineeringStore.getState().loadProject(legacy);
    expect(useEngineeringStore.getState().objectTracks).toEqual({});
  });

  it("broken tracks in a file are dropped, not loaded", () => {
    const n = normalizeEngineeringProject({ ...createDefaultEngineeringProject(), object_tracks: { a: "nonsense", b: { keys: [{ t: "x" }, { t: 2, position: { x: 1, y: 2, z: 3 } }] } } });
    expect(Object.keys(n.object_tracks || {})).toEqual(["b"]);
    expect(n.object_tracks.b.keys.length).toBe(1);
  });
});
