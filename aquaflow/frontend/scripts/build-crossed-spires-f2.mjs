// Crossed Spires Roundabout "f2" — the volcano design plus the client's six boxes:
// 5 laser jumping jets on each box, arching inward onto the salt slope, and 6 air shooters
// ("compressor" jets) on a circle round the sculpture.
//   vite-node build-crossed-spires-f2.mjs <volcano.aquapkg> <f2.glb> <out.aquapkg>
// <volcano.aquapkg> is the first design (build-crossed-spires.mjs); it is only read: its 90 running
// jets, valves, lights, pump and 90 s eruption show are kept as they are. <f2.glb> is the volcano
// model with the six boxes added (crossed-spires-f2-model.py).
//
// Site (metres from the basin centre, heights above the ground; the model is lifted 0.18 m):
//   Boxes          six, every 60 degrees from the east, r 8.90–10.07, 2.0 m wide, top at +0.857
//   Laser jets     on each box 5 in a row across it at r 9.485, 0.36 m apart, aimed at the centre,
//                  leaning 35.5 degrees from vertical: a 3.8 m arch landing mid-slope (r 5.7)
//   Salt slope     r 5.0–6.35, falling from +0.81 to +0.34 (the Dallol floor under the overflow)
//   Air shooters   six on r 3.3, between the plinth corners (r 2.83) and the running ring (r 3.78),
//                  halfway between the boxes' directions, 9 m shots
import fs from "node:fs";
import crypto from "node:crypto";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { validateGlb } from "/src/components/preview/modelLibrary.js";
import { packagedMemberName } from "/src/project/assetManifest.js";
import { getDefaultEngineering } from "/src/data/fixtureLibrary.js";
import { compileStudio, inventory, newRecipe } from "/src/show/showModel.js";
import { solveReachSpeed } from "/src/components/preview/elevatedNozzles.js";
import { RENDER_PHYSICS, SOLVER_DT } from "/src/components/preview/designTrajectory.js";

const [basePath, glbPath, out] = process.argv.slice(2);
const NAME = "Crossed Spires Roundabout — F2 · laser jets and air shooters";
const now = new Date().toISOString();
const r3 = (v) => Math.round(v * 1000) / 1000;
const DEG = Math.PI / 180, BAR = 10.197;
const TOP = 0.86, MOUNT = r3(TOP - 0.02), CATCH = r3(MOUNT - 0.04);   // volcano crust, as in the first design
const BOX_TOP = 0.857, BOX_R = 9.485, BOX_STEP = 0.36;
const SLOPE_R = 5.7, SLOPE_Y = 0.57;            // where the arches land: mid-slope, and the floor's height there
const LEAN = 35.5;                              // degrees from vertical (the Studio view draws a jumping jet at 0.62 rad)
const LASER = "nozzle_laser_laminar", SHOOTER = "nozzle_air_shooter_24e_30m_oase";
const SHOOTER_R = 3.3, SHOOTER_H = 9;
const SULPHUR = "#ffd21f", ACID = "#8dff3a", TEAL = "#2fe0c0", LAVA = "#ff3a00", EMBER = "#ff7a10";

// ── the first design ─────────────────────────────────────────────────────────────────────────
const proj = JSON.parse(zipText(readZip(new Uint8Array(fs.readFileSync(basePath))).get("project.aqua")));
const fixtures = proj.engineering.fixtures;
const baseCount = fixtures.length;
const groups = new Map();
const add = (f, group) => {
  fixtures.push({ z: 0, rotation: 0, visible: true, ...f, engineering: { ...getDefaultEngineering(f.type), ...(f.engineering || {}) } });
  if (group) (groups.get(group) || groups.set(group, []).get(group)).push(f.id);
  return f.id;
};

