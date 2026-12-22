import { describe, it, expect } from "vitest";
import { createProjectorMedia, PROJECTOR_MEDIA_IDLE_S } from "../projectorMedia";

function fakeMedia() {
  const els = new Map();
  const m = { bound: new Map(), synced: [], seeks: [],
    bindMediaClock(id, ch, fn) { m.bound.set(`${id}|${ch}`, fn); return () => m.bound.delete(`${id}|${ch}`); },
    syncMedia(t, playing, o) { m.synced.push([t, playing, o.source]); return true; },
    mediaInfo: (id) => (id.includes("img") ? { kind: "image" } : { kind: "video", duration: 8 }),
    mediaElement(id, ch) {
      if (!els.has(`${id}|${ch}`)) els.set(`${id}|${ch}`, id.includes("img") ? { tagName: "IMG", complete: true, naturalWidth: 640 } : { tagName: "VIDEO", readyState: 1, paused: false, pause() { this.paused = true; } });
      return els.get(`${id}|${ch}`);
    },
    seekMediaExact(id, ch, t) { m.seeks.push([id, ch, t]); return Promise.resolve(); },
    els };
  return m;
}

describe("projector media", () => {
  it("resolves a picture once it can be drawn and runs its video on the show clock, looping", async () => {
    let clock = 0;
    const media = fakeMedia(), pm = createProjectorMedia(media, { now: () => clock });
    expect(pm.resolve(null)).toBeNull();
    expect(pm.resolve("media:vid")).toBeNull();                           // not ready yet: the test grid
    media.els.get("media:vid|projector:media:vid").readyState = 4;
    expect(pm.resolve("media:vid").tagName).toBe("VIDEO");
    expect(pm.resolve("media:img").tagName).toBe("IMG");
    expect(pm.active()).toBe(true);
    expect(media.bound.get("media:vid|projector:media:vid")(19)).toEqual({ time: 3, playing: true });
    pm.sync(4, true, { source: "studio" });
    expect(media.synced.at(-1)).toEqual([4, true, "studio"]);
    await pm.prepareFrame(10);
    expect(media.seeks).toEqual([["media:vid", "projector:media:vid", 2]]);     // images need no seek
    // A picture no projector asks for any more is let go (its video paused).
    clock = PROJECTOR_MEDIA_IDLE_S + 1; pm.resolve("media:img"); pm.sweep();
    expect(pm.ids()).toEqual(["media:img"]);
    expect(media.els.get("media:vid|projector:media:vid").paused).toBe(true);
    pm.dispose();
    expect(media.bound.size).toBe(0);
    expect(pm.sync(0, false)).toBe(false);
  });
});
