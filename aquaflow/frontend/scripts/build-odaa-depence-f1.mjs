// Odaa & Gadaa · 3Obsa — the LuxuryCon Depence R4 film of this fountain (F1), rebuilt on the site.
//   vite-node --root . scripts/build-odaa-depence-f1.mjs <site.aquapkg> <out.aquapkg> scripts/data/odaa-depence-f1-fill.json
//
// Source: the 151.8 s Depence render "704034359a073332294ad09167f1a8af.mp4" (Ethiopia 13 Fountains,
// fountain F1), studied second by second and frame by frame (0.25 s) in the fast moves.
//   · Its soundtrack is an edit of this show's song (Yosan Getahun · 3Obsa). Spectral alignment:
//       video 0–12.9 s → song +9.80 · 12.9–64.8 → +26.35 · 64.8–117.3 → +51.20 · 117.3–149.6 → +171.20
//     so every pattern lands on the beat where the film has it.
//   · Song stretches the film never shows are filled with the film's choreography from the bar-aligned
//     stretch whose music is most similar (scratchpad fill plan, 2-bar chunks).
//   · The image projections (the portraits and "OROMO" on the water screen) are left out.
//   · The air blasts of the source file are kept exactly as they were (recipes copied unchanged).
// Mapping of the film's elements onto this site: centre crown → 1D portrait circle (22); the star of
// jets → sun rays (130); the two swords → bokku (2 × 128); the mushrooms/V cones → Varios (22); the
// big arcs → the 6 diagonal rainbows; the two ovals of jets → the ∞ (240 1D, path-aligned).
import fs from "node:fs";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { compileStudio, inventory, newRecipe, readStudio } from "/src/components/programmer/studio/showModel.js";
import { poolCenter } from "/src/engineering/geometryContract.js";

const [srcPath, out, fillPath] = process.argv.slice(2);
if (!srcPath || !out) { console.error("usage: vite-node --root . scripts/build-odaa-depence-f1.mjs <site.aquapkg> <out.aquapkg> [fillplan.json]"); process.exit(1); }
const zip = readZip(fs.readFileSync(srcPath));
const proj = JSON.parse(zipText(zip.get("project.aqua")));
const MUSIC = JSON.parse(fs.readFileSync("scripts/data/odaa-3obsa-music.json", "utf8"));
const r2 = (v) => Math.round(v * 100) / 100;
const END = r2(MUSIC.duration), BPM = MUSIC.bpm, BEAT = 60 / BPM, BAR = 4 * BEAT;

// ─── the film → song time map ───────────────────────────────────────────────
const DIRECT = [[0, 12.9, 9.8], [12.9, 64.8, 39.25], [64.8, 117.3, 116.0], [117.3, 149.6, 288.5]];   // [video from, to, song start]
// Fill candidates: for each gap chunk (4 bars), the best-matching stretches of the film's music.
const FILL = fillPath ? JSON.parse(fs.readFileSync(fillPath, "utf8")) : [];
const videoOfSong = (t) => { for (const [a, b, s] of DIRECT) if (t >= s - 0.01 && t + 0 <= s + (b - a) + 0.01) return a + (t - s); return null; };
const COPIES = DIRECT.map(([a, b, s]) => ({ to: s, from: a, len: b - a, kind: "film" }));
const CLIP_BUDGET = 49400;                   // the app compiles at most 50,000 clips

// ─── the site (unchanged, except taller sun-ray jets for the film's shooters) ─
const fixtures = proj.engineering.fixtures;
const byGroup = (g) => fixtures.filter((f) => f.groupId === g && !String(f.type).startsWith("light"));
const INF = byGroup("infinity"), PC = byGroup("portraitCircle"), RING = byGroup("outerRing"), RAYS = byGroup("rays");
const PL = byGroup("pillar-left"), PR = byGroup("pillar-right"), DIAG = byGroup("diagonalRainbow");
for (const f of RAYS) f.engineering = { ...f.engineering, jetHeightM: 16,
  designStatus: "Raised to 16 m for the film's tall star shooters — verify pump head and nozzle" };
const LAMPS = fixtures.filter((f) => String(f.type).startsWith("light"));
const lampOf = new Map(LAMPS.filter((l) => l.engineering?.pairedNozzleId).map((l) => [l.engineering.pairedNozzleId, l.id]));
const PCC = { x: PC.reduce((a, f) => a + f.x, 0) / PC.length, y: PC.reduce((a, f) => a + f.y, 0) / PC.length };
const ang = (f) => Math.atan2(f.y - PCC.y, f.x - PCC.x);

// ─── groups: the source's (minus its old lamp-follow groups), the blast lamps, and new ones ──
const src = proj.programmer.studio;
const fxById = new Map(fixtures.map((f) => [f.id, f]));
const airLit = new Set(src.groups.filter((g) => /^lit/.test(g.id) && g.memberFixtureIds.every((id) => fxById.get(id)?.groupId === "compressorsLight")).map((g) => g.id));
const G = src.groups.filter((g) => !/^lit/.test(g.id) || airLit.has(g.id)).map((g) => ({ ...g }));
const ids = (list) => list.map((f) => f.id ?? f);
const group = (id, name, members, color = "#ffc44d") => {
  const i = G.findIndex((g) => g.id === id), g = { id, name, memberFixtureIds: ids(members), orderMode: "engineering", color, muted: false, solo: false };
  if (i >= 0) G[i] = g; else G.push(g);
  return id;
};
const lampsOf = (list) => list.map((f) => lampOf.get(f.id)).filter(Boolean).map((id) => ({ id }));
const raysByAngle = RAYS.slice().sort((a, b) => ang(a) - ang(b));
const sector = (lo, hi) => raysByAngle.filter((f) => { const a = (ang(f) * 180) / Math.PI; return lo < hi ? a >= lo && a < hi : a >= lo || a < hi; });
const RAYS_W = sector(135, -135), RAYS_E = sector(-45, 45);
group("rays", "Sun rays · 130 (round the portrait)", raysByAngle);
group("raysW", "Sun rays · west fan (the film's left shooters)", RAYS_W);
group("raysE", "Sun rays · east fan (the film's right shooters)", RAYS_E);
// The film's shooters are a few thin jets, not a whole sector: 4 per side, and a sparse ring (every 4th ray).
const spaced = (list, n) => Array.from({ length: n }, (_, k) => list[Math.floor(((k + 0.5) * list.length) / n)]);
const RAYS_WS = spaced(RAYS_W, 4), RAYS_ES = spaced(RAYS_E, 4), RAYS_SP = raysByAngle.filter((_, i) => i % 4 === 0);
group("raysWs", "Sun rays · 4 west shooters", RAYS_WS);
group("raysEs", "Sun rays · 4 east shooters", RAYS_ES);
group("raysSp", "Sun rays · sparse ring (every 4th)", RAYS_SP);
group("raysWsLight", "4 west shooter lights", lampsOf(RAYS_WS));
group("raysEsLight", "4 east shooter lights", lampsOf(RAYS_ES));
group("raysSpLight", "Sparse ray lights", lampsOf(RAYS_SP));
group("raysLight", "The sun · ray lights (round)", lampsOf(raysByAngle));
group("raysWLight", "Sun rays · west fan lights", lampsOf(RAYS_W));
group("raysELight", "Sun rays · east fan lights", lampsOf(RAYS_E));
group("pillarLLight", "Left bokku lights", lampsOf(PL));
group("pillarRLight", "Right bokku lights", lampsOf(PR));
const DIAG_X = DIAG.slice().sort((a, b) => a.x - b.x);
group("diagLight", "Diagonal rainbow lights", lampsOf(DIAG_X));
group("infRLight", "∞ right lobe lights", lampsOf(INF.slice(0, 120)));
group("infLLight", "∞ left lobe lights", lampsOf(INF.slice(120)));
for (const id of ["inf", "infOdd", "infEven", "infR", "infL", "pc", "ring", "pillars", "pillarL", "pillarR", "diag", "diagOuter", "diagMid", "diagInner", "rays", "raysW", "raysE"])
  if (!G.some((g) => g.id === id)) throw new Error(`missing group ${id}`);
