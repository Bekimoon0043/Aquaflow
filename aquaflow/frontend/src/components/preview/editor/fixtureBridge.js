/**
 * fixtureBridge.js — keeps the scene graph and the renderer talking.
 *
 * The SceneGraph owns layout; FountainScene draws it. This module is the only place that
 * translates between them, so there is exactly one definition of "what a nozzle node
 * means to the renderer" and the two can never drift.
 *
 * It also imports an existing design (the flat nozzle array the Engineering Designer has
 * always produced) into a graph, so switching the preview into a workspace does not
 * orphan any project already on disk.
 *
 * Pure — no three.js — so the mapping is unit-testable.
 */

import { NODE_TYPES, compose, invertAffine, multiply } from "./sceneGraph";
import { shapeOf } from "../shapes";
import { playFeatureOf, playFixtures, isPlayFixture } from "../../../engineering/waterPark/playFeature.js";
import { landscapeOf } from "../../../engineering/waterPark/terrain.js";
import { equipmentAssetForEngineeringType } from "../equipmentAssets";
import { classifyFixtureType, resolveFixtureType, lightConfigOf } from "../../../hooks/fixtureTypeMap";
import { FIXTURE_LIBRARY } from "../../../data/fixtureLibrary";
import { engineeringToWorld, worldToEngineering } from "../../../engineering/geometryContract";
import { aimedEngineering } from "../../../engineering/jetAim";

const R2D = 180 / Math.PI;
// A plan rotation runs from +x toward +y (= world +z); a turn about the 3D up axis runs the other way.
const flip = deg => (deg ? -deg : 0);

/** Reuse persisted group IDs so hierarchy references remain stable across saves. */
function ensureGroup(graph, groups, groupId) {
  if (!groupId) return undefined;
  if (groups.has(groupId)) return groups.get(groupId).id;
  const existing = graph.get(String(groupId));
  const group = existing?.type === NODE_TYPES.GROUP
    ? existing
    : graph.add({
      // Avoid overwriting a malformed project where a fixture already owns this ID.
      id: existing ? undefined : String(groupId),
      type: NODE_TYPES.GROUP,
      name: String(groupId),
    });
  groups.set(groupId, group);
  return group.id;
}

/** Put a plain (unturned, unscaled) group at the middle of its children; they stay where they are in the world. */
function recentreGroup(graph, g) {
  const t = g?.transform;
  if (!t || t.rotation.x || t.rotation.y || t.rotation.z || (t.scale ?? 1) !== 1 || graph.get(g.parentId)) return;
  const kids = g.childIds.map(id => graph.worldPosition(id));
  if (!kids.length) return;
  const c = kids.reduce((a, p) => ({ x: a.x + p.x, y: a.y + p.y, z: a.z + p.z }), { x: 0, y: 0, z: 0 });
  c.x /= kids.length; c.y /= kids.length; c.z /= kids.length;
  // Order matters. reparent() preserves world position, so detach the children FIRST,
  // then move the group, then reattach. Moving the group while they are still attached
  // would drag them along and the "preserved" world position captured afterwards would
  // already be the shifted one.
  const children = [...g.childIds];
  for (const id of children) graph.reparent(id, null);
  graph.setTransform(g.id, { position: c });
  for (const id of children) graph.reparent(id, g.id);
}

/**
 * A node's place, turn and scale in the world. A model inside a group is saved with these: the
 * project keeps no transform for a group (it is rebuilt plain when the project opens), so the
 * model's own numbers inside the group would put it somewhere else.
 */
function worldTransform(graph, id) { return transformOfMatrix(graph.worldMatrix(id)); }

