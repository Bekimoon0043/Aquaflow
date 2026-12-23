// The water tool of the 3D view: the designer clicks where the water is and it is there.
//   Stream     click the start, then along the way; double-click (or Enter) ends it.
//   Spring     click one spot; the water spreads out from it.
//   Waterfall  click along the edge the water goes over; double-click ends it. Which way it pours
//              and how far it falls are read from the ground on both sides.
//   Spout      click where the water comes out, then where it lands.
//   River      click along the river bed (an imported model with its stones, or the ground), from where
//              the water comes from; double-click (or Enter) ends it. The water stands its depth above
//              the bed clicked and never runs uphill; a drop of more than 0.3 m can be made a step (a fall).
//   Nozzle     every click puts a nozzle on the surface there (on a sculpture, a rock, a wall);
//              the nozzles go into one group, which a show pattern is given to.
// Flows, falls, spouts and rivers live in the project's water features (engineering/waterFlow.js,
// waterFalls.js, waterRivers.js); every change is one step of the shared undo history; nozzles are ordinary fixtures. This class turns clicks into them and edits
// them. No React and no three.js here.
import { createFlow, flowInWorld, flowsOf, isFlow, normalizeFlow, reverseFlow, FLOW_DEFAULTS } from "../../../engineering/waterFlow";
import {
  createFall, createSpout, fallInWorld, fallsOf, isFall, normalizeFall, probeFall, withLipWidth, FALL_DEFAULTS, SPOUT_DEFAULTS,
} from "../../../engineering/waterFalls";
import {
  createRiver, isRiver, normalizeRiver, relevel, riverInWorld, riversOf, setStep, RIVER_DEFAULTS, RIVER_LIMITS,
} from "../../../engineering/waterRivers";
import { FALL_LOOK_KEYS, RIVER_LOOK_KEYS } from "../../../engineering/waterLooks";
import { sharedDraftingHistory } from "../../../engineering/drafting/commands";
import { engineeringToWorld, poolCenter, worldToEngineering } from "../../../engineering/geometryContract";
import { changeNozzleKind, paletteSpec } from "./fixtureBridge";

const centerOf = (s) => poolCenter(s.geometry, s.params, s.poolType);
const FLOW_KEYS = ["width", "radius", "speed", "amount", "foam", "waves"];
/** Two clicks closer than this are one point (m). */
const SAME_POINT = 0.03;
const RAD = Math.PI / 180;
/** Height of a waterfall drawn on level ground (m). */
const CURTAIN = 2;
const round = (v, n = 1000) => Math.round(v * n) / n;

/** The project's water flows in the world frame of the 3D views. */
export function worldFlows(state) {
  const c = centerOf(state);
  return flowsOf(state.waterFeatures).map((f) => flowInWorld(f, (p) => engineeringToWorld({ x: p.x, y: p.y }, c)));
}

/** The project's waterfalls and spouts in the world frame of the 3D views. */
export function worldFalls(state) {
  const c = centerOf(state);
  return fallsOf(state.waterFeatures).map((f) => fallInWorld(f, (p) => engineeringToWorld({ x: p.x, y: p.y }, c)));
}

/** The project's rivers in the world frame of the 3D views. */
export function worldRivers(state) {
  const c = centerOf(state);
  return riversOf(state.waterFeatures).map((f) => riverInWorld(f, (p) => engineeringToWorld({ x: p.x, y: p.y }, c)));
}

/** Water features changed within this time (ms) by the same kind of edit are one undo step (a slider drag). */
const COALESCE_MS = 750;

/** Nozzle kinds offered for an object, by the key of the fixture library (fixtureBridge FIXTURE_PALETTE). */
export const OBJECT_NOZZLES = [
  { key: "jet_1d", label: "Small jet" }, { key: "jet_3d", label: "Large jet" }, { key: "laminar", label: "Laminar (glass rod)" },
  { key: "fan_jet", label: "Fan" }, { key: "mist", label: "Mist" }, { key: "geyser", label: "Geyser (foam)" },
];
export const NOZZLE_DEFAULTS = { kind: "jet_1d", jetHeightM: 1.5, aim: "out", aimDeg: 45, group: "Sculpture jets" };
export const NOZZLE_LIMITS = { jetHeightM: [0.1, 30], aimDeg: [0, 90], aimAzimuthDeg: [-180, 180], height: [0.05, 200] };

