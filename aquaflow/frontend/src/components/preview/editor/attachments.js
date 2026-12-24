/**
 * attachments.js — keeps lights and LED screens on the site model they were put on.
 *
 * The maths and the saved data are in engineering/attachment.js (pure). This class is the glue to the
 * scene graph (lights are graph nodes; site models too) and to the engineering store (screens live in
 * media_surfaces). It never asks who moved what: after every change of the graph it compares each
 * attached light and screen with its model (followLight / followScreen) and
 *   • moves it with a model that moved, turned or was scaled (gizmo, number fields, a group, undo, a
 *     project opened again);
 *   • takes its place on the model again when it was moved itself.
 * Deleting or copying a model takes its lights and screens along (removeWith, duplicateWith; called
 * by SceneEditor).
 *
 * Lights change in the graph at once, so they are drawn while the model is dragged and reach the
 * store with the editor's next publish. Screens changed by a gesture are shown at once (onLiveScreens)
 * and handed to that same publish (takeScreens), so models, lights and screens are saved and undone
 * together. Corrections that are no gesture of the user (a project opened, an undo, the pool's centre
 * moved) are written without an undo step (takeSilent for the lights; the screens straight to the store).
 */
import { NODE_TYPES, invertAffine, transformPoint } from "./sceneGraph";
import { poolCenter } from "../../../engineering/geometryContract";
import { normalizeScreen, newScreenId } from "../../../engineering/mediaSurfaces";
import { attachLight, attachScreen, attachmentOf, followLight, followScreen } from "../../../engineering/attachment";

/** Graph changes that are not a gesture of the user in the 3D view. */
const QUIET = new Set(["external-sync", "restore", "history", "start", "store"]);
const IGNORED = new Set(["selection", "layers"]);
const isScreen = (s) => s?.type === "led_screen";

export class Attachments {
  /**
   * @param graph         SceneGraph of the editor
   * @param store         the engineering store (zustand: getState().mediaSurfaces / updateEngineering, subscribe)
   * @param onLiveScreens (media_surfaces list) → shows screens that follow a model before they are saved
   */
  constructor({ graph, store, onLiveScreens = null }) {
    this.graph = graph; this.store = store; this.onLiveScreens = onLiveScreens;
    this._next = null;        // media_surfaces changed by a gesture, waiting for the editor's publish
    this._expect = null;      // the list this class (or that publish) writes to the store
    this._silent = false;     // lights were corrected without a gesture: the next publish is no undo step
    this._busy = false; this._queued = false; this._disposed = false;
    this._offGraph = graph.subscribe((reason) => { if (!this._busy && !IGNORED.has(reason)) this.sync(reason); });
    this._offStore = store.subscribe?.((next, prev) => {
      if (next.mediaSurfaces === prev.mediaSurfaces || next.mediaSurfaces === this._expect) return;
      this._next = null;      // someone else changed the screens (the Screens panel, a project opened): start from theirs
      this._queueScreens();
    }) || null;
  }

  dispose() { this._disposed = true; this._offGraph?.(); this._offStore?.(); this._next = null; }

  // ── reading ──────────────────────────────────────────────────────────────
  /** World matrix (16 numbers) of a site model, or null when `nodeId` is not one in the scene. */
  modelMatrix(nodeId) {
    const node = this.graph.get(String(nodeId));
    return node?.type === NODE_TYPES.MODEL ? this.graph.worldMatrix(node.id) : null;
  }

  _modelInfo(holder) {
    const att = attachmentOf(holder), node = att && this.graph.get(String(att.nodeId));
    return node?.type === NODE_TYPES.MODEL ? { id: node.id, name: node.name || "Model" } : null;
  }
  /** The site model a light sits on: { id, name }, or null when it is free. */
  lightModel(lightId) { return this._modelInfo(this.graph.get(lightId)?.props?.engineering); }
  /** The site model a screen sits on: { id, name }, or null when it is free. */
  screenModel(screen) { return this._modelInfo(screen); }

