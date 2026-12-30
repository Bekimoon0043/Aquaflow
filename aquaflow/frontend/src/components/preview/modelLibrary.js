import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { applyObjectTracks, withDescendants } from "./animation/objectAnimator";
import { clipKey, clipTime, normalizeClip } from "./animation/modelClips";
import { NODE_TYPES } from "./editor/sceneGraph";
import { venueLayout } from "./venueModels";
import { EQUIPMENT_ASSETS } from "./equipmentAssets";
import { IMPORT_ACCEPT, MODEL_EXTENSIONS } from "../../project/modelImportText.js";
import { shapeGeometry, shapeKey, shapeOf, shapeSize } from "./shapes";
import { playFeatureObject, disposePlayFeature } from "./playFeatures";
import { playFeatureOf, playFeatureKey } from "../../engineering/waterPark/playFeature.js";
import { landscapeOf, landscapeKey } from "../../engineering/waterPark/terrain.js";
import { landscapeObject, disposeLandscape } from "./landscape.js";
import { applyMaterialOverride, applyShapeMaterial, materialKey, normalizeMaterial } from "./objectMaterial";

const EQUIPMENT_MODELS = Object.values(EQUIPMENT_ASSETS).map(asset => ({
  id: asset.id, name: asset.name, category: asset.category, height: asset.height, url: asset.file,
}));

export const BUILTIN_MODELS = [
  { id: "venue:person-reading", name: "Person · reading", category: "People", height: 1.76, url: "/models/venue/person_reading.glb" },
  { id: "venue:person-walking", name: "Person · walking", category: "People", height: 1.72, url: "/models/venue/person_walking.glb" },
  { id: "venue:woman-standing", name: "Woman · standing", category: "People", height: 1.68, url: "/models/venue/female_standing.glb" },
  { id: "venue:woman-walking", name: "Woman · walking", category: "People", height: 1.68, url: "/models/venue/female_walking.glb" },
  { id: "venue:man-standing", name: "Man · standing", category: "People", height: 1.75, url: "/models/venue/male_standing.glb" },
  { id: "venue:man-waving", name: "Man · waving", category: "People", height: 1.75, url: "/models/venue/male_standing_waving.glb" },
  { id: "venue:building-small", name: "Textured building · small", category: "Buildings", height: 8, url: "/models/venue/b_small.glb" },
  { id: "venue:building-medium", name: "Textured building · medium", category: "Buildings", height: 11, url: "/models/venue/b_medium.glb" },
  { id: "venue:building-large", name: "Textured building · large", category: "Buildings", height: 14, url: "/models/venue/b_large.glb" },
  { id: "venue:tree-common-1", name: "Textured tree · broad", category: "Landscaping", height: 6.2, url: "/models/venue/tree_common_1.glb" },
  { id: "venue:tree-common-2", name: "Textured tree · tall", category: "Landscaping", height: 7.1, url: "/models/venue/tree_common_2.glb" },
  { id: "venue:tree-common-3", name: "Textured tree · spreading", category: "Landscaping", height: 5.7, url: "/models/venue/tree_common_3.glb" },
  ...EQUIPMENT_MODELS,
];

const DB_NAME = "aquaflow-model-library-v1";
const STORE = "models";
const MAX_BYTES = 60 * 1024 * 1024;
const builtinById = new Map(BUILTIN_MODELS.map(asset => [asset.id, asset]));

function openDB() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error("Local model storage is unavailable in this browser."));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transaction(mode, operation) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = operation(tx.objectStore(STORE));
      let result;
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Model storage transaction was cancelled."));
      tx.oncomplete = () => resolve(result);
    });
  } finally { db.close(); }
}