/**
 * Where a nozzle on a surface points: straight up, or out of the surface it sits on.
 * normal: the way the surface faces there (world). Returns { aimDeg: lean from vertical,
 * aimAzimuthDeg: plan direction of the lean, degrees from +x toward +y (world z) }.
 */
export function aimFromSurface(normal, settings = {}) {
  if (settings.aim !== "out") return { aimDeg: 0, aimAzimuthDeg: 0 };
  const n = normal || { x: 0, y: 1, z: 0 }, flat = Math.hypot(n.x, n.z);
  // Out of the surface, but never lower than the angle chosen: on a wall the jet leaves at `aimDeg`
  // from vertical, on a level top it goes straight up.
  const lean = Math.min(Math.atan2(flat, Math.max(1e-6, n.y)) / RAD, Number(settings.aimDeg ?? 45));
  return { aimDeg: round(Math.max(0, lean), 10), aimAzimuthDeg: flat > 1e-4 ? round(Math.atan2(n.z, n.x) / RAD, 10) : 0 };
}

export class WaterFlowTool {
  /**
   * @param store   the engineering store (zustand: getState().waterFeatures / updateEngineering)
   * @param editor  SceneEditor (beginSurfacePick / endSurfacePick / placeNode), may be attached later
   * @param layer   WaterFlowLayer of the editing view (draft and selection marks), may be attached later
   * @param surface (flow) → (x, z) → height of what lies under that world-frame flow, or null (the scene's models)
   * @param nozzleSpec (kind key, index) → node spec for the fixture library entry (fixtureBridge paletteSpec)
   * @param history the undo history the water edits go into (the 2D/3D shared one); null for none
   */
  constructor({ store, editor = null, layer = null, surface = null, nozzleSpec = paletteSpec, history = sharedDraftingHistory }) {
    this.store = store; this.editor = editor; this.layer = layer; this.surface = surface; this.nozzleSpec = nozzleSpec; this.history = history;
    this._gesture = { key: null, at: 0, seq: 0 };
    this.drawing = null;               // { shape, points: [{x, y, z}] } in the world frame
    this.hover = null;
    this.selectedId = null;
    this.settings = { ...FLOW_DEFAULTS };   // what the next flow starts with: the last values used
    this.fallSettings = { flow: FALL_DEFAULTS.flow, style: FALL_DEFAULTS.style };
    this.spoutSettings = { flow: SPOUT_DEFAULTS.flow, width: SPOUT_DEFAULTS.width };
    this.riverSettings = { width: RIVER_DEFAULTS.width, depth: RIVER_DEFAULTS.depth, speed: RIVER_DEFAULTS.speed, flow: RIVER_DEFAULTS.flow };
    this.nozzle = { ...NOZZLE_DEFAULTS };
    this.placed = 0;                   // nozzles put down since "Nozzle" was chosen
    this._listeners = new Set();
  }

  attach(editor, layer) { this.editor = editor || null; this.layer = layer || null; this.layer?.setSelected(this.selectedId); }

  subscribe(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }
  _emit() { for (const fn of this._listeners) { try { fn(this); } catch { /* a listener never breaks the tool */ } } }

  /** The project's flows and falls (plan frame), normalised. */
  flows() { return flowsOf(this.store.getState().waterFeatures); }
  falls() { return fallsOf(this.store.getState().waterFeatures); }
  rivers() { return riversOf(this.store.getState().waterFeatures); }

  /**
   * Write the project's water features: one undo step, or part of the last one when the same kind of edit
   * (`kind`, e.g. a slider of one river) follows within COALESCE_MS.
   */
  _write(features, { label = "Edit water", kind = null } = {}) {
    const s = this.store.getState(), before = s.waterFeatures || [], now = Date.now(), g = this._gesture;
    if (!(kind && g.key === kind && now - g.at <= COALESCE_MS)) g.seq++;
    g.key = kind; g.at = now;
    try { this.history?.record({ label, source: "3d", before: { waterFeatures: before }, after: { waterFeatures: features }, keys: ["waterFeatures"], coalesceKey: `water:${g.seq}` }); }
    catch { /* the edit is made even if it cannot be undone */ }
    s.updateEngineering({ waterFeatures: features });
  }
  _plan(p) { const q = worldToEngineering({ x: p.x, y: 0, z: p.z }, centerOf(this.store.getState())); return { x: round(q.x), y: round(q.y), level: round(p.y) }; }

