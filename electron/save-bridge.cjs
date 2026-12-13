"use strict";

// Electron ana süreç kayıt köprüsü: GUI'siz test edilebilir saf katman.
// Renderer tarafındaki checksum doğrulaması (save-integrity.js) ayrıca
// çalışır; ana süreç yalnız yapı ve boyut denetimi yapar.
const fs = require("node:fs");
const path = require("node:path");

const VALID_SLOTS = ["1", "2", "3", "auto"];
const MAX_PAYLOAD = 256000;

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
    (parsed.version !== 1 && parsed.version !== 2) ||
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

module.exports = { VALID_SLOTS, MAX_PAYLOAD, saveFileFor, assertPayload, writeSave, readSave };
