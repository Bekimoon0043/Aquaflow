// Crossed Spires Roundabout — the show programmed to a song from its analysis (analyze-song.py).
//   vite-node program-crossed-spires-music.mjs <design.aquapkg> <audio.m4a> <analysis.json> <out.aquapkg> [song title]
// <design.aquapkg> is build-crossed-spires.mjs output (90 running jets + lights, 8 lava vents,
// salt-slope LED bars). The song is embedded in the package.
//
// Vocabulary, phrase by phrase (8 bars, cut at the analysis' section boundaries):
//   low     jets ripple round slowly at reduced height; vents breathe red on the bar
//   mid     odd / even jets bounce alternately on the beat
//   high    rotating set: one lap per bar, sectors running backwards, halves trading on the beat,
//           a two-lap ripple — so each high phrase looks different
//   drop    the whole ring fires for two bars with the flames and a white flash on the salt
//   breakdown  the ring rests; steam, red throb, a slow wave round the salt foot
// Water starts LEAD s before the beat so the jet peaks land on it.
import fs from "node:fs";
import crypto from "node:crypto";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { compileStudio, inventory, newRecipe, readStudio } from "/src/show/showModel.js";
import { poolCenter } from "/src/engineering/geometryContract.js";

const [srcPath, audioPath, analysisPath, out, title = "Tadele Roba — Afar"] = process.argv.slice(2);
const proj = JSON.parse(zipText(readZip(new Uint8Array(fs.readFileSync(srcPath))).get("project.aqua")));
const A = JSON.parse(fs.readFileSync(analysisPath, "utf8"));
const fixtures = proj.engineering.fixtures;
const r3 = (v) => Math.round(v * 1000) / 1000;
const LEAD = 0.2, END = A.duration, BEAT = A.beatPeriod;
const EMBER = "#ff7a10", LAVA = "#ff3a00", GOLD = "#ffb030", WHITE = "#fff4e6", SALT = "#ffe4bc", AFAR_GREEN = "#38ff6a", SKY = "#3fb8ff";

// ── groups ───────────────────────────────────────────────────────────────────────────────────
const jets = fixtures.filter((f) => /^run-\d\d$/.test(f.id)).sort((a, b) => a.id.localeCompare(b.id)).map((f) => f.id);
const light = (ids) => ids.map((id) => `${id}-light`);
const byRole = (re) => fixtures.filter((f) => re.test(f.id)).map((f) => f.id);
const G = [];
const group = (key, name, ids, color = EMBER) => { G.push({ id: `group-${key}`, name, memberFixtureIds: ids, orderMode: "engineering", color }); return `group-${key}`; };
const RING = group("ring", "Running ring · 90 jets", jets, "#9fe8ff");
const ODD = group("ring-odd", "Ring · odd jets", jets.filter((_, i) => i % 2 === 0), "#9fe8ff");
const EVEN = group("ring-even", "Ring · even jets", jets.filter((_, i) => i % 2 === 1), "#9fe8ff");
const sector = (k) => jets.slice(k * 15, k * 15 + 15);
const HALF_A = group("ring-half-a", "Ring · sectors 1 3 5", [0, 2, 4].flatMap(sector), "#9fe8ff");
const HALF_B = group("ring-half-b", "Ring · sectors 2 4 6", [1, 3, 5].flatMap(sector), "#9fe8ff");
const RING_L = group("ring-lights", "Running ring lights", light(jets));
const VSTEAM = group("vent-steam", "Lava vents · steam", byRole(/^vent-\d-fog$/), "#ffd0c0");
const VLIGHT = group("vent-lights", "Lava vents · red light", byRole(/^vent-\d-light$/), LAVA);
const VFLAME = group("vent-flames", "Lava vents · flames", byRole(/^vent-\d-flame$/), "#ff5a00");
const STOP = group("salt-top", "Salt slope · top LEDs", byRole(/^salt-top-leds-\d+$/), SALT);
const SFOOT = group("salt-foot", "Salt slope · foot LEDs", byRole(/^salt-foot-leds-\d+$/), SALT);

