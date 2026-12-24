import { describe, it, expect } from "vitest";
import { outputPlan, createPixelOutput, pixelWorkerCore, createWorkerPixelOutput, wireUniverse, MAX_PIXEL_UNIVERSES } from "../pixelOutput";
import { normalizeElement, normalizeOutput, compileFacades, compilePatch, facadeFrame, packUniverses } from "../../engineering/ledFacade";

const N = [0, 0, 1];
const line = (o = {}) => normalizeElement({
  id: "l1", shape: "line", points: [{ x: 0, y: 0, z: 0, n: N }, { x: 10, y: 0, z: 0, n: N }], pitchM: 1,
  content: { effect: "solid", color: "#ff8000" }, ...o, patch: { universe: 1, address: 1, host: "10.0.0.5", ...(o.patch || {}) },
});
const output = (o = {}) => ({ ...normalizeOutput(o) });
const list1 = () => [line(), output({ protocol: "artnet", fps: 40 })];

/** A stand-in engine: remembers every call, answers like backend/api/routes/pixel_output.py. */
function fakeApi(answer = {}) {
  const calls = [];
  return {
    calls,
    frames: () => calls.filter((c) => c.path === "/pixel-output/frame").map((c) => c.body),
    post: async (path, body) => { calls.push({ path, body }); if (answer.fail?.[path]) throw new Error(answer.fail[path]); return { connected: true }; },
    postBytes: async (path, bytes) => { calls.push({ path, body: Uint8Array.from(bytes) }); if (answer.frameFail) throw new Error(answer.frameFail); return answer.frame || { blocked: "", held: false, error: "" }; },
  };
}
function make(list, { api = fakeApi(), t = 0 } = {}) {
  const state = { list, t, changed: null, ticks: null, stopped: 0, ms: 0 };
  const out = createPixelOutput({
    getList: () => state.list, onList: (fn) => { state.changed = fn; return () => { state.changed = null; }; },
    clock: () => ({ t: state.t, playing: true }), api,
    timer: (fn, ms) => { state.ticks = fn; state.ms = ms; return () => { state.stopped++; state.ticks = null; }; },
  });
  return { out, api, state };
}

describe("outputPlan", () => {
  it("lists the universes with their controller and the number on the wire", () => {
    const p = outputPlan(list1());
    expect(p.ok).toBe(true);
    expect(p.body).toEqual({ protocol: "artnet", fps: 40, bind: "", universes: [{ universe: 1, net_universe: 0, host: "10.0.0.5" }] });
    const s = outputPlan([line({ patch: { universe: 7 } }), output({ protocol: "sacn", fps: 30, bind: "10.0.0.2" })]);
    expect(s.body).toEqual({ protocol: "sacn", fps: 30, bind: "10.0.0.2", universes: [{ universe: 7, net_universe: 7, host: "10.0.0.5" }] });
    expect(wireUniverse("artnet", 1)).toBe(0); expect(wireUniverse("sacn", 1)).toBe(1);
  });
  it("rolls a long string over to the next universes, in the order the bytes are sent", () => {
    const long = line({ points: [{ x: 0, y: 0, z: 0, n: N }, { x: 400, y: 0, z: 0, n: N }] });      // 400 RGB pixels: 170 + 170 + 60
    const p = outputPlan([long, output()]);
    expect(p.body.universes.map((u) => u.universe)).toEqual([1, 2, 3]);
    expect(p.model.count).toBe(400);
  });
  it("uses the output's controller for elements that name none", () => {
    const p = outputPlan([line({ patch: { host: "" } }), output({ host: "10.0.0.9" })]);
    expect(p.body.universes[0].host).toBe("10.0.0.9");
  });
  it("sends a universe to a USB-DMX cable when one is given for it, the others to the network", () => {
    const long = line({ points: [{ x: 0, y: 0, z: 0, n: N }, { x: 400, y: 0, z: 0, n: N }] });      // universes 1, 2, 3
    const p = outputPlan([long, output({ usb: [{ universe: 2, port: "COM5", type: "pro" }] })]);
    expect(p.ok).toBe(true);
    expect(p.body.universes).toEqual(expect.arrayContaining([
      { universe: 1, net_universe: 0, host: "10.0.0.5" }, { universe: 2, port: "COM5", type: "pro" }, { universe: 3, net_universe: 2, host: "10.0.0.5" }]));
    expect(p.body.universes.length).toBe(3);
    // the bytes follow the order of that list: the cable's universe carries pixels 171–340
    const k = p.body.universes.findIndex((u) => u.port === "COM5"), buf = packUniverses(p.plan, facadeFrame(p.model, 0));
    expect([...buf.slice(k * 512, k * 512 + 3)]).toEqual([255, 128, 0]);
    // a cable alone needs no controller IP
    const alone = outputPlan([line({ patch: { host: "" } }), output({ usb: [{ universe: 1, port: "COM7" }] })]);
    expect(alone.ok).toBe(true); expect(alone.body.universes).toEqual([{ universe: 1, port: "COM7", type: "auto" }]);
    // a cable row without a port yet changes nothing
    expect(outputPlan([line(), output({ usb: [{ universe: 1, port: "" }] })]).body.universes).toEqual([{ universe: 1, net_universe: 0, host: "10.0.0.5" }]);
  });
  it("refuses what cannot or must not be sent", () => {
    expect(outputPlan([]).error).toMatch(/no facade element/);
    expect(outputPlan([line({ patch: { universe: 0 } }), output()]).error).toMatch(/Nothing is patched/);
    expect(outputPlan([line({ patch: { host: "" } }), output()]).error).toMatch(/no controller IP/);        // never broadcast
    expect(outputPlan([line({ patch: { host: "10.0.0" } }), output()]).error).toMatch(/not an address/);
    const two = [line(), line({ id: "l2" }), output()];                                                    // both at universe 1, address 1
    expect(outputPlan(two).error).toMatch(/share channels/);
    const many = line({ points: [{ x: 0, y: 0, z: 0, n: N }, { x: (MAX_PIXEL_UNIVERSES + 1) * 170, y: 0, z: 0, n: N }], pitchM: 1 });
    expect(outputPlan([many, output()]).error).toMatch(/at most 512/);
  });
});

