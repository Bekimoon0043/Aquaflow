// "River Park": a demo of everything AquaFlow Render draws besides fountains: a building with a water wall,
// a terrace pool spilling 3 m into a plunge pool, a river with a step weir and rapids, a stepped rill down a slope,
// a sculpture (imported FBX) with water over its bowls, a water wall in the plaza, and a lake with fountains.
// 20 bars at 120 BPM (2 s a bar); every pattern is one or two bars.
//   vite-node --root . scripts/build-riverpark.mjs <template.aquapkg> <site.glb> <sculpture.glb> <out.aquapkg>
import fs from "node:fs"; import crypto from "node:crypto";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { validateGlb } from "/src/components/preview/modelLibrary.js";
import { packagedMemberName } from "/src/project/assetManifest.js";
import { getDefaultEngineering } from "/src/data/fixtureLibrary.js";
import { compileStudio, inventory, newRecipe } from "/src/show/showModel.js";
import { motionPatternRecipes } from "/src/show/patterns/motionPatterns.js";
import { poolCenter } from "/src/engineering/geometryContract.js";
import { GROUND, POOLS, RIVER, RILL, SCULPTURE, WALL, POSTS, FEATURES } from "./riverpark-plan.mjs";
const [tpl, sitePath, sculptPath, out] = process.argv.slice(2), NAME = "River Park — water features demo", now = new Date().toISOString(), r3 = (v) => Math.round(v * 1000) / 1000, DEG = Math.PI / 180;
const BEAT = 0.5, BAR = BEAT * 4, BARS = 20, END = r3(BAR * BARS);
const proj = JSON.parse(zipText(readZip(new Uint8Array(fs.readFileSync(tpl))).get("project.aqua")));
const lake = POOLS.find((p) => p.id === "lake");
const basins = [lake, ...POOLS.filter((p) => p !== lake)].map((p) => ({ id: `basin-${p.id}`, name: p.name, type: "polygon", closed: true, outer: p.outer, holes: [], depthZones: [], waterLevel: p.level }));
const geometry = { type: "polygon", closed: true, points: lake.outer }, center = poolCenter(geometry, {}, "polygon");

