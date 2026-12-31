"use strict";

// NOVA — Eski kayıt uyumluluk testleri.
//
// NOVA markalama sırasında eski kayıt anahtarları bilinçli olarak korundu.
// Bu dosya şu sözleşmeleri doğrular:
//   1. Önceki sürümden gelen gerçekçi v1 kaydı NOVA tarafından okunur.
//   2. Ülke, ekonomi, diplomasi, askeri durum, oyun günü ve oyuncu
//      ayarları yükleme sonrası korunur.
//   3. Kayıt depolama anahtarları değişmedi (geriye dönük uyumluluk).
//
// Gerçek kullanıcı kaydı kullanılmaz; tests/fixtures/save-legacy-v1.json
// gerçek oyun verisinden üretilmiş bir fixture'dır.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");

const dataFiles = [
  "src/data/countries.js",
  "src/data/world.js",
  "src/data/regions.js",
  "src/data/research.js",
  "src/data/achievements.js",
  "src/core/game-config.js",
  "src/core/rival-ai.js",
  "src/core/history.js",
  "src/core/taxes.js",
  "src/core/laws.js",
  "src/core/return-decisions.js",
  "src/core/chronicle.js",
  "src/core/save-validation.js",
  "src/core/save-integrity.js",
];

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
const plain = (value) => JSON.parse(JSON.stringify(value));

function loadLegacyFixture() {
  return JSON.parse(readProjectFile("tests/fixtures/save-legacy-v1.json"));
}

// ── 1. Eski kayıt biçimi okunabilir ────────────────────────────────────────

test("eski v1 kayıt fixture'ı NOVA validateSave tarafından kabul edilir", () => {
  const saved = loadLegacyFixture();
  assert.equal(saved.version, 1, "fixture eski (v1) biçiminde olmalı");
  assert.equal(data.validateSave(saved), true);
});

test("eski v1 kaydı imzasızdır ve verifyPayload tarafından kabul edilir", () => {
  const saved = loadLegacyFixture();
  // v1: checksum yok → eski kayıt, kabul edilir ve sonraki kayıtta imzalanır.
  assert.equal(saved.checksum, undefined);
  assert.equal(data.saveIntegrity.verifyPayload(saved), true);
});

test("eski kayıt alanları sanitizeState sonrası korunur", () => {
  const saved = loadLegacyFixture();
  const before = plain(saved.state);
  const after = plain(data.sanitizeState(saved.state));

  // Ülke
  assert.equal(after.countryId, before.countryId);
  // Ekonomi
  for (const key of ["money", "food", "science", "stability"]) {
    assert.equal(after[key], before[key], `${key} korunmalı`);
  }
  // 1. aşama: enerji kaynağı kalktı; eski kayıttaki stok atılır.
  assert.equal(after.energy, undefined, "enerji atılmalı");
  // Diplomasi
  assert.deepEqual(after.diplomacy, before.diplomacy);
  // Askeri durum
  assert.deepEqual(after.military, before.military);
  // Oyun günü
  assert.equal(after.day, before.day);
  // Ayarlar
  assert.equal(after.difficulty, before.difficulty);
  assert.equal(after.mode, before.mode);
  assert.equal(after.taxPolicy, before.taxPolicy);
  assert.equal(after.paused, before.paused);
});

test("eski kayıtta NOVA'nın tanıdığı hiçbir alan silinmez", () => {
  const saved = loadLegacyFixture();
  const after = plain(data.sanitizeState(saved.state));
  const before = plain(saved.state);
  const dropped = Object.keys(before).filter((key) => !(key in after));
  assert.deepEqual(
    dropped,
    [],
    `sanitizeState bu alanları düşürmemeli: ${dropped.join(", ")}`,
  );
});

test("eski kayıt yükleme sonrası oyun durumu hatalı değildir", () => {
  const saved = loadLegacyFixture();
  // Uygulamanın gerçek zinciri (parseSave):
  //   1) verifyPayload  2) validateSave  3) chronicle.migrate (bellek içi)
  assert.equal(data.saveIntegrity.verifyPayload(saved), true);
  assert.equal(data.validateSave(saved), true);

  const migrated = data.chronicle.migrate(plain(saved));
  assert.equal(migrated.version, 3, "v1 → v3 yükseltilmeli");
  assert.ok(Array.isArray(migrated.chronicle), "kronik tohumu üretilmeli");

  // applyLoadedGame sanitizeState çağırır → alanlar korunmalı.
  const clean = data.sanitizeState(migrated.state);
  assert.equal(clean.countryId, saved.state.countryId);
  assert.equal(clean.day, saved.state.day);
  assert.equal(clean.money, saved.state.money);

  // Sonraki kayıt signPayload ile imzalanır → doğrulanabilir v3 oluşur.
  const next = data.saveIntegrity.signPayload(migrated);
  assert.equal(data.saveIntegrity.verifyPayload(next), true);
  assert.equal(data.validateSave(next), true);
});

