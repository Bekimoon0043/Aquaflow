// Launch/second-instance project opens must survive the license gate: they are held until the
// renderer signals that its open handler (ProjectRecoveryHost) is mounted.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { createOpenQueue, openPathFromArgv, isDrawingPath, readDrawing, READY_CHANNEL, OPEN_CHANNEL, DRAWING_CHANNEL } = require("../open-queue");

const harness = () => {
  const sent = [];
  let windowAlive = true;
  const q = createOpenQueue({ send: (p) => { if (!windowAlive) return false; sent.push(p); return true; } });
  return { q, sent, kill: () => { windowAlive = false; }, revive: () => { windowAlive = true; } };
};

test("a path opened at launch is held until the renderer signals ready, then delivered once", () => {
  const { q, sent } = harness();
  q.enqueue("C:\\shows\\Lebu.aquapkg");
  assert.deepEqual(sent, [], "nothing is sent while the license gate is up");
  assert.deepEqual(q.pending(), ["C:\\shows\\Lebu.aquapkg"]);
  q.markReady();
  assert.deepEqual(sent, ["C:\\shows\\Lebu.aquapkg"]);
  q.markReady();
  assert.deepEqual(sent, ["C:\\shows\\Lebu.aquapkg"], "a second ready signal does not re-open");
  assert.deepEqual(q.pending(), []);
});

test("second-instance opens before ready: the newest request wins; after ready they go straight through", () => {
  const { q, sent } = harness();
  q.enqueue("C:\\a.aqua");
  q.enqueue("C:\\b.aquapkg");
  q.markReady();
  assert.deepEqual(sent, ["C:\\b.aquapkg"]);
  q.enqueue("C:\\c.aquashow");
  assert.deepEqual(sent, ["C:\\b.aquapkg", "C:\\c.aquashow"]);
});

test("a reload/crash puts the queue back on hold; an undeliverable path stays queued", () => {
  const { q, sent, kill, revive } = harness();
  q.markReady();
  q.markNotReady();
  q.enqueue("C:\\d.aqua");
  assert.deepEqual(sent, []);
  kill();
  q.markReady();
  assert.deepEqual(sent, [], "window gone: not delivered");
  assert.deepEqual(q.pending(), ["C:\\d.aqua"]);
  revive();
  q.markReady();
  assert.deepEqual(sent, ["C:\\d.aqua"]);
});

test("empty/invalid paths are ignored and send is required", () => {
  const { q, sent } = harness();
  q.markReady();
  q.enqueue(null); q.enqueue(""); q.enqueue(42);
  assert.deepEqual(sent, []);
  assert.throws(() => createOpenQueue({}));
});

test("main.js and preload.js are wired to the ready signal (no send on did-finish-load)", () => {
  const dir = path.join(__dirname, "..");
  const main = fs.readFileSync(path.join(dir, "main.js"), "utf8");
  const preload = fs.readFileSync(path.join(dir, "preload.js"), "utf8");
  const builder = fs.readFileSync(path.join(dir, "electron-builder.yml"), "utf8");
  assert.equal(READY_CHANNEL, "renderer:ready-for-open");
  assert.equal(OPEN_CHANNEL, "open-show");
  assert.match(main, /ipcMain\.on\(READY_CHANNEL/);
  assert.match(main, /openQueue\.enqueue\(filePath\)/);
  assert.doesNotMatch(main, /pendingOpenPath/);
  assert.match(main, /setOpenShowHook\(handleOpenShow\)/);
  assert.match(preload, /signalReadyForOpen\(\)\s*\{\s*ipcRenderer\.send\("renderer:ready-for-open"\)/);
  assert.match(builder, /- open-queue\.js/);
  const host = fs.readFileSync(path.join(dir, "..", "frontend", "src", "components", "ProjectRecoveryHost.jsx"), "utf8");
  assert.match(host, /signalReadyForOpen/);
});

test("argv: projects and AutoCAD drawings are found; switches and missing files are not", () => {
  const exists = (p) => !p.includes("missing");
  assert.equal(openPathFromArgv(["AquaFlow Studio.exe", "--flag=C:\\x.dwg", "C:\\My docs\\Plaza - AquaFlow.DWG"], exists), "C:\\My docs\\Plaza - AquaFlow.DWG");
  assert.equal(openPathFromArgv(["app.exe", "C:\\a.dxf"], exists), "C:\\a.dxf");
  assert.equal(openPathFromArgv(["app.exe", "C:\\a.aquapkg"], exists), "C:\\a.aquapkg");
  assert.equal(openPathFromArgv(["app.exe", "C:\\missing.dwg"], exists), null);
  assert.equal(openPathFromArgv(["app.exe", "C:\\a.png"], exists), null);
  assert.equal(openPathFromArgv(undefined, exists), null);
  assert.equal(isDrawingPath("C:\\a.dwg"), true);
  assert.equal(isDrawingPath("C:\\a.aqua"), false);
});

test("readDrawing sends only the name and bytes, and refuses empty or oversized files", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aquaflow-open-"));
  try {
    const file = path.join(dir, "Plaza - AquaFlow.dwg");
    fs.writeFileSync(file, "AC1032xx");
    const got = readDrawing(file, 100);
    assert.deepEqual(Object.keys(got), ["name", "bytes"]);
    assert.equal(got.name, "Plaza - AquaFlow.dwg");
    assert.equal(Buffer.from(got.bytes).toString(), "AC1032xx");
    assert.throws(() => readDrawing(file, 4), /larger/);
    fs.writeFileSync(file, "");
    assert.throws(() => readDrawing(file, 100), /empty/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("main.js and preload.js agree on the drawing channel", () => {
  const dir = path.join(__dirname, "..");
  assert.equal(DRAWING_CHANNEL, "open-drawing");
  assert.match(fs.readFileSync(path.join(dir, "main.js"), "utf8"), /send\(DRAWING_CHANNEL, readDrawing\(filePath, MAX_CAD_BYTES\)\)/);
  assert.match(fs.readFileSync(path.join(dir, "preload.js"), "utf8"), /ipcRenderer\.on\("open-drawing"/);
});
