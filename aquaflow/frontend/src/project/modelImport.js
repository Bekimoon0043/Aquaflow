// Import a 3D model from any common design program and turn it into one self-contained GLB with
// its textures inside, which is what the model library, the .aquapkg and both renderers use.
//
//   FBX (3ds Max, Revit, Maya, Cinema 4D, SketchUp Pro), OBJ + MTL (Rhino, SketchUp, Lumion),
//   Collada .dae and .kmz (SketchUp, ArchiCAD), 3DS, Rhino .3dm, VRML .wrl, LightWave .lwo,
//   STL / PLY / 3MF / AMF (sculpture scans, 3D printing), USDZ, glTF (.gltf with its .bin and
//   pictures) and GLB, also when packed with Draco, meshopt or KTX2 (Sketchfab, Blender).
//
// Pick the model file together with its texture pictures (and .mtl / .bin), the whole export
// folder, or one .zip that holds them all. Pictures are found by file name, whatever folder or file
// type the model expected. Every material arrives as a glTF metal / roughness material:
//   old Phong and Lambert shading becomes roughness (and metal where the file says so),
//   bump maps become normal maps, opacity maps go into the colour picture's alpha,
//   the PBR lines of an .mtl are read, and PBR pictures that only follow the usual naming
//   (wall_BaseColor, wall_Normal, wall_Roughness ...) are attached to the material they belong to.
// TGA, TIFF, DDS, BMP, WebP, GIF, EXR, HDR and KTX2 pictures are decoded; inside the GLB every
// picture is PNG, or JPEG when it has no see-through parts.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js";
import { ColladaLoader } from "three/examples/jsm/loaders/ColladaLoader.js";
import { TDSLoader } from "three/examples/jsm/loaders/TDSLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import { ThreeMFLoader } from "three/examples/jsm/loaders/3MFLoader.js";
import { USDZLoader } from "three/examples/jsm/loaders/USDZLoader.js";
import { TGALoader } from "three/examples/jsm/loaders/TGALoader.js";
import { MODEL_EXTENSIONS, PICTURE_EXTENSIONS, noModelMessage } from "./modelImportText.js";
import {
  extOf as ext, baseOf as base, stemOf, cleanPath, sniffPicture, BROWSER_PICTURES, makeFileIndex, findFile,
  parseMtlPbr, cleanMtl, phongToPbr, groupTextureSets, textureSetFor, heightToNormal, flipGreen, packOrm,
  alphaStats, mergeAlpha, looksLikeNormalMap, toneMapFloat, decodeDds, parseGlb, buildGlb, replaceGlbImages, specGlossToMetalRough, asWritten, glowFromFile, blenderDae,
} from "./modelImportMaps.js";

export { MODEL_EXTENSIONS };
const MAX_TEXTURE = 4096;
/** What the file's own words say about its units, when it says anything. */
const UNIT_HINT = { mm: 0.001, millimeter: 0.001, millimeters: 0.001, cm: 0.01, centimeter: 0.01, centimeters: 0.01, m: 1, meter: 1, meters: 1, in: 0.0254, inch: 0.0254, inches: 0.0254, ft: 0.3048, foot: 0.3048, feet: 0.3048 };
const PICTURE_NAME = new RegExp(`\\.(${PICTURE_EXTENSIONS.join("|")})$`, "i");
const fileName = (name) => cleanPath(name).split("/").pop();
const MIME = { png: "image/png", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", bmp: "image/bmp" };
const MAP_SLOTS = ["map", "normalMap", "emissiveMap", "roughnessMap", "metalnessMap", "aoMap", "alphaMap", "bumpMap", "specularMap", "transmissionMap", "thicknessMap", "clearcoatMap", "clearcoatRoughnessMap", "clearcoatNormalMap", "sheenColorMap", "sheenRoughnessMap", "specularIntensityMap", "specularColorMap", "iridescenceMap", "iridescenceThicknessMap", "anisotropyMap"];

/** Where the Draco, Basis and Rhino decoders are served from: public/decoders, in the dev server and in the installed program alike. */
export function decoderBase() {
  const doc = globalThis.document?.baseURI || globalThis.location?.href || "http://localhost/";
  let root = "./"; try { root = import.meta.env?.BASE_URL || "./"; } catch { /* not built by vite */ }
  return new URL(`${root.replace(/\/?$/, "/")}decoders/`, doc).href;
}

/** Files of a .zip (stored or deflated) as {name, bytes}. Folders are kept in the names. */
export async function unzipFiles(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error("This .zip file is damaged.");
  const out = [], n = v.getUint16(end + 10, true); let p = v.getUint32(end + 16, true);
  for (let k = 0; k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("This .zip file is damaged.");
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if (name.endsWith("/")) continue;
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), raw = b.subarray(start, start + size);
    if (method === 0) out.push({ name, bytes: raw.slice() });
    else if (method === 8) out.push({ name, bytes: new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()) });
    else throw new Error(`${name}: this .zip uses a packing method AquaFlow cannot read. Save it again as a normal .zip.`);
  }
  return out;
}

// ── Pictures ─────────────────────────────────────────────────────────────────
const newCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function canvasOf(data, w, h) {
  const c = newCanvas(w, h); let zero = true;
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) { zero = false; break; }
  if (zero) for (let i = 3; i < data.length; i += 4) data[i] = 255;                    // an unused alpha channel left at 0 would hide the whole picture
  c.getContext("2d").putImageData(new ImageData(data instanceof Uint8ClampedArray ? data : new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), w, h), 0, 0);
  return c;
}
const flipRows = (data, w, h, n) => { const out = new data.constructor(data.length), row = w * n; for (let y = 0; y < h; y++) out.set(data.subarray(y * row, (y + 1) * row), (h - 1 - y) * row); return out; };

