"use strict";

// 0.70.0 — ajan incelemesi 14. aşama, üçüncü parça: B9 ilişki kartında
// neden satırı, B15 yasa etkisinin gelire oranı.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const rel = (id) =>
  `state.diplomacy.find((d) => d.countryId === ${JSON.stringify(id)})`;

test("B9: ilişki değişimi kaynağına yazılır ve kartta görünür", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run("render = () => {};");
  sim.run("advanceDay();");
  // Oyuncunun kararı: iki gün arasında ilişki +12.
  sim.run(`${rel("almanya")}.relation += 12;`);
  sim.run("advanceDay();");
  const why = sim.read(`relationWhy("almanya")`);
  assert.match(why, /Kararların \+12/);
  // Toplam günlük ilişki değişimi defterle tutar.
  const before = sim.read(`${rel("japonya")}.relation`);
  const start = sim.read(
    `(state.relationLedger ?? []).reduce((a, e) => a + Object.values(e.by.japonya ?? {}).reduce((x, y) => x + y, 0), 0)`,
  );
  for (let i = 0; i < 20; i += 1) sim.run("advanceDay();");
  const end = sim.read(
    `(state.relationLedger ?? []).reduce((a, e) => a + Object.values(e.by.japonya ?? {}).reduce((x, y) => x + y, 0), 0)`,
  );
  const after = sim.read(`${rel("japonya")}.relation`);
  assert.ok(Math.abs(end - start - (after - before)) < 0.1);
});

test("B9: büyükelçi ve gerginlik bayrağı kalan günü yazar", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run(
    `Object.assign(${rel("almanya")}, { embassy: true, embassyDay: state.day - 30, tenseUntil: state.day + 12 });`,
  );
  assert.match(sim.read(`embassyFlag(${rel("almanya")})`), /60 gün/);
  // 0.0.0-a17 — madde 48: seviye rozetiyle karışmasın diye "Gerginlik".
  assert.equal(sim.read(`tenseFlag(${rel("almanya")})`), "Gerginlik 12 gün");
  sim.run(`${rel("almanya")}.tenseUntil = state.day - 1;`);
  assert.equal(sim.read(`tenseFlag(${rel("almanya")})`), null);
});

test("B15: yasanın para etkisi günlük gelire oranla da yazılır", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const text = sim.read(`lawEffectText({ effects: { money: 5 } })`);
  assert.match(text, /gelire oranı %\d+(,\d)?/);
});
