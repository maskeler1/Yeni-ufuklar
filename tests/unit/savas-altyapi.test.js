"use strict";

// 0.55.0 — savaş altyapısı: dünya orduları ilk günden kurulur, oyuncunun
// ordusu haritaya bağlı değil, kazanma şansı savunma avantajını ve savaşın
// talihini hesaba katar (eskiden "%50" gösterilen savaşlar hep kaybediliyordu).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("dünya orduları oyun açılırken kurulur", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 0 });
  assert.equal(sim.read("state.day"), 1);
  const usa = json(sim, "state.worldMil && state.worldMil.countries.USA");
  assert.ok(usa && usa.active > 1e6, `ABD ${usa?.active}`);
});

test("oyuncunun ordusu ülkesine göre (harita olmadan da)", () => {
  const army = (countryId) =>
    json(createSimulation({ countryId, days: 0 }).sim, "state.military.active");
  const tur = army("turkiye");
  const usa = army("abd");
  assert.notEqual(tur, 60000, "varsayılan şablon değil");
  assert.ok(usa > tur * 2, `ABD ${usa} > Türkiye ${tur}`);
});

test("kazanma şansı savunma avantajını ve talihi hesaba katar", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 0 });
  const f = (a, d) => Number(sim.read(`${D}.war.winChanceOf(${a}, ${d})`));
  const cfg = json(sim, `${D}.war.WAR_CFG`);
  // Saldıran savunanın savunma avantajlı gücüne eşitse yazı tura.
  assert.ok(Math.abs(f(cfg.DEFENSE_BONUS, 1) - 0.5) < 1e-9);
  // Eşit güçte saldıran dezavantajlı ama umutsuz değil (0.60.0: ~%31).
  assert.ok(f(1, 1) > 0.25 && f(1, 1) < 0.35, `eşit güç ${f(1, 1)}`);
  // Talihin bile kurtaramayacağı fark: en düşük / en yüksek sınır.
  assert.equal(f(1, 10), 0.05);
  assert.equal(f(10, 1), 0.95);
  // Tek yönlü artar.
  let last = 0;
  for (const a of [0.8, 1, 1.2, 1.4, 1.6, 2]) {
    assert.ok(f(a, 1) >= last);
    last = f(a, 1);
  }
});

test("her savaşın talihi sınır içinde; talihsiz eski savaş da işler", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 0 });
  sim.run("state.money = 1e6;");
  const res = json(
    sim,
    `${D}.war.declareWar(state, "almanya", Math.random, state.day, { approved: true })`,
  );
  assert.equal(res.ok, true);
  const luck = Number(sim.read("state.wars[0].luck"));
  const L = Number(sim.read(`${D}.war.WAR_CFG.LUCK`));
  assert.ok(luck >= 1 / L - 1e-9 && luck <= L + 1e-9, `talih ${luck}`);
  sim.run("delete state.wars[0].luck;");
  for (let i = 0; i < 5; i += 1) sim.run("advanceDay(); currentEvent = null;");
  assert.ok(Number.isFinite(Number(sim.read("state.wars[0].front"))));
});
