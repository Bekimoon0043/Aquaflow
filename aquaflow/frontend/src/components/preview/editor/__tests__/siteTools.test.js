// The pool and ground tools of the 3D view (editor/siteTools.js): clicks on the site become a pool or a
// piece of ground in the project, edits by numbers change it, and every change is one step of the undo
// history shared with the 2D designer.
import { describe, it, expect, beforeEach } from "vitest";
import useEngineeringStore from "../../../../store/engineeringStore";
import { DraftingHistory } from "../../../../engineering/drafting/commands";
import { poolCenter } from "../../../../engineering/geometryContract";
import { createStoreSceneHistory } from "../engineeringDraftingBridge";
import { PoolTool, GroundTool, GROUND_KINDS, snapPlan } from "../siteTools";
import { draftRing } from "../siteDraftLayer";

const st = () => useEngineeringStore.getState();
/** An editor that only remembers the pick it was asked for, and a layer that remembers what it was told to draw. */
const fakes = () => {
  const editor = { pick: null, beginSurfacePick(h) { this.pick = h; }, endSurfacePick() { this.pick = null; } };
  const layer = { draft: null, selected: null, setDraft(d) { this.draft = d; }, setSelected(r) { this.selected = r; } };
  return { editor, layer };
};
const make = (Tool) => {
  const { editor, layer } = fakes(), history = new DraftingHistory();
  const tool = new Tool({ store: useEngineeringStore, editor, layer, history, keys: null });
  const undo = createStoreSceneHistory(useEngineeringStore, { history });
  return { tool, editor, layer, history, undo };
};
const jet = (id, x, y) => ({ id, type: "nozzle_vertical_jet", x, y, z: 0, engineering: { jetHeightM: 3 } });

beforeEach(() => st().resetProject());

describe("snapping", () => {
  it("clicks land on the 1 m grid, with Shift on 10 cm", () => {
    expect(snapPlan({ x: 24.6, y: 10.4 })).toEqual({ x: 25, y: 10 });
    expect(snapPlan({ x: 24.64, y: 10.36 }, true)).toEqual({ x: 24.6, y: 10.4 });
  });
});

