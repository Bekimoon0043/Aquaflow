// @vitest-environment jsdom
// The Library, the Inspector and the toolbar of the 3D workspace, on shapes and placed models.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import React from "react";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import * as THREE from "three";
import { SceneGraph, NODE_TYPES, __resetIds } from "../../sceneGraph";
import { SceneEditor } from "../../sceneEditor";
import { TOOLS } from "../../editorSnapping";
import { shapeSpec } from "../../../shapes";
import { EditorToolbar, Inspector, LibraryPalette, ShortcutHint, useLibraryDrop } from "../workspaceUI";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React;

function makeEditor() {
  const graph = new SceneGraph(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 500);
  camera.position.set(0, 30, 40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const canvas = document.createElement("canvas");
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 });
  const editor = new SceneEditor({ THREE, scene, camera, renderer: null, canvas, graph });
  editor.setEnabled(true);
  return { editor, graph };
}
const type = (label, value) => { const input = screen.getByLabelText(label); fireEvent.change(input, { target: { value } }); fireEvent.blur(input); };

let studio;
beforeEach(() => { __resetIds(); studio = makeEditor(); });
afterEach(() => { cleanup(); studio.editor.dispose(); });

describe("Library", () => {
  it("offers importing a model whatever category is open, also the first one a new user sees", async () => {
    await act(async () => { render(<LibraryPalette editor={studio.editor} />); });
    // The default category (Nozzles) used to hide the import buttons.
    expect(screen.getByText("Small jet")).toBeTruthy();
    expect(screen.getByTestId("import-files").textContent).toMatch(/Import 3D model/);
    expect(screen.getByTestId("import-folder")).toBeTruthy();
    expect(screen.getByTestId("import-drop")).toBeTruthy();
    for (const name of ["Lighting", "Hydraulics", "Shapes", "People", "Landscaping", "Buildings", "Imported"]) {
      fireEvent.click(screen.getByRole("button", { name }));
      expect(screen.getByTestId("import-files")).toBeTruthy();
    }
  });

  it("has a Shapes category: seven shapes, each with a plain hint, dragged or double-clicked in", async () => {
    await act(async () => { render(<LibraryPalette editor={studio.editor} />); });
    fireEvent.click(screen.getByRole("button", { name: "Shapes" }));
    const labels = ["box", "slab", "wall", "cylinder", "sphere", "cone", "stairs"].map((kind) => screen.getByTestId(`shape-${kind}`).textContent);
    expect(labels).toEqual(["Box", "Slab", "Wall", "Column", "Ball", "Cone", "Stairs"]);
    expect(screen.getByTestId("shape-stairs").title).toMatch(/steps/i);
    expect(screen.getByText(/type its size in metres/i)).toBeTruthy();

    // Drag: the kind travels with the drag.
    const sent = {};
    fireEvent.dragStart(screen.getByTestId("shape-wall"), { dataTransfer: { setData: (k, v) => { sent[k] = v; } } });
    expect(sent).toEqual({ "text/aquaflow-shape": "wall" });

    // Double-click: it stands where the view looks, selected, named by its count.
    fireEvent.doubleClick(screen.getByTestId("shape-box"));
    fireEvent.doubleClick(screen.getByTestId("shape-box"));
    const nodes = [...studio.graph.nodes.values()];
    expect(nodes.map((n) => n.name)).toEqual(["Box 1", "Box 2"]);
    expect(nodes[0].props.primitive).toEqual({ kind: "box", width: 1, depth: 1, height: 1 });
    expect(studio.graph.selected()).toEqual([nodes[1].id]);
  });

  it("a shape dropped on the 3D view lands on the ground under the pointer", () => {
    const { result } = renderHook(() => useLibraryDrop(studio.editor));
    const data = { "text/aquaflow-shape": "cylinder" };
    const event = (extra = {}) => ({ clientX: 400, clientY: 300, preventDefault() { this.prevented = true; }, dataTransfer: { types: Object.keys(data), getData: (k) => data[k] || "", dropEffect: "" }, ...extra });
    const over = event(); result.current.onDragOver(over);
    expect(over.prevented).toBe(true);
    result.current.onDrop(event());
    const [node] = [...studio.graph.nodes.values()];
    expect(node.name).toBe("Column 1");
    expect(node.type).toBe(NODE_TYPES.MODEL);
    expect(node.props.primitive.kind).toBe("cylinder");
    expect(node.transform.position.y).toBe(0);
    expect(Math.abs(node.transform.position.x)).toBeLessThan(1e-6);   // the middle of the view looks at the origin
    expect(studio.graph.selected()).toEqual([node.id]);
  });
});

