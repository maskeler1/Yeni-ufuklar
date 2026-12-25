"use strict";

// 0.42.0 — senaryo düzenleyici (B14).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("0.42.0 · özel senaryo başlangıç değerlerini ve rakip gücünü ayarlar", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    "globalThis.__before = { money: state.money, rival: state.rivals[0].industry };",
  );
  const out = json(
    sim,
    `${D}.scenarios.apply(state, "ozel", { treasury: 2, stability: 40, food: 300, factions: 35, rivals: 1.5, crisis: 2 })`,
  );
  assert.equal(out.id, "ozel");
  const before = json(sim, "globalThis.__before");
  assert.equal(sim.read("state.money"), Math.round(before.money * 2));
  assert.equal(sim.read("state.stability"), 40);
  assert.equal(sim.read("state.food"), 300);
  assert.equal(sim.read("state.factions.ordu"), 35);
  assert.equal(
    sim.read("state.rivals[0].industry"),
    Math.max(1, Math.round(before.rival * 1.5)),
  );
  // Kriz sıklığı zorluk çarpanıyla birlikte uygulanır.
  assert.equal(
    sim.read(`${D}.config.crisisScale(state)`),
    sim.read(`${D}.config.difficultySettings[state.difficulty].crisisScale`) *
      2,
  );
});

test("0.42.0 · senaryo kodu üretilir, çözülür ve sınırlara kırpılır", () => {
  const { sim } = createSimulation({ days: 1 });
  const code = sim.read(
    `${D}.scenarios.encode({ treasury: 9, stability: 5, food: 100, factions: 50, rivals: 1, crisis: 0 })`,
  );
  assert.match(code, /^NOVA-SENARYO:/);
  const back = json(sim, `${D}.scenarios.decode(${JSON.stringify(code)})`);
  assert.equal(back.treasury, 4);
  assert.equal(back.stability, 35); // 0.44.0: en alt istikrar 35
  assert.equal(back.crisis, 0);
  assert.equal(sim.read(`${D}.scenarios.decode("bozuk")`), null);
});