// ── the arch: one lean, two renderers ────────────────────────────────────────────────────────
// Studio look (EasyScene): launch speed √(2·g·jetHeightM), no drag on the fall, 0.35 /s on the run.
function studioRun(H, y0, yLand) {
  const G = 9.81, DRAG = 0.35, th = 0.62, v0 = Math.sqrt(2 * G * H), vy = v0 * Math.cos(th);
  const t = (vy + Math.sqrt(vy * vy + 2 * G * (y0 - yLand))) / G;
  return v0 * Math.sin(th) * (1 - Math.exp(-DRAG * t)) / DRAG;
}
// Classic view (nozzleEmitters): launch speed solved from reachM along the aim; the renderer's own
// gravity and drag carry the water to the catch height.
function classicRun(R, y0, yLand) {
  const { gravity: g, drag: k } = RENDER_PHYSICS.water, v = solveReachSpeed(R, LEAN), dt = SOLVER_DT;
  let u = v * Math.sin(LEAN * DEG), w = v * Math.cos(LEAN * DEG), s = 0, y = y0;
  for (let i = 0; i < 20000; i++) {
    const sp = Math.hypot(u, w);
    u += -u * k * sp * dt; w += (-g - w * k * sp) * dt;
    const ns = s + u * dt, ny = y + w * dt;
    if (w < 0 && ny <= yLand) return s + (ns - s) * (y - yLand) / (y - ny);
    s = ns; y = ny;
  }
  return s;
}
const solve = (fn, target, lo, hi) => { for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (fn(m) < target) lo = m; else hi = m; } return (lo + hi) / 2; };

function laminarAt(H) {
  const e = getDefaultEngineering(LASER), eff = Number(e.heightEfficiency) || 0.85;
  const p = H / (eff * BAR), p0 = Number(e.pressureBar) || p, q0 = Number(e.flowLpm) || 50;
  return { pressureBar: r3(p), flowLpm: r3(q0 * Math.sqrt(p / p0)) };
}

// ── 6 boxes × 5 laser jumping jets ───────────────────────────────────────────────────────────
const azimuth = (x, y) => r3(((Math.atan2(y, x) / DEG) % 360 + 360) % 360);
let report = null;
for (let b = 0; b < 6; b++) {
  const th = b * 60 * DEG, c = Math.cos(th), s = Math.sin(th);
  for (let j = 0; j < 5; j++) {
    const side = (j - 2) * BOX_STEP;
    const x = BOX_R * c - side * s, y = BOX_R * s + side * c;
    const run = Math.hypot(x, y) - SLOPE_R, aim = azimuth(-x, -y);
    const H = solve((h) => studioRun(h, BOX_TOP + 0.15, SLOPE_Y), run, 0.3, 8);
    // The classic view's laminar emitter starts 0.243 m above its mount (measured in the scene).
    const R = solve((r) => classicRun(r, BOX_TOP + 0.223, SLOPE_Y), run, 0.3, 12);
    if (!report) report = { run, H, R };
    const id = `laser-${b + 1}-${j + 1}`, label = `box ${b + 1} · ${j + 1}`, zone = `box-${b + 1}`;
    const at = (d) => ({ x: r3(x - (x / Math.hypot(x, y)) * d), y: r3(y - (y / Math.hypot(x, y)) * d) });
    add({ id, type: LASER, label: `Laser jet · ${label}`, ...at(0), z: BOX_TOP, rotation: aim, zone, groupId: "laser-jets",
      engineering: { ...laminarAt(H), jetHeightM: r3(H), reachM: r3(R), aimDeg: LEAN, aimAzimuthDeg: aim,
        mountHeightM: r3(BOX_TOP - 0.02), catchAtM: r3(SLOPE_Y - 0.02), support: "none", archRunM: r3(run),
        solenoidValveId: `${id}-valve`, pumpId: "pump-laser", designStatus: "Concept — verify with the supplier" } }, "Laser jets");
    groups.get(`Laser box ${b + 1}`)?.push(id) || groups.set(`Laser box ${b + 1}`, [id]);
    add({ id: `${id}-valve`, type: "valve_solenoid_dn15_24v", label: `Valve · laser jet ${label}`, ...at(-0.14), z: r3(BOX_TOP - 0.3),
      zone, engineering: { controlledFixtureId: id, pumpId: "pump-laser" } }, "Laser jet valves");
    add({ id: `${id}-light`, type: "light_uw_rgb_18w", label: `Light · laser jet ${label}`, ...at(0.07), z: BOX_TOP,
      zone, engineering: { pairedNozzleId: id, defaultColor: SULPHUR, mountHeightM: r3(BOX_TOP - 0.02), aimDeg: LEAN, aimAzimuthDeg: aim } }, "Laser jet lights");
  }
}
console.log(`laser arch: ${report.run.toFixed(2)} m run to r ${SLOPE_R} · velocity head ${report.H.toFixed(2)} m (Studio look) · reach ${report.R.toFixed(2)} m (classic view)`);