/** Place, turn (Euler XYZ, degrees) and scale of an affine matrix (row-major 4 × 4, as the scene graph composes it). */
export function transformOfMatrix(m) {
  const r = (v) => Math.round(v * 1e9) / 1e9;
  let sx = Math.hypot(m[0], m[4], m[8]), sy = Math.hypot(m[1], m[5], m[9]), sz = Math.hypot(m[2], m[6], m[10]);
  const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]);
  if (det < 0) sx = -sx;                                         // a mirrored model stays mirrored
  [sx, sy, sz] = [r(sx), r(sy), r(sz)];
  const p = { x: m[3], y: m[7], z: m[11] }, rot = rotationOfMatrix(m);
  return {
    position: { x: r(p.x), y: r(p.y), z: r(p.z) },
    rotation: { x: r(rot.x), y: r(rot.y), z: r(rot.z) },
    scale: sx === sy && sy === sz ? sx : { x: sx, y: sy, z: sz },
  };
}

/** Extract world Euler XYZ (degrees) from the graph's affine matrix. */
function worldRotation(graph, id) { return rotationOfMatrix(graph.worldMatrix(id)); }

function rotationOfMatrix(m) {
  // Scale lives in the matrix columns. Normalize it out before reading rotation.
  const sx = Math.hypot(m[0], m[4], m[8]) || 1;
  const sy = Math.hypot(m[1], m[5], m[9]) || 1;
  const sz = Math.hypot(m[2], m[6], m[10]) || 1;
  const r00 = m[0] / sx, r10 = m[4] / sx, r20 = m[8] / sx;
  const r11 = m[5] / sy, r21 = m[9] / sy;
  const r12 = m[6] / sz, r22 = m[10] / sz;
  const y = Math.asin(Math.max(-1, Math.min(1, -r20)));
  const cy = Math.cos(y);
  const x = Math.abs(cy) > 1e-6 ? Math.atan2(r21, r22) : Math.atan2(-r12, r11);
  const z = Math.abs(cy) > 1e-6 ? Math.atan2(r10, r00) : 0;
  // The same turn has two spellings: 215° reads as y = -35° with x and z at 180°. The plan keeps
  // only the turn, so take the spelling that is upright.
  if (Math.abs(x) + Math.abs(z) > Math.PI + 1e-6) {
    const back = a => (a > 0 ? a - Math.PI : a + Math.PI);
    return { x: back(x) * R2D, y: back(-y) * R2D, z: back(z) * R2D };
  }
  return { x: x * R2D, y: y * R2D, z: z * R2D };
}

/**
 * Renderer nozzle configs from the graph.
 * World positions are used, so a nozzle inside a rotated group exports where it actually
 * IS, not where its local coordinates say — otherwise grouping would silently break the
 * render.
 */
export function graphToNozzles(graph) {
  if (!graph) return [];
  const out = [];
  for (const node of graph.byType(NODE_TYPES.NOZZLE)) {
    if (!graph.isVisible(node.id)) continue;
    const p = graph.worldPosition(node.id);
    const rot = worldRotation(graph, node.id);
    out.push({
      id: node.id,
      type: node.props.nozzleType || "jet_1d",
      x: p.x,
      z: p.z,
      tiltX: rot.x || 0,
      tiltZ: rot.z || 0,
      rotationY: rot.y || 0,
      groupId: node.parentId || null,
      engineering: aimedEngineering(node.props.engineeringType, node.props.engineering, flip(rot.y)) || null,
      // The same fields the engineering sync sends, so a jet looks the same while it is being turned.
      ...(node.props.engineeringType ? { rotation: flip(rot.y), fixtureType: node.props.engineeringType } : {}),
      ...(Number(node.props.engineering?.jetHeightM) > 0 ? { designHeightM: Number(node.props.engineering.jetHeightM) } : {}),
    });
  }
  return out;
}

