// Afar | Walallay - Erta Ale, option two ("circular centre 2"): the same night show on the second site model.
//   vite-node --root . scripts/build-afar-op2.mjs <original .aquapkg> <models dir from afar-op2-models.py> <out.aquapkg>
// Same song, water patterns, light recipes, lava, steam, spatter, night look and circling close-ups as
// fix-afar-volcano.mjs (option one). What differs is the site, so everything is placed from its measured geometry
// (models.json): the nozzle ring is tighter (8.10 m) and the salt terraces lie OUTSIDE it.
//   water    The water runs outward over the salt, drops over the coping into the ring ditch that leads to the
//            pump rooms; at the inner edge a thinner veil drops back into the nozzle channel. The channel's
//            water is world zero (the Studio's own water plane), the ditch stands 13 cm higher. No fixtures
//            stand on the salt.
//            AquaFlow Render draws that water itself (waterFlow, falls); for the Studio's 3D view the site
//            carries a see-through film with travelling foam (Terrace-water.glb).
//   jets     at full level the ring jets top the pylons' shoulder by 1 m (about 12 m, measured from the model);
//            the low patterns are lifted to 85 %, so every pattern peaks above 10 m.
//   lava     the model's own lake surface is the lava lake; its fissure materials are flowing lava.
import fs from "node:fs"; import crypto from "node:crypto";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { validateGlb } from "/src/components/preview/modelLibrary.js";
import { packagedMemberName } from "/src/project/assetManifest.js";
import { getDefaultEngineering } from "/src/data/fixtureLibrary.js";
import { compileStudio, inventory, newRecipe, readStudio, uid } from "/src/show/showModel.js";

const [inPath, modelDir, out] = process.argv.slice(2), now = new Date().toISOString();
const r3 = (v) => Math.round(v * 1000) / 1000, DEG = Math.PI / 180;
const zip = readZip(new Uint8Array(fs.readFileSync(inPath))), p = JSON.parse(zipText(zip.get("project.aqua"))), e = p.engineering;
const info = JSON.parse(fs.readFileSync(`${modelDir}/models.json`, "utf8"));
const BEAT = 60 / 107, LAST = 321, T = (i) => (i >= LAST ? 180 : r3(i * BEAT));
// The four quiet interludes (the ring rests): beats o+10 … o+32; the close-up runs o+14 … o+32.
const PHRASES = [0, 78, 156, 234], quiet = (t) => PHRASES.some((o) => t >= T(o + 10) - 0.01 && t < T(o + 32) - 0.01);

// ── heights (m) ──────────────────────────────────────────────────────────────────────────────
// The Studio's 3D view draws ONE water plane, at world zero, a disc of params.radius (basins and their levels are
// AquaFlow Render's). So the site is lowered until the channel's water level is world zero: the channel then holds
// the Studio's own water, and each jet fixture stands 0.22 m under the model nozzle's tip, so the Studio's nozzle
// (0.22 m from inlet to outlet) ends exactly at that tip, standing in the water.
const G = info, UP = -G.water.channelY, up = (y) => r3(y + UP);
const WATER = 0;                                     // channel water (model 0.11): the Studio's plane
const DITCH = up(G.water.ditchY);                    // the ring ditch lies higher and holds its own water
const LAKE = { x: G.lake.x, z: G.lake.z, y: up(G.lake.y), r: G.lake.radius };
const ring = (r, n, a0 = 0) => Array.from({ length: n }, (_, i) => ({ x: r3(r * Math.cos(a0 + (2 * Math.PI * i) / n)), y: r3(r * Math.sin(a0 + (2 * Math.PI * i) / n)) }));
const grown = (pts, by) => pts.map(([x, z]) => { const r = Math.hypot(x, z); return { x: r3((x * (r + by)) / r), y: r3((z * (r + by)) / r) }; });   // a wall outline moved outward (+) or inward (-)
if (G.ditch.pavingY - G.water.ditchY < 0.1) throw new Error("the ditch would overflow onto the paving");