  // ── drawing ──────────────────────────────────────────────────────────────
  /** Start: "path" (stream), "spread" (spring), "fall" (waterfall), "spout", "river", "nozzle". */
  start(shape) {
    this.cancel();
    this.drawing = { shape: ["spread", "fall", "spout", "river", "nozzle"].includes(shape) ? shape : "path", points: [] };
    this.hover = null; this.placed = 0;
    this.select(null);
    this.editor?.beginSurfacePick({
      onPoint: (p, o) => this.point(p, o),
      onMove: (p) => { this.hover = p; this._draft(); },
      onKey: (key) => this.key(key),
      hoverLevel: () => this.drawing?.points.at(-1)?.y ?? 0,
    });
    this._draft(); this._emit();
  }

  /** A click on the scene: {x, y, z, normal?} in the world frame (y = height of the surface there). */
  point(p, { double = false } = {}) {
    const d = this.drawing; if (!d || !p) return;
    if (d.shape === "move") { this._moveTo(d, p); return; }
    if (d.shape === "nozzle") { this.placeNozzle(p); return; }
    if (d.shape === "spread") { d.points = [p]; this.finish(); return; }
    const last = d.points.at(-1), same = last && Math.hypot(p.x - last.x, p.z - last.z) < SAME_POINT;
    if (d.shape === "spout") {
      if (!same) d.points.push({ x: p.x, y: p.y, z: p.z, normal: p.normal, view: p.view });
      if (d.points.length >= 2) { this.finish(); return; }
      this._draft(); this._emit(); return;
    }
    if (!same && !(double && d.points.length >= 2)) d.points.push({ x: p.x, y: p.y, z: p.z, normal: p.normal, view: p.view, onSurface: !!p.onSurface });
    if (double && d.points.length >= 2) { this.finish(); return; }
    this._draft(); this._emit();
  }

  /** Keys while drawing. Returns true when the key was used. */
  key(key) {
    if (!this.drawing) return false;
    if (key === "Enter") { if (this.drawing.shape === "nozzle") this.cancel(); else if (this.canFinish()) this.finish(); return true; }
    if (key === "Escape") { this.cancel(); return true; }
    if (key === "Backspace" || key === "Delete") { this.undoPoint(); return true; }
    return false;
  }

  canFinish() { const d = this.drawing; return !!d && d.shape !== "nozzle" && d.shape !== "move" && d.points.length >= (d.shape === "spread" ? 1 : 2); }

  undoPoint() { if (this.drawing?.points.length) { this.drawing.points.pop(); this._draft(); this._emit(); } }

  /** Turn the clicked points into a flow, a waterfall or a spout of the project. Returns it, or null. */
  finish() {
    const d = this.drawing; if (!d || !this.canFinish()) return null;
    const features = this.store.getState().waterFeatures || [], points = d.points.map((p) => this._plan(p));
    let made = null;
    if (d.shape === "fall") {
      const level = d.points.reduce((s, p) => s + p.y, 0) / d.points.length, lip = d.points.map((p) => ({ x: p.x, z: p.z }));
      const mean = (key) => d.points.reduce((s, p) => ({ x: s.x + (p[key]?.x || 0) / d.points.length, z: s.z + (p[key]?.z || 0) / d.points.length }), { x: 0, z: 0 });
      const { side, drop, found } = probeFall(lip, level, this._surfaceAround(lip, level), { face: mean("normal"), view: mean("view") });
      // On level ground there is nothing to fall from: the water hangs as a curtain above the line clicked.
      made = createFall(points, features, { ...this.fallSettings, side, ...(found ? { drop } : { drop: CURTAIN, level: round(level + CURTAIN) }) });
    } else if (d.shape === "spout") made = createSpout(points[0], points[1], features, this.spoutSettings);
    else if (d.shape === "river") {
      // Points whose water would stand higher than the water before them are held down (heldPoints tells the panel).
      made = createRiver(points.map((q, i) => ({ ...q, onSurface: d.points[i].onSurface })), features, this.riverSettings);
    }
    else made = createFlow(d.shape, points, features, this.settings);
    this._end();
    if (!made) { this._emit(); return null; }
    this._write([...features, made], { label: `Add ${made.name}` });
    this.select(made.id);
    return made;
  }