/** Renderer light configs from the graph. */
export function graphToLights(graph) {
  if (!graph) return [];
  const out = [];
  for (const node of graph.byType(NODE_TYPES.LIGHT)) {
    if (!graph.isVisible(node.id)) continue;
    const p = graph.worldPosition(node.id);
    // A light carrying engineering data (aim, height, lumens, beams) is drawn exactly as the synced
    // view draws it (fixtureTypeMap.lightConfigOf); the editor's own colour/level/reach win.
    const engineering = node.props.engineering || null;
    const base = engineering
      ? lightConfigOf({ id: node.id, type: node.props.engineeringType || "light_uw_rgb_18w", color: node.props.color, engineering }, p.x, p.z)
      : {};
    out.push({
      ...base,
      id: node.id,
      x: p.x,
      z: p.z,
      // A light put on an object sits where its node is (the gizmo may have moved it).
      ...(engineering?.placedOn === "object" ? { mountHeightM: Math.max(0, p.y) } : {}),
      color: node.props.color || "#3aa0ff",
      intensity: node.props.intensity ?? (engineering ? base.intensity : 0.8),
      radius: node.props.radius ?? (engineering ? base.radius : 6),
    });
  }
  return out;
}

/**
 * Import a flat design (nozzles and lights as the Engineering Designer emits them) into
 * a graph, preserving any groupId as a real parent group.
 *
 * @param {SceneGraph} graph  target graph, mutated in place
 * @param {object} design     { nozzles?: [], lights?: [] }
 */
export function importDesign(graph, design) {
  if (!graph || !design) return { nozzles: 0, lights: 0, groups: 0 };
  const groups = new Map();
  let nozzles = 0, lights = 0;

  const groupFor = (groupId) => {
    return ensureGroup(graph, groups, groupId);
  };

  for (const n of design.nozzles || []) {
    graph.add({
      id: n.id,
      name: n.name || n.id || "Nozzle",
      type: NODE_TYPES.NOZZLE,
      parentId: groupFor(n.groupId),
      // The legacy format is 2D: it carries x and either z or y for the ground plane.
      position: { x: n.x ?? 0, y: 0, z: n.z ?? n.y ?? 0 },
      rotation: { x: n.tiltX || 0, y: n.rotationY || 0, z: n.tiltZ || 0 },
      props: {
        nozzleType: n.type || n.nozzleType || "jet_1d",
        engineering: n.engineering || null,
      },
    });
    nozzles++;
  }

  for (const l of design.lights || []) {
    graph.add({
      id: l.id,
      name: l.name || l.id || "Light",
      type: NODE_TYPES.LIGHT,
      position: { x: l.x ?? 0, y: l.y ?? 0, z: l.z ?? 0 },
      props: {
        color: l.color || "#3aa0ff",
        intensity: l.intensity ?? 0.8,
        radius: l.radius ?? 6,
      },
    });
    lights++;
  }

  // Re-centre each imported group on its children so rotating it behaves sensibly.
  for (const g of groups.values()) recentreGroup(graph, g);

  return { nozzles, lights, groups: groups.size };
}

/**
 * Export the graph back to the flat design format, so the workspace round-trips into
 * whatever already consumes an AquaFlow design.
 */
export function exportDesign(graph) {
  return { nozzles: graphToNozzles(graph), lights: graphToLights(graph) };
}

function nodeTypeForFixture(type) {
  const key = String(type || "").toLowerCase();
  if (classifyFixtureType(key) !== "equipment") {
    return resolveFixtureType(key).isLight ? NODE_TYPES.LIGHT : NODE_TYPES.NOZZLE;
  }
  if (key.includes("pump")) return NODE_TYPES.PUMP;
  if (key.includes("valve") || key.includes("solenoid")) return NODE_TYPES.VALVE;
  return NODE_TYPES.DISTRIBUTOR;
}

