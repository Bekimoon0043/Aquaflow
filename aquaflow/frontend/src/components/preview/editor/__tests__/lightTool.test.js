import { describe, it, expect, beforeEach } from "vitest";
import { SceneGraph, NODE_TYPES } from "../sceneGraph";
import { LightTool } from "../lightTool";
import { graphToLights, graphToEngineeringFixtures } from "../fixtureBridge";
import { fixturesToNozzleConfigs } from "../../../../hooks/fixtureTypeMap";
import { emittersOf, illuminanceAt, cctToHex } from "../../../../engineering/lightDesign";
import { surfaceLightOf } from "../../sceneLighting";

function makeEditor() {
  const graph = new SceneGraph(), e = { graph, pick: null, beginSurfacePick(h) { e.pick = h; }, endSurfacePick() { e.pick = null; },
    placeNode(spec, { groupId, groupName } = {}) {
      let parentId; if (groupId) parentId = (graph.get(groupId) || graph.add({ id: groupId, type: "group", name: groupName || groupId })).id;
      return graph.add({ ...spec, parentId });
    },
    setNodeName: (id, name) => graph.setName(id, name), setNodeProps: (id, patch) => graph.setProps(id, patch), setNodeTransform: (id, patch) => graph.setTransform(id, patch),
    deleteSelection() { for (const id of graph.selected()) graph.remove(id); graph.clearSelection(); } };
  return e;
}
const makeLayer = () => { const l = { draft: undefined, setDraft(d) { l.draft = d; } }; return l; };

/** A scene stand-in: lux from the editor's lights through the same path the 3D view uses. */
function makeScene(editor) {
  return {
    preview: "show", lux: null,
    setLightPreview(m) { this.preview = m; }, setLuxView(v) { this.lux = v; },
    luxAt(p, n) {
      const lights = graphToLights(editor.graph).map((lc) => ({ ...lc, y: lc.mountHeightM || 0, color: lc.color, intensity: lc.spec?.dimmer ?? 1, baseIntensity: 1 }));   // "As designed": each light at its dimmer
      return illuminanceAt(lights.flatMap((L) => emittersOf(surfaceLightOf(L))), p, n);
    },
  };
}

