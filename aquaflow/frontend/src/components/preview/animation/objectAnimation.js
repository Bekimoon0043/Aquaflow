/**
 * animation/objectAnimation.js — keying objects in the 3D editor.
 *
 * Glue between the scene editor (graph, selection, gizmo), the engineering store (objectTracks) and the
 * drawn models (ModelLayer, which puts the tracks at the show time every frame). It
 *   • adds a key of the selected objects' pose at the playhead (Add key, K) and, with Auto key on,
 *     after every move of an object that already has keys;
 *   • copies the track with a copied object, drops it with a deleted one (at the editor's next save,
 *     in the same undo step), and keeps a path in place when its object joins or leaves a group;
 *   • draws the path of the animated objects in Edit mode (the editor's own layer: never in a film).
 *
 * Poses are written into the graph without an edit event (objectAnimator.js): scrubbing saves nothing.
 * What an object's own transform holds is its pose at the playhead; a channel no key carries is the
 * object's own. A move that is not keyed lasts until the time changes.
 */
import { NODE_TYPES, identity, invertAffine, multiply } from "../editor/sceneGraph";
import { GROUP_FRAME } from "../editor/fixtureBridge";
import { shapeOf } from "../shapes";
import {
  CHANNELS, addObjectKey, copyTracks, normalizeObjectTracks, objectKeyAt, objectPathPolyline, poseKey, pruneTracks,
  reframeObjectTrack, sampleObjectTrack, shiftObjectTrack, trackChannels, withTrack,
} from "./objectTrack";
import { clearActiveAnimation, setActiveAnimation, setClipModels, writeObjectTracks } from "./objectTrackStore";
import { withDescendants } from "./objectAnimator";

const AUTO_KEY = "aquaflow:animation:autoKey";
const PATH_COLOR = 0xffb020, PATH_DIM = 0x8a6a2a;
const round3 = (t) => Math.round((Number(t) || 0) * 1000) / 1000;
const near = (a, b) => Math.abs(a - b) < 1e-6;
const sameV = (a, b) => !!a && !!b && near(a.x, b.x) && near(a.y, b.y) && near(a.z, b.z);
const vecS = (s) => (typeof s === "object" && s ? s : { x: s ?? 1, y: s ?? 1, z: s ?? 1 });

export class ObjectAnimation {
  /**
   * @param editor  SceneEditor
   * @param store   the engineering store (zustand)
   * @param layer   () → ModelLayer that draws the editor's graph (or null)
   * @param clock   () → show time in seconds
   * @param seek    (t) → move the playhead
   */
  constructor({ editor, store, layer = () => null, clock = () => 0, seek = () => {}, playing = () => false, onLights = null }) {
    this.editor = editor; this.graph = editor.graph; this.store = store;
    this.layer = layer; this.clock = clock; this.seek = seek; this.playing = playing;
    this.onLights = onLights;          // () => … the host draws the lights again (those on a moving model moved with it)
    this._next = null;                 // tracks changed by a gesture, waiting for the editor's publish
    this._fresh = new Set();           // copies made by a Ctrl+drag that is still going
    this._frames = new Map();          // tracked node id → { parentId, matrix of that parent }
    this._listeners = new Set();
    this._disposed = false;
    let auto = true;
    try { auto = globalThis.localStorage?.getItem(AUTO_KEY) !== "0"; } catch { /* no storage */ }
    this.autoKey = auto;

    const T = editor.T;
    this.pathGroup = new T.Group();
    this.pathGroup.name = "object-paths";
    editor.root.add(this.pathGroup);

    this._offStore = store.subscribe((next, prev) => {
      if (next.objectTracks !== prev.objectTracks) { this._next = null; this._tracksChanged(); }
      // The screens were saved or edited: the ones on a moving model are shown on it again, where it stands now.
      if (next.mediaSurfaces !== prev.mediaSurfaces && this._carried) Promise.resolve().then(() => { if (!this._disposed) this._follow(null); });
    });
    this._offEditor = editor.subscribe((reason) => this._onEditor(reason));
    this._offGraph = this.graph.subscribe((reason) => this._onGraph(reason));
    editor.animation = this;
    setActiveAnimation(this);
    this._tracksChanged();
  }

