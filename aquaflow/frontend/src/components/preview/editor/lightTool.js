/**
 * lightTool.js — lighting design in the 3D view.
 *
 * Put lights anywhere (on the ground, a wall, a roof, a sculpture, a rock, in the water) and aim
 * them by clicking what they should light; change every number afterwards; read the lux on any
 * surface with the meter; see the whole site in false colour (lux view).
 *
 * A light is an ordinary fixture node of the scene graph (type LIGHT) with a catalogue type
 * (engineering/lightDesign.js LIGHT_KINDS), so BOM, DMX addressing and the Programmer see it like
 * any other light; it sits in a group ("Lighting" unless named) that a show pattern is given to.
 * Its design numbers live in props.engineering:
 *   { lightKind, lumens, wattage, beamAngleDeg, beamHeightDeg?, beamSoftness, dimmer, colorTempK?,
 *     lengthM?, rollDeg?, aimDeg, aimAzimuthDeg, mountHeightM, placedOn: "object", support: "none",
 *     attachedTo? }
 * and its colour in props.color. A light clicked onto a site model (a building) remembers it in
 * attachedTo and goes where the model goes (attachments.js, engineering/attachment.js).
 */
import { NODE_TYPES } from "./sceneGraph";
import { parsePhotometry, compactPhotometry, profileOf, validPhotometry } from "../../../engineering/photometry";
import {
  LIGHT_KINDS, LIGHT_LIMITS, LIGHT_DEFAULTS, LUX_TARGETS, lightKind, kindOfFixture, lightSpecOf,
  aimBetween, aimForKind, cctToHex, illuminanceAt, judgeLux, limit, wattsOf, lumensOf,
} from "../../../engineering/lightDesign.js";

export const LIGHT_GROUP = "Lighting";
const round = (v, k = 100) => Math.round(v * k) / k;
const SAME_POINT = 0.05;

export const LIGHT_TOOL_DEFAULTS = { kind: "uplight", group: LIGHT_GROUP, aimModes: {}, colorTempK: 3000, color: cctToHex(3000) };

/** How lights of a kind are aimed when put down: "target" (the next click) or "kind" (up, down, out of the surface). */
export function aimModeFor(settings, kindKey) {
  const own = settings?.aimModes?.[kindKey];
  if (own === "target" || own === "kind") return own;
  if (settings?.aimMode === "target" || settings?.aimMode === "kind") return settings.aimMode;
  return lightKind(kindKey)?.aim === "target" ? "target" : "kind";
}

export class LightTool {
  /**
   * @param editor SceneEditor (beginSurfacePick / endSurfacePick / placeNode / graph), may be attached later
   * @param scene  the 3D view (luxAt, setLuxView, setLightPreview), may be attached later
   * @param layer  WaterFlowLayer of the editing view, used for the aim line and meter marks
   */
  constructor({ editor = null, scene = null, layer = null } = {}) {
    this.editor = editor; this.scene = scene; this.layer = layer;
    this.settings = { ...LIGHT_TOOL_DEFAULTS };
    this.mode = null;            // null | "place" | "aim" | "meter"
    this.pending = null;         // the light waiting for its aim click: { id, at: {x, y, z} }
    this.aimOnly = null;         // re-aiming an existing light: id
    this.hover = null;
    this.selectedId = null;
    this.readings = [];          // lux meter: [{ x, y, z, normal, lux, n }]
    this.placed = 0;
    this.preview = "design";        // lights on as designed while the panel is open (setPreview)
    this.luxView = { on: false, minLux: 1, maxLux: 500 };
    this.shadows = true;
    this.target = null;          // LUX_TARGETS key the meter judges against
    this._listeners = new Set();
  }

  attach({ editor, scene, layer } = {}) {
    if (editor !== undefined) this.editor = editor;
    if (scene !== undefined) this.scene = scene;
    if (layer !== undefined) this.layer = layer;
  }

  subscribe(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }
  _emit() { for (const fn of this._listeners) { try { fn(this); } catch { /* a listener never breaks the tool */ } } }

  // ── placing ──────────────────────────────────────────────────────────────
  /** Settings of the lights to come: { kind, group, aimMode: "target" | "kind", color, colorTempK }. */
  setPlacing(patch) {
    const { aimMode, ...rest } = patch;
    Object.assign(this.settings, rest);
    if (aimMode) this.settings.aimModes = { ...this.settings.aimModes, [this.settings.kind]: aimMode };
    if (patch.colorTempK !== undefined) this.settings.color = cctToHex(patch.colorTempK);
    this._emit();
  }

