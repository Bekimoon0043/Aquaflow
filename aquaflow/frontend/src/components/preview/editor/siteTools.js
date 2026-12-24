// The pool and ground tools of the 3D view: the designer draws a pool or a piece of ground on the
// site by clicking, and edits it by numbers.
//   Rectangle  click one corner, then the opposite one.
//   Circle     click the centre, then the rim (pools only).
//   Outline    click the corners in turn; double-click, Enter or a click on the first corner closes it.
//   Esc cancels; Backspace takes the last corner back.
// Clicks snap to the 1 m grid; with Shift held, to 10 cm. The snap is made in the plan frame, so the
// numbers that are saved are the round ones.
// Pools are written as the 2D designer writes them (engineering/sitePools.js: geometry / basins),
// ground as site surfaces (engineering/siteSurfaces.js). Every change is one step of the shared undo
// history. No React and no three.js here.
import { sharedDraftingHistory } from "../../../engineering/drafting/commands";
import { engineeringToWorld, poolCenter, usesSiteOrigin, worldToEngineering } from "../../../engineering/geometryContract";
import { basinOuterPoints } from "../../../engineering/basins";
import { addPoolPatch, cleanOutline, editPoolPatch, listPools, poolsOf, rectPoints, removePoolPatch, MIN_POOL_M } from "../../../engineering/sitePools";
import { LAND_SURFACE_TYPES, normalizeSiteSurface, surfaceMetrics } from "../../../engineering/siteSurfaces";

/** Grid the clicks snap to (m): the floor grid's cells, and with Shift the editor's 10 cm. */
export const GRID_M = 1, FINE_GRID_M = 0.1;
/** Edits of one thing by the same field within this time (ms) are one undo step (typing a number). */
const COALESCE_MS = 900;
/** The kinds of ground the tool offers (the audience area of the laser tools is drawn in the 2D designer). */
export const GROUND_KINDS = LAND_SURFACE_TYPES.filter((k) => ["grass", "paving", "soil", "rock", "sand"].includes(k.key));
export const GROUND_LIMITS = { elevation: [-0.01, 2], size: [0.3, 2000], position: [-5000, 5000] };
export const GROUND_DEFAULTS = { type: "paving", elevation: 0.02 };

const centerOf = (s) => poolCenter(s.geometry, s.params, s.poolType);
const r3 = (v) => Math.round(v * 1000) / 1000;
const snap = (v, step) => r3(Math.round(v / step) * step);
const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/** A plan point snapped to the grid (1 m, or 10 cm when `fine`). */
export const snapPlan = (p, fine = false) => ({ x: snap(p.x, fine ? FINE_GRID_M : GRID_M), y: snap(p.y, fine ? FINE_GRID_M : GRID_M) });

/** What both tools share: turning clicks on the scene into the points of a shape. */
class SiteDrawTool {
  /**
   * @param store   the engineering store (zustand: getState() / updateEngineering)
   * @param editor  SceneEditor (beginSurfacePick / endSurfacePick), may be attached later
   * @param layer   SiteDraftLayer of the editing view, may be attached later
   * @param history the undo history the edits go into (the 2D / 3D shared one); null for none
   * @param keys    where Shift is watched while drawing (window); null in tests
   */
  constructor({ store, editor = null, layer = null, history = sharedDraftingHistory, keys = (typeof window !== "undefined" ? window : null), color = 0x58c7ff } = {}) {
    this.store = store; this.editor = editor; this.layer = layer; this.history = history; this.color = color;
    this.drawing = null;          // { shape, points: [{x, y}] } in the plan frame
    this.hover = null;            // plan point under the pointer, snapped
    this.selectedId = null;
    this.fine = false;            // Shift held: 10 cm grid
    this.message = "";            // why the last shape was not made, for the panel
    this._gesture = { key: null, at: 0, seq: 0 };
    this._listeners = new Set();
    this._keys = keys;
    this._onShift = (e) => { const on = !!e.shiftKey; if (on !== this.fine) { this.fine = on; if (this._raw) { this.hover = this._snap(this._raw); this._draft(); } this._emit(); } };
  }

  attach(editor, layer) { this.editor = editor || null; this.layer = layer || null; this._mark(); }
  subscribe(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }
  _emit() { for (const fn of this._listeners) { try { fn(this); } catch { /* a listener never breaks the tool */ } } }

  _state() { return this.store.getState(); }
  /** True when the project's coordinates are the site's: a pool stays where it is drawn. */
  siteOrigin() { return usesSiteOrigin(this._state().params); }
  _toPlan(w) { const q = worldToEngineering({ x: w.x, y: 0, z: w.z }, centerOf(this._state())); return { x: q.x, y: q.y }; }
  _toWorld(p) { return engineeringToWorld({ x: p.x, y: p.y }, centerOf(this._state())); }
  _snap(world, fine = this.fine) { return snapPlan(this._toPlan(world), fine); }

