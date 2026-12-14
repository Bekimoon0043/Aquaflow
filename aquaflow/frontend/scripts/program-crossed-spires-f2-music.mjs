// Crossed Spires Roundabout F2 — the music show: the running ring, the 30 laser jumping jets on
// the six boxes, the 6 air shooters and the volcano's smoke, programmed bar by bar to one song.
//   vite-node program-crossed-spires-f2-music.mjs <f2.aquapkg> <song-with-blasts.m4a> <analysis.json> <blasts.json> <out.aquapkg> [song title]
// <f2.aquapkg>     the F2 design (build-crossed-spires-f2.mjs); only read. Its old 90 s show is replaced.
// <analysis.json>  analyze-song.py (tempo, bar lines); kept in data/crossed-spires-f2-music-analysis.json
// <song-with-blasts.m4a>, <blasts.json>  mix-blast-sound.py: the song with the air blasts mixed in,
//                  and the times they were mixed at (data/crossed-spires-f2-music-blasts.json).
//                  The shooters fire exactly there.
//
// Rules of this show:
//   • No pattern is longer than 8 s: a pattern lasts 1, 2 or 3 bars (2.0 / 4.1 / 6.1 s at 117.5 BPM).
//   • The ring (90 jets) plays the pattern shelf's looks, each with its lights; water is commanded
//     early by its flight time, so a jet's top is seen on the bar line.
//   • A laser jet only switches on and off at full speed (a slower jet falls short of the salt
//     slope), so the boxes play rods, darts, arches and rounds — never a fading wave.
//   • The six air shooters always fire together, 12 m high, at least 6 s apart (the refill time),
//     and the blast is heard in the music at the same moment.
//   • The volcano smokes where the music is quiet and before the big blasts: a ring of fog heads
//     round the sculpture, lit from below in lava colours (added to the design here).
//   • One camera track films the whole song (see "The camera"): it cuts on the music, holds every
//     12 m blast in the frame, and walks under the laser arches at eye height in the quiet parts.
import fs from "node:fs";
import crypto from "node:crypto";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { compileStudio, inventory, newRecipe, readStudio } from "/src/show/showModel.js";
import { poolCenter } from "/src/engineering/geometryContract.js";
import { getDefaultEngineering } from "/src/data/fixtureLibrary.js";
import { lookList, lookRecipes } from "/src/show/patterns/looks.js";
import { layerFromLook } from "/src/show/patterns/layers.js";
import { visibleLead } from "/src/components/preview/waterPhysics.js";
import { sampleCameraTrack } from "/src/components/preview/camera/cameraTrack.js";

const [srcPath, audioPath, analysisPath, blastsPath, out, title = "Afar song"] = process.argv.slice(2);
const files = readZip(new Uint8Array(fs.readFileSync(srcPath)));
const proj = JSON.parse(zipText(files.get("project.aqua")));
const A = JSON.parse(fs.readFileSync(analysisPath, "utf8"));
const BLASTS = JSON.parse(fs.readFileSync(blastsPath, "utf8"));
const r3 = (v) => Math.round(v * 1000) / 1000;
const END = A.duration, BEAT = A.beatPeriod, BAR = 4 * BEAT, BARS = A.bars;
const MAX_PATTERN_S = 8, BLAST_M = 12, REFILL_S = 6, VALVE_S = 0.1;
/** Time of a bar line; fractions lie between two bar lines. */
const T = (bar) => { const k = Math.min(BARS.length - 1, Math.floor(bar)), next = BARS[k + 1] ?? BARS[k] + BAR; return BARS[k] + (bar - k) * (next - BARS[k]); };
const LAST = r3(END - 0.5);

// ── The design: taller air shots, and a lamp under every shooter ───────────────
const e = proj.engineering, fixtures = e.fixtures;
const old = proj.programmer.studio;
const slug = (name) => `group-${name.toLowerCase().replace(/\W+/g, "-").replace(/-$/, "")}`;
const group = (id) => { const g = old.groups.find((x) => x.id === id); if (!g) throw new Error(`The project has no group ${id}.`); return g; };
const RING = group("group-running-jets"), LAMPS = group("group-jet-lights"), LASERS = group("group-laser-jets"),
  LASER_LAMPS = group("group-laser-jet-lights"), AIR = group("group-air-shooters");
const BOXES = [1, 2, 3, 4, 5, 6].map((n) => group(`group-laser-box-${n}`));

const AIR_LAMP = "light_uw_rgbw_72w", airLamps = [];
for (const id of AIR.memberFixtureIds) {
  const f = fixtures.find((x) => x.id === id), r = Math.hypot(f.x, f.y), n = id.split("-")[1];
  f.engineering = { ...f.engineering, jetHeightM: BLAST_M, reachM: BLAST_M };
  if (fixtures.some((x) => x.id === `${id}-light`)) { airLamps.push(`${id}-light`); continue; }
  fixtures.push({ id: `${id}-light`, type: AIR_LAMP, label: `Light · air shooter ${n}`, x: r3(f.x * (r - 0.14) / r), y: r3(f.y * (r - 0.14) / r), z: f.z,
    rotation: 0, visible: true, zone: f.zone, engineering: { ...getDefaultEngineering(AIR_LAMP), pairedNozzleId: id, defaultColor: "#ffffff",
      mountHeightM: f.engineering.mountHeightM, aimDeg: 0, aimAzimuthDeg: 0 } });
  airLamps.push(`${id}-light`);
}
if (!e.groups.some((g) => g.name === "Air shooter lights")) e.groups.push({ id: slug("Air shooter lights"), uuid: slug("Air shooter lights"), owner: "model", name: "Air shooter lights", members: airLamps });

// ── The design: volcano smoke ──────────────────────────────────────────────────
// 12 high-pressure fog heads on r 2.95, between the plinth (corners at r 2.83) and the air shooters
// (r 3.3), each with a lamp under it. A head carries 10 fog nozzles (0.15 mm, 70 bar), so the
// ring takes 10.6 L/min: inside the 11 L/min of one 2.2 kW fog pump. The cloud is drawn about 6 m
// high (what the draught of the jets and still air allow; wind will lay it over).
const FOG = "nozzle_fog_highpressure", FOG_LAMP = "light_uw_rgb_36w", FOG_PUMP = "pump_high_pressure_mist_2_2kw";
const FOG_R = 2.95, FOG_HEADS = 12, FOG_NOZZLES = 10, CLOUD_M = 6, LAVA = "#ff3a00";
const fogHeads = [], fogLamps = [];
{
  const base = getDefaultEngineering(FOG), share = FOG_NOZZLES / base.orificeCount, like = fixtures.find((x) => x.id === AIR.memberFixtureIds[0]);
  for (let k = 0; k < FOG_HEADS; k++) {
    const a = (15 + 30 * k) * Math.PI / 180, id = `fog-${String(k + 1).padStart(2, "0")}`, at = (r) => ({ x: r3(r * Math.cos(a)), y: r3(r * Math.sin(a)) });
    fogHeads.push(id); fogLamps.push(`${id}-light`);
    if (fixtures.some((x) => x.id === id)) continue;
    fixtures.push({ id, type: FOG, label: `Fog head ${k + 1}`, ...at(FOG_R), z: like.z, rotation: 0, visible: true, zone: like.zone, groupId: "volcano-smoke",
      engineering: { ...base, orificeCount: FOG_NOZZLES, flowLpm: r3(base.flowLpm * share), kFactor: r3(base.kFactor * share), jetHeightM: CLOUD_M,
        mountHeightM: like.engineering.mountHeightM, support: "none", pumpId: "pump-fog", designStatus: "Concept — verify with the supplier" } });
    fixtures.push({ id: `${id}-light`, type: FOG_LAMP, label: `Light · fog head ${k + 1}`, ...at(FOG_R - 0.12), z: like.z, rotation: 0, visible: true, zone: like.zone,
      engineering: { ...getDefaultEngineering(FOG_LAMP), pairedNozzleId: id, defaultColor: LAVA, mountHeightM: like.engineering.mountHeightM, aimDeg: 0, aimAzimuthDeg: 0 } });
  }
  const flow = r3(FOG_HEADS * base.flowLpm * share), pump = getDefaultEngineering(FOG_PUMP);
  if (flow > pump.flowLpm) throw new Error(`The fog ring needs ${flow} L/min; the pump gives ${pump.flowLpm}.`);
  if (!fixtures.some((x) => x.id === "pump-fog")) fixtures.push({ id: "pump-fog", type: FOG_PUMP, label: "Fog pump (70 bar)", x: 0, y: -9.9, z: 0, rotation: 0, visible: true,
    zone: "plant-room", groupId: "pumps", engineering: { ...pump, servesFixtureIds: fogHeads, designFlowLpm: flow, designPressureBar: base.pressureBar } });
  for (const [name, members] of [["Fog heads", fogHeads], ["Fog lights", fogLamps]])
    if (!e.groups.some((g) => g.name === name)) e.groups.push({ id: slug(name), uuid: slug(name), owner: "model", name, members });
  const pumps = e.groups.find((g) => g.name === "Pumps");
  if (pumps && !pumps.members.includes("pump-fog")) pumps.members.push("pump-fog");
}

