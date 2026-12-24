// The words of the model import: which file types are read, what to do with the ones that cannot
// be read, and the short message shown after an import. No 3D code here, so the import button can
// load this without loading the converters.

/** 3D model types the converter reads. The order is the preference when a folder holds several. */
export const MODEL_EXTENSIONS = ["glb", "gltf", "fbx", "dae", "obj", "3ds", "3dm", "kmz", "usdz", "wrl", "lwo", "3mf", "amf", "ply", "stl"];
/** Pictures a model may name. All of them end up as PNG or JPEG inside the GLB. */
export const PICTURE_EXTENSIONS = ["png", "jpg", "jpeg", "bmp", "webp", "gif", "avif", "tga", "tif", "tiff", "dds", "exr", "hdr", "ktx2"];
/** Other files a model needs next to it. */
export const SIDE_EXTENSIONS = ["mtl", "bin", "zip"];
export const IMPORT_ACCEPT = [...MODEL_EXTENSIONS, ...SIDE_EXTENSIONS, ...PICTURE_EXTENSIONS].map((e) => `.${e}`).join(",");

/**
 * Files that only their own program can open. Each entry: what the file is, and the export that keeps
 * the materials and pictures.
 */
const NATIVE_FILES = {
  skp: ["a SketchUp file", "In SketchUp use File, Export, 3D Model and choose glTF (.glb) or COLLADA (.dae)."],
  max: ["a 3ds Max scene", "In 3ds Max use File, Export and choose FBX with Embed Media switched on."],
  blend: ["a Blender file", "In Blender use File, Export, glTF 2.0 and choose the format glTF Binary (.glb)."],
  blend1: ["a Blender file", "In Blender use File, Export, glTF 2.0 and choose the format glTF Binary (.glb)."],
  c4d: ["a Cinema 4D file", "In Cinema 4D use File, Export and choose FBX with Textures and Materials and Embed Textures switched on, or glTF (.glb)."],
  rvt: ["a Revit file", "In Revit open a 3D view, then use File, Export, FBX. Pick the .fbx here together with its pictures."],
  rfa: ["a Revit file", "In Revit open a 3D view, then use File, Export, FBX. Pick the .fbx here together with its pictures."],
  ifc: ["an IFC building file", "Export FBX from Revit, or open the IFC in Blender and export glTF Binary (.glb)."],
  dwg: ["an AutoCAD drawing", "In AutoCAD type FBXEXPORT and save the 3D objects as FBX. A 2D drawing goes in through the CAD import instead."],
  dxf: ["an AutoCAD drawing", "In AutoCAD type FBXEXPORT and save the 3D objects as FBX. A 2D drawing goes in through the CAD import instead."],
  pln: ["an ArchiCAD file", "In ArchiCAD open the 3D window, then use File, Save As and choose Wavefront (.obj) or 3D Studio (.3ds)."],
  ma: ["a Maya scene", "In Maya use File, Export All and choose FBX with Embed Media switched on."],
  mb: ["a Maya scene", "In Maya use File, Export All and choose FBX with Embed Media switched on."],
  lxo: ["a Modo file", "In Modo use File, Export As and choose FBX or glTF."],
  hip: ["a Houdini file", "In Houdini export the geometry as glTF (.glb) or FBX."],
  ztl: ["a ZBrush file", "In ZBrush export the tool as OBJ or FBX."],
  step: ["a STEP file from a CAD program", "Open it in the CAD program and export OBJ, STL or glTF."],
  stp: ["a STEP file from a CAD program", "Open it in the CAD program and export OBJ, STL or glTF."],
  iges: ["an IGES file from a CAD program", "Open it in the CAD program and export OBJ, STL or glTF."],
  igs: ["an IGES file from a CAD program", "Open it in the CAD program and export OBJ, STL or glTF."],
  sldprt: ["a SolidWorks file", "In SolidWorks use File, Save As and choose STL or 3MF."],
  sldasm: ["a SolidWorks file", "In SolidWorks use File, Save As and choose STL or 3MF."],
  ipt: ["an Inventor file", "In Inventor use File, Export, CAD Format and choose OBJ or STL."],
  iam: ["an Inventor file", "In Inventor use File, Export, CAD Format and choose OBJ or STL."],
  f3d: ["a Fusion file", "In Fusion use File, Export and choose FBX, OBJ or 3MF."],
  usd: ["a USD file", "Save it as .usdz, or export glTF Binary (.glb)."],
  usda: ["a USD file", "Save it as .usdz, or export glTF Binary (.glb)."],
  usdc: ["a USD file", "Save it as .usdz, or export glTF Binary (.glb)."],
  abc: ["an Alembic file", "Export the model as FBX or glTF Binary (.glb) instead."],
  x: ["a DirectX model", "Export the model as FBX or glTF Binary (.glb) instead."],
  ls: ["a Lumion scene", "Lumion scenes cannot be exported as models. Import the same FBX or Collada file that was placed in Lumion."],
  rar: ["a .rar archive", "Unpack it first, then use Import a folder and pick the unpacked folder."],
  "7z": ["a .7z archive", "Unpack it first, then use Import a folder and pick the unpacked folder."],
};

const extOf = (name) => (String(name).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";

/** A sentence for a file AquaFlow cannot open, naming its program and the export to use. null when the type is unknown. */
export function unsupportedAdvice(name) {
  const e = extOf(name), hit = NATIVE_FILES[e];
  if (!hit) return null;
  return `${String(name).replace(/\\/g, "/").split("/").pop()} is ${hit[0]}. AquaFlow cannot open it directly. ${hit[1]}`;
}

/** What to say when no readable model is among the chosen files. */
export function noModelMessage(names) {
  for (const n of names || []) { const a = unsupportedAdvice(n); if (a) return a; }
  return `No 3D model among the files. AquaFlow reads ${MODEL_EXTENSIONS.map((e) => `.${e}`).join(", ")}, with the pictures next to the model or in one .zip.`;
}

const UNIT_WORD = { m: "metres", cm: "centimetres", mm: "millimetres", in: "inches", ft: "feet" };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const fmt = (v) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.?0+$/, "") || "0";

/**
 * The message after an import: what arrived, in plain words. asset = { name, report }.
 * report: { format, converted, materials, textures, missingTextures, unit, unitFrom, size, notes }
 */
export function importMessage(asset) {
  const r = asset?.report || {}, out = [`${asset?.name || "The model"} is ready.`];
  const what = [];
  if (r.format) what.push(`Read from .${r.format}`);
  if (Number.isFinite(r.materials)) what.push(plural(r.materials, "material"));
  if (Number.isFinite(r.textures)) what.push(r.textures ? `${plural(r.textures, "picture")} inside` : "no pictures");
  if (r.animations > 0) what.push(`${plural(r.animations, "animation")} (it plays with the show)`);
  if (what.length) out.push(`${what.join(", ")}.`);
  if (r.size) out.push(`Size ${fmt(r.size.x)} × ${fmt(r.size.z)} m, ${fmt(r.size.y)} m high${r.unit && r.converted ? `, read as ${UNIT_WORD[r.unit] || r.unit}${r.unitFrom === "size" ? " judging by its size" : ""}` : ""}.`);
  const missing = r.missingTextures || [];
  if (missing.length) {
    out.push(`${plural(missing.length, "picture was", "pictures were")} not found: ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? ` and ${missing.length - 3} more` : ""}.`);
    out.push("Use Import a folder and pick the folder that holds the model and its pictures.");
  }
  for (const n of (r.notes || []).slice(0, 2)) out.push(n);
  out.push("Drag it into the 3D view.");
  return out.join(" ");
}
