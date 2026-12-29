"use strict";

// 0.61.0 — ekonomideki sabit sayılar gelirle büyür: yasaların günlük
// parası, vergi göstergelerinin para etkisi, krizin hazine kaybı ve sürekli
// araştırmanın para bedeli.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

// Geç oyun: geliri yükselt, ölçeği büyüt.
function lateGame() {
  const { sim } = createSimulation({ countryId: "almanya", days: 30 });
  sim.run("state.industry = 120; state.day = 600;");
  const scale = sim.read(`${D}.config.costScale(state)`);
  assert.ok(scale > 5, `ölçek ${scale}`);
  return { sim, scale };
}

test("yasaların günlük parası gelirle büyür ve gelir hesabı döngüye girmez", () => {
  const { sim, scale } = lateGame();
  const law = json(
    sim,
    `${D}.laws.LAWS.map((l) => ({ id: l.id, o: l.options.find((o) => (o.effects.money ?? 0) < 0) })).find((x) => x.o)`,
  );
  sim.run(
    `state.laws = { ...(state.laws || {}), [${JSON.stringify(law.id)}]: ${JSON.stringify(law.o.id)} };`,
  );
  const fx = json(sim, `${D}.laws.dailyEffects(state)`);
  assert.ok(
    Math.abs(fx.money - Math.round(law.o.effects.money * scale)) <= 1,
    `yasa parası ${fx.money}, beklenen ${law.o.effects.money * scale}`,
  );
  // ratesFor yasa parasını içerir; ölçek hesabı kendini çağırınca takılmaz.
  assert.ok(Number.isFinite(sim.read("ratesFor(state).money")));
});

test("vergi göstergelerinin para etkisi ve krizin hazine kaybı gelirle büyür", () => {
  const { sim, scale } = lateGame();
  sim.run(
    `state.taxRates = Object.fromEntries(Object.keys(${D}.taxes.defaultRates()).map((k) => [k, 40]));`,
  );
  const money = sim.read(`${D}.taxes.advanceImpact(state).money`);
  assert.ok(Math.abs(money) >= 5, `vergi para etkisi ${money}`);
  sim.run("state.money = 1e9;");
  const out = json(
    sim,
    `${D}.crises.applyEffects(state, ${D}.crises.CRISIS_TYPES.find((c) => c.id === "deprem").effects)`,
  );
  assert.equal(out.moneyDelta, Math.round(-150 * scale));
});

test("sürekli araştırmanın para bedeli gelirle büyür, seviyeyle yavaş artar", () => {
  const { sim, scale } = lateGame();
  const item = `${D}.researchRepeatables[0]`;
  const c0 = json(sim, `${D}.research.repeatCost(${item}, 0, state)`);
  const c10 = json(sim, `${D}.research.repeatCost(${item}, 10, state)`);
  const base = sim.read(`${item}.money`);
  assert.ok(c0.money > base, `bedel ${c0.money}, ölçek ${scale}`);
  assert.ok(c10.money / c0.money < 1.6, `10 seviyede ×${c10.money / c0.money}`);
  // Oyun dışı kullanım (state yok) eski hesabı korur.
  const raw = json(sim, `${D}.research.repeatCost(${item}, 1)`);
  assert.equal(raw.money, Math.round(base * 1.12));
});
