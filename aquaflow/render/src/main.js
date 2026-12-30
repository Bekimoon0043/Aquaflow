// AquaFlow Render: open a project, choose the picture, render stills and video.
import { RenderEngine, LOOK, SKIES, skyLook } from "./engine/engine.js";
import { WATER_COLOURS } from "@af/engineering/waterLooks.js";
import { loadRenderProject, defaultView } from "./project.js";
import { audioFile } from "./audio.js";
import { applyFallingWater, applyJobFallingWater } from "./swing.js";
import { LENS, SHUTTER_ANGLES, withLens, jetDepthAt, shutterSeconds, shutterTime } from "./camera.js";
import { frameName, sidecarName, sequencePrefix, settingsKey, planResume, sidecarOf, sequenceNote, wavBytes, fnv } from "./output.js";
import { DOF_SUB } from "./engine/lens.js";
import { poseModels } from "./motion.js";
import * as THREE from "three";
import { EYE, aimOf, camAt, look, walk, keyInput } from "./walk.js";

const $ = (h) => { const t = document.createElement("template"); t.innerHTML = h.trim(); return t.content.firstChild; };
const desk = window.afrDesktop || null, SIZES = { "1280x720": "HD 720", "1920x1080": "Full HD", "2560x1440": "QHD", "3840x2160": "4K" };
const FILMS = { live: "Preview", draft: "Draft (4 samples)", good: "Good (10 samples)", final: "Final (24 samples)" };
const app = document.getElementById("app");
app.append($(`<header><b>AquaFlow Render</b><span class="name"></span><button data-a="open">Open project…</button></header>`),
  $(`<div id="view"><canvas width="960" height="540" hidden></canvas><div class="empty"><div>Open an AquaFlow project (.aquapkg or .aqua), or drop it here.</div><button class="main" data-a="open">Open project…</button></div><div id="busy"></div></div>`),
  $(`<aside>
    <h2>Camera</h2><label>View<select name="view"></select></label><label>Lens<input type="range" name="fov" min="15" max="90" step="1" value="45"><output></output></label><p class="note">Drag to turn, right-drag to move, wheel to come closer.</p>
    <label class="check" title="Explore the site on foot at eye height: W A S D or the arrow keys walk, Shift runs, drag to look round, the wheel takes steps. You follow the ground and steps; walls and equipment stop you."><input type="checkbox" name="walk">Walk through (W A S D, drag to look)</label>
    <label class="check" title="Sharp at the focus distance, soft in front of it and behind it, as through a real lens"><input type="checkbox" name="dof">Depth of field</label>
    <div class="dofbox" hidden><label title="How far from the camera the picture is sharp. Empty: the point the camera looks at. A camera key with its own focus wins.">Focus (m)<input type="number" name="focus" min="0.1" step="0.1" placeholder="auto: where the camera looks"></label>
    <label title="How far a far-away light spreads, in % of the picture's width: 1 % is gentle, 3 % strong. What is nearer than half the focus distance blurs more.">Blur<input type="range" name="aperture" min="0" max="5" step="0.1" value="${LENS.aperture}"><output></output></label>
    <div class="row"><button data-a="focus" title="Then click what should be sharp: a wall, the ground, a running jet">Focus here</button><button data-a="autofocus" title="Sharp where the camera looks">Auto focus</button></div>
    <p class="note">Takes ${DOF_SUB[4]} / ${DOF_SUB[10]} / ${DOF_SUB[24]} samples a frame (Draft / Good / Final): about twice the time. The blur shows when the picture stands still.</p></div>
    <h2>Sky</h2><label>Sky<select name="sky"><option value="night">Night</option><option value="overcast">Overcast</option><option value="sunny">Sunny</option><option value="golden">Golden hour</option></select></label>
    <div class="daysky" hidden>${[["sunEl", "Sun height", 1, 90, 1], ["sunAz", "Sun direction", 0, 360, 5], ["clouds", "Clouds", 0, 1, .05], ["haze", "Haze", 0, 1, .05]].map(([k, l, a, b, s]) => `<label>${l}<input type="range" name="${k}" min="${a}" max="${b}" step="${s}" value="${a}" data-day><output></output></label>`).join("")}</div>
    <h2>Light and water</h2>
    ${[["exposure", "Exposure", .3, 2.5, .05], ["site", "Site light", 0, 3, .05], ["lampGain", "Show lights", .2, 2.5, .05], ["bloom", "Glow", 0, 3, .05], ["air", "Damp air", 0, 4, .05], ["mist", "Spray mist", 0, 2.5, .05], ["chop", "Waves", .1, 2.5, .05], ["reflect", "Reflections", 0, 2, .05], ["wet", "Wet ground", 0, 1, .05, 0], ["windK", "Wind", 0, 4, .1]].map(([k, l, a, b, s, v = 1]) => `<label>${l}<input type="range" name="${k}" min="${a}" max="${b}" step="${s}" value="${v}"><output></output></label>`).join("")}
    <h2>Water</h2><label title="Natural: drops and spray. Real water: a full jet that tears into spray at the top and rains back down, lit by its lamps. Clean: a bright cord that opens into a fine plume and ends at its highest point, without loose drops, mist or falling water">Jets<select name="jetLook"><option value="natural">Natural (drops and spray)</option><option value="real">Real water (falls back as rain)</option><option value="smooth">Clean water (ends at the top)</option></select></label>
    <label title="How thick the real or clean jets are drawn">Jet thickness<input type="range" name="jetWidth" min="0.5" max="6" step="0.05" value="1"><output></output></label><label class="row" title="Water stops and splashes where it hits a model (equipment, roofs, people), or drips from what it strikes from below. Off: it passes through, as before (faster)"><input type="checkbox" name="collide" checked> Water hits objects</label><label title="The colour of natural water (rivers, natural pools) over its bed">Water colour<select name="waterColour">${Object.entries(WATER_COLOURS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("")}</select></label>
    ${[["clarity", "Water clarity", .2, 3, .05, "How far you see into the water: less = murkier, more = clearer"], ["caustics", "Caustics", 0, 2, .05, "The net of sunlight the waves focus on the bed (sun only)"]].map(([k, l, a, b, s, h]) => `<label title="${h}">${l}<input type="range" name="${k}" min="${a}" max="${b}" step="${s}" value="1"><output></output></label>`).join("")}
    <div class="row"><button data-a="reset">Reset</button><button data-a="logo">Logo…</button></div>
    <div class="swing" hidden><h2>Swing nozzles</h2>
    <label>Falling water<select name="fall"><option value="project">As in the project</option><option value="show">Show on all</option><option value="hide">Hide on all</option><option value="groups">Choose by group</option></select></label>
    <div class="fallgroups" hidden></div><p class="note" id="fallnote"></p></div>
    <h2>Output</h2><label>Size<select name="size">${Object.entries(SIZES).map(([k, v]) => `<option value="${k}"${k === "1920x1080" ? " selected" : ""}>${v}</option>`).join("")}</select></label>
    <label>Quality<select name="quality">${Object.entries(FILMS).filter(([k]) => k !== "live").map(([k, v]) => `<option value="${k}"${k === "good" ? " selected" : ""}>${v}</option>`).join("")}</select></label>
    <label>Frames / s<select name="fps"><option>24</option><option selected>30</option><option>60</option></select></label>
    <label>From (s)<input type="number" name="from" min="0" step="0.1" value="0"></label><label>To (s)<input type="number" name="to" min="0" step="0.1" value="0"></label>
    <label class="check"><input type="checkbox" name="sound" checked>With the song</label>
    <label class="check" title="A moving camera blurs the picture as a film camera does. Only with the show's camera track; stills stay sharp."><input type="checkbox" name="mblur" checked>Camera motion blur</label>
    <label title="How long the shutter is open for a frame: 180° is half the frame's time, the usual film look. A wider angle blurs more.">Shutter<select name="shutter">${SHUTTER_ANGLES.map((a) => `<option value="${a}"${a === 180 ? " selected" : ""}>${a}°${a === 180 ? " (film)" : ""}</option>`).join("")}</select></label>
    <label class="ondisk" hidden title="A film file, or one numbered PNG per frame in a folder, for editing programs. A stopped image sequence continues where it stopped when it is rendered into the same folder again.">Film as<select name="format"><option value="video">Film file (MP4)</option><option value="sequence">Image sequence (PNG)</option></select></label>
    <div class="row"><button data-a="still">Save still…</button><button class="main" data-a="video">Render video…</button></div><button data-a="views" hidden title="One still of every saved view, at this size and quality, at the time shown">Render all views…</button><button data-a="cancel" hidden>Stop rendering</button><p class="note" id="msg"></p></aside>`),
  $(`<footer><button data-a="play">Play</button><input type="range" name="time" min="0" max="1" step="0.01" value="0" aria-label="Show time"><time></time></footer>`));