export function validateGlb(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 28 || buffer.byteLength > MAX_BYTES)
    throw new Error("Choose a self-contained GLB file smaller than 60 MB.");
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2
      || view.getUint32(8, true) !== buffer.byteLength || view.getUint32(16, true) !== 0x4e4f534a)
    throw new Error("This is not a valid glTF 2.0 binary (.glb) file.");
  const jsonLength = view.getUint32(12, true);
  if (20 + jsonLength > buffer.byteLength) throw new Error("The GLB file is incomplete.");
  let json;
  try { json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength))); }
  catch { throw new Error("The GLB metadata could not be read."); }
  if (json.asset?.version !== "2.0") throw new Error("Only glTF 2.0 models are supported.");
  const resources = [...(json.buffers || []), ...(json.images || [])];
  if (resources.some(item => item.uri && !item.uri.startsWith("data:")))
    throw new Error("Export a self-contained GLB from Blender with embedded textures.");
  const unsupported = ["KHR_draco_mesh_compression", "EXT_meshopt_compression", "KHR_texture_basisu"];
  if ((json.extensionsRequired || []).some(extension => unsupported.includes(extension)))
    throw new Error("This GLB uses compressed meshes or textures. Re-export from Blender without mesh/texture compression.");
  return json;
}

export async function importGlb(file) {
  if (!file?.name?.toLowerCase().endsWith(".glb"))
    throw new Error("Export from Blender as glTF Binary (.glb), then select that file.");
  if (file.size > MAX_BYTES) throw new Error("Choose a GLB smaller than 60 MB.");
  const buffer = await file.arrayBuffer();
  validateGlb(buffer);
  const id = `custom:${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`}`;
  const record = { id, name: file.name.replace(/\.glb$/i, ""), category: "Imported", blob: new Blob([buffer], { type: "model/gltf-binary" }) };
  await transaction("readwrite", store => store.put(record));
  return { id, name: record.name, category: record.category };
}

/** File types the import button offers (kept apart from the converters, so the button does not load them). */
export { IMPORT_ACCEPT };

/** glTF extensions a GLB may use and still be kept exactly as it is: material detail and texture placement. */
const PLAIN_GLB = /^KHR_(materials_(?!pbrSpecularGlossiness)\w+|texture_transform)$/;
/** A GLB the 3D view and the renderer read as it is. Packed meshes or pictures, old materials, lights: those go through the converter. */
const plainGlb = (json) => [...(json.extensionsUsed || []), ...(json.extensionsRequired || [])].every((name) => PLAIN_GLB.test(name))
  && !(json.cameras || []).length && (json.images || []).every((image) => !image.mimeType || /^image\/(png|jpeg)$/.test(image.mimeType));

/**
 * In the desktop program: the files next to the chosen model on disk (its folder and the usual
 * textures / maps sub-folders), offered to the converter for pictures that were not picked.
 */
function nearbyFiles(list) {
  const api = globalThis.aquaflow?.modelFiles;
  if (!api?.list || !api?.read) return null;
  const model = list.map((item) => item.file || item).find((file) => typeof File !== "undefined" && file instanceof File && MODEL_EXTENSIONS.some((ext) => file.name.toLowerCase().endsWith(`.${ext}`)));
  if (!model) return null;
  return {
    list: async () => { const answer = await api.list(model); return answer?.ok ? answer.files : []; },
    read: async (names) => { const answer = await api.read(model, names); return answer?.ok ? answer.files : []; },
  };
}

/** Files of a drop, with the folders that were dropped opened: [{ name: "Folder/textures/wall.png", size, arrayBuffer(), file }]. */
export async function filesFromDrop(dataTransfer) {
  const entries = [...(dataTransfer?.items || [])].map((item) => item.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.length) return [...(dataTransfer?.files || [])];
  const out = [];
  const walk = async (entry, path) => {
    if (entry.isFile) {
      const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
      out.push(path ? { name: `${path}${file.name}`, size: file.size, arrayBuffer: () => file.arrayBuffer(), file } : file);
    } else if (entry.isDirectory && out.length < 20000) {
      const reader = entry.createReader();
      for (;;) {
        const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
        if (!batch.length) break;
        for (const child of batch) await walk(child, `${path}${entry.name}/`);
      }
    }
  };
  for (const entry of entries) await walk(entry, "");
  return out;
}

/**
 * Any common 3D file (FBX, OBJ + MTL, DAE, KMZ, 3DS, 3DM, STL, PLY, 3MF, USDZ, glTF, GLB ...) with its
 * pictures, a whole export folder, or a .zip of them: converted to one GLB with the textures inside,
 * then kept like an imported GLB. A plain GLB is kept exactly as it is.
 */
export async function importModelFiles(files, options) {
  const list = [...(files || [])];
  const store = async (glb, name, report) => {
    validateGlb(glb);
    const id = `custom:${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`}`;
    await transaction("readwrite", store => store.put({ id, name, category: "Imported", blob: new Blob([glb], { type: "model/gltf-binary" }) }));
    return { id, name, category: "Imported", report };
  };
  if (list.length === 1 && list[0]?.name?.toLowerCase().endsWith(".glb") && list[0].size <= MAX_BYTES) {
    const buffer = await list[0].arrayBuffer();
    let json = null;
    try { json = validateGlb(buffer); }
    catch (error) { if (!/compressed|self-contained|embedded/i.test(error.message)) throw error; }   // a GLB with outside pictures or compression goes through the converter
    if (json && plainGlb(json)) return store(buffer, list[0].name.replace(/\.glb$/i, ""), { format: "glb", converted: false, materials: (json.materials || []).length, textures: (json.images || []).length, missingTextures: [], ...((json.animations || []).length ? { animations: json.animations.length } : {}) });
  }
  const { convertModelFiles } = await import("../../project/modelImport.js");
  const nearby = nearbyFiles(list);
  let { glb, name, report } = await convertModelFiles(list, { nearby, ...options });
  if (glb.byteLength > MAX_BYTES && !options?.maxTextureSize) {
    // Too large with full size pictures: once more with the pictures at half the limit.
    ({ glb, name, report } = await convertModelFiles(list, { nearby, ...options, maxTextureSize: 2048 }));
    report.notes = [...(report.notes || []), "The pictures were made smaller (2048 pixels at most) to keep the model under 60 MB."];
  }
  if (glb.byteLength > MAX_BYTES) throw new Error(`${name} is ${(glb.byteLength / 1048576).toFixed(0)} MB with its pictures. AquaFlow keeps models up to 60 MB: make the pictures smaller or split the model.`);
  return store(glb, name, { ...report, converted: true });
}

