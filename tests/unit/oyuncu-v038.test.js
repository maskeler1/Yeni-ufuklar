"use strict";

// 0.38.0 — 0.32.2 tam incelemesi, 5. aşama: oyun sonu çözümlemesi, yıl yıl
// özet ve kayıt boyutu.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("0.38.0 · oyun sonu nedenleri: istikrar düşüşü ve küskün hizipler", () => {
  const { sim } = createSimulation({ days: 1, defeat: false });
  sim.run(
    "state.history = Array.from({ length: 70 }, (_, i) => ({ day: i + 1, stability: 90 - i, money: 100, food: 100, science: 10, score: 1 })); state.day = 70; state.stability = 21; state.factions.ordu = 12; state.factions.aydinlar = 30;",
  );
  const causes = json(sim, `${D}.postmortem.causes(state)`);
  const kinds = causes.map((c) => c.kind);
  assert.ok(kinds.includes("stability"), kinds.join(","));
  assert.ok(kinds.includes("factions"), kinds.join(","));
  const fac = causes.find((c) => c.kind === "factions");
  assert.match(fac.text.tr, /Ordu \(%12\)/);
  assert.doesNotMatch(
    causes.find((c) => c.kind === "stability").text.tr,
    /'ten|'e /,
  );
});

test("0.38.0 · yıl yıl özet ve dönüm noktaları", () => {
  const { sim } = createSimulation({ days: 400, defeat: false });
  const years = json(sim, `${D}.postmortem.years(state)`);
  assert.ok(years.length >= 2, `${years.length} yıl`);
  sim.run(
    `${D}.chronicle.append(state, { type: "savas", title: "Test savaşı", detail: "" });`,
  );
  const turning = json(sim, `${D}.postmortem.turningPoints(state)`);
  assert.ok(turning.some((t) => t.title === "Test savaşı"));
});

test("0.38.0 · oyun sonu penceresi nedeni ve özeti gösterir", () => {
  const { sim } = createSimulation({ days: 60, defeat: false });
  sim.run(
    'state.factions.ordu = 10; state.stability = 0; endDefeat("collapse"); renderPostmortem();',
  );
  const why = sim.read('document.getElementById("result-why").innerHTML');
  assert.match(why, /Neden bitti/);
  assert.match(why, /Ordu/);
});

test("0.38.0 · kayıt küçülür: kronik bir kez, türeyen alanlar yok", () => {
  const { sim } = createSimulation({ days: 40, defeat: false });
  const payload = JSON.parse(sim.read("buildSavePayload()"));
  assert.equal(payload.state.chronicle, undefined);
  assert.ok(Array.isArray(payload.chronicle) && payload.chronicle.length > 0);
  const world = payload.state.worldEcon?.countries ?? {};
  const first = Object.values(world)[0];
  assert.ok(first, "dünya ekonomisi kayıtta");
  assert.equal(first.dailyIncome, undefined);
  // Ondalıklar kısaldı.
  const long = JSON.stringify(payload.state.worldEcon).match(/\.\d{6,}/);
  assert.equal(long, null);
  // Yüklenince türeyen alanlar yeniden hesaplanır.
  sim.run(
    "const w = state.worldEcon; for (const c of Object.values(w.countries)) delete c.dailyIncome;",
  );
  const iso = Object.keys(world)[0];
  const back = json(sim, `${D}.worldEcon.countryOf(state, "${iso}")`);
  assert.ok(Number.isFinite(back.dailyIncome));
});