test("ana kayıt bozuksa yedek slot geri düşüşü tanımlı", () => {
  // loadGame: birincil yok/doğrulanamadı → BACKUP_SLOT'a düşer.
  const actions = readProjectFile("src/app/actions.js");
  assert.match(actions, /readSave\(SINGLE_SLOT\)/);
  assert.match(actions, /readSave\(BACKUP_SLOT\)/);
  assert.match(actions, /yedek kaydı yükleniyor/);
});

// ── 2. Kayıt depolama anahtarları değişmedi ────────────────────────────────

test("eski kayıt depolama anahtarları değişmedi (geriye dönük uyumluluk)", () => {
  const integrity = readProjectFile("src/core/save-integrity.js");
  // Gizli anahtar + yedek anahtar aynı kalmalı.
  assert.match(integrity, /yeni-ufuklar-save-secret/);
  assert.match(integrity, /yeni-ufuklar-save-checksum-v1/);

  // Kayıt anahtarı game-config.js'te tanımlıdır.
  const config = readProjectFile("src/core/game-config.js");
  assert.match(config, /yeni-ufuklar-save-v1/);

  const actions = readProjectFile("src/app/actions.js");
  // Legacy slot adları değişmedi.
  assert.match(actions, /-slot-/);

  // Oyuncu tercih anahtarları değişmedi.
  for (const key of [
    "yeni-ufuklar-lang",
    "yeni-ufuklar-sfx",
    "yeni-ufuklar-music",
    "yeni-ufuklar-theme",
    "yeni-ufuklar-records",
    "yeni-ufuklar-telemetry",
    "yeni-ufuklar-alert-mutes",
    "yeni-ufuklar-mode",
  ]) {
    const found = [
      "src/app/actions.js",
      "src/core/i18n.js",
      "src/core/sfx.js",
      "src/core/telemetry.js",
      "src/core/alerts.js",
      "src/core/theme.js",
      "src/core/currency.js",
      "src/core/records.js",
    ]
      .filter((f) => fs.existsSync(path.join(root, f)))
      .some((f) => readProjectFile(f).includes(key));
    assert.equal(found, true, `${key} anahtarı bulunamadı`);
  }
});

test("JS global ve preload köprü adları değişmedi", () => {
  // Electron preload köprüsü aynı adla açığa çıkarılır.
  const preload = readProjectFile("preload.cjs");
  assert.match(preload, /exposeInMainWorld\("yeniUfuklarStorage"/);

  // Renderer bu köprüyü aynı adla çağırır.
  const actions = readProjectFile("src/app/actions.js");
  assert.match(actions, /yeniUfuklarStorage/);

  // YeniUfuklarData globali aynı adla kullanılır.
  assert.match(actions, /globalThis\.YeniUfuklarData/);
});

test("eski kayıt biçimleri v1/v2/v3 kabul listesinde", () => {
  const saved = loadLegacyFixture();
  // v1
  assert.equal(data.validateSave(saved), true);
  // v3 (imzalı)
  const v3 = data.saveIntegrity.signPayload({ ...plain(saved), version: 3 });
  assert.equal(data.saveIntegrity.verifyPayload(v3), true);
  assert.equal(data.validateSave(v3), true);
});

// 0.0.0-a8 — imzasız v1 kırpması (madde 32): v1'de bulunabilecek alanlar
// kalır, sonradan gelen sistemler atılıp yüklemede varsayılandan kurulur.
test("v1 kırpması eski fikstürün hiçbir alanını düşürmez, değerini değiştirmez", () => {
  for (const file of ["save-legacy-v1.json", "save-v1.json"]) {
    const saved = JSON.parse(readProjectFile(`tests/fixtures/${file}`));
    const before = plain(saved);
    assert.equal(data.clampLegacyV1(saved), false, file);
    assert.deepEqual(plain(saved), before, file);
  }
});

test("v1 gövdesindeki modern alanlar atılır, çarpan 1000 varsayılana döner", () => {
  const saved = loadLegacyFixture();
  Object.assign(saved.state, {
    centralBank: { reserves: { gold: 1e12, usd: 1e12, eur: 1e12 } },
    army: { arms: { leopard2a8: 1e6 } },
    cabinet: { ministers: [] },
  });
  saved.state.multipliers.money = 1000;
  assert.equal(data.clampLegacyV1(saved), true);
  for (const key of ["centralBank", "army", "cabinet"])
    assert.equal(saved.state[key], undefined, key);
  assert.equal(saved.state.multipliers.money, 1);
  assert.equal(saved.state.multipliers.food, 1.2, "aralıktaki çarpan kalır");
  // İmzalı (v3) kayda dokunulmaz.
  const v3 = data.saveIntegrity.signPayload({
    ...plain(loadLegacyFixture()),
    version: 3,
  });
  v3.state.multipliers.money = 1000;
  assert.equal(data.clampLegacyV1(v3), false);
  assert.equal(v3.state.multipliers.money, 1000);
});