export async function listImportedModels() {
  const records = await transaction("readonly", store => store.getAll());
  return records.map(({ id, name, category }) => ({ id, name, category }));
}

// AF-NEXT-006 — the asset manifest hashes imported GLBs and a .aquapkg restores them on
// another PC under their original id, so site_models keep pointing at the same asset.
export async function getImportedModelRecord(id) {
  if (!id?.startsWith("custom:")) return null;
  return (await transaction("readonly", store => store.get(id))) || null;
}

export async function restoreImportedModel({ id, name, category = "Imported", bytes }) {
  if (!id?.startsWith("custom:")) throw new Error("Only imported (custom:) models can be restored.");
  const buffer = bytes instanceof Uint8Array ? bytes.slice().buffer : bytes;
  if (buffer.byteLength > MAX_BYTES) throw new Error("Choose a GLB smaller than 60 MB.");
  validateGlb(buffer);
  await transaction("readwrite", store => store.put({ id, name: name || id, category, blob: new Blob([buffer], { type: "model/gltf-binary" }) }));
  return { id, name, category };
}

async function assetFor(id) {
  if (builtinById.has(id)) return builtinById.get(id);
  if (!id?.startsWith("custom:")) return null;
  return transaction("readonly", store => store.get(id));
}

/** Default context is editable model nodes, never baked into venue geometry. */
export function defaultVenueModels(pool = {}, quality = "medium") {
  const { audience, landscape, buildings } = venueLayout(pool);
  const low = quality === "low" || quality === "eco";   // eco (AF-NEXT-013) is lighter still
  const peopleCount = low ? 8 : 16;
  const treeCount = low ? 10 : 20;
  const buildingCount = low ? 3 : 6;
  const people = ["venue:person-reading", "venue:woman-standing", "venue:man-standing",
    "venue:person-walking", "venue:woman-walking", "venue:man-waving"];
  const result = [];
  for (let i = 0; i < peopleCount; i++) {
    const angle = Math.PI * 2 * (i + 0.15) / peopleCount;
    const radius = audience + (i % 3 - 1) * 0.7;
    const facing = Math.atan2(-Math.cos(angle), -Math.sin(angle)) * 180 / Math.PI;
    result.push({ id: `venue-person-${i}`, name: `Audience ${i + 1}`, type: NODE_TYPES.MODEL,
      position: { x: Math.cos(angle) * radius, y: 0, z: Math.sin(angle) * radius },
      rotation: { y: facing }, props: { assetId: people[i % people.length] } });
  }
  for (let i = 0; i < buildingCount; i++) {
    const angle = Math.PI * 2 * (i + 0.18) / buildingCount;
    const facing = Math.atan2(-Math.cos(angle), -Math.sin(angle)) * 180 / Math.PI;
    result.push({ id: `venue-building-${i}`, name: `Building ${i + 1}`, type: NODE_TYPES.MODEL,
      position: { x: Math.cos(angle) * buildings, y: 0, z: Math.sin(angle) * buildings },
      rotation: { y: facing },
      props: { assetId: `venue:building-${["small", "medium", "large"][i % 3]}` } });
  }
  for (let i = 0; i < treeCount; i++) {
    // Two loose rings avoid the artificial "trees on a perfect circle" look while
    // keeping the promenade and engineering fixtures clear.
    const jitter = Math.sin((i + 1) * 91.713) * 0.5 + 0.5;
    const angle = Math.PI * 2 * (i + 0.12 + jitter * 0.16) / treeCount;
    const radius = landscape + 0.8 + (i % 2) * 1.6 + jitter * 0.9;
    result.push({ id: `venue-tree-${i}`, name: `Tree ${i + 1}`, type: NODE_TYPES.MODEL,
      position: { x: Math.cos(angle) * radius, y: 0, z: Math.sin(angle) * radius },
      rotation: { y: (angle * 180 / Math.PI + 37 * i) % 360 },
      scale: 0.86 + jitter * 0.28,
      props: { assetId: `venue:tree-common-${(i % 3) + 1}` } });
  }
  return result;
}

