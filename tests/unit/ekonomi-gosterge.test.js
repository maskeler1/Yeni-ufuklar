"use strict";

// 0.59.0 — ekonomi göstergeleri gerçek değeri gösterir: vergi ekranı
// geliri, vergi istikrar etkisi, ABD doları kuru ve araştırma sayacı.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("vergi ekranının günlük geliri oyunun gerçek geliriyle aynı", () => {
  const { sim } = createSimulation({ countryId: "almanya", days: 200 });
  const shown = sim.read(`${D}.taxes.incomeEstimate(state).daily`);
  const real = sim.read("Math.max(0, ratesFor(state).money)");
  assert.equal(shown, real);
  // +1 puanlık taslak: ekrandaki fark, oranlar uygulanınca gelen farkla aynı.
  const draft = `Object.fromEntries(Object.entries(state.taxRates).map(([k, v]) => [k, v + 1]))`;
  const p = json(sim, `${D}.taxes.preview(state, ${draft})`);
  sim.run(`state.taxRates = ${draft};`);
  const after = sim.read("Math.max(0, ratesFor(state).money)");
  assert.equal(p.after.daily, after);
  assert.equal(p.dailyDelta, after - real);
  assert.ok(p.dailyDelta > 0);
});

test("küçük vergi artışı istikrarı her gün biraz aşındırır, ekrandaki ay ile tutar", () => {
  const { sim } = createSimulation({ days: 5 });
  const draft = `Object.fromEntries(Object.entries(state.taxRates).map(([k, v]) => [k, v + 1]))`;
  const ce = json(sim, `${D}.taxes.causeEffect(state, ${draft})`);
  sim.run(`state.taxRates = ${draft};`);
  const daily = sim.read(`${D}.taxes.advanceImpact(state).stability`);
  assert.ok(daily < 0, `günlük ${daily}`);
  assert.ok(
    Math.abs(daily * 30 - ce.impactStability) < 0.06,
    `günlük×30 ${daily * 30}, ekran ${ce.impactStability}`,
  );
});

test("ABD'de doların dolar kuru hep 1", () => {
  const { sim } = createSimulation({ countryId: "abd", days: 400 });
  assert.equal(sim.read(`${D}.currency.usdRate(state)`), 1);
  assert.equal(sim.read("state.currency.fxDrift"), 1);
  // Eski kayıttaki kaymış değer de düzelir.
  sim.run(
    `state.currency.fxDrift = 1.081; ${D}.currency.normalizeState(state);`,
  );
  assert.equal(sim.read("state.currency.fxDrift"), 1);
  assert.equal(sim.read(`${D}.currency.usdRate(state)`), 1);
  // Başka ülkede kayma sürer.
  const tr = createSimulation({ countryId: "turkiye", days: 400 }).sim;
  assert.notEqual(tr.read("state.currency.fxDrift"), 1);
});

test("araştırma sayacı kapanan dalı ve gelmemiş çağı saymaz", () => {
  const { sim } = createSimulation({ days: 2 });
  const all = sim.read(`${D}.researchTopics.length`);
  const pair = json(sim, `${D}.researchBranches[0]`);
  const base = json(
    sim,
    `${D}.research.progressCount(state, (t) => researchEraOpen(state, t))`,
  );
  assert.ok(base.total < all, `çağ konuları dışarıda: ${base.total}/${all}`);
  sim.run(`state.researched = [${JSON.stringify(pair[0])}];`);
  const after = json(
    sim,
    `${D}.research.progressCount(state, (t) => researchEraOpen(state, t))`,
  );
  assert.equal(after.done, 1);
  assert.ok(after.total < base.total, "karşı dal düşer");
  // Bütün alınabilecekler bitince sayaç dolu görünür.
  sim.run(
    `state.researched = ${D}.researchTopics.filter((t) => !t.era && !${D}.research.branchLocked(t.id, state.researched)).map((t) => t.id);`,
  );
  const full = json(
    sim,
    `${D}.research.progressCount(state, (t) => researchEraOpen(state, t))`,
  );
  assert.equal(full.done, full.total);
});