const LG = { inf: "infLight", infOdd: "infOddLight", infEven: "infEvenLight", infR: "infRLight", infL: "infLLight", pc: "pcLight", ring: "ringLight",
  rays: "raysLight", raysW: "raysWLight", raysE: "raysELight", raysWs: "raysWsLight", raysEs: "raysEsLight", raysSp: "raysSpLight", pillars: "pillarsLight", pillarL: "pillarLLight", pillarR: "pillarRLight",
  diag: "diagLight", diagOuter: "diagLight", diagMid: "diagLight", diagInner: "diagLight" };

// ─── pattern helpers (all editable in Show Programming) ─────────────────────
const C = { warm: "#ffe2b0", gold: "#ffc44d", white: "#f4f8ff", pink: "#ff6fd0", purple: "#a35cff", magenta: "#ff3fa0", red: "#ff2a1f",
  orange: "#ff8a1f", yellow: "#ffd21f", blue: "#2f7bff", cyan: "#38d6ff", green: "#3dff6a", lime: "#b6ff3d" };
const base = (g, name, start, duration, extra) => ({ ...newRecipe(g, start), name, start: r2(start), duration: r2(duration), cycles: 1, spread: 1,
  intensity: 100, order: "engineering", color: C.warm, ...extra });
const hold = (g, name, s, d, level, extra = {}) => base(g, name, s, d, { effect: "static", intensity: level, ...extra });
const field = (g, name, s, d, f, extra = {}) => base(g, name, s, d, { effect: "field", field: { ease: 0.6, ...f }, ...extra });
// A level change over `rise` seconds (default: the whole window), then held.
const ramp = (g, name, s, d, from, to, extra = {}, rise = d) => base(g, name, s, d, { effect: "field", ...extra, field: { kind: "custom", shape: "drawn", path: "together", motion: "repeat",
  period: d * 2, spread: 0, points: [{ time: 0, value: 0 }, { time: Math.min(0.5, Math.max(0.01, rise / (2 * d))), value: 1 }, { time: 1, value: 1 }], low: from, high: to, ease: 0 } });
const rise = (g, name, s, d, to, extra = {}) => ramp(g, name, s, d, 0, to, extra, 1.0);   // arcs: up in a second, as in the film
// Repeating level shapes are curves: one clip per fixture with the cycles inside (a field would
// resolve to one clip per cycle per fixture and blow the 50,000-clip show limit). `spread` offsets
// each member's phase along the group order, so spread 1 = one crest travelling round the group.
const lv = (g, name, s, d, period, points, high = 100, low = 0, spread = 0, extra = {}) => {
  if (spread > 1) {                       // k crests round the group: the shape k times per cycle, phase spread over one cycle
    const k = Math.round(spread), rep = [];
    for (let i = 0; i < k; i++) for (const [t, v] of points) { const tt = r2(((i + t) / k) * 10000) / 10000; if (!rep.length || tt > rep[rep.length - 1][0]) rep.push([tt, v]); }
    points = rep; spread = 1;
  }
  const n = Math.max(1, Math.round(d / period)), parts = Math.ceil(n / 32);
  const env = points.map(([time, value]) => ({ time, value: r2((low + value * (high - low)) / Math.max(1, high) * 10000) / 10000 }));
  return Array.from({ length: parts }, (_, k) => {
    const ps = r2(s + (k * d) / parts), pd = r2(k === parts - 1 ? s + d - ps : d / parts);
    return base(g, parts > 1 ? `${name} (${k + 1}/${parts})` : name, ps, pd, { effect: "curve", cycles: Math.max(1, Math.min(32, Math.round(n / parts))), spread,
      intensity: high, ease: 0, sampleRate: Math.min(25, Math.max(4, Math.round(10 / period))), envelope: env, ...extra });
  });
};
const together = (g, name, s, d, period, points, high = 100, low = 0, extra = {}) => lv(g, name, s, d, period, points, high, low, 0, extra);
const around = (g, name, s, d, period, crests, points, high = 100, dir = 1, extra = {}) =>
  lv(g, name, s, d, period, points, high, 0, crests, { order: dir > 0 ? "engineering" : "counter-clockwise", ...extra });
const SINE = [[0, 0], [0.25, 0.5], [0.5, 1], [0.75, 0.5], [1, 0]];
const wave = (g, name, s, d, crests, period, low, high, extra = {}) => lv(g, name, s, d, period, SINE, high, low, crests, extra);
const drawOn = (g, name, s, d, high, extra = {}) => base(g, name, s, d, { effect: "field", ...extra, field: { kind: "custom", shape: "drawn", path: "around", motion: "repeat",
  period: d * 2 + 2, crests: (d * 0.9) / (d * 2 + 2), direction: 1, points: [{ time: 0, value: 0 }, { time: 0.05, value: 1 }, { time: 0.56, value: 1 }, { time: 0.6, value: 0 }, { time: 1, value: 0 }], low: 0, high, ease: 0 } });
const STEADY = [[0, 1], [1, 1]];
const PULSE = [[0, 1], [0.18, 1], [0.5, 0.15], [1, 0.15]];
const DASH = [[0, 1], [0.45, 1], [0.5, 0], [0.95, 0], [1, 1]];                          // the film's "dashed" tall jets
const ONOFF = [[0, 1], [0.48, 1], [0.5, 0], [0.98, 0], [1, 1]];
const WALL = [[0, 1], [0.62, 1], [0.66, 0], [0.96, 0], [1, 1]];
const BAND = (w) => [[0, 0], [0.04, 1], [w, 1], [w + 0.05, 0], [1, 0]];
// Lamps in a rainbow laid along the group (round the sun, along the ∞, down the bokku): six colour
// bands of steady lamps, one clip per lamp; each new pattern shifts the colours on by its bar.
const RB = [C.red, C.orange, C.yellow, C.green, C.cyan, C.purple];
const rbGroups = new Set();
const rbBand = (lg, k) => {
  const id = `${lg}~rb${k}`;
  if (!rbGroups.has(id)) {
    const all = G.find((x) => x.id === lg).memberFixtureIds, n = all.length;
    group(id, `${G.find((x) => x.id === lg).name} · rainbow band ${k + 1}/6`, all.slice(Math.floor((k * n) / 6), Math.floor(((k + 1) * n) / 6)));
    rbGroups.add(id);
  }
  return id;
};
const rainbowHold = (g, name, s, d, level) => {
  const shift = Math.floor(s / BAR);
  return RB.map((_, k) => hold(rbBand(g, k), `${name} · rainbow`, s, d, level, { color: RB[(k + shift) % RB.length] }));
};
for (const lg of new Set([...Object.values(LG), "ringLight"])) for (let k = 0; k < 6; k++) rbBand(lg, k);
// Water + its own lamps in one go. `make(gid, level)` builds the recipe(s); lamps get `lamp` level and the colour.
const lit = (g, color, make, level, lamp = 100) => {
  const ws = [make(g, level)].flat().filter(Boolean);
  const ls = color === "rainbow"
    ? ws.map((w) => rainbowHold(LG[g], `${w.name} · lamps`, w.start, w.duration, lamp))
    : [make(LG[g], lamp)].flat().filter(Boolean).map((l) => ({ ...l, color, name: `${l.name} · lamps` }));
  return [...ws, ...ls];
};
// 1D motion (motion_angle 0..100 → −45°..+45°); the drives turn at most 88°/s (checked below).
const A = (deg) => r2((deg + 45) / 0.9);
const swingRate = (period) => Math.round(Math.min(10, Math.max(1.5, 8 / period)) * 10) / 10;
// Whole cycles that fit, rounded down: a cut-short window may swing slower than designed, never faster.
const cyclesFor = (d, period) => Math.max(1, Math.min(32, Math.floor(d / period + 0.02)));
const motion = (g, name, s, d, period, pts, spread = 0) => {
  // A window shorter than one period squeezes the cycle: shrink the swing so the drive speed stays the same.
  const cycles = cyclesFor(d, period), eff = d / cycles, k = Math.min(1, eff / period);
  const mid = pts.reduce((a, [, deg]) => a + deg, 0) / pts.length;
  return base(g, name, s, d, { effect: "curve", attribute: "motion_angle", cycles, spread, intensity: 100, ease: 0,
    sampleRate: swingRate(eff), envelope: pts.map(([time, deg]) => ({ time, value: A(mid + (deg - mid) * k) / 100 })) });
};
const lean = (g, name, s, d, deg) => base(g, name, s, d, { effect: "static", attribute: "motion_angle", intensity: A(deg) });
const sine = (amp, c = 0) => [[0, c], [0.25, c + amp], [0.5, c], [0.75, c - amp], [1, c]];
const funnel = (name, s, d, period, amp, c = 0) => motion("pcSwing", name, s, d, period, [[0, c - amp], [0.5, c + amp], [1, c - amp]]);
const pcCross = (name, s, d, period, amp) => [motion("pcOddSwing", `${name} (odd)`, s, d, period, sine(amp)), motion("pcEvenSwing", `${name} (even)`, s, d, period, sine(-amp))];
const infCross = (name, s, d, period, amp, c = 0) => [motion("infOdd", `${name} (odd)`, s, d, period, sine(amp, c)), motion("infEven", `${name} (even)`, s, d, period, sine(-amp, -c))];
// Vario cone (fan_angle 0..100).
const vfan = (name, s, d, period, pts, spread = 0) => base("ring", `${name} · cone`, s, d, { effect: "curve", attribute: "fan_angle", cycles: cyclesFor(d, period), spread,
  intensity: 100, ease: 0, order: "counter-clockwise", sampleRate: Math.min(25, Math.max(4, Math.round(16 / period))), envelope: pts.map(([time, value]) => ({ time, value })) });