// ── timing helpers ───────────────────────────────────────────────────────────────────────────
const beats = A.beats, bars = A.bars;
const beatsIn = (t0, t1) => beats.filter((b) => b >= t0 - 0.02 && b < t1 - 0.02);
const barsIn = (t0, t1) => bars.filter((b) => b >= t0 - 0.02 && b < t1 - 0.02);
const recipes = [];
const rec = (groupId, name, effect, start, duration, extra = {}) => {
  if (duration <= 0.05) return;
  recipes.push({ ...newRecipe(groupId, r3(start)), name, effect, duration: r3(duration), cycles: 1, spread: 1, intensity: 100,
    order: "engineering", color: G.find((g) => g.id === groupId).color, ...extra });
};
const water = (groupId, name, effect, start, duration, extra) => rec(groupId, name, effect, Math.max(0, start - LEAD), duration, extra);
/** Pulses on every beat (or every `every` beats from `offset`) between t0 and t1. */
function onBeats(groupId, name, t0, t1, { every = 1, offset = 0, isWater = true, ...extra } = {}) {
  const all = beatsIn(t0, t1).filter((_, i) => i % every === offset);
  for (let i = 0; i < all.length; i += 32) {                       // a pattern holds at most 32 cycles
    const bs = all.slice(i, i + 32);
    const span = bs.length > 1 ? (bs.at(-1) - bs[0]) / (bs.length - 1) : BEAT * every;
    (isWater ? water : rec)(groupId, name, "pulse", bs[0], span * bs.length, { cycles: bs.length, ...extra });
  }
}
function laps(groupId, name, t0, t1, perBar, extra = {}) {
  const n = Math.max(1, Math.round(barsIn(t0, t1).length * perBar));
  water(groupId, name, "wave", t0, t1 - t0, { cycles: n, ...extra });
}

// ── phrases ──────────────────────────────────────────────────────────────────────────────────
const dropTimes = A.drops.map((d) => d.time), breakTimes = A.breakdowns.map((d) => d.time);
const near = (list, t) => list.some((x) => Math.abs(x - t) < 0.3);
const phrases = [];
A.sections.forEach((s, si) => {
  const sb = barsIn(s.start, s.end);
  for (let i = 0; i < sb.length; i += 8) {
    const rest = sb.length - i, take = rest < 11 ? rest : 8;       // no stub phrase under 3 bars
    const t0 = sb[i], t1 = i + take < sb.length ? sb[i + take] : s.end;
    phrases.push({ t0, t1, section: si, first: i === 0, level: s.level, energy: s.energy });
    if (take === rest) break;
  }
});
const HIGH_LOOKS = ["lap", "sectors", "halves", "ripple"];
const COLORS = [EMBER, GOLD, LAVA, AFAR_GREEN, SKY, WHITE];
let highN = 0, colorN = 0;
const markers = [];
const names = [];

rec(VSTEAM, "Volcano steam", "static", 0, END);                       // steam the whole song
rec(STOP, "Salt edge glow", "static", 0, END, { intensity: 80 });

