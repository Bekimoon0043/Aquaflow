// Pictures and videos that projectors throw (projection mapping).
//
// A projector spot (project.js siteLights, s.projector) names its picture by s.mediaId. The engine asks the scene's
// resolver for it at the frame's show time:
//     scene.mediaFor(mediaId, t) → ImageBitmap | HTMLImageElement | HTMLVideoElement | canvas | null   (or a promise of it)
// null (no picture, or not found) projects the test grid, as the Studio does. LED screens (screens.js) ask the same
// resolver for their pictures and videos, with t the time in the media (mediaSurfaces.mediaTimeAt).
//
// Where the bytes are: the Studio's media library (components/preview/mediaLibrary.js) lists a project's photos and
// videos in engineering.media_library, [{ id: "media:<uuid>", name, kind: "image" | "video", mime, width, height,
// duration }], and a package carries their bytes as assetManifest entries (role "media", source "library", locator
// { mediaId }) at the member `packaged` = assets/<id sanitised>--<name sanitised> (no file extension: the kind or the
// mime says what it is). mediaCatalog() reads that; createMediaResolver({ catalog }) loads from it first, then by file
// name in the package (an older project names a file). `library`: a hook (mediaId, t) → drawable, tried before both.

export const MEDIA_ATLAS = 2048;
export const MAX_MEDIA = 16;
const IMAGE = /\.(png|jpe?g|webp|gif|bmp|avif)$/i, VIDEO = /\.(mp4|webm|m4v|mov|ogv)$/i;

/** Key of a projector's picture in the media atlas: its media id, or the test grid. */
export const mediaKey = (mediaId) => (mediaId ? `m:${mediaId}` : "grid");

/**
 * Slots of the projectors' pictures, one per distinct picture, in the order the spots list them (at most MAX_MEDIA;
 * a projector past that shows slot 0). Returns { slots: Map(key → slot), list: [{ key, id }], perRow, tile }:
 * the atlas is cut into perRow × perRow square tiles (1 picture: the whole atlas, up to 4: 2 × 2, up to 16: 4 × 4).
 */
export function mediaLayout(spots, atlas = MEDIA_ATLAS) {
  const slots = new Map(), list = [];
  for (const s of spots || []) {
    if (!s?.projector) continue;
    const key = mediaKey(s.mediaId);
    if (slots.has(key) || list.length >= MAX_MEDIA) continue;
    slots.set(key, list.length); list.push({ key, id: s.mediaId || null });
  }
  const perRow = list.length <= 1 ? 1 : list.length <= 4 ? 2 : 4;
  return { slots, list, perRow, tile: atlas / perRow };
}

/** Where slot k is drawn on the atlas canvas (rows from the top; the texture is uploaded flipped, so tile row 0 is the bottom). */
export function slotRect(k, perRow, atlas = MEDIA_ATLAS) {
  const tile = atlas / perRow;
  return { x: (k % perRow) * tile, y: atlas - (Math.floor(k / perRow) + 1) * tile, w: tile, h: tile };
}

/** The file of a media id in the package: the exact name, else the same file name in any folder (case ignored). */
export function mediaFile(files, mediaId) {
  if (!files || !mediaId) return null;
  const id = String(mediaId);
  if (files.has(id)) return id;
  const base = id.split(/[\\/]/).pop().toLowerCase();
  for (const name of files.keys()) if (name.split(/[\\/]/).pop().toLowerCase() === base) return name;
  return null;
}

export const isVideo = (src) => typeof HTMLVideoElement !== "undefined" && src instanceof HTMLVideoElement;

/** Draws the Studio's projector test chart (surfaceLighting.js testGrid) into a 2D context, scaled to w × h at (x, y). */
export function drawTestGrid(g, x = 0, y = 0, w = 512, h = 288) {
  g.save(); g.translate(x, y); g.scale(w / 512, h / 288);
  g.fillStyle = "#141414"; g.fillRect(0, 0, 512, 288);
  g.strokeStyle = "#f2f2f2"; g.lineWidth = 2;
  for (let i = 0; i <= 512; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 288); g.stroke(); }
  for (let j = 0; j <= 288; j += 32) { g.beginPath(); g.moveTo(0, j); g.lineTo(512, j); g.stroke(); }
  g.lineWidth = 5; g.beginPath(); g.arc(256, 144, 120, 0, 2 * Math.PI); g.stroke();
  g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 288); g.moveTo(0, 144); g.lineTo(512, 144); g.stroke();
  g.strokeRect(3, 3, 506, 282);
  g.restore();
}

