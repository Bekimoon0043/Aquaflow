// AquaFlow Render: the desktop window round the render engine (built to ../web).
//   "AquaFlow Render.exe" [project.aquapkg]           open a project
//   "AquaFlow Render.exe" --job job.json              render without a window, then quit
//     job: { project, out, kind: "still"|"video"|"sequence"|"views", t, from, to, fps, width, height, quality, sound, view, look,
//            motionBlur, shutter }     out: a file (still, video) or a folder (sequence: numbered PNG frames; views: one still a view)
const { app, BrowserWindow, dialog, ipcMain, protocol, shell, Menu, net } = require("electron");
const fs = require("fs"), path = require("path"), { pathToFileURL } = require("url");

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const jobFile = arg("--job"), WEB = path.join(__dirname, "web"), EXT = /\.(aquapkg|aquashow|aqua|json)$/i;
if (jobFile || arg("--user-data-dir")) app.setPath("userData", arg("--user-data-dir") || path.join(app.getPath("temp"), `aquaflow-render-job-${process.pid}`));
app.commandLine.appendSwitch("ignore-gpu-blocklist"); app.commandLine.appendSwitch("use-angle", "d3d11"); app.commandLine.appendSwitch("force_high_performance_gpu");
// Background windows must keep rendering at full speed.
for (const s of ["disable-renderer-backgrounding", "disable-background-timer-throttling", "disable-backgrounding-occluded-windows"]) app.commandLine.appendSwitch(s);
protocol.registerSchemesAsPrivileged([{ scheme: "afr", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

const fromArgv = (v) => v.slice(1).find((a) => EXT.test(a) && !a.startsWith("--") && a !== jobFile && fs.existsSync(a));
const read = (p) => ({ name: path.basename(p), bytes: fs.readFileSync(p) });
let win = null, ready = false, waiting = jobFile ? null : fromArgv(process.argv);
const send = (p) => { if (!ready) { waiting = p; return; } try { win.webContents.send("open", read(p)); } catch (e) { dialog.showErrorBox("AquaFlow Render", `The file could not be read.\n${e.message}`); } };

if (!jobFile && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", (_e, argv) => { const p = fromArgv(argv); if (win) { if (win.isMinimized()) win.restore(); win.focus(); } if (p) send(p); });
  app.whenReady().then(async () => {
    protocol.handle("afr", (req) => {
      const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, "") || "index.html", file = path.normalize(path.join(WEB, rel));
      if (!file.startsWith(WEB + path.sep) || !fs.existsSync(file)) return new Response("Not found", { status: 404 });
      return net.fetch(pathToFileURL(file).toString());
    });
    Menu.setApplicationMenu(null);
    win = new BrowserWindow({ width: 1480, height: 900, minWidth: 980, minHeight: 620, show: false, backgroundColor: "#101214", title: `AquaFlow Render ${app.getVersion()}`, icon: path.join(__dirname, "icon.ico"),
      webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
    win.on("page-title-updated", (e) => e.preventDefault());   // keep the version in the title bar
    win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    let busy = false; ipcMain.on("busy", (_e, b) => { busy = !!b; });
    win.on("close", (e) => { if (busy && !jobFile && dialog.showMessageBoxSync(win, { type: "question", buttons: ["Keep rendering", "Stop and close"], defaultId: 0, cancelId: 0, message: "A render is still running.", detail: "Closing now ends it. What is already on disk stays: the frames of an image sequence, and a film up to its last second." }) === 0) e.preventDefault(); });
    if (jobFile) { win.webContents.on("console-message", (_e, l, m) => { if (l >= 2) console.log("[page]", m.slice(0, 400)); }); win.webContents.on("render-process-gone", (_e, d) => { console.error("page gone", d.reason); app.exit(3); }); }
    await win.loadURL("afr://app/index.html");
    if (jobFile) return runJob(); win.show();
  });
  app.on("window-all-closed", () => app.quit());
}

ipcMain.on("ready", () => { ready = true; if (waiting) { const p = waiting; waiting = null; send(p); } });
ipcMain.handle("open-project", async () => { const r = await dialog.showOpenDialog(win, { title: "Open AquaFlow project", properties: ["openFile"], filters: [{ name: "AquaFlow project", extensions: ["aquapkg", "aquashow", "aqua", "json"] }] }); return r.canceled ? null : read(r.filePaths[0]); });
ipcMain.handle("save", async (_e, name, bytes) => {
  const ext = path.extname(name).slice(1), dir = app.getPath(ext === "png" ? "pictures" : "videos");
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(dir, path.basename(name)), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  if (r.canceled) return null; await fs.promises.writeFile(r.filePath, Buffer.from(bytes)); return r.filePath;
});

// Files the page may write or read back: only what the user chose in a dialog (or a job's "out"), and files directly inside a chosen folder.
const granted = { files: new Set(), dirs: new Set() }, low = (p) => path.resolve(String(p)).toLowerCase();
const grantFile = (p) => { granted.files.add(low(p)); return path.resolve(p); }, grantDir = (p) => { granted.dirs.add(low(p)); return path.resolve(p); };
/** The path of a granted file (name empty), or of the file `name` inside a granted folder. Anything else is refused. */
function allowed(base, name) {
  if (name === undefined || name === null || name === "") { if (granted.files.has(low(base))) return path.resolve(base); throw new Error("This file was not chosen for saving."); }
  const n = String(name); if (!granted.dirs.has(low(base)) || n !== path.basename(n) || n === "." || n === "..") throw new Error("This folder was not chosen for saving.");
  return path.join(path.resolve(base), n);
}
const buf = (bytes) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
/** A film is chosen before it is rendered; it is written there while it renders. The same name as .mp4 and .webm is granted (the encoder decides). */
ipcMain.handle("choose-save", async (_e, name) => {
  const ext = path.extname(name).slice(1) || "mp4", r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath(ext === "png" ? "pictures" : "videos"), path.basename(name)), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  if (r.canceled) return null; const stem = r.filePath.replace(/\.[^.\\/]+$/, ""); for (const x of ["mp4", "webm"]) grantFile(`${stem}.${x}`); return grantFile(r.filePath);
});
ipcMain.handle("choose-folder", async (_e, title) => { const r = await dialog.showOpenDialog(win, { title: title || "Choose a folder", defaultPath: app.getPath("videos"), properties: ["openDirectory", "createDirectory"] }); return r.canceled ? null : grantDir(r.filePaths[0]); });
ipcMain.handle("list-folder", async (_e, dir) => {
  if (!granted.dirs.has(low(dir))) throw new Error("This folder was not chosen for saving."); const out = [];
  for (const d of await fs.promises.readdir(dir, { withFileTypes: true })) if (d.isFile()) out.push({ name: d.name, size: (await fs.promises.stat(path.join(dir, d.name))).size });
  return out;
});
ipcMain.handle("read-file", async (_e, base, name) => { try { return await fs.promises.readFile(allowed(base, name)); } catch (e) { if (e.code === "ENOENT") return null; throw e; } });
// Whole files are written beside their place and moved into it: a file that is there is complete (a frame counts as rendered only then).
ipcMain.handle("write-file", async (_e, base, name, bytes) => { const file = allowed(base, name), part = `${file}.part`; await fs.promises.writeFile(part, buf(bytes)); await fs.promises.rename(part, file); return file; });
ipcMain.handle("remove-file", async (_e, base, name) => { await fs.promises.rm(allowed(base, name), { force: true }); });
// A film is written piece by piece while it renders, and pushed to the disk every few seconds.
const streams = new Map(); let streamId = 0;
ipcMain.handle("stream-open", async (_e, file) => { const fd = await fs.promises.open(allowed(file), "w"); streams.set(++streamId, { fd, synced: Date.now() }); return streamId; });
ipcMain.handle("stream-write", async (_e, id, bytes, position) => {
  const s = streams.get(id); if (!s) throw new Error("The film file is not open."); await s.fd.write(buf(bytes), 0, bytes.byteLength, position);
  if (Date.now() - s.synced > 5000) { s.synced = Date.now(); await s.fd.datasync().catch(() => {}); }
});
ipcMain.handle("stream-reset", async (_e, id) => { await streams.get(id)?.fd.truncate(0); });
ipcMain.handle("stream-close", async (_e, id) => { const s = streams.get(id); streams.delete(id); if (s) { await s.fd.datasync().catch(() => {}); await s.fd.close(); } });

async function runJob() {
  try {
    const job = JSON.parse(fs.readFileSync(jobFile, "utf8").replace(/^﻿/, "")), { project, out, ...opt } = job;
    if (!project || !out) throw new Error('The job needs "project" and "out".');
    const got = new Promise((ok, bad) => { ipcMain.once("job-done", (_e, r) => (r.error ? bad(new Error(r.error)) : ok(r))); });
    ipcMain.on("job-progress", (_e, i, n) => { if (i === n || i % 25 === 0) console.log(`frame ${i} of ${n}`); });
    // A sequence and the views go into a folder; a film is written to its file while it renders (the page gets the place); a still comes back as bytes.
    const folder = opt.kind === "sequence" || opt.kind === "views", place = path.resolve(out);
    fs.mkdirSync(folder ? place : path.dirname(place), { recursive: true }); if (folder) grantDir(place); else { const stem = place.replace(/\.[^.\\/]+$/, ""); for (const x of ["mp4", "webm"]) grantFile(`${stem}.${x}`); grantFile(place); }
    win.webContents.send("job", { ...read(project), opt, out: place }); const r = await got;
    if (r.bytes) fs.writeFileSync(place, Buffer.from(r.bytes)); console.log(JSON.stringify({ out: r.info?.file || place, ...(r.bytes ? { bytes: r.bytes.length } : {}), ...r.info })); app.exit(0);
  } catch (e) { console.error(`Job failed: ${e.message}`); app.exit(1); }
}
