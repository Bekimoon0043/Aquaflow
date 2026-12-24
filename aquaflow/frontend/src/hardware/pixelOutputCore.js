// LED facade output, the part that needs nothing of the app: the plan for the engine, the sender, and the two
// sides of the worker. No store, no DOM and no lazy import here, so the worker (pixelOutput.worker.js) can load it
// as it is. The app's wiring is in pixelOutput.js, which also re-exports everything below.
//
// LED facade output: the pixels of the project's LED facades to their controllers, over Art-Net or sACN (E1.31).
//
//   ledFacade.facadeFrame(model, t)  the same colours the three viewers draw
//     → ledFacade.packUniverses     512 bytes a universe (patch: universe, address, colour order, gamma, limit)
//     → POST /pixel-output/frame    the AquaFlow engine (backend/engine/pixel_output.py) sends them as ArtDmx or
//                                   E1.31 packets, every universe to its controller's IP, at a steady frame rate
//
// In the app the frames are worked out and posted by a worker (pixelOutput.worker.js), not by the window: a busy
// 3D view then cannot slow the facade down. The window only tells the worker the show time, the project's
// facades when they change, and the current picture of the videos that are mapped on them.
//
// The engine is the one that talks to the network, and it keeps the gates: it goes dark by itself when these
// frames stop coming (a closed window, a crash), on E-stop, on blackout, and while the safety system does not
// allow lighting or runs dry. Nothing is broadcast: a universe without a controller IP is refused here.
// Like the DMX output dialog, this is real output even while the top banner says "simulated output only".
//
// Settings live in the project: engineering.led_facades (the elements' patch and the "facade_output" entry).
import { compileFacades, compilePatch, facadeFrame, facadeMediaAt, packUniverses, outputOf, patchTable, MAX_USB_CABLES } from "../engineering/ledFacade";

/** Universes one output can carry (the engine's limit too): 512 × 170 = 87 040 RGB pixels. */
export const MAX_PIXEL_UNIVERSES = 512;
const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

/** The universe number on the wire: Art-Net counts from 0, sACN from 1 (as the DMX output dialog). */
export const wireUniverse = (protocol, universe) => (protocol === "artnet" ? universe - 1 : universe);

/**
 * What the engine is asked to open for a project's facades:
 *   { ok: true, body: { protocol, fps, bind, universes: [{ universe, net_universe, host } | { universe, port, type }] }, model, plan }
 *     (the second form: a universe on a USB-DMX cable, see the output's `usb` list)
 *   { ok: false, error }     nothing patched, a universe without a controller IP, too many universes
 */
export function outputPlan(list) {
  const out = outputOf(list), model = compileFacades(list), plan = compilePatch(model, list), table = patchTable(list);
  if (!model.count) return { ok: false, error: "There is no facade element to send." };
  if (!plan.universes.length) return { ok: false, error: "Nothing is patched yet. Use “Patch everything” first." };
  const overlaps = table.problems.filter((p) => p.includes("share channels"));
  if (overlaps.length) return { ok: false, error: overlaps[0] };
  if (plan.universes.length > MAX_PIXEL_UNIVERSES) return { ok: false, error: `${plan.universes.length} universes: at most ${MAX_PIXEL_UNIVERSES} can be sent from one PC.` };
  const [low, high] = out.protocol === "artnet" ? [0, 32767] : [1, 63999];
  for (const u of plan.universes) {
    if (u.host.startsWith("usb:")) continue;          // on a USB-DMX cable: no network address
    if (!u.host) return { ok: false, error: `Universe ${u.universe} has no controller IP. Set “Controller IP” (nothing is broadcast).` };
    if (!IPV4.test(u.host)) return { ok: false, error: `${u.host} is not an address like 192.168.1.50.` };
    const wire = wireUniverse(out.protocol, u.universe);
    if (wire < low || wire > high) return { ok: false, error: `Universe ${u.universe} cannot be sent over ${out.protocol === "artnet" ? "Art-Net" : "sACN"}.` };
  }
  if (plan.universes.filter((u) => u.host.startsWith("usb:")).length > MAX_USB_CABLES) return { ok: false, error: `At most ${MAX_USB_CABLES} USB-DMX cables can run at once.` };
  if (out.bind && !IPV4.test(out.bind)) return { ok: false, error: `${out.bind} is not an address like 192.168.1.10.` };
  return {
    ok: true, model, plan,
    body: { protocol: out.protocol, fps: out.fps, bind: out.bind, universes: plan.universes.map((u) => (u.host.startsWith("usb:")
      ? { universe: u.universe, port: u.host.slice(4), type: (out.usb || []).find((c) => c.universe === u.universe)?.type || "auto" }
      : { universe: u.universe, net_universe: wireUniverse(out.protocol, u.universe), host: u.host })) },
  };
}