  dispose() {
    this._disposed = true;
    this._offStore?.(); this._offEditor?.(); this._offGraph?.();
    if (this.editor.animation === this) this.editor.animation = null;
    clearActiveAnimation(this);
    clearTimeout(this._tellLater);
    const layer = this.layer();
    if (layer) { if (layer.onPosed === this._posed) layer.onPosed = null; if (layer.suspend === this._suspend) layer.suspend = null; if (layer.onClips === setClipModels) layer.onClips = null; }
    setClipModels(0);
    this._clearPaths();
    this.editor.root.remove(this.pathGroup);
    this._listeners.clear();
  }

  subscribe(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }
  _emit() { for (const fn of this._listeners) { try { fn(this); } catch { /* a listener never breaks editing */ } } }

  // ── reading ──────────────────────────────────────────────────────────────
  /** The tracks as they stand now: what a gesture changed and has not saved yet, else the project's. */
  tracks() { return this._next || this.store.getState().objectTracks || {}; }
  trackOf(id) { return this.tracks()[id] || null; }
  /** Show time at the playhead, to the millisecond. */
  time() { return round3(this.clock()); }

  /** Can this node be animated? { ok, why }. Models, shapes, and groups that hold only models and shapes. */
  canAnimate(id) {
    const node = this.graph.get(id);
    if (!node) return { ok: false, why: "" };
    if (node.type === NODE_TYPES.MODEL) return node.props?.assetId || shapeOf(node.props) ? { ok: true } : { ok: false, why: "" };
    if (node.type !== NODE_TYPES.GROUP) return { ok: false, why: "Nozzles, lights and equipment stay where the plan puts them. Models, shapes and groups of them can move." };
    const plain = (n) => n && (n.type === NODE_TYPES.MODEL || (n.type === NODE_TYPES.GROUP && n.childIds.every((c) => plain(this.graph.get(c)))));
    if (!node.childIds.length) return { ok: false, why: "" };
    return node.childIds.every((c) => plain(this.graph.get(c)))
      ? { ok: true }
      : { ok: false, why: "This group holds nozzles, lights or equipment, which stay where the plan puts them. Only a group of models and shapes can move." };
  }

  /** The key of a node at the playhead (within 0.05 s), or null. */
  keyHere(id) { const track = this.trackOf(id); return track ? objectKeyAt(track, this.time()) : null; }

  /** True when an animated node stands somewhere its track does not put it (moved, not keyed). */
  offTrack(id) {
    const node = this.graph.get(id), track = this.trackOf(id);
    if (!node || !track) return false;
    const s = sampleObjectTrack(track, this.clock());
    if (!s) return false;
    const t = node.transform;
    if (s.position && !sameV(s.position, t.position)) return true;
    const rotation = s.heading !== undefined ? { ...(s.rotation || t.rotation), y: s.heading } : s.rotation;
    if (rotation && !sameV(rotation, t.rotation)) return true;
    return s.scale !== undefined && !sameV(vecS(s.scale), vecS(t.scale));
  }

  // ── writing ──────────────────────────────────────────────────────────────
  /** Write tracks as one undo step of their own (a key added, moved, deleted; an option changed). */
  commit(next, label = "Edit movement") {
    this._next = null;
    const done = writeObjectTracks(this.store, pruneTracks(normalizeObjectTracks(next), (id) => !!this.graph.get(id)), label);
    if (!done) this._tracksChanged();
    return done;
  }

  /** A change that belongs to the editor's gesture in progress: saved and undone with it at its next publish. */
  _stage(next) {
    this._next = normalizeObjectTracks(next);
    this._tracksChanged();
  }

