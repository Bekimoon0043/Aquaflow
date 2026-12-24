// @vitest-environment jsdom
/**
 * LED facade in the 3D view: the real SceneEditor, SceneGraph, FacadeTool, FacadeAttachments and engineering
 * store, wired the way PreviewPanel_v5 wires them (publish of the graph to the store, the store's changes back
 * into the graph, the shared undo history, facade elements recorded right after the editor's own publish).
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as THREE from "three";
import useEngineeringStore from "../../../../store/engineeringStore";
import { createDefaultEngineeringProject } from "../../../../engineering/engineeringProject";
import { sharedDraftingHistory } from "../../../../engineering/drafting/commands";
import { poolCenter } from "../../../../engineering/geometryContract";
import { facadesOf, cuesOf, outputOf, pixelLayout, compileFacades, facadeFrame } from "../../../../engineering/ledFacade";
import { SceneGraph } from "../sceneGraph";
import { SceneEditor } from "../sceneEditor";
import { createPlanFrame, createStoreSceneHistory } from "../engineeringDraftingBridge";
import { importEngineeringFixtures, importSiteModels, graphToEngineeringFixtures, graphToSiteModels, reconcileEngineeringGraph } from "../fixtureBridge";
import { FacadeAttachments } from "../facadeAttachments";
import { FacadeTool } from "../facadeTool";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const BUILDING = { id: "tower", name: "Office tower", type: "model", parentId: null, visible: true, locked: false,
  transform: { position: { x: 10, y: 0, z: 5 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 }, props: { assetId: "building-test" } };
/** A click on the tower's wall that faces +z (the plane z = 9 in the world while the tower stands at its first place). */
const wallClick = (x, y) => ({ x, y, z: 9, normal: { x: 0, y: 0, z: 1 }, view: { x: 0, y: 0, z: 1 }, nodeId: "tower", onSurface: true });
const groundClick = (x, z) => ({ x, y: 0, z, normal: { x: 0, y: 1, z: 0 }, view: { x: 0, y: 1, z: 0 }, nodeId: null, onSurface: true });

