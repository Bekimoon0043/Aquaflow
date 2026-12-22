import { describe, it, expect, beforeEach } from "vitest";
import { createMediaLibrary, mediaKindOf, SEEK_DRIFT_S } from "../mediaLibrary";

function fakes() {
  const db = new Map(), made = [];
  let clock = 0;
  const storage = { get: async (id) => db.get(id) || null, put: async (r) => { db.set(r.id, r); }, delete: async (id) => { db.delete(id); }, list: async () => [...db.values()] };
  const createElement = (kind) => {
    const listeners = {};
    const el = {
      kind, src: "", readyState: 0, currentTime: 0, duration: 20, paused: true, playbackRate: 1, seeks: 0,
      addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
      fire(type) { for (const fn of listeners[type] || []) fn(); listeners[type] = []; if (type === "load") el.onload?.(); },
      play() { el.paused = false; return Promise.resolve(); }, pause() { el.paused = true; },
    };
    let t = 0;
    Object.defineProperty(el, "currentTime", { get: () => t, set: (v) => { t = v; el.seeks++; } });
    made.push(el);
    return el;
  };
  const lib = createMediaLibrary({
    storage, createElement, objectUrl: (blob) => `blob:${blob.name || "x"}`, now: () => clock,
    probe: async (blob, kind) => (kind === "video" ? { width: 1920, height: 1080, duration: 20 } : { width: 800, height: 600, duration: null }),
  });
  return { lib, db, made, tick: (ms) => { clock += ms; } };
}
const file = (name, type) => Object.assign(new Blob(["x"], { type }), { name });
const flush = () => new Promise((r) => setTimeout(r, 0));

describe("media library", () => {
  let f;
  beforeEach(() => { f = fakes(); });

  it("knows a picture from a video", () => {
    expect(mediaKindOf("image/png", "")).toBe("image"); expect(mediaKindOf("", "clip.MOV")).toBe("video"); expect(mediaKindOf("text/plain", "a.txt")).toBeNull();
  });

  it("imports pictures and videos with their size and length, and refuses other files", async () => {
    const v = await f.lib.importMedia(file("Night clip.mp4", "video/mp4"));
    expect(v).toMatchObject({ kind: "video", name: "Night clip", width: 1920, height: 1080, duration: 20, mime: "video/mp4" });
    expect(v.id).toMatch(/^media:/);
    expect(f.lib.mediaInfo(v.id)).toEqual(v);
    const p = await f.lib.importMedia(file("flag.png", "image/png"));
    expect(p).toMatchObject({ kind: "image", width: 800, height: 600, duration: null });
    await expect(f.lib.importMedia(file("notes.txt", "text/plain"))).rejects.toThrow(/not a picture or a video/);
    expect((await f.lib.listMedia()).length).toBe(2);
  });

  it("gives one element per media and channel, loaded from this PC's library", async () => {
    const v = await f.lib.importMedia(file("a.mp4", "video/mp4"));
    const a = f.lib.mediaElement(v.id, "screen:1"), b = f.lib.mediaElement(v.id, "screen:1"), c = f.lib.mediaElement(v.id, "screen:2");
    expect(a).toBe(b); expect(a).not.toBe(c); expect(a.kind).toBe("video");
    await flush();
    expect(a.src).toBe("blob:a.mp4");
    a.readyState = 2; a.fire("loadeddata");
    await expect(f.lib.whenMediaReady(v.id, "screen:1")).resolves.toBe(a);
    expect(f.lib.mediaElement(null)).toBeNull();
    // Missing on this PC: no source, but it does not hang.
    f.lib.rememberProjectMedia([{ id: "media:gone", name: "gone", kind: "video" }]);
    const gone = f.lib.mediaElement("media:gone");
    await f.lib.whenMediaReady("media:gone");
    expect(gone.src).toBe("");
  });

  it("seeks only when the video has drifted more than 0.15 s, and plays or pauses", async () => {
    const v = await f.lib.importMedia(file("a.mp4", "video/mp4"));
    const el = f.lib.mediaElement(v.id, "s");
    await flush();
    f.lib.setMediaTime(v.id, "s", { time: 5, playing: true });               // not loaded yet: kept for later
    expect(el.seeks).toBe(0);
    el.readyState = 2; el.fire("loadeddata");
    expect(el.currentTime).toBe(5); expect(el.paused).toBe(false);
    f.lib.setMediaTime(v.id, "s", { time: 5 + SEEK_DRIFT_S * 0.5, playing: true });
    expect(el.seeks).toBe(1);                                                 // close enough: left to play
    f.lib.setMediaTime(v.id, "s", { time: 9, playing: true, rate: 2 });
    expect(el.seeks).toBe(2); expect(el.playbackRate).toBe(2);
    f.lib.setMediaTime(v.id, "s", { time: 9, playing: false });
    expect(el.paused).toBe(true);
    f.lib.setMediaTime(v.id, "s", { time: 99, playing: false });
    expect(el.currentTime).toBeCloseTo(19.98, 6);                            // held at the end
  });

  it("drives bound clocks from the show time; Play runs its own clock; a paused view does not fight a playing one", async () => {
    const v = await f.lib.importMedia(file("a.mp4", "video/mp4"));
    const el = f.lib.mediaElement(v.id, "screen:1");
    await flush(); el.readyState = 2; el.fire("loadeddata");
    const unbind = f.lib.bindMediaClock(v.id, "screen:1", (t) => ({ time: t - 10, playing: t >= 10 }));
    f.lib.syncMedia(12, true, { source: "studio" });
    expect(el.currentTime).toBe(2); expect(el.paused).toBe(false);
    f.tick(100);
    expect(f.lib.syncMedia(0, false, { source: "classic" })).toBe(false);   // the Studio look is playing
    expect(el.currentTime).toBe(2);
    f.tick(1000);
    f.lib.syncMedia(15, false, { source: "classic" });
    expect(el.currentTime).toBe(5); expect(el.paused).toBe(true);
    // Play: from the last show time on, in real time.
    f.lib.setMediaPreview(true);
    expect(f.lib.mediaPreview()).toBe(true);
    f.tick(3000);
    f.lib.syncMedia(0, false, { source: "classic" });
    expect(el.currentTime).toBe(8); expect(el.paused).toBe(false);
    f.lib.setMediaPreview(false);
    expect(el.paused).toBe(true);
    unbind();
    f.lib.syncMedia(30, true);
    expect(el.currentTime).toBe(8);
  });

  it("puts media back from a package under the same id", async () => {
    const info = await f.lib.restoreMedia({ id: "media:abc", name: "flag", mime: "image/png", bytes: new Uint8Array([1, 2, 3]) });
    expect(info).toMatchObject({ id: "media:abc", kind: "image", width: 800, size: 3 });
    expect((await f.lib.getMediaRecord("media:abc")).blob.size).toBe(3);
    await expect(f.lib.restoreMedia({ id: "custom:x", bytes: new Uint8Array(1) })).rejects.toThrow();
    await f.lib.forgetMedia("media:abc");
    expect(await f.lib.getMediaRecord("media:abc")).toBeNull();
  });

  it("an exact seek for a video export waits for the frame", async () => {
    const v = await f.lib.importMedia(file("a.mp4", "video/mp4"));
    const el = f.lib.mediaElement(v.id, "x");
    await flush(); el.readyState = 2; el.fire("loadeddata");
    const done = f.lib.seekMediaExact(v.id, "x", 7.5);
    await flush();
    expect(el.currentTime).toBe(7.5);
    el.fire("seeked");
    await expect(done).resolves.toBe(el);
  });
});
