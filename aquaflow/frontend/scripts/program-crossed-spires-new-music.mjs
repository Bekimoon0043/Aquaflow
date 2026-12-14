// Crossed Spires Roundabout — the full show for the "New music" song, made only from AquaFlow's
// own ready-made looks (the pattern shelf), each one a water pattern with its lights, exactly as
// they are added by hand in Show Studio.
//   vite-node program-crossed-spires-new-music.mjs <project.aquapkg> <analysis.json> <bars.json> <envelope.json> <out.aquapkg>
// <project.aquapkg>  the project with the song (blank-crossed-spires-music.mjs, or a copy saved in
//                    the app); its model, song, fixtures, groups and settings are kept
// <analysis.json>    analyze-song.py (bars, tempo);  <bars.json> / <envelope.json>: analyze-song-bars.py
//
// The song is read as music, not as a row of beats. It has three rounds of
//   calm part (no bass, the melody alone)  →  sung chorus  →  bass groove (the dance part)
// with a call or a drop into every chorus and a longer last chorus. Every kind of part has its
// own family of looks and colours, and comes back each round a step bigger, so the chorus is
// recognised when it returns:
//   calm      slow shapes that follow the melody's loudness · cool colours
//   build     the last bars of a calm part: a wave that grows · colours warming to white
//   call      the bar before chorus A: a tidal bore runs round the ring
//   drop      the first bar of chorus B: every jet at once, to the top
//   chorus    tall rolling / travelling waves at 6 to 6.5 m · lava colours
//   groove    looks that step with the bar (one-two, heartbeat, pairs …) · two-colour light
// Water is commanded early by its flight time, so the top of a jet is seen on the bar line.
import fs from "node:fs";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { compileStudio, inventory, readStudio } from "/src/show/showModel.js";
import { poolCenter } from "/src/engineering/geometryContract.js";
import { lookList, lookRecipes } from "/src/show/patterns/looks.js";
import { layerFromLook } from "/src/show/patterns/layers.js";
import { visibleLead } from "/src/components/preview/waterPhysics.js";

const [srcPath, analysisPath, barsPath, envPath, out] = process.argv.slice(2);
const files = readZip(new Uint8Array(fs.readFileSync(srcPath)));
const proj = JSON.parse(zipText(files.get("project.aqua")));
const A = JSON.parse(fs.readFileSync(analysisPath, "utf8"));
const ENV = JSON.parse(fs.readFileSync(envPath, "utf8"));
const BARS = JSON.parse(fs.readFileSync(barsPath, "utf8")).rows.map((r) => r.t);
const r3 = (v) => Math.round(v * 1000) / 1000;
const END = A.duration, BAR = 4 * A.beatPeriod, BEAT = A.beatPeriod;
/** Time of a bar line; fractions lie between two bar lines. */
const T = (bar) => { const k = Math.min(BARS.length - 1, Math.floor(bar)), next = BARS[k + 1] ?? BARS[k] + BAR; return BARS[k] + (bar - k) * (next - BARS[k]); };

const e = proj.engineering, fixtures = e.fixtures;
const items = inventory(fixtures, e.site_models, poolCenter(e.geometry, e.params, e.pool_type));
const old = proj.programmer.studio;
const RING = old.groups.find((g) => g.id === "group-ring"), LAMPS = old.groups.find((g) => g.id === "group-ring-lights");
if (!RING || !LAMPS) throw new Error("The project needs the groups group-ring and group-ring-lights.");
const JET_M = Math.max(...fixtures.filter((f) => RING.memberFixtureIds.includes(f.id)).map((f) => Number(f.engineering?.jetHeightM) || 0));
if (!(JET_M > 0)) throw new Error("The ring's jets have no design height.");
const target = { ...RING, count: RING.memberFixtureIds.length, line: false }, lights = { ...LAMPS, count: LAMPS.memberFixtureIds.length, line: false };
const LOOKS = new Map(lookList(readStudio({})).map((l) => [l.id, l]));
/** Seconds from the valve command to the top of a jet at `level` %. */
const flight = (level) => visibleLead(JET_M * level / 100);