describe("createPixelOutput", () => {
  it("connects, then sends the frame function's colours packed by the patch", async () => {
    const { out, api, state } = make(list1(), { t: 2 });
    const seen = []; out.subscribe((s) => seen.push(s.state));
    await out.start();
    expect(api.calls[0]).toEqual({ path: "/pixel-output/connect", body: outputPlan(list1()).body });
    expect(state.ms).toBe(25);                                           // 40 frames a second
    expect(out.status).toMatchObject({ state: "live", universes: 1, pixels: 10 });
    await out.tick();
    const sent = api.frames()[0];
    expect(sent.length).toBe(512);
    const model = compileFacades(list1()), want = packUniverses(compilePatch(model, list1()), facadeFrame(model, 2));
    expect([...sent]).toEqual([...want]);                                // exactly what the 3D views draw at t = 2 s
    expect([...sent.slice(0, 6)]).toEqual([255, 128, 0, 255, 128, 0]);
    expect([...sent.slice(30, 34)]).toEqual([0, 0, 0, 0]);               // 10 pixels, the rest of the universe is dark
    expect(seen).toContain("connecting");
  });
  it("follows the show clock: the same time gives the same bytes", async () => {
    const chase = [line({ content: { effect: "chase", color: "#ffffff", speed: 1 } }), output()];
    const { out, api, state } = make(chase, { t: 1 });
    await out.start();
    await out.tick(); state.t = 3.5; await out.tick(); state.t = 1; await out.tick();
    const [a, b, c] = api.frames();
    expect([...a]).toEqual([...c]);
    expect([...a]).not.toEqual([...b]);
  });
  it("sends one test colour to every pixel until it is switched off", async () => {
    const { out, api } = make(list1());
    await out.start();
    out.test("#0000ff"); await out.tick();
    expect([...api.frames()[0].slice(0, 6)]).toEqual([0, 0, 255, 0, 0, 255]);
    out.test(null); await out.tick();
    expect([...api.frames()[1].slice(0, 3)]).toEqual([255, 128, 0]);
  });
  it("tells the engine the new universes when the patch changes while sending", async () => {
    const { out, api, state } = make(list1());
    await out.start(); await out.tick();
    state.list = [line({ patch: { universe: 5 } }), output()];
    state.changed();
    await out.tick();
    const connects = api.calls.filter((c) => c.path === "/pixel-output/connect");
    expect(connects.length).toBe(2);
    expect(connects[1].body.universes).toEqual([{ universe: 5, net_universe: 4, host: "10.0.0.5" }]);
    expect(api.calls.at(-1).path).toBe("/pixel-output/frame");
  });
  it("shows why the engine keeps the pixels dark", async () => {
    const api = fakeApi({ frame: { blocked: "Dry run: no real output.", held: false, error: "" } });
    const { out } = make(list1(), { api });
    await out.start(); await out.tick();
    expect(out.status).toMatchObject({ state: "live", blocked: "Dry run: no real output." });
  });
  it("does not start without a plan, and says why", async () => {
    const { out, api } = make([line({ patch: { host: "" } }), output()]);
    await out.start();
    expect(out.status.state).toBe("error");
    expect(out.status.message).toMatch(/no controller IP/);
    expect(api.calls).toEqual([]);                                       // the engine was never asked
  });
  it("stops when a frame cannot be delivered, and when the engine is not running", async () => {
    const lost = make(list1(), { api: fakeApi({ frameFail: "HTTP 400 — The pixel output is not connected." }) });
    await lost.out.start(); await lost.out.tick();
    expect(lost.out.status).toMatchObject({ state: "error", message: "The pixel output is not connected." });
    expect(lost.state.stopped).toBe(1);
    const down = make(list1(), { api: fakeApi({ fail: { "/pixel-output/connect": "Failed to fetch" } }) });
    await down.out.start();
    expect(down.out.status).toMatchObject({ state: "error", message: "The AquaFlow engine is not running." });
  });
  it("stop closes the output; blackout and back", async () => {
    const { out, api, state } = make(list1());
    await out.start();
    await out.blackout(true);
    expect(api.calls.at(-1).path).toBe("/pixel-output/blackout"); expect(out.status.blackout).toBe(true);
    await out.blackout(false);
    expect(api.calls.at(-1).path).toBe("/pixel-output/resume"); expect(out.status.blackout).toBe(false);
    await out.stop();
    expect(api.calls.at(-1).path).toBe("/pixel-output/disconnect");
    expect(out.status.state).toBe("off"); expect(state.stopped).toBe(1);
    await out.tick();
    expect(api.frames().length).toBe(0);                                 // nothing is sent after stop
  });
});