/** Any picture file as something a canvas can draw: { image, kind }. kind is what the bytes are (png, jpeg, tga ...). */
async function decodePicture(bytes, name, tools) {
  const kind = sniffPicture(bytes, name), buf = () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  if (BROWSER_PICTURES.includes(kind)) return { kind, image: await createImageBitmap(new Blob([bytes], { type: MIME[kind] }), { colorSpaceConversion: "none" }) };
  if (kind === "tga") { const t = new TGALoader().parse(buf()); return { kind, image: canvasOf(t.data, t.width, t.height) }; }
  if (kind === "dds") { const t = decodeDds(bytes); return { kind, image: canvasOf(t.data, t.width, t.height) }; }
  if (kind === "tiff") { const { TIFFLoader } = await import("three/examples/jsm/loaders/TIFFLoader.js"); const t = new TIFFLoader().parse(buf()); return { kind, image: canvasOf(t.data, t.width, t.height) }; }
  if (kind === "hdr") { const { RGBELoader } = await import("three/examples/jsm/loaders/RGBELoader.js"); const t = new RGBELoader().setDataType(THREE.FloatType).parse(buf()); return { kind, image: canvasOf(toneMapFloat(t.data, t.width, t.height, t.data.length / (t.width * t.height)), t.width, t.height) }; }
  if (kind === "exr") {
    const { EXRLoader } = await import("three/examples/jsm/loaders/EXRLoader.js"); const t = new EXRLoader().setDataType(THREE.FloatType).parse(buf()), n = t.data.length / (t.width * t.height);
    return { kind, image: canvasOf(toneMapFloat(flipRows(t.data, t.width, t.height, n), t.width, t.height, n), t.width, t.height) };   // EXR rows come bottom first
  }
  if (kind === "ktx2") { const t = await (await tools.ktx2())._createTexture(buf()); return { kind, image: imageOfData(t) }; }
  throw new Error(`${base(name)}: this picture type cannot be read. Save it as PNG or JPEG.`);
}
/** The pixels of a data or packed texture (KTX2, DDS read by a loader) as a canvas. */
function imageOfData(t) {
  const level = t.mipmaps?.[0] || t.image, w = level.width || t.image.width, h = level.height || t.image.height, d = level.data, n = d.length / (w * h);
  if (d instanceof Float32Array) return canvasOf(toneMapFloat(d, w, h, n), w, h);
  if (!(d instanceof Uint8Array || d instanceof Uint8ClampedArray) || n !== 4) throw new Error("A packed picture in the model cannot be read.");
  return canvasOf(new Uint8ClampedArray(d), w, h);
}

// ── The conversion ───────────────────────────────────────────────────────────
/**
 * files: File/Blob objects with .name (and .webkitRelativePath from a folder), or {name, bytes}.
 * options:
 *   unit "auto" | mm | cm | m | in | ft, zUp "auto" | true | false,
 *   maxTextureSize (4096): larger pictures are scaled down,
 *   decoderPath: where draco/, basis/ and rhino3dm/ are served (default: decoders/ next to the page),
 *   nearby { list(): [{name, size}], read(names): [{name, bytes}] }: more files next to the model on
 *     disk (the desktop program), fetched only when the model asks for a picture that was not supplied.
 * Returns { glb: ArrayBuffer, name, report }.
 * report: { format, unit, unitFrom, upAxis, meshes, triangles, materials, textures, jpeg, png,
 *           missingTextures: [names], size: {x,y,z}, sets, notes: [sentences] }
 */
