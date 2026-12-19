"use strict";

// FAZ C15 — Ses efektleri birim testleri: açma/kapama, cue çağrısı,
// müzik anahtarı ve AudioContext yokken çökmemesi.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/sfx.js"];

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

// sfx "global.localStorage" kullanır → vm bağlamına global kendisi eklenir.
function loadData(storage) {
  const context = vm.createContext(storage ? { localStorage: storage } : {});
  context.global = context;
  for (const file of dataFiles) {
    vm.runInContext(readProjectFile(file), context, { filename: file });
  }
  return context.YeniUfuklarData;
}

const data = loadData(makeStorage());
const S = data.sfx;

test("anahtarlar ve varsayılanlar", () => {
  assert.equal(S.STORAGE_KEY, "yeni-ufuklar-sfx");
  assert.equal(S.MUSIC_STORAGE_KEY, "yeni-ufuklar-music");
  assert.equal(typeof S.isEnabled(), "boolean");
  assert.equal(typeof S.isMusicEnabled(), "boolean");
});

test("setEnabled anahtarı açar/kapatır ve kaydeder", () => {
  const storage = makeStorage();
  const R = loadData(storage);
  assert.equal(R.sfx.setEnabled(true), true);
  assert.equal(R.sfx.isEnabled(), true);
  assert.equal(storage.getItem(R.sfx.STORAGE_KEY), "1");

  assert.equal(R.sfx.setEnabled(false), false);
  assert.equal(R.sfx.isEnabled(), false);
  assert.equal(storage.getItem(R.sfx.STORAGE_KEY), "0");

  // Boolean() kalıbı: truthy → true, falsy → false
  assert.equal(R.sfx.setEnabled("evet"), true);
  assert.equal(R.sfx.setEnabled(1), true);
  assert.equal(R.sfx.setEnabled(0), false);
  assert.equal(R.sfx.setEnabled(""), false);
});

test("sessizken play hiçbir şey yapmaz", () => {
  const R = loadData(makeStorage());
  R.sfx.setEnabled(false);
  // AudioContext yok → hata olsa bile çökmemeli
  for (const cue of ["click", "success", "achievement", "error", "event"]) {
    R.sfx.play(cue); // throw etmemeli
  }
  R.sfx.play("olmayan-cue"); // bilinmeyen cue da çökmemeli
  assert.equal(R.sfx.isEnabled(), false);
});

test("açıkken bilinmeyen cue varsayılana düşer", () => {
  const R = loadData(makeStorage());
  R.sfx.setEnabled(true);
  // AudioContext yok → iç hata yutulur, akış sürer
  R.sfx.play("olmayan-cue");
  R.sfx.play("click");
  assert.equal(R.sfx.isEnabled(), true);
});

test("setMusicEnabled kaydeder ve müzik durumunu değiştirir", () => {
  const storage = makeStorage();
  const R = loadData(storage);
  assert.equal(R.sfx.setMusicEnabled(true), true);
  assert.equal(R.sfx.isMusicEnabled(), true);
  assert.equal(storage.getItem(R.sfx.MUSIC_STORAGE_KEY), "1");

  assert.equal(R.sfx.setMusicEnabled(false), false);
  assert.equal(R.sfx.isMusicEnabled(), false);
  assert.equal(storage.getItem(R.sfx.MUSIC_STORAGE_KEY), "0");
  assert.equal(R.sfx.setMusicEnabled(0), false);
  assert.equal(R.sfx.setMusicEnabled(""), false);
});

test("startMusic/stopMusic AudioContext yokken false döner", () => {
  const R = loadData(makeStorage());
  R.sfx.setMusicEnabled(true);
  // ensureContext null döndürür → false
  assert.equal(R.sfx.startMusic(), false);
  // Kapalıyken hiç denemez
  R.sfx.setMusicEnabled(false);
  assert.equal(R.sfx.startMusic(), false);
  // stopMusic her koşulda çökmez
  R.sfx.stopMusic();
  assert.equal(R.sfx.isMusicEnabled(), false);
});

test("depolama yokken oturum içi kalır", () => {
  const R = loadData(null);
  assert.equal(R.sfx.setEnabled(true), true);
  assert.equal(R.sfx.isEnabled(), true);
  assert.equal(R.sfx.setMusicEnabled(true), true);
  assert.equal(R.sfx.isMusicEnabled(), true);
});
