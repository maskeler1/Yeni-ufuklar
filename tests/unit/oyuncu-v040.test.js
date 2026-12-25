"use strict";

// 0.40.0 — uzun hikâyeli karar zincirleri (B6).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("0.40.0 · hikâyeler (0.49.0: 10), her biri 3 adım ve son adım sonuçlu", () => {
  const { sim } = createSimulation({ days: 1 });
  const ids = json(sim, `${D}.stories.STORIES.map((s) => s.id)`);
  assert.deepEqual(ids.slice(0, 4), ["yolsuzluk", "grev", "goc", "girisim"]);
  assert.equal(ids.length, 11); // 0.50.0: +casus
  for (const id of ids) {
    const n = sim.read(
      `${D}.stories.STORIES.find((s) => s.id === "${id}").steps.length`,
    );
    assert.equal(n, 3, id);
  }
});

test("0.40.0 · seçimin sonucu aylar sonra döner (dürüst yol ödüllendirilir)", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.day = 130; ${D}.stories.normalizeState(state); state.stories.nextStart = 120;`,
  );
  assert.deepEqual(json(sim, `${D}.stories.due(state)`), { start: true });
  sim.run(
    `${D}.stories.begin(state, () => 0); state.stability = 50; state.money = 1e6;`,
  );
  assert.equal(sim.read("state.stories.active.id"), "yolsuzluk");
  const step1 = json(sim, `${D}.stories.choose(state, "sorustur")`);
  assert.equal(step1.wait, 60);
  assert.equal(sim.read(`${D}.stories.due(state)`), null);
  sim.run("state.day += 60;");
  const cur = json(sim, `${D}.stories.current(state)`);
  assert.deepEqual(
    cur.choices.map((c) => c.id),
    ["gorevden", "koru"],
  );
  sim.run(`${D}.stories.choose(state, "gorevden"); state.day += 90;`);
  const before = sim.read("state.stability");
  const fin = json(sim, `${D}.stories.choose(state)`);
  assert.equal(fin.final, true);
  assert.equal(sim.read("state.stability"), before + 6);
  assert.equal(sim.read("state.stories.active"), null);
  assert.deepEqual(json(sim, "state.stories.done"), ["yolsuzluk"]);
});

test("0.40.0 · örtbas yolu farklı bir ikinci adım getirir", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.day = 130; ${D}.stories.normalizeState(state); ${D}.stories.begin(state, () => 0); ${D}.stories.choose(state, "ortbas"); state.day += 60;`,
  );
  const cur = json(sim, `${D}.stories.current(state)`);
  assert.deepEqual(
    cur.choices.map((c) => c.id),
    ["itiraf", "sansur"],
  );
});

test("0.40.0 · oyun içinde hikâye penceresi açılır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.day = 130; ${D}.stories.normalizeState(state); state.stories.nextStart = 120; currentEvent = null; handleStory();`,
  );
  assert.ok(sim.read("Boolean(currentEvent)"));
  assert.equal(sim.read("currentChoices.length"), 2);
});