/** Import the canonical Engineering Designer fixture records into the editable graph. */
export function importEngineeringFixtures(graph, fixtures = [], { center = { cx: 0, cy: 0 } } = {}) {
  if (!graph || !Array.isArray(fixtures)) return 0;
  const groups = new Map();
  const groupFor = (groupId) => {
    return ensureGroup(graph, groups, groupId);
  };

  for (const fixture of fixtures) {
    // A play feature's nozzles are part of it (engineering/waterPark): they move with it and are rebuilt from it.
    if (isPlayFixture(fixture)) continue;
    const type = nodeTypeForFixture(fixture.type);
    const mapped = resolveFixtureType(fixture.type);
    const world = engineeringToWorld(fixture, center);
    graph.add({
      id: fixture.id,
      name: fixture.label || fixture.name || fixture.id || "Fixture",
      type,
      parentId: groupFor(fixture.groupId),
      position: { x: world.x, y: fixture.z ?? 0, z: world.z },
      rotation: {
        x: fixture.tiltX ?? mapped.tiltX ?? 0,
        y: fixture.rotation != null ? flip(Number(fixture.rotation)) : fixture.rotationY ?? 0,
        z: fixture.tiltZ ?? mapped.tiltZ ?? 0,
      },
      visible: fixture.visible !== false,
      locked: fixture.locked,
      props: {
        engineeringType: fixture.type,
        assetId: equipmentAssetForEngineeringType(fixture.type)?.id || null,
        nozzleType: mapped.nozzleType,
        engineering: fixture.engineering || null,
        color: fixture.color || fixture.params?.color || fixture.engineering?.color || mapped.color,
        intensity: fixture.intensity ?? mapped.intensity,
        radius: fixture.radius ?? fixture.engineering?.beamRadiusM,
        zone: fixture.zone,
        symbol: fixture.symbol,
      },
    });
  }
  return fixtures.length;
}

const DEFAULT_ENGINEERING_TYPE = {
  [NODE_TYPES.NOZZLE]: "nozzle_jet_3d",
  [NODE_TYPES.LIGHT]: "light_uw_rgb_18w",
  [NODE_TYPES.PUMP]: "pump",
  [NODE_TYPES.VALVE]: "valve",
  [NODE_TYPES.DISTRIBUTOR]: "distributor",
};

/**
 * Flatten editable graph fixtures back into Engineering Designer records.
 * Existing records are merged by id, preserving hydraulic and manufacturer data.
 */
export function graphToEngineeringFixtures(graph, existingFixtures = [], { center = { cx: 0, cy: 0 } } = {}) {
  if (!graph) return [];
  const existing = new Map((existingFixtures || []).map(fixture => [fixture.id, fixture]));
  const supported = new Set([
    NODE_TYPES.NOZZLE, NODE_TYPES.LIGHT, NODE_TYPES.PUMP,
    NODE_TYPES.VALVE, NODE_TYPES.DISTRIBUTOR,
  ]);
  const fixtures = [];
  for (const node of graph.nodes.values()) {
    if (!supported.has(node.type)) continue;
    const previous = existing.get(node.id) || {};
    const position = graph.worldPosition(node.id);
    const engineeringPosition = worldToEngineering(position, center);
    const rotation = worldRotation(graph, node.id);
    fixtures.push({
      ...previous,
      id: node.id,
      type: node.props.engineeringType || previous.type || DEFAULT_ENGINEERING_TYPE[node.type],
      label: node.name || previous.label || "Fixture",
      x: engineeringPosition.x,
      y: engineeringPosition.y,
      z: engineeringPosition.z,
      rotation: flip(rotation.y),
      tiltX: rotation.x || 0,
      tiltZ: rotation.z || 0,
      // The graph hierarchy is authoritative here. Falling back to the old record
      // would silently undo an explicit Ungroup operation on the next refresh.
      groupId: node.parentId || null,
      zone: node.props.zone ?? previous.zone,
      engineering: node.props.engineering ?? previous.engineering ?? {},
      symbol: node.props.symbol ?? previous.symbol,
      color: node.props.color ?? previous.color,
      visible: node.visible !== false,
      locked: node.locked,
    });
  }
  // The nozzles of the water play equipment, where the equipment stands now.
  fixtures.push(...playFixtures(graphToSiteModels(graph), center, existingFixtures));
  return fixtures;
}

const FIXTURE_NODE_TYPES = new Set([
  NODE_TYPES.NOZZLE, NODE_TYPES.LIGHT, NODE_TYPES.PUMP,
  NODE_TYPES.VALVE, NODE_TYPES.DISTRIBUTOR,
]);

