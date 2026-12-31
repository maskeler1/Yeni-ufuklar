"use strict";

// 0.75.0 — aşama 3: rezerv parkı ve hazineye göre fiyatlanan bedeller
// (madde 77, 26, 90; Ö23, Ö46, Ö55; V14). Arayüz yolu ozellikler.js'te.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation, root } = require("../helpers/simulate.js");

const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const D = "globalThis.YeniUfuklarData";
const CB = `${D}.centralBank`;

// Gelir sabit: price(x) = x × 100 (günlük gelir 6.000).
function game(options = {}) {
  const { sim } = createSimulation({
    countryId: "turkiye",
    days: 1,
    ...options,
  });
  sim.run(`${D}.config.setIncomeProvider(() => 6000);`);
  return sim;
}
// Hazinenin tamamını dolara çevirir.
const park = (sim, asset = "usd") =>
  json(
    sim,
    `${CB}.tradeReserve(state, "${asset}", ${CB}.reserveTradeUnits(state, "${asset}", 1, "all"))`,
  );
const near = (a, b, tol) =>
  assert.ok(Math.abs(a / b - 1) <= tol, `${a} ≉ ${b} (±${tol * 100}%)`);

test("varlık = hazine + rezervlerin satış değeri (alış-satış farkı düşülür)", () => {
  const sim = game();
  sim.run("state.money = 100000;");
  assert.equal(json(sim, `${CB}.wealth(state)`), 100000);
  assert.equal(park(sim).ok, true);
  assert.equal(json(sim, "state.money"), 0);
  const sale = json(sim, `${CB}.saleValue(state)`);
  const mid = json(sim, `${CB}.reserveValue(state)`);
  assert.ok(sale < mid, "satış değeri orta fiyattan düşük");
  near(sale, 100000, 0.02);
  assert.equal(json(sim, `${CB}.wealth(state)`), sale);
  assert.equal(json(sim, `${CB}.wealth({ money: -50 })`), 0);
});

test("rezerv parkı mega proje, zirve, bakan önerisi ve kriz kaybını en çok %2 değiştirir", () => {
  const sim = game();
  sim.run("state.day = 400; state.money = 6000 * 500;");
  const measure = () =>
    json(
      sim,
      `(() => {
        const spec = ${D}.ministers.PROPOSAL_KINDS.find((k) => k.kind === "policy");
        const keep = JSON.stringify({ m: state.money, r: state.centralBank.reserves });
        const w0 = ${CB}.wealth(state);
        ${D}.crises.applyEffects(state, { moneyPct: 0.1 });
        const crisis = w0 - ${CB}.wealth(state);
        const k = JSON.parse(keep); state.money = k.m; state.centralBank.reserves = k.r;
        return {
          mega: ${D}.ambitions.costFor(state, ${D}.ambitions.megaById("space")),
          summit: ${D}.summits.costOf(state, { share: 0.05 }),
          proposal: ${D}.ministers.proposalCost(state, spec, 0.02),
          crisis,
          hoard: ${CB}.hoardInflation(state),
        };
      })()`,
    );
  const before = measure();
  park(sim);
  const after = measure();
  for (const key of ["mega", "summit", "proposal", "crisis"])
    near(after[key], before[key], 0.02);
  assert.ok(after.hoard > 0, "sıcak para rezervi de sayar");
  near(after.hoard, before.hoard, 0.1);
});

test("kriz kaybı hazine yetmezse rezervden satılır; defter tutarlı kalır", () => {
  const sim = game();
  sim.run("state.money = 100000;");
  park(sim);
  sim.run("state.money = 1000;");
  const w0 = json(sim, `${CB}.wealth(state)`);
  const out = json(sim, `${D}.crises.applyEffects(state, { moneyPct: 0.1 })`);
  assert.ok(out.fromReserve > 0);
  assert.equal(json(sim, "state.money"), 0);
  near(w0 - json(sim, `${CB}.wealth(state)`), w0 * 0.1, 0.001);
});

