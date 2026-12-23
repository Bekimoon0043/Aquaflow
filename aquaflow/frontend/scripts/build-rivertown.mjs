// "Fallowmere": a river town at night for AquaFlow Render. Waterfalls off a rock cliff into a plunge pool, the river
// with boulders and two weirs through an old town, an arched stone bridge, and a plaza fountain with a short show on
// the beat (20 bars at 120 BPM). Lighting design: warm wall washers on every facade, floods on the rock, white-blue
// spots on the falls, underwater lights in the plunge pool, the river and under the bridge, street lamps, an LED screen.
//   vite-node --root . scripts/build-rivertown.mjs <template.aquapkg> <site.glb> <out.aquapkg>
// The site model (rivertown-model.py) writes <site.glb>.info.json with the ground heights the lights and trees need.
import fs from "node:fs"; import crypto from "node:crypto";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { validateGlb } from "/src/components/preview/modelLibrary.js";
import { packagedMemberName } from "/src/project/assetManifest.js";
import { getDefaultEngineering } from "/src/data/fixtureLibrary.js";
import { compileStudio, inventory, newRecipe } from "/src/show/showModel.js";
import { poolCenter } from "/src/engineering/geometryContract.js";
import { normalizeScreen } from "/src/engineering/mediaSurfaces.js";
import { LEVELS, POOLS, RIVER, FALLS, FOUNTAIN, BRIDGE, BUILDINGS, SCREEN, LAMPS, TREES, WILD_TREES, CLIFF_LIGHTS, FEATURES, PLAZA, CLIFF } from "./rivertown-plan.mjs";
const [tpl, sitePath, out] = process.argv.slice(2), NAME = "Fallowmere — river town at night", now = new Date().toISOString(), r3 = (v) => Math.round(v * 1000) / 1000, DEG = Math.PI / 180;
const BEAT = 0.5, BAR = BEAT * 4, BARS = 20, END = r3(BAR * BARS), STREET = LEVELS.street;
const proj = JSON.parse(zipText(readZip(new Uint8Array(fs.readFileSync(tpl))).get("project.aqua")));
const info = JSON.parse(fs.readFileSync(sitePath + ".info.json", "utf8"));
const fountainPool = POOLS.find((p) => p.id === "fountain");
const basins = [fountainPool, ...POOLS.filter((p) => p !== fountainPool)].map((p) => ({ id: `basin-${p.id}`, name: p.name, type: "polygon", closed: true, outer: p.outer, holes: [], depthZones: [], waterLevel: p.level }));
const geometry = { type: "polygon", closed: true, points: fountainPool.outer }, center = poolCenter(geometry, {}, "polygon");