const vhold = (name, s, d, deg) => base("ring", `${name} · cone`, s, d, { effect: "static", attribute: "fan_angle", intensity: deg });
const BLOOM = [[0, 0.05], [0.15, 0.3], [0.45, 1], [0.7, 0.85], [0.92, 0.1], [1, 0.05]];
const colourSteps = (g, name, s, d, step, colours, level = 100) => {
  const outR = [];
  for (let t = 0, k = 0; t < d - 0.05; t += step, k++) outR.push(hold(g, name, s + t, Math.min(step, d - t), level, { color: colours[k % colours.length] }));
  return outR;
};

// ─── the film, scene by scene (times are film seconds; s, d are the song window) ─────
const CUES = [];
const cue = (v0, v1, make) => CUES.push({ v0, v1, make });
const W = C.warm;
// 0:00 · light only: the portrait drawn in white light, the sun's lamps glowing.
cue(0, 1.9, (s, d) => [hold("face", "Film 0:00 · Gadaa in white light", s, d, 80, { color: C.white }), hold("hair", "Film 0:00 · Odaa in white light", s, d, 80, { color: C.white }),
  hold("star", "Film 0:00 · the star", s, d, 70, { color: C.white }), hold("raysLight", "Film 0:00 · the sun's lamps", s, d, 25, { color: C.gold })]);
// 0:02 – 0:17 · the crown: the circle breathes from a trumpet to a closed dome every 2 s; low V cones,
// a low ring of jets round the ovals, the bokku walls in a slow wave — all warm white.
cue(1.9, 17.6, (s, d) => [
  ...lit("pc", W, (g, l) => hold(g, "Film 0:02 · the crown", s, d, l), 100), funnel("Film 0:02 · the crown breathes (trumpet ↔ dome)", s, d, 2.0, 28),
  ...lit("ring", W, (g, l) => hold(g, "Film 0:02 · low V cones", s, d, l), 28), vhold("Film 0:02 · V cones", s, d, 70),
  ...lit("inf", W, (g, l) => hold(g, "Film 0:02 · low jets round the ovals", s, d, l), 10, 35),
  ...lit("pillars", W, (g, l) => (l === 100 ? wave(g, "Film 0:02 · bokku walls in a slow wave", s, d, 1, 2 * BAR, 70, 100) : wave(g, "Film 0:02 · bokku walls in a slow wave", s, d, 1, 2 * BAR, 45, l)), 80)]);
// 0:17.6 – 0:19 · everything sinks.
cue(17.6, 19.0, (s, d) => [ramp("pc", "Film 0:17 · the crown sinks", s, d, 100, 0), ramp("pillars", "Film 0:17 · bokku sink", s, d, 60, 0),
  ramp("pcLight", "Film 0:17 · crown lamps fade", s, d, 100, 0, { color: W })]);
// 0:19 – 0:24.5 · (projection on the water screen — left out) the portrait glows softly.
cue(19.0, 24.5, (s, d) => [hold("face", "Film 0:19 · Gadaa glows", s, d, 35, { color: C.gold }), hold("hair", "Film 0:19 · Odaa glows", s, d, 35, { color: C.gold })]);
// 0:24.5 – 0:30.5 · the bokku walls pulse on the bar.
cue(24.5, 30.5, (s, d) => lit("pillars", W, (g, l) => together(g, "Film 0:24 · bokku walls pulse on the bar", s, d, BAR, WALL, l === 100 ? 100 : 85, 0), 85));
// 0:30.5 – 0:32.6 · tall fans: the star shooters in two fans and the circle tall and straight.
cue(30.5, 32.6, (s, d) => [...lit("raysWs", W, (g, l) => hold(g, "Film 0:30 · west shooters", s, d, l), 100), ...lit("raysEs", W, (g, l) => hold(g, "Film 0:30 · east shooters", s, d, l), 100),
  ...lit("pc", W, (g, l) => hold(g, "Film 0:30 · circle tall", s, d, l), 100), lean("pcSwing", "Film 0:30 · circle straight", s, d, 0),
  ...lit("ring", W, (g, l) => hold(g, "Film 0:30 · small V cones", s, d, l), 20), vhold("Film 0:30 · V cones", s, d, 70)]);
// 0:32.6 – 0:35 · the arcs: shoulders and the tall arch, the bokku high, the circle a low crossing spray.
cue(32.6, 35.0, (s, d) => [...lit("diagOuter", W, (g, l) => rise(g, "Film 0:32 · low shoulders", s, d, l), 100), ...lit("diagMid", W, (g, l) => rise(g, "Film 0:33 · high shoulders", s + 0.4, d - 0.4, l), 100),
  ...lit("diagInner", W, (g, l) => rise(g, "Film 0:33 · the tall arch", s + 0.8, d - 0.8, l), 100), ...lit("pillars", W, (g, l) => hold(g, "Film 0:32 · bokku high", s, d, l), 90),
  ...lit("pc", W, (g, l) => hold(g, "Film 0:32 · circle low spray", s, d, l), 40), ...pcCross("Film 0:32 · circle crossing", s, d, 1.6, 22)]);
// 0:35 – 0:39.6 · from above: a sparkling half-ring of star jets turns round the portrait; low shoulder arcs.
cue(35.0, 39.6, (s, d) => [...lit("rays", W, (g, l) => around(g, "Film 0:35 · a half-ring of sparkles turns round the sun", s, d, 4.0, 1, BAND(0.45), l === 100 ? 100 : 22), 22),
  ...lit("diagOuter", W, (g, l) => hold(g, "Film 0:35 · low shoulder arcs", s, d, l), 100), hold("pillarsLight", "Film 0:35 · bokku lamps", s, d, 60, { color: W }),
  hold("face", "Film 0:35 · Gadaa", s, d, 50, { color: C.white }), hold("hair", "Film 0:35 · Odaa", s, d, 50, { color: C.white })]);
