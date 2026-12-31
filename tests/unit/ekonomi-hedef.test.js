"use strict";

// 0.72.0 — B17: isteğe bağlı ekonomi hedefleri. Hedef seçildiği günün
// değerine göre konur; sıralama ya da oyun sonu yok.
// 0.0.0-a4 — madde 3, V6: fiyat hedefi ülkenin kendiliğinden inebileceği
// düzeyin altında; büyüme hedefi yapısal gelire bakar ve 180. günden önce
// seçilemez; ekonomi politikası oyuncu enflasyonuna −1/+1 ekler; Ö28
// önizleme; eski kayıttaki hedef eski kuralla sürer.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const ISO = { turkiye: "TUR", almanya: "DEU", japonya: "JPN", abd: "USA" };

function game(countryId) {
  const { sim } = createSimulation({ countryId, days: 1 });
  sim.run(
    `${D}.worldMap.playerIsoFor = (id) => (${JSON.stringify(ISO)})[id] ?? null; ${D}.worldEcon.syncPlayer(state);`,
  );
  return sim;
}

test("fiyat istikrarı: hedef kendiliğinden inilecek düzeyin %85'i, en az %1,5; 365 gün üst üste", () => {
  const sim = game("turkiye");
  const expected = sim.read(
    `Math.min(${D}.worldEcon.expectedPlayerInflation(state, 30, 3650), ${D}.currency.inflationOf(state))`,
  );
  sim.run(`${D}.goals.choose(state, "fiyat");`);
  assert.equal(sim.read("state.goal.rule"), 2);
  const target = sim.read("state.goal.target");
  assert.equal(target, Math.round(expected * 0.85 * 10) / 10);
  // Türkiye'de yapısal taban ≈ %14; hedef onun altında (beklemekle gelmez).
  assert.ok(target < sim.read(`${D}.worldEcon.structuralInflationOf(state)`));
  sim.run(`${D}.currency.inflationOf = () => 1;`);
  for (let i = 0; i < 364; i += 1) sim.run(`${D}.goals.tickDaily(state);`);
  assert.equal(sim.read("state.goal.done"), false);
  assert.equal(sim.read(`${D}.goals.tickDaily(state)?.type`), "won");
  // Hedefin üstüne çıkınca seri sıfırlanır; alt sınır %1,5.
  const de = game("almanya");
  de.run(`${D}.goals.choose(state, "fiyat");`);
  assert.ok(de.read("state.goal.target") >= 1.5);
  de.run(
    `state.goal.streak = 10; ${D}.currency.inflationOf = () => 5; ${D}.goals.tickDaily(state);`,
  );
  assert.equal(de.read("state.goal.streak"), 0);
});

test("fiyat hedefi seçilen günün politikasına bakmaz", () => {
  const a = game("japonya");
  a.run(`state.taxPolicy = "balanced"; ${D}.goals.choose(state, "fiyat");`);
  const b = game("japonya");
  b.run(`state.taxPolicy = "austerity"; ${D}.goals.choose(state, "fiyat");`);
  assert.equal(a.read("state.goal.target"), b.read("state.goal.target"));
});

test("ekonomi politikası oyuncu enflasyonuna −1/0/+1 puan ekler; dünya tablosunun kararı eklemez", () => {
  const sim = game("almanya");
  const at = (p) =>
    sim.read(
      `state.taxPolicy = ${JSON.stringify(p)}; ${D}.currency.inflationOf(state)`,
    );
  const bal = at("balanced");
  assert.ok(Math.abs(at("austerity") - (bal - 1)) < 1e-9);
  assert.ok(Math.abs(at("growth") - (bal + 1)) < 1e-9);
  // Aynı başlangıçtan, dünya tablosunda oyuncu ülkesine kısıtlayıcı ya da
  // nötr karar yazılı: oyuncu enflasyonu aynı kalır.
  sim.run(
    `state.taxPolicy = "balanced"; globalThis.__w = JSON.stringify(state.worldEcon);`,
  );
  const run = (policy) =>
    sim.read(
      `(() => { state.worldEcon = JSON.parse(globalThis.__w); const c = ${D}.worldEcon.countryOf(state, "DEU"); c.policy = ${JSON.stringify(policy)}; c.lastDecisionDay = state.day; ${D}.worldEcon.tickDaily(state, () => 0.5); return ${D}.worldEcon.countryOf(state, "DEU").inflation; })()`,
    );
  assert.equal(run("austerity"), run("neutral"));
  // Görünen politika oyuncunun politikası.
  sim.run('state.taxPolicy = "austerity";');
  assert.equal(
    sim.read(`${D}.worldEcon.snapshot(state, "DEU").policy`),
    "austerity",
  );
});

test("büyüyen ekonomi: 180. günden önce seçilemez", () => {
  const sim = game("almanya");
  const res = JSON.parse(
    sim.read(`JSON.stringify(${D}.goals.choose(state, "buyume"))`),
  );
  assert.equal(res.ok, false);
  assert.equal(res.error, "early");
  assert.equal(sim.read("state.goal"), null);
  const p = JSON.parse(
    sim.read(`JSON.stringify(${D}.goals.preview(state, "buyume"))`),
  );
  assert.ok(p.lockedDays > 0);
  assert.match(
    sim.read(`goalPreviewText(${D}.goals.preview(state, "buyume"))`),
    /180/,
  );
});

