// AquaFlow Render: open a project, choose the picture, render stills and video.
import { RenderEngine, LOOK, SKIES, skyLook } from "./engine/engine.js";
import { WATER_COLOURS } from "@af/engineering/waterLooks.js";
import { loadRenderProject, defaultView } from "./project.js";
import { audioFile } from "./audio.js";
import { applyFallingWater, applyJobFallingWater } from "./swing.js";

const $ = (h) => { const t = document.createElement("template"); t.innerHTML = h.trim(); return t.content.firstChild; };
const desk = window.afrDesktop || null, SIZES = { "1280x720": "HD 720", "1920x1080": "Full HD", "2560x1440": "QHD", "3840x2160": "4K" };
const FILMS = { live: "Preview", draft: "Draft (4 samples)", good: "Good (10 samples)", final: "Final (24 samples)" };
const app = document.getElementById("app");
app.append($(`<header><b>AquaFlow Render</b><span class="name"></span><button data-a="open">Open project…</button></header>`),
  $(`<div id="view"><canvas width="960" height="540" hidden></canvas><div class="empty"><div>Open an AquaFlow project (.aquapkg or .aqua), or drop it here.</div><button class="main" data-a="open">Open project…</button></div><div id="busy"></div></div>`),
  $(`<aside>
    <h2>Camera</h2><label>View<select name="view"></select></label><label>Lens<input type="range" name="fov" min="15" max="90" step="1" value="45"><output></output></label><p class="note">Drag to turn, right-drag to move, wheel to come closer.</p>
    <h2>Sky</h2><label>Sky<select name="sky"><option value="night">Night</option><option value="overcast">Overcast</option><option value="sunny">Sunny</option><option value="golden">Golden hour</option></select></label>
    <div class="daysky" hidden>${[["sunEl", "Sun height", 1, 90, 1], ["sunAz", "Sun direction", 0, 360, 5], ["clouds", "Clouds", 0, 1, .05], ["haze", "Haze", 0, 1, .05]].map(([k, l, a, b, s]) => `<label>${l}<input type="range" name="${k}" min="${a}" max="${b}" step="${s}" value="${a}" data-day><output></output></label>`).join("")}</div>
    <h2>Light and water</h2>
    ${[["exposure", "Exposure", .3, 2.5, .05], ["site", "Site light", 0, 3, .05], ["lampGain", "Show lights", .2, 2.5, .05], ["bloom", "Glow", 0, 3, .05], ["air", "Damp air", 0, 4, .05], ["mist", "Spray mist", 0, 2.5, .05], ["chop", "Waves", .1, 2.5, .05], ["reflect", "Reflections", 0, 2, .05], ["wet", "Wet ground", 0, 1, .05, 0], ["windK", "Wind", 0, 4, .1]].map(([k, l, a, b, s, v = 1]) => `<label>${l}<input type="range" name="${k}" min="${a}" max="${b}" step="${s}" value="${v}"><output></output></label>`).join("")}
    <h2>Water</h2><label title="The colour of natural water (rivers, natural pools) over its bed">Water colour<select name="waterColour">${Object.entries(WATER_COLOURS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("")}</select></label>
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
    <div class="row"><button data-a="still">Save still…</button><button class="main" data-a="video">Render video…</button></div><button data-a="cancel" hidden>Stop rendering</button><p class="note" id="msg"></p></aside>`),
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
  L.waterColour = q("[name=waterColour]").value; L.clarity = (Number(b.clarity) > 0 ? Number(b.clarity) : 1) * v("clarity"); L.caustics = (Number.isFinite(Number(b.caustics)) ? Number(b.caustics) : 1) * v("caustics");
  for (const i of app.querySelectorAll("aside input[type=range]")) i.parentElement.querySelector("output").textContent = ["fov", "sunEl", "sunAz"].includes(i.name) ? `${i.value}°` : `${Math.round(i.value * 100)} %`;
}
const cameraNow = (time) => { const f = q("[name=view]").value === "track" ? prj.cameraAt(time) : null; if (f) { cam = { position: { ...f.position }, target: { ...f.target }, fov: f.fov, roll: f.roll }; return cam; } return { ...cam, fov: Number(q("[name=fov]").value) }; };
const settle = () => { const gl = engine.renderer.getContext(), p = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); };