// ── fixtures ─────────────────────────────────────────────────────────────────────────────────
const fixtures = [], groups = new Map(), put = (g, id) => (groups.get(g) || groups.set(g, []).get(g)).push(id);
const add = (g, f) => { fixtures.push({ z: 0, rotation: 0, visible: true, ...f, engineering: { ...getDefaultEngineering(f.type), ...f.engineering } }); put(g, f.id); };
const jet = (g, id, type, p, H, e = {}, lightType = "light_uw_rgb_36w") => {
  add(g, { id, type, label: `${g} · ${id}`, x: r3(p.x), y: r3(p.y), z: p.z || 0, rotation: p.rot || 0, zone: g, engineering: { jetHeightM: H, ...e } });
  if (lightType) add(`${g} lights`, { id: `${id}-light`, type: lightType, label: `Light · ${id}`, x: r3(p.x), y: r3(p.y), z: p.z || 0, zone: g, engineering: { pairedNozzleId: id, defaultColor: "#fff1dc" } });
};
const lamp = (g, id, p, type = "light_uw_rgb_36w", color = "#fff1dc") => add(g, { id, type, label: `${g} · ${id}`, x: r3(p.x), y: r3(p.y), zone: g, engineering: { defaultColor: color } });
/** A design light (real units) at plan p, height z, aimed at a point. */
const design = (g, id, kind, p, z, to, e) => {
  const dx = to.x - p.x, dy = to.y - p.y, dz = to.z - z, type = { flood: "light_flood_light_rgbw_144w", spot: "light_spotlight_rgbw_72w", wallwasher: "light_wall_washer_rgbw_72w" }[kind];
  add(g, { id, type, label: `${g} · ${id}`, x: r3(p.x), y: r3(p.y), z: r3(z), zone: g, engineering: { lightKind: kind, mountHeightM: 0.12, aimDeg: r3(Math.atan2(Math.hypot(dx, dy), dz) / DEG), aimAzimuthDeg: r3(((Math.atan2(dy, dx) / DEG) + 360) % 360), ...e } });
};
const spread = (n, a, b) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / Math.max(1, n - 1)), around = (cx, cy, r, a) => ({ x: cx + r * Math.cos(a * DEG), y: cy + r * Math.sin(a * DEG) });
const F0 = FOUNTAIN;
// The fountain: an outer ring of 16 jets, an inner ring of 8 tall ones, foam jets round the centre and a tall centre jet.
spread(16, 0, 360 - 360 / 16).forEach((a, i) => jet("Outer ring", `outer-${String(i + 1).padStart(2, "0")}`, "nozzle_straight_dn25", around(F0.x, F0.y, 5.2, a), 4.2));
spread(8, 22.5, 360 - 22.5).forEach((a, i) => jet("Inner ring", `inner-${i + 1}`, "nozzle_straight_dn25", around(F0.x, F0.y, 3.0, a), 7.5));
spread(6, 0, 300).forEach((a, i) => jet("Foam", `foam-${i + 1}`, "nozzle_foam_dn40", around(F0.x, F0.y, 1.5, a), 1.6, {}, "light_uw_rgb_18w"));
jet("Centre", "centre", "nozzle_straight_dn40", { x: F0.x, y: F0.y }, 12, {}, "light_uw_rgb_54w");
// Plunge pool: lights under each fall, white-blue; a ring of warm ones along the shore rocks.
const fallMid = (f) => ({ x: (f.lip[0].x + f.lip.at(-1).x) / 2, y: (f.lip[0].y + f.lip.at(-1).y) / 2 });
FALLS.forEach((f) => {
  const m = fallMid(f), dx = f.lip.at(-1).x - f.lip[0].x, dy = f.lip.at(-1).y - f.lip[0].y, l = Math.hypot(dx, dy), n = { x: -dy / l, y: dx / l };
  const out = (f.steps ? (f.steps - 1) * f.stepRun : 0) + 1.6, n2 = f.id === "main-fall" ? 4 : 2;
  spread(n2, -l / 2 + 0.6, l / 2 - 0.6).forEach((s, i) => lamp("Fall lights", `${f.id}-${i + 1}`, { x: m.x + (dx / l) * s + n.x * out, y: m.y + (dy / l) * s + n.y * out }, "light_uw_rgb_54w", "#d6ecff"));
});
spread(7, 200, 340).forEach((a, i) => lamp("Pool lights", `pool-${i + 1}`, { x: CLIFF.cx + 13.4 * Math.cos(a * DEG), y: CLIFF.cy + 7.6 * Math.sin(a * DEG) }, "light_uw_rgb_36w", "#cfe6ff"));
// River: lights on the bed in the town stretch, a row at each weir, two under the bridge arch.
const along = (path, every) => { const pts = []; let acc = every / 2; for (let i = 0; i < path.length - 1; i++) { const a = path[i], b = path[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y); for (; acc < L; acc += every) pts.push({ x: a.x + ((b.x - a.x) * acc) / L, y: a.y + ((b.y - a.y) * acc) / L }); acc -= L; } return pts; };
along(RIVER.path, 7).filter((p) => Math.abs(p.y - BRIDGE.y) > 5 && p.y < 56 && p.y > -37).forEach((p, i) => lamp("River lights", `river-${i + 1}`, p, "light_uw_rgb_18w", "#ffe2b8"));
RIVER.path.filter((p) => p.drop).forEach((p, k) => { const q = RIVER.path[RIVER.path.indexOf(p) + 1], d = Math.hypot(q.x - p.x, q.y - p.y), t = { x: (q.x - p.x) / d, y: (q.y - p.y) / d };
  spread(5, -p.width / 2 + 0.8, p.width / 2 - 0.8).forEach((s, i) => lamp("Weir lights", `weir${k + 1}-${i + 1}`, { x: p.x + t.x * 1.2 - t.y * s, y: p.y + t.y * 1.2 + t.x * s }, "light_uw_rgb_36w", "#e6f2ff")); });
