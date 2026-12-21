// Import a 3D model from any common design program and turn it into one self-contained GLB with
// its textures inside, which is what the model library, the .aquapkg and both renderers use.
//
//   FBX (3ds Max, Revit, Maya, Cinema 4D, SketchUp Pro), OBJ + MTL (Rhino, SketchUp, Lumion),
//   Collada .dae (SketchUp, ArchiCAD), 3DS, STL / PLY / 3MF (sculpture scans, 3D printing),
//   USDZ, glTF (.gltf with its .bin and pictures) and GLB.
//
// Pick the model file together with its texture pictures (and .mtl / .bin), or one .zip that holds
// them all. Pictures are found by file name, whatever folder the model expected them in.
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

export const MODEL_EXTENSIONS = ["glb", "gltf", "fbx", "obj", "dae", "3ds", "stl", "ply", "3mf", "usdz"];
const MAX_TEXTURE = 2048;
const ext = (name) => (String(name).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";
const base = (name) => String(name).replace(/\\/g, "/").split("/").pop().toLowerCase();
/** What the file's own words say about its units, when it says anything. */
const UNIT_HINT = { mm: 0.001, millimeter: 0.001, millimeters: 0.001, cm: 0.01, centimeter: 0.01, centimeters: 0.01, m: 1, meter: 1, meters: 1, in: 0.0254, inch: 0.0254, inches: 0.0254, ft: 0.3048, foot: 0.3048, feet: 0.3048 };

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

/**
 * files: File/Blob objects with .name, or {name, bytes}. Returns { glb: ArrayBuffer, name, report }.
 * report: { format, unit, upAxis, meshes, triangles, textures, missingTextures: [names], size: {x,y,z} }
 */
export async function convertModelFiles(files, { unit = "auto", zUp = "auto" } = {}) {
  let list = await Promise.all([...files].map(async (f) => ({ name: f.name, bytes: f.bytes || new Uint8Array(await f.arrayBuffer()) })));
  for (const z of list.filter((f) => ext(f.name) === "zip")) list = list.filter((f) => f !== z).concat(await unzipFiles(z.bytes));
  const models = list.filter((f) => MODEL_EXTENSIONS.includes(ext(f.name)));
  if (!models.length) throw new Error(`No 3D model among the files. AquaFlow reads ${MODEL_EXTENSIONS.map((e) => `.${e}`).join(", ")}.`);
  // The main model: a format with real materials first, then the biggest file.
  const rank = (f) => ["glb", "gltf", "fbx", "dae", "obj", "3ds", "usdz", "3mf", "ply", "stl"].indexOf(ext(f.name));
  const main = models.sort((a, b) => rank(a) - rank(b) || b.bytes.length - a.bytes.length)[0], format = ext(main.name);

  const urls = new Map(), made = [], missing = new Set(), asked = new Set();
  for (const f of list) { const u = URL.createObjectURL(new Blob([f.bytes])); made.push(u); urls.set(base(f.name), u); urls.set(f.name.replace(/\\/g, "/").toLowerCase(), u); }
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (/^(blob|data):/.test(url)) return url;
    const clean = decodeURIComponent(url.split(/[?#]/)[0]).replace(/\\/g, "/"), key = base(clean);
    asked.add(key); const hit = urls.get(clean.toLowerCase()) || urls.get(key);
    if (!hit) { missing.add(key); return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII="; }
    return hit;
  });
  manager.addHandler(/\.tga$/i, new TGALoader(manager));
  // Pictures load after parse() returns: count them from the start.
  let started = false, loaded = false; const waiting = [];
  manager.onStart = () => { started = true; loaded = false; }; manager.onLoad = () => { loaded = true; waiting.splice(0).forEach((f) => f()); }; manager.onError = () => {};
  const settle = () => new Promise((ok) => { if (!started || loaded) return ok(); waiting.push(ok); setTimeout(ok, 30000); });
  const buf = () => main.bytes.buffer.slice(main.bytes.byteOffset, main.bytes.byteOffset + main.bytes.byteLength), text = () => new TextDecoder().decode(main.bytes);
  let root, hintUnit = null, hintZUp = null;
  try {
    switch (format) {
      case "glb": case "gltf": { const g = await new GLTFLoader(manager).parseAsync(format === "glb" ? buf() : text(), ""); root = g.scene; break; }
      case "fbx": { root = new FBXLoader(manager).parse(buf(), ""); hintUnit = fbxUnit(main.bytes); break; }
      case "obj": {
        const loader = new OBJLoader(manager), lib = (text().match(/^mtllib\s+(.+)$/m) || [])[1]?.trim();
        const mtl = list.find((f) => ext(f.name) === "mtl" && (!lib || base(f.name) === base(lib))) || list.find((f) => ext(f.name) === "mtl");
        if (mtl) { const m = new MTLLoader(manager).parse(new TextDecoder().decode(mtl.bytes), ""); m.preload(); loader.setMaterials(m); }
        else if (lib) missing.add(base(lib));
        root = loader.parse(text()); break;
      }
      case "dae": { const c = new ColladaLoader(manager).parse(daeImages(text(), list), ""); root = c.scene; hintZUp = false; break; }   // the loader already turns Z up into Y up and applies <unit>
      case "3ds": { root = new TDSLoader(manager).parse(buf(), ""); hintZUp = true; break; }
      case "stl": { const g = new STLLoader().parse(buf()); root = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.6 })); hintZUp = true; break; }
      case "ply": { const g = new PLYLoader().parse(buf()); if (!g.attributes.normal) g.computeVertexNormals(); root = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.6, vertexColors: !!g.attributes.color })); hintZUp = true; break; }
      case "3mf": { root = new ThreeMFLoader(manager).parse(buf()); hintZUp = false; break; }   // the loader turns its Z up already
      case "usdz": { root = new USDZLoader(manager).parse(buf()); break; }
      default: throw new Error(`.${format} cannot be read.`);
    }
    await settle();
    root.updateMatrixWorld(true);
    // Units: the file's own word first; otherwise size. A plaza of 300 is metres, a statue of 1800 is millimetres.
    let box = new THREE.Box3().setFromObject(root); if (box.isEmpty()) throw new Error("The model has no visible surfaces.");
    const big = Math.max(...box.getSize(new THREE.Vector3()).toArray()), guess = big > 2500 ? 0.001 : big > 400 && format !== "glb" && format !== "gltf" ? 0.01 : 1;
    const k = unit !== "auto" ? UNIT_HINT[unit] ?? 1 : hintUnit ?? guess, up = zUp === "auto" ? (hintZUp ?? false) : !!zUp;
    const wrap = new THREE.Group(); wrap.name = main.name.replace(/\.[^.]+$/, ""); wrap.add(root);
    if (up) root.rotation.x = -Math.PI / 2; root.scale.multiplyScalar(k); root.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(wrap);
    // Stand it on the ground at its own centre, so it lands where it is dropped.
    const c = box.getCenter(new THREE.Vector3()); root.position.sub(new THREE.Vector3(c.x, box.min.y, c.z)); wrap.updateMatrixWorld(true);
    const stats = toStandard(wrap);
    const glb = await new GLTFExporter().parseAsync(wrap, { binary: true, embedImages: true, maxTextureSize: MAX_TEXTURE, onlyVisible: true });
    const size = new THREE.Box3().setFromObject(wrap).getSize(new THREE.Vector3());
    const report = { format, unit: k === 1 ? "m" : k === 0.01 ? "cm" : k === 0.001 ? "mm" : k === 0.0254 ? "in" : k === 0.3048 ? "ft" : String(k), unitFrom: unit !== "auto" ? "chosen" : hintUnit ? "file" : "size", upAxis: up ? "Z" : "Y", ...stats, missingTextures: [...missing], size: { x: +size.x.toFixed(2), y: +size.y.toFixed(2), z: +size.z.toFixed(2) } };
    return { glb, name: wrap.name, report };
  } finally { made.forEach((u) => URL.revokeObjectURL(u)); }
}