  /** Start drawing: "rect", "circle" or "outline". */
  start(shape) {
    this.cancel();
    this.drawing = { shape: this.shapes.includes(shape) ? shape : this.shapes[0], points: [] };
    this.hover = null; this._raw = null; this.message = "";
    this.select(null);
    this._keys?.addEventListener?.("keydown", this._onShift); this._keys?.addEventListener?.("keyup", this._onShift);
    this.editor?.beginSurfacePick({
      // A click is cast onto the models too (sceneEditor.surfacePoint); a pool or a piece of ground is drawn on the
      // ground under the pointer, where the outline that follows the pointer is shown.
      onPoint: (p, o) => this.point(p?.onSurface ? this.editor?.groundPoint?.(0) || p : p, o),
      onMove: (p) => { this._raw = p; this.hover = this._snap(p); this._draft(); this._emit(); },
      onKey: (key) => this.key(key),
      hoverLevel: () => 0,
    });
    this._draft(); this._emit();
  }

  /** A click on the scene: world {x, z}. shift: snap to 10 cm for this click. */
  point(p, { double = false, shift = this.fine } = {}) {
    const d = this.drawing; if (!d || !p) return;
    const q = this._snap(p, !!shift), last = d.points.at(-1), same = last && Math.hypot(q.x - last.x, q.y - last.y) < 1e-6;
    if (d.shape === "outline") {
      const first = d.points[0], closes = d.points.length >= 3 && first && Math.hypot(q.x - first.x, q.y - first.y) < 1e-6;
      if (closes || (double && d.points.length >= 3)) { this.finish(); return; }
      if (!same) d.points.push(q);
      this._draft(); this._emit(); return;
    }
    if (!same) d.points.push(q);
    if (d.points.length >= 2) { this.finish(); return; }
    this._draft(); this._emit();
  }

  /** Keys while drawing. Returns true when the key was used. */
  key(key) {
    if (!this.drawing) return false;
    if (key === "Enter") { if (this.canFinish()) this.finish(); return true; }
    if (key === "Escape") { this.cancel(); return true; }
    if (key === "Backspace" || key === "Delete") { this.undoPoint(); return true; }
    return false;
  }

  canFinish() { const d = this.drawing; return !!d && d.points.length >= (d.shape === "outline" ? 3 : 2); }
  undoPoint() { if (this.drawing?.points.length) { this.drawing.points.pop(); this._draft(); this._emit(); } }
  cancel() { if (this.drawing) { this._end(); this._emit(); } }

  _end() {
    this.drawing = null; this.hover = null; this._raw = null;
    this._keys?.removeEventListener?.("keydown", this._onShift); this._keys?.removeEventListener?.("keyup", this._onShift);
    this.editor?.endSurfacePick(); this.layer?.setDraft(null);
  }

  /** The shape drawn so far with the pointer as its next point: { kind, a, b } | { kind, center, radius } | { kind, points }. */
  shape(withHover = true) {
    const d = this.drawing; if (!d) return null;
    const pts = d.points, end = withHover ? this.hover : null;
    if (d.shape === "rect") { const b = pts[1] || end; return pts[0] && b ? { kind: "rect", a: pts[0], b } : null; }
    if (d.shape === "circle") {
      const e = pts[1] || end; if (!pts[0] || !e) return null;
      // The radius is a round number too: the distance to the rim, on the grid in use.
      const step = this.fine ? FINE_GRID_M : GRID_M, dist = Math.hypot(e.x - pts[0].x, e.y - pts[0].y);
      return { kind: "circle", center: pts[0], radius: Math.max(step / 2, snap(dist, step / 2)) };
    }
    return { kind: "outline", points: end ? [...pts, end] : [...pts] };
  }

  /** Size of what is being drawn, for the panel: "12 × 8 m", "radius 5 m", "4 corners". */
  readout() {
    const s = this.shape(); if (!s) return "";
    if (s.kind === "rect") return `${r3(Math.abs(s.b.x - s.a.x))} × ${r3(Math.abs(s.b.y - s.a.y))} m`;
    if (s.kind === "circle") return `radius ${r3(s.radius)} m`;
    return `${this.drawing.points.length} corner${this.drawing.points.length === 1 ? "" : "s"}`;
  }