// ── fixtures ─────────────────────────────────────────────────────────────────────────────────
const fixtures = [], groups = new Map(), put = (g, id) => (groups.get(g) || groups.set(g, []).get(g)).push(id);
const add = (g, f) => { fixtures.push({ z: 0, rotation: 0, visible: true, ...f, engineering: { ...getDefaultEngineering(f.type), ...f.engineering } }); put(g, f.id); };
const jet = (g, id, type, p, H, e = {}, lightType = "light_uw_rgb_36w") => {
  add(g, { id, type, label: `${g} · ${id}`, x: r3(p.x), y: r3(p.y), z: p.z || 0, rotation: p.rot || 0, zone: g, engineering: { jetHeightM: H, ...e } });
  if (lightType) add(`${g} lights`, { id: `${id}-light`, type: lightType, label: `Light · ${id}`, x: r3(p.x), y: r3(p.y), z: p.z || 0, zone: g, engineering: { pairedNozzleId: id, defaultColor: "#fff1dc" } });
};
const lamp = (g, id, p, type = "light_uw_rgb_18w") => add(g, { id, type, label: `${g} · ${id}`, x: r3(p.x), y: r3(p.y), zone: g, engineering: { defaultColor: "#fff1dc" } });
const spot = (g, id, p, e) => add(g, { id, type: "light_spot_50w", label: `${g} · ${id}`, x: r3(p.x), y: r3(p.y), z: p.z, zone: g, engineering: { wattage: 50, ...e } });
const spread = (n, a, b) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / Math.max(1, n - 1)), around = (cx, cy, r, a) => ({ x: cx + r * Math.cos(a * DEG), y: cy + r * Math.sin(a * DEG) });
const S = SCULPTURE;
// Lake: a ring of jets round the sculpture, the spout on top, lights in the bowls and round it, swinging jets on the south shore.
spread(14, 0, 360 - 360 / 14).forEach((a, i) => jet("Ring", `ring-${String(i + 1).padStart(2, "0")}`, "nozzle_straight_dn25", around(S.x, S.y, 4.6, a), 3.4));
jet("Spout", "spout", "nozzle_straight_dn15", { x: S.x, y: S.y, z: S.spout + 0.02 }, 0.9, {}, null);
spread(3, 60, 300).forEach((a, i) => lamp("Bowl lights", `bowl-mid-${i + 1}`, around(S.x, S.y, 1.1, a)));
spread(5, 36, 324).forEach((a, i) => lamp("Bowl lights", `bowl-low-${i + 1}`, around(S.x, S.y, 1.8, a)));
spread(6, 0, 300).forEach((a, i) => lamp("Sculpture lights", `sculpt-${i + 1}`, around(S.x, S.y, 3.0, a), "light_uw_rgb_36w"));
spread(9, -14, 10).forEach((x, i) => jet("Dancers", `dance-${i + 1}`, "motion_nozzle_2d_pan_tilt_motor", { x, y: 18.6 - 0.012 * x * x, rot: 0 }, 6.5));
[[-19, 9], [-17.5, 13.5], [-21, 13], [-15.5, 9.8], [-19.5, 16.5]].forEach(([x, y], i) => jet("Geysers", `geyser-${i + 1}`, "nozzle_geyser", { x, y }, 2.6, {}, "light_uw_rgb_54w"));
// Plunge pool: jets before the fall, lights under it. Terrace pool: bubblers and lights at the lip.
spread(7, -9, 9).forEach((x, i) => jet("Plunge jets", `plunge-${i + 1}`, "nozzle_straight_dn40", { x, y: -18.2 }, 4.8));
spread(9, -10, 10).forEach((x, i) => lamp("Fall lights", `fall-${i + 1}`, { x, y: -23.1 }, "light_uw_rgb_36w"));
spread(6, -10, 10).forEach((x, i) => jet("Terrace bubblers", `bubbler-${i + 1}`, "nozzle_foam_dn40", { x, y: -29 }, 0.7, {}, "light_uw_rgb_18w"));
spread(8, -10.5, 10.5).forEach((x, i) => lamp("Lip lights", `lip-${i + 1}`, { x, y: -24.7 }));
spread(5, -6, 6).forEach((x, i) => lamp("Facade wall lights", `panel-${i + 1}`, { x, y: -33.95 }, "light_uw_rgb_36w"));
// River and rill: lights on the bed, at every step and in the rapids.
const along = (path, every) => { const pts = []; let acc = every / 2; for (let i = 0; i < path.length - 1; i++) { const a = path[i], b = path[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y); for (; acc < L; acc += every) pts.push({ x: a.x + ((b.x - a.x) * acc) / L, y: a.y + ((b.y - a.y) * acc) / L }); acc -= L; } return pts; };
along(RIVER.path.slice(1), 5.5).forEach((p, i) => lamp("River lights", `river-${i + 1}`, p));
RILL.path.filter((p) => p.drop).forEach((p, i) => { const n = RILL.path[RILL.path.indexOf(p) + 1], d = Math.hypot(n.x - p.x, n.y - p.y); lamp("Rill lights", `rill-${i + 1}`, { x: p.x + ((n.x - p.x) * 0.5) / d, y: p.y + ((n.y - p.y) * 0.5) / d }); });
spread(10, WALL.y0 + 0.8, WALL.y1 - 0.8).forEach((y, i) => lamp("Wall lights", `wall-${i + 1}`, { x: WALL.x + WALL.thick / 2 + 0.35, y }, "light_uw_rgb_36w"));
// Light on the building: a warm wash from the terrace.
spread(7, -20, 20).filter((x) => Math.abs(x) > 8).forEach((x, i) => spot("Facade wash", `wash-${i + 1}`, { x, y: -32.6, z: GROUND.terrace + 0.1 }, { beamAngleDeg: 38, aimTiltDeg: 14, aimAzimuthDeg: -90, throwM: 22 }));
fixtures.forEach((f) => { f.x = r3(f.x); f.y = r3(f.y); });