test("teslimiyet tazminatı hazine yetmezse rezervden ödenir", () => {
  const sim = game();
  sim.run("state.money = 1000000;");
  const ok = json(
    sim,
    `${D}.war.declareWar(state, "japonya", () => 0.5, state.day, { approved: true }).ok`,
  );
  assert.equal(ok, true);
  sim.run(
    "const w = state.wars[0]; w.sides[w.attacker.iso].spent = 300000; state.money = 600000;",
  );
  park(sim);
  sim.run("state.money = 1000;");
  const w0 = json(sim, `${CB}.wealth(state)`);
  const res = json(
    sim,
    `${D}.war.surrender(state, state.wars[0].id, state.countryId)`,
  );
  assert.equal(res.ok, true);
  // 0.86.0 (aşama 15) — teslimiyet tazminatı kazananın savaş harcamasından
  // hesaplanır; tutar hazinedeki 1.000'i aşıyor, kalanı rezervden satıldı.
  assert.ok(res.reparations > 1000, `tazminat ${res.reparations}`);
  near(w0 - json(sim, `${CB}.wealth(state)`), res.reparations, 0.001);
});

test("mega proje tabanı price() ile büyür, hazineden bağımsızdır", () => {
  const sim = game();
  const A = `${D}.ambitions`;
  sim.run("state.money = 0;");
  const rail = json(sim, `${A}.costFor(state, ${A}.megaById("rail"))`);
  assert.equal(
    rail,
    json(sim, `${D}.config.price(state, 4000 * ${A}.MEGA_BASE_SCALE)`),
  );
  sim.run("state.money = 1;");
  assert.equal(json(sim, `${A}.costFor(state, ${A}.megaById("rail"))`), rail);
  // Gelir düşükken yazılı bedelin altına inmez.
  sim.run(`${D}.config.setIncomeProvider(() => 60);`);
  assert.equal(json(sim, `${A}.costFor(state, ${A}.megaById("rail"))`), 4000);
});

test("mega projenin gelir çarpanı (income) apply ile aynı", () => {
  const sim = game();
  const rows = json(
    sim,
    `${D}.ambitions.MEGA.map((m) => { const s = { multipliers: { money: 1, science: 1, food: 1 }, stability: 50, tech: 0, power: 0 }; m.apply(s); return [m.id, m.income ?? 1, s.multipliers.money]; })`,
  );
  for (const [id, income, applied] of rows)
    assert.ok(
      Math.abs(income - applied) < 1e-12,
      `${id}: ${income} ≠ ${applied}`,
    );
  // Kart: kendini ~N günde öder → gelir artışı pozitif.
  const gain = json(sim, `megaReturn(state, ${D}.ambitions.megaById("rail"))`);
  assert.ok(gain > 0);
  assert.equal(
    json(sim, `megaReturn(state, ${D}.ambitions.megaById("space"))`),
    0,
  );
});

test("rezerv tutar seçenekleri: Hepsi, %50, 30 günlük gelir", () => {
  const sim = game();
  sim.run("state.money = 1000000;");
  assert.equal(
    json(sim, `${CB}.reserveTradeUnits(state, "gold", 1, "all")`),
    1000000,
  );
  assert.equal(
    json(sim, `${CB}.reserveTradeUnits(state, "gold", 1, "half")`),
    500000,
  );
  assert.equal(
    json(sim, `${CB}.reserveTradeUnits(state, "gold", 1, "income30")`),
    180000,
  );
  assert.equal(
    json(sim, `${CB}.reserveTradeUnits(state, "gold", 1, "500")`),
    50000,
  );
  // Hepsini al, sonra hepsini sat: iki basış; geriye rezerv kalmaz.
  assert.equal(park(sim, "gold").ok, true);
  assert.equal(json(sim, "state.money"), 0);
  assert.equal(
    json(sim, `${CB}.reserveTradeUnits(state, "gold", 1, "all")`),
    0,
  );
  const sell = json(sim, `${CB}.reserveTradeUnits(state, "gold", -1, "all")`);
  assert.ok(sell < 0);
  assert.equal(
    json(sim, `${CB}.tradeReserve(state, "gold", ${sell}).ok`),
    true,
  );
  assert.ok(json(sim, "state.centralBank.reserves.gold") < 1e-9);
  near(json(sim, "state.money"), 1000000, 0.021);
  assert.equal(
    json(sim, `${CB}.reserveTradeUnits(state, "usd", -1, "half")`),
    0,
  );
});