// ── the worker ───────────────────────────────────────────────────────────────
/** A stand-in for the engine's HTTP side: remembers every request. */
function fakeFetch(answer = {}) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, method: init.method, type: init.headers["Content-Type"], body: init.body instanceof Uint8Array ? Uint8Array.from(init.body) : JSON.parse(init.body) });
    if (answer.status) return { ok: false, status: answer.status, json: async () => ({ detail: answer.detail }) };
    return { ok: true, status: 200, json: async () => ({ blocked: "", held: false, error: "" }) };
  };
  return { impl, calls, frames: () => calls.filter((c) => c.url.endsWith("/pixel-output/frame")).map((c) => c.body) };
}
function core(answer) {
  const net = fakeFetch(answer), posts = [], state = { ticks: null, now: 1000 };
  const c = pixelWorkerCore({ post: (m) => posts.push(m), fetchImpl: net.impl, timer: (fn) => { state.ticks = fn; return () => { state.ticks = null; }; }, now: () => state.now });
  return { c, net, posts, state, statuses: () => posts.filter((m) => m.type === "status").map((m) => m.status) };
}
const BASE = "http://localhost:8000/api";

describe("pixelWorkerCore (the sender inside the worker)", () => {
  it("connects to the engine it was given and posts raw universes", async () => {
    const { c, net, statuses } = core();
    await c.handle({ type: "start", list: list1(), base: BASE, clock: { t: 2, playing: false, at: 1000 } });
    expect(net.calls[0]).toEqual({ url: `${BASE}/pixel-output/connect`, method: "POST", type: "application/json", body: outputPlan(list1()).body });
    await c.output.tick();
    const f = net.calls.at(-1);
    expect(f.url).toBe(`${BASE}/pixel-output/frame`); expect(f.type).toBe("application/octet-stream");
    expect(f.body.length).toBe(512); expect([...f.body.slice(0, 3)]).toEqual([255, 128, 0]);
    expect(statuses().at(-1)).toMatchObject({ state: "live", universes: 1, pixels: 10 });
  });
  it("runs the show time on by itself while the show plays, and holds it while it does not", async () => {
    const chase = [line({ content: { effect: "chase", color: "#ffffff", speed: 1 } }), output()];
    const model = compileFacades(chase), plan = compilePatch(model, chase), at = (t) => [...packUniverses(plan, facadeFrame(model, t))];
    const { c, net, state } = core();
    await c.handle({ type: "start", list: chase, base: BASE, clock: { t: 1, playing: true, at: 1000 } });
    state.now = 1000; await c.output.tick();
    state.now = 3500; await c.output.tick();                       // 2.5 s later, no word from the window
    await c.handle({ type: "clock", t: 7, playing: false, at: 3500 });
    state.now = 9000; await c.output.tick();                       // paused: time stands still
    const [a, b, d] = net.frames();
    expect([...a]).toEqual(at(1)); expect([...b]).toEqual(at(3.5)); expect([...d]).toEqual(at(7));
  });
  it("asks the window for the pictures it maps, and uses them when they arrive", async () => {
    const pic = [line({ content: { effect: "media", mediaId: "m1" } }), output()];
    const { c, net, posts } = core();
    await c.handle({ type: "start", list: pic, base: BASE, clock: { t: 0, playing: false, at: 1000 } });
    await c.output.tick();
    const want = posts.find((m) => m.type === "want");
    expect(want).toMatchObject({ type: "want", id: "m1" });
    expect(net.frames()[0].every((v) => v === 0)).toBe(true);     // no picture yet: dark, not garbage
    const data = new Uint8Array(want.w * want.h * 4); for (let i = 0; i < data.length; i += 4) { data[i] = 0; data[i + 1] = 255; data[i + 2] = 0; data[i + 3] = 255; }
    await c.handle({ type: "media", id: "m1", w: want.w, h: want.h, data: data.buffer });
    await c.output.tick();
    expect([...net.frames()[1].slice(0, 6)]).toEqual([0, 255, 0, 0, 255, 0]);
    expect(posts.filter((m) => m.type === "want").length).toBe(1);  // asked once
  });
  it("takes a changed patch, a test colour, blackout and stop", async () => {
    const { c, net, statuses } = core();
    await c.handle({ type: "start", list: list1(), base: BASE });
    await c.handle({ type: "list", list: [line({ patch: { universe: 9 } }), output()] });
    await c.output.tick();
    expect(net.calls.filter((x) => x.url.endsWith("/connect")).at(-1).body.universes[0]).toEqual({ universe: 9, net_universe: 8, host: "10.0.0.5" });
    await c.handle({ type: "test", color: "#00ff00" }); await c.output.tick();
    expect([...net.frames().at(-1).slice(0, 3)]).toEqual([0, 255, 0]);
    await c.handle({ type: "blackout", on: true });
    expect(net.calls.at(-1).url).toBe(`${BASE}/pixel-output/blackout`);
    await c.handle({ type: "stop" });
    expect(net.calls.at(-1).url).toBe(`${BASE}/pixel-output/disconnect`);
    expect(statuses().at(-1).state).toBe("off");
  });
  it("passes the engine's refusal on in plain words", async () => {
    const { c, statuses } = core({ status: 400, detail: "Universe 1: the controller address 10.0.0.255 reaches every device on a network." });
    await c.handle({ type: "start", list: list1(), base: BASE });
    expect(statuses().at(-1)).toMatchObject({ state: "error", message: "Universe 1: the controller address 10.0.0.255 reaches every device on a network." });
  });
});

