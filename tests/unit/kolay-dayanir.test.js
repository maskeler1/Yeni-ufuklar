"use strict";

// 0.66.0 — Mehmet'in 5. kararı: Kolay'da hiçbir şey yapmayan oyuncu en az
// 3 yıl dayanır. 0.0.0-a19 — zorluk eğrisi (V2): Normal'de istikrar kaybı
// ×0,55, Zor'da ×1,2.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";

test("Günün istikrar kaybı Kolay ×0,35, Normal ×0,55, Zor ×1,2", () => {
  for (const [difficulty, expected] of [
    ["easy", 90 - 10 * 0.35],
    ["normal", 90 - 10 * 0.55],
    ["hard", 90 - 10 * 1.2],
  ]) {
    const { sim } = createSimulation({
      countryId: "almanya",
      difficulty,
      days: 1,
    });
    sim.run("state.stability = 80; softenStabilityLoss(90);");
    assert.ok(
      Math.abs(sim.read("state.stability") - expected) < 1e-9,
      difficulty,
    );
  }
});

test("Kolay'da gıda biterse kabine 30 günlük açığı ithal eder, 20 günde bir", () => {
  const { sim } = createSimulation({
    countryId: "japonya",
    difficulty: "easy",
    days: 1,
  });
  sim.run("state.food = 0; state.money = 1e6;");
  const money = sim.read("state.money");
  assert.equal(sim.read("emergencyFoodImport()"), true);
  assert.ok(sim.read("state.food") >= 80);
  assert.ok(sim.read("state.money") < money);
  sim.run("state.food = 0;");
  assert.equal(sim.read("emergencyFoodImport()"), false, "20 gün dolmadı");
  sim.run("state.day += 20;");
  assert.equal(sim.read("emergencyFoodImport()"), true);
  // Para yetmezse ithalat yok.
  sim.run("state.food = 0; state.money = 0; state.day += 20;");
  assert.equal(sim.read("emergencyFoodImport()"), false);
  const normal = createSimulation({
    countryId: "japonya",
    difficulty: "normal",
    days: 1,
  }).sim;
  normal.run("state.food = 0; state.money = 1e6;");
  assert.equal(normal.read("emergencyFoodImport()"), false);
});

// 0.0.0-a19 — Normal ve Zor 4 günde müzakereyle (eskiden ikisi de 7 günde
// orduyla).
test("Cevapsız protesto Kolay 3, Normal ve Zor 4 günde müzakereyle çözülür", () => {
  for (const [difficulty, limit, solution] of [
    ["easy", 3, "negotiate"],
    ["normal", 4, "negotiate"],
    ["hard", 4, "negotiate"],
  ]) {
    const { sim } = createSimulation({
      countryId: "turkiye",
      difficulty,
      days: 1,
    });
    sim.run(
      `state.unrest.active = { type: "miting", day: state.day, severity: 1, days: 0 };`,
    );
    assert.equal(sim.read(`${D}.unrest.daysLimit(state)`), limit);
    let forced = null;
    for (let i = 0; i < limit; i += 1) {
      const r = JSON.parse(
        sim.read(`JSON.stringify(${D}.unrest.tickDaily(state, () => 0.99))`),
      );
      if (r.forced) forced = r.solution.id;
    }
    assert.equal(forced, solution, difficulty);
  }
});

test("Kolay'da hizip krizleri daha seyrek", () => {
  const { sim } = createSimulation({
    countryId: "turkiye",
    difficulty: "easy",
    days: 1,
  });
  sim.run("state.factions.ordu = 25;");
  // Normal'de grev olasılığı 0,12; Kolay'da 0,12 × 0,6 = 0,072.
  const at = (r) =>
    sim.read(
      `(() => { const f = { ...state.factions }; const s = state.stability; const n = ${D}.factions.advance(state, () => ${r}).length; state.factions = f; state.stability = s; return n; })()`,
    );
  assert.equal(at(0.1), 0);
  assert.equal(at(0.07), 1);
});

test("Kolay'da küsen hizip iki kat hızlı toparlanır; memnun hizip ve Normal aynen", () => {
  const step = (difficulty, value) => {
    const { sim } = createSimulation({
      countryId: "japonya",
      difficulty,
      days: 1,
    });
    // Japonya'da ordunun olağan değeri 42; günlük baskı yok (savaş yok).
    sim.run(`state.factions.ordu = ${value}; state.factionLoyal = {};`);
    sim.run(`${D}.factions.advance(state, () => 0.99);`);
    return sim.read("state.factions.ordu");
  };
  assert.equal(step("normal", 22), Math.round((22 + 20 * 0.015) * 100) / 100);
  assert.equal(step("easy", 22), Math.round((22 + 20 * 0.03) * 100) / 100);
  assert.equal(step("easy", 62), Math.round((62 - 20 * 0.015) * 100) / 100);
});

test("Kolay'da hiçbir şey yapmayan oyuncu 3 yıl dayanır", () => {
  for (const countryId of ["almanya", "japonya"]) {
    const { sim } = createSimulation({
      countryId,
      difficulty: "easy",
      days: 1,
      seed: 2,
    });
    for (let d = 0; d < 1095 && !sim.read("state.ended"); d += 1) {
      sim.run("advanceDay();");
      if (sim.read("Boolean(currentEvent)")) sim.run("resolveEvent(0);");
    }
    assert.equal(sim.read("state.ended"), false, countryId);
  }
});
