// The only bridge between the web page and Electron.
// It exposes window.vaultFile (load, save) and window.vaultBridge (setStatus), nothing else.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("vaultFile", {
  load: () => ipcRenderer.invoke("vault:load"),
  save: (file) => ipcRenderer.invoke("vault:save", file),
});

// Lets the Chrome extension know whether the vault is locked or unlocked
contextBridge.exposeInMainWorld("vaultBridge", {
  setStatus: (status) => ipcRenderer.send("vault:status", status),
});