  _draft() {
    const d = this.drawing; if (!this.layer) return;
    if (!d) { this.layer.setDraft(null); return; }
    const s = this.shape();
    this.layer.setDraft({
      shape: d.shape, color: this.color, points: d.points.map((p) => this._toWorld(p)), hover: this.hover ? this._toWorld(this.hover) : null,
      ...(s?.kind === "circle" ? { radius: s.radius } : {}),
    });
  }

  /**
   * Write a patch of the engineering state as one undo step, or as part of the last one when the same
   * kind of edit (`kind`, e.g. the radius field of one pool) follows within COALESCE_MS.
   */
  _write(patch, { label, kind = null } = {}) {
    // The store keeps the pool's two forms (geometry and basins) in step, so what is recorded is the
    // state before and after the write, over every field the write can reach: an undo restores all of it.
    const s = this._state(), keys = [...new Set([...Object.keys(patch), ...(this.undoKeys || [])])], now = Date.now(), g = this._gesture;
    if (!(kind && g.key === kind && now - g.at <= COALESCE_MS)) g.seq++;
    g.key = kind; g.at = now;
    const take = (state) => Object.fromEntries(keys.map((k) => [k, state[k]]));
    const before = take(s);
    s.updateEngineering(patch);
    try { this.history?.record({ label, source: "3d", before, after: take(this._state()), keys, coalesceKey: `${this.name}:${g.seq}` }); }
    catch { /* the edit is made even if it cannot be undone */ }
  }

  select(id) { this.selectedId = id || null; this._mark(); this._emit(); }
  /** Draw the outline of the selected thing again (after an edit, an undo, a project load). */
  refresh() { this._mark(); this._emit(); }
  /** Put the tool away: nothing stays drawn in the view. */
  close() { this.cancel(); this.selectedId = null; this.layer?.setSelected(null); this._emit(); }
  dispose() { this._end(); this.layer?.setSelected(null); this._listeners.clear(); this.editor = null; this.layer = null; }
}

// ── pools ───────────────────────────────────────────────────────────────────
export class PoolTool extends SiteDrawTool {
  constructor(opts = {}) { super({ color: 0x58c7ff, ...opts }); this.name = "pool"; this.shapes = ["rect", "circle", "outline"]; this.moved = null;
    this.undoKeys = ["geometry", "poolType", "params", "basins"];
  }

  /** The project's pools as rows of numbers (sitePools.poolRow). */
  pools() { return listPools(this._state()); }

  /** Make the drawn shape a pool of the project. Returns its id, or null. */
  finish() {
    if (!this.canFinish()) return null;
    const made = addPoolPatch(this._state(), this.shape(false));
    this._end();
    if (!made) { this.message = `Too small for a pool: draw it at least ${MIN_POOL_M} m wide.`; this._emit(); return null; }
    this.message = ""; this.moved = null;
    this._write(made.patch, { label: "Draw a pool" });
    this.select(made.id);
    return made.id;
  }

  /** Change a pool by numbers (sitePools.editPoolPatch). Moving it takes the fixtures standing in it along. */
  update(id, edit) {
    const made = editPoolPatch(this._state(), id, edit);
    if (!made) return;
    const moving = "x" in edit || "y" in edit;
    this._write(made.patch, { label: moving ? "Move a pool" : "Edit a pool", kind: `${id}:${Object.keys(edit).sort().join()}` });
    if (moving) this.moved = { id, fixtures: made.movedFixtures };
    this.refresh();
  }

  remove(id) {
    const made = removePoolPatch(this._state(), id);
    if (!made) return;
    this._write(made.patch, { label: "Delete a pool" });
    if (this.selectedId === id) this.select(null); else this.refresh();
  }

  _mark() {
    if (!this.layer) return;
    const b = this.selectedId ? poolsOf(this._state()).find((p) => p.id === this.selectedId) : null;
    this.layer.setSelected(b ? [basinOuterPoints(b), ...(b.holes || [])].map((ring) => ring.map((p) => this._toWorld(p))) : null);
  }
}

