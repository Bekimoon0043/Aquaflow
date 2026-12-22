// Model import: pictures near a chosen model are listed and read; nothing else is.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { listNearby, readNearby, checkModelPath, registerModelFilesIpc } = require("../model-files");

function tree() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "aquaflow-model-files-"));
  const put = (rel, text = "x") => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
  const model = put("villa/source/villa.fbx", "fbx");
  put("villa/source/villa.mtl"); put("villa/source/notes.txt"); put("villa/source/villa.fbm/wall.jpg", "jpg!");
  put("villa/source/a/b/c/deep.png"); put("villa/source/a/b/c/d/too-deep.png"); put("villa/source/.hidden/secret.png");
  put("villa/textures/roof.tga", "tga"); put("villa/textures/readme.exe"); put("villa/other/elsewhere.png"); put("secret.png");
  return { root, model };
}

test("lists pictures, .mtl and .bin in the model's folder, its sub-folders and the textures folder beside it", () => {
  const { model } = tree();
  const names = listNearby(model).map((f) => f.name).sort();
  assert.deepEqual(names, ["../textures/roof.tga", "a/b/c/deep.png", "villa.fbm/wall.jpg", "villa.mtl"]);
});

test("reads only names that the listing holds", () => {
  const { model } = tree();
  const got = readNearby(model, ["villa.fbm/wall.jpg", "../textures/roof.tga", "../other/elsewhere.png", "../../secret.png", "notes.txt", "villa.fbx", "..\\..\\secret.png"]);
  assert.deepEqual(got.map((f) => f.name).sort(), ["../textures/roof.tga", "villa.fbm/wall.jpg"]);
  assert.equal(Buffer.from(got.find((f) => f.name === "villa.fbm/wall.jpg").bytes).toString(), "jpg!");
});

test("refuses anything that is not an existing model file", () => {
  const { root, model } = tree();
  assert.throws(() => checkModelPath(path.join(root, "secret.png")), /Not a 3D model/);
  assert.throws(() => checkModelPath("villa.fbx"), /Not a 3D model/);
  assert.throws(() => checkModelPath(path.join(root, "gone.fbx")), /no longer there/);
  assert.throws(() => listNearby(path.join(root, "villa")), /Not a 3D model/);
  assert.equal(checkModelPath(model), path.resolve(model));
});

test("the IPC answers { ok, files } and reports a bad path in words", async () => {
  const { model, root } = tree(), handlers = {};
  registerModelFilesIpc({ ipcMain: { handle: (name, fn) => { handlers[name] = fn; } } });
  const listed = await handlers["model-files:list"]({}, model);
  assert.equal(listed.ok, true); assert.equal(listed.files.length, 4);
  const read = await handlers["model-files:read"]({}, model, ["villa.mtl"]);
  assert.equal(read.ok, true); assert.equal(read.files[0].name, "villa.mtl");
  const bad = await handlers["model-files:list"]({}, path.join(root, "secret.png"));
  assert.equal(bad.ok, false); assert.match(bad.error, /Not a 3D model/);
});

test("the IPC answers only the main window", async () => {
  const { model } = tree(), handlers = {}, webContents = { mainFrame: {} };
  registerModelFilesIpc({ ipcMain: { handle: (name, fn) => { handlers[name] = fn; } }, getMainWindow: () => ({ webContents }) });
  assert.equal((await handlers["model-files:list"]({ sender: webContents }, model)).ok, true);
  assert.equal((await handlers["model-files:list"]({ sender: {} }, model)).ok, false);
});