export async function convertModelFiles(files, { unit = "auto", zUp = "auto", maxTextureSize = MAX_TEXTURE, decoderPath, nearby = null } = {}) {
  // A whole folder may be handed over: only the model, its .mtl / .bin and the pictures it uses are read.
  // A real File has a bytes() method of its own in new browsers, so only ready data counts as bytes here.
  const ready = (f) => (f.bytes instanceof Uint8Array ? f.bytes : f.bytes instanceof ArrayBuffer ? new Uint8Array(f.bytes) : null);
  let list = [...files].map((f) => { const bytes = ready(f); return { name: (typeof f.path === "string" && f.path) || f.webkitRelativePath || f.name, bytes, file: bytes ? null : f, size: bytes ? bytes.length : f.size || 0 }; });
  const need = async (f) => f.bytes || (f.bytes = new Uint8Array(await f.file.arrayBuffer()));
  let packed = null;
  for (const z of list.filter((f) => ["zip", "kmz"].includes(ext(f.name)))) { if (ext(z.name) === "kmz") packed = z; list = list.filter((f) => f !== z).concat((await unzipFiles(await need(z))).map((f) => ({ ...f, size: f.bytes.length }))); }
  const models = list.filter((f) => MODEL_EXTENSIONS.includes(ext(f.name)));
  if (!models.length) throw new Error(packed ? `${base(packed.name)} holds no Collada model.` : noModelMessage(list.map((f) => f.name)));
  // The main model: a format with real materials first, then the biggest file.
  const rank = (f) => MODEL_EXTENSIONS.indexOf(ext(f.name));
  const main = models.sort((a, b) => rank(a) - rank(b) || b.size - a.size)[0], format = ext(main.name);
  await need(main); await Promise.all(list.filter((f) => (format === "obj" && ext(f.name) === "mtl") || (format === "gltf" && ext(f.name) === "bin") || (format === "dae" && ext(f.name) === "tga")).map(need));
  const decoders = decoderPath || decoderBase(), notes = [];

  let index = makeFileIndex(list);
  const made = [], urlOf = new Map(), missing = new Set(), origin = new Map(), decoded = new Map(), broken = new Set();
  const rawUrl = (f) => { if (!urlOf.has(f)) { const u = URL.createObjectURL(new Blob([f.bytes])); made.push(u); urlOf.set(f, u); } return urlOf.get(f); };
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (/^(blob|data):/.test(url) || url.startsWith(decoders)) return url;
    const hit = findFile(index, url);
    if (!hit?.bytes) { missing.add(fileName(url)); return "data:application/octet-stream;base64,"; }
    return rawUrl(hit);
  });
  // Pictures load after parse() returns: count them from the start.
  let started = false, loaded = false; const waiting = [];
  manager.onStart = () => { started = true; loaded = false; }; manager.onLoad = () => { loaded = true; waiting.splice(0).forEach((f) => f()); }; manager.onError = () => {};
  const settle = () => new Promise((ok) => { if (!started || loaded) return ok(); waiting.push(ok); setTimeout(ok, 60000); });

  const tools = { made: [], ktx2: null };
  tools.ktx2 = async () => {
    if (!tools.k) { const { KTX2Loader } = await import("three/examples/jsm/loaders/KTX2Loader.js"); tools.k = new KTX2Loader(manager).setTranscoderPath(`${decoders}basis/`); tools.k.workerConfig = { astcSupported: false, etc1Supported: false, etc2Supported: false, dxtSupported: false, bptcSupported: false, pvrtcSupported: false }; tools.made.push(tools.k); }   // no graphics card format: plain RGBA pixels
    return tools.k;
  };
  /** One decoded picture per file, however many materials use it. */
  const pictureOf = (file) => {
    if (!decoded.has(file)) decoded.set(file, need(file).then((bytes) => decodePicture(bytes, file.name, tools)).then((r) => { origin.set(r.image, { bytes: file.bytes, kind: r.kind, name: fileName(file.name) }); return r.image; }));
    return decoded.get(file);
  };
  /** Every picture of every reader goes through here: found by name among the files, decoded whatever its type. */
  const pictures = {
    path: "", setPath() { return this; }, setCrossOrigin() { return this; },
    load(url, onLoad, onProgress, onError) {
      const texture = new THREE.Texture(); manager.itemStart(url);
      (async () => {
        let image;
        if (/^(blob|data):/.test(url)) { const blob = await (await fetch(url)).blob(), bytes = new Uint8Array(await blob.arrayBuffer()), r = await decodePicture(bytes, /tga/i.test(blob.type) ? "embedded.tga" : "embedded", tools); origin.set(r.image, { bytes, kind: r.kind, name: "" }); image = r.image; }   // a picture kept inside the model file
        else { const file = findFile(index, url); if (!file) { missing.add(fileName(url)); throw new Error(`${fileName(url)} was not supplied.`); } image = await pictureOf(file).catch((e) => { broken.add(fileName(file.name)); throw e; }); }
        texture.image = image; texture.needsUpdate = true; onLoad?.(texture);
      })().catch((e) => { onError?.(e); manager.itemError(url); }).finally(() => manager.itemEnd(url));
      return texture;
    },
  };
  manager.addHandler(PICTURE_NAME, pictures);
  const stockLoad = THREE.TextureLoader.prototype.load;
  THREE.TextureLoader.prototype.load = function (url, ...rest) { return this.manager === manager ? pictures.load((this.path || "") + url, ...rest) : stockLoad.call(this, url, ...rest); };

  const buf = () => main.bytes.buffer.slice(main.bytes.byteOffset, main.bytes.byteOffset + main.bytes.byteLength), text = () => new TextDecoder().decode(main.bytes);
  const ctx = { format, writer: null, mtl: null, gltf: false };
  let hintUnit = null, hintZUp = null;
  const read = async () => {
    hintUnit = null; hintZUp = null;
    switch (format) {
      case "glb": case "gltf": { ctx.gltf = true; return readGltf(format === "glb" ? main.bytes : text(), format, { manager, decoders, tools, origin, notes }); }
      case "fbx": { hintUnit = fbxUnit(main.bytes); if (/Blender/.test(new TextDecoder("latin1").decode(main.bytes.subarray(0, 6000)))) ctx.writer = "blender-fbx"; return new FBXLoader(manager).parse(buf(), ""); }
      case "obj": {
        const loader = new OBJLoader(manager), lib = (text().match(/^mtllib\s+(.+)$/m) || [])[1]?.trim();
        const mtl = (lib && findFile(index, lib)) || list.find((f) => ext(f.name) === "mtl" && stemOf(f.name) === stemOf(main.name)) || list.find((f) => ext(f.name) === "mtl");
        if (mtl) { const words = new TextDecoder().decode(mtl.bytes); ctx.mtl = parseMtlPbr(words); if (ctx.mtl.blender) ctx.writer = "blender-obj"; const m = new MTLLoader(manager).parse(cleanMtl(words), ""); m.preload(); loader.setMaterials(m); }
        else if (lib) missing.add(fileName(lib));
        return loader.parse(text());
      }
      case "dae": { hintZUp = false; const words = text(); if (blenderDae(words)) ctx.writer = "blender-dae"; return new ColladaLoader(manager).parse(daeImages(words, list), "").scene; }   // the loader already turns Z up into Y up and applies <unit>
      case "3ds": { hintZUp = true; return new TDSLoader(manager).parse(buf(), ""); }
      case "stl": { hintZUp = true; return new THREE.Mesh(new STLLoader().parse(buf()), new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.6 })); }
      case "ply": { hintZUp = true; const g = new PLYLoader().parse(buf()); if (!g.attributes.normal) g.computeVertexNormals(); return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: g.attributes.color ? 0xffffff : 0xb8b2a6, roughness: 0.6, vertexColors: !!g.attributes.color })); }
      case "3mf": { hintZUp = false; return new ThreeMFLoader(manager).parse(buf()); }   // the loader turns its Z up already
      case "usdz": return new USDZLoader(manager).parse(buf());
      case "3dm": {
        const { Rhino3dmLoader } = await import("three/examples/jsm/loaders/3DMLoader.js"), loader = new Rhino3dmLoader().setLibraryPath(`${decoders}rhino3dm/`); tools.made.push(loader);
        const object = await new Promise((ok, no) => loader.parse(buf(), ok, (e) => no(new Error(e?.message || String(e)))));
        hintZUp = true; hintUnit = { 1: 1e-6, 2: 0.001, 3: 0.01, 4: 1, 5: 1000, 8: 0.0254, 9: 0.3048 }[object.userData?.settings?.modelUnitSystem?.value] ?? null;
        return object;
      }
      case "wrl": { const { VRMLLoader } = await import("three/examples/jsm/loaders/VRMLLoader.js"); return new VRMLLoader(manager).parse(text(), ""); }
      case "lwo": { const { LWOLoader } = await import("three/examples/jsm/loaders/LWOLoader.js"), r = new LWOLoader(manager).parse(buf(), "", stemOf(main.name)), g = new THREE.Group(); r.meshes.forEach((m) => g.add(m)); return g; }
      case "amf": { const { AMFLoader } = await import("three/examples/jsm/loaders/AMFLoader.js"); hintZUp = true; hintUnit = 0.001; return new AMFLoader().parse(buf()); }   // the loader brings every unit to millimetres
      default: throw new Error(`.${format} cannot be read.`);
    }
  };

  try {
    // Files next to the model on disk (desktop program): fetched only for what is asked and not supplied.
    let remote = null;
    const fromDisk = async (names) => {
      if (!nearby) return 0;
      if (!remote) remote = makeFileIndex((await nearby.list().catch(() => [])) || []);
      const want = [...new Set(names.map((n) => findFile(remote, n)).filter((f) => f && !findFile(index, f.name)).map((f) => f.name))];
      if (!want.length) return 0;
      const got = ((await nearby.read(want).catch(() => [])) || []).filter((f) => f?.bytes?.byteLength).map((f) => ({ name: f.name, bytes: f.bytes instanceof Uint8Array ? f.bytes : new Uint8Array(f.bytes), disk: true }));
      list = list.concat(got); index = makeFileIndex(list); return got.length;
    };
    let root, failure = null;
    try { root = await read(); await settle(); } catch (e) { failure = e; }
    if (nearby && (failure || missing.size)) {
      const asked = [...missing]; if (format === "obj" && !ctx.mtl) asked.push(`${stemOf(main.name)}.mtl`);
      if (await fromDisk(asked)) { missing.clear(); broken.clear(); started = false; loaded = false; failure = null; try { root = await read(); await settle(); } catch (e) { failure = e; } if (!failure) notes.push("Pictures that were not picked were found in the model's folder."); }
    }
    if (failure) throw readableError(failure, format, missing);
    root.updateMatrixWorld(true);
    // Lights and cameras of the other program are left out: the scene is lit with AquaFlow's own.
    const extra = []; root.traverse((o) => { if (o.isLight || o.isCamera || o.isSprite) extra.push(o); });
    extra.forEach((o) => o.parent?.remove(o));
    // Parts the other program had hidden (a switched off layer) stay out, unless that would leave nothing.
    const hidden = []; let shown = 0;
    (function walk(o, vis) { const v = vis && o.visible !== false; if (!v && vis && o !== root) { let n = 0; o.traverse((c) => { if (c.isMesh) n++; }); hidden.push([o, n]); return; } if (o.isMesh && v) shown++; [...o.children].forEach((c) => walk(c, v)); })(root, true);
    if (!shown) root.traverse((o) => { o.visible = true; });
    else { const n = hidden.reduce((t, [o, c]) => { o.parent?.remove(o); return t + c; }, 0); if (n) notes.push(`${n} hidden ${n === 1 ? "part was" : "parts were"} left out.`); }
    const lights = extra.filter((o) => o.isLight).length; if (lights) notes.push(`${lights} ${lights === 1 ? "light" : "lights"} in the file ${lights === 1 ? "was" : "were"} left out. Light the model with the Light tool.`);
    // Units: the file's own word first; otherwise size. A plaza of 300 is metres, a statue of 1800 is millimetres.
    let box = new THREE.Box3().setFromObject(root); if (box.isEmpty()) throw new Error("The model has no visible surfaces.");
    const big = Math.max(...box.getSize(new THREE.Vector3()).toArray()), guess = big > 2500 ? 0.001 : big > 400 && !ctx.gltf ? 0.01 : 1;
    const k = unit !== "auto" ? UNIT_HINT[unit] ?? 1 : hintUnit ?? guess, up = zUp === "auto" ? (hintZUp ?? false) : !!zUp;
    const wrap = new THREE.Group(); wrap.name = cleanPath((packed || main).name).split("/").pop().replace(/\.[^.]+$/, ""); wrap.add(root);
    if (up) root.rotation.x = -Math.PI / 2; root.scale.multiplyScalar(k); root.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(wrap);
    // Stand it on the ground at its own centre, so it lands where it is dropped.
    const c = box.getCenter(new THREE.Vector3()); root.position.sub(new THREE.Vector3(c.x, box.min.y, c.z)); wrap.updateMatrixWorld(true);

    const stats = await toStandard(wrap, { ...ctx, list: () => list, index: () => index, remote: () => remote, fromDisk, pictureOf, origin, maxTextureSize, notes, nearby, missing });
    // Animation clips of the file (glTF, FBX, Collada): kept in the GLB, played at show time (components/preview/animation/modelClips.js).
    const clips = (root.animations || []).filter((clip) => clip?.tracks?.length && clip.duration > 0);
    const glb = await exportGlb(wrap, { origin, maxTextureSize, stats, animations: clips });
    if (clips.length) stats.animations = clips.length;
    const size = new THREE.Box3().setFromObject(wrap).getSize(new THREE.Vector3());
    for (const b of broken) missing.add(b);
    const report = { format: packed ? "kmz" : format, unit: k === 1 ? "m" : k === 0.01 ? "cm" : k === 0.001 ? "mm" : k === 0.0254 ? "in" : k === 0.3048 ? "ft" : String(k), unitFrom: unit !== "auto" ? "chosen" : hintUnit ? "file" : "size", upAxis: up ? "Z" : "Y", ...stats, missingTextures: [...missing].filter((n) => !/\.(bin|mtl)$/i.test(n) || format === "obj"), size: { x: +size.x.toFixed(3), y: +size.y.toFixed(3), z: +size.z.toFixed(3) }, notes };
    if (models.length > 1) notes.push(`${models.length - 1} other model ${models.length === 2 ? "file" : "files"} in the selection ${models.length === 2 ? "was" : "were"} not used.`);
    return { glb, name: wrap.name, report };
  } finally {
    THREE.TextureLoader.prototype.load = stockLoad;
    made.forEach((u) => URL.revokeObjectURL(u)); tools.made.forEach((t) => { try { t.dispose?.(); } catch { /* already gone */ } });
  }
}

