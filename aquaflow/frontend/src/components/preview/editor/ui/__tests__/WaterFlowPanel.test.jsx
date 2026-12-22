// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import WaterFlowPanel from "../WaterFlowPanel";
import { WaterFlowTool } from "../../waterFlowTool";
import { SceneGraph } from "../../sceneGraph";
import { flowsOf } from "../../../../../engineering/waterFlow";
import { fallsOf } from "../../../../../engineering/waterFalls";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React;

function setup(waterFeatures = []) {
  const state = { geometry: { type: "circle", center: { x: 0, y: 0 }, radius: 5 }, params: {}, poolType: "circle", waterFeatures,
    updateEngineering: (patch) => Object.assign(state, patch) };
  const store = { getState: () => state }, graph = new SceneGraph(), listeners = new Set();
  const editor = { graph, pick: null, beginSurfacePick(h) { editor.pick = h; }, endSurfacePick() { editor.pick = null; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    placeNode(spec, { groupId, groupName } = {}) { const parentId = groupId ? (graph.get(groupId) || graph.add({ id: groupId, type: "group", name: groupName })).id : undefined; return graph.add({ ...spec, parentId }); },
    setNodeName: (id, name) => graph.setName(id, name), setNodeProps: (id, patch) => graph.setProps(id, patch), setNodeTransform: (id, patch) => graph.setTransform(id, patch),
    deleteSelection() { for (const id of graph.selected()) graph.remove(id); graph.clearSelection(); } };
  const tool = new WaterFlowTool({ store, editor });
  const Host = () => { const [, tick] = React.useState(0); React.useEffect(() => tool.subscribe(() => tick((n) => n + 1)), []); return <WaterFlowPanel tool={tool} flows={flowsOf(state.waterFeatures)} falls={fallsOf(state.waterFeatures)} onClose={() => {}} />; };
  render(<Host />);
  return { tool, state, editor };
}
/** The number field of one value of the panel. */
const field = (id) => within(screen.getByTestId(`num-${id}`)).getByRole("spinbutton");
const type = (id, value) => fireEvent.change(field(id), { target: { value: String(value) } });

afterEach(cleanup);

describe("water panel", () => {
  it("offers the five things to add and says what to click", () => {
    const { tool } = setup();
    for (const id of ["flow-add-stream", "flow-add-spring", "flow-add-fall", "flow-add-spout", "flow-add-nozzle"]) expect(screen.getByTestId(id)).toBeTruthy();
    fireEvent.click(screen.getByTestId("flow-add-fall")); expect(tool.drawing.shape).toBe("fall");
    expect(screen.getByTestId("flow-drawing").textContent).toMatch(/edge the water falls over/);
    fireEvent.click(screen.getByTestId("flow-add-spout")); expect(screen.getByTestId("flow-drawing").textContent).toMatch(/where the water comes out/);
    act(() => tool.point({ x: 0, y: 2, z: 0 })); expect(screen.getByTestId("flow-drawing").textContent).toMatch(/where the water lands/);
  });

  it("changes a stream by typed numbers, also beyond what the slider covers", () => {
    const { tool, state } = setup([{ type: "flow", id: "flow-1", name: "Stream 1", shape: "path", path: [{ x: 0, y: 0, level: 0 }, { x: 5, y: 0, level: 0 }], width: 2, radius: 3, speed: 0.6, amount: 0.8 }]);
    fireEvent.click(screen.getByTestId("flow-row-flow-1"));
    expect(field("width").value).toBe("2"); expect(field("amount").value).toBe("80");        // a share is typed in per cent
    type("width", 14.5); type("speed", 1.25); type("amount", 35); type("foam", 150); type("waves", 0);
    expect(flowsOf(state.waterFeatures)[0]).toMatchObject({ width: 14.5, speed: 1.25, amount: 0.35, foam: 1.5, waves: 0 });
    type("width", 500); expect(flowsOf(state.waterFeatures)[0].width).toBe(30);               // never past what is allowed
    type("width", ""); expect(flowsOf(state.waterFeatures)[0].width).toBe(30);                 // an empty field changes nothing
    expect(tool.selectedId).toBe("flow-1");
  });

  it("changes a waterfall: height, amount, throw, steps, white water, look, side", () => {
    const { state } = setup([{ type: "fall", id: "fall-1", name: "Waterfall 1", lip: [{ x: 0, y: 0 }, { x: 4, y: 0 }], level: 3, drop: 2, flow: 40, side: "left", style: "sheet" }]);
    const fall = () => fallsOf(state.waterFeatures)[0];
    fireEvent.click(screen.getByTestId("flow-row-fall-1"));
    type("drop", 6.5); type("flow", 150); type("level", 7); type("fall-foam", 40);
    expect(fall()).toMatchObject({ drop: 6.5, flow: 150, level: 7, foam: 0.4 });
    expect(screen.queryByTestId("num-fall-speed")).toBeNull();                               // the throw follows from the amount
    fireEvent.click(screen.getByText("Set it")); expect(fall().speed).toBeGreaterThan(0);
    type("fall-speed", 3); expect(fall().speed).toBe(3);
    fireEvent.click(screen.getByText("From the amount")); expect("speed" in fall()).toBe(false);
    expect(screen.queryByTestId("num-step-run")).toBeNull();
    type("steps", 5); expect(fall().steps).toBe(5); type("step-run", 0.75); expect(fall().stepRun).toBe(0.75);
    fireEvent.click(screen.getByText("Separate streams")); expect(fall().style).toBe("rain");
    fireEvent.click(screen.getByTestId("fall-reverse")); expect(fall().side).toBe("right");
    fireEvent.click(screen.getByTestId("fall-delete")); expect(fallsOf(state.waterFeatures)).toEqual([]);
  });

  it("places nozzles on an object with the settings shown, then edits one by numbers", () => {
    const { tool, editor } = setup();
    fireEvent.click(screen.getByTestId("flow-add-nozzle"));
    const place = within(screen.getByTestId("nozzle-place-settings"));
    fireEvent.change(place.getByLabelText("Kind of nozzle"), { target: { value: "laminar" } }); type("place-jet", 4);
    fireEvent.click(place.getByText("Straight up")); expect(screen.queryByTestId("num-place-lean")).toBeNull();
    fireEvent.change(place.getByLabelText("Group"), { target: { value: "Lion jets" } });
    act(() => editor.pick.onPoint({ x: 1, y: 2.5, z: 0, normal: { x: 1, y: 0, z: 0 } }, {}));
    expect(screen.getByTestId("flow-drawing").textContent).toMatch(/1 placed/);
    fireEvent.click(screen.getByTestId("flow-finish")); expect(tool.drawing).toBeNull();
    const [n] = tool.objectNozzles(); expect(n).toMatchObject({ kind: "laminar", group: "Lion jets", height: 2.5, jetHeightM: 4, aimDeg: 0 });
    fireEvent.click(screen.getByTestId(`flow-row-${n.id}`));
    type("nozzle-jet", 6); type("nozzle-lean", 35); type("nozzle-direction", -90); type("nozzle-height", 3.2);
    expect(tool.objectNozzles()[0]).toMatchObject({ jetHeightM: 6, aimDeg: 35, aimAzimuthDeg: -90, height: 3.2 });
    expect(screen.getByTestId("nozzle-settings").textContent).toMatch(/Lion jets/);
    fireEvent.click(screen.getByTestId("nozzle-delete")); expect(tool.objectNozzles()).toEqual([]);
  });

  it("moves and removes the points of a stream and of a waterfall by numbers", () => {
    const { state } = setup([
      { type: "flow", id: "flow-1", name: "Stream 1", shape: "path", path: [{ x: 0, y: 0, level: 0 }, { x: 5, y: 0, level: 0 }, { x: 9, y: 2, level: 0 }], width: 2, radius: 3, speed: 0.6, amount: 0.8 },
      { type: "fall", id: "fall-1", name: "Waterfall 1", lip: [{ x: 0, y: 0 }, { x: 4, y: 0 }], level: 3, drop: 2, flow: 40, side: "left", style: "sheet" }]);
    fireEvent.click(screen.getByTestId("flow-row-flow-1"));
    fireEvent.change(screen.getByLabelText("Point 2 X"), { target: { value: "6.5" } });
    fireEvent.change(screen.getByLabelText("Point 2 height"), { target: { value: "1.2" } });
    expect(flowsOf(state.waterFeatures)[0].path[1]).toEqual({ x: 6.5, y: 0, level: 1.2 });
    fireEvent.click(screen.getByLabelText("Remove point 3")); expect(flowsOf(state.waterFeatures)[0].path.length).toBe(2);
    expect(screen.getByLabelText("Remove point 1").disabled).toBe(true);                     // a stream keeps two points
    fireEvent.click(screen.getByTestId("flow-row-fall-1"));
    fireEvent.change(screen.getByLabelText("Point 2 Y"), { target: { value: "-1.5" } });
    expect(fallsOf(state.waterFeatures)[0].lip).toEqual([{ x: 0, y: 0 }, { x: 4, y: -1.5 }]);
    expect(screen.queryByLabelText("Point 1 height")).toBeNull();                            // the edge of a fall has one height
  });
});