// ── Light colours ──────────────────────────────────────────────────────────────
const height = (...colors) => ({ colorMode: "height", colors, color: colors.at(-1) });     // low water → high water
const run = (bars, ...colors) => ({ colorMode: "run", colors, color: colors[0], rainbowPeriod: r3(bars * BAR) });
const swap = (bars, ...colors) => ({ colorMode: "alternate", colors, color: colors[0], rainbowPeriod: r3(bars * BAR) });
const fade = (...colors) => ({ colorMode: "fade", colors, color: colors.at(-1), once: true }); // one pass, first → last colour
// Deep, pure colours: bright warm light on white water turns pale in the 3D view, so the palettes
// stay away from yellow and white except where a drop should flash.
const C = {
  lava: height("#d40000", "#ff2200", "#ff6a00"), ember: height("#7a0000", "#ff1a00", "#ff5a00"), gold: height("#ff2a00", "#ff7a00", "#ffb000"),
  white: height("#ff5a00", "#ffc070", "#ffffff"), rose: height("#a00050", "#ff1060", "#ff7a30"), magma: height("#5a00c0", "#ff0a50", "#ff8a00"),
  ocean: height("#0a1aff", "#0aa0ff", "#3bffe0"), dusk: height("#2a00a0", "#8a2be2", "#ff4ad8"), aurora: height("#3a00a0", "#00c8a0", "#40ff70"),
  forest: height("#006a10", "#30c020", "#ffc020"), ice: height("#0038c8", "#3aa8ff", "#e8f8ff"), sunset: height("#4a0090", "#ff1a7a", "#ff8a20"),
  dawn: height("#1f2aff", "#b04aff", "#ffffff"), tide: height("#0a50ff", "#20e0d0", "#e0ffff"),
};

