/**
 * animation/objectAnimator.js — puts the scene graph at a show time.
 *
 * Pure (no three.js): applyObjectTracks() writes the pose of every animated node at time t into the
 * graph's own transforms, without a change event (it is no edit: nothing is saved, nothing is undone).
 * Everything that reads the graph then agrees: the drawn models (ModelLayer), the editor's handles and
 * gizmo, a group's children, what is attached to a model. A channel no key carries is left as it is,
 * so the node's own transform is its pose where the track says nothing.
 *
 * One implementation for the classic 3D view, the Studio look, the film bake and AquaFlow Render: they
 * all draw models through ModelLayer, which calls this.
 */
import { sampleObjectTrack } from "./objectTrack";

const sameV = (a, b) => a && b && a.x === b.x && a.y === b.y && a.z === b.z;
const sameS = (a, b) => (typeof a === "object" && a && typeof b === "object" && b ? sameV(a, b) : a === b);

/**
 * @param graph   SceneGraph
 * @param tracks  { [node id]: track } (objectTrack.js)
 * @param t       show time, seconds
 * @param skip    (id) → true for nodes to leave alone (being dragged)
 * @returns ids of the nodes whose transform changed
 */
export function applyObjectTracks(graph, tracks, t, { skip = null } = {}) {
  const changed = [];
  if (!graph || !tracks) return changed;
  for (const id in tracks) {
    const node = graph.get(id);
    if (!node || (skip && skip(id))) continue;
    const s = sampleObjectTrack(tracks[id], t);
    if (!s) continue;
    const tr = node.transform;
    let moved = false;
    if (s.position && !sameV(s.position, tr.position)) { tr.position = s.position; moved = true; }
    let rotation = s.rotation || null;
    if (s.heading !== undefined) rotation = { ...(rotation || tr.rotation), y: s.heading };
    if (rotation && !sameV(rotation, tr.rotation)) { tr.rotation = rotation; moved = true; }
    if (s.scale !== undefined && !sameS(s.scale, tr.scale)) { tr.scale = s.scale; moved = true; }
    if (moved) changed.push(id);
  }
  return changed;
}

/** The nodes that stand elsewhere when `ids` moved: they and everything under them. */
export function withDescendants(graph, ids) {
  const out = new Set();
  const walk = (id) => { if (out.has(id)) return; const n = graph.get(id); if (!n) return; out.add(id); for (const c of n.childIds) walk(c); };
  for (const id of ids || []) walk(id);
  return out;
}