/** The Studio's 3D view without a renderer, wired as PreviewPanel_v5 does. */
function makeStudio(project = {}) {
  sharedDraftingHistory.clear("load");
  useEngineeringStore.getState().loadProject({ ...createDefaultEngineeringProject(), site_models: [BUILDING], ...project });
  const store = useEngineeringStore, graph = new SceneGraph();
  const centre = () => { const s = store.getState(); return poolCenter(s.geometry, s.params, s.poolType); };
  importEngineeringFixtures(graph, store.getState().fixtures, { center: centre() });
  importSiteModels(graph, store.getState().siteModels);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  camera.position.set(0, 30, 40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const view = { live: null };
  let publish = () => {}, facadeAttachments = null;
  const history = createStoreSceneHistory(store, { flush: () => publish() });
  const editor = new SceneEditor({ THREE, scene, camera, renderer: null, canvas: document.createElement("canvas"), graph, history });
  editor.setPlanFrame(createPlanFrame(store));
  let publishing = false, dirty = false;
  publish = () => {
    if (!dirty) return;
    dirty = false;
    const s = store.getState();
    const before = { fixtures: s.fixtures || [], siteModels: s.siteModels || [] };
    const after = { fixtures: graphToEngineeringFixtures(graph, s.fixtures, { center: centre() }), siteModels: graphToSiteModels(graph) };
    publishing = true;
    try { s.updateEngineering(after); } finally { publishing = false; }
    history.recordPublish(before, after);
    facadeAttachments?.afterPublish();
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
  facadeAttachments = new FacadeAttachments({ graph, store, history: () => editor.history, onLive: (list) => { view.live = list; } });
  const tool = new FacadeTool({ store, editor, attachments: facadeAttachments, clock: () => 12.5 });
  const settle = async () => { publish(); await tick(); publish(); await tick(); };
  return {
    store, graph, editor, attachments: facadeAttachments, history, tool, view, settle, publish,
    list: () => store.getState().ledFacades || [],
    el: (id) => facadesOf(store.getState().ledFacades).find((e) => e.id === id),
    towerAt: () => store.getState().siteModels[0].transform.position,
    dispose() { offModels(); offStore(); tool.dispose(); facadeAttachments.dispose(); editor.dispose(); history.dispose(); },
  };
}
const drawGrid = (st, a = [11, 2], b = [15, 6]) => { st.tool.start("grid"); st.editor.surfacePick.onPoint(wallClick(...a)); st.editor.surfacePick.onPoint(wallClick(...b)); return st.tool.elements().at(-1); };
const close = (a, b, d = 5) => { expect(a.x).toBeCloseTo(b.x, d); expect(a.y).toBeCloseTo(b.y, d); expect(a.z).toBeCloseTo(b.z, d); };

describe("LED facade tool", () => {
  let st;
  beforeEach(() => { st = makeStudio(); });
  afterEach(() => st.dispose());

  it("a grid is two clicks on a wall: pixels at the pitch, a little in front of the wall, on the building", () => {
    st.tool.setPlacing({ pitchM: 0.5, pitchVM: 0.5, standoffM: 0.05 });
    const g = drawGrid(st);
    expect(g).toMatchObject({ type: "led_facade", shape: "grid", name: "Grid 1", pitchM: 0.5, pitchVM: 0.5 });
    expect(g.widthM).toBeCloseTo(4, 6); expect(g.heightM).toBeCloseTo(4, 6);
    const lay = pixelLayout(g);
    expect(lay.count).toBe(8 * 8);                                                                   // 4 m at 500 mm: 8 pixels, as a strip of that length
    for (let i = 0; i < lay.count; i++) expect(lay.positions[i * 3 + 2]).toBeCloseTo(9.05, 5);       // 5 cm off the wall z = 9
    expect(g.attachedTo).toMatchObject({ nodeId: "tower" });
    expect(st.tool.attachedTo(g.id)).toEqual({ id: "tower", name: "Office tower" });
    expect(st.tool.selectedId).toBe(g.id);
    expect(st.tool.drawing).toBeNull();                                                                // the drawing ended
    expect(st.tool.numbers(g)).toMatchObject({ pixels: 64, channels: 192 });
  });

  it("a line follows the clicked points until Enter; Backspace takes the last point back; Escape leaves nothing", () => {
    st.tool.setPlacing({ pitchM: 0.25 });
    st.tool.start("line");
    const pick = st.editor.surfacePick;
    pick.onPoint(wallClick(11, 8)); pick.onPoint(wallClick(15, 8)); pick.onPoint(wallClick(15, 3)); pick.onPoint(wallClick(18, 3));
    expect(st.tool.canFinish()).toBe(true);
    expect(pick.onKey("Backspace")).toBe(true);
    expect(st.tool.drawing.points).toHaveLength(3);
    expect(st.list()).toHaveLength(0);                                                                 // nothing saved while drawing
    expect(pick.onKey("Enter")).toBe(true);
    const l = st.tool.elements()[0];
    expect(l).toMatchObject({ shape: "line", name: "Line 1", closed: false });
    expect(l.points).toHaveLength(3);
    expect(pixelLayout(l).count).toBe(9 / 0.25);                                                       // 4 m + 5 m at 250 mm
    st.tool.start("line"); st.editor.surfacePick.onPoint(wallClick(11, 1));
    st.editor.surfacePick.onKey("Escape");
    expect(st.tool.drawing).toBeNull();
    expect(st.tool.elements()).toHaveLength(1);
  });

  it("an outline is a closed strip round the rectangle of two clicks; one on the ground is free", () => {
    st.tool.start("frame");
    st.editor.surfacePick.onPoint(wallClick(11, 2)); st.editor.surfacePick.onPoint(wallClick(15, 5));
    const f = st.tool.elements()[0];
    expect(f).toMatchObject({ shape: "line", closed: true, name: "Outline 1" });
    expect(f.points).toHaveLength(4);
    st.tool.start("line"); st.editor.surfacePick.onPoint(groundClick(0, 0)); st.editor.surfacePick.onPoint(groundClick(4, 0)); st.editor.surfacePick.onKey("Enter");
    const free = st.tool.elements()[1];
    expect(free.attachedTo ?? null).toBeNull();
    expect(st.tool.attachedTo(free.id)).toBeNull();
  });

  it("adding, editing and deleting are steps of the shared undo; a typed value is one step", () => {
    const g = drawGrid(st);
    st.tool.update(g.id, { pitchM: 0.2 }); st.tool.update(g.id, { pitchM: 0.25 }); st.tool.update(g.id, { pitchM: 0.3 });
    expect(st.el(g.id).pitchM).toBe(0.3);
    expect(sharedDraftingHistory.state().undoCount).toBe(2);                                           // the add, the pitch
    st.tool.update(g.id, { content: { effect: "chase", color: "#ff0000" } });
    expect(st.el(g.id).content).toMatchObject({ effect: "chase", color: "#ff0000" });
    st.tool.remove(g.id);
    expect(st.tool.elements()).toHaveLength(0);
    st.history.undo(); expect(st.tool.elements()).toHaveLength(1);
    st.history.undo(); expect(st.el(g.id).content.effect).toBe("rainbow");
    st.history.undo(); expect(st.el(g.id).pitchM).toBe(0.1);
    st.history.undo(); expect(st.tool.elements()).toHaveLength(0);
    st.history.redo(); expect(st.tool.elements()).toHaveLength(1);
  });

  it("a copy sits beside the element, on the same building, not patched", () => {
    const g = drawGrid(st);
    st.tool.autoPatch();
    expect(st.el(g.id).patch.universe).toBe(1);
    const c = st.tool.duplicate(g.id);
    expect(c.id).not.toBe(g.id);
    expect(c.name).toBe("Grid 1 copy");
    expect(c.patch.universe).toBe(0);
    expect(c.attachedTo).toMatchObject({ nodeId: "tower" });
    expect(Math.hypot(c.origin.x - g.origin.x, c.origin.y - g.origin.y, c.origin.z - g.origin.z)).toBeCloseTo(g.widthM + 0.5, 5);
  });

  it("cues: added at the show time now on the selected element, edited, copied, deleted; a deleted element takes its cues", () => {
    const g = drawGrid(st);
    const cue = st.tool.addCue();
    expect(cue).toMatchObject({ type: "facade_cue", startS: 12.5, targets: [g.id] });
    st.tool.updateCue(cue.id, { durationS: 8, fadeInS: 1, content: { effect: "wipe", color: "#00ff00" } });
    expect(cuesOf(st.list())[0]).toMatchObject({ durationS: 8, fadeInS: 1, content: { effect: "wipe", color: "#00ff00" } });
    const copy = st.tool.duplicateCue(cue.id);
    expect(copy.startS).toBe(20.5);
    st.tool.removeCue(copy.id);
    expect(cuesOf(st.list())).toHaveLength(1);
    // the frame the three viewers and the output draw from: the cue is on at 14 s, green wiping in
    const m = compileFacades(st.list()), at14 = facadeFrame(m, 14), at5 = facadeFrame(m, 5);
    expect(Math.max(...at14)).toBeGreaterThan(0.5);
    expect([...at14].filter((_, i) => i % 3 === 0).every((r) => r < 0.01)).toBe(true);                // no red in a green wipe
    expect(Math.max(...at5)).toBeGreaterThan(0.5);                                                     // before the cue: the element's own rainbow
    st.tool.remove(g.id);
    expect(cuesOf(st.list())).toHaveLength(0);
  });

  it("patch and output settings are saved in the same list; the table and the CSV name every string", () => {
    const g = drawGrid(st);
    st.tool.setOutput({ protocol: "sacn", fps: 30 });
    st.tool.update(g.id, { patch: { host: "127.0.0.1" } });
    st.tool.autoPatch({ fromUniverse: 5 });
    expect(outputOf(st.list())).toMatchObject({ protocol: "sacn", fps: 30 });
    const t = st.tool.table();
    expect(t.rows.length).toBeGreaterThan(1);
    expect(t.rows[0]).toMatchObject({ element: "Grid 1", universe: 5, address: 1, host: "127.0.0.1" });
    expect(st.tool.csv().split("\n")[0]).toMatch(/Element/);
    expect(st.tool.totals()).toMatchObject({ elements: 1, pixels: st.tool.numbers(g).pixels });
  });
});

describe("LED facade elements on a building", () => {
  let st;
  beforeEach(() => { st = makeStudio(); });
  afterEach(() => st.dispose());

  it("the building moved and turned: the elements go with it, in the building's undo step", async () => {
    const g = drawGrid(st);
    const steps = sharedDraftingHistory.state().undoCount;
    st.editor.setNodeTransform("tower", { position: { x: 30, y: 0, z: -4 }, rotation: { x: 0, y: 90, z: 0 } });
    expect(st.view.live).toBeTruthy();                                                                 // shown at once, before it is saved
    await st.settle();
    const moved = st.el(g.id);
    // the wall that faced +z now faces +x; the grid's first corner went from (11,2,9.05) to tower + R·(1,2,4.05)
    close(moved.origin, { x: 30 + 4.05, y: g.origin.y, z: -4 - 1 }, 4);
    expect(moved.s[0]).toBeCloseTo(0, 5); expect(moved.s[2]).toBeCloseTo(-1, 5);
    expect(sharedDraftingHistory.state().undoCount).toBe(steps + 1);                                   // one step for both
    st.history.undo(); await st.settle();
    close(st.towerAt(), { x: 10, y: 0, z: 5 });
    close(st.el(g.id).origin, g.origin);
    expect(st.el(g.id).s).toEqual(g.s);
    st.history.redo(); await st.settle();
    close(st.towerAt(), { x: 30, y: 0, z: -4 });
    close(st.el(g.id).origin, moved.origin, 4);
  });

  it("a drag published in several parts is still one undo step that brings building and elements back", async () => {
    const g = drawGrid(st);
    const steps = sharedDraftingHistory.state().undoCount;
    st.history.checkpoint("Transform objects");
    for (const x of [12, 15, 19]) {                                                                    // three pauses of one drag
      st.graph.setTransform("tower", { position: { x, y: 0, z: 5 } });
      await st.settle();
    }
    close(st.el(g.id).origin, { x: g.origin.x + 9, y: g.origin.y, z: g.origin.z });
    expect(sharedDraftingHistory.state().undoCount).toBe(steps + 1);
    st.history.undo(); await st.settle();
    close(st.towerAt(), { x: 10, y: 0, z: 5 });
    close(st.el(g.id).origin, g.origin);
    st.history.redo(); await st.settle();
    close(st.towerAt(), { x: 19, y: 0, z: 5 });
    close(st.el(g.id).origin, { x: g.origin.x + 9, y: g.origin.y, z: g.origin.z });
    expect(st.list().length).toBe(1);
  });

  it("an element moved by itself keeps its new place on the building; taken off, it stays behind", async () => {
    const g = drawGrid(st);
    st.tool.update(g.id, { dy: 1 });
    await tick(); await st.settle();
    close(st.el(g.id).origin, { ...g.origin, y: g.origin.y + 1 });
    st.editor.setNodeTransform("tower", { position: { x: 12, y: 0, z: 5 } });
    await st.settle();
    close(st.el(g.id).origin, { x: g.origin.x + 2, y: g.origin.y + 1, z: g.origin.z });
    st.tool.detach(g.id);
    await tick();
    st.editor.setNodeTransform("tower", { position: { x: 20, y: 0, z: 5 } });
    await st.settle();
    close(st.el(g.id).origin, { x: g.origin.x + 2, y: g.origin.y + 1, z: g.origin.z });
    expect(st.tool.attachedTo(g.id)).toBeNull();
  });

  it("the building deleted: its elements go with it, and undo brings both back", async () => {
    const g = drawGrid(st);
    st.tool.start("line"); st.editor.surfacePick.onPoint(groundClick(0, 0)); st.editor.surfacePick.onPoint(groundClick(4, 0)); st.editor.surfacePick.onKey("Enter");
    await tick();
    st.graph.select(["tower"]);
    st.editor.deleteSelection();
    await st.settle();
    expect(st.store.getState().siteModels).toHaveLength(0);
    expect(st.tool.elements().map((e) => e.shape)).toEqual(["line"]);                                  // the free line stays
    st.history.undo(); await st.settle();
    expect(st.store.getState().siteModels).toHaveLength(1);
    expect(st.tool.elements().map((e) => e.id)).toContain(g.id);
  });
});

describe("a project without a facade", () => {
  it("is saved without the key, and moving a building records nothing about facades", async () => {
    const st = makeStudio();
    try {
      st.editor.setNodeTransform("tower", { position: { x: 30, y: 0, z: 0 } });
      await st.settle(); await tick(100);
      const payload = st.store.getState().getProjectPayload();
      expect("led_facades" in payload).toBe(false);
      expect(st.store.getState().ledFacades).toEqual([]);
      const top = sharedDraftingHistory.toJSON().undo.at(-1);
      expect(JSON.stringify(top.commands)).not.toMatch(/ledFacades/);
    } finally { st.dispose(); }
  });

  it("a project with a facade is saved and opened again as it was", () => {
    const st = makeStudio();
    try {
      const g = drawGrid(st);
      st.tool.addCue(); st.tool.setOutput({ protocol: "sacn" }); st.tool.autoPatch();
      const saved = JSON.parse(JSON.stringify(st.store.getState().getProjectPayload()));
      expect(saved.led_facades.map((e) => e.type).sort()).toEqual(["facade_cue", "facade_output", "led_facade"]);
      st.store.getState().loadProject({ ...createDefaultEngineeringProject() });
      expect(st.store.getState().ledFacades).toEqual([]);
      st.store.getState().loadProject(saved);
      expect(st.store.getState().ledFacades).toEqual(saved.led_facades);
      expect(st.el(g.id)).toMatchObject({ shape: "grid", attachedTo: { nodeId: "tower" } });
      expect(st.store.getState().getProjectPayload().led_facades).toEqual(saved.led_facades);
    } finally { st.dispose(); }
  });
});