  /** The ground round an edge, up to the edge's own level: what a waterfall there falls onto. */
  _surfaceAround(lip, level) {
    if (!this.surface) return null;
    const cx = lip.reduce((s, p) => s + p.x, 0) / lip.length, cz = lip.reduce((s, p) => s + p.z, 0) / lip.length;
    const radius = Math.max(...lip.map((p) => Math.hypot(p.x - cx, p.z - cz))) + 2;
    // A spread of that size is the area to read; its ceiling (the level plus headroom) keeps what is overhead out.
    try { return this.surface({ type: "flow", shape: "spread", path: [{ x: cx, z: cz, level }], radius, width: 1, speed: 1, amount: 1 }); } catch { return null; }
  }

  cancel() { if (this.drawing) { this._end(); this._emit(); } }

  _end() { this.drawing = null; this.hover = null; this.editor?.endSurfacePick(); this.layer?.setDraft(null); }

  _draft() {
    const d = this.drawing;
    if (d?.shape === "move") { this.layer?.setDraft(this.hover ? { shape: "nozzle", points: [], hover: this.hover } : null); return; }
    // A river is drawn like a stream, with the river's width.
    this.layer?.setDraft(d ? { shape: d.shape === "river" ? "path" : d.shape, points: d.points, hover: this.hover,
      width: d.shape === "river" ? this.riverSettings.width : this.settings.width, radius: this.settings.radius } : null);
  }

  // ── nozzles on an object ─────────────────────────────────────────────────
  /** Settings of the nozzles to come: { kind, jetHeightM, aim: "up" | "out", aimDeg, group }. */
  setNozzle(patch) { Object.assign(this.nozzle, patch); this._emit(); }

  /** Put a nozzle on the surface at p (world, with the surface's normal). Returns the new node, or null. */
  placeNozzle(p) {
    const spec = this.nozzleSpec?.(this.nozzle.kind, 0); if (!spec || !this.editor?.placeNode) return null;
    const aim = aimFromSurface(p.normal, this.nozzle), group = String(this.nozzle.group || "").trim() || NOZZLE_DEFAULTS.group;
    const n = (this.editor.graph?.get?.(group)?.childIds?.length || 0) + 1, label = OBJECT_NOZZLES.find((k) => k.key === this.nozzle.kind)?.label || spec.name;
    const node = this.editor.placeNode({
      ...spec, name: `${label} ${n} (${group})`,
      position: { x: round(p.x), y: round(p.y), z: round(p.z) },
      props: { ...spec.props, engineering: { ...(spec.props?.engineering || {}), placedOn: "object", support: "none", mountHeightM: round(p.y), jetHeightM: Number(this.nozzle.jetHeightM) || NOZZLE_DEFAULTS.jetHeightM, ...aim } },
    }, { groupId: group, groupName: group });
    if (node) { this.placed++; this._emit(); }
    return node;
  }

  /**
   * The nozzles put on an object with this tool (engineering.placedOn = "object"), with the numbers the panel edits:
   * [{ id, name, group, kind, height, jetHeightM, aimDeg, aimAzimuthDeg }].
   */
  objectNozzles() {
    const graph = this.editor?.graph, type = this.nozzleSpec?.(NOZZLE_DEFAULTS.kind)?.type, out = [];
    if (!graph?.nodes || !type) return out;
    for (const node of graph.nodes.values()) {
      const e = node.props?.engineering || {};
      if (node.type !== type || e.placedOn !== "object") continue;
      out.push({ id: node.id, name: node.name, group: graph.get(node.parentId)?.name || "", kind: node.props.nozzleType || "",
        height: Number(e.mountHeightM), jetHeightM: Number(e.jetHeightM) || 0, aimDeg: Number(e.aimDeg) || 0, aimAzimuthDeg: Number(e.aimAzimuthDeg) || 0 });
    }
    return out;
  }