/** A reader's failure in words the user can act on. */
function readableError(e, format, missing) {
  const m = String(e?.message || e);
  if ((format === "gltf") && [...missing].some((n) => /\.bin$/i.test(n))) return new Error(`The .gltf needs its data file ${[...missing].find((n) => /\.bin$/i.test(n))}. Pick it together with the .gltf, or use Import a folder.`);
  if (/decoders\/|Failed to fetch|NetworkError/i.test(m)) return new Error(`A decoder for this packed model could not be loaded (${m}). Install AquaFlow again if this keeps happening.`);
  return e instanceof Error ? e : new Error(m);
}

/** glTF / GLB, also packed with Draco, meshopt or KTX2 pictures, and old specular + glossiness materials. */
async function readGltf(data, format, { manager, decoders, tools, origin, notes }) {
  let json, bin = null;
  if (format === "glb") ({ json, bin } = parseGlb(data)); else json = JSON.parse(data);
  const old = specGlossToMetalRough(json);
  const uses = new Set([...(json.extensionsUsed || []), ...(json.extensionsRequired || [])]), loader = new GLTFLoader(manager);
  if (uses.has("KHR_draco_mesh_compression")) { const { DRACOLoader } = await import("three/examples/jsm/loaders/DRACOLoader.js"), d = new DRACOLoader().setDecoderPath(`${decoders}draco/`); tools.made.push(d); loader.setDRACOLoader(d); }
  if (uses.has("EXT_meshopt_compression")) { const { MeshoptDecoder } = await import("three/examples/jsm/libs/meshopt_decoder.module.js"); loader.setMeshoptDecoder(MeshoptDecoder); }
  if (uses.has("KHR_texture_basisu")) loader.setKTX2Loader(await tools.ktx2());
  const g = await loader.parseAsync(format === "glb" ? (old ? buildGlb(json, bin) : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)) : JSON.stringify(json), "");
  const scene = g.scene || g.scenes?.[0]; if (!scene) throw new Error("The glTF file holds no scene.");
  scene.animations = g.animations || [];   // the file's animation clips go on with the scene (written into the GLB again)
  // The bytes each picture came from: a JPEG or PNG that needs no change is put into the GLB as it is.
  const seen = new Set(), jobs = [];
  scene.traverse((o) => {
    for (const m of [o.material].flat().filter(Boolean)) for (const slot of MAP_SLOTS) {
      const t = m[slot]; if (!t || seen.has(t)) continue; seen.add(t);
      const def = json.textures?.[g.parser.associations.get(t)?.textures], src = def && (def.source ?? def.extensions?.EXT_texture_webp?.source ?? def.extensions?.EXT_texture_avif?.source), img = json.images?.[src];
      if (!img || origin.has(t.image) || !t.image) continue;
      if (img.bufferView != null) jobs.push(g.parser.getDependency("bufferView", img.bufferView).then((b) => { const bytes = new Uint8Array(b); origin.set(t.image, { bytes, kind: sniffPicture(bytes), name: img.name || "" }); }));
      else if (/^data:/.test(img.uri || "")) jobs.push(fetch(img.uri).then((r) => r.arrayBuffer()).then((b) => { const bytes = new Uint8Array(b); origin.set(t.image, { bytes, kind: sniffPicture(bytes), name: img.name || "" }); }));
    }
    // Old specular + glossiness materials: the roughness is baked from the glossiness picture later.
    for (const m of [o.material].flat().filter(Boolean)) { const gl = m.userData?.aquaflowGloss; if (gl && !m.userData.glossTexture) m.userData.glossTexture = g.parser.getDependency("texture", gl.texture).catch(() => null); }
  });
  await Promise.all(jobs.map((j) => j.catch(() => {})));
  if (old) notes.push(`${old} ${old === 1 ? "material" : "materials"} in the old specular and glossiness form ${old === 1 ? "was" : "were"} brought to roughness and metal.`);
  return scene;
}

