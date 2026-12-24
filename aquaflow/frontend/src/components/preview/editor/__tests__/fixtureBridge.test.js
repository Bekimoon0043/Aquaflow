import { describe, it, expect, beforeEach } from "vitest";
import { SceneGraph, NODE_TYPES, __resetIds } from "../sceneGraph";
import {
  graphToNozzles, graphToLights, importDesign, exportDesign,
  importEngineeringFixtures, importSiteModels, graphToEngineeringFixtures, graphToSiteModels,
  reconcileEngineeringGraph, readScale,
  FIXTURE_PALETTE, changeNozzleKind, paletteSpec,
} from "../fixtureBridge";

beforeEach(() => __resetIds());

describe("graphToNozzles", () => {
  it("exports world position, so a grouped nozzle renders where it actually is", () => {
    const g = new SceneGraph();
    const ring = g.add({ type: NODE_TYPES.GROUP, position: { x: 5, y: 0, z: 0 } });
    g.add({
      type: NODE_TYPES.NOZZLE, parentId: ring.id,
      position: { x: 2, y: 0, z: 0 }, props: { nozzleType: "geyser" },
    });
    const out = graphToNozzles(g);
    expect(out).toHaveLength(1);
    expect(out[0].x).toBeCloseTo(7, 10);
    expect(out[0].type).toBe("geyser");
  });

  it("follows a rotated parent group", () => {
    const g = new SceneGraph();
    const ring = g.add({ type: NODE_TYPES.GROUP, rotation: { y: 90 } });
    g.add({ type: NODE_TYPES.NOZZLE, parentId: ring.id, position: { x: 2 } });
    const out = graphToNozzles(g);
    expect(out[0].x).toBeCloseTo(0, 8);
    expect(out[0].z).toBeCloseTo(-2, 8);
  });

  it("carries full XYZ rotation to the rendered fixture", () => {
    const g = new SceneGraph();
    g.add({ type: NODE_TYPES.NOZZLE, rotation: { x: 12, y: 38, z: -7 } });
    const out = graphToNozzles(g);
    expect(out[0].tiltX).toBeCloseTo(12, 8);
    expect(out[0].rotationY).toBeCloseTo(38, 8);
    expect(out[0].tiltZ).toBeCloseTo(-7, 8);
  });

  it("inherits rotation from a parent fountain group", () => {
    const g = new SceneGraph();
    const group = g.add({ type: NODE_TYPES.GROUP, rotation: { y: 45 } });
    g.add({ type: NODE_TYPES.NOZZLE, parentId: group.id, rotation: { x: 10 } });
    const [out] = graphToNozzles(g);
    expect(out.tiltX).toBeCloseTo(10, 8);
    expect(out.rotationY).toBeCloseTo(45, 8);
  });

  it("omits hidden nozzles so the tree's eye icon actually affects the render", () => {
    const g = new SceneGraph();
    const n = g.add({ type: NODE_TYPES.NOZZLE });
    expect(graphToNozzles(g)).toHaveLength(1);
    g.setVisible(n.id, false);
    expect(graphToNozzles(g)).toHaveLength(0);
  });

  it("omits nozzles on a hidden layer", () => {
    const g = new SceneGraph();
    const layer = g.addLayer("Jets");
    g.add({ type: NODE_TYPES.NOZZLE, layerId: layer.id });
    g.setLayerVisible(layer.id, false);
    expect(graphToNozzles(g)).toHaveLength(0);
  });

  it("defaults a typeless node rather than emitting undefined", () => {
    const g = new SceneGraph();
    g.add({ type: NODE_TYPES.NOZZLE });
    expect(graphToNozzles(g)[0].type).toBe("jet_1d");
  });

  it("returns nothing for a missing graph", () => {
    expect(graphToNozzles(null)).toEqual([]);
  });
});

describe("graphToLights", () => {
  it("exports position and fixture properties", () => {
    const g = new SceneGraph();
    g.add({
      type: NODE_TYPES.LIGHT, position: { x: 1, z: 2 },
      props: { color: "#ff0000", intensity: 0.5, radius: 9 },
    });
    const [l] = graphToLights(g);
    expect(l).toMatchObject({ x: 1, z: 2, color: "#ff0000", intensity: 0.5, radius: 9 });
  });

  it("supplies defaults when properties are absent", () => {
    const g = new SceneGraph();
    g.add({ type: NODE_TYPES.LIGHT });
    const [l] = graphToLights(g);
    expect(l.intensity).toBe(0.8);
    expect(l.radius).toBe(6);
  });
});

