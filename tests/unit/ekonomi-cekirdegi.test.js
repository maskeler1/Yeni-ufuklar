"use strict";

// 0.0.0-a9 — ekonomi çekirdeği (madde 20, 22, 23): fiyat ölçeği yasa parası
// hariç brüt gelirin 30 günlük kayan ortalamasından gelir; yasanın kartta
// yazan parası gerçek etkiyle aynı; olay parası yalnız gelir ölçeğiyle büyür
// (gün şiddeti yalnız istikrara);
// düşük istikrarın enflasyon primi günde +0,3, en çok +15 puan.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const ISO = { turkiye: "TUR", almanya: "DEU", japonya: "JPN", abd: "USA" };
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const REFAH = {
  asgariUcret: "yuksek",
  emeklilik: "erken",
  saglik: "kamu",
  calisma: "kisa",
  cevre: "siki",
};

function game(countryId = "almanya", days = 1) {
  const { sim } = createSimulation({ countryId, days, defeat: false });
  sim.run(
    `${D}.worldMap.playerIsoFor = (id) => (${JSON.stringify(ISO)})[id] ?? null; ${D}.worldEcon.syncPlayer(state);`,
  );
  return sim;
}

function day(sim, n = 1) {
  for (let i = 0; i < n; i++)
    sim.run(
      "state.stability = 90; if (currentEvent) resolveEvent(0); advanceDay();",
    );
}

test("fiyat ölçeği yasa parasını saymaz: yasa değişince ölçek ve gelir salınmaz", () => {
  const sim = game("almanya", 40);
  sim.run("state.industry = 80;");
  day(sim, 30);
  const before = sim.read(`${D}.config.costScale(state)`);
  sim.run(`state.laws = ${JSON.stringify(REFAH)};`);
  // Aynı gün: ölçek önbellekte değil, yeniden hesaplansa da yasa sayılmaz.
  sim.run(
    `${D}.config.setIncomeProvider((g) => Math.max(0, grossRates(g).money));`,
  );
  assert.equal(sim.read(`${D}.config.costScale(state)`), before);
  const incomes = [];
  for (let i = 0; i < 12; i++) {
    day(sim);
    incomes.push(sim.read("ratesFor(state).money"));
  }
  for (let i = 1; i < incomes.length; i++)
    assert.ok(
      Math.abs(incomes[i] / incomes[i - 1] - 1) < 0.05,
      `gelir ${incomes.join(" ")}`,
    );
});

test("fiyat ölçeği 30 günlük kayan ortalama; örnekler kayda yazılır", () => {
  const sim = game("almanya", 2);
  sim.run("state.industry = 60;");
  day(sim, 31);
  const samples = json(sim, "state.incomeSamples");
  assert.equal(samples.length, 30);
  assert.equal(samples.at(-1)[0], sim.read("state.day"));
  const avg = samples.reduce((s, [, v]) => s + v, 0) / samples.length;
  assert.ok(
    Math.abs(sim.read(`${D}.config.costScale(state)`) - avg / 60) < 1e-9,
  );
  // Gelir bir anda ikiye katlanırsa ölçek ertesi gün yalnız ~1/30 oranında
  // artar, 30 günde yeni düzeye oturur.
  const s0 = sim.read(`${D}.config.costScale(state)`);
  sim.run("state.multipliers = { ...state.multipliers, money: 2 };");
  day(sim);
  const s1 = sim.read(`${D}.config.costScale(state)`);
  assert.ok(s1 > s0 && s1 < s0 * 1.1, `${s0} → ${s1}`);
  day(sim, 30);
  const s31 = sim.read(`${D}.config.costScale(state)`);
  assert.ok(s31 > s0 * 1.9, `${s0} → ${s31}`);
});

