// Crossed Spires Roundabout — a site project around an imported GLB (the client's roundabout:
// carriageway, lawns, pavers, a 10 × 10 m volcano basin and the 10 m crossed-spires monument).
//   vite-node build-crossed-spires.mjs <template.aquapkg> <model.glb> <out.aquapkg>
//
// The GLB goes in the package as an imported library model (assets/…), exactly as "Import Blender
// GLB…" + Package would store it, so opening the .aquapkg on any PC restores it to the model library.
// The model's basin is centred at glTF (40, 0, 0); the node shifts it by −40 m in X so the basin
// sits on AquaFlow's pool at the origin. The GLB carries 52 PBR materials and no image textures.
import fs from "node:fs";
import crypto from "node:crypto";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { createDefaultEngineeringProject } from "/src/engineering/engineeringProject.js";
import { validateGlb } from "/src/components/preview/modelLibrary.js";
import { packagedMemberName } from "/src/project/assetManifest.js";

const [tplPath, glbPath, out] = process.argv.slice(2);
const NAME = "Crossed Spires Roundabout";
const now = new Date().toISOString();

const glb = fs.readFileSync(glbPath);
const gltf = validateGlb(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength));
const sha256 = crypto.createHash("sha256").update(glb).digest("hex");
// Deterministic id: rebuilding from the same GLB reuses the library entry instead of adding a copy.
const h = sha256;
const assetId = `custom:${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
const assetName = "Crossed-spires-roundabout";

const proj = JSON.parse(zipText(readZip(new Uint8Array(fs.readFileSync(tplPath))).get("project.aqua")));

// Basin in the GLB: x 35…45, z −5…5 (10 × 10 m), coping at +0.68 m.
const W = 10, L = 10;
const outline = [{ x: -W / 2, y: -L / 2 }, { x: W / 2, y: -L / 2 }, { x: W / 2, y: L / 2 }, { x: -W / 2, y: L / 2 }];
const model = {
  id: "site-crossed-spires-roundabout", name: NAME, type: "model", parentId: null,
  transform: { position: { x: -40, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 },
  visible: true, locked: true,
  props: { assetId, assetName },
};
proj.engineering = {
  ...createDefaultEngineeringProject(),
  name: NAME, id: "aquaflow-crossed-spires-roundabout", projectName: NAME,
  pool_type: "rectangular",
  params: { width: W, length: L, radius: 0, depth: 0.6, units: "m" },
  basins: [{ type: "polygon", closed: true, id: "basin-1", name: "Volcano basin", outer: outline, source: { units: "meters" } }],
  depth_zones: [{ id: "display", zone: "display", label: "Volcano basin", depth: 0.6, color: "#0077b6", points: outline }],
  site_models: [model],
  exported_at: now,
};
proj.devices = []; proj.nodes = []; proj.connections = []; proj.timelineTracks = [];
proj.programmer = { ...proj.programmer, studio: undefined, timelineClips: [], cues: [], audioFile: null, audioBuffer: null,
  audioDuration: 60, audioFileReference: null, musicCache: {}, stems: null };
delete proj.programmer.studio;
proj.automation = { ...(proj.automation || {}), audioData: null };
proj.show = { ...proj.show, id: "aquaflow-crossed-spires-roundabout-show", name: NAME, bpm: 120, duration: 60 };
proj.project = { ...proj.project, id: "aquaflow-crossed-spires-roundabout", name: NAME, revision: 1, createdAt: now, modifiedAt: now };
// Studio look (StudioShowView) does not draw site models; the classic 3D view (ModelLayer) does.
proj.render = { ...proj.render, environment: "night", windX: 0, windZ: 0, studioLook: false };
proj.workspace = { activePanel: "preview" };

const asset = {
  id: `model:${assetId}`, role: "site_model", source: "library", name: assetName, type: "model/gltf-binary",
  path: null, locator: { assetId }, usedBy: model.id, size: glb.length, sha256, relativePath: null,
};
asset.packaged = packagedMemberName(asset);
proj.assetManifest = { format: "aquaflow-asset-manifest", version: 1, generatedAt: now, projectPath: out, assets: [asset] };
proj.savedAt = now;

fs.writeFileSync(out, createZip([
  { name: "project.aqua", data: JSON.stringify(proj, null, 2) },
  { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) },
  { name: asset.packaged, data: new Uint8Array(glb) },
]));
console.log(`→ ${out} · ${assetId} · ${gltf.meshes.length} meshes · ${gltf.materials.length} materials · ${(glb.length / 1048576).toFixed(1)} MB`);
