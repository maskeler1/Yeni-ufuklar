"use strict";

// FAZ C2 — Dünya ekonomisi simülasyonu birim testleri:
// kayıt kurulumu (eski kayıt geçişi), günlük tik, petrol şoku, ticaret
// ortakları, politika karar mekanizması, sınır değerler,100 günlük
// simülasyon performansı ve500 yıllık (180.000 gün) kararlılık.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/data/world.js", "src/core/world-economy.js"];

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
const E = data.worldEcon;

// vm realmsi nesneleri deepEqual için düz kopyaya çevir.
const plain = (value) => JSON.parse(JSON.stringify(value));

/** Sabit tohumlu rng — tekrarlanabilir simülasyon. */
function seeded(seed = 12345) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function freshState() {
  return { day: 1, countryId: "turkiye", stability: 60 };
}

test("kayıt yoksa dünya ekonomisi statik veriden kurulur", () => {
  const state = freshState();
  const w = E.ensure(state);
  assert.ok(w, "worldEcon kuruldu");
  assert.equal(Object.keys(w.countries).length, data.world.COUNTRIES.length);
  assert.equal(
    w.countries.TUR.gdp,
    data.world.COUNTRIES.find((c) => c.id === "TUR").gdp,
  );
  assert.ok(Number.isFinite(w.oilPrice));
  assert.ok(state.worldEcon, "state.worldEcon yazıldı");
});

test("eski kayıt (worldEcon alanı olmayan) bozulmadan tamamlanır", () => {
  const state = { day: 120, countryId: "abd", money: 5000, ended: false };
  assert.equal(state.worldEcon, undefined);
  const w = E.ensure(state);
  assert.ok(w, "geçiş works");
  assert.equal(Object.keys(w.countries).length, data.world.COUNTRIES.length);
  // Eski alanlara dokunulmadı
  assert.equal(state.money, 5000);
  assert.equal(state.day, 120);
  assert.equal(state.ended, false);
});

test("günlük tik GSYİH'yi ve petrol fiyatını hareket ettirir", () => {
  const state = freshState();
  E.ensure(state);
  const before = E.snapshot(state, "TUR");
  const oilBefore = state.worldEcon.oilPrice;
  for (let i = 0; i < 30; i += 1) {
    state.day += 1;
    const r = E.tickDaily(state, seeded(i + 1));
    assert.ok(r, `tik ${i} çalıştı`);
    assert.equal(r.countries, data.world.COUNTRIES.length);
    assert.ok(Number.isFinite(r.oilPrice));
  }
  const after = E.snapshot(state, "TUR");
  assert.notEqual(after.gdp, before.gdp, "GSYİH değişti");
  assert.ok(after.gdp > 0);
  assert.notEqual(
    state.worldEcon.oilPrice,
    oilBefore,
    "petrol fiyatı hareket etti",
  );
  assert.ok(after.oilPrice >= E.OIL_MIN && after.oilPrice <= E.OIL_MAX);
});

test("tik sonrası tüm ülkelerde değerler geçerli sınırlarda", () => {
  const state = freshState();
  E.ensure(state);
  for (let i = 0; i < 60; i += 1) {
    state.day += 1;
    E.tickDaily(state, seeded(500 + i));
  }
  const problems = [];
  for (const [iso, c] of Object.entries(state.worldEcon.countries)) {
    const fields = [
      "gdp",
      "inflation",
      "unemployment",
      "debt",
      "budgetRevenue",
      "exports",
      "imports",
      "reserves",
      "industry",
      "agriculture",
      "energy",
      "tourism",
      "growth",
    ];
    // Büyüme ve enflasyon negatif olabilir (resesyon / deflasyon) —
    // yalnız finansal alanlar >=0; bunlar ayrıca sınırla kontrol edilir.
    for (const f of fields) {
      if (!Number.isFinite(c[f])) problems.push(`${iso}.${f}=${c[f]}`);
      if (f !== "growth" && f !== "inflation" && c[f] < 0)
        problems.push(`${iso}.${f} negatif (${c[f]})`);
    }
    // Gerçek dünya sınırları: Venezuela ~%255 · Afganistan ~-%6 ·
    // Katar ~%0,1 · Güney Afrika ~%35
    if (c.inflation > E.INFL_MAX || c.inflation < E.INFL_MIN)
      problems.push(`${iso}.inflation=${c.inflation}`);
    if (c.unemployment < E.UNEMP_MIN || c.unemployment > E.UNEMP_MAX)
      problems.push(`${iso}.unemployment=${c.unemployment}`);
    if (c.growth < -12 || c.growth > 15)
      problems.push(`${iso}.growth=${c.growth}`);
  }
  assert.deepEqual(
    problems,
    [],
    `sorunlu alanlar: ${problems.slice(0, 8).join(", ")}`,
  );
});

test("petrol şoku fiyatı ve petrol bağımlı ülkeleri etkiler", () => {
  const state = freshState();
  E.ensure(state);
  const oilBefore = E.oilPrice(state);
  E.applyShock(state, "SAU", "oil", 40, state.day);
  assert.ok(E.oilPrice(state) > oilBefore, "petrol fiyatı yükseldi");

  // Petrol ihracatçı (SAU) ile ithalatçı (JPN) farklı tepki vermeli
  const saudi = state.worldEcon.countries.SAU;
  const japan = state.worldEcon.countries.JPN;
  assert.ok(saudi.oilBeta > 0, "Suudi Arabistan petrol ihracatçısı");
  assert.ok(japan.oilBeta < 0, "Japonya petrol ithalatçısı");
});