// 0:39.6 – 0:41.6 · light only: the portrait in white.
cue(39.6, 41.6, (s, d) => [hold("face", "Film 0:39 · Gadaa in white", s, d, 90, { color: C.white }), hold("hair", "Film 0:39 · Odaa in white", s, d, 90, { color: C.white }),
  hold("star", "Film 0:39 · the star", s, d, 80, { color: C.white })]);
// 0:41.6 – 0:55 · pink and white: the circle crosses, all arcs, Vario flames bloom on the bar, the bokku wave.
cue(41.6, 54.2, (s, d) => [...lit("pc", C.pink, (g, l) => hold(g, "Film 0:41 · circle", s, d, l), 100), ...pcCross("Film 0:41 · the circle crosses", s, d, 2.4, 30),
  ...lit("diag", C.white, (g, l) => rise(g, "Film 0:42 · all arcs rise", s, d, l), 100),
  ...lit("ring", C.pink, (g, l) => hold(g, "Film 0:42 · Vario flames", s, d, l), 25), vfan("Film 0:42 · Vario flames bloom on the bar", s, d, BAR, BLOOM),
  ...lit("pillarL", C.pink, (g, l) => wave(g, "Film 0:42 · left bokku wave", s, d, 1, BAR, 60, 100), 100),
  ...lit("pillarR", C.white, (g, l) => wave(g, "Film 0:42 · right bokku wave", s, d, 1, BAR, 60, 100), 100),
  ...lit("inf", C.pink, (g, l) => hold(g, "Film 0:42 · small jets round the ovals", s, d, l), 10, 35)]);
cue(54.2, 55.6, (s, d) => [ramp("pc", "Film 0:54 · circle sinks", s, d, 100, 0), ramp("diag", "Film 0:54 · arcs fall", s, d, 100, 0), hold("pillars", "Film 0:54 · bokku low", s, d, 35),
  hold("pillarsLight", "Film 0:54 · bokku lamps", s, d, 80, { color: C.pink })]);
// 0:56 – 1:05 · front view: dashed tall jets, a wall of tall jets, crossing V's, the arcs.
cue(55.6, 57.0, (s, d) => [...lit("raysSp", C.pink, (g, l) => together(g, "Film 0:56 · dashed tall jets", s, d, 0.4, DASH, l), 100), ...lit("pc", C.white, (g, l) => hold(g, "Film 0:56 · a low row", s, d, l), 25)]);
cue(57.0, 58.0, (s, d) => [...lit("rays", C.pink, (g, l) => hold(g, "Film 0:57 · a wall of tall jets", s, d, l), 100), ...lit("pillars", C.white, (g, l) => hold(g, "Film 0:57 · bokku", s, d, l), 80)]);
cue(58.0, 64.0, (s, d) => [...lit("pc", C.pink, (g, l) => hold(g, "Film 0:58 · crossing V's", s, d, l), 55), ...pcCross("Film 0:58 · crossing V's", s, d, 1.6, 22),
  ...lit("diag", C.white, (g, l) => hold(g, "Film 0:58 · shoulders and arch", s, d, l), 100),
  ...lit("raysSp", C.pink, (g, l) => together(g, "Film 0:58 · dashed tall jets behind", s, d, 0.4, DASH, l), 90),
  ...lit("inf", C.pink, (g, l) => hold(g, "Film 0:58 · low jets", s, d, l), 10, 35)]);
cue(64.0, 65.0, (s, d) => [...lit("diag", C.white, (g, l) => ramp(g, "Film 1:04 · only the arcs, falling", s, d, l, 0), 100)]);
// 1:05 – 1:09.5 · light only: Odaa drawn in white, then Gadaa filled red; bokku tips orange.
cue(65.0, 69.5, (s, d) => [drawOn("hair", "Film 1:05 · Odaa is drawn in light", s, d, 90, { color: C.white }), ramp("face", "Film 1:07 · Gadaa fills red", s + 2, d - 2, 0, 90, { color: C.red }),
  hold("star", "Film 1:05 · the star", s, d, 70, { color: C.white }), ramp("pillarsLight", "Film 1:08 · bokku tips", s + 3, d - 3, 0, 80, { color: C.orange })]);
// 1:09.5 – 1:15 · warm: Varios pop one by one, the ∞ throws orange curves, thin red jets, the tall arch.
cue(69.5, 75.0, (s, d) => [...lit("ring", C.orange, (g, l) => hold(g, "Film 1:09 · Varios pop", s, d, l), 35), vfan("Film 1:09 · Varios pop one by one", s, d, 1.6, BLOOM, 1),
  ...lit("inf", C.orange, (g, l) => wave(g, "Film 1:10 · orange curves round the ovals", s, d, 2, 2 * BAR, 20, 60), 100),
  motion("infSwing", "Film 1:10 · the ∞ curves sway", s, d, 2.4, sine(18, 20)),
  ...lit("raysSp", C.red, (g, l) => together(g, "Film 1:10 · thin red jets on the beat", s, d, BEAT, PULSE, l === 100 ? 100 : 55), 55),
  ...lit("diagInner", C.orange, (g, l) => rise(g, "Film 1:12 · the tall arch", s + 2.6, d - 2.6, l), 100),
  hold("face", "Film 1:09 · Gadaa red", s, d, 70, { color: C.red }), hold("hair", "Film 1:09 · Odaa", s, d, 60, { color: C.white })]);
// 1:15 – 1:20 · blue: Vario mushrooms, the star shooters on and off every second, the bokku waves.
cue(75.0, 80.0, (s, d) => [...lit("ring", C.blue, (g, l) => hold(g, "Film 1:15 · blue mushrooms", s, d, l), 28), vhold("Film 1:15 · mushrooms", s, d, 55),
  ...lit("raysSp", C.blue, (g, l) => together(g, "Film 1:15 · the star shooters on, off", s, d, 2.0, ONOFF, l), 100),
  ...lit("pillars", C.blue, (g, l) => wave(g, "Film 1:15 · bokku waves", s, d, 1, 2.4, 50, 100), 100)]);
// 1:20 – 1:27.5 · the shapes: trumpet → hourglass → onion → dome → balloon, a new colour on every beat;
// tall shooters in two fans either side, Vario mushrooms, blue bokku.
cue(80.0, 87.5, (s, d) => [hold("pc", "Film 1:20 · circle", s, d, 100), funnel("Film 1:20 · the circle's shapes (trumpet, hourglass, onion, dome)", s, d, 2.7, 36),
  ...colourSteps("pcLight", "Film 1:20 · a new colour on every beat", s, d, BEAT, [C.magenta, C.orange, C.yellow, C.red, C.orange, C.yellow]),
  hold("raysWs", "Film 1:21 · west shooters", s, d, 100), hold("raysEs", "Film 1:21 · east shooters", s, d, 100),
  ...colourSteps("raysWsLight", "Film 1:21 · west shooters' colour", s, d, BEAT, [C.yellow, C.red]), ...colourSteps("raysEsLight", "Film 1:21 · east shooters' colour", s, d, BEAT, [C.red, C.yellow]),
  ...lit("ring", C.yellow, (g, l) => hold(g, "Film 1:21 · mushrooms", s, d, l), 28), vhold("Film 1:21 · mushrooms", s, d, 55),
  ...lit("pillars", C.blue, (g, l) => hold(g, "Film 1:21 · bokku", s, d, l), 60)]);
// 1:27.5 – 1:37 · blue crossing: the circle swings fast into curls, red Vario cones, purple arcs, dashed blue jets, a red wave over the bokku.
cue(87.5, 97.0, (s, d) => [...lit("pc", C.blue, (g, l) => hold(g, "Film 1:28 · circle", s, d, l), 100), ...pcCross("Film 1:28 · fast crossing curls", s, d, 1.3, 18),
  ...lit("ring", C.magenta, (g, l) => hold(g, "Film 1:29 · red cones", s, d, l), 25), vfan("Film 1:29 · cones bloom", s, d, BAR, BLOOM),
  ...lit("diag", C.purple, (g, l) => rise(g, "Film 1:30 · purple arcs", s + 2, d - 2, l), 100),
  ...lit("raysSp", C.blue, (g, l) => together(g, "Film 1:32 · dashed blue jets", s + 4.5, Math.max(0.3, d - 7.5), 0.4, DASH, l), 100),
  ...lit("pillars", C.blue, (g, l) => hold(g, "Film 1:28 · bokku low", s, Math.max(0.3, d - 2), l), 40),
  ...lit("pillars", C.red, (g, l) => wave(g, "Film 1:35 · a red wave sweeps the bokku", s + d - 2, 2, 1, 2.0, 30, 100), 100)]);
