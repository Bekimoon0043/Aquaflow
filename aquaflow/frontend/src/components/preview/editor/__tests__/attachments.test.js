// @vitest-environment jsdom
/**
 * Lights and LED screens on a site model go where it goes: the real SceneEditor, SceneGraph, LightTool,
 * ScreenTool and engineering store, wired the way PreviewPanel_v5 wires them (publish of the graph to
 * the store, the store's changes back into the graph, the shared undo history).
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as THREE from "three";
import useEngineeringStore from "../../../../store/engineeringStore";
import { createDefaultEngineeringProject } from "../../../../engineering/engineeringProject";
import { sharedDraftingHistory } from "../../../../engineering/drafting/commands";
import { poolCenter } from "../../../../engineering/geometryContract";
import { screensOf, screenFrame, screenGeometry } from "../../../../engineering/mediaSurfaces";
import { aimVector } from "../../../../engineering/lightDesign";
import { SceneGraph, NODE_TYPES } from "../sceneGraph";
import { SceneEditor } from "../sceneEditor";
import { createPlanFrame, createStoreSceneHistory } from "../engineeringDraftingBridge";
import { importEngineeringFixtures, importSiteModels, graphToEngineeringFixtures, graphToSiteModels, reconcileEngineeringGraph } from "../fixtureBridge";
import { Attachments, copyPairs } from "../attachments";
import { LightTool } from "../lightTool";
import { ScreenTool } from "../screenTool";

const tick = () => new Promise((r) => setTimeout(r, 0));
const BUILDING = { id: "tower", name: "Office tower", type: "model", parentId: null, visible: true, locked: false,
  transform: { position: { x: 10, y: 0, z: 5 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 }, props: { assetId: "building-test" } };
/** A click on the tower's wall that faces +z (the wall is the plane z = 9 in the world while the tower stands at its first place). */
const wallClick = (x, y) => ({ x, y, z: 9, normal: { x: 0, y: 0, z: 1 }, view: { x: 0, y: 0, z: 1 }, nodeId: "tower", onSurface: true });