describe("Inspector: a shape", () => {
  it("shows the sizes of its kind in metres and writes what is typed", () => {
    const wall = studio.graph.add(shapeSpec("wall", 1));
    studio.graph.select([wall.id]);
    render(<Inspector editor={studio.editor} />);
    expect(screen.getByTestId("shape-section").textContent).toMatch(/Wall · size/);
    expect(screen.getByLabelText("Wall Length").value).toBe("4");
    expect(screen.getByLabelText("Wall Height").value).toBe("2.4");
    expect(screen.getByLabelText("Wall Thickness").value).toBe("0.2");
    type("Wall Length", "7.5");
    expect(studio.graph.get(wall.id).props.primitive).toEqual({ kind: "wall", length: 7.5, height: 2.4, thickness: 0.2 });
    type("Wall Height", "nonsense");                             // not a number: nothing changes
    type("Wall Thickness", "-1");                                // not a size: nothing changes
    expect(studio.graph.get(wall.id).props.primitive).toEqual({ kind: "wall", length: 7.5, height: 2.4, thickness: 0.2 });
    expect(screen.getByTestId("shape-section").textContent).toMatch(/7\.50 × 0\.20 m on the ground, 2\.40 m high/);
  });

  it("stairs: width, step height, step depth and a whole number of steps", () => {
    const stairs = studio.graph.add(shapeSpec("stairs", 1));
    studio.graph.select([stairs.id]);
    render(<Inspector editor={studio.editor} />);
    type("Stairs Steps", "9.4");
    type("Stairs Step height", "0.15");
    type("Stairs Step depth", "0.32");
    type("Stairs Width", "2");
    expect(studio.graph.get(stairs.id).props.primitive).toEqual({ kind: "stairs", width: 2, rise: 0.15, run: 0.32, steps: 9 });
  });

  it("material: colour, roughness, metal, glow and opacity are kept on the node; Reset takes them off", () => {
    const box = studio.graph.add(shapeSpec("box", 1));
    studio.graph.select([box.id]);
    render(<Inspector editor={studio.editor} />);
    const material = () => studio.graph.get(box.id).props.material;
    expect(screen.getByTestId("material-reset").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Colour"), { target: { value: "#aa3311" } });
    fireEvent.change(screen.getByLabelText("Roughness"), { target: { value: "0.25" } });
    fireEvent.change(screen.getByLabelText("Metal"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Opacity"), { target: { value: "0.5" } });
    expect(material()).toEqual({ color: "#aa3311", roughness: 0.25, metalness: 1, opacity: 0.5 });
    // Picking a glow colour switches the glow on; its slider sets how strong.
    fireEvent.change(screen.getByLabelText("Glow colour"), { target: { value: "#00ffcc" } });
    expect(material()).toMatchObject({ glow: "#00ffcc", glowStrength: 1 });
    fireEvent.change(screen.getByLabelText("Glow strength"), { target: { value: "3" } });
    expect(material().glowStrength).toBe(3);
    fireEvent.click(screen.getByTestId("material-reset"));
    expect(material()).toBeUndefined();
    // One undo step per kind of edit, so Reset can be taken back.
    act(() => { studio.editor.undo(); });
    expect(material().glowStrength).toBe(3);
  });
});

describe("Inspector: a model file", () => {
  it("changes only what is set, shows the rest as made, and Reset removes the override", () => {
    const tree = studio.graph.add({ type: NODE_TYPES.MODEL, name: "Tree", props: { assetId: "venue:tree-common-1" } });
    studio.graph.select([tree.id]);
    render(<Inspector editor={studio.editor} />);
    expect(screen.queryByTestId("shape-section")).toBeNull();
    expect(screen.getByTestId("material-section").textContent).toMatch(/every surface of this one model/i);
    expect(screen.getByTestId("material-section").textContent).toMatch(/as made/);
    fireEvent.change(screen.getByLabelText("Roughness"), { target: { value: "0.1" } });
    expect(studio.graph.get(tree.id).props.material).toEqual({ roughness: 0.1 });
    // No glow and solid mean "as the model was made": they leave no field behind.
    fireEvent.change(screen.getByLabelText("Glow strength"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Glow strength"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Opacity"), { target: { value: "0.4" } });
    fireEvent.change(screen.getByLabelText("Opacity"), { target: { value: "1" } });
    expect(studio.graph.get(tree.id).props.material).toEqual({ roughness: 0.1 });
    fireEvent.click(screen.getByTestId("material-reset"));
    expect(studio.graph.get(tree.id).props.material).toBeUndefined();
    expect(studio.graph.get(tree.id).props.assetId).toBe("venue:tree-common-1");
  });

  it("scale: three fields; a model keeps its proportions until the box is cleared", () => {
    const tree = studio.graph.add({ type: NODE_TYPES.MODEL, scale: 1.2, props: { assetId: "venue:tree-common-1" } });
    studio.graph.select([tree.id]);
    render(<Inspector editor={studio.editor} />);
    expect(["x", "y", "z"].map((a) => screen.getByLabelText(`scale ${a}`).value)).toEqual(["1.2", "1.2", "1.2"]);
    expect(screen.getByLabelText("Keep proportions").checked).toBe(true);
    type("scale y", "2.4");
    expect(studio.graph.get(tree.id).transform.scale).toBe(2.4);                 // all sides, still one number
    fireEvent.click(screen.getByLabelText("Keep proportions"));
    type("scale y", "4.8");
    expect(studio.graph.get(tree.id).transform.scale).toEqual({ x: 2.4, y: 4.8, z: 2.4 });
    type("scale x", "0");                                                        // nothing: refused
    type("scale z", "-2");
    expect(studio.graph.get(tree.id).transform.scale).toEqual({ x: 2.4, y: 4.8, z: 2.4 });
    fireEvent.click(screen.getByLabelText("Keep proportions"));
    type("scale x", "1.2");                                                      // proportions kept from an uneven scale
    expect(studio.graph.get(tree.id).transform.scale).toEqual({ x: 1.2, y: 2.4, z: 1.2 });
  });

  it("a shape's scale is free per side from the start; a nozzle has no scale", () => {
    const ball = studio.graph.add(shapeSpec("sphere", 1));
    const jet = studio.graph.add({ type: NODE_TYPES.NOZZLE, name: "Jet" });
    studio.graph.select([ball.id]);
    const view = render(<Inspector editor={studio.editor} />);
    expect(screen.getByLabelText("Keep proportions").checked).toBe(false);
    type("scale y", "0.5");
    expect(studio.graph.get(ball.id).transform.scale).toEqual({ x: 1, y: 0.5, z: 1 });
    act(() => { studio.graph.select([jet.id]); });
    view.rerender(<Inspector editor={studio.editor} />);
    expect(screen.queryByTestId("scale-row")).toBeNull();
    expect(screen.queryByTestId("material-section")).toBeNull();
  });
});

describe("toolbar and shortcuts", () => {
  it("has a Size tool and a grid button", () => {
    render(<EditorToolbar editor={studio.editor} />);
    fireEvent.click(screen.getByText(/Size/));
    expect(studio.editor.tool).toBe(TOOLS.SCALE);
    const grid = screen.getByTitle(/floor grid \(G\)/);
    expect(grid.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(grid);
    expect(studio.editor.gridVisible).toBe(false);
    expect(screen.getByTitle(/floor grid \(G\)/).getAttribute("aria-pressed")).toBe("false");
  });

  it("the shortcut list names R and G", () => {
    render(<ShortcutHint />);
    expect(screen.getByText("R")).toBeTruthy();
    expect(screen.getByText(/Size tool/)).toBeTruthy();
    expect(screen.getByText("Toggle grid")).toBeTruthy();
  });
});
