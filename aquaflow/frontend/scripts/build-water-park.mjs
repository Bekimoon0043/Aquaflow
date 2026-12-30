// "Splash Park": a whole water play park built from the water play catalogue (src/engineering/waterPark), on a blank
// site in daylight. Four zones:
//   A  toddler splash pad: floor jets, sand hammers, hedgehog, little rotating sprays, car, cannon
//   B  big splash pad: the tumble bucket, the 6-bucket tower, arches, mushrooms, umbrella, flowers, rattles
//   C  kids' pool (0.35 m): octopus slide, fruit slides, sea creatures, sailing boat
//   D  slide tower with an open spiral body slide into its run-out pool
//   E  family pool (1.0 m) on an island inside a lazy river (0.9 m, with a footbridge), cannons and drip buckets
//   F  slide complex: a 4-lane mat racer and a closed tube slide, each into its run-out pool
//   G  entrance plaza: a tiered fountain and jumping jets inside the gate
//   W  wave pool (beach entry, 2 m at the machine), a pneumatic wave machine; current jets drive the lazy river
// Round it: graded terrain (a platform for the park, natural hills beyond), an access road, a car park with cars,
// footpaths, planting beds, hedges, lamp posts, ticket office, food kiosk, toilet block. Materials from the library.
// Water runs down every slide; bathers stand in the pools; trees, the changing rooms and a café close the view.
// A 30 s film is on the camera track: seven shots from 60 s to 90 s (Render: View "Camera track of the show").
// The play nozzles are derived from the placed equipment (playFixtures), one pump per zone; a 4-minute day program
// (playProgram): busy and calm parts, floor-jet chases, buckets that tip when full, a big splash at the end.
//   vite-node --root . scripts/build-water-park.mjs <template.aquapkg> <out.aquapkg>
// Plan: x across, plan y = world z (toward the main view), heights in metres.
import fs from "node:fs";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { compileStudio, inventory, readStudio } from "/src/show/showModel.js";
import { playFixtures, playFeatureSummary, PLAY_ITEM_BY_ID } from "/src/engineering/waterPark/playFeature.js";
import { playProgram } from "/src/engineering/waterPark/playProgram.js";
import { terrainHeight, parkingBays, normalizeLandscape } from "/src/engineering/waterPark/terrain.js";
import { PRESET_BY_ID } from "/src/components/preview/materialLibrary.js";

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

// E: family pool (1.0 m) with a lazy river round it, south of the park: cannons on its north deck shoot into it
for (const x of [2, 8, 16, 22]) place("E", "water_cannon", x, -31.6, { turn: -90 });
place("E", "water_droplet", -3, -36.5, { turn: 90 });
place("E", "water_droplet", 27, -36.5, { turn: -90 });