test("elle bozulmuş gelir örnekleri ölçeği bugünkü gelirin 1/3–3 katı dışına itemez", () => {
  const sim = game("almanya", 2);
  sim.run("state.industry = 60;");
  day(sim, 31);
  const today = json(sim, "state.incomeSamples").at(-1)[1];
  sim.run(
    "state.incomeSamples = state.incomeSamples.map(([d, v], i, a) => [d, i === a.length - 1 ? v : 0]);",
  );
  sim.run(
    `${D}.config.setIncomeProvider((g) => Math.max(0, grossRates(g).money));`,
  );
  const low = sim.read(`${D}.config.costScale(state)`);
  assert.ok(Math.abs(low - Math.max(1, today / 3 / 60)) < 1e-9, `${low}`);
  sim.run(
    "state.incomeSamples = state.incomeSamples.map(([d, v], i, a) => [d, i === a.length - 1 ? v : 1e14]);",
  );
  sim.run(
    `${D}.config.setIncomeProvider((g) => Math.max(0, grossRates(g).money));`,
  );
  const high = sim.read(`${D}.config.costScale(state)`);
  assert.ok(Math.abs(high - (today * 3) / 60) < 1e-6, `${high}`);
});

test("eski kayıt: gelir örneği yoksa ölçek o günün brüt gelirinden; bozuk örnekler temizlenir", () => {
  const sim = game("almanya", 2);
  sim.run("state.industry = 60;");
  day(sim, 10);
  sim.run("delete state.incomeSamples;");
  sim.run(
    "applyLoadedGame({ version: 3, state: JSON.parse(JSON.stringify(state)) });",
  );
  assert.equal(sim.read("state.incomeSamples === undefined"), true);
  const live = sim.read("Math.max(0, grossRates(state).money)");
  assert.ok(
    Math.abs(
      sim.read(`${D}.config.costScale(state)`) - Math.max(1, live / 60),
    ) < 1e-9,
  );
  day(sim);
  assert.equal(sim.read("state.incomeSamples.length"), 1);

  const cleaned = json(
    sim,
    `${D}.config.normalizeIncomeSamples([[3, 10], [3, 12], ["x", 1], [-1, 5], [4, Infinity], [5, -9], [6, 1e20], "z", [7]], 1e15)`,
  );
  assert.deepEqual(cleaned, [
    [3, 12],
    [5, 0],
    [6, 1e15],
  ]);
  const many = Array.from({ length: 50 }, (_, i) => [i, i]);
  assert.equal(
    json(sim, `${D}.config.normalizeIncomeSamples(${JSON.stringify(many)})`)
      .length,
    30,
  );
  // Kayıt doğrulaması alanı korur ve kırpar.
  sim.run(
    "state.incomeSamples = [[state.day, 5], [state.day - 1, 'x'], 7]; globalThis.YeniUfuklarData.sanitizeState(state);",
  );
  assert.deepEqual(json(sim, "state.incomeSamples"), [
    [sim.read("state.day"), 5],
  ]);
});

test("yasa parası: kart, Merkez Bankası defteri ve gerçek etki aynı sayı", () => {
  const sim = game("almanya", 2);
  sim.run(`state.industry = 90; state.laws = ${JSON.stringify(REFAH)};`);
  day(sim, 5);
  const card = sim.read(
    `${D}.laws.LAWS.reduce((s, l) => s + ${D}.config.price(state, (l.options.find((o) => o.id === state.laws[l.id]).effects.money || 0)), 0)`,
  );
  const real = sim.read(`${D}.laws.dailyEffects(state).money`);
  assert.equal(real, card);
  const ledger = json(sim, "state.centralBank.today");
  const booked = (ledger.income.yasalar ?? 0) - (ledger.expense.yasalar ?? 0);
  assert.ok(Math.abs(Math.abs(booked) - Math.abs(real)) < 1, `${booked}`);
  // İki yasayı paraya çevirmek geliri kartta yazan farktan fazla artırmaz.
  const g0 = sim.read("ratesFor(state).money");
  const diff = sim.read(
    `(() => { let d = 0; for (const [l, o] of [["asgariUcret", "dusuk"], ["calisma", "uzun"]]) { const law = ${D}.laws.LAWS.find((x) => x.id === l); d += ${D}.config.price(state, law.options.find((x) => x.id === o).effects.money || 0) - ${D}.config.price(state, law.options.find((x) => x.id === state.laws[l]).effects.money || 0); } return d; })()`,
  );
  sim.run('state.laws.asgariUcret = "dusuk"; state.laws.calisma = "uzun";');
  assert.equal(sim.read("ratesFor(state).money") - g0, diff);
});