describe("pool tool", () => {
  it("round pool: the centre, then the rim; the pool is where it was drawn", () => {
    const { tool, editor, layer } = make(PoolTool);
    tool.start("circle");
    expect(editor.pick).toBeTruthy();
    editor.pick.onPoint({ x: 25.2, z: 9.8 }, {});
    editor.pick.onMove({ x: 28.3, z: 10.1 });
    expect(tool.readout()).toBe("radius 3 m");
    expect(layer.draft.shape).toBe("circle"); expect(layer.draft.radius).toBe(3);
    expect(draftRing(layer.draft)).toHaveLength(72);
    editor.pick.onPoint({ x: 30.1, z: 10.2 }, {});
    expect(tool.drawing).toBeNull(); expect(editor.pick).toBeNull(); expect(layer.draft).toBeNull();
    expect(st().geometry).toEqual({ type: "circle", center: { x: 25, y: 10 }, radius: 5 });
    expect(st().poolType).toBe("circular");
    expect(st().params).toMatchObject({ radius: 5, siteOrigin: true });
    expect(st().basins).toHaveLength(1);
    expect(poolCenter(st().geometry, st().params, st().poolType)).toEqual({ cx: 0, cy: 0 });   // nothing moved
    // the new pool is open in the panel, its outline marked in the view
    expect(tool.selectedId).toBe(st().basins[0].id);
    expect(layer.selected[0].length).toBeGreaterThan(16);
    expect(tool.pools()[0]).toMatchObject({ kind: "circle", x: 25, y: 10, radius: 5 });
  });

  it("a second pool is a second basin; a rectangle takes two corners", () => {
    const { tool, editor } = make(PoolTool);
    tool.start("circle"); editor.pick.onPoint({ x: 0, z: 0 }, {}); editor.pick.onPoint({ x: 4, z: 0 }, {});
    tool.start("rect"); editor.pick.onPoint({ x: 10, z: -3 }, {}); editor.pick.onMove({ x: 18.2, z: 3.1 });
    expect(tool.readout()).toBe("8 × 6 m");
    editor.pick.onPoint({ x: 18.2, z: 3.1 }, {});
    expect(st().basins).toHaveLength(2);
    expect(st().geometry.type).toBe("circle");                    // the first pool is untouched
    expect(st().basins[1].outer).toEqual([{ x: 10, y: -3 }, { x: 18, y: -3 }, { x: 18, y: 3 }, { x: 10, y: 3 }]);
    expect(tool.pools().map((p) => p.kind)).toEqual(["circle", "rect"]);
  });

  it("outline: corners in turn; Backspace takes one back, a double click closes, Esc cancels", () => {
    const { tool, editor } = make(PoolTool);
    tool.start("outline");
    for (const p of [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 9, z: 9 }]) editor.pick.onPoint(p, {});
    expect(editor.pick.onKey("Backspace")).toBe(true);
    expect(tool.drawing.points).toHaveLength(2);
    expect(tool.canFinish()).toBe(false);
    editor.pick.onPoint({ x: 6, z: 4 }, {}); editor.pick.onPoint({ x: 0, z: 4 }, {});
    editor.pick.onPoint({ x: 0, z: 4 }, { double: true });        // the second click of the double click
    expect(st().geometry.type).toBe("freeform");
    expect(st().geometry.points).toEqual([{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 4 }, { x: 0, y: 4 }]);
    tool.start("outline"); editor.pick.onPoint({ x: 20, z: 20 }, {});
    expect(editor.pick.onKey("Escape")).toBe(true);
    expect(tool.drawing).toBeNull(); expect(st().basins).toHaveLength(1);
    // Enter closes an outline too
    tool.start("outline");
    for (const p of [{ x: 20, z: 0 }, { x: 26, z: 0 }, { x: 26, z: 5 }]) editor.pick.onPoint(p, {});
    editor.pick.onKey("Enter");
    expect(st().basins).toHaveLength(2);
  });

  it("Shift snaps a click to 10 cm; a shape too small is not made and the panel says why", () => {
    const { tool, editor } = make(PoolTool);
    tool.start("rect");
    editor.pick.onPoint({ x: 1.04, z: 2.06 }, { shift: true }); editor.pick.onPoint({ x: 1.14, z: 6 }, { shift: true });
    expect(st().geometry).toBeNull();
    expect(tool.message).toMatch(/Too small/);
    tool.start("rect");
    editor.pick.onPoint({ x: 1.04, z: 2.06 }, { shift: true }); editor.pick.onPoint({ x: 3.33, z: 6.18 }, { shift: true });
    expect(st().geometry.points[0]).toEqual({ x: 1, y: 2.1 }); expect(st().geometry.points[2]).toEqual({ x: 3.3, y: 6.2 });
  });

  it("edits by numbers: radius, levels, clear water", () => {
    const { tool, editor } = make(PoolTool);
    tool.start("circle"); editor.pick.onPoint({ x: 25, z: 10 }, {}); editor.pick.onPoint({ x: 30, z: 10 }, {});
    const id = tool.selectedId;
    tool.update(id, { radius: 6.5 });
    expect(st().geometry.radius).toBe(6.5); expect(st().params.radius).toBe(6.5);
    tool.update(id, { floorLevel: -1.2 }); tool.update(id, { wallHeight: 1.5 }); tool.update(id, { waterLevel: 0.3 }); tool.update(id, { clearWater: "on" });
    expect(st().basins[0]).toMatchObject({ floorLevel: -1.2, wallHeight: 1.5, waterLevel: 0.3, clearWater: true });
    expect(st().geometry).toMatchObject({ floorLevel: -1.2, wallHeight: 1.5 });     // the classic 3D view reads these
    tool.update(id, { clearWater: "auto" }); tool.update(id, { floorLevel: null });
    expect("clearWater" in st().basins[0]).toBe(false); expect("floorLevel" in st().basins[0]).toBe(false);
  });

  it("moving a pool by its position takes the fixtures standing in it along, as one undo step", () => {
    const { tool, editor, undo } = make(PoolTool);
    tool.start("circle"); editor.pick.onPoint({ x: 25, z: 10 }, {}); editor.pick.onPoint({ x: 30, z: 10 }, {});
    st().updateEngineering({ fixtures: [jet("in-1", 24, 10), jet("in-2", 26, 11), jet("out", 40, 10)] });
    const id = tool.selectedId;
    tool.update(id, { x: 12 });
    expect(st().geometry.center).toEqual({ x: 12, y: 10 });
    expect(st().fixtures.map((f) => [f.id, f.x, f.y])).toEqual([["in-1", 11, 10], ["in-2", 13, 11], ["out", 40, 10]]);
    expect(tool.moved).toEqual({ id, fixtures: 2 });
    expect(undo.undo()).toBe(true);
    expect(st().geometry.center).toEqual({ x: 25, y: 10 });
    expect(st().fixtures.map((f) => [f.id, f.x, f.y])).toEqual([["in-1", 24, 10], ["in-2", 26, 11], ["out", 40, 10]]);
    expect(undo.redo()).toBe(true);
    expect(st().geometry.center).toEqual({ x: 12, y: 10 });
    expect(st().fixtures[0].x).toBe(11);
  });

  it("undo takes a typed radius back, then the pool itself; redo brings both back", () => {
    const { tool, editor, undo, history } = make(PoolTool);
    tool.start("circle"); editor.pick.onPoint({ x: 25, z: 10 }, {}); editor.pick.onPoint({ x: 30, z: 10 }, {});
    const id = tool.selectedId;
    tool.update(id, { radius: 6 }); tool.update(id, { radius: 6.5 });      // typing "6", then "6.5": one step
    expect(history.state().undoCount).toBe(2);
    undo.undo();
    expect(st().geometry.radius).toBe(5);
    undo.undo();
    expect(st().geometry).toBeNull(); expect(st().basins).toEqual([]);
    expect(st().params.siteOrigin).toBe(true);
    undo.redo(); undo.redo();
    expect(st().geometry).toMatchObject({ center: { x: 25, y: 10 }, radius: 6.5 });
    expect(st().basins).toHaveLength(1);
  });

  it("deleting a second pool and undoing it gives the same two pools", () => {
    const { tool, editor, undo } = make(PoolTool);
    tool.start("circle"); editor.pick.onPoint({ x: 0, z: 0 }, {}); editor.pick.onPoint({ x: 4, z: 0 }, {});
    tool.start("rect"); editor.pick.onPoint({ x: 10, z: -3 }, {}); editor.pick.onPoint({ x: 18, z: 3 }, {});
    const before = JSON.parse(JSON.stringify(st().basins)), second = st().basins[1].id;
    tool.remove(second);
    expect(st().basins).toHaveLength(1);
    undo.undo();
    expect(st().basins).toEqual(before);
    // deleting the first pool makes the second the project's pool
    tool.remove(st().basins[0].id);
    expect(st().basins).toHaveLength(1);
    expect(st().geometry.points).toHaveLength(4);
    undo.undo();
    expect(st().basins).toEqual(before);
    expect(st().geometry.type).toBe("circle");
  });

  it("a project saved before the site origin: the tool works, and says the first pool stays in the middle", () => {
    st().loadProject({ pool_type: "rectangular", params: { width: 12, length: 8, radius: 6, depth: 0.8 }, fixtures: [] });
    const { tool, editor } = make(PoolTool);
    expect(tool.siteOrigin()).toBe(false);
    tool.start("circle"); editor.pick.onPoint({ x: 25, z: 10 }, {}); editor.pick.onPoint({ x: 30, z: 10 }, {});
    expect(st().geometry.type).toBe("circle");
    expect("siteOrigin" in st().params).toBe(false);               // the project is not converted
    const c = poolCenter(st().geometry, st().params, st().poolType);
    expect(c).toEqual({ cx: st().geometry.center.x, cy: st().geometry.center.y });   // shown in the middle, as always
  });

  it("putting the tool away ends the drawing and clears the view", () => {
    const { tool, editor, layer } = make(PoolTool);
    tool.start("rect"); editor.pick.onPoint({ x: 0, z: 0 }, {});
    tool.close();
    expect(tool.drawing).toBeNull(); expect(editor.pick).toBeNull(); expect(layer.draft).toBeNull(); expect(layer.selected).toBeNull();
  });
});

