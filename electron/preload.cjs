// The only bridge between the web page and Electron.
// It exposes window.vaultFile (load, save) and window.vaultBridge (setStatus, onRequest), nothing else.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("vaultFile", {
  load: () => ipcRenderer.invoke("vault:load"),
  save: (file) => ipcRenderer.invoke("vault:save", file),
});

// Lets the Chrome extension know whether the vault is locked or unlocked
contextBridge.exposeInMainWorld("vaultBridge", {
  setStatus: (status) => ipcRenderer.send("vault:status", status),

  // Lets the page answer the extension's questions. Returns a function that stops listening.
  onRequest: (answer) => {
    const listener = async (_event, { id, message }) => {
      const reply = await answer(message);
      ipcRenderer.send("bridge:reply", { id, reply });
    };
    ipcRenderer.on("bridge:request", listener);
    return () => ipcRenderer.removeListener("bridge:request", listener);
  },
});