[-2, 2].forEach((s, i) => lamp("Bridge lights", `arch-${i + 1}`, { x: BRIDGE.cx + s, y: BRIDGE.y }, "light_uw_rgb_54w", "#ffd9a8"));
// Facades: two or three warm wall washers in front of every building, aimed up its face.
for (const b of BUILDINGS) {
  const W = b.y1 - b.y0, n = W > 12 ? 3 : 2, top = STREET + 4.3 + (b.floors - 1) * 3.25;
  spread(n, b.y0 + W / (2 * n) + 0.3, b.y1 - W / (2 * n) - 0.3).forEach((y, i) => design("Facade wash", `wash-${b.id}-${i + 1}`, "wallwasher", { x: b.x + b.face * 2.2, y }, STREET + 0.12, { x: b.x, y, z: STREET + (top - STREET) * 0.62 },
    { lumens: b.id === "P1" ? 3600 : 5200, beamAngleDeg: 64, beamHeightDeg: 52, beamSoftness: 0.5, color: i % 2 ? "#ffd2a0" : "#ffc98e", defaultColor: "#ffcf96", colorTempK: 2800 }));
}
// The rock and the falls.
for (const c of CLIFF_LIGHTS) design(c.kind === "flood" ? "Rock floods" : "Fall spots", c.id, c.kind, c, c.z ?? info.heights[`light:${c.id}`] + 0.1, c.to, { lumens: c.lumens, beamAngleDeg: c.beam, ...(c.beamH ? { beamHeightDeg: c.beamH } : {}), beamSoftness: 0.6, color: c.color, defaultColor: c.color });
fixtures.forEach((f) => { f.x = r3(f.x); f.y = r3(f.y); });