// ── 6 air shooters round the sculpture ───────────────────────────────────────────────────────
for (let i = 0; i < 6; i++) {
  const a = (30 + 60 * i) * DEG;
  add({ id: `air-${i + 1}`, type: SHOOTER, label: `Air shooter ${i + 1}`, x: r3(SHOOTER_R * Math.cos(a)), y: r3(SHOOTER_R * Math.sin(a)), z: TOP,
    zone: "sculpture-ring", groupId: "air-shooters",
    engineering: { jetHeightM: SHOOTER_H, reachM: SHOOTER_H, mountHeightM: MOUNT, catchAtM: CATCH, support: "none",
      airSourceId: "air-compressor", designStatus: "Concept — verify with the supplier" } }, "Air shooters");
}
const shot = getDefaultEngineering(SHOOTER);
add({ id: "air-compressor", type: "air_compressor_7_5kw", label: "Air compressor · air shooters", x: -1.6, y: -9, zone: "plant-room", groupId: "pumps",
  engineering: { servesFixtureIds: groups.get("Air shooters"), airPerShotL: shot.airPerShotL, cycleS: shot.cycleS } }, "Air supply");

// Laser jet pump (VFD), sized from flow and head as the ring pump was.
{
  const nz = groups.get("Laser jets").map((m) => fixtures.find((f) => f.id === m));
  const flow = nz.reduce((s, f) => s + f.engineering.flowLpm, 0), head = Math.max(...nz.map((f) => f.engineering.pressureBar * BAR)) + 5;
  const kw = (flow / 60000) * 1000 * 9.81 * head / 0.65 / 1000;
  const sizes = [[0.75, "0_75"], [1.1, "1_1"], [1.5, "1_5"], [2.2, "2_2"], [3.0, "3_0"], [4.0, "4_0"], [5.5, "5_5"], [7.5, "7_5"]];
  const type = `pump_inline_vfd_pump_${sizes.find(([k]) => k >= kw * 1.15)[1]}kw`;
  add({ id: "pump-laser", type, label: "Laser jet pump (VFD)", x: 1.6, y: -9, zone: "plant-room", groupId: "pumps",
    engineering: { servesValveIds: nz.map((f) => f.engineering.solenoidValveId), controlType: "VFD", designFlowLpm: r3(flow), designHeadM: r3(head) } }, "Pumps");
  console.log(`Laser jet pump             ${nz.length} jets · ${Math.round(flow)} L/min · head ${head.toFixed(1)} m · ~${kw.toFixed(1)} kW → ${type}`);
}

