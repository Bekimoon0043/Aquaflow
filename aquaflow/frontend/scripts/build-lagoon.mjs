// "Lagoon": the fountain of the client's film B as an AquaFlow project, with 24 patterns on the
// beat of the film's own song. One bar (4 beats, 2.69 s) per pattern: none is longer than 4 s.
//   vite-node --root . scripts/build-lagoon.mjs <template.aquapkg> <lagoon.glb> <song.m4a> <picture.png> <out.aquapkg>
import fs from "node:fs"; import crypto from "node:crypto";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { validateGlb } from "/src/components/preview/modelLibrary.js";
import { packagedMemberName } from "/src/project/assetManifest.js";
import { getDefaultEngineering } from "/src/data/fixtureLibrary.js";
import { compileStudio, inventory, newRecipe } from "/src/show/showModel.js";
import { motionPatternRecipes } from "/src/show/patterns/motionPatterns.js";
import { poolCenter } from "/src/engineering/geometryContract.js";
import { POOLS, ROUND, along } from "./lagoon-plan.mjs";
const [tpl, glbPath, songPath, picPath, out] = process.argv.slice(2), NAME = "Lagoon — film study", now = new Date().toISOString(), r3 = (v) => Math.round(v * 1000) / 1000, DEG = Math.PI / 180;
const BEAT = 0.671471417699996, BAR = BEAT * 4, BARS = 24, END = r3(BAR * BARS);
const proj = JSON.parse(zipText(readZip(new Uint8Array(fs.readFileSync(tpl))).get("project.aqua")));
const basins = Object.entries(POOLS).map(([k, pts]) => ({ id: `basin-${k}`, name: { main: "Main pool", left: "Left leaf pool", right: "Right leaf pool" }[k], type: "polygon", closed: true, outer: pts, holes: [], depthZones: [] }));
const geometry = { type: "polygon", closed: true, points: POOLS.main }, center = poolCenter(geometry, {}, "polygon");