  /** For the editor's publish (PreviewPanel): the tracks before and after, to save and record with the scene. */
  publishBefore() { return { objectTracks: this.store.getState().objectTracks || {} }; }
  publishAfter() {
    const base = this._next || this.store.getState().objectTracks || {};
    this._next = null;
    // The track of a deleted object goes with it, in the same undo step.
    return { objectTracks: pruneTracks(base, (id) => !!this.graph.get(id)) };
  }

  /** The time a key is written at: the playhead to the millisecond; a paused playhead is put exactly there. */
  _keyTime() {
    const raw = this.clock(), t = round3(raw);
    if (t !== raw && !this.playing()) this.seek(t);
    return t;
  }

  /** Channels a new key of this track carries: what the track animates already, and place and turn at least. */
  _keyChannels(track, extra = []) {
    const has = trackChannels(track);
    const none = !has.position && !has.rotation && !has.scale;
    return CHANNELS.filter((c) => has[c] || extra.includes(c) || (none && c !== "scale"));
  }

  /**
   * Store the pose of the objects at the playhead as a key (default: the selection). Returns the ids keyed.
   * A key already at that time is replaced.
   */
  addKey(ids = this.graph.selected(), { channels = null } = {}) {
    const t = this._keyTime(), keyed = [];
    let next = this.tracks();
    for (const id of ids) {
      if (!this.canAnimate(id).ok) continue;
      const node = this.graph.get(id), track = next[id] || null;
      const here = track ? objectKeyAt(track, t) : null;
      const key = poseKey(node.transform, here ? here.t : t, { channels: channels || this._keyChannels(track, ["position", "rotation"]) });
      next = withTrack(next, id, addObjectKey(track, key));
      keyed.push(id);
    }
    if (!keyed.length) return keyed;
    this._markFrames(next);
    this.commit(next, keyed.length === 1 ? "Add key" : `Add ${keyed.length} keys`);
    return keyed;
  }

  /** Put or take one channel ("position" | "rotation" | "scale") on the key at the playhead. */
  setKeyChannel(id, channel, on) {
    const track = this.trackOf(id), here = track && objectKeyAt(track, this.time()), node = this.graph.get(id);
    if (!here || !node) return false;
    const value = on ? poseKey(node.transform, here.t, { channels: [channel] })[channel] : undefined;
    const keys = track.keys.map((k) => { if (k.id !== here.id) return k; const n = { ...k }; if (on) n[channel] = value; else delete n[channel]; return n; });
    return this.commit(withTrack(this.tracks(), id, { ...track, keys }), on ? "Key channel" : "Unkey channel");
  }

  /** Change the track's own options: { alongPath, turnDeg }. */
  setTrackOptions(id, patch) {
    const track = this.trackOf(id);
    if (!track) return false;
    return this.commit(withTrack(this.tracks(), id, { ...track, ...patch }), "Edit movement");
  }

  /** Remove all keys of these objects. */
  clear(ids = this.graph.selected()) {
    let next = this.tracks();
    for (const id of ids) next = withTrack(next, id, null);
    return this.commit(next, "Remove movement");
  }

  setAutoKey(on) {
    this.autoKey = !!on;
    try { globalThis.localStorage?.setItem(AUTO_KEY, this.autoKey ? "1" : "0"); } catch { /* no storage */ }
    this._emit();
  }

  // ── following the editor ─────────────────────────────────────────────────
  /** Copies of objects take their tracks along (SceneEditor._duplicate). pairs: [[id, id of its copy]]. */
  duplicateWith(pairs, offset = null, { dragging = false } = {}) {
    const tracks = this.tracks();
    const mine = (pairs || []).filter(([from]) => tracks[from]);
    if (!mine.length) return 0;
    // Only the copies that were themselves set aside take the offset; a child keeps its place in its copied group.
    const tops = new Set((pairs || []).map(([, to]) => String(to)).filter((to) => !(pairs || []).some(([, other]) => other === this.graph.get(to)?.parentId)));
    this._stage(copyTracks(tracks, mine, { offset: offset && (offset.x || offset.y || offset.z) ? offset : null, shifted: tops }));
    if (dragging) for (const [, to] of mine) this._fresh.add(String(to));
    return mine.length;
  }

