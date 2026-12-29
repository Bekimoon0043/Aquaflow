// "Splash Park": a whole water play park built from the water play catalogue (src/engineering/waterPark), on a blank
// site in daylight. Four zones:
//   A  toddler splash pad: floor jets, sand hammers, hedgehog, little rotating sprays, car, cannon
//   B  big splash pad: the tumble bucket, the 6-bucket tower, arches, mushrooms, umbrella, flowers, rattles
//   C  kids' pool (0.35 m): octopus slide, fruit slides, sea creatures, sailing boat
//   D  slide tower with an open spiral body slide into its run-out pool
// The play nozzles are derived from the placed equipment (playFixtures), one pump per zone; a 4-minute day program
// (playProgram): busy and calm parts, floor-jet chases, buckets that tip when full, a big splash at the end.
//   vite-node --root . scripts/build-water-park.mjs <template.aquapkg> <out.aquapkg>
// Plan: x across, plan y = world z (toward the main view), heights in metres.
import fs from "node:fs";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { compileStudio, inventory, readStudio } from "/src/show/showModel.js";
import { playFixtures, playFeatureSummary, PLAY_ITEM_BY_ID } from "/src/engineering/waterPark/playFeature.js";
import { playProgram } from "/src/engineering/waterPark/playProgram.js";

const [tplPath, out] = process.argv.slice(2);
const NAME = "Splash Park — water play park", END = 240, now = new Date().toISOString();
const r3 = (v) => Math.round(v * 1000) / 1000;
const POOL_FLOOR = -0.35;

// ── the equipment ──────────────────────────────────────────────────────────────────────────────
const models = [];
const zoneOf = new Map();
const place = (zone, item, x, y, { turn = 0, scale = 1, colors = null, h = 0, name = null } = {}) => {
  if (!PLAY_ITEM_BY_ID.has(item)) throw new Error(`unknown item ${item}`);
  const n = models.filter((m) => m.props.playFeature.item === item).length + 1, id = `play-${item.replace(/_/g, "-")}-${n}`;
  models.push({ id, name: name || `${PLAY_ITEM_BY_ID.get(item).name}${n > 1 ? ` ${n}` : ""}`, type: "model", parentId: null, visible: true, locked: false,
    transform: { position: { x: r3(x), y: r3(h), z: r3(y) }, rotation: { x: 0, y: -turn, z: 0 }, scale },
    props: { playFeature: { item, ...(colors ? { colors } : {}) } } });
  zoneOf.set(id, zone);
};

// A: toddler splash pad, x -22..-9, y -1..11 (ground level, nothing over 1.4 m)
place("A", "floor_jet_ring", -15.5, 5);
for (const [x, y] of [[-18.5, 2], [-12.5, 2], [-18.5, 8], [-12.5, 8], [-15.5, 1], [-15.5, 9]]) place("A", "floor_jet", x, y);
place("A", "floor_geyser", -15.5, 5);
place("A", "crown_sand_hammer", -20, 5, { turn: 0 });
place("A", "steering_wheel_sand_hammer", -11, 5);
place("A", "solid_sand_hammer", -19, 10, { turn: -60 });
place("A", "round_sand_hammer", -12, 10.2);
place("A", "hedgehog_spray", -20.5, 0.5);
place("A", "rotating_frog", -10.5, 0.2);
place("A", "rotating_fish", -14, -0.3);
place("A", "compact_car", -17.5, -0.4, { turn: 10 });
place("A", "mist_ring", -21, 8);
place("A", "y_bar", -9.8, 8, { turn: 180 });