describe("light tool", () => {
  let editor, layer, scene, tool;
  beforeEach(() => { editor = makeEditor(); layer = makeLayer(); scene = makeScene(editor); tool = new LightTool({ editor, scene, layer }); });

  it("puts a floodlight on a wall and aims it at the clicked target", () => {
    tool.setPlacing({ colorTempK: 4000 });
    tool.start("flood");
    expect(editor.pick).toBeTruthy();
    editor.pick.onPoint({ x: 0, y: 3, z: 0, normal: { x: 0, y: 0, z: 1 } });            // on a wall facing +z
    expect(layer.draft.shape).toBe("aim");
    editor.pick.onMove({ x: 0, y: 0, z: 5 });
    expect(layer.draft.hover).toEqual({ x: 0, y: 0, z: 5 });
    editor.pick.onPoint({ x: 0, y: 0, z: 5.15 });                                         // the ground 5 m in front
    const [l] = tool.lights();
    expect(l).toMatchObject({ kind: "flood", group: "Lighting", height: 3, lumens: 12000, beamDeg: 60, designed: true, colorTempK: 4000, color: cctToHex(4000) });
    expect(l.z).toBeCloseTo(0.15, 6);                                                    // lifted off the wall
    expect(l.aimAzimuthDeg).toBe(90); expect(l.aimDeg).toBeCloseTo(121, 0);
    expect(tool.mode).toBe("place"); expect(tool.pending).toBeNull();
    editor.pick.onKey("Escape");
    expect(tool.mode).toBeNull(); expect(editor.pick).toBeNull(); expect(layer.draft).toBeNull();
  });

  it("an uplight can be aimed by a click too, for that kind only", () => {
    tool.start("uplight");
    tool.setPlacing({ aimMode: "target" });
    editor.pick.onPoint({ x: 0, y: 0, z: 0, normal: { x: 0, y: 1, z: 0 } });
    expect(tool.pending).toBeTruthy();
    editor.pick.onPoint({ x: 0.5, y: 6, z: 0 });                                          // the wall above, a little away
    expect(tool.lights()[0].aimDeg).toBeGreaterThan(3);
    tool.start("pole");
    editor.pick.onPoint({ x: 5, y: 0, z: 0, normal: { x: 0, y: 1, z: 0 } });
    expect(tool.pending).toBeNull();                                                      // the pole keeps its own way: straight down
  });

  it("an uplight is aimed by its kind, with no second click", () => {
    tool.start("uplight");
    editor.pick.onPoint({ x: 2, y: 0, z: 1, normal: { x: 0, y: 1, z: 0 } });
    editor.pick.onPoint({ x: 4, y: 0, z: 1, normal: { x: 0, y: 1, z: 0 } });
    const lights = tool.lights();
    expect(lights).toHaveLength(2);
    expect(lights.every((l) => l.aimDeg === 0)).toBe(true);
    expect(tool.totals()).toMatchObject({ count: 2, watts: 72, lumens: 4800 });
  });

  it("the meter reads lux where the light lands and judges it against a target", () => {
    tool.start("pole");                                                                    // 4 m pole, aimed down
    editor.pick.onPoint({ x: 0, y: 0, z: 0, normal: { x: 0, y: 1, z: 0 } });
    tool.meter();
    expect(tool.mode).toBe("meter");
    const r = tool.read({ x: 0, y: 0, z: 0, normal: { x: 0, y: 1, z: 0 } });
    const [l] = tool.lights();
    expect(l.height).toBe(4); expect(l.aimDeg).toBe(180);
    expect(editor.graph.get(l.id).props.engineering).toMatchObject({ support: "pole", poleBaseM: 0 });
    expect(graphToLights(editor.graph)[0].pole).toEqual({ baseM: 0 });
    expect(r.lux).toBeGreaterThan(10); expect(r.lux).toBeLessThan(400);
    tool.setTarget("path");
    expect(tool.judge(r.lux)).toBe("high");
    // halving the dimmer halves the reading (readings refresh when a light changes)
    const before = r.lux;
    tool.update(l.id, { dimmer: 0.5 });
    expect(tool.readings[0].lux).toBeCloseTo(before / 2, 4);
    expect(layer.draft.shape).toBe("marks");
    editor.pick.onKey("Backspace");
    expect(tool.readings).toHaveLength(0);
  });

  it("every number of a light can be changed and the kind swaps its catalogue fixture", () => {
    tool.start("spot");
    editor.pick.onPoint({ x: 0, y: 0, z: 0, normal: { x: 0, y: 1, z: 0 } });
    editor.pick.onPoint({ x: 0, y: 5, z: 5 });
    const id = tool.lights()[0].id;
    tool.update(id, { name: "Statue spot", lumens: 9000, watts: 90, beamDeg: 12, beam2Deg: 6, softness: 0.1, dimmer: 0.8, aimDeg: 30, aimAzimuthDeg: -45, height: 1.5, color: "#ff3300" });
    let l = tool.lights()[0];
    expect(l).toMatchObject({ name: "Statue spot", lumens: 9000, watts: 90, beamDeg: 12, beam2Deg: 6, softness: 0.1, dimmer: 0.8, aimDeg: 30, aimAzimuthDeg: -45, height: 1.5, color: "#ff3300", colorTempK: null });
    tool.update(id, { beam2Deg: null, lumens: 1e9, aimDeg: 400 });
    l = tool.lights()[0];
    expect(l.beam2Deg).toBeNull(); expect(l.lumens).toBe(300000); expect(l.aimDeg).toBe(180);
    tool.update(id, { kind: "linear" });
    l = tool.lights()[0];
    expect(l).toMatchObject({ kind: "linear", lengthM: 1, beam2Deg: 10 });
    expect(editor.graph.get(id).props.engineeringType).toBe("light_linear_bar_rgbw_36w");
    tool.select(id); expect(tool.currentId()).toBe(id);
    tool.remove(id);
    expect(tool.lights()).toHaveLength(0);
  });

  it("preview and lux view go to the scene", () => {
    tool.setPreview("design"); expect(scene.preview).toBe("design");
    tool.setLuxView({ on: true, maxLux: 200 }); expect(scene.lux).toMatchObject({ on: true, maxLux: 200, minLux: 1 });
    tool.setLuxView({ on: false }); expect(scene.lux).toBeNull();
  });

  it("a placed light travels to the engineering fixtures and back to the same scene light", () => {
    tool.start("wallwasher");
    tool.setPlacing({ aimMode: "kind" });                                                 // this kind only: out of the surface
    editor.pick.onPoint({ x: 1, y: 2, z: 3, normal: { x: -1, y: 0, z: 0 } });
    const [f] = graphToEngineeringFixtures(editor.graph, [], { center: { cx: 0, cy: 0 } });
    expect(f.type).toBe("light_wall_washer_rgbw_72w");
    expect(f.groupId).toBe("Lighting");
    expect(f.engineering).toMatchObject({ lightKind: "wallwasher", placedOn: "object", beamHeightDeg: 25, aimDeg: 70, aimAzimuthDeg: 180 });
    const { lightConfigs } = fixturesToNozzleConfigs([f]);
    const [fromFixtures] = lightConfigs, [fromGraph] = graphToLights(editor.graph);
    expect(fromFixtures.mountHeightM).toBeCloseTo(2, 6); expect(fromGraph.mountHeightM).toBeCloseTo(2, 6);
    expect(fromFixtures.spec).toEqual(fromGraph.spec);
    expect(fromFixtures.aimDir).toEqual(fromGraph.aimDir);
    expect(editor.graph.get(f.id).type).toBe(NODE_TYPES.LIGHT);
  });
});