  _onEditor(reason) {
    if (this._disposed) return;
    if (reason === "selection" || reason === "structure" || reason === "history") this._rebuildPaths();
    // Edit mode switched on: the handles catch up with where the tracks put the objects meanwhile.
    if (reason === "enabled" && this.editor.enabled) { this.editor.refreshPoses?.(); this._rebuildPaths(); }
    if (reason !== "transform") return;
    // A move, turn or resize just ended (gizmo released, number typed).
    const ids = this.graph.selected(), tracks = this.tracks();
    if (!ids.some((id) => tracks[id])) { this._fresh.clear(); return; }
    const t = this._keyTime(), moved = this.editor.lastChannels || [];
    let next = tracks, changed = false;
    for (const id of ids) {
      const track = next[id], node = this.graph.get(id);
      if (!track || !node) continue;
      if (this._fresh.has(id)) {
        // A copy dragged away from its original: its whole path goes with it.
        const s = sampleObjectTrack(track, t);
        if (s?.position && !sameV(s.position, node.transform.position)) {
          const p = node.transform.position;
          next = withTrack(next, id, shiftObjectTrack(track, { x: p.x - s.position.x, y: p.y - s.position.y, z: p.z - s.position.z }));
          changed = true;
        }
        continue;
      }
      if (!this.autoKey || !this.offTrack(id)) continue;
      const here = objectKeyAt(track, t);
      next = withTrack(next, id, addObjectKey(track, poseKey(node.transform, here ? here.t : t, { channels: this._keyChannels(track, moved) })));
      changed = true;
    }
    this._fresh.clear();
    if (!changed) { this._emit(); return; }
    this._stage(next);
    // The editor saves again, with the keys in the same undo step as the move.
    this.graph._emit("transform");
  }

  _onGraph(reason) {
    if (this._disposed || reason === "selection" || reason === "layers") return;
    // Undo, a project opened, the plan changed: the graph holds the saved places again.
    if (reason === "external-sync" || reason === "restore" || reason === "history") { this.layer()?.invalidatePose?.(); this._frames.clear(); }
    else this._reframe();
    this._markFrames(this.tracks());
    if (reason !== "transform") this._rebuildPaths(); else this._placePaths();
  }

  /** An animated object that joined or left a group keeps its path where it is in the world. */
  _reframe() {
    const tracks = this.tracks();
    let next = tracks;
    for (const id of Object.keys(tracks)) {
      const node = this.graph.get(id), was = this._frames.get(id);
      if (!node || !was || was.parentId === (node.parentId || null)) continue;
      const now = node.parentId ? this.graph.worldMatrix(node.parentId) : identity();
      next = withTrack(next, id, reframeObjectTrack(next[id], multiply(invertAffine(now), was.matrix || identity())));
    }
    if (next !== tracks) this._stage(next);
  }

  /** Remember each animated node's parent frame, and mark the groups whose frame the project must keep. */
  _markFrames(tracks) {
    this._frames.clear();
    for (const id of Object.keys(tracks || {})) {
      const node = this.graph.get(id);
      if (!node) continue;
      const parent = this.graph.get(node.parentId);
      this._frames.set(id, { parentId: node.parentId || null, matrix: parent ? this.graph.worldMatrix(parent.id) : null });
      for (const g of [node.type === NODE_TYPES.GROUP ? node : null, parent]) {
        if (g && g.type === NODE_TYPES.GROUP && !g.props?.[GROUP_FRAME]) g.props = { ...g.props, [GROUP_FRAME]: true };
      }
    }
  }

  _tracksChanged() {
    if (this._disposed) return;
    const layer = this.layer();
    if (layer) {
      layer.setTracks(this.tracks());
      layer.onPosed = this._posed;
      layer.suspend = this._suspend;
      layer.onClips = setClipModels;
      setClipModels(layer.clipCount);
    }
    this._markFrames(this.tracks());
    this._rebuildPaths();
    this._emit();
  }