// B: big splash pad, x -6..9, y -6..10
place("B", "rattle_tumble_bucket", 1.5, -3, { turn: -90 });
place("B", "six_bucket_spray", -3.5, -3.5);
place("B", "rainbow_spray", 6.5, -3, { turn: 90 });
place("B", "cloud_arch", -2.5, 3.5, { turn: 20 });
place("B", "space_time_portal", 4, 3.5, { turn: -10 });
place("B", "rain_mushroom", 7.5, 7.5, { scale: 1.0 });
place("B", "rain_mushroom", 5.8, 9.0, { scale: 0.8, colors: ["#e84393", "#ffffff", "#2f80ed", "#7b4fc9"] });
place("B", "rain_mushroom", 8.6, 9.4, { scale: 0.65, colors: ["#2bb673", "#f5c518", "#e8622a", "#2f80ed"] });
place("B", "water_umbrella", -4.5, 8.5);
place("B", "large_flower_a", 1.0, 9.0);
place("B", "bell_spray_a", -1.5, 6.6, { turn: 200 });
place("B", "bell_spray_b", 2.8, 6.8, { turn: -30 });
place("B", "umbrella_rattles", -5.5, 1.5);
place("B", "bilateral_rattles", 8.5, 1.5);
place("B", "water_mill", -1.0, 0.2);
place("B", "high_rotate_spray", 3.2, 0.3);
place("B", "matchstick_a", 6.2, 0.4, { turn: 150 });
place("B", "flower_fountain", -5.8, 5.2, { turn: 60 });
place("B", "water_cannon", 0.5, 4.8, { turn: 90 });
place("B", "water_cannon", -0.5, 2.2, { turn: -60 });
for (const [x, y] of [[-3.5, 0.8], [1.0, -0.2], [5.5, 2.2], [0.5, 1.8], [3.5, 5.8], [-3, 5.8]]) place("B", "floor_jet", x, y);

// C: kids' pool (0.35 m deep), x 12..27, y -6..10; the equipment stands on its floor
const ph = { h: POOL_FLOOR };
place("C", "octopus_slide", 19.5, 2, ph);
place("C", "strawberry", 14.5, -3.5, { ...ph, turn: 45 });
place("C", "pineapple", 24.5, -3.8, { ...ph, turn: 135 });
place("C", "grape", 14.0, 8.0, { ...ph, turn: -45 });
place("C", "snail_spray", 25.0, 8.2, { ...ph, turn: -150 });
place("C", "kangaroo_spray", 13.2, 2.5, ph);
place("C", "hippocampal_spray", 26.2, 2.5, { ...ph, turn: 180 });
place("C", "dolphin_spray", 17.0, 9.0, { ...ph, turn: -90 });
place("C", "clownfish_spray", 20.0, 9.3, { ...ph, turn: -90 });
place("C", "swordfish_spray", 22.8, 9.0, { ...ph, turn: -100 });
place("C", "frog_prince", 19.5, -5.0, { ...ph, turn: 90 });
place("C", "lotus_leaf_frog", 16.5, -5.0, { ...ph, turn: 80 });
place("C", "sailing_combination", 30.5, 13.5, { turn: 0 });

// D: slide tower and run-out pool
place("D", "body_slide_tower", -16, -17);
place("D", "frangipani_3", -9.5, -9.5);
place("D", "frangipani_2", -22.5, -9.0, { turn: 180 });
place("D", "sail_banner", -26, -15, { turn: 30 });
place("D", "anthurium_flower", -7.5, -19.5, { turn: 200 });
place("D", "sunflower_spray", -26, -21, { turn: 60 });

// ── nozzles, pumps ─────────────────────────────────────────────────────────────────────────────
const play = playFixtures(models, { cx: 0, cy: 0 });
const pumps = [];
for (const zone of ["A", "B", "C", "D"]) {
  const list = play.filter((f) => zoneOf.get(f.engineering.playFeatureId) === zone), flow = list.reduce((s, f) => s + (Number(f.engineering.flowLpm) || 0), 0);
  const head = 12 + Math.max(...list.map((f) => (Number(f.z) || 0) + (Number(f.engineering.pressureBar) || 0.5) * 10.197 + 4));
  const kw = (flow / 60000) * 1000 * 9.81 * head / 0.65 / 1000;
  const sizes = [[2.2, "2_2"], [3.0, "3_0"], [4.0, "4_0"], [5.5, "5_5"], [7.5, "7_5"]];
  const s = sizes.find(([k]) => k >= kw * 1.15);
  const id = `pump-zone-${zone.toLowerCase()}`;
  pumps.push({ id, type: s ? `pump_inline_vfd_pump_${s[1]}kw` : "pump_dry_centrifugal_15kw", label: `Zone ${zone} play pump (VFD)`, x: -30 + pumps.length * 2, y: 16, z: 0, rotation: 0, visible: true, zone: "plant-room",
    engineering: { controlType: "VFD", designFlowLpm: r3(flow), designHeadM: r3(head), servesFixtureIds: list.map((f) => f.id) } });
  for (const f of list) { f.engineering.pumpId = id; f.zone = `zone-${zone.toLowerCase()}`; }
  console.log(`zone ${zone}: ${list.length} valves · ${Math.round(flow)} L/min · head ${head.toFixed(1)} m · ~${kw.toFixed(1)} kW → ${pumps.at(-1).type}`);
}
const fixtures = [...play, ...pumps];