/** A site model the project can keep and draw: a model file (props.assetId), a shape (props.primitive, shapes.js), play equipment or land (props.landscape). */
const isSiteModel = (props) => Boolean(props?.assetId) || Boolean(shapeOf(props)) || Boolean(playFeatureOf(props)) || Boolean(landscapeOf(props));

/** A plain copy of a node's props: the shape and the look are objects of their own in every copy. */
function copyModelProps(props) {
  const out = { ...props };
  // A look that was reset leaves no key behind in the project.
  for (const key of Object.keys(out)) if (out[key] === undefined) delete out[key];
  if (out.primitive && typeof out.primitive === "object") out.primitive = { ...out.primitive };
  if (out.material && typeof out.material === "object") out.material = { ...out.material };
  if (out.landscape && typeof out.landscape === "object") out.landscape = structuredClone(out.landscape);
  if (out.playFeature && typeof out.playFeature === "object") out.playFeature = { ...out.playFeature, ...(Array.isArray(out.playFeature.colors) ? { colors: [...out.playFeature.colors] } : {}) };
  return out;
}

/**
 * Mark on a group node (props): the project keeps this group's own place, turn and scale, because it or
 * something in it is animated in that frame (animation/objectAnimation.js sets it). Its models are saved
 * with `group` = that transform next to their place in the world, and opening the project puts the group
 * back exactly; every other group is rebuilt plain in the middle of its models, as before.
 */
export const GROUP_FRAME = "keepFrame";

/** World matrix of a group that keeps its frame, set up from the first model record that carries it; else null. */
function groupFrame(graph, groupId, saved, framed) {
  if (framed.has(groupId)) return framed.get(groupId);
  const group = graph.get(groupId);
  if (!saved || typeof saved !== "object" || !group || group.childIds.length || graph.get(group.parentId)) return null;
  group.transform = {
    position: { x: 0, y: 0, z: 0, ...(saved.position || {}) },
    rotation: { x: 0, y: 0, z: 0, ...(saved.rotation || {}) },
    scale: readScale(saved.scale),
  };
  group.props = { ...group.props, [GROUP_FRAME]: true };
  framed.set(groupId, graph.worldMatrix(groupId));
  return framed.get(groupId);
}

/** Import project-owned site models (model files and shapes), recreating their hierarchy first. */
export function importSiteModels(graph, siteModels = []) {
  if (!graph || !Array.isArray(siteModels)) return 0;
  if (!siteModels.some(model => isSiteModel(model?.props))) return 0;
  const groups = new Map(), framed = new Map();                  // framed: group id → its world matrix, for groups that keep their frame
  let count = 0;
  graph.transaction(() => {
    for (const model of siteModels) {
      if (!isSiteModel(model?.props)) continue;
      const groupId = ensureGroup(graph, groups, model.parentId);
      // A group whose own frame the project keeps (objects are animated in it, GROUP_FRAME): the group
      // stands as it was saved and the model takes its numbers inside it, instead of a plain group
      // put in the middle of its models.
      const frame = groupId ? groupFrame(graph, groupId, model.group, framed) : null;
      if (frame) {
        const local = transformOfMatrix(multiply(invertAffine(frame), compose({
          position: model.transform?.position || model.position,
          rotation: model.transform?.rotation || model.rotation,
          scale: readScale(model.transform?.scale ?? model.scale),
        })));
        graph.add({ id: model.id, name: model.name, type: NODE_TYPES.MODEL, parentId: groupId, ...local,
          visible: model.visible, locked: model.locked, props: copyModelProps(model.props) });
        count += 1;
        continue;
      }
      // A saved model stands at its place in the world (graphToSiteModels). It is put there first
      // and joins its group after, so a group that already sits somewhere does not carry it off.
      const node = graph.add({
        id: model.id,
        name: model.name,
        type: NODE_TYPES.MODEL,
        position: model.transform?.position || model.position,
        rotation: model.transform?.rotation || model.rotation,
        scale: readScale(model.transform?.scale ?? model.scale),
        visible: model.visible,
        locked: model.locked,
        props: copyModelProps(model.props),
      });
      if (groupId) graph.reparent(node.id, groupId);
      count += 1;
    }
    // A group that holds models gets its handle in the middle of them, not at the site's origin.
    for (const g of groups.values()) if (!framed.has(g.id)) recentreGroup(graph, g);
  }, "add");
  return count;
}

