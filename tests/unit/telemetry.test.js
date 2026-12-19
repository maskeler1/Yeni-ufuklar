"use strict";

// FAZ C15 — Telemetri birim testleri: etkinleştirme, kayıt sınırı,
// dışa aktarma ve yerel depolama kalıcılığı.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/telemetry.js"];

function readProjectFile(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function makeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => void map.set(key, String(value)),
    removeItem: (key) => void map.delete(key),
    clear: () => map.clear(),
    _dump: () => Object.fromEntries(map),
  };
}

function loadData(storage) {
  const context = vm.createContext(storage ? { localStorage: storage } : {});
  for (const file of dataFiles) {
    vm.runInContext(readProjectFile(file), context, { filename: file });
  }
  return context.YeniUfuklarData;
}

const data = loadData(makeStorage());
const T = data.telemetry;

test("varsayılan olarak kapalı gelir", () => {
  assert.equal(T.isEnabled(), false);
  const out = T.record("test", "mesaj");
  assert.equal(out, false); // kapalıyken kayıt yok
  assert.equal(T.log().length, 0);
});

test("setEnabled doğru değeri zorlar", () => {
  const R = loadData(makeStorage());
  assert.equal(R.telemetry.setEnabled(true), true);
  assert.equal(R.telemetry.isEnabled(), true);
  assert.equal(R.telemetry.setEnabled(false), false);
  assert.equal(R.telemetry.setEnabled("evet"), false); // yalnız === true
  assert.equal(R.telemetry.setEnabled(1), false);
});

test("açıkken kayıtlar tutulur", () => {
  const R = loadData(makeStorage());
  R.telemetry.setEnabled(true);
  assert.equal(R.telemetry.record("ui", "tıklama"), true);
  assert.equal(R.telemetry.record("hata", "çökme"), true);
  const log = R.telemetry.log();
  assert.equal(log.length, 2);
  assert.equal(log[0].source, "ui");
  assert.equal(log[0].message, "tıklama");
  assert.ok(typeof log[0].at === "string" && log[0].at.length > 0);
  // log() kopya döner
  log.push({ at: "x", source: "y", message: "z" });
  assert.equal(R.telemetry.log().length, 2);
});

test("kayıtlar MAX_ENTRIES ile sınırlanır", () => {
  const R = loadData(makeStorage());
  R.telemetry.setEnabled(true);
  for (let i = 0; i < 130; i++) R.telemetry.record("kaynak", `mesaj ${i}`);
  const log = R.telemetry.log();
  assert.ok(log.length <= 100);
  assert.equal(log[log.length - 1].message, "mesaj 129"); // en yenisi korunur
});

test("uzun alanlar kırpılır", () => {
  const R = loadData(makeStorage());
  R.telemetry.setEnabled(true);
  R.telemetry.record("x".repeat(200), "y".repeat(500));
  const entry = R.telemetry.log()[0];
  assert.equal(entry.source.length, 50);
  assert.equal(entry.message.length, 300);
  // Boş girdi varsayılana çekilir
  R.telemetry.record(undefined, undefined);
  const last = R.telemetry.log()[1];
  assert.equal(last.source, "hata");
  assert.equal(last.message, "");
});

test("exportLog etkinlik ve kayıtları döndürür", () => {
  const R = loadData(makeStorage());
  R.telemetry.setEnabled(true);
  R.telemetry.record("ui", "a");
  const exported = R.telemetry.exportLog();
  assert.equal(exported.enabled, true);
  assert.equal(exported.entries.length, 1);
  R.telemetry.setEnabled(false);
  assert.equal(R.telemetry.exportLog().enabled, false);
});

test("clear kayıtları temizler", () => {
  const R = loadData(makeStorage());
  R.telemetry.setEnabled(true);
  R.telemetry.record("ui", "a");
  R.telemetry.clear();
  assert.equal(R.telemetry.log().length, 0);
});

test("init varolan kayıtları yükler", () => {
  const storage = makeStorage();
  const KEY = "yeni-ufuklar-telemetry";
  storage.setItem(
    KEY,
    JSON.stringify({
      enabled: true,
      entries: [
        { at: "2026-12-12T00:00:00.000Z", source: "ui", message: "eski" },
      ],
    }),
  );
  const R = loadData(storage);
  R.telemetry.init();
  assert.equal(R.telemetry.isEnabled(), true);
  assert.equal(R.telemetry.log().length, 1);
  assert.equal(R.telemetry.log()[0].message, "eski");
});

test("kapalıyken kayıt eklenmez", () => {
  const storage = makeStorage();
  const R = loadData(storage);
  R.telemetry.setEnabled(true);
  R.telemetry.record("ui", "var");
  assert.equal(R.telemetry.log().length, 1);
  R.telemetry.setEnabled(false);
  R.telemetry.record("ui", "yok");
  assert.equal(R.telemetry.log().length, 1); // kapalıyken yeni kayıt yok
  const stored = JSON.parse(storage.getItem(R.telemetry.STORAGE_KEY));
  assert.equal(stored.entries.length, 1);
  assert.equal(stored.enabled, false);
});
