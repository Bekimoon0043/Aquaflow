// AquaFlow Render: the desktop window round the render engine (built to ../web).
//   "AquaFlow Render.exe" [project.aquapkg]           open a project
//   "AquaFlow Render.exe" --job job.json              render without a window, then quit
//     job: { project, out, kind: "still"|"video", t, from, to, fps, width, height, quality, sound, view, look }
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
    win.on("close", (e) => { if (busy && !jobFile && dialog.showMessageBoxSync(win, { type: "question", buttons: ["Keep rendering", "Stop and close"], defaultId: 0, cancelId: 0, message: "A video is still being rendered.", detail: "Closing now loses it." }) === 0) e.preventDefault(); });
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

async function runJob() {
  try {
    const job = JSON.parse(fs.readFileSync(jobFile, "utf8").replace(/^﻿/, "")), { project, out, ...opt } = job;
    if (!project || !out) throw new Error('The job needs "project" and "out".');
    const got = new Promise((ok, bad) => { ipcMain.once("job-done", (_e, r) => (r.error ? bad(new Error(r.error)) : ok(r))); });
    ipcMain.on("job-progress", (_e, i, n) => { if (i === n || i % 25 === 0) console.log(`frame ${i} of ${n}`); });
    win.webContents.send("job", { ...read(project), opt }); const r = await got;
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.writeFileSync(out, Buffer.from(r.bytes)); console.log(JSON.stringify({ out, bytes: r.bytes.length, ...r.info })); app.exit(0);
  } catch (e) { console.error(`Job failed: ${e.message}`); app.exit(1); }
}