const q = (s) => app.querySelector(s), canvas = q("canvas"), msg = (t, bad) => { const m = q("#msg"); m.textContent = t; m.classList.toggle("bad", !!bad); }, busy = (t = "") => { q("#busy").textContent = t; };

let engine = null, prj = null, cam = null, t = 0, playing = null, job = null, dirty = 0, drawing = false;
const base = structuredClone(LOOK), K = ["exposure", "lampGain", "bloom", "air", "mist", "chop", "reflect"];
const DAY = ["sunEl", "sunAz", "clouds", "haze"];
/** The day controls to the chosen sky: its preset, or the project's own sun and clouds when the project has that sky. */
function syncSky() {
  const sky = q("[name=sky]").value, own = prj?.studio?.look || {}, p = { ...SKIES[sky] }; q(".daysky").hidden = !SKIES[sky]; if (!SKIES[sky]) return;
  if (own.sky === sky) for (const k of DAY) if (Number.isFinite(own[k])) p[k] = own[k];
  for (const k of DAY) q(`[name=${k}]`).value = p[k];
}
function applyLook() {
  if (!engine) return; const own = prj?.studio?.look || {}, v = (n) => Number(q(`[name=${n}]`).value), sky = q("[name=sky]").value;
  // the sky preset first (skyLook), then the sliders scale what it gives
  const L = engine.look, b = skyLook({ ...base, ...own, sky, ...(SKIES[sky] ? Object.fromEntries(DAY.map((k) => [k, v(k)])) : {}) });
  Object.assign(L, structuredClone(b)); for (const k of K) L[k] = b[k] * v(k); L.wide = b.wide * v("bloom"); L.site = b.site.map((x) => x * v("site")); L.wind = b.wind.map((x) => x * v("windK")); L.wet = Math.max(Number(b.wet) || 0, v("wet"));
  // the water: its colour preset, the clarity and caustics sliders scale the project's own (engine waterLook)
  L.jetLook = q("[name=jetLook]").value; L.jetWidth = v("jetWidth"); L.collide = q("[name=collide]").checked;
  L.waterColour = q("[name=waterColour]").value; L.clarity = (Number(b.clarity) > 0 ? Number(b.clarity) : 1) * v("clarity"); L.caustics = (Number.isFinite(Number(b.caustics)) ? Number(b.caustics) : 1) * v("caustics");
  // the lens: depth of field, focus distance (empty = where the camera looks), blur in % of the picture's width
  L.dof = q("[name=dof]").checked; L.focus = Math.max(0, Number(q("[name=focus]").value) || 0); L.aperture = v("aperture"); q(".dofbox").hidden = !L.dof;
  for (const i of app.querySelectorAll("aside input[type=range]")) i.parentElement.querySelector("output").textContent = ["fov", "sunEl", "sunAz"].includes(i.name) ? `${i.value}°` : i.name === "aperture" ? `${Number(i.value).toFixed(1)} %` : `${Math.round(i.value * 100)} %`;
}
/** The camera at a show time, with its lens (camera.js withLens): the track's (its keys may carry focus and blur), else the view in the window. `keep` = false leaves the window's view alone (a film's shutter samples). */
const cameraNow = (time, keep = true) => {
  const f = q("[name=view]").value === "track" ? prj.cameraAt(time) : null;
  if (f) { const c = { position: { ...f.position }, target: { ...f.target }, fov: f.fov, roll: f.roll }; if (keep) cam = c; return withLens({ ...c, focus: f.focus, aperture: f.aperture, apertureShare: f.apertureShare }, engine.look); }
  return withLens({ ...cam, fov: Number(q("[name=fov]").value) }, engine.look);
};
const settle = () => { const gl = engine.renderer.getContext(), p = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); };

