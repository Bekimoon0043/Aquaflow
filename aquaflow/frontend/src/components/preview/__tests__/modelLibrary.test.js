import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { BUILTIN_MODELS, ModelLayer, applyFlow, applyNightFill, defaultVenueModels, filesFromDrop, flowOf, validateGlb } from "../modelLibrary";
import { venueLayout } from "../venueModels";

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