// ── patterns ─────────────────────────────────────────────────────────────────────────────────
const slug = (s) => `group-${s.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, SG = [...groups].map(([name, ids]) => ({ id: slug(name), name, memberFixtureIds: ids, orderMode: "engineering", color: "#65d9d0" }));
const recipes = [], bar = (b) => r3(b * BAR);
const R = (g, name, at, bars, effect, x = {}) => recipes.push({ ...newRecipe(slug(g), bar(at)), name, effect, duration: r3(bars * BAR), cycles: 1, spread: 1, intensity: 100, order: "engineering", color: "#ffffff", attribute: "level", ...x });
const F = (g, name, at, bars, field, x) => R(g, name, at, bars, "field", { field: { kind: "custom", shape: "sine", path: "around", motion: "repeat", period: BAR, crests: 1, low: 0, high: 100, lowFar: field.low ?? 0, highFar: field.high ?? 100, ease: 0.25, ...field }, ...x });
const colours = (c) => (Array.isArray(c) ? { colorMode: "run", colors: c, rainbowPeriod: 1e6 } : {});
const lit = (g, name, at, bars, c, f = {}) => F(`${g} lights`, `${name} · lights`, at, bars, { low: 80, high: 100, ease: 0.12, ...colours(c), ...f }, { color: Array.isArray(c) ? c[0] : c });
const solo = (g, name, at, bars, c, f = {}) => F(g, name, at, bars, { low: 85, high: 100, ease: 0.12, ...colours(c), ...f }, { color: Array.isArray(c) ? c[0] : c });
const WARM = "#ffe2b8", WHITE = "#fff4e6", ICE = "#cfeaff", BLUE = "#2a8cff", AMBER = "#ffae3d", GOLD = "#ffc94a", ROSE = "#ff8a7a";
const SECTIONS = [[0, WARM, ICE], [4, WARM, AMBER], [8, ICE, BLUE], [12, GOLD, AMBER], [16, WHITE, ROSE]];
const sectionOf = (b) => SECTIONS.filter(([s]) => s <= b).at(-1);
for (let b = 0; b < BARS; b += 2) {   // the place is lit all evening: steady looks again every 2 bars
  solo("Fall lights", "Fall lights", b, 2, ICE, { low: 92, high: 100 });
  solo("Pool lights", "Pool lights", b, 2, ICE, { low: 55, high: 62, crests: 2 });
  solo("River lights", "River lights", b, 2, WARM, { low: 70, high: 90, crests: 2 });
  solo("Weir lights", "Weir lights", b, 2, "#e6f2ff", { low: 88, high: 100, crests: 2 });
  solo("Bridge lights", "Bridge lights", b, 2, "#ffd9a8", { low: 90, high: 100 });
}
// The fountain on the bar.
const [O, I, C, FO] = ["Outer ring", "Inner ring", "Centre", "Foam"];
F(O, "Ring wakes", 0, 2, { shape: "rise-fall", low: 0, high: 85 }); lit(O, "Ring wakes", 0, 2, ICE);
F(O, "Ring runs round", 2, 2, { low: 30, high: 95, crests: 2 }); lit(O, "Ring runs round", 2, 2, [ICE, WARM]);
F(O, "Ring breathes", 4, 2, { path: "together", shape: "rise-fall", low: 40, high: 100 }); lit(O, "Ring breathes", 4, 2, WARM);
F(O, "Every other", 6, 2, { path: "alternate", block: 1, shape: "pulse", width: 0.5, low: 20, high: 100, period: BEAT * 2 }); lit(O, "Every other", 6, 2, [WARM, AMBER]);
F(O, "Blue spiral", 8, 2, { low: 10, high: 100, crests: 3 }); lit(O, "Blue spiral", 8, 2, [ICE, BLUE]);
F(O, "Blue crown", 10, 2, { path: "together", low: 85, high: 100 }); lit(O, "Blue crown", 10, 2, BLUE);
F(O, "Gold steps", 12, 2, { shape: "rise-fall", low: 20, high: 100, crests: 1.5 }); lit(O, "Gold steps", 12, 2, [GOLD, AMBER]);
F(O, "Gold crown", 14, 2, { path: "together", low: 90, high: 100 }); lit(O, "Gold crown", 14, 2, GOLD);
F(O, "White crown", 16, 2, { path: "together", low: 92, high: 100 }); F(O, "Crown falls", 18, 2, { path: "together", shape: "rise-fall", low: 0, high: 100, period: BAR * 2 }); lit(O, "White crown", 16, 4, [WHITE, ROSE]);
for (let b = 0; b < BARS; b += 2) {
  const [, warm, accent] = sectionOf(b);
  F(I, "Inner on the beat", b, 2, b < 4 ? { path: "together", shape: "rise-fall", low: 0, high: 90, period: BAR * 2 } : b < 12 ? { path: "alternate", block: 1, shape: "pulse", width: 0.4, period: BEAT * 2, low: 25, high: 100 } : { low: 40, high: 100, crests: 2 });
  lit(I, "Inner", b, 2, accent);
  F(FO, "Foam", b, 2, { low: 60, high: 100, crests: 2 }); lit(FO, "Foam", b, 2, warm);
  F(C, "Centre", b, 2, b < 4 ? { path: "together", shape: "rise-fall", low: 0, high: 100, period: BAR * 2 } : { path: "together", shape: "pulse", width: 0.6, period: BAR, low: 55, high: 100 });
  lit(C, "Centre", b, 2, b >= 16 ? WHITE : warm);
}
const items = inventory(fixtures, [], center), markers = SECTIONS.map(([b], i) => ({ id: `mark-${i}`, name: ["Evening", "Warm", "Blue", "Gold", "Finale"][i], time: bar(b) }));
const studio = { ...proj.programmer.studio, groups: SG, recipes, presets: [], legacyClips: [], markers, tempo: [{ time: 0, bpm: r3(60 / BEAT) }] }, { clips, issues } = compileStudio(studio, items);
if (issues.length) { console.log("ISSUES", issues); process.exitCode = 1; }

// ── views and a slow camera track ────────────────────────────────────────────────────────────
const V = (x, h, y) => ({ x, y: h, z: y }), shift = (p) => ({ x: r3(p.x - center.cx), y: p.y, z: r3(p.z - center.cy) });
const VIEWS = [
  ["waterfalls", "Waterfalls", V(4.6, 5.4, -36.2), V(-4.5, 7.8, -53), 56],
  ["stones", "Stones in the river", V(3.8, 4.4, -21.2), V(-1.2, 3.3, -33), 54],
  ["bridge", "Bridge and town", V(-3.6, 7.2, 25), V(3, 4.8, 5), 52],
  ["plaza", "Plaza fountain", V(8.5, 7.2, 41), V(23, 8.2, 27), 56],
  ["weir", "Weir rapids", V(5.4, 5.5, -1.5), V(3.0, 2.7, -15), 56],
  ["overview", "Overview", V(16, 34, 74), V(-1, 3, -22), 50],
];
const views = VIEWS.map(([id, name, p, t, fov]) => ({ id, name, position: shift(p), target: shift(t), fov }));
const shots = [   // [from bar, to bar, pos0, target0, pos1, target1, fov]
  [0, 4, V(18, 36, 76), V(-1, 3, -22), V(10, 30, 68), V(-1, 3, -24), 50],
  [4, 8, V(9.5, 7.4, 44), V(22, 8.5, 28), V(5.5, 7.2, 40), V(22, 8.5, 27), 56],
  [8, 11, V(-4, 7.2, 26), V(3, 4.8, 5), V(-2, 7.0, 22), V(3, 4.6, 4), 52],
  [11, 14, V(5.4, 5.8, 0), V(3.0, 2.7, -15), V(5.2, 5.5, -3), V(3.0, 2.7, -15.5), 56],
  [14, 17, V(5.2, 4.8, -21), V(-1.5, 3.4, -34), V(3.5, 4.8, -24), V(-2, 3.6, -36), 52],
  [17, 20, V(6, 6.4, -34), V(-4.5, 7.6, -53), V(1.5, 6.2, -37), V(-4.5, 8.2, -53), 54],
];
const keys = shots.flatMap(([a, b, p0, t0, p1, t1, fov], i) => [{ id: `k${i}a`, t: bar(a), position: shift(p0), target: shift(t0), fov, ease: "linear", label: `Shot ${i + 1}` }, { id: `k${i}b`, t: r3(bar(b) - 0.02), position: shift(p1), target: shift(t1), fov, ease: "cut" }]);

// ── site: the town model, library trees, people, buildings in the background ───────────────
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex"), idOf = (h) => `custom:${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
const glb = fs.readFileSync(sitePath); validateGlb(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length));
const h = sha(glb), assetId = idOf(h), asset = { id: `model:${assetId}`, role: "site_model", source: "library", name: "Fallowmere-site", type: "model/gltf-binary", path: null, locator: { assetId }, usedBy: "site-town", size: glb.length, sha256: h, relativePath: null };
asset.packaged = packagedMemberName(asset);
const lowest = (g) => { const n = g.readUInt32LE(12), j = JSON.parse(g.subarray(20, 20 + n).toString("utf8")); let y = Infinity; for (const m of j.meshes || []) for (const p of m.primitives) { const a = j.accessors[p.attributes.POSITION]; if (a?.min) y = Math.min(y, a.min[1]); } return Number.isFinite(y) ? y : 0; };
const T = (x, hh, y, turn = 0, scale = 1) => ({ position: { x: r3(x - center.cx), y: r3(hh), z: r3(y - center.cy) }, rotation: { x: 0, y: r3(turn), z: 0 }, scale: r3(scale) });
const studioBlock = () => ({ version: 1, views, streetLamps, pictures: [], look: { exposure: 1.05, air: 0.004 } });
const lampBase = (q, i) => { const g = info.heights[`lamp:${i}`] ?? STREET; return Math.abs(g - STREET) < 0.3 ? STREET + 0.12 : g; };
const streetLamps = LAMPS.map((q, i) => ({ ...shift(V(q.x, lampBase(q, i) + 3.85, q.y)), range: 15, rgb: [8.5, 6.6, 4.4] }));
const models = [
  { id: "site-town", name: "Fallowmere (town, river, cliff)", type: "model", parentId: null, transform: T(0, lowest(glb), 0), visible: true, locked: true,
    props: { assetId, assetName: "Fallowmere-site", waterFlow: { amount: 0.85, speed: 1.4, materials: ["cliff rock wet", "weir stone wet"] }, renderStudio: null, waterFeatures: FEATURES } },
];
const place = (aid, name, x, hh, y, turn, scale = 1) => models.push({ id: `site-${models.length + 1}`, name, type: "model", parentId: null, transform: T(x, hh, y, turn, scale), visible: true, locked: true, props: { assetId: aid, assetName: name } });
let seed = 29; const rnd = (a = 0, b = 1) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return a + ((b - a) * seed) / 4294967296; };
TREES.forEach((t, i) => place(`venue:tree-common-${1 + (i % 3)}`, "Tree", t.x, STREET + 0.5, t.y, rnd(0, 6), rnd(0.8, 1.0)));
WILD_TREES.forEach((t, i) => place(`venue:tree-common-${1 + ((i + 1) % 3)}`, "Tree", t.x, info.heights[`tree:${i}`] - 0.1, t.y, rnd(0, 6), rnd(1.0, 1.5)));
for (const [x, y, k, turn] of [[-36, -12, "large", Math.PI / 2], [-36, 6, "medium", Math.PI / 2], [-35, 24, "large", Math.PI / 2], [-35, 44, "medium", Math.PI / 2], [34, -13, "medium", -Math.PI / 2], [34, 4, "large", -Math.PI / 2], [57, 28, "large", -Math.PI / 2], [36, 56, "medium", Math.PI], [-18, 60, "small", Math.PI], [12, 64, "small", Math.PI]])
  place(`venue:building-${k}`, `Building ${k}`, x, STREET, y, turn);