// 1:37 – 1:40.5 · lights: a pink half-ring turns round the sun, green bokku tips, green shoulder arcs.
cue(97.0, 100.5, (s, d) => [around("raysLight", "Film 1:37 · a pink half-ring turns round the sun", s, d, 3.0, 1, BAND(0.45), 100, 1, { color: C.magenta }),
  hold("pillarsLight", "Film 1:38 · green bokku tips", s, d, 70, { color: C.green }), hold("face", "Film 1:38 · Gadaa", s, d, 60, { color: C.white }),
  hold("hair", "Film 1:38 · Odaa", s, d, 60, { color: C.white }), ...lit("diagOuter", C.green, (g, l) => rise(g, "Film 1:40 · green shoulders", s + d - 1.2, 1.2, l), 100)]);
// 1:40.5 – 1:44 · green arcs, tall green shooters, a dense red row, small yellow.
cue(100.5, 104.0, (s, d) => [...lit("diag", C.green, (g, l) => hold(g, "Film 1:41 · green arcs", s, d, l), 100), ...lit("raysWs", C.green, (g, l) => hold(g, "Film 1:41 · tall green", s, d, l), 100),
  ...lit("raysEs", C.green, (g, l) => hold(g, "Film 1:41 · tall green", s, d, l), 100), ...lit("inf", C.red, (g, l) => hold(g, "Film 1:41 · a dense red row", s, d, l), 35),
  ...lit("ring", C.yellow, (g, l) => hold(g, "Film 1:41 · small yellow", s, d, l), 30)]);
// 1:44 – 1:46 · from above: a red chase round the sun, red Vario balls, green arcs.
cue(104.0, 106.0, (s, d) => [around("raysLight", "Film 1:44 · a red chase round the sun", s, d, 2.0, 1, BAND(0.4), 100, 1, { color: C.red }),
  ...lit("ring", C.red, (g, l) => hold(g, "Film 1:44 · red balls", s, Math.min(1, d), l), 25), vhold("Film 1:44 · balls", s, Math.min(1, d), 60),
  ...lit("diag", C.green, (g, l) => hold(g, "Film 1:44 · green arcs", s, d, l), 100)]);
// 1:46 – 1:48.5 · the bokku: yellow lamps, then low purple-blue jets.
cue(106.0, 108.5, (s, d) => [hold("pillarsLight", "Film 1:46 · bokku lamps yellow", s, Math.min(1, d), 80, { color: C.yellow }),
  ...lit("pillars", C.purple, (g, l) => hold(g, "Film 1:47 · low bokku", s + 1, Math.max(0.3, d - 1), l), 35)]);
// 1:48.5 – 1:57.5 · rainbow: the ∞ jets coloured all round, the bokku chases, tall jumping star jets.
cue(108.5, 112.0, (s, d) => [...lit("inf", "rainbow", (g, l) => hold(g, "Film 1:48 · the ∞ in rainbow", s, d, l), 60), ...lit("pillars", "rainbow", (g, l) => wave(g, "Film 1:48 · bokku rainbow chase", s, d, 2, 2.0, 30, 70), 100)]);
cue(112.0, 115.0, (s, d) => [...lit("raysSp", "rainbow", (g, l) => together(g, "Film 1:52 · tall star jets jump", s, d, BEAT, PULSE, l), 100), ...lit("inf", "rainbow", (g, l) => hold(g, "Film 1:52 · the ∞", s, d, l), 70),
  ...lit("pillars", "rainbow", (g, l) => hold(g, "Film 1:52 · bokku", s, d, l), 85)]);
cue(115.0, 117.5, (s, d) => [...lit("inf", "rainbow", (g, l) => hold(g, "Film 1:55 · the ∞", s, Math.max(0.3, d - 0.7), l), 50), ...lit("pillars", "rainbow", (g, l) => hold(g, "Film 1:55 · bokku", s, d, l), 70)]);
cue(117.5, 119.0, (s, d) => [rainbowHold("ringLight", "Film 1:57 · coloured Vario lamps", s, d, 90)]);
// 1:59 – 2:05 · the rainbow loops: odd and even ∞ jets swing through each other; dashed tall jets behind.
cue(119.0, 125.0, (s, d) => [...lit("inf", "rainbow", (g, l) => hold(g, "Film 1:59 · rainbow loops", s, d, l), 75), ...infCross("Film 1:59 · rainbow loops (odd ↔ even)", s, d, 1.3, 18),
  ...lit("raysSp", C.pink, (g, l) => together(g, "Film 2:00 · dashed tall jets behind", s + 1, Math.max(0.3, d - 1), 0.6, DASH, l), 100),
  ...lit("ring", "rainbow", (g, l) => hold(g, "Film 1:59 · small coloured V's", s, d, l), 20), vhold("Film 1:59 · V's", s, d, 70)]);
// 2:05 – 2:06 · blackout. 2:06 – 2:11 · (projection — left out) the bokku in a rainbow chase.
cue(126.0, 131.0, (s, d) => lit("pillars", "rainbow", (g, l) => wave(g, "Film 2:06 · bokku rainbow chase", s, d, 2, 1.6, 30, 80), 100));
// 2:11 – 2:17.5 · ∞ curls, then from low at the front: arcs, curls, rainbow mushrooms, the bokku.
cue(131.0, 137.5, (s, d) => [...lit("inf", C.purple, (g, l) => hold(g, "Film 2:11 · ∞ curls", s, d, l), 50), motion("infSwing", "Film 2:11 · ∞ curls", s, d, 1.4, sine(18, 15)),
  ...lit("diag", C.pink, (g, l) => rise(g, "Film 2:13 · arcs", s + 1.5, d - 1.5, l), 100),
  ...lit("ring", "rainbow", (g, l) => hold(g, "Film 2:14 · rainbow mushrooms", s + 1.5, d - 1.5, l), 28), vfan("Film 2:14 · mushrooms bloom", s + 1.5, d - 1.5, BAR, BLOOM),
  ...lit("pillars", C.magenta, (g, l) => hold(g, "Film 2:13 · bokku", s + 1.5, d - 1.5, l), 90)]);
// 2:17.5 – 2:24.5 · from above: a rainbow wheel of star jets turns round the portrait.
cue(137.5, 144.5, (s, d) => [...lit("rays", "rainbow", (g, l) => around(g, "Film 2:18 · a rainbow wheel turns round the sun", s, d, 3.2, 1, BAND(0.55), l === 100 ? 100 : 45), 45),
  around("infLight", "Film 2:22 · a chase of lamps round the ∞", s, d, 4.0, 2, BAND(0.08), 100, 1, { color: C.white }),
  ...lit("pillars", "rainbow", (g, l) => wave(g, "Film 2:18 · bokku rainbow", s, d, 2, 2.0, 40, 80), 100),
  ...lit("pc", "rainbow", (g, l) => hold(g, "Film 2:18 · circle", s, d, l), 55), hold("face", "Film 2:18 · Gadaa", s, d, 60, { color: C.white }), hold("hair", "Film 2:18 · Odaa", s, d, 60, { color: C.white })]);