test("büyüyen ekonomi: yapısal gelirin 1,5 katı; vergi, politika ve yasa hedefi getirmez", () => {
  const sim = game("almanya");
  sim.run("state.day = 200;");
  sim.run(`${D}.goals.choose(state, "buyume");`);
  const base = sim.read(`${D}.goals.structuralIncome(state, state.goal)`);
  assert.equal(sim.read("state.goal.target"), Math.round(base * 1.5));
  assert.equal(sim.read("state.goal.rule"), 2);
  // Vergiler +15, büyüme politikası ve gelir getiren yasalar: ölçü aynı.
  sim.run(
    `for (const k of Object.keys(state.taxRates)) state.taxRates[k] = Math.min(30, state.taxRates[k] + 15); state.taxPolicy = "growth"; state.laws = { ...state.laws, asgariUcret: "dusuk", emeklilik: "gec" };`,
  );
  assert.ok(sim.read("ratesFor(state).money") > base * 1.5);
  assert.equal(sim.read(`${D}.goals.tickDaily(state)`), null);
  assert.ok(
    Math.abs(sim.read(`${D}.goals.view(state).progress.now`) - base) <= 1,
  );
  // Gerçek büyüme (çarpan) hedefi getirir.
  sim.run(
    "state.multipliers = { ...(state.multipliers ?? {}), money: (state.multipliers?.money ?? 1) * 1.6 };",
  );
  assert.equal(sim.read(`${D}.goals.tickDaily(state)?.type`), "won");
  assert.match(
    sim.read(`goalProgressText(${D}.goals.view(state))`),
    /İlerleme: .+\/.+/,
  );
});

test("Ö28: fiyat önizlemesi hedefi ve yapısal tabanı yazar", () => {
  const sim = game("turkiye");
  const p = JSON.parse(
    sim.read(`JSON.stringify(${D}.goals.preview(state, "fiyat"))`),
  );
  assert.equal(p.target, sim.read(`${D}.goals.targetFor(state, "fiyat")`));
  assert.ok(p.floor >= 12);
  const text = sim.read(`goalPreviewText(${D}.goals.preview(state, "fiyat"))`);
  assert.match(text, /yapısal tabanı %1\d/);
  assert.equal(sim.read(`${D}.goals.preview(state, "teknoloji")`), null);
});

test("eski kayıt: kuralsız hedef eski sayısını ve eski ölçüsünü korur", () => {
  const sim = game("almanya");
  const income = sim.read("ratesFor(state).money");
  sim.run(
    `state.goal = { id: "buyume", since: 1, deadline: 3651, streak: 0, peaceful: true, done: false, doneDay: null, failed: false, target: ${Math.round(income * 2)} };`,
  );
  sim.run(
    "applyLoadedGame({ version: 3, state: JSON.parse(JSON.stringify(state)) });",
  );
  assert.equal(sim.read("state.goal.target"), Math.round(income * 2));
  assert.equal(sim.read("state.goal.rule"), undefined);
  // Eski ölçü: net gelir; eski metin.
  assert.equal(
    sim.read(`${D}.goals.view(state).progress.now`),
    Math.round(sim.read("ratesFor(state).money")),
  );
  assert.match(sim.read(`${D}.goals.view(state).text.tr`), /2 katına/);
  // Eski fiyat hedefinin alt sınırı da eski (%2).
  sim.run(
    `state.goal = { id: "fiyat", since: 1, deadline: 3651, streak: 3, peaceful: true, done: false, doneDay: null, failed: false }; ${D}.goals.normalizeState(state); ${D}.currency.inflationOf = () => 1.8; ${D}.goals.tickDaily(state);`,
  );
  assert.equal(sim.read("state.goal.streak"), 4);
});

test("hedef kayıtta korunur, bozuk hedef temizlenir", () => {
  const sim = game("turkiye");
  sim.run(
    `state.day = 200; ${D}.goals.choose(state, "buyume"); ${D}.goals.normalizeState(state);`,
  );
  assert.ok(sim.read("state.goal.target") > 0);
  assert.equal(sim.read("state.goal.rule"), 2);
  assert.equal(sim.read("typeof state.goal.taxRates"), "object");
  assert.equal(sim.read("state.goal.taxPolicy"), "balanced");
  sim.run(
    `state.goal.target = "x"; state.goal.taxPolicy = "zz"; state.goal.taxRates.kdv = "y"; state.goal.rule = "2"; ${D}.goals.normalizeState(state);`,
  );
  assert.equal(sim.read("state.goal.target"), undefined);
  assert.equal(sim.read("state.goal.taxPolicy"), undefined);
  assert.equal(sim.read("state.goal.taxRates.kdv"), undefined);
  assert.equal(sim.read("state.goal.rule"), undefined);
});
