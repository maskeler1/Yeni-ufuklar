"use strict";

// Electron ana süreç kayıt köprüsü: GUI'siz test edilebilir saf katman.
// Renderer tarafındaki checksum doğrulaması (save-integrity.js) ayrıca
// çalışır; ana süreç yalnız yapı ve boyut denetimi yapar.
const fs = require("node:fs");
const path = require("node:path");

// 0.32.0: "a", "b", "c" oyuncunun kendi kayıt yuvaları.
const VALID_SLOTS = ["1", "2", "3", "auto", "a", "b", "c"];
// Madde-D — eski 256000 sınırı ~20. günden sonraki kayıtları reddediyordu
// (60. gün kaydı ~320 bin karakter). Oyun tarafı sınırıyla aynı.
const MAX_PAYLOAD = 4000000;

function saveFileFor(directory, slot) {
  if (!VALID_SLOTS.includes(String(slot)))
    throw new Error("Invalid save slot");
  return path.join(directory, "slot-" + slot + ".json");
}

function assertPayload(payload) {
  if (typeof payload !== "string" || payload.length > MAX_PAYLOAD)
    throw new Error("Invalid save payload");
  const parsed = JSON.parse(payload);
  if (
    !parsed ||
    (parsed.version !== 1 &&
      parsed.version !== 2 &&
      parsed.version !== 3) ||
    !parsed.state
  )
    throw new Error("Invalid save data");
  return parsed;
}

function writeSave(directory, slot, payload) {
  assertPayload(payload);
  fs.mkdirSync(directory, { recursive: true });
  const target = saveFileFor(directory, slot);
  const temporary = target + ".tmp";
  fs.writeFileSync(temporary, payload, "utf8");
  fs.renameSync(temporary, target);
  return target;
}

function readSave(directory, slot) {
  const target = saveFileFor(directory, slot);
  return fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null;
}

// Denetim P2: ana süreçte bloklayıcı olmayan asenkron varyantlar.
async function writeSaveAsync(directory, slot, payload) {
  assertPayload(payload);
  await fs.promises.mkdir(directory, { recursive: true });
  const target = saveFileFor(directory, slot);
  const temporary = target + ".tmp";
  await fs.promises.writeFile(temporary, payload, "utf8");
  await fs.promises.rename(temporary, target);
  return target;
}

async function readSaveAsync(directory, slot) {
  const target = saveFileFor(directory, slot);
  try {
    return await fs.promises.readFile(target, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

module.exports = {
  VALID_SLOTS,
  MAX_PAYLOAD,
  saveFileFor,
  assertPayload,
  writeSave,
  readSave,
  writeSaveAsync,
  readSaveAsync,
};
