// The screen tool of the 3D view: LED screens on buildings, placed by clicking the facade.
//   Flat           click two opposite corners on a wall
//   Curved         click one end, a point in the middle, then the other end (along a curved facade)
//   Corner wrap    click one face, then the face across the corner (the corner is rounded)
//   Folding panels click along the facade, one point per hinge; double-click, Enter or Finish ends it
//   Column wrap    click the column on two sides (or once, then Enter: the radius set in the panel)
//   Free outline   click the corners of any outline on a facade; double-click, Enter or Finish ends it
// Screens live in the project's media_surfaces (engineering/mediaSurfaces.js, world frame); the media they
// show in media_library (mediaLibrary.js). This class turns clicks into screens and edits them. No React,
// no three.js here.
// A screen clicked onto a site model (a building) remembers it in attachedTo and goes where the model goes
// (attachments.js, engineering/attachment.js).
import {
  normalizeScreen, screensOf, newScreenId, withKind, screenKind, screenFrame, screenResolution, screenPower, normalizeContent,
  flatFromCorners, cornerFromClicks, foldingFromPoints, curvedFromPoints, cylinderFromClicks, polygonFromPoints,
  SCREEN_SHAPES, SCREEN_DEFAULTS, CONTENT_DEFAULTS, SCREEN_LIMITS,
} from "../../../engineering/mediaSurfaces";
import { shiftFace } from "../../../engineering/attachment";
import { mediaLibrary } from "../mediaLibrary";

const round = (v, k = 1000) => Math.round(v * k) / k;
/** Two clicks closer than this are one point (m). */
const SAME_POINT = 0.05;
/** Clicks that make a screen of each shape (more: it ends by itself; null: Enter / double-click / Finish). */
const CLICKS = { flat: 2, corner: 2, curved: 3, cylinder: 2, folding: null, polygon: null };
const MIN_CLICKS = { flat: 2, corner: 2, curved: 3, cylinder: 1, folding: 2, polygon: 3 };

export const SCREEN_TOOL_DEFAULTS = { shape: "flat", kind: "outdoor_p10", heightM: 4, cornerRadiusM: 1, radiusM: 2, wrapDeg: 360, mountOffsetM: 0.15 };

export class ScreenTool {
  /**
   * @param store  the engineering store (zustand: getState().mediaSurfaces / mediaLibrary / updateEngineering)
   * @param editor SceneEditor (beginSurfacePick / endSurfacePick), may be attached later
   * @param layer  ScreenLayer of the editing view (draft and selection), may be attached later
   * @param marks  WaterFlowLayer of the view: the clicked points are marked there
   * @param media  the media library (mediaLibrary.js)
   * @param clock  () → show time (s) for "add a cue now"
   */
  constructor({ store, editor = null, layer = null, marks = null, media = mediaLibrary, clock = null }) {
    this.store = store; this.editor = editor; this.layer = layer; this.marks = marks; this.media = media; this.clock = clock;
    this.settings = { ...SCREEN_TOOL_DEFAULTS };
    this.drawing = null;              // { shape, points: [{x, y, z, normal, view}] }
    this.hover = null;
    this.selectedId = null;
    this.playing = false;
    this.error = null;
    this._listeners = new Set();
  }

  attach({ editor, layer, marks } = {}) {
    if (editor !== undefined) this.editor = editor;
    if (layer !== undefined) this.layer = layer;
    if (marks !== undefined) this.marks = marks;
    this.layer?.setSelected?.(this.selectedId);
  }

  subscribe(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }
  _emit() { for (const fn of this._listeners) { try { fn(this); } catch { /* a listener never breaks the tool */ } } }

  /** The project's screens (normalised) and its media. */
  screens() { return screensOf(this.store.getState().mediaSurfaces); }
  mediaList() { return Array.isArray(this.store.getState().mediaLibrary) ? this.store.getState().mediaLibrary : []; }
  get(id) { return this.screens().find((s) => s.id === id) || null; }

  _write(screens) {
    // Anything in media_surfaces that is not a screen is kept as it is.
    const others = (this.store.getState().mediaSurfaces || []).filter((m) => m?.type !== "led_screen");
    this.store.getState().updateEngineering({ mediaSurfaces: [...others, ...screens] });
  }

  // ── placing ──────────────────────────────────────────────────────────────
  /** Settings of the screens to come: { shape, kind, heightM, cornerRadiusM, radiusM, wrapDeg, mountOffsetM }. */
  setPlacing(patch) { Object.assign(this.settings, patch); this._draft(); this._emit(); }

