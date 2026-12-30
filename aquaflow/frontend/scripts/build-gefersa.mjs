// The Gefersa river as an AquaFlow project: the river runs (gefersa_river.py) and, when there is one, the rest of the site
// (gefersa_site.py) as site models, a daylight look, saved views and a slow walk along the water.
//   vite-node --root . scripts/build-gefersa.mjs <template.aquapkg> <glb folder> <out.aquapkg> [S1,S2,...]
// World frame of the GLBs: x east, y up, z south, metres. Nothing plays: a silent timeline.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { validateGlb } from "/src/components/preview/modelLibrary.js";
import { packagedMemberName } from "/src/project/assetManifest.js";
import { compileStudio, inventory } from "/src/show/showModel.js";
const [tpl, dir, out, only] = process.argv.slice(2), NAME = "Gefersa river", now = new Date().toISOString(), r3 = (v) => Math.round(v * 1000) / 1000;
const runs = (only ? only.split(",") : ["S1", "S2", "S3", "S4", "S5"]).filter((r) => fs.existsSync(path.join(dir, `${r}.glb`))), info = Object.fromEntries(runs.map((r) => [r, JSON.parse(fs.readFileSync(path.join(dir, `${r}.json`), "utf8"))]));

// ── places along a run: s metres down it, n metres across, h above the water there ─────────────
const at = (r, s, n, h) => {
  const q = info[r], k = Math.max(0, Math.min(q.level.length - 1, Math.round(s / q.step))); let lv = null; for (let d = 0; lv === null && d < q.level.length; d++) lv = q.level[k + d] ?? q.level[k - d] ?? null;
  const a = q.start + s; return { x: r3(q.origin[0] + q.dir[0] * a + q.side[0] * n), y: r3(lv + h), z: r3(q.origin[1] + q.dir[1] * a + q.side[1] * n) };
};
const view = (id, name, r, from, to, fov) => ({ id, name, position: at(r, ...from), target: at(r, ...to), fov });
const views = [], keys = [];
for (const r of runs) {
  const L = info[r].length, A = ["S1", "S2", "S3"].includes(r), m = L * 0.5;
  views.push(view(`${r}-up`, `${r} looking upstream`, r, [Math.min(L - 1, m + 7), 0.3, A ? 1.15 : 1.1], [m - 3, 0, A ? -0.1 : 0], A ? 46 : 48));
  views.push(view(`${r}-close`, `${r} close to the water`, r, [m + 1.9, 0.5, 0.42], [m - 1.4, -0.15, 0.02], 44));
  views.push(view(`${r}-side`, `${r} from the bank`, r, [m + 3.6, 2.2, 1.7], [m - 1.6, -0.5, 0], 50));
  views.push(view(`${r}-top`, `${r} from above`, r, [m + 5, 0.2, 7], [m, 0, 0], 50));
}
// the walk: up each run at 0.45 m/s, 12 s a run, cut between them
let t = 0; for (const r of runs) { const L = info[r].length, a = Math.min(L - 1, L * 0.5 + 8), g = 5.4; keys.push({ id: `k-${r}-a`, t: r3(t), position: at(r, a, 0.3, 1.2), target: at(r, a - 9, 0, 0), fov: 48, ease: "linear", label: r }); keys.push({ id: `k-${r}-b`, t: r3(t + 11.98), position: at(r, a - g, 0.3, 1.2), target: at(r, a - g - 9, 0, 0), fov: 48, ease: "cut" }); t += 12; }
const END = Math.max(12, t);