const PEOPLE = [["venue:woman-standing", "Woman"], ["venue:man-standing", "Man"], ["venue:woman-walking", "Woman walking"], ["venue:person-walking", "Person walking"], ["venue:person-reading", "Person reading"]];
const spots = [[F0.x - 8.5, F0.y + 2, 2], [F0.x + 2, F0.y + 8.6, 2], [F0.x + 7, F0.y - 7.5, 1], [14, 24, 2], [-6.5, 14, 2], [-7, -4, 2], [8.5, -11, 2], [BRIDGE.cx - 1, BRIDGE.y, 2], [-5.5, 32, 2]];
let who = 0; for (const [cx, cy, n] of spots) for (let k = 0; k < n; k++) { const x = cx + rnd(-2.4, 2.4), y = cy + rnd(-2.4, 2.4), [a, nm] = PEOPLE[who++ % PEOPLE.length]; place(a, nm, x, STREET + (Math.abs(y - BRIDGE.y) < 3 && Math.abs(x - BRIDGE.cx) < 6 ? 0.36 : 0.02), y, Math.atan2(F0.x - x, F0.y - y) + rnd(-1.2, 1.2), rnd(0.95, 1.05)); }

// ── LED screen on the plaza building ─────────────────────────────────────────────────────────
const P1 = BUILDINGS.find((b) => b.screen);
const screen = normalizeScreen({ id: "screen-plaza", name: "Plaza screen", shape: "flat", widthM: SCREEN.width, heightM: SCREEN.height, origin: { x: r3(P1.x - 0.38 - center.cx), y: STREET + SCREEN.bottom, z: r3(SCREEN.y - center.cy) },
  facingDeg: 180, mountOffsetM: 0.2, kind: "outdoor_p6", led: "cabinet", pixelPitchMm: 6.67, ledFill: 0.35, cabinetWMm: 960, cabinetHMm: 960, maxNits: 6000, brightnessNits: 420, depthM: 0.14, frameMm: 60,
  content: { source: "pattern", pattern: "bars" }, cues: [{ atS: 8, source: "color", color: "#1d5bff" }, { atS: 16, source: "pattern", pattern: "grid" }, { atS: 24, source: "color", color: "#ff9a2e" }, { atS: 32, source: "pattern", pattern: "bars" }] });

