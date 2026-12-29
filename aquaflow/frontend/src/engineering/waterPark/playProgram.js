/**
 * playProgram.js - a day program for the water play nozzles of a site (playFeature.js), as Show Studio groups and
 * patterns (show/showModel.js): compileStudio turns it into timeline clips like any show.
 *
 * A splash pad is not a music show: the water plays all day in a loop, calm and busy in turns, so children find
 * something new every few seconds, and the buckets tip when they are full.
 *   curtains, rains and sprays  on, with a short pause now and then so the children look round
 *   spinning heads              on, all the time
 *   floor jets                  take turns: chases, ripples, waves and bursts, then all up together
 *   mist                        on in the calm parts
 *   buckets                     each dumps when it is full (its fill time + a margin), at its own times, and
 *                               all together in the last seconds of the loop (the big splash)
 * playProgram(fixtures, { duration }) → { groups, recipes, markers, summary }. Pure.
 */
import { newRecipe } from "../../show/showModel.js";
import { buildPlayFeature, isPlayFixture } from "./playFeature.js";

const r2 = (v) => Math.round(v * 100) / 100;
const DUMP_S = 2.5;          // how long a bucket's dump valve is held open (its tip and pour)

/** The fill time of a dump nozzle's bucket, seconds (catalog.js move.fillS). */
function fillSOf(f) {
  const e = f.engineering || {}, feature = buildPlayFeature({ item: e.playItem });
  const move = feature?.moves.find((m) => m.emitter === e.playEmitter);
  return Math.max(6, Number(move?.fillS) || 20);
}

/**
 * The program. fixtures: the project's fixtures (only play nozzles are used). duration: length of the loop,
 * seconds (60..600). Returns Show Studio groups, recipes (patterns) and markers.
 */
export function playProgram(fixtures = [], { duration = 240 } = {}) {
  const D = Math.max(60, Math.min(600, Math.round(Number(duration) || 240)));
  const play = (fixtures || []).filter(isPlayFixture);
  const role = (f) => f.engineering.playRole || "spray";
  const spins = play.filter((f) => f.engineering.playSpin && role(f) !== "dump");
  const by = (test) => play.filter((f) => test(f) && !spins.includes(f));
  const sets = {
    curtains: by((f) => role(f) === "curtain"),
    sprays: by((f) => role(f) === "spray"),
    floor: by((f) => role(f) === "floor"),
    mist: by((f) => role(f) === "mist"),
    spins,
  };
  const dumps = play.filter((f) => role(f) === "dump");
  const groups = [], recipes = [];
  const group = (id, name, members, color, orderMode = "left-to-right") => { if (!members.length) return null; const g = { id, name, memberFixtureIds: members.map((f) => f.id), orderMode, color }; groups.push(g); return g; };
  const rec = (g, name, effect, start, length, extra = {}) => {
    if (!g || length < 0.1 || start >= D) return;
    recipes.push({ ...newRecipe(g.id, r2(start)), name, effect, duration: r2(Math.min(length, D - start)), cycles: 1, spread: 1, intensity: 100, order: g.orderMode, color: g.color, ...extra });
  };

  const gC = group("play-curtains", "Play curtains and rains", sets.curtains, "#7fd3ff");
  const gS = group("play-sprays", "Play sprays", sets.sprays, "#65d9d0");
  const gF = group("play-floor", "Floor jets", sets.floor, "#9be7ff", "clockwise");
  const gM = group("play-mist", "Mist", sets.mist, "#dfefff");
  const gR = group("play-spinners", "Spinning sprays", sets.spins, "#80ffd0");

  // Calm and busy parts in turns: 40 s busy, 20 s calm (a short pause of the curtains starts each calm part).
  const markers = [];
  for (let t = 0, k = 0; t < D; t += 60, k += 1) {
    const busyEnd = Math.min(D, t + 40), end = Math.min(D, t + 60);
    markers.push({ id: `play-busy-${k}`, name: `Busy ${k + 1}`, time: t, kind: "section" }, ...(busyEnd < D ? [{ id: `play-calm-${k}`, name: `Calm ${k + 1}`, time: busyEnd, kind: "section" }] : []));
    // Curtains and sprays: on through the busy part, a 4 s pause, then on again through the calm part.
    rec(gC, "Curtains on", "static", t, busyEnd - t);
    rec(gC, "Curtains back", "static", busyEnd + 4, end - busyEnd - 4);
    rec(gS, k % 2 ? "Sprays wave" : "Sprays on", k % 2 ? "wave" : "static", t, 20, k % 2 ? { cycles: 4, intensity: 100 } : {});
    rec(gS, "Sprays chase", "chase", t + 20, 20, { cycles: 5 });
    rec(gS, "Sprays calm", "static", busyEnd + 4, end - busyEnd - 4, { intensity: 85 });
    // Floor jets: four looks in the busy part, then all up for the end of it; low and slow in the calm part.
    const looks = [["Floor chase", "chase", { cycles: 6 }], ["Floor ripple", "ripple", { cycles: 4 }], ["Floor wave", "wave", { cycles: 5 }], ["Floor bursts", "pulse", { cycles: 8 }]];
    looks.forEach(([name, effect, extra], i) => rec(gF, name, effect, t + i * 8, 8, extra));
    rec(gF, "Floor all up", "static", t + 32, 8);
    rec(gF, "Floor calm wave", "wave", busyEnd, end - busyEnd, { cycles: 3, intensity: 55 });
    rec(gM, "Cool mist", "static", busyEnd, end - busyEnd);
  }
  rec(gR, "Spinners", "static", 0, D);

  // Buckets: each its own group, dumping whenever it is full, all together at the end of the loop.
  const finale = D - 6;
  dumps.forEach((f, i) => {
    const g = group(`play-bucket-${i + 1}`, `Bucket: ${f.label || f.id}`, [f], "#ffd166");
    const every = fillSOf(f) + 6, first = 8 + ((i * 7) % Math.max(1, Math.round(every)));
    for (let t = first; t + every < finale; t += every) rec(g, "Bucket dump", "static", t, DUMP_S);
    rec(g, "Big splash", "static", finale, DUMP_S);
  });
  if (dumps.length) markers.push({ id: "play-big-splash", name: "Big splash", time: finale, kind: "section" });

  return { groups, recipes, markers: markers.sort((a, b) => a.time - b.time), duration: D,
    summary: { nozzles: play.length, curtains: sets.curtains.length, sprays: sets.sprays.length, floor: sets.floor.length, mist: sets.mist.length, spinners: sets.spins.length, buckets: dumps.length, patterns: recipes.length } };
}
