const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("afrDesktop", {
  openProject: () => ipcRenderer.invoke("open-project"), save: (name, bytes) => ipcRenderer.invoke("save", name, bytes),
  onOpen: (cb) => ipcRenderer.on("open", (_e, f) => cb(f)), ready: () => ipcRenderer.send("ready"), busy: (b) => ipcRenderer.send("busy", b),
  onJob: (cb) => ipcRenderer.on("job", (_e, j) => cb(j)), jobDone: (r) => ipcRenderer.send("job-done", r), jobProgress: (i, n) => ipcRenderer.send("job-progress", i, n),
  // Rendering to disk: only into a file or folder the user chose (chooseSave, chooseFolder) or a job's "out". name: a file in a chosen folder; null: the chosen file itself.
  chooseSave: (name) => ipcRenderer.invoke("choose-save", name), chooseFolder: (title) => ipcRenderer.invoke("choose-folder", title), listFolder: (dir) => ipcRenderer.invoke("list-folder", dir),
  readFile: (base, name) => ipcRenderer.invoke("read-file", base, name), writeFile: (base, name, bytes) => ipcRenderer.invoke("write-file", base, name, bytes), removeFile: (base, name) => ipcRenderer.invoke("remove-file", base, name),
  openStream: (file) => ipcRenderer.invoke("stream-open", file), writeStream: (id, bytes, position) => ipcRenderer.invoke("stream-write", id, bytes, position), resetStream: (id) => ipcRenderer.invoke("stream-reset", id), closeStream: (id) => ipcRenderer.invoke("stream-close", id),
});