// P: the park round the play areas (no water): shade, seats, palms, a lifeguard chair; trees and people from the model library
const furnish = (item, x, y, o = {}) => place("P", item, x, y, o);
furnish("shade_sail", -15.5, 5, { turn: 15, colors: ["#f4efe6", "#f2a93b", "#9aa3ab", "#3a3a3a"] });
furnish("shade_sail", 3, -17, { turn: -10 });
furnish("shade_sail", 26, 16.5, { turn: 20, colors: ["#f4efe6", "#e76f51", "#9aa3ab", "#3a3a3a"] });
const canopy = ["#d94f3d", "#2a9d8f", "#f2a93b", "#3d6fb6"];
[[11, 18.5], [15.5, 19], [20, 18.6], [31.5, 15], [32.5, 9], [33, 2], [32.5, -5], [12, -14.5], [18, -15], [24, -14.5], [30, -15]].forEach(([x, y], i) => {
  furnish("parasol", x, y, { colors: ["#f4efe6", canopy[i % 4], "#9aa3ab", "#3a3a3a"] });
  furnish("sun_lounger", x - 1.0, y + (y > 0 ? 0.4 : -0.4), { turn: y > 0 ? 80 : -80 });
  furnish("sun_lounger", x + 1.0, y + (y > 0 ? 0.4 : -0.4), { turn: y > 0 ? 100 : -100 });
});
for (const [x, y, t] of [[-22, 13.5, 0], [-9, 13.5, 0], [-8, -4, 90], [10.5, 11.5, 180], [-24, -3, 90]]) furnish("bench", x, y, { turn: t });
for (const [x, y] of [[-32, 20], [-32, -26], [34, 20], [34, -26], [-24, 18.5], [10, 21], [29.5, 20.5], [-3, -22], [8, -22], [33.5, -12], [-31.5, 0], [-27.5, -24], [10.5, -9], [-6.5, 12]]) furnish("palm_tree", x, y, { turn: (x * 37 + y * 11) % 360, scale: 0.85 + ((x * 13 + y * 7) % 30 + 30) % 30 / 100 });
furnish("lifeguard_chair", 29.5, 2, { turn: 180 });
furnish("lifeguard_chair", -7.5, -14, { turn: 0 });
for (let i = 0; i < 10; i++) furnish("pool_fence", -33 + i * 2.45, -27.2, { turn: 0 });

// F: slide complex west of the park, both slides end in their own run-out pools (the flumes run along +y)
place("F", "mat_racer", -60, -45);
place("F", "tube_slide", -48, -45);
place("F", "toddler_slide", -40, -12, { turn: 90 });
// G: entrance plaza inside the gate
place("G", "tiered_fountain", 0, 29);
place("G", "jumping_jets", -8.5, 27, { turn: 90 });
place("G", "jumping_jets", 8.5, 27, { turn: -90 });
place("G", "bubbler_row", 0, 23.5);
// W: wave pool east of the park; the machine stands behind its deep end and sends the waves toward the beach (+y)
place("W", "wave_machine", 60, -50.2);
for (const x of [46.5, 73.5]) place("W", "pool_ladder", x, -40, { turn: x < 60 ? 90 : -90 });
for (const [x, y] of [[50, 12], [56, 12.5], [64, 12.5], [70, 12]]) { furnish("parasol", x, y, { colors: ["#f4efe6", canopy[(x / 2) % 4 | 0], "#9aa3ab", "#3a3a3a"] }); furnish("sun_lounger", x - 1, y + 0.6, { turn: 80 }); furnish("sun_lounger", x + 1, y + 0.6, { turn: 100 }); }
furnish("lifeguard_chair", 78.5, -14, { turn: 90 });
// the lazy river's current: three booster jets in the outer bank, each pushing along the flow
for (const deg of [100, 220, 320]) { const a = (deg * Math.PI) / 180; place("E", "river_current_jet", 12 + 21 * Math.cos(a), -37 + 12 * Math.sin(a), { h: -0.4, turn: deg + 90 }); }
// facilities and the park's edge
furnish("entrance_gate", 0, 36);
furnish("ticket_kiosk", 11, 39.5, { turn: 180 });
furnish("food_kiosk", -48, 14, { turn: 180 });
furnish("toilet_block", -62, 15, { turn: 180 });
for (const [x, y] of [[-6, 24], [6, 24], [-6, 34], [6, 34], [-14, 38.5], [14, 38.5], [-3, 44], [3, 44], [-40, 18], [-55, 18], [44, 16], [76, 16], [40, -20], [-36, -30]]) furnish("lamp_post", x, y);
// the car park (its landscape node below) with cars in two thirds of its bays
const CARPARK = { at: [0, 52], spec: { kind: "parking", rows: 1, bays: 24, bayW: 2.5, bayL: 5, aisle: 6.5 } };
const carColors = [["#c0392b", "#20262c", "#c9ccd1", "#111111"], ["#f4f4f2", "#20262c", "#c9ccd1", "#111111"], ["#1f3e86", "#20262c", "#c9ccd1", "#111111"], ["#3a3a3c", "#20262c", "#c9ccd1", "#111111"], ["#9aa3ab", "#20262c", "#c9ccd1", "#111111"]];
parkingBays(normalizeLandscape(CARPARK.spec)).bays.forEach((b, i) => { if ((i * 7) % 3 === 2) return; furnish("parked_car", CARPARK.at[0] + b.x, CARPARK.at[1] + b.y, { turn: b.turn, colors: carColors[(i * 3) % carColors.length] }); });