// ── site: ground, pools ────────────────────────────────────────────────────────────────────────
const rect = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const ellipse = (cx, cy, rx, ry, n = 40) => Array.from({ length: n }, (_, i) => ({ x: r3(cx + rx * Math.cos((2 * Math.PI * i) / n)), y: r3(cy + ry * Math.sin((2 * Math.PI * i) / n)) }));
const kidsPool = ellipse(19.5, 2, 9, 8.6), runout = rect(-14.5, -18.5, -9.5, -12.0);
const basins = [
  { id: "basin-kids-pool", name: "Kids' pool (0.35 m)", type: "polygon", closed: true, outer: kidsPool, holes: [], depthZones: [], waterLevel: 0, clearWater: true },
  { id: "basin-runout", name: "Slide run-out pool (1.0 m)", type: "polygon", closed: true, outer: runout, holes: [], depthZones: [], waterLevel: 0, clearWater: true },
];
const site_surfaces = [
  { id: "deck", label: "Pool deck", type: "paving", color: "#d8d2c4", elevation: 0.0, visible: true, points: rect(-34, -28, 36, 22) },
  { id: "pad-a", label: "Toddler pad (soft blue)", type: "paving", color: "#5aa9d6", elevation: 0.01, visible: true, points: ellipse(-15.5, 5, 7.5, 6.8) },
  { id: "pad-b", label: "Splash pad (teal)", type: "paving", color: "#3fb6a8", elevation: 0.01, visible: true, points: rect(-7.5, -7, 10, 11) },
  { id: "floor-kids", label: "Kids' pool floor (light blue)", type: "paving", color: "#8fd3e8", elevation: -0.35, visible: true, points: ellipse(19.5, 2, 8.9, 8.5) },
  { id: "floor-runout", label: "Run-out pool floor (light blue)", type: "paving", color: "#8fd3e8", elevation: -1.0, visible: true, points: rect(-14.4, -18.4, -9.6, -12.1) },
  { id: "lawn-w", label: "Lawn west", type: "grass", color: "#4f8a3a", elevation: 0.02, visible: true, points: rect(-34, 13, -8, 22) },
  { id: "lawn-e", label: "Lawn east", type: "grass", color: "#4f8a3a", elevation: 0.02, visible: true, points: rect(-34, -28, -28, 12) },
];

// ── package ────────────────────────────────────────────────────────────────────────────────────
const files = readZip(fs.readFileSync(tplPath));
const proj = JSON.parse(zipText(files.get("project.aqua")));
Object.assign(proj.engineering, {
  name: "Splash Park", id: "aquaflow-splash-park", projectName: NAME, pool_type: "polygon", blank_site: true,
  params: { units: "m", siteOrigin: true, depth: 0.35 }, geometry: { type: "polygon", closed: true, points: kidsPool, source: { units: "meters" } },
  basins, fixtures, groups: [], site_models: models, site_surfaces, cad_underlay: null, measurements: [], manualPipes: [], pipes: [], guide_paths: [],
  water_features: [], media_surfaces: [], media_library: [], led_facades: [], object_tracks: {},
  depth_zones: [{ id: "kids", zone: "kids", label: "Kids' pool", depth: 0.35, color: "#3b8fc4", points: kidsPool }],
  hydraulics: null, solved_hydraulics: null, bom: null, exported_at: now,
});
Object.assign(proj, { nodes: [], connections: [], devices: [] });

