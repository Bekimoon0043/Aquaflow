// Crossed Spires Roundabout — the full show for the "New music" song, made only from AquaFlow's
// own ready-made looks (the pattern shelf), each one a water pattern with its lights, exactly as
// they are added by hand in Show Studio.
//   vite-node program-crossed-spires-new-music.mjs <project.aquapkg> <grid.json> <old bars.json> <out.aquapkg>
// <project.aquapkg>  the project with the song (blank-crossed-spires-music.mjs, or a copy saved in
//                    the app); its model, song, fixtures, groups and settings are kept
// <grid.json>        analyze-song-grid.py: the song's exact tempo and the time of beat 0
// <old bars.json>    analyze-song-bars.py: only to place the camera's shots (they were set by it)
//
// The song (read from the beat chart analyze-song-grid.py prints): a steady 107 BPM, bars of SIX
// beats, and one 13-bar round of 78 beats that comes seven times:
//   beats  0–27   the full band comes in with two hits (beats 0 and 2); kick on every bar line,
//                 the bass plays beats 2-3-4 of each bar and rests
//   beats 28–49   the drive: kick on every second beat
//   beats 50–77   the calm part: no drums, no bass, the voice and the melody alone
// The seventh round has no drive and ends on its beat 45.
//
// Every pattern starts on a beat, lasts two to six beats (never more than 3.4 s) and moves in
// whole beats, so the water leaves the nozzles on the beat and the lamps, which follow the same
// wave, flash on it. Water is commanded ON the beat, not earlier: the launch is what is seen with
// the drum (a 6 m jet then tops two beats later, on a beat again). Only the two beats before a
// round lift the whole ring, so its top stands exactly on the round's first hit.
import fs from "node:fs";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { compileStudio, inventory, readStudio } from "/src/show/showModel.js";
import { poolCenter } from "/src/engineering/geometryContract.js";
import { lookList, lookRecipes } from "/src/show/patterns/looks.js";

const [srcPath, gridPath, barsPath, out] = process.argv.slice(2);
const files = readZip(new Uint8Array(fs.readFileSync(srcPath)));
const proj = JSON.parse(zipText(files.get("project.aqua")));
const GRID = JSON.parse(fs.readFileSync(gridPath, "utf8"));
const OLD_BARS = JSON.parse(fs.readFileSync(barsPath, "utf8")).rows.map((r) => r.t);
const r3 = (v) => Math.round(v * 1000) / 1000, r5 = (v) => Math.round(v * 1e5) / 1e5;
const END = GRID.duration, P = GRID.beatPeriod, PHI = GRID.phase;
if (GRID.driftMs > 25) throw new Error(`The song's tempo is not steady (${GRID.driftMs} ms drift): a fixed beat grid would not hold.`);
const ROUND0 = 7, ROUND = 78, ROUNDS = 7, BAR = 6;          // first beat of round 1 · beats a round · rounds · beats a bar
/** Time of a beat (beat 0 is the song's first beat, at GRID.phase). */
const tb = (beat) => PHI + beat * P;

const e = proj.engineering, fixtures = e.fixtures;
const items = inventory(fixtures, e.site_models, poolCenter(e.geometry, e.params, e.pool_type));
const old = proj.programmer.studio;
const RING = old.groups.find((g) => g.id === "group-ring"), LAMPS = old.groups.find((g) => g.id === "group-ring-lights");
if (!RING || !LAMPS) throw new Error("The project needs the groups group-ring and group-ring-lights.");
const JETS = RING.memberFixtureIds.length;
const target = { ...RING, count: JETS, line: false }, lights = { ...LAMPS, count: LAMPS.memberFixtureIds.length, line: false };
const LOOKS = new Map(lookList(readStudio({})).map((l) => [l.id, l]));