// ── The score ──────────────────────────────────────────────────────────────────
// [look, from bar, { part, name, field, light, lead, hit, follow, layer }]. A block runs to the next one.
//   field    changes to the look's settings; `bars` = its period in bars
//   lead     seconds the block starts before its bar line (default: one beat)
//   hit      the phase (0..1) of the look's cycle that must be seen on the bar line
//   follow   the water follows the melody's loudness; the number is what is left in the pauses
const MELODY = 0.55;
const rolling = (low, high, lowFar, highFar) => ({ low, high, lowFar, highFar, stairs: 6, crests: 1.67 });
const SCORE = [
  // Opening: near silence, then a drum fill in the second half of bar 1 brings the band in.
  ["slow-bloom", "start", { part: "Opening", field: { seconds: 9.6, low: 0, high: 85, ease: 0.6 }, light: { ...fade("#14003c", "#ff2a00", "#ff9a00"), low: 12, high: 80 } }],
  ["water-wall", 1.5, { part: "Opening", name: "Water wall — the drums come in", field: { bars: 1, low: 8, high: 92, ease: 0.3 }, hit: 0.08, light: { ...C.gold, low: 15 } }],
  // The band sets the groove (no singing yet): the rolling wave is the show's main figure.
  ["rolling", 2, { part: "Groove in", field: { bars: 3, ...rolling(22, 52, 42, 92) }, light: C.lava }],
  ["travelling", 5, { part: "Groove in", field: { bars: 2, crests: 4, low: 28, high: 92 }, light: run(4, "#ff2200", "#ff8a00", "#ff0a8a") }],
  // Verse 1: the voice enters; two waves answer each other.
  ["crossing", 8, { part: "Verse", field: { bars: 4, crests: 2, width: 0.12, low: 22, high: 95 }, light: C.gold }],
  ["sets", 11, { part: "Verse", field: { bars: 1, crests: 3, sets: 4, low: 22, high: 95 }, light: C.rose }],
  ["sweep", 13, { part: "Verse", name: "Converge & split — into the calm", field: { bars: 2, width: 0.16, origin: "right", low: 10, high: 93 }, light: { ...fade("#ff7a00", "#8a2be2", "#0a1aff") } }],
  // Calm 1: the melody alone. Lake water in cool colours, then the build and the call.
  ["lake", 14, { part: "Calm 1", field: { bars: 4, crests: 1.5, low: 16, high: 100 }, follow: MELODY, light: { ...C.ocean, low: 22, high: 92 } }],
  ["build-up", 18, { part: "Calm 1", field: { bars: 2, low: 18, high: 100 }, light: C.dawn }],
  ["bore", 20, { part: "Call", name: "Tidal bore — the call", field: { bars: 1.4, origin: "tip", low: 10, high: 100, ease: 0.3 }, light: height("#f94a20", "#ff9a20", "#fff0d0") }],
  // Chorus A 1: the rolling wave, tall; then one crest racing round on every bar.
  ["rolling", 21, { part: "Chorus A", field: { bars: 2, ...rolling(38, 72, 55, 100) }, light: C.lava }],
  ["stadium", 24, { part: "Chorus A", field: { bars: 1, width: 0.08, direction: 1, low: 30, high: 100 }, lead: "flight", light: C.gold }],
  // Groove 1: the bass riff: jets step with the bar.
  ["one-two", 27, { part: "Groove", field: { bars: 1, low: 10, high: 92, ease: 0.3 }, hit: 0.5, light: { ...swap(1, "#ff8a00", "#ff0a8a"), low: 10 } }],
  ["heartbeat", 30, { part: "Groove", field: { bars: 1, low: 5, high: 92, ease: 0 }, hit: 0.07, light: { ...C.tide, low: 8 } }],
  // Calm 2: a soloist: one spot of water wanders over the ring; then stones in a pond, and the run up.
  ["spot", 33, { part: "Calm 2", field: { bars: 4, width: 0.36, low: 12, high: 96 }, follow: MELODY, light: { ...C.dusk, low: 14, high: 95 } }],
  ["interference", 37, { part: "Calm 2", field: { bars: 1, crests: 3, low: 15, high: 94 }, light: C.magma }],
  ["saw", 39, { part: "Calm 2", name: "Sawtooth run — up to the drop", field: { bars: 0.72, crests: 0, low: 8, high: 100, ease: 0.2 }, light: height("#8a2be2", "#ff7ad8", "#ffffff") }],
  // Drop 1 + chorus B 1.
  ["centre-shot", 40, { part: "Drop", field: { bars: 2, crests: 0.5, low: 0, high: 100, ease: 0 }, hit: 0.06, light: { ...C.white, low: 4 } }],
  ["travelling", 41, { part: "Chorus B", field: { bars: 1, crests: 3, direction: -1, low: 35, high: 100 }, light: run(3, "#e00000", "#ff5a00", "#ffa000") }],
  ["packet", 44, { part: "Chorus B", field: { bars: 1, crests: 2, sets: 4, low: 25, high: 100 }, light: C.rose }],
  // Groove 2.
  ["standing", 46, { part: "Groove", field: { bars: 1, mode: 3, low: 10, high: 92, ease: 0.3 }, lead: "flight", light: { ...swap(2, "#1fe0c8", "#ff3bd0"), low: 10 } }],
  ["seesaw", 49, { part: "Groove", field: { bars: 1, block: 5, drift: 0, low: 14, high: 92, ease: 0.3 }, lead: "flight", light: { ...swap(2, "#ffa000", "#e00000"), low: 10 } }],
  ["to-middle", 52, { part: "Groove", name: "In to the middle — into the calm", field: { bars: 1, low: 10, high: 93 }, light: { ...fade("#ff7a00", "#00c8a0", "#3a00a0") } }],
  // Calm 3: one long breath going round, in aurora colours.
  ["soft-breath", 53, { part: "Calm 3", field: { bars: 4, crests: 0.5, low: 22, high: 94, ease: 1.5 }, follow: MELODY, light: { ...C.aurora, low: 22, high: 95 } }],
  ["finale", 57, { part: "Calm 3", field: { bars: 2, crests: 3, low: 18, high: 100 }, light: height("#00c8a0", "#40ff70", "#ffffff") }],
  ["bore", 59, { part: "Call", name: "Tidal bore — the call", field: { bars: 1.4, origin: "right", low: 10, high: 100, ease: 0.3 }, light: height("#f94a20", "#ff9a20", "#fff0d0") }],
  // Chorus A 2: the rolling wave again, now with sparkle on top.
  ["rolling", 60, { part: "Chorus A", field: { bars: 2, ...rolling(40, 74, 58, 100) }, layer: ["sparkle", { mix: "max", amount: 100, color: "#ffffff" }], light: C.magma }],
  ["stadium", 63, { part: "Chorus A", field: { bars: 1, width: 0.08, direction: -1, low: 32, high: 100 }, lead: "flight", light: C.lava }],
  // Groove 3.
  ["pairs", 66, { part: "Groove", field: { bars: 1, low: 14, high: 92, ease: 0.3 }, hit: 0.25, light: { ...swap(1, "#ff2a8a", "#3b6cff"), low: 10 } }],
  ["heartbeat2", 69, { part: "Groove", field: { bars: 1, width: 0.12, low: 0, high: 96, ease: 0 }, hit: 0.06, light: { ...swap(2, "#ff0020", "#ff8a00"), low: 6 } }],
  // Calm 4: the ring opens like a flower; then rings spreading over the ground.
  ["slow-bloom", 72, { part: "Calm 4", field: { bars: 4, low: 20, high: 94, ease: 1.5 }, follow: MELODY, light: { ...C.forest, low: 22, high: 95 } }],
  ["ripple", 76, { part: "Calm 4", field: { bars: 1, crests: 1.5, origin: "tip", fadeOut: 0.2, low: 15, high: 94 }, light: C.sunset }],
  ["build-up", 78, { part: "Calm 4", field: { bars: 1.2, low: 15, high: 100, accel: 0.02 }, light: height("#ff2a8a", "#ffb35a", "#ffffff") }],
  // Drop 2 + chorus B 2.
  ["pulse", 79, { part: "Drop", name: "Pulse — the drop", field: { bars: 1, rise: 0.1, low: 0, high: 100, ease: 0 }, hit: 0.1, light: { ...C.white, low: 4 } }],
  ["travelling", 80, { part: "Chorus B", field: { bars: 1, crests: 4, direction: 1, low: 36, high: 100 }, light: run(3, "#e00000", "#ff0a8a", "#ffa000") }],
  ["packet", 83, { part: "Chorus B", field: { bars: 1, crests: 3, sets: 4, low: 28, high: 100 }, light: C.gold }],
  // Groove 4.
  ["threes", 85, { part: "Groove", field: { bars: 1, low: 10, high: 92, ease: 0.3 }, hit: 0.5, light: { ...swap(1, "#20e050", "#ffa000"), low: 10 } }],
  ["zipper", 88, { part: "Groove", field: { bars: 2, crests: 2, width: 0.12, low: 12, high: 94 }, light: { ...swap(2, "#3b6cff", "#ff3bd0"), low: 10 } }],
  ["sweep", 91, { part: "Groove", name: "Converge & split — into the calm", field: { bars: 2, width: 0.16, origin: "left", low: 10, high: 93 }, light: { ...fade("#ff3bd0", "#3aa8ff", "#0038c8") } }],
  // Calm 5: the quietest place of the song: the whole fountain breathes, cold and clear.
  ["swell", 92, { part: "Calm 5", field: { bars: 2, lag: 0.6, low: 14, high: 94, ease: 1.5 }, follow: MELODY, light: { ...C.ice, low: 20, high: 95 } }],
  ["interference", 96, { part: "Calm 5", field: { bars: 1, crests: 3, low: 15, high: 94 }, light: C.dawn }],
  ["bore", 98, { part: "Call", name: "Tidal bore — the call", field: { bars: 1.4, origin: "left", low: 10, high: 100, ease: 0.3 }, light: height("#f94a20", "#ff9a20", "#fff0d0") }],
  // Chorus A 3.
  ["rolling", 99, { part: "Chorus A", field: { bars: 2, ...rolling(42, 76, 60, 100) }, layer: ["sparkle", { mix: "max", amount: 100, color: "#ffffff" }], light: C.lava }],
  ["stadium", 102, { part: "Chorus A", field: { bars: 1, width: 0.09, direction: 1, low: 34, high: 100 }, lead: "flight", light: { colorMode: "rainbow", color: "#ff66cc", rainbowPeriod: r3(3 * BAR) } }],
  // Groove 5.
  ["bounce", 105, { part: "Groove", field: { bars: 2, lag: 1, low: 0, high: 96, ease: 0.3 }, light: { ...swap(2, "#ff8a00", "#10d8c0"), low: 8 } }],
  ["heartbeat", 108, { part: "Groove", field: { bars: 1, low: 5, high: 94, ease: 0 }, hit: 0.07, light: { ...C.tide, low: 8 } }],
  // Calm 6: the lake again, at sunset: the last quiet before the end.
  ["lake", 111, { part: "Calm 6", field: { bars: 4, crests: 1.5, low: 16, high: 100 }, follow: MELODY, light: { ...C.sunset, low: 22, high: 95 } }],
  ["finale", 115, { part: "Calm 6", field: { bars: 2, crests: 2, low: 18, high: 100 }, light: height("#ff2a8a", "#ffb35a", "#ffffff") }],
  ["saw", 117, { part: "Calm 6", name: "Sawtooth run — up to the drop", field: { bars: 0.72, crests: 0, low: 8, high: 100, ease: 0.2 }, light: height("#ff7a00", "#fff1b0", "#ffffff") }],
  // Drop 3 + chorus B 3 + the long last chorus.
  ["pulse", 118, { part: "Drop", name: "Pulse — the drop", field: { bars: 1, rise: 0.1, low: 0, high: 100, ease: 0 }, hit: 0.1, light: { ...C.white, low: 4 } }],
  ["travelling", 119, { part: "Chorus B", field: { bars: 1, crests: 4, direction: -1, low: 38, high: 100 }, layer: ["sparkle", { mix: "max", amount: 100, color: "#ffffff" }], light: run(3, "#e00000", "#ff5a00", "#ffa000") }],
  ["packet", 122, { part: "Chorus B", field: { bars: 1, crests: 3, sets: 4, low: 30, high: 100 }, light: C.magma }],
  ["rolling", 124, { part: "Last chorus", field: { bars: 2, ...rolling(45, 80, 62, 100) }, layer: ["sparkle", { mix: "max", amount: 100, color: "#ffffff" }], light: run(4, "#00c040", "#ffb000", "#ff1030") }],
  ["crossing", 127, { part: "Last chorus", field: { bars: 2, crests: 3, width: 0.12, low: 35, high: 100 }, light: { colorMode: "rainbow", color: "#ff66cc", rainbowPeriod: r3(2 * BAR) } }],
  ["water-wall", 129, { part: "Last chorus", name: "Water wall — the last note", field: { bars: 1.72, low: 0, high: 100, ease: 0 }, hit: 0.08, light: { ...C.white, low: 0 } }],
  ["echo", 130, { part: "Ending", field: { seconds: 3.6, low: 0, high: 92, ease: 0 }, hit: 0.06, light: { ...fade("#ffd36b", "#ff2a8a", "#2a0050"), low: 0, high: 80 } }],
];
const LAST = END - 0.5;
// Lamp levels: at full power the 3D view burns 90 close jets to white; this keeps their colour.
const LIGHT = Number(process.env.LIGHT_SCALE || 0.7);