// Groups the laser patterns need: every other box, and the middle / inner / outer jets of all boxes.
const boxJets = (pick) => BOXES.flatMap((b, k) => b.memberFixtureIds.filter((_, j) => pick(k, j)));
const EXTRA = [
  { name: "Air shooter lights", memberFixtureIds: airLamps, color: "#ffffff" },
  { name: "Volcano smoke", memberFixtureIds: fogHeads, color: "#d8ffff" },
  { name: "Volcano smoke lights", memberFixtureIds: fogLamps, color: LAVA },
  { name: "Laser boxes 1 3 5", memberFixtureIds: boxJets((k) => k % 2 === 0), color: "#2fe0c0" },
  { name: "Laser boxes 2 4 6", memberFixtureIds: boxJets((k) => k % 2 === 1), color: "#ffd21f" },
  { name: "Laser middle jets", memberFixtureIds: boxJets((_, j) => j === 2), color: "#8dff3a" },
  { name: "Laser inner jets", memberFixtureIds: boxJets((_, j) => j === 1 || j === 3), color: "#8dff3a" },
  { name: "Laser outer jets", memberFixtureIds: boxJets((_, j) => j === 0 || j === 4), color: "#8dff3a" },
  // The boxes' lamps in three sets of opposite boxes, so three colours stand round the roundabout.
  ...[[1, 4], [2, 5], [3, 6]].map((pair) => ({ name: `Laser lights boxes ${pair.join(" ")}`, color: "#ffd21f",
    memberFixtureIds: LASER_LAMPS.memberFixtureIds.filter((id) => pair.some((b) => id.startsWith(`laser-${b}-`))) })),
].map((g) => ({ id: slug(g.name), orderMode: "engineering", ...g }));
const groups = [...old.groups.filter((g) => !EXTRA.some((x) => x.id === g.id)), ...EXTRA];
const G = Object.fromEntries(EXTRA.map((g) => [g.name, g]));

const items = inventory(fixtures, e.site_models, poolCenter(e.geometry, e.params, e.pool_type));
const JET_M = Math.max(...fixtures.filter((f) => RING.memberFixtureIds.includes(f.id)).map((f) => Number(f.engineering?.jetHeightM) || 0));
const sized = (g) => ({ ...g, count: g.memberFixtureIds.length, line: false });
const LOOKS = new Map(lookList(readStudio({})).map((l) => [l.id, l]));
/** Seconds from the valve command to the top of a ring jet at `level` %. */
const flight = (level) => visibleLead(JET_M * level / 100);

// ── Light colours ──────────────────────────────────────────────────────────────
const height = (...colors) => ({ colorMode: "height", colors, color: colors.at(-1) });      // low water → high water
const run = (bars, ...colors) => ({ colorMode: "run", colors, color: colors[0], rainbowPeriod: r3(bars * BAR) });      // colours travel round
const swap = (bars, ...colors) => ({ colorMode: "alternate", colors, color: colors[0], rainbowPeriod: r3(bars * BAR) }); // neighbours trade colours
const fade = (...colors) => ({ colorMode: "fade", colors, color: colors.at(-1), once: true }); // one pass, first → last colour
const rainbow = (bars) => ({ colorMode: "rainbow", color: "#ff66cc", rainbowPeriod: r3(bars * BAR) });
// Deep, pure colours: bright warm light on white water turns pale in the 3D view, so the palettes
// stay away from yellow and white except where a hit should flash.
const C = {
  lava: height("#d40000", "#ff2200", "#ff6a00"), gold: height("#ff2a00", "#ff7a00", "#ffb000"), white: height("#ff5a00", "#ffc070", "#ffffff"),
  rose: height("#a00050", "#ff1060", "#ff7a30"), magma: height("#5a00c0", "#ff0a50", "#ff8a00"), ocean: height("#0a1aff", "#0aa0ff", "#3bffe0"),
  dusk: height("#2a00a0", "#8a2be2", "#ff4ad8"), aurora: height("#3a00a0", "#00c8a0", "#40ff70"), forest: height("#006a10", "#30c020", "#ffc020"),
  ice: height("#0038c8", "#3aa8ff", "#e8f8ff"), sunset: height("#4a0090", "#ff1a7a", "#ff8a20"), dawn: height("#1f2aff", "#b04aff", "#ffffff"),
  tide: height("#0a50ff", "#20e0d0", "#e0ffff"),
};
const FLAG = ["#00c040", "#ffb000", "#ff1030"];       // green, gold, red: the last choruses

