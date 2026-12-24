// @vitest-environment jsdom
/**
 * The 3D editor's tools on shapes and models: the Size tool (R), the grid (G), framing (F), adding
 * from the Library. The real SceneEditor and SceneGraph, with no renderer.
 */
import { describe, it, expect, beforeEach } from "vitest";
import * as THREE from "three";
import { SceneGraph, NODE_TYPES, __resetIds } from "../sceneGraph";
import { SceneEditor, scaledBy } from "../sceneEditor";
import { TOOLS, matchShortcut } from "../editorSnapping";
import { shapeSpec } from "../../shapes";

beforeEach(() => __resetIds());

function makeEditor({ source = null } = {}) {
  const graph = new SceneGraph(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  camera.position.set(0, 30, 40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const editor = new SceneEditor({ THREE, scene, camera, renderer: null, canvas: document.createElement("canvas"), graph });
  if (source) editor.attachViewportSource(source);
  editor.setEnabled(true);
  return { editor, graph, camera, scene };
}
/** One drag of a gizmo handle, the way the pointer handlers run it. */
function drag(editor, results) {
  editor._dragCheckpointed = false;
  editor._dragStart = editor._snapshotStarts();
  for (const res of results) editor._applyDrag(res);
  editor._dragStart = null;
}
const key = (k, extra = {}) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, ...extra }));

describe("Size tool", () => {
  it("R picks it, W and E leave it; the shortcut list names it", () => {
    const { editor } = makeEditor();
    expect(matchShortcut({ key: "r" })).toBe("tool:scale");
    key("r");
    expect(editor.tool).toBe(TOOLS.SCALE);
    expect(editor.gizmo.scaleGroup.visible).toBe(true);
    key("w");
    expect(editor.tool).toBe(TOOLS.MOVE);
    expect(editor.command("tool:scale")).toBe(true);
    expect(editor.tool).toBe(TOOLS.SCALE);
    editor.dispose();
  });

  it("on a shape it changes the sizes in metres and leaves the scale alone; one undo takes the drag back", () => {
    const { editor, graph } = makeEditor();
    const box = graph.add({ ...shapeSpec("box", 1), props: { primitive: { kind: "box", width: 2, depth: 1, height: 1 } } });
    graph.select([box.id]);
    editor.setTool(TOOLS.SCALE);
    drag(editor, [{ type: "scale", axis: "x", factor: 1.2 }, { type: "scale", axis: "x", factor: 1.5 }]);
    // Each step of the drag starts from where the drag began, not from the last step.
    expect(graph.get(box.id).props.primitive).toEqual({ kind: "box", width: 3, depth: 1, height: 1 });
    expect(graph.get(box.id).transform.scale).toBe(1);
    drag(editor, [{ type: "scale", axis: "xyz", factor: 2 }]);
    expect(graph.get(box.id).props.primitive).toEqual({ kind: "box", width: 6, depth: 2, height: 2 });
    // SHIFT: the size lands on the 10 cm raster (the unrounded factor is used, then the size is rounded).
    drag(editor, [{ type: "scale", axis: "y", factor: 1.3, rawFactor: 1.2749, snap: true }]);
    expect(graph.get(box.id).props.primitive.height).toBeCloseTo(2.5, 9);
    expect(editor.history.state().canUndo).toBe(true);
    editor.undo();
    expect(graph.get(box.id).props.primitive.height).toBe(2);
    editor.undo(); editor.undo();
    expect(graph.get(box.id).props.primitive).toEqual({ kind: "box", width: 2, depth: 1, height: 1 });
    editor.dispose();
  });

  it("on a model file it changes the scale, one side or all; a locked one stays", () => {
    const { editor, graph } = makeEditor();
    const tree = graph.add({ type: NODE_TYPES.MODEL, scale: 1.2, props: { assetId: "venue:tree-common-1" } });
    const fixed = graph.add({ type: NODE_TYPES.MODEL, locked: true, props: { assetId: "venue:tree-common-1" } });
    graph.select([tree.id, fixed.id]);
    editor.setTool(TOOLS.SCALE);
    drag(editor, [{ type: "scale", axis: "xyz", factor: 2 }]);
    expect(graph.get(tree.id).transform.scale).toBe(2.4);
    expect(graph.get(fixed.id).transform.scale).toBe(1);
    drag(editor, [{ type: "scale", axis: "y", factor: 0.5 }]);
    expect(graph.get(tree.id).transform.scale).toEqual({ x: 2.4, y: 1.2, z: 2.4 });
    expect(scaledBy({ x: 1, y: 2, z: 1 }, "y", 0.5)).toBe(1);   // even again: one number, as old files have it
    expect(scaledBy(undefined, "x", 3)).toEqual({ x: 3, y: 1, z: 1 });
    editor.dispose();
  });

  it("does not resize a nozzle or a light, and shows no size gizmo on one", () => {
    const { editor, graph } = makeEditor();
    const jet = graph.add({ type: NODE_TYPES.NOZZLE, position: { x: 1, y: 0, z: 1 } });
    graph.select([jet.id]);
    editor.setTool(TOOLS.SCALE);
    editor._updateGizmo();
    expect(editor.gizmo.root.visible).toBe(false);
    drag(editor, [{ type: "scale", axis: "xyz", factor: 3 }]);
    expect(graph.get(jet.id).transform.scale).toBe(1);
    expect(editor.canResize(jet.id)).toBe(false);
    editor.setTool(TOOLS.MOVE);
    editor._updateGizmo();
    expect(editor.gizmo.root.visible).toBe(true);
    editor.dispose();
  });

  it("the gizmo lies along the selected object's own sides", () => {
    const { editor, graph } = makeEditor();
    const wall = graph.add({ ...shapeSpec("wall", 1), rotation: { y: 90 } });
    graph.select([wall.id]);
    editor.setTool(TOOLS.SCALE);
    editor._updateGizmo();
    const x = new THREE.Vector3(1, 0, 0).applyQuaternion(editor.gizmo.root.quaternion);
    expect(x.x).toBeCloseTo(0, 6);
    expect(x.z).toBeCloseTo(-1, 6);
    editor.dispose();
  });
});