// ── Blocks → recipes ───────────────────────────────────────────────────────────
const smooth = (values, n) => values.map((_, k) => { let s = 0, c = 0; for (let j = Math.max(0, k - n); j <= Math.min(values.length - 1, k + n); j++) { s += values[j]; c++; } return s / c; });
/** The melody's loudness over a block, 0..1 of its own strongest moments, ten values a second. */
function melody(t0, dur) {
  const at = (t) => ENV.melody[Math.min(ENV.melody.length - 1, Math.max(0, Math.round(t * ENV.rate)))];
  const raw = smooth(Array.from({ length: Math.ceil(dur * 10) + 1 }, (_, k) => at(t0 + k / 10)), 2);
  const top = [...raw].sort((a, b) => a - b)[Math.floor(0.9 * (raw.length - 1))] || 1;
  return raw.map((v) => r3(Math.min(1, v / top)));
}

const starts = SCORE.map(([id, bar, o]) => {
  const look = LOOKS.get(id);
  if (!look) throw new Error(`No look "${id}" on the shelf`);
  const period = o.field.seconds ?? o.field.bars * BAR, high = o.field.highFar ?? o.field.high;
  const rise = flight(high);
  // A stepping look is seen on the bar line: the cycle's hit is commanded one flight time earlier.
  const custom = look.kind === "custom";
  const lead = bar === "start" ? 0 : o.lead === "flight" ? rise : o.hit === undefined ? o.lead ?? BEAT
    : custom ? Math.min(rise + o.hit * period, 3 * BEAT) : Math.max(0, rise - o.hit * period);
  const offset = o.hit !== undefined && custom ? o.hit * period - (lead - rise) : null;
  return { look, o, period, lead, offset, rise, start: bar === "start" ? 0 : r3(T(bar) - lead), bar };
});
const recipes = [], markers = [], report = [];
starts.forEach((b, k) => {
  const { look, o } = b, end = k + 1 < starts.length ? starts[k + 1].start : r3(LAST), duration = r3(end - b.start);
  const { bars, seconds, ...settings } = o.field;
  const field = { ...settings, period: r3(b.period), ...(b.offset !== null ? { offset: r3(((b.offset % b.period) + b.period) % b.period) } : {}) };
  if (o.layer) { field.layers = [layerFromLook(LOOKS.get(o.layer[0]), o.layer[1])]; field.mainAmount = 100; }
  const { once, ...colour } = o.light;
  const light = { low: 18, high: 100, ...colour };
  light.low = Math.round(light.low * LIGHT); light.high = Math.round(light.high * LIGHT);
  // A fade that passes once from the first colour to the last one over the block.
  if (once) light.rainbowPeriod = r3(duration * colour.colors.length / (colour.colors.length - 1) * 1.02);
  const name = o.name || look.name;
  const made = lookRecipes({ ...look, name }, { target, lights, light, start: b.start, duration, field }).recipes;
  for (const r of made) {
    if (r.pattern.role === "water" && o.follow) r.field = { ...r.field, music: { source: "mix", rate: 10, floor: o.follow, values: melody(b.start + b.rise, duration) } };
    r.pattern = { ...r.pattern, part: o.part };
  }
  recipes.push(...made);
  if (k === 0 || starts[k - 1].o.part !== o.part) markers.push({ id: `m${markers.length + 1}`, name: o.part, time: b.bar === "start" ? 0 : r3(T(b.bar)), kind: "section" });
  report.push(`${String(b.bar).padStart(5)}  ${b.start.toFixed(2).padStart(7)} +${duration.toFixed(2).padStart(5)}  ${o.part.padEnd(12)} ${name}`);
});