// ── The ring's score ───────────────────────────────────────────────────────────
// [look, from bar, { part, name, field, light, lead, hit, layer }]. A block runs to the next one.
//   part     a new part of the song starts here (a marker on the timeline)
//   field    changes to the look's settings; `bars` = its period in bars
//   lead     seconds the block starts before its bar line (default: one beat)
//   hit      the phase (0..1) of the look's cycle that must be seen on the bar line
const rolling = (low, high, lowFar, highFar) => ({ low, high, lowFar, highFar, stairs: 6, crests: 1.67 });
const SPARKLE = ["sparkle", { mix: "max", amount: 100, color: "#ffffff" }];
const RING_SCORE = [
  // Intro: the bass alone. The ring opens like a flower in the dark.
  ["slow-bloom", "start", { part: "Intro", field: { seconds: 7, low: 0, high: 92, ease: 0.6 }, light: { ...fade("#14003c", "#5a00c0", "#ff2a00"), low: 12, high: 85 } }],
  ["from-middle", 2, { field: { bars: 1, low: 20, high: 92 }, light: C.dusk }],
  // The band comes in: first blast.
  ["water-wall", 4, { part: "The band comes in", name: "Water wall — the band comes in", field: { bars: 2, low: 8, high: 100, ease: 0.3 }, hit: 0.08, light: { ...C.white, low: 15 } }],
  ["travelling", 6, { field: { bars: 1, crests: 3, low: 30, high: 95 }, light: run(2, "#ff2200", "#ff8a00", "#ff0a8a") }],
  // Verse 1: the voice. Waves that answer each other.
  ["crossing", 8, { part: "Verse 1", field: { bars: 2, crests: 2, width: 0.12, low: 22, high: 95 }, light: C.gold }],
  ["sets", 11, { field: { bars: 1, crests: 3, sets: 4, low: 22, high: 95 }, light: C.rose }],
  ["one-two", 14, { field: { bars: 1, low: 10, high: 92, ease: 0.3 }, hit: 0.5, light: { ...swap(1, "#ff8a00", "#ff0a8a"), low: 10 } }],
  ["rolling", 17, { field: { bars: 1, ...rolling(25, 55, 45, 95) }, light: C.lava }],
  // Turn: the band thins out, then runs up to the second blast.
  ["seesaw", 19, { part: "Turn", field: { bars: 1, block: 5, drift: 0, low: 14, high: 92, ease: 0.3 }, lead: "flight", light: { ...swap(2, "#ffa000", "#e00000"), low: 10 } }],
  ["build-up", 21, { field: { bars: 1, low: 15, high: 100, accel: 0.02 }, light: height("#ff2a8a", "#ffb35a", "#ffffff") }],
  ["pulse", 23, { part: "Refrain", name: "Pulse — with the blast", field: { bars: 1, rise: 0.1, low: 0, high: 100, ease: 0 }, hit: 0.1, light: { ...C.white, low: 4 } }],
  ["stadium", 25, { field: { bars: 1, width: 0.08, direction: 1, low: 30, high: 100 }, lead: "flight", light: C.gold }],
  // Instrumental: the melody instrument leads. Lighter figures, cooler colours.
  ["ping-pong", 27, { part: "Instrumental", field: { bars: 1.5, low: 14, high: 94 }, light: C.ocean }],
  ["threes", 30, { field: { bars: 1, low: 10, high: 92, ease: 0.3 }, hit: 0.5, light: { ...swap(1, "#20e050", "#ffa000"), low: 10 } }],
  ["zipper", 32, { field: { bars: 1.5, crests: 2, width: 0.12, low: 12, high: 94 }, light: { ...swap(2, "#3b6cff", "#ff3bd0"), low: 10 } }],
  ["sweep", 35, { field: { bars: 1.5, width: 0.16, origin: "right", low: 10, high: 93 }, light: fade("#ff3bd0", "#8a2be2", "#0a1aff") }],
  // The bass alone again: the ring beats with it, then one run up to the chorus.
  ["heartbeat", 37, { part: "Bass alone", field: { bars: 1, low: 5, high: 92, ease: 0 }, hit: 0.07, light: { ...C.tide, low: 8 } }],
  ["bounce", 39, { field: { bars: 2, lag: 1, low: 0, high: 96, ease: 0.3 }, light: { ...swap(2, "#ff8a00", "#10d8c0"), low: 8 } }],
  ["saw", 41, { name: "Sawtooth run — up to the chorus", field: { bars: 0.72, crests: 0, low: 8, high: 100, ease: 0.2 }, light: height("#8a2be2", "#ff7ad8", "#ffffff") }],
  // Chorus 1: the rolling wave, tall, with sparkle; blasts on its first and fourth bar.
  ["rolling", 42, { part: "Chorus 1", field: { bars: 1.5, ...rolling(40, 74, 58, 100) }, layer: SPARKLE, light: C.lava }],
  ["travelling", 45, { field: { bars: 1, crests: 4, direction: -1, low: 36, high: 100 }, light: run(3, "#e00000", "#ff5a00", "#ffa000") }],
  // Verse 2.
  ["from-middle", 48, { part: "Verse 2", field: { bars: 1, low: 15, high: 93 }, light: C.sunset }],
  ["crossing", 51, { field: { bars: 2, crests: 3, width: 0.12, low: 22, high: 95 }, light: C.gold }],
  ["pairs", 54, { field: { bars: 1, low: 14, high: 92, ease: 0.3 }, hit: 0.25, light: { ...swap(1, "#ff2a8a", "#3b6cff"), low: 10 } }],
  // Break: no voice. Rings over cold water, then the build.
  ["ripple", 56, { part: "Break", field: { bars: 1, crests: 1.5, origin: "tip", fadeOut: 0.2, low: 15, high: 94 }, light: C.ice }],
  ["finale", 58, { field: { bars: 1.5, crests: 3, low: 18, high: 100 }, light: height("#00c8a0", "#40ff70", "#ffffff") }],
  // The band returns: shots from the middle with the blast.
  ["centre-shot", 60, { part: "Refrain 2", field: { bars: 1, crests: 0.5, low: 0, high: 100, ease: 0 }, hit: 0.06, light: { ...C.white, low: 4 } }],
  ["sets", 62, { field: { bars: 1, crests: 3, sets: 4, low: 25, high: 100 }, light: C.magma }],
  ["rolling", 65, { field: { bars: 1.5, ...rolling(40, 74, 58, 100) }, layer: SPARKLE, light: C.magma }],
  ["stadium", 68, { field: { bars: 1, width: 0.08, direction: -1, low: 32, high: 100 }, lead: "flight", light: C.lava }],
  // Bass groove: no high instruments. Jets step with the bar in two colours.
  ["one-two", 71, { part: "Bass groove", field: { bars: 1, low: 10, high: 92, ease: 0.3 }, hit: 0.5, light: { ...swap(1, "#1fe0c8", "#ff3bd0"), low: 10 } }],
  ["heartbeat2", 74, { field: { bars: 1, width: 0.12, low: 0, high: 96, ease: 0 }, hit: 0.06, light: { ...swap(2, "#ff0020", "#ff8a00"), low: 6 } }],
  ["leap-frog", 77, { field: { bars: 1, low: 0, high: 95, ease: 0 }, hit: 0.5, light: { ...swap(1, "#3b6cff", "#40ff70"), low: 8 } }],
  // The call (a fill without bass), then the long sung part.
  ["bore", 79, { part: "Call", name: "Tidal bore — the call", field: { bars: 1.4, origin: "tip", low: 10, high: 100, ease: 0.3 }, light: height("#f94a20", "#ff9a20", "#fff0d0") }],
  ["travelling", 80, { part: "Song", field: { bars: 1, crests: 3, direction: 1, low: 35, high: 100 }, light: run(3, "#e00000", "#ff0a8a", "#ffa000") }],
  ["seesaw", 82, { field: { bars: 1, block: 5, drift: 0, low: 14, high: 94, ease: 0.3 }, lead: "flight", light: { ...swap(2, "#ffa000", "#e00000"), low: 10 } }],
  ["rolling", 84, { field: { bars: 1.5, ...rolling(42, 76, 60, 100) }, layer: SPARKLE, light: C.lava }],
  ["water-wall", 87, { name: "Water wall — the crash", field: { bars: 2, low: 8, high: 100, ease: 0.3 }, hit: 0.08, light: { ...C.white, low: 10 } }],
  ["standing", 89, { field: { bars: 1, mode: 4, low: 10, high: 94, ease: 0.3 }, lead: "flight", light: { ...swap(2, "#ff2a8a", "#ffa000"), low: 10 } }],
  ["sweep", 92, { name: "Converge & split — into the calm", field: { bars: 1.5, width: 0.16, origin: "left", low: 10, high: 93 }, light: fade("#ff7a00", "#8a2be2", "#0a1aff") }],
  // Calm: the voice rests. Lake water, then the build to the next blast.
  ["lake", 95, { part: "Calm", field: { bars: 3, crests: 1.5, low: 16, high: 96 }, light: { ...C.ocean, low: 22, high: 92 } }],
  ["build-up", 98, { field: { bars: 1, low: 15, high: 100, accel: 0.02 }, light: C.dawn }],
  // The long middle: every two bars a new figure, a blast at its start and in its middle.
  ["stadium", 100, { part: "Dance", field: { bars: 1, width: 0.09, direction: 1, low: 34, high: 100 }, lead: "flight", light: rainbow(3) }],
  ["pairs", 102, { field: { bars: 1, low: 14, high: 92, ease: 0.3 }, hit: 0.25, light: { ...swap(1, "#ffa000", "#8a2be2"), low: 10 } }],
  ["interference", 105, { field: { bars: 1, crests: 3, low: 15, high: 94 }, light: C.aurora }],
  ["centre-shot", 108, { field: { bars: 1, crests: 0.5, low: 0, high: 100, ease: 0 }, hit: 0.06, light: { ...C.white, low: 4 } }],
  ["two-gaps", 110, { field: { bars: 1.5, low: 8, high: 93 }, light: C.forest }],
  ["packet", 113, { field: { bars: 1, crests: 3, sets: 4, low: 28, high: 100 }, light: C.sunset }],
  ["finale", 116, { field: { bars: 2, crests: 2, low: 18, high: 100 }, light: height("#ff2a8a", "#ffb35a", "#ffffff") }],
  // Chorus 2: the rolling wave comes back, taller.
  ["rolling", 118, { part: "Chorus 2", field: { bars: 1.5, ...rolling(42, 76, 60, 100) }, layer: SPARKLE, light: C.lava }],
  ["travelling", 121, { field: { bars: 1, crests: 4, direction: 1, low: 38, high: 100 }, layer: SPARKLE, light: run(3, "#e00000", "#ff5a00", "#ffa000") }],
  ["bore", 124, { part: "Call", name: "Tidal bore — the call", field: { bars: 1.4, origin: "right", low: 10, high: 100, ease: 0.3 }, light: height("#f94a20", "#ff9a20", "#fff0d0") }],
  ["crossing", 125, { part: "Last song", field: { bars: 2, crests: 3, width: 0.12, low: 35, high: 100 }, light: rainbow(2) }],
  ["sets", 127, { field: { bars: 1, crests: 3, sets: 4, low: 28, high: 100 }, light: C.rose }],
  ["to-middle", 130, { name: "In to the middle — into the calm", field: { bars: 1, low: 10, high: 93 }, light: fade("#ff7a00", "#00c8a0", "#3a00a0") }],
  // Last break: the whole fountain breathes, cold and clear.
  ["swell", 132, { part: "Last break", field: { bars: 1.5, lag: 0.6, low: 14, high: 94, ease: 1 }, light: { ...C.ice, low: 20, high: 95 } }],
  // Finale: green, gold and red.
  ["rolling", 135, { part: "Finale", field: { bars: 1, ...rolling(45, 80, 62, 100) }, layer: SPARKLE, light: run(4, ...FLAG) }],
  ["packet", 137, { field: { bars: 1, crests: 3, sets: 4, low: 30, high: 100 }, light: C.magma }],
  ["crossing", 139, { field: { bars: 1.5, crests: 3, width: 0.12, low: 35, high: 100 }, light: rainbow(2) }],
  ["water-wall", 142, { part: "Ending", name: "Water wall — the last blast", field: { bars: 1.72, low: 0, high: 100, ease: 0 }, hit: 0.08, light: { ...C.white, low: 0 } }],
  ["echo", 144, { field: { seconds: 3.6, low: 0, high: 92, ease: 0 }, hit: 0.06, light: { ...fade("#ffd36b", "#ff2a8a", "#2a0050"), low: 0, high: 80 } }],
];
// Lamp levels: at full power the 3D view burns 90 close jets to white; this keeps their colour.
const LIGHT = Number(process.env.LIGHT_SCALE || 0.7);

