// "River Study": a natural river landscape in daylight for AquaFlow Render, built to judge realistic water against
// reference photos: a mossy chute, boulder rapids, a wide calm reach, a curtain fall over a rock ledge into a pool,
// basalt steps with a narrow channel, a wide shallow river over pebbles. No fountain show: a silent 30 s timeline,
// no jets and no show lights; views framed like the photos and a slow camera track through them.
//   vite-node --root . scripts/build-riverstudy.mjs <template.aquapkg> <site.glb> <out.aquapkg>
// The site model (riverstudy-model.py) writes <site.glb>.info.json with the ground heights the views need.
import fs from "node:fs"; import crypto from "node:crypto";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { validateGlb } from "/src/components/preview/modelLibrary.js";
import { packagedMemberName } from "/src/project/assetManifest.js";
import { compileStudio, inventory } from "/src/show/showModel.js";
import { poolCenter } from "/src/engineering/geometryContract.js";
import { POOLS, FEATURES, VIEWS } from "./riverstudy-plan.mjs";
const [tpl, sitePath, out] = process.argv.slice(2), NAME = "River Study — natural river in daylight", now = new Date().toISOString(), r3 = (v) => Math.round(v * 1000) / 1000;
const END = 30;
const proj = JSON.parse(zipText(readZip(new Uint8Array(fs.readFileSync(tpl))).get("project.aqua")));
const info = JSON.parse(fs.readFileSync(sitePath + ".info.json", "utf8"));
const basins = POOLS.map((p) => ({ id: `basin-${p.id}`, name: p.name, type: "polygon", closed: true, outer: p.outer, holes: [], depthZones: [], waterLevel: p.level }));
const geometry = { type: "polygon", closed: true, points: POOLS[0].outer }, center = poolCenter(geometry, {}, "polygon");

// ── views (plan point + eye height above the ground there) and a slow track through them ─────────
const shift = (x, h, y) => ({ x: r3(x - center.cx), y: r3(h), z: r3(y - center.cy) });
const views = VIEWS.map((v) => ({ id: v.id, name: v.name, position: shift(v.at.x, v.z ?? (info.views[v.id] + v.eye), v.at.y), target: shift(v.to.x, v.to.z, v.to.y), fov: v.fov }));
const order = ["overview", "curtain", "basalt", "pebbles", "rapids", "chute", "closeup"], per = END / order.length;
const keys = order.flatMap((id, i) => {
  const v = views.find((q) => q.id === id), d = { x: v.target.x - v.position.x, z: v.target.z - v.position.z }, l = Math.hypot(d.x, d.z) || 1, k = Math.min(1.2, l * 0.06);
  const p1 = { x: r3(v.position.x + (d.x / l) * k), y: v.position.y, z: r3(v.position.z + (d.z / l) * k) };   // creep toward the subject
  return [{ id: `k${i}a`, t: r3(i * per), position: v.position, target: v.target, fov: v.fov, ease: "linear", label: v.name }, { id: `k${i}b`, t: r3((i + 1) * per - 0.02), position: p1, target: v.target, fov: v.fov, ease: "cut" }];
});

// ── the show: nothing plays (no fixtures); a 30 s silent timeline ─────────────────────────────
const items = inventory([], [], center), studio = { ...proj.programmer.studio, groups: [], recipes: [], presets: [], legacyClips: [], markers: [{ id: "mark-0", name: "Daylight", time: 0 }], tempo: [{ time: 0, bpm: 120 }] };
const { clips, issues } = compileStudio(studio, items);
if (issues.length) { console.log("ISSUES", issues); process.exitCode = 1; }

// ── the site model ───────────────────────────────────────────────────────────────────────────
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex"), idOf = (h) => `custom:${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
const glb = fs.readFileSync(sitePath); validateGlb(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length));
const h = sha(glb), assetId = idOf(h), asset = { id: `model:${assetId}`, role: "site_model", source: "library", name: "River-Study-site", type: "model/gltf-binary", path: null, locator: { assetId }, usedBy: "site-river", size: glb.length, sha256: h, relativePath: null };
asset.packaged = packagedMemberName(asset);
// A daylight look for now (the Render's own daylight will take over); misty air for the far hills.
const look = { exposure: 0.6, air: 0.0045, site: [2.6, 2.5, 2.3], skyTop: [0.35, 0.5, 0.8], skyLow: [0.7, 0.78, 0.85], ground: [0.25, 0.22, 0.18], stars: 0, daylight: true };
const studioBlock = () => ({ version: 1, views, streetLamps: [], pictures: [], look });
const T = (x, hh, y) => ({ position: { x: r3(x - center.cx), y: r3(hh), z: r3(y - center.cy) }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 });
const models = [{ id: "site-river", name: "River Study (terrain, river, rocks, trees)", type: "model", parentId: null, transform: T(0, info.lowest ?? 0, 0), visible: true, locked: true,
  props: { assetId, assetName: "River-Study-site", waterFlow: { amount: 0.9, speed: 1.6, materials: ["fall ledge rock wet"] }, renderStudio: null, waterFeatures: FEATURES } }];

// ── package ──────────────────────────────────────────────────────────────────────────────────
Object.assign(proj, { nodes: [], connections: [], devices: [], savedAt: now });
proj.timelineTracks = [];
Object.assign(proj.engineering, { name: NAME, id: "aquaflow-river-study", projectName: NAME, pool_type: "polygon", params: {}, geometry, basins, fixtures: [], groups: [], site_models: models, site_surfaces: [], cad_underlay: null, measurements: [], guide_paths: [], water_features: FEATURES, media_surfaces: [], media_library: [], depth_zones: [], manualPipes: [], pipes: [], hydraulics: null, solved_hydraulics: null, bom: null, exported_at: now });
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], patternDefinitions: [], stems: null, musicCache: null, audioFile: null, audioBuffer: null, audioDuration: END, audioFileReference: null, playback: { ready: true, startTime: 0, duration: END, loop: true } };
proj.show = { ...proj.show, id: "aquaflow-river-study-show", name: NAME, bpm: 120, duration: END, loop: true }; proj.project = { ...proj.project, id: "aquaflow-river-study", name: NAME, revision: 1, createdAt: now, modifiedAt: now };
proj.render = { ...proj.render, studioLook: true, cameraMode: "animated", activeCameraView: "curtain", cameraViews: views, cameraTrack: { enabled: true, keys }, bakeStart: 0, bakeDuration: END, bakeAudio: false };
proj.automation = { ...(proj.automation || {}), audioData: null };
proj.renderStudio = studioBlock(); models[0].props.renderStudio = studioBlock();
proj.assetManifest = { format: "aquaflow-asset-manifest", version: 1, generatedAt: now, projectPath: out, assets: [asset] };
fs.writeFileSync(out, createZip([{ name: "project.aqua", data: JSON.stringify(proj) }, { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) }, { name: asset.packaged, data: new Uint8Array(glb) }]));
console.log(`${FEATURES.length} water features (${FEATURES.filter((f) => f.type === "river").length} rivers, ${FEATURES.filter((f) => f.type === "fall").length} falls), 1 pool, ${views.length} views, ${clips.length} clips, ${END} s, centre ${center.cx.toFixed(2)} ${center.cy.toFixed(2)}, ${info.triangles?.total} triangles -> ${out} ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
