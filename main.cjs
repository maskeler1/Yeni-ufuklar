"use strict";

const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const { writeSave: writeSaveFile, readSave: readSaveFile } = require("./electron/save-bridge.cjs");

const saveDirectory = () => path.join(app.getPath("userData"), "saves");
ipcMain.on("game-save", (event, slot, payload) => {
  try {
    writeSaveFile(saveDirectory(), slot, payload);
    event.returnValue = { ok: true };
  } catch (error) {
    console.error("Game save failed:", error);
    event.returnValue = { ok: false, error: error.message };
  }
});
ipcMain.on("game-load", (event, slot) => {
  try {
    event.returnValue = readSaveFile(saveDirectory(), slot);
  } catch (error) {
    console.error("Game load failed:", error);
    event.returnValue = null;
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