/**
 * Some exporters (Blender among them) name a picture in a material without listing it in
 * <library_images>. Where a supplied picture has that name, add the missing entry.
 */
function daeImages(xml, files) {
  const listed = new Set([...xml.matchAll(/<image\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1])), add = [];
  for (const [, id] of xml.matchAll(/<init_from>([^<]+)<\/init_from>/g)) {
    if (listed.has(id) || /[./\\]/.test(id)) continue;
    const f = files.find((x) => stemOf(x.name) === id.toLowerCase() && PICTURE_NAME.test(x.name));
    if (f) { add.push(`<image id="${id}" name="${id}"><init_from>${base(f.name)}</init_from></image>`); listed.add(id); }
  }
  if (!add.length) return xml;
  return /<library_images\s*\/>/.test(xml) ? xml.replace(/<library_images\s*\/>/, `<library_images>${add.join("")}</library_images>`)
    : /<library_images>/.test(xml) ? xml.replace("<library_images>", `<library_images>${add.join("")}`) : xml.replace(/<library_materials/, `<library_images>${add.join("")}</library_images><library_materials`);
}

/** FBX keeps its unit in GlobalSettings: UnitScaleFactor is centimetres per unit. */
function fbxUnit(bytes) {
  const s = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 4e6)));
  const ascii = s.match(/"UnitScaleFactor",\s*"double",\s*"Number",\s*"",\s*([\d.eE+-]+)/);
  if (ascii) return Number(ascii[1]) / 100;
  const i = s.indexOf("UnitScaleFactor"); if (i < 0) return null;
  // Binary FBX: the property's value is the first 'D' (double) record after its name.
  for (let j = i + 15; j < i + 120 && j < bytes.length - 9; j++) if (bytes[j] === 0x44) { const d = new DataView(bytes.buffer, bytes.byteOffset + j + 1, 8).getFloat64(0, true); if (d > 0 && d < 1e6) return d / 100; }
  return null;
}