const decor = [];
const asset = (assetId, x, y, { turn = 0, scale = 1, name = null } = {}) => decor.push({ id: `decor-${decor.length + 1}`, name: name || assetId.split(":")[1], type: "model", parentId: null, visible: true, locked: false,
  transform: { position: { x: r3(x), y: 0, z: r3(y) }, rotation: { x: 0, y: r3(-turn), z: 0 }, scale }, props: { assetId } });
// Trees round the park, outside the deck: they close the view instead of an empty plain.
// Two rings, the outer one denser and taller, so no empty plain shows between them.
// The site: a graded platform for the park (level 0), natural ground beyond, rising to hills behind (-y).
const PLATFORM = [[-84, -70], [90, -70], [90, 76], [-84, 76]];
const TERRAIN = { kind: "terrain", size: [620, 580], cell: 5, relief: 12, slope: [0.004, -0.035], seed: 11, level: 0, platform: PLATFORM, blend: 30 };
const groundAt = (x, y) => terrainHeight(TERRAIN, x, y);
const land = (name, landscape, x = 0, y = 0) => decor.push({ id: `land-${decor.length + 1}`, name, type: "model", parentId: null, visible: true, locked: false,
  transform: { position: { x: r3(x), y: 0, z: r3(y) }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 }, props: { landscape } });
land("Site terrain", TERRAIN);
land("Access road", { kind: "road", pts: [[-200, 66], [-60, 66], [24, 66], [200, 66]], width: 7.5 });
land("Car park entry", { kind: "road", pts: [[34, 66], [34, 52], [31, 52]], width: 6, lines: false });
land("Car park", CARPARK.spec, ...CARPARK.at);
land("Footpath to the gate", { kind: "path", pts: [[0, 61.5], [0, 44], [0, 37]], width: 4, surface: "paving" });
land("Footpath round the park", { kind: "path", pts: [[-80, 42], [-20, 42], [20, 42], [86, 42]], width: 2.5, surface: "gravel" });
land("Boardwalk by the wave pool", { kind: "path", pts: [[38, -60], [38, 18]], width: 2.2, surface: "timber" });
for (const [nm, pts, plants] of [["Bed west of the fountain", [[-15, 25], [-11, 25], [-11, 33], [-15, 33]], "mixed"], ["Bed east of the fountain", [[11, 25], [15, 25], [15, 33], [11, 33]], "mixed"],
  ["Bed by the gate west", [[-26, 37.5], [-8, 37.5], [-8, 40.5], [-26, 40.5]], "flowers"], ["Bed by the gate east", [[15, 37.5], [26, 37.5], [26, 40.5], [15, 40.5]], "flowers"],
  ["Grasses by the car park", [[-42, 44], [-33, 44], [-33, 60], [-42, 60]], "grasses"], ["Shrubs by the kiosks", [[-70, 19], [-40, 19], [-40, 21.5], [-70, 21.5]], "shrubs"],
  ["Beach planting", [[80, -30], [84, -30], [84, 10], [80, 10]], "grasses"]]) land(nm, { kind: "bed", pts, plants, density: plants === "flowers" ? 3 : 1.4, height: plants === "grasses" ? 0.6 : 0.35 });