// ── package ──────────────────────────────────────────────────────────────────────────────────
const byTrack = new Map(); for (const c of clips) (byTrack.get(c.trackId) || byTrack.set(c.trackId, []).get(c.trackId)).push(c);
Object.assign(proj, { nodes: [], connections: [], devices: [], savedAt: now });
proj.timelineTracks = items.flatMap((it) => (it.tracks || []).map((t) => ({ id: t.id, fixtureId: it.id, deviceId: it.id, label: `${it.label} · ${String(t.type).replace(/_/g, " ")}`, type: t.type, color: t.color || "#65d9d0", muted: false, solo: false, clips: byTrack.get(t.id) || [] })));
Object.assign(proj.engineering, { name: NAME, id: "aquaflow-fallowmere", projectName: NAME, pool_type: "polygon", params: {}, geometry, basins, fixtures, groups: SG.map((g) => ({ id: g.id, name: g.name, fixtureIds: g.memberFixtureIds })), site_models: models, site_surfaces: [], cad_underlay: null, measurements: [], guide_paths: [], water_features: FEATURES, media_surfaces: [screen], media_library: [], depth_zones: [], manualPipes: [], pipes: [], hydraulics: null, solved_hydraulics: null, bom: null, exported_at: now });
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], patternDefinitions: [], stems: null, musicCache: null, audioFile: null, audioBuffer: null, audioDuration: END, audioFileReference: null, playback: { ready: true, startTime: 0, duration: END, loop: false } };
proj.show = { ...proj.show, id: "aquaflow-fallowmere-show", name: NAME, bpm: r3(60 / BEAT), duration: END, loop: false }; proj.project = { ...proj.project, id: "aquaflow-fallowmere", name: NAME, revision: 1, createdAt: now, modifiedAt: now };
proj.render = { ...proj.render, studioLook: true, cameraMode: "animated", activeCameraView: "overview", cameraViews: views, cameraTrack: { enabled: true, keys }, bakeStart: 0, bakeDuration: END, bakeAudio: false };
proj.automation = { ...(proj.automation || {}), audioData: null };
proj.renderStudio = studioBlock(); models[0].props.renderStudio = studioBlock();
proj.assetManifest = { format: "aquaflow-asset-manifest", version: 1, generatedAt: now, projectPath: out, assets: [asset] };
fs.writeFileSync(out, createZip([{ name: "project.aqua", data: JSON.stringify(proj) }, { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) }, { name: asset.packaged, data: new Uint8Array(glb) }]));
console.log(`${fixtures.length} fixtures (${fixtures.filter((f) => f.engineering.lightKind).length} design lights), ${FEATURES.length} water features, ${models.length} models, ${recipes.length} recipes, ${clips.length} clips, ${END} s, centre ${center.cx.toFixed(2)} ${center.cy.toFixed(2)} -> ${out} ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