const recipes = [], markers = [], report = [];
const ringTarget = sized(RING), ringLamps = sized(LAMPS);
const ringStarts = RING_SCORE.map(([id, bar, o]) => {
  const look = LOOKS.get(id);
  if (!look) throw new Error(`No look "${id}" on the shelf`);
  const period = o.field.seconds ?? o.field.bars * BAR, rise = flight(o.field.highFar ?? o.field.high), custom = look.kind === "custom";
  // A stepping look is seen on the bar line: the cycle's hit is commanded one flight time earlier.
  const lead = bar === "start" ? 0 : o.lead === "flight" ? rise : o.hit === undefined ? o.lead ?? BEAT
    : custom ? Math.min(rise + o.hit * period, 3 * BEAT) : Math.max(0, rise - o.hit * period);
  const offset = o.hit !== undefined && custom ? o.hit * period - (lead - rise) : null;
  return { look, o, period, offset, bar, start: bar === "start" ? 0 : r3(T(bar) - lead) };
});
ringStarts.forEach((b, k) => {
  const { look, o } = b, end = k + 1 < ringStarts.length ? ringStarts[k + 1].start : LAST, duration = r3(end - b.start);
  const { bars, seconds, ...settings } = o.field;
  const field = { ...settings, period: r3(b.period), ...(b.offset !== null ? { offset: r3(((b.offset % b.period) + b.period) % b.period) } : {}) };
  if (o.layer) { field.layers = [layerFromLook(LOOKS.get(o.layer[0]), o.layer[1])]; field.mainAmount = 100; }
  const { once, ...colour } = o.light;
  const light = { low: 18, high: 100, ...colour };
  light.low = Math.round(light.low * LIGHT); light.high = Math.round(light.high * LIGHT);
  // A fade that passes once from the first colour to the last one over the block.
  if (once) light.rainbowPeriod = r3(duration * colour.colors.length / (colour.colors.length - 1) * 1.02);
  const name = o.name || look.name;
  const made = lookRecipes({ ...look, name }, { target: ringTarget, lights: ringLamps, light, start: b.start, duration, field }).recipes;
  for (const r of made) r.pattern = { ...r.pattern, part: "Ring" };
  recipes.push(...made);
  if (o.part) markers.push({ id: `m${markers.length + 1}`, name: o.part, time: b.bar === "start" ? 0 : r3(T(b.bar)), kind: "section" });
  report.push(`${String(b.bar).padStart(5)}  ${b.start.toFixed(2).padStart(7)} +${duration.toFixed(2).padStart(5)}  ring   ${name}`);
});

// ── The laser boxes' score ─────────────────────────────────────────────────────
// [figure, from bar, lamp colours, options]. A block runs to the next one. Every figure only
// switches the jets on and off:
//   open    the arches come on one after another round the boxes, and stay
//   stand   all 30 arches stand
//   rods    every jet throws a rod of water on every second beat
//   darts   every jet throws a short dart on every beat
//   glitter single rods leap here and there
//   canon   the boxes fire in turn round the roundabout, one a beat, then all six together
//   duel    boxes 1·3·5 and boxes 2·4·6 answer each other beat by beat
//   fan     on every box the middle arch opens first, then its neighbours, then the outer ones
const TEAL = ["#00c8a0", "#20e0d0", "#3aa8ff"], FIRE = ["#ff2200", "#ff7a00", "#ffb000"], PINK = ["#ff0a8a", "#8a2be2", "#3b6cff"],
  ACID = ["#8dff3a", "#ffd21f", "#2fe0c0"], COLD = ["#0038c8", "#3aa8ff", "#e8f8ff"], WHITE = ["#ffffff", "#ffc070", "#ff5a00"];