// 2:24.5 – 2:29.6 · finale: arcs, rainbow Vario balls, bokku arcs, tall coloured shooters; then down.
cue(144.5, 148.6, (s, d) => [...lit("diag", C.white, (g, l) => hold(g, "Film 2:25 · arcs", s, d, l), 100),
  ...lit("ring", "rainbow", (g, l) => hold(g, "Film 2:25 · rainbow balls", s, d, l), 35), vfan("Film 2:25 · balls bloom", s, d, BAR, BLOOM),
  ...lit("pillars", "rainbow", (g, l) => hold(g, "Film 2:25 · bokku", s, d, l), 100),
  ...lit("raysSp", "rainbow", (g, l) => together(g, "Film 2:26 · tall coloured shooters", s + 1, Math.max(0.3, d - 1), 2 * BEAT, PULSE, l), 100),
  ...lit("pc", C.white, (g, l) => hold(g, "Film 2:25 · circle", s, d, l), 70)]);
cue(148.6, 149.6, (s, d) => [ramp("diag", "Film 2:28 · down", s, d, 100, 0), ramp("pillars", "Film 2:28 · down", s, d, 100, 0), ramp("rays", "Film 2:28 · down", s, d, 100, 0),
  ramp("pc", "Film 2:28 · down", s, d, 70, 0)]);

// ─── cameras (film seconds): the film's angles, scaled to this site ─────────
const { cx, cy } = poolCenter(proj.engineering.geometry, proj.engineering.params, proj.engineering.pool_type);
const P = (x, y, h) => ({ x: r2(x - cx), y: h, z: r2(y - cy) });
const CX = 35, CY = 13;
const SHOTS = [
  [0, 1.9, [[P(10, -12, 30), P(CX, CY, 0), 50], [P(14, -12, 28), P(CX, CY, 0), 50]]],
  [1.9, 9.5, [[P(CX, -30, 13), P(CX, CY, 6), 50], [P(30, -26, 11), P(CX, CY, 6), 50]]],
  [9.5, 13.5, [[P(CX, -12, 9), P(CX, CY, 7), 56], [P(40, -10, 8), P(CX, CY, 7), 56]]],
  [13.5, 17.6, [[P(58, -16, 14), P(CX, CY, 5), 52], [P(52, -20, 12), P(CX, CY, 5), 52]]],
  [17.6, 30.5, [[P(CX, -14, 30), P(CX, CY, 0), 52], [P(CX, -10, 28), P(CX, CY, 0), 52]]],
  [30.5, 35.0, [[P(CX, -24, 18), P(CX, CY, 7), 54], [P(CX, -20, 16), P(CX, CY, 7), 54]]],
  [35.0, 41.6, [[P(CX, 1, 46), P(CX, CY, 0), 52], [P(CX, 1, 44), P(CX, CY, 0), 52]]],
  [41.6, 47.0, [[P(CX, -30, 11), P(CX, CY, 6), 52], [P(CX, -27, 9), P(CX, CY, 7), 52]]],
  [47.0, 55.6, [[P(CX, -22, 3.5), P(CX, CY, 9), 58], [P(CX + 4, -20, 3.5), P(CX, CY, 9), 58]]],
  [55.6, 65.0, [[P(CX, -46, 4), P(CX, CY, 8), 44], [P(CX, -42, 4), P(CX, CY, 8), 44]]],
  [65.0, 69.5, [[P(CX, -2, 30), P(CX, CY, 0), 52], [P(CX, 1, 28), P(CX, CY, 0), 50]]],
  [69.5, 75.0, [[P(CX, -8, 24), P(CX, CY, 0), 55], [P(CX, -6, 22), P(CX, CY, 0), 55]]],
  [75.0, 80.0, [[P(CX, -14, 22), P(CX, CY, 2), 55], [P(CX, -12, 20), P(CX, CY, 2), 55]]],
  [80.0, 82.7, [[P(CX, -6, 3.5), P(CX, 14, 9), 60], [P(CX, -5, 3.5), P(CX, 14, 9), 60]]],
  [82.7, 87.5, [[P(CX, -18, 16), P(CX, CY, 6), 55], [P(CX, -16, 15), P(CX, CY, 6), 55]]],
  [87.5, 89.0, [[P(CX, -50, 4), P(CX, CY, 6), 44], [P(CX, -48, 4), P(CX, CY, 6), 44]]],
  [89.0, 95.0, [[P(CX, -14, 3.5), P(CX, CY, 9), 60], [P(CX + 3, -12, 3.5), P(CX, CY, 9), 60]]],
  [95.0, 97.0, [[P(64, -6, 3.5), P(42, CY, 5), 58], [P(62, -8, 3.5), P(42, CY, 5), 58]]],
  [97.0, 100.5, [[P(CX, 1, 44), P(CX, CY, 0), 52], [P(CX, 1, 42), P(CX, CY, 0), 52]]],
  [100.5, 104.0, [[P(CX, -20, 3.5), P(CX, CY, 10), 62], [P(CX - 3, -19, 3.5), P(CX, CY, 10), 62]]],
  [104.0, 106.0, [[P(CX, 1, 44), P(CX, CY, 0), 52], [P(CX, 1, 42), P(CX, CY, 0), 52]]],
  [106.0, 112.0, [[P(8, -12, 26), P(CX, CY, 0), 54], [P(14, -14, 24), P(CX, CY, 0), 54]]],
  [112.0, 115.0, [[P(28, -8, 3.5), P(CX, CY, 8), 62], [P(30, -8, 3.5), P(CX, CY, 8), 62]]],
  [115.0, 119.0, [[P(8, -12, 22), P(CX, CY, 0), 54], [P(12, -14, 20), P(CX, CY, 0), 54]]],
  [119.0, 121.5, [[P(CX, -28, 9), P(CX, CY, 4), 52], [P(CX, -24, 7), P(CX, CY, 4), 52]]],
  [121.5, 126.0, [[P(CX, -18, 3.5), P(CX, CY, 6), 60], [P(CX + 3, -16, 3.5), P(CX, CY, 6), 60]]],
  [126.0, 132.5, [[P(CX, -12, 26), P(CX, CY, 0), 54], [P(CX, -10, 24), P(CX, CY, 0), 54]]],
  [132.5, 137.5, [[P(18, -10, 3), P(40, 14, 6), 62], [P(22, -11, 3), P(40, 14, 6), 62]]],
  [137.5, 144.5, [[P(CX, 1, 42), P(CX, CY, 0), 52], [P(CX, 1, 42), P(CX, CY, 0), 52]]],
  [144.5, 149.6, [[P(CX, -28, 15), P(CX, CY, 6), 52], [P(CX, -32, 17), P(CX, CY, 6), 52]]],
];

