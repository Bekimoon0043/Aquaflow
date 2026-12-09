// AF-PKG-005 — application menu + About dialog (LuxuryCon branding).
//
// File: Open Show / Save / Exit   ·   Help: About / Check for Updates / Documentation
// Menu actions that concern the show reach the renderer via preload-exposed events
// (window.aquaflow.onOpenShow / onSave); "Check for Updates" is wired to electron-updater
// in AF-PKG-007 (a no-op hook until then).

const { app, Menu, dialog, shell, BrowserWindow } = require("electron");
const path = require("path");
const fs = require("fs");

// Help > Open Logs Folder — the rotating main-process log and crash records (crash-log.js).
function openLogsFolder() {
  let dir;
  try { app.setAppLogsPath(); } catch { /* already set */ }
  try { dir = app.getPath("logs"); } catch { dir = path.join(app.getPath("userData"), "logs"); }
  try { fs.mkdirSync(dir, { recursive: true }); } catch { /* ignore */ }
  shell.openPath(dir).catch(() => {});
}

function sendToRenderer(channel, payload) {
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  if (win) win.webContents.send(channel, payload);
}

async function openShowDialog() {
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  const res = await dialog.showOpenDialog(win, {
    title: "Open AquaFlow Show",
    filters: [
      { name: "AquaFlow Project", extensions: ["aqua", "aquapkg", "aquashow"] },
      { name: "All Files", extensions: ["*"] },
    ],
    properties: ["openFile"],
  });
  if (!res.canceled && res.filePaths[0]) openShowHook(res.filePaths[0]);
}

function showAbout() {
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  dialog.showMessageBox(win, {
    type: "info",
    title: "About AquaFlow Studio",
    message: "AquaFlow Studio",
    detail:
      `by LuxuryCon — Exceed Yourself\n\n` +
      `Version ${app.getVersion()}\n` +
      `© ${new Date().getFullYear()} LuxuryCon. All rights reserved.\n\n` +
      `Fountain design, engineering, programming & operation platform.\n` +
      `Electron ${process.versions.electron} · Chromium ${process.versions.chrome} · Node ${process.versions.node}`,
    buttons: ["OK"],
    icon: path.join(__dirname, "assets", "icon.png"),
  });
}

// AF-PKG-007 replaces this with the real electron-updater check.
let checkForUpdatesHook = () => {
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  dialog.showMessageBox(win, { type: "info", title: "Check for Updates",
    message: "Update checking is configured on launch.", buttons: ["OK"] });
};
function setCheckForUpdatesHook(fn) { checkForUpdatesHook = fn; }
// main.js routes File > Open Show through its renderer-ready queue (open-queue.js).
let openShowHook = (filePath) => sendToRenderer("open-show", filePath);
function setOpenShowHook(fn) { openShowHook = fn; }

function buildMenu() {
  const template = [
    {
      label: "File",
      submenu: [
        { label: "Open Show…", accelerator: "CmdOrCtrl+O", click: openShowDialog },
        { label: "Save", accelerator: "CmdOrCtrl+S", click: () => sendToRenderer("menu-save") },
        // AF-NEXT-006 — Save As picks a new path; Package embeds assets into an .aquapkg.
        { label: "Save As…", accelerator: "CmdOrCtrl+Shift+S", click: () => sendToRenderer("menu-save-as") },
        { label: "Package Project (.aquapkg)…", click: () => sendToRenderer("menu-package") },
        { type: "separator" },
        { label: "Exit", accelerator: "CmdOrCtrl+Q", role: "quit" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
        { type: "separator" },
        // DevTools no longer open at startup (devtools.js); this is the on-demand way in.
        { label: "Toggle Developer Tools", role: "toggleDevTools", accelerator: "CmdOrCtrl+Shift+I" },
      ],
    },
    {
      label: "Help",
      submenu: [
        { label: "Documentation", click: () => shell.openExternal("https://luxuryconworld.com/aquaflow/docs") },
        { label: "Check for Updates…", click: () => checkForUpdatesHook() },
        { label: "Open Logs Folder", click: openLogsFolder },
        { type: "separator" },
        { label: "About AquaFlow Studio", click: showAbout },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

module.exports = { buildMenu, showAbout, setCheckForUpdatesHook, setOpenShowHook };
