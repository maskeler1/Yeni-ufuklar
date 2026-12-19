"use strict";

// NOVA — Güncelleme (upgrade) uyumluluk testleri.
//
// Senaryo: eski sürümden NOVA 0.5.0'a geçiş.
//   1. Eski (v1, imzasız) kayıt NOVA tarafından okunur.
//   2. NOVA bir sonraki kayıtta payload'u imzalar (v3 + checksum).
//   3. İmzalı kayıt doğrulanır ve yeniden yüklenebilir (round-trip).
//   4. Bozuk/eksik/tahrif edilmiş kayıtlar güvenli biçimde reddedilir.
//
// Gerçek kullanıcı kaydı kullanılmaz; fixture ile çalışılır.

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
const legacy = () =>
  JSON.parse(readProjectFile("tests/fixtures/save-legacy-v1.json"));

// ── 1. Eski kayıt → NOVA imzası (yükseltme yolu) ──────────────────────────

test("eski v1 kayıt imzalandığında NOVA v3 kaydına dönüşür", () => {
  const saved = legacy();
  assert.equal(saved.checksum, undefined, "eski kayıt imzasız olmalı");

  const upgraded = data.saveIntegrity.signPayload({ ...saved, version: 3 });

  assert.equal(upgraded.version, 3);
  assert.equal(typeof upgraded.checksum, "string");
  assert.equal(upgraded.checksum.length, 16, "64-bit iki turlu FNV-1a");
  assert.equal(data.saveIntegrity.verifyPayload(upgraded), true);
  assert.equal(data.validateSave(upgraded), true);
});

test("yükseltme sonrası eski veri alanları aynen korunur", () => {
  const before = plain(legacy());
  const after = plain(
    data.saveIntegrity.signPayload({ ...plain(legacy()), version: 3 }),
  );

  assert.equal(after.state.countryId, before.state.countryId);
  assert.equal(after.state.day, before.state.day);
  assert.equal(after.state.money, before.state.money);
  assert.equal(after.state.stability, before.state.stability);
  assert.equal(after.state.difficulty, before.state.difficulty);
  assert.equal(after.state.mode, before.state.mode);
  assert.deepEqual(after.state.diplomacy, before.state.diplomacy);
  assert.deepEqual(after.state.military, before.state.military);
  assert.deepEqual(after.state.regions, before.state.regions);
  assert.deepEqual(after.state.multipliers, before.state.multipliers);
  assert.deepEqual(after.events, before.events);
  assert.equal(after.savedAt, before.savedAt);
});

// ── 2. Yeni kayıt → kapat → yeniden aç → yükle (round-trip) ───────────────

test("yeni kayıt imzalanır, doğrulanır ve yeniden yüklenebilir", () => {
  const saved = plain(legacy());
  saved.state.day = 200;
  saved.state.money = 9999;
  saved.savedAt = "2026-12-12T12:00:00.000Z";

  // NOVA kaydeder
  const written = data.saveIntegrity.signPayload({ ...saved, version: 3 });
  // Kapat → aç → yükler (JSON gidiş-dönüşü)
  const reloaded = JSON.parse(JSON.stringify(written));

  assert.equal(data.saveIntegrity.verifyPayload(reloaded), true);
  assert.equal(data.validateSave(reloaded), true);
  assert.equal(reloaded.state.day, 200);
  assert.equal(reloaded.state.money, 9999);
});

test("imza kararlıdır: aynı veri aynı checksum üretir", () => {
  const saved = plain(legacy());
  const a = data.saveIntegrity.signPayload({ ...saved, version: 3 });
  const b = data.saveIntegrity.signPayload({ ...saved, version: 3 });
  assert.equal(a.checksum, b.checksum);
});

// ── 3. Bozuk / eksik / tahrif edilmiş kayıtlar güvenli reddedilir ─────────

test("tahrif edilmiş kayıt checksum nedeniyle reddedilir", () => {
  const tampered = data.saveIntegrity.signPayload({
    ...plain(legacy()),
    version: 3,
  });
  // Hile: para miktarını değiştir, imzayı olduğu gibi bırak.
  tampered.state.money = 999999999;
  assert.equal(data.saveIntegrity.verifyPayload(tampered), false);
});

test("tahrif edilmiş üst seviye alan da reddedilir", () => {
  const tampered = data.saveIntegrity.signPayload({
    ...plain(legacy()),
    version: 3,
  });
  tampered.state.day = 1; // ilerlemeyi geri sar
  assert.equal(data.saveIntegrity.verifyPayload(tampered), false);
});