const LASER_SCORE = [
  ["open", 0, PINK], ["stand", 2, PINK],
  ["rods", 4, FIRE], ["canon", 6, FIRE],
  ["duel", 8, ACID], ["glitter", 10, TEAL, { cycles: 6 }], ["rods", 12, PINK], ["fan", 14, ACID], ["canon", 17, PINK, { back: true }],
  ["glitter", 19, TEAL, { cycles: 4 }], ["open", 21, WHITE],
  ["rods", 23, WHITE], ["canon", 25, FIRE],
  ["duel", 27, TEAL], ["fan", 29, ACID], ["glitter", 31, PINK, { cycles: 6 }], ["rods", 33, TEAL], ["canon", 35, PINK, { back: true }],
  ["stand", 37, TEAL], ["rods", 39, ACID], ["open", 41, WHITE],
  ["darts", 42, FIRE], ["canon", 45, FIRE],
  ["fan", 48, PINK], ["duel", 50, FIRE], ["glitter", 52, ACID, { cycles: 6 }], ["rods", 54, PINK],
  ["stand", 56, COLD], ["open", 58, COLD, { back: true }],
  ["rods", 60, WHITE], ["canon", 62, PINK],
  ["duel", 65, FIRE], ["glitter", 67, FIRE, { cycles: 6 }], ["canon", 69, FIRE, { back: true }],
  ["rods", 71, TEAL], ["duel", 73, FIRE], ["fan", 75, ACID], ["glitter", 77, TEAL, { cycles: 6 }], ["open", 79, WHITE],
  ["rods", 80, FIRE], ["canon", 82, FIRE], ["fan", 84, FIRE], ["rods", 87, WHITE], ["duel", 89, PINK], ["glitter", 91, ACID, { cycles: 6 }], ["canon", 93, PINK, { back: true }],
  ["stand", 95, COLD], ["open", 98, WHITE],
  ["rods", 100, ACID], ["duel", 102, PINK], ["glitter", 104, TEAL, { cycles: 6 }], ["canon", 106, TEAL], ["rods", 108, WHITE], ["fan", 110, PINK],
  ["duel", 112, ACID], ["rods", 114, PINK], ["open", 116, WHITE],
  ["darts", 118, FIRE], ["canon", 121, FIRE],
  ["stand", 124, WHITE], ["duel", 125, FIRE], ["glitter", 127, PINK, { cycles: 6 }], ["canon", 129, ACID, { back: true }], ["rods", 131, TEAL],
  ["stand", 132, COLD],
  ["darts", 135, FLAG], ["duel", 137, FLAG], ["canon", 139, FLAG],
  ["stand", 142, WHITE], ["stand", 144, PINK, { to: 146 }],
];
const rec = (g, name, effect, start, duration, extra = {}) => ({ ...newRecipe(g.id, r3(start)), name, effect, duration: r3(duration),
  cycles: 1, spread: 1, intensity: 100, order: "engineering", color: g.color || "#2fe0c0", attribute: "level", pattern: { part: "Laser boxes" }, ...extra });
const LAMP_SETS = ["1 4", "2 5", "3 6"].map((n) => G[`Laser lights boxes ${n}`]);
const FIGURE = { open: "Arches open round", stand: "Arches stand", rods: "Rods on the beat", darts: "Darts on every beat", glitter: "Rods here and there",
  canon: "Boxes in turn", duel: "Boxes answer each other", fan: "Arches fan open" };
let turn = 0;
LASER_SCORE.forEach(([figure, bar, colors, o = {}], k) => {
  const start = Math.max(0, T(bar) - VALVE_S), end = o.to ? Math.min(LAST, T(o.to)) : k + 1 < LASER_SCORE.length ? T(LASER_SCORE[k + 1][1]) - VALVE_S : LAST;
  const duration = end - start, beats = Math.round(duration / BEAT), name = FIGURE[figure], made = [];
  if (figure === "open") made.push(rec(LASERS, name, "staircase", start, duration, { order: o.back ? "counter-clockwise" : "clockwise" }));
  else if (figure === "stand") made.push(rec(LASERS, name, "static", start, duration));
  else if (figure === "rods") made.push(rec(LASERS, name, "sparkle", start, duration, { spread: 0, cycles: Math.max(1, Math.round(beats / 2)) }));
  else if (figure === "darts") made.push(rec(LASERS, name, "sparkle", start, duration, { spread: 0, cycles: Math.max(1, beats) }));
  else if (figure === "glitter") made.push(rec(LASERS, name, "sparkle", start, duration, { cycles: o.cycles || 6, seed: bar + 1 }));
  else if (figure === "duel") {
    const cycles = Math.max(1, Math.round(beats / 2));
    made.push(rec(G["Laser boxes 1 3 5"], `${name} · 1·3·5`, "sparkle", start, duration, { spread: 0, cycles }));
    made.push(rec(G["Laser boxes 2 4 6"], `${name} · 2·4·6`, "sparkle", start + BEAT, duration - BEAT, { spread: 0, cycles: Math.max(1, cycles - 1) }));
  } else if (figure === "fan") {
    made.push(rec(G["Laser middle jets"], `${name} · middle`, "static", start, duration));
    made.push(rec(G["Laser inner jets"], `${name} · inner`, "static", start + BEAT, duration - BEAT));
    made.push(rec(G["Laser outer jets"], `${name} · outer`, "static", start + 2 * BEAT, duration - 2 * BEAT));
  } else if (figure === "canon") {
    // Eight beats: six boxes one after another, all six on the seventh, a rest on the eighth.
    for (let b = 0; b < beats; b++) {
      const step = b % 8, at = start + b * BEAT;
      if (step < 6) { const n = o.back ? (6 - (turn + step) % 6) % 6 : (turn + step) % 6; made.push(rec(BOXES[n], `${name} · box ${n + 1}`, "static", at, 0.8 * BEAT)); }
      else if (step === 6) made.push(rec(LASERS, `${name} · all six`, "static", at, 1.2 * BEAT));
    }
    turn = (turn + 2) % 6;
  } else throw new Error(`No laser figure "${figure}"`);
  // The boxes' lamps: bright all the time (a rod must be lit the moment it leaves). Opposite boxes
  // share a colour, and the three colours move one box on with every new pattern.
  const lamps = LAMP_SETS.map((g, n) => rec(g, `${name} · lights`, "static", start, duration, { color: colors[(n + k) % colors.length] }));
  recipes.push(...made, ...lamps);
  report.push(`${String(bar).padStart(5)}  ${start.toFixed(2).padStart(7)} +${duration.toFixed(2).padStart(5)}  laser  ${name}${o.back ? " (back)" : ""}`);
});

// ── The air blasts: all six together ───────────────────────────────────────────
const FLASH = ["#ffffff", "#ffd36b", "#ffffff", "#ff7a00"];
BLASTS.times.forEach((t, k) => {
  if (k && t - BLASTS.times[k - 1] < REFILL_S) throw new Error(`Blasts at ${BLASTS.times[k - 1]} s and ${t} s are less than ${REFILL_S} s apart.`);
  const name = `Air blast ${k + 1} · all six · ${BLAST_M} m`;
  recipes.push({ ...rec(AIR, name, "static", t - VALVE_S, 1.2, { color: "#e8f6ff" }), pattern: { part: "Air blasts" } });
  // The lamps under the shooters come on with the shot and stay on the column while it falls.
  recipes.push({ ...rec(G["Air shooter lights"], `${name} · lights`, "static", t - VALVE_S, 3.4, { color: FLASH[k % FLASH.length] }), pattern: { part: "Air blasts" } });
  report.push(`${String(BLASTS.bars[k]).padStart(5)}  ${(t - VALVE_S).toFixed(2).padStart(7)} + 1.20  air    ${name}`);
});