  /** How far the face stands in front of what was clicked: mount offset + cabinet depth. */
  gap() { return (Number(this.settings.mountOffsetM) || 0) + (screenKind(this.settings.kind)?.depthM ?? SCREEN_DEFAULTS.depthM); }

  start(shape = this.settings.shape) {
    this.cancel();
    if (SCREEN_SHAPES.some((s) => s.key === shape)) this.settings.shape = shape;
    this.drawing = { shape: this.settings.shape, points: [] };
    this.hover = null; this.error = null;
    this.editor?.beginSurfacePick({
      onPoint: (p, o) => this.point(p, o),
      onMove: (p) => { this.hover = p; },
      onKey: (key) => this.key(key),
      hoverLevel: () => this.drawing?.points.at(-1)?.y ?? 0,
    });
    this._draft(); this._emit();
  }

  /** A click on the scene: {x, y, z, normal, view, nodeId: the site model hit} in the world frame. */
  point(p, { double = false } = {}) {
    const d = this.drawing; if (!d || !p) return;
    const last = d.points.at(-1), same = last && Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) < SAME_POINT;
    if (!same) d.points.push({ x: p.x, y: p.y, z: p.z, normal: p.normal || null, view: p.view || null, nodeId: p.nodeId ?? null });
    const need = CLICKS[d.shape];
    if ((need && d.points.length >= need) || (double && this.canFinish())) { this.finish(); return; }
    this._draft(); this._emit();
  }

  key(key) {
    if (!this.drawing) return false;
    if (key === "Enter") { if (this.canFinish()) this.finish(); else this.cancel(); return true; }
    if (key === "Escape") { this.cancel(); return true; }
    if (key === "Backspace" || key === "Delete") { this.undoPoint(); return true; }
    return false;
  }

  canFinish() { const d = this.drawing; return !!d && d.points.length >= MIN_CLICKS[d.shape]; }
  undoPoint() { if (this.drawing?.points.length) { this.drawing.points.pop(); this._draft(); this._emit(); } }

  /** The screen the clicks so far make (shape numbers and placement), or null. */
  fromPoints(shape, pts) {
    const st = this.settings, gapM = this.gap(), base = { heightM: st.heightM };
    try {
      if (shape === "flat" && pts.length >= 2) return flatFromCorners(pts[0], pts[1], { gapM, defaultHeightM: st.heightM });
      if (shape === "corner" && pts.length >= 2) return cornerFromClicks(pts[0], pts[1], { gapM, radiusM: st.cornerRadiusM, defaultHeightM: st.heightM });
      if (shape === "curved" && pts.length >= 3) return { ...base, ...curvedFromPoints(pts[0], pts[1], pts[2], { gapM }) };
      if (shape === "folding" && pts.length >= 2) { const r = foldingFromPoints(pts, { gapM }); return r && { ...base, panels: r.panels, origin: r.origin, facingDeg: r.facingDeg }; }
      if (shape === "cylinder" && pts.length >= 1) {
        const r = cylinderFromClicks(pts, { gapM, radiusM: st.radiusM });
        return r && { ...base, radiusM: r.radiusM, wrapDeg: st.wrapDeg, origin: r.origin, facingDeg: r.facingDeg };
      }
      if (shape === "polygon" && pts.length >= 3) { const r = polygonFromPoints(pts, { gapM }); return r && { ...r }; }
    } catch { /* not a screen yet */ }
    return null;
  }

  _newScreen(shape, made) {
    const all = this.screens(), label = SCREEN_SHAPES.find((s) => s.key === shape)?.label || "Screen";
    const kind = screenKind(this.settings.kind);
    const { key, label: _l, ...led } = kind || {};
    return normalizeScreen({
      ...led, kind: key, name: `${label} ${all.length + 1}`, shape, mountOffsetM: this.settings.mountOffsetM,
      cornerRadiusM: this.settings.cornerRadiusM, content: { ...CONTENT_DEFAULTS }, ...made, id: newScreenId(all),
    });
  }

  finish() {
    const d = this.drawing; if (!d || !this.canFinish()) return null;
    const made = this.fromPoints(d.shape, d.points);
    this._end();
    if (!made) {
      this.error = d.shape === "corner" ? "The two faces clicked do not meet at a corner. Click one face, then a face across the corner." : "These clicks do not make a screen; try again.";
      this._emit(); return null;
    }
    const s = this._newScreen(d.shape, made);
    // Clicked on a site model: the screen sits on it and goes with it (the model most of the clicks hit).
    const nodeId = modelOfPoints(d.points);
    const attachedTo = nodeId != null ? this.editor?.attachments?.forScreen(s, nodeId) || null : null;
    if (attachedTo) s.attachedTo = attachedTo;
    this._write([...this.screens(), s]);
    this.select(s.id);
    return s;
  }

  cancel() { if (this.drawing) { this._end(); this._emit(); } }
  _end() { this.drawing = null; this.hover = null; this.editor?.endSurfacePick?.(); this.marks?.setDraft?.(null); this.layer?.setDraft?.(null); }

  _draft() {
    const d = this.drawing;
    this.marks?.setDraft?.(d && d.points.length ? { shape: "marks", points: d.points.map((p) => ({ x: p.x, y: p.y, z: p.z })), hover: null } : null);
    const made = d ? this.fromPoints(d.shape, d.points) : null;
    this.layer?.setDraft?.(made ? this._newScreen(d.shape, made) : null);
  }

  // ── the screens of the project ─────────────────────────────────────────────
  select(id) {
    this.selectedId = id && this.get(id) ? id : null;
    this.layer?.setSelected?.(this.selectedId);
    this._emit();
  }

  /** Move the face along its front by d (m), keeping it the same distance from what it is mounted on. */
  _shiftFace(s, d) { return shiftFace(s, d, 1000); }

  /**
   * Change a screen: any field of the data model (mediaSurfaces.js), plus
   *   kind: a SCREEN_KINDS key (its LED numbers), content: { partial content }, x / y / z: the origin.
   * Changing mountOffsetM or depthM moves the face so the wall stays where it was.
   */
  update(id, patch) {
    const all = this.screens(), i = all.findIndex((s) => s.id === id); if (i < 0) return null;
    const old = all[i];
    const { kind, content, x, y, z, ...rest } = patch || {};
    let s = { ...old, ...rest };
    if (kind && kind !== old.kind) s = withKind(s, kind);
    if (content) s.content = normalizeContent({ ...old.content, ...content });
    if (x !== undefined || y !== undefined || z !== undefined) s.origin = { x: x ?? old.origin.x, y: y ?? old.origin.y, z: z ?? old.origin.z };
    s = normalizeScreen(s);
    if (!s) return null;
    const moved = (s.mountOffsetM - old.mountOffsetM) + (s.depthM - old.depthM);
    if (Math.abs(moved) > 1e-9) s = normalizeScreen(this._shiftFace(s, moved));
    all[i] = s;
    this._write(all);
    this._emit();
    return s;
  }

  /** Change one panel of a folding screen ({ widthM, foldDeg }), add one after it (add) or take it out (remove). */
  updatePanel(id, index, patch) {
    const s = this.get(id); if (!s || s.shape !== "folding") return;
    const panels = s.panels.map((p) => ({ ...p }));
    if (patch === "remove") { if (panels.length > 1) panels.splice(index, 1); }
    else if (patch === "add") panels.splice(index + 1, 0, { widthM: panels[index]?.widthM || 2, foldDeg: 0 });
    else Object.assign(panels[index], patch);
    this.update(id, { panels });
  }

  /** Change a corner of a free outline ({ s, t }) or take it out. */
  updateOutline(id, index, patch) {
    const s = this.get(id); if (!s || s.shape !== "polygon") return;
    const outline = s.outline.map((p) => ({ ...p }));
    if (patch === "remove") { if (outline.length > 3) outline.splice(index, 1); }
    else Object.assign(outline[index], patch);
    this.update(id, { outline });
  }

  remove(id) {
    this._write(this.screens().filter((s) => s.id !== id));
    if (this.selectedId === id) this.select(null); else this._emit();
  }

  // ── on a site model ──────────────────────────────────────────────────────
  /** The site model a screen sits on: { id, name }, or null when it is free. */
  attachedTo(id) { const s = this.get(id); return (s && this.editor?.attachments?.screenModel(s)) || null; }

  /** Take a screen off its model: it stays where it is and no longer goes with the model. */
  detach(id) { return this.update(id, { attachedTo: null }); }

  /** Put a free screen on the site model behind it: { ok: true, name } or { ok: false, error }. */
  attachNearest(id) {
    const s = this.get(id), ed = this.editor, att = ed?.attachments;
    if (!s || !att) return { ok: false, error: "This screen cannot be put on a model here." };
    const f = screenFrame(s), up = s.heightM / 2;
    const middle = { x: s.origin.x + f.T.x * up, y: s.origin.y + f.T.y * up, z: s.origin.z + f.T.z * up };
    const hit = ed.nearestModel?.(middle, { prefer: [{ x: -f.N.x, y: -f.N.y, z: -f.N.z }] }) || null;
    const attachedTo = hit && att.forScreen(s, hit.nodeId);
    if (!attachedTo) return { ok: false, error: "No model within 6 m behind this screen." };
    this.update(id, { attachedTo });
    return { ok: true, name: this.attachedTo(id)?.name || "" };
  }

  duplicate(id) {
    const s = this.get(id); if (!s) return null;
    const f = screenFrame(s), shift = screenResolution(s).faceLengthM + 1;
    const copy = normalizeScreen({ ...s, id: newScreenId(this.screens()), name: `${s.name} copy`,
      origin: { x: round(s.origin.x + f.S.x * shift), y: s.origin.y, z: round(s.origin.z + f.S.z * shift) } });
    this._write([...this.screens(), copy]);
    this.select(copy.id);
    return copy;
  }

  // ── content and cues ─────────────────────────────────────────────────────
  setContent(id, patch) { return this.update(id, { content: patch }); }

  /** Show time now (the timeline's playhead or the preview's position), for a new cue. */
  now() { try { return Math.max(0, Number(this.clock?.()) || 0); } catch { return 0; } }

  addCue(id, atS = this.now()) {
    const s = this.get(id); if (!s) return;
    const { source, pattern, color, mediaId } = s.content;
    this.update(id, { cues: [...s.cues, { atS: round(atS, 100), source, pattern, color, ...(mediaId ? { mediaId } : {}) }] });
  }
  updateCue(id, index, patch) {
    const s = this.get(id); if (!s?.cues[index]) return;
    const cues = s.cues.map((c, i) => {
      if (i !== index) return c;
      const next = { ...c, ...patch };
      if (patch.source && patch.source !== "media") delete next.mediaId;
      return next;
    });
    this.update(id, { cues });
  }
  removeCue(id, index) { const s = this.get(id); if (s) this.update(id, { cues: s.cues.filter((_, i) => i !== index) }); }

  // ── media ────────────────────────────────────────────────────────────────
  /** Import a photo or video into the project (and show it on screen `id` when given). */
  async importMedia(file, id = null) {
    this.error = null;
    try {
      const info = await this.media.importMedia(file);
      const list = this.mediaList().filter((m) => m.id !== info.id);
      this.store.getState().updateEngineering({ mediaLibrary: [...list, info] });
      this.media.rememberProjectMedia?.([info]);
      if (id) this.setContent(id, { source: "media", mediaId: info.id });
      this._emit();
      return info;
    } catch (e) {
      this.error = e?.message || String(e);
      this._emit();
      return null;
    }
  }

  /** Take a photo or video out of the project (screens showing it go back to the test pattern). */
  removeMedia(mediaId) {
    this.store.getState().updateEngineering({ mediaLibrary: this.mediaList().filter((m) => m.id !== mediaId) });
    for (const s of this.screens()) {
      if (s.content.mediaId === mediaId) this.setContent(s.id, { source: "pattern", mediaId: null });
      if (s.cues.some((c) => c.mediaId === mediaId)) this.update(s.id, { cues: s.cues.filter((c) => c.mediaId !== mediaId) });
    }
    this._emit();
  }

  /** "Play": videos run in the editor without a show (a free clock); off: they follow the show again. */
  play(on = !this.playing) { this.playing = !!this.media.setMediaPreview?.(!!on); this._emit(); return this.playing; }

  // ── numbers ──────────────────────────────────────────────────────────────
  /** Resolution, power and weight of a screen. */
  numbers(s) { return { ...screenResolution(s), ...screenPower(s) }; }

  totals() {
    let count = 0, pixels = 0, areaM2 = 0, watts = 0, maxW = 0;
    for (const s of this.screens()) {
      const n = this.numbers(s);
      count++; pixels += n.pixels; areaM2 += n.areaM2; maxW += n.maxW; if (s.on) watts += n.atBrightnessW;
    }
    return { count, pixels, areaM2: round(areaM2, 10), watts, maxW };
  }

  dispose() {
    this._end(); this.layer?.setSelected?.(null);
    if (this.playing) this.media.setMediaPreview?.(false);
    this._listeners.clear(); this.editor = null; this.layer = null; this.marks = null;
  }
}

/** The site model most of the clicked points hit (the first one on a tie), or null. */
function modelOfPoints(points) {
  const count = new Map();
  for (const p of points || []) if (p?.nodeId != null) count.set(p.nodeId, (count.get(p.nodeId) || 0) + 1);
  let best = null;
  for (const [id, n] of count) if (!best || n > best.n) best = { id, n };
  return best ? best.id : null;
}

export { SCREEN_LIMITS };
