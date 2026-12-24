"use strict";

// 0.21.0 — 0.20.0 oyuncu raporundaki düzeltmeler.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation } = require("../helpers/simulate.js");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "../..", file), "utf8");

const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const D = "globalThis.YeniUfuklarData";

test("isyan başlayınca oyun kendiliğinden durur ve bir kez bildirir", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.paused = false; state.dangerSeen = []; state.unrest = state.unrest || {}; state.unrest.active = { kind: "${"grev"}", days: 0, severity: 1 };`,
  );
  sim.run("checkDangerPause();");
  assert.equal(sim.read("state.paused"), true);
  assert.deepEqual(json(sim, "state.dangerSeen"), ["unrest"]);
  // Aynı sayaç için ikinci kez durmaz.
  sim.run("state.paused = false; checkDangerPause();");
  assert.equal(sim.read("state.paused"), false);
});

test("öneri bedeli hazineye göre ölçeklenir; yüzde faydası çarpana işlenir", () => {
  const { sim } = createSimulation({ days: 1 });
  const kinds = json(sim, `${D}.ministers.PROPOSAL_KINDS`);
  const share = json(sim, `${D}.ministers.PROPOSAL_SHARE`);
  assert.deepEqual(share, [0.1, 0.2]); // 0.27.0: %15–35'ten indi
  for (const k of kinds) assert.ok(Number.isFinite(k.min));
  sim.run(
    `state.money = 2000; state.multipliers.money = 1; state.cabinetProposals = [{ id: "p1", day: state.day, ministryId: "maliye", kind: "project", cost: 400, benefit: { stability: 5, incomePct: 2 }, status: "pending" }];`,
  );
  const out = json(sim, `${D}.ministers.approveProposal(state, "p1")`);
  assert.equal(out.ok, true);
  assert.equal(sim.read("state.money"), 1600);
  assert.ok(Math.abs(sim.read("state.multipliers.money") - 1.02) < 1e-9);
});

test("Devlet rozeti hazinenin yetmediği öneriyi saymaz", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(read("src/core/ui-feedback.js"));
  sim.run(
    `state.money = 100; state.cabinetProposals = [{ id: "a", day: state.day, ministryId: "maliye", kind: "policy", cost: 50, benefit: {}, status: "pending" }, { id: "b", day: state.day, ministryId: "maliye", kind: "reform", cost: 5000, benefit: {}, status: "pending" }];`,
  );
  const withBoth = sim.read(`${D}.uiFeedback.tabCounts(state, 0, 0).devlet`);
  sim.run(`state.cabinetProposals[0].status = "rejected";`);
  const withOne = sim.read(`${D}.uiFeedback.tabCounts(state, 0, 0).devlet`);
  assert.equal(withBoth - withOne, 1);
});

test("büyükelçilik ısısı 90 gün sürer; 85 üstü ilişki soğur", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.day = 200; state.diplomacy[0].relation = 50; state.diplomacy[0].embassy = true; state.diplomacy[0].embassyDay = 10; state.diplomacy[1].relation = 95; state.diplomacy[1].embassy = false;`,
  );
  const before = json(sim, "state.diplomacy.map((r) => r.relation)");
  sim.run(`${D}.diplomacy.driftDaily(state, () => 0.5);`);
  const after = json(sim, "state.diplomacy.map((r) => r.relation)");
  // 0.35.0 — ABD saldırgan liderli; kendiliğinden biraz soğuyabilir.
  assert.ok(after[0] <= before[0], "süresi dolan büyükelçilik ısıtmaz");
  assert.ok(after[1] < before[1], "tavana yakın ilişki soğur");
});

test("üst çubuk için mega proje günlük taksiti hesaplanır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.ambitions.megas = [{ id: "rail", cost: 6000, paid: 0, daysDone: 0, stalled: false }];`,
  );
  const m = json(sim, `${D}.ambitions.megaById("rail")`);
  assert.equal(
    sim.read(`${D}.ambitions.megaDailyTotal(state)`),
    Math.ceil(6000 / m.days),
  );
});

test("yeni hedef türleri var; geçen yılın türü ilk sırada seçilmez", () => {
  const { sim } = createSimulation({ days: 1 });
  const kinds = json(sim, `Object.keys(${D}.ambitions.KINDS)`);
  assert.ok(kinds.includes("ally") && kinds.includes("tech"));
  const first = json(sim, "state.ambitions.goals.map((g) => g.kind)");
  sim.run(`state.day = 366; ${D}.ambitions.ensureYear(state);`);
  const second = json(sim, "state.ambitions.goals.map((g) => g.kind)");
  assert.equal(second.length, 3);
  for (const k of second) assert.ok(!first.includes(k), `${k} tekrar etti`);
});

test("tutulan hedefin yerine aynı tür gelmez", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.ambitions.goals = [{ kind: "invest", target: 1, done: false }, { kind: "inflation", target: 1, done: false }, { kind: "treasury", target: 1e12, done: false }]; state.ambitions.counts = { invest: 0, research: 0, mega: 0 }; state.ambitions.refills = 0;`,
  );
  sim.run(
    `${D}.ambitions.note(state, "invest"); ${D}.ambitions.tickDaily(state);`,
  );
  const goals = json(sim, "state.ambitions.goals.map((g) => g.kind)");
  assert.ok(!goals.includes("invest"), goals.join(","));
});
