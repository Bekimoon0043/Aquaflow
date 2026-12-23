import { describe, it, expect, beforeEach } from "vitest";
import { WaterFlowTool, worldRivers } from "../waterFlowTool";
import { DraftingHistory } from "../../../../engineering/drafting/commands";
import { SharedSceneHistory } from "../sharedSceneHistory";

/** A store with the fields the tool reads; the pool is a circle centred on plan (10, 20). */
function makeStore(waterFeatures = []) {
  const state = { geometry: { type: "circle", center: { x: 10, y: 20 }, radius: 5 }, params: {}, poolType: "circle", waterFeatures,
    updateEngineering: (patch) => Object.assign(state, patch) };
  return { getState: () => state };
}
function makeEditor() { const e = { pick: null, beginSurfacePick(h) { e.pick = h; }, endSurfacePick() { e.pick = null; } }; return e; }
function makeLayer() { const l = { draft: undefined, selected: undefined, setDraft(d) { l.draft = d; }, setSelected(id) { l.selected = id; } }; return l; }

describe("water tool: rivers", () => {
  let store, editor, layer, history, undo, tool;
  beforeEach(() => {
    store = makeStore([{ type: "flow", id: "flow-1", shape: "spread", path: [{ x: 0, y: 0, level: 0 }] }]);
    editor = makeEditor(); layer = makeLayer(); history = new DraftingHistory();
    // the 3D editor's undo: the shared history patching the store (engineeringDraftingBridge.createStoreSceneHistory)
    undo = new SharedSceneHistory({ history, getPresent: () => ({}), applyPatch: (patch) => store.getState().updateEngineering(patch) });
    tool = new WaterFlowTool({ store, editor, layer, history });
  });

  it("draws a river by clicks along the bed: the water stands its depth above it, never uphill", () => {
    tool.start("river");
    editor.pick.onPoint({ x: 0, y: 1.0, z: 0, onSurface: true }, {});
    expect(layer.draft).toMatchObject({ shape: "path", width: 3 });          // drawn like a stream, as wide as the river
    editor.pick.onPoint({ x: 4, y: 1.2, z: 0, onSurface: true }, {});        // a stone: higher than the bed before
    editor.pick.onPoint({ x: 8, y: 0.5, z: 1, onSurface: true }, {});
    editor.pick.onPoint({ x: 8.001, y: 0.5, z: 1.001, onSurface: true }, { double: true });
    const [r] = tool.rivers();
    expect(r).toMatchObject({ id: "river-1", name: "River 1", depth: 0.35, speed: 0.8, flow: 100, banks: false });
    expect(r.path).toEqual([
      { x: 10, y: 20, level: 1.35, width: 3, bed: 1 }, { x: 14, y: 20, level: 1.35, width: 3, bed: 1.2 }, { x: 18, y: 21, level: 0.85, width: 3, bed: 0.5 }]);
    expect(store.getState().waterFeatures[0].type).toBe("flow");             // what was there is kept
    expect(tool.selectedId).toBe("river-1"); expect(editor.pick).toBeNull();
    expect(worldRivers(store.getState())[0].path[2]).toMatchObject({ x: 8, z: 1, level: 0.85 });   // back in the world frame
  });

  it("gives a river on bare ground stone banks", () => {
    tool.start("river");
    tool.point({ x: 0, y: 0, z: 0, onSurface: false }); tool.point({ x: 5, y: 0, z: 0, onSurface: false }); tool.key("Enter");
    expect(tool.rivers()[0].banks).toBe(true);
  });

  it("changes the numbers, makes steps, moves a point, and undoes and redoes each", () => {
    tool.start("river");
    for (const p of [{ x: 0, y: 2, z: 0 }, { x: 3, y: 1.9, z: 0 }, { x: 4, y: 1.2, z: 0 }, { x: 8, y: 1, z: 0 }]) tool.point({ ...p, onSurface: true });
    tool.key("Enter");
    const id = tool.rivers()[0].id;
    tool.update(id, { depth: 0.5 });
    expect(tool.rivers()[0].path.map((p) => p.level)).toEqual([2.5, 2.4, 1.7, 1.5]);
    tool.update(id, { depth: 0.6 });                                          // a slider drag: one step with the last
    tool.update(id, { width: 5, speed: 1.2, flow: 300, banks: true });
    let r = tool.rivers()[0];
    expect(r.path.every((p) => p.width === 5)).toBe(true); expect(r).toMatchObject({ speed: 1.2, flow: 300, banks: true, depth: 0.6 });
    expect(tool.riverSettings).toMatchObject({ width: 5, depth: 0.6, speed: 1.2, flow: 300 });   // the next river starts with these
    tool.setRiverStep(id, 1);
    expect(tool.rivers()[0].path[1].drop).toBe(0.7);
    // move point 4 by a click on the bed
    tool.movePoint(id, 3); expect(tool.drawing.shape).toBe("move");
    editor.pick.onPoint({ x: 9, y: 0.4, z: 2, onSurface: true }, {});
    r = tool.rivers()[0];
    expect(r.path[3]).toMatchObject({ x: 19, y: 22, bed: 0.4, level: 1 }); expect(tool.drawing).toBeNull(); expect(tool.selectedId).toBe(id);
    // a typed water level moves the bed under it; the water still does not run uphill
    tool.update(id, { path: r.path.map((p, i) => (i === 3 ? { ...p, level: 9 } : p)) });
    expect(tool.rivers()[0].path[3]).toMatchObject({ level: 1.8, bed: 8.4 });
    // undo, step by step
    undo.undo(); expect(tool.rivers()[0].path[3]).toMatchObject({ level: 1, bed: 0.4 });
    undo.undo(); expect(tool.rivers()[0].path[3]).toMatchObject({ x: 18, bed: 1 });
    undo.undo(); expect(tool.rivers()[0].path[1].drop).toBeUndefined();
    undo.undo(); expect(tool.rivers()[0].path[0].width).toBe(3);
    undo.undo(); expect(tool.rivers()[0].depth).toBe(0.35);                  // both depth changes were one step
    undo.undo(); expect(tool.rivers()).toEqual([]);
    expect(store.getState().waterFeatures.length).toBe(1);
    undo.redo(); undo.redo(); expect(tool.rivers()[0].depth).toBe(0.6);
  });

  it("takes a step out again, deletes a river, and keeps a scripted river's meaning when it is edited", () => {
    const scripted = { id: "river", type: "river", name: "River", depth: 0.7, speed: 0.75, flow: 110, banks: true, path: [
      { x: 0, y: 0, level: 1.2, width: 4 }, { x: 5, y: 0, level: 1.0, width: 4, drop: 0.6 }, { x: 8, y: 0, level: 0.4, width: 4 }] };
    store.getState().waterFeatures = [scripted];
    tool.select("river");
    tool.update("river", { speed: 1 });
    expect(tool.rivers()[0].path.map((p) => [p.level, p.drop])).toEqual([[1.2, undefined], [1.0, 0.6], [0.4, undefined]]);
    tool.update("river", { depth: 0.9 });                                    // no beds: the water rises with the depth
    expect(tool.rivers()[0].path.map((p) => p.level)).toEqual([1.4, 1.2, 0.6]);
    tool.setRiverStep("river", 1, false);
    expect(tool.rivers()[0].path[1].drop).toBeUndefined();
    tool.remove("river");
    expect(tool.rivers()).toEqual([]); expect(tool.selectedId).toBeNull();
  });
});