// ── project ──────────────────────────────────────────────────────────────────────────────────
const glb = fs.readFileSync(glbPath);
const gltf = validateGlb(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength));
const sha256 = crypto.createHash("sha256").update(glb).digest("hex"), h = sha256;
const assetId = `custom:${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
const assetName = "Crossed-spires-roundabout-f2";
const model = { ...proj.engineering.site_models[0], id: "site-crossed-spires-roundabout-f2", name: "Crossed Spires Roundabout F2", props: { assetId, assetName } };
const slug = (name) => `group-${name.toLowerCase().replace(/\W+/g, "-")}`;
for (const [name, members] of groups) {
  const had = proj.engineering.groups.find((g) => g.name === name);
  if (had) had.members.push(...members);
  else proj.engineering.groups.push({ id: slug(name), uuid: slug(name), owner: "model", name, members });
}
Object.assign(proj.engineering, { name: NAME, id: "aquaflow-crossed-spires-roundabout-f2", projectName: NAME, site_models: [model], exported_at: now });

// ── show: the 90 s eruption, with the arches and the air shots written into it ───────────────
// A laser jet is cut on and off at full speed (a slower jet would fall short, onto the paving),
// so its patterns only switch: sparkle = short leaping rods, staircase = arches lit one by one.
const items = inventory(fixtures);
const studio = proj.programmer.studio;
const SG = [["Laser jets", TEAL], ["Laser jet lights", SULPHUR], ["Air shooters", "#e8f6ff"],
  ...[1, 2, 3, 4, 5, 6].map((n) => [`Laser box ${n}`, ACID])]
  .map(([name, color]) => ({ id: slug(name), name, memberFixtureIds: groups.get(name), orderMode: "engineering", color }));
studio.groups.push(...SG);
const rec = (group, name, effect, start, duration, extra = {}) => ({ ...newRecipe(slug(group), start), name, effect, duration,
  cycles: 1, spread: 1, intensity: 100, order: "engineering", color: SG.find((x) => x.name === group).color, ...extra });
const arches = (name, effect, start, duration, color, water = {}) => [
  rec("Laser jets", name, effect, start, duration, water),
  rec("Laser jet lights", `${name} · light`, "static", start, duration, { color }),
];
const airShot = (name, start) => rec("Air shooters", name, "static", start, 1.2);
studio.recipes.push(
  ...arches("Rods leap to the salt", "sparkle", 0, 10, ACID, { cycles: 5 }),
  ...arches("Arches light round", "staircase", 10, 18, SULPHUR, { order: "clockwise" }),
  ...arches("Quick rods", "sparkle", 28, 8, TEAL, { cycles: 8 }),
  ...arches("Arches stand", "static", 36, 6, SULPHUR),
  ...arches("Rods throb", "sparkle", 42, 12, ACID, { cycles: 6 }),
  ...arches("Arches light back", "staircase", 54, 16, TEAL, { order: "counter-clockwise" }),
  ...arches("Ash rods", "sparkle", 70, 8, EMBER, { cycles: 16 }),
  ...arches("Final arches", "static", 78, 12, SULPHUR),
  // Air shots: an OASE AirNozzle 24 refills in 6 s, so one shooter never fires twice inside 6 s.
  airShot("Air blast · eruption", 36), airShot("Air blast · throb", 42),
  rec("Air shooters", "Air shots run round", "chase", 70, 7.2, { order: "clockwise" }),
  airShot("Air blast · final eruption", 78), airShot("Air blast · last", 84.5),
);
const { clips, issues } = compileStudio(studio, items);
if (issues.length) console.log("issues:", issues.slice(0, 8));
const byTrack = new Map();
for (const c of clips) (byTrack.get(c.trackId) || byTrack.set(c.trackId, []).get(c.trackId)).push(c);
proj.timelineTracks = items.flatMap((it) => (it.tracks || []).map((t) => ({ id: t.id, fixtureId: it.id, deviceId: it.id, label: `${it.label} · ${String(t.type).replace(/_/g, " ")}`,
  type: t.type, color: t.color || "#65d9d0", muted: false, solo: false, clips: byTrack.get(t.id) || [] })));
proj.programmer = { ...proj.programmer, studio, timelineClips: clips };
proj.show = { ...proj.show, id: "aquaflow-crossed-spires-f2-show", name: NAME };
proj.project = { ...proj.project, id: "aquaflow-crossed-spires-roundabout-f2", name: NAME, revision: 1, createdAt: now, modifiedAt: now };
proj.render = { ...proj.render, cameraViews: [...proj.render.cameraViews,
  { id: "laser-box", name: "Laser jets from a box", position: { x: 15.5, y: 3.4, z: -6.5 }, target: { x: 4.5, y: 1.1, z: 0 } },
  { id: "air-shooters", name: "Air shooters round the sculpture", position: { x: 9, y: 6.5, z: -13 }, target: { x: 0, y: 4.2, z: 0 } }] };

const asset = { id: `model:${assetId}`, role: "site_model", source: "library", name: assetName, type: "model/gltf-binary",
  path: null, locator: { assetId }, usedBy: model.id, size: glb.length, sha256, relativePath: null };
asset.packaged = packagedMemberName(asset);
proj.assetManifest = { format: "aquaflow-asset-manifest", version: 1, generatedAt: now, projectPath: out, assets: [asset] };
proj.savedAt = now;

fs.writeFileSync(out, createZip([
  { name: "project.aqua", data: JSON.stringify(proj) },
  { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) },
  { name: asset.packaged, data: new Uint8Array(glb) },
]));
const n = (name) => groups.get(name).length;
console.log(`→ ${out} · ${fixtures.length} fixtures (${baseCount} kept, ${n("Laser jets")} laser jets, ${n("Air shooters")} air shooters) · ${clips.length} cues · ${studio.recipes.length} patterns · model ${gltf.meshes.length} meshes, ${(glb.length / 1048576).toFixed(1)} MB`);
