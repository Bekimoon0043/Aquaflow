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
import { createPixelOutput, createWorkerPixelOutput, IDLE } from "./pixelOutputCore";

export * from "./pixelOutputCore";

// ── the app's own sender ─────────────────────────────────────────────────────────────────
let shared = null;
/** The one sender of the running app (made on first use: the stores and the media library are loaded then). */
export async function sharedPixelOutput() {
  if (shared) return shared;
  const [{ default: useEngineeringStore }, { useICANPreviewStore }, { useShowStore }, { apiPost, apiUrl }, { createFacadeMedia }, { mediaLibrary }] = await Promise.all([
    import("../store/engineeringStore"), import("../store/icanPreviewStore"), import("../store/showStore"), import("../api/apiClient"),
    import("../components/preview/facadeLayer"), import("../components/preview/mediaLibrary"),
  ]);
  const postBytes = async (path, bytes) => {
    const res = await fetch(apiUrl(path), { method: "POST", headers: { "Content-Type": "application/octet-stream", Accept: "application/json" }, body: bytes });
    if (!res.ok) { let detail = ""; try { detail = (await res.json()).detail || ""; } catch { /* no body */ } throw new Error(`HTTP ${res.status}${detail ? ` — ${detail}` : ""}`); }
    return res.json();
  };
  const media = createFacadeMedia(mediaLibrary, "facade:output");
  const parts = {
    getList: () => useEngineeringStore.getState().ledFacades || [],
    onList: (fn) => useEngineeringStore.subscribe((next, prev) => { if (next.ledFacades !== prev.ledFacades) fn(); }),
    // the show clock the 3D views use: the preview plan when one plays, else the timeline's playhead
    clock: () => {
      const site = useICANPreviewStore.getState();
      if (site.active && site.plan) {
        const playing = site.playback === "playing";
        return { t: playing ? Math.min(site.plan.duration, site.anchorPosition + (performance.now() - site.anchorTime) / 1000) : site.position, playing };
      }
      const show = useShowStore.getState();
      return { t: Number(show.playhead) || 0, playing: show.playbackState === "playing" };
    },
    media, setMediaTime: (id, channel, state) => mediaLibrary.setMediaTime?.(id, channel, state),
  };
  // a worker works the frames out and posts them: the window's 3D views cannot hold the facade up
  shared = typeof Worker !== "undefined"
    ? createWorkerPixelOutput({ ...parts, base: apiUrl("").replace(/\/$/, ""), makeWorker: () => new Worker(new URL("./pixelOutput.worker.js", import.meta.url), { type: "module" }) })
    : createPixelOutput({ ...parts, api: { post: apiPost, postBytes } });
  return shared;
}

/**
 * The same sender for the panels: usable at once (status, subscribe), made on the first start. Like the DMX
 * output dialog it stays connected when its panel closes.
 */
const waiting = new Set();
const whenReady = async () => { const o = await sharedPixelOutput(); for (const fn of waiting) o.subscribe(fn); waiting.clear(); return o; };
export const pixelOutput = {
  get status() { return shared?.status || IDLE; },
  subscribe(fn) { if (shared) return shared.subscribe(fn); waiting.add(fn); return () => { waiting.delete(fn); shared?.subscribe(fn)(); }; },
  async start() { return (await whenReady()).start(); },
  async stop() { return shared ? shared.stop() : IDLE; },
  async blackout(on = true) { return shared?.blackout(on); },
  test(color) { shared?.test(color); },
  /** The serial ports of this PC, likely DMX cables first: [{ port, description }] (the engine's existing list). */
  async ports() { const { apiGet } = await import("../api/apiClient"); return (await apiGet("/usb-dmx/ports"))?.ports || []; },
};
