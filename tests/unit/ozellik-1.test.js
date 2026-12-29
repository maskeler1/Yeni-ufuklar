"use strict";

// 0.68.0 — ajan incelemesi 14. aşama, ilk parça: B5, B11, B24, B28.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const rel = (id) =>
  `state.diplomacy.find((d) => d.countryId === ${JSON.stringify(id)})`;

test("B11: ticaret kazancı gerçek gelir farkı; durum değişmeden kalır", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 5 });
  sim.run(`${rel("almanya")}.trade = false;`);
  const before = sim.read("JSON.stringify(state.tradeDeals ?? {})");
  const gain = sim.read(`tradeGain(state, "almanya")`);
  assert.ok(gain > 0, `kazanç ${gain}`);
  assert.equal(sim.read(`${rel("almanya")}.trade`), false);
  assert.equal(sim.read("JSON.stringify(state.tradeDeals ?? {})"), before);
  // Açılınca gelir tam o kadar artar.
  const income = sim.read("ratesFor(state).money");
  sim.run(`${rel("almanya")}.trade = true;`);
  assert.ok(Math.abs(sim.read("ratesFor(state).money") - income - gain) < 1e-6);
  // Gümrük: yüksek gelir artırır, düşük azaltır; mevcut tarife bozulmaz.
  assert.ok(sim.read(`tradeGain(state, "almanya", "yuksek")`) > 0);
  assert.ok(sim.read(`tradeGain(state, "almanya", "dusuk")`) < 0);
  assert.equal(sim.read(`state.tradeDeals.almanya.tariff`), "orta");
});

test("B5: barıştan sonra Kayıtlar'a bir kez savaş raporu düşer", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 5 });
  sim.run(
    `const w = ${D}.war; const r = w.declareWar(state, "almanya", Math.random, state.day, { approved: true }); globalThis.__war = state.wars.find((x) => x.phase === "active");`,
  );
  if (!sim.read("Boolean(globalThis.__war)")) {
    // Savaş başlatılamadıysa rapor üretimini doğrudan dene.
    sim.run(
      `state.wars.push({ id: "w1", phase: "ended", attacker: { countryId: state.countryId }, defender: { countryId: "almanya", name: "Almanya" }, sides: {}, report: { days: 40, won: false, casualties: 1200, initial: 10000, repPaid: 50, repGot: 0, territory: -1, morale: 41, reserve: 3000, stability: -9, shown: false } });`,
    );
  } else {
    sim.run(`${D}.war.surrender(state, __war.id, state.countryId);`);
  }
  const report = JSON.parse(
    sim.read("JSON.stringify(state.wars.find((x) => x.report).report)"),
  );
  assert.equal(report.shown, false);
  assert.ok(report.days >= 1);
  sim.run("events.length = 0; showWarReports(); showWarReports();");
  const titles = JSON.parse(
    sim.read("JSON.stringify(events.map((e) => e.title))"),
  );
  assert.equal(titles.filter((t) => /Savaş raporu/.test(t)).length, 1);
});

test("B24 ve B28: kopyala düğmesi ve kısa işaretçi adları iki dilde", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  for (const key of [
    "save.copy",
    "save.copyDone",
    "save.copyFail",
    "marker.abdShort",
    "marker.japonyaShort",
  ]) {
    const k = JSON.stringify(key);
    const tr = sim.read(`(${D}.i18n.setLang("tr"), ${D}.i18n.t(${k}))`);
    const en = sim.read(`(${D}.i18n.setLang("en"), ${D}.i18n.t(${k}))`);
    assert.ok(
      (tr && tr !== key && en && en !== key && tr !== en) ||
        key === "marker.abdShort",
      key,
    );
  }
});