// ── Light colours ──────────────────────────────────────────────────────────────
// `rich` colours move over the lamps (three more curves a lamp); a plain colour is one colour for
// the whole ring, changed with every pattern.
const height = (...colors) => ({ colorMode: "height", colors, color: colors.at(-1) });     // low water → high water
const run = (beats, ...colors) => ({ colorMode: "run", colors, color: colors[0], rainbowPeriod: r3(beats * P) });
const one = (color) => ({ colorMode: "solid", color });
// Deep, pure colours: bright warm light on white water turns pale in the 3D view, so the palettes
// stay away from yellow and white except where a hit should flash.
const C = {
  lava: height("#d40000", "#ff2200", "#ff6a00"), ember: height("#7a0000", "#ff1a00", "#ff5a00"), gold: height("#ff2a00", "#ff7a00", "#ffb000"),
  white: height("#ff5a00", "#ffc070", "#ffffff"), rose: height("#a00050", "#ff1060", "#ff7a30"), magma: height("#5a00c0", "#ff0a50", "#ff8a00"),
  ocean: height("#0a1aff", "#0aa0ff", "#3bffe0"), dusk: height("#2a00a0", "#8a2be2", "#ff4ad8"), aurora: height("#3a00a0", "#00c8a0", "#40ff70"),
  forest: height("#006a10", "#30c020", "#ffc020"), ice: height("#0038c8", "#3aa8ff", "#e8f8ff"), sunset: height("#4a0090", "#ff1a7a", "#ff8a20"),
  dawn: height("#1f2aff", "#b04aff", "#ffffff"), tide: height("#0a50ff", "#20e0d0", "#e0ffff"),
};
// What each kind of moment wears. The colours of a kind are taken in turn.
const WEAR = {
  hit: [C.white, one("#ffffff"), C.gold, one("#ffd9a0")],
  burst: [C.gold, C.magma, C.rose, C.lava],
  wide: [C.lava, one("#ff2a00"), C.rose, one("#ff0a70"), C.gold, one("#ff7a00"), C.magma, one("#ffb000"), run(6, "#e00000", "#ff5a00", "#ffa000"), one("#ff3a3a")],
  half: [one("#ff3a00"), one("#ff0a70"), one("#ffa000"), one("#ff1a1a")],
  run: [one("#ff7a00"), one("#ff2a8a"), one("#b04aff"), one("#ffb000")],
  drive: [one("#ff1a00"), one("#ff0a8a"), one("#ff7a00"), one("#e000ff"), one("#ffb000"), one("#ff3a3a"), one("#ff00c8"), one("#ff5a00")],
  shot: [one("#ffffff"), one("#ffb000"), one("#ff2a00"), one("#ff3bd0"), one("#ffd9a0"), one("#ff6a00")],
  fall: [one("#3aa8ff"), one("#8a2be2"), one("#20e0d0"), one("#b04aff")],
  calm: [C.ocean, C.dusk, one("#1fa0ff"), C.aurora, C.ice, one("#b04aff"), C.forest, C.tide, one("#20e0d0"), C.sunset, C.dawn, one("#3b6cff")],
  rise: [one("#b04aff"), one("#ff4ad8"), one("#ff7a00"), one("#40ff70")],
  lift: [one("#ffc070"), one("#ffe0b0")],
};
/** How much of the lamps' light fades away between two beats (%), by kind of moment. */
const PUMP = { burst: 45, wide: 45, half: 40, run: 45, drive: 50, rise: 35, wall: 30 };
// Lamp levels, lowest … highest (%). The lowest is never dark: a lamp lights all the water above it,
// so a shot still in the air stays visible after its jet has closed, and the launch is the flash.
const LAMP = { hit: [30, 100], burst: [25, 100], wide: [22, 100], half: [25, 100], run: [22, 100], drive: [30, 100], shot: [35, 100], fall: [25, 90], calm: [22, 95], rise: [22, 100], lift: [30, 90] };

