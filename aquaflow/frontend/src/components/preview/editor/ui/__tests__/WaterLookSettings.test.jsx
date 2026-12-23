// @vitest-environment jsdom
// The "How it looks in AquaFlow Render" settings of the water panel: fall and river presets and sliders (waterLooks.js).
import { afterEach, describe, expect, it } from "vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import WaterFlowPanel from "../WaterFlowPanel";
import { WaterFlowTool } from "../../waterFlowTool";
import { SceneGraph } from "../../sceneGraph";
import { flowsOf } from "../../../../../engineering/waterFlow";
import { fallsOf } from "../../../../../engineering/waterFalls";
import { riversOf } from "../../../../../engineering/waterRivers";
import { FALL_LOOK_KEYS, RIVER_LOOK_KEYS } from "../../../../../engineering/waterLooks";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React;

function setup(waterFeatures = []) {
  const state = { geometry: { type: "circle", center: { x: 0, y: 0 }, radius: 5 }, params: {}, poolType: "circle", waterFeatures,
    updateEngineering: (patch) => Object.assign(state, patch) };
  const store = { getState: () => state }, graph = new SceneGraph(), listeners = new Set();
  const editor = { graph, pick: null, beginSurfacePick(h) { editor.pick = h; }, endSurfacePick() { editor.pick = null; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }, placeNode: (spec) => graph.add(spec),
    setNodeName: () => {}, setNodeProps: () => {}, setNodeTransform: () => {}, deleteSelection() {} };
  const tool = new WaterFlowTool({ store, editor });
  const Host = () => { const [, tick] = React.useState(0); React.useEffect(() => tool.subscribe(() => tick((n) => n + 1)), []);
    return <WaterFlowPanel tool={tool} flows={flowsOf(state.waterFeatures)} falls={fallsOf(state.waterFeatures)} rivers={riversOf(state.waterFeatures)} onClose={() => {}} />; };
  render(<Host />);
  return { tool, state };
}
const FALL = { type: "fall", id: "fall-1", name: "Waterfall 1", lip: [{ x: 0, y: 0 }, { x: 4, y: 0 }], level: 3, drop: 2, flow: 40, side: "left", style: "sheet" };
const RIVER = { type: "river", id: "river-1", name: "River 1", path: [{ x: 0, y: 0, level: 2, width: 3 }, { x: 10, y: 0, level: 1.9, width: 3 }, { x: 20, y: 0, level: 0.4, width: 3 }], depth: 0.35, speed: 0.8 };
const slider = (key) => within(screen.getByTestId(`look-${key}`)).getByRole("slider");

afterEach(cleanup);