/** A worker that runs the real core in this thread; messages are delivered when `flush()` is awaited. */
function loopWorker(net) {
  const state = { now: 1000, ticks: null }, queue = [];
  const w = { onmessage: null, posted: [], terminated: false,
    postMessage(m) { w.posted.push(m); queue.push(m); },
    terminate() { w.terminated = true; },
    async flush() { while (queue.length) await c.handle(queue.shift()); },
  };
  const c = pixelWorkerCore({ post: (m) => w.onmessage?.({ data: m }), fetchImpl: net.impl, timer: (fn) => { state.ticks = fn; return () => { state.ticks = null; }; }, now: () => state.now });
  return { w, c, state };
}
function client(list, { clock = { t: 0, playing: false }, media = null } = {}) {
  const net = fakeFetch(), loop = loopWorker(net), st = { list, changed: null, pump: null, pumpMs: 0, made: 0, mediaTimes: [] };
  const out = createWorkerPixelOutput({
    makeWorker: () => { st.made++; return loop.w; }, base: BASE, getList: () => st.list,
    onList: (fn) => { st.changed = fn; return () => { st.changed = null; }; }, clock: () => clock, media,
    setMediaTime: (id, channel, state) => st.mediaTimes.push({ id, channel, ...state }),
    pump: (fn, ms) => { st.pump = fn; st.pumpMs = ms; return () => { st.pump = null; }; }, now: () => loop.state.now,
  });
  return { out, net, st, ...loop };
}

