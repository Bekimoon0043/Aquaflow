// The facade tool of the 3D view: LED building facades (pixel strips, linear bars, pixel grids), laid out by
// clicking the building.
//   Line      click along an edge, a window frame or a roof line; double-click, Enter or Finish ends it
//   Grid      click two opposite corners on a wall
//   Outline   click two opposite corners: a closed strip round that rectangle (a window, a wall's border)
// The elements, their cues and the output settings live in the project's led_facades (engineering/ledFacade.js,
// world frame); the pictures and videos they show in media_library (mediaLibrary.js). This class turns clicks
// into elements and edits them; every change is one step of the shared undo history. No React, no three.js here.
// An element clicked onto a site model (a building) remembers it in attachedTo and goes where the model goes
// (facadeAttachments.js).
import {
  FACADE_TYPE, CUE_TYPE, FACADE_SHAPES, FACADE_DEFAULTS, FX_DEFAULTS, CUE_DEFAULTS, FACADE_LIMITS,
  normalizeElement, normalizeCue, normalizeFx, normalizePatch, normalizeOutput, facadesOf, cuesOf, outputOf, facadeList, newFacadeId,
  lineFromPoints, gridFromCorners, frameFromCorners, pixelCount, lineLength, channelsOf, patchRuns, patchTable, patchCsv, autoPatch,
  facadeCenter, moveFacade,
} from "../../../engineering/ledFacade";
import { sharedDraftingHistory } from "../../../engineering/drafting/commands";
import { mediaLibrary } from "../mediaLibrary";

const round = (v, k = 1000) => Math.round(v * k) / k;
/** Two clicks closer than this are one point (m). */
const SAME_POINT = 0.03;
/** Changes of the same kind within this time (ms) are one undo step (a slider drag, typing a number). */
const COALESCE_MS = 900;
const CLICKS = { line: null, grid: 2, frame: 2 };
const MIN_CLICKS = { line: 2, grid: 2, frame: 2 };

export const FACADE_TOOL_DEFAULTS = { shape: "line", pitchM: 0.1, pitchVM: 0.1, pixel: "rgb", beam: "dot", standoffM: 0.05, cd: 5, dotMm: 30, group: "" };

export class FacadeTool {
  /**
   * @param store    the engineering store (zustand: getState().ledFacades / mediaLibrary / updateEngineering)
   * @param editor   SceneEditor (beginSurfacePick / endSurfacePick), may be attached later
   * @param layer    FacadeLayer of the editing view (draft and selection), may be attached later
   * @param marks    WaterFlowLayer of the view: the clicked points are marked there
   * @param attachments FacadeAttachments (elements on a building), may be attached later
   * @param clock    () → show time (s) for "add a cue now"
   * @param history  the undo history the edits go into (the 2D/3D shared one); null for none
   */
  constructor({ store, editor = null, layer = null, marks = null, attachments = null, media = mediaLibrary, clock = null, history = sharedDraftingHistory }) {
    this.store = store; this.editor = editor; this.layer = layer; this.marks = marks; this.attachments = attachments; this.media = media; this.clock = clock; this.history = history;
    this.settings = { ...FACADE_TOOL_DEFAULTS };
    this.drawing = null;              // { shape, points: [{x, y, z, normal, view, nodeId}] }
    this.selectedId = null; this.selectedCueId = null;
    this.playing = false; this.error = null; this.active = false;   // active: the Facade panel is open
    this._gesture = { seq: 0, key: null, at: 0 };
    this._listeners = new Set();
  }

  attach({ editor, layer, marks, attachments } = {}) {
    if (editor !== undefined) this.editor = editor;
    if (layer !== undefined) this.layer = layer;
    if (marks !== undefined) this.marks = marks;
    if (attachments !== undefined) this.attachments = attachments;
    this.layer?.setSelected?.(this.selectedId);
  }

  /** The Facade panel is open (true) or closed: closed, the selected element is no longer outlined in the view. */
  setActive(on) { this.active = !!on; this.layer?.setSelected?.(this.active ? this.selectedId : null); }

  subscribe(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }
  _emit() { for (const fn of this._listeners) { try { fn(this); } catch { /* a listener never breaks the tool */ } } }

  // ── the project's facade ─────────────────────────────────────────────────
  raw() { const l = this.store.getState().ledFacades; return Array.isArray(l) ? l : []; }
  elements() { return facadesOf(this.raw()); }
  cues() { return cuesOf(this.raw()); }
  output() { return outputOf(this.raw()); }
  get(id) { return this.elements().find((e) => e.id === id) || null; }
  getCue(id) { return this.cues().find((c) => c.id === id) || null; }
  mediaList() { const l = this.store.getState().mediaLibrary; return Array.isArray(l) ? l : []; }
  groups() { return [...new Set(this.elements().map((e) => e.group).filter(Boolean))].sort(); }