// ── The camera ─────────────────────────────────────────────────────────────────
// One camera track for the whole song (render.cameraTrack, followed in "animated" camera mode),
// shot like a film of the show: the camera moves all the time but never hurries, it cuts only
// where the music changes part, it goes low and wide for a chorus, steps back on a drop, and in
// three calm parts it comes down to the salt to show the water running over it.
// A point is [bar, radius m, angle °, height m, look-at radius, look-at angle, look-at height, lens °];
// angle 0 is the view from the road, positive to the right. A shot's points are joined by one
// smooth curve; a new shot starts with a cut unless it says `join`.
const SHOTS = [
  { label: "Opening: down from the night sky", ease: "in", pts: [["start", 30, 20, 16, 0, 0, 3.0, 45], [2, 19, 8, 6.5, 0, 0, 3.2, 48], [8, 15, -38, 3.6, 0, 0, 3.4, 50]] },
  { label: "Verse: low, moving along the ring", pts: [[8, 10.5, 55, 1.5, 0, 0, 3.6, 55], [14, 9.5, 20, 2.2, 0, 0, 3.4, 55]] },
  { label: "Calm 1: the water on the salt", pts: [[14, 6.9, 80, 1.5, 5.05, 67, 0.8, 36], [18, 6.9, 56, 1.5, 5.05, 43, 0.8, 36], [19.5, 9.6, 38, 1.7, 2.5, 30, 2.2, 38], [21, 13, 22, 2.4, 0, 0, 3.6, 46]] },
  { label: "Chorus A: from the road, pushing in", pts: [[21, 17, -6, 1.3, 0, 0, 4.6, 58], [24, 12.5, 6, 1.7, 0, 0, 4.8, 58]] },
  { label: "Chorus A: high, going round", pts: [[24, 17, 50, 10, 0, 0, 2.4, 48], [27, 16, 100, 8, 0, 0, 2.6, 48]] },
  { label: "Groove: beside the jets", pts: [[27, 9.6, -60, 2.1, 0, 0, 3.0, 52], [33, 9.6, -128, 2.4, 0, 0, 3.0, 52]] },
  { label: "Calm 2: from above, down to the drop, and back", pts: [[33, 7, 150, 17, 0, 0, 0.8, 50], [37, 9, 100, 12, 0, 0, 1.4, 50], [40, 13.5, 40, 1.7, 0, 0, 4.2, 56],
    [41, 19, 28, 2.6, 0, 0, 4.4, 56], [46, 17, -30, 6, 0, 0, 3.2, 50]] },
  { label: "Groove: the far side", pts: [[46, 10.5, 160, 2.6, 0, 0, 3.2, 52], [53, 10.5, 232, 2.0, 0, 0, 3.2, 52]] },
  { label: "Calm 3: low over the salt", pts: [[53, 6.8, -56, 1.35, 5.6, -88, 0.55, 40], [57, 6.8, -82, 1.35, 5.6, -114, 0.55, 40], [58.5, 8.6, -84, 1.7, 2.6, -90, 2.4, 40], [60, 11, -70, 3.2, 0, 0, 3.8, 48]] },
  { label: "Chorus A: sweeping down", pts: [[60, 22, 120, 12, 0, 0, 3.0, 46], [63, 17, 75, 7, 0, 0, 3.4, 48], [66, 13, 35, 2.6, 0, 0, 4.2, 52]] },
  { label: "Groove: close under the jets", pts: [[66, 7.2, -20, 1.5, 0, 0, 3.6, 62], [72, 7.2, 55, 1.7, 0, 0, 3.6, 62]] },
  { label: "Calm 4: straight down, then to the drop and back", pts: [[72, 2.5, 0, 24, 0, 0, 0, 40], [76, 2.5, 80, 21, 0, 0, 0, 40], [79, 14.5, 150, 1.6, 0, 0, 4.4, 56],
    [80, 19, 158, 5.5, 0, 0, 4.2, 56], [85, 17, 215, 4, 0, 0, 3.2, 50]] },
  { label: "Groove: from the ground", pts: [[85, 15, 18, 0.9, 0, 0, 3.6, 50], [92, 10.5, -8, 1.1, 0, 0, 4.0, 50]] },
  { label: "Calm 5: where the water leaves the volcano", pts: [[92, 7.1, 120, 2.1, 5.3, 112, 0.7, 34], [96, 6.4, 106, 1.35, 5.05, 96, 0.8, 34], [97.5, 8.6, 80, 2.0, 2.5, 76, 2.4, 42], [99, 12, 60, 3.0, 0, 0, 3.8, 48]] },
  { label: "Chorus A: from the road again", pts: [[99, 16, 4, 1.3, 0, 0, 4.8, 58], [102, 11.5, -4, 1.6, 0, 0, 5.0, 58], [105, 13, -30, 5, 0, 0, 3.6, 52]] },
  { label: "Groove: going round", pts: [[105, 11.5, 200, 3, 0, 0, 3.2, 52], [111, 11.5, 290, 3, 0, 0, 3.2, 52]] },
  { label: "Calm 6: stepping back for the end", pts: [[111, 8.8, -50, 2.3, 4.6, -60, 0.9, 40], [115, 13, -30, 4.2, 0, 0, 2.6, 46], [118, 17.5, -4, 1.5, 0, 0, 4.6, 56],
    [119, 13.5, 2, 1.7, 0, 0, 4.8, 56], [124, 16, 60, 6.5, 0, 0, 3.2, 50]] },
  { label: "Last chorus: the big round, and away", ease: "out", pts: [[124, 21, -150, 11, 0, 0, 2.8, 46], [127, 19, -80, 8, 0, 0, 3.0, 48], [130, 18, -8, 3.2, 0, 0, 3.8, 50], ["end", 30, 12, 15, 0, 0, 3.0, 45]] },
];
const CUT_S = 0.04;
const polar = (r, deg, y) => ({ x: r3(r * Math.sin(deg * Math.PI / 180)), y: r3(y), z: r3(-r * Math.cos(deg * Math.PI / 180)) });
/** A smooth curve through the points' values over time (tangents from the neighbours; an eased end has none). */
function curve(times, values, t, { easeIn, easeOut }) {
  let i = 0;
  while (i < times.length - 2 && t >= times[i + 1]) i++;
  const h = times[i + 1] - times[i], u = Math.min(1, Math.max(0, (t - times[i]) / h));
  const slope = (k) => k === 0 ? (easeIn ? 0 : (values[1] - values[0]) / (times[1] - times[0]))
    : k === times.length - 1 ? (easeOut ? 0 : (values[k] - values[k - 1]) / (times[k] - times[k - 1]))
    : (values[k + 1] - values[k - 1]) / (times[k + 1] - times[k - 1]);
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * values[i] + (u3 - 2 * u2 + u) * h * slope(i) + (-2 * u3 + 3 * u2) * values[i + 1] + (u3 - u2) * h * slope(i + 1);
}
const cameraKeys = [];
SHOTS.forEach((shot, s) => {
  const when = (b) => b === "start" ? 0 : b === "end" ? LAST : T(b);
  const times = shot.pts.map((p) => when(p[0])), last = s === SHOTS.length - 1;
  const t0 = times[0], t1 = last ? times.at(-1) : times.at(-1) - CUT_S;
  // One key a bar where the move bends or changes speed; a straight glide needs only a key every 25°.
  const n = shot.pts.length > 2 ? Math.max(2, Math.round((t1 - t0) / BAR)) : Math.max(2, Math.ceil(Math.abs(shot.pts[1][2] - shot.pts[0][2]) / 25));
  const ends = { easeIn: shot.ease === "in", easeOut: shot.ease === "out" };
  for (let k = 0; k <= n; k++) {
    const t = t0 + (t1 - t0) * k / n, at = (c) => curve(times, shot.pts.map((p) => p[c]), Math.min(t, times.at(-1)), ends);
    cameraKeys.push({ id: `cam-${s + 1}-${k}`, t: r3(t), position: polar(at(1), at(2), Math.max(0.6, at(3))), target: polar(at(4), at(5), at(6)), fov: r3(at(7)), roll: 0,
      ease: k === n && !last ? "cut" : "linear", ...(k === 0 ? { label: shot.label } : {}) });
  }
});