const readable = (error) => (/Failed to fetch|NetworkError|fetch failed/i.test(error?.message || "") ? "The AquaFlow engine is not running." : String(error?.message || error).replace(/^HTTP \d+ — /, ""));
const stamp = () => (globalThis.performance?.now ? globalThis.performance.now() : Date.now());
const hexRgb = (c) => { const n = parseInt(String(c).slice(1), 16) || 0; return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

/** A timer that keeps its pace while the window is in the background (a worker's clock), else setInterval. */
function steadyTimer(fn, ms) {
  try {
    if (typeof Worker !== "undefined" && typeof Blob !== "undefined" && typeof URL?.createObjectURL === "function") {
      const url = URL.createObjectURL(new Blob([`let h=null;onmessage=e=>{clearInterval(h);if(e.data>0)h=setInterval(()=>postMessage(0),e.data)}`], { type: "text/javascript" }));
      const w = new Worker(url);
      w.onmessage = fn; w.postMessage(ms);
      return () => { w.postMessage(0); w.terminate(); URL.revokeObjectURL(url); };
    }
  } catch { /* no workers here */ }
  const h = setInterval(fn, ms);
  return () => clearInterval(h);
}

/**
 * The sender.
 *   getList   () → engineering.led_facades
 *   onList    (fn) → unsubscribe: tells when that list changed (the patch is read again)
 *   clock     () → { t: show time (s), playing }
 *   api       { post(path, json) → Promise<json>, postBytes(path, Uint8Array) → Promise<json> }
 *   media     ledFacade's media source ({ info, sample, … }: facadeLayer.createFacadeMedia), setMediaTime(id, channel, state)
 *   timer     (fn, ms) → stop()
 */
export function createPixelOutput({ getList, onList = null, clock, api, media = null, setMediaTime = null, timer = steadyTimer }) {
  const listeners = new Set();
  let status = { state: "off", message: "", universes: 0, pixels: 0, fps: 0, blocked: "", blackout: false, test: null };
  let job = null;       // { model, plan, body, key, list, colors, buf, stop, busy, sent, since, offList }
  const emit = () => { for (const fn of listeners) { try { fn(status); } catch { /* a listener never stops the output */ } } };
  const set = (patch) => { status = { ...status, ...patch }; emit(); };
  const planKey = (body) => JSON.stringify(body);

  async function connect(list) {
    const p = outputPlan(list);
    if (!p.ok) throw new Error(p.error);
    await api.post("/pixel-output/connect", p.body);
    return { ...p, key: planKey(p.body), list, colors: new Float32Array(p.model.count * 3), buf: new Uint8Array(p.plan.universes.length * 512) };
  }

  async function tick() {
    const j = job;
    if (!j) return;
    if (j.busy) { j.again = true; return; }         // the last frame is still on its way: the next one follows it at once
    j.busy = true; j.again = false;
    const t0 = stamp();
    try {
      // the patch or the layout changed while sending: the engine is told the new universes first
      if (j.dirty) {
        j.dirty = false;
        const next = await connect(getList());
        Object.assign(j, next);
        set({ universes: j.plan.universes.length, pixels: j.model.count, message: "" });
      }
      const c = clock ? clock() : { t: 0, playing: false }, t = Number(c?.t) || 0;
      if (status.test) { const rgb = hexRgb(status.test); for (let i = 0; i < j.colors.length; i += 3) { j.colors[i] = rgb[0]; j.colors[i + 1] = rgb[1]; j.colors[i + 2] = rgb[2]; } }
      else {
        if (media && setMediaTime) for (const v of facadeMediaAt(j.list, t, media.info)) setMediaTime(v.mediaId, media.channel, { time: v.timeS, playing: !!c?.playing, rate: 1 });
        facadeFrame(j.model, t, { media, out: j.colors });
      }
      packUniverses(j.plan, j.colors, j.buf);
      const t1 = stamp();
      const r = await api.postBytes("/pixel-output/frame", j.buf);
      if (job !== j) return;
      j.sent++; j.calcMs += t1 - t0; j.postMs += stamp() - t1;
      const now = Date.now();
      if (now - j.since >= 1000) {
        // frameMs: working one frame out; postMs: handing it to the engine (both averaged over the last second)
        set({ state: "live", fps: Math.round((j.sent * 1000) / (now - j.since)), frameMs: Math.round((j.calcMs / j.sent) * 10) / 10, postMs: Math.round((j.postMs / j.sent) * 10) / 10, blocked: r?.blocked || "", blackout: !!r?.held, message: r?.error || "" });
        j.sent = 0; j.since = now; j.calcMs = 0; j.postMs = 0;
      }
      else if ((r?.blocked || "") !== status.blocked || status.state !== "live") set({ state: "live", blocked: r?.blocked || "", blackout: !!r?.held });
    } catch (error) {
      if (job === j) { stopJob(); set({ state: "error", message: readable(error), fps: 0 }); }
    } finally {
      j.busy = false;
      if (j.again && job === j) { j.again = false; tick(); }
    }
  }

  function stopJob() {
    const j = job; job = null;
    if (!j) return;
    try { j.stop?.(); } catch { /* already stopped */ }
    try { j.offList?.(); } catch { /* already off */ }
  }

  return {
    get status() { return status; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Open the output for the project's facades and start sending frames. */
    async start() {
      if (job || status.state === "connecting") return status;
      set({ state: "connecting", message: "", blocked: "", test: null, blackout: false });
      try {
        const j = await connect(getList());
        Object.assign(j, { busy: false, again: false, dirty: false, sent: 0, since: Date.now(), calcMs: 0, postMs: 0 });
        job = j;
        j.offList = onList ? onList(() => { if (job === j) j.dirty = true; }) : null;
        j.stop = timer(() => { tick(); }, Math.max(20, Math.round(1000 / j.body.fps)));
        set({ state: "live", universes: j.plan.universes.length, pixels: j.model.count, fps: 0 });
      } catch (error) { set({ state: "error", message: readable(error) }); }
      return status;
    },
    /** Stop sending: the engine sends darkness and closes the output. */
    async stop() {
      stopJob();
      try { await api.post("/pixel-output/disconnect", {}); set({ state: "off", message: "", fps: 0, blocked: "", test: null, blackout: false }); }
      catch (error) { set({ state: "off", message: readable(error), fps: 0 }); }
      return status;
    },
    /** Dark until switched on again (the show goes on running). */
    async blackout(on = true) {
      try { await api.post(on ? "/pixel-output/blackout" : "/pixel-output/resume", {}); set({ blackout: !!on }); }
      catch (error) { set({ message: readable(error) }); }
    },
    /** All pixels in one colour ("#rrggbb") until test(null): to see that every string answers. */
    test(color) { set({ test: color || null }); },
    /** One frame now (tests; the timer calls this). */
    tick,
  };
}

export const IDLE = { state: "off", message: "", universes: 0, pixels: 0, fps: 0, blocked: "", blackout: false, test: null };

// ── the sender in a worker ───────────────────────────────────────────────────────────────
const mediaKey = (id, hint = {}) => {
  const w = Math.max(2, Math.min(512, Math.round(hint.w || 64))), h = Math.max(2, Math.min(512, Math.round(hint.h || 36)));
  return { key: `${id}|${w}x${h}`, w, h };
};

/**
 * The worker's side: createPixelOutput fed by messages (pixelOutput.worker.js hands them to handle()).
 *   in:  { type: "start", list, base, clock } | "list" { list } | "clock" { t, playing, at } | "media" { id, w, h, data, info }
 *        | "test" { color } | "blackout" { on } | "stop"
 *   out: { type: "status", status } | { type: "want", id, w, h }   (a picture or video frame the frame function asked for)
 * The show time between two "clock" messages runs on by itself while the show plays.
 *   post(message), fetchImpl(url, init), timer(fn, ms) → stop(), now() → ms (the same clock as the window's `at`)
 */
export function pixelWorkerCore({ post, fetchImpl = (...a) => fetch(...a), timer = null, now = () => Date.now() }) {
  let list = [], changed = null, base = "", clock = { t: 0, playing: false, at: 0 };
  const frames = new Map(), infos = new Map(), wanted = new Set();
  const call = async (path, init) => {
    const res = await fetchImpl(`${base}${path}`, init);
    if (!res.ok) { let detail = ""; try { detail = (await res.json()).detail || ""; } catch { /* no body */ } throw new Error(`HTTP ${res.status}${detail ? ` — ${detail}` : ""}`); }
    return res.json();
  };
  const api = {
    post: (path, body) => call(path, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body ?? {}) }),
    postBytes: (path, bytes) => call(path, { method: "POST", headers: { "Content-Type": "application/octet-stream", Accept: "application/json" }, body: bytes }),
  };
  const media = {
    channel: "facade:output", info: (id) => infos.get(id) || null,     // its size decides how a picture is fitted
    sample(id, _timeS, hint) {
      const k = mediaKey(id, hint);
      if (!wanted.has(k.key)) { wanted.add(k.key); post({ type: "want", id, w: k.w, h: k.h }); }
      return frames.get(k.key) || null;
    },
  };
  const out = createPixelOutput({
    getList: () => list, onList: (fn) => { changed = fn; return () => { if (changed === fn) changed = null; }; },
    clock: () => ({ t: clock.playing ? clock.t + Math.max(0, now() - clock.at) / 1000 : clock.t, playing: clock.playing }),
    api, media, setMediaTime: null,
    timer: timer || ((fn, ms) => { const h = setInterval(fn, ms); return () => clearInterval(h); }),
  });
  out.subscribe((status) => post({ type: "status", status }));
  return {
    output: out,
    async handle(m) {
      if (!m) return;
      if (m.type === "start") { list = m.list || []; base = m.base || ""; if (m.clock) clock = m.clock; wanted.clear(); frames.clear(); infos.clear(); await out.start(); }
      else if (m.type === "list") { list = m.list || []; changed?.(); }
      else if (m.type === "clock") clock = { t: Number(m.t) || 0, playing: !!m.playing, at: Number(m.at) || now() };
      else if (m.type === "media") { if (m.info) infos.set(m.id, m.info); frames.set(mediaKey(m.id, m).key, { w: m.w, h: m.h, data: new Uint8ClampedArray(m.data) }); }
      else if (m.type === "test") out.test(m.color);
      else if (m.type === "blackout") await out.blackout(m.on);
      else if (m.type === "stop") await out.stop();
    },
  };
}