land("Boundary hedge west", { kind: "hedge", pts: [[-82, 36], [-6.5, 36]], height: 1.6, width: 0.9 });
land("Boundary hedge east", { kind: "hedge", pts: [[6.5, 36], [88, 36]], height: 1.6, width: 0.9 });
land("Boundary hedge north", { kind: "hedge", pts: [[-82, 36], [-82, -66], [88, -66], [88, 36]], height: 2.2, width: 1.0 });
// Trees on the natural ground round the platform, two loose rings standing on the terrain; a few inside the park.
for (const [n, RX, RY, s0] of [[60, 118, 112, 1.2], [70, 150, 140, 1.5]]) for (let i = 0; i < n; i++) {
  const a = (i / n) * 2 * Math.PI + (n === 70 ? 0.05 : 0), rx = RX + 10 * Math.sin(i * 2.7), ry = RY + 9 * Math.cos(i * 1.9), x = Math.cos(a) * rx + 3, y = Math.sin(a) * ry;
  if (y > 55 && y < 78) continue;   // the road
  asset(`venue:tree-common-${1 + (i % 3)}`, x, y, { turn: i * 47, scale: s0 + 0.35 * Math.abs(Math.sin(i * 1.3)) });
  decor.at(-1).transform.position.y = r3(groundAt(x, y));
}
for (const [i, [x, y]] of [[-76, -60], [-76, -30], [-76, 0], [-76, 28], [84, -60], [84, 28], [-50, -64], [-30, -66], [50, -64], [-40, 30], [-60, 30], [40, 30], [70, 30], [-46, 50], [44, 50], [-46, 60], [44, 60]].entries())
  asset(`venue:tree-common-${1 + (i % 3)}`, x, y, { turn: i * 61, scale: 1.0 + 0.25 * Math.abs(Math.sin(i * 1.7)) });
// A timber footbridge over the lazy river at its east end (over the seam of its outline, below).
const shape = (name, primitive, x, y, h, material) => decor.push({ id: `decor-${decor.length + 1}`, name, type: "model", parentId: null, visible: true, locked: false,
  transform: { position: { x: r3(x), y: r3(h), z: r3(y) }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 }, props: { primitive, material } });
const timber = { ...PRESET_BY_ID.get("timber-deck").material, scale: 1 };
shape("Footbridge deck", { kind: "slab", width: 7, depth: 2.4, thickness: 0.22 }, 31.5, -37, 0.12, timber);
for (const dy of [-1.17, 1.17]) shape("Footbridge rail", { kind: "wall", length: 7, height: 0.9, thickness: 0.08 }, 31.5, -37 + dy, 0.34, timber);

// The mat racer's start building and the slide tower's stair: fair-faced concrete; a stainless rail on the run-outs.
const concrete = { ...PRESET_BY_ID.get("concrete-fair").material };
shape("Slide start stair core", { kind: "box", width: 4, depth: 4, height: 7 }, -66, -46, 0, concrete);
shape("Wave machine plant room", { kind: "box", width: 16, depth: 6, height: 4.2 }, 60, -56, 0, { ...PRESET_BY_ID.get("concrete-white").material });
shape("Run-out rail", { kind: "wall", length: 7, height: 1.0, thickness: 0.05 }, -60, -1.6, 0, { ...PRESET_BY_ID.get("steel-stainless").material });
shape("Beach (sand)", { kind: "slab", width: 36, depth: 6, thickness: 0.05 }, 60, 11, 0.0, { color: "#e6d3a8", roughness: 0.95, metalness: 0, finish: "stone", scale: 0.25 });

// The park's buildings behind the family pool: changing rooms, the café, the plant room.
asset("venue:building-medium", -24, -56, { turn: 0, name: "Changing rooms" });
asset("venue:building-small", -6, -56, { turn: 0, name: "Café" });
asset("venue:building-small", 30, -56, { turn: 0, name: "Plant room" });
// Bathers: grown-ups standing in the family pool and the river (chest deep), children in the kids' pool.
const inWater = (assetId, x, y, h, t, scale = 1, name = null) => { asset(assetId, x, y, { turn: t, scale, name }); decor.at(-1).transform.position.y = h; };
[[3, -35, 30], [6.5, -38.5, 200], [11, -34.2, 120], [14.5, -39, 300], [19, -35.5, 80], [21.5, -38.6, 250], [9, -37, 10]].forEach(([x, y, t], i) =>
  inWater(["venue:man-standing", "venue:woman-standing", "venue:man-waving"][i % 3], x, y, -0.95, t, 1, `bather ${i + 1}`));