  /** World pose of a light node: { x, y, z, aimDeg, aimAzimuthDeg, rollDeg }. */
  lightPose(node) {
    const p = this.graph.worldPosition(node.id), e = node.props?.engineering || {};
    return { x: p.x, y: p.y, z: p.z, aimDeg: Number(e.aimDeg) || 0, aimAzimuthDeg: Number(e.aimAzimuthDeg) || 0, rollDeg: Number(e.rollDeg) || 0 };
  }

  _center() {
    const s = this.store.getState?.() || {};
    const c = poolCenter(s.geometry, s.params || {}, s.poolType);
    return { cx: Number(c?.cx) || 0, cy: Number(c?.cy) || 0 };
  }
  _storeList() { const l = this.store.getState?.().mediaSurfaces; return Array.isArray(l) ? l : []; }

  // ── new attachments ──────────────────────────────────────────────────────
  /** attachedTo for a light at world `pose` on the model `nodeId`; null when that is not a site model. */
  forLight(pose, nodeId) {
    const M = this.modelMatrix(nodeId), att = M && attachLight(pose, String(nodeId), M);
    // The pool's centre is noted: fixtures are saved in plan coordinates, which move in the world with it.
    return att ? { ...att, planCenter: this._center() } : null;
  }
  /** attachedTo for a screen (its world pose) on the model `nodeId`; null when that is not a site model. */
  forScreen(screen, nodeId) {
    const M = this.modelMatrix(nodeId);
    return M ? attachScreen(screen, String(nodeId), M) : null;
  }

  // ── following ────────────────────────────────────────────────────────────
  /** Bring every attached light and screen in line with its model. `reason`: the graph's change. */
  sync(reason = "start") {
    if (this._disposed || this._busy) return;
    const quiet = QUIET.has(reason);
    this._busy = true;
    try {
      if (this._syncLights() && quiet) this._silent = true;
      if (quiet) this._queueScreens(); else this._syncScreens(false);
    } finally { this._busy = false; }
  }

  _syncLights() {
    const g = this.graph, c = this._center(), jobs = [];
    for (const node of g.nodes.values()) {
      if (node.type !== NODE_TYPES.LIGHT) continue;
      const att = attachmentOf(node.props?.engineering); if (!att) continue;
      const M = this.modelMatrix(att.nodeId); if (!M) continue;        // its model is not in the scene: it stays as it is
      const pc = att.planCenter, shift = pc ? { x: (Number(pc.cx) || 0) - c.cx, z: (Number(pc.cy) || 0) - c.cy } : null;
      const res = followLight(this.lightPose(node), att, M, { shift });
      const centred = !!pc && Math.abs(shift.x) < 1e-9 && Math.abs(shift.z) < 1e-9;
      if (res || !centred) jobs.push({ node, pose: res?.pose || null, attachedTo: { ...(res?.attachedTo || att), planCenter: c } });
    }
    if (!jobs.length) return 0;
    g.transaction(() => { for (const j of jobs) this._writeLight(j.node, j.pose, j.attachedTo); }, "transform");
    return jobs.length;
  }

  _writeLight(node, pose, attachedTo) {
    const g = this.graph, eng = { ...(node.props?.engineering || {}), attachedTo };
    if (pose) {
      const before = g.worldPosition(node.id);
      // World → the frame of the group the light is in. Written straight to the node: a locked light still goes with its building.
      const local = node.parentId ? transformPoint(invertAffine(g.worldMatrix(node.parentId)), pose) : pose;
      node.transform.position = { x: local.x, y: local.y, z: local.z };
      eng.aimDeg = pose.aimDeg; eng.aimAzimuthDeg = pose.aimAzimuthDeg;
      if (pose.rollDeg || eng.rollDeg !== undefined) eng.rollDeg = pose.rollDeg;
      if (eng.placedOn === "object") eng.mountHeightM = Math.max(0, pose.y);
      if (Number.isFinite(Number(eng.poleBaseM)) && eng.poleBaseM !== null && eng.poleBaseM !== undefined) eng.poleBaseM = Number(eng.poleBaseM) + (pose.y - before.y);
    }
    node.props = { ...node.props, engineering: eng };
  }