/**
 * Some exporters (Blender among them) name a picture in a material without listing it in
 * <library_images>. Where a supplied picture has that name, add the missing entry.
 */
function daeImages(xml, files) {
  const listed = new Set([...xml.matchAll(/<image\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1])), add = [];
  for (const [, id] of xml.matchAll(/<init_from>([^<]+)<\/init_from>/g)) {
    if (listed.has(id) || /[./\\]/.test(id)) continue;
    const f = files.find((x) => base(x.name).replace(/\.[^.]+$/, "") === id.toLowerCase() && /^(png|jpe?g|tga|bmp|webp|gif)$/.test(ext(x.name)));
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

/** Every material becomes a glTF (metal/rough) material that keeps colour, pictures, glow and see-through. */
function toStandard(root) {
  const done = new Map(); let meshes = 0, triangles = 0; const pics = new Set();
  const conv = (m) => {
    if (!m || m.isMeshStandardMaterial) { if (m) for (const k of ["map", "normalMap", "emissiveMap", "roughnessMap", "metalnessMap", "aoMap", "alphaMap"]) if (m[k]) pics.add(m[k].uuid); return m; }
    if (done.has(m)) return done.get(m);
    const s = new THREE.MeshStandardMaterial({ name: m.name, color: m.color?.clone() ?? new THREE.Color(1, 1, 1), map: m.map || null, normalMap: m.normalMap || null, emissive: m.emissive?.clone() ?? new THREE.Color(0, 0, 0), emissiveMap: m.emissiveMap || null, emissiveIntensity: m.emissiveIntensity ?? 1, alphaMap: m.alphaMap || null, aoMap: m.aoMap || null, transparent: !!m.transparent, opacity: m.opacity ?? 1, alphaTest: m.alphaTest || 0, side: m.side, vertexColors: !!m.vertexColors });
    // Shininess (Phong) → roughness; a bump map becomes a weak normal map is not possible, so it is dropped.
    s.roughness = m.shininess != null ? Math.max(0.08, Math.min(1, Math.sqrt(2 / (m.shininess + 2)))) : 0.8; s.metalness = 0;
    if (m.specularMap && !s.roughnessMap) s.roughness = Math.min(s.roughness, 0.6);
    for (const k of ["map", "normalMap", "emissiveMap", "alphaMap", "aoMap"]) if (s[k]) pics.add(s[k].uuid);
    if (s.map) s.map.colorSpace = THREE.SRGBColorSpace;
    done.set(m, s); return s;
  };
  root.traverse((o) => {
    if (!o.isMesh) return; meshes++; const g = o.geometry; triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
    if (!g.attributes.normal) g.computeVertexNormals();
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
    if (o.isSkinnedMesh) o.bind(o.skeleton, o.bindMatrix);
  });
  return { meshes, triangles: Math.round(triangles), textures: pics.size };
}