  /** Change a nozzle on an object: { name, kind, height, jetHeightM, aimDeg, aimAzimuthDeg }. */
  updateNozzle(id, patch) {
    const ed = this.editor, node = ed?.graph?.get(id); if (!node) return;
    const lim = (k, v) => Math.min(NOZZLE_LIMITS[k][1], Math.max(NOZZLE_LIMITS[k][0], Number(v) || 0));
    if (patch.name !== undefined) ed.setNodeName(id, patch.name);
    let props = node.props;
    if (patch.kind && patch.kind !== props.nozzleType) {
      const next = this.nozzleSpec?.(patch.kind)?.props?.nozzleType;
      if (next) props = { ...props, ...changeNozzleKind(props, next) };
    }
    const eng = { ...(props.engineering || {}) };
    for (const k of ["jetHeightM", "aimDeg", "aimAzimuthDeg"]) if (patch[k] !== undefined) eng[k] = lim(k, patch[k]);
    if (patch.height !== undefined) eng.mountHeightM = lim("height", patch.height);
    ed.setNodeProps(id, { ...props, engineering: eng }, "water-tool");
    if (patch.height !== undefined) ed.setNodeTransform(id, { position: { y: eng.mountHeightM } });
    this._emit();
  }

  removeNozzle(id) {
    const ed = this.editor; if (!ed?.graph?.get(id)) return;
    ed.graph.select([id]); ed.deleteSelection();
    if (this.selectedId === id) this.select(null); else this._emit();
  }

  // ── what is there ────────────────────────────────────────────────────────
  /** Open a flow, a fall or a nozzle on an object in the panel; null for none. */
  select(id) {
    this.selectedId = id || null; this.layer?.setSelected(this.selectedId);
    if (id && this.editor?.graph?.get?.(id)) this.editor.graph.select([id]);          // a nozzle: marked in the view as well
    this._emit();
  }

  /**
   * Change a flow ({name, width, radius, speed, amount, foam, waves}) or a fall / spout
   * ({name, drop, level, flow, speed, side, style, width}). The values carry over to the next one made.
   */
  update(id, patch) {
    const features = this.store.getState().waterFeatures || [];
    let changed = false;
    const next = features.map((f) => {
      if (f?.id !== id) return f;
      if (isFlow(f)) {
        const n = normalizeFlow({ ...f, ...patch }); if (!n) return f;
        changed = true; for (const k of FLOW_KEYS) if (k in patch) this.settings[k] = n[k];
        return n;
      }
      if (isFall(f)) {
        const { width, ...rest } = patch;
        let n = normalizeFall({ ...f, ...rest }); if (!n) return f;
        if (width !== undefined) n = withLipWidth(n, width);
        if ("speed" in rest && !(Number(rest.speed) > 0)) delete n.speed;          // back to the speed the flow gives
        changed = true;
        const keep = n.spout ? this.spoutSettings : this.fallSettings;
        for (const k of ["flow", "style"]) if (k in patch) keep[k] = n[k];
        if (n.spout && width !== undefined) keep.width = Number(width);
        return n;
      }
      if (isRiver(f)) {
        const n = this._riverPatch(f, patch); if (!n) return f;
        changed = true;
        for (const k of ["width", "depth", "speed", "flow"]) if (k in patch && Number.isFinite(Number(patch[k]))) this.riverSettings[k] = Number(patch[k]);
        return n;
      }
      return f;
    });
    if (changed) this._write(next, { label: "Edit water", kind: `edit:${id}:${Object.keys(patch).sort().join()}` });
    this._emit();
  }