// ── ground ──────────────────────────────────────────────────────────────────
const boxOf = (points) => {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  return { width: maxX - minX, length: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
};

/** One site surface as the panel shows it. */
export function groundRow(surface, index = 0) {
  const s = normalizeSiteSurface(surface, index), b = boxOf(s.points);
  return { id: s.id, index, name: s.label, type: s.type, elevation: s.elevation, visible: s.visible,
    x: r3(b.cx), y: r3(b.cy), width: r3(b.width), length: r3(b.length), area: r3(surfaceMetrics(s.points).area), corners: s.points.length };
}

export class GroundTool extends SiteDrawTool {
  constructor(opts = {}) {
    super({ color: 0x9ad17a, ...opts }); this.name = "ground"; this.shapes = ["rect", "outline"];
    this.settings = { ...GROUND_DEFAULTS };   // kind and height of the next surface: the last ones used
  }

  _list() { const l = this._state().siteSurfaces; return Array.isArray(l) ? l : []; }
  /** The project's site surfaces as rows of numbers. */
  surfaces() { return this._list().filter((s) => (s?.points || []).length >= 3).map(groundRow); }
  setSettings(patch) { Object.assign(this.settings, patch); this._emit(); }

  /** Make the drawn shape a site surface. Returns its id, or null. */
  finish() {
    if (!this.canFinish()) return null;
    const s = this.shape(false), points = s.kind === "rect" ? rectPoints(s.a, s.b) : cleanOutline(s.points);
    this._end();
    const b = points.length >= 3 ? boxOf(points) : null;
    if (!b || !(b.width >= GROUND_LIMITS.size[0]) || !(b.length >= GROUND_LIMITS.size[0])) {
      this.message = `Too small: draw it at least ${GROUND_LIMITS.size[0]} m wide.`; this._emit(); return null;
    }
    this.message = "";
    const list = this._list(), ids = new Set(list.map((x) => x?.id));
    let n = list.length + 1; while (ids.has(`surface-${n}`)) n += 1;
    const kind = GROUND_KINDS.find((k) => k.key === this.settings.type) || GROUND_KINDS[1];
    const count = list.filter((x) => x?.type === kind.key).length + 1;
    const surface = { id: `surface-${n}`, label: `${kind.label} ${count}`, type: kind.key, color: kind.color,
      elevation: r3(clamp(Number(this.settings.elevation) || 0, GROUND_LIMITS.elevation)), visible: true, points };
    this._write({ siteSurfaces: [...list, surface] }, { label: `Draw ${kind.label.toLowerCase()}` });
    this.select(surface.id);
    return surface.id;
  }

  /**
   * Change a surface: { name, type, elevation, visible, x, y (its centre), width, length }.
   * A new kind takes that kind's colour; kind and height carry over to the next surface drawn.
   */
  update(id, edit) {
    const list = this._list();
    let changed = false;
    const next = list.map((raw, i) => {
      if (raw?.id !== id) return raw;
      const s = { ...raw }, b = boxOf(normalizeSiteSurface(raw, i).points);
      if (edit.name !== undefined) s.label = String(edit.name);
      if (edit.type !== undefined && LAND_SURFACE_TYPES.some((k) => k.key === edit.type) && edit.type !== raw.type) {
        s.type = edit.type; s.color = LAND_SURFACE_TYPES.find((k) => k.key === edit.type).color;
        if (GROUND_KINDS.some((k) => k.key === edit.type)) this.settings.type = edit.type;
      }
      if (num(edit.elevation) != null) { s.elevation = r3(clamp(num(edit.elevation), GROUND_LIMITS.elevation)); this.settings.elevation = s.elevation; }
      if (edit.visible !== undefined) s.visible = edit.visible !== false;
      const w = num(edit.width) != null ? clamp(num(edit.width), GROUND_LIMITS.size) : b.width, l = num(edit.length) != null ? clamp(num(edit.length), GROUND_LIMITS.size) : b.length;
      const cx = num(edit.x) != null ? clamp(num(edit.x), GROUND_LIMITS.position) : b.cx, cy = num(edit.y) != null ? clamp(num(edit.y), GROUND_LIMITS.position) : b.cy;
      if (w !== b.width || l !== b.length || cx !== b.cx || cy !== b.cy) {
        const sx = b.width > 1e-9 ? w / b.width : 1, sy = b.length > 1e-9 ? l / b.length : 1;
        s.points = (raw.points || []).map((p) => ({ x: r3(cx + (Number(p.x) - b.cx) * sx), y: r3(cy + (Number(p.y ?? p.z) - b.cy) * sy) }));
      }
      if (JSON.stringify(s) !== JSON.stringify(raw)) changed = true;
      return s;
    });
    if (changed) this._write({ siteSurfaces: next }, { label: "Edit ground", kind: `${id}:${Object.keys(edit).sort().join()}` });
    this.refresh();
  }

  remove(id) {
    const list = this._list();
    if (!list.some((s) => s?.id === id)) return;
    this._write({ siteSurfaces: list.filter((s) => s?.id !== id) }, { label: "Delete ground" });
    if (this.selectedId === id) this.select(null); else this.refresh();
  }

  _mark() {
    if (!this.layer) return;
    const s = this.selectedId ? this._list().find((x) => x?.id === this.selectedId) : null;
    this.layer.setSelected(s ? [normalizeSiteSurface(s).points.map((p) => this._toWorld(p))] : null, 0xc8f08a);
  }
}
