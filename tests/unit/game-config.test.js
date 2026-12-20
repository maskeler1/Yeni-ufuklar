"use strict";

// FAZ C15 — Oyun yapılandırması birim testleri: sınırlar, modlar, zorluk
// ayarları, mod çözümleyici ve gün sınırı hesabı.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/game-config.js"];

function readProjectFile(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function loadData() {
  const context = vm.createContext({});
  for (const file of dataFiles) {
    vm.runInContext(readProjectFile(file), context, { filename: file });
  }
  return context.YeniUfuklarData;
}

const data = loadData();
const C = data.config;
const plain = (value) => JSON.parse(JSON.stringify(value));

test("temel sabitler tanımlı ve tutarlı", () => {
  // Zafer puanı ve 60 günlük dönem kaldırıldı: oyun düz ve sonsuz.
  assert.equal(C.DAY_LIMIT, undefined);
  assert.equal(C.WINNING_SCORE, undefined);
  assert.ok(C.ENDLESS_DAY_CAP >= 100_000);
  // Başlangıç hazinesi her ülkede aynı ve "birkaç fabrika" alacak kadar.
  assert.equal(C.STARTING_TREASURY, 1000);
  assert.ok(C.TICK_DURATION > 0);
  assert.equal(typeof C.SAVE_KEY, "string");
  assert.ok(C.SAVE_KEY.length > 0);
  assert.equal(typeof C.DAY_MILESTONES, "object");
  const milestones = Object.keys(C.DAY_MILESTONES);
  assert.ok(milestones.length > 0);
  for (const day of milestones) {
    assert.ok(Number(day) > 0, "kilometre taşı günü sayı olmalı");
    assert.ok(C.DAY_MILESTONES[day].message, "mesaj eksik");
  }
  assert.equal(C.RIVAL_SPEED_DAY_FACTOR > 0, true);
  assert.equal(C.EVENT_SEVERITY_DAY_FACTOR > 0, true);
});

test("mod listesi ve varsayılanlar", () => {
  // MODES: mod adı → bitiş kuralları
  // Yalnız sonsuz modlar kaldı; hiçbiri zaferle ya da gün sınırıyla bitmez.
  assert.deepEqual(plain(Object.keys(C.MODES)), [
    "endless",
    "sandbox",
    "survival",
  ]);
  for (const [mode, rules] of Object.entries(C.MODES)) {
    assert.ok(C.isMode(mode));
    assert.deepEqual(plain(Object.keys(rules)), ["allowsDefeat"]);
    assert.equal(typeof rules.allowsDefeat, "boolean");
  }
  assert.equal(C.DEFAULT_MODE, "endless");
  assert.equal(C.LEGACY_MODE, "endless");
  assert.deepEqual(plain(C.LEGACY_MODES), ["challenge", "story"]);
  assert.equal(C.isMode("challenge"), false);
  assert.equal(C.isLegacyMode("challenge"), true);
  assert.equal(C.isLegacyMode("story"), true);
  assert.equal(C.isLegacyMode("endless"), false);
  assert.ok(C.isMode(C.DEFAULT_MODE));
  assert.ok(C.isMode(C.LEGACY_MODE));
  assert.equal(C.isMode("yok"), false);
  assert.equal(C.isMode(null), false);
  assert.equal(C.isMode(undefined), false);
});

test("zorluk ayarları üç seviyeli", () => {
  assert.deepEqual(plain(Object.keys(C.difficultySettings)), [
    "easy",
    "normal",
    "hard",
  ]);
  for (const key of ["easy", "normal", "hard"]) {
    const setting = C.difficultySettings[key];
    assert.ok(setting, `eksik zorluk: ${key}`);
    for (const field of ["label", "playerIncome", "rivalGrowth"]) {
      assert.ok(field in setting, `${key}.${field} yok`);
    }
    assert.ok(Number.isFinite(setting.playerIncome));
    assert.ok(Number.isFinite(setting.rivalGrowth));
  }
  // Kolay → oyuncuya avantaj, zor → dezavantaj
  assert.ok(C.difficultySettings.easy.playerIncome > 1);
  assert.ok(C.difficultySettings.hard.playerIncome < 1);
  // Kolay → daha yavaş rakip; zor → daha hızlı
  assert.ok(
    C.difficultySettings.easy.rivalGrowth <
      C.difficultySettings.normal.rivalGrowth,
  );
  assert.ok(
    C.difficultySettings.hard.rivalGrowth >
      C.difficultySettings.normal.rivalGrowth,
  );
});

test("resolveMode bilinmeyen modu LEGACY_MODE'a düşürür", () => {
  // Kaldırılan modlar sonsuz moda çözülür.
  assert.equal(C.resolveMode("challenge"), "endless");
  assert.equal(C.resolveMode("story"), "endless");
  assert.equal(C.resolveMode("sandbox"), "sandbox");
  assert.equal(C.resolveMode("survival"), "survival");
  // Geçersiz değer → LEGACY_MODE (eski kayıtların modu)
  assert.equal(C.resolveMode("yok"), C.LEGACY_MODE);
  assert.equal(C.resolveMode(null), C.LEGACY_MODE);
  assert.equal(C.resolveMode(undefined), C.LEGACY_MODE);
  assert.equal(C.resolveMode(""), C.LEGACY_MODE);
});

test("dayLimitFor her modda aynı sonsuz üst bandı döndürür", () => {
  for (const mode of [
    "endless",
    "sandbox",
    "survival",
    "challenge",
    "story",
    "yok",
    null,
  ])
    assert.equal(C.dayLimitFor(mode), C.ENDLESS_DAY_CAP);
});

test("hayatta kalma baskısı kademeli", () => {
  assert.ok(C.SURVIVAL_PRESSURE_START > 0);
  assert.ok(C.SURVIVAL_PRESSURE_EVERY > 0);
  assert.ok(C.SURVIVAL_PRESSURE_HIT > 0);
  assert.ok(
    C.SURVIVAL_PRESSURE_START + C.SURVIVAL_PRESSURE_EVERY <= C.ENDLESS_DAY_CAP,
  );
});