async function draw(time, opt, camera = cameraNow(time)) { drawing = true; try { return await engine.renderFrame(time, camera, opt); } finally { drawing = false; } }
async function loop() {
  requestAnimationFrame(loop); if (!prj || job || drawing) return;
  if (playing) { t = prj.song ? prj.song.el.currentTime : playing.t0 + (performance.now() - playing.at) / 1000; if (t >= prj.duration) { t = prj.duration; stop(); } showTime(); dirty = performance.now(); }
  if (walking() && keys.size) { const now = performance.now(), dt = Math.min(0.1, (now - (walkAt || now)) / 1000); walkAt = now; const n = walk(cam, keyInput(keys), dt, groundAt); if (n !== cam) { cam = n; dirty = now; } } else walkAt = 0;
  if (!dirty) return; const still = !playing && performance.now() - dirty > 350;
  if (still) { dirty = 0; drawing = true; busy("Refining…"); await new Promise((r) => setTimeout(r, 20)); await draw(t, { width: 960, height: 540, quality: "draft", pause: async () => { settle(); await new Promise((r) => setTimeout(r, 0)); } }); busy(); }
  else { await draw(t, { width: 640, height: 360, quality: "live" }); settle(); }
}
// Swing nozzles: show or hide the water that falls back from the top of their arcs.
const FALL = { project: "As in the project", show: "Show", hide: "Hide" };
function setupSwing() {
  const gs = prj?.swing || [], box = q(".fallgroups"); q(".swing").hidden = !gs.length; q("[name=fall]").value = "project"; box.innerHTML = ""; box.hidden = true;
  gs.forEach((g, i) => {
    const l = $(`<label><span></span><select data-g="${i}">${Object.entries(FALL).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>`);
    l.querySelector("span").textContent = `${g.name} (${g.ids.length})`; l.title = g.name;
    l.querySelector("option").textContent = `As in the project (${g.hidden === 0 ? "show" : g.hidden === g.ids.length ? "hide" : `${g.hidden} hidden`})`; box.append(l);
  });
  applyFall();
}
function applyFall() {
  if (!prj?.swing?.length) return; const mode = q("[name=fall]").value, byGroup = {}; q(".fallgroups").hidden = mode !== "groups";
  for (const s of app.querySelectorAll("[data-g]")) byGroup[prj.swing[Number(s.dataset.g)].key] = s.value;
  const n = applyFallingWater(prj.scene.jets, mode, byGroup, prj.swing), all = prj.swing.reduce((m, g) => m + g.ids.length, 0);
  q("#fallnote").textContent = `${n} of ${all} hidden. Hidden water vanishes just past the top of its arc; none falls back or lands.`; touch();
}
const touch = () => { dirty = performance.now(); }, showTime = () => { q("[name=time]").value = t; const f = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`; q("time").textContent = `${f(t)} / ${f(prj?.duration || 0)}`; };
function stop() { playing = null; prj?.song?.el.pause(); q("[data-a=play]").textContent = "Play"; touch(); }
function play() { if (!prj) return; if (playing) return stop(); if (t >= prj.duration - 0.05) t = 0; playing = { t0: t, at: performance.now() }; if (prj.song) { prj.song.el.currentTime = t; prj.song.el.play().catch(() => {}); } q("[data-a=play]").textContent = "Pause"; }

async function load(bytes, name) {
  if (playing) stop(); busy("Opening project…"); msg("");
  try {
    engine ||= new RenderEngine({ canvas }); engine.beforeFrame = (t) => poseModels(prj, engine, t);   // moving objects and model clips at every frame's show time
    const next = await loadRenderProject(bytes, name); prj?.layer.dispose(); prj = next; prj.digest = `${bytes.length}-${fnv(bytes)}`; engine.setScene(prj.scene); q("[data-a=views]").hidden = !prj.views.length; q(".ondisk").hidden = !disk; q("[name=sky]").value = SKIES[prj.studio?.look?.sky] ? prj.studio.look.sky : "night"; q("[name=jetLook]").value = ["smooth", "real"].includes(prj.studio?.look?.jetLook) ? prj.studio.look.jetLook : "natural"; q("[name=jetWidth]").value = Number(prj.studio?.look?.jetWidth) > 0 ? prj.studio.look.jetWidth : 1; q("[name=waterColour]").value = WATER_COLOURS[prj.studio?.look?.waterColour] ? prj.studio.look.waterColour : "clear";
    { const own = prj.studio?.look || {}; q("[name=dof]").checked = own.dof === true; q("[name=collide]").checked = own.collide !== false; q("[name=focus]").value = Number(own.focus) > 0 ? Number(own.focus) : ""; q("[name=aperture]").value = Number.isFinite(Number(own.aperture)) && own.aperture !== null ? Number(own.aperture) : LENS.aperture; picking = false; }
    syncSky(); applyLook(); setupSwing();
    cam = defaultView(prj.scene); const views = [...(prj.track.enabled && prj.track.keys.length ? [["track", "Camera track of the show"]] : []), ["free", "Free view"], ...prj.views.map((v, i) => [`v${i}`, v.name])];
    q("[name=view]").innerHTML = views.map(([k, l]) => `<option value="${k}"></option>`).join(""); views.forEach(([, l], i) => { q("[name=view]").options[i].textContent = l; });
    q(".name").textContent = `${prj.name}: ${prj.counts.jets} jets, ${prj.counts.lamps} lights${prj.song ? `, ${prj.song.name}` : ""}`; q("[name=time]").max = prj.duration; q("[name=to]").value = prj.duration.toFixed(1); t = 0; canvas.hidden = false; q(".empty").hidden = true; showTime(); touch();
    if (prj.warnings.length) msg(prj.warnings.join(" "), true);
  } catch (e) { console.error(e); msg(`The project could not be opened: ${e.message}`, true); } finally { busy(); }
}
async function open() {
  if (desk) { const f = await desk.openProject(); if (f) await load(new Uint8Array(f.bytes), f.name); return; }
  const i = $(`<input type="file" accept=".aqua,.aquapkg,.aquashow,.json">`); i.onchange = async () => i.files[0] && load(new Uint8Array(await i.files[0].arrayBuffer()), i.files[0].name); i.click();
}
async function save(blob, name) { if (desk) return desk.save(name, new Uint8Array(await blob.arrayBuffer())); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); return name; }
const outSize = () => q("[name=size]").value.split("x").map(Number), pause = async () => { settle(); await new Promise((r) => setTimeout(r, 0)); if (job?.stop) throw Object.assign(new Error("stopped"), { name: "AbortError" }); };
const lock = (on) => { for (const e of app.querySelectorAll("button,select,input")) if (e.dataset.a !== "cancel") e.disabled = on; q("[data-a=cancel]").hidden = !on; desk?.busy(on); };
const stem = () => prj.name.replace(/[^\w]+/g, "_").replace(/^_|_$/g, "").slice(0, 60) || "AquaFlow";

async function still() {
  if (!prj || job) return; if (playing) stop(); const [width, height] = outSize(), at = performance.now(); job = {}; lock(true); msg("");
  try { while (drawing) await new Promise((r) => setTimeout(r, 10)); busy("Rendering still…"); await draw(t, { width, height, quality: q("[name=quality]").value, pause }); const b = await new Promise((r) => canvas.toBlob(r, "image/png")); const s = Math.round((performance.now() - at) / 1000), p = await save(b, `${stem()}_${t.toFixed(1)}s.png`); msg(p ? `Still saved (${s} s): ${p}` : "Not saved."); }
  catch (e) { msg(e.name === "AbortError" ? "Stopped." : `The still failed: ${e.message}`, e.name !== "AbortError"); } finally { job = null; lock(false); busy(); touch(); }
}
const disk = desk?.writeFile ? desk : null;   // the desktop program's files (desktop/preload.cjs): a browser has none
const pngBytes = async () => new Uint8Array(await (await new Promise((r) => canvas.toBlob(r, "image/png"))).arrayBuffer());
const hms = (s) => (s > 5400 ? `${(s / 3600).toFixed(1)} h` : s > 90 ? `${Math.round(s / 60)} min` : `${Math.round(s)} s`);
/** Camera motion blur: the camera of each sub-frame across the shutter of the frame at show time s. Only the show's camera track moves. */
const shutterCameraFor = (s, shutterS) => (shutterS > 0 && q("[name=view]").value === "track" && prj.track.keys.length > 1 ? (k) => cameraNow(shutterTime(prj.track.keys, s, shutterS, k), false) : null);
const planOf = async ({ width, height, fps, from, to }) => { const { planBake } = await import("@af/video/bakedTimeline.js"); return { ...planBake({ resolution: "1080p", fps, startS: from, durationS: to - from, prerollS: 0 }), width, height }; };

/**
 * Renders the film. shutter: the camera's shutter angle in degrees (0: no camera motion blur). file: a path the desktop
 * program may write (chosen in its dialog, or a job's "out"): the film is written there while it renders, so a render
 * that is stopped or fails keeps what it has (`stopped` = why it ended early), and at the end it is rewritten as a
 * standard MP4. Without it (a browser) the film is held in memory and returned as `blob`; stopping loses it.
 */
export async function renderVideo({ width, height, fps, from, to, quality, sound, shutter = 0, file = null, onFrame = () => {} }) {
  const [{ frameShowTime, frameTimestamp }, { openBakedEncoder }] = await Promise.all([import("@af/video/bakedTimeline.js"), import("@af/video/bakedEncoder.js")]);
  const bake = await planOf({ width, height, fps, from, to }), shutterS = shutterSeconds(shutter, bake.fps), on = file && disk ? { id: null, path: file } : null;
  // the file takes the encoder's own extension (.mp4; .webm on a PC without an H.264 encoder)
  const stream = on && { begin: async ({ ext }) => { on.path = `${file.replace(/\.[^.\\/]+$/, "")}.${ext}`; on.id = await disk.openStream(on.path); }, write: (data, position) => disk.writeStream(on.id, data, position), reset: () => disk.resetStream(on.id) };
  const drop = async () => { if (on?.id) { await disk.closeStream(on.id); await disk.removeFile(on.path, null); } };
  canvas.width = width; canvas.height = height; let enc, done = 0, failed = null;
  try { enc = await openBakedEncoder(canvas, bake, { audio: sound && prj.song ? { file: prj.song.file, loopS: 0 } : null, ...(stream ? { stream, keyFrameInterval: 1 } : {}) }); } catch (e) { await drop(); throw e; }
  try { for (let i = 0; i < bake.frames; i++) { const s = frameShowTime(bake, i); await draw(s, { width, height, quality, frame: i, pause, shutterCamera: shutterCameraFor(s, shutterS) }); await enc.addFrame(frameTimestamp(bake, i), 1 / bake.fps); done = i + 1; onFrame(done, bake.frames, s); } }
  catch (e) { failed = e; }
  if (failed && !(on && done >= 2)) { await enc.cancel(); await drop(); throw failed; }   // in memory, or nothing worth keeping
  let out; try { out = await enc.finish(); } catch (e) { if (on) await disk.closeStream(on.id); throw Object.assign(failed || e, { kept: on?.path || null }); }
  let standard = null; if (on) { await disk.closeStream(on.id); standard = await standardFilm(on.path, failed ? done / bake.fps : null); }
  return { ...out, hasAudio: enc.hasAudio, audioNote: enc.audioNote, frames: bake.frames, done, seconds: done / bake.fps, file: on?.path || null, standard, stopped: failed };
}
/**
 * A film written while it rendered is a fragmented MP4 (it plays at any moment, which is the point). This rewrites it
 * as a standard MP4 without encoding again, cut to endS seconds when the render ended early (the song would run on).
 * false: it stays as written, which still plays in players but not in every editing program.
 */
async function standardFilm(path, endS = null) {
  if (!/\.mp4$/i.test(path)) return false;
  try {
    const bytes = await disk.readFile(path, null); if (!bytes || bytes.byteLength > 1.2e9) return false;
    const mb = await import("mediabunny"), input = new mb.Input({ source: new mb.BufferSource(bytes), formats: mb.ALL_FORMATS }), target = new mb.BufferTarget();
    const conv = await mb.Conversion.init({ input, output: new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target }), ...(endS > 0 ? { trim: { start: 0, end: endS } } : {}) });
    if (!conv.isValid) return false; await conv.execute(); if (!target.buffer?.byteLength) return false;
    await disk.writeFile(path, null, new Uint8Array(target.buffer)); return true;
  } catch (e) { console.warn("The film stays as it was written:", e); return false; }
}
/** What decides how the frames of a sequence look: a render into the same folder continues only when all of it is the same. */
const sequenceKey = (bake, quality, shutter) => settingsKey({ project: prj.digest, width: bake.width, height: bake.height, fps: bake.fps, from: bake.startS, frames: bake.frames, quality, shutter,
  view: q("[name=view]").value === "track" ? prj.track.keys : { ...cam, fov: Number(q("[name=fov]").value) }, look: engine.look, falls: prj.scene.jets.map((j) => (j.fallingWater === "hide" ? 1 : 0)).join("") });
/**
 * Renders the film as numbered PNG frames into the folder `dir` (desktop program), with the song as a WAV and a note
 * how to join them. Each frame is on disk as soon as it is rendered. A render into a folder that already holds
 * frames of the same settings continues after the last finished frame; frames of other settings are rendered over
 * when `overwrite()` agrees. Stopping throws an AbortError that carries `done`.
 */
export async function renderSequence({ width, height, fps, from, to, quality, sound, shutter = 0, dir, overwrite = async () => true, onFrame = () => {} }) {
  const { frameShowTime } = await import("@af/video/bakedTimeline.js"), bake = await planOf({ width, height, fps, from, to }), shutterS = shutterSeconds(shutter, bake.fps);
  const prefix = sequencePrefix(prj.name), key = sequenceKey(bake, quality, shutter), side = sidecarName(prefix), text = (o) => new TextEncoder().encode(typeof o === "string" ? o : JSON.stringify(o, null, 1));
  let old = null; try { const b = await disk.readFile(dir, side); old = b ? JSON.parse(new TextDecoder().decode(b)) : null; } catch { old = null; }
  const plan = planResume({ files: await disk.listFolder(dir), sidecar: old, key, frames: bake.frames, prefix });
  if (plan.clash && !(await overwrite())) return { cancelled: true };
  const info = (done) => text(sidecarOf({ key, project: prj.name, plan: bake, quality: typeof quality === "string" ? quality : "custom", view: q("[name=view]").selectedOptions[0]?.textContent || "", done }));
  await disk.writeFile(dir, side, info(plan.start)); let done = plan.start;
  try { for (let i = plan.start; i < bake.frames; i++) { const s = frameShowTime(bake, i); await draw(s, { width, height, quality, frame: i, pause, shutterCamera: shutterCameraFor(s, shutterS) }); await disk.writeFile(dir, frameName(prefix, i, bake.frames), await pngBytes()); done = i + 1; onFrame(done, bake.frames, s, plan.start); } }
  catch (e) { await disk.writeFile(dir, side, info(done)).catch(() => {}); throw Object.assign(e, { done, frames: bake.frames, dir }); }
  let audioName = null, audioNote = null;
  if (sound && prj.song) try {
    const { buildSoundtrack } = await import("@af/video/bakedEncoder.js"), buf = await buildSoundtrack({ file: prj.song.file, loopS: 0 }, bake);
    if (buf) { audioName = `${prefix}_audio.wav`; await disk.writeFile(dir, audioName, wavBytes(Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c)), buf.sampleRate)); } else audioNote = "the song could not be decoded";
  } catch (e) { audioName = null; audioNote = `the song could not be written (${e.message})`; }
  await disk.writeFile(dir, `${prefix}_README.txt`, text(sequenceNote({ prefix, plan: bake, quality: typeof quality === "string" ? quality : "custom", audioName }))); await disk.writeFile(dir, side, info(done));
  return { dir, prefix, frames: bake.frames, start: plan.start, resumed: plan.resumed, rendered: bake.frames - plan.start, first: frameName(prefix, 0, bake.frames), audioName, audioNote };
}
/** One still of every saved view at show time `time`, named after the view: into the folder `dir` (desktop program), else saved one by one. */
export async function renderViews({ width, height, quality, time, dir = null, onView = () => {} }) {
  const out = [];
  for (const [i, v] of prj.views.entries()) {
    onView(i + 1, prj.views.length, v.name); await draw(time, { width, height, quality, pause }, withLens({ position: { ...v.position }, target: { ...v.target }, fov: v.fov || 45 }, engine.look));
    const name = `${stem()}_${v.file}.png`; if (dir && disk) await disk.writeFile(dir, name, await pngBytes()); else await save(new Blob([await pngBytes()], { type: "image/png" }), name); out.push(name);
  }
  return out;
}
async function video() {
  if (!prj || job) return; if (playing) stop(); const [width, height] = outSize(), from = Number(q("[name=from]").value) || 0, to = Math.min(prj.duration, Number(q("[name=to]").value) || prj.duration);
  if (!(to > from)) return msg("\"To\" must be later than \"From\".", true); job = {}; msg("");
  const frames = disk && q("[name=format]").value === "sequence", set = { width, height, from, to, fps: Number(q("[name=fps]").value), quality: q("[name=quality]").value, sound: q("[name=sound]").checked, shutter: q("[name=mblur]").checked ? Number(q("[name=shutter]").value) : 0 };
  // On the desktop the place is chosen first: the film is written there while it renders.
  let dir = null, file = null; try { if (frames) dir = await disk.chooseFolder("Folder for the frames"); else if (disk) file = await disk.chooseSave(`${stem()}_${width}x${height}.mp4`); } catch (e) { job = null; return msg(e.message, true); }
  if (disk && !dir && !file) { job = null; return; }
  lock(true); const at = performance.now(), left = (i, n, i0 = 0) => hms(((performance.now() - at) / 1000 / Math.max(1, i - i0)) * (n - i)), noSound = (o) => (set.sound && prj.song && !o.hasAudio ? ` No sound: ${o.audioNote}.` : "");
  try {
    while (drawing) await new Promise((r) => setTimeout(r, 10));
    if (frames) {
      const o = await renderSequence({ ...set, dir, overwrite: async () => confirm("This folder holds frames that were rendered with other settings.\nRender over them?"), onFrame: (i, n, s, i0) => { t = s; showTime(); busy(`Frame ${i} of ${n}${i0 ? ` (continued at ${i0 + 1})` : ""}, ${left(i, n, i0)} left`); } });
      if (o.cancelled) msg("Not rendered: the folder keeps its frames.");
      else msg(`${o.rendered ? `${o.frames} frames saved` : `All ${o.frames} frames were already there`}${o.resumed && o.rendered ? ` (continued at frame ${o.start + 1})` : ""} (${hms((performance.now() - at) / 1000)}): ${dir}${set.sound && prj.song && !o.audioName ? ` No sound: ${o.audioNote}.` : ""}`);
    } else {
      const o = await renderVideo({ ...set, file, onFrame: (i, n, s) => { t = s; showTime(); busy(`Frame ${i} of ${n}, ${left(i, n)} left`); } });
      if (o.stopped) msg(`${o.stopped.name === "AbortError" ? "Rendering stopped" : `The video failed (${o.stopped.message})`}. The first ${o.done} frames (${o.seconds.toFixed(1)} s) are saved: ${o.file}`, o.stopped.name !== "AbortError");
      else { const p = o.file || (await save(o.blob, `${stem()}_${width}x${height}.${o.ext}`)); msg((p ? `Video saved (${hms((performance.now() - at) / 1000)}): ${p}` : "Not saved.") + noSound(o), !p); }
    }
  } catch (e) {
    const stopped = e.name === "AbortError";
    if (frames && e.done !== undefined) msg(`${stopped ? "Rendering stopped" : `The render failed (${e.message})`}. ${e.done} of ${e.frames} frames are in ${dir}. Render into the same folder again to continue.`, !stopped);
    else msg(stopped ? "Rendering stopped." : `The video failed: ${e.message}${e.kept ? ` What was rendered is in ${e.kept}` : ""}`, !stopped);
  } finally { job = null; lock(false); busy(); touch(); }
}
async function views() {
  if (!prj || job || !prj.views.length) return; if (playing) stop(); job = {}; msg(""); const [width, height] = outSize();
  let dir = null; try { if (disk) dir = await disk.chooseFolder("Folder for the views"); } catch (e) { job = null; return msg(e.message, true); } if (disk && !dir) { job = null; return; }
  lock(true); const at = performance.now();
  try { while (drawing) await new Promise((r) => setTimeout(r, 10)); const names = await renderViews({ width, height, quality: q("[name=quality]").value, time: t, dir, onView: (i, n, name) => busy(`View ${i} of ${n}: ${name}`) }); msg(`${names.length} views saved (${hms((performance.now() - at) / 1000)})${dir ? `: ${dir}` : "."}`); }
  catch (e) { msg(e.name === "AbortError" ? "Stopped. The views rendered so far are saved." : `The views failed: ${e.message}`, e.name !== "AbortError"); } finally { job = null; lock(false); busy(); touch(); }
}
async function logo() { const i = $(`<input type="file" accept="image/png,image/webp">`); i.onchange = async () => { if (i.files[0] && engine) { engine.setLogo(await createImageBitmap(i.files[0], { imageOrientation: "flipY" })); touch(); } }; i.click(); }

// Focus here: the next click in the picture sets the focus distance to what is there (the picture's depth, or a running jet in front of it).
let picking = false;
const pick = (on) => { picking = on; canvas.style.cursor = on ? "crosshair" : ""; if (on) msg("Click what should be sharp."); };
function focusAt(e) {
  const r = canvas.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height; pick(false); if (!engine || !prj || !(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return;
  const c = cameraNow(t, false), solid = engine.depthAt(u, v), jet = jetDepthAt(prj.scene.jets, (j) => (j.levelOf ? j.levelOf(t) : prj.history.level(j.id, t)), c, canvas.width / canvas.height, u, v);
  const d = Math.min(solid ?? Infinity, jet ?? Infinity); if (!Number.isFinite(d)) return msg("There is only sky there. Click a wall, the ground or a running jet.", true);
  q("[name=focus]").value = Math.max(0.1, d).toFixed(d < 10 ? 2 : 1); applyLook(); touch(); msg(`Focus: ${q("[name=focus]").value} m${jet !== null && jet <= d ? " (the jet)" : ""}.`);
}
const acts = { open, play, still, video, views, logo, cancel: () => { if (job) job.stop = true; }, focus: () => pick(!picking), autofocus: () => { pick(false); q("[name=focus]").value = ""; applyLook(); touch(); msg("Focus: where the camera looks."); },
  reset: () => { for (const i of app.querySelectorAll("aside input[type=range]:not([data-day])")) i.value = i.defaultValue; q("[name=dof]").checked = false; q("[name=focus]").value = ""; syncSky(); applyLook(); touch(); } };
app.addEventListener("click", (e) => { const a = e.target.closest("[data-a]"); if (a && !a.disabled) acts[a.dataset.a]?.(); });
app.addEventListener("input", (e) => { const n = e.target.name; if (n === "time") { t = Number(e.target.value); if (playing) { playing = { t0: t, at: performance.now() }; if (prj.song) prj.song.el.currentTime = t; } showTime(); touch(); } else if (e.target.type === "range") { applyLook(); touch(); } });
app.addEventListener("change", (e) => { if (e.target.name === "fall" || e.target.dataset.g !== undefined) applyFall(); if (e.target.name === "dof" || e.target.name === "focus") { applyLook(); touch(); } if (e.target.name === "sky") { syncSky(); applyLook(); touch(); } if (e.target.name === "waterColour" || e.target.name === "jetLook" || e.target.name === "collide") { applyLook(); touch(); } });
q("[name=view]").addEventListener("change", (e) => { const v = /^v(\d+)/.exec(e.target.value); if (v) { const w = prj.views[Number(v[1])]; cam = { position: { ...w.position }, target: { ...w.target }, fov: w.fov || 45 }; } if (e.target.value === "free") cam = { ...cam, roll: 0 }; q("[name=fov]").value = cam.fov || 45; applyLook(); touch(); });
let drag = null; canvas.addEventListener("pointerdown", (e) => { if (!prj || job) return; if (picking) return focusAt(e); drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey }; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener("contextmenu", (e) => e.preventDefault()); canvas.addEventListener("pointerup", () => { drag = null; });
const free = () => { if (q("[name=view]").value === "track") { q("[name=fov]").value = Math.round(cam.fov || 45); q("[name=view]").value = "free"; applyLook(); } };
canvas.addEventListener("pointermove", (e) => { if (!drag) return; free(); const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; if (walking()) { cam = look(cam, dx, dy); touch(); return; } const p = cam.position, g = cam.target, v = { x: p.x - g.x, y: p.y - g.y, z: p.z - g.z }, r = Math.hypot(v.x, v.y, v.z), a = Math.atan2(v.x, v.z), h = Math.asin(v.y / r);
  if (drag.pan) { const k = r * 0.0016, mx = -dx * k * Math.cos(a), mz = dx * k * Math.sin(a); for (const o of [p, g]) { o.x += mx; o.z += mz; o.y += dy * k; } } else { const na = a - dx * 0.005, nh = Math.max(-0.1, Math.min(1.5, h + dy * 0.004)); cam.position = { x: g.x + r * Math.sin(na) * Math.cos(nh), y: Math.max(0.3, g.y + r * Math.sin(nh)), z: g.z + r * Math.cos(na) * Math.cos(nh) }; } touch(); });
canvas.addEventListener("wheel", (e) => { if (!prj || job) return; e.preventDefault(); free(); if (walking()) { cam = walk(cam, { f: e.deltaY < 0 ? 1 : -1 }, 0.5, groundAt); touch(); return; } const k = Math.exp(e.deltaY * 0.0009), g = cam.target, p = cam.position; cam.position = { x: g.x + (p.x - g.x) * k, y: Math.max(0.3, g.y + (p.y - g.y) * k), z: g.z + (p.z - g.z) * k }; touch(); }, { passive: false });
addEventListener("dragover", (e) => e.preventDefault()); addEventListener("drop", async (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f || job) return; if (/^audio\//.test(f.type) && prj) { prj.song = await audioFile(f); msg(`Song: ${f.name}`); } else await load(new Uint8Array(await f.arrayBuffer()), f.name); });
// Walk through (walk.js): keys held while walking; the ground is what the scene has under a point.
const keys = new Set(); let walkAt = 0;
const walking = () => !!prj && !job && q("[name=walk]").checked;
const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3();
function groundAt(x, z, fromY) {
  from.set(x, fromY, z); ray.set(from, down); ray.far = 60;
  const hit = ray.intersectObjects(engine.geoScene.children, true).find((h) => h.object.visible !== false && h.object.isMesh);
  const water = prj.scene.levelAt ? prj.scene.levelAt(x, z) : 0;
  return hit ? hit.point.y : Number.isFinite(water) && water <= fromY ? Math.min(0, water) : null;
}
q("[name=walk]").addEventListener("change", (e) => {
  if (!prj) { e.target.checked = false; return; }
  free(); keys.clear();
  if (e.target.checked) { const a = aimOf(cam), g = cam.target, y = groundAt(g.x, g.z, 50) ?? 0; cam = camAt({ x: g.x, y: y + EYE, z: g.z }, a.yaw, 0, 60); q("[name=fov]").value = 60; applyLook(); msg("Walking: W A S D or the arrow keys, Shift runs, drag to look round. Untick to fly again."); }
  touch();
});
addEventListener("keydown", (e) => { if (walking() && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && /^(Key[WASD]|Arrow|Shift)/.test(e.code)) { keys.add(e.code); e.preventDefault(); } });
addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => keys.clear());
addEventListener("keydown", (e) => { if (e.code === "Space" && !/BUTTON|INPUT|SELECT/.test(e.target.tagName)) { e.preventDefault(); play(); } });
// Batch work without a window (desktop/main.cjs --job).
desk?.onJob(async (j) => {
  try {
    job = {}; await load(new Uint8Array(j.bytes), j.name); if (!prj) throw new Error(q("#msg").textContent || "The project could not be opened."); job = {}; while (drawing) await new Promise((r) => setTimeout(r, 10));
    const { kind = "still", t: at = 0, from = 0, to = prj.duration, fps = 30, width = 1920, height = 1080, quality = "good", sound = true, view, look, motionBlur = true, shutter = 180 } = j.opt; const v = prj.views.find((x) => x.id === view || x.name === view);
    if (!["still", "video", "sequence", "views"].includes(kind)) throw new Error(`"kind" must be still, video, sequence or views.`);
    if ((kind === "video" || kind === "sequence") && ![24, 30, 60].includes(fps)) throw new Error("fps must be 24, 30 or 60."); if (view && !v) throw new Error(`There is no view "${view}".`); if (v) { const i = prj.views.indexOf(v); q("[name=view]").value = `v${i}`; cam = { position: { ...v.position }, target: { ...v.target }, fov: v.fov || 45 }; q("[name=fov]").value = cam.fov; } applyLook(); if (look) Object.assign(engine.look, look);
    const hiddenFalls = applyJobFallingWater(prj.scene.jets, prj.swing, j.opt.fallingWater);
    const s0 = performance.now(), film = { width, height, fps, from, to: Math.min(to, prj.duration), quality, sound, shutter: motionBlur ? Number(shutter) || 0 : 0, onFrame: (i, n) => desk.jobProgress(i, n) }; let blob = null, info = {};
    if (kind === "still") { await draw(at, { width, height, quality, pause }); blob = await new Promise((r) => canvas.toBlob(r, "image/png")); }
    else if (kind === "views") { if (!prj.views.length) throw new Error("The project has no saved views."); info = { views: await renderViews({ width, height, quality, time: at, dir: j.out, onView: (i, n) => desk.jobProgress(i, n) }) }; }
    else if (kind === "sequence") { const o = await renderSequence({ ...film, dir: j.out }); info = { frames: o.frames, continuedAt: o.start, rendered: o.rendered, first: o.first, audio: o.audioName, audioNote: o.audioNote }; }
    else {
      // the film goes to its file while it renders (an older desktop shell without files: back as bytes)
      const o = await renderVideo({ ...film, file: disk && j.out ? j.out : null }); if (o.stopped) throw new Error(`${o.stopped.message}. The first ${o.done} frames are in ${o.file}`);
      blob = o.blob; info = { frames: o.frames, hasAudio: o.hasAudio, audioNote: o.audioNote, ...(o.file ? { file: o.file, standardMp4: o.standard } : {}) };
    }
    desk.jobDone({ ...(blob ? { bytes: new Uint8Array(await blob.arrayBuffer()) } : {}), info: { ...info, fallingWaterHidden: hiddenFalls, warnings: prj.warnings, seconds: Math.round((performance.now() - s0) / 100) / 10 } });
  } catch (e) { desk.jobDone({ error: e.message }); }
});
desk?.onOpen((f) => load(new Uint8Array(f.bytes), f.name)); desk?.ready();
// For scripts (tools/shoot.mjs) and tests: exact frames without the window's controls.
window.__afr = { load, get project() { return prj; }, get engine() { return engine; }, hold: (on) => { job = on ? {} : null; }, stop: () => { if (job) job.stop = true; }, renderVideo, renderSequence, renderViews, settle, async shot(time, opt = {}) { job = {}; while (drawing) await new Promise((r) => setTimeout(r, 10)); try { const s = performance.now(); if (opt.look) Object.assign(engine.look, opt.look); const c = opt.camera ? withLens(opt.camera, engine.look) : cameraNow(time); await engine.renderFrame(time, c, { width: 960, height: 544, quality: "good", shutterCamera: opt.camera ? null : shutterCameraFor(time, shutterSeconds(opt.shutter || 0, opt.fps || 30)), ...opt, pause: async () => { settle(); await new Promise((r) => setTimeout(r, 0)); } }); settle(); return { url: canvas.toDataURL("image/png"), ms: performance.now() - s, stats: engine.stats }; } finally { job = null; } } };
loop();