  /** Start putting lights down (each click one light; with aimMode "target" the next click aims it). */
  start(kind = this.settings.kind) {
    this.cancel();
    if (lightKind(kind)) this.settings.kind = kind;
    this.mode = "place"; this.placed = 0;
    this._pick();
    this._emit();
  }

  /** Re-aim a light: the next click on the scene is what it lights. */
  aim(id) {
    const node = this.editor?.graph?.get(id); if (!node) return;
    this.cancel();
    this.mode = "aim"; this.aimOnly = id;
    const p = this.editor.graph.worldPosition(id);
    this.pending = { id, at: { x: p.x, y: p.y, z: p.z } };
    this._pick(); this._draft(); this._emit();
  }

  /** Lux meter: every click reads the illuminance there. */
  meter() {
    this.cancel();
    this.mode = "meter";
    this._pick(); this._draft(); this._emit();
  }

  _pick() {
    this.editor?.beginSurfacePick({
      onPoint: (p, o) => this.point(p, o),
      onMove: (p) => { this.hover = p; this._draft(); },
      onKey: (key) => this.key(key),
      hoverLevel: () => this.pending?.at?.y ?? 0,
    });
  }

  /** A click on the scene: {x, y, z, normal} in the world frame. */
  point(p) {
    if (!p || !this.mode) return;
    if (this.mode === "meter") { this.read(p); return; }
    if (this.pending) {
      const at = this.pending.at;
      if (Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z) < SAME_POINT) return;
      this.setAim(this.pending.id, aimBetween(at, p));
      this.pending = null;
      if (this.aimOnly) { this.aimOnly = null; this.cancel(); return; }
      this.mode = "place"; this._draft(); this._emit();
      return;
    }
    if (this.mode === "place") this.place(p);
  }

  key(key) {
    if (!this.mode) return false;
    if (key === "Escape" || key === "Enter") { this.cancel(); return true; }
    if ((key === "Backspace" || key === "Delete") && this.mode === "meter") { this.readings.pop(); this._draft(); this._emit(); return true; }
    return false;
  }

  /** Put a light of the current kind on the surface at p. Returns the node, or null. */
  place(p) {
    const ed = this.editor; if (!ed?.placeNode) return null;
    const kind = lightKind(this.settings.kind) || LIGHT_KINDS[0];
    const n = p.normal || { x: 0, y: 1, z: 0 };
    // Off the surface along its normal (a pole stands straight up from the ground).
    const lift = kind.aim === "down" ? { x: 0, y: kind.lift, z: 0 } : { x: n.x * kind.lift, y: n.y * kind.lift, z: n.z * kind.lift };
    const at = { x: round(p.x + lift.x), y: round(Math.max(LIGHT_LIMITS.height[0], p.y + lift.y)), z: round(p.z + lift.z) };
    const group = String(this.settings.group || "").trim() || LIGHT_GROUP;
    const count = (ed.graph?.get?.(group)?.childIds?.length || 0) + 1;
    const aim = aimForKind(kind.key, n);
    // Clicked on a site model: the light sits on it and goes with it.
    const attachedTo = p.nodeId != null ? ed.attachments?.forLight({ ...at, ...aim, rollDeg: 0 }, p.nodeId) || null : null;
    const node = ed.placeNode({
      type: NODE_TYPES.LIGHT,
      name: `${kind.label} ${count} (${group})`,
      position: at,
      props: {
        engineeringType: kind.type,
        color: this.settings.color || LIGHT_TOOL_DEFAULTS.color,
        engineering: {
          lightKind: kind.key, lumens: kind.lumens, wattage: kind.watts, beamAngleDeg: kind.beamDeg,
          ...(kind.beam2Deg ? { beamHeightDeg: kind.beam2Deg } : {}),
          ...(kind.lengthM ? { lengthM: kind.lengthM } : {}),
          beamSoftness: LIGHT_DEFAULTS.softness, dimmer: 1,
          ...(this.settings.colorTempK ? { colorTempK: this.settings.colorTempK } : {}),
          colorMode: "RGBW", dmxChannels: kind.key === "moving" ? 16 : 4,
          placedOn: "object", mountHeightM: Math.max(0, at.y),
          ...(kind.key === "pole" ? { support: "pole", poleBaseM: round(p.y) } : { support: "none" }),
          ...(kind.projector ? { throwRatio: kind.throwRatio, aspect: round(kind.aspect, 1000), projection: { mediaId: this.settings.mediaId || null } } : {}),
          ...aim,
          ...(attachedTo ? { attachedTo } : {}),
        },
      },
    }, { groupId: group, groupName: group });
    if (!node) return null;
    this.placed++;
    if (aimModeFor(this.settings, kind.key) === "target") this.pending = { id: node.id, at };
    this._draft(); this._emit();
    return node;
  }

  setAim(id, { aimDeg, aimAzimuthDeg }) { this.update(id, { aimDeg, aimAzimuthDeg }); }

  cancel() {
    const was = !!this.mode;
    this.mode = null; this.pending = null; this.aimOnly = null; this.hover = null;
    this.editor?.endSurfacePick?.();
    this.layer?.setDraft(null);
    if (was) this._emit();
  }

  _draft() {
    if (!this.layer) return;
    if (this.mode === "meter") { this.layer.setDraft({ shape: "marks", points: this.readings.map((r) => ({ x: r.x, y: r.y, z: r.z })), hover: null }); return; }
    if (this.pending) { this.layer.setDraft({ shape: "aim", points: [this.pending.at], hover: this.hover }); return; }
    this.layer.setDraft(this.mode === "place" && this.hover ? { shape: "nozzle", points: [], hover: this.hover } : null);
  }

  // ── lux ──────────────────────────────────────────────────────────────────
  /** Read the lux at p (world, with its surface normal); kept in the list of readings. */
  read(p) {
    const r = this.luxAt(p, p.normal || null);
    const reading = { x: round(p.x), y: round(p.y), z: round(p.z), normal: p.normal || null, lux: r.lux, n: this.readings.length + 1 };
    this.readings.push(reading);
    this._draft(); this._emit();
    return reading;
  }

  luxAt(p, n) {
    if (this.scene?.luxAt) return this.scene.luxAt(p, n);
    return illuminanceAt([], p, n);
  }

  /** Read every kept point again (after lights changed). */
  refreshReadings() {
    for (const r of this.readings) r.lux = this.luxAt(r, r.normal).lux;
    this._emit();
  }

  clearReadings() { this.readings = []; this._draft(); this._emit(); }

  /** The meter's target band (LUX_TARGETS key or null) and how a reading sits against it. */
  setTarget(key) { this.target = LUX_TARGETS.find((t) => t.key === key) ? key : null; this._emit(); }
  targetBand() { return LUX_TARGETS.find((t) => t.key === this.target) || null; }
  judge(lux) { return judgeLux(lux, this.targetBand()); }

  /** "design": every light on at its own colour and dimmer; "show": they follow the show. */
  setPreview(mode) {
    this.preview = mode === "design" ? "design" : "show";
    this.scene?.setLightPreview?.(this.preview);
    this._emit();
  }

  /** Lux view: { on, minLux, maxLux }. */
  setLuxView(patch) {
    this.luxView = { ...this.luxView, ...patch };
    this.luxView.maxLux = limit("luxMax", this.luxView.maxLux);
    this.luxView.minLux = Math.min(this.luxView.maxLux / 2, limit("luxMax", this.luxView.minLux));
    this.scene?.setLuxView?.(this.luxView.on ? this.luxView : null);
    this._emit();
  }

  // ── the lights in the project ────────────────────────────────────────────
  /**
   * Every light of the scene with the numbers the panel edits:
   * [{ id, name, group, kind, color, height, aimDeg, aimAzimuthDeg, lumens, watts, beamDeg, beam2Deg,
   *    softness, dimmer, colorTempK, lengthM, rollDeg, designed }]  (designed = put down with this tool)
   */
  lights() {
    const graph = this.editor?.graph, out = [];
    if (!graph?.nodes) return out;
    for (const node of graph.nodes.values()) {
      if (node.type !== NODE_TYPES.LIGHT) continue;
      const e = node.props?.engineering || {};
      const fixture = { type: node.props?.engineeringType, engineering: e };
      const spec = lightSpecOf(fixture);
      const p = graph.worldPosition(node.id);
      out.push({
        id: node.id, name: node.name, group: graph.get(node.parentId)?.name || "", kind: kindOfFixture(fixture),
        color: node.props?.color || "#ffffff", height: round(p.y), x: round(p.x), z: round(p.z),
        aimDeg: Number(e.aimDeg) || 0, aimAzimuthDeg: Number(e.aimAzimuthDeg) || 0,
        lumens: spec.lumens, watts: spec.watts, beamDeg: spec.beamDeg, beam2Deg: spec.beam2Deg,
        softness: spec.softness, dimmer: spec.dimmer, colorTempK: spec.colorTempK, lengthM: spec.lengthM, rollDeg: spec.rollDeg,
        designed: e.placedOn === "object" && !!e.lightKind,
        photometry: spec.photometry || null, profile: spec.photometry ? profileOf(spec.photometry) : null,
        ...(spec.projector ? { projector: true, throwRatio: spec.throwRatio, aspect: spec.aspect, mediaId: spec.mediaId } : {}),
      });
    }
    return out;
  }

  /** Count, watts and lumens of every light in the scene. */
  totals() {
    let count = 0, watts = 0, lumens = 0;
    for (const node of this.editor?.graph?.nodes?.values?.() || []) {
      if (node.type !== NODE_TYPES.LIGHT) continue;
      const f = { type: node.props?.engineeringType, engineering: node.props?.engineering || {} };
      count++; watts += wattsOf(f) || (lightKind(kindOfFixture(f))?.watts || 0); lumens += lumensOf(f);
    }
    return { count, watts: Math.round(watts), lumens: Math.round(lumens), lmPerW: watts > 0 ? Math.round(lumens / watts) : 0 };
  }

  /**
   * Change a light: { name, kind, color, colorTempK, lumens, watts, beamDeg, beam2Deg (null = round),
   * softness, dimmer, aimDeg, aimAzimuthDeg, height, lengthM, rollDeg }.
   */
  update(id, patch) {
    const ed = this.editor, node = ed?.graph?.get(id); if (!node) return;
    if (patch.name !== undefined) ed.setNodeName(id, patch.name);
    let props = { ...node.props };
    const eng = { ...(props.engineering || {}) };
    if (patch.kind && lightKind(patch.kind) && patch.kind !== eng.lightKind) {
      // A new kind brings its own catalogue fixture, flux, beams and length.
      const k = lightKind(patch.kind);
      props.engineeringType = k.type;
      Object.assign(eng, { lightKind: k.key, lumens: k.lumens, wattage: k.watts, beamAngleDeg: k.beamDeg });
      if (k.beam2Deg) eng.beamHeightDeg = k.beam2Deg; else delete eng.beamHeightDeg;
      if (k.lengthM) eng.lengthM = k.lengthM; else delete eng.lengthM;
      eng.dmxChannels = k.key === "moving" ? 16 : 4;
      if (k.projector) { eng.throwRatio = k.throwRatio; eng.aspect = round(k.aspect, 1000); eng.projection = { mediaId: null, ...(eng.projection || {}) }; }
      else { delete eng.throwRatio; delete eng.aspect; delete eng.projection; }
    }
    // Measured light (IES / LDT): the file sets the beam; its flux becomes the lumens (which then scale it).
    if (patch.photometry !== undefined) {
      const ph = patch.photometry && validPhotometry(patch.photometry) ? compactPhotometry(patch.photometry) : null;
      if (ph) {
        eng.photometry = ph;
        const prof = profileOf(ph);
        if (prof && patch.lumens === undefined) eng.lumens = Math.round(prof.lumens);
        if (ph.watts && patch.watts === undefined) eng.wattage = ph.watts;
      } else delete eng.photometry;
    }
    if (patch.throwRatio !== undefined) eng.throwRatio = round(limit("throwRatio", patch.throwRatio), 1000);
    if (patch.aspect !== undefined) eng.aspect = round(limit("aspect", patch.aspect), 1000);
    if (patch.mediaId !== undefined) eng.projection = { ...(eng.projection || {}), mediaId: patch.mediaId || null };
    if (patch.colorTempK !== undefined) {
      if (patch.colorTempK) { eng.colorTempK = limit("colorTempK", patch.colorTempK); props.color = cctToHex(eng.colorTempK); }
      else delete eng.colorTempK;
    }
    if (patch.color !== undefined) { props.color = String(patch.color); delete eng.colorTempK; }
    const set = (key, field, lim = key) => { if (patch[key] !== undefined) eng[field] = round(limit(lim, patch[key]), 1000); };
    set("lumens", "lumens"); set("watts", "wattage"); set("beamDeg", "beamAngleDeg"); set("softness", "beamSoftness");
    set("dimmer", "dimmer"); set("aimDeg", "aimDeg"); set("aimAzimuthDeg", "aimAzimuthDeg"); set("lengthM", "lengthM"); set("rollDeg", "rollDeg", "aimAzimuthDeg");
    if (patch.beam2Deg !== undefined) { if (patch.beam2Deg) eng.beamHeightDeg = round(limit("beam2Deg", patch.beam2Deg), 1000); else delete eng.beamHeightDeg; }
    if (patch.height !== undefined) eng.mountHeightM = Math.max(0, round(limit("height", patch.height)));
    if (eng.aimDeg === undefined) Object.assign(eng, { aimDeg: 0, aimAzimuthDeg: 0 });
    props.engineering = eng;
    ed.setNodeProps(id, props, "light-tool");
    if (patch.height !== undefined) ed.setNodeTransform(id, { position: { y: round(limit("height", patch.height)) } });
    if (this.readings.length) this.refreshReadings(); else this._emit();
  }

  /**
   * Read an IES (.ies) or EULUMDAT (.ldt) file into a light: { ok: true, name, lumens, beamDeg } or { ok: false, error }.
   * text: the file's text; fileName: its name.
   */
  loadPhotometry(id, text, fileName = "") {
    try {
      const ph = parsePhotometry(text, fileName), prof = profileOf(ph);
      if (!prof) return { ok: false, error: "The file has no light in it (every value is 0)." };
      this.update(id, { photometry: ph });
      return { ok: true, name: ph.name, lumens: Math.round(prof.lumens), beamDeg: prof.beamDeg, fieldDeg: prof.fieldDeg };
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  }

  /** Shadows of the design lights on or off (view and lux meter). */
  setShadows(on) {
    this.shadows = !!on;
    this.scene?.setLightShadows?.(this.shadows);
    if (this.readings.length) this.refreshReadings(); else this._emit();
  }

  remove(id) {
    const ed = this.editor; if (!ed?.graph?.get(id)) return;
    ed.graph.select([id]); ed.deleteSelection();
    if (this.selectedId === id) this.selectedId = null;
    this._emit();
  }

  // ── on a site model ──────────────────────────────────────────────────────
  /** The site model a light sits on: { id, name }, or null when it is free. */
  attachedTo(id) { return this.editor?.attachments?.lightModel(id) || null; }

  _setAttachment(id, attachedTo) {
    const ed = this.editor, node = ed?.graph?.get(id); if (!node) return;
    const { attachedTo: _old, ...eng } = node.props?.engineering || {};
    ed.setNodeProps(id, { engineering: attachedTo ? { ...eng, attachedTo } : eng }, "attach");
    this._emit();
  }

  /** Take a light off its model: it stays where it is and no longer goes with the model. */
  detach(id) { this._setAttachment(id, null); }

  /** Put a free light on the site model nearest to it: { ok: true, name } or { ok: false, error }. */
  attachNearest(id) {
    const ed = this.editor, node = ed?.graph?.get(id), att = ed?.attachments;
    if (!node || !att) return { ok: false, error: "This light cannot be put on a model here." };
    const pose = att.lightPose(node);
    const hit = ed.nearestModel?.(pose) || null;
    const attachedTo = hit && att.forLight(pose, hit.nodeId);
    if (!attachedTo) return { ok: false, error: "No model within 6 m of this light." };
    this._setAttachment(id, attachedTo);
    return { ok: true, name: this.attachedTo(id)?.name || "" };
  }

  /** The light shown in the panel: the one chosen here, else the one light selected in the view. */
  currentId() {
    const g = this.editor?.graph;
    const sel = g?.selected?.() || [];
    const one = sel.length === 1 ? g.get(sel[0]?.id ?? sel[0]) : null;
    if (one?.type === NODE_TYPES.LIGHT) return one.id;
    return this.selectedId && g?.get?.(this.selectedId) ? this.selectedId : null;
  }

  /** Open a light in the panel (and mark it in the view); null for none. */
  select(id) {
    this.selectedId = id || null;
    if (id && this.editor?.graph?.get?.(id)) this.editor.graph.select([id]);
    else if (!id) this.editor?.graph?.clearSelection?.();
    this._emit();
  }

  dispose() { this.cancel(); this._listeners.clear(); }
}
