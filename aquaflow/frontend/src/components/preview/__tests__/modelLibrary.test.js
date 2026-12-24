import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { BUILTIN_MODELS, ModelLayer, applyFlow, applyNightFill, defaultVenueModels, filesFromDrop, flowOf, validateGlb } from "../modelLibrary";
import { venueLayout } from "../venueModels";
import { SceneGraph, NODE_TYPES } from "../editor/sceneGraph";

function glb(json) {
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  const padded = Math.ceil(bytes.length / 4) * 4;
  const buffer = new ArrayBuffer(20 + padded);
  const view = new DataView(buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, buffer.byteLength, true);
  view.setUint32(12, padded, true);
  view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(buffer, 20).fill(0x20);
  new Uint8Array(buffer, 20).set(bytes);
  return buffer;
}

describe("3D venue model library", () => {
  it("ships placeable people, buildings and textured landscaping with stable asset IDs", () => {
    expect(BUILTIN_MODELS.some(model => model.category === "People")).toBe(true);
    expect(BUILTIN_MODELS.some(model => model.category === "Buildings")).toBe(true);
    expect(BUILTIN_MODELS.filter(model => model.category === "Landscaping")).toHaveLength(3);
    expect(new Set(BUILTIN_MODELS.map(model => model.id)).size).toBe(BUILTIN_MODELS.length);
  });

  it("places default models beyond the pool and gives each an editable node", () => {
    const pool = { poolType: "circular", radius: 7 };
    const nodes = defaultVenueModels(pool, "medium");
    const layout = venueLayout(pool);
    expect(nodes.length).toBeGreaterThan(15);
    expect(nodes.filter(node => node.id.startsWith("venue-tree-"))).toHaveLength(20);
    expect(new Set(nodes.map(node => node.id)).size).toBe(nodes.length);
    for (const node of nodes) {
      expect(Math.hypot(node.position.x, node.position.z)).toBeGreaterThan(layout.stage);
      expect(node.props.assetId).toBeTruthy();
      expect(node.type).toBe("model");
    }
  });

  it("accepts a self-contained glTF 2.0 GLB and rejects external dependencies", () => {
    expect(validateGlb(glb({ asset: { version: "2.0" }, buffers: [{}], images: [{ bufferView: 0 }] })).asset.version).toBe("2.0");
    expect(() => validateGlb(glb({ asset: { version: "2.0" }, images: [{ uri: "textures/albedo.png" }] })))
      .toThrow(/self-contained/i);
    expect(() => validateGlb(new ArrayBuffer(32))).toThrow(/valid glTF/i);
  });

  it("adds a night fill to plain materials but keeps a model's own glow and see-through films", () => {
    const plain = new THREE.MeshStandardMaterial({ color: 0x336699 });
    expect(applyNightFill(THREE, plain, 0.3)).toBe(true);
    expect(plain.emissive.getHex()).toBe(0x336699);
    expect(plain.emissiveIntensity).toBe(0.3);

    const lava = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xff5500, emissiveIntensity: 4 });
    expect(applyNightFill(THREE, lava, 0.3)).toBe(false);
    expect(lava.emissive.getHex()).toBe(0xff5500);
    expect(lava.emissiveIntensity).toBe(4);

    const map = new THREE.Texture();
    const salt = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.6 });
    expect(applyNightFill(THREE, salt, 0.3)).toBe(false);
    expect(salt.emissiveIntensity).toBe(0.6);

    const water = new THREE.MeshStandardMaterial({ color: 0x88ccff, transparent: true, opacity: 0.2 });
    expect(applyNightFill(THREE, water, 0.3)).toBe(false);
    expect(water.emissive.getHex()).toBe(0x000000);
  });

  it("scrolls the textures of a model material that declares a flow", () => {
    const map = new THREE.Texture(), glow = new THREE.Texture();
    const water = new THREE.MeshStandardMaterial({ map, emissiveMap: glow, transparent: true, opacity: 0.2 });
    expect(flowOf(water)).toBeNull();
    water.userData.aquaflowFlow = [0, 0.25];
    expect(flowOf(water)).toEqual([0, 0.25]);
    expect(flowOf({ userData: { aquaflowFlow: [0, 0] } })).toBeNull();
    expect(flowOf({ userData: { aquaflowFlow: "fast" } })).toBeNull();

    applyFlow(THREE, water, [0, 0.25], 1);            // the pattern has moved +0.25 in v
    expect(map.offset.y).toBeCloseTo(-0.25, 6);
    expect(glow.offset.y).toBeCloseTo(-0.25, 6);
    expect(map.wrapT).toBe(THREE.RepeatWrapping);
    applyFlow(THREE, water, [0, 0.25], 5);            // wraps: 1.25 turns
    expect(map.offset.y).toBeCloseTo(-0.25, 6);

    const layer = new ModelLayer(THREE, new THREE.Scene());
    layer.flows.push({ material: water, flow: [0.5, 0] });
    layer.advance(0.5); layer.advance(0.5); layer.advance(0.5);
    expect(map.offset.x).toBeCloseTo(-0.75, 6);
    layer.dispose();
    expect(layer.flows).toEqual([]);
  });

  it("opens dropped folders and keeps each file's place inside them", async () => {
    const file = (name) => ({ name, size: 3, arrayBuffer: async () => new ArrayBuffer(3) });
    const entry = (name) => ({ isFile: true, name, file: (ok) => ok(file(name)) });
    const folder = (name, kids) => ({ isDirectory: true, name, createReader: () => { let sent = false; return { readEntries: (ok) => { ok(sent ? [] : kids); sent = true; } }; } });
    const drop = { items: [{ webkitGetAsEntry: () => folder("Villa", [entry("Villa.fbx"), folder("textures", [entry("wall.png")])]) }, { webkitGetAsEntry: () => entry("loose.jpg") }], files: [] };
    const out = await filesFromDrop(drop);
    expect(out.map(f => f.name)).toEqual(["Villa/Villa.fbx", "Villa/textures/wall.png", "loose.jpg"]);
    expect((await out[1].arrayBuffer()).byteLength).toBe(3);
    // A browser that gives no folder entries: the plain file list is used.
    expect(await filesFromDrop({ items: [{ webkitGetAsEntry: () => null }], files: [file("a.glb")] })).toHaveLength(1);
  });
});

