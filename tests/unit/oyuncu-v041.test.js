"use strict";

// 0.41.0 — dünya kongresi (B10), neden-sonuç görünümü (B12), kişisel zafer
// hedefleri (B13).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("0.41.0 · kongre: dost katılımcılarla desteklenen karar geçer ve geliri etkiler", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `${D}.congress.normalizeState(state); for (const d of state.diplomacy) d.relation = 70;`,
  );
  const guests = json(
    sim,
    "state.diplomacy.slice(0, 3).map((d) => d.countryId)",
  );
  sim.ctx.__guests = guests;
  const base = sim.read("ratesFor(state).money");
  const res = json(
    sim,
    `${D}.congress.vote(state, "serbest-ticaret", "karbon-vergisi", globalThis.__guests, () => 0)`,
  );
  assert.equal(res.won, true);
  assert.equal(sim.read(`${D}.congress.active(state).id`), "serbest-ticaret");
  const more = sim.read("ratesFor(state).money");
  assert.ok(more > base, `${more} > ${base}`);
  // Oy diplomatik itibar ister: katılımcılarla ilişki −2.
  assert.equal(sim.read("state.diplomacy[0].relation"), 68);
});

test("0.41.0 · kongre: soğuk katılımcılarla öteki karar geçer; ambargo savaşı pahalılaştırır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `${D}.congress.normalizeState(state); for (const d of state.diplomacy) d.relation = 30;`,
  );
  sim.ctx.__guests = json(sim, "state.diplomacy.map((d) => d.countryId)");
  const res = json(
    sim,
    `${D}.congress.vote(state, "bilim-fonu", "silah-ambargosu", globalThis.__guests, () => 0.99)`,
  );
  assert.equal(res.won, false);
  assert.equal(res.passed.id, "silah-ambargosu");
  assert.equal(sim.read(`${D}.congress.warFactor(state)`), 1.3);
});

test("0.41.0 · neden-sonuç: vergi taslağı gelir, göstergeler ve meclis zincirini verir", () => {
  const { sim } = createSimulation({ days: 1 });
  const ce = json(
    sim,
    `${D}.taxes.causeEffect(state, Object.fromEntries(${D}.taxes.TAXES.map((t) => [t.id, 40])))`,
  );
  assert.equal(ce.changed, true);
  assert.ok(ce.dailyDelta > 0);
  assert.equal(typeof ce.impactStability, "number");
  assert.equal(typeof ce.passes, "boolean");
});

test("0.41.0 · kişisel hedef: teknoloji hedefi tutulunca zafer, oyun sürer", () => {
  const { sim } = createSimulation({ days: 1 });
  const res = json(sim, `${D}.goals.choose(state, "teknoloji")`);
  assert.equal(res.ok, true);
  assert.equal(sim.read("state.goal.deadline"), sim.read("state.day") + 3650);
  sim.run("state.tech = 425;");
  const ev = json(sim, `${D}.goals.tickDaily(state)`);
  assert.equal(ev.type, "won");
  assert.equal(sim.read("state.ended"), false);
});

test("0.41.0 · kişisel hedef: savaş açınca barış hedefi düşer; huzur serisi sayılır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(`${D}.goals.choose(state, "baris"); ${D}.goals.noteWar(state);`);
  assert.equal(json(sim, `${D}.goals.tickDaily(state)`).type, "failed");
  sim.run(
    `${D}.goals.drop(state); ${D}.goals.choose(state, "huzur"); state.stability = 90;`,
  );
  for (let i = 0; i < 5; i += 1) sim.run(`${D}.goals.tickDaily(state);`);
  assert.equal(sim.read("state.goal.streak"), 5);
  sim.run(`state.stability = 50; ${D}.goals.tickDaily(state);`);
  assert.equal(sim.read("state.goal.streak"), 0);
});