/**
 * Low self-light so a model's albedo stays readable at night. A material that already
 * glows in the GLB (lava, LED strips, lit signs: emissive colour or emissive map set)
 * keeps its own glow, and see-through materials (glass, water films) get none, since a
 * glowing film would wash out what is behind it.
 */
export function applyNightFill(T, material, intensity = 0.3) {
  if (!material?.isMeshStandardMaterial) return false;
  const authored = Boolean(material.emissiveMap)
    || (material.emissive && (material.emissive.r > 0 || material.emissive.g > 0 || material.emissive.b > 0));
  if (authored || material.transparent || material.opacity < 1 || material.transmission > 0) return false;
  material.emissive?.copy(material.map ? new T.Color(0xffffff) : material.color);
  if (material.map) material.emissiveMap = material.map;
  material.emissiveIntensity = intensity;
  material.needsUpdate = true;
  return true;
}

const FLOW_MAPS = ["map", "emissiveMap", "normalMap", "roughnessMap", "metalnessMap", "alphaMap"];

/**
 * Flowing surfaces in a model: a material with the custom property `aquaflowFlow: [du, dv]`
 * (glTF material extras; UV units per second) has its textures scrolled so the pattern travels
 * by (du, dv) each second - running water, lava. Returns [du, dv] or null.
 */
export function flowOf(material) {
  const f = material?.userData?.aquaflowFlow;
  if (!Array.isArray(f) || f.length < 2) return null;
  const du = Number(f[0]), dv = Number(f[1]);
  return Number.isFinite(du) && Number.isFinite(dv) && (du || dv) ? [du, dv] : null;
}

