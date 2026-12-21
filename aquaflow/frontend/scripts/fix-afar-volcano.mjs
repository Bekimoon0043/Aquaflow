// Afar | Walallay - Erta Ale: turn the daylight "presentation" project into a night show.
//   vite-node --root . scripts/fix-afar-volcano.mjs <in.aquapkg> <models dir from afar-volcano-models.py> <out.aquapkg>
// Keeps the nozzles, the water patterns, the song and the wide camera shots. Changes:
//   light    the site models no longer glow by themselves (see the .py); every nozzle gets an underwater RGB light
//            that follows its water in lava and Dallol colours; warm up-lights on the monument; street lamps.
//   volcano  a lava lake in the caldera (drifting crust, glowing cracks), lava in the fissures, steam and low
//            spatter jets lit orange, light from the lava on the rock.
//   water    the ring channel is a real pool; the spring pools hold rippling water, a sheet of water runs outward
//            over the salt terraces and falls from their edge into the channel all the way round. The Studio's
//            3D view shows it as a see-through film model (Terrace-water.glb); nothing stands on the salt.
//   jets     up to the shoulder of the pylons: 12.1 m at full level (was 8.5 m); low patterns lifted to 85 %,
//            so every pattern peaks above 10 m.
//   camera   the four close-ups are one circling shot each, framed from above like the reference view.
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

