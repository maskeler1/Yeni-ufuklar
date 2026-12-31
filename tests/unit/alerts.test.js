"use strict";

// FAZ C15 — Uyarılar birim testleri: eşik kuralları, sessize alma,
//10 günlük bekleme ve geçmiş sınırlaması.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/i18n.js", "src/core/alerts.js"];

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

// Uyarıların lastFired/history durumu modül düzeyinde tutulur;
// her test için taze yükleyerek birbirinden ayır.
function freshData(storage = makeStorage()) {
  const context = vm.createContext({ localStorage: storage });
  for (const file of dataFiles) {
    vm.runInContext(readProjectFile(file), context, { filename: file });
  }
  return context.YeniUfuklarData;
}

const data = freshData();
const A = data.alerts;

function stateOf(over = {}) {
  return {
    day: 5,
    ended: false,
    money: 1000,
    energy: 200,
    stability: 70,
    power: 10,
    industry: 10,
    rivals: [],
    ...over,
  };
}

test("uyarı türleri ve sınırlar tanımlı", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(A.TYPES)), [
    "hazine",
    "istikrar",
    "enflasyon",
    "savas",
    "meclis",
  ]);
  assert.equal(A.COOLDOWN_DAYS, 10);
  assert.equal(A.HISTORY_LIMIT, 50);
});

test("eşik aşılmadığında uyarı tetiklenmez", () => {
  const R = freshData();
  assert.deepEqual(JSON.parse(JSON.stringify(R.alerts.check(stateOf()))), []);
  assert.equal(R.alerts.getHistory().length, 0);
});

test("hazine/istikrar/enflasyon eşikleri tetiklenir", () => {
  const R = freshData();
  const fired = R.alerts.check(
    stateOf({ day: 5, money: 40, stability: 20, inflation: 80 }),
  );
  const types = fired.map((f) => f.type);
  assert.ok(types.includes("hazine"));
  assert.ok(types.includes("istikrar"));
  assert.ok(types.includes("enflasyon"));
  assert.equal(R.alerts.getHistory().length, 3);
  for (const f of fired) {
    assert.equal(f.day, 5);
    assert.ok(typeof f.text === "string" && f.text.length > 0);
  }
});

test("savaş uyarısı yalnız saldırgan ve üstün rakipte", () => {
  const R = freshData();
  const weak = R.alerts.check(
    stateOf({
      day: 5,
      rivals: [{ stance: "aggressive", power: 5 }],
    }),
  );
  assert.equal(
    weak.filter((f) => f.type === "savas").length,
    0,
    "güçlü rakip zayıfken tetiklenmemeli",
  );

  const strong = R.alerts.check(
    stateOf({
      day: 5,
      power: 10,
      industry: 10,
      rivals: [{ stance: "aggressive", power: 100 }],
    }),
  );
  assert.ok(
    strong.some((f) => f.type === "savas"),
    "100 > (10+10)×1.5 → tetiklenmeli",
  );
  // Pasif rakip tetiklemez
  const passive = freshData().alerts.check(
    stateOf({
      day: 5,
      power: 1,
      industry: 1,
      rivals: [{ stance: "defensive", power: 999 }],
    }),
  );
  assert.equal(passive.filter((f) => f.type === "savas").length, 0);
});

test("sessize alınan uyarı tetiklenmez", () => {
  const R = freshData();
  assert.equal(R.alerts.setMuted("hazine", true), true);
  const fired = R.alerts.check(
    stateOf({ day: 5, money: 10, stability: 10, inflation: 90 }),
  );
  assert.equal(
    fired.filter((f) => f.type === "hazine").length,
    0,
    "sessize alınan tür tetiklenmemeli",
  );
  assert.ok(fired.some((f) => f.type === "enflasyon"));
  assert.ok(fired.some((f) => f.type === "istikrar"));
  // Geri açınca tetiklenir
  R.alerts.setMuted("hazine", false);
  const again = R.alerts.check(stateOf({ day: 5, money: 10 }));
  assert.ok(again.some((f) => f.type === "hazine"));
});

test("setMuted bilinmeyen türü reddeder", () => {
  const R = freshData();
  assert.equal(R.alerts.setMuted("yok", true), false);
  assert.equal(R.alerts.isMuted("yok"), false);
  assert.equal(R.alerts.setMuted("hazine", true), true);
  assert.equal(R.alerts.isMuted("hazine"), true);
});

test("10 günlük bekleme içinde tekrar tetiklenmez", () => {
  const R = freshData();
  const first = R.alerts.check(stateOf({ day: 5, money: 10 }));
  assert.ok(first.some((f) => f.type === "hazine"));

  // Aynı gün tekrar
  const sameDay = R.alerts.check(stateOf({ day: 5, money: 10 }));
  assert.equal(sameDay.filter((f) => f.type === "hazine").length, 0);

  //9 gün sonra (bekleme sürüyor)
  const soon = R.alerts.check(stateOf({ day: 14, money: 10 }));
  assert.equal(soon.filter((f) => f.type === "hazine").length, 0);

  //10 gün sonra tekrar
  const later = R.alerts.check(stateOf({ day: 15, money: 10 }));
  assert.ok(later.some((f) => f.type === "hazine"));
});

test("oyun bittiyse/bozuk gündeyse uyarı yok", () => {
  const R = freshData();
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(R.alerts.check(stateOf({ ended: true, money: 1 }))),
    ),
    [],
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(R.alerts.check(stateOf({ day: "x", money: 1 })))),
    [],
  );
  assert.deepEqual(JSON.parse(JSON.stringify(R.alerts.check(null))), []);
});

test("geçmiş HISTORY_LIMIT ile sınırlanır", () => {
  const R = freshData();
  for (let day = 1; day <= 70; day++) {
    // Her gün bekleme doluyor (10 gün arayla) → tarih kaydı birikiyor
    R.alerts.check(
      stateOf({ day: day * 10, money: 5, stability: 5, energy: 5 }),
    );
  }
  const history = R.alerts.getHistory();
  assert.ok(history.length <= R.alerts.HISTORY_LIMIT);
  assert.ok(history.length > 0);
  // Günler artan sırada ve en yenisi sonda
  assert.ok(history[history.length - 1].day > history[0].day);

  R.alerts.clearHistory();
  assert.equal(R.alerts.getHistory().length, 0);
});

test("sessize alma yerel depolamaya yazılır", () => {
  const storage = makeStorage();
  const KEY = "yeni-ufuklar-alert-mutes"; // modül içi sabit
  const R = freshData(storage);
  R.alerts.setMuted("enflasyon", true);
  const stored = JSON.parse(storage.getItem(KEY));
  assert.ok(stored.includes("enflasyon"));
  // Yeni yükleme mütessizi okur
  const R2 = freshData(storage);
  assert.equal(R2.alerts.isMuted("enflasyon"), true);
  // Geçersiz kayıt elenir
  storage.setItem(KEY, JSON.stringify(["enflasyon", "yok-tür"]));
  const R3 = freshData(storage);
  assert.equal(R3.alerts.isMuted("enflasyon"), true);
  assert.equal(R3.alerts.isMuted("yok-tür"), false);
});
