import { describe, it, expect, beforeEach } from "vitest";
import { WaterFlowTool, aimFromSurface, worldFalls, worldFlows } from "../waterFlowTool";
import { SceneGraph } from "../sceneGraph";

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

/** An editor with a real scene graph and the calls the tool makes. */
function makeGraphEditor() {
  const graph = new SceneGraph(), e = { graph, pick: null, beginSurfacePick(h) { e.pick = h; }, endSurfacePick() { e.pick = null; },
    placeNode(spec, { groupId, groupName } = {}) {
      let parentId; if (groupId) parentId = (graph.get(groupId) || graph.add({ id: groupId, type: "group", name: groupName || groupId })).id;
      return graph.add({ ...spec, parentId });
    },
    setNodeName: (id, name) => graph.setName(id, name), setNodeProps: (id, patch) => graph.setProps(id, patch), setNodeTransform: (id, patch) => graph.setTransform(id, patch),
    deleteSelection() { for (const id of graph.selected()) graph.remove(id); graph.clearSelection(); } };
  return e;
}

describe("water tool: waterfalls, spouts, nozzles on an object", () => {
  let store, editor, layer;
  beforeEach(() => { store = makeStore([]); editor = makeGraphEditor(); layer = makeLayer(); });

  it("draws a waterfall along an edge and reads its side and height from the ground", () => {
    // a terrace 3 m high for world z > 0, ground at 0.5 m in front of it
    const tool = new WaterFlowTool({ store, editor, layer, surface: () => (x, z) => (z > 0 ? 3 : 0.5) });
    tool.start("fall");
    editor.pick.onPoint({ x: 0, y: 3, z: 0 }, {}); editor.pick.onPoint({ x: 2, y: 3, z: 0 }, {}); editor.pick.onPoint({ x: 4, y: 3, z: 0 }, {}); editor.pick.onPoint({ x: 4, y: 3, z: 0 }, { double: true });
    const f = tool.falls()[0];
    expect(f).toMatchObject({ id: "fall-1", name: "Waterfall 1", level: 3, drop: 2.5, flow: 40, style: "sheet" });
    expect(f.lip).toEqual([{ x: 10, y: 20 }, { x: 12, y: 20 }, { x: 14, y: 20 }]);
    const w = worldFalls(store.getState())[0]; expect(w.lip[2]).toEqual({ x: 4, z: 0 });
    expect(tool.selectedId).toBe("fall-1"); expect(tool.drawing).toBeNull();
    // every number, the other side, and the speed back to "from the amount"
    tool.update("fall-1", { drop: 4, flow: 500, speed: 2.5, steps: 3, stepRun: 0.6, foam: 1.5, style: "rain", level: 3.2, name: "Rock fall" });
    expect(tool.falls()[0]).toMatchObject({ drop: 4, flow: 300, speed: 2.5, steps: 3, stepRun: 0.6, foam: 1.5, style: "rain", level: 3.2, name: "Rock fall" });
    tool.update("fall-1", { speed: 0 }); expect("speed" in tool.falls()[0]).toBe(false);
    const side = tool.falls()[0].side; tool.reverse("fall-1"); expect(tool.falls()[0].side).not.toBe(side);
    tool.remove("fall-1"); expect(tool.falls()).toEqual([]);
  });

  it("hangs a waterfall drawn on level ground as a curtain above the line", () => {
    const tool = new WaterFlowTool({ store, editor, layer });
    tool.start("fall"); tool.point({ x: 0, y: 0, z: 0 }); tool.point({ x: 3, y: 0, z: 0 }); tool.finish();
    expect(tool.falls()[0]).toMatchObject({ level: 2, drop: 2 });
  });

  it("makes a spout from where the water comes out and where it lands", () => {
    const tool = new WaterFlowTool({ store, editor, layer });
    tool.start("spout");
    editor.pick.onPoint({ x: 0, y: 2.2, z: 0 }, {}); expect(tool.drawing.points.length).toBe(1);
    editor.pick.onPoint({ x: 1.5, y: 0.2, z: 0 }, {});
    const f = tool.falls()[0];
    expect(f).toMatchObject({ name: "Spout 1", spout: true, level: 2.2, drop: 2, side: "left" });
    expect(f.speed).toBeCloseTo(1.5 / Math.sqrt(4 / 9.81), 2);                    // it lands where the second click was
    tool.update(f.id, { width: 0.4 });
    const lip = tool.falls()[0].lip; expect(Math.hypot(lip[1].x - lip[0].x, lip[1].y - lip[0].y)).toBeCloseTo(0.4, 2);
    tool.start("spout"); tool.point({ x: 5, y: 1, z: 5 }); tool.point({ x: 6, y: 0, z: 5 });
    expect(tool.falls()[1].name).toBe("Spout 2"); expect(Math.hypot(tool.falls()[1].lip[1].x - tool.falls()[1].lip[0].x, tool.falls()[1].lip[1].y - tool.falls()[1].lip[0].y)).toBeCloseTo(0.4, 2);   // as wide as the last
  });

  it("aims a nozzle up, or out of the surface it sits on", () => {
    expect(aimFromSurface({ x: 1, y: 0, z: 0 }, { aim: "up" })).toEqual({ aimDeg: 0, aimAzimuthDeg: 0 });
    expect(aimFromSurface({ x: 0, y: 1, z: 0 }, { aim: "out", aimDeg: 45 })).toEqual({ aimDeg: 0, aimAzimuthDeg: 0 });       // a level top: straight up
    expect(aimFromSurface({ x: 0, y: 0, z: 1 }, { aim: "out", aimDeg: 40 })).toEqual({ aimDeg: 40, aimAzimuthDeg: 90 });     // a wall facing +z
    expect(aimFromSurface({ x: -0.5, y: 0.866, z: 0 }, { aim: "out", aimDeg: 60 })).toEqual({ aimDeg: 30, aimAzimuthDeg: 180 });   // a 30° slope facing -x
  });

  it("puts nozzles on an object in one group, with numbers to change afterwards", () => {
    const tool = new WaterFlowTool({ store, editor, layer });
    tool.start("nozzle"); tool.setNozzle({ jetHeightM: 2.5, aim: "out", aimDeg: 50, group: "Horse jets" });
    editor.pick.onPoint({ x: 1, y: 3.2, z: -2, normal: { x: 1, y: 0, z: 0 } }, {});
    editor.pick.onPoint({ x: 1.4, y: 4, z: -2, normal: { x: 0, y: 1, z: 0 } }, {});
    expect(tool.drawing?.shape).toBe("nozzle"); expect(tool.placed).toBe(2);                 // it stays on until Done
    const group = editor.graph.get("Horse jets"); expect(group.type).toBe("group"); expect(group.childIds.length).toBe(2);
    const [a, b] = tool.objectNozzles();
    expect(a).toMatchObject({ group: "Horse jets", kind: "jet_1d", height: 3.2, jetHeightM: 2.5, aimDeg: 50, aimAzimuthDeg: 0 });
    expect(b).toMatchObject({ height: 4, aimDeg: 0 });
    expect(editor.graph.get(a.id).transform.position).toMatchObject({ x: 1, y: 3.2, z: -2 });
    expect(editor.pick.onKey("Enter")).toBe(true); expect(tool.drawing).toBeNull();
    tool.updateNozzle(a.id, { jetHeightM: 99, aimDeg: 20, aimAzimuthDeg: 135, height: 5, kind: "laminar", name: "Mouth" });
    expect(tool.objectNozzles()[0]).toMatchObject({ name: "Mouth", kind: "laminar", height: 5, jetHeightM: 30, aimDeg: 20, aimAzimuthDeg: 135 });
    expect(editor.graph.get(a.id).transform.position.y).toBe(5); expect(editor.graph.get(a.id).props.engineeringType).toBe("nozzle_laminar");
    tool.select(a.id); expect(editor.graph.selected()).toEqual([a.id]);
    tool.removeNozzle(a.id); expect(tool.objectNozzles().map((n) => n.id)).toEqual([b.id]); expect(tool.selectedId).toBeNull();
  });
});