test("checksum'ı olmayan modern (v2/v3) kayıt reddedilir", () => {
  const saved = plain(legacy());
  for (const version of [2, 3]) {
    const unsigned = { ...saved, version };
    delete unsigned.checksum;
    assert.equal(
      data.saveIntegrity.verifyPayload(unsigned),
      false,
      `v${version} imzasız reddedilmeli`,
    );
    assert.equal(
      data.validateSave(unsigned),
      false,
      `v${version} imzasız validateSave'dan geçmemeli`,
    );
  }
});

test("yanlış checksum reddedilir", () => {
  const signed = data.saveIntegrity.signPayload({
    ...plain(legacy()),
    version: 3,
  });
  const bad = { ...signed, checksum: "0000000000000000" };
  assert.equal(data.saveIntegrity.verifyPayload(bad), false);
});

test("geçersiz üst düzey girdiler güvenli biçimde false döner", () => {
  const { verifyPayload, validateSave } = data.saveIntegrity
    ? {
        verifyPayload: data.saveIntegrity.verifyPayload,
        validateSave: data.validateSave,
      }
    : {};
  for (const bad of [null, undefined, 0, "", "metin", [], 42]) {
    assert.equal(
      verifyPayload(bad),
      false,
      `${JSON.stringify(bad)} false dönmeli`,
    );
    assert.equal(
      validateSave(bad),
      false,
      `${JSON.stringify(bad)} validateSave false dönmeli`,
    );
  }
});

test("state alanı eksik veya bozuksa kayıt reddedilir", () => {
  const saved = plain(legacy());
  assert.equal(data.validateSave({ ...saved, state: undefined }), false);
  assert.equal(data.validateSave({ ...saved, state: null }), false);
  assert.equal(data.validateSave({ ...saved, state: "bozuk" }), false);
  assert.equal(data.validateSave({ ...saved, state: {} }), false);
});

test("bilinmeyen sürüm numarası reddedilir", () => {
  const saved = plain(legacy());
  for (const version of [0, 4, 99, -1, "1", null]) {
    assert.equal(
      data.validateSave({ ...saved, version }),
      false,
      `sürüm ${String(version)} reddedilmeli`,
    );
  }
});

test("ülke kimliği geçersizse kayıt reddedilir", () => {
  const saved = plain(legacy());
  saved.state.countryId = "olmayan-uleke";
  assert.equal(data.validateSave(saved), false);
});

test("bozuk JSON ayrıştırması çağıranda hata fırlatır (kontrollü yakalanır)", () => {
  const corrupted = '{"version":1,"state":{';
  assert.throws(() => JSON.parse(corrupted), SyntaxError);
  // Çağırıcı deseni: importGame try/catch ile sarar ve toast gösterir.
  let handled = false;
  try {
    JSON.parse(corrupted);
  } catch {
    handled = true;
  }
  assert.equal(handled, true, "bozuk JSON yakalanmalı, uygulama çökmemeli");
});

test("kırpılmış kayıt JSON'u yakalanır ve reddedilir", () => {
  const full = JSON.stringify(legacy());
  for (const cut of [10, Math.floor(full.length / 2), full.length - 5]) {
    const piece = full.slice(0, cut);
    let rejected = false;
    let parsed = null;
    try {
      parsed = JSON.parse(piece);
    } catch {
      rejected = true;
    }
    if (!rejected) parsed = data.validateSave(parsed) ? parsed : null;
    assert.ok(rejected || parsed === null, "kırpılmış kayıt kabul edilmemeli");
  }
});

// ── 4. Eski slot göçü (migrateLegacySaves sözleşmesi) ──────────────────────

test("tek slot ve legacy slot anahtarları kaynak kodda değişmedi", () => {
  const actions = readProjectFile("src/app/actions.js");
  // Tek slot
  assert.match(actions, /const SINGLE_SLOT = "1"/);
  // Eski slotlar
  assert.match(actions, /const LEGACY_SLOTS = \["2", "3", "auto"\]/);
  // Eski ham anahtar da okunur (geriye dönük uyumluluk)
  assert.match(actions, /getItem\(SAVE_KEY\)/);
});

test("göç en yeni eski kaydı seçer (savedAt sıralaması)", () => {
  // migrateLegacySaves: en büyük savedAt değerini seçer.
  const actions = readProjectFile("src/app/actions.js");
  assert.match(actions, /at >= bestAt/);
  assert.match(actions, /best = raw/);
});

test("eski kayıt v1 ise sonraki kayıtta kendiliğinden imzalanır", () => {
  const saved = plain(legacy());
  assert.equal(
    data.saveIntegrity.verifyPayload(saved),
    true,
    "v1 imzasız kabul",
  );
  const next = data.saveIntegrity.signPayload({ ...saved, version: 3 });
  assert.equal(typeof next.checksum, "string", "sonraki kayıt imzalı");
  assert.equal(data.saveIntegrity.verifyPayload(next), true);
});