// ── patterns ─────────────────────────────────────────────────────────────────────────────────
const slug = (s) => `group-${s.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, SG = [...groups].map(([name, ids]) => ({ id: slug(name), name, memberFixtureIds: ids, orderMode: "engineering", color: "#65d9d0" }));
const recipes = [], bar = (b) => r3(b * BAR);
const R = (g, name, at, bars, effect, x = {}) => recipes.push({ ...newRecipe(slug(g), bar(at)), name, effect, duration: r3(bars * BAR), cycles: 1, spread: 1, intensity: 100, order: "engineering", color: "#ffffff", attribute: "level", ...x });
const F = (g, name, at, bars, field, x) => R(g, name, at, bars, "field", { field: { kind: "custom", shape: "sine", path: "around", motion: "repeat", period: BAR, crests: 1, low: 0, high: 100, lowFar: field.low ?? 0, highFar: field.high ?? 100, ease: 0.25, ...field }, ...x });
const colours = (c) => (Array.isArray(c) ? { colorMode: "run", colors: c, rainbowPeriod: 1e6 } : {});
const lit = (g, name, at, bars, c, f = {}) => F(`${g} lights`, `${name} · lights`, at, bars, { low: 80, high: 100, ease: 0.12, ...colours(c), ...f }, { color: Array.isArray(c) ? c[0] : c });
const solo = (g, name, at, bars, c, f = {}) => F(g, name, at, bars, { low: 85, high: 100, ease: 0.12, ...colours(c), ...f }, { color: Array.isArray(c) ? c[0] : c });
const dance = (g, name, at, bars, motion, f, c) => { recipes.push(...motionPatternRecipes({ start: bar(at), duration: r3(bars * BAR), name, groupId: slug(g), field: { shape: "sine", path: "around", period: BAR, crests: 1, low: 88, high: 100, lowFar: 88, highFar: 100, ease: 0.2, ...f }, motion: { limitSpeed: true, ...motion } }).recipes); lit(g, name, at, bars, c); };
const swing = (deg, sides = "same") => ({ axes: 1, amplitudeDeg: deg, sides }), circle = (deg) => ({ axes: 2, path: "circle", panAmplitudeDeg: deg, tiltAmplitudeDeg: deg * 0.7, centreTiltDeg: 0 });
const WARM = "#ffe2b8", WHITE = "#fff4e6", ICE = "#cfeaff", BLUE = "#2a8cff", AMBER = "#ffae3d", GOLD = "#ffc94a", TEAL = "#2fe0d0";
// The place is lit all evening: every 2 bars the same steady looks again (no pattern longer than 4 s).
const SECTIONS = [[0, WARM, ICE], [4, WARM, WARM], [8, ICE, BLUE], [12, GOLD, AMBER], [16, WHITE, WHITE]];
const sectionOf = (b) => SECTIONS.filter(([s]) => s <= b).at(-1);
for (let b = 0; b < BARS; b += 2) {
  const [, warm, accent] = sectionOf(b);
  for (const g of ["Fall lights", "Lip lights", "Facade wall lights", "Rill lights", "Wall lights"]) solo(g, g, b, 2, warm, { low: 92, high: 100 });
  solo("River lights", "River lights", b, 2, b >= 8 && b < 12 ? [ICE, TEAL] : warm, { low: 70, high: 100, crests: 2 });
  solo("Bowl lights", "Bowl lights", b, 2, b >= 12 && b < 16 ? [GOLD, AMBER] : warm, { low: 32, high: 40 });
  solo("Sculpture lights", "Sculpture lights", b, 2, accent, { low: 38, high: 48 });
  solo("Facade wash", "Facade wash", b, 2, WARM, { low: 70, high: 75 });
  F("Spout", "Spout", b, 2, { path: "together", low: 92, high: 100 });
  F("Terrace bubblers", "Bubblers", b, 2, { low: 75, high: 100, crests: 2 }); lit("Terrace bubblers", "Bubblers", b, 2, warm);
  F("Plunge jets", "Plunge jets", b, 2, b < 4 ? { shape: "rise-fall", low: 0, high: 80, period: BAR * 2 } : b >= 12 && b < 16 ? { shape: "triangle", path: "from-point", origin: "centre", crests: 0.5, low: 30, high: 100 } : { low: 70, high: 95, crests: 1.5 });
  lit("Plunge jets", "Plunge jets", b, 2, b >= 8 && b < 12 ? [ICE, BLUE] : accent);
}
// Lake show on the bar.
F("Ring", "Ring wakes", 0, 2, { shape: "rise-fall", path: "around", low: 0, high: 85, crests: 1 }); lit("Ring", "Ring wakes", 0, 2, ICE);
F("Ring", "Ring runs round", 2, 2, { path: "around", low: 30, high: 95, crests: 2 }); lit("Ring", "Ring runs round", 2, 2, [ICE, WARM]);
F("Ring", "Ring breathes", 4, 2, { path: "together", shape: "rise-fall", low: 40, high: 100, period: BAR }); lit("Ring", "Ring breathes", 4, 2, WARM);
F("Ring", "Ring every other", 6, 2, { path: "alternate", block: 1, shape: "pulse", width: 0.5, low: 20, high: 100, period: BEAT * 2 }); lit("Ring", "Ring every other", 6, 2, [WARM, AMBER]);
F("Ring", "Blue spiral", 8, 2, { path: "around", low: 10, high: 100, crests: 3 }); lit("Ring", "Blue spiral", 8, 2, [ICE, BLUE]);
F("Ring", "Blue crown", 10, 2, { path: "together", low: 85, high: 100 }); lit("Ring", "Blue crown", 10, 2, BLUE);
F("Ring", "Gold steps", 12, 2, { path: "around", shape: "rise-fall", low: 20, high: 100, crests: 1.5 }); lit("Ring", "Gold steps", 12, 2, [GOLD, AMBER]);
F("Ring", "Gold crown", 14, 2, { path: "together", low: 90, high: 100 }); lit("Ring", "Gold crown", 14, 2, GOLD);
F("Ring", "White crown", 16, 2, { path: "together", low: 92, high: 100 }); F("Ring", "White crown falls", 18, 2, { path: "together", shape: "rise-fall", low: 0, high: 100, period: BAR * 2 }); lit("Ring", "White crown", 16, 4, WHITE);
dance("Dancers", "Slow wave", 2, 2, swing(18), { crests: 1 }, WARM); dance("Dancers", "Fan open", 4, 1, swing(26, "fan"), { path: "together" }, WARM); dance("Dancers", "Mirror", 5, 1, swing(22, "mirror"), { path: "together" }, AMBER);
dance("Dancers", "Cross", 6, 2, swing(28), { path: "alternate", block: 1 }, [WARM, AMBER]); dance("Dancers", "Blue loops", 8, 2, circle(20), { crests: 2 }, [ICE, BLUE]); dance("Dancers", "Blue braid", 10, 2, swing(30), { crests: 4 }, BLUE);
dance("Dancers", "Gold sweep", 12, 2, swing(34, "fan"), { path: "together" }, GOLD); dance("Dancers", "Gold chain", 14, 2, swing(30), { crests: 3 }, [GOLD, AMBER]); dance("Dancers", "Finale", 16, 2, swing(36, "mirror"), { path: "together" }, WHITE); dance("Dancers", "Last bow", 18, 2, swing(20), { crests: 1.5, low: 0, high: 100, shape: "rise-fall" }, WHITE);
for (let b = 0; b < BARS; b += 2) { F("Geysers", "Geysers on the beat", b, 2, { path: "alternate", block: 1, shape: "pulse", width: 0.35, period: BEAT * 2, low: b < 4 ? 0 : 35, high: 100 }); lit("Geysers", "Geysers", b, 2, sectionOf(b)[2] === ICE ? WARM : sectionOf(b)[2]); }

const items = inventory(fixtures, [], center), markers = SECTIONS.map(([b], i) => ({ id: `mark-${i}`, name: ["Evening", "Warm", "Blue", "Gold", "Finale"][i], time: bar(b) }));
const studio = { ...proj.programmer.studio, groups: SG, recipes, presets: [], legacyClips: [], markers, tempo: [{ time: 0, bpm: r3(60 / BEAT) }] }, { clips, issues } = compileStudio(studio, items);
if (issues.length) { console.log("ISSUES", issues); process.exitCode = 1; }

// ── camera: one shot per water feature ───────────────────────────────────────────────────────
const V = (x, h, y) => ({ x, y: h, z: y }), shots = [
  [0, 3, V(52, 27, 44), V(0, 2, -9), V(40, 22, 48), V(-1, 2, -10), 42],            // the whole park
  [3, 5, V(32.4, 1.25, 10.5), V(28.8, 1.0, -8.5), V(31.2, 1.15, 7.0), V(28.8, 1.1, -9.5), 52],   // rapids, up the river to the step
  [5, 7, V(4, 2.4, -9.5), V(0, 3.0, -24), V(-3.5, 2.2, -10.5), V(0, 3.1, -24), 50],          // the terrace fall
  [7, 9, V(1.5, 1.6, 14.5), V(-6, 2.2, 7), V(-2.5, 1.5, 16.5), V(-6, 2.2, 7), 44],            // the sculpture
  [9, 11, V(-31.5, 1.7, -1), V(-38.6, 1.7, 6), V(-31.5, 1.7, 10), V(-38.6, 1.7, 6), 46],      // plaza water wall
  [11, 13, V(-13.5, 2.4, -3), V(-20.6, 2.6, -17), V(-15, 2.6, -2), V(-20.6, 2.4, -16), 46],   // rill down the slope
  [13, 15, V(8, 6.0, -25.5), V(0, 8.5, -34.5), V(-6, 6.0, -25.8), V(0, 8.5, -34.5), 48],      // facade water wall
  [15, 20, V(-14, 13, 40), V(0, 1.5, -12), V(12, 16, 42), V(0, 1.5, -12), 44],                // the finale, wide
];
const shift = (p) => ({ x: r3(p.x - center.cx), y: p.y, z: r3(p.z - center.cy) });
const keys = shots.flatMap(([a, b, p0, t0, p1, t1, fov], i) => [{ id: `k${i}a`, t: bar(a), position: shift(p0), target: shift(t0), fov, ease: "linear", label: `Shot ${i + 1}` }, { id: `k${i}b`, t: r3(bar(b) - 0.02), position: shift(p1), target: shift(t1), fov, ease: "cut" }]);

// ── site: the park model, the sculpture, library trees, buildings and visitors ─────────────────
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex"), idOf = (h) => `custom:${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
const glbAsset = (file, name, usedBy) => { const glb = fs.readFileSync(file); validateGlb(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length)); const h = sha(glb), assetId = idOf(h); const a = { id: `model:${assetId}`, role: "site_model", source: "library", name, type: "model/gltf-binary", path: null, locator: { assetId }, usedBy, size: glb.length, sha256: h, relativePath: null }; a.packaged = packagedMemberName(a); return { a, glb, assetId }; };
// The Studio stands a model with its lowest point at the placement height: place each at its own lowest point.
const lowest = (glb) => { const n = glb.readUInt32LE(12), j = JSON.parse(glb.subarray(20, 20 + n).toString("utf8")); let y = Infinity; for (const m of j.meshes || []) for (const p of m.primitives) { const a = j.accessors[p.attributes.POSITION]; if (a?.min) y = Math.min(y, a.min[1]); } return Number.isFinite(y) ? y : 0; };
const site = glbAsset(sitePath, "River-park-site", "site-park"), sculpt = glbAsset(sculptPath, "Tiered-bowls", "site-sculpture");
const T = (x, h, y, turn = 0, scale = 1) => ({ position: { x: r3(x - center.cx), y: r3(h), z: r3(y - center.cy) }, rotation: { x: 0, y: r3(turn), z: 0 }, scale: r3(scale) });
const models = [
  { id: "site-park", name: "River park", type: "model", parentId: null, transform: T(0, lowest(site.glb), 0), visible: true, locked: true, props: { assetId: site.assetId, assetName: "River-park-site", waterFlow: { amount: 0.9, speed: 1.3, materials: ["stone wet"] } } },
  { id: "site-sculpture", name: "Tiered bowls (FBX)", type: "model", parentId: null, transform: T(S.x, -0.8, S.y), visible: true, locked: true, props: { assetId: sculpt.assetId, assetName: "Tiered-bowls", waterFlow: { amount: 1, speed: 0.9 } } },
];
let seed = 23; const rnd = (a = 0, b = 1) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return a + ((b - a) * seed) / 4294967296; };
const ss = (t) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
const groundAt = (x, y) => { if (y < GROUND.terraceEdge) return GROUND.terrace; if (Math.abs(x) <= GROUND.plungeHalf) return y <= -14 ? GROUND.plunge : GROUND.plunge + (GROUND.plaza - GROUND.plunge) * ss((y + 14) / 4); return GROUND.terrace + (GROUND.plaza - GROUND.terrace) * ss((y - GROUND.terraceEdge) / (GROUND.slopeEnd - GROUND.terraceEdge)); };
const inPoly = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
const nearLine = (path, x, y, pad) => path.some((p, i) => { const q = path[i + 1]; if (!q) return false; const dx = q.x - p.x, dy = q.y - p.y, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy))); return Math.hypot(p.x + dx * t - x, p.y + dy * t - y) < p.width / 2 + pad; });
const free = (x, y, pad = 1.2) => !POOLS.some((p) => inPoly(p.outer, x, y) || p.outer.some((q) => Math.hypot(q.x - x, q.y - y) < pad)) && !nearLine(RIVER.path, x, y, 1 + pad) && !nearLine(RILL.path, x, y, 0.8 + pad)
  && !(x > -23 && x < 23 && y > -51 && y < -33.5) && !(Math.abs(x) < 16.8 && y > -24.5 && y < -14) && !(x > -40 && x < -36.8 && y > -4 && y < 14) && models.every((m) => Math.hypot(m.transform.position.x + center.cx - x, m.transform.position.z + center.cy - y) > pad);
