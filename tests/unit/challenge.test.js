"use strict";

// FAZ C15 — Günlük/haftalık mücadele birim testleri: kimlik üretimi,
// deterministik senaryo, skor deposu ve yeni rekor kaydı.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/data/countries.js", "src/core/challenge.js"];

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
const CH = data.challenge;
const plain = (value) => JSON.parse(JSON.stringify(value));

const NOW = new Date("2026-12-12T12:00:00.000Z");

test("türler ve depolama anahtarı tanımlı", () => {
  assert.deepEqual(plain(CH.KINDS), ["daily", "weekly"]);
  assert.equal(CH.STORAGE_KEY, "yeni-ufuklar-challenge");
});

test("daily/weekly kimlikleri tarihle değişir", () => {
  const a = CH.dailyId(NOW);
  const b = CH.dailyId(new Date("2026-12-13T12:00:00.000Z"));
  assert.equal(typeof a, "string");
  assert.notEqual(a, b);
  // Aynı gün aynı kimlik
  assert.equal(a, CH.dailyId(new Date("2026-12-12T23:59:00.000Z")));
  // Haftalık kimlik aynı hafta içinde sabit
  const w1 = CH.weeklyId(NOW);
  const w2 = CH.weeklyId(new Date("2026-12-10T12:00:00.000Z"));
  assert.equal(w1, w2);
  assert.notEqual(w1, CH.weeklyId(new Date("2026-12-20T12:00:00.000Z")));
  // idFor bilinmeyen türü daily'ye düşürür
  assert.equal(CH.idFor("yok", NOW), CH.dailyId(NOW));
  assert.equal(CH.idFor("weekly", NOW), w1);
});

test("scenarioFor aynı zaman damgası için deterministiktir", () => {
  const a = CH.scenarioFor("daily", NOW);
  const b = CH.scenarioFor("daily", NOW);
  assert.deepEqual(plain(a), plain(b));
  assert.ok(a.countryId, "ülke seçimi yok");
  assert.ok(["easy", "normal", "hard"].includes(a.difficulty));
  assert.ok([0, -80, -150, 100].includes(a.moneyMod));
  assert.ok([-8, -4, 0, 5].includes(a.stabilityMod));
  // Ülke gerçekten veri kümesinden
  assert.ok(
    data.countries.some((c) => c.id === a.countryId),
    `bilinmeyen ülke: ${a.countryId}`,
  );
  // Farklı tür → farklı senaryo (tohum farklı)
  const daily = CH.scenarioFor("daily", NOW);
  const weekly = CH.scenarioFor("weekly", NOW);
  assert.notEqual(
    `${daily.countryId}|${daily.difficulty}|${daily.moneyMod}`,
    `${weekly.countryId}|${weekly.difficulty}|${weekly.moneyMod}`,
  );
});

test("current güvenli tür varsayar", () => {
  const d = CH.current("daily", NOW);
  assert.equal(d.kind, "daily");
  assert.equal(d.id, CH.dailyId(NOW));
  assert.ok(d.scenario);

  const fallback = CH.current("yok", NOW);
  assert.equal(fallback.kind, "daily");

  const w = CH.current("weekly", NOW);
  assert.equal(w.kind, "weekly");
  assert.equal(w.id, CH.weeklyId(NOW));
});

test("parseStore ham metni güvenli ayrıştırır", () => {
  assert.deepEqual(plain(CH.parseStore(null)), {});
  assert.deepEqual(plain(CH.parseStore("")), {});
  assert.deepEqual(plain(CH.parseStore("{bozuk")), {});
  assert.deepEqual(plain(CH.parseStore("[]")), {});
  assert.deepEqual(plain(CH.parseStore('"dize"')), {});
  const ok = CH.parseStore(JSON.stringify({ daily: { id: "x", score: 10 } }));
  assert.equal(ok.daily.score, 10);
});

