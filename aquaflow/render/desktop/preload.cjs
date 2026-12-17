const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("afrDesktop", {
  openProject: () => ipcRenderer.invoke("open-project"), save: (name, bytes) => ipcRenderer.invoke("save", name, bytes),
  onOpen: (cb) => ipcRenderer.on("open", (_e, f) => cb(f)), ready: () => ipcRenderer.send("ready"), busy: (b) => ipcRenderer.send("busy", b),
  onJob: (cb) => ipcRenderer.on("job", (_e, j) => cb(j)), jobDone: (r) => ipcRenderer.send("job-done", r), jobProgress: (i, n) => ipcRenderer.send("job-progress", i, n),
});
