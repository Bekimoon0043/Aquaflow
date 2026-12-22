/**
 * mediaLibrary.js — the photos and videos a project shows: on LED screens (screenLayer.js) and
 * through projectors (surfaceLighting.js).
 *
 * Storage: the bytes live in this PC's IndexedDB ("aquaflow-media-library-v1"), like imported models
 * (modelLibrary.js). The project lists them in `engineering.media_library`:
 *     [{ id: "media:<uuid>", name, kind: "image" | "video", mime, width, height, duration (s, videos), size (bytes) }]
 * Package Project (and Save with the song inside) puts the bytes into the .aquapkg (assetManifest: role "media",
 * source "library"); opening the package puts them back into this PC's library under the same id.
 *
 * API — one shared library (the functions exported below); createMediaLibrary() makes another, with its own
 * storage and element factory (tests):
 *   importMedia(file)                → Promise<info>        stores a photo or video, reads its size and length
 *   mediaInfo(id)                    → info | null          { id, name, kind, mime, width, height, duration, size }
 *   mediaElement(id, channel)        → HTMLImageElement | HTMLVideoElement | null
 *                                      returned at once; it loads in the background (whenMediaReady). Videos are
 *                                      muted, playsinline, looping. One element per (id, channel): a channel is
 *                                      who plays it ("screen:<id>", "projector:<id>"), so two screens can play the
 *                                      same video at different times; the default channel "default" is shared.
 *   whenMediaReady(id, channel)      → Promise<element>     once it has its first frame (or picture)
 *   setMediaTime(id, channel, { time, playing, rate })
 *                                      puts a video at `time` (s): seeks only when it has drifted more than
 *                                      SEEK_DRIFT_S (0.15 s); plays or pauses; rate = playback speed
 *   seekMediaExact(id, channel, time) → Promise              paused, exactly at time (frame-exact video export)
 *   bindMediaClock(id, channel, timing) → unbind()           timing(showT) → { time, playing } | null
 *   syncMedia(showTimeSeconds, playing, { source })          runs every bound clock at the show time; a paused
 *                                      call is ignored while another source is playing (two views at once)
 *   setMediaPreview(on), mediaPreview()                     "Play" without a show: a free-running clock that
 *                                      syncMedia uses instead of the show time while it is on
 *   rememberProjectMedia(list)                              the project's media_library entries (infos known
 *                                      before the bytes are read)
 *   getMediaRecord(id) / restoreMedia({ id, name, mime, bytes, ... }) / listMedia() / forgetMedia(id)
 */

export const MEDIA_DB = "aquaflow-media-library-v1";
const STORE = "media";
export const MAX_MEDIA_BYTES = 1024 * 1024 * 1024;
export const SEEK_DRIFT_S = 0.15;
export const MEDIA_ACCEPT = "image/*,video/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.mp4,.m4v,.webm,.mov,.ogv";
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|avif)$/i, VIDEO_EXT = /\.(mp4|m4v|webm|mov|ogv|mkv)$/i;