describe("importDesign", () => {
  it("imports a flat nozzle list", () => {
    const g = new SceneGraph();
    const stats = importDesign(g, {
      nozzles: [
        { id: "a", x: 1, z: 2, type: "geyser" },
        { id: "b", x: -1, z: 0, type: "mist" },
      ],
    });
    expect(stats.nozzles).toBe(2);
    expect(g.byType(NODE_TYPES.NOZZLE)).toHaveLength(2);
    expect(g.get("a").props.nozzleType).toBe("geyser");
  });

  it("accepts the legacy 2D form where y means the ground axis", () => {
    const g = new SceneGraph();
    importDesign(g, { nozzles: [{ id: "a", x: 1, y: 4 }] });
    expect(g.worldPosition("a")).toEqual({ x: 1, y: 0, z: 4 });
  });

  it("turns groupId into a real parent group", () => {
    const g = new SceneGraph();
    const stats = importDesign(g, {
      nozzles: [
        { id: "a", x: -2, z: 0, groupId: "ring" },
        { id: "b", x: 2, z: 0, groupId: "ring" },
        { id: "c", x: 0, z: 9 },
      ],
    });
    expect(stats.groups).toBe(1);
    expect(g.get("a").parentId).toBe(g.get("b").parentId);
    expect(g.get("c").parentId).toBeNull();
  });

  it("centres an imported group on its children without moving them", () => {
    const g = new SceneGraph();
    importDesign(g, {
      nozzles: [
        { id: "a", x: -2, z: 0, groupId: "ring" },
        { id: "b", x: 4, z: 0, groupId: "ring" },
      ],
    });
    const grp = g.get(g.get("a").parentId);
    expect(grp.transform.position.x).toBeCloseTo(1, 8);
    // Children must not have shifted.
    expect(g.worldPosition("a").x).toBeCloseTo(-2, 8);
    expect(g.worldPosition("b").x).toBeCloseTo(4, 8);
  });

  it("imports lights alongside nozzles", () => {
    const g = new SceneGraph();
    const stats = importDesign(g, {
      nozzles: [{ id: "a", x: 0, z: 0 }],
      lights: [{ id: "L1", x: 1, z: 1, color: "#00ff00" }],
    });
    expect(stats.lights).toBe(1);
    expect(g.get("L1").props.color).toBe("#00ff00");
  });

  it("handles empty and missing input", () => {
    const g = new SceneGraph();
    expect(importDesign(g, null)).toEqual({ nozzles: 0, lights: 0, groups: 0 });
    expect(importDesign(g, {})).toEqual({ nozzles: 0, lights: 0, groups: 0 });
    expect(g.count()).toBe(0);
  });
});

describe("round trip", () => {
  it("survives import then export with positions intact", () => {
    const design = {
      nozzles: [
        { id: "a", x: 1.5, z: -2.5, type: "jet_2d", tiltX: 10, tiltZ: 0 },
        { id: "b", x: -3, z: 4, type: "laminar", tiltX: 0, tiltZ: 5 },
      ],
      lights: [{ id: "L", x: 0, z: 0, color: "#123456", intensity: 0.4, radius: 3 }],
    };
    const g = new SceneGraph();
    importDesign(g, design);
    const out = exportDesign(g);

    expect(out.nozzles).toHaveLength(2);
    const a = out.nozzles.find(n => n.id === "a");
    expect(a.x).toBeCloseTo(1.5, 8);
    expect(a.z).toBeCloseTo(-2.5, 8);
    expect(a.type).toBe("jet_2d");
    expect(a.tiltX).toBe(10);
    expect(out.lights[0].color).toBe("#123456");
  });

  it("keeps positions when a group is rotated after import", () => {
    const g = new SceneGraph();
    importDesign(g, { nozzles: [{ id: "a", x: 2, z: 0, groupId: "r" }, { id: "b", x: -2, z: 0, groupId: "r" }] });
    const grp = g.get("a").parentId;
    g.setTransform(grp, { rotation: { y: 180 } });
    const out = graphToNozzles(g);
    const a = out.find(n => n.id === "a");
    // Rotating the ring 180 deg about its centre swaps the two nozzles' positions.
    expect(a.x).toBeCloseTo(-2, 8);
  });
});