describe("ground tool", () => {
  it("offers grass, paving, soil, rock and sand", () => {
    expect(GROUND_KINDS.map((k) => k.key)).toEqual(["grass", "paving", "soil", "rock", "sand"]);
  });

  it("a paved rectangle: two corners; kind and height as chosen", () => {
    const { tool, editor } = make(GroundTool);
    tool.setSettings({ type: "paving", elevation: 0.05 });
    tool.start("rect"); editor.pick.onPoint({ x: 30.2, z: 2 }, {}); editor.pick.onPoint({ x: 38, z: 8.1 }, {});
    expect(st().siteSurfaces).toEqual([{ id: "surface-1", label: "Paving 1", type: "paving", color: "#999287", elevation: 0.05, visible: true,
      points: [{ x: 30, y: 2 }, { x: 38, y: 2 }, { x: 38, y: 8 }, { x: 30, y: 8 }] }]);
    expect(tool.surfaces()[0]).toMatchObject({ id: "surface-1", type: "paving", x: 34, y: 5, width: 8, length: 6, area: 48 });
    expect(tool.selectedId).toBe("surface-1");
  });

  it("a free outline of grass, then edits by numbers and a delete, each undone in turn", () => {
    const { tool, editor, undo } = make(GroundTool);
    tool.setSettings({ type: "grass" });
    tool.start("outline");
    for (const p of [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 12, z: 6 }, { x: 0, z: 6 }]) editor.pick.onPoint(p, {});
    editor.pick.onPoint({ x: 0, z: 0 }, {});                      // a click on the first corner closes it
    expect(st().siteSurfaces).toHaveLength(1);
    expect(st().siteSurfaces[0]).toMatchObject({ type: "grass", color: "#4f8a3c", label: "Grass 1" });
    expect(st().siteSurfaces[0].points).toHaveLength(4);
    tool.update("surface-1", { type: "sand" });
    expect(st().siteSurfaces[0]).toMatchObject({ type: "sand", color: "#c4ad78" });
    expect(tool.settings.type).toBe("sand");                      // the next surface drawn is sand too
    tool.update("surface-1", { elevation: 0.15 });
    tool.update("surface-1", { x: 20 });
    expect(tool.surfaces()[0]).toMatchObject({ x: 20, elevation: 0.15 });
    tool.update("surface-1", { width: 24 });
    expect(tool.surfaces()[0]).toMatchObject({ x: 20, width: 24, length: 6 });
    tool.remove("surface-1");
    expect(st().siteSurfaces).toEqual([]);
    undo.undo();
    expect(st().siteSurfaces).toHaveLength(1); expect(tool.surfaces()[0].width).toBe(24);
    undo.undo(); undo.undo(); undo.undo(); undo.undo();
    expect(st().siteSurfaces[0]).toMatchObject({ type: "grass", elevation: 0.02 });
    undo.undo();
    expect(st().siteSurfaces).toEqual([]);
  });

  it("too small a surface is not made", () => {
    const { tool, editor } = make(GroundTool);
    tool.start("rect"); editor.pick.onPoint({ x: 0, z: 0 }, {}); editor.pick.onPoint({ x: 0, z: 5 }, {});
    expect(st().siteSurfaces).toEqual([]);
    expect(tool.message).toMatch(/Too small/);
  });
});
