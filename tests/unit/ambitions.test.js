"use strict";

// 0.19.0 — Ulusal hedefler ve mega projeler.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation } = require("../helpers/simulate.js");

const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const A = "globalThis.YeniUfuklarData.ambitions";
const root = path.join(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("oyun başında 3 ulusal hedef seçilir; bakanlıklar boşsa ilki bakan atamaktır", () => {
  const { sim } = createSimulation({ days: 1 });
  const a = json(sim, "state.ambitions");
  assert.equal(a.year, 1);
  assert.equal(a.goals.length, 3);
  assert.equal(a.goals[0].kind, "ministers");
  assert.equal(new Set(a.goals.map((g) => g.kind)).size, 3);
});

test("hedef seçimi zar kullanmaz (aynı yıl ve ülke → aynı hedefler)", () => {
  const { sim } = createSimulation({ days: 1 });
  const first = json(sim, `${A}.pickGoals(state, state.ambitions, 2)`);
  const again = json(sim, `${A}.pickGoals(state, state.ambitions, 2)`);
  assert.deepEqual(first, again);
});

test("tutulan hedef ödül verir, üçü tutulunca istikrar +5", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.ambitions.goals = [{ kind: "invest", target: 2, done: false }, { kind: "research", target: 1, done: false }, { kind: "stability", target: 10, done: false }]; state.ambitions.counts = { invest: 0, research: 0, mega: 0 };`,
  );
  const before = json(sim, "{ money: state.money, science: state.science }");
  sim.run(
    `state.stability = 50; ${A}.note(state, "invest"); ${A}.note(state, "invest"); ${A}.note(state, "research");`,
  );
  const res = json(sim, `${A}.tickDaily(state)`);
  assert.equal(res.goalsDone.length, 3);
  assert.equal(res.allDone, true);
  const after = json(
    sim,
    "{ money: state.money, science: state.science, stability: state.stability }",
  );
  assert.equal(after.money - before.money, 3 * 1500);
  assert.equal(after.science - before.science, 3 * 40);
  assert.equal(after.stability, 55);
  // Bir kez ödenir.
  const again = json(sim, `${A}.tickDaily(state)`);
  assert.equal(again.goalsDone.length, 0);
});

test("yıl dönünce sayaçlar sıfırlanır, tutulmayan hedefler düşer", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(`state.ambitions.counts.invest = 4; state.day = 366;`);
  const res = json(sim, `${A}.tickDaily(state)`);
  assert.equal(res.newYear, 2);
  assert.ok(res.expired.length >= 1);
  const a = json(sim, "state.ambitions");
  assert.equal(a.year, 2);
  assert.equal(a.counts.invest, 0);
  assert.equal(a.goals.length, 3);
});

test("mega proje her gün taksit öder, hazine yetmezse durur, bitince etkisini verir", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(`state.money = 100000; state.multipliers.money = 1;`);
  const start = json(sim, `${A}.startMega(state, "rail")`);
  assert.equal(start.ok, true);
  assert.equal(start.daily, Math.ceil(4000 / 60));
  assert.equal(json(sim, `${A}.startMega(state, "port")`).reason, "busy");
  sim.run(`state.money = 10; ${A}.tickDaily(state);`);
  assert.equal(json(sim, `${A}.megaStatus(state)`).stalled, true);
  assert.equal(json(sim, `${A}.megaStatus(state)`).daysDone, 0);
  sim.run(
    `state.money = 100000; for (let i = 0; i < 60; i += 1) ${A}.tickDaily(state);`,
  );
  const a = json(sim, "state.ambitions");
  assert.equal(a.mega, null);
  assert.deepEqual(a.megaDone, ["rail"]);
  assert.equal(json(sim, "state.multipliers.money"), 1.08);
  assert.equal(json(sim, `${A}.startMega(state, "rail")`).reason, "done");
});

test("bozuk kayıt temizlenir", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.ambitions = { year: "x", goals: [{ kind: "yok", target: 1 }, { kind: "invest", target: 3 }], mega: { id: "yok" }, megaDone: ["rail", "rail", "uzay"] }; ${A}.normalizeState(state);`,
  );
  const a = json(sim, "state.ambitions");
  assert.equal(a.year, 0);
  assert.equal(a.goals.length, 1);
  assert.equal(a.mega, null);
  assert.deepEqual(a.megaDone, ["rail"]);
});

test("sözleşme: panel, kayıt anahtarı, i18n ve sekme işareti", () => {
  const html = read("index.html");
  assert.match(html, /src="src\/core\/ambitions\.js"/);
  assert.match(html, /id="ambitions-panel"/);
  assert.match(html, /id="mega-start"/);
  assert.match(read("service-worker.js"), /ambitions\.js/);
  assert.match(read("src/core/save-validation.js"), /"ambitions"/);
  const i18n = read("src/core/i18n.js");
  for (const key of [
    "amb.title",
    "amb.g.invest",
    "amb.att.empty",
    "dip.legend",
  ])
    assert.equal(
      (i18n.match(new RegExp(`"${key}"`, "g")) || []).length,
      2,
      key,
    );
  assert.match(read("src/app/render.js"), /function renderAttention\(\)/);
  assert.match(read("src/core/ui-feedback.js"), /emptyMinistry/);
});