describe("createWorkerPixelOutput (the window's side)", () => {
  it("starts the worker with the project's facades, the engine's address and the show time", async () => {
    const { out, w, net, st, c } = client(list1(), { clock: { t: 4, playing: true } });
    const seen = []; out.subscribe((s) => seen.push(s.state));
    await out.start();
    expect(out.status.state).toBe("connecting");
    expect(w.posted[0]).toEqual({ type: "start", list: list1(), base: BASE, clock: { t: 4, playing: true, at: 1000 } });
    await w.flush();
    expect(out.status).toMatchObject({ state: "live", universes: 1, pixels: 10 });
    expect(seen).toEqual(expect.arrayContaining(["connecting", "live"]));
    expect(st.pumpMs).toBe(40);
    await c.output.tick();
    expect(net.frames().length).toBe(1);
    await out.start();                                             // already live: nothing more
    expect(st.made).toBe(1); expect(w.posted.filter((m) => m.type === "start").length).toBe(1);
  });
  it("refuses a plan that cannot be sent without waking the worker", async () => {
    const { out, st } = client([line({ patch: { host: "" } }), output()]);
    await out.start();
    expect(out.status).toMatchObject({ state: "error" }); expect(out.status.message).toMatch(/no controller IP/);
    expect(st.made).toBe(0);
  });
  it("keeps the worker's show time in step and hands over changed facades", async () => {
    const clock = { t: 1, playing: false };
    const { out, w, st, state } = client(list1(), { clock });
    await out.start(); await w.flush();
    clock.t = 6; clock.playing = true; state.now = 2000; st.pump();
    expect(w.posted.at(-1)).toEqual({ type: "clock", t: 6, playing: true, at: 2000 });
    st.list = [line({ patch: { universe: 3 } }), output()]; st.changed();
    expect(w.posted.at(-1)).toEqual({ type: "list", list: st.list });
  });
  it("hands the worker the picture of a mapped video, once per new picture", async () => {
    const list = [line({ content: { effect: "media", mediaId: "m1" } }), output()];
    let pic = null, samples = 0;
    const media = { channel: "facade:output", info: () => ({ duration: 10 }), sample: () => { samples++; return pic; } };
    const { out, w, c, st, net } = client(list, { clock: { t: 2, playing: true }, media });
    await out.start(); await w.flush();
    await c.output.tick();                                         // the frame function asks for the picture
    st.pump();                                                     // not ready yet: nothing to hand over
    expect(w.posted.some((m) => m.type === "media")).toBe(false);
    expect(st.mediaTimes.at(-1)).toMatchObject({ id: "m1", channel: "facade:output", playing: true });
    const want = { w: 10, h: 2 };
    pic = { w: want.w, h: want.h, data: new Uint8ClampedArray(want.w * want.h * 4).fill(255) };
    st.pump(); st.pump();
    expect(w.posted.filter((m) => m.type === "media").length).toBe(1);        // the same picture is not sent twice
    await w.flush(); await c.output.tick();
    expect(samples).toBeGreaterThan(1);
    expect(net.frames().length).toBe(2);
  });
  it("sends the same bytes as the window would: a wide picture fitted on a grid", async () => {
    const grid = normalizeElement({ id: "g1", shape: "grid", origin: { x: 0, y: 0, z: 0 }, s: [1, 0, 0], t: [0, 1, 0], widthM: 6, heightM: 6, pitchM: 0.5, pitchVM: 0.5,
      content: { effect: "media", mediaId: "m1", fit: "fill" }, patch: { universe: 1, address: 1, host: "10.0.0.5" } });
    const list = [grid, output()];
    // a 16:9 picture: colour by place, so a wrong fit shows
    const media = { channel: "facade:output", info: () => ({ width: 1600, height: 900, duration: null }),
      sample: (_id, _t, hint) => { const w = Math.round(hint.w), h = Math.round(hint.h), data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; data[o] = Math.round((255 * x) / (w - 1)); data[o + 1] = Math.round((255 * y) / (h - 1)); data[o + 2] = 40; data[o + 3] = 255; } return (media.pics[`${w}x${h}`] ||= { w, h, data }); }, pics: {} };
    const model = compileFacades(list), want = packUniverses(compilePatch(model, list), facadeFrame(model, 0, { media }));
    const { out, w, c, st, net } = client(list, { media });
    await out.start(); await w.flush();
    await c.output.tick(); st.pump(); await w.flush(); await c.output.tick();
    expect(w.posted.find((m) => m.type === "media").info).toEqual({ width: 1600, height: 900, duration: null });
    expect([...net.frames().at(-1)]).toEqual([...want]);
    expect(want.some((v) => v > 0)).toBe(true);
  });
  it("stop ends the pump and the worker reports off", async () => {
    const { out, w, st, net } = client(list1());
    await out.start(); await w.flush();
    await out.stop();
    expect(st.pump).toBe(null); expect(st.changed).toBe(null);
    await w.flush();
    expect(out.status.state).toBe("off");
    expect(net.calls.at(-1).url).toBe(`${BASE}/pixel-output/disconnect`);
  });
});
