/**
 * facadeAttachments.js — keeps LED facade elements on the building they were put on.
 *
 * The twin of attachments.js (lights and LED screens) for `engineering.led_facades`; the rule and the saved
 * data are in engineering/ledFacade.js (followFacade, attachFacade). After every change of the scene graph each
 * attached element is compared with its model:
 *   • the model moved, turned or was scaled → the element goes with it, shown at once (onLive) and saved a
 *     moment later in the same undo step as the model's move (afterPublish; the shared history coalesces them);
 *   • the element itself was moved → its place on the model is taken again;
 *   • the model was deleted → its elements go with it (same undo step: undo brings both back).
 * Corrections that are no gesture (a project opened, an undo) are written without an undo step.
 * Copying a building does not copy its facade elements (duplicate them in the Facade panel).
 */
import { NODE_TYPES } from "./sceneGraph";
import { attachmentOf } from "../../../engineering/attachment";
import { FACADE_TYPE, normalizeElement, followFacade, attachFacade } from "../../../engineering/ledFacade";

const QUIET = new Set(["external-sync", "restore", "history", "start", "store"]);
const IGNORED = new Set(["selection", "layers"]);
const isElement = (m) => m?.type === FACADE_TYPE;

export class FacadeAttachments {
  /**
   * @param graph   SceneGraph of the editor
   * @param store   the engineering store (getState().ledFacades / updateEngineering, subscribe)
   * @param history () → the editor's history (SharedSceneHistory.recordPublish), or null
   * @param onLive  (led_facades list) → shows elements that follow a model before they are saved
   * @param saveMs  how long after the last step of a gesture the elements are saved
   */
  constructor({ graph, store, history = null, onLive = null, saveMs = 80 }) {
    this.graph = graph; this.store = store; this.history = history; this.onLive = onLive; this.saveMs = saveMs;
    this._next = null; this._expect = null; this._timer = null; this._busy = false; this._queued = false; this._disposed = false;
    this._gesture = null;            // the editor's gesture the facades were last recorded in
    this._seen = new Set();          // models an element has been seen on: only those take their elements along when deleted
    this._offGraph = graph.subscribe((reason) => { if (!this._busy && !IGNORED.has(reason)) this.sync(reason); });
    this._offStore = store.subscribe?.((next, prev) => {
      if (next.ledFacades === prev.ledFacades || next.ledFacades === this._expect) return;
      this._drop();                  // someone else changed the facades (the panel, a project opened): start from theirs
      this._queue();
    }) || null;
  }

  dispose() { this._disposed = true; this._offGraph?.(); this._offStore?.(); this.flush(); }

  /** World matrix (16 numbers) of a site model, or null when `nodeId` is not one in the scene. */
  modelMatrix(nodeId) {
    const node = this.graph.get(String(nodeId));
    return node?.type === NODE_TYPES.MODEL ? this.graph.worldMatrix(node.id) : null;
  }
  /** The site model an element sits on: { id, name }, or null when it is free. */
  modelOf(el) {
    const att = attachmentOf(el), node = att && this.graph.get(String(att.nodeId));
    return node?.type === NODE_TYPES.MODEL ? { id: node.id, name: node.name || "Model" } : null;
  }
  /** attachedTo for an element (its world pose) on the model `nodeId`; null when that is not a site model. */
  forElement(el, nodeId) { const M = this.modelMatrix(nodeId); return M ? attachFacade(el, String(nodeId), M) : null; }

  _list() { const l = this.store.getState?.().ledFacades; return Array.isArray(l) ? l : []; }
  _drop() { this._next = null; if (this._timer) { clearTimeout(this._timer); this._timer = null; } }
  _queue() {
    if (this._queued || this._disposed) return;
    this._queued = true;
    Promise.resolve().then(() => { this._queued = false; if (!this._disposed) this.sync("store"); });
  }

  /** Bring every attached element in line with its model. `reason`: the graph's change. */
  sync(reason = "start") {
    if (this._disposed || this._busy) return false;
    const quiet = QUIET.has(reason), base = this._next || this._list();
    let changed = false;
    const next = [];
    for (const raw of base) {
      const att = isElement(raw) ? attachmentOf(raw) : null;
      if (!att) { next.push(raw); continue; }
      const M = this.modelMatrix(att.nodeId);
      if (!M) {
        // its building was deleted by the designer just now: it goes too. Otherwise (a model not loaded yet) it stays.
        if (reason === "remove" && this._seen.has(String(att.nodeId))) { changed = true; continue; }
        next.push(raw); continue;
      }
      this._seen.add(String(att.nodeId));
      const el = normalizeElement(raw), res = el && followFacade(el, M);
      if (res) { changed = true; next.push(res); } else next.push(raw);
    }
    if (!changed) return false;
    if (quiet) { this._write(next, false); return true; }
    this._next = next;
    try { this.onLive?.(next); } catch { /* the view is told again when it is saved */ }
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.flush(), this.saveMs);
    return true;
  }

  /** Save what a gesture changed now (also called when the timer fires). */
  flush() {
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    if (!this._next) return;
    const next = this._next; this._next = null;
    this._write(next, true);
  }

  /**
   * Called by the host right after it recorded a publish of the scene graph (the model's move). The elements
   * that followed are recorded now, in the same undo step. The shared history works a gesture's step out
   * again from every record it gets, so while this gesture's step holds the facades each publish is followed
   * by a record that names them too.
   */
  afterPublish() {
    if (this._disposed) return;
    if (this._next) { this.flush(); return; }
    const h = this.history?.();
    if (h && this._gesture != null && h.gestureKey === this._gesture) { const now = this._list(); this._record(h, now, now); }
  }

  /** One record in the editor's history: the facades with the keys a publish of the graph carries, unchanged. */
  _record(h, before, next) {
    const st = this.store.getState?.() || {};
    const same = { fixtures: st.fixtures || [], siteModels: st.siteModels || [], ...(Array.isArray(st.mediaSurfaces) ? { mediaSurfaces: st.mediaSurfaces } : {}) };
    try { h.recordPublish({ ...same, ledFacades: before }, { ...same, ledFacades: next }); this._gesture = h.gestureKey ?? null; }
    catch { /* saved even if it cannot be undone */ }
  }

  _write(next, record) {
    const before = this._list();
    this._busy = true;
    try {
      const h = record ? this.history?.() : null;
      if (h?.recordPublish) this._record(h, before, next);
      this._expect = next;
      this.store.getState().updateEngineering({ ledFacades: next });
    } finally { this._busy = false; }
  }
}