// ── Volcano smoke ──────────────────────────────────────────────────────────────
// [from bar, to bar]: the fog runs there, in pieces of 2 or 3 bars. It smokes in the quiet places
// and before the big blasts, so the air shots break out of the cloud. The lamps under the fog
// flicker like fire in lava colours, and glow on for a few seconds while the cloud thins out.
const SMOKE = [[0, 4], [19, 23], [37, 42], [56, 60], [77, 80], [95, 100], [114, 118], [131, 135], [142, 146]];
const smokeLamps = sized(G["Volcano smoke lights"]), EMBER = { colorMode: "height", colors: ["#d02800", "#ff5000", "#ff9a00"], color: "#ff9a00" };
const glow = (name, start, duration, low, high) => lookRecipes({ ...LOOKS.get("flame"), name }, { target: smokeLamps, onLamps: true, light: EMBER, start: r3(start), duration: r3(duration),
  field: { low, high, lowFar: low, highFar: high, ease: 0 } }).recipes.map((r) => ({ ...r, pattern: { ...r.pattern, part: "Volcano smoke" } }));
for (const [from, to] of SMOKE) {
  for (let b = from; b < to;) {
    const n = to - b === 3 ? 3 : Math.min(2, to - b), start = b === 0 ? 0 : T(b), end = Math.min(LAST, T(b + n));
    recipes.push({ ...rec(G["Volcano smoke"], "Volcano smoke", "static", start, end - start), pattern: { part: "Volcano smoke" } });
    recipes.push(...glow("Volcano smoke · lava glow", start, end - start, 45, 100));
    report.push(`${String(b).padStart(5)}  ${start.toFixed(2).padStart(7)} +${(end - start).toFixed(2).padStart(5)}  smoke  Volcano smoke`);
    b += n;
  }
  const after = Math.min(6, LAST - T(to));
  if (after > 0.5) recipes.push(...glow("Volcano smoke · glow fades", T(to), after, 15, 60));
}

// ── Compile and check ──────────────────────────────────────────────────────────
const longest = recipes.reduce((a, r) => (r.duration > a.duration ? r : a));
if (longest.duration > MAX_PATTERN_S) throw new Error(`"${longest.name}" at ${longest.start} s lasts ${longest.duration} s: longer than ${MAX_PATTERN_S} s.`);
const studio = { ...old, groups, recipes, markers, tempo: [{ time: 0, bpm: A.bpm }], legacyClips: [] };
const { clips, issues } = compileStudio(readStudio({ studio }), items);
if (issues.length) { console.log("issues:", issues.slice(0, 8)); process.exitCode = 1; }
// A laser jet runs at full speed or not at all.
const laserIds = new Set(LASERS.memberFixtureIds);
const slow = clips.filter((c) => laserIds.has(c.fixtureId) && (c.value < 100 || c.keys || c.fadeIn || c.fadeOut));
if (slow.length) throw new Error(`${slow.length} laser-jet cues are not plain on/off at 100 % (first: ${slow[0].name}).`);
const byTrack = new Map();
for (const c of clips) (byTrack.get(c.trackId) || byTrack.set(c.trackId, []).get(c.trackId)).push(c);
proj.timelineTracks = items.flatMap((it) => (it.tracks || []).map((t) => ({ id: t.id, fixtureId: it.id, deviceId: it.id, label: `${it.label} · ${String(t.type).replace(/_/g, " ")}`,
  type: t.type, color: t.color || "#65d9d0", muted: false, solo: false, clips: byTrack.get(t.id) || [] })));

// ── The camera ─────────────────────────────────────────────────────────────────
// One camera track for the whole song (render.cameraTrack, followed in "animated" camera mode),
// filmed the way a camera crew would film the show:
//   • the camera is always moving, on a crane, a dolly or a slow orbit, and never jerks: inside a
//     shot every value follows one smooth curve;
//   • it cuts only on a bar line where the music changes part, and it cuts ON the air blasts;
//   • every blast is held in the frame from the valve to the top of the 12 m column (checked);
//   • in the quiet parts, when the arches stand and the volcano smokes, it comes down to eye height
//     and walks along the walkway under the laser arches: the water goes over the lens;
//   • it never enters the water, the sculpture or a box (checked).
// A point is [bar, radius m, angle °, height m, look-at radius, look-at angle, look-at height, lens °].
// Angle 0 is the view from the road; the six boxes stand at 30°, 90°, 150° … and the sculpture's
// centre is radius 0. The two spires read as an X from the front and the back (near 0° and 180°)
// and stand one behind the other from the sides, so the wide shots keep to the front and the back. A shot's points are joined by one smooth curve; a new shot starts with a cut.
const EYE = 1.72;         // a person's eye on the walkway (paving at 0.17 m + 1.55 m)
const SHOTS = [
  { label: "Opening: down from the night sky to the road; the first blast", ease: "in",
    pts: [["start", 30, 12, 14, 0, 0, 3.5, 42], [2, 23, 5, 8.5, 0, 0, 4.2, 46], [4, 17.5, -4, 2.2, 0, 0, 5.6, 56], [8, 14.5, -18, 2.0, 0, 0, 5.2, 56]] },
  { label: "Verse 1: dolly behind the boxes, the rods leap away to the volcano", pts: [[8, 12.6, 76, 1.5, 0, 0, 3.8, 52], [14, 12.6, 18, 1.6, 0, 0, 3.8, 52]] },
  { label: "Verse 1: straight down, turning; the boxes fire in turn", pts: [[14, 5.5, 10, 26.5, 0, 0, 0, 48], [19, 5.5, -55, 25, 0, 0, 0, 48]] },
  { label: "Turn: pushing in on the smoking volcano", pts: [[19, 13.5, 142, 3.6, 0, 0, 4.6, 46], [23, 10.6, 120, 3.0, 0, 0, 5.0, 46]] },
  { label: "Refrain: blast, low and wide from the road", pts: [[23, 16.5, 8, 1.4, 0, 0, 6.0, 58], [27, 14.5, 30, 1.8, 0, 0, 5.6, 58]] },
  { label: "Instrumental: beside a box, along its five jets", pts: [[27, 11.2, 77, 1.3, 6.5, 88, 2.2, 50], [32, 9.2, 73, 1.6, 6.2, 90, 2.3, 50]] },
  { label: "Instrumental: crane down round the ring", pts: [[32, 15, -75, 9.5, 0, 0, 2.6, 48], [37, 12.5, -30, 5.5, 0, 0, 3.2, 48]] },
  { label: "Bass alone: walking under the laser arches", pts: [[37, 7.5, -54, EYE, 6.0, -16, 2.6, 62], [42, 7.5, 4, EYE, 6.0, 42, 2.6, 62]] },
  { label: "Chorus 1: blast, crane up and round", pts: [[42, 18, -20, 1.6, 0, 0, 6.2, 58], [45, 17.5, -44, 4.5, 0, 0, 5.8, 56], [48, 16.5, -70, 9, 0, 0, 4.2, 52]] },
  { label: "Verse 2: long lens from far away", pts: [[48, 32, 8, 3.0, 0, 0, 4.6, 22], [52, 32, 19, 4.2, 0, 0, 4.8, 22]] },
  { label: "Verse 2: the rods from the side, over the walkway", pts: [[52, 8.6, 177, 1.5, 7.0, 150, 1.9, 60], [56, 8.4, 170, 1.7, 7.0, 150, 2.0, 60]] },
  { label: "Break: low over the salt, then up and back", pts: [[56, 6.7, -12, 1.25, 2, 0, 2.4, 58], [58, 6.7, 3, 1.3, 2, 0, 2.6, 58], [60, 10.8, 14, 3.4, 0, 0, 4.6, 54]] },
  { label: "Refrain 2: blast, seen from straight above", pts: [[60, 5.5, 180, 26.5, 0, 0, 0, 48], [65, 5.5, 245, 25, 0, 0, 0, 48]] },
  { label: "Refrain 2: blast, low from the far road, going round", pts: [[65, 17, 170, 1.5, 0, 0, 6.2, 58], [71, 15, 228, 3.0, 0, 0, 5.0, 54]] },
  { label: "Bass groove: close round the ring, over the boxes", pts: [[71, 9.4, 118, 4.6, 0, 0, 4.4, 58], [77, 9.4, 162, 4.8, 0, 0, 4.4, 58], [80, 10.6, 184, 6.5, 0, 0, 4.8, 56]] },
  { label: "Song: blast, pushing in from the road", pts: [[80, 19, 205, 1.5, 0, 0, 6.2, 58], [87, 15, 168, 2.4, 0, 0, 5.6, 58]] },
  { label: "Song: the crash, high, sweeping down", pts: [[87, 21, 40, 11, 0, 0, 5.0, 50], [91, 18, 14, 7.5, 0, 0, 4.2, 50], [95, 14.5, -14, 4.2, 0, 0, 3.6, 50]] },
  { label: "Calm: walking under the arches, the other way", pts: [[95, 7.7, 178, EYE, 6.6, 142, 2.5, 62], [100, 7.7, 122, EYE, 6.6, 86, 2.5, 62]] },
  { label: "Dance: blast, a long round on the road", pts: [[100, 18, 35, 2.6, 0, 0, 5.8, 56], [108, 18, -35, 3.4, 0, 0, 5.6, 56]] },
  { label: "Dance: blast, straight down again", pts: [[108, 5.5, 300, 26.5, 0, 0, 0, 48], [114, 5.5, 372, 24.5, 0, 0, 0, 48]] },
  { label: "Dance: in between two boxes, up to the smoke", pts: [[114, 13, 5, 2.0, 0, 0, 4.8, 50], [118, 9.2, -4, 1.8, 0, 0, 5.4, 54]] },
  { label: "Chorus 2: blast, crane up and round the other way", pts: [[118, 17.5, 200, 1.5, 0, 0, 6.2, 58], [121, 17, 172, 5, 0, 0, 5.8, 56], [125, 18.5, 140, 10.5, 0, 0, 4.6, 52]] },
  { label: "Last song: blast, the whole roundabout, coming down", pts: [[125, 26, -40, 9, 0, 0, 4.8, 44], [132, 19, 0, 3.0, 0, 0, 4.8, 50]] },
  { label: "Last break: under an arch, looking up at the smoke", pts: [[132, 7.5, 192, EYE, 0, 0, 4.6, 64], [135, 7.5, 226, EYE, 0, 0, 4.8, 64]] },
  { label: "Finale: the big round, the last blast, and away into the night", ease: "out",
    pts: [[135, 19, 215, 2.0, 0, 0, 6.0, 58], [142, 19, 158, 2.4, 0, 0, 6.2, 58], ["end", 27, 174, 12, 0, 0, 3.8, 44]] },
];
const CUT_S = 0.04, KEY_S = BAR / 2;
const polar = (r, deg, y) => ({ x: r3(r * Math.sin(deg * Math.PI / 180)), y: r3(y), z: r3(-r * Math.cos(deg * Math.PI / 180)) });
/**
 * A smooth curve through the points' values over time. It never goes past a point's value between
 * two points (a camera that must stay at 1.3 m does not dip on its way up to 3 m): where the move
 * turns round the speed is zero, elsewhere it is the weighted harmonic mean of the two sides.
 * An eased end starts or stops at rest; any other end keeps the speed of its side.
 */
