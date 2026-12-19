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
  assert.ok(Number.isInteger(C.DAY_LIMIT) && C.DAY_LIMIT > 0);
  assert.ok(Number.isFinite(C.WINNING_SCORE) && C.WINNING_SCORE > 0);
  assert.ok(C.ENDLESS_DAY_CAP > C.DAY_LIMIT); // sonsuz mod daha uzun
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
  assert.deepEqual(plain(Object.keys(C.MODES)), [
    "endless",
    "challenge",
    "sandbox",
    "story",
    "survival",
  ]);
  for (const [mode, rules] of Object.entries(C.MODES)) {
    assert.ok(C.isMode(mode));
    assert.equal(typeof rules.endsByScore, "boolean");
    assert.equal(typeof rules.endsByDay, "boolean");
    assert.equal(typeof rules.allowsDefeat, "boolean");
  }
  assert.equal(C.DEFAULT_MODE, "endless");
  assert.equal(C.LEGACY_MODE, "challenge");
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
  assert.equal(C.resolveMode("challenge"), "challenge");
  assert.equal(C.resolveMode("sandbox"), "sandbox");
  assert.equal(C.resolveMode("survival"), "survival");
  // Geçersiz değer → LEGACY_MODE (eski kayıtların modu)
  assert.equal(C.resolveMode("yok"), C.LEGACY_MODE);
  assert.equal(C.resolveMode(null), C.LEGACY_MODE);
  assert.equal(C.resolveMode(undefined), C.LEGACY_MODE);
  assert.equal(C.resolveMode(""), C.LEGACY_MODE);
});

test("dayLimitFor moda göre gün sınırı döndürür", () => {
  assert.equal(C.dayLimitFor("challenge"), C.DAY_LIMIT);
  assert.equal(C.dayLimitFor("story"), C.STORY_DAY_LIMIT);
  assert.equal(C.dayLimitFor("endless"), C.ENDLESS_DAY_CAP);
  assert.equal(C.dayLimitFor("sandbox"), C.ENDLESS_DAY_CAP);
  assert.equal(C.dayLimitFor("survival"), C.ENDLESS_DAY_CAP);
  // Bilinmeyen mod → resolveMode → LEGACY_MODE (challenge) sınırı
  assert.equal(C.dayLimitFor("yok"), C.DAY_LIMIT);
  assert.equal(C.dayLimitFor(null), C.DAY_LIMIT);
});

test("hayatta kalma baskısı kademeli", () => {
  assert.ok(C.SURVIVAL_PRESSURE_START > 0);
  assert.ok(C.SURVIVAL_PRESSURE_EVERY > 0);
  assert.ok(C.SURVIVAL_PRESSURE_HIT > 0);
  assert.ok(
    C.SURVIVAL_PRESSURE_START + C.SURVIVAL_PRESSURE_EVERY <= C.ENDLESS_DAY_CAP,
  );
});
