"use strict";

// 0.62.0 — geç oyun: çağ araştırması alınabilir, sanayi yatırımı kendini en
// çok 300 günde öder ve kart bunu söyler.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";

test("çok sanayili geç oyunda sanayi en çok 300 günde kendini öder", () => {
  const { sim } = createSimulation({
    countryId: "abd",
    difficulty: "hard",
    days: 30,
  });
  sim.run("state.industry = 150; state.day = 750;");
  const ret = sim.read("industryReturn(state)");
  const cost = sim.read('projectCost(state, "industry")');
  assert.ok(ret > 0);
  assert.ok(cost / ret <= 301, `geri dönüş ${cost / ret} gün`);
  // Hesap sanayi sayısını değiştirmeden bırakır.
  assert.equal(sim.read("state.industry"), 150);
  // Erken oyunda bedel aynı kalır (taban yok).
  sim.run("state.industry = 5; state.day = 60;");
  assert.equal(
    sim.read('projectCost(state, "industry")'),
    sim.read(
      `Math.floor(${D}.projects.industry.money * ${D}.config.projectCostMultiplier(builtCount(state, "industry")) * (${D}.factions?.costFactor?.(state) ?? 1) * (${D}.regionRules?.specialtyFactor?.(state, "industry") ?? 1))`,
    ),
  );
});

test("açık çağ konusu varsa bilim teknolojiye çevrilmeden birikir ve konu alınır", () => {
  const { sim } = createSimulation({
    countryId: "almanya",
    days: 30,
    defeat: false,
  });
  // Çağ ağacı dışındaki konular bitmiş, Dijital çağ açık.
  sim.run(
    `state.day = 800; state.researched = ${D}.researchTopics.filter((t) => !t.era && !${D}.research.branchLocked(t.id, state.researched)).map((t) => t.id); state.labs = 40; state.stability = 90;`,
  );
  const target = sim.read("eraScienceTarget(state)");
  assert.ok(
    target > sim.read(`${D}.config.SCIENCE_RESERVE`),
    `hedef ${target}`,
  );
  const tech = sim.read("state.tech");
  let got = false;
  for (let i = 0; i < 200 && !got; i += 1) {
    sim.run(
      "state.money = Math.max(state.money, 1e9); state.stability = 90; advanceDay(); currentEvent = null;",
    );
    const id = sim.read(
      `(${D}.researchTopics.find((t) => t.era && researchEraOpen(state, t) && !state.researched.includes(t.id) && state.science >= researchCostOf(state, t).science && (!t.prerequisite || state.researched.includes(t.prerequisite))) || {}).id || ""`,
    );
    if (id) {
      sim.call("research", id);
      got = sim.read(`state.researched.includes(${JSON.stringify(id)})`);
    }
  }
  assert.ok(got, "çağ konusu 200 günde alınabilmeli");
  assert.ok(sim.read("state.tech") >= tech);
});