[[-7.5, -38, 90], [31.5, -35, 270], [9, -47.5, 0], [16, -26.5, 180], [-4.5, -30.5, 60], [27, -45, 300]].forEach(([x, y, t], i) =>
  inWater(i % 2 ? "venue:woman-standing" : "venue:man-standing", x, y, -0.85, t, 1, `river bather ${i + 1}`));
[[16, 4.5, 40], [22.5, 5.5, 220], [18, -1.5, 130], [23, -0.5, 300], [15.5, 0.8, 10]].forEach(([x, y, t], i) =>
  inWater(i % 2 ? "venue:person-walking" : "venue:woman-walking", x, y, POOL_FLOOR, t, 0.62 + 0.06 * (i % 3), `pool child ${i + 1}`));
// People: parents standing by the pads, a few walking; children (the same figures, smaller) among the sprays.
const adults = ["venue:woman-standing", "venue:man-standing", "venue:woman-walking", "venue:man-waving", "venue:person-walking"];
[[-23, 11, 120], [-8.5, 12, 200], [-9, -2, 250], [11, 12.5, 160], [9.5, -6.5, 300], [28.5, 11, 210], [-4, 14, 90], [-26, -6, 30], [12.5, -11, 20]].forEach(([x, y, t], i) => asset(adults[i % adults.length], x, y, { turn: t }));
[[-16.8, 4.2, 30], [-13.6, 6.8, 210], [-18.2, 7.1, 150], [-0.5, -1.8, 80], [4.8, 1.6, 260], [-2.2, 5.0, 10], [7.0, 6.0, 330], [2.2, 8.0, 190], [-4.0, 1.2, 120], [8.2, -1.0, 40]].forEach(([x, y, t], i) =>
  asset(i % 2 ? "venue:person-walking" : "venue:woman-walking", x, y, { turn: t, scale: 0.6 + 0.08 * (i % 3), name: `child ${i + 1}` }));

// Water runs down every slide (the water sheet in their troughs: playFeatures.js SLIDE_WATER_MATERIAL), all day.
for (const m of models) if (["body_slide_tower", "octopus_slide", "strawberry", "pineapple", "grape", "mat_racer", "tube_slide", "toddler_slide"].includes(m.props.playFeature.item)) m.props.waterFlow = { amount: 1, speed: 3, materials: ["play slide water"] };