describe("engineering round trip", () => {
  it("maps plan Y to world Z and preserves hydraulic metadata after a 3D move", () => {
    const fixture = {
      id: "outlet-1", type: "nozzle_geyser", label: "Geyser 1",
      x: 2, y: -3, rotation: 15, zone: "center",
      engineering: { flowLpm: 82, pressureBar: 2.6 },
    };
    const graph = new SceneGraph();
    importEngineeringFixtures(graph, [fixture]);
    expect(graph.worldPosition("outlet-1")).toEqual({ x: 2, y: 0, z: -3 });

    graph.setTransform("outlet-1", {
      position: { x: 7, y: 0.25, z: 4 }, rotation: { x: 0, y: 48, z: 0 },
    });
    const [saved] = graphToEngineeringFixtures(graph, [fixture]);
    expect(saved).toMatchObject({
      id: "outlet-1", type: "nozzle_geyser", x: 7, y: 4, z: 0.25,
      zone: "center", engineering: { flowLpm: 82, pressureBar: 2.6 },
    });
    // three.js turns the other way round than the plan (plan +y = world +z).
    expect(saved.rotation).toBeCloseTo(-48, 8);
  });

  it("keeps every plan rotation all the way round, upright", () => {
    for (let deg = 0; deg < 360; deg += 15) {
      const fixture = { id: "j", type: "nozzle_jumping_jet", x: 1, y: 2, rotation: deg, engineering: { jetHeightM: 3 } };
      const graph = new SceneGraph();
      importEngineeringFixtures(graph, [fixture]);
      const [saved] = graphToEngineeringFixtures(graph, [fixture]);
      expect(Math.cos((saved.rotation - deg) * Math.PI / 180), String(deg)).toBeCloseTo(1, 9);
      expect(Math.abs(saved.tiltX) + Math.abs(saved.tiltZ), String(deg)).toBeLessThan(1e-6);
    }
  });

  it("round-trips through a non-origin pool center without accumulating an offset", () => {
    const fixture = { id: "centered", type: "nozzle_geyser", x: 6, y: 4, z: 0.1 };
    const center = { cx: 6, cy: 4 };
    const graph = new SceneGraph();
    importEngineeringFixtures(graph, [fixture], { center });
    expect(graph.worldPosition("centered")).toEqual({ x: 0, y: 0.1, z: 0 });

    graph.setTransform("centered", { position: { x: 2, y: 0.4, z: -1 } });
    const [saved] = graphToEngineeringFixtures(graph, [fixture], { center });
    expect(saved).toMatchObject({ x: 8, y: 3, z: 0.4 });
  });

  it("keeps persisted fixture group IDs stable across import and export", () => {
    const graph = new SceneGraph();
    importEngineeringFixtures(graph, [
      { id: "a", type: "nozzle_geyser", x: 0, y: 0, groupId: "center-ring" },
      { id: "b", type: "nozzle_geyser", x: 1, y: 0, groupId: "center-ring" },
    ]);
    expect(graph.get("center-ring")?.type).toBe(NODE_TYPES.GROUP);
    expect(graph.get("a").parentId).toBe("center-ring");
    expect(graphToEngineeringFixtures(graph).map(item => item.groupId))
      .toEqual(["center-ring", "center-ring"]);
  });

  it("imports lights and plant equipment as selectable graph nodes", () => {
    const graph = new SceneGraph();
    importEngineeringFixtures(graph, [
      { id: "light", type: "light_uw_rgb_18w", x: 1, y: 2 },
      { id: "pump", type: "pump", x: 3, y: 4 },
      { id: "valve", type: "valve", x: 5, y: 6 },
    ]);
    expect(graph.get("light").type).toBe(NODE_TYPES.LIGHT);
    expect(graph.get("pump").type).toBe(NODE_TYPES.PUMP);
    expect(graph.get("valve").type).toBe(NODE_TYPES.VALVE);
  });

  it("serializes editable venue models into the project", () => {
    const graph = new SceneGraph();
    graph.add({
      id: "person-1", type: NODE_TYPES.MODEL, name: "Standing person",
      position: { x: 4, z: 8 }, props: { assetId: "venue:person-standing-1" },
    });
    expect(graphToSiteModels(graph)).toEqual([expect.objectContaining({
      id: "person-1", name: "Standing person",
      props: { assetId: "venue:person-standing-1" },
    })]);
  });

  it("preserves venue model hierarchy, visibility and lock state", () => {
    const graph = new SceneGraph();
    importSiteModels(graph, [{
      id: "tree-1", name: "Tree", parentId: "landscape",
      transform: { position: { x: 4, y: 0, z: 8 }, rotation: { y: 30 }, scale: 1.2 },
      visible: false, locked: true, props: { assetId: "venue:tree-1" },
    }]);
    expect(graph.get("tree-1").parentId).toBe("landscape");
    expect(graphToSiteModels(graph)[0]).toMatchObject({
      parentId: "landscape", visible: false, locked: true,
    });
  });

  it("returns detached project records rather than aliases into the live model graph", () => {
    const graph = new SceneGraph();
    importSiteModels(graph, [{
      id: "building", locked: true,
      transform: { position: { x: 2, y: 0, z: 3 }, rotation: { y: 10 }, scale: 1 },
      props: { assetId: "venue:building" },
    }]);
    const [saved] = graphToSiteModels(graph);
    graph.get("building").transform.position.x = 99;
    graph.get("building").props.assetId = "changed";
    expect(saved.transform.position.x).toBe(2);
    expect(saved.props.assetId).toBe("venue:building");
  });

  it("reconciles external Engineering changes once and retains surviving selection", () => {
    const graph = new SceneGraph();
    importEngineeringFixtures(graph, [
      { id: "keep", type: "nozzle_geyser", x: 6, y: 4 },
      { id: "remove", type: "nozzle_geyser", x: 7, y: 4 },
    ], { center: { cx: 6, cy: 4 } });
    importSiteModels(graph, [{ id: "old-model", props: { assetId: "venue:old" } }]);
    graph.select(["keep"]);
    const seen = [];
    graph.subscribe(reason => seen.push(reason));

    const stats = reconcileEngineeringGraph(graph, {
      fixtures: [{ id: "keep", type: "nozzle_geyser", x: 8, y: 3 }],
      siteModels: [{ id: "new-model", locked: true, props: { assetId: "venue:new" } }],
      center: { cx: 6, cy: 4 },
    });

    expect(stats).toEqual({ fixtures: 1, models: 1 });
    expect(graph.get("remove")).toBeNull();
    expect(graph.get("old-model")).toBeNull();
    expect(graph.worldPosition("keep")).toEqual({ x: 2, y: 0, z: -1 });
    expect(graph.selected()).toEqual(["keep"]);
    expect(seen).toEqual(["external-sync"]);
  });
});