for (const [pi, p] of phrases.entries()) {
  const { t0, t1 } = p;
  const isDrop = p.first && near(dropTimes, t0);
  const isBreak = p.first && near(breakTimes, t0);
  const isIntro = pi === 0;
  const isOutro = t1 >= END - 0.1;
  const label = isIntro ? "Intro" : isDrop ? `Drop ${dropTimes.findIndex((d) => Math.abs(d - t0) < 0.3) + 1}`
    : isBreak ? "Energy falls away" : isOutro ? "Outro" : `${p.level[0].toUpperCase()}${p.level.slice(1)} energy`;
  if (p.first || isDrop) markers.push({ id: `m${markers.length + 1}`, name: label, time: r3(t0), kind: "section" });
  names.push(`${r3(t0)}–${r3(t1)} ${label}`);
  const color = COLORS[colorN++ % COLORS.length];
  let body = t0;

  if (isDrop) {
    // Two bars: the whole ring up, flames, the salt flashes white.
    const t2 = barsIn(t0, t1)[2] ?? t1;
    water(RING, `${label} · full ring`, "static", t0, t2 - t0);
    rec(RING_L, `${label} · white flash`, "static", t0, t2 - t0, { color: WHITE });
    rec(VFLAME, `${label} · flames`, "sparkle", t0, t2 - t0, { cycles: 8, intensity: 30 });
    rec(SFOOT, `${label} · salt flash`, "static", t0, t2 - t0, { color: "#ffffff" });
    rec(VLIGHT, `${label} · lava flare`, "static", t0, t2 - t0, { color: LAVA });
    body = t2;
  }
  if (body >= t1) continue;

  if (isIntro) {
    laps(RING, "Intro · ring wakes", body, t1, 0.25, { intensity: 35, order: "clockwise" });
    rec(RING_L, "Intro · ember glow", "static", body, t1 - body, { color: EMBER, intensity: 40 });
    rec(VLIGHT, "Intro · lava breathes", "pulse", body, t1 - body, { cycles: barsIn(body, t1).length, color: LAVA });
    rec(SFOOT, "Intro · salt glow", "static", body, t1 - body, { intensity: 60 });
  } else if (isBreak || p.level === "low") {
    laps(RING, `${label} · slow ripple`, body, t1, 0.5, { intensity: 45, order: "counter-clockwise", spread: 0.6 });
    rec(RING_L, `${label} · ember`, "static", body, t1 - body, { color: isBreak ? LAVA : EMBER, intensity: 50 });
    rec(VLIGHT, `${label} · red throb`, "pulse", body, t1 - body, { cycles: barsIn(body, t1).length, color: LAVA });
    rec(SFOOT, `${label} · salt wave`, "wave", body, t1 - body, { cycles: Math.max(1, Math.round(barsIn(body, t1).length / 2)), order: "clockwise", color: "#ffffff" });
  } else if (p.level === "mid") {
    onBeats(ODD, `${label} · odd jets on 1 & 3`, body, t1, { every: 2, offset: 0, intensity: 75 });
    onBeats(EVEN, `${label} · even jets on 2 & 4`, body, t1, { every: 2, offset: 1, intensity: 75 });
    rec(RING_L, `${label} · ring colour`, "static", body, t1 - body, { color, intensity: 85 });
    rec(VLIGHT, `${label} · lava light`, "static", body, t1 - body, { color: LAVA });
    rec(SFOOT, `${label} · salt pulses on the bar`, "pulse", body, t1 - body, { cycles: barsIn(body, t1).length, isWater: false, color: SALT });
  } else {
    const look = HIGH_LOOKS[highN++ % HIGH_LOOKS.length];
    if (look === "lap") laps(RING, `${label} · one lap a bar`, body, t1, 1, { order: "clockwise" });
    if (look === "sectors") laps(RING, `${label} · sectors run back`, body, t1, 2, { order: "counter-clockwise", spread: 0.35 });
    if (look === "ripple") laps(RING, `${label} · double ripple`, body, t1, 2, { order: "clockwise", spread: 0.5 });
    if (look === "halves") {
      onBeats(HALF_A, `${label} · sectors 1 3 5 on the beat`, body, t1, { every: 2, offset: 0 });
      onBeats(HALF_B, `${label} · sectors 2 4 6 on the off beat`, body, t1, { every: 2, offset: 1 });
    }
    rec(RING_L, `${label} · ring colour`, "static", body, t1 - body, { color });
    rec(VLIGHT, `${label} · lava light`, "static", body, t1 - body, { color: LAVA });
    onBeats(VFLAME, `${label} · flames on the downbeat`, body, t1, { every: 4, isWater: false, intensity: 30 });
    onBeats(SFOOT, `${label} · salt on the beat`, body, t1, { isWater: false, color: "#ffffff" });
  }
}
// Last two bars: everything up together.
const fin = bars.at(-2) ?? END - 4;
water(RING, "Finale · full ring", "static", fin, END - fin);
rec(VFLAME, "Finale · flames", "pulse", fin, END - fin, { cycles: 4, intensity: 30 });