/** Scroll a flowing material's textures to time t (seconds). The pattern moves by flow * t. */
export function applyFlow(T, material, flow, t) {
  const frac = (x) => x - Math.floor(x);
  const ox = -frac(flow[0] * t), oy = -frac(flow[1] * t);     // uv' = uv + offset: the pattern moves by +flow * t
  for (const key of FLOW_MAPS) {
    const tex = material[key];
    if (!tex) continue;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.offset.set(ox, oy);
  }
}

/**
 * A copy of a model's material that one object can change. three.js copies userData through JSON,
 * which fails on what a loader may keep there (an animation clip without tracks), so the copy takes
 * the same userData entries (flow, film, lava marks) without that round trip.
 */
function cloneMaterial(source) {
  const data = source.userData;
  source.userData = {};
  try {
    const copy = source.clone();
    copy.userData = { ...data };
    return copy;
  } finally { source.userData = data; }
}

/**
 * GLB instances and simple shapes follow the same scene graph as nozzles and lights.
 * A node with props.assetId is a model file; a "model" node with props.primitive is a shape
 * (shapes.js); props.material is the look set on that one object (objectMaterial.js).
 */
export class ModelLayer {
  constructor(T, scene) {
    this.T = T;
    this.root = new T.Group();
    this.root.name = "Placed 3D models";
    scene.add(this.root);
    this.instances = new Map();
    this.templates = new Map();
    this.revision = 0;
    this.disposed = false;
    this.flows = [];            // { material, flow } of flowing surfaces in the loaded models
    this.flowTime = 0;
    // Movement (animation/): object tracks and the clips of model files, both at SHOW time.
    this.graph = null;          // the graph last synced; poses are written into it (objectAnimator.js)
    this.tracks = null;         // { [node id]: track }, or null when nothing is animated
    this.showTime = 0;
    this.clipCount = 0;         // instances that play a clip of their model file
    this._poseDirty = false;
    this.posedRevision = 0;     // counts the frames in which an animated object moved (hosts refresh what depends on it)
    this.onPosed = null;        // (ids) => … after animated nodes were put at a new time (the editor moves its handles)
    this.suspend = null;        // () => true while poses must not be written (an object is being dragged)
    this.onClips = null;        // (count) => … when the number of models playing a clip changed
    // Water play equipment (playFeatures.js): spinning heads and tipping buckets move with the show.
    this.playMovers = 0;        // play features with moving parts
    this.playLevel = null;      // (fixtureId, t) => 0..1, the show's level of a nozzle; set by the host that plays the show
  }

  /**
   * Advance flowing surfaces (running water) by dt seconds; call once per rendered frame.
   * showTime (s): the show clock of this frame. Animated objects and model clips are put at it; a
   * scene without them does no work here.
   */
  advance(dt, showTime) {
    if (showTime !== undefined) this.setShowTime(showTime);
    if (!this.flows.length) return;
    this.flowTime += Math.max(0, Number(dt) || 0);
    for (const { material, flow } of this.flows) applyFlow(this.T, material, flow, this.flowTime);
  }

  /** The project's object tracks ({ [node id]: track }, animation/objectTrack.js); null or {} = none. */
  setTracks(tracks) {
    const next = tracks && typeof tracks === "object" && Object.keys(tracks).length ? tracks : null;
    if (next === this.tracks) return;
    this.tracks = next;
    this._poseDirty = true;
  }

  /** Ask for the poses to be written again at the next frame (the graph was rebuilt, an edit was undone). */
  invalidatePose() { this._poseDirty = true; }

  /** Put animated objects and model clips at show time t (seconds). Nothing happens while t stands still. */
  setShowTime(t) {
    const time = Number(t) || 0;
    if (time === this.showTime && !this._poseDirty) return;
    this.showTime = time;
    if (this.playMovers) this._playParts();
    if (!this.tracks && !this.clipCount) { this._poseDirty = false; return; }
    if (this.suspend?.()) { this._poseDirty = true; return; }   // written once the drag ends
    this._poseDirty = false;
    this._pose();
    if (this.clipCount) this._playClips();
  }