async function draw(time, opt) { drawing = true; try { return await engine.renderFrame(time, cameraNow(time), opt); } finally { drawing = false; } }
async function loop() {
  requestAnimationFrame(loop); if (!prj || job || drawing) return;
  if (playing) { t = prj.song ? prj.song.el.currentTime : playing.t0 + (performance.now() - playing.at) / 1000; if (t >= prj.duration) { t = prj.duration; stop(); } showTime(); dirty = performance.now(); }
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
    engine ||= new RenderEngine({ canvas }); const next = await loadRenderProject(bytes, name); prj?.layer.dispose(); prj = next; engine.setScene(prj.scene); q("[name=sky]").value = SKIES[prj.studio?.look?.sky] ? prj.studio.look.sky : "night"; q("[name=waterColour]").value = WATER_COLOURS[prj.studio?.look?.waterColour] ? prj.studio.look.waterColour : "clear"; syncSky(); applyLook(); setupSwing();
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
export async function renderVideo({ width, height, fps, from, to, quality, sound, onFrame = () => {} }) {
  const [{ planBake, frameShowTime, frameTimestamp }, { openBakedEncoder }] = await Promise.all([import("@af/video/bakedTimeline.js"), import("@af/video/bakedEncoder.js")]);
  const bake = { ...planBake({ resolution: "1080p", fps, startS: from, durationS: to - from, prerollS: 0 }), width, height };
  canvas.width = width; canvas.height = height; const enc = await openBakedEncoder(canvas, bake, { audio: sound && prj.song ? { file: prj.song.file, loopS: 0 } : null });
  try { for (let i = 0; i < bake.frames; i++) { const s = frameShowTime(bake, i); await draw(s, { width, height, quality, frame: i, pause }); await enc.addFrame(frameTimestamp(bake, i), 1 / bake.fps); onFrame(i + 1, bake.frames, s); } const out = await enc.finish(); return { ...out, hasAudio: enc.hasAudio, audioNote: enc.audioNote, frames: bake.frames }; }
  catch (e) { await enc.cancel(); throw e; }
}
async function video() {
  if (!prj || job) return; if (playing) stop(); const [width, height] = outSize(), from = Number(q("[name=from]").value) || 0, to = Math.min(prj.duration, Number(q("[name=to]").value) || prj.duration);
  if (!(to > from)) return msg("\"To\" must be later than \"From\".", true); job = {}; lock(true); msg(""); const at = performance.now(), hms = (s) => (s > 5400 ? `${(s / 3600).toFixed(1)} h` : s > 90 ? `${Math.round(s / 60)} min` : `${Math.round(s)} s`);
  try {
    while (drawing) await new Promise((r) => setTimeout(r, 10)); const want = q("[name=sound]").checked;
    const out = await renderVideo({ width, height, from, to, fps: Number(q("[name=fps]").value), quality: q("[name=quality]").value, sound: want, onFrame: (i, n, s) => { t = s; showTime(); busy(`Frame ${i} of ${n}, ${hms(((performance.now() - at) / 1000 / i) * (n - i))} left`); } });
    const p = await save(out.blob, `${stem()}_${width}x${height}.${out.ext}`); msg((p ? `Video saved (${hms((performance.now() - at) / 1000)}): ${p}` : "Not saved.") + (want && prj.song && !out.hasAudio ? ` No sound: ${out.audioNote}.` : ""), !p);
  } catch (e) { msg(e.name === "AbortError" ? "Rendering stopped." : `The video failed: ${e.message}`, e.name !== "AbortError"); } finally { job = null; lock(false); busy(); touch(); }
}
async function logo() { const i = $(`<input type="file" accept="image/png,image/webp">`); i.onchange = async () => { if (i.files[0] && engine) { engine.setLogo(await createImageBitmap(i.files[0], { imageOrientation: "flipY" })); touch(); } }; i.click(); }

const acts = { open, play, still, video, logo, cancel: () => { if (job) job.stop = true; }, reset: () => { for (const i of app.querySelectorAll("aside input[type=range]:not([data-day])")) i.value = i.name === "fov" ? 45 : 1; syncSky(); applyLook(); touch(); } };
app.addEventListener("click", (e) => { const a = e.target.closest("[data-a]"); if (a && !a.disabled) acts[a.dataset.a]?.(); });
app.addEventListener("input", (e) => { const n = e.target.name; if (n === "time") { t = Number(e.target.value); if (playing) { playing = { t0: t, at: performance.now() }; if (prj.song) prj.song.el.currentTime = t; } showTime(); touch(); } else if (e.target.type === "range") { applyLook(); touch(); } });
app.addEventListener("change", (e) => { if (e.target.name === "fall" || e.target.dataset.g !== undefined) applyFall(); if (e.target.name === "sky") { syncSky(); applyLook(); touch(); } if (e.target.name === "waterColour") { applyLook(); touch(); } });
q("[name=view]").addEventListener("change", (e) => { const v = /^v(\d+)/.exec(e.target.value); if (v) { const w = prj.views[Number(v[1])]; cam = { position: { ...w.position }, target: { ...w.target }, fov: w.fov || 45 }; } if (e.target.value === "free") cam = { ...cam, roll: 0 }; q("[name=fov]").value = cam.fov || 45; applyLook(); touch(); });
let drag = null; canvas.addEventListener("pointerdown", (e) => { if (!prj || job) return; drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey }; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener("contextmenu", (e) => e.preventDefault()); canvas.addEventListener("pointerup", () => { drag = null; });
const free = () => { if (q("[name=view]").value === "track") { q("[name=fov]").value = Math.round(cam.fov || 45); q("[name=view]").value = "free"; applyLook(); } };
canvas.addEventListener("pointermove", (e) => { if (!drag) return; free(); const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; const p = cam.position, g = cam.target, v = { x: p.x - g.x, y: p.y - g.y, z: p.z - g.z }, r = Math.hypot(v.x, v.y, v.z), a = Math.atan2(v.x, v.z), h = Math.asin(v.y / r);
  if (drag.pan) { const k = r * 0.0016, mx = -dx * k * Math.cos(a), mz = dx * k * Math.sin(a); for (const o of [p, g]) { o.x += mx; o.z += mz; o.y += dy * k; } } else { const na = a - dx * 0.005, nh = Math.max(-0.1, Math.min(1.5, h + dy * 0.004)); cam.position = { x: g.x + r * Math.sin(na) * Math.cos(nh), y: Math.max(0.3, g.y + r * Math.sin(nh)), z: g.z + r * Math.cos(na) * Math.cos(nh) }; } touch(); });
canvas.addEventListener("wheel", (e) => { if (!prj || job) return; e.preventDefault(); free(); const k = Math.exp(e.deltaY * 0.0009), g = cam.target, p = cam.position; cam.position = { x: g.x + (p.x - g.x) * k, y: Math.max(0.3, g.y + (p.y - g.y) * k), z: g.z + (p.z - g.z) * k }; touch(); }, { passive: false });
addEventListener("dragover", (e) => e.preventDefault()); addEventListener("drop", async (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f || job) return; if (/^audio\//.test(f.type) && prj) { prj.song = await audioFile(f); msg(`Song: ${f.name}`); } else await load(new Uint8Array(await f.arrayBuffer()), f.name); });
addEventListener("keydown", (e) => { if (e.code === "Space" && !/BUTTON|INPUT|SELECT/.test(e.target.tagName)) { e.preventDefault(); play(); } });
// Batch work without a window (desktop/main.cjs --job).
desk?.onJob(async (j) => {
  try {
    job = {}; await load(new Uint8Array(j.bytes), j.name); if (!prj) throw new Error(q("#msg").textContent || "The project could not be opened."); job = {}; while (drawing) await new Promise((r) => setTimeout(r, 10));
    const { kind = "still", t: at = 0, from = 0, to = prj.duration, fps = 30, width = 1920, height = 1080, quality = "good", sound = true, view, look } = j.opt; const v = prj.views.find((x) => x.id === view || x.name === view);
    if (kind === "video" && ![24, 30, 60].includes(fps)) throw new Error("fps must be 24, 30 or 60."); if (view && !v) throw new Error(`There is no view "${view}".`); if (v) { const i = prj.views.indexOf(v); q("[name=view]").value = `v${i}`; cam = { position: { ...v.position }, target: { ...v.target }, fov: v.fov || 45 }; q("[name=fov]").value = cam.fov; } applyLook(); if (look) Object.assign(engine.look, look);
    const hiddenFalls = applyJobFallingWater(prj.scene.jets, prj.swing, j.opt.fallingWater);
    const s0 = performance.now(); let blob, info = {};
    if (kind === "still") { await draw(at, { width, height, quality, pause }); blob = await new Promise((r) => canvas.toBlob(r, "image/png")); }
    else { const o = await renderVideo({ width, height, fps, from, to: Math.min(to, prj.duration), quality, sound, onFrame: (i, n) => desk.jobProgress(i, n) }); blob = o.blob; info = { frames: o.frames, hasAudio: o.hasAudio, audioNote: o.audioNote }; }
    desk.jobDone({ bytes: new Uint8Array(await blob.arrayBuffer()), info: { ...info, fallingWaterHidden: hiddenFalls, warnings: prj.warnings, seconds: Math.round((performance.now() - s0) / 100) / 10 } });
  } catch (e) { desk.jobDone({ error: e.message }); }
});
desk?.onOpen((f) => load(new Uint8Array(f.bytes), f.name)); desk?.ready();
// For scripts (tools/shoot.mjs) and tests: exact frames without the window's controls.
window.__afr = { load, get project() { return prj; }, get engine() { return engine; }, hold: (on) => { job = on ? {} : null; }, renderVideo, settle, async shot(time, opt = {}) { job = {}; while (drawing) await new Promise((r) => setTimeout(r, 10)); try { const s = performance.now(); if (opt.look) Object.assign(engine.look, opt.look); const c = opt.camera || cameraNow(time); await engine.renderFrame(time, c, { width: 960, height: 544, quality: "good", ...opt, pause: async () => { settle(); await new Promise((r) => setTimeout(r, 0)); } }); settle(); return { url: canvas.toDataURL("image/png"), ms: performance.now() - s, stats: engine.stats }; } finally { job = null; } } };
loop();
