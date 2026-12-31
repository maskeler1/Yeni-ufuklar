"use strict";

// 0.71.0 — B10: arabuluculuk itibarı. Son 3 yılda rakipler arası savaşı
// bitiren her arabuluculuk kongrede oy ekler. 0.0.0-a17 — V12: tam oy, en
// çok 2 (eskiden yarım oy, en çok 1,5).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";

function withRivalWar(sim) {
  sim.run(
    `state.rivalWars = { wars: [{ id: "rw1", a: "almanya", b: "japonya", start: state.day, front: 50, phase: "active" }], lastEnd: -9999 }; state.money = 1e9;`,
  );
}

test("arabuluculuk itibarı tam oy ekler, 3 yılda düşer, en çok 2", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  assert.equal(sim.read(`${D}.rivalWars.reputation(state).votes`), 0);
  withRivalWar(sim);
  assert.equal(
    sim.read(`${D}.rivalWars.mediate(state, "rw1", () => 0).ok`),
    true,
  );
  assert.equal(sim.read(`${D}.rivalWars.reputation(state).votes`), 1);
  sim.run("state.rivalWars.mediations.push(state.day, state.day, state.day);");
  assert.equal(sim.read(`${D}.rivalWars.reputation(state).votes`), 2);
  sim.run("state.day += 1095;");
  assert.equal(sim.read(`${D}.rivalWars.reputation(state).votes`), 0);
});

test("kongre beklenen desteğe ve oya itibarı ekler", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const before = sim.read(`${D}.congress.expectedVotes(state)`);
  sim.run(
    "state.rivalWars = { wars: [], lastEnd: -9999, mediations: [state.day, state.day] };",
  );
  const after = sim.read(`${D}.congress.expectedVotes(state)`);
  assert.ok(Math.abs(after - before - 2) < 1e-9);
  // Kimse oy vermese de (rng hep 0,99) itibar oyu sayılır.
  const [a, b] = JSON.parse(
    sim.read(
      `JSON.stringify(${D}.congress.propose(state, () => 0.3).map((r) => r.id))`,
    ),
  );
  const res = JSON.parse(
    sim.read(
      `JSON.stringify(${D}.congress.vote(state, "${a}", "${b}", [], () => 0.99))`,
    ),
  );
  assert.equal(res.votes, 2);
  assert.equal(res.yes, 0);
  assert.equal(res.reputation, 2);
});

test("eski kayıtta itibar listedeki arabuluculuklardan kurulur", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run(
    `state.rivalWars = { wars: [{ id: "x", a: "almanya", b: "abd", start: 1, end: state.day, phase: "ended", outcome: "peace", mediated: true }], lastEnd: state.day };`,
  );
  assert.equal(sim.read(`${D}.rivalWars.reputation(state).count`), 1);
});
