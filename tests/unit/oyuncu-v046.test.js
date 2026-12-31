"use strict";

// 0.46.0 — seçimler kaldırıldı (Mehmet, 25 Aralık: "Seçimleri kaldır"),
// istikrar dengesi, vergi yükü, senaryo baskısı, kişisel hedefler.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const root = path.join(__dirname, "../..");

test("0.46.0 · seçim yok: eski seçim kaydı ve muhalefet atılır, meclis kalır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.politics = { nextElection: 5, opposition: { since: 1, election: 300, rallies: 2 }, campaign: { promise: "huzur" }, history: [{ day: 1, share: 40, won: false }] };
     ${D}.politics.normalizeState(state);`,
  );
  assert.deepEqual(json(sim, "state.politics"), {});
  assert.equal(sim.read(`${D}.politics.inOpposition(state)`), false);
  assert.equal(sim.read(`${D}.politics.incomeFactor(state)`), 1);
  assert.equal(sim.read(`${D}.politics.tickDaily(state)`), null);
  assert.equal(sim.read(`typeof ${D}.politics.voteShare`), "undefined");
  assert.equal(sim.read(`typeof ${D}.politics.rally`), "undefined");
  // Gün geçer, seçim gelmez.
  sim.run("for (let i = 0; i < 30; i++) advanceDay();");
  assert.deepEqual(json(sim, "state.politics"), {});
  // Meclis kapısı duruyor.
  sim.run(
    "state.stability = 20; for (const k of Object.keys(state.factions)) state.factions[k] = 25;",
  );
  assert.equal(json(sim, `${D}.politics.gate(state)`).error, "parliament");
  const actions = fs.readFileSync(
    path.join(root, "src/app/actions.js"),
    "utf8",
  );
  assert.doesNotMatch(
    actions,
    /function offerCampaign|function handlePolitics/,
  );
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.doesNotMatch(html, /Seçim ve meclis|MECLİS · SEÇİM/);
});

test("0.46.0 · olayın istikrar ödülü sınırlı (0.47.0: en çok +6)", () => {
  const { sim } = createSimulation({ days: 1 });
  // 0.80.0 — madde 22: gün şiddeti yalnız istikrara (ödül en çok +6),
  // para yalnız gelir ölçeğiyle büyür.
  const out = json(
    sim,
    "scaleEventEffect({ stability: 10, money: -100 }, 4.5, 1)",
  );
  assert.equal(out.stability, 6);
  assert.equal(out.money, -100);
  assert.equal(
    json(sim, "scaleEventEffect({ stability: 3 }, 2, 1)").stability,
    6,
  );
  // Kayıp sınırı aynı.
  assert.equal(
    json(sim, "scaleEventEffect({ stability: -10 }, 3, 1)").stability,
    -12,
  );
});

test("0.46.0 · yatırımın istikrar katkısı haftada bir", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    "state.money = 1e12; state.stability = 50; state.investCalmDay = -99;",
  );
  sim.run('invest("industry"); invest("industry"); invest("farm");');
  assert.equal(sim.read("state.stability"), 51);
  sim.run('state.day += 7; invest("industry");');
  assert.equal(sim.read("state.stability"), 52);
});

test("0.46.0 · afet sonrası toparlanma kaybı geçmez", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `${D}.disaster.normalizeState(state);
     state.disaster.active = { type: ${D}.disaster.TYPES[0].id, day: 1, city: "X", deaths: 0, damage: 0, reconstructionDays: 40, left: 40, recover: 5 };
     state.stability = 50;
     for (let i = 0; i < 40; i++) ${D}.disaster.tickDaily(state);`,
  );
  assert.equal(sim.read("state.stability"), 55);
});

test("0.46.0 · vergileri en üste çekmek istikrarı her gün aşındırır", () => {
  const { sim } = createSimulation({ days: 1 });
  const top = `Object.fromEntries(Object.keys(${D}.taxes.defaultRates()).map((k) => [k, 40]))`;
  const mult = sim.read(`${D}.taxes.revenueMultiplier(${top})`);
  assert.ok(mult < 2, `gelir çarpanı ${mult}`);
  assert.ok(sim.read(`${D}.taxes.burden(${top})`) > 20);
  sim.run(`state.taxRates = ${top};`);
  assert.ok(json(sim, `${D}.taxes.advanceImpact(state)`).stability <= -0.9);
  sim.run(`state.taxRates = ${D}.taxes.defaultRates();`);
  assert.equal(sim.read(`${D}.taxes.burden(state.taxRates)`), 0);
});

test("0.46.0 · kişisel hedefler: barış 3 yıl korunur, huzur 545 gün 80+", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `${D}.goals.choose(state, "baris"); state.diplomacy.slice(0, 4).forEach((d) => { d.alliance = true; });`,
  );
  for (let i = 0; i < 10; i++) sim.run(`${D}.goals.tickDaily(state);`);
  assert.equal(sim.read("state.goal.streak"), 10);
  assert.equal(sim.read("state.goal.done"), false);
  sim.run("state.diplomacy[0].alliance = false;");
  sim.run(`${D}.goals.tickDaily(state);`);
  assert.equal(sim.read("state.goal.streak"), 0);
  sim.run(
    `state.diplomacy[0].alliance = true; state.goal.streak = 1094; ${D}.goals.tickDaily(state);`,
  );
  // 0.0.0-a16 — Ö18: beklemek yetmez, bir yardım ya da arabuluculuk gerekir.
  assert.equal(sim.read("state.goal.done"), false);
  sim.run(`${D}.goals.noteDeed(state); ${D}.goals.tickDaily(state);`);
  assert.equal(sim.read("state.goal.done"), true);
  sim.run(
    `${D}.goals.drop(state); ${D}.goals.choose(state, "huzur"); state.stability = 82; state.goal.streak = 544; ${D}.goals.tickDaily(state);`,
  );
  assert.equal(sim.read("state.goal.done"), true);
});

test("0.46.0 · senaryo baskısı güçlendi", () => {
  const { sim } = createSimulation({ days: 1 });
  const L = json(sim, `${D}.scenarios.LASTING`);
  assert.equal(L.kriz.stability, -0.15);
  assert.equal(L.zengin.stability, -0.2);
});