// ── The moves ──────────────────────────────────────────────────────────────────
// A move is a look of the shelf with its settings counted in beats:
//   beats   the look's period in beats (how long one cycle of its movement takes)
//   at      where in its cycle the look is when the pattern starts (0..1), so that its hit —
//           the jets leaving the nozzle — falls on the pattern's first beat
//   early   seconds the pattern starts before its beat (looks whose hit comes a moment after their start)
// The rest are the look's own settings, as in the side panel. `v` counts the uses, for variety.
const pts = (...p) => p.map(([time, value]) => ({ time, value }));
const dir = (v) => (v % 2 ? -1 : 1), from = (v) => ["bottom", "right", "top", "left"][v % 4];
// Heartbeat in this song's own rhythm: up on the kick, again on the snare three quarters of a beat later.
const BEAT_TWICE = pts([0, 0], [0.1, 1], [0.24, 0.2], [0.375, 0.9], [0.56, 0], [1, 0]);
const SECTOR = JETS / 6;                                       // the ring in six parts: one part a beat
const MOVES = {
  // Two beats: every jet answers one drum hit.
  shot: [
    (v) => ["water-wall", { beats: 10 / 3, at: 0.03, low: 0, high: 100 }],                                  // up at once, stands two beats
    (v) => ["centre-shot", { beats: 2, at: 0.03, origin: from(v), low: 0, high: 100 }],                      // a shot runs from the front to the back in one beat
    (v) => ["leap-frog", { beats: 2, at: 0.32, low: 0, high: 100 }],                                         // every other jet on beat 1, the others on beat 2
    (v) => ["pulse", { beats: 2, at: 0.05, low: 0, high: 100 }],
    (v) => ["crossfire", { beats: 2, at: 0.38, low: 0, high: 100 }],                                         // two shots run round, cross on the next beat
    (v) => ["heartbeat", { beats: 2, at: 0.05, points: BEAT_TWICE, low: 0, high: 100 }],                     // the kick, and the snare that answers it
    (v) => ["one-two", { beats: 2, at: 0.28, low: 0, high: 100 }],
    (v) => ["threes", { beats: 2, at: 0.29, low: 0, high: 100 }],
  ],
  // Four beats after the round's second hit: something flies out from one place.
  burst: [
    (v) => ["ripple", { beats: 2, crests: 1.5, origin: from(v), fadeOut: 0.15, low: 15, high: 100 }],
    (v) => ["ringdown", { beats: 6, decay: 1.3, origin: from(v), low: 0, high: 100 }],                       // rings again every second beat
    (v) => ["echo", { beats: 4, at: 0.015, points: pts([0, 0], [0.03, 1], [0.28, 0], [0.5, 0], [0.53, 0.62], [0.78, 0], [1, 0]), crests: 0.25, origin: from(v), low: 0, high: 100 }],
    (v) => ["from-middle", { beats: 2, at: 0.2, origin: from(v), low: 10, high: 100 }],
    (v) => ["sweep", { beats: 4, width: 0.18, origin: from(v), low: 10, high: 100 }],
    (v) => ["to-middle", { beats: 2, at: 0.2, origin: from(v), low: 10, high: 100 }],
  ],
  // A whole bar of the full band: tall, wide, turning.
  wide: [
    (v) => ["spiral", { beats: 6, mode: 3, twist: 1, direction: dir(v), low: 25, high: 100 }],              // three arms: each jet rises every second beat
    (v) => ["domino", { beats: 6, at: 0.025, group: SECTOR, direction: dir(v), low: 0, high: 100 }],          // half the ring stands, turning one part a beat
    (v) => ["travelling", { beats: 2, crests: 6, direction: dir(v), low: 30, high: 100 }],
    (v) => ["two-gaps", { beats: 3, at: 0.36, group: SECTOR, crests: 2, direction: dir(v), low: 0, high: 100 }], // a full ring; two parts drop and come back on every beat
    (v) => ["stadium", { beats: 3, width: 0.07, direction: dir(v), low: 35, high: 100 }],
    (v) => ["crossing", { beats: 6, crests: 3, width: 0.12, low: 28, high: 100 }],
    (v) => ["standing", { beats: 2, mode: 3 + (v % 2), low: 15, high: 100 }],
    (v) => ["zipper", { beats: 6, at: 0.5, width: 0.22, direction: dir(v), low: 20, high: 100 }],
    (v) => ["running-gap", { beats: 6, at: 0.4, group: SECTOR, direction: dir(v), low: 0, high: 100 }],
    (v) => ["sets", { beats: 2, crests: 3, sets: 3, direction: dir(v), low: 25, high: 100 }],
    (v) => ["salvo", { beats: 3, at: 0.36, width: 0.09, group: SECTOR / 3, crests: 6, direction: dir(v), low: 0, high: 100 }], // six shots round the ring, one step a beat
    (v) => ["interference", { beats: 2, crests: 2, low: 15, high: 100 }],
    (v) => ["packet", { beats: 2, crests: 3, sets: 3, low: 25, high: 100 }],
    (v) => ["ping-pong", { beats: 6, width: 0.14, low: 10, high: 100 }],
    (v) => ["finale", { beats: 2, crests: 3, accel: 0, direction: dir(v), low: 20, high: 100 }],
    (v) => ["rolling", { beats: 3, crests: 1.67, origin: from(v), low: 40, high: 80, lowFar: 62, highFar: 100, stairs: 6 }],
  ],
  // Half a bar (three beats): the water stands and falls, and the next half lifts it again.
  half: [
    (v) => ["water-wall", { beats: 3, at: 0.03, low: 0, high: 100 }],                                        // up, stands, drops before the next one
    (v) => ["bore", { beats: 4.2, origin: from(v), low: 5, high: 100 }],                                     // a wall runs from the front to the back in three beats
    (v) => ["swell", { beats: 2, lag: 0, low: 0, high: 100 }],                                               // down on one beat, at the top on the next
    (v) => ["surf", { beats: 3 / 0.7, origin: from(v), low: 5, high: 100 }],                                 // runs in and breaks on the third beat
    (v) => ["saw", { beats: 3, crests: 0.5, direction: dir(v), low: 5, high: 100 }],                         // climbs for three beats and snaps down
    (v) => ["pulse", { beats: 3, at: 0.05, low: 0, high: 100 }],
    (v) => ["sweep", { beats: 3, width: 0.18, origin: from(v), low: 5, high: 100 }],
    (v) => ["ringdown", { beats: 3, decay: 1.0, origin: from(v), low: 0, high: 100 }],                       // rings on every beat
    (v) => ["stadium", { beats: 3, width: 0.09, direction: dir(v), low: 10, high: 100 }],
  ],
  // The four beats before the drive: a run that arrives on its first kick.
  run: [
    (v) => ["saw", { beats: 4, crests: 0.5, direction: dir(v), low: 10, high: 100 }],
    (v) => ["surf", { beats: 4 / 0.7, origin: from(v), low: 5, high: 100 }],                                 // breaks on the kick
    (v) => ["build-up", { beats: 2, at: 0.1, crests: 2, accel: 0, direction: dir(v), low: 15, high: 100 }],
    (v) => ["bore", { beats: 5.6, origin: from(v), low: 10, high: 100 }],
    (v) => ["staircase", { beats: 2, at: 0.05, origin: from(v), low: 15, high: 40, lowFar: 60, highFar: 100, stairs: 6 }],
    (v) => ["flame", { beats: 4, low: 30, high: 100 }],
    (v) => ["to-middle", { beats: 4, at: 0, origin: from(v), low: 10, high: 100 }],
  ],
  // The drive: a kick on every second beat, so everything here turns in two beats.
  drive: [
    (v) => ["pulse", { beats: 2, at: 0.05, low: 5, high: 100 }],
    (v) => ["one-two", { beats: 2, at: 0.28, low: 0, high: 100 }],                                           // the two halves of the jets change on every beat
    (v) => ["standing", { beats: 2, mode: 2 + (v % 3), low: 10, high: 100 }],
    (v) => ["heartbeat", { beats: 2, at: 0.05, points: BEAT_TWICE, low: 0, high: 100 }],
    (v) => ["salvo", { beats: 3, at: 0.36, width: 0.09, group: SECTOR / 3, crests: 6, direction: dir(v), low: 0, high: 100 }],
    (v) => ["bounce", { beats: 2, lag: 0, low: 0, high: 100 }],                                              // a ball dropped on every kick
    (v) => ["threes", { beats: 2, at: 0.29, low: 0, high: 100 }],
    (v) => ["centre-shot", { beats: 2, at: 0.03, origin: from(v), low: 0, high: 100 }],
    (v) => ["seesaw", { beats: 2, block: 5, drift: 0, low: 10, high: 100 }],
    (v) => ["pairs", { beats: 2, at: 0.2, low: 8, high: 100 }],
    (v) => ["stadium", { beats: 2, width: 0.08, direction: dir(v), low: 15, high: 100 }],                    // one lap for every kick
    (v) => ["heartbeat2", { beats: 2, width: 0.2, low: 0, high: 100 }, { early: 0.06 * 2 * P }],
    (v) => ["crossfire", { beats: 2, at: 0.38, low: 0, high: 100 }],
    (v) => ["domino", { beats: 6, at: 0.025, group: SECTOR, direction: dir(v), low: 0, high: 100 }],
    (v) => ["leap-frog", { beats: 2, at: 0.32, low: 0, high: 100 }],
    (v) => ["spiral", { beats: 6, mode: 6, twist: 0.5, direction: dir(v), low: 15, high: 100 }],             // six arms: each jet rises on every beat
    (v) => ["ripple", { beats: 2, crests: 1.5, origin: from(v), fadeOut: 0.15, low: 10, high: 100 }],
    (v) => ["two-gaps", { beats: 3, at: 0.36, group: SECTOR, crests: 2, direction: dir(v), low: 0, high: 100 }],
    (v) => ["travelling", { beats: 2, crests: 6, direction: dir(v), low: 20, high: 100 }],
  ],
  // The music stops for two beats and the calm part begins: the water comes down.
  fall: [
    (v) => ["rain", { beats: 3, width: 0.06, low: 0, high: 75 }],
    (v) => ["firework", { beats: 4, decay: 1.4, origin: from(v), low: 0, high: 100 }],                       // a burst flies round the ring and dies
    (v) => ["bounce", { beats: 4, lag: 0.4, low: 0, high: 95 }],                                             // high, lower, lower, down
    (v) => ["sparkle", { beats: 3, width: 0.09, low: 4, high: 92 }],
    (v) => ["echo", { beats: 4, at: 0.015, points: pts([0, 0], [0.03, 1], [0.28, 0], [0.5, 0], [0.53, 0.55], [0.78, 0], [1, 0]), crests: 0.25, origin: from(v), low: 0, high: 95 }],
    (v) => ["ringdown", { beats: 6, decay: 0.9, origin: from(v), low: 0, high: 95 }],
  ],
  // The calm part: no drums, so the water sways in the song's three beats and breathes with the voice.
  calm: [
    (v) => ["lake", { beats: 6, crests: 1.5, low: 22, high: 96 }],
    (v) => ["soft-breath", { beats: 6, at: 0, crests: 1, direction: dir(v), low: 25, high: 95 }],
    (v) => ["pyramid", { beats: 3, at: 0, origin: from(v), low: 50, high: 96, lowFar: 12, highFar: 45 }],
    (v) => ["spot", { beats: 12, width: 0.36, low: 22, high: 96 }],
    (v) => ["slow-bloom", { beats: 6, at: 0, origin: from(v), low: 15, high: 95 }],                          // opens from one side, stays, closes
    (v) => ["swell", { beats: 3, lag: 0.6, origin: from(v), low: 15, high: 95 }],
    (v) => ["valley", { beats: 3, at: 0, origin: from(v), low: 12, high: 45, lowFar: 50, highFar: 96 }],
    (v) => ["from-middle", { beats: 3, at: 0, origin: from(v), low: 18, high: 95 }],
    (v) => ["bounce", { beats: 6, lag: 1, low: 0, high: 95 }],
    (v) => ["sparkle", { beats: 3, width: 0.1, low: 15, high: 95 }],
    (v) => ["staircase", { beats: 3, at: 0, origin: from(v), low: 15, high: 38, lowFar: 60, highFar: 96, stairs: 6 }],
    (v) => ["rolling", { beats: 6, crests: 1.67, origin: from(v), low: 30, high: 70, lowFar: 50, highFar: 96, stairs: 6 }],
    (v) => ["to-middle", { beats: 3, at: 0, origin: from(v), low: 18, high: 95 }],
    (v) => ["interference", { beats: 3, crests: 2, low: 18, high: 95 }],
    (v) => ["packet", { beats: 3, crests: 2, sets: 2, low: 20, high: 95 }],
    (v) => ["sets", { beats: 3, crests: 2, sets: 2, direction: dir(v), low: 20, high: 95 }],
  ],
  // The last calm bar grows toward the next round.
  rise: [
    (v) => ["build-up", { beats: 2, at: 0.1, crests: 2, accel: 0, direction: dir(v), low: 15, high: 100 }],
    (v) => ["finale", { beats: 2, crests: 3, accel: 0, direction: dir(v), low: 20, high: 100 }],
    (v) => ["flame", { beats: 4, low: 30, high: 100 }],
    (v) => ["saw", { beats: 4, crests: 1, direction: dir(v), low: 10, high: 100 }],
    (v) => ["staircase", { beats: 2, at: 0.05, origin: from(v), low: 15, high: 40, lowFar: 60, highFar: 100, stairs: 6 }],
    (v) => ["zipper", { beats: 2, at: 0.5, width: 0.14, direction: dir(v), low: 12, high: 100 }],
  ],
  // Two beats before a round: the whole ring is sent up, and its top stands on the round's first hit.
  lift: [
    (v) => ["water-wall", { beats: 10 / 3, at: 0.03, low: 0, high: 100 }],
    (v) => ["domino", { beats: 4, at: 0.025, crests: 0.15, bothWays: true, low: 0, high: 100 }],               // stands up in a run round the ring
  ],
};
// A round's first hit: only the moves that send the whole ring at once.
MOVES.hit = MOVES.shot.filter((f) => ["water-wall", "centre-shot", "pulse", "one-two"].includes(f(0)[0]));