const place = (assetId, name, x, y, turn, scale = 1) => models.push({ id: `site-${models.length + 1}`, name, type: "model", parentId: null, transform: T(x, groundAt(x, y), y, turn, scale), visible: true, locked: true, props: { assetId, assetName: name } });
for (const [x, y, k, turn] of [[-50, -40, "large", 0.3], [52, -38, "large", -0.4], [56, 14, "medium", -1.4], [-56, 18, "medium", 1.3], [42, 34, "small", -2.4], [-38, 36, "small", 2.6]]) place(`venue:building-${k}`, `Building ${k}`, x, y, turn);
for (let n = 0, tries = 0; n < 46 && tries < 5000; tries++) { const x = rnd(-60, 60), y = rnd(-58, 38), d = Math.hypot(x + 4, (y - 8) * 1.7); if (d < 33 && y > -9) continue; if (free(x, y, 2.6)) { place(`venue:tree-common-${1 + (n % 3)}`, "Tree", x, y, rnd(0, 6), rnd(0.85, 1.4)); n++; } }
const PEOPLE = [["venue:woman-standing", "Woman"], ["venue:man-standing", "Man"], ["venue:woman-walking", "Woman walking"], ["venue:man-waving", "Man waving"]];
const spots = [[2, 23.5, 10], [-12, 22.5, 9], [10, 21, 8], [-26, 4, 5], [-30, 8, 4], [20, 3, 4], [34, -8, 3], [-6, -30.2, 4], [8, -31, 3], [-3, -13, 4], [-32, 2, 3]];
for (const [cx, cy, n] of spots) for (let k = 0, tries = 0; k < n && tries < 200; tries++) { const x = cx + rnd(-2.2, 2.2), y = cy + rnd(-1.4, 1.4); if (!free(x, y, 0.7)) continue; const [a, nm] = PEOPLE[Math.floor(rnd(0, 4))]; place(a, nm, x, y, Math.atan2(S.x - x, S.y - y) + Math.PI + rnd(-0.6, 0.6), rnd(0.95, 1.05)); k++; }

