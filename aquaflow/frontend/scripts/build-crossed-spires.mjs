// Crossed Spires Roundabout — volcano centre, 90 running jets, Afar salt slope lit for the night.
//   vite-node build-crossed-spires.mjs <template.aquapkg> <model.glb> <out.aquapkg>
// <model.glb> is the volcano / Afar-salt GLB made by crossed-spires-volcano-model.py (Blender) from
// the client's Crossed-spires-roundabout GLB. It goes in the package as an imported library model
// (assets/…), as "Import Blender GLB…" + Package would store it.
//
// Site (glTF metres, basin centre moved to the origin; the model is lifted 0.18 m so its lowest
// point sits on the ground, so the volcano crust top is at +0.86 m):
//   Centre circle  r < 4.8 m   volcano crust with glowing spiral fissures round the monument plinth
//   Running ring   r = 4.6 m   90 vertical jets, each with a valve and an RGB light, chasing round
//   Lava vents     r = 2.9 m   8 vents: high-pressure fog lit red + a flame jet (the video's plume)
//   Salt slope     r 5.0–6.35  Afar salt crust; 32 + 40 linear RGBW bars on its top edge and foot
import fs from "node:fs";
import crypto from "node:crypto";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { createDefaultEngineeringProject } from "/src/engineering/engineeringProject.js";
import { validateGlb } from "/src/components/preview/modelLibrary.js";
import { packagedMemberName } from "/src/project/assetManifest.js";
import { getDefaultEngineering } from "/src/data/fixtureLibrary.js";
import { compileStudio, inventory, newRecipe, readStudio } from "/src/show/showModel.js";

const [tplPath, glbPath, out] = process.argv.slice(2);
const NAME = "Crossed Spires Roundabout — Volcano";
const now = new Date().toISOString();
const r3 = (v) => Math.round(v * 1000) / 1000;
const DEG = Math.PI / 180, BAR = 10.197;
const TOP = 0.86;                 // volcano crust / coping top in AquaFlow (model lifted 0.18 m)
// The preview mounts elevated fixtures by engineering.mountHeightM, metres above its water
// surface (y 0.02), not by fixture z; water is caught just under the crust (catchAtM).
const MOUNT = r3(TOP - 0.02), CATCH = r3(MOUNT - 0.04);
const toCentre = (a) => r3(((a + 180) % 360 + 360) % 360);
const JET = "nozzle_straight_jet_dn20", JET_H = 2.2;
const LAVA = "#ff3a00", EMBER = "#ff7a10", SALT = "#ffe4bc";

// ── fixtures ─────────────────────────────────────────────────────────────────────────────────
const fixtures = [];
const groups = new Map();
const add = (f, group) => {
  fixtures.push({ z: 0, rotation: 0, visible: true, ...f, engineering: { ...getDefaultEngineering(f.type), ...(f.engineering || {}) } });
  if (group) (groups.get(group) || groups.set(group, []).get(group)).push(f.id);
  return f.id;
};
const at = (r, a) => ({ x: r3(r * Math.cos(a * DEG)), y: r3(r * Math.sin(a * DEG)) });
function jetAt(reach) {
  const e = getDefaultEngineering(JET), eff = Number(e.heightEfficiency) || 0.75;
  const p = reach / (eff * BAR), p0 = Number(e.pressureBar) || p, q0 = Number(e.flowLpm) || 40;
  return { pressureBar: r3(p), flowLpm: r3(q0 * Math.sqrt(p / p0)) };
}

// 90 running jets on the crust edge, counted clockwise from the east (+x).
for (let i = 0; i < 90; i++) {
  const a = -i * 4, n = String(i + 1).padStart(2, "0"), id = `run-${n}`, p = at(4.6, a);
  add({ id, type: JET, label: `Running jet ${i + 1}`, ...p, z: TOP, zone: "running-ring", groupId: "running-ring",
    engineering: { ...jetAt(JET_H), jetHeightM: JET_H, reachM: JET_H, aimDeg: 0, aimAzimuthDeg: 0,
      mountHeightM: MOUNT, catchAtM: CATCH, support: "none",
      solenoidValveId: `${id}-valve`, pumpId: "pump-ring", designStatus: "Concept — verify with the supplier" } }, "Running jets");
  add({ id: `${id}-valve`, type: "valve_solenoid_dn15_24v", label: `Valve · running jet ${i + 1}`, ...at(4.45, a), z: TOP - 0.3,
    zone: "running-ring", engineering: { controlledFixtureId: id, pumpId: "pump-ring" } }, "Running valves");
  add({ id: `${id}-light`, type: "light_uw_rgb_18w", label: `Light · running jet ${i + 1}`, ...at(4.68, a), z: TOP,
    zone: "running-ring", engineering: { pairedNozzleId: id, defaultColor: EMBER, mountHeightM: MOUNT, aimDeg: 6, aimAzimuthDeg: toCentre(a) } }, "Jet lights");
}

