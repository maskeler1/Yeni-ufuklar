"use strict";

// 0.47.0 — 0.42.0 incelemesi, 3. sürüm 2. bölüm: çağ araştırmaları (B3),
// afet ve kriz sıklığı, başarımlar (B13), yıllık hedefler.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("0.47.0 · çağ araştırmaları çağına gelince açılır, bedeli üretimle büyür", () => {
  const { sim } = createSimulation({ days: 1 });
  const ids = json(
    sim,
    `${D}.researchTopics.filter((t) => t.era).map((t) => t.id + ":" + t.era)`,
  );
  // 0.0.0-a27 — Yapay zekâ çağının 3 konusu da çağ konusu.
  assert.equal(ids.length, 9);
  assert.equal(ids.filter((x) => x.endsWith(":dijital")).length, 3);
  sim.run("state.science = 1e9; state.money = 1e12;");
  sim.run('research("ai-economy");');
  assert.equal(sim.read('state.researched.includes("ai-economy")'), false);
  sim.run('state.day = 800; research("ai-economy");');
  assert.equal(sim.read('state.researched.includes("ai-economy")'), true);
  // Uzay konusu Dijital çağda kapalı.
  sim.run('research("fusion");');
  assert.equal(sim.read('state.researched.includes("fusion")'), false);
  // Bedel: en az cost, günlük bilimin costDays katı.
  const price = json(
    sim,
    `researchCostOf(state, ${D}.researchTopics.find((t) => t.id === "deep-space"))`,
  );
  const daily = sim.read("ratesFor(state).science");
  assert.equal(price.science, Math.max(1000, Math.round(daily * 80)));
});

test("0.47.0 · çağ konuları ağaç bitti hesabına ve Bilgelik'e girmez", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.researched = ${D}.researchTopics.filter((t) => !t.era && !${D}.research.branchLocked(t.id, [])).map((t) => t.id);`,
  );
  // Dal seçimleri: her çiftten biri kalır.
  sim.run(
    `state.researched = state.researched.filter((id) => !["renewables", "open-science"].includes(id));`,
  );
  sim.run(
    `state.researched = state.researched.filter((id) => !["nuclear", "blue-economy", "data-center"].includes(id));`,
  );
  assert.equal(sim.read("researchTreeDone()"), true);
});

test("0.47.0 · afet ve kriz seyrekleşti, aynı tür üst üste gelmez", () => {
  const { sim } = createSimulation({ days: 1 });
  assert.equal(sim.read(`${D}.disaster.COOLDOWN`), 30);
  assert.equal(sim.read(`${D}.disaster.CHANCE`), 0.035);
  assert.equal(sim.read(`${D}.crises.COOLDOWN`), 90);
  sim.run(
    `state.crisisLastDay = 0; state.crisisLastType = "deprem"; state.day = 200;
     globalThis.__c = ${D}.crises.advance(state, (() => { const q = [0.001, 0]; let i = 0; return () => q[Math.min(i++, q.length - 1)]; })());`,
  );
  assert.notEqual(sim.read("globalThis.__c && globalThis.__c.kind"), "deprem");
});

test("0.47.0 · başarımlar: eşikler yükseldi, 7 geç oyun başarımı", () => {
  const { sim } = createSimulation({ days: 1 });
  const ids = json(sim, `${D}.achievements.map((a) => a.id)`);
  for (const id of [
    "yedi-yil",
    "on-yil",
    "teknoloji-devi",
    "dost-dunya",
    "uydu-agi",
    "savunma-ustasi",
    "barisci",
  ])
    assert.ok(ids.includes(id), id);
  const check = (id, st) =>
    sim.read(
      `${D}.achievements.find((a) => a.id === "${id}").check(${JSON.stringify(st)})`,
    );
  assert.equal(
    check("dort-dortluk", { industry: 2, power: 2, farms: 2, labs: 2 }),
    false,
  );
  assert.equal(
    check("dort-dortluk", { industry: 8, power: 8, farms: 8, labs: 8 }),
    true,
  );
  assert.equal(check("on-yil", { day: 3650 }), true);
  assert.equal(
    check("barisci", {
      day: 1900,
      countryId: "turkiye",
      wars: [{ attacker: { countryId: "turkiye" } }],
    }),
    false,
  );
});

test("0.47.0 · yıllık hedefler: yatırım 30, teknoloji %20, yılda bir yenileme", () => {
  const { sim } = createSimulation({ days: 1 });
  const goal = json(
    sim,
    `${D}.ambitions.KINDS.invest.make(state, { counts: { invest: 5 } })`,
  );
  assert.equal(goal.target, 35);
  sim.run("state.tech = 50;");
  assert.equal(json(sim, `${D}.ambitions.KINDS.tech.make(state)`).target, 65);
});

test("0.47.0 · istikrar kendiliğinden yalnız 70'in altında toparlanır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    "state.nextEventDay = 1e9; state.stability = 90; state.day = 23; advanceDay();",
  );
  assert.ok(sim.read("state.stability") <= 90.5);
});