describe("ModelLayer: shapes and the look of one object", () => {
  const boxOf = (object) => { object.updateMatrixWorld(true); return new THREE.Box3().setFromObject(object); };
  /** A layer with a ready-made "model file": two meshes sharing one material, so no GLB has to load. */
  function layerWithTree() {
    const scene = new THREE.Scene(), layer = new ModelLayer(THREE, scene);
    const bark = new THREE.MeshStandardMaterial({ color: 0x885533, roughness: 0.9 });
    bark.userData = { aquaflowFlow: [0, 1], clip: { toJSON() { throw new Error("userData must not go through JSON"); } } };
    const template = new THREE.Group();
    template.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), bark), new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), bark));
    layer.templates.set("test:tree", Promise.resolve(template));
    return { scene, layer, bark };
  }

  it("draws a shape with no model file, standing on the ground at the node's place", async () => {
    const scene = new THREE.Scene(), layer = new ModelLayer(THREE, scene), graph = new SceneGraph();
    const node = graph.add({ type: NODE_TYPES.MODEL, position: { x: 5, y: 0, z: -2 }, props: { primitive: { kind: "box", width: 2, depth: 4, height: 3 } } });
    await layer.syncGraph(graph);
    const entry = layer.instances.get(node.id);
    expect(entry.shape).toBe(true);
    expect(entry.object.userData.nodeId).toBe(node.id);       // what a click in the 3D view picks
    expect(entry.object.castShadow && entry.object.receiveShadow).toBe(true);
    const b = boxOf(entry.object);
    expect(b.min.toArray().map(v => +v.toFixed(4))).toEqual([4, 0, -4]);
    expect(b.max.toArray().map(v => +v.toFixed(4))).toEqual([6, 3, 0]);
    expect(entry.object.material.color.getHexString()).toBe(new THREE.Color("#b9b4a8").getHexString());
  });

  it("rebuilds the geometry only when a size changes, and follows the look", async () => {
    const scene = new THREE.Scene(), layer = new ModelLayer(THREE, scene), graph = new SceneGraph();
    const node = graph.add({ type: NODE_TYPES.MODEL, props: { primitive: { kind: "cylinder", radius: 1, height: 2 } } });
    await layer.syncGraph(graph);
    const mesh = layer.instances.get(node.id).object, first = mesh.geometry;
    graph.setTransform(node.id, { position: { x: 3 }, scale: { x: 1, y: 2, z: 1 } });
    graph.setProps(node.id, { material: { color: "#ff0000", roughness: 0.1, opacity: 0.5 } });
    await layer.syncGraph(graph);
    expect(layer.instances.get(node.id).object).toBe(mesh);
    expect(mesh.geometry).toBe(first);
    expect(mesh.material.color.getHexString()).toBe("ff0000");
    expect(mesh.material.roughness).toBe(0.1);
    expect(mesh.material.transparent).toBe(true);
    expect(boxOf(mesh).max.y).toBeCloseTo(4, 5);              // height 2 m, scale 2 on Y
    graph.setProps(node.id, { primitive: { kind: "cylinder", radius: 1, height: 5 } });
    await layer.syncGraph(graph);
    expect(mesh.geometry).not.toBe(first);
    expect(boxOf(mesh).max.y).toBeCloseTo(10, 5);
    graph.setProps(node.id, { primitive: { kind: "cone", radius: 1, height: 5 } });
    await layer.syncGraph(graph);
    expect(mesh.geometry.type).toBe("ConeGeometry");
  });

  it("takes a shape away with its node, and hides it with its node", async () => {
    const scene = new THREE.Scene(), layer = new ModelLayer(THREE, scene), graph = new SceneGraph();
    const a = graph.add({ type: NODE_TYPES.MODEL, props: { primitive: { kind: "sphere", radius: 1 } } });
    const b = graph.add({ type: NODE_TYPES.MODEL, props: { primitive: { kind: "teapot" } } });   // not a shape AquaFlow knows
    await layer.syncGraph(graph);
    expect([...layer.instances.keys()]).toEqual([a.id]);
    expect(b.id).toBeTruthy();
    graph.setVisible(a.id, false);
    await layer.syncGraph(graph);
    expect(layer.instances.get(a.id).object.visible).toBe(false);
    graph.remove(a.id);
    await layer.syncGraph(graph);
    expect(layer.instances.size).toBe(0);
    expect(layer.root.children).toHaveLength(0);
  });

  it("a look set on one copy of a model file leaves the other copies and the model's own materials alone", async () => {
    const { layer, bark } = layerWithTree(), graph = new SceneGraph();
    const a = graph.add({ type: NODE_TYPES.MODEL, props: { assetId: "test:tree" } });
    const b = graph.add({ type: NODE_TYPES.MODEL, props: { assetId: "test:tree", material: { color: "#00ff00", metalness: 1 } } });
    await layer.syncGraph(graph);
    const meshes = (id) => { const out = []; layer.instances.get(id).object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
    expect(meshes(a.id).every(m => m.material === bark)).toBe(true);
    const own = meshes(b.id).map(m => m.material);
    expect(own[0]).not.toBe(bark);
    expect(own[0]).toBe(own[1]);                               // one copy per shared material
    expect(own[0].color.getHexString()).toBe("00ff00");
    expect(own[0].metalness).toBe(1);
    expect(own[0].roughness).toBe(0.9);                        // not set: the model's own
    expect(own[0].userData.aquaflowFlow).toEqual([0, 1]);      // flowing-surface mark kept
    expect(bark.color.getHexString()).toBe("885533");

    // Reset: the model's own (shared) materials again.
    graph.setProps(b.id, { material: undefined });
    await layer.syncGraph(graph);
    expect(meshes(b.id).every(m => m.material === bark)).toBe(true);
    expect(layer.instances.get(b.id).ownMaterials).toHaveLength(0);

    // A changed look is applied to fresh copies of the model's own materials, not on top of the last look.
    graph.setProps(b.id, { material: { roughness: 0.2 } });
    await layer.syncGraph(graph);
    expect(meshes(b.id)[0].material.color.getHexString()).toBe("885533");
    expect(meshes(b.id)[0].material.roughness).toBe(0.2);
  });

  it("a node that turns from a model file into a shape, or back, is redrawn", async () => {
    const { layer } = layerWithTree(), graph = new SceneGraph();
    const n = graph.add({ type: NODE_TYPES.MODEL, props: { assetId: "test:tree" } });
    await layer.syncGraph(graph);
    expect(layer.instances.get(n.id).shape).toBeFalsy();
    graph.setProps(n.id, { assetId: null, primitive: { kind: "box" } });
    await layer.syncGraph(graph);
    expect(layer.instances.get(n.id).shape).toBe(true);
    expect(layer.root.children).toHaveLength(1);
    graph.setProps(n.id, { assetId: "test:tree" });
    await layer.syncGraph(graph);
    expect(layer.instances.get(n.id).shape).toBeFalsy();
    expect(layer.root.children).toHaveLength(1);
    layer.dispose();
    expect(layer.instances.size).toBe(0);
  });
});
