// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import LightPanel from "../LightPanel";
import { LightTool } from "../../lightTool";
import { SceneGraph } from "../../sceneGraph";
import { LIGHT_KINDS } from "../../../../../engineering/lightDesign";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React;

function setup() {
  const graph = new SceneGraph(), listeners = new Set();
  const editor = { graph, pick: null, beginSurfacePick(h) { editor.pick = h; }, endSurfacePick() { editor.pick = null; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    placeNode(spec, { groupId, groupName } = {}) { const parentId = groupId ? (graph.get(groupId) || graph.add({ id: groupId, type: "group", name: groupName })).id : undefined; return graph.add({ ...spec, parentId }); },
    setNodeName: (id, name) => graph.setName(id, name), setNodeProps: (id, patch) => graph.setProps(id, patch), setNodeTransform: (id, patch) => graph.setTransform(id, patch),
    deleteSelection() { for (const id of graph.selected()) graph.remove(id); graph.clearSelection(); } };
  const scene = { preview: null, lux: null, setLightPreview(m) { scene.preview = m; }, setLuxView(v) { scene.lux = v; }, luxAt: () => ({ lux: 42, rgb: [42, 42, 42] }) };
  const tool = new LightTool({ editor, scene });
  render(<LightPanel tool={tool} onClose={() => {}} />);
  return { tool, editor, scene };
}
const field = (id) => within(screen.getByTestId(`num-${id}`)).getByRole("spinbutton");
const type = (id, value) => fireEvent.change(field(id), { target: { value: String(value) } });

afterEach(cleanup);

describe("light panel", () => {
  it("offers every kind of light, shows the lights as designed, and places one by clicks", () => {
    const { tool, editor, scene } = setup();
    for (const k of LIGHT_KINDS) expect(screen.getByTestId(`light-add-${k.key}`)).toBeTruthy();
    expect(scene.preview).toBe("design");
    fireEvent.click(screen.getByTestId("light-add-flood"));
    expect(screen.getByTestId("light-placing").textContent).toMatch(/Click where a light goes/);
    act(() => { editor.pick.onPoint({ x: 0, y: 0, z: 0, normal: { x: 0, y: 1, z: 0 } }); });
    expect(screen.getByTestId("light-placing").textContent).toMatch(/Now click what this light should light/);
    act(() => { editor.pick.onPoint({ x: 0, y: 5, z: 8 }); });
    expect(screen.getByTestId("light-totals").textContent).toMatch(/1 LIGHTS · 144 W · 12,000 lm/);
    fireEvent.click(screen.getByTestId("light-done"));
    expect(tool.mode).toBeNull();
  });

  it("every number of the selected light can be typed", () => {
    const { tool } = setup();
    act(() => { tool.start("spot"); tool.point({ x: 1, y: 0, z: 1, normal: { x: 0, y: 1, z: 0 } }); tool.point({ x: 1, y: 3, z: 6 }); tool.cancel(); });
    const id = tool.lights()[0].id;
    fireEvent.click(screen.getByTestId(`light-row-${id}`));
    expect(screen.getByTestId("light-settings")).toBeTruthy();
    type("light-lumens", 8000); type("light-watts", 80); type("light-dimmer", 50); type("light-beam", 20);
    type("light-soft", 0.4); type("light-tilt", 60); type("light-pan", -30); type("light-height", 2.5);
    expect(tool.lights()[0]).toMatchObject({ lumens: 8000, watts: 80, dimmer: 0.5, beamDeg: 20, softness: 0.4, aimDeg: 60, aimAzimuthDeg: -30, height: 2.5 });
    fireEvent.click(screen.getByText("Oval"));
    expect(tool.lights()[0].beam2Deg).toBe(7);
    type("light-beam2", 12); expect(tool.lights()[0].beam2Deg).toBe(12);
    fireEvent.click(screen.getByTestId("light-white-2700"));
    expect(tool.lights()[0].colorTempK).toBe(2700);
    expect(screen.getByTestId("light-readout").textContent).toMatch(/Peak .* cd/);
    fireEvent.click(screen.getByTestId("light-delete"));
    expect(tool.lights()).toHaveLength(0);
  });

  it("lux view with its legend, and the meter with a target", () => {
    const { tool, editor, scene } = setup();
    fireEvent.click(screen.getByTestId("lux-view"));
    expect(scene.lux).toMatchObject({ on: true, maxLux: 500 });
    expect(screen.getByTestId("lux-legend").textContent).toMatch(/500/);
    type("lux-max", 200); expect(scene.lux.maxLux).toBe(200);
    fireEvent.change(screen.getByTestId("lux-target"), { target: { value: "path" } });
    fireEvent.click(screen.getByTestId("lux-meter"));
    act(() => { editor.pick.onPoint({ x: 2, y: 0, z: 3, normal: { x: 0, y: 1, z: 0 } }); });
    expect(screen.getByTestId("lux-readings").textContent).toMatch(/42 lx · very bright/);
    expect(tool.readings).toHaveLength(1);
  });
});
