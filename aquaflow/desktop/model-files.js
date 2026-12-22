// model-files.js — the model import's look at the disk: pictures and side files next to a model
// the user picked, so a model whose pictures were not picked with it still arrives textured.
//
// Read-only and narrow on purpose:
//   - the starting point is the path of a File the user chose in a file dialog (the preload turns
//     the File into its path; the page cannot hand in a path of its own choosing),
//   - only that model's folder, its sub-folders (three levels deep) and the usual picture folders
//     beside it (textures, maps, images ... and .fbm) are looked at,
//   - only pictures, .mtl and .bin files are listed or read, and a read is refused for any name
//     that the listing of the same model does not hold.

const fs = require("fs");
const path = require("path");

const MODEL_EXTENSIONS = ["glb", "gltf", "fbx", "dae", "obj", "3ds", "3dm", "kmz", "usdz", "wrl", "lwo", "3mf", "amf", "ply", "stl"];
const SIDE_EXTENSIONS = ["png", "jpg", "jpeg", "bmp", "webp", "gif", "avif", "tga", "tif", "tiff", "dds", "exr", "hdr", "ktx2", "mtl", "bin"];
const PICTURE_FOLDERS = /^(textures?|tex|maps?|images?|img|materials?|sourceimages|pictures?|bitmaps?)$|\.fbm$/i;
const MAX_DEPTH = 3, MAX_FOLDERS = 400, MAX_LISTED = 5000;
const MAX_FILE_BYTES = 256 * 1024 * 1024, MAX_READ_BYTES = 1024 * 1024 * 1024;

const extOf = (name) => (String(name).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";

/** The model path as an existing model file, or a thrown Error in words. */
function checkModelPath(modelPath, fsx = fs) {
  const p = String(modelPath || "");
  if (!p || !path.isAbsolute(p) || !MODEL_EXTENSIONS.includes(extOf(p))) throw new Error("Not a 3D model file.");
  let st = null; try { st = fsx.statSync(p); } catch { /* missing */ }
  if (!st || !st.isFile()) throw new Error("The model file is no longer there.");
  return path.resolve(p);
}

/**
 * Pictures, .mtl and .bin files near a model: [{ name, size }]. name is the path from the model's
 * folder with forward slashes ("textures/wall.png", "../maps/roof.jpg").
 */
function listNearby(modelPath, fsx = fs) {
  const model = checkModelPath(modelPath, fsx), dir = path.dirname(model), out = [];
  let folders = 0;
  const walk = (folder, rel, depth) => {
    if (folders++ >= MAX_FOLDERS || out.length >= MAX_LISTED) return;
    let entries = []; try { entries = fsx.readdirSync(folder, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (out.length >= MAX_LISTED) return;
      if (e.name.startsWith(".") || e.name === "node_modules") continue;
      const full = path.join(folder, e.name);
      if (e.isDirectory()) { if (depth < MAX_DEPTH) walk(full, `${rel}${e.name}/`, depth + 1); continue; }
      if (!e.isFile() || !SIDE_EXTENSIONS.includes(extOf(e.name)) || full === model) continue;
      let size = 0; try { size = fsx.statSync(full).size; } catch { continue; }
      if (size > 0 && size <= MAX_FILE_BYTES) out.push({ name: `${rel}${e.name}`, size });
    }
  };
  walk(dir, "", 0);
  // Sketchfab and many exporters keep the model in source/ and the pictures in textures/ beside it.
  const parent = path.dirname(dir);
  if (parent !== dir) {
    let entries = []; try { entries = fsx.readdirSync(parent, { withFileTypes: true }); } catch { /* unreadable */ }
    for (const e of entries) if (e.isDirectory() && PICTURE_FOLDERS.test(e.name) && path.join(parent, e.name) !== dir) walk(path.join(parent, e.name), `../${e.name}/`, 1);
  }
  return out;
}

/** The bytes of some of those files: [{ name, bytes }]. Names the listing does not hold are left out. */
function readNearby(modelPath, names, fsx = fs) {
  const model = checkModelPath(modelPath, fsx), dir = path.dirname(model);
  const allowed = new Map(listNearby(model, fsx).map((f) => [f.name, f])), out = [];
  let total = 0;
  for (const name of Array.isArray(names) ? names.slice(0, 2000) : []) {
    const hit = allowed.get(String(name)); if (!hit) continue;
    if (total + hit.size > MAX_READ_BYTES) break;
    try { const bytes = fsx.readFileSync(path.resolve(dir, hit.name)); total += bytes.length; out.push({ name: hit.name, bytes: new Uint8Array(bytes) }); } catch { /* gone meanwhile */ }
  }
  return out;
}

function registerModelFilesIpc({ ipcMain, getMainWindow, fs: fsx = fs }) {
  // Only the main window's own page may ask.
  const senderAllowed = (event) => {
    if (!getMainWindow) return true;
    const win = getMainWindow();
    return !!win && !!event && event.sender === win.webContents && (!event.senderFrame || event.senderFrame === event.sender.mainFrame);
  };
  const handle = (name, fn) => ipcMain.handle(name, async (event, ...args) => {
    if (!senderAllowed(event)) return { ok: false, error: "Untrusted request." };
    try { return await fn(...args); } catch (e) { return { ok: false, error: e && e.message ? e.message : String(e) }; }
  });
  handle("model-files:list", async (modelPath) => ({ ok: true, files: listNearby(modelPath, fsx) }));
  handle("model-files:read", async (modelPath, names) => ({ ok: true, files: readNearby(modelPath, names, fsx) }));
}

module.exports = { MODEL_EXTENSIONS, SIDE_EXTENSIONS, checkModelPath, listNearby, readNearby, registerModelFilesIpc };