  /**
   * Display only, for animation playback (animation/objectAnimation.js): the lights and screens on the models
   * `modelIds` (a Set) take their place on them where the object tracks put those models at this show time.
   * No change event, no undo step, nothing saved: the lights move in the graph (the host draws them again),
   * the screens are shown through onLiveScreens. Returns { lights, screens } moved.
   */
  followPosed(modelIds) {
    const moved = { lights: 0, screens: 0 };
    if (this._disposed || this._busy || !modelIds?.size) return moved;
    const g = this.graph, c = this._center();
    for (const node of g.nodes.values()) {
      if (node.type !== NODE_TYPES.LIGHT) continue;
      const att = attachmentOf(node.props?.engineering); if (!att || !modelIds.has(String(att.nodeId))) continue;
      const M = this.modelMatrix(att.nodeId); if (!M) continue;
      const pc = att.planCenter, shift = pc ? { x: (Number(pc.cx) || 0) - c.cx, z: (Number(pc.cy) || 0) - c.cy } : null;
      const res = followLight(this.lightPose(node), att, M, { shift });
      if (!res) continue;
      this._writeLight(node, res.pose || null, { ...(res.attachedTo || att), planCenter: c });
      moved.lights++;
    }
    const base = this._next || this._storeList();
    const next = base.map((raw) => {
      if (!isScreen(raw) || !attachmentOf(raw) || !modelIds.has(String(raw.attachedTo.nodeId))) return raw;
      const M = this.modelMatrix(raw.attachedTo.nodeId); if (!M) return raw;
      const s = normalizeScreen(raw), res = s && followScreen(s, M);
      if (!res) return raw;
      moved.screens++;
      return res;
    });
    // Shown, not kept: the saved screens stay where the project put them, the next frame starts from those again.
    if (moved.screens || this._posedScreens) { this._posedScreens = moved.screens > 0; this.onLiveScreens?.(next); }
    return moved;
  }

  /** Screens after a change that was no gesture: once the store has finished telling everyone about its own change. */
  _queueScreens() {
    if (this._queued || this._disposed) return;
    this._queued = true;
    Promise.resolve().then(() => { this._queued = false; if (!this._disposed) this._syncScreens(true); });
  }

  /** Run what _queueScreens has waiting now (tests; a host that cannot wait). */
  flush() { if (this._queued) { this._queued = false; this._syncScreens(true); } }

  _syncScreens(quiet) {
    const base = this._next || this._storeList();
    let changed = false;
    const next = base.map((raw) => {
      if (!isScreen(raw) || !attachmentOf(raw)) return raw;
      const M = this.modelMatrix(raw.attachedTo.nodeId); if (!M) return raw;
      const s = normalizeScreen(raw), res = s && followScreen(s, M);
      if (!res) return raw;
      changed = true;
      return res;
    });
    if (!changed && !(quiet && this._next)) return false;
    if (quiet) {
      this._next = null; this._expect = next;
      this.store.getState().updateEngineering({ mediaSurfaces: next });
    } else {
      this._next = next;
      this.onLiveScreens?.(next);
    }
    return true;
  }

  /** For the editor's publish: { before, after } lists of media_surfaces to save and record with it, or null. */
  takeScreens() {
    if (!this._next) return null;
    const before = this._storeList(), after = this._next;
    this._next = null; this._expect = after;
    return { before, after };
  }

  /** True once after lights were corrected without a gesture: that publish must not become an undo step. */
  takeSilent() { const s = this._silent; this._silent = false; return s; }