  /** Spinning heads and tipping buckets of the play features at the show time. */
  _playParts() {
    for (const entry of this.instances.values()) if (entry.play && entry.object.userData.moving) entry.object.userData.animate(this.showTime, this.playLevel);
    this.posedRevision += 1;
  }

  /** Write the tracks' poses into the graph and move the drawn objects that stand elsewhere now. */
  _pose() {
    if (!this.tracks || !this.graph) return;
    const changed = applyObjectTracks(this.graph, this.tracks, this.showTime);
    if (!changed.length) return;
    this.posedRevision += 1;
    for (const id of withDescendants(this.graph, changed)) {
      const entry = this.instances.get(id);
      if (entry) entry.object.matrix.set(...this.graph.worldMatrix(id));
    }
    this.onPosed?.(changed);
  }

  /** Clips of the model file a node shows: [{ name, duration }] (empty while it loads or when it has none). */
  clipsOf(nodeId) {
    return (this.instances.get(nodeId)?.clips || []).map((clip) => ({ name: clip.name, duration: clip.duration }));
  }

  /** The clip a node plays (props.clip, animation/modelClips.js): started, changed or stopped. */
  _applyClip(entry, clip) {
    if (!entry.clips?.length) return;
    const key = clipKey(clip);
    if (entry.clipKey === key) return;
    entry.clipKey = key;
    const state = normalizeClip(clip, entry.clips.map((c) => c.name));
    const source = state.play ? entry.clips.find((c) => c.name === state.name) || entry.clips[0] : null;
    if (entry.action && entry.action.getClip() !== source) { entry.mixer.stopAllAction(); entry.action = null; this.clipCount -= 1; }
    if (source && !entry.action) {
      entry.mixer = entry.mixer || new this.T.AnimationMixer(entry.object);
      entry.action = entry.mixer.clipAction(source);
      entry.action.play();
      this.clipCount += 1;
    }
    entry.clipState = state;
    entry.clipAt = null;
    this._poseDirty = true;
    this.onClips?.(this.clipCount);
  }

  /** Every playing clip at the show time: time inside the clip = clipTime(settings, length, show time). */
  _playClips() {
    for (const entry of this.instances.values()) {
      if (!entry.action) continue;
      const length = entry.action.getClip().duration;
      const at = clipTime(entry.clipState, length, this.showTime);
      if (at === entry.clipAt) continue;
      entry.clipAt = at;
      // Just short of the end: the mixer would wrap the very last instant of a clip back to its first frame.
      entry.action.time = Math.min(at, length - 1e-5);
      entry.mixer.update(0);
    }
  }

  async template(id) {
    if (!this.templates.has(id)) this.templates.set(id, this._loadTemplate(id));
    return this.templates.get(id);
  }