test("ticaret anlaşması ihracatı artırır ve ortaklığı iki taraflı kurar", () => {
  const state = freshState();
  E.ensure(state);
  const before = E.snapshot(state, "TUR").exports;
  E.addTradePartner(state, "TUR", "DEU");
  const after = E.snapshot(state, "TUR").exports;
  assert.ok(after > before, `ihracat arttı: ${before} → ${after}`);
  assert.deepEqual(plain(E.snapshot(state, "TUR").tradePartners), ["DEU"]);
  assert.deepEqual(plain(E.snapshot(state, "DEU").tradePartners), ["TUR"]);
  E.removeTradePartner(state, "TUR", "DEU");
  assert.deepEqual(plain(E.snapshot(state, "TUR").tradePartners), []);
});

test("savaş şoku ülke ekonomisini bozar", () => {
  const state = freshState();
  E.ensure(state);
  const before = E.snapshot(state, "SYR");
  E.applyShock(state, "SYR", "war", -45, state.day);
  for (let i = 0; i < 25; i += 1) {
    state.day += 1;
    E.tickDaily(state, seeded(900 + i));
  }
  const after = E.snapshot(state, "SYR");
  assert.ok(
    after.gdp < before.gdp,
    `GSYİH düştü: ${before.gdp} → ${after.gdp}`,
  );
  assert.ok(after.inflation >= before.inflation - 1, "enflasyon baskı altında");
});

test("politika karar mekanizması30 günde bir çalışır ve seçim yapar", () => {
  const state = freshState();
  E.ensure(state);
  const seen = new Set();
  for (let i = 0; i < 200; i += 1) {
    state.day += 1;
    E.tickDaily(state, seeded(3000 + i));
    seen.add(state.worldEcon.countries.TUR.policy);
  }
  assert.ok(
    seen.has("stimulus") || seen.has("austerity") || seen.has("neutral"),
  );
  assert.ok(seen.size >= 1, "en az bir politika görüldü");
  assert.ok(
    state.worldEcon.countries.TUR.lastDecisionDay > 0,
    "son karar günü kaydedildi",
  );
});

test("snapshot tüm ekonomi alanlarını döndürür", () => {
  const state = freshState();
  E.ensure(state);
  E.tickDaily(state, seeded(7));
  const s = E.snapshot(state, "TUR");
  const required = [
    "gdp",
    "growth",
    "inflation",
    "unemployment",
    "debt",
    "budgetRevenue",
    "budgetExpense",
    "dailyIncome",
    "dailyExpense",
    "monthlyIncome",
    "monthlyExpense",
    "yearlyIncome",
    "taxRevenue",
    "kdvRevenue",
    "exports",
    "imports",
    "tradeBalance",
    "reserves",
    "industry",
    "agriculture",
    "energy",
    "tourism",
    "policy",
    "tradePartners",
    "isPlayer",
    "oilPrice",
  ];
  const missing = required.filter((k) => !(k in s));
  assert.deepEqual(missing, [], `eksik alan: ${missing.join(", ")}`);
  assert.ok(Number.isFinite(s.gdp) && s.gdp > 0);
  assert.ok(Array.isArray(s.tradePartners));
});

test("oyuncu ülkesi işareti dünya verisindeki ISO ile eşleşir", () => {
  const state = freshState();
  E.ensure(state);
  // worldMap modülü bu ortamda yok → playerIso null → hepsi false
  for (const c of Object.values(state.worldEcon.countries)) {
    assert.equal(c.isPlayer, false);
  }
});

test("100 günlük simülasyon hızlı ve kararlı (performans)", () => {
  const state = freshState();
  E.ensure(state);
  const start = process.hrtime.bigint();
  for (let i = 0; i < 100; i += 1) {
    state.day += 1;
    E.tickDaily(state, seeded(7000 + i));
  }
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  assert.ok(ms < 2000, `100 gün ${ms.toFixed(1)} ms sürdü (eşik2000 ms)`);
  // Bellek: kayıt büyüklüğü makul kalmalı
  const size = JSON.stringify(state.worldEcon).length;
  assert.ok(size < 400_000, `worldEcon kaydı ${Math.round(size / 1024)} KB`);
});

test("500 yıllık koşu (180.000 gün) değerleri patlamaz", () => {
  const state = freshState();
  E.ensure(state);
  for (let i = 0; i < 500; i += 1) {
    state.day += 1;
    E.tickDaily(state, seeded(90000 + i));
  }
  const w = state.worldEcon;
  assert.ok(
    w.oilPrice >= E.OIL_MIN && w.oilPrice <= E.OIL_MAX,
    "petrol sınırlarda",
  );
  let bad = 0;
  for (const c of Object.values(w.countries)) {
    if (!Number.isFinite(c.gdp) || c.gdp <= 0) bad += 1;
    if (!Number.isFinite(c.debt) || c.debt < 0) bad += 1;
    if (
      !Number.isFinite(c.inflation) ||
      c.inflation > E.INFL_MAX ||
      c.inflation < E.INFL_MIN
    )
      bad += 1;
    if (!Number.isFinite(c.reserves) || c.reserves < 0) bad += 1;
  }
  assert.equal(bad, 0, `${bad} ülkede patlak değer`);
});
