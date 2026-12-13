"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("yeniUfuklarStorage", Object.freeze({
  // Denetim P2: büyük veri yolları asenkron invoke.
  save(slot, payload) {
    return ipcRenderer.invoke("game-save", String(slot), payload);
  },
  load(slot) {
    return ipcRenderer.invoke("game-load", String(slot));
  },
  // Acil senkron kayıt (pagehide) — yalnız bu yol sendSync kullanır.
  saveSync(slot, payload) {
    return ipcRenderer.sendSync("game-save-sync", String(slot), payload);
  },
  // Render döngüsüyle senkron, ucuz varlık yoklaması (existsSync).
  hasSync(slot) {
    return ipcRenderer.sendSync("game-has", String(slot));
  }
}));