// ── The round ──────────────────────────────────────────────────────────────────
// [beat in the round, beats, kind]. A bar is taken whole, in halves (3 + 3) or as shots (2 + 2 + 2).
const bar = (beat, way, whole, part = whole === "wide" ? "half" : "shot") => way === "6" ? [[beat, 6, whole]]
  : way === "33" ? [[beat, 3, part], [beat + 3, 3, part]] : way === "42" ? [[beat, 4, whole], [beat + 4, 2, "shot"]]
  : [[beat, 2, "shot"], [beat + 2, 2, "shot"], [beat + 4, 2, "shot"]];
const WAYS = [                                                   // bars 1-3 (full band) and 5-7 (drive) of each round
  ["6", "6", "33", "6", "42", "6"], ["6", "33", "6", "6", "6", "222"], ["33", "6", "6", "42", "6", "6"],
  ["6", "6", "33", "6", "222", "6"], ["6", "33", "6", "6", "6", "42"], ["33", "6", "33", "6", "42", "222"],
];
const round = (n) => [
  [0, 2, "hit"], [2, 4, "burst"],
  ...bar(6, WAYS[n][0], "wide"), ...bar(12, WAYS[n][1], "wide"), ...bar(18, WAYS[n][2], "wide"),
  [24, 4, "run"], [28, 2, "shot"],
  ...bar(30, WAYS[n][3], "drive"), ...bar(36, WAYS[n][4], "drive"), ...bar(42, WAYS[n][5], "drive"),
  [48, 2, "shot"], [50, 4, "fall"],
  [54, 6, "calm"], [60, 6, "calm"], [66, 6, "calm"], [72, 4, "rise"], [76, 2, "lift"],
];
// The last round: the full band to the end, the last phrase held as a wall, then the note dies away.
const LAST_ROUND = [
  [0, 2, "hit"], [2, 4, "burst"], ...bar(6, "6", "wide"), ...bar(12, "33", "wide"), ...bar(18, "6", "wide"), ...bar(24, "222", "wide"),
  ...bar(30, "6", "wide"), ...bar(36, "33", "wide"),
  [42, 6, "wall"], [48, 4, "ring"], [52, 0, "last"],
];
const NAMES = { hit: "Hit", burst: "Burst", wide: "Full band", half: "Full band", run: "Run", drive: "Drive", shot: "Shot", fall: "Fall", calm: "Calm", rise: "Rise", lift: "Lift", wall: "Last wall", ring: "Last note", last: "Last drops", open: "Opening" };
const FIXED = {
  open: () => ["slow-bloom", { beats: 8, at: 0, origin: "bottom", low: 0, high: 70, ease: 0.3 }],
  wall: () => ["water-wall", { beats: 6, at: 0.03, low: 0, high: 100 }],                                    // stands for the last phrase, drops as the music lets go
  ring: () => ["ringdown", { beats: 6, decay: 1.0, origin: "bottom", low: 0, high: 96 }],
  last: () => ["echo", { beats: 4, at: 0.015, origin: "bottom", low: 0, high: 60 }],
};
const SLOTS = [
  { beat: null, start: 0, beats: 3, kind: "open", part: "Opening" }, { beat: 3, beats: 4, kind: "rise", part: "Opening" },
  ...Array.from({ length: ROUNDS }, (_, n) => (n < ROUNDS - 1 ? round(n) : LAST_ROUND).map(([b, beats, kind]) => (
    { beat: ROUND0 + n * ROUND + b, beats, kind, round: n, local: b }))).flat(),
];