// ── compile ──────────────────────────────────────────────────────────────────────────────────
const e = proj.engineering;
const items = inventory(fixtures, e.site_models, poolCenter(e.geometry, e.params, e.pool_type));
const studio = { ...readStudio({}), groups: G, recipes, markers, tempo: [{ time: 0, bpm: A.bpm }],
  site: { ...(proj.programmer?.studio?.site || {}), windMs: 0 } };
const { clips, issues } = compileStudio(studio, items);
if (issues.length) { console.log("issues:", issues.slice(0, 8)); process.exitCode = 1; }
const byTrack = new Map();
for (const c of clips) (byTrack.get(c.trackId) || byTrack.set(c.trackId, []).get(c.trackId)).push(c);
proj.timelineTracks = items.flatMap((it) => (it.tracks || []).map((t) => ({ id: t.id, fixtureId: it.id, deviceId: it.id, label: `${it.label} · ${String(t.type).replace(/_/g, " ")}`,
  type: t.type, color: t.color || "#65d9d0", muted: false, solo: false, clips: byTrack.get(t.id) || [] })));

const now = new Date().toISOString();
const audioBytes = fs.readFileSync(audioPath), audioStat = fs.statSync(audioPath);
const sha256 = crypto.createHash("sha256").update(audioBytes).digest("hex");
const audioName = `${title.replace(/[^\w]+/g, "_").replace(/^_|_$/g, "")}.m4a`, packaged = `assets/audio_programmer--${audioName}`;
const NAME = `Crossed Spires Roundabout — Volcano · ${title}`;
proj.programmer = { ...proj.programmer, studio, timelineClips: clips, cues: [], audioDuration: END, audioFile: null, audioBuffer: null,
  audioFileReference: { name: audioName, path: null, size: audioStat.size, type: "audio/mp4", lastModified: audioStat.mtimeMs },
  musicCache: { analysis: A }, stems: null };
proj.automation = { ...(proj.automation || {}), audioData: null };
proj.show = { ...proj.show, id: "aquaflow-crossed-spires-afar-show", name: NAME, bpm: A.bpm, duration: END, loop: false };
proj.project = { ...proj.project, name: NAME, revision: (proj.project?.revision || 1) + 1, modifiedAt: now };
const model = proj.assetManifest.assets.find((a) => a.role === "site_model");
proj.assetManifest = { ...proj.assetManifest, generatedAt: now, projectPath: out, assets: [model,
  { id: "audio:programmer", role: "audio", source: "file", name: audioName, type: "audio/mp4", path: null, relativePath: null,
    size: audioStat.size, locator: { field: "programmer.audioFileReference" }, packaged, sha256 }] };
proj.savedAt = now;

const notes = [
  `${NAME}`, `Song: ${title} · ${A.duration} s · ${A.bpm} BPM · ${A.beats.length} beats · ${A.bars.length} bars (4/4)`,
  `Drops (energy comes in): ${A.drops.map((d) => `${d.time} s (${d.from} → ${d.to})`).join(", ")}`,
  `Energy falls away: ${A.breakdowns.map((d) => `${d.time} s (${d.from} → ${d.to})`).join(", ")}`, "",
  "Sections (analysis):", ...A.sections.map((s) => `  ${s.start}–${s.end} s · ${s.bars} bars · energy ${s.energy} (${s.level})`), "",
  "Phrases programmed:", ...names.map((n) => `  ${n}`), "",
  `${recipes.length} patterns · ${clips.length} cues. Water starts ${LEAD} s before the beat so the jets peak on it.`,
].join("\n");
const files = readZip(new Uint8Array(fs.readFileSync(srcPath)));
fs.writeFileSync(out, createZip([
  { name: "project.aqua", data: JSON.stringify(proj) },
  { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) },
  { name: "design-notes.txt", data: notes }, { name: "music-analysis.json", data: JSON.stringify(A) },
  { name: model.packaged, data: files.get(model.packaged) },
  { name: packaged, data: new Uint8Array(audioBytes) },
]));
console.log(notes.split("\n").slice(0, 4).join("\n"));
console.log(`→ ${out} · ${phrases.length} phrases · ${recipes.length} patterns · ${clips.length} cues · ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