describe("fixture palette", () => {
  it("offers nozzle, light and hydraulic fixture types", () => {
    const types = new Set(FIXTURE_PALETTE.map(f => f.type));
    expect(types.has(NODE_TYPES.NOZZLE)).toBe(true);
    expect(types.has(NODE_TYPES.LIGHT)).toBe(true);
    expect(types.has(NODE_TYPES.PUMP)).toBe(true);
    expect(types.has(NODE_TYPES.VALVE)).toBe(true);
  });

  it("has a unique key and a label for every entry", () => {
    const keys = FIXTURE_PALETTE.map(f => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const f of FIXTURE_PALETTE) expect(f.label).toBeTruthy();
  });

  it("builds a drop-ready spec from a key", () => {
    const spec = paletteSpec("geyser", 2);
    expect(spec.type).toBe(NODE_TYPES.NOZZLE);
    expect(spec.props.nozzleType).toBe("geyser");
    expect(spec.name).toContain("2");
  });

  it("returns null for an unknown key rather than a broken spec", () => {
    expect(paletteSpec("nonexistent")).toBeNull();
  });

  it("copies props so two drops cannot share one object", () => {
    const a = paletteSpec("light");
    const b = paletteSpec("light");
    a.props.intensity = 0.1;
    expect(b.props.intensity).toBe(0.85);
  });
});

describe("changing the kind of a nozzle", () => {
  const own = { jetHeightM: 2.5, solenoidValveId: "valve-3" };
  it("gives a moving kind its swing data and keeps the nozzle's own height and valve", () => {
    const moving = changeNozzleKind({ nozzleType: "jet_1d", engineering: own }, "motion_2d");
    expect(moving).toMatchObject({ nozzleType: "motion_2d", engineeringType: "motion_nozzle_2d_pan_tilt_motor", engineering: { ...own, axisCount: 2, panRangeDeg: 360 } });
    const three = changeNozzleKind(moving, "motion_3d");
    expect(three.engineering).toMatchObject({ ...own, axisCount: 3 });
  });
  it("takes the swing data away again for a fixed kind", () => {
    const fixed = changeNozzleKind(changeNozzleKind({ engineering: own }, "motion_2d"), "geyser");
    expect(fixed).toMatchObject({ engineeringType: "nozzle_geyser", engineering: own });
    expect(fixed.engineering.axisCount).toBeUndefined();
  });
});