function curve(times, values, t, { easeIn, easeOut }) {
  let i = 0;
  while (i < times.length - 2 && t >= times[i + 1]) i++;
  const last = times.length - 1, h = times[i + 1] - times[i], u = Math.min(1, Math.max(0, (t - times[i]) / h));
  const side = (k) => (values[k + 1] - values[k]) / (times[k + 1] - times[k]);
  const slope = (k) => {
    if (k === 0) return easeIn ? 0 : side(0);
    if (k === last) return easeOut ? 0 : side(last - 1);
    const d0 = side(k - 1), d1 = side(k), h0 = times[k] - times[k - 1], h1 = times[k + 1] - times[k];
    if (d0 * d1 <= 0) return 0;
    const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
    return (w0 + w1) / (w0 / d0 + w1 / d1);
  };
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * values[i] + (u3 - 2 * u2 + u) * h * slope(i) + (-2 * u3 + 3 * u2) * values[i + 1] + (u3 - u2) * h * slope(i + 1);
}
const cameraKeys = [], shotTimes = [];
SHOTS.forEach((shot, s) => {
  const when = (b) => b === "start" ? 0 : b === "end" ? r3(END) : T(b);
  const times = shot.pts.map((p) => when(p[0])), last = s === SHOTS.length - 1;
  const t0 = times[0], t1 = last ? times.at(-1) : times.at(-1) - CUT_S;
  if (s && Math.abs(t0 - shotTimes[s - 1][1]) > 1e-6) throw new Error(`Camera shot ${s + 1} does not start where shot ${s} ends.`);
  shotTimes.push([t0, times.at(-1)]);
  const n = Math.max(2, Math.ceil((t1 - t0) / KEY_S)), ends = { easeIn: shot.ease === "in", easeOut: shot.ease === "out" };
  for (let k = 0; k <= n; k++) {
    const t = t0 + (t1 - t0) * k / n, at = (c) => curve(times, shot.pts.map((p) => p[c]), t, ends);
    cameraKeys.push({ id: `cam-${s + 1}-${k}`, t: r3(t), position: polar(at(1), at(2), at(3)), target: polar(at(4), at(5), at(6)), fov: r3(at(7)), roll: 0,
      ease: k === n && !last ? "cut" : "linear", ...(k === 0 ? { label: shot.label } : {}) });
  }
});
const cameraTrack = { enabled: true, keys: cameraKeys };