// ── models ───────────────────────────────────────────────────────────────────────────────────
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex"), idOf = (h) => `custom:${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
const lowest = (glb) => { const g = validateGlb(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length)); return Math.min(...g.meshes.flatMap((m) => m.primitives.map((q) => g.accessors[q.attributes.POSITION].min[1]))); };
const files = [], assets = [];
const glbAsset = (file, name, usedBy) => {
  const glb = fs.readFileSync(`${modelDir}/${file}`), h = sha(glb), assetId = idOf(h);
  const a = { id: `model:${assetId}`, role: "site_model", source: "library", name, type: "model/gltf-binary", path: null, locator: { assetId }, usedBy, size: glb.length, sha256: h, relativePath: null };
  a.packaged = packagedMemberName(a); assets.push(a); files.push({ name: a.packaged, data: new Uint8Array(glb) });
  return { assetId, low: lowest(glb) };
};
const model = (id) => e.site_models.find((m) => m.id === id);
const template = model("site-Dallol");
const site = (id, file, name, waterFlow) => {
  const a = glbAsset(file, name, id);
  return { ...structuredClone(template), id, name, props: { assetId: a.assetId, assetName: name, ...(waterFlow ? { waterFlow } : {}) }, transform: { position: { x: 0, y: r3(a.low + UP), z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 } };
};
// Real water on the salt: it runs outward from the centre over every crust (a thin sheet in travelling fronts, white
// where it drops over a lip); the level pools between hold standing, rippling water. The film model shows it in the
// Studio's 3D view (its picture travels outward and down both edges); AquaFlow Render leaves the film out.
e.site_models = [
  site("site-Roundabout", "Roundabout.glb", "Afar Semera Roundabout, option 2"),
  site("site-Monument", "Monument.glb", "Afar Semera Monument"),
  site("site-Volcano", "Volcano.glb", "Erta Ale lava field"),
  site("site-Terraces", "Terraces.glb", "Dallol salt terraces", { amount: 1, speed: 0.8, materials: G.wetMaterials, pools: G.poolMaterials, radial: { x: 0, z: 0 } }),
  site("lava-lake", "Lava-lake.glb", "Erta Ale lava lake"),
  site("terrace-water", "Terrace-water.glb", "Terrace water film"),
];

// ── water: where it collects and where it drops ──────────────────────────────────────────────
// The nozzle channel is the 11-sided ring between the lava field's wall and the terraces' inner wall. The ring
// ditch outside the coping takes the terrace water to the pump rooms; its floor is higher, so it has its own level.
const closed = (pts) => [...pts, pts[0]];
const RIM = { r: r3(G.coping.outerRadius + 0.02), level: up(G.coping.topY) }, SHELF = { lip: grown(G.channel.shelfWall, -0.03), level: up(G.terraces.shelfY) };
e.basins = [
  // (Outline: a circle through the 11 corners of the terraces' wall, so the pool stays centred on the monument; the water between circle and wall lies inside the salt bed.)
  { id: "basin-channel", name: "Fountain channel", type: "polygon", closed: true, outer: ring(Math.max(...G.channel.shelfWall.map(([x, z]) => Math.hypot(x, z))) + 0.03, 132), holes: [grown(G.channel.islandWall, -0.03)], depthZones: [], waterLevel: WATER },
  { id: "basin-ditch", name: "Ring ditch to the pump rooms", type: "polygon", closed: true, outer: ring(G.ditch.outerRadius + 0.01, 144), holes: [ring(G.ditch.innerRadius - 0.01, 144)], depthZones: [], waterLevel: DITCH },
];
e.water_features = [
  // Most of the water leaves outward: a sheet over the coping all the way round, into the ditch.
  { type: "fall", id: "terrace-rim", name: "Terraces into the ring ditch", lip: closed(ring(RIM.r, 180)), level: RIM.level, drop: r3(RIM.level - DITCH), flow: 10, side: "left", style: "sheet" },
  // The inner shelf lies below the crest, so some runs back into the nozzle channel.
  { type: "fall", id: "terrace-shelf", name: "Terraces into the fountain channel", lip: closed(SHELF.lip), level: SHELF.level, drop: r3(SHELF.level - WATER), flow: 7, side: "right", style: "sheet" },
];
// The Studio's water disc: the channel only (its outer corners, plus 15 cm that lie inside the salt bed).
const POOL_R = r3(Math.max(...G.channel.shelfWall.map(([x, z]) => Math.hypot(x, z))) + 0.15);
Object.assign(e.params, { radius: POOL_R, width: r3(2 * POOL_R), length: r3(2 * POOL_R) });

// ── fixtures ─────────────────────────────────────────────────────────────────────────────────
const groups = new Map(), put = (g, id) => (groups.get(g) || groups.set(g, []).get(g)).push(id);
const add = (g, f) => { e.fixtures.push({ z: 0, rotation: 0, visible: true, ...f, x: r3(f.x), y: r3(f.y), engineering: { ...getDefaultEngineering(f.type), ...(f.engineering || {}) } }); put(g, f.id); };
const jets = e.fixtures.filter((f) => /^nozzle_/.test(f.type));
// The nozzles keep their order and bearing; the ring is the model's (113 brass nozzles on a circle of 8.10 m).
if (jets.length !== G.nozzles.count) throw new Error(`the show has ${jets.length} nozzles, the model ${G.nozzles.count}`);
for (const j of jets) { const r = Math.hypot(j.x, j.y), k = G.nozzles.radius / r; Object.assign(j, { x: r3(j.x * k), y: r3(j.y * k), z: up(G.nozzles.tipY - G.water.studioNozzleM) }); }
// Jets: up to the pylons' shoulder (where their outer faces bend inward). Full level tops the shoulder by 1 m, from
// the nozzle tip (both measured from the models); pressure and flow follow from the nozzle's own efficiency and
// k-factor. Height is jetHeightM x level, so the low patterns are lifted to 85 % below: every pattern peaks above 10 m.
const JET_M = r3(G.monument.shoulderY + 1.0 - G.nozzles.tipY), LEAST_PEAK = 85;
for (const j of jets) { const en = j.engineering, bar = JET_M / (10.2 * en.heightEfficiency); Object.assign(en, { jetHeightM: JET_M, pressureBar: r3(bar), flowLpm: Math.round(en.kFactor * Math.sqrt(bar) * 100) / 100 }); }
{ const step = 360 / jets.length, off = jets.map((j) => { const a = (Math.atan2(j.y, j.x) / DEG - G.nozzles.firstAzimuthDeg) / step; return Math.abs(a - Math.round(a)); });
  if (Math.max(...off) > 0.05) throw new Error("the show's nozzles do not stand on the model's nozzles"); }
for (const j of jets) add("Ring lights", { id: `${j.id}-light`, type: "light_uw_rgb_36w", label: `Light ${j.id.replace("afar-", "")}`, x: j.x, y: j.y, z: r3(up(G.channel.floorY) + 0.04), zone: "ring", engineering: { pairedNozzleId: j.id, defaultColor: "#ffb060" } });
// In the lava lake: low spatter jets where the lava wells up, steam, each with its own orange lamp.
const HOT = { x: LAKE.x - 0.38 * LAKE.r, y: LAKE.z + 0.22 * LAKE.r }, lakeZ = r3(LAKE.y + 0.03);
const paired = (g, id, type, at, H, colour, lamp = "light_uw_rgb_54w") => {
  add(g, { id, type, label: `${g} · ${id}`, x: at.x, y: at.y, z: lakeZ, zone: "volcano", engineering: { jetHeightM: H, mountHeightM: lakeZ, support: "none" } });
  add(`${g} lights`, { id: `${id}-light`, type: lamp, label: `Light · ${id}`, x: at.x, y: at.y, z: lakeZ, zone: "volcano", engineering: { pairedNozzleId: id, defaultColor: colour } });
};
[[0, 0, 1.1], [0.2, 0.17, 0.8], [-0.14, -0.2, 0.9], [0.1, -0.16, 0.7], [-0.2, 0.12, 0.75]].forEach(([dx, dy, H], i) => paired("Lava spatter", `spatter-${i + 1}`, "nozzle_straight_dn15", { x: HOT.x + dx, y: HOT.y + dy }, H, "#ff3a0a", "light_uw_rgb_18w"));
[[0.3, -0.25], [-0.05, -0.5]].forEach(([x, y], i) => paired("Crater steam", `steam-${i + 1}`, "nozzle_fog_highpressure", { x: LAKE.x + x, y: LAKE.z + y }, 2.2, "#ff5a14", "light_uw_rgb_36w"));
// The monument: two pylons stand at 45° and 225°. Warm light up their faces from the dry edge of the lava field
// (inside the nozzle ring), and wide washes. Each spot stands on the rock under it (measured), 2 cm clear.
const AIM = { leg: { aimTiltDeg: 17, beamAngleDeg: 34, throwM: 30 }, wash: { aimTiltDeg: 30, beamAngleDeg: 56, throwM: 32 } }, nth = { leg: 0, wash: 0 };
for (const sp of G.monumentSpots) { const az = sp.azimuthDeg, id = `${sp.kind}-${++nth[sp.kind]}`;
  add("Monument lights", { id, type: "light_spot_100w", label: `Monument lights · ${id}`, x: sp.radius * Math.cos(az * DEG), y: sp.radius * Math.sin(az * DEG), z: r3(up(sp.groundY) + 0.02), zone: "monument", engineering: { aimAzimuthDeg: az + 180, defaultColor: "#ffd9a8", ...AIM[sp.kind] } }); }

// Nothing stands on the salt: every fixture is in the nozzle channel, on the lava field or in the lake.
{ const wall = Math.min(...G.channel.shelfWall.map(([x, z]) => Math.hypot(x, z))) * Math.cos(Math.PI / G.channel.shelfWall.length), onSalt = e.fixtures.filter((f) => { const r = Math.hypot(f.x, f.y); return r > wall && r < G.coping.outerRadius + 0.05; });
  if (onSalt.length) throw new Error(`${onSalt.length} fixtures stand on the salt terraces: ${onSalt.slice(0, 5).map((f) => f.id).join(", ")}`); }

// ── the show: lights ─────────────────────────────────────────────────────────────────────────
const studio = readStudio(p.programmer), slug = (s) => `group-${s.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, WATER_GROUP = studio.groups[0].id;
for (const [name, ids] of groups) studio.groups.push({ id: slug(name), name, memberFixtureIds: ids, orderMode: studio.groups[0].orderMode, color: /light/i.test(name) ? "#ffb060" : "#ff6a1e" });
e.groups = [...(e.groups || []), ...[...groups].map(([name, ids]) => ({ id: slug(name), uuid: slug(name), owner: "model", name, members: ids }))];
const water = studio.recipes.filter((r) => r.groupId === WATER_GROUP), recipes = [...water];
for (const w of water) Object.assign(w.field, { high: Math.max(w.field.high, LEAST_PEAK), highFar: Math.max(w.field.highFar, LEAST_PEAK) });
// Lava (red, orange, gold), Dallol's springs (acid green, turquoise) and the night (blue): one palette per eight beats.
const PALETTES = [["#ff5a12", "#ffb23a"], ["#ffc24a", "#fff0c8"], ["#ff3b1d", "#ff9a2e"], ["#19d3c5", "#b8ff5a"], ["#ffe08a", "#ff7a1e"], ["#2a8cff", "#19d3c5"]];
const colours = (c) => ({ colorMode: "run", colors: c, rainbowPeriod: 1e6 });
// Every water pattern takes the ring's lights with it: bright where the water stands high.
for (const w of water) {
  const c = PALETTES[Math.floor(w.start / (8 * BEAT) + 1e-6) % PALETTES.length];
  recipes.push({ ...w, id: uid("recipe"), groupId: slug("Ring lights"), name: `${w.name} · lights`, color: c[0],
    field: { ...w.field, low: 32, high: 100, lowFar: 32, highFar: 100, stairs: 0, ...colours(c) }, pattern: { id: w.pattern?.id || uid("pattern"), role: "lights", kind: w.field?.kind } });
}
const steady = (g, name, start, end, f, colour) => recipes.push({ ...newRecipe(slug(g), start), name, effect: "field", duration: r3(end - start), cycles: 1, spread: 1, intensity: 100, order: "engineering", attribute: "level",
  color: Array.isArray(colour) ? colour[0] : colour, field: { kind: "custom", shape: "sine", path: "around", motion: "repeat", period: r3(2 * BEAT), crests: 1, ease: 0.12, lowFar: f.low, highFar: f.high, ...(Array.isArray(colour) ? colours(colour) : {}), ...f } });
// Steady looks are laid in six-beat pieces (3.4 s): no pattern is longer than 4 s.
for (let b = 0; b < LAST; b += 6) {
  const t0 = T(b), t1 = T(Math.min(LAST, b + 6)), q = quiet(t0 + 0.02);
  // While the ring rests its lights stay on low in the channel, so the pool and the overflow stay visible.
  if (q && !water.some((w) => w.start < t1 - 0.01 && w.start + w.duration > t0 + 0.01)) steady("Ring lights", "Channel glow", t0, t1, { low: 26, high: 40, period: r3(6 * BEAT), crests: 2 }, ["#0b7f9c", "#0c4fa0"]);
  steady("Monument lights", q ? "Monument, low" : "Monument", t0, t1, q ? { low: 30, high: 34 } : { low: 78, high: 86 }, "#ffd9a8");
  steady("Lava spatter lights", "Lava light", t0, t1, { low: 26, high: 36 }, ["#ff3a0a", "#ff7a14"]);
  steady("Crater steam lights", "Steam light", t0, t1, { low: 24, high: 32 }, "#ff5a14");
  steady("Crater steam", q ? "Steam, rising" : "Steam", t0, t1, q ? { low: 80, high: 100 } : { low: 45, high: 65, period: r3(4 * BEAT) });
  // Spatter: a simmer under the show, bursts in turn on the beat while the camera circles the volcano.
  steady("Lava spatter", q ? "Lava bursts" : "Lava simmer", t0, t1, q ? { low: 22, high: 100, period: r3(2 * BEAT), shape: "sine", ease: 0.06 } : { low: 18, high: 42, period: r3(2 * BEAT) });
}
const tooLong = recipes.filter((r) => r.duration > 4.001);
if (tooLong.length) throw new Error(`${tooLong.length} patterns longer than 4 s`);
Object.assign(studio, { recipes });
const items = inventory(e.fixtures), { clips, issues } = compileStudio(studio, items);
if (issues.length) throw new Error(`show issues: ${JSON.stringify(issues.slice(0, 5))}`);
const byTrack = new Map(); for (const c of clips) (byTrack.get(c.trackId) || byTrack.set(c.trackId, []).get(c.trackId)).push(c);
p.timelineTracks = items.flatMap((it) => (it.tracks || []).map((t) => ({ id: t.id, fixtureId: it.id, deviceId: it.id, label: `${it.label} · ${String(t.type).replace(/_/g, " ")}`, type: t.type, color: t.color || "#65d9d0", muted: false, solo: false, clips: byTrack.get(t.id) || [] })));
Object.assign(p.programmer, { studio, timelineClips: clips });

// ── camera: the close-ups circle the volcano, seen from above as in the reference view ───────
const polar = (r, a, y) => ({ x: r3(r * Math.cos(a * DEG)), y: r3(y), z: r3(r * Math.sin(a * DEG)) });
const ELEV = 40, TARGET = { x: 0, y: 1.0, z: 0 }, STEPS = 18, SWEEP = 56;   // 28° either side: further round, a pylon hides half the cone
const wide = p.render.cameraTrack.keys.filter((k) => !PHRASES.some((o) => k.t >= T(o + 14) - 0.001 && k.t < T(o + 32) - 0.001));
const markers = studio.markers.filter((m) => !PHRASES.some((o) => m.time >= T(o + 14) - 0.001 && m.time < T(o + 32) - 0.001));
const orbits = PHRASES.flatMap((o, j) => {
  // Mid-shot looks between the two pylons (the reference view); alternate the side and the direction.
  const mid = j % 2 ? 315 : 135, dir = j % 2 ? -1 : 1, t0 = T(o + 14), t1 = r3(T(o + 32) - 0.012);
  markers.push({ id: `m${o + 14}`, time: t0, kind: "section", name: "Volcano, circling" });
  return Array.from({ length: STEPS + 1 }, (_, k) => {
    const u = k / STEPS, az = mid + dir * (u - 0.5) * SWEEP, d = 29.5 - 3 * u, el = (ELEV - 2 * u) * DEG;
    return { id: `orbit${j}-${k}`, t: r3(t0 + (t1 - t0) * u), position: polar(d * Math.cos(el), az, TARGET.y + d * Math.sin(el)), target: { ...TARGET }, fov: 45, roll: 0, ease: k === STEPS ? "cut" : "linear", ...(k === 0 ? { label: "Volcano, circling" } : {}) };
  });
});
const keys = [...wide, ...orbits].sort((a, b) => a.t - b.t); studio.markers = markers.sort((a, b) => a.time - b.time);
const view = (id, name, position, target, fov) => ({ id, name, position, target, fov });
const refView = (az) => polar(28 * Math.cos(ELEV * DEG), az, TARGET.y + 28 * Math.sin(ELEV * DEG));
const MID = (G.terraces.crestRadius + G.terraces.rimRadius) / 2, SALT = up(G.terraces.midY);
const views = [view("volcano", "Volcano from above", refView(135), TARGET, 45), view("volcano-back", "Volcano, other side", refView(315), TARGET, 45), view("lake", "Lava lake", polar(4.6, 135, r3(LAKE.y + 2.93)), { x: LAKE.x, y: LAKE.y + 0.05, z: LAKE.z }, 40),
  view("salt", "Water over the salt", polar(RIM.r + 1.7, 152, SALT + 1.35), polar(MID - 0.3, 135, SALT), 46),
  view("overflow", "Terraces into the ring ditch", polar(RIM.r + 1.9, 121, SALT + 0.75), polar(RIM.r - 0.1, 135, SALT - 0.1), 44),
  view("shelf", "Terraces into the fountain channel", polar(G.lavaField.edgeRadius - 1.6, 300, SALT + 1.15), polar(G.terraces.crestRadius - 0.3, 315, SALT - 0.15), 46),
  view("wide", "The roundabout", polar(38, 90, 22), { x: 0, y: 5, z: 0 }, 44)];

// ── look ─────────────────────────────────────────────────────────────────────────────────────
const lampsAt = (r, n, y, range, rgb, a0) => ring(r, n, a0).map((q) => ({ x: q.x, y, z: q.y, range, rgb }));
p.renderStudio = { version: 1, views, pictures: [],
  // Night over the Afar: a little ember red low in the sky; the place lit by its lamps and its lava.
  look: { skyTop: [0.0012, 0.0015, 0.0026], skyLow: [0.0075, 0.0042, 0.0038], site: [0.13, 0.125, 0.125], stars: 0.16, air: 0.0042 },
  // Low lights round the promenade (bollard height: there are no lamp posts in the model).
  // … and small lights low over the terraces, so the running water catches light.
  streetLamps: [...lampsAt(17.6, 12, up(G.ditch.pavingY) + 0.43, 9, [3.2, 2.5, 1.7], 15 * DEG), ...lampsAt(MID, 14, r3(SALT + 0.42), 3.6, [1.5, 1.3, 0.95], 9 * DEG)],
  // Light from the lava: over the lake, and over the two streams that run down the open sides (the model's hot
  // materials lie toward 135-160° and 315-330°), high on the cone and low on the field.
  glows: [{ x: LAKE.x, y: r3(LAKE.y + 0.55), z: LAKE.z, range: 10, rgb: [6.2, 1.8, 0.3], flicker: 0.22 },
    ...[[2.9, 140, 1.9], [2.9, 320, 1.9], [5.2, 155, 1.0], [5.2, 330, 0.95]].map(([r, a, y]) => ({ ...polar(r, a, up(y) + 0.38), range: 5.5, rgb: [2.4, 0.55, 0.07], flicker: 0.3, shadow: false }))] };
Object.assign(p.render, { environment: "night", cameraMode: "animated", activeCameraView: null, cameraViews: views, cameraTrack: { enabled: true, keys }, studioLook: true });
// An older Studio drops renderStudio and water_features when it saves the project; site model props survive.
// AquaFlow Render reads this copy when the originals are gone, so the falls, lamps, glows and views stay.
Object.assign(model("site-Terraces").props, { renderStudio: p.renderStudio, waterFeatures: e.water_features });

// ── package ──────────────────────────────────────────────────────────────────────────────────
const audio = p.assetManifest.assets.filter((a) => a.role !== "site_model");
for (const a of audio) files.push({ name: a.packaged, data: zip.get(a.packaged) });
const NAME = "Afar | Walallay - Erta Ale, option 2";
Object.assign(e, { exported_at: now, id: "afar-walallay-op2", name: NAME, projectName: NAME }); Object.assign(p.project, { id: "afar-walallay-op2", name: NAME, createdAt: now, modifiedAt: now, revision: 1 }); p.savedAt = now;
Object.assign(p.show, { id: "afar-walallay-op2-show", name: NAME });
p.assetManifest = { ...p.assetManifest, generatedAt: now, projectPath: out, assets: [...assets, ...audio] };
fs.writeFileSync(out, createZip([{ name: "project.aqua", data: JSON.stringify(p) }, { name: "manifest.json", data: JSON.stringify(p.assetManifest) }, ...files]));
console.log(`${e.fixtures.length} fixtures (${jets.length} nozzles, jets ${JET_M} m at full level), ${recipes.length} patterns (${water.length} water), ${clips.length} clips, ${keys.length} camera keys, ${(fs.statSync(out).size / 1048576).toFixed(1)} MB -> ${out}`);