// ── package ──────────────────────────────────────────────────────────────────────────────────
const byTrack = new Map(); for (const c of clips) (byTrack.get(c.trackId) || byTrack.set(c.trackId, []).get(c.trackId)).push(c);
Object.assign(proj, { nodes: [], connections: [], devices: [], savedAt: now });
proj.timelineTracks = items.flatMap((it) => (it.tracks || []).map((t) => ({ id: t.id, fixtureId: it.id, deviceId: it.id, label: `${it.label} · ${String(t.type).replace(/_/g, " ")}`, type: t.type, color: t.color || "#65d9d0", muted: false, solo: false, clips: byTrack.get(t.id) || [] })));
Object.assign(proj.engineering, { name: NAME, id: "aquaflow-river-park", projectName: NAME, pool_type: "polygon", params: {}, geometry, basins, fixtures, groups: SG.map((g) => ({ id: g.id, name: g.name, fixtureIds: g.memberFixtureIds })), site_models: models, site_surfaces: [], cad_underlay: null, measurements: [], guide_paths: [], water_features: FEATURES, depth_zones: [], manualPipes: [], pipes: [], hydraulics: null, solved_hydraulics: null, bom: null, exported_at: now });
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], patternDefinitions: [], stems: null, musicCache: null, audioFile: null, audioBuffer: null, audioDuration: END, audioFileReference: null, playback: { ready: true, startTime: 0, duration: END, loop: false } };
proj.show = { ...proj.show, id: "aquaflow-river-park-show", name: NAME, bpm: r3(60 / BEAT), duration: END, loop: false }; proj.project = { ...proj.project, id: "aquaflow-river-park", name: NAME, revision: 1, createdAt: now, modifiedAt: now };
const view = (id, name, p, t, fov) => ({ id, name, position: shift(p), target: shift(t), fov });
const views = [view("park", "The whole park", V(52, 27, 44), V(0, 2, -9), 42), view("rapids", "Rapids", V(32.4, 1.25, 10.5), V(28.8, 1.0, -8.5), 52), view("fall", "Terrace fall", V(4, 2.4, -9.5), V(0, 3.0, -24), 50),
  view("sculpture", "Sculpture", V(1.5, 1.6, 14.5), V(-6, 2.2, 7), 44), view("wall", "Plaza water wall", V(-31.5, 1.7, 3), V(-38.6, 1.7, 6), 46), view("rill", "Rill", V(-13.5, 2.4, -3), V(-20.6, 2.6, -17), 46), view("facade", "Facade water wall", V(8, 6, -25.5), V(0, 8.5, -34.5), 48)];