/** Time in a video of `duration` s at show time t: it loops. */
export const videoTime = (t, duration) => (duration > 0 && Number.isFinite(duration) ? ((t % duration) + duration) % duration : Math.max(0, t));

/** A package member name as the Studio writes it (project/assetManifest.js packagedMemberName). */
export const packagedName = (id, name) => `assets/${String(id).replace(/[^a-zA-Z0-9_.-]+/g, "_")}--${String(name || "asset").replace(/[^a-zA-Z0-9_.-]+/g, "_")}`;

/**
 * The project's media library: Map(mediaId → { id, name, kind: "image" | "video", mime, width, height, duration, member }).
 * raw: the project document (engineering.media_library, assetManifest). member: the package member with the bytes (the
 * manifest's `packaged`, else the Studio's usual name for it).
 */
export function mediaCatalog(raw) {
  const list = Array.isArray(raw?.engineering?.media_library) ? raw.engineering.media_library : [], out = new Map();
  const packed = new Map();
  for (const a of Array.isArray(raw?.assetManifest?.assets) ? raw.assetManifest.assets : []) {
    const id = a?.role === "media" ? a.locator?.mediaId || a.id : null;
    if (id && a.packaged) packed.set(String(id), String(a.packaged));
  }
  for (const m of list) {
    if (!m?.id) continue;
    const id = String(m.id), mime = String(m.mime || ""), name = String(m.name || id);
    const kind = m.kind === "video" || m.kind === "image" ? m.kind : /^video\//i.test(mime) || VIDEO.test(name) ? "video" : "image";
    const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
    out.set(id, { id, name, kind, mime, width: n(m.width), height: n(m.height), duration: n(m.duration), member: packed.get(id) || packagedName(id, name) });
  }
  return out;
}

/**
 * mediaId → drawable, from the media library's bytes in the package (catalog: mediaCatalog()), else from the package's
 * files by name (pictures decoded once, videos seeked to t), with an optional library hook tried first.
 * warnings: list a missing picture or video is reported to (once). resolver.info(id): its catalog entry or null.
 */
export function createMediaResolver({ files = null, library = null, warnings = null, catalog = null } = {}) {
  const cache = new Map(), warned = new Set();
  const load = (name, type) => {
    if (!cache.has(name)) {
      const bytes = files.get(name);
      cache.set(name, (async () => {
        const blob = new Blob([bytes]);
        if (type === "image") return createImageBitmap(blob);
        const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = URL.createObjectURL(blob);
        await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error("video")); });
        return v;
      })().catch(() => null));
    }
    return cache.get(name);
  };
  const where = (mediaId) => {
    const c = catalog?.get?.(String(mediaId));
    if (c && files?.has?.(c.member)) return [c.member, c.kind];
    const name = mediaFile(files, mediaId);
    if (name && (IMAGE.test(name) || VIDEO.test(name))) return [name, VIDEO.test(name) ? "video" : "image"];
    // the member under another name (an older Studio's): the same id prefix
    if (c && files) { const pre = packagedName(c.id, "").slice(0, -"asset".length); for (const k of files.keys()) if (k.startsWith(pre)) return [k, c.kind]; }
    return null;
  };
  const resolve = async (mediaId, t = 0) => {
    if (!mediaId) return null;
    if (library) { try { const s = await library(mediaId, t); if (s) return s; } catch { /* fall back to the package */ } }
    const w = where(mediaId);
    if (!w) { if (!warned.has(mediaId)) { warned.add(mediaId); warnings?.push?.(`Picture or video missing: ${mediaId}`); } return null; }
    const src = await load(w[0], w[1]);
    if (src && isVideo(src)) {
      const at = videoTime(t, src.duration);
      if (Math.abs(src.currentTime - at) > 1e-3) await new Promise((ok) => { const done = () => { src.removeEventListener("seeked", done); ok(); }; src.addEventListener("seeked", done); src.currentTime = at; setTimeout(done, 3000); });
    }
    return src;
  };
  resolve.info = (mediaId) => catalog?.get?.(String(mediaId)) || null;
  return resolve;
}
