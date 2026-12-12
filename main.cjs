"use strict";

const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const saveDirectory = () => path.join(app.getPath("userData"), "saves");
function saveFile(slot) {
  if (!["1", "2", "3", "auto"].includes(String(slot))) throw new Error("Invalid save slot");
  return path.join(saveDirectory(), "slot-" + slot + ".json");
}
ipcMain.on("game-save", (event, slot, payload) => {
  try {
    if (typeof payload !== "string" || payload.length > 256000) throw new Error("Invalid save payload");
    const parsed = JSON.parse(payload);
    if (!parsed || parsed.version !== 1 || !parsed.state) throw new Error("Invalid save data");
    fs.mkdirSync(saveDirectory(), { recursive: true });
    const target = saveFile(slot);
    const temporary = target + ".tmp";
    fs.writeFileSync(temporary, payload, "utf8");
    fs.renameSync(temporary, target);
    event.returnValue = { ok: true };
  } catch (error) {
    console.error("Game save failed:", error);
    event.returnValue = { ok: false, error: error.message };
  }
});
ipcMain.on("game-load", (event, slot) => {
  try {
    const target = saveFile(slot);
    event.returnValue = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null;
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
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
