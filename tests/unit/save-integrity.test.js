"use strict";

// FAZ C15 — Kayıt sağlama (checksum) birim testleri: imzalama, doğrulama,
// elle müdahale tespiti, imzasız modern kayıt reddi ve v1 muafiyeti.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/save-integrity.js"];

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
const SI = data.saveIntegrity;

const plain = (value) => JSON.parse(JSON.stringify(value));

function payload(over = {}) {
  return {
    version: 3,
    savedAt: "2026-12-12T10:00:00.000Z",
    state: { day: 12, money: 500, countryId: "turkiye" },
    events: [],
    ...over,
  };
}

test("anahtar adı ve checksum biçimi tanımlı", () => {
  assert.equal(SI.SECRET_STORAGE_KEY, "yeni-ufuklar-save-secret");
  const sum = SI.checksum("bir metin");
  assert.match(sum, /^[0-9a-f]{16}$/);
  // Deterministik
  assert.equal(SI.checksum("bir metin"), sum);
  // İçerik değişince değişir
  assert.notEqual(SI.checksum("bir metin2"), sum);
});

test("signPayload checksum ekler ve alanları korur", () => {
  const signed = SI.signPayload(payload());
  assert.equal(signed.version, 3);
  assert.equal(signed.state.money, 500);
  assert.equal(typeof signed.checksum, "string");
  assert.match(signed.checksum, /^[0-9a-f]{16}$/);
  // Gövde checksum dışındaki alanlarla aynıdır
  const body = plain(signed);
  delete body.checksum;
  // 0.52.0 — cihazdan bağımsız ikinci imza (başka cihaz kodu için).
  assert.match(body.portable, /^[0-9a-f]{16}$/);
  delete body.portable;
  assert.deepEqual(body, plain(payload()));
});

test("signPayload eski checksum'ı gövdeden düşürür", () => {
  const signed = SI.signPayload(payload({ checksum: "eski-deger" }));
  const keys = Object.keys(signed).filter((k) => k === "checksum");
  assert.equal(keys.length, 1);
  assert.notEqual(signed.checksum, "eski-deger");
});

test("verifyPayload imzalı kaydı onaylar", () => {
  const signed = SI.signPayload(payload());
  assert.equal(SI.verifyPayload(signed), true);
  // JSON gidiş-dönüşü sonrası da geçerli
  assert.equal(SI.verifyPayload(JSON.parse(JSON.stringify(signed))), true);
});

test("verifyPayload elle değiştirilmiş kaydı reddeder", () => {
  const signed = SI.signPayload(payload());
  const tampered = plain(signed);
  tampered.state.money = 999999999;
  assert.equal(SI.verifyPayload(tampered), false);

  const tamperedDay = plain(signed);
  tamperedDay.state.day = 999;
  assert.equal(SI.verifyPayload(tamperedDay), false);

  const tamperedSum = plain(signed);
  tamperedSum.checksum = "0".repeat(16);
  assert.equal(SI.verifyPayload(tamperedSum), false);
});

test("verifyPayload imzasız modern kaydı reddeder", () => {
  const unsigned = payload();
  assert.equal(SI.verifyPayload(unsigned), false); // version3, checksum yok
  assert.equal(SI.verifyPayload(payload({ version: 2 })), false);
});

test("verifyPayload imzasız v1 kaydını kabul eder", () => {
  assert.equal(SI.verifyPayload(payload({ version: 1 })), true);
  assert.equal(SI.verifyPayload({ version: 1, events: [] }), true);
});

test("verifyPayload nesne olmayan girdiyi reddeder", () => {
  assert.equal(SI.verifyPayload(null), false);
  assert.equal(SI.verifyPayload(undefined), false);
  assert.equal(SI.verifyPayload("dize"), false);
  assert.equal(SI.verifyPayload(42), false);
  assert.equal(SI.verifyPayload([]), false);
});

test("aynı gövde + aynı anahtar daima aynı imzayı üretir", () => {
  const a = SI.signPayload(payload());
  const b = SI.signPayload(payload());
  assert.equal(a.checksum, b.checksum);
  // Farklı gövde → farklı imza
  const c = SI.signPayload(payload({ version: 2 }));
  assert.notEqual(a.checksum, c.checksum);
});

test("içerik değiştirilince imza yalnız doğru alanla eşleşir", () => {
  const signed = SI.signPayload(payload({ events: [{ day: 1, title: "X" }] }));
  assert.equal(SI.verifyPayload(signed), true);
  const moved = plain(signed);
  moved.events[0].day = 2;
  assert.equal(SI.verifyPayload(moved), false);
});