const studio = { ...old, recipes, markers, legacyClips: [] };
const { clips, issues } = compileStudio(readStudio({ studio }), items);
if (issues.length) { console.log("issues:", issues.slice(0, 8)); process.exitCode = 1; }

const now = new Date().toISOString();
const NAME = "Crossed Spires Roundabout — Volcano · New music show";
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], patternDefinitions: [], audioDuration: END,
  playback: { ...(proj.programmer.playback || {}), ready: true, startTime: 0, duration: END, loop: false } };
proj.render = { ...proj.render, cameraMode: "animated", cameraTrack: { enabled: true, keys: cameraKeys } };
proj.show = { ...proj.show, id: "aquaflow-crossed-spires-new-music-show", name: NAME, bpm: A.bpm, duration: END, loop: false };
proj.project = { ...proj.project, name: NAME, revision: (proj.project?.revision || 1) + 1, modifiedAt: now };
proj.assetManifest = { ...proj.assetManifest, generatedAt: now, projectPath: out };
proj.savedAt = now;

// Every asset (the model with its running water, the song) is copied byte for byte.
const kept = [...files.keys()].filter((n) => n !== "project.aqua" && n !== "manifest.json");
fs.writeFileSync(out, createZip([
  { name: "project.aqua", data: JSON.stringify(proj) },
  { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) },
  ...kept.map((name) => ({ name, data: files.get(name) })),
]));
console.log(report.join("\n"));
console.log(`camera: ${SHOTS.length} shots, ${cameraKeys.length} keys`);
console.log(`jets ${JET_M} m · flight to the top ${flight(100).toFixed(2)} s · ${recipes.length / 2} patterns · ${clips.length} clips · ${issues.length} issues · ${(fs.statSync(out).size / 1048576).toFixed(1)} MB → ${out}`);
