"use strict";

// 0.34.0 — 0.32.2 tam incelemesi, 2. aşama: oyun hızı ve geç oyun.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";

test("0.43.0 · 1× hızda bir gün 60 saniye (0.34.0'daki 10 sn geri alındı)", () => {
  const { sim } = createSimulation({ days: 1 });
  assert.equal(sim.read(`${D}.config.TICK_DURATION`), 60_000);
});

test("0.34.0 · hazine 10 milyon birimde durmaz", () => {
  const { sim } = createSimulation({ days: 1 });
  assert.equal(sim.read(`${D}.SANITIZE.MONEY_CAP`), 1e15);
  sim.run("state.money = 5e7; state.paused = false; advanceDay();");
  assert.ok(sim.read("state.money") > 5e7, "para tavana kırpılmadı");
});

test("0.34.0 · bilim stoğu her gün 999'a kırpılmaz", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(`state.science = 5000; ${D}.sanitizeState(state);`);
  assert.equal(sim.read("state.science"), 5000);
});

test("0.34.0 · teknoloji fiyatı katlanarak artar", () => {
  const { sim } = createSimulation({ days: 1 });
  const cost = (t) => sim.read(`techLevelCost(${t})`);
  assert.equal(cost(0), 100);
  // 0.0.0-a20 — V7: büyüme 1,014 (420. seviye ~34 bin bilim).
  assert.equal(cost(10), Math.round(100 * 1.014 ** 10));
  assert.ok(cost(300) > 5_000, "300. seviye pahalı");
  assert.ok(cost(420) > 25_000 && cost(420) < 45_000, "420. seviye");
  // Geç oyunda bile bir günde onlarca seviye atlanmaz.
  // On seviyelik bilim bir günde onlarca seviye yapmaz (her seviye pahalanır).
  sim.run(
    "state.tech = 300; state.science = 200 + 10 * techLevelCost(300); state.paused = false;",
  );
  sim.run("advanceDay();");
  assert.ok(sim.read("state.tech") < 320);
});

test("0.34.0 · eski kayıtta binlere çıkmış teknoloji bir kez yeni eğriye iner", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `delete state.techCurve; state.tech = 5505; ${D}.sanitizeState(state);`,
  );
  const tech = sim.read("state.tech");
  assert.ok(tech > 200 && tech < 400, `teknoloji ${tech}`);
  assert.equal(sim.read("state.techCurve"), 2);
  sim.run(`${D}.sanitizeState(state);`);
  assert.equal(sim.read("state.tech"), tech, "ikinci kez küçülmez");
  // Yeni oyunun rakipleri de yeni eğride.
  const rivals = JSON.parse(
    sim.read("JSON.stringify(state.rivals.map((r) => r.techCurve))"),
  );
  assert.ok(rivals.every((v) => v === 2));
});

test("0.34.0 · teknoloji hedefi yeni eğriye göre ölçülü", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run("state.tech = 300;");
  const goal = JSON.parse(
    sim.read(`JSON.stringify(${D}.ambitions.KINDS.tech.make(state))`),
  );
  assert.equal(goal.target, 360); // 0.47.0: %20 (eskiden %12 → 336)
});

test("0.34.0 · para katrilyonla yazılır", () => {
  const { sim } = createSimulation({ days: 1 });
  const text = sim.read(`${D}.currency.format(state, 1e14)`);
  assert.match(text, /katrilyon|kentilyon|trilyon/);
});
