// Crossed Spires Roundabout — the site with a song and NO patterns, for programming by hand.
//   vite-node blank-crossed-spires-music.mjs <design.aquapkg> <audio.m4a> <out.aquapkg> [title] [analysis.json]
// <design.aquapkg> is build-crossed-spires.mjs output; its model (with the running water) is copied
// unchanged, its show patterns are dropped. The song is embedded; fixture groups (the ring, odd /
// even jets, six sectors, the ring's lights) are kept ready in Show Studio. With an analysis
// (analyze-song.py) the tempo is set and the analysis is stored beside the project.
import fs from "node:fs";
import crypto from "node:crypto";
import { readZip, zipText, createZip } from "/src/project/zipStore.js";
import { inventory, readStudio } from "/src/show/showModel.js";
import { poolCenter } from "/src/engineering/geometryContract.js";

const [srcPath, audioPath, out, title = "New music", analysisPath = null] = process.argv.slice(2);
const files = readZip(new Uint8Array(fs.readFileSync(srcPath)));
const proj = JSON.parse(zipText(files.get("project.aqua")));
const A = analysisPath ? JSON.parse(fs.readFileSync(analysisPath, "utf8")) : null;
const fixtures = proj.engineering.fixtures, e = proj.engineering;

const jets = fixtures.filter((f) => /^run-\d\d$/.test(f.id)).sort((a, b) => a.id.localeCompare(b.id)).map((f) => f.id);
const G = [];
const group = (key, name, ids, color) => G.push({ id: `group-${key}`, name, memberFixtureIds: ids, orderMode: "engineering", color });
const sector = (k) => jets.slice(k * 15, k * 15 + 15);
group("ring", "Running ring · 90 jets", jets, "#9fe8ff");
group("ring-odd", "Ring · odd jets", jets.filter((_, i) => i % 2 === 0), "#9fe8ff");
group("ring-even", "Ring · even jets", jets.filter((_, i) => i % 2 === 1), "#9fe8ff");
for (let k = 0; k < 6; k++) group(`ring-sector-${k + 1}`, `Ring · sector ${k + 1}`, sector(k), "#9fe8ff");
group("ring-lights", "Running ring lights", jets.map((id) => `${id}-light`), "#ff7a10");

const audioBytes = fs.readFileSync(audioPath), audioStat = fs.statSync(audioPath);
const durationS = Number(A?.duration) || Number(process.env.AUDIO_SECONDS);
if (!(durationS > 0)) throw new Error("Give an analysis file, or AUDIO_SECONDS, for the song's length.");
const items = inventory(fixtures, e.site_models, poolCenter(e.geometry, e.params, e.pool_type));
const studio = { ...readStudio({}), groups: G, recipes: [], markers: [], ...(A?.bpm ? { tempo: [{ time: 0, bpm: A.bpm }] } : {}),
  site: { ...(proj.programmer?.studio?.site || {}), windMs: 0 } };
proj.timelineTracks = items.flatMap((it) => (it.tracks || []).map((t) => ({ id: t.id, fixtureId: it.id, deviceId: it.id,
  label: `${it.label} · ${String(t.type).replace(/_/g, " ")}`, type: t.type, color: t.color || "#65d9d0", muted: false, solo: false, clips: [] })));

const now = new Date().toISOString();
const sha256 = crypto.createHash("sha256").update(audioBytes).digest("hex");
const audioName = `${title.replace(/[^\w]+/g, "_").replace(/^_|_$/g, "")}.m4a`, packaged = `assets/audio_programmer--${audioName}`;
const NAME = `Crossed Spires Roundabout — Volcano · ${title}`;
proj.programmer = { ...proj.programmer, studio, timelineClips: [], cues: [], audioDuration: durationS, audioFile: null, audioBuffer: null,
  audioFileReference: { name: audioName, path: null, size: audioStat.size, type: "audio/mp4", lastModified: audioStat.mtimeMs },
  musicCache: A ? { analysis: A } : {}, stems: null };
proj.automation = { ...(proj.automation || {}), audioData: null };
proj.show = { ...proj.show, id: "aquaflow-crossed-spires-blank-show", name: NAME, ...(A?.bpm ? { bpm: A.bpm } : {}), duration: durationS, loop: false };
proj.project = { ...proj.project, name: NAME, revision: (proj.project?.revision || 1) + 1, modifiedAt: now };
const model = proj.assetManifest.assets.find((a) => a.role === "site_model");
proj.assetManifest = { ...proj.assetManifest, generatedAt: now, projectPath: out, assets: [model,
  { id: "audio:programmer", role: "audio", source: "file", name: audioName, type: "audio/mp4", path: null, relativePath: null,
    size: audioStat.size, locator: { field: "programmer.audioFileReference" }, packaged, sha256 }] };
proj.savedAt = now;

fs.writeFileSync(out, createZip([
  { name: "project.aqua", data: JSON.stringify(proj) },
  { name: "manifest.json", data: JSON.stringify(proj.assetManifest, null, 2) },
  ...(A ? [{ name: "music-analysis.json", data: JSON.stringify(A) }] : []),
  { name: model.packaged, data: files.get(model.packaged) },          // the model, byte for byte
  { name: packaged, data: new Uint8Array(audioBytes) },
]));
console.log(`→ ${out} · song ${durationS} s${A?.bpm ? ` · ${A.bpm} BPM` : ""} · 0 patterns · 0 cues · ${G.length} groups · model ${model.sha256.slice(0, 12)} · ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