// 8 lava vents round the monument plinth (plinth is 5.3 × 2 m; r 2.9 clears it).
for (let i = 0; i < 8; i++) {
  const a = 22.5 + i * 45, n = i + 1, p = at(2.9, a);
  add({ id: `vent-${n}-fog`, type: "nozzle_fog_highpressure", label: `Lava vent ${n} · steam`, ...p, z: TOP, zone: "volcano",
    engineering: { pumpId: "pump-mist", mountHeightM: MOUNT, catchAtM: CATCH, support: "none", designStatus: "Concept — high-pressure fog, lit red from below" } }, "Vent steam");
  add({ id: `vent-${n}-light`, type: "light_uw_rgb_18w", label: `Lava vent ${n} · red light`, ...at(2.75, a), z: TOP, zone: "volcano",
    engineering: { defaultColor: LAVA, pairedNozzleId: `vent-${n}-fog`, mountHeightM: MOUNT, aimDeg: 8, aimAzimuthDeg: r3(a) } }, "Vent lights");
  add({ id: `vent-${n}-flame`, type: "effect_flame_single", label: `Lava vent ${n} · flame`, ...at(3.05, a), z: TOP, zone: "volcano",
    engineering: { mountHeightM: MOUNT, support: "none", jetHeightM: 1.2, designStatus: "Concept — gas flame in a public roundabout needs a fire-safety approval; the steam vents alone give the look" } }, "Vent flames");
}

// Salt slope lights: linear RGBW bars, 1 m each, tangent to the ring.
const bars = (group, label, r, z, count) => {
  for (let i = 0; i < count; i++) {
    const a = (360 * i) / count;
    add({ id: `${group.toLowerCase().replace(/\W+/g, "-")}-${i + 1}`, type: "light_linear_rgbw_1m", label: `${label} ${i + 1}`,
      ...at(r, a), z, rotation: r3((a + 90) % 360), zone: "salt-slope", engineering: { defaultColor: SALT, mountHeightM: r3(z - 0.02) } }, group);
  }
};
bars("Salt top LEDs", "Salt slope top LED", 5.05, 0.645 + 0.18, 32);
bars("Salt foot LEDs", "Salt slope foot LED", 6.31, 0.20 + 0.18, 40);

// Pumps (VFD) sized from flow and head; mist pump for the vents.
const pump = (id, label, group, x) => {
  const nz = groups.get(group).map((m) => fixtures.find((f) => f.id === m));
  const flow = nz.reduce((s, f) => s + f.engineering.flowLpm, 0), head = Math.max(...nz.map((f) => f.engineering.pressureBar * BAR)) + 5;
  const kw = (flow / 60000) * 1000 * 9.81 * head / 0.65 / 1000;
  const sizes = [[0.75, "0_75"], [1.1, "1_1"], [1.5, "1_5"], [2.2, "2_2"], [3.0, "3_0"], [4.0, "4_0"], [5.5, "5_5"], [7.5, "7_5"]];
  const s = sizes.find(([k]) => k >= kw * 1.15);
  const type = s ? `pump_inline_vfd_pump_${s[1]}kw` : "pump_dry_centrifugal_15kw";
  add({ id, type, label, x, y: -9, zone: "plant-room", groupId: "pumps",
    engineering: { servesValveIds: nz.map((f) => f.engineering.solenoidValveId).filter(Boolean), controlType: "VFD", designFlowLpm: r3(flow), designHeadM: r3(head) } }, "Pumps");
  console.log(`${label.padEnd(26)} ${nz.length} jets · ${Math.round(flow)} L/min · head ${head.toFixed(1)} m · ~${kw.toFixed(1)} kW → ${type}`);
};
pump("pump-ring", "Running ring pump (VFD)", "Running jets", -1);
add({ id: "pump-mist", type: "pump_high_pressure_mist_2_2kw", label: "Lava vent fog pump", x: 1, y: -9, zone: "plant-room", groupId: "pumps",
  engineering: { servesFixtureIds: groups.get("Vent steam") } }, "Pumps");