describe("fall look settings", () => {
  it("shows every setting at its default and saves nothing until one is moved", () => {
    const { state } = setup([FALL]);
    fireEvent.click(screen.getByTestId("flow-row-fall-1"));
    const box = screen.getByTestId("fall-look");
    expect(box.textContent).toMatch(/Rock gaps/); expect(box.textContent).toMatch(/automatic/); expect(box.textContent).toMatch(/Glassy lip/);
    expect(box.textContent).toMatch(/how much of the lip is dry rock between columns/i);
    expect(screen.getByTestId("fall-look-preset").value).toBe("natural");
    for (const k of FALL_LOOK_KEYS) expect(k in fallsOf(state.waterFeatures)[0]).toBe(false);
    fireEvent.change(slider("veils"), { target: { value: "1.6" } });
    expect(fallsOf(state.waterFeatures)[0].veils).toBe(1.6);
    expect(screen.getByTestId("fall-look-preset").value).toBe("");   // your own settings
    fireEvent.click(screen.getByRole("button", { name: "Spray veils: back to default" }));
    expect("veils" in fallsOf(state.waterFeatures)[0]).toBe(false);
  });
  it("rock gaps: automatic until set, then a slider; back to automatic takes the key out", () => {
    const { state } = setup([FALL]);
    fireEvent.click(screen.getByTestId("flow-row-fall-1"));
    fireEvent.click(screen.getByRole("button", { name: "Rock gaps: set it" }));
    expect(fallsOf(state.waterFeatures)[0].columns).toBe(0.3);
    fireEvent.change(slider("columns"), { target: { value: "0.8" } }); expect(fallsOf(state.waterFeatures)[0].columns).toBe(0.8);
    fireEvent.click(screen.getByRole("button", { name: "Rock gaps: back to automatic" }));
    expect("columns" in fallsOf(state.waterFeatures)[0]).toBe(false);
  });
  it("a preset sets the five settings; Natural takes them all out again", () => {
    const { state } = setup([FALL]);
    fireEvent.click(screen.getByTestId("flow-row-fall-1"));
    fireEvent.change(screen.getByTestId("fall-look-preset"), { target: { value: "rocky" } });
    expect(fallsOf(state.waterFeatures)[0]).toMatchObject({ columns: 0.7, glassyLip: 0.5, veils: 1.4, footFoam: 1.4, footMist: 1.5 });
    expect(screen.getByTestId("fall-look-preset").value).toBe("rocky");
    fireEvent.change(screen.getByTestId("fall-look-preset"), { target: { value: "silky" } });
    expect(fallsOf(state.waterFeatures)[0]).toMatchObject({ columns: 0, glassyLip: 1.8, veils: 0.4 });
    fireEvent.change(screen.getByTestId("fall-look-preset"), { target: { value: "natural" } });
    const f = fallsOf(state.waterFeatures)[0]; for (const k of FALL_LOOK_KEYS) expect(k in f).toBe(false);
    expect(f).toMatchObject({ drop: 2, flow: 40, style: "sheet" });   // the rest of the fall is untouched
    expect(JSON.parse(JSON.stringify(state.waterFeatures[0]))).toEqual(JSON.parse(JSON.stringify(fallsOf([FALL])[0])));
  });
});

describe("river look settings", () => {
  it("a kind of river sets its speed, white water and wakes; the sliders fine-tune them", () => {
    const { state } = setup([RIVER]);
    fireEvent.click(screen.getByTestId("flow-row-river-1"));
    const river = () => riversOf(state.waterFeatures)[0];
    expect(screen.getByTestId("river-look-preset").value).toBe("flowing");
    for (const k of RIVER_LOOK_KEYS) expect(k in river()).toBe(false);
    fireEvent.change(screen.getByTestId("river-look-preset"), { target: { value: "rapids" } });
    expect(river()).toMatchObject({ speed: 1.6, whiteWater: 1.4, stoneFoam: 1.4, wakes: 1.5 });
    fireEvent.change(slider("wakes"), { target: { value: "0.2" } }); expect(river().wakes).toBe(0.2);
    expect(screen.getByTestId("river-look-preset").value).toBe("");
    fireEvent.change(screen.getByTestId("river-look-preset"), { target: { value: "flowing" } });
    expect(river().speed).toBe(0.8); for (const k of RIVER_LOOK_KEYS) expect(k in river()).toBe(false);
  });
  it("a river with a fall shows the fall settings for its steps", () => {
    const { state } = setup([{ ...RIVER, path: RIVER.path.map((p, i) => (i === 1 ? { ...p, drop: 1.5 } : p)) }]);
    fireEvent.click(screen.getByTestId("flow-row-river-1"));
    expect(screen.getByTestId("fall-look").textContent).toMatch(/fall looks/);
    fireEvent.change(screen.getByTestId("fall-look-preset"), { target: { value: "veil" } });
    expect(riversOf(state.waterFeatures)[0]).toMatchObject({ columns: 0.5, veils: 1.7 });
  });
  it("without a fall there are no fall settings", () => {
    setup([RIVER]); fireEvent.click(screen.getByTestId("flow-row-river-1"));
    expect(screen.queryByTestId("fall-look")).toBeNull();
  });
});
