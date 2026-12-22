// The water flow tool of the 3D view: the designer clicks where the water runs and it is there.
//   Stream: click the start, then along the way; double-click (or Enter) ends it.
//   Spring: click one spot; the water spreads out from it.
// The flows live in the project (engineering.water_features, engineering/waterFlow.js); this
// class turns clicks into flows and edits them. No React and no three.js here.
import { createFlow, flowInWorld, flowsOf, isFlow, normalizeFlow, reverseFlow, FLOW_DEFAULTS } from "../../../engineering/waterFlow";
import { engineeringToWorld, poolCenter, worldToEngineering } from "../../../engineering/geometryContract";

const centerOf = (s) => poolCenter(s.geometry, s.params, s.poolType);
const SETTING_KEYS = ["width", "radius", "speed", "amount"];
/** Two clicks closer than this are one point (m). */
const SAME_POINT = 0.03;

/** The project's water flows in the world frame of the 3D views. */
export function worldFlows(state) {
  const c = centerOf(state);
  return flowsOf(state.waterFeatures).map((f) => flowInWorld(f, (p) => engineeringToWorld({ x: p.x, y: p.y }, c)));
}

export class WaterFlowTool {
  /**
   * @param store  the engineering store (zustand: getState().waterFeatures / updateEngineering)
   * @param editor SceneEditor (beginSurfacePick / endSurfacePick), may be attached later
   * @param layer  WaterFlowLayer of the editing view (draft and selection marks), may be attached later
   */
  constructor({ store, editor = null, layer = null }) {
    this.store = store; this.editor = editor; this.layer = layer;
    this.drawing = null;               // { shape, points: [{x, y, z}] } in the world frame
    this.hover = null;
    this.selectedId = null;
    this.settings = { ...FLOW_DEFAULTS };   // what the next flow starts with: the last values used
    this._listeners = new Set();
  }

  attach(editor, layer) { this.editor = editor || null; this.layer = layer || null; this.layer?.setSelected(this.selectedId); }

  subscribe(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }
  _emit() { for (const fn of this._listeners) { try { fn(this); } catch { /* a listener never breaks the tool */ } } }

  /** The project's flows (plan frame), normalised. */
  flows() { return flowsOf(this.store.getState().waterFeatures); }

  _write(features) { this.store.getState().updateEngineering({ waterFeatures: features }); }

  // ── drawing ──────────────────────────────────────────────────────────────
  /** Start drawing: shape "path" (a stream) or "spread" (a spring). */
  start(shape) {
    this.cancel();
    this.drawing = { shape: shape === "spread" ? "spread" : "path", points: [] };
    this.hover = null;
    this.select(null);
    this.editor?.beginSurfacePick({
      onPoint: (p, o) => this.point(p, o),
      onMove: (p) => { this.hover = p; this._draft(); },
      onKey: (key) => this.key(key),
      hoverLevel: () => this.drawing?.points.at(-1)?.y ?? 0,
    });
    this._draft(); this._emit();
  }

  /** A click on the scene: {x, y, z} in the world frame (y = height of the surface there). */
  point(p, { double = false } = {}) {
    const d = this.drawing; if (!d || !p) return;
    if (d.shape === "spread") { d.points = [p]; this.finish(); return; }
    const last = d.points.at(-1), same = last && Math.hypot(p.x - last.x, p.z - last.z) < SAME_POINT;
    if (!same && !(double && d.points.length >= 2)) d.points.push({ x: p.x, y: p.y, z: p.z });
    if (double && d.points.length >= 2) { this.finish(); return; }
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

  canFinish() { const d = this.drawing; return !!d && d.points.length >= (d.shape === "spread" ? 1 : 2); }

  undoPoint() { if (this.drawing?.points.length) { this.drawing.points.pop(); this._draft(); this._emit(); } }

  /** Turn the clicked points into a flow of the project. Returns the flow, or null. */
  finish() {
    const d = this.drawing; if (!d || !this.canFinish()) return null;
    const state = this.store.getState(), c = centerOf(state), features = state.waterFeatures || [];
    const points = d.points.map((p) => { const q = worldToEngineering({ x: p.x, y: 0, z: p.z }, c); return { x: round(q.x), y: round(q.y), level: round(p.y) }; });
    const flow = createFlow(d.shape, points, features, this.settings);
    this._end();
    if (!flow) { this._emit(); return null; }
    this._write([...features, flow]);
    this.select(flow.id);
    return flow;
  }

  cancel() { if (this.drawing) { this._end(); this._emit(); } }

  _end() { this.drawing = null; this.hover = null; this.editor?.endSurfacePick(); this.layer?.setDraft(null); }

  _draft() {
    const d = this.drawing;
    this.layer?.setDraft(d ? { shape: d.shape, points: d.points, hover: this.hover, width: this.settings.width, radius: this.settings.radius } : null);
  }

  // ── the flows that are there ─────────────────────────────────────────────
  select(id) { this.selectedId = id || null; this.layer?.setSelected(this.selectedId); this._emit(); }

  /** Change a flow: {name, width, radius, speed, amount}. The values carry over to the next new flow. */
  update(id, patch) {
    const features = this.store.getState().waterFeatures || [];
    let changed = false;
    const next = features.map((f) => {
      if (!isFlow(f) || f.id !== id) return f;
      const n = normalizeFlow({ ...f, ...patch }); if (!n) return f;
      changed = true; for (const k of SETTING_KEYS) if (k in patch) this.settings[k] = n[k];
      return n;
    });
    if (changed) this._write(next);
    this._emit();
  }

  reverse(id) {
    const features = this.store.getState().waterFeatures || [];
    this._write(features.map((f) => (isFlow(f) && f.id === id ? reverseFlow(normalizeFlow(f) || f) : f)));
    this._emit();
  }

  remove(id) {
    const features = this.store.getState().waterFeatures || [];
    this._write(features.filter((f) => !(isFlow(f) && f.id === id)));
    if (this.selectedId === id) this.select(null); else this._emit();
  }

  dispose() { this._end(); this.layer?.setSelected(null); this._listeners.clear(); this.editor = null; this.layer = null; }
}

const round = (v) => Math.round(v * 1000) / 1000;