// ── project ──────────────────────────────────────────────────────────────────────────────────
const glb = fs.readFileSync(glbPath);
const gltf = validateGlb(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength));
const sha256 = crypto.createHash("sha256").update(glb).digest("hex"), h = sha256;
// Deterministic id: rebuilding from the same GLB reuses the library entry instead of adding a copy.
const assetId = `custom:${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
const assetName = "Crossed-spires-roundabout-volcano";

const proj = JSON.parse(zipText(readZip(new Uint8Array(fs.readFileSync(tplPath))).get("project.aqua")));
const RADIUS = 4.8;
const circle = Array.from({ length: 48 }, (_, i) => at(RADIUS, (360 * i) / 48));
const model = {
  id: "site-crossed-spires-roundabout", name: "Crossed Spires Roundabout", type: "model", parentId: null,
  transform: { position: { x: -40, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 },
  visible: true, locked: true, props: { assetId, assetName },
};
const groupList = [...groups].map(([name, members]) => {
  const id = `group-${name.toLowerCase().replace(/\W+/g, "-")}`;
  return { id, uuid: id, owner: "model", name, members };
});
proj.engineering = {
  ...createDefaultEngineeringProject(),
  name: NAME, id: "aquaflow-crossed-spires-roundabout", projectName: NAME,
  pool_type: "circular",
  params: { width: 2 * RADIUS, length: 2 * RADIUS, radius: RADIUS, depth: 0.6, units: "m", design_head_m: 20 },
  depth_zones: [{ id: "display", zone: "display", label: "Volcano basin", depth: 0.6, color: "#7a2a10", points: circle }],
  fixtures, groups: groupList, site_models: [model], exported_at: now,
};
proj.devices = []; proj.nodes = []; proj.connections = [];

// ── show (90 s loop) ─────────────────────────────────────────────────────────────────────────
const items = inventory(fixtures);
const SG = [["Running jets", "#9fe8ff"], ["Jet lights", EMBER], ["Vent steam", "#ffd0c0"], ["Vent lights", LAVA],
  ["Vent flames", "#ff5a00"], ["Salt top LEDs", SALT], ["Salt foot LEDs", SALT]]
  .map(([name, color]) => ({ id: `group-${name.toLowerCase().replace(/\W+/g, "-")}`, name, memberFixtureIds: groups.get(name), orderMode: "engineering", color }));
const rec = (group, name, effect, start, duration, extra = {}) => ({ ...newRecipe(SG.find((x) => x.name === group).id, start), name, effect, duration,
  cycles: 1, spread: 1, intensity: 100, order: "engineering", color: SG.find((x) => x.name === group).color, ...extra });
const END = 90;
const recipes = [
  // The salt slope glows all night; a slow white wave runs round its foot in the salt section.
  rec("Salt top LEDs", "Salt edge glow", "static", 0, END),
  rec("Salt foot LEDs", "Salt foot glow", "static", 0, 50),
  rec("Salt foot LEDs", "Salt shimmer", "wave", 50, 20, { cycles: 3, order: "clockwise", color: "#ffffff" }),
  rec("Salt foot LEDs", "Salt foot glow", "static", 70, END - 70),
  // Volcano: steam and red light always; flames flicker in the eruption and the finale.
  rec("Vent lights", "Lava light", "static", 0, 30),
  rec("Vent lights", "Lava throbs", "pulse", 30, 20, { cycles: 10 }),
  rec("Vent lights", "Lava light", "static", 50, END - 50),
  rec("Vent steam", "Volcano steam", "static", 0, END),
  // Low flame level: the preview's flame rises faster with level (100 % reaches ~8 m); 30 %
  // gives the video's short tongue, about 1 m above the crust.
  rec("Vent flames", "Eruption flames", "sparkle", 30, 20, { cycles: 12, intensity: 30 }),
  rec("Vent flames", "Finale flames", "pulse", 74, 14, { cycles: 7, intensity: 30 }),
  // Running ring: chases round, reverses in the eruption, waves, then a full ring.
  // A wave keeps each jet up ~30 % of a lap, so a band of water runs round the ring (a chase
  // would give each of the 90 jets 1/90 of a lap: too short for the water to rise).
  rec("Running jets", "Jets run clockwise", "wave", 8, 22, { cycles: 4, order: "clockwise" }),
  rec("Jet lights", "Lights run with the jets", "wave", 8, 22, { cycles: 4, order: "clockwise" }),
  rec("Running jets", "Jets run back", "wave", 30, 20, { cycles: 5, order: "counter-clockwise" }),
  rec("Jet lights", "Lights run back", "wave", 30, 20, { cycles: 5, order: "counter-clockwise", color: LAVA }),
  rec("Running jets", "Ring ripples", "wave", 50, 20, { cycles: 8, order: "clockwise", spread: 0.5 }),
  rec("Jet lights", "Gold ripples", "wave", 50, 20, { cycles: 8, order: "clockwise", spread: 0.5, color: "#ffb030" }),
  rec("Running jets", "Full ring", "static", 70, 18),
  rec("Jet lights", "Full ring glow", "static", 70, 18, { color: EMBER }),
];
const studio = { ...readStudio({}), groups: SG, recipes, site: { basin: circle.map((p) => [p.x, p.y]), windMs: 0 },
  markers: [{ id: "m1", name: "Volcano wakes", time: 0, kind: "section" }, { id: "m2", name: "Running ring", time: 8, kind: "section" },
    { id: "m3", name: "Eruption", time: 30, kind: "section" }, { id: "m4", name: "Salt shimmer", time: 50, kind: "section" },
    { id: "m5", name: "Finale", time: 70, kind: "section" }] };
const { clips, issues } = compileStudio(studio, items);
if (issues.length) console.log("issues:", issues.slice(0, 8));
const byTrack = new Map();
for (const c of clips) (byTrack.get(c.trackId) || byTrack.set(c.trackId, []).get(c.trackId)).push(c);
proj.timelineTracks = items.flatMap((it) => (it.tracks || []).map((t) => ({ id: t.id, fixtureId: it.id, deviceId: it.id, label: `${it.label} · ${String(t.type).replace(/_/g, " ")}`,
  type: t.type, color: t.color || "#65d9d0", muted: false, solo: false, clips: byTrack.get(t.id) || [] })));
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], audioFile: null, audioBuffer: null, audioDuration: END,
  audioFileReference: null, musicCache: {}, stems: null };
proj.automation = { ...(proj.automation || {}), audioData: null };
proj.show = { ...proj.show, id: "aquaflow-crossed-spires-volcano-show", name: NAME, bpm: 120, duration: END };
proj.project = { ...proj.project, id: "aquaflow-crossed-spires-roundabout", name: NAME, revision: 2, createdAt: now, modifiedAt: now };
// Studio look (StudioShowView) does not draw site models; the classic 3D view (ModelLayer) does.
// Camera views for this site (the template's views were for its own fountain).
proj.render = { ...proj.render, environment: "night", windX: 0, windZ: 0, studioLook: false, cameraMode: "named",
  activeCameraView: "roundabout-overview", savedViews: [],
  cameraViews: [
    { id: "roundabout-overview", name: "Roundabout at night", position: { x: 17, y: 11, z: -19 }, target: { x: 0, y: 1.6, z: 0 } },
    { id: "volcano-close", name: "Volcano and running ring", position: { x: 4.5, y: 4.2, z: -9.5 }, target: { x: 0, y: 1.2, z: 0 } },
    { id: "from-the-road", name: "From the road", position: { x: 0, y: 1.6, z: -15.5 }, target: { x: 0, y: 2.8, z: 0 } },
    { id: "plan", name: "Plan", position: { x: 0, y: 38, z: 0.01 }, target: { x: 0, y: 0, z: 0 } },
  ] };
proj.workspace = { activePanel: "preview" };

const asset = {
  id: `model:${assetId}`, role: "site_model", source: "library", name: assetName, type: "model/gltf-binary",
  path: null, locator: { assetId }, usedBy: model.id, size: glb.length, sha256, relativePath: null,
};
asset.packaged = packagedMemberName(asset);
proj.assetManifest = { format: "aquaflow-asset-manifest", version: 1, generatedAt: now, projectPath: out, assets: [asset] };
proj.savedAt = now;

fs.writeFileSync(out, createZip([
  { name: "project.aqua", data: JSON.stringify(proj) },
  { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) },
  { name: asset.packaged, data: new Uint8Array(glb) },
]));
console.log(`→ ${out} · ${fixtures.length} fixtures · ${clips.length} cues · ${recipes.length} patterns · model ${gltf.meshes.length} meshes, ${(glb.length / 1048576).toFixed(1)} MB`);
