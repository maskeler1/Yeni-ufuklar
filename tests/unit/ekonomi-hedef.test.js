"use strict";

// 0.72.0 — B17: isteğe bağlı ekonomi hedefleri. Hedef seçildiği günün
// değerine göre konur; sıralama ya da oyun sonu yok.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";

test("fiyat istikrarı: hedef seçildiği günün %60'ı, en az %2; 365 gün üst üste", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run(`${D}.goals.choose(state, "fiyat");`);
  const infl = sim.read(`${D}.currency.inflationOf(state)`);
  assert.equal(sim.read("state.goal.target"), Math.round(infl * 0.6 * 10) / 10);
  sim.run(`${D}.currency.inflationOf = () => 1;`);
  for (let i = 0; i < 364; i += 1) sim.run(`${D}.goals.tickDaily(state);`);
  assert.equal(sim.read("state.goal.done"), false);
  assert.equal(sim.read(`${D}.goals.tickDaily(state)?.type`), "won");
  // Hedefin üstüne çıkınca seri sıfırlanır.
  const de = createSimulation({ countryId: "almanya", days: 1 }).sim;
  de.run(`${D}.goals.choose(state, "fiyat");`);
  assert.equal(de.read("state.goal.target"), 2);
  de.run(
    `state.goal.streak = 10; ${D}.currency.inflationOf = () => 5; ${D}.goals.tickDaily(state);`,
  );
  assert.equal(de.read("state.goal.streak"), 0);
});

test("büyüyen ekonomi: günlük gelir seçildiği günün 2 katına çıkınca tamam", () => {
  const { sim } = createSimulation({ countryId: "almanya", days: 1 });
  sim.run(`${D}.goals.choose(state, "buyume");`);
  const income = sim.read("ratesFor(state).money");
  assert.equal(sim.read("state.goal.target"), Math.round(income * 2));
  assert.equal(sim.read(`${D}.goals.tickDaily(state)`), null);
  sim.run(
    "state.multipliers = { ...(state.multipliers ?? {}), money: (state.multipliers?.money ?? 1) * 2.2 };",
  );
  assert.equal(sim.read(`${D}.goals.tickDaily(state)?.type`), "won");
  assert.match(
    sim.read("goalProgressText(globalThis.YeniUfuklarData.goals.view(state))"),
    /İlerleme: .+\/.+/,
  );
});

test("hedef kayıtta korunur, bozuk hedef temizlenir", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run(
    `${D}.goals.choose(state, "buyume"); ${D}.goals.normalizeState(state);`,
  );
  assert.ok(sim.read("state.goal.target") > 0);
  sim.run(`state.goal.target = "x"; ${D}.goals.normalizeState(state);`);
  assert.equal(sim.read("state.goal.target"), undefined);
});
