"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const bridge = require("../../electron/save-bridge.cjs");

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "yeni-ufuklar-bridge-"));
}

const validV2 = JSON.stringify({
  version: 2,
  savedAt: "2026-12-12T00:00:00.000Z",
  state: { id: "p1", mode: "endless", day: 12 },
  events: [],
  speed: "1",
  checksum: "abc123",
});

test(" Electron köprüsü geçerli slotlara izin verir, geçersizi reddeder", () => {
  for (const slot of ["1", "2", "3", "auto"]) {
    assert.match(bridge.saveFileFor(tempDir(), slot), /slot-[^/]+\.json$/);
  }
  assert.throws(() => bridge.saveFileFor(tempDir(), "4"), /Invalid save slot/);
  assert.throws(
    () => bridge.saveFileFor(tempDir(), "../x"),
    /Invalid save slot/,
  );
});

test("Kayıt payload'u v1 ve v2'yi kabul eder, bozuğu reddeder", () => {
  const v1 = JSON.stringify({ version: 1, state: { id: "p" }, events: [] });
  assert.equal(bridge.assertPayload(v1).version, 1);
  const parsed = bridge.assertPayload(validV2);
  assert.equal(parsed.version, 2);
  assert.equal(parsed.state.mode, "endless");

  assert.throws(() => bridge.assertPayload(null), /Invalid save payload/);
  assert.throws(() => bridge.assertPayload(123), /Invalid save payload/);
  assert.throws(
    () => bridge.assertPayload("x".repeat(bridge.MAX_PAYLOAD + 1)),
    /Invalid save payload/,
  );
  assert.throws(
    () => bridge.assertPayload(JSON.stringify({ version: 2 })),
    /Invalid save data/,
  );
  assert.throws(() => bridge.assertPayload("bozuk-json{"), /JSON|Unexpected/);
});

test("Kaydet/yükle tur atımı: 1-2-3 ve auto yuvaları korunur", () => {
  const dir = tempDir();
  const payload1 = JSON.stringify({
    version: 2,
    state: { id: "p1", mode: "challenge", day: 60 },
    events: [],
    speed: "2",
    checksum: "s1",
  });
  const payloadAuto = JSON.stringify({
    version: 2,
    state: { id: "p1", mode: "sandbox", day: 7 },
    events: [],
    speed: "1",
    checksum: "sa",
  });
  bridge.writeSave(dir, "1", payload1);
  bridge.writeSave(dir, "auto", payloadAuto);

  assert.equal(bridge.readSave(dir, "1"), payload1);
  assert.equal(bridge.readSave(dir, "auto"), payloadAuto);
  assert.equal(bridge.readSave(dir, "2"), null);

  // Mod alanı dosyada aynen korunur
  assert.equal(JSON.parse(bridge.readSave(dir, "1")).state.mode, "challenge");
  assert.equal(JSON.parse(bridge.readSave(dir, "auto")).state.mode, "sandbox");

  // Geçersiz slot okumada da fırlatır
  assert.throws(() => bridge.readSave(dir, "hack"), /Invalid save slot/);
});

test("Asenkron köprü atomik yazar ve EXCLUSIVE yoklamada null döner", async () => {
  const dir = tempDir();
  await bridge.writeSaveAsync(dir, "2", validV2);
  assert.equal(await bridge.readSaveAsync(dir, "2"), validV2);
  assert.equal(await bridge.readSaveAsync(dir, "3"), null);
  await assert.rejects(
    () => bridge.writeSaveAsync(dir, "hack", validV2),
    /Invalid save slot/,
  );
});

test("Köprü v3 kayıtlarını kabul eder, v4'ü reddeder", () => {
  const v3 = JSON.stringify({
    version: 3,
    state: { id: "p1" },
    chronicle: [],
  });
  assert.doesNotThrow(() => bridge.assertPayload(v3));
  const v4 = JSON.stringify({ version: 4, state: { id: "p1" } });
  assert.throws(() => bridge.assertPayload(v4), /Invalid save data/);
});