/**
 * Replace the editable fixture/model portion of an existing graph from Engineering.
 * The SceneGraph instance itself is retained, so the editor, hierarchy and inspector
 * keep their subscriptions. Selection is restored for IDs that still exist.
 */
export function reconcileEngineeringGraph(
  graph,
  { fixtures = [], siteModels = [], center = { cx: 0, cy: 0 } } = {},
) {
  if (!graph) return { fixtures: 0, models: 0 };
  const selected = graph.selected();

  graph.transaction(() => {
    // Remove leaves first. Groups are retained when they still contain unrelated nodes.
    for (const node of [...graph.nodes.values()]) {
      if (FIXTURE_NODE_TYPES.has(node.type) || node.type === NODE_TYPES.MODEL) graph.remove(node.id);
    }
    // Nested groups can become empty from the leaves upward, so repeat until stable.
    let removedEmptyGroup = true;
    while (removedEmptyGroup) {
      removedEmptyGroup = false;
      for (const node of [...graph.nodes.values()]) {
        if (node.type === NODE_TYPES.GROUP && node.childIds.length === 0) {
          graph.remove(node.id);
          removedEmptyGroup = true;
        }
      }
    }

    importEngineeringFixtures(graph, fixtures, { center });
    importSiteModels(graph, siteModels);

    graph.selection = new Set(selected.filter(id => graph.nodes.has(id)));
  }, "external-sync");

  return {
    fixtures: [...graph.nodes.values()].filter(node => FIXTURE_NODE_TYPES.has(node.type)).length,
    models: graph.byType(NODE_TYPES.MODEL).length,
  };
}

/**
 * A stored scale: one number (the same on every side, as older files have it) or { x, y, z }.
 * Anything that is not a size reads as 1, so a damaged file never hides an object.
 */
export function readScale(scale) {
  const one = (v) => { const n = Number(v); return Number.isFinite(n) && n !== 0 ? n : 1; };
  if (scale && typeof scale === "object") {
    const s = { x: one(scale.x), y: one(scale.y), z: one(scale.z) };
    return s.x === s.y && s.y === s.z ? s.x : s;
  }
  return scale === undefined || scale === null ? 1 : one(scale);
}

/** Project-safe records for people, vegetation, buildings, imported GLB assets and shapes. */
export function graphToSiteModels(graph) {
  if (!graph) return [];
  return [...graph.nodes.values()]
    .filter(node => node.type === NODE_TYPES.MODEL && isSiteModel(node.props))
    .map(node => ({
      id: node.id,
      name: node.name,
      type: node.type,
      parentId: node.parentId || null,
      // Project state must not share mutable references with the live graph.
      // Inside a group: the place in the world (the group itself is not kept, see worldTransform).
      transform: graph.get(node.parentId) ? worldTransform(graph, node.id) : {
        position: { ...node.transform.position },
        rotation: { ...node.transform.rotation },
        scale: typeof node.transform.scale === "object"
          ? { ...node.transform.scale }
          : node.transform.scale,
      },
      // The frame of a group that is animated (GROUP_FRAME): kept so the group opens exactly as it stands.
      ...(graph.get(node.parentId)?.props?.[GROUP_FRAME] ? { group: worldTransform(graph, node.parentId) } : {}),
      visible: node.visible,
      locked: node.locked,
      props: copyModelProps(node.props),
    }));
}

/**
 * The fixture palette the Library panel offers. Each entry is a node spec template.
 * Kept as data so the palette and the drop handler cannot disagree.
 */