// ── nozzles, pumps ─────────────────────────────────────────────────────────────────────────────
const play = playFixtures(models, { cx: 0, cy: 0 });   // the furniture has no water and brings no nozzles
const pumps = [];
for (const zone of ["A", "B", "C", "D", "E", "F", "G"]) {
  const list = play.filter((f) => zoneOf.get(f.engineering.playFeatureId) === zone), flow = list.reduce((s, f) => s + (Number(f.engineering.flowLpm) || 0), 0);
  if (!list.length) continue;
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
const rounded = (cx, cy, w, d, r, n = 8) => { const out = []; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (let i = 0; i <= n; i++) { const a = ((a0 + (90 * i) / n) * Math.PI) / 180; out.push({ x: r3(cx + sx * (w / 2 - r) + r * Math.cos(a)), y: r3(cy + sy * (d / 2 - r) + r * Math.sin(a)) }); } return out; };
const familyPool = rounded(12, -37, 26, 9, 2.5);
const wavePool = [{ x: 48, y: -48 }, { x: 72, y: -48 }, { x: 77, y: 8 }, { x: 43, y: 8 }];
const matRunout = rect(-63.5, -9, -56.5, -2), tubeRunout = rect(-46, -43, -40, -35);
// The lazy river: a ring of water 3 m wide round the family pool, 0.9 m deep. One outline: round the outside, across at
// the east end, back round the inside (the island), and out again 5 cm further on; the footbridge covers that seam.
const SEAM = 0.0025;   // radians: 5 cm at the outer bank
const ring = (rx, ry, n, rev) => Array.from({ length: n + 1 }, (_, i) => { const a = SEAM + (rev ? 1 - i / n : i / n) * (2 * Math.PI - 2 * SEAM); return { x: r3(12 + rx * Math.cos(a)), y: r3(-37 + ry * Math.sin(a)) }; });
const riverOuter = [...ring(21, 12, 96, false), ...ring(18, 9, 96, true)];
const basins = [
  { id: "basin-kids-pool", name: "Kids' pool (0.35 m)", type: "polygon", closed: true, outer: kidsPool, holes: [], depthZones: [], waterLevel: 0, clearWater: true },
  { id: "basin-runout", name: "Slide run-out pool (1.0 m)", type: "polygon", closed: true, outer: runout, holes: [], depthZones: [], waterLevel: 0, clearWater: true },
  { id: "basin-lazy-river", name: "Lazy river (0.9 m)", type: "polygon", closed: true, outer: riverOuter, holes: [], depthZones: [], waterLevel: 0, clearWater: true },
  { id: "basin-family-pool", name: "Family pool (1.0 m)", type: "polygon", closed: true, outer: familyPool, holes: [], depthZones: [], waterLevel: 0, clearWater: true },
  { id: "basin-wave-pool", name: "Wave pool", use: "wave", type: "polygon", closed: true, outer: wavePool, holes: [], depthZones: [], waterLevel: 0, clearWater: true,
    params: { shallow: 0, deep: 2.0 }, waves: { heightM: 1, periodS: 4, dir: 90 } },
  { id: "basin-mat-runout", name: "Mat racer run-out (1.0 m)", use: "runout", type: "polygon", closed: true, outer: matRunout, holes: [], depthZones: [], waterLevel: 0, clearWater: true },
  { id: "basin-tube-runout", name: "Tube slide run-out (1.0 m)", use: "runout", type: "polygon", closed: true, outer: tubeRunout, holes: [], depthZones: [], waterLevel: 0, clearWater: true },
];
const site_surfaces = [
  { id: "park-lawn", label: "Park lawn", type: "grass", color: "#4c7a36", elevation: 0.0, visible: true, points: rect(-89, -75, 95, 81) },
  { id: "deck", label: "Pool deck", type: "paving", color: "#d8d2c4", elevation: 0.01, visible: true, points: rect(-34, -52, 36, 22) },
  { id: "deck-west", label: "Slide deck", type: "paving", color: "#d8d2c4", elevation: 0.01, visible: true, points: rect(-72, -54, -35, 22) },
  { id: "deck-east", label: "Wave pool deck", type: "paving", color: "#d8d2c4", elevation: 0.01, visible: true, points: rect(39, -60, 82, 16) },
  { id: "plaza", label: "Entrance plaza", type: "paving", color: "#cdbf9f", elevation: 0.01, visible: true, points: rect(-16, 22, 16, 37) },
  { id: "pad-a", label: "Toddler pad (soft blue)", type: "paving", color: "#5aa9d6", elevation: 0.02, wet: 0.85, visible: true, points: ellipse(-15.5, 5, 7.5, 6.8) },
  { id: "pad-b", label: "Splash pad (teal)", type: "paving", color: "#3fb6a8", elevation: 0.02, wet: 0.85, visible: true, points: rect(-7.5, -7, 10, 11) },
  { id: "lawn-w", label: "Lawn west", type: "grass", color: "#4f8a3a", elevation: 0.02, visible: true, points: rect(-34, 13, -8, 22) },
  { id: "lawn-e", label: "Lawn east", type: "grass", color: "#4f8a3a", elevation: 0.02, visible: true, points: rect(-34, -28, -28, 12) },
];

// ── package ────────────────────────────────────────────────────────────────────────────────────
const files = readZip(fs.readFileSync(tplPath));
const proj = JSON.parse(zipText(files.get("project.aqua")));
Object.assign(proj.engineering, {
  name: "Splash Park", id: "aquaflow-splash-park", projectName: NAME, pool_type: "polygon", blank_site: true,
  params: { units: "m", siteOrigin: true, depth: 0.35 }, geometry: { type: "polygon", closed: true, points: kidsPool, source: { units: "meters" } },
  basins, fixtures, groups: [], site_models: [...models, ...decor], site_surfaces, cad_underlay: null, measurements: [], manualPipes: [], pipes: [], guide_paths: [],
  water_features: [], media_surfaces: [], media_library: [], led_facades: [], object_tracks: {},
  depth_zones: [{ id: "kids", zone: "kids", label: "Kids' pool", depth: 0.35, color: "#3b8fc4", points: kidsPool }, { id: "family", zone: "family", label: "Family pool", depth: 1.0, color: "#2f7fb8", points: familyPool }],
  hydraulics: null, solved_hydraulics: null, bom: null, exported_at: now,
});
Object.assign(proj, { nodes: [], connections: [], devices: [] });

const items = inventory(fixtures);
const program = playProgram(fixtures, { duration: END });
for (const g of program.groups.filter((x) => x.id.startsWith("play-bucket"))) console.log(g.name, program.recipes.filter((r) => r.groupId === g.id || r.group === g.id).map((r) => r.start ?? r.startTime).join(" "));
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
  { id: "bucket", name: "Tumble bucket, close", position: { x: 7.5, y: 1.7, z: -7.5 }, target: { x: 1.5, y: 2.0, z: -3 }, fov: 45 },
  { id: "toddler", name: "Toddler pad", position: { x: -15.5, y: 3.0, z: 17 }, target: { x: -15.5, y: 0.6, z: 4.5 }, fov: 45 },
  { id: "pool", name: "Kids' pool and octopus", position: { x: 19.5, y: 4.5, z: 20 }, target: { x: 19.5, y: 1.4, z: 2 }, fov: 50 },
  { id: "slide", name: "Slide tower", position: { x: -4, y: 6, z: -4 }, target: { x: -15, y: 3, z: -16 }, fov: 50 },
  { id: "aerial", name: "Whole site from the air", position: { x: 10, y: 120, z: 175 }, target: { x: 0, y: 0, z: -8 }, fov: 45 },
  { id: "wave", name: "Wave pool from the beach", position: { x: 60, y: 3.2, z: 20 }, target: { x: 60, y: 0.5, z: -30 }, fov: 55 },
  { id: "entrance", name: "Entrance and the fountain", position: { x: 6, y: 2.2, z: 58 }, target: { x: 0, y: 2.5, z: 29 }, fov: 50 },
  { id: "slides", name: "Slide complex", position: { x: -28, y: 8, z: 8 }, target: { x: -55, y: 3, z: -28 }, fov: 55 },
  { id: "carpark", name: "Car park and road", position: { x: 40, y: 16, z: 86 }, target: { x: 0, y: 0, z: 50 }, fov: 50 },
];
// The film: 30 s of the busy part from 60 s to 90 s (floor chase, ripple and wave; the buckets tip at 79 to 81 s),
// seven shots with cuts between them. Each shot drifts at constant speed; its last key cuts to the next shot.
const P = (x, y, z) => ({ x, y, z });
const shots = [
  ["Aerial over the park", 60, [[P(-30, 30, 48), P(-2, 0, -12), 50], [P(24, 26, 44), P(2, 0, -12), 50]]],
  ["Through the splash pad", 65, [[P(2.8, 1.6, 16), P(1, 1.7, 2), 52], [P(2.2, 1.5, 11.5), P(0.5, 1.8, 0), 52]]],
  ["Toddler pad under the sail", 69, [[P(-19.5, 1.5, 14.5), P(-15.5, 0.8, 4.5), 48], [P(-16.5, 1.4, 15), P(-15.5, 0.9, 4.5), 48]]],
  ["Kids' pool and the octopus", 73, [[P(28, 3.5, 9.5), P(19.5, 1.2, 2), 50], [P(24.5, 3.3, 12.5), P(19.5, 1.2, 2), 50], [P(18, 3.2, 13.2), P(19.5, 1.2, 2), 50]]],
  ["The buckets tip", 77, [[P(5.5, 1.9, -10.5), P(-0.5, 1.3, -3.3), 55], [P(4.0, 1.8, -8.5), P(-0.5, 1.3, -3.3), 55]]],
  ["Slide tower", 83, [[P(-4.5, 1.8, -9), P(-13, 2, -15), 50], [P(-5.5, 5.5, -6), P(-15, 3.2, -16.5), 50]]],
  ["Family pool and lazy river", 87, [[P(12, 9, -22), P(12, 0, -37), 55], [P(22, 12, -20), P(12, 0, -38), 55]]],
];
const FILM = { from: 60, to: 90 };
const cameraKeys = shots.flatMap(([label, t0, ks], si) => {
  const t1 = si + 1 < shots.length ? shots[si + 1][1] : FILM.to;
  return ks.map(([position, target, fov], i) => ({ id: `film-${si + 1}-${i + 1}`, t: r3(i === ks.length - 1 ? t1 - 0.01 : t0 + ((t1 - t0) * i) / (ks.length - 1)),
    position, target, fov, roll: 0, ease: i === ks.length - 1 ? "cut" : "linear", ...(i === 0 ? { label } : {}) }));
});