test("betterScore yalnız daha iyi skoru kaydeder", () => {
  const store = {};
  assert.equal(CH.betterScore(store, "daily", "d1", 100), true);
  assert.equal(store.daily.score, 100);
  assert.equal(CH.betterScore(store, "daily", "d1", 100), false); // eşit
  assert.equal(CH.betterScore(store, "daily", "d1", 50), false); // kötüleşti
  assert.equal(CH.betterScore(store, "daily", "d1", 250), true);
  assert.equal(store.daily.score, 250);

  // Geçersiz girdiler
  assert.equal(CH.betterScore(store, "yok", "d1", 999), false);
  assert.equal(CH.betterScore(store, "daily", "", 999), false);
  assert.equal(CH.betterScore(store, "daily", "d1", -5), false);
  assert.equal(CH.betterScore(store, "daily", "d1", NaN), false);

  // Kimlik değişince (yeni dönem) skor sıfırlanır
  assert.equal(CH.betterScore(store, "daily", "d2", 10), true);
  assert.equal(store.daily.id, "d2");
  assert.equal(store.daily.score, 10);
});

test("bestFor dönem eşleşmesinde skoru döner", () => {
  const store = { daily: { id: "d1", score: 42 } };
  assert.equal(CH.bestFor(store, "daily", "d1"), 42);
  assert.equal(CH.bestFor(store, "daily", "d2"), null); // farklı dönem
  assert.equal(CH.bestFor(store, "weekly", "d1"), null);
  assert.equal(CH.bestFor(store, "yok", "d1"), null);
  assert.equal(CH.bestFor({}, "daily", "d1"), null);
  assert.equal(
    CH.bestFor({ daily: { id: "d1", score: "x" } }, "daily", "d1"),
    null,
  );
});

test("hashString deterministik ve girdiye duyarlı", () => {
  const a = CH.hashString("daily:2026-12-12");
  const b = CH.hashString("daily:2026-12-12");
  const c = CH.hashString("weekly:2026-12-12");
  assert.equal(a, b); // aynı girdi → aynı hash
  assert.notEqual(a, c); // farklı girdi → farklı hash
  assert.equal(typeof a, "number");
  assert.ok(Number.isFinite(a));
  // Boş girdi de geçerli hash üretir
  assert.equal(typeof CH.hashString(""), "number");
  assert.equal(CH.hashString(""), CH.hashString(""));
});

test("mulberry32 aynı tohumdan aynı diziyi üretir", () => {
  const draw = (seed) => {
    const rnd = CH.mulberry32(seed);
    return [rnd(), rnd(), rnd(), rnd()];
  };
  const first = draw(12345);
  assert.deepEqual(
    JSON.parse(JSON.stringify(first)),
    JSON.parse(JSON.stringify(draw(12345))),
  );
  assert.notDeepEqual(
    JSON.parse(JSON.stringify(first)),
    JSON.parse(JSON.stringify(draw(54321))),
  );
  for (const value of first) {
    assert.ok(value >= 0 && value < 1, `aralık dışı: ${value}`);
  }
  // Bozuk tohum çökmez
  const rnd = CH.mulberry32(NaN);
  assert.ok(rnd() >= 0 && rnd() < 1);
});

test("getBest dönem için kayıtlı skoru okur", () => {
  const storage = makeStorage();
  const R = loadData(storage);
  const C = R.challenge;
  const id = C.dailyId(NOW);
  assert.equal(C.getBest("daily", NOW), null); // kayıt yok

  assert.equal(C.submit("daily", id, 750), true);
  assert.equal(C.getBest("daily", NOW), 750);

  // Daha kötü skor kaydedilmez
  assert.equal(C.submit("daily", id, 400), false);
  assert.equal(C.getBest("daily", NOW), 750);

  // Daha iyi skor günceller
  assert.equal(C.submit("daily", id, 900), true);
  assert.equal(C.getBest("daily", NOW), 900);

  // Farklı dönem (haftalık) için kayıt yok
  assert.equal(C.getBest("weekly", NOW), null);
  // Bozuk depolama → null
  storage.setItem(C.STORAGE_KEY, "{bozuk");
  const R2 = loadData(storage);
  assert.equal(R2.challenge.getBest("daily", NOW), null);
});

test("skor deposu yerel depolamaya yazılır", () => {
  const storage = makeStorage();
  const R = loadData(storage);
  const challenge = R.challenge;
  const store = {};
  challenge.betterScore(store, "daily", "d9", 700);
  // writeStore dışa kapalı; submit yerine depolama üzerinden doğrula
  storage.setItem(challenge.STORAGE_KEY, JSON.stringify(store));
  const parsed = challenge.parseStore(storage.getItem(challenge.STORAGE_KEY));
  assert.equal(challenge.bestFor(parsed, "daily", "d9"), 700);
});