/** "image" | "video" | null from a MIME type or a file name. */
export function mediaKindOf(mime = "", name = "") {
  if (/^image\//i.test(mime) || IMAGE_EXT.test(name)) return "image";
  if (/^video\//i.test(mime) || VIDEO_EXT.test(name)) return "video";
  return null;
}

const newId = () => `media:${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
const infoOf = (r) => (r ? { id: r.id, name: r.name, kind: r.kind, mime: r.mime || "", width: r.width || 0, height: r.height || 0, duration: r.duration ?? null, size: r.size || 0 } : null);

// ── storage: IndexedDB ───────────────────────────────────────────────────────────────────
function indexedDbStorage() {
  const open = () => new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error("Local media storage is unavailable in this browser."));
    const req = indexedDB.open(MEDIA_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const tx = async (mode, op) => {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        const t = db.transaction(STORE, mode), req = op(t.objectStore(STORE));
        let result;
        req.onsuccess = () => { result = req.result; };
        req.onerror = () => reject(req.error);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error || new Error("Media storage transaction was cancelled."));
        t.oncomplete = () => resolve(result);
      });
    } finally { db.close(); }
  };
  return {
    get: (id) => tx("readonly", (s) => s.get(id)).then((r) => r || null),
    put: (rec) => tx("readwrite", (s) => s.put(rec)),
    delete: (id) => tx("readwrite", (s) => s.delete(id)),
    list: () => tx("readonly", (s) => s.getAll()).then((all) => all || []),
  };
}

// ── reading a picture's or a video's size ───────────────────────────────────────────────
function browserProbe(blob, kind) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const done = (info) => { URL.revokeObjectURL(url); resolve(info); };
    if (kind === "image") {
      const img = new Image();
      img.onload = () => done({ width: img.naturalWidth, height: img.naturalHeight, duration: null });
      img.onerror = () => done({ width: 0, height: 0, duration: null, error: "This picture could not be read." });
      img.src = url;
    } else {
      const v = document.createElement("video");
      v.muted = true; v.preload = "metadata";
      v.onloadedmetadata = () => done({ width: v.videoWidth, height: v.videoHeight, duration: Number.isFinite(v.duration) ? v.duration : null });
      v.onerror = () => done({ width: 0, height: 0, duration: null, error: "This video could not be read by the browser (try MP4 H.264 or WebM)." });
      v.src = url;
    }
  });
}

function browserElement(kind) {
  if (kind === "image") { const img = new Image(); img.decoding = "async"; return img; }
  const v = document.createElement("video");
  v.muted = true; v.defaultMuted = true; v.playsInline = true; v.loop = true; v.preload = "auto";
  v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
  return v;
}

/**
 * A media library. storage: { get, put, delete, list } of records { id, name, kind, mime, width, height,
 * duration, size, blob }; probe(blob, kind) → { width, height, duration }; createElement(kind) → element;
 * objectUrl(blob) → url; now() → ms.
 */
export function createMediaLibrary({
  storage = null, probe = browserProbe, createElement = browserElement,
  objectUrl = (blob) => URL.createObjectURL(blob), now = () => (globalThis.performance?.now?.() ?? Date.now()),
} = {}) {
  let store = storage;
  const db = () => (store || (store = indexedDbStorage()));
  const infos = new Map();         // id → info
  const urls = new Map();          // id → Promise<url | null>
  const elements = new Map();      // `${id}|${channel}` → { el, kind, ready: Promise, pending }
  const clocks = new Map();        // key → { id, channel, timing }
  let preview = null;              // { startedAt (ms), fromT (s) } while "Play" runs without a show
  let lastPlaying = { source: null, at: -1e9 };
  let lastShowT = 0;

  const urlFor = (id) => {
    if (!urls.has(id)) urls.set(id, db().get(id).then((r) => {
      if (!r?.blob) return null;
      if (!infos.has(id)) infos.set(id, infoOf(r));
      return objectUrl(r.blob);
    }).catch(() => null));
    return urls.get(id);
  };

  async function importMedia(file) {
    if (!file) throw new Error("No file chosen.");
    const kind = mediaKindOf(file.type, file.name);
    if (!kind) throw new Error(`${file.name || "This file"} is not a picture or a video (PNG, JPG, WebP, MP4, WebM, MOV).`);
    if (file.size > MAX_MEDIA_BYTES) throw new Error(`${file.name} is ${(file.size / 1048576).toFixed(0)} MB; AquaFlow keeps media up to 1 GB.`);
    const meta = (await probe(file, kind)) || {};
    if (meta.error) throw new Error(meta.error);
    const rec = { id: newId(), name: String(file.name || kind).replace(/\.[a-z0-9]+$/i, ""), kind, mime: file.type || "", width: meta.width || 0, height: meta.height || 0,
      duration: kind === "video" ? (Number.isFinite(meta.duration) ? meta.duration : null) : null, size: file.size || 0, blob: file };
    await db().put(rec);
    infos.set(rec.id, infoOf(rec));
    return infoOf(rec);
  }

  /** Put media back under its own id (from an .aquapkg); reads its size when not given. */
  async function restoreMedia({ id, name, mime = "", kind = null, bytes, width, height, duration }) {
    if (!String(id || "").startsWith("media:")) throw new Error("Only project media (media:) can be restored.");
    const k = kind || mediaKindOf(mime, name) || "image";
    const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: mime });
    let meta = { width, height, duration };
    if (!(width > 0)) meta = (await probe(blob, k).catch(() => null)) || meta;
    const rec = { id, name: name || id, kind: k, mime, width: meta.width || 0, height: meta.height || 0, duration: k === "video" ? meta.duration ?? null : null, size: blob.size || 0, blob };
    await db().put(rec);
    infos.set(id, infoOf(rec)); urls.delete(id);
    return infoOf(rec);
  }

  const getMediaRecord = (id) => (String(id || "").startsWith("media:") ? db().get(id) : Promise.resolve(null));
  const listMedia = async () => (await db().list()).map(infoOf);
  async function forgetMedia(id) {
    await db().delete(id);
    infos.delete(id); urls.delete(id);
    for (const [k, e] of elements) if (k.startsWith(`${id}|`)) { try { e.el.pause?.(); e.el.removeAttribute?.("src"); } catch { /* gone */ } elements.delete(k); }
  }

  function rememberProjectMedia(list) {
    for (const m of Array.isArray(list) ? list : []) if (m?.id) infos.set(m.id, infoOf({ ...(infos.get(m.id) || {}), ...m }));
  }

  const mediaInfo = (id) => infos.get(id) || null;

  function entry(id, channel = "default") {
    if (!id) return null;
    const key = `${id}|${channel}`;
    if (elements.has(key)) return elements.get(key);
    const e = { el: null, kind: null, pending: null, key };
    let resolveReady;
    e.ready = new Promise((r) => { resolveReady = r; });
    // The kind decides the element: known from the project's list, else from the stored record.
    const make = (kind) => {
      e.kind = kind; e.el = createElement(kind);
      const ok = () => { if (e.pending) { const p = e.pending; e.pending = null; applyTime(e, p); } resolveReady(e.el); };
      if (kind === "image") { e.el.onload = ok; e.el.onerror = () => resolveReady(e.el); }
      else { e.el.addEventListener?.("loadeddata", ok, { once: true }); e.el.addEventListener?.("error", () => resolveReady(e.el), { once: true }); }
    };
    const known = infos.get(id)?.kind;
    if (known) make(known);
    elements.set(key, e);
    urlFor(id).then((url) => {
      if (!url) { resolveReady(e.el); return; }               // not in this PC's library
      if (!e.el) make(infos.get(id)?.kind || "image");
      e.el.src = url;
    });
    return e;
  }

  const mediaElement = (id, channel = "default") => entry(id, channel)?.el || null;
  const whenMediaReady = (id, channel = "default") => entry(id, channel)?.ready || Promise.resolve(null);

  function applyTime(e, { time = 0, playing = false, rate = 1 }) {
    const v = e.el;
    if (!v || e.kind !== "video") return;
    if (!(v.readyState >= 1)) { e.pending = { time, playing, rate }; return; }
    const dur = Number(v.duration), t = Number.isFinite(dur) && dur > 0 ? Math.min(Math.max(0, time), Math.max(0, dur - 0.02)) : Math.max(0, time);
    if (Math.abs((Number(v.currentTime) || 0) - t) > SEEK_DRIFT_S) { try { v.currentTime = t; } catch { /* not seekable yet */ } }
    const r = rate > 0 ? rate : 1;
    if (v.playbackRate !== r) v.playbackRate = r;
    if (playing && rate > 0) { if (v.paused) { const p = v.play?.(); p?.catch?.(() => {}); } }
    else if (!v.paused) v.pause?.();
  }

  const setMediaTime = (id, channel, state) => { const e = entry(id, channel); if (e) applyTime(e, state || {}); };

  async function seekMediaExact(id, channel, time, { timeoutMs = 3000 } = {}) {
    const e = entry(id, channel); if (!e) return null;
    await e.ready;
    const v = e.el; if (!v || e.kind !== "video") return v;
    v.pause?.();
    const dur = Number(v.duration), t = Number.isFinite(dur) && dur > 0 ? Math.min(Math.max(0, time), Math.max(0, dur - 0.02)) : Math.max(0, time);
    if (Math.abs((Number(v.currentTime) || 0) - t) < 1 / 240) return v;
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, timeoutMs);
      v.addEventListener?.("seeked", () => { clearTimeout(timer); resolve(); }, { once: true });
      try { v.currentTime = t; } catch { clearTimeout(timer); resolve(); }
    });
    return v;
  }

  function bindMediaClock(id, channel, timing) {
    const key = `${id}|${channel}`;
    clocks.set(key, { id, channel, timing });
    return () => { if (clocks.get(key)?.timing === timing) clocks.delete(key); };
  }

  /** The time the bound clocks run at: the preview clock while "Play" is on, else the show time. */
  function clockTime(showT) {
    if (preview) return { t: preview.fromT + (now() - preview.startedAt) / 1000, playing: true };
    return { t: Number(showT) || 0, playing: null };
  }

  function syncMedia(showT, playing = false, { source = "main" } = {}) {
    const at = now();
    if (playing) lastPlaying = { source, at };
    else if (!preview && lastPlaying.source !== source && at - lastPlaying.at < 300) return false;   // another view is playing
    const c = clockTime(showT);
    if (!preview) lastShowT = c.t;
    const isPlaying = c.playing ?? !!playing;
    for (const { id, channel, timing } of clocks.values()) {
      let st = null;
      try { st = timing(c.t); } catch { st = null; }
      if (!st) continue;
      setMediaTime(id, channel, { time: st.time, playing: isPlaying && st.playing !== false, rate: st.rate ?? 1 });
    }
    return true;
  }

  function setMediaPreview(on) {
    if (on && !preview) preview = { startedAt: now(), fromT: lastShowT };
    else if (!on && preview) {
      preview = null;
      for (const e of elements.values()) if (e.kind === "video" && e.el && !e.el.paused) e.el.pause?.();
    }
    return !!preview;
  }
  const mediaPreview = () => !!preview;
  /** The clock "Play" runs on (s), or null when it is off. */
  const previewTime = () => (preview ? preview.fromT + (now() - preview.startedAt) / 1000 : null);

  return {
    importMedia, restoreMedia, getMediaRecord, listMedia, forgetMedia, rememberProjectMedia, mediaInfo,
    mediaElement, whenMediaReady, setMediaTime, seekMediaExact, bindMediaClock, syncMedia, setMediaPreview, mediaPreview, previewTime,
  };
}

/** The shared library of the Studio. */
export const mediaLibrary = createMediaLibrary();
export const {
  importMedia, restoreMedia, getMediaRecord, listMedia, forgetMedia, rememberProjectMedia, mediaInfo,
  mediaElement, whenMediaReady, setMediaTime, seekMediaExact, bindMediaClock, syncMedia, setMediaPreview, mediaPreview, previewTime,
} = mediaLibrary;