// ── fixtures ─────────────────────────────────────────────────────────────────────────────────
const fixtures = [], groups = new Map(), put = (g, id) => (groups.get(g) || groups.set(g, []).get(g)).push(id);
const add = (g, f) => { fixtures.push({ z: 0, rotation: 0, visible: true, ...f, engineering: { ...getDefaultEngineering(f.type), ...f.engineering } }); put(g, f.id); };
const jet = (g, id, type, p, H, e = {}, lightType = "light_uw_rgb_36w") => {
  add(g, { id, type, label: `${g} · ${id}`, x: r3(p.x), y: r3(p.y), rotation: p.rot || 0, zone: g, engineering: { jetHeightM: H, ...e } });
  add(`${g} lights`, { id: `${id}-light`, type: lightType, label: `Light · ${id}`, x: r3(p.x), y: r3(p.y), zone: g, engineering: { pairedNozzleId: id, defaultColor: "#9fd8ff" } });
};
const onArc = (r, a) => ({ x: r * Math.cos(a * DEG), y: r * Math.sin(a * DEG) }), spread = (n, a, b) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
spread(18, -148, -32).forEach((a, i) => jet("Dancers", `dance-${String(i + 1).padStart(2, "0")}`, "motion_nozzle_2d_pan_tilt_motor", { ...onArc(14.6, a), rot: r3(a + 90) }, 8.2));
spread(13, -134, -46).forEach((a, i) => jet("Organ", `organ-${String(i + 1).padStart(2, "0")}`, "nozzle_straight_dn25", onArc(16.8, a), 11.5));
[-122, -101, -79, -58].forEach((a, i) => jet("Towers", `tower-${i + 1}`, "nozzle_straight_dn40", onArc(18.2, a), 17));
[-165, -127.5, -90, -52.5, -15].forEach((a, i) => jet("Bowls", `bowl-${i + 1}`, "nozzle_ring_jet_dn20", onArc(8.6, a), 2.3, { outletCount: 30, aimTiltDeg: 36 }, "light_uw_rgb_54w"));
[[-3.2, 1.8], [3.2, 1.8]].forEach(([x, y], i) => jet("Robots", `robot-${i + 1}`, "motion_nozzle_3d_robotic_module", { x, y, rot: 0 }, 5.5, { outletCount: 3 }));
along(POOLS.main, 1.75, 0.75).forEach((p, i) => jet("Edge", `edge-${String(i + 1).padStart(2, "0")}`, "nozzle_foam_dn40", p, 0.85, {}, "light_uw_rgb_18w"));
along(POOLS.left, 1.5, 0.65).forEach((p, i) => jet("Leaves", `leaf-a${String(i + 1).padStart(2, "0")}`, "nozzle_foam_dn40", p, 0.75, {}, "light_uw_rgb_18w"));
along(POOLS.right, 1.4, 0.6).forEach((p, i) => jet("Leaves", `leaf-b${String(i + 1).padStart(2, "0")}`, "nozzle_foam_dn40", p, 0.75, {}, "light_uw_rgb_18w"));
spread(5, -118, -62).forEach((a, i) => { add("Flames", { id: `flame-${i + 1}`, type: "effect_flame_single", label: `Flame ${i + 1}`, ...onArc(11.4, a), zone: "Flames", engineering: { flameHeightM: 2.4 } }); });
add("Water screen", { id: "screen", type: "nozzle_water_screen", label: "Water screen", x: 0, y: -9.5, zone: "Water screen", engineering: { jetHeightM: 12, screenWidthM: 24 } });
// A tree drawn with floor lights in the left leaf pool.
const dots = [], line = (a, b, n) => { for (let i = 0; i < n; i++) dots.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); };
for (let i = 0; i < 34; i++) { const a = (i / 34) * 360 * DEG, r = 1 + 0.13 * Math.cos(a * 7); dots.push([3.1 * r * Math.cos(a), -1.1 + 1.75 * r * Math.sin(a)]); }
line([-0.25, 2.9], [-0.25, 0.6], 7); line([0.25, 2.9], [0.25, 0.6], 7); line([-0.25, 2.9], [-1.1, 3.2], 3); line([0.25, 2.9], [1.1, 3.2], 3); line([-0.2, 0.4], [-1.7, -1.0], 6); line([0.2, 0.4], [1.7, -1.0], 6); line([0, 0.4], [0, -1.8], 6);
dots.forEach(([x, y], i) => add("Drawing", { id: `dot-${String(i + 1).padStart(2, "0")}`, type: "light_uw_rgb_18w", label: `Drawing ${i + 1}`, x: r3(-5.4 + x * 0.95), y: r3(14.6 + y * 0.95), zone: "Drawing", engineering: { defaultColor: "#ffffff" } }));
spread(15, -149.8, -30.2).forEach((a, i) => add("Colonnade", { id: `wash-${String(i + 1).padStart(2, "0")}`, type: "light_spot_50w", label: `Colonnade wash ${i + 1}`, ...onArc(22.6, a), z: 0.1, zone: "Colonnade", engineering: { beamAngleDeg: 64, aimTiltDeg: 17, aimAzimuthDeg: r3(a), wattage: 50 } }));
fixtures.forEach((f) => { f.x = r3(f.x); f.y = r3(f.y); });