test("oyuncunun kendi ilanı ve akını altını oynatmaz; rakibin ilanı oynatır", () => {
  const sim = game();
  sim.run("state.money = 1000000;");
  const g0 = json(sim, "state.markets.prices.gold");
  const ok = json(
    sim,
    `${D}.war.declareWar(state, "japonya", () => 0.5, state.day, { approved: true }).ok`,
  );
  assert.equal(ok, true);
  assert.equal(json(sim, "state.markets.prices.gold"), g0);
  assert.equal(
    json(sim, `${D}.war.playerDeclared(state, state.wars[0])`),
    true,
  );
  const rival = json(
    sim,
    `${D}.war.rivalDeclaresWar(state, "almanya", () => 0.5, state.day)`,
  );
  assert.equal(rival.ok, true);
  assert.ok(json(sim, "state.markets.prices.gold") > g0);
  assert.equal(
    json(
      sim,
      `${D}.war.playerDeclared(state, state.wars.find((w) => w.aiDeclared))`,
    ),
    false,
  );
});

test("piyasa son şoku kaydeder; küçük şok üstüne yazmaz; altın oynamazsa yazılmaz", () => {
  const sim = game();
  sim.run("state.day = 412;");
  assert.equal(json(sim, "state.markets.lastShock"), null);
  json(sim, `${D}.markets.shock(state, "war", { countries: ["TUR", "DEU"] })`);
  const s = json(sim, "state.markets.lastShock");
  assert.equal(s.day, 412);
  assert.equal(s.kind, "war");
  assert.ok(s.gold > 0.039 && s.gold < 0.041);
  assert.deepEqual(s.countries, ["TUR", "DEU"]);
  sim.run("state.day = 420;");
  json(sim, `${D}.markets.shock(state, "war", { power: 0.03 })`);
  json(sim, `${D}.markets.shock(state, "war", { metals: false })`);
  assert.equal(json(sim, "state.markets.lastShock.day"), 412);
  const text = json(sim, "marketShockText(state)");
  assert.match(text, /412/);
  assert.match(text, /Savaş: /);
});

test("eski kayıt (lastShock yok) açılır; bozuk lastShock düşer", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 20 });
  const saved = JSON.parse(sim.read("buildSavePayload()"));
  delete saved.state.markets.lastShock;
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.equal(json(sim, "state.markets.lastShock"), null);
  saved.state.markets.lastShock = { day: "x", kind: "nuke", gold: 9 };
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.equal(json(sim, "state.markets.lastShock"), null);
  saved.state.markets.lastShock = {
    day: 12,
    kind: "crisis",
    gold: 0.02,
    countries: ["turkiye", 5],
    names: [{ tr: "A", en: "B" }],
  };
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.deepEqual(json(sim, "state.markets.lastShock"), {
    day: 12,
    kind: "crisis",
    gold: 0.02,
    countries: ["turkiye"],
    names: [{ tr: "A", en: "B" }],
  });
  // v1 kaydı da açılır.
  const fixture = fs.readFileSync(
    path.join(root, "tests/fixtures/save-v1.json"),
    "utf8",
  );
  const out = json(sim, `parseSave(${JSON.stringify(fixture)})`);
  assert.ok(out.saved);
  sim.run(`applyLoadedGame(${JSON.stringify(out.saved)});`);
  assert.equal(json(sim, "state.markets.lastShock"), null);
});