test("olay parası yalnız gelir ölçeğiyle büyür; gün şiddeti yalnız istikrara", () => {
  const sim = game("almanya", 2);
  const out = json(
    sim,
    "scaleEventEffect({ money: -100, stability: -3, science: 10, food: 5 }, 3, 20, 1.15)",
  );
  assert.equal(out.money, -2000);
  assert.equal(out.stability, Math.round(-3 * 3 * 1.15));
  assert.equal(out.science, Math.round(10 * 1.15));
  assert.equal(out.food, Math.round(5 * 1.15));
  // Ödül gün şiddetiyle büyür ama en çok +6.
  assert.equal(
    json(sim, "scaleEventEffect({ stability: 2 }, 1.5, 1, 1)").stability,
    3,
  );
  assert.equal(
    json(sim, "scaleEventEffect({ stability: 4 }, 5, 1, 1)").stability,
    6,
  );
  // Gerçek olay yolu: aynı gelir ölçeğinde 30. ve 1.800. gün aynı bedel.
  const money = (d) =>
    json(
      sim,
      `(() => { state.day = ${d}; const ev = randomEvents.find((e) => e.choices.some((c) => c.effect && c.effect.money)); showEvent(ev); const c = currentEvent.choices.find((x) => x.effect && x.effect.money); const base = ev.choices[currentEvent.choices.indexOf(c)].effect.money; const r = { money: c.effect.money, base, scale: ${D}.config.costScale(state) }; currentEvent = null; state.pendingEvent = null; elements.eventDialog.close && elements.eventDialog.close(); return r; })()`,
    );
  const early = money(30);
  const late = money(1800);
  assert.equal(early.money, Math.round(early.base * early.scale));
  assert.ok(
    Math.abs(late.money / late.scale - early.money / early.scale) < 1,
    JSON.stringify({ early, late }),
  );
});

test("düşük istikrarın enflasyon primi günde +0,3, en çok +15; istikrar dönünce söner", () => {
  for (const country of ["almanya", "turkiye"]) {
    const sim = game(country, 2);
    const e0 = sim.read(`${D}.currency.inflationOf(state)`);
    for (let i = 0; i < 30; i++)
      sim.run(
        `state.stability = 35; ${D}.worldEcon.tickDaily(state); ${D}.worldEcon.syncPlayer(state);`,
      );
    const e1 = sim.read(`${D}.currency.inflationOf(state)`);
    const premium = sim.read(`${D}.worldEcon.unrestInflation(state)`);
    assert.ok(e1 - e0 <= 15, `${country}: ${e0} → ${e1}`);
    assert.ok(premium > 3 && premium <= 15, `prim ${premium}`);
    for (let i = 0; i < 120; i++)
      sim.run(
        `state.stability = 70; ${D}.worldEcon.tickDaily(state); ${D}.worldEcon.syncPlayer(state);`,
      );
    assert.ok(sim.read(`${D}.worldEcon.unrestInflation(state)`) < 0.1);
  }
  // Tavan: prim hiçbir zaman 15'i geçmez, bozuk kayıt değeri kırpılır.
  const sim = game("almanya", 2);
  sim.run(
    `state.worldEcon.countries.DEU.unrestInflation = 14.9; state.stability = 10; ${D}.worldEcon.syncPlayer(state);`,
  );
  assert.ok(sim.read(`${D}.worldEcon.unrestInflation(state)`) <= 15);
  sim.run("state.worldEcon.countries.DEU.unrestInflation = 1e9;");
  assert.equal(sim.read(`${D}.worldEcon.unrestInflation(state)`), 15);
  sim.run("state.worldEcon.countries.DEU.unrestInflation = 'x';");
  assert.equal(sim.read(`${D}.worldEcon.unrestInflation(state)`), 0);
});