const items = inventory(fixtures);
const program = playProgram(fixtures, { duration: END });
const studio = { ...readStudio({}), groups: program.groups, recipes: program.recipes, markers: program.markers };
const { clips, issues } = compileStudio(studio, items);
if (issues.length) { console.log("ISSUES", issues.slice(0, 10)); process.exitCode = 1; }
const byTrack = new Map();
for (const c of clips) (byTrack.get(c.trackId) || byTrack.set(c.trackId, []).get(c.trackId)).push(c);
proj.timelineTracks = items.flatMap((it) => (it.tracks || []).map((t) => ({ id: t.id, fixtureId: it.id, deviceId: it.id, label: `${it.label} · ${String(t.type).replace(/_/g, " ")}`,
  type: t.type, color: t.color || "#65d9d0", muted: false, solo: false, clips: byTrack.get(t.id) || [] })));
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], patternDefinitions: [], stems: null, musicCache: null, audioFile: null, audioBuffer: null, audioDuration: END, audioFileReference: null, playback: { ready: true, startTime: 0, duration: END, loop: true } };
proj.show = { ...proj.show, id: "aquaflow-splash-park-show", name: NAME, bpm: 120, duration: END, loop: true };
proj.project = { ...proj.project, id: "aquaflow-splash-park", name: NAME, revision: 1, createdAt: now, modifiedAt: now };

const views = [
  { id: "overview", name: "Overview (from the lawn)", position: { x: -2, y: 22, z: 38 }, target: { x: 0, y: 0, z: -2 }, fov: 50 },
  { id: "splash", name: "Big splash pad", position: { x: 2, y: 3.2, z: 17 }, target: { x: 1, y: 1.8, z: 1 }, fov: 50 },
  { id: "bucket", name: "Tumble bucket, close", position: { x: 6.5, y: 2.0, z: 4.5 }, target: { x: 1.5, y: 2.2, z: -3 }, fov: 45 },
  { id: "toddler", name: "Toddler pad", position: { x: -15.5, y: 3.0, z: 17 }, target: { x: -15.5, y: 0.6, z: 4.5 }, fov: 45 },
  { id: "pool", name: "Kids' pool and octopus", position: { x: 19.5, y: 4.5, z: 20 }, target: { x: 19.5, y: 1.4, z: 2 }, fov: 50 },
  { id: "slide", name: "Slide tower", position: { x: -4, y: 6, z: -4 }, target: { x: -15, y: 3, z: -16 }, fov: 50 },
];
// A sunny day: the sky preset sets the sun, sky, site light and exposure (engine.js SKIES / skyLook).
const look = { sky: "sunny", air: 0.002, daylight: true, jetLook: "real" };
const renderStudio = { version: 1, views, streetLamps: [], pictures: [], look };
proj.renderStudio = renderStudio;
proj.render = { ...proj.render, environment: "day", studioLook: true, cameraMode: "named", activeCameraView: "splash", cameraViews: views, cameraTrack: { enabled: false, keys: [] }, bakeStart: 0, bakeDuration: END, bakeAudio: false,
  renderStudio: { ...(proj.render?.renderStudio || {}), look } };
proj.workspace = { activePanel: "preview" };
proj.automation = { ...(proj.automation || {}), audioData: null };
proj.assetManifest = { format: "aquaflow-asset-manifest", version: 1, generatedAt: now, projectPath: out, assets: [] };
proj.savedAt = now;
fs.writeFileSync(out, createZip([{ name: "project.aqua", data: JSON.stringify(proj) }, { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) }]));

const sums = models.map((m) => playFeatureSummary(m.props.playFeature));
console.log(`${models.length} pieces of play equipment · ${play.length} play valves · ${sums.reduce((s, x) => s + x.outlets, 0)} outlets · ${Math.round(sums.reduce((s, x) => s + x.flowLpm, 0))} L/min (${(sums.reduce((s, x) => s + x.flowLpm, 0) * 0.06).toFixed(0)} m³/h)`);
console.log(`program: ${JSON.stringify(program.summary)} · ${clips.length} clips · ${END} s loop → ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