// ── Slots → patterns ───────────────────────────────────────────────────────────
// Each kind takes its moves in turn; a look never comes back within the next five patterns.
const LIGHT = Number(process.env.LIGHT_SCALE || 0.7);          // lamp levels: at full power the 3D view burns 90 close jets to white
const uses = new Map(), turn = {}, recent = [];
function pick(kind, beats) {
  if (FIXED[kind]) return FIXED[kind]();
  const pool = MOVES[kind].map((f, k) => ({ k, move: f(turn[`${kind}:${k}`] || 0) }))
    .filter(({ move }) => !recent.includes(move[0]) && (kind !== "drive" || beats === 6 || move[1].beats <= 2));
  if (!pool.length) throw new Error(`No ${kind} move left`);
  // The look used least so far; among equals, the next one in the kind's own order.
  const last = turn[kind] ?? -1, n = MOVES[kind].length;
  pool.sort((a, b) => (uses.get(a.move[0]) || 0) - (uses.get(b.move[0]) || 0) || ((a.k - last - 1 + n) % n) - ((b.k - last - 1 + n) % n));
  const { k, move } = pool[0];
  turn[kind] = k; turn[`${kind}:${k}`] = (turn[`${kind}:${k}`] || 0) + 1;
  return move;
}
const recipes = [], markers = [], report = [], blocks = [];
const wear = {};
SLOTS.forEach((slot, k) => {
  const [id, spec, extra = {}] = pick(slot.kind, slot.beats);
  const look = LOOKS.get(id);
  if (!look) throw new Error(`No look "${id}" on the shelf`);
  recent.push(id); if (recent.length > 5) recent.shift();
  uses.set(id, (uses.get(id) || 0) + 1);
  const onBeat = slot.beat === null ? slot.start : tb(slot.beat);
  const start = r3(Math.max(0, onBeat - (extra.early || 0)));
  const next = SLOTS[k + 1], nextStart = next ? tb(next.beat) : END - 0.3;
  blocks.push({ slot, id, look, spec, start, onBeat, nextBeat: nextStart });
});
blocks.forEach((b, k) => {
  const { slot, id, look, spec } = b;
  const end = k + 1 < blocks.length ? blocks[k + 1].start : r3(END - 0.3), duration = r3(end - b.start);
  if (duration > 4) throw new Error(`${look.name} at ${b.start} s lasts ${duration} s`);
  const { beats, at, ...settings } = spec;
  const period = beats * P;
  const field = { ease: 0, ...settings, period: r5(period) };
  // The cycle's place `at` is on the pattern's beat (custom looks have an offset; the pattern may start a moment early).
  if (look.kind === "custom" && at !== undefined) field.offset = r5((((at * period - (b.onBeat - b.start)) % period) + period) % period);
  const kind = slot.kind, set = WEAR[kind] || WEAR[{ wall: "hit", ring: "burst", last: "fall", open: "rise" }[kind]];
  const n = wear[kind] = (wear[kind] ?? -1) + 1;
  // The first hit of a round always flashes white-hot.
  const colour = kind === "hit" && slot.local === 0 ? C.white : set[n % set.length];
  const [lo, hi] = LAMP[kind] || LAMP.wide;
  const light = { ...colour, low: Math.round(lo * LIGHT), high: Math.round(hi * LIGHT) };
  const part = slot.part || NAMES[kind];
  const made = lookRecipes(look, { target, lights, light, start: b.start, duration, field }).recipes;
  for (const r of made) {
    r.pattern = { ...r.pattern, part };
    // Where the band plays, the lamps also beat: full on every beat, then fading until the next one
    // (a layer that cuts the light, on the lights only; the water keeps the look's own movement).
    if (r.pattern.role === "lights" && PUMP[kind]) r.field = { ...r.field, mainAmount: 100, layers: [{ id: "layer-1", name: "Beat", mix: "cut", amount: PUMP[kind], color: null,
      field: { kind: "custom", shape: "drawn", points: pts([0, 0], [0.14, 0], [1, 1]), path: "together", motion: "repeat", period: r5(P), offset: r5((P - (b.onBeat - b.start) % P) % P), crests: 0, spread: 0 } }] };
  }
  recipes.push(...made);
  if (slot.round !== undefined && (slot.local === 0 || (slot.round < ROUNDS - 1 && [28, 50].includes(slot.local))) || slot.kind === "open" || slot.kind === "wall")
    markers.push({ id: `m${markers.length + 1}`, time: r3(b.onBeat), kind: "section",
      name: slot.kind === "open" ? "Opening" : slot.kind === "wall" ? "Ending" : `${slot.local === 0 ? (slot.round ? "Full band" : "Band in") : slot.local === 28 ? "Drive" : "Calm"} ${slot.round + 1}` });
  report.push(`${slot.beat === null ? "    " : String(slot.beat).padStart(4)} ${b.start.toFixed(3).padStart(8)} +${duration.toFixed(2)}  ${String(slot.beats || "").padStart(1)}b  ${part.padEnd(10)} ${look.name}${colour.colorMode === "solid" ? "" : "  ·rich"}`);
});
{ // Which looks of the shelf's Water tab the show uses, and how often.
  const shelf = [...LOOKS.values()].filter((l) => !l.mine && l.tab === "water").map((l) => l.id), unused = shelf.filter((id) => !uses.has(id));
  const most = [...uses.entries()].sort((a, b) => b[1] - a[1]);
  console.log(`${blocks.length} patterns from ${uses.size} of the shelf's ${shelf.length} water looks · unused: ${unused.join(", ") || "none"} · most used: ${most.slice(0, 4).map(([id, n]) => `${id} ×${n}`).join(", ")}`);
  const again = blocks.findIndex((b, k) => k && blocks[k - 1].id === b.id);
  if (again >= 0) throw new Error(`${blocks[again].look.name} comes twice in a row`);
}
const LAST = END - 0.3;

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
const PART_TIMES = Array.from({ length: ROUNDS }, (_, n) => [0, 28, 50].map((b) => tb(ROUND0 + n * ROUND + b))).flat();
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
  // The shots were timed by the old bar list: every point moves to the nearest beat of the true
  // grid, and a cut (a shot's first and last point) to the nearest change of part, if one is near.
  const oldT = (bar) => { const k = Math.min(OLD_BARS.length - 1, Math.floor(bar)), next = OLD_BARS[k + 1] ?? OLD_BARS[k] + 4 * P; return OLD_BARS[k] + (bar - k) * (next - OLD_BARS[k]); };
  const nearest = (list, t) => list.reduce((a, c) => (Math.abs(c - t) < Math.abs(a - t) ? c : a));
  const when = (b, cut) => {
    if (b === "start") return 0; if (b === "end") return LAST;
    const t = oldT(b), part = nearest(PART_TIMES, t);
    return cut && Math.abs(part - t) < 2.6 ? part : tb(Math.round((t - PHI) / P));
  };
  const times = shot.pts.map((p, k) => when(p[0], k === 0 || k === shot.pts.length - 1)), last = s === SHOTS.length - 1;
  for (let k = 1; k < times.length; k++) if (times[k] <= times[k - 1] + 0.5) times[k] = times[k - 1] + BAR * P;
  const t0 = times[0], t1 = last ? times.at(-1) : times.at(-1) - CUT_S;
  // One key a bar where the move bends or changes speed; a straight glide needs only a key every 25°.
  const n = shot.pts.length > 2 ? Math.max(2, Math.round((t1 - t0) / (4 * P))) : Math.max(2, Math.ceil(Math.abs(shot.pts[1][2] - shot.pts[0][2]) / 25));
  const ends = { easeIn: shot.ease === "in", easeOut: shot.ease === "out" };
  for (let k = 0; k <= n; k++) {
    const t = t0 + (t1 - t0) * k / n, at = (c) => curve(times, shot.pts.map((p) => p[c]), Math.min(t, times.at(-1)), ends);
    cameraKeys.push({ id: `cam-${s + 1}-${k}`, t: r3(t), position: polar(at(1), at(2), Math.max(0.6, at(3))), target: polar(at(4), at(5), at(6)), fov: r3(at(7)), roll: 0,
      ease: k === n && !last ? "cut" : "linear", ...(k === 0 ? { label: shot.label } : {}) });
  }
});

