import { describe, it, expect, beforeEach } from "vitest";
import { WaterFlowTool, worldFlows } from "../waterFlowTool";

/** A store with the fields the tool reads; the pool is a circle centred on plan (10, 20). */
function makeStore(waterFeatures = []) {
  const state = { geometry: { type: "circle", center: { x: 10, y: 20 }, radius: 5 }, params: {}, poolType: "circle", waterFeatures,
    updateEngineering: (patch) => Object.assign(state, patch) };
  return { getState: () => state };
}
function makeEditor() { const e = { pick: null, beginSurfacePick(h) { e.pick = h; }, endSurfacePick() { e.pick = null; } }; return e; }
function makeLayer() { const l = { draft: undefined, selected: undefined, setDraft(d) { l.draft = d; }, setSelected(id) { l.selected = id; } }; return l; }

describe("water flow tool", () => {
  let store, editor, layer, tool;
  beforeEach(() => { store = makeStore([{ type: "fall", id: "fall-1", lip: [] }]); editor = makeEditor(); layer = makeLayer(); tool = new WaterFlowTool({ store, editor, layer }); });

  it("draws a stream from clicks and ends on a double click", () => {
    tool.start("path");
    expect(editor.pick).toBeTruthy(); expect(tool.canFinish()).toBe(false);
    editor.pick.onPoint({ x: 0, y: 1.2, z: 0 }, {});
    editor.pick.onMove({ x: 1, y: 1.2, z: 0 });
    expect(layer.draft.points.length).toBe(1); expect(layer.draft.hover).toEqual({ x: 1, y: 1.2, z: 0 });
    expect(editor.pick.hoverLevel()).toBe(1.2);
    editor.pick.onPoint({ x: 3, y: 1.0, z: 0 }, {});
    editor.pick.onPoint({ x: 3, y: 0.4, z: 4 }, {});
    editor.pick.onPoint({ x: 3.001, y: 0.4, z: 4.001 }, { double: true });   // the second click of the double click adds nothing
    const flows = tool.flows();
    expect(flows.length).toBe(1);
    expect(flows[0]).toMatchObject({ id: "flow-1", name: "Stream 1", shape: "path" });
    expect(flows[0].path).toEqual([{ x: 10, y: 20, level: 1.2 }, { x: 13, y: 20, level: 1 }, { x: 13, y: 24, level: 0.4 }]);   // plan frame
    expect(store.getState().waterFeatures[0].type).toBe("fall");            // what was there is kept
    expect(editor.pick).toBeNull(); expect(layer.draft).toBeNull();
    expect(tool.selectedId).toBe("flow-1"); expect(layer.selected).toBe("flow-1");
    expect(worldFlows(store.getState())[0].path[1]).toEqual({ x: 3, z: 0, level: 1 });   // and back in the world frame
  });

  it("makes a spring from one click", () => {
    tool.start("spread");
    editor.pick.onPoint({ x: -2, y: 0.8, z: 1 }, {});
    expect(tool.flows()[0]).toMatchObject({ name: "Spring 1", shape: "spread", path: [{ x: 8, y: 21, level: 0.8 }] });
    expect(tool.drawing).toBeNull();
  });

  it("uses Enter, Backspace and Escape while drawing", () => {
    tool.start("path");
    editor.pick.onPoint({ x: 0, y: 0, z: 0 }, {});
    expect(editor.pick.onKey("Enter")).toBe(true); expect(tool.flows().length).toBe(0);   // one point is no stream yet
    editor.pick.onPoint({ x: 2, y: 0, z: 0 }, {});
    editor.pick.onPoint({ x: 4, y: 0, z: 0 }, {});
    editor.pick.onKey("Backspace");
    expect(tool.drawing.points.length).toBe(2);
    expect(editor.pick.onKey("a")).toBe(false);
    editor.pick.onKey("Enter");
    expect(tool.flows()[0].path.length).toBe(2);
    tool.start("path"); editor.pick.onPoint({ x: 0, y: 0, z: 0 }, {}); editor.pick.onKey("Escape");
    expect(tool.drawing).toBeNull(); expect(tool.flows().length).toBe(1);
    expect(tool.key("Enter")).toBe(false);                                   // keys are free again
  });

  it("edits, reverses and removes a flow, and remembers the last settings", () => {
    tool.start("path"); tool.point({ x: 0, y: 0, z: 0 }); tool.point({ x: 5, y: 0, z: 0 }); tool.finish();
    tool.update("flow-1", { width: 3.5, speed: 99, name: "Canal" });
    expect(tool.flows()[0]).toMatchObject({ width: 3.5, speed: 3, name: "Canal" });
    tool.reverse("flow-1");
    expect(tool.flows()[0].path[0]).toMatchObject({ x: 15, y: 20 });
    tool.start("path"); tool.point({ x: 0, y: 0, z: 2 }); tool.point({ x: 5, y: 0, z: 2 }); tool.finish();
    expect(tool.flows()[1]).toMatchObject({ id: "flow-2", width: 3.5, speed: 3 });   // the next one starts like the last
    tool.remove("flow-2");
    expect(tool.flows().map((f) => f.id)).toEqual(["flow-1"]); expect(tool.selectedId).toBeNull();
    expect(store.getState().waterFeatures.length).toBe(2);                    // the fall and one flow
  });

  it("tells its listeners", () => {
    let n = 0; const off = tool.subscribe(() => n++);
    tool.start("spread"); tool.cancel(); off(); tool.start("path");
    expect(n).toBeGreaterThanOrEqual(2);
  });
});