describe("shapes, scale and groups in the project's site models", () => {
  const WALL = { kind: "wall", length: 6, height: 2.5, thickness: 0.25 };

  it("keeps a shape (no model file) with its sizes and its look, through save and open", () => {
    const graph = new SceneGraph();
    graph.add({ id: "wall-1", name: "Wall 1", type: NODE_TYPES.MODEL, position: { x: 3, y: 0, z: -2 }, rotation: { y: 40 },
      props: { primitive: WALL, material: { color: "#aa3311", roughness: 0.4 } } });
    const saved = graphToSiteModels(graph);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ id: "wall-1", name: "Wall 1", type: "model",
      transform: { position: { x: 3, y: 0, z: -2 }, rotation: { x: 0, y: 40, z: 0 }, scale: 1 },
      props: { primitive: WALL, material: { color: "#aa3311", roughness: 0.4 } } });
    expect(saved[0].props.assetId).toBeUndefined();

    const reopened = new SceneGraph();
    expect(importSiteModels(reopened, JSON.parse(JSON.stringify(saved)))).toBe(1);
    expect(reopened.get("wall-1").props).toEqual({ primitive: WALL, material: { color: "#aa3311", roughness: 0.4 } });
    expect(graphToSiteModels(reopened)).toEqual(saved);
  });

  it("the saved shape and look are copies, not the live objects; a reset look leaves no key", () => {
    const graph = new SceneGraph();
    const node = graph.add({ type: NODE_TYPES.MODEL, props: { primitive: { ...WALL }, material: { color: "#112233" } } });
    const [saved] = graphToSiteModels(graph);
    expect(saved.props.primitive).not.toBe(node.props.primitive);
    expect(saved.props.material).not.toBe(node.props.material);
    graph.setProps(node.id, { material: undefined });
    expect("material" in graphToSiteModels(graph)[0].props).toBe(false);
  });

  it("drops a node that is neither a model file nor a shape AquaFlow knows", () => {
    const graph = new SceneGraph();
    expect(importSiteModels(graph, [{ id: "a", props: {} }, { id: "b", props: { primitive: { kind: "teapot" } } }, { id: "c" }])).toBe(0);
    expect(graph.count()).toBe(0);
    graph.add({ type: NODE_TYPES.MODEL, props: { primitive: { kind: "teapot" } } });
    expect(graphToSiteModels(graph)).toEqual([]);
  });

  it("a scale that differs per side survives; an old file with one number still loads", () => {
    const graph = new SceneGraph();
    importSiteModels(graph, [
      { id: "old", transform: { position: { x: 1, y: 0, z: 1 }, rotation: {}, scale: 1.2 }, props: { assetId: "venue:tree-1" } },
      { id: "older", scale: 2, position: { x: 2, y: 0, z: 2 }, props: { assetId: "venue:tree-1" } },
      { id: "stretched", transform: { position: { x: 0, y: 0, z: 0 }, rotation: {}, scale: { x: 2, y: 0.5, z: 1 } }, props: { primitive: { kind: "sphere", radius: 1 } } },
      { id: "even", transform: { scale: { x: 3, y: 3, z: 3 } }, props: { assetId: "venue:tree-1" } },
      { id: "broken", transform: { scale: { x: "x", y: 0, z: null } }, props: { assetId: "venue:tree-1" } },
      { id: "none", props: { assetId: "venue:tree-1" } },
    ]);
    expect(graph.get("old").transform.scale).toBe(1.2);
    expect(graph.get("older").transform.scale).toBe(2);
    expect(graph.get("stretched").transform.scale).toEqual({ x: 2, y: 0.5, z: 1 });
    expect(graph.get("even").transform.scale).toBe(3);
    expect(graph.get("broken").transform.scale).toBe(1);
    expect(graph.get("none").transform.scale).toBe(1);
    const saved = graphToSiteModels(graph);
    expect(saved.find(m => m.id === "stretched").transform.scale).toEqual({ x: 2, y: 0.5, z: 1 });
    expect(saved.find(m => m.id === "old").transform.scale).toBe(1.2);
    // The world size follows each side.
    const m = graph.worldMatrix("stretched");
    expect([m[0], m[5], m[10]]).toEqual([2, 0.5, 1]);
    expect(readScale(-1)).toBe(-1);                 // a mirrored model stays mirrored
  });

  it("a duplicate gets its own shape, look and scale", () => {
    const graph = new SceneGraph();
    const a = graph.add({ type: NODE_TYPES.MODEL, scale: { x: 1, y: 2, z: 3 }, props: { primitive: { ...WALL }, material: { color: "#112233" } } });
    const b = graph.duplicate(a.id, { x: 1 });
    expect(b.props.primitive).toEqual(WALL);
    expect(b.transform.scale).toEqual({ x: 1, y: 2, z: 3 });
    expect(b.transform.scale).not.toBe(a.transform.scale);
    const saved = graphToSiteModels(graph);
    expect(saved).toHaveLength(2);
    expect(saved[1].props.primitive).not.toBe(saved[0].props.primitive);
  });

  it("models in a group come back where they stood, also when the group was moved, turned and scaled", () => {
    const graph = new SceneGraph();
    const a = graph.add({ id: "a", type: NODE_TYPES.MODEL, position: { x: 10, y: 0, z: 0 }, rotation: { y: 20 }, props: { primitive: { kind: "box" } } });
    const b = graph.add({ id: "b", type: NODE_TYPES.MODEL, position: { x: 20, y: 0, z: 4 }, scale: { x: 1, y: 2, z: 1 }, props: { assetId: "venue:tree-1" } });
    const group = graph.group([a.id, b.id]);
    graph.setTransform(group.id, { position: { x: 30, y: 1, z: -5 }, rotation: { y: 90 }, scale: 2 });
    const before = { a: graph.worldMatrix("a"), b: graph.worldMatrix("b") };

    const saved = JSON.parse(JSON.stringify(graphToSiteModels(graph)));
    const reopened = new SceneGraph();
    importSiteModels(reopened, saved);
    for (const id of ["a", "b"]) {
      expect(reopened.get(id).parentId).toBe(group.id);
      reopened.worldMatrix(id).forEach((v, i) => expect(v).toBeCloseTo(before[id][i], 6));
    }
    // The group's handle sits in the middle of its models, and a second save is the same file.
    const c = reopened.worldPosition(group.id), pa = reopened.worldPosition("a"), pb = reopened.worldPosition("b");
    expect(c.x).toBeCloseTo((pa.x + pb.x) / 2, 6);
    expect(c.z).toBeCloseTo((pa.z + pb.z) / 2, 6);
    const again = graphToSiteModels(reopened);
    again.forEach((m, i) => {
      for (const k of ["x", "y", "z"]) {
        expect(m.transform.position[k]).toBeCloseTo(saved[i].transform.position[k], 6);
        expect(m.transform.rotation[k]).toBeCloseTo(saved[i].transform.rotation[k], 6);
      }
    });
  });

  it("a model joins a group that fixtures already placed without being carried off", () => {
    const graph = new SceneGraph();
    importEngineeringFixtures(graph, [{ id: "n1", type: "nozzle_geyser", x: 16, y: 4, groupId: "ring" }], { center: { cx: 6, cy: 4 } });
    const jet = graph.worldPosition("n1");
    graph.setTransform("ring", { position: { x: 5, y: 0, z: 5 } });      // the group already sits somewhere
    const moved = graph.worldPosition("n1");
    expect(moved.x).toBeCloseTo(jet.x + 5, 6);
    importSiteModels(graph, [{ id: "plinth", parentId: "ring", transform: { position: { x: 12, y: 0, z: 3 }, rotation: {}, scale: 1 }, props: { primitive: { kind: "box" } } }]);
    expect(graph.get("plinth").parentId).toBe("ring");
    const p = graph.worldPosition("plinth");
    expect([p.x, p.y, p.z].map(v => Math.round(v * 1e6) / 1e6)).toEqual([12, 0, 3]);
    expect(graph.worldPosition("n1").x).toBeCloseTo(moved.x, 6);
  });

  it("reconcile from the store brings shapes back (undo, redo, another editor)", () => {
    const graph = new SceneGraph();
    importSiteModels(graph, [{ id: "s1", props: { primitive: { kind: "box" } } }]);
    const stats = reconcileEngineeringGraph(graph, { fixtures: [], siteModels: [
      { id: "s1", transform: { position: { x: 1, y: 0, z: 1 }, rotation: {}, scale: 1 }, props: { primitive: { kind: "box", width: 3, depth: 1, height: 1 } } },
      { id: "s2", props: { primitive: { kind: "cone" } } },
    ] });
    expect(stats.models).toBe(2);
    expect(graph.get("s1").props.primitive.width).toBe(3);
  });
});