// ── Materials ────────────────────────────────────────────────────────────────
const TEX_PROPS = ["wrapS", "wrapT", "magFilter", "minFilter", "channel", "flipY", "rotation", "anisotropy"];
/** A new texture for `image` that sits on the surface exactly like `like` (tiling, offset, UV set). */
function textureLike(image, like, flipY) {
  const t = new THREE.Texture(image); t.flipY = flipY; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (like) { for (const k of TEX_PROPS) t[k] = like[k]; t.repeat.copy(like.repeat); t.offset.copy(like.offset); t.center.copy(like.center); }
  t.needsUpdate = true; return t;
}
/** The pixels of a drawable at w × h (RGBA, rows from the top). */
function pixelsOf(image, w, h) {
  const c = newCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(image, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
}
const usable = (t) => !!(t && t.image && (t.image.width > 0 || t.image.data || t.mipmaps?.length));

/**
 * Every material becomes a glTF (metal / roughness) material that keeps colour, pictures, relief,
 * shine, glow and see-through. Returns { meshes, triangles, materials, sets }.
 */
async function toStandard(root, ctx) {
  const done = new Map(), { origin, maxTextureSize, notes } = ctx, flipY = !ctx.gltf;
  let meshes = 0, triangles = 0, baked = 0, sets = 0, cutouts = 0;
  const meshMaterials = new Set(); root.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) if (m) meshMaterials.add(m); });
  // Pictures that only follow the usual PBR naming, among the supplied files and (desktop) the model's folder.
  const names = () => [...ctx.list().map((f) => f.name), ...(ctx.remote()?.byPath ? [...ctx.remote().byPath.values()].map((f) => f.name) : [])];
  if (ctx.nearby && !ctx.remote()) await ctx.fromDisk([]);
  const setsByKey = groupTextureSets(names());
  const sizeOf = (...ts) => { let w = 1, h = 1; for (const t of ts) if (t?.image) { w = Math.max(w, t.image.width); h = Math.max(h, t.image.height); } const k = Math.min(1, maxTextureSize / Math.max(w, h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; };
  const bake = (data, w, h, like, name) => { const t = textureLike(canvasOf(data, w, h), like, like ? like.flipY : flipY); t.name = name; baked++; return t; };
  const load = async (name, like, named) => {       // named: the model's own file asks for this picture, so say so when it is not there
    if (!name) return null;
    let file = findFile(ctx.index(), name); if (!file && ctx.nearby) { await ctx.fromDisk([name]); file = findFile(ctx.index(), name); }
    if (!file) { if (named) ctx.missing?.add(fileName(name)); return null; }
    try { const t = textureLike(await ctx.pictureOf(file), like, flipY); t.name = stemOf(file.name); return t; } catch { if (named) ctx.missing?.add(fileName(file.name)); return null; }
  };
  const fileOf = (t) => origin.get(t?.image)?.name || "";

  const conv = async (m) => {
    // Packed and raw pictures (KTX2, DDS, data textures) become ordinary ones first.
    for (const slot of MAP_SLOTS) {
      const t = m[slot]; if (!t) continue;
      if (!usable(t)) { m[slot] = null; continue; }
      if (t.isCompressedTexture || t.isDataTexture || t.image.data) { try { const n = textureLike(imageOfData(t), t, t.flipY); n.name = t.name; n.colorSpace = t.colorSpace; m[slot] = n; } catch { m[slot] = null; } }
    }
    let s = m; const old = { bump: m.bumpMap || null, bumpScale: m.bumpScale ?? 1, spec: null, alpha: m.alphaMap || null };
    if (!m.isMeshStandardMaterial) {
      const phong = m.isMeshPhongMaterial, lit = phongToPbr({ shininess: phong ? m.shininess : null, specular: phong && m.specular ? m.specular.toArray() : null, reflectivity: m.reflectivity, writer: ctx.writer, lambert: m.isMeshLambertMaterial, range: ctx.format === "obj" ? 1000 : ctx.format === "lwo" ? 2000 : 100 });
      s = new THREE.MeshStandardMaterial({ name: m.name, color: m.color?.clone() ?? new THREE.Color(1, 1, 1), map: m.map || null, normalMap: m.normalMap || null, emissive: m.emissive?.clone() ?? new THREE.Color(0, 0, 0), emissiveMap: m.emissiveMap || null, emissiveIntensity: m.emissiveIntensity ?? 1, aoMap: m.aoMap || null, transparent: !!m.transparent, opacity: m.opacity ?? 1, alphaTest: m.alphaTest || 0, side: m.side, vertexColors: !!m.vertexColors, roughness: lit.roughness, metalness: lit.metalness });
      if (m.normalScale) s.normalScale.copy(m.normalScale);
      s.userData = { ...m.userData }; old.spec = m.specularMap || null;
      if (m.isMeshBasicMaterial) s.roughness = 1;
      // Blender wrote linear colour numbers and the reader took them for sRGB: back to the numbers in the file.
      if (/^blender-/.test(ctx.writer || "")) { s.color.fromArray(asWritten(s.color.toArray())); s.emissive.fromArray(asWritten(s.emissive.toArray())); }
      // In these files a picture stands in place of the colour (the colour beside it is the program's default grey, or a stand-in).
      if (s.map) s.color.setRGB(1, 1, 1);
      if (s.emissiveMap && ctx.format === "fbx") s.emissive.setRGB(1, 1, 1);
    } else {
      s.bumpMap = null; s.alphaMap = null; s.bumpScale = 1;
      // Stand-in values of two readers that would show as metal: Rhino objects without a material, LightWave glass.
      if (ctx.format === "3dm" && s.name === THREE.Loader.DEFAULT_MATERIAL_NAME) { s.metalness = 0; s.roughness = 0.8; }
      if (ctx.format === "lwo" && (s.transparent || s.opacity < 1 || s.transmission > 0)) s.metalness = 0;
    }
    if (s.side === THREE.BackSide) s.side = THREE.DoubleSide;
    const like = () => s.map || s.normalMap || old.bump || s.roughnessMap || s.emissiveMap || null;
    const part = { ao: null, rough: null, gloss: null, metal: null, spec: null, packed: null }; let glass = null;
    // glTF keeps roughness and metal in one picture. Two textures on the same picture (a glTF reader makes
    // such pairs) become one again; two different pictures (USDZ) are packed into one below.
    if (s.roughnessMap !== s.metalnessMap && (s.roughnessMap || s.metalnessMap)) {
      const r = s.roughnessMap, mt = s.metalnessMap;
      if (r && mt && r.image === mt.image && r.repeat.equals(mt.repeat) && r.offset.equals(mt.offset) && r.rotation === mt.rotation && r.channel === mt.channel) s.metalnessMap = r;
      else { part.rough = r || null; part.metal = mt || null; s.roughnessMap = s.metalnessMap = null; }
    }

    // The PBR lines of the .mtl, which the stock reader skips.
    const mtl = ctx.mtl?.materials?.[s.name];
    if (mtl) {
      if (mtl.pr != null) s.roughness = Math.max(0, Math.min(1, mtl.pr));
      if (mtl.pm != null) s.metalness = Math.max(0, Math.min(1, mtl.pm));
      else if (ctx.writer === "blender-obj" && (mtl.illum === 3 || mtl.illum === 6) && mtl.ka) s.metalness = Math.max(0, Math.min(1, mtl.ka[0]));
      else if (ctx.writer === "blender-obj" && mtl.ns == null) s.roughness = 0.5;       // Blender leaves Ns out when a picture carries the roughness
      if (mtl.map_pr) part.rough = await load(mtl.map_pr.file, like(), true);
      else if (mtl.map_ns && ctx.writer === "blender-obj") part.rough = await load(mtl.map_ns.file, like(), true);   // Blender keeps its roughness picture under map_Ns
      else if (mtl.map_ns) part.gloss = await load(mtl.map_ns.file, like(), true);             // elsewhere it is a shininess picture: bright is smooth
      if (mtl.map_pm) part.metal = await load(mtl.map_pm.file, like(), true);
      else if (mtl.refl && ctx.writer === "blender-obj") part.metal = await load(mtl.refl.file, like(), true);       // and its metal picture under map_refl
      if (ctx.writer === "blender-obj" && mtl.tf && mtl.pr != null) glass = { transmission: Math.max(0, Math.min(1, (mtl.tf[0] + mtl.tf[1] + mtl.tf[2]) / 3)), ior: mtl.ni > 1 ? mtl.ni : 1.5 };
      if (mtl.map_orm) part.packed = await load(mtl.map_orm.file, like(), true);
      // Ke above 1 is colour × strength: the strength becomes the glow's intensity instead of an over-bright colour.
      if (mtl.ke && Math.max(mtl.ke[0], mtl.ke[1], mtl.ke[2]) > 0) { const glow = glowFromFile(mtl.ke, ctx.writer === "blender-obj"); s.emissive.fromArray(glow.color); s.emissiveIntensity = glow.intensity; }
      if (mtl.map_ke && !s.emissiveMap) { s.emissiveMap = await load(mtl.map_ke.file, like(), true); }
      if (s.emissiveMap && s.emissive.getHex() === 0) s.emissive.setRGB(1, 1, 1);          // a glow picture with no glow colour would stay dark
      if (!s.normalMap && mtl.norm) s.normalMap = await load(mtl.norm.file, like(), true);
    }

    // A texture set that only follows the usual file naming. What the file itself names stays.
    const hit = ctx.gltf ? null : textureSetFor(setsByKey, { materialName: s.name, colourFile: fileOf(s.map), onlyMaterial: meshMaterials.size === 1 });   // a glTF file already says everything itself
    if (hit) {
      const set = hit.set; let used = 0; const fill = async (name) => { const t = await load(name, like()); if (t) used++; return t; };
      if (!s.map && set.color) { s.map = await fill(set.color); if (s.map) s.color.setRGB(1, 1, 1); }
      if (!s.normalMap && set.normal) { const t = await fill(set.normal); if (t) { if (set.normalDx) { const [w, h] = sizeOf(t); s.normalMap = bake(flipGreen(pixelsOf(t.image, w, h)), w, h, t, t.name); } else s.normalMap = t; old.bump = null; } }
      if (!s.roughnessMap && !part.rough && !part.packed) {
        if (set.orm) part.packed = await fill(set.orm);
        else if (set.mr) { part.packed = await fill(set.mr); if (part.packed) part.packed.userData.noAo = true; }
        else if (set.roughness) part.rough = await fill(set.roughness);
        else if (set.gloss) part.gloss = await fill(set.gloss);
      }
      if (!s.metalnessMap && !part.metal && !part.packed && set.metal) part.metal = await fill(set.metal);
      if (!s.aoMap && !part.packed && set.ao) part.ao = await fill(set.ao);
      if (!s.emissiveMap && set.emissive) { s.emissiveMap = await fill(set.emissive); if (s.emissiveMap && s.emissive.getHex() === 0) s.emissive.setRGB(1, 1, 1); }
      if (!old.alpha && set.opacity) old.alpha = await fill(set.opacity);
      if (!s.normalMap && !old.bump && set.height) old.bump = await fill(set.height);
      if (used) sets++;
    }

    // Relief: a bump (height) picture becomes a normal map.
    if (!s.normalMap && usable(old.bump)) {
      const [w, h] = sizeOf(old.bump), px = pixelsOf(old.bump.image, w, h), amount = Math.max(0.25, Math.min(3, Math.abs(old.bumpScale) || 1));
      if (looksLikeNormalMap(px)) { s.normalMap = old.bump; s.normalScale.set(Math.min(amount, 2), Math.min(amount, 2)); }       // many exporters put the normal map in the bump slot
      else s.normalMap = bake(heightToNormal(px, w, h, amount), w, h, old.bump, `${old.bump.name || s.name}_normal`);
    }
    // Shine: roughness, glossiness, metal and occlusion pictures share one packed picture in glTF.
    const gloss = s.userData?.glossTexture ? await s.userData.glossTexture : null, glossFactor = s.userData?.aquaflowGloss?.factor ?? 1; delete s.userData.glossTexture; delete s.userData.aquaflowGloss;
    if (part.packed) { s.roughnessMap = s.metalnessMap = part.packed; if (!part.packed.userData.noAo && !s.aoMap) s.aoMap = part.packed; s.roughness = 1; s.metalness = 1; }
    else if (usable(gloss)) {                                                             // glossiness sits in the alpha of the old specular picture
      const [w, h] = sizeOf(gloss), src = pixelsOf(gloss.image, w, h), g = new Uint8ClampedArray(src.length);
      for (let p = 0; p < src.length; p += 4) { g[p] = 255; g[p + 1] = 255 - src[p + 3] * glossFactor; g[p + 2] = 255; g[p + 3] = 255; }
      s.roughnessMap = s.metalnessMap = bake(g, w, h, gloss, `${s.name}_roughness`); s.roughness = 1;
    } else if (part.rough || part.gloss || part.metal || (old.spec && usable(old.spec) && !s.roughnessMap)) {
      const useSpec = !part.rough && !part.gloss && usable(old.spec) ? old.spec : null, first = part.rough || part.gloss || part.metal || useSpec, [w, h] = sizeOf(part.rough, part.gloss, part.metal, part.ao, useSpec), px = (t) => (usable(t) ? pixelsOf(t.image, w, h) : null);
      const data = packOrm(w, h, { ao: px(part.ao), rough: px(part.rough), gloss: px(part.gloss), metal: px(part.metal), spec: px(useSpec), baseRoughness: s.roughness });
      s.roughnessMap = s.metalnessMap = bake(data, w, h, first, `${s.name}_orm`);
      if (part.rough || part.gloss || useSpec) s.roughness = 1; if (part.metal) s.metalness = 1; if (part.ao) s.aoMap = s.roughnessMap;
    } else if (part.ao) s.aoMap = part.ao;
    // See-through: glTF keeps opacity in the alpha of the colour picture.
    if (usable(old.alpha)) {
      const [w, h] = sizeOf(s.map, old.alpha), data = mergeAlpha(usable(s.map) ? pixelsOf(s.map.image, w, h) : null, pixelsOf(old.alpha.image, w, h), w, h), st = alphaStats(data);
      if (st.any) { s.map = bake(data, w, h, s.map || old.alpha, `${fileOf(s.map).replace(/\.[^.]+$/, "") || s.name}_alpha`); if (st.cutout) { s.alphaTest = 0.5; s.transparent = false; cutouts++; } else s.transparent = true; }
      else if (s.opacity >= 1) s.transparent = false;
    } else if (!ctx.gltf && usable(s.map) && !s.alphaTest) {
      // Leaves, fences, railings: a colour picture with cut out parts that the old material did not switch on.
      // And the reverse: a material marked see-through whose picture and opacity are both solid.
      const k = Math.min(1, 512 / Math.max(s.map.image.width, s.map.image.height)), w = Math.max(1, Math.round(s.map.image.width * k)), h = Math.max(1, Math.round(s.map.image.height * k)), st = alphaStats(pixelsOf(s.map.image, w, h));
      if (st.cutout && s.opacity >= 0.999) { s.alphaTest = 0.5; s.transparent = false; cutouts++; }
      else if (s.transparent && s.opacity >= 0.999 && !st.any && !(s.transmission > 0)) s.transparent = false;
    } else if (!ctx.gltf && s.transparent && s.opacity >= 0.999 && !s.map && !(s.transmission > 0)) s.transparent = false;
    if (s.emissiveIntensity === 0) { s.emissive.setRGB(0, 0, 0); s.emissiveIntensity = 1; }   // a glow colour switched off by its strength
    for (const slot of MAP_SLOTS) if (s[slot] && !usable(s[slot])) s[slot] = null;
    if (s.map) s.map.colorSpace = THREE.SRGBColorSpace; if (s.emissiveMap) s.emissiveMap.colorSpace = THREE.SRGBColorSpace;
    if (glass && glass.transmission > 0 && !s.isMeshPhysicalMaterial) {                 // glass written by Blender: real see-through, not a faded surface
      const p = new THREE.MeshPhysicalMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(p, s); p.defines = { STANDARD: "", PHYSICAL: "" };
      p.transmission = glass.transmission; p.ior = glass.ior; p.transparent = false; p.opacity = 1; return p;
    }
    return s;
  };
  for (const m of meshMaterials) done.set(m, await conv(m));
  const used = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map((m) => done.get(m) || m) : done.get(o.material) || o.material;
    meshes++; const g = o.geometry; triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
    for (const m of [o.material].flat()) if (m) used.add(m);
    // Packed (quantised) positions, normals and UVs from meshopt files become plain numbers again.
    for (const key of ["position", "normal", "uv", "uv1", "tangent"]) { const a = g.attributes[key]; if (a && (!(a.array instanceof Float32Array) || a.isInterleavedBufferAttribute)) { const out = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(key, new THREE.BufferAttribute(out, a.itemSize)); } }
    if (!g.attributes.normal) g.computeVertexNormals();
    // Vertex colours the material does not use would tint the model once it is read back from the GLB.
    // FBX cannot say whether its vertex colours are meant to be seen (they often hold masks): they are
    // kept only on plain grey or white materials without a picture, and only when they differ from point to point.
    if (g.attributes.color && ctx.format === "fbx") {
      const a = g.attributes.color, list = [o.material].flat().filter(Boolean); let same = true;
      for (let i = 1; i < a.count && same; i++) if (Math.abs(a.getX(i) - a.getX(0)) + Math.abs(a.getY(i) - a.getY(0)) + Math.abs(a.getZ(i) - a.getZ(0)) > 0.004) same = false;
      const plain = list.every((m) => !m.map && Math.max(m.color.r, m.color.g, m.color.b) - Math.min(m.color.r, m.color.g, m.color.b) < 0.08);
      if (same || !plain) list.forEach((m) => { m.vertexColors = false; });
    }
    if (g.attributes.color && ![o.material].flat().some((m) => m?.vertexColors)) g.deleteAttribute("color");
    if (o.isSkinnedMesh) o.bind(o.skeleton, o.bindMatrix);
  });
  if (sets) notes.push(`Roughness, metal and relief pictures were found by their file names for ${sets} ${sets === 1 ? "material" : "materials"}.`);
  return { meshes, triangles: Math.round(triangles), materials: used.size, sets, cutouts };
}