describe("grid (G) and framing (F)", () => {
  it("G hides and shows the editor's grid and the floor grid of an empty site", () => {
    const calls = [], { editor } = makeEditor({ source: { setFloorGrid: (on) => calls.push(on) } });
    const grid = () => editor.workGroup.children.find((o) => o.name === "editor-grid");
    expect(grid().visible).toBe(true);
    expect(matchShortcut({ key: "g" })).toBe("view:grid");
    key("g");
    expect(grid().visible).toBe(false);
    expect(calls).toEqual([false]);
    // Leaving and entering edit mode keeps the choice.
    editor.setEnabled(false); editor.setEnabled(true);
    expect(grid().visible).toBe(false);
    expect(editor.command("view:grid")).toBe(true);
    expect(grid().visible).toBe(true);
    expect(calls).toEqual([false, true]);
    editor.dispose();
  });

  it("a scene without a floor grid still toggles the editor's grid", () => {
    const { editor } = makeEditor({ source: {} });
    expect(editor.setGridVisible(false)).toBe(false);
    expect(editor.workGroup.children.find((o) => o.name === "editor-grid").visible).toBe(false);
    editor.dispose();
  });

  it("F with nothing selected frames shapes and placed models at their real size, not only pools and fixtures", () => {
    const { editor, graph, camera } = makeEditor();
    expect(editor.frameDesign()).toBe(false);                   // an empty site: nothing to frame
    graph.add({ type: NODE_TYPES.NOZZLE, position: { x: 0, y: 0, z: 0 } });
    graph.add({ type: NODE_TYPES.MODEL, position: { x: 40, y: 0, z: 0 }, props: { primitive: { kind: "box", width: 10, depth: 2, height: 20 } } });
    graph.add({ id: "venue-building-0", type: NODE_TYPES.MODEL, position: { x: -300, y: 0, z: 0 }, props: { assetId: "venue:building-large" } });   // a stand-in of an old project
    graph.add({ type: NODE_TYPES.MODEL, visible: false, position: { x: 500, y: 0, z: 0 }, props: { primitive: { kind: "box" } } });
    expect(editor._designBox()).toEqual({ min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } });   // the grid still sizes itself on the fountain
    const box = editor._designBox({ models: true });
    expect(box.min).toEqual({ x: 0, y: 0, z: -1 });
    expect(box.max).toEqual({ x: 45, y: 20, z: 1 });
    key("f");
    expect(editor.focus.toArray()).toEqual([22.5, 10, 0]);
    expect(camera.position.distanceTo(editor.focus)).toBeGreaterThan(20);
    editor.dispose();
  });

  it("F on a selected shape frames the whole shape; a drawn model gives its real outline", () => {
    const drawn = new THREE.Mesh(new THREE.BoxGeometry(4, 12, 4));
    drawn.position.set(10, 6, 0); drawn.userData.nodeId = "tower";
    const { editor, graph } = makeEditor({ source: { flowSurfaces: () => [drawn] } });
    graph.add({ id: "tower", type: NODE_TYPES.MODEL, position: { x: 10, y: 0, z: 0 }, props: { assetId: "custom:tower" } });
    const wall = graph.add({ ...shapeSpec("wall", 1), position: { x: -20, y: 0, z: 0 }, rotation: { y: 90 } });
    graph.select(["tower"]);
    editor.focusSelection();
    expect(editor.focus.toArray()).toEqual([10, 6, 0]);
    graph.select([wall.id]);
    editor.focusSelection();
    expect(editor.focus.x).toBeCloseTo(-20, 6);
    expect(editor.focus.y).toBeCloseTo(1.2, 6);                 // half of the wall's 2.4 m
    editor.dispose();
  });
});

describe("adding from the Library and typing", () => {
  it("a double-click adds the shape where the view looks, selected; the next one goes beside it", () => {
    const { editor, graph } = makeEditor();
    editor.focus.set(3.04, 1.2, -2);
    const a = editor.addAtFocus(shapeSpec("box", 1));
    expect(a.transform.position).toEqual({ x: 3, y: 0, z: -2 });
    expect(graph.selected()).toEqual([a.id]);
    const b = editor.addAtFocus(shapeSpec("box", 2));
    expect(b.transform.position).toEqual({ x: 4, y: 0, z: -2 });
    expect(graph.selected()).toEqual([b.id]);
    expect(editor.addAtFocus(null)).toBeNull();
    editor.undo();
    expect(graph.get(b.id)).toBeNull();
    editor.dispose();
  });

  it("shortcuts work right after a slider or a colour swatch was used, but never while text is typed", () => {
    const { editor } = makeEditor();
    const fire = (type, tag = "input") => { const el = document.createElement(tag); if (type) el.type = type; document.body.appendChild(el); el.dispatchEvent(new KeyboardEvent("keydown", { key: "r", bubbles: true })); el.remove(); };
    fire("text"); expect(editor.tool).toBe(TOOLS.MOVE);
    fire("number"); expect(editor.tool).toBe(TOOLS.MOVE);
    fire(null, "textarea"); expect(editor.tool).toBe(TOOLS.MOVE);
    fire("range"); expect(editor.tool).toBe(TOOLS.SCALE);
    editor.setTool(TOOLS.MOVE);
    fire("color"); expect(editor.tool).toBe(TOOLS.SCALE);
    editor.dispose();
  });
});