// ─── choose the fill: music first, within the clip budget ───────────────────
const groupSize = new Map(G.map((g) => [g.id, g.memberFixtureIds.length]));
const instantiate = (cp) => {
  const outR = [], a = cp.from, b = cp.from + cp.len;
  for (const c of CUES) {
    const v0 = Math.max(a, c.v0), v1 = Math.min(b, c.v1);
    if (v1 - v0 < 0.3) continue;
    for (const r of c.make(r2(cp.to + (v0 - a)), r2(v1 - v0)).flat()) {
      if (!r || r.duration <= 0.05) continue;
      // Repeats leave out the faint ring of low ∞ jets (decoration only) to stay inside the clip limit.
      if (cp.kind === "fill" && /(low|small) jets round the ovals|Film 0:58 · low jets/.test(r.name)) continue;
      outR.push(cp.kind === "fill" ? { ...r, name: `${r.name} (repeat on matching music)` } : r);
    }
  }
  return outR;
};
const itemsAll = inventory(fixtures);
const realCost = (list) => compileStudio({ ...readStudio({}), groups: G, recipes: list, tempo: src.tempo || [{ time: 0, bpm: r2(BPM) }] }, itemsAll).clips.length;
const costOf = (list) => list.reduce((n, r) => n + (groupSize.get(r.groupId) || 0), 0);
if (process.env.COST_DEBUG) {
  const by = new Map();
  for (const cp of COPIES) for (const r of instantiate(cp)) {
    const k = `${r.effect}${r.attribute ? "/" + r.attribute : ""}${r.field ? "/" + (r.field.kind || "") + (r.field.colorMode ? "/rainbow" : "") + (r.field.path ? "/" + r.field.path : "") + "/" + (r.field.period >= r.duration ? "1cyc" : "multi") : ""}`;
    const e = by.get(k) || { est: 0, real: 0, n: 0 };
    e.est += groupSize.get(r.groupId) || 0; e.real += realCost([r]); e.n++; by.set(k, e);
  }
  console.log("cost by type", JSON.stringify([...by.entries()]));
  process.exit(0);
}
const blastCost = realCost(src.recipes.filter((r) => /^a(20|50)/.test(r.groupId) || airLit.has(r.groupId)));
const filmCost = COPIES.reduce((n, cp) => n + realCost(instantiate(cp)), 0) + blastCost + 1200;   // + intro, tail, Vario rests (measured ~1,100)
const candCost = new Map();
// Every candidate: where it sits in the film and what it costs in clips.
const options = FILL.map((chunk) => chunk.cands.map((cand) => {
  const v = videoOfSong(cand.from), vEnd = videoOfSong(cand.from + chunk.len);
  if (v == null || vEnd == null || vEnd - v < chunk.len - 0.05) return null;            // must sit in one film section
  const cp = { to: chunk.to, from: r2(v), len: chunk.len, kind: "fill", score: cand.score, songFrom: cand.from };
  return { cp, cost: realCost(instantiate(cp)) };
}).filter(Boolean));
// Start from the best music match for every chunk; a film stretch is used at most twice, never twice
// running unless it simply continues. Then, while over the clip budget, make the swap that saves the
// most clips for the least loss of music match.
const sameStretch = (x, y) => Math.abs(x.cp.from - y.cp.from) < 4;
const legal = (pick, i, o) => {
  const uses = pick.filter((p, j) => j !== i && p && sameStretch(p, o)).length;
  const prev = pick[i - 1], next = pick[i + 1];
  const clash = (n) => n && sameStretch(n, o) && Math.abs(n.cp.from + n.cp.len - o.cp.from) > 0.5 && Math.abs(o.cp.from + o.cp.len - n.cp.from) > 0.5;
  return uses < 3 && !clash(prev) && !clash(next);
};
// Start from the cheapest legal stretch for every chunk (best music among equally cheap ones), then
// spend the spare clips on the upgrades that buy the most music match per clip.
const pick = [];
const locked = new Set();
options.forEach((opts, i) => {
  // A true repeat of the music (match ≥ 0.75) always gets the film's own choreography for it.
  const repeat = opts.find((o) => o.cp.score >= 0.75);
  if (repeat) { pick[i] = repeat; locked.add(i); }
});
options.forEach((opts, i) => {
  if (locked.has(i)) return;
  const byCost = opts.slice().sort((x, y) => x.cost - y.cost || y.cp.score - x.cp.score);
  pick[i] = byCost.find((o) => legal(pick, i, o)) || byCost[0];
});
let fillCost = pick.reduce((n, o) => n + o.cost, 0);
if (filmCost + fillCost > CLIP_BUDGET) throw new Error(`even the cheapest fill is over the clip budget (${filmCost} + ${fillCost})`);
for (;;) {
  let best = null;
  options.forEach((opts, i) => {
    for (const o of opts) {
      const gain = o.cp.score - pick[i].cp.score, extra = o.cost - pick[i].cost;
      if (locked.has(i) || gain <= 0.005 || filmCost + fillCost + extra > CLIP_BUDGET || !legal(pick, i, o)) continue;
      const value = gain / Math.max(50, extra);
      if (!best || value > best.value) best = { i, o, value };
    }
  });
  if (!best) break;
  fillCost += best.o.cost - pick[best.i].cost; pick[best.i] = best.o;
}
console.log(`clip estimate: film ${filmCost}, fill ${fillCost}; mean music match ${r2(pick.reduce((a, o) => a + o.cp.score, 0) / pick.length)}`);
COPIES.push(...pick.map((o) => o.cp));
COPIES.sort((a, b) => a.to - b.to);

// ─── place the film on the song ──────────────────────────────────────────────
const R = [];
const cameraKeys = [];
const lerp = (a, b, k) => ({ x: r2(a.x + (b.x - a.x) * k), y: r2(a.y + (b.y - a.y) * k), z: r2(a.z + (b.z - a.z) * k) });
const placed = [];
for (const cp of COPIES) {
  const a = cp.from, b = cp.from + cp.len;
  R.push(...instantiate(cp));
  for (const [v0s, v1s, frames] of SHOTS) {
    const v0 = Math.max(a, v0s), v1 = Math.min(b, v1s);
    if (v1 - v0 < 0.3) continue;
    const at = (v) => { const k = (v - v0s) / (v1s - v0s); return [lerp(frames[0][0], frames[1][0], k), lerp(frames[0][1], frames[1][1], k), frames[0][2]]; };
    const [p0, t0, f0] = at(v0), [p1, t1] = at(v1);
    const s = r2(cp.to + (v0 - a)), e = r2(cp.to + (v1 - a));
    cameraKeys.push({ t: s, position: p0, target: t0, fov: f0, roll: 0, ease: "smooth" }, { t: r2(e - 0.04), position: p1, target: t1, fov: f0, roll: 0, ease: "cut" });
  }
  placed.push(`${cp.kind} film ${r2(a)}–${r2(b)} s → song ${r2(cp.to)}–${r2(cp.to + cp.len)} s${cp.score != null ? ` (music match ${cp.score})` : ""}`);
}
// Song intro (before the film starts) and the tail after the music: the portrait in light.
R.push(drawOn("hair", "Intro · Odaa is drawn in light", 0.5, 9.3, 80, { color: C.white }), ramp("face", "Intro · Gadaa appears", 3, 6.8, 0, 80, { color: C.white }),
  ramp("raysLight", "Intro · the sun's lamps", 4, 5.8, 0, 25, { color: C.gold }));
const TAIL = 320.8;
R.push(ramp("face", "End · Gadaa fades", TAIL, END - TAIL - 0.3, 80, 0, { color: C.white }), ramp("hair", "End · Odaa fades", TAIL, END - TAIL - 0.6, 80, 0, { color: C.white }),
  ramp("star", "End · the star fades last", TAIL, END - TAIL, 80, 0, { color: C.white }));
cameraKeys.unshift({ t: 0, position: P(CX, 13.5, 50), target: P(CX, CY, 0), fov: 50, roll: 0, ease: "smooth" }, { t: 9.76, position: P(12, -12, 30), target: P(CX, CY, 0), fov: 50, roll: 0, ease: "cut" });
cameraKeys.push({ t: TAIL, position: P(CX, -26, 16), target: P(CX, CY, 4), fov: 52, roll: 0, ease: "smooth" }, { t: END, position: P(CX, 4, 30), target: P(CX, CY, 0), fov: 52, roll: 0, ease: "smooth" });
cameraKeys.sort((x, y) => x.t - y.t);
cameraKeys.forEach((k, i) => { k.id = `cam-${i + 1}`; });
if (cameraKeys.some((k) => k.position.y < 2.8)) throw new Error("camera key below 2.8 m");

// Identical holds that follow each other on the same group become one pattern (fewer clips).
{
  const key = (r) => (r.effect === "static" ? JSON.stringify([r.groupId, r.attribute || "", r.intensity, r.color]) : null);
  const keep = [], last = new Map();
  for (const r of R.slice().sort((x, y) => x.start - y.start)) {
    const k = key(r), prev = k && last.get(k);
    if (prev && Math.abs(prev.start + prev.duration - r.start) < 0.06) { prev.duration = r2(r.start + r.duration - prev.start); continue; }
    keep.push(r); if (k) last.set(k, r);
  }
  R.length = 0; R.push(...keep);
}
// The Vario cone holds a thin column wherever nothing else sets it.
{
  const covered = R.filter((r) => r.groupId === "ring" && r.attribute === "fan_angle").map((r) => [r.start, r.start + r.duration]).sort((x, y) => x[0] - y[0]);
  let at = 0;
  for (const [x, y] of covered) { if (x - at > 0.1) R.push(vhold("Vario · thin column (rest)", r2(at), r2(x - at), 3)); at = Math.max(at, y); }
  if (END - at > 0.1) R.push(vhold("Vario · thin column (rest)", r2(at), r2(END - at), 3));
}