/** The Studio's 3D view without a renderer: the editor, the tools and the store, wired as PreviewPanel_v5 does. */
function makeStudio(project = {}) {
  sharedDraftingHistory.clear("load");
  useEngineeringStore.getState().loadProject({ ...createDefaultEngineeringProject(), site_models: [BUILDING], ...project });
  const store = useEngineeringStore, graph = new SceneGraph();
  const centre = () => { const s = store.getState(); return poolCenter(s.geometry, s.params, s.poolType); };
  importEngineeringFixtures(graph, store.getState().fixtures, { center: centre() });
  importSiteModels(graph, store.getState().siteModels);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  camera.position.set(0, 30, 40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const view = { live: null, publishes: 0 };
  let publish = () => {};
  const history = createStoreSceneHistory(store, { flush: () => publish() });
  const editor = new SceneEditor({ THREE, scene, camera, renderer: null, canvas: document.createElement("canvas"), graph, history });
  editor.setPlanFrame(createPlanFrame(store));
  const attachments = new Attachments({ graph, store, onLiveScreens: (list) => { view.live = list; } });
  editor.attachments = attachments;
  let publishing = false, dirty = false;
  publish = () => {
    if (!dirty) return;
    dirty = false; view.publishes++;
    const s = store.getState(), screens = attachments.takeScreens(), quiet = attachments.takeSilent();
    const before = { fixtures: s.fixtures || [], siteModels: s.siteModels || [], ...(screens ? { mediaSurfaces: screens.before } : {}) };
    const after = { fixtures: graphToEngineeringFixtures(graph, s.fixtures, { center: centre() }), siteModels: graphToSiteModels(graph), ...(screens ? { mediaSurfaces: screens.after } : {}) };
    publishing = true;
    try { s.updateEngineering(after); } finally { publishing = false; }
    if (!quiet) history.recordPublish(before, after);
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
  attachments.sync("start");
  const lights = new LightTool({ editor }), screens = new ScreenTool({ store, editor });
  const settle = async () => { publish(); await tick(); publish(); };
  return {
    store, graph, editor, attachments, history, lights, screens, view, settle, publish,
    fixture: (id) => store.getState().fixtures.find((f) => f.id === id),
    screen: (id) => screensOf(store.getState().mediaSurfaces).find((s) => s.id === id),
    lightWorld: (id) => graph.worldPosition(id),
    dispose() { offModels(); offStore(); attachments.dispose(); editor.dispose(); history.dispose(); },
  };
}

/** A flood on the wall aimed out of it, and a flat screen on the same wall. */
function dressTower(st) {
  st.lights.setPlacing({ aimMode: "kind" });
  st.lights.start("flood");
  st.editor.surfacePick.onPoint(wallClick(12, 6));
  st.lights.cancel();
  const light = st.lights.lights()[0];
  st.screens.start("flat");
  st.editor.surfacePick.onPoint(wallClick(11, 2));
  st.editor.surfacePick.onPoint(wallClick(15, 5));
  const screen = st.screens.screens()[0];
  return { lightId: light.id, screenId: screen.id };
}

describe("lights and screens on a site model", () => {
  let st;
  beforeEach(() => { st = makeStudio(); });
  afterEach(() => st.dispose());

  it("a light and a screen clicked onto a building remember it; one clicked on the ground does not", async () => {
    const { lightId, screenId } = dressTower(st);
    await st.settle();
    const f = st.fixture(lightId), s = st.screen(screenId);
    expect(f.engineering.attachedTo).toMatchObject({ nodeId: "tower" });
    expect(f.engineering.attachedTo.at).toHaveLength(12);
    expect(f.engineering.attachedTo.local.position.x).toBeCloseTo(2, 6);                  // 12 in the world, 2 on the tower
    expect(s.attachedTo).toMatchObject({ nodeId: "tower" });
    expect(s.attachedTo.local.anchor.z).toBeCloseTo(4, 6);                                // the wall, in the tower's frame
    expect(st.lights.attachedTo(lightId)).toEqual({ id: "tower", name: "Office tower" });
    expect(st.screens.attachedTo(screenId)).toEqual({ id: "tower", name: "Office tower" });
    // on the ground: free
    st.lights.start("uplight");
    st.editor.surfacePick.onPoint({ x: 0, y: 0, z: 0, normal: { x: 0, y: 1, z: 0 }, nodeId: null });
    st.lights.cancel();
    const free = st.lights.lights().find((l) => l.kind === "uplight");
    expect(st.graph.get(free.id).props.engineering.attachedTo).toBeUndefined();
    expect(st.lights.attachedTo(free.id)).toBeNull();
  });

  it("moving, turning and scaling the building carries its light and its screen, live and into the store", async () => {
    const { lightId, screenId } = dressTower(st);
    await st.settle();
    const light0 = st.lightWorld(lightId), s0 = st.screen(screenId), aim0 = st.fixture(lightId).engineering;
    expect(aim0.aimAzimuthDeg).toBe(90);

    // moved with the number fields
    st.editor.setNodeTransform("tower", { position: { x: 30, y: 0, z: -2 } });
    expect(st.lightWorld(lightId).x).toBeCloseTo(light0.x + 20, 6);                       // in the graph at once (drawn while dragging)
    expect(st.lightWorld(lightId).z).toBeCloseTo(light0.z - 7, 6);
    expect(screensOf(st.view.live).find((s) => s.id === screenId).origin.x).toBeCloseTo(s0.origin.x + 20, 5);   // shown at once
    expect(st.screen(screenId).origin.x).toBe(s0.origin.x);                               // the store waits for the publish
    await st.settle();
    const s1 = st.screen(screenId);
    expect(s1.origin.x).toBeCloseTo(s0.origin.x + 20, 6); expect(s1.origin.y).toBe(s0.origin.y); expect(s1.origin.z).toBeCloseTo(s0.origin.z - 7, 6);
    expect(s1.facingDeg).toBe(s0.facingDeg); expect(s1.widthM).toBe(s0.widthM);
    const f1 = st.fixture(lightId), c = poolCenter(st.store.getState().geometry, st.store.getState().params, st.store.getState().poolType);
    expect(f1.x - c.cx).toBeCloseTo(light0.x + 20, 6); expect(f1.y - c.cy).toBeCloseTo(light0.z - 7, 6);   // the saved world place is the true one

    // turned a quarter about the vertical: the wall now faces +x (three.js turns +y from z toward x)
    st.editor.setNodeTransform("tower", { rotation: { x: 0, y: 90, z: 0 } });
    await st.settle();
    const f2 = st.fixture(lightId), s2 = st.screen(screenId);
    expect(f2.engineering.aimAzimuthDeg).toBeCloseTo(0, 3);                               // aimed out of the wall, as before
    expect(f2.engineering.aimDeg).toBeCloseTo(aim0.aimDeg, 3);
    expect(s2.facingDeg).toBeCloseTo(0, 3);
    const N = screenFrame(s2).N, wallX = 30 + 4;                                          // the wall was 4 m from the tower's origin along z
    expect(N.x).toBeCloseTo(1, 5);
    expect(s2.origin.x).toBeCloseTo(wallX + s2.mountOffsetM + s2.depthM, 5);
    expect(st.lightWorld(lightId).x).toBeGreaterThan(wallX);
    expect(st.fixture(lightId).engineering.mountHeightM).toBeCloseTo(6, 6);

    // scaled to twice the size: places follow; the light keeps its lumens, the screen grows with its wall
    const lumens = f2.engineering.lumens;
    st.editor.setNodeTransform("tower", { scale: 2 });
    await st.settle();
    const f3 = st.fixture(lightId), s3 = st.screen(screenId);
    expect(f3.engineering.lumens).toBe(lumens);
    expect(f3.z).toBeCloseTo(12, 5);                                                      // height 6 → 12
    expect(s3.widthM).toBeCloseTo(s0.widthM * 2, 6); expect(s3.heightM).toBeCloseTo(s0.heightM * 2, 6);
    expect(s3.origin.x).toBeCloseTo(30 + 8 + s3.mountOffsetM + s3.depthM, 5);             // still its real gap off the wall
    // an uneven scale: the screen keeps its metres
    st.editor.setNodeTransform("tower", { scale: { x: 2, y: 3, z: 2 } });
    await st.settle();
    expect(st.screen(screenId).widthM).toBeCloseTo(s3.widthM, 9);
    expect(st.screen(screenId).origin.y).toBeCloseTo(s3.origin.y * 1.5, 5);
  });

  it("one undo takes the building, its light and its screen back; redo carries them again", async () => {
    const { lightId, screenId } = dressTower(st);
    await st.settle();
    const light0 = { ...st.lightWorld(lightId) }, s0 = st.screen(screenId), steps = st.history.state().undoCount;
    st.editor.setNodeTransform("tower", { position: { x: 30, y: 0, z: -2 }, rotation: { x: 0, y: 45, z: 0 } });
    await st.settle();
    expect(st.history.state().undoCount).toBe(steps + 1);                                 // one step for all three
    const moved = st.screen(screenId);
    st.editor.undo(); await st.settle();
    expect(st.graph.get("tower").transform.position).toMatchObject({ x: 10, z: 5 });
    expect(st.lightWorld(lightId).x).toBeCloseTo(light0.x, 6); expect(st.lightWorld(lightId).z).toBeCloseTo(light0.z, 6);
    expect(st.screen(screenId).origin).toEqual(s0.origin); expect(st.screen(screenId).facingDeg).toBe(s0.facingDeg);
    expect(st.history.state().undoCount).toBe(steps);                                     // putting things back made no new step
    st.editor.redo(); await st.settle();
    expect(st.screen(screenId).origin).toEqual(moved.origin); expect(st.screen(screenId).facingDeg).toBeCloseTo(moved.facingDeg, 6);
    expect(st.graph.get("tower").transform.rotation.y).toBe(45);
  });

  it("deleting the building deletes its light and screen in the same step; undo brings all three back", async () => {
    const { lightId, screenId } = dressTower(st);
    st.lights.start("uplight");
    st.editor.surfacePick.onPoint({ x: 0, y: 0, z: 0, normal: { x: 0, y: 1, z: 0 }, nodeId: null });   // a free light stays
    st.lights.cancel();
    await st.settle();
    const steps = st.history.state().undoCount, before = { f: st.fixture(lightId), s: st.screen(screenId) };
    st.graph.select(["tower"]);
    expect(st.editor.deleteSelection()).toBe(1);
    await st.settle();
    expect(st.graph.get("tower")).toBeNull(); expect(st.graph.get(lightId)).toBeNull();
    expect(st.store.getState().siteModels).toHaveLength(0);
    expect(st.fixture(lightId)).toBeUndefined(); expect(st.screen(screenId)).toBeUndefined();
    expect(st.store.getState().fixtures).toHaveLength(1);                                 // the free uplight
    expect(st.history.state().undoCount).toBe(steps + 1);
    st.editor.undo(); await st.settle();
    expect(st.graph.get("tower")?.type).toBe(NODE_TYPES.MODEL);
    expect(st.fixture(lightId)).toEqual(before.f); expect(st.screen(screenId)).toEqual(before.s);
    expect(st.lights.attachedTo(lightId)?.name).toBe("Office tower");
    st.editor.redo(); await st.settle();
    expect(st.fixture(lightId)).toBeUndefined(); expect(st.screen(screenId)).toBeUndefined();
  });

  it("duplicating the building duplicates its light and screen onto the copy", async () => {
    const { lightId, screenId } = dressTower(st);
    await st.settle();
    const steps = st.history.state().undoCount;
    st.graph.select(["tower"]);
    const [copy] = st.editor.duplicateSelection();
    await st.settle();
    expect(copy.id).not.toBe("tower");
    const lights = st.store.getState().fixtures, screens = screensOf(st.store.getState().mediaSurfaces);
    expect(lights).toHaveLength(2); expect(screens).toHaveLength(2);
    const l2 = lights.find((f) => f.id !== lightId), s2 = screens.find((s) => s.id !== screenId);
    expect(l2.engineering.attachedTo.nodeId).toBe(copy.id); expect(s2.attachedTo.nodeId).toBe(copy.id);
    expect(st.fixture(lightId).engineering.attachedTo.nodeId).toBe("tower");
    const off = { x: copy.transform.position.x - 10, z: copy.transform.position.z - 5 };
    expect(Math.hypot(off.x, off.z)).toBeGreaterThan(0.1);
    expect(st.lightWorld(l2.id).x - st.lightWorld(lightId).x).toBeCloseTo(off.x, 6);      // same place on the copy
    expect(s2.origin.x - st.screen(screenId).origin.x).toBeCloseTo(off.x, 5); expect(s2.origin.z - st.screen(screenId).origin.z).toBeCloseTo(off.z, 5);
    expect(s2.name).toMatch(/copy$/);
    expect(st.history.state().undoCount).toBe(steps + 1);
    // the copies go with the copy only
    st.editor.setNodeTransform(copy.id, { position: { x: 50, y: 0, z: 5 } });
    await st.settle();
    expect(st.screen(s2.id).origin.x).toBeCloseTo(s2.origin.x + 50 - (10 + off.x), 5);
    expect(st.screen(screenId).origin).toEqual(screens.find((s) => s.id === screenId).origin);
    st.editor.undo(); st.editor.undo(); await st.settle();
    expect(st.store.getState().fixtures).toHaveLength(1); expect(screensOf(st.store.getState().mediaSurfaces)).toHaveLength(1);
    expect(st.graph.get(copy.id)).toBeNull();
  });

  it("a building and a light on it selected and dragged together move once, not twice", async () => {
    const { lightId, screenId } = dressTower(st);
    await st.settle();
    const light0 = { ...st.lightWorld(lightId) }, s0 = st.screen(screenId);
    st.graph.select(["tower", lightId]);
    const c = st.graph.selectionCenter();
    st.editor._dragStart = [];
    st.editor._applyDrag({ type: "translate", position: { x: c.x + 5, y: c.y, z: c.z + 1 } });
    await st.settle();
    expect(st.lightWorld(lightId).x).toBeCloseTo(light0.x + 5, 6); expect(st.lightWorld(lightId).z).toBeCloseTo(light0.z + 1, 6);
    expect(st.screen(screenId).origin.x).toBeCloseTo(s0.origin.x + 5, 5);
    // and both copied together: the light's copy sits on the building's copy
    st.graph.select(["tower", lightId]);
    const copies = st.editor.duplicateSelection();
    await st.settle();
    const lightCopy = copies.find((n) => n.type === NODE_TYPES.LIGHT), towerCopy = copies.find((n) => n.type === NODE_TYPES.MODEL);
    expect(st.store.getState().fixtures).toHaveLength(2);                                 // not three
    expect(st.fixture(lightCopy.id).engineering.attachedTo.nodeId).toBe(towerCopy.id);
    expect(st.lightWorld(lightCopy.id).x - st.lightWorld(lightId).x).toBeCloseTo(towerCopy.transform.position.x - st.graph.get("tower").transform.position.x, 6);
  });

  it("a light moved or re-aimed by hand stays where it was put and goes with the building from there", async () => {
    const { lightId, screenId } = dressTower(st);
    await st.settle();
    st.lights.update(lightId, { height: 8, aimDeg: 120 });
    st.screens.update(screenId, { y: 4 });
    await st.settle();
    expect(st.lightWorld(lightId).y).toBe(8); expect(st.screen(screenId).origin.y).toBe(4);
    expect(st.fixture(lightId).engineering.attachedTo.local.position.y).toBeCloseTo(8, 6);
    expect(st.screen(screenId).attachedTo.local.anchor.y).toBeCloseTo(4, 6);
    st.editor.setNodeTransform("tower", { position: { x: 10, y: 3, z: 5 } });
    await st.settle();
    expect(st.lightWorld(lightId).y).toBeCloseTo(11, 6); expect(st.fixture(lightId).engineering.aimDeg).toBeCloseTo(120, 3);
    expect(st.screen(screenId).origin.y).toBeCloseTo(7, 6);
  });

  it("detach leaves it where it is; attach puts a free one on the model next to it", async () => {
    const { lightId, screenId } = dressTower(st);
    await st.settle();
    const lightAt = { ...st.lightWorld(lightId) }, screenAt = st.screen(screenId).origin;
    st.lights.detach(lightId); st.screens.detach(screenId);
    await st.settle();
    expect(st.fixture(lightId).engineering.attachedTo).toBeUndefined(); expect(st.screen(screenId).attachedTo).toBeUndefined();
    expect(st.lights.attachedTo(lightId)).toBeNull(); expect(st.screens.attachedTo(screenId)).toBeNull();
    st.editor.setNodeTransform("tower", { position: { x: 40, y: 0, z: 5 } });
    await st.settle();
    expect(st.lightWorld(lightId).x).toBeCloseTo(lightAt.x, 6); expect(st.screen(screenId).origin).toEqual(screenAt);   // free: they stay
    st.editor.setNodeTransform("tower", { position: { x: 10, y: 0, z: 5 } });
    await st.settle();

    // The view's models, for "attach to the nearest": a box where the tower stands (walls at z = 1 and z = 9).
    const box = new THREE.Mesh(new THREE.BoxGeometry(8, 20, 8), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    box.position.set(10, 10, 5); box.updateMatrixWorld(true);
    const root = new THREE.Group(); root.userData.nodeId = "tower"; root.add(box); root.updateMatrixWorld(true);
    st.editor.attachViewportSource({ flowSurfaces: () => [root] });
    expect(st.editor.nearestModel({ x: 12, y: 6, z: 9.15 })).toMatchObject({ nodeId: "tower" });
    expect(st.editor.nearestModel({ x: 100, y: 6, z: 100 })).toBeNull();

    expect(st.lights.attachNearest(lightId)).toEqual({ ok: true, name: "Office tower" });
    expect(st.screens.attachNearest(screenId)).toEqual({ ok: true, name: "Office tower" });
    await st.settle();
    st.editor.setNodeTransform("tower", { position: { x: 40, y: 0, z: 5 } });
    await st.settle();
    expect(st.lightWorld(lightId).x).toBeCloseTo(lightAt.x + 30, 6); expect(st.screen(screenId).origin.x).toBeCloseTo(screenAt.x + 30, 5);

    // nothing near: a plain message, nothing changes
    st.lights.start("uplight");
    st.editor.surfacePick.onPoint({ x: -80, y: 0, z: -80, normal: { x: 0, y: 1, z: 0 }, nodeId: null });
    st.lights.cancel();
    const far = st.lights.lights().find((l) => l.kind === "uplight");
    expect(st.lights.attachNearest(far.id)).toEqual({ ok: false, error: "No model within 6 m of this light." });
  });

  it("a project saved before this change opens with everything free and nothing moved", async () => {
    st.dispose();
    const old = {
      fixtures: [{ id: "light-1", type: "light_flood_light_rgbw_144w", label: "Floodlight 1", x: 18, y: 13.15, z: 6, groupId: "Lighting",
        engineering: { lightKind: "flood", lumens: 12000, placedOn: "object", mountHeightM: 6, aimDeg: 70, aimAzimuthDeg: 90 } }],
      media_surfaces: [{ id: "screen-old", type: "led_screen", shape: "flat", widthM: 4, heightM: 3, origin: { x: 13, y: 2, z: 9.31 }, facingDeg: 90 }],
    };
    st = makeStudio(old);
    await st.settle();
    const before = { f: st.fixture("light-1"), s: st.screen("screen-old") };
    expect(st.lights.attachedTo("light-1")).toBeNull(); expect(st.screens.attachedTo("screen-old")).toBeNull();
    st.editor.setNodeTransform("tower", { position: { x: 30, y: 0, z: 5 } });
    await st.settle();
    expect(st.fixture("light-1").x).toBe(before.f.x); expect(st.screen("screen-old").origin).toEqual(before.s.origin);
    expect(st.fixture("light-1").engineering.attachedTo).toBeUndefined();
  });

  it("save and open again keeps the attachment; a building moved by a Studio that does not know it is followed on opening", async () => {
    const { lightId, screenId } = dressTower(st);
    await st.settle();
    st.editor.setNodeTransform("tower", { position: { x: 30, y: 0, z: -2 }, rotation: { x: 0, y: 30, z: 0 } });
    await st.settle();
    const saved = JSON.parse(JSON.stringify(st.store.getState().getProjectPayload()));
    expect(saved.fixtures[0].engineering.attachedTo.nodeId).toBe("tower");
    expect(saved.media_surfaces[0].attachedTo.nodeId).toBe("tower");
    const light = { ...st.lightWorld(lightId) }, screen = st.screen(screenId);
    st.dispose();

    st = makeStudio(saved);
    await st.settle();
    expect(st.view.publishes).toBe(0);                                                     // nothing had to be corrected
    expect(st.lightWorld(lightId).x).toBeCloseTo(light.x, 9); expect(st.screen(screenId).origin).toEqual(screen.origin);
    expect(st.lights.attachedTo(lightId)?.name).toBe("Office tower");
    st.editor.setNodeTransform("tower", { position: { x: 0, y: 0, z: -2 } });
    await st.settle();
    expect(st.lightWorld(lightId).x).toBeCloseTo(light.x - 30, 6); expect(st.screen(screenId).origin.x).toBeCloseTo(screen.origin.x - 30, 5);
    st.dispose();

    // An older Studio moved the building 7 m and saved: world numbers of the light and the screen are stale.
    const stale = JSON.parse(JSON.stringify(saved));
    stale.site_models[0].transform.position.x += 7;
    st = makeStudio(stale);
    await st.settle();
    expect(st.lightWorld(lightId).x).toBeCloseTo(light.x + 7, 6); expect(st.screen(screenId).origin.x).toBeCloseTo(screen.origin.x + 7, 5);
    expect(st.fixture(lightId).x).toBeCloseTo(saved.fixtures[0].x + 7, 6);                 // written to the project
    expect(st.history.state().undoCount).toBe(0);                                         // and is no undo step
  });

  it("a pool whose centre moves does not carry the building's lights off it", async () => {
    const { lightId } = dressTower(st);
    await st.settle();
    const at = { ...st.lightWorld(lightId) }, steps = st.history.state().undoCount;
    const s = st.store.getState();
    st.store.getState().updateEngineering({ params: { ...s.params, width: (Number(s.params.width) || 12) + 6 } });   // centre moves 3 m along x
    await st.settle();
    expect(st.lightWorld(lightId).x).toBeCloseTo(at.x, 6); expect(st.lightWorld(lightId).z).toBeCloseTo(at.z, 6);
    const c = poolCenter(st.store.getState().geometry, st.store.getState().params, st.store.getState().poolType);
    expect(st.fixture(lightId).x - c.cx).toBeCloseTo(at.x, 6);
    expect(st.history.state().undoCount).toBe(steps);
  });

  it("a building in a group that is moved, and copyPairs for a copied group", async () => {
    const { lightId, screenId } = dressTower(st);
    await st.settle();
    const at = { ...st.lightWorld(lightId) }, s0 = st.screen(screenId);
    st.graph.select(["tower"]);
    const group = st.editor.groupSelection("Block A");
    await st.settle();
    expect(st.lightWorld(lightId).x).toBeCloseTo(at.x, 6);                                // grouping moves nothing
    const p = st.graph.get(group.id).transform.position;
    st.editor.setNodeTransform(group.id, { position: { x: p.x + 4, y: p.y, z: p.z } });
    await st.settle();
    expect(st.lightWorld(lightId).x).toBeCloseTo(at.x + 4, 6); expect(st.screen(screenId).origin.x).toBeCloseTo(s0.origin.x + 4, 5);
    const copy = st.graph.duplicate(group.id);
    expect(copyPairs(st.graph, group.id, copy.id)).toEqual([[group.id, copy.id], ["tower", st.graph.get(copy.id).childIds[0]]]);
  });

  it("the beam still points out of the wall after a turn (the aim vector, not only the numbers)", async () => {
    const { lightId } = dressTower(st);
    await st.settle();
    st.editor.setNodeTransform("tower", { rotation: { x: 0, y: 180, z: 0 } });
    await st.settle();
    const e = st.fixture(lightId).engineering, aim = aimVector(e.aimDeg, e.aimAzimuthDeg);
    expect(aim[2]).toBeLessThan(-0.9);                                                     // the wall now faces −z
    expect(st.lightWorld(lightId).z).toBeLessThan(5 - 4);
    const g = screenGeometry(st.screens.screens()[0]).face.positions;
    for (let i = 2; i < g.length; i += 3) expect(g[i]).toBeLessThan(5 - 4);                 // every point of the screen is in front of that wall
  });
});

describe("placing two corner wraps in a row", () => {
  it("gives two screens with different ids, also after a project with screens was opened", async () => {
    const st = makeStudio({ media_surfaces: [{ id: "screen-1", type: "led_screen", shape: "corner", origin: { x: 0, y: 0, z: 0 } }] });
    for (let i = 0; i < 2; i++) {
      st.screens.start("corner");
      st.editor.surfacePick.onPoint({ x: 6 + i, y: 0, z: 9, normal: { x: 0, y: 0, z: 1 }, nodeId: "tower" });
      st.editor.surfacePick.onPoint({ x: 14, y: 5, z: 6 - i, normal: { x: 1, y: 0, z: 0 }, nodeId: "tower" });
    }
    const all = st.screens.screens();
    expect(all).toHaveLength(3);
    expect(new Set(all.map((s) => s.id)).size).toBe(3);
    expect(all.filter((s) => s.shape === "corner" && s.attachedTo?.nodeId === "tower")).toHaveLength(2);
    st.dispose();
  });
});