// ── patterns ─────────────────────────────────────────────────────────────────────────────────
const slug = (s) => `group-${s.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, SG = [...groups].map(([name, ids]) => ({ id: slug(name), name, memberFixtureIds: ids, orderMode: "engineering", color: "#65d9d0" }));
const recipes = [], bar = (b) => r3(b * BAR);
const R = (g, name, at, bars, effect, x = {}) => recipes.push({ ...newRecipe(slug(g), bar(at)), name, effect, duration: r3(bars * BAR), cycles: 1, spread: 1, intensity: 100, order: "engineering", color: "#ffffff", attribute: "level", ...x });
const F = (g, name, at, bars, field, x) => R(g, name, at, bars, "field", { field: { kind: "custom", shape: "sine", path: "around", motion: "repeat", period: BAR, crests: 1, low: 0, high: 100, lowFar: field.low ?? 0, highFar: field.high ?? 100, ease: 0.25, ...field }, ...x });
/** Lights of a group for `bars` bars: one colour, or colours that run along it. */
const lit = (g, name, at, bars, c, f = {}) => F(`${g} lights`, `${name} · lights`, at, bars, { low: 75, high: 100, ease: 0.12, ...(Array.isArray(c) ? { colorMode: "run", colors: c, rainbowPeriod: 1e6 } : c === "rainbow" ? { colorMode: "rainbow", rainbowPeriod: 9 } : {}), ...f }, { color: Array.isArray(c) ? c[0] : c === "rainbow" ? "#ff0040" : c });
const solo = (g, name, at, bars, c, f = {}) => F(g, name, at, bars, { low: 80, high: 100, ease: 0.12, ...(Array.isArray(c) ? { colorMode: "run", colors: c, rainbowPeriod: 1e6 } : c === "rainbow" ? { colorMode: "rainbow", rainbowPeriod: 9 } : {}), ...f }, { color: Array.isArray(c) ? c[0] : c === "rainbow" ? "#ff0040" : c });
const dance = (g, name, at, bars, motion, f, c) => { recipes.push(...motionPatternRecipes({ start: bar(at), duration: r3(bars * BAR), name, groupId: slug(g), field: { shape: "sine", path: "around", period: BAR, crests: 1, low: 88, high: 100, lowFar: 88, highFar: 100, ease: 0.2, ...f }, motion: { limitSpeed: true, ...motion } }).recipes); lit(g, name, at, bars, c); };
// Flames take plain bursts (the running "field" patterns have no fire channel): every `step` beats.
const fire = (at, bars, step) => { for (let b = 0; b < bars * 4; b += step) R("Flames", `Fire burst ${at + 1}.${b + 1}`, at + b / 4, (step > 1 ? 1 : 0.6) / 4, "static"); };
const swing = (deg, sides = "same") => ({ axes: 1, amplitudeDeg: deg, sides }), circle = (deg) => ({ axes: 2, path: "circle", panAmplitudeDeg: deg, tiltAmplitudeDeg: deg * 0.7, centreTiltDeg: 0 });
const BLUE = "#1e8bff", ICE = "#bfe6ff", CYAN = "#00d9ff", GREEN = "#18ff4a", GOLD = "#ffc400", AMBER = "#ff8a00", RED = "#ff1408", PURPLE = "#a12bff", PINK = "#ff39c8", WHITE = "#fff4e0";
const edge = (at, bars, c, f = {}) => { F("Edge", "Edge row", at, bars, { low: 70, high: 100, ...f }); lit("Edge", "Edge row", at, bars, c); F("Leaves", "Leaf rows", at, bars, { low: 70, high: 100, ...f }); lit("Leaves", "Leaf rows", at, bars, c); };
const bowls = (at, bars, c, f = {}) => { F("Bowls", "Bowls", at, bars, { low: 55, high: 100, period: BEAT * 2, ...f }); lit("Bowls", "Bowls", at, bars, c); };

// A (0-3) blue water wakes up
edge(0, 2, BLUE); solo("Colonnade", "Colonnade", 0, 2, ICE, { low: 25, high: 35 }); solo("Drawing", "Tree of light", 0, 4, WHITE, { low: 45, high: 60 });
F("Dancers", "Low tide", 0, 1, { shape: "bump", path: "from-point", origin: "centre", width: 0.2, low: 0, high: 62 }); lit("Dancers", "Low tide", 0, 1, BLUE);
dance("Dancers", "Blue crossing loops", 1, 1, swing(24), { crests: 2 }, BLUE);
dance("Dancers", "Blue braid", 2, 1, swing(30), { crests: 4.5 }, [BLUE, CYAN]); edge(2, 2, [CYAN, BLUE]); solo("Colonnade", "Colonnade", 2, 2, CYAN, { low: 35, high: 50 }); bowls(2, 2, ICE);
dance("Dancers", "Blue fan", 3, 1, swing(34, "fan"), { path: "together" }, CYAN);
// B (4-7) green, towers
edge(4, 4, [GREEN, WHITE]); bowls(4, 2, GREEN); solo("Colonnade", "Colonnade", 4, 4, GREEN, { low: 40, high: 60 }); solo("Drawing", "Tree of light", 4, 4, GREEN, { low: 60, high: 90 });
F("Towers", "Towers one by one", 4, 1, { shape: "pulse", width: 0.5, low: 0, high: 88 }); lit("Towers", "Towers one by one", 4, 1, GREEN); dance("Dancers", "Green mirror", 4, 1, swing(26, "mirror"), { path: "together", period: BEAT * 4 }, WHITE);
dance("Dancers", "Green chain", 5, 1, swing(32), { crests: 3 }, [GREEN, WHITE]); F("Towers", "Towers stand", 5, 2, { low: 78, high: 92, path: "alternate", block: 1 }); lit("Towers", "Towers stand", 5, 2, GREEN);
F("Organ", "Green stairs", 6, 1, { shape: "rise-fall", low: 0, high: 90, period: BAR }); lit("Organ", "Green stairs", 6, 1, [WHITE, GREEN]);
dance("Robots", "Robots turn", 7, 1, { axes: 3, path: "circle", panAmplitudeDeg: 26, tiltAmplitudeDeg: 26, centreTiltDeg: 0, rollRpm: 50 }, { path: "together" }, WHITE); bowls(7, 1, WHITE, { path: "alternate", block: 1 });
// C (8-11) gold, the picture on the water screen
edge(8, 4, GOLD, { low: 85 }); solo("Colonnade", "Colonnade", 8, 4, GOLD, { low: 55, high: 75 }); solo("Drawing", "Tree of light", 8, 4, GOLD, { low: 70, high: 100 });
F("Water screen", "Picture on the water", 8, 3, { path: "together", low: 96, high: 100, ease: 0.6 }); bowls(8, 3, GOLD, { path: "together", low: 70 });
F("Organ", "Gold organ", 11, 1, { shape: "triangle", path: "from-point", origin: "centre", inward: true, crests: 0.5, low: 10, high: 96 }); lit("Organ", "Gold organ", 11, 1, [AMBER, GOLD]); F("Towers", "Gold towers", 11, 1, { path: "together", low: 90, high: 100 }); lit("Towers", "Gold towers", 11, 1, GOLD);
// D (12-15) purple loops, the film's best picture
edge(12, 4, [PINK, PURPLE, CYAN]); solo("Colonnade", "Colonnade", 12, 4, PURPLE, { low: 35, high: 50 }); solo("Drawing", "Tree of light", 12, 4, PINK, { low: 60, high: 90 });
dance("Dancers", "Purple loops", 12, 1, swing(34), { crests: 2.5 }, [PINK, PURPLE]);
dance("Dancers", "Purple weave", 13, 1, swing(38), { crests: 6 }, [PURPLE, PINK, CYAN]); bowls(13, 2, [PINK, CYAN], { path: "alternate", block: 1 });
dance("Dancers", "Purple spiral", 14, 1, circle(28), { crests: 2 }, PURPLE);
dance("Dancers", "Cut and fall", 15, 1, swing(22, "fan"), { path: "around", shape: "pulse", crests: 1, low: 0, high: 100 }, [PINK, CYAN]);
// E (16-19) red and fire
edge(16, 4, [RED, AMBER]); solo("Colonnade", "Colonnade", 16, 4, RED, { low: 45, high: 65 }); solo("Drawing", "Tree of light", 16, 4, RED, { low: 70, high: 100 });
fire(16, 4, 2);  dance("Dancers", "Red whips", 16, 1, swing(40), { path: "alternate", block: 1, period: BEAT * 2 }, RED);
dance("Dancers", "Amber comb", 17, 1, swing(28), { crests: 1.5 }, [RED, AMBER]); F("Towers", "Tower shots", 17, 1, { shape: "pulse", path: "alternate", block: 1, period: BEAT * 2, width: 0.3, low: 0, high: 95 }); lit("Towers", "Tower shots", 17, 1, AMBER);
F("Organ", "Red curtain", 18, 1, { path: "together", shape: "rise-fall", low: 20, high: 100, period: BEAT * 2 }); lit("Organ", "Red curtain", 18, 1, [RED, AMBER]); bowls(18, 2, AMBER, { path: "together", low: 20 });
dance("Dancers", "Fire swirl", 19, 1, circle(34), { path: "from-point", crests: 1.5 }, [AMBER, RED]);
// F (20-23) rainbow finale
edge(20, 4, "rainbow", { low: 85 }); bowls(20, 4, [RED, GOLD, GREEN, CYAN, PINK], { low: 80 }); solo("Colonnade", "Colonnade", 20, 4, WHITE, { low: 60, high: 80 }); solo("Drawing", "Tree of light", 20, 4, "rainbow");
dance("Dancers", "Rainbow comb", 20, 1, swing(36), { crests: 2 }, "rainbow"); dance("Dancers", "Rainbow fan", 21, 1, swing(42, "fan"), { path: "together" }, "rainbow"); dance("Dancers", "Rainbow loops", 22, 1, swing(38), { crests: 3.5 }, "rainbow"); dance("Dancers", "Last sweep", 23, 1, swing(45, "mirror"), { path: "together" }, "rainbow");
F("Organ", "Crown wave", 20, 2, { low: 60, high: 95, crests: 1 }); F("Organ", "Crown full", 22, 2, { path: "together", low: 94, high: 100, ease: 0.3 }); lit("Organ", "Organ", 20, 4, WHITE); F("Towers", "Towers full", 21, 3, { path: "together", low: 92, high: 100, ease: 0.3 }); lit("Towers", "Towers full", 21, 3, WHITE); fire(22, 2, 1);

const items = inventory(fixtures, [], center), markers = [["Blue", 0], ["Green", 4], ["Gold", 8], ["Purple", 12], ["Fire", 16], ["Rainbow", 20]].map(([name, b], i) => ({ id: `mark-${i}`, name, time: bar(b) }));
// Two-bar looks are held stages under one-bar dances; the ones that are patterns stay under 4 s.
const studio = { ...proj.programmer.studio, groups: SG, recipes, presets: [], legacyClips: [], markers, tempo: [{ time: 0, bpm: r3(60 / BEAT) }] }, { clips, issues } = compileStudio(studio, items);
if (issues.length) { console.log("ISSUES", issues); process.exitCode = 1; }

// ── camera: 8 shots, cut on the bar ──────────────────────────────────────────────────────────
const V = (x, y, z) => ({ x, y, z }), shots = [[0, 3, V(31, 21, 37), V(1, 1, -1), V(20, 15, 41), V(0, 1.5, -3), 42], [3, 6, V(-9, 2.0, 25), V(-2, 3.6, -8), V(-3, 2.0, 25.6), V(0, 3.8, -9), 44], [6, 8, V(22, 8, 27), V(0, 3, -6), V(12, 6, 30), V(0, 4, -7), 42],
  [8, 11, V(-0.5, 2.1, 29), V(0.2, 5.2, -9), V(0.8, 2.1, 26.6), V(0.2, 5.4, -9), 42], [11, 12, V(0, 4, 34), V(0, 6, -10), V(0, 3.6, 32), V(0, 6, -10), 44], [12, 16, V(-13, 2.2, 17.5), V(0, 4.6, -12), V(-4, 2.4, 20), V(1, 4.8, -12), 46],
  [16, 18, V(15, 1.9, 15.5), V(-3, 3.8, -11), V(11, 2.2, 17), V(-3, 4.2, -11), 46], [18, 20, V(-20, 10, 25), V(0, 3, -6), V(-12, 8, 29), V(0, 3.5, -7), 44], [20, 22, V(5, 3.2, 14.5), V(-1, 4, -12), V(-5, 3.6, 15), V(1, 4.2, -12), 50], [22, 24, V(18, 12, 36), V(0, 5.6, -7), V(4, 17, 42), V(0, 5.2, -5), 42]];
const keys = shots.flatMap(([a, b, p0, t0, p1, t1, fov], i) => [{ id: `k${i}a`, t: bar(a), position: p0, target: t0, fov, ease: "linear", label: `Shot ${i + 1}` }, { id: `k${i}b`, t: r3(bar(b) - 0.02), position: p1, target: t1, fov, ease: "cut" }]);
const shift = (p) => ({ x: r3(p.x - center.cx), y: p.y, z: r3(p.z - center.cy) }); keys.forEach((k) => { k.position = shift(k.position); k.target = shift(k.target); });

// ── package ──────────────────────────────────────────────────────────────────────────────────
const glb = fs.readFileSync(glbPath); validateGlb(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length));
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex"), h = sha(glb), assetId = `custom:${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
const model = { id: "site-lagoon", name: "Lagoon plaza", type: "model", parentId: null, transform: { position: { x: r3(-center.cx), y: -0.5, z: r3(-center.cy) }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 }, visible: true, locked: true, props: { assetId, assetName: "Lagoon-plaza" } };
// Visitors and trees from the Studio's own library. Seeded, so every build places them alike.
let seed = 11; const rnd = (a = 0, b = 1) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return a + ((b - a) * seed) / 4294967296; };
const dry = (x, y) => Math.hypot(x, y) < 30 && Object.values(POOLS).every((r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if (Math.hypot(a.x - x, a.y - y) < 0.8) return false; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c; } return !c; });
const PEOPLE = [["venue:woman-standing", "Woman"], ["venue:man-standing", "Man"], ["venue:woman-walking", "Woman walking"], ["venue:man-waving", "Man waving"]], scenery = [];
const place = (assetIdOf, name, x, y, turn, scale = 1) => scenery.push({ id: `site-${scenery.length + 1}`, name, type: "model", parentId: null, transform: { position: { x: r3(x - center.cx), y: 0.16, z: r3(y - center.cy) }, rotation: { x: 0, y: r3(turn), z: 0 }, scale: r3(scale) }, visible: true, locked: true, props: { assetId: assetIdOf, assetName: name } });
const toShow = (x, y) => Math.atan2(x, 8 + y);          // these models look along -z
const guest = (x, y, k) => { const [a, n] = PEOPLE[k % 4]; place(a, n, x, y, k % 4 === 2 ? rnd(-3, 3) : toShow(x, y) + rnd(-0.35, 0.35), rnd(0.95, 1.05)); };
for (let n = 0, tries = 0; n < 44 && tries < 4000; tries++) { const island = n % 6 === 5, a = rnd(-0.25, Math.PI + 0.25), r = rnd(22.8, 29.5), x = island ? ROUND.x + rnd(-2.6, 2.6) : r * Math.cos(a), y = island ? ROUND.y + rnd(-2.6, 2.6) : r * Math.sin(a), k = Math.floor(rnd(0, 4)); for (let j = 0; j < 1 + (k % 3); j++) { const px = x + j * 0.7 * Math.sin(a), py = y - j * 0.7 * Math.cos(a); if (dry(px, py) && !(Math.abs(px) < 9 && py > 20) && scenery.every((s) => Math.hypot(s.transform.position.x + center.cx - px, s.transform.position.z + center.cy - py) > 0.6)) { guest(px, py, k + j); n++; } } }
for (let i = 0; i < 16; i++) { const a = (-172 + i * 10.9) * DEG, r = rnd(38, 47); place(`venue:tree-common-${1 + (i % 3)}`, "Tree", r * Math.cos(a), r * Math.sin(a), rnd(0, 6), rnd(0.9, 1.5)); }
const asset = { id: `model:${assetId}`, role: "site_model", source: "library", name: "Lagoon-plaza", type: "model/gltf-binary", path: null, locator: { assetId }, usedBy: model.id, size: glb.length, sha256: h, relativePath: null }; asset.packaged = packagedMemberName(asset);
const song = fs.readFileSync(songPath), songAsset = { id: "audio:programmer", role: "audio", source: "file", name: "lagoon-song.m4a", type: "audio/mp4", path: null, relativePath: null, size: song.length, locator: { field: "programmer.audioFileReference" }, packaged: "assets/audio_programmer--lagoon-song.m4a", sha256: sha(song) };
const byTrack = new Map(); for (const c of clips) (byTrack.get(c.trackId) || byTrack.set(c.trackId, []).get(c.trackId)).push(c);
Object.assign(proj, { nodes: [], connections: [], devices: [], savedAt: now });
proj.timelineTracks = items.flatMap((it) => (it.tracks || []).map((t) => ({ id: t.id, fixtureId: it.id, deviceId: it.id, label: `${it.label} · ${String(t.type).replace(/_/g, " ")}`, type: t.type, color: t.color || "#65d9d0", muted: false, solo: false, clips: byTrack.get(t.id) || [] })));
Object.assign(proj.engineering, { name: NAME, id: "aquaflow-lagoon", projectName: NAME, pool_type: "polygon", params: {}, geometry, basins, fixtures, groups: SG.map((g) => ({ id: g.id, name: g.name, fixtureIds: g.memberFixtureIds })), site_models: [model, ...scenery], site_surfaces: [], cad_underlay: null, measurements: [], guide_paths: [], depth_zones: [], manualPipes: [], pipes: [], hydraulics: null, solved_hydraulics: null, bom: null, exported_at: now });
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], patternDefinitions: [], stems: null, musicCache: null, audioFile: null, audioBuffer: null, audioDuration: END, audioFileReference: { name: songAsset.name, path: null, size: song.length, type: "audio/mp4", lastModified: Date.now() }, playback: { ready: true, startTime: 0, duration: END, loop: false } };
proj.show = { ...proj.show, id: "aquaflow-lagoon-show", name: NAME, bpm: r3(60 / BEAT), duration: END, loop: false }; proj.project = { ...proj.project, id: "aquaflow-lagoon", name: NAME, revision: 1, createdAt: now, modifiedAt: now };
const view = (id, name, p, t, fov) => ({ id, name, position: shift(p), target: shift(t), fov }), views = [view("plaza", "From the plaza", V(0, 2, 27), V(0, 4.4, -9), 46), view("above", "From above", V(20, 18, 38), V(0, 1, -1), 42), view("edge", "Water's edge", V(-12, 2, 17.5), V(1, 4, -12), 46)];
proj.render = { ...proj.render, studioLook: true, cameraMode: "animated", activeCameraView: "plaza", cameraViews: views, cameraTrack: { enabled: true, keys }, bakeStart: 0, bakeDuration: END, bakeAudio: true };
proj.automation = { ...(proj.automation || {}), audioData: null };
const lampPosts = Array.from({ length: 9 }, (_, i) => { const a = (20 + i * 40) * DEG; return { ...shift(V(34 * Math.cos(a), 5.1, -34 * Math.sin(a))), range: 17, rgb: [11, 9.6, 7.4] }; });
proj.renderStudio = { version: 1, views, streetLamps: lampPosts, pictures: [{ screen: "screen", file: "assets/render_screen--oda-tree.png", start: 0, end: 1e6 }] };
proj.assetManifest = { format: "aquaflow-asset-manifest", version: 1, generatedAt: now, projectPath: out, assets: [asset, songAsset] };
fs.writeFileSync(out, createZip([{ name: "project.aqua", data: JSON.stringify(proj) }, { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) }, { name: asset.packaged, data: new Uint8Array(glb) }, { name: songAsset.packaged, data: new Uint8Array(song) }, { name: "assets/render_screen--oda-tree.png", data: new Uint8Array(fs.readFileSync(picPath)) }]));
console.log(`${fixtures.length} fixtures, ${recipes.length} recipes, ${clips.length} clips, ${END} s, centre ${center.cx.toFixed(2)} ${center.cy.toFixed(2)} -> ${out} ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