// A sunny day: the sky preset sets the sun, sky, site light and exposure (engine.js SKIES / skyLook).
// Pools: a light blue tiled floor seen through clear, slightly turquoise water.
const look = { sky: "sunny", haze: 0.06, air: 0.001, daylight: true, jetLook: "real", floor: [0.42, 0.62, 0.70], water: [0.02, 0.09, 0.10] };
const renderStudio = { version: 1, views, streetLamps: [], pictures: [], look };
proj.renderStudio = renderStudio;
proj.render = { ...proj.render, environment: "day", studioLook: true, cameraMode: "animated", activeCameraView: "splash", cameraViews: views, cameraTrack: { enabled: true, keys: cameraKeys }, bakeStart: 0, bakeDuration: END, bakeAudio: false,
  renderStudio: { ...(proj.render?.renderStudio || {}), look } };
proj.workspace = { activePanel: "preview" };
proj.automation = { ...(proj.automation || {}), audioData: null };
proj.assetManifest = { format: "aquaflow-asset-manifest", version: 1, generatedAt: now, projectPath: out, assets: [] };
proj.savedAt = now;
fs.writeFileSync(out, createZip([{ name: "project.aqua", data: JSON.stringify(proj) }, { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) }]));

const sums = models.map((m) => playFeatureSummary(m.props.playFeature));
console.log(`${models.length} pieces of play equipment · ${play.length} play valves · ${sums.reduce((s, x) => s + x.outlets, 0)} outlets · ${Math.round(sums.reduce((s, x) => s + x.flowLpm, 0))} L/min (${(sums.reduce((s, x) => s + x.flowLpm, 0) * 0.06).toFixed(0)} m³/h)`);
console.log(`film: camera track of ${shots.length} shots, ${FILM.from}–${FILM.to} s (Render: View "Camera track of the show", From ${FILM.from} To ${FILM.to})`);
console.log(`program: ${JSON.stringify(program.summary)} · ${clips.length} clips · ${END} s loop → ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