// The timeline's own beat grid (snapping, the beat marks) is set to the song's true one.
const studio = { ...old, recipes, markers, legacyClips: [], tempo: [{ time: r3(PHI), bpm: GRID.bpm }] };
const { clips, issues } = compileStudio(readStudio({ studio }), items);
if (issues.length) { console.log("issues:", issues.slice(0, 8)); process.exitCode = 1; }

const now = new Date().toISOString();
const NAME = "Crossed Spires Roundabout — Volcano · New music show";
const cache = proj.programmer.musicCache || {};
for (const key of Object.keys(cache)) if (Array.isArray(cache[key]?.beats)) {
  const beatTimes = GRID.beats.map((b) => r3(b.t));
  cache[key] = { ...cache[key], bpm: GRID.bpm, beatPeriod: P, beats: beatTimes, downbeatPhase: ROUND0 % BAR, bars: beatTimes.filter((_, n) => n % BAR === ROUND0 % BAR) };
}
proj.programmer = { ...proj.programmer, studio, musicCache: cache, timelineClips: clips, cues: [], patternDefinitions: [], audioDuration: END,
  playback: { ...(proj.programmer.playback || {}), ready: true, startTime: 0, duration: END, loop: false } };
proj.render = { ...proj.render, cameraMode: "animated", cameraTrack: { enabled: true, keys: cameraKeys } };
proj.show = { ...proj.show, id: "aquaflow-crossed-spires-new-music-show", name: NAME, bpm: GRID.bpm, duration: END, loop: false };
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
console.log(`${GRID.bpm} BPM · beat ${(P * 1000).toFixed(1)} ms · ${recipes.length / 2} patterns · longest ${Math.max(...recipes.map((r) => r.duration)).toFixed(2)} s · ${clips.length} clips · ${issues.length} issues · ${(fs.statSync(out).size / 1048576).toFixed(1)} MB → ${out}`);