  /** ModelLayer put animated nodes at a new time: the editor's handles, gizmo and the paths follow. */
  _posed = (changed) => {
    if (this._disposed) return;
    const ids = changed ? withDescendants(this.graph, changed) : null;
    this._follow(ids);
    if (!this.editor.enabled) return;
    this.editor.refreshPoses?.(ids);
    this.editor.history?.endGesture?.();          // an edit at another time is another undo step
    this._placePaths();
    // The panels show the pose in numbers: told at most ten times a second while the show plays.
    const now = Date.now();
    if (now - (this._told || 0) >= 100) { this._told = now; clearTimeout(this._tellLater); this._tell(); }
    else if (!this._tellLater) this._tellLater = setTimeout(() => { this._tellLater = null; this._told = Date.now(); if (!this._disposed) this._tell(); }, 110);
  };
  _tell() { this._tellLater = null; this.editor._emit("pose"); this._emit(); }

  /**
   * Lights and LED screens put on a moving model go with it at every show time, in the view and in a baked film
   * (editor/attachments.js followPosed: shown there, not saved). ids: the models that moved (null = every animated one).
   */
  _follow(ids) {
    const carry = this.editor.attachments;
    if (!carry?.followPosed) return;
    const moved = carry.followPosed(ids || withDescendants(this.graph, Object.keys(this.tracks())));
    if (moved.lights || moved.screens) this._carried = true;
    if (moved.lights) { try { this.onLights?.(); } catch { /* the view draws its lights at the next edit */ } }
  }

  /** While an object is dragged the tracks must not pull it back. */
  _suspend = () => !!this.editor.gizmo?.isDragging?.();

  // ── the paths in the 3D view ─────────────────────────────────────────────
  _clearPaths() {
    for (const o of [...this.pathGroup.children]) {
      o.traverse((c) => { c.geometry?.dispose?.(); c.material?.dispose?.(); });
      this.pathGroup.remove(o);
    }
  }

  /** A line through the key positions of every animated object, with a mark on each key; the selection's is bright. */
  _rebuildPaths() {
    if (this._disposed) return;
    this._clearPaths();
    const T = this.editor.T, tracks = this.tracks(), selected = new Set(this.graph.selected());
    for (const id of Object.keys(tracks)) {
      const node = this.graph.get(id);
      if (!node || !this.graph.isVisible(id)) continue;
      const points = objectPathPolyline(tracks[id]);
      if (!points.length) continue;
      const on = selected.has(id), holder = new T.Group();
      holder.userData.trackOf = id;
      holder.matrixAutoUpdate = false;
      if (points.length >= 2) {
        const line = new T.Line(new T.BufferGeometry().setFromPoints(points.map((p) => new T.Vector3(p.x, p.y, p.z))),
          new T.LineBasicMaterial({ color: on ? PATH_COLOR : PATH_DIM, transparent: true, opacity: on ? 0.95 : 0.6, depthTest: false, toneMapped: false }));
        line.renderOrder = 8950;
        holder.add(line);
      }
      const geo = new T.OctahedronGeometry(on ? 0.12 : 0.08, 0);
      for (const k of tracks[id].keys) {
        if (!k.position) continue;
        const mark = new T.Mesh(geo.clone(), new T.MeshBasicMaterial({ color: on ? PATH_COLOR : PATH_DIM, depthTest: false, toneMapped: false, transparent: true, opacity: on ? 1 : 0.7 }));
        mark.position.set(k.position.x, k.position.y, k.position.z);
        mark.renderOrder = 8951;
        holder.add(mark);
      }
      geo.dispose();
      this.pathGroup.add(holder);
    }
    this._placePaths();
  }

  /** Key positions are in the parent's frame: each path sits in the frame of its object's parent. */
  _placePaths() {
    for (const holder of this.pathGroup.children) {
      const node = this.graph.get(holder.userData.trackOf);
      const m = node?.parentId ? this.graph.worldMatrix(node.parentId) : null;
      if (m) holder.matrix.set(...m); else holder.matrix.identity();
    }
  }
}