// ─── the air blasts: exactly as in the source file ──────────────────────────
const KEPT = src.recipes.filter((r) => /^a(20|50)/.test(r.groupId) || airLit.has(r.groupId));
const cannonLamps = new Set(fixtures.filter((f) => f.groupId === "compressorsLight").map((f) => f.id));
for (const r of R) {
  const g = G.find((x) => x.id === r.groupId);
  if (!g) throw new Error(`unknown group ${r.groupId} (${r.name})`);
  if (g.memberFixtureIds.some((id) => cannonLamps.has(id))) throw new Error(`a new pattern touches the blast lamps: ${r.name}`);
}
const recipes = [...R.filter((r) => r && r.groupId && r.duration > 0), ...KEPT];

const markers = [[0, "Intro · the portrait in light"], ...COPIES.map((cp) => [r2(cp.to), cp.kind === "film" ? `Film ${Math.floor(cp.from / 60)}:${String(Math.floor(cp.from % 60)).padStart(2, "0")}` : `Repeat of film ${Math.floor(cp.from / 60)}:${String(Math.floor(cp.from % 60)).padStart(2, "0")} (matching music)`]), [TAIL, "End · the portrait fades"]]
  .map(([time, name], i) => ({ id: `m${i + 1}`, name, label: name, time, kind: "section", color: "#33e07a" }));

// ─── compile + checks ───────────────────────────────────────────────────────
const items = inventory(fixtures);
const studio = { ...readStudio({}), groups: G, recipes, tempo: src.tempo || [{ time: 0, bpm: r2(BPM) }], markers, layout: {} };
{
  const size = new Map(G.map((g) => [g.id, g.memberFixtureIds.length]));
  const tally = new Map();
  for (const r of recipes) { const k = r.name.replace(/ \(repeat on matching music\)/, "").replace(/ · lamps$/, "").split(" · ")[0] + (/repeat/.test(r.name) ? " [fill]" : ""); tally.set(k, (tally.get(k) || 0) + (size.get(r.groupId) || 0) * Math.max(1, r.effect === "curve" ? 1 : 1)); }
  const total = [...tally.values()].reduce((a, b) => a + b, 0);
  console.log("estimated clips", total, [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${k}: ${v}`).join(" | "));
}
const { clips, issues } = compileStudio(studio, items);
if (issues.length) { console.log("issues:", issues.slice(0, 12)); throw new Error("compile issues"); }
let worst = 0, worstAt = "";
for (const c of clips) {
  if (c.type !== "motion_angle" || !c.keys) continue;
  for (let k = 2; k < c.keys.length; k += 2) {
    const dt = c.keys[k] - c.keys[k - 2];
    if (dt <= 0) continue;
    const rate = (0.9 * Math.abs(c.keys[k + 1] - c.keys[k - 1])) / dt;
    if (rate > worst) { worst = rate; worstAt = `${c.name} @ ${r2(c.startTime + c.keys[k])} s`; }
  }
}
if (worst > 88 * 1.05) throw new Error(`swing faster than the 88°/s drive: ${Math.round(worst)}°/s (${worstAt})`);
// The blasts must compile to exactly the same clips as in the source.
const keptIds = new Set(KEPT.map((r) => r.id));
const srcAir = (proj.programmer.timelineClips || []).filter((c) => keptIds.has(c.studioRecipeId));
const newAir = clips.filter((c) => keptIds.has(c.studioRecipeId));
if (clips.some((c) => cannonLamps.has(c.fixtureId) && !keptIds.has(c.studioRecipeId))) throw new Error("a new pattern drives a cannon lamp");
const sig = (list) => JSON.stringify(list.map((c) => [c.fixtureId, c.type, r2(c.startTime), r2(c.duration), c.value ?? null, (c.keys || []).map(r2), c.color || null]).sort((x, y) => (JSON.stringify(x) < JSON.stringify(y) ? -1 : 1)));
const blastSame = sig(srcAir) === sig(newAir);
if (!blastSame) {
  const a = JSON.parse(sig(srcAir)), b = JSON.parse(sig(newAir));
  console.log("blast clips: source", a.length, "new", b.length);
  const sa = new Set(a.map((x) => JSON.stringify(x))), sb = new Set(b.map((x) => JSON.stringify(x)));
  console.log("only in source:", [...sa].filter((x) => !sb.has(x)).slice(0, 4));
  console.log("only in new:", [...sb].filter((x) => !sa.has(x)).slice(0, 4));
}
console.log("placed:\n  " + placed.join("\n  "));
console.log("fastest swing", Math.round(worst), "°/s", worstAt, "· blast clips", newAir.length, "identical to source:", blastSame);
if (!blastSame) throw new Error("the blast clips changed");
console.log("groups", G.length, "patterns", recipes.length, `(new ${R.length}, blast kept ${KEPT.length})`, "clips", clips.length, "camera keys", cameraKeys.length);

// ─── write the project ──────────────────────────────────────────────────────
const byTrack = new Map();
for (const c of clips) (byTrack.get(c.trackId) || byTrack.set(c.trackId, []).get(c.trackId)).push(c);
proj.timelineTracks = items.flatMap((it) => (it.tracks || []).map((t) => ({ id: t.id, fixtureId: it.id, deviceId: it.id, label: `${it.label} · ${String(t.type).replace(/_/g, " ")}`,
  type: t.type, color: t.color || "#33e07a", muted: false, solo: false, clips: byTrack.get(t.id) || [] })));
const name = "Odaa & Gadaa · 3Obsa — the Depence film (F1)";
const now = new Date().toISOString();
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], audioDuration: END, patternDefinitions: [{ id: "odaa-3obsa-depence-f1", name, duration: END }] };
proj.show = { ...proj.show, id: "aquaflow-odaa-3obsa-depence-f1", name, bpm: r2(BPM), duration: END, loop: false };
proj.project = { ...proj.project, name, modifiedAt: now };
proj.render = { ...proj.render, environment: "night", cameraMode: "animated", activeCameraView: null, studioLook: true, studioMist: false,
  cameraTrack: { enabled: true, keys: cameraKeys },
  cameraViews: [
    { id: "front", name: "Front · as the film", position: P(CX, -30, 13), target: P(CX, CY, 6), fov: 50 },
    { id: "low", name: "Low front · the arcs", position: P(CX, -22, 3.5), target: P(CX, CY, 9), fov: 58 },
    { id: "top", name: "Top · the portrait", position: P(CX, 1, 46), target: P(CX, CY, 0), fov: 52 },
  ] };
proj.savedAt = now;
const entries = [{ name: "project.aqua", data: JSON.stringify(proj) }, { name: "manifest.json", data: JSON.stringify(proj.assetManifest || {}, null, 2) }];
for (const [k, v] of zip) if (k.startsWith("assets/")) entries.push({ name: k, data: v });
entries.push({ name: "design-notes.txt", data: [
  name, "",
  "Rebuilt from the LuxuryCon Depence R4 film of this fountain (F1, 151.8 s). The film's soundtrack is an edit of this song;",
  "each film section is placed where its music is: " + placed.join("; ") + ".",
  "Song stretches the film does not show repeat the film's choreography from the most similar music (marked 'repeat on matching music').",
  "Image projections on the water screen are left out. Air blasts: unchanged from the source file (" + KEPT.length + " patterns).",
  `Sun-ray jets raised to 16 m for the film's tall shooters. Fastest 1D swing ${Math.round(worst)} deg/s (drive limit 88).`,
  `${recipes.length} editable patterns, ${clips.length} clips. Simulated concept, not commissioned hardware.`].join("\n") });
fs.writeFileSync(out, createZip(entries));
console.log(`→ ${out} · ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