// ── Writing the GLB ──────────────────────────────────────────────────────────
const blobOf = (canvas, type, quality) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("A picture could not be packed."))), type, quality));
/**
 * The scene as one GLB. The exporter writes the structure with one-pixel stand-ins for the pictures;
 * the real pictures are then packed here: the file's own JPEG or PNG bytes when nothing has to change,
 * otherwise JPEG for pictures without see-through parts and PNG for the rest.
 */
async function exportGlb(root, { origin, maxTextureSize, stats, animations = [] }) {
  const standIn = new Map(), real = new Map(), data = new Set(), sources = new Set();
  root.traverse((o) => { for (const m of [o.material].flat().filter(Boolean)) for (const slot of MAP_SLOTS) { const t = m[slot]; if (!t?.image) continue; sources.add(t.source); t.userData = { ...t.userData }; delete t.userData.mimeType; if (slot !== "map" && slot !== "emissiveMap" && slot !== "sheenColorMap" && slot !== "specularColorMap") data.add(real.get(t.image) || t.image); } });
  for (const src of sources) { const image = src.data; if (real.has(image)) continue; if (!standIn.has(image)) { const c = newCanvas(1, 1); standIn.set(image, c); real.set(c, image); } src.data = standIn.get(image); }
  const used = new Map(), exporter = new GLTFExporter();
  exporter.register(() => ({ writeTexture(map, def) { used.set(def.source, { image: real.get(map.image) || map.image, flipY: map.flipY === true }); } }));
  let glb;
  try { glb = await exporter.parseAsync(root, { binary: true, embedImages: true, onlyVisible: true, ...(animations.length ? { animations } : {}) }); }
  finally { for (const src of sources) if (real.has(src.data)) src.data = real.get(src.data); }
  const out = new Map(); let jpeg = 0, png = 0, bytes = 0;
  for (const [i, { image, flipY }] of used) {
    const from = origin.get(image), k = Math.min(1, maxTextureSize / Math.max(image.width, image.height)), w = Math.max(1, Math.round(image.width * k)), h = Math.max(1, Math.round(image.height * k));
    let packed;
    if (from && !flipY && k === 1 && (from.kind === "jpeg" || from.kind === "png")) packed = { bytes: from.bytes, mimeType: MIME[from.kind] };
    else {
      const c = newCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true });
      if (flipY) { x.translate(0, h); x.scale(1, -1); }
      x.drawImage(image, 0, 0, w, h);
      // See-through parts are looked for on a small copy: one clear pixel in a block still lowers the block's alpha.
      const sw = Math.min(w, 1024), sh = Math.min(h, 1024), probe = sw === w && sh === h ? x.getImageData(0, 0, w, h).data : pixelsOf(c, sw, sh);
      let clear = false; for (let p = 3; p < probe.length; p += 4) if (probe[p] < 250) { clear = true; break; }
      let blob;
      if (clear) blob = await blobOf(c, "image/png");
      else {
        blob = await blobOf(c, "image/jpeg", data.has(image) ? 0.95 : 0.92);
        // Small drawings and flat colours pack better, and exactly, as PNG.
        if (from?.kind !== "jpeg" && w * h <= 1048576) { const exact = await blobOf(c, "image/png"); if (exact.size <= Math.max(blob.size * 1.5, 49152)) blob = exact; }
      }
      packed = { bytes: new Uint8Array(await blob.arrayBuffer()), mimeType: blob.type };
    }
    out.set(i, packed); bytes += packed.bytes.length; if (packed.mimeType === "image/jpeg") jpeg++; else png++;
  }
  Object.assign(stats, { textures: out.size, jpeg, png, pictureBytes: bytes });
  return replaceGlbImages(glb, out);
}