// ── heights (m, the models stand 0.12 above their own zero) ──────────────────────────────────
const WATER = 0.40;                                  // channel water: nozzle tips (0.46) just clear it
const CHANNEL = { inner: 8.10, outer: 10.77 }, TERRACE = { edge: 8.26, level: 0.745 }, LAKE = { y: info.lake.modelY + 0.12, r: info.lake.radius };
const ring = (r, n, a0 = 0) => Array.from({ length: n }, (_, i) => ({ x: r3(r * Math.cos(a0 + (2 * Math.PI * i) / n)), y: r3(r * Math.sin(a0 + (2 * Math.PI * i) / n)) }));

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
const dallol = glbAsset("Dallol.glb", "Afar Semera Dallol", "site-Dallol"), round = glbAsset("Roundabout.glb", "Afar Semera Roundabout", "site-Roundabout"), lake = glbAsset("Lava-lake.glb", "Erta Ale lava lake", "lava-lake"), film = glbAsset("Terrace-water.glb", "Terrace water film", "terrace-water");
// Water wells up in the spring pools and round the cone, and runs outward over the salt: standing, rippling water in
// the pools, a thin sheet in travelling fronts over the terraces, white where it drops over a lip.
Object.assign(model("site-Dallol").props, { assetId: dallol.assetId, waterFlow: { amount: 1, speed: 0.8, materials: info.wetMaterials, pools: info.poolMaterials, radial: { x: 0, z: 0 } } });
Object.assign(model("site-Roundabout").props, { assetId: round.assetId });
e.site_models = e.site_models.filter((m) => m.id !== "erta-runoff");
e.site_models.push({ ...structuredClone(model("site-Dallol")), id: "lava-lake", name: "Erta Ale lava lake", props: { assetId: lake.assetId, assetName: "Erta Ale lava lake" },
  transform: { position: { x: 0, y: r3(lake.low + 0.12), z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 } });

// The same water for the Studio's 3D view: a see-through film with foam streaks that travels outward over the salt and down
// the terrace edge (the Studio scrolls it; AquaFlow Render leaves it out and draws the water above itself).
e.site_models.push({ ...structuredClone(model("site-Dallol")), id: "terrace-water", name: "Terrace water film", props: { assetId: film.assetId, assetName: "Terrace water film" },
  transform: { position: { x: 0, y: r3(film.low + 0.12), z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 } });

// ── water: the channel is a pool with the monument island in it; a veil falls from the terrace edge ──
e.basins = [{ id: "basin-channel", name: "Fountain channel", type: "polygon", closed: true, outer: ring(CHANNEL.outer, 96), holes: [ring(CHANNEL.inner, 96)], depthZones: [], waterLevel: WATER }];
e.water_features = [{ type: "fall", id: "terrace-veil", name: "Terrace overflow", lip: [...ring(TERRACE.edge, 120), ring(TERRACE.edge, 1)[0]], level: TERRACE.level, drop: r3(TERRACE.level - WATER), flow: 10, side: "left", style: "sheet" }];

// ── fixtures ─────────────────────────────────────────────────────────────────────────────────
const groups = new Map(), put = (g, id) => (groups.get(g) || groups.set(g, []).get(g)).push(id);
const add = (g, f) => { e.fixtures.push({ z: 0, rotation: 0, visible: true, ...f, x: r3(f.x), y: r3(f.y), engineering: { ...getDefaultEngineering(f.type), ...(f.engineering || {}) } }); put(g, f.id); };
const jets = e.fixtures.filter((f) => /^nozzle_/.test(f.type));
// Up to the shoulder of the pylons (the place the user marked): at full level the water tops 1 m above the shoulder,
// 12.1 m over the nozzles (was 8.5 m). The low patterns are lifted to 85 % (see the show below), so every pattern
// peaks above 10 m.
const JET_H = r3(info.shoulderY + 0.12 + 1.0 - jets[0].z), LEAST_PEAK = 85;
for (const j of jets) { const g = j.engineering, bar = JET_H / (10.2 * (g.heightEfficiency || 0.752)); Object.assign(g, { jetHeightM: JET_H, pressureBar: r3(bar), flowLpm: Math.round((g.kFactor || 39.673) * Math.sqrt(bar) * 100) / 100 }); }
for (const j of jets) add("Ring lights", { id: `${j.id}-light`, type: "light_uw_rgb_36w", label: `Light ${j.id.replace("afar-", "")}`, x: j.x, y: j.y, z: 0.2, zone: "ring", engineering: { pairedNozzleId: j.id, defaultColor: "#ffb060" } });
// In the lava lake: low spatter jets where the lava wells up, steam, each with its own orange lamp.
const HOT = { x: -0.38 * LAKE.r, y: 0.22 * LAKE.r }, lakeZ = r3(LAKE.y + 0.04);
const paired = (g, id, type, at, H, colour, lamp = "light_uw_rgb_54w") => {
  add(g, { id, type, label: `${g} · ${id}`, x: at.x, y: at.y, z: lakeZ, zone: "volcano", engineering: { jetHeightM: H, mountHeightM: lakeZ, support: "none" } });
  add(`${g} lights`, { id: `${id}-light`, type: lamp, label: `Light · ${id}`, x: at.x, y: at.y, z: lakeZ, zone: "volcano", engineering: { pairedNozzleId: id, defaultColor: colour } });
};
[[0, 0, 1.1], [0.2, 0.17, 0.8], [-0.14, -0.2, 0.9], [0.1, -0.16, 0.7], [-0.2, 0.12, 0.75]].forEach(([dx, dy, H], i) => paired("Lava spatter", `spatter-${i + 1}`, "nozzle_straight_dn15", { x: HOT.x + dx, y: HOT.y + dy }, H, "#ff3a0a", "light_uw_rgb_18w"));
[[0.3, -0.25], [-0.05, -0.5]].forEach(([x, y], i) => paired("Crater steam", `steam-${i + 1}`, "nozzle_fog_highpressure", { x, y }, 2.2, "#ff5a14", "light_uw_rgb_36w"));
// The monument: two pylons stand at 45° and 225°. Warm light up their faces from the terrace, and four wide washes.
// Nothing stands on the salt: the spots are on the paving just outside the channel coping.
const SPOT_R = 11.6;
const spot = (g, id, az, r, x) => add(g, { id, type: "light_spot_100w", label: `${g} · ${id}`, x: r * Math.cos(az * DEG), y: r * Math.sin(az * DEG), z: 0.78, zone: "monument", engineering: { aimAzimuthDeg: az + 180, defaultColor: "#ffd9a8", ...x } });
[20, 70, 200, 250].forEach((az, i) => spot("Monument lights", `leg-${i + 1}`, az, SPOT_R, { aimTiltDeg: 31, beamAngleDeg: 30, throwM: 34 }));
[45, 112, 158, 225, 292, 338].forEach((az, i) => spot("Monument lights", `wash-${i + 1}`, az, SPOT_R, { aimTiltDeg: 42, beamAngleDeg: 50, throwM: 36 }));

// ── the show: lights ─────────────────────────────────────────────────────────────────────────
const studio = readStudio(p.programmer), slug = (s) => `group-${s.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, WATER_GROUP = studio.groups[0].id;
for (const [name, ids] of groups) studio.groups.push({ id: slug(name), name, memberFixtureIds: ids, orderMode: studio.groups[0].orderMode, color: /light/i.test(name) ? "#ffb060" : "#ff6a1e" });
e.groups = [...(e.groups || []), ...[...groups].map(([name, ids]) => ({ id: slug(name), uuid: slug(name), owner: "model", name, members: ids }))];
const water = studio.recipes.filter((r) => r.groupId === WATER_GROUP), recipes = [...water];
for (const w of water) if (w.field) { w.field.high = Math.max(w.field.high ?? 0, LEAST_PEAK); w.field.highFar = Math.max(w.field.highFar ?? 0, LEAST_PEAK); }      // every pattern tops 10 m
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
const ELEV = 40, TARGET = { x: 0, y: 1.0, z: 0 }, STEPS = 18;
const wide = p.render.cameraTrack.keys.filter((k) => !PHRASES.some((o) => k.t >= T(o + 14) - 0.001 && k.t < T(o + 32) - 0.001));
const markers = studio.markers.filter((m) => !PHRASES.some((o) => m.time >= T(o + 14) - 0.001 && m.time < T(o + 32) - 0.001));
const orbits = PHRASES.flatMap((o, j) => {
  // Mid-shot looks between the two pylons (the reference view); alternate the side and the direction.
  const mid = j % 2 ? 315 : 135, dir = j % 2 ? -1 : 1, t0 = T(o + 14), t1 = r3(T(o + 32) - 0.012);
  markers.push({ id: `m${o + 14}`, time: t0, kind: "section", name: "Volcano, circling" });
  return Array.from({ length: STEPS + 1 }, (_, k) => {
    const u = k / STEPS, az = mid + dir * (u - 0.5) * 84, d = 29.5 - 3 * u, el = (ELEV - 2 * u) * DEG;
    return { id: `orbit${j}-${k}`, t: r3(t0 + (t1 - t0) * u), position: polar(d * Math.cos(el), az, TARGET.y + d * Math.sin(el)), target: { ...TARGET }, fov: 45, roll: 0, ease: k === STEPS ? "cut" : "linear", ...(k === 0 ? { label: "Volcano, circling" } : {}) };
  });
});
const keys = [...wide, ...orbits].sort((a, b) => a.t - b.t); studio.markers = markers.sort((a, b) => a.time - b.time);
const view = (id, name, position, target, fov) => ({ id, name, position, target, fov });
const refView = (az) => polar(28 * Math.cos(ELEV * DEG), az, TARGET.y + 28 * Math.sin(ELEV * DEG));
const views = [view("volcano", "Volcano from above", refView(135), TARGET, 45), view("volcano-back", "Volcano, other side", refView(315), TARGET, 45), view("lake", "Lava lake", polar(4.6, 135, 5.6), { x: 0, y: 2.7, z: 0 }, 40),
  view("overflow", "Terrace overflow", polar(11.6, 118, 1.5), polar(8.2, 135, 0.6), 46), view("wide", "The roundabout", polar(38, 90, 22), { x: 0, y: 5, z: 0 }, 44)];

// ── look ─────────────────────────────────────────────────────────────────────────────────────
const lampsAt = (r, n, y, range, rgb, a0) => ring(r, n, a0).map((q) => ({ x: q.x, y, z: q.y, range, rgb }));
p.renderStudio = { version: 1, views, pictures: [],
  // Night over the Afar: a little ember red low in the sky; the place lit by its lamps and its lava.
  look: { skyTop: [0.0012, 0.0015, 0.0026], skyLow: [0.0075, 0.0042, 0.0038], site: [0.13, 0.125, 0.125], stars: 0.16, air: 0.0042 },
  // Low lights round the promenade (bollard height: there are no lamp posts in the model).
  // … and small lights low over the terraces, so the running water catches light.
  streetLamps: [...lampsAt(17.6, 12, 1.0, 9, [3.2, 2.5, 1.7], 15 * DEG), ...lampsAt(6.9, 10, 1.15, 3.6, [1.5, 1.3, 0.95], 9 * DEG)],
  glows: [{ x: 0, y: r3(LAKE.y + 0.55), z: 0, range: 10, rgb: [6.2, 1.8, 0.3], flicker: 0.22 }, ...ring(3.1, 4, 45 * DEG).map((q) => ({ x: q.x, y: 2.15, z: q.y, range: 5.5, rgb: [2.4, 0.55, 0.07], flicker: 0.3, shadow: false }))] };
// A Studio that does not know the render block or water features drops them when it saves the project. Site model props
// are kept by every Studio, so AquaFlow Render also reads a copy from there.
Object.assign(model("site-Dallol").props, { renderStudio: p.renderStudio, waterFeatures: e.water_features });
Object.assign(p.render, { environment: "night", cameraMode: "animated", activeCameraView: null, cameraViews: views, cameraTrack: { enabled: true, keys }, studioLook: true });

// ── package ──────────────────────────────────────────────────────────────────────────────────
const audio = p.assetManifest.assets.filter((a) => a.role !== "site_model");
for (const a of audio) files.push({ name: a.packaged, data: zip.get(a.packaged) });
Object.assign(e, { exported_at: now }); Object.assign(p.project, { modifiedAt: now, revision: (p.project.revision || 1) + 1 }); p.savedAt = now;
p.assetManifest = { ...p.assetManifest, generatedAt: now, projectPath: out, assets: [...assets, ...audio] };
fs.writeFileSync(out, createZip([{ name: "project.aqua", data: JSON.stringify(p) }, { name: "manifest.json", data: JSON.stringify(p.assetManifest) }, ...files]));
console.log(`jets ${JET_H} m, ${e.fixtures.length} fixtures (${jets.length} nozzles), ${recipes.length} patterns (${water.length} water), ${clips.length} clips, ${keys.length} camera keys, ${(fs.statSync(out).size / 1048576).toFixed(1)} MB -> ${out}`);
