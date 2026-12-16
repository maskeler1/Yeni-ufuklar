"use strict";

const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const {
  writeSave: writeSaveFile,
  saveFileFor,
  writeSaveAsync,
  readSaveAsync,
} = require("./electron/save-bridge.cjs");
const fs = require("node:fs");

const saveDirectory = () => path.join(app.getPath("userData"), "saves");
// Denetim P2: kayıt/yükleme asenkron invoke (ana süreci bloklamaz).
ipcMain.handle("game-save", async (_event, slot, payload) => {
  try {
    await writeSaveAsync(saveDirectory(), slot, payload);
    return { ok: true };
  } catch (error) {
    console.error("Game save failed:", error);
    return { ok: false, error: error.message };
  }
});
ipcMain.handle("game-load", async (_event, slot) => {
  try {
    return await readSaveAsync(saveDirectory(), slot);
  } catch (error) {
    console.error("Game load failed:", error);
    return null;
  }
});
// Acil senkron kayıt (pagehide): invoke sayfa kapanışına yetişmez.
ipcMain.on("game-save-sync", (event, slot, payload) => {
  try {
    writeSaveFile(saveDirectory(), slot, payload);
    event.returnValue = { ok: true };
  } catch (error) {
    console.error("Game save failed:", error);
    event.returnValue = { ok: false, error: error.message };
  }
});
// Render döngüsüyle senkron varlık sorusu — yalnızca existsSync (ucuz).
ipcMain.on("game-has", (event, slot) => {
  try {
    event.returnValue = fs.existsSync(saveFileFor(saveDirectory(), slot));
  } catch {
    event.returnValue = false;
  }
});
function createWindow() {
  const indexPath = path.join(__dirname, "index.html");
  const indexUrl = pathToFileURL(indexPath).href;
  const window = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: "#101815",
    autoHideMenuBar: true,
    title: "Yeni Ufuklar — Ülke Yönetim Simülatörü",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false
    }
  });

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (url !== indexUrl) event.preventDefault();
  });
  window.webContents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });
  window.loadFile(indexPath);
}

app.whenReady().then(() => {
  app.setAppUserModelId("com.yeniufuklar.strategy");
  // Test/duman izolasyonu: kullanıcı verisi yönlendirilebilir.
  if (process.env.YENI_UFKUKLAR_USER_DATA)
    app.setPath("userData", process.env.YENI_UFKUKLAR_USER_DATA);
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