export const FIXTURE_PALETTE = [
  { key: "jet_1d",   label: "Small jet",    type: NODE_TYPES.NOZZLE, props: { nozzleType: "jet_1d", engineeringType: "nozzle_straight_dn15" } },
  { key: "jet_2d",   label: "Leaning jet",  type: NODE_TYPES.NOZZLE, props: { nozzleType: "jet_2d", engineeringType: "jet_2d" } },
  { key: "jet_3d",   label: "Large jet",    type: NODE_TYPES.NOZZLE, props: { nozzleType: "jet_3d", engineeringType: "nozzle_jet_3d" } },
  ...[["motion_1d", "1D moving nozzle", "motion_nozzle_1d_tilt_motor"], ["motion_2d", "2D moving nozzle", "motion_nozzle_2d_pan_tilt_motor"],
    ["motion_3d", "3D moving nozzle", "motion_nozzle_3d_robotic_module"]].map(([key, label, engineeringType]) => ({ key, label, type: NODE_TYPES.NOZZLE,
    props: { nozzleType: key, engineeringType, engineering: FIXTURE_LIBRARY.find(f => f.key === engineeringType)?.engineering || null } })),
  { key: "geyser",   label: "Geyser",       type: NODE_TYPES.NOZZLE, props: { nozzleType: "geyser", engineeringType: "nozzle_geyser" } },
  { key: "laminar",  label: "Laminar",      type: NODE_TYPES.NOZZLE, props: { nozzleType: "laminar", engineeringType: "nozzle_laminar" } },
  { key: "mist",     label: "Mist",         type: NODE_TYPES.NOZZLE, props: { nozzleType: "mist", engineeringType: "nozzle_mist" } },
  { key: "fan_jet",  label: "Fan jet",      type: NODE_TYPES.NOZZLE, props: { nozzleType: "fan_jet", engineeringType: "nozzle_fan" } },
  { key: "ring",     label: "Ring",         type: NODE_TYPES.NOZZLE, props: { nozzleType: "ring", engineeringType: "nozzle_ring" } },
  { key: "arch",     label: "Arch",         type: NODE_TYPES.NOZZLE, props: { nozzleType: "arch", engineeringType: "nozzle_arch" } },
  { key: "light",    label: "RGB light",    type: NODE_TYPES.LIGHT,  props: { engineeringType: "light_uw_rgb_18w", color: "#3aa0ff", intensity: 0.85, radius: 6 } },
  { key: "pump",     label: "Pump",         type: NODE_TYPES.PUMP,   props: { engineeringType: "pump" } },
  { key: "valve",    label: "Valve",        type: NODE_TYPES.VALVE,  props: { engineeringType: "valve" } },
  { key: "distributor", label: "Distributor", type: NODE_TYPES.DISTRIBUTOR, props: { engineeringType: "distributor" } },
];

const MOTION_KEYS = ["axisCount", "motionAxis", "motionPattern", "angleRangeDeg", "swingRangeDeg", "panRangeDeg", "tiltRangeDeg", "liftStrokeMm", "speedDegSec", "maxSpeedDegS"];
/**
 * Props for a nozzle that changes to another kind. Its own height, valve and pump links stay;
 * the swing data comes with a moving kind and leaves with it.
 */
export function changeNozzleKind(props, nozzleType) {
  const next = FIXTURE_PALETTE.find(f => f.type === NODE_TYPES.NOZZLE && f.props.nozzleType === nozzleType)?.props;
  if (!next) return {};
  const own = Object.fromEntries(Object.entries(props?.engineering || {}).filter(([key]) => !MOTION_KEYS.includes(key)));
  return { nozzleType, engineeringType: next.engineeringType, assetId: equipmentAssetForEngineeringType(next.engineeringType)?.id || null,
    engineering: { ...(next.engineering || {}), ...own } };
}

/** Look up a palette entry and turn it into a node spec ready for SceneEditor.dropAt. */
export function paletteSpec(key, index = 0) {
  const item = FIXTURE_PALETTE.find(f => f.key === key);
  if (!item) return null;
  return {
    type: item.type,
    name: index > 0 ? `${item.label} ${index}` : item.label,
    props: { ...item.props },
  };
}