/**
 * The window's side of the worker: the same interface as createPixelOutput.
 *   makeWorker  () → Worker (postMessage, onmessage, terminate)
 *   base        the engine's API address ("http://localhost:8000/api")
 *   getList, onList, clock, media, setMediaTime: as createPixelOutput
 *   pump        (fn, ms) → stop(): how often the show time and the video pictures are handed to the worker
 */
export function createWorkerPixelOutput({ makeWorker, base, getList, onList = null, clock, media = null, setMediaTime = null, pump = (fn, ms) => { const h = setInterval(fn, ms); return () => clearInterval(h); }, now = () => Date.now() }) {
  const listeners = new Set(), wanted = new Map();
  let status = { ...IDLE }, worker = null, offList = null, stopPump = null;
  const emit = () => { for (const fn of listeners) { try { fn(status); } catch { /* a listener never stops the output */ } } };
  const send = (m, transfer) => { try { worker?.postMessage(m, transfer || []); } catch { /* the worker is gone */ } };
  const clockNow = () => { const c = clock ? clock() : null; return { t: Number(c?.t) || 0, playing: !!c?.playing, at: now() }; };

  function feed() {
    const c = clockNow();
    send({ type: "clock", ...c });
    if (!media || status.test) return;
    if (setMediaTime) for (const v of facadeMediaAt(getList(), c.t, media.info)) setMediaTime(v.mediaId, media.channel, { time: v.timeS, playing: c.playing, rate: 1 });
    for (const w of wanted.values()) {
      const pic = media.sample(w.id, 0, { w: w.w, h: w.h });
      if (!pic || pic === w.sent) continue;           // the same picture as last time: the worker has it
      w.sent = pic;
      const copy = new Uint8Array(pic.data);
      const info = media.info?.(w.id) || null;
      send({ type: "media", id: w.id, w: pic.w, h: pic.h, data: copy.buffer, info: info ? { width: info.width, height: info.height, duration: info.duration } : null }, [copy.buffer]);
    }
  }
  function idle() { try { stopPump?.(); } catch { /* stopped */ } stopPump = null; try { offList?.(); } catch { /* off */ } offList = null; wanted.clear(); }
  function onMessage(e) {
    const m = e?.data;
    if (m?.type === "status") { status = m.status; if (status.state === "off" || status.state === "error") idle(); emit(); }
    else if (m?.type === "want") wanted.set(`${m.id}|${m.w}x${m.h}`, { id: m.id, w: m.w, h: m.h, sent: null });
  }

  return {
    get status() { return status; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    async start() {
      if (status.state === "live" || status.state === "connecting") return status;
      const plan = outputPlan(getList());            // said at once, without waking the worker
      if (!plan.ok) { status = { ...status, state: "error", message: plan.error, fps: 0 }; emit(); return status; }
      try {
        if (!worker) { worker = makeWorker(); worker.onmessage = onMessage; worker.onerror = () => { idle(); status = { ...status, state: "error", message: "The facade output stopped unexpectedly.", fps: 0 }; emit(); }; }
      } catch (error) { status = { ...status, state: "error", message: readable(error) }; emit(); return status; }
      status = { ...status, state: "connecting", message: "", blocked: "", test: null, blackout: false }; emit();
      idle();
      offList = onList ? onList(() => send({ type: "list", list: getList() })) : null;
      send({ type: "start", list: getList(), base, clock: clockNow() });
      stopPump = pump(feed, 40);
      return status;
    },
    async stop() { send({ type: "stop" }); idle(); if (!worker) { status = { ...IDLE }; emit(); } return status; },
    async blackout(on = true) { send({ type: "blackout", on: !!on }); },
    test(color) { send({ type: "test", color: color || null }); },
    /** Hand the show time and the video pictures to the worker now (tests; the pump calls this). */
    feed,
  };
}

