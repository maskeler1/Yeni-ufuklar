"use strict";

// 0.36.0 — 0.32.2 tam incelemesi, 3. aşama 2. bölüm: görevler, bildirimler,
// inanç, senaryo, bölgeler, hazine ve olay tekrarı.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("0.36.0 · görev zinciri 1. bölümle bitmez, çağlarla yeni bölüm açılır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(`${D}.quests.normalizeState(state);`);
  const later = json(sim, `${D}.quests.LATER[state.countryId]`);
  assert.equal(later.length, 2);
  assert.deepEqual(
    later.map((c) => c.era),
    ["dijital", "uzay"],
  );
  // 1. bölüm bitti ama dijital çağ gelmedi: yeni bölüm açılmaz.
  sim.run(
    `const ch = ${D}.quests.chapterOf(state); state.quest.step = ch.steps.length; state.day = 400;`,
  );
  assert.equal(sim.read(`${D}.quests.advanceChapter(state)`), null);
  sim.run("state.day = 731;");
  const opened = json(sim, `${D}.quests.tick(state)`);
  assert.equal(opened.opened, true);
  assert.equal(sim.read("state.quest.chapter"), 1);
  assert.equal(sim.read("state.quest.step"), 0);
});

test("0.36.0 · son bölümden sonra her yıl 'Yeni ufuk' bölümü gelir", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(`${D}.quests.normalizeState(state);`);
  sim.run(
    "state.quest.chapter = 2; state.day = 1200; const ch = " +
      `${D}.quests.chapterOf(state); state.quest.step = ch.steps.length; state.quest.doneDays = [1100];`,
  );
  assert.equal(sim.read(`${D}.quests.advanceChapter(state)`), null);
  sim.run("state.day = 1466;");
  const next = json(sim, `${D}.quests.advanceChapter(state)`);
  assert.ok(next && next.steps.length >= 3, "yeni ufuk adımları");
  assert.equal(sim.read("state.quest.chapter"), 3);
});

test("0.36.0 · küçük bildirimler varsayılan olarak susar", () => {
  const { sim } = createSimulation({ days: 1 });
  assert.equal(
    sim.read('isMinorToast("Kuzey bölgesinde fabrika üretime başladı")'),
    true,
  );
  assert.equal(sim.read('isMinorToast("Savaş ilan edildi")'), false);
  assert.equal(sim.read("toastFilter()"), "important");
});

test("0.36.0 · inanç uyumu ülkenin gidişatıyla değişir", () => {
  const good = createSimulation({ days: 1 }).sim;
  const bad = createSimulation({ days: 1 }).sim;
  good.run(`${D}.faith.normalizeState(state); state.stability = 95;`);
  bad.run(
    `${D}.faith.normalizeState(state); state.stability = 15; state.food = 10; state.unrest = { active: true };`,
  );
  const rng = "() => 0.5";
  for (let i = 0; i < 60; i += 1) {
    good.run(`${D}.faith.tickDaily(state, ${rng});`);
    bad.run(`${D}.faith.tickDaily(state, ${rng});`);
  }
  const g = good.read("state.faith.harmony");
  const b = bad.read("state.faith.harmony");
  assert.ok(g > 60, `iyi gidişte uyum yükselir: ${g}`);
  assert.ok(b < 40, `kötü gidişte uyum düşer: ${b}`);
});

test("0.36.0 · senaryonun etkisi 3 yılda söner", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run('state.scenario = "kriz"; state.day = 1;');
  const early = sim.read(`${D}.scenarios.incomeFactor(state)`);
  assert.ok(early < 0.9, `krizde gelir düşük: ${early}`);
  assert.ok(sim.read(`${D}.scenarios.stabilityPressure(state)`) < 0);
  sim.run("state.day = 1100;");
  assert.equal(sim.read(`${D}.scenarios.incomeFactor(state)`), 1);
  assert.equal(sim.read(`${D}.scenarios.stabilityPressure(state)`), 0);
  sim.run('state.scenario = "zengin"; state.day = 10;');
  assert.ok(sim.read(`${D}.scenarios.incomeFactor(state)`) > 1);
});

test("0.36.0 · kalabalık bölgede yatırım pahalanır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    'state.regions.forEach((r) => { r.buildings = {}; }); state.regions.find((r) => r.id === "capital").buildings = { industry: 30 }; state.selectedRegion = "capital";',
  );
  const crowd = sim.read(`${D}.regionRules.crowdFactor(state)`);
  assert.ok(crowd >= 1.59 && crowd <= 1.61, `hepsi tek bölgede: ${crowd}`);
  sim.run('state.selectedRegion = "south";');
  assert.equal(sim.read(`${D}.regionRules.crowdFactor(state)`), 1);
  // Dengeli kalkınma 25'er yatırımda +%8.
  sim.run("state.regions.forEach((r) => { r.buildings = { industry: 25 }; });");
  assert.equal(sim.read(`${D}.regionRules.balanceFactor(state)`), 1.08);
});

test("0.36.0 · şişen hazine enflasyon yapar, para basma tutarı ölçeklenir", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(`${D}.config.setIncomeProvider(() => 6000);`);
  sim.run("state.day = 400; state.money = 6000 * 365 * 3;");
  const hot = sim.read(`${D}.centralBank.hoardInflation(state)`);
  assert.equal(hot, 10);
  sim.run("state.money = 6000 * 200;");
  assert.equal(sim.read(`${D}.centralBank.hoardInflation(state)`), 0);
  const res = json(sim, `${D}.centralBank.print(state, 50)`);
  assert.equal(res.ok, true);
  assert.equal(res.units, 5000);
});

test("0.36.0 · olay hafızası kayıtta kalır ve havuzun çoğunu kapsar", () => {
  const { sim } = createSimulation({ days: 1 });
  for (let i = 0; i < 40; i += 1) sim.run("triggerRandomEvent();");
  const recent = json(sim, "state.recentEvents");
  // 0.49.0: havuz = bu ülke ve çağda çıkabilen olaylar.
  const pool = sim.read(
    "randomEvents.filter((e) => (!e.countries || e.countries.includes(state.countryId)) && !e.era).length",
  );
  assert.ok(recent.length >= Math.floor(pool * 0.7) - 1, `${recent.length}`);
  assert.equal(new Set(recent).size, recent.length, "hafızada tekrar yok");
});

test("0.36.0 · yeni gizli başarım: Arabulucu", () => {
  const { sim } = createSimulation({ days: 1 });
  const a = json(
    sim,
    `${D}.achievements.find((x) => x.id === "arabulucu") ?? null`,
  );
  assert.ok(a, "Arabulucu var");
  sim.run(
    'state.rivalWars = { wars: [{ outcome: "peace", mediated: true }], lastEnd: 0 };',
  );
  assert.equal(
    sim.read(
      `${D}.achievements.find((x) => x.id === "arabulucu").check(state)`,
    ),
    true,
  );
});

test("0.36.0 · yeni oyunda bölüm geçişi normalize çağrısı olmadan da çalışır", () => {
  const { sim } = createSimulation({ days: 1 });
  assert.equal(sim.read("state.quest.chapter"), 0);
  sim.run(
    "state.quest.step = globalThis.YeniUfuklarData.quests.chapterOf(state).steps.length; state.day = 731;",
  );
  sim.run("globalThis.YeniUfuklarData.quests.tick(state);");
  assert.equal(sim.read("state.quest.chapter"), 1);
});