proj.render = { ...proj.render, studioLook: true, cameraMode: "animated", activeCameraView: "park", cameraViews: views, cameraTrack: { enabled: true, keys }, bakeStart: 0, bakeDuration: END, bakeAudio: false };
proj.automation = { ...(proj.automation || {}), audioData: null };
const streetLamps = POSTS.map((q) => ({ ...shift(V(q.x, groundAt(q.x, q.y) + 4.7, q.y)), range: 16, rgb: [9, 7.9, 6.1] }));
proj.renderStudio = { version: 1, views, streetLamps, pictures: [] };
proj.assetManifest = { format: "aquaflow-asset-manifest", version: 1, generatedAt: now, projectPath: out, assets: [site.a, sculpt.a] };
fs.writeFileSync(out, createZip([{ name: "project.aqua", data: JSON.stringify(proj) }, { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) }, { name: site.a.packaged, data: new Uint8Array(site.glb) }, { name: sculpt.a.packaged, data: new Uint8Array(sculpt.glb) }]));
console.log(`${fixtures.length} fixtures, ${FEATURES.length} water features, ${models.length} models, ${recipes.length} recipes, ${clips.length} clips, ${END} s, centre ${center.cx.toFixed(2)} ${center.cy.toFixed(2)} -> ${out} ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
