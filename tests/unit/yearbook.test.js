"use strict";

// Yıl sonu karnesi — büyüme, enflasyon, mutluluk, nüfus ve hazine notları.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const Y = "globalThis.YeniUfuklarData.yearbook";

test("notlar eşiklere göre 1-5 arası verilir", () => {
  const { sim } = createSimulation({ days: 1 });
  const g = (area, v) => json(sim, `${Y}.grade("${area}", ${v})`);
  assert.equal(g("growth", 5), 5);
  assert.equal(g("growth", 1.5), 3);
  assert.equal(g("growth", -2), 1);
  assert.equal(g("inflation", 2), 5);
  assert.equal(g("inflation", 30), 1);
  assert.equal(g("happiness", 62), 4);
  assert.equal(g("population", 0), 3);
  assert.equal(json(sim, `${Y}.grade("growth", NaN)`), null);
});

test("yıl bitince karne hazırlanır ve yeni yıl başlar", () => {
  // Sandbox: yenilgi yok, oyun bir yılı kesin tamamlar.
  const { sim } = createSimulation({
    countryId: "japonya",
    strategy: "average",
    mode: "sandbox",
    days: 372,
    seed: 4,
  });
  const y = json(sim, "state.yearbook");
  assert.equal(y.reports.length, 1);
  const r = y.reports[0];
  assert.equal(r.year, 1);
  assert.ok(r.days >= 364 && r.days <= 365, `${r.days}`);
  for (const key of ["growth", "inflation", "happiness"])
    assert.ok(Number.isFinite(r[key]), key);
  assert.ok(r.overall >= 1 && r.overall <= 5);
  assert.equal(y.current.year, 2);
  assert.ok(y.current.days >= 1 && y.current.days <= 8);
});

test("yıl içinde süren karne günlük ortalamaları tutar", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.yearbook = null; ${Y}.normalizeState(state); for (let i = 0; i < 10; i += 1) { state.day += 1; state.stability = i < 5 ? 80 : 40; ${Y}.tickDaily(state, { domesticDisaster: i === 3 }); }`,
  );
  const s = json(sim, `${Y}.snapshot(state)`);
  assert.equal(s.current.days, 10);
  assert.equal(s.current.happiness, 60);
  assert.equal(s.current.disasters, 1);
  assert.equal(s.last, null);
});

test("bozuk kayıt temizlenir, en çok 10 karne tutulur", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.yearbook = { current: { year: "x" }, reports: [...Array(14)].map((_, i) => ({ year: i + 1 })).concat([{ year: "y" }]) }; ${Y}.normalizeState(state);`,
  );
  const y = json(sim, "state.yearbook");
  assert.equal(y.reports.length, 10);
  assert.equal(y.reports[0].year, 5);
  assert.ok(Number.isInteger(y.current.year));
});