  /**
   * A river with a change: { name, width (every point), depth (the water stands that much above the beds clicked),
   * speed, flow, banks, path (points moved or typed; a typed water level moves the bed under it) }.
   * The water never runs uphill afterwards.
   */
  _riverPatch(f, patch) {
    const old = normalizeRiver(f); if (!old) return null;
    const lim = (k, v) => Math.min(RIVER_LIMITS[k][1], Math.max(RIVER_LIMITS[k][0], Number(v)));
    let n = { ...old };
    if (patch.name !== undefined) n.name = String(patch.name);
    if (patch.speed !== undefined && Number.isFinite(Number(patch.speed))) n.speed = lim("speed", patch.speed);
    if (patch.flow !== undefined && Number.isFinite(Number(patch.flow))) n.flow = lim("flow", patch.flow);
    if (patch.banks !== undefined) n.banks = !!patch.banks;
    // how it looks in AquaFlow Render (waterLooks.js): undefined / null = back to the default
    for (const k of [...RIVER_LOOK_KEYS, ...FALL_LOOK_KEYS]) if (k in patch) { if (patch[k] === undefined || patch[k] === null) delete n[k]; else n[k] = patch[k]; }
    let levels = false;
    if (Array.isArray(patch.path)) {
      n.path = patch.path.map((p, i) => {
        const was = old.path[i], q = { ...p };
        if (was && Number.isFinite(was.bed) && Number(q.level) !== was.level && q.bed === was.bed) q.bed = round(Number(q.level) - old.depth);
        return q;
      });
      levels = true;
    }
    if (patch.width !== undefined && Number.isFinite(Number(patch.width))) n.path = n.path.map((p) => ({ ...p, width: round(lim("width", patch.width), 100) }));
    if (patch.depth !== undefined && Number.isFinite(Number(patch.depth))) {
      const depth = lim("depth", patch.depth), dd = depth - old.depth;
      // Points with a clicked bed stand `depth` above it; those of a river written by a script move with the depth.
      n.path = n.path.map((p) => (Number.isFinite(p.bed) ? p : { ...p, level: round(Number(p.level) + dd) }));
      n.depth = depth; levels = true;
    }
    n = normalizeRiver(n); if (!n) return null;
    return levels ? relevel(n) : n;
  }

  /** A step (a fall across the river) after point `index` (0-based), as high as the water drops there; on = false takes it away. */
  setRiverStep(id, index, on = true) {
    const features = this.store.getState().waterFeatures || [];
    this._write(features.map((f) => (f?.id === id && isRiver(f) ? setStep(normalizeRiver(f) || f, index, on) : f)), { label: on ? "Add a step to a river" : "Take a step out of a river" });
    this._emit();
  }

  /** Every drop of more than 0.3 m along a river made a step. */
  setRiverSteps(id, indices) {
    const features = this.store.getState().waterFeatures || [];
    this._write(features.map((f) => {
      if (f?.id !== id || !isRiver(f)) return f;
      let n = normalizeRiver(f) || f; for (const i of indices) n = setStep(n, i, true); return n;
    }), { label: "Add steps to a river" });
    this._emit();
  }

  /** Click a new place for point `index` of a river (on the bed); Esc keeps it where it is. */
  movePoint(id, index) {
    const r = this.rivers().find((f) => f.id === id); if (!r || !r.path[index]) return;
    this.cancel();
    this.drawing = { shape: "move", points: [], id, index };
    this.hover = null;
    this.editor?.beginSurfacePick({
      onPoint: (p, o) => this.point(p, o),
      onMove: (p) => { this.hover = p; this._draft(); },
      onKey: (key) => this.key(key),
      hoverLevel: () => r.path[index].bed ?? r.path[index].level,
    });
    this._draft(); this._emit();
  }

  _moveTo(d, p) {
    const features = this.store.getState().waterFeatures || [], q = this._plan(p);
    const next = features.map((f) => {
      if (f?.id !== d.id || !isRiver(f)) return f;
      const n = normalizeRiver(f); if (!n?.path[d.index]) return f;
      const path = n.path.map((pt, i) => (i === d.index ? { ...pt, x: q.x, y: q.y, bed: q.level, level: round(q.level + n.depth) } : pt));
      return relevel({ ...n, path });
    });
    this._end();
    this._write(next, { label: "Move a point of a river" });
    this.select(d.id);
  }

  /** Make a stream run the other way, or a waterfall pour to the other side. */
  reverse(id) {
    const features = this.store.getState().waterFeatures || [];
    this._write(features.map((f) => {
      if (f?.id !== id) return f;
      if (isFlow(f)) return reverseFlow(normalizeFlow(f) || f);
      if (isFall(f)) { const n = normalizeFall(f); return n ? { ...n, side: n.side === "right" ? "left" : "right" } : f; }
      return f;
    }), { label: "Turn water round" });
    this._emit();
  }

  remove(id) {
    const features = this.store.getState().waterFeatures || [];
    this._write(features.filter((f) => !((isFlow(f) || isFall(f) || isRiver(f)) && f.id === id)), { label: "Delete water" });
    if (this.selectedId === id) this.select(null); else this._emit();
  }

  dispose() { this._end(); this.layer?.setSelected(null); this._listeners.clear(); this.editor = null; this.layer = null; }
}