// Checks, on the track as the app will play it (20 samples a second).
const rad = Math.PI / 180, BOX_DEG = [30, 90, 150, 210, 270, 330];
/** Height of a laser arch above radius r (launch at r 9.485, 1.0 m; 6.7 m/s, 35.5° off the vertical). */
const archY = (r) => { const v = Math.sqrt(2 * 9.81 * 2.291), t = (9.485 - r) / (v * Math.sin(0.62)); return 1.0 + v * Math.cos(0.62) * t - 4.905 * t * t; };
function cameraFault(c) {
  const p = c.position, r = Math.hypot(p.x, p.z), deg = Math.atan2(p.x, -p.z) / rad;
  if (p.y < 1.2) return "lower than 1.2 m";
  if (r < 5.4 && p.y < 15) return "inside the ring of jets or the air blasts";
  for (const b of BOX_DEG) {
    const d = ((deg - b + 540) % 360 - 180) * rad, side = Math.abs(r * Math.sin(d)), along = r * Math.cos(d);
    if (side < 1.4 && along > 8.5 && along < 11.1 && p.y < 1.0) return "inside a box";
    if (side < 1.25 && along > 4.8 && along < 9.7 && Math.abs(p.y - archY(along)) < 0.5) return "in the water of a laser arch";
  }
  return null;
}
/** Where a point stands in the picture: x and y from -1 to 1 (16:9), and whether it is in front. */
function inPicture(c, point) {
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const unit = (a) => { const l = Math.hypot(a.x, a.y, a.z); return { x: a.x / l, y: a.y / l, z: a.z / l }; };
  const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
  const f = unit(sub(c.target, c.position)), right = unit(cross(f, { x: 0, y: 1, z: 0 })), up = cross(right, f), d = sub(point, c.position);
  const depth = dot(d, f), half = Math.tan(c.fov * rad / 2);
  return { x: dot(d, right) / (depth * half * 16 / 9), y: dot(d, up) / (depth * half), front: depth > 0 };
}
const shotOf = (t) => shotTimes.findIndex(([a, b]) => t >= a && t < b);
const shotStats = SHOTS.map(() => ({ path: 0, speed: 0, pan: 0 }));
for (let t = 0, prev = null; t <= END; t += 0.05) {
  const c = sampleCameraTrack(cameraTrack, t), fault = cameraFault(c), s = Math.max(0, shotOf(t));
  if (fault) throw new Error(`Camera at ${t.toFixed(2)} s (shot ${s + 1}, "${SHOTS[s].label}") is ${fault}.`);
  if (prev && prev.s === s) {
    const step = Math.hypot(c.position.x - prev.c.position.x, c.position.y - prev.c.position.y, c.position.z - prev.c.position.z);
    const dir = (q) => { const v = { x: q.target.x - q.position.x, y: q.target.y - q.position.y, z: q.target.z - q.position.z }, l = Math.hypot(v.x, v.y, v.z); return [v.x / l, v.y / l, v.z / l]; };
    const a = dir(prev.c), b = dir(c), turn = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) / rad;
    const st = shotStats[s];
    st.path += step; st.speed = Math.max(st.speed, step / 0.05); st.pan = Math.max(st.pan, turn / 0.05);
  }
  prev = { c, s };
}
const MAX_SPEED = 4, MAX_PAN = 20;      // m/s and °/s: a crane or a dolly, not a drone race
shotStats.forEach((st, s) => {
  if (st.speed > MAX_SPEED || st.pan > MAX_PAN) throw new Error(`Camera shot ${s + 1} ("${SHOTS[s].label}") is too fast: ${st.speed.toFixed(1)} m/s, turning ${st.pan.toFixed(0)}°/s.`);
});
// Every blast: the foot and the top of the column are in the picture while it stands.
for (const t of BLASTS.times) for (const dt of [0.2, 0.8, 1.4, 2.0]) {
  const c = sampleCameraTrack(cameraTrack, t + dt);
  for (const y of [1.6, 0.86 + BLAST_M]) {
    const at = inPicture(c, { x: 0, y, z: 0 });
    if (!at.front || Math.abs(at.x) > 0.9 || Math.abs(at.y) > 0.94) throw new Error(`The blast at ${t} s is not whole in the picture ${dt} s later (height ${y} m at ${at.x.toFixed(2)}, ${at.y.toFixed(2)}).`);
  }
}
const cameraReport = SHOTS.map((shot, s) => { const [a, b] = shotTimes[s], st = shotStats[s];
  return `${a.toFixed(2).padStart(7)} +${(b - a).toFixed(2).padStart(5)}  ${(st.path / (b - a)).toFixed(1)} m/s (most ${st.speed.toFixed(1)})  ${shot.label}`; });

// ── Project and package ────────────────────────────────────────────────────────
const now = new Date().toISOString();
const NAME = `Crossed Spires Roundabout — F2 · ${title}`;
const audioBytes = fs.readFileSync(audioPath), audioStat = fs.statSync(audioPath);
const sha256 = crypto.createHash("sha256").update(audioBytes).digest("hex");
const audioName = `${title.replace(/[^\w]+/g, "_").replace(/^_|_$/g, "")}_with_air_blasts.m4a`, packaged = `assets/audio_programmer--${audioName}`;
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], patternDefinitions: [], audioDuration: END, audioFile: null, audioBuffer: null,
  audioFileReference: { name: audioName, path: null, size: audioStat.size, type: "audio/mp4", lastModified: audioStat.mtimeMs },
  musicCache: { analysis: A }, stems: null, playback: { ...(proj.programmer.playback || {}), ready: true, startTime: 0, duration: END, loop: false } };
proj.automation = { ...(proj.automation || {}), audioData: null };
proj.show = { ...proj.show, id: "aquaflow-crossed-spires-f2-music-show", name: NAME, bpm: A.bpm, duration: END, loop: false };
proj.project = { ...proj.project, id: "aquaflow-crossed-spires-roundabout-f2-music", name: NAME, revision: (proj.project?.revision || 1) + 1, modifiedAt: now };
Object.assign(e, { name: NAME, projectName: NAME, exported_at: now });
// A fixed view that holds the whole 12 m blast, for watching without the camera track.
const VIEW = { id: "music-show", name: "Music show: ring, boxes and the 12 m blasts", position: { x: 19, y: 8.5, z: -23 }, target: { x: 0, y: 4.6, z: 0 } };
// Opens in the Studio look (there a fog head is a lit cloud and a cut laser jet a clean rod),
// following the camera track.
proj.render = { ...proj.render, studioLook: true, cameraMode: "animated", activeCameraView: null, cameraTrack,
  cameraViews: [...proj.render.cameraViews.filter((v) => v.id !== VIEW.id), VIEW], bakeStart: 0, bakeDuration: END, bakeAudio: true };
const model = proj.assetManifest.assets.find((a) => a.role === "site_model");
proj.assetManifest = { ...proj.assetManifest, generatedAt: now, projectPath: out, assets: [model,
  { id: "audio:programmer", role: "audio", source: "file", name: audioName, type: "audio/mp4", path: null, relativePath: null,
    size: audioStat.size, locator: { field: "programmer.audioFileReference" }, packaged, sha256 }] };
proj.savedAt = now;

const count = (part) => recipes.filter((r) => r.pattern?.part === part).length;
const notes = [
  NAME, `Song: ${title} · ${END} s · ${A.bpm} BPM · ${BARS.length} bars (4/4, one bar = ${BAR.toFixed(2)} s)`, "",
  `No pattern is longer than ${MAX_PATTERN_S} s: the longest is "${longest.name}", ${longest.duration} s.`,
  `Air blasts: ${BLASTS.times.length}, always all six shooters together, ${BLAST_M} m high, never closer than ${REFILL_S} s.`,
  `The blast sound is mixed into the song at the same times: ${BLASTS.times.map((t) => `${t} s`).join(", ")}.`,
  `Volcano smoke: ${FOG_HEADS} fog heads round the sculpture (cloud about ${CLOUD_M} m), on in bars ${SMOKE.map(([a, b]) => `${a}-${b}`).join(", ")}.`, "",
  "Parts of the song:", ...markers.map((m) => `  ${m.time.toFixed(2).padStart(7)} s  ${m.name}`), "",
  `Camera: ${SHOTS.length} shots, ${cameraKeys.length} keys. It cuts on the bar lines and on the blasts; every blast is whole in the picture.`,
  "start s  length  speed                 shot", ...cameraReport, "",
  "bar   start s   length  group  pattern", ...report,
].join("\n");
fs.writeFileSync(out, createZip([
  { name: "project.aqua", data: JSON.stringify(proj) },
  { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) },
  { name: "design-notes.txt", data: notes }, { name: "music-analysis.json", data: JSON.stringify(A) },
  { name: model.packaged, data: files.get(model.packaged) },
  { name: packaged, data: new Uint8Array(audioBytes) },
]));
console.log(report.join("\n"));
console.log(`ring jets ${JET_M} m · flight to the top ${flight(100).toFixed(2)} s · air shots ${BLAST_M} m × ${BLASTS.times.length}`);
console.log(cameraReport.join("\n"));
console.log(`camera: ${SHOTS.length} shots · ${cameraKeys.length} keys`);
console.log(`patterns: ring ${count("Ring")} · laser boxes ${count("Laser boxes")} · air ${count("Air blasts")} · smoke ${count("Volcano smoke")} · longest ${longest.duration} s ("${longest.name}")`);
console.log(`${fixtures.length} fixtures · ${recipes.length} recipes · ${clips.length} cues · ${issues.length} issues · ${(fs.statSync(out).size / 1048576).toFixed(1)} MB → ${out}`);
