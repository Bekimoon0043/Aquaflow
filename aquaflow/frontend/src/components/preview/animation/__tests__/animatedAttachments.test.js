// @vitest-environment jsdom
/**
 * Lights and LED screens on an animated building go with it while it moves: the real SceneEditor, LightTool,
 * ScreenTool, Attachments, ObjectAnimation and engineering store, wired as PreviewPanel_v5 wires them.
 * Following is display only: nothing is saved and no undo step is made while the time runs.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as THREE from "three";
import useEngineeringStore from "../../../../store/engineeringStore";
import { createDefaultEngineeringProject } from "../../../../engineering/engineeringProject";
import { sharedDraftingHistory } from "../../../../engineering/drafting/commands";
import { poolCenter } from "../../../../engineering/geometryContract";
import { screensOf } from "../../../../engineering/mediaSurfaces";
import { SceneGraph } from "../../editor/sceneGraph";
import { SceneEditor } from "../../editor/sceneEditor";
import { createPlanFrame, createStoreSceneHistory } from "../../editor/engineeringDraftingBridge";
import { importEngineeringFixtures, importSiteModels, graphToEngineeringFixtures, graphToSiteModels, reconcileEngineeringGraph } from "../../editor/fixtureBridge";
import { Attachments } from "../../editor/attachments";
import { LightTool } from "../../editor/lightTool";
import { ScreenTool } from "../../editor/screenTool";
import { ObjectAnimation } from "../objectAnimation";
import { applyObjectTracks } from "../objectAnimator";

const tick = () => new Promise((r) => setTimeout(r, 0));
const r3 = (v) => Math.round(v * 1000) / 1000;
const BUILDING = { id: "tower", name: "Office tower", type: "model", parentId: null, visible: true, locked: false,
  transform: { position: { x: 10, y: 0, z: 5 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 }, props: { assetId: "building-test" } };
const wallClick = (x, y) => ({ x, y, z: 9, normal: { x: 0, y: 0, z: 1 }, view: { x: 0, y: 0, z: 1 }, nodeId: "tower", onSurface: true });

function makeStudio() {
  sharedDraftingHistory.clear("load");
  useEngineeringStore.getState().loadProject({ ...createDefaultEngineeringProject(), site_models: [BUILDING] });
  const store = useEngineeringStore, graph = new SceneGraph();
  const centre = () => { const s = store.getState(); return poolCenter(s.geometry, s.params, s.poolType); };
  importEngineeringFixtures(graph, store.getState().fixtures, { center: centre() });
  importSiteModels(graph, store.getState().siteModels);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  camera.position.set(0, 30, 40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const view = { live: null, publishes: 0, lightsDrawn: 0 };
  let publish = () => {};
  const history = createStoreSceneHistory(store, { flush: () => publish() });
  const editor = new SceneEditor({ THREE, scene, camera, renderer: null, canvas: document.createElement("canvas"), graph, history });
  editor.setPlanFrame(createPlanFrame(store));
  const attachments = new Attachments({ graph, store, onLiveScreens: (list) => { view.live = list; } });
  editor.attachments = attachments;
  const time = { t: 0 };
  const layer = { tracks: {}, last: null, dirty: true, onPosed: null, suspend: null, clipCount: 0,
    setTracks(t) { this.tracks = t || {}; this.dirty = true; }, invalidatePose() { this.dirty = true; },
    frame() { if (time.t === this.last && !this.dirty) return; this.last = time.t; this.dirty = false; const changed = applyObjectTracks(graph, this.tracks, time.t); if (changed.length) this.onPosed?.(changed); } };
  const animation = new ObjectAnimation({ editor, store, layer: () => layer, clock: () => time.t, seek: (t) => { time.t = t; }, playing: () => false, onLights: () => { view.lightsDrawn++; } });
  let publishing = false, dirty = false;
  publish = () => {
    if (!dirty) return;
    dirty = false; view.publishes++;
    const s = store.getState(), screens = attachments.takeScreens(), quiet = attachments.takeSilent();
    const before = { fixtures: s.fixtures || [], siteModels: s.siteModels || [], ...(screens ? { mediaSurfaces: screens.before } : {}), ...animation.publishBefore() };
    const after = { fixtures: graphToEngineeringFixtures(graph, s.fixtures, { center: centre() }), siteModels: graphToSiteModels(graph), ...(screens ? { mediaSurfaces: screens.after } : {}), ...animation.publishAfter() };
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
  const settle = async () => { publish(); await tick(); publish(); layer.frame(); };
  return { store, graph, editor, attachments, animation, lights, screens, view, settle, time,
    at: (t) => { time.t = t; layer.frame(); },
    lightWorld: (id) => { const p = graph.worldPosition(id); return [p.x, p.y, p.z].map(r3); },
    savedLight: (id) => { const f = store.getState().fixtures.find((x) => x.id === id); return f && [f.x, f.y, f.z].map(r3); },
    savedScreen: (id) => screensOf(store.getState().mediaSurfaces).find((s) => s.id === id),
    shownScreen: (id) => screensOf(view.live || store.getState().mediaSurfaces).find((s) => s.id === id),
    dispose() { offModels(); offStore(); animation.dispose(); attachments.dispose(); editor.dispose(); history.dispose(); } };
}

describe("lights and screens on an animated building", () => {
  let st, lightId, screenId;
  beforeEach(async () => {
    st = makeStudio();
    st.lights.setPlacing({ aimMode: "kind" }); st.lights.start("flood"); st.editor.surfacePick.onPoint(wallClick(12, 6)); st.lights.cancel();
    lightId = st.lights.lights()[0].id;
    st.screens.start("flat"); st.editor.surfacePick.onPoint(wallClick(11, 2)); st.editor.surfacePick.onPoint(wallClick(15, 5));
    screenId = st.screens.screens()[0].id;
    await st.settle();
    // The tower travels 10 m along x between 0 s and 5 s.
    st.graph.select(["tower"]);
    st.at(0); st.animation.addKey();
    st.at(5); st.editor.setNodeTransform("tower", { position: { x: 20, y: 0, z: 5 } });
    await st.settle(); await st.settle();
  });
  afterEach(() => st.dispose());

  it("they are on it at every show time", () => {
    expect(st.store.getState().objectTracks.tower.keys.map((k) => k.t)).toEqual([0, 5]);
    const at5 = { light: st.lightWorld(lightId), screen: st.shownScreen(screenId).origin.x };
    expect(at5.light[0]).toBeCloseTo(22, 3);                       // moved with the tower when it was moved at 5 s
    st.at(0);
    expect(st.graph.get("tower").transform.position.x).toBe(10);
    expect(st.lightWorld(lightId)[0]).toBeCloseTo(12, 3);
    expect(st.lightWorld(lightId).slice(1)).toEqual(at5.light.slice(1));
    expect(st.shownScreen(screenId).origin.x).toBeCloseTo(at5.screen - 10, 3);
    st.at(2.5);
    const mid = st.graph.get("tower").transform.position.x;
    expect(mid).toBeGreaterThan(10); expect(mid).toBeLessThan(20);
    expect(st.lightWorld(lightId)[0]).toBeCloseTo(mid + 2, 3);
    expect(st.shownScreen(screenId).origin.x).toBeCloseTo(at5.screen - 20 + mid, 3);
    st.at(5);
    expect(st.lightWorld(lightId)).toEqual(at5.light);
    expect(st.shownScreen(screenId).origin.x).toBeCloseTo(at5.screen, 3);
    expect(st.view.lightsDrawn).toBeGreaterThanOrEqual(3);         // the view drew its lights again at each time
  });

  it("nothing is saved and no undo step is made while the time runs", async () => {
    const saved = { light: st.savedLight(lightId), screen: st.savedScreen(screenId).origin, publishes: st.view.publishes, undo: sharedDraftingHistory.state().undoCount ?? sharedDraftingHistory.state().canUndo };
    for (const t of [0, 1, 2, 3, 4, 2.5]) st.at(t);
    await tick();
    expect(st.view.publishes).toBe(saved.publishes);
    expect(st.savedLight(lightId)).toEqual(saved.light);
    expect(st.savedScreen(screenId).origin).toEqual(saved.screen);
    expect(sharedDraftingHistory.state().undoCount ?? sharedDraftingHistory.state().canUndo).toEqual(saved.undo);
  });

  it("a light on a building that does not move is left alone", () => {
    const before = st.lightWorld(lightId);
    expect(st.attachments.followPosed(new Set(["someone-else"]))).toEqual({ lights: 0, screens: 0 });
    expect(st.attachments.followPosed(new Set())).toEqual({ lights: 0, screens: 0 });
    expect(st.lightWorld(lightId)).toEqual(before);
  });
});