  async _loadTemplate(id) {
    const asset = await assetFor(id);
    if (!asset) throw new Error(`Model asset not found: ${id}`);
    const loader = new GLTFLoader();
    const gltf = asset.url ? await loader.loadAsync(asset.url)
      : await loader.parseAsync(await asset.blob.arrayBuffer(), "");
    const scene = gltf.scene;
    const box = new this.T.Box3().setFromObject(scene);
    const actualHeight = box.getSize(new this.T.Vector3()).y;
    if (!Number.isFinite(actualHeight) || actualHeight <= 0) throw new Error(`Model is empty: ${asset.name}`);
    const scale = asset.height ? asset.height / actualHeight : 1;
    const wrapper = new this.T.Group();
    // The file's animation clips stay with the model; a model with a skeleton is copied bone by bone.
    wrapper.animations = (gltf.animations || []).filter((clip) => clip?.tracks?.length && clip.duration > 0);
    scene.traverse(object => { if (object.isSkinnedMesh) wrapper.skinned = true; });
    scene.scale.setScalar(scale);
    scene.position.y = -box.min.y * scale;
    wrapper.add(scene);
    // Low ambient fill preserves readable albedo at night, without adding lights
    // that would flatten the water. Preserve the original PBR maps and materials.
    scene.traverse(object => {
      if (!object.isMesh) return;
      object.castShadow = true;
      object.receiveShadow = true;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        applyNightFill(this.T, material, asset.category === "Buildings" ? 0.5 : 0.3);
        const flow = flowOf(material);
        if (flow && !this.flows.some((f) => f.material === material)) this.flows.push({ material, flow });
      }
    });
    return wrapper;
  }

  async syncGraph(graph) {
    const revision = ++this.revision;
    if (graph !== this.graph) { this.graph = graph; this._poseDirty = true; }
    // Another graph, other tracks or an undone edit: the animated nodes take their pose at the show
    // time first, so the models are drawn there at once and not one frame at their saved place.
    if (this._poseDirty && this.tracks && !this.suspend?.()) applyObjectTracks(graph, this.tracks, this.showTime);
    const visualTypes = new Set([NODE_TYPES.MODEL, NODE_TYPES.PUMP, NODE_TYPES.VALVE, NODE_TYPES.DISTRIBUTOR]);
    const shapeFor = (node) => (node.type === NODE_TYPES.MODEL ? shapeOf(node.props) : null);
    const playFor = (node) => (node.type === NODE_TYPES.MODEL ? playFeatureOf(node.props) : null);
    const landFor = (node) => (node.type === NODE_TYPES.MODEL ? landscapeOf(node.props) : null);
    const nodes = graph.flatten().map(({ node }) => node).filter(node => visualTypes.has(node.type) && (node.props?.assetId || shapeFor(node) || playFor(node) || landFor(node)));
    const wanted = new Set(nodes.map(node => node.id));
    for (const [id, entry] of this.instances) {
      if (wanted.has(id)) continue;
      this._release(entry);
      this.instances.delete(id);
    }
    await Promise.all(nodes.map(async node => {
      let entry = this.instances.get(node.id);
      const shape = shapeFor(node), play = shape ? null : playFor(node), land = shape || play ? null : landFor(node);
      if (land) {
        // The land round the site (landscape.js): terrain, roads, beds, hedges, rebuilt only when it changes.
        const key = landscapeKey(land);
        if (!entry || !entry.land || entry.landKey !== key) {
          if (entry) this._release(entry);
          const object = landscapeObject(this.T, land);
          object.traverse((o) => { o.userData.nodeId = node.id; });
          entry = { assetId: null, land: true, landKey: key, materialKey: "", object };
          this.root.add(object);
          this.instances.set(node.id, entry);
        }
      } else if (play) {
        // Water play equipment: a group of coloured parts, rebuilt only when the item or its colours change.
        const key = playFeatureKey(play);
        if (!entry || !entry.play || entry.playKey !== key) {
          if (entry) this._release(entry);
          const object = playFeatureObject(this.T, play, node.id);
          object.userData.nodeId = node.id;
          entry = { assetId: null, play: true, playKey: key, materialKey: "", object };
          this.root.add(object);
          this.instances.set(node.id, entry);
          this._countPlayMovers();
          object.userData.animate(this.showTime, this.playLevel);
        }
      } else if (shape) {
        // A shape: its own geometry and its own material, rebuilt only when a size changes.
        const key = shapeKey(shape);
        if (!entry || !entry.shape) {
          if (entry) this._release(entry);
          const material = new this.T.MeshStandardMaterial();
          material.name = "shape";
          const mesh = new this.T.Mesh(shapeGeometry(this.T, shape), material);
          mesh.name = "Shape";
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData.nodeId = node.id;
          entry = { assetId: null, shape: true, shapeKey: key, shapeSize: shapeSize(shape), materialKey: null, object: mesh };
          this.root.add(mesh);
          this.instances.set(node.id, entry);
        } else if (entry.shapeKey !== key) {
          entry.object.geometry.dispose();
          entry.object.geometry = shapeGeometry(this.T, shape);
          entry.shapeKey = key; entry.shapeSize = shapeSize(shape); entry.materialKey = null;   // a finish repeats by the size
        }
      } else if (!entry || entry.assetId !== node.props.assetId) {
        try {
          const template = await this.template(node.props.assetId);
          if (this.disposed || revision !== this.revision || !graph.get(node.id)) return;
          if (entry) this._release(entry);
          // template.clone() would leave a skinned mesh on the template's bones: SkeletonUtils copies the skeleton too.
          entry = { assetId: node.props.assetId, object: template.skinned ? cloneSkinned(template) : template.clone(true), materialKey: "", clips: template.animations || [] };
          entry.object.userData.nodeId = node.id;
          this.root.add(entry.object);
          this.instances.set(node.id, entry);
        } catch (error) {
          console.warn("[ModelLayer]", error);
          return;
        }
      }
      this._applyMaterial(entry, node.props?.material);
      if (entry.clips?.length) this._applyClip(entry, node.props?.clip);
      const m = graph.worldMatrix(node.id);
      entry.object.matrix.set(...m);
      entry.object.matrixAutoUpdate = false;
      entry.object.visible = graph.isVisible(node.id);
    }));
  }

  /**
   * The look set on one object (props.material). A shape has its own material and takes it whole.
   * Copies of a model file share the model's materials, so an object with a look of its own gets
   * its own copies of them (one per shared material), and gives them back when the look is reset.
   */
  _applyMaterial(entry, material) {
    if (entry.play || entry.land) return;                        // play equipment keeps its painted colours (props.playFeature.colors), the land its own
    const key = materialKey(material);
    if (entry.materialKey === key) return;
    entry.materialKey = key;
    if (entry.shape) { applyShapeMaterial(entry.object.material, material, { T: this.T, size: entry.shapeSize }); return; }
    const fields = normalizeMaterial(material);
    const own = new Map();                                       // the model's material → this object's copy
    entry.object.traverse(object => {
      if (!object.isMesh) return;
      const shared = object.userData.sharedMaterial || object.material;
      if (!fields) { object.material = shared; delete object.userData.sharedMaterial; return; }
      object.userData.sharedMaterial = shared;
      const copyOf = (source) => {
        if (!own.has(source)) own.set(source, applyMaterialOverride(cloneMaterial(source), fields, { T: this.T }));
        return own.get(source);
      };
      object.material = Array.isArray(shared) ? shared.map(copyOf) : copyOf(shared);
    });
    for (const old of entry.ownMaterials || []) old.dispose();
    entry.ownMaterials = [...own.values()];
  }

  _countPlayMovers() { let n = 0; for (const e of this.instances.values()) if (e.play && e.object.userData.moving) n += 1; this.playMovers = n; }

  /** Take one object out of the scene; what only it owns (a shape's geometry, its own materials) is freed. */
  _release(entry) {
    this.root.remove(entry.object);
    if (entry.mixer) { if (entry.action) this.clipCount -= 1; entry.mixer.stopAllAction(); entry.mixer.uncacheRoot(entry.object); entry.mixer = entry.action = null; this.onClips?.(this.clipCount); }
    if (entry.shape) { entry.object.geometry?.dispose?.(); for (const t of Object.values(entry.object.material?.userData?.finishMaps || {})) t.dispose(); entry.object.material?.dispose?.(); }
    if (entry.play) { disposePlayFeature(entry.object); entry.play = false; this._countPlayMovers(); }
    if (entry.land) { disposeLandscape(entry.object); entry.land = false; }
    for (const material of entry.ownMaterials || []) { for (const t of Object.values(material.userData?.finishMaps || {})) t.dispose(); material.dispose(); }
    entry.ownMaterials = [];
  }

  dispose() {
    this.disposed = true;
    this.revision++;
    this.root.parent?.remove(this.root);
    for (const entry of this.instances.values()) this._release(entry);
    this.instances.clear();
    this.flows = [];
    for (const promise of this.templates.values()) promise.then(root => root.traverse(object => {
      object.geometry?.dispose?.();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(material => { material?.map?.dispose?.(); material?.dispose?.(); });
    })).catch(() => {});
    this.templates.clear();
  }
}