  /**
   * Write the list: one undo step, or part of the last one when the same kind of edit (`kind`, e.g. the pitch
   * of one element) follows within COALESCE_MS.
   */
  _write(parts, { label = "Edit LED facade", kind = null } = {}) {
    const before = this.raw(), next = facadeList(before, parts), now = Date.now(), g = this._gesture;
    if (!(kind && g.key === kind && now - g.at <= COALESCE_MS)) g.seq++;
    g.key = kind; g.at = now;
    try { this.history?.record({ label, source: "3d", before: { ledFacades: before }, after: { ledFacades: next }, keys: ["ledFacades"], coalesceKey: `facade:${g.seq}` }); }
    catch { /* the edit is made even if it cannot be undone */ }
    this.store.getState().updateEngineering({ ledFacades: next });
  }

  // ── placing ──────────────────────────────────────────────────────────────
  /** Settings of the elements to come: { shape, pitchM, pitchVM, pixel, beam, standoffM, cd, dotMm, group }. */
  setPlacing(patch) { Object.assign(this.settings, patch); this._draft(); this._emit(); }

  start(shape = this.settings.shape) {
    this.cancel();
    if (FACADE_SHAPES.some((s) => s.key === shape)) this.settings.shape = shape;
    this.drawing = { shape: this.settings.shape, points: [] };
    this.error = null;
    this.editor?.beginSurfacePick({
      onPoint: (p, o) => this.point(p, o),
      onMove: () => {},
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

  /** The geometry the clicks so far make, or null. */
  fromPoints(shape, pts) {
    const o = { standoffM: Number(this.settings.standoffM) || 0 };
    try {
      if (shape === "line" && pts.length >= 2) return lineFromPoints(pts, o);
      if (shape === "grid" && pts.length >= 2) return gridFromCorners(pts[0], pts[1], o);
      if (shape === "frame" && pts.length >= 2) return frameFromCorners(pts[0], pts[1], o);
    } catch { /* not an element yet */ }
    return null;
  }

  _newElement(shape, made) {
    const all = this.elements(), st = this.settings, label = shape === "grid" ? "Grid" : shape === "frame" ? "Outline" : "Line";
    return normalizeElement({
      ...FACADE_DEFAULTS, pitchM: st.pitchM, pitchVM: st.pitchVM, pixel: st.pixel, beam: st.beam, standoffM: st.standoffM, cd: st.cd, dotMm: st.dotMm, group: st.group,
      name: `${label} ${all.length + 1}`, content: { ...FX_DEFAULTS, effect: "rainbow", widthM: 4, speed: 1 }, ...made, id: newFacadeId(this.raw()),
    });
  }

  finish() {
    const d = this.drawing; if (!d || !this.canFinish()) return null;
    const made = this.fromPoints(d.shape, d.points);
    this._end();
    if (!made) { this.error = d.shape === "line" ? "These clicks do not make a line; try again." : "Click two opposite corners of a rectangle on one wall."; this._emit(); return null; }
    const el = this._newElement(d.shape, made);
    // Clicked on a site model: the element sits on it and goes with it (the model most of the clicks hit).
    const nodeId = modelOfPoints(d.points);
    const attachedTo = nodeId != null ? this.attachments?.forElement(el, nodeId) || null : null;
    if (attachedTo) el.attachedTo = attachedTo;
    this._write({ elements: [...this.elements(), el] }, { label: `Add ${el.name}` });
    this.select(el.id);
    return el;
  }

  cancel() { if (this.drawing) { this._end(); this._emit(); } }
  _end() { this.drawing = null; this.editor?.endSurfacePick?.(); this.marks?.setDraft?.(null); this.layer?.setDraft?.(null); }

  _draft() {
    const d = this.drawing;
    this.marks?.setDraft?.(d && d.points.length ? { shape: "marks", points: d.points.map((p) => ({ x: p.x, y: p.y, z: p.z })), hover: null } : null);
    const made = d ? this.fromPoints(d.shape, d.points) : null;
    this.layer?.setDraft?.(made ? this._newElement(d.shape, made) : null);
  }

  // ── elements ─────────────────────────────────────────────────────────────
  select(id) {
    this.selectedId = id && this.get(id) ? id : null;
    this.layer?.setSelected?.(this.selectedId);
    this._emit();
  }

  /**
   * Change an element: any field of the data model, plus
   *   content: { part of an effect block }, patch: { part of its patch }, dx / dy / dz: move it (m),
   *   lengthM: a line's pixel count set from "count", size: { widthM, heightM } of a grid.
   */
  update(id, changes) {
    const all = this.elements(), i = all.findIndex((e) => e.id === id); if (i < 0) return null;
    const old = all[i], { content, patch, dx, dy, dz, ...rest } = changes || {};
    let e = { ...old, ...rest };
    if (content) e.content = normalizeFx({ ...old.content, ...content });
    if (patch) e.patch = { ...old.patch, ...patch };
    if (rest.pixel && rest.pixel !== old.pixel && !patch?.order) e.patch = { ...e.patch, order: "" };      // the colour order of the new kind of pixel
    if (dx || dy || dz) e = moveFacade(e, { x: dx || 0, y: dy || 0, z: dz || 0 });
    e = normalizeElement(e);
    if (!e) return null;
    all[i] = e;
    this._write({ elements: all }, { label: `Edit ${old.name}`, kind: `el:${id}:${Object.keys(changes || {}).join()}:${Object.keys(content || patch || {}).join()}` });
    this._emit();
    return e;
  }

  remove(id) {
    const el = this.get(id); if (!el) return;
    // cues that only target it lose their target and go with it
    const cues = this.cues().map((c) => (Array.isArray(c.targets) ? { ...c, targets: c.targets.filter((t) => t !== id) } : c)).filter((c) => c.targets === "all" || c.targets.length);
    this._write({ elements: this.elements().filter((e) => e.id !== id), cues }, { label: `Delete ${el.name}` });
    if (this.selectedId === id) this.select(null); else this._emit();
  }

  /** A copy beside it (a line: a pitch-and-a-half higher; a grid: next to it), on the same building. */
  duplicate(id) {
    const el = this.get(id); if (!el) return null;
    const c = facadeCenter(el);
    const shift = el.shape === "grid" ? { x: el.s[0] * (el.widthM + 0.5), y: el.s[1] * (el.widthM + 0.5), z: el.s[2] * (el.widthM + 0.5) } : { x: 0, y: Math.max(0.3, Math.abs(c.n[1]) > 0.9 ? 0 : 0.5), z: Math.abs(c.n[1]) > 0.9 ? 0.5 : 0 };
    let copy = normalizeElement({ ...moveFacade(el, shift), id: newFacadeId(this.raw()), name: `${el.name} copy`, patch: { ...el.patch, universe: 0 } });
    delete copy.attachedTo;
    const model = this.attachments?.modelOf(el);
    const att = model ? this.attachments.forElement(copy, model.id) : null;
    if (att) copy.attachedTo = att;
    this._write({ elements: [...this.elements(), copy] }, { label: `Duplicate ${el.name}` });
    this.select(copy.id);
    return copy;
  }

  // ── on a site model ──────────────────────────────────────────────────────
  /** The site model an element sits on: { id, name }, or null when it is free. */
  attachedTo(id) { const el = this.get(id); return (el && this.attachments?.modelOf(el)) || null; }
  /** Take an element off its model: it stays where it is and no longer goes with the model. */
  detach(id) { return this.update(id, { attachedTo: null }); }
  /** Put a free element on the site model behind it: { ok: true, name } or { ok: false, error }. */
  attachNearest(id) {
    const el = this.get(id), ed = this.editor, att = this.attachments;
    if (!el || !att) return { ok: false, error: "This element cannot be put on a model here." };
    const c = facadeCenter(el);
    const hit = ed?.nearestModel?.({ x: c.x, y: c.y, z: c.z }, { prefer: [{ x: -c.n[0], y: -c.n[1], z: -c.n[2] }] }) || null;
    const attachedTo = hit && att.forElement(el, hit.nodeId);
    if (!attachedTo) return { ok: false, error: "No model within 6 m behind this element." };
    this.update(id, { attachedTo });
    return { ok: true, name: this.attachedTo(id)?.name || "" };
  }

  // ── cues ─────────────────────────────────────────────────────────────────
  /** Show time now (the timeline's playhead or the preview's position), for a new cue. */
  now() { try { return Math.max(0, Number(this.clock?.()) || 0); } catch { return 0; } }

  selectCue(id) { this.selectedCueId = id && this.getCue(id) ? id : null; this._emit(); }

  /** A new cue at the show time now: on the selected element, else on everything. */
  addCue({ targets = null, startS = this.now(), content = null } = {}) {
    const all = this.cues(), sel = this.get(this.selectedId);
    const cue = normalizeCue({
      ...CUE_DEFAULTS, id: newFacadeId(this.raw(), "cue"), name: `Cue ${all.length + 1}`, startS: round(startS, 100),
      targets: targets || (sel ? [sel.id] : "all"), content: { ...FX_DEFAULTS, effect: "chase", color: "#ffffff", color2: "#000000", speed: 4, widthM: 3, ...(content || {}) },
    });
    this._write({ cues: [...all, cue] }, { label: "Add facade cue" });
    this.selectedCueId = cue.id; this._emit();
    return cue;
  }
  updateCue(id, changes) {
    const all = this.cues(), i = all.findIndex((c) => c.id === id); if (i < 0) return null;
    const old = all[i], { content, ...rest } = changes || {};
    const cue = normalizeCue({ ...old, ...rest, content: content ? { ...old.content, ...content } : old.content });
    all[i] = cue;
    this._write({ cues: all }, { label: `Edit ${old.name}`, kind: `cue:${id}:${Object.keys(changes || {}).join()}:${Object.keys(content || {}).join()}` });
    this._emit();
    return cue;
  }
  removeCue(id) {
    this._write({ cues: this.cues().filter((c) => c.id !== id) }, { label: "Delete facade cue" });
    if (this.selectedCueId === id) this.selectedCueId = null;
    this._emit();
  }
  duplicateCue(id) {
    const c = this.getCue(id); if (!c) return null;
    const copy = normalizeCue({ ...c, id: newFacadeId(this.raw(), "cue"), name: `${c.name} copy`, startS: round(c.startS + (c.durationS || 10), 100) });
    this._write({ cues: [...this.cues(), copy] }, { label: "Duplicate facade cue" });
    this.selectedCueId = copy.id; this._emit();
    return copy;
  }

  // ── patch and output ─────────────────────────────────────────────────────
  setOutput(changes) {
    this._write({ output: normalizeOutput({ ...this.output(), ...changes }) }, { label: "Edit facade output", kind: `out:${Object.keys(changes || {}).join()}` });
    this._emit();
  }
  /** Patch every element one after the other from a universe (ledFacade.autoPatch). */
  autoPatch({ fromUniverse = 1, pack = false } = {}) {
    this._write({ elements: autoPatch(this.raw(), { fromUniverse, pack }) }, { label: "Patch the facade" });
    this._emit();
  }
  /** The installer's table: { rows, problems, universes, channels }. */
  table() { return patchTable(this.raw()); }
  csv() { return patchCsv(this.table().rows); }

  // ── media ────────────────────────────────────────────────────────────────
  /** Import a photo or video into the project's media library. */
  async importMedia(file) {
    this.error = null;
    try {
      const info = await this.media.importMedia(file);
      const list = this.mediaList().filter((m) => m.id !== info.id);
      this.store.getState().updateEngineering({ mediaLibrary: [...list, info] });
      this.media.rememberProjectMedia?.([info]);
      this._emit();
      return info;
    } catch (e) { this.error = e?.message || String(e); this._emit(); return null; }
  }

  /**
   * While the panel is open (`active`), a click on a pixel or a strip in the viewport selects its element.
   * The tool listens itself (the editor has just aimed its ray at the pointer); returns the "stop" function.
   */
  watchClicks(canvas) {
    if (!canvas?.addEventListener) return () => {};
    let down = null;
    const onDown = (e) => { down = e.button === 0 ? { x: e.clientX, y: e.clientY } : null; };
    const onUp = (e) => {
      const d = down; down = null;
      if (!d || !this.active || this.drawing || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return;
      const hit = this.layer?.pickHit?.(this.editor?.raycaster) || null;
      if (hit && hit.id !== this.selectedId) this.select(hit.id);
    };
    canvas.addEventListener("pointerdown", onDown); canvas.addEventListener("pointerup", onUp);
    return () => { canvas.removeEventListener("pointerdown", onDown); canvas.removeEventListener("pointerup", onUp); };
  }

  /** "Play": the effects run in the editor without a show (a free clock); off: they follow the show again. */
  play(on = !this.playing) { this.playing = !!this.media.setMediaPreview?.(!!on); this._emit(); return this.playing; }

  // ── numbers ──────────────────────────────────────────────────────────────
  /** Pixels, length, channels and universes of an element. */
  numbers(el) {
    const pixels = pixelCount(el), ch = channelsOf(el), runs = patchRuns(el, pixels);
    return { pixels, channels: pixels * ch, lengthM: el.shape === "line" ? round(lineLength(el), 100) : null, universes: runs.length || Math.ceil(pixels / Math.floor(512 / ch)), patched: runs.length > 0,
      lastUniverse: runs.at(-1)?.universe ?? null };
  }
  totals() {
    let elements = 0, pixels = 0, channels = 0;
    for (const el of this.elements()) { const n = this.numbers(el); elements++; pixels += n.pixels; channels += n.channels; }
    return { elements, pixels, channels, universes: this.table().universes.length };
  }

  dispose() {
    this._end(); this.layer?.setSelected?.(null);
    if (this.playing) this.media.setMediaPreview?.(false);
    this._listeners.clear(); this.editor = null; this.layer = null; this.marks = null; this.attachments = null;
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

export { FACADE_LIMITS, FACADE_TYPE, CUE_TYPE };
