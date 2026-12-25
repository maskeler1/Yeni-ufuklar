"use strict";

// 0.39.0 — seçimler, meclis ve muhalefet (B3, B11, B17).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

// 0.46.0 — seçimler kaldırıldı (Mehmet, 25 Aralık: "Seçimleri kaldır").
// Seçim, kampanya, muhalefet ve miting testleri silindi; meclis testleri
// duruyor. Bkz. oyuncu-v046.test.js.

test("0.39.0 · meclis desteği düşükse yasa geçmez", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    "state.money = 1e9; state.stability = 30; for (const k of Object.keys(state.factions)) state.factions[k] = 30;",
  );
  assert.ok(sim.read(`${D}.politics.parliamentSupport(state)`) < 50);
  const law = json(sim, `${D}.laws.LAWS[0]`);
  const other = law.options.find(
    (o) => o.id !== sim.read(`state.laws["${law.id}"]`),
  );
  const res = json(
    sim,
    `${D}.laws.canChange(state, "${law.id}", "${other.id}")`,
  );
  assert.equal(res.error, "parliament");
  sim.run(
    "state.stability = 80; for (const k of Object.keys(state.factions)) state.factions[k] = 65;",
  );
  assert.equal(
    json(sim, `${D}.laws.canChange(state, "${law.id}", "${other.id}")`).ok,
    true,
  );
});

test("0.39.0 · Devlet sekmesinde meclis kartı ve yasalarda meclis desteği", () => {
  const { sim } = createSimulation({ days: 5 });
  sim.run("renderPolitics(); renderLaws();");
  const card = sim.read('document.getElementById("politics-body").innerHTML');
  assert.doesNotMatch(card, /Seçim/);
  assert.match(card, /Meclis desteği/);
  assert.match(sim.read(`${D}.i18n.t("laws.support")`), /Meclis desteği/);
});

test("0.39.0 · hizip yasa ister; karşılanmazsa meclisi tıkar", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    "state.day = 100; state.factionDemand = null; state.factionDemandNext = 100; for (const k of Object.keys(state.factions)) state.factions[k] = 60; state.factions.sanayiciler = 20;",
  );
  // rng: 0 → en küskün hizip, son talep türü (yasa) için 0.99.
  const seq = [0, 0.99, 0];
  let i = 0;
  sim.ctx.__rng = () => seq[Math.min(i++, seq.length - 1)];
  const ev = json(sim, `${D}.factions.tickDemand(state, globalThis.__rng)`);
  assert.equal(ev.type, "new");
  assert.equal(ev.demand.kind, "law");
  assert.ok(ev.demand.option, "yasa seçeneği var");
  const before = sim.read(`${D}.politics.parliamentSupport(state)`);
  sim.run("state.day = state.factionDemand.until;");
  const fail = json(sim, `${D}.factions.tickDemand(state, () => 0.5)`);
  assert.equal(fail.type, "failed");
  const after = sim.read(`${D}.politics.parliamentSupport(state)`);
  assert.ok(before - after >= 9, `${before} → ${after}`);
  const view = json(sim, `${D}.politics.view(state)`);
  assert.ok(view.parts.some((p) => p.key === "obstruct"));
});