const proj = JSON.parse(zipText(readZip(new Uint8Array(fs.readFileSync(tpl))).get("project.aqua")));
const studio = { ...proj.programmer.studio, groups: [], recipes: [], presets: [], legacyClips: [], markers: [{ id: "mark-0", name: "Daylight", time: 0 }], tempo: [{ time: 0, bpm: 120 }] };
const { clips, issues } = compileStudio(studio, inventory([], [], { cx: 0, cy: 0 })); if (issues.length) { console.log("ISSUES", issues); process.exitCode = 1; }
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex"), idOf = (h) => `custom:${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
const look = { sky: "sunny", sunAz: 300, sunEl: 47, clouds: 0.38, haze: 0.06, exposure: 0.95, bloom: 0.018, wide: 0.004, vignette: 0.2, grain: 0.004, absorb: [0.36, 0.17, 0.23], scatter: [0.010, 0.015, 0.010], caustics: 0.8, chop: 1, collide: false };
const assets = [], files = [], models = [];
for (const name of [...runs, ...["site", "site_b", "site_c"].filter((n) => fs.existsSync(path.join(dir, `${n}.glb`)))]) {
  const glb = fs.readFileSync(path.join(dir, `${name}.glb`)); validateGlb(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length));
  const j = JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), "utf8")), h = sha(glb), assetId = idOf(h), a = { id: `model:${assetId}`, role: "site_model", source: "library", name: `Gefersa-${name}`, type: "model/gltf-binary", path: null, locator: { assetId }, usedBy: `site-${name}`, size: glb.length, sha256: h, relativePath: null };
  a.packaged = packagedMemberName(a); assets.push(a); files.push({ name: a.packaged, data: new Uint8Array(glb) });
  models.push({ id: `site-${name}`, name: ({ site: "Ground, roads and hills", site_b: "Buildings", site_c: "Facades, signs and fences" })[name] || `River ${name}`, type: "model", parentId: null, transform: { position: { x: 0, y: r3(j.lowest), z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 }, visible: true, locked: true, props: { assetId, assetName: a.name } });
}
const block = () => ({ version: 1, views, streetLamps: [], pictures: [], look }), q = 1, geometry = { type: "polygon", closed: true, points: [{ x: -q, y: -q }, { x: q, y: -q }, { x: q, y: q }, { x: -q, y: q }] };
Object.assign(proj, { nodes: [], connections: [], devices: [], savedAt: now, timelineTracks: [] });
Object.assign(proj.engineering, { name: NAME, id: "aquaflow-gefersa-river", projectName: NAME, pool_type: "polygon", params: {}, geometry, basins: [], blank_site: true, fixtures: [], groups: [], site_models: models, site_surfaces: [], cad_underlay: null, measurements: [], guide_paths: [], water_features: [], media_surfaces: [], media_library: [], led_facades: [], depth_zones: [], manualPipes: [], pipes: [], hydraulics: null, solved_hydraulics: null, bom: null, exported_at: now });
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], patternDefinitions: [], stems: null, musicCache: null, audioFile: null, audioBuffer: null, audioDuration: END, audioFileReference: null, playback: { ready: true, startTime: 0, duration: END, loop: true } };
proj.show = { ...proj.show, id: "aquaflow-gefersa-show", name: NAME, bpm: 120, duration: END, loop: true }; proj.project = { ...proj.project, id: "aquaflow-gefersa", name: NAME, revision: 1, createdAt: now, modifiedAt: now };
proj.render = { ...proj.render, studioLook: true, cameraMode: "animated", activeCameraView: views[0].id, cameraViews: views, cameraTrack: { enabled: true, keys }, bakeStart: 0, bakeDuration: END, bakeAudio: false, renderStudio: undefined };
proj.automation = { ...(proj.automation || {}), audioData: null }; proj.renderStudio = block(); models[0].props.renderStudio = block();
proj.assetManifest = { format: "aquaflow-asset-manifest", version: 1, generatedAt: now, projectPath: out, assets };
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, createZip([{ name: "project.aqua", data: JSON.stringify(proj) }, { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) }, ...files]));
fs.writeFileSync(path.join(dir, "views.json"), JSON.stringify(views)); console.log(`${runs.join(" ")}: ${views.length} views, ${END} s -> ${out} ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
