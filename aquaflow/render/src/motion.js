/**
 * motion.js — moving objects in AquaFlow Render.
 *
 * The Studio animates placed models, shapes and groups with object tracks (engineering.object_tracks, the Studio's
 * components/preview/animation/objectTrack.js) and plays the clips of model files (props.clip, modelClips.js). Both are
 * functions of the SHOW time, and both are played by the Studio's own ModelLayer, which this program draws its models
 * with (project.js). So a film frame and a still at time t show every object exactly where the Studio shows it at t.
 *
 * What is drawn from the models once a scene is drawn again when they move (RenderEngine.modelsMoved): the sun's shadow
 * map, the shadow maps of the design lights, the glass panes, and — only while a moving model stands in or at the water —
 * the waterline maps (foam collar, wet stone, the bed under the water).
 *
 * Not carried: lights, LED screens and facade elements put on a moving model stay where the project saved them, water
 * drawn over a moving model stays where it was laid, and a moving object is sharp in a frame (the shutter blurs the
 * camera's movement, not the objects').
 */
import * as THREE from "three";

/** Give the layer the project's tracks before its models are placed: they are placed at show time 0. */
export function useObjectTracks(layer, tracks) {
  const has = tracks && typeof tracks === "object" && Object.keys(tracks).length > 0;
  layer.setTracks(has ? tracks : null);
  return has ? Object.keys(tracks).length : 0;
}

const states = new WeakMap(), box = new THREE.Box3();

/** True when a drawn model stands over the water's box (x, z, width, depth) of the waterline maps. */
function atWater(layer, ids, water) {
  if (!water || !(water.z > 0)) return false;
  for (const [id, entry] of layer.instances) {
    if (ids && !ids.has(id)) continue;
    box.setFromObject(entry.object);
    if (!box.isEmpty() && box.max.x >= water.x && box.min.x <= water.x + water.z && box.max.z >= water.y && box.min.z <= water.y + water.w) return true;
  }
  return false;
}

/**
 * Put the project's models at show time t and tell the engine when something stands elsewhere. Call before every frame
 * and still. A project without tracks and without model clips returns at once: nothing is done, nothing is drawn again.
 * Returns true when models moved.
 */
export function poseModels(project, engine, t) {
  const layer = project?.layer;
  if (!layer || (!layer.tracks && !layer.clipCount && !layer.playMovers)) return false;
  let s = states.get(layer);
  if (!s) { s = { t: null, wet: true, ids: null }; states.set(layer, s); layer.onPosed = (ids) => { s.ids = ids; }; }
  const before = layer.posedRevision; s.ids = null;
  layer.advance(0, t);
  // Spinning heads and tipping buckets of water play equipment move like a model's clip: every new time.
  const playing = (layer.clipCount > 0 || layer.playMovers > 0) && s.t !== t, moved = layer.posedRevision !== before;
  s.t = t;
  if (!moved && !playing) return false;
  layer.root.updateMatrixWorld(true);
  // The waterline maps cost three draws of the site: only while a mover is at the water (and once more when it left).
  let ids = null;
  if (!playing && s.ids && layer.graph) { ids = new Set(); const walk = (id) => { const n = layer.graph.get(id); if (!n || ids.has(id)) return; ids.add(id); n.childIds.forEach(walk); }; s.ids.forEach(walk); }
  const wet = atWater(layer, ids, engine?.contact?.box);
  engine?.modelsMoved?.({ contact: wet || s.wet });
  s.wet = wet;
  return true;
}