  // ── deleting and copying a model ─────────────────────────────────────────
  /**
   * The lights and screens on these nodes (models, or groups with models in them) go with them.
   * Call before the nodes are removed, inside the same undo step. Returns { lights, screens } removed.
   */
  removeWith(nodeIds) {
    const g = this.graph, gone = new Set();
    const walk = (id) => { const n = g.get(id); if (!n || gone.has(n.id)) return; gone.add(n.id); n.childIds.forEach(walk); };
    (nodeIds || []).forEach(walk);
    const onGone = (holder) => { const a = attachmentOf(holder); return !!a && gone.has(String(a.nodeId)) && g.get(String(a.nodeId))?.type === NODE_TYPES.MODEL; };
    const lights = [...g.nodes.values()].filter((n) => n.type === NODE_TYPES.LIGHT && !gone.has(n.id) && onGone(n.props?.engineering));
    for (const n of lights) g.remove(n.id);
    const base = this._next || this._storeList(), next = base.filter((s) => !(isScreen(s) && onGone(s)));
    if (next.length !== base.length) { this._next = next; this.onLiveScreens?.(next); }
    return { lights: lights.length, screens: base.length - next.length };
  }

  /**
   * pairs: [[id, id of its copy]] for every node just duplicated (children included). The lights and
   * screens on a copied model are copied onto the copy; a light copied together with its model sits on
   * the model's copy. The next graph change puts the new ones in place. Returns { lights, screens } made.
   */
  duplicateWith(pairs) {
    const g = this.graph, map = new Map((pairs || []).map(([a, b]) => [String(a), String(b)])), copies = new Set(map.values());
    const made = { lights: 0, screens: 0 };
    if (!map.size) return made;
    for (const node of [...g.nodes.values()]) {
      if (node.type !== NODE_TYPES.LIGHT || copies.has(node.id)) continue;
      const att = attachmentOf(node.props?.engineering); if (!att) continue;
      const toModel = map.get(String(att.nodeId)); if (!toModel || !this.modelMatrix(toModel)) continue;
      const copy = map.has(node.id) ? g.get(map.get(node.id)) : null;
      if (copy) {
        const again = this.forLight(this.lightPose(copy), toModel);
        if (again) g.setProps(copy.id, { engineering: { ...(copy.props?.engineering || {}), attachedTo: again } });
      } else {
        g.add({
          type: NODE_TYPES.LIGHT, name: `${node.name} copy`, parentId: node.parentId || undefined, layerId: node.layerId,
          position: { ...node.transform.position }, rotation: { ...node.transform.rotation }, scale: node.transform.scale,
          // Same place on the model, and the copy is another model: the next sync carries it there.
          props: { ...node.props, engineering: { ...node.props.engineering, attachedTo: { ...att, nodeId: toModel } } },
        });
        made.lights++;
      }
    }
    const base = this._next || this._storeList(), added = [];
    for (const s of base) {
      if (!isScreen(s) || !attachmentOf(s)) continue;
      const toModel = map.get(String(s.attachedTo.nodeId)); if (!toModel || !this.modelMatrix(toModel)) continue;
      added.push({ ...s, id: newScreenId([...base, ...added]), name: `${s.name || "Screen"} copy`, attachedTo: { ...s.attachedTo, nodeId: toModel } });
    }
    if (added.length) { this._next = [...base, ...added]; this.onLiveScreens?.(this._next); made.screens = added.length; }
    return made;
  }
}

/** [[id, id of its copy]] for a duplicated node and everything under it (SceneGraph.duplicate keeps the order). */
export function copyPairs(graph, fromId, toId) {
  const out = [], a = graph.get(fromId), b = graph.get(toId);
  if (!a || !b) return out;
  out.push([a.id, b.id]);
  a.childIds.forEach((id, i) => { if (b.childIds[i]) out.push(...copyPairs(graph, id, b.childIds[i])); });
  return out;
}
