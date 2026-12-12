// Crossed Spires Roundabout — volcano centre, 90 running jets round the sculpture, Dallol floor.
//   vite-node build-crossed-spires.mjs <template.aquapkg> <model.glb> <out.aquapkg>
// <model.glb> is the volcano / Afar-salt GLB made by crossed-spires-volcano-model.py (Blender) from
// the client's Crossed-spires-roundabout GLB. It goes in the package as an imported library model
// (assets/…), as "Import Blender GLB…" + Package would store it.
//
// Site (glTF metres, basin centre moved to the origin; the model is lifted 0.18 m so its lowest
// point sits on the ground, so the volcano crust top is at +0.86 m):
//   Centre circle  r < 4.8 m   volcano crust with glowing spiral fissures round the monument plinth
//   Running loop   0.5 m out from the monument plinth: 90 jets leaning 10° outward, each with a
//                  valve and a paired RGB light (lava colours) — a small eruption round the sculpture
//   Salt slope     r 5.0–6.35  Dallol floor: sulphur rimstone terraces, green / teal pools, lit
//                  from within in the model itself (no separate slope lights, no centre vents)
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

// 90 running jets on a loop 0.5 m out from the monument plinth (plinth 5.28 x 2.04 m, so the loop is a
// rounded rectangle, half-sides 3.14 x 1.52 m, corner radius 0.5 m, 17.78 m round: one jet every
// ~0.2 m), counted clockwise from the east (+x). Each jet leans 10 degrees outward, away from the
// sculpture, so the water opens like an eruption; its light sits just behind it and follows it.
const PA = 3.14, PB = 1.52, PR = 0.5;
const loopSegs = (() => {             // counter-clockwise from the east point (PA, 0)
  const ax = PA - PR, by = PB - PR, segs = [];
  const line = (x0, y0, x1, y1, nx, ny) => segs.push({ len: Math.hypot(x1 - x0, y1 - y0), at: (t) => ({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, nx, ny }) });
  const arc = (cx, cy, a0) => segs.push({ len: (Math.PI / 2) * PR, at: (t) => { const a = (a0 + 90 * t) * DEG; return { x: cx + PR * Math.cos(a), y: cy + PR * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a) }; } });
  line(PA, 0, PA, by, 1, 0); arc(ax, by, 0); line(ax, PB, -ax, PB, 0, 1); arc(-ax, by, 90);
  line(-PA, by, -PA, -by, -1, 0); arc(-ax, -by, 180); line(-ax, -PB, ax, -PB, 0, -1); arc(ax, -by, 270);
  line(PA, -by, PA, 0, 1, 0);
  return segs;
})();
const LOOP = loopSegs.reduce((s, g) => s + g.len, 0);
function onLoop(sCw) {                 // distance clockwise from the east point → point + outward normal
  let s = ((LOOP - sCw) % LOOP + LOOP) % LOOP;
  for (const g of loopSegs) { if (s <= g.len + 1e-9) return g.at(g.len ? s / g.len : 0); s -= g.len; }
  return loopSegs[0].at(0);
}
const TILT = 10;
for (let i = 0; i < 90; i++) {
  const n = String(i + 1).padStart(2, "0"), id = `run-${n}`, q = onLoop((LOOP * i) / 90);
  const out = r3(((Math.atan2(q.ny, q.nx) / DEG) % 360 + 360) % 360);
  const off = (d) => ({ x: r3(q.x + q.nx * d), y: r3(q.y + q.ny * d) });
  add({ id, type: JET, label: `Running jet ${i + 1}`, ...off(0), z: TOP, zone: "running-ring", groupId: "running-ring",
    engineering: { ...jetAt(JET_H), jetHeightM: JET_H, reachM: JET_H, aimDeg: TILT, aimAzimuthDeg: out,
      mountHeightM: MOUNT, catchAtM: CATCH, support: "none",
      solenoidValveId: `${id}-valve`, pumpId: "pump-ring", designStatus: "Concept — verify with the supplier" } }, "Running jets");
  add({ id: `${id}-valve`, type: "valve_solenoid_dn15_24v", label: `Valve · running jet ${i + 1}`, ...off(0.12), z: TOP - 0.3,
    zone: "running-ring", engineering: { controlledFixtureId: id, pumpId: "pump-ring" } }, "Running valves");
  add({ id: `${id}-light`, type: "light_uw_rgb_18w", label: `Light · running jet ${i + 1}`, ...off(-0.06), z: TOP,
    zone: "running-ring", engineering: { pairedNozzleId: id, defaultColor: EMBER, mountHeightM: MOUNT, aimDeg: 12, aimAzimuthDeg: out } }, "Jet lights");
}
// No lava vents and no slope LED bars any more: the floor model carries its own light.

// Pump (VFD) sized from flow and head.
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
pump("pump-ring", "Running ring pump (VFD)", "Running jets", 0);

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
const SG = [["Running jets", "#9fe8ff"], ["Jet lights", EMBER]]
  .map(([name, color]) => ({ id: `group-${name.toLowerCase().replace(/\W+/g, "-")}`, name, memberFixtureIds: groups.get(name), orderMode: "engineering", color }));
const rec = (group, name, effect, start, duration, extra = {}) => ({ ...newRecipe(SG.find((x) => x.name === group).id, start), name, effect, duration,
  cycles: 1, spread: 1, intensity: 100, order: "engineering", color: SG.find((x) => x.name === group).color, ...extra });
const END = 90;
const both = (name, effect, start, duration, water = {}, light = {}) => [
  rec("Running jets", name, effect, start, duration, water),
  rec("Jet lights", `${name} · light`, effect, start, duration, { ...water, intensity: 100, ...light }),
];
// A little volcano eruption round the sculpture: the ring rumbles low and flickers red, spits
// random bursts, then throws up a lava fountain and runs like a lava flow round the plinth.
const recipes = [
  ...both("Rumble", "sparkle", 0, 10, { cycles: 20, intensity: 35 }, { color: LAVA }),
  ...both("Lava runs round", "wave", 10, 18, { cycles: 3, order: "clockwise" }, { color: EMBER }),
  ...both("First spits", "sparkle", 28, 8, { cycles: 16, intensity: 70 }, { color: "#ffb020" }),
  ...both("Eruption", "static", 36, 6, { intensity: 100 }, { color: "#fff0c0" }),
  ...both("Lava fountain throbs", "pulse", 42, 12, { cycles: 8, intensity: 90 }, { color: LAVA }),
  ...both("Lava flows back", "wave", 54, 16, { cycles: 4, order: "counter-clockwise", intensity: 80 }, { color: EMBER }),
  ...both("Ash bursts", "sparkle", 70, 8, { cycles: 24, intensity: 100 }, { color: "#ff7a10" }),
  ...both("Final eruption", "static", 78, 10, { intensity: 100 }, { color: LAVA }),
];
const studio = { ...readStudio({}), groups: SG, recipes, site: { basin: circle.map((p) => [p.x, p.y]), windMs: 0 },
  markers: [{ id: "m1", name: "Rumble", time: 0, kind: "section" }, { id: "m2", name: "Lava runs", time: 10, kind: "section" },
    { id: "m3", name: "Eruption", time: 28, kind: "section" }, { id: "m4", name: "Lava flows back", time: 54, kind: "section" },
    { id: "m5", name: "Final eruption", time: 70, kind: "section" }] };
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
    { id: "dallol-floor", name: "Dallol floor close-up", position: { x: 8.2, y: 2.4, z: -4.2 }, target: { x: 5.4, y: 0.5, z: -1.4 } },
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
