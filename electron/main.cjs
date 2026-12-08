// Electron main process: opens the window and reads/writes the vault file.
// It never sees the master password or the decrypted data: React encrypts
// everything before handing it over, so this side only moves encrypted JSON.

const { app, BrowserWindow, ipcMain, nativeTheme, screen, shell } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const bridge = require("./bridge.cjs");

const VAULT_FILE = () => path.join(app.getPath("userData"), "vault.pwvault");

// npm run electron:dev passes --dev-url=http://localhost:5173 to use Vite's dev server
const devUrl = process.argv.find((a) => a.startsWith("--dev-url="))?.slice("--dev-url=".length);

let mainWindow = null;

function createWindow() {
  // Open at about 85% of the screen, so large monitors get a large window
  const { width: sw, height: sh } = screen.getPrimaryDisplay().workAreaSize;
  const win = new BrowserWindow({
    width: Math.max(1000, Math.round(sw * 0.85)),
    height: Math.max(640, Math.round(sh * 0.85)),
    minWidth: 900,
    minHeight: 560,
    show: false,
    title: "Vault",
    icon: path.join(__dirname, "icon.png"), // taskbar and window icon
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#1e1e1e" : "#ffffff",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true, // the page can't touch Node or Electron directly
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow = win;
  win.on("closed", () => (mainWindow = null));
  win.once("ready-to-show", () => win.show());

  if (devUrl) win.loadURL(devUrl);
  else win.loadFile(path.join(__dirname, "..", "dist", "index.html"));

  // Links (like a login's website) open in the normal browser, never inside the app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (url !== win.webContents.getURL()) e.preventDefault();
  });
}

// ---- Vault file ----

ipcMain.handle("vault:load", async () => {
  try {
    return JSON.parse(await fs.readFile(VAULT_FILE(), "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") return null; // no vault yet
    throw new Error(`The vault file at ${VAULT_FILE()} can't be read: ${err.message}`);
  }
});

ipcMain.handle("vault:save", async (_event, file) => {
  if (file?.format !== "pwvault" || typeof file.data !== "string") {
    throw new Error("Refusing to save something that isn't an encrypted vault.");
  }
  // Write to a temporary file first, then rename: a crash mid-write
  // can never leave a half-written vault behind.
  const target = VAULT_FILE();
  const temp = `${target}.tmp`;
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(temp, JSON.stringify(file), "utf8");
  await fs.rename(temp, target);
});

// ---- Chrome extension ----

// The page tells us when it locks or unlocks, so the extension can ask
ipcMain.on("vault:status", (_event, status) => bridge.setStatus(status));
ipcMain.on("vault:fill-on-open", (_event, id) => bridge.setPendingFill(id));

// Questions about logins go to the React page, which answers with the matching ones.
// Each question gets a number, so the reply can find its way back to the right caller.
const waiting = new Map(); // number -> resolve function
let nextId = 1;

ipcMain.on("bridge:reply", (_event, { id, reply }) => {
  waiting.get(id)?.(reply);
  waiting.delete(id);
});

bridge.setPageHandler(
  (message) =>
    new Promise((resolve, reject) => {
      if (!mainWindow) return reject(new Error("Vault isn't open."));
      const id = nextId++;
      waiting.set(id, resolve);
      mainWindow.webContents.send("bridge:request", { id, message });
      // Don't keep the extension waiting forever if the page never answers
      setTimeout(() => {
        if (waiting.delete(id)) reject(new Error("Vault didn't answer."));
      }, 3000);
    }),
);

app.whenReady().then(() => {
  bridge.start(app.getPath("userData"));
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
