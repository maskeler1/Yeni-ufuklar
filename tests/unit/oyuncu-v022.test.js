"use strict";

// 0.22.0 — 0.21.0 oyuncu raporundaki düzeltmeler.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const D = "globalThis.YeniUfuklarData";

test("politika önerisinin faydası öneriyi getiren bakana yazılır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `const c = state.cabinet.pool[0]; c.popularity = 50; c.ability = 60; state.money = 1000; state.cabinetProposals = [{ id: "p1", day: state.day, ministryId: "hazine", candidateId: c.id, kind: "policy", cost: 300, benefit: { popularity: 6, ability: 4 }, status: "pending" }];`,
  );
  const out = json(sim, `${D}.ministers.approveProposal(state, "p1")`);
  assert.equal(out.ok, true);
  assert.equal(sim.read("state.money"), 700);
  assert.equal(sim.read("state.cabinet.pool[0].popularity"), 56);
  assert.equal(sim.read("state.cabinet.pool[0].ability"), 64);
  const kinds = json(sim, `${D}.ministers.PROPOSAL_KINDS`);
  // 0.27.0: politika ülkeye de somut fayda verir (kalıcı gelir/bilim).
  const policy = kinds.find((k) => k.kind === "policy").benefit;
  assert.equal(policy.popularity, 4);
  assert.equal(policy.ability, 3);
});

test("istikrar 90 ve üstündeyken öneri +istikrar vermez (0.27.0: başka fayda)", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.stability = 100; state.cabinetProposals = []; for (const m of ${D}.ministers.MINISTRIES) if (!state.cabinet.appointed[m.id]) { const c = state.cabinet.pool.find((x) => !Object.values(state.cabinet.appointed).includes(x.id)); state.cabinet.appointed[m.id] = c.id; }`,
  );
  let seen = 0;
  for (let i = 0; i < 400; i++) {
    sim.run(
      `state.cabinetProposals = []; state.money = 5000; state.stability = 100; ${D}.ministers.advanceDaily(state, Math.random);`,
    );
    const ps = json(sim, "state.cabinetProposals");
    seen += ps.length;
    for (const p of ps) {
      assert.equal(p.benefit.stability, undefined);
      assert.ok(Object.keys(p.benefit).length > 0);
    }
    if (seen > 20) break;
  }
  assert.ok(seen > 0, "öneri üretildi");
});

test("Türkçe sayı ekleri okunuşa göre düzelir", () => {
  const { sim } = createSimulation({ days: 1 });
  const f = (s) => sim.read(`${D}.i18n.fixSuffixes(${JSON.stringify(s)})`);
  assert.equal(f("Hazinenin %56'i"), "Hazinenin %56'sı");
  assert.equal(f("Hazinenin %51'i"), "Hazinenin %51'i");
  assert.equal(f("%66'ini harcar"), "%66'sını harcar");
  assert.equal(
    f("Teknoloji seviyesini 17'e çıkar"),
    "Teknoloji seviyesini 17'ye çıkar",
  );
  assert.equal(f("İstikrarı 80'a çıkar"), "İstikrarı 80'e çıkar");
  assert.equal(f("%30'i"), "%30'u");
});

test("büyükelçinin katkısı ilişki yükseldikçe azalır; 80 üstü soğur", () => {
  const { sim } = createSimulation({ days: 1 });
  const g = (r) => sim.read(`${D}.diplomacy.ambassadorGain(${r})`);
  assert.equal(g(30), 12);
  assert.equal(g(50), 12);
  assert.ok(g(85) < g(70) && g(70) < 12);
  assert.equal(g(100), 3);
  sim.run(
    `state.day = 200; state.diplomacy[0].relation = 82; state.diplomacy[0].embassy = true; state.diplomacy[0].embassyDay = 199; state.diplomacy[0].alliance = false;`,
  );
  const before = sim.read("state.diplomacy[0].relation");
  sim.run(`${D}.diplomacy.driftDaily(state, () => 0.5);`);
  assert.ok(sim.read("state.diplomacy[0].relation") < before);
});

test("üst çubuk vergi dışındaki günlük kalemleri de sayar", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.centralBank.days = [{ day: 1, income: { ticaret: 6, kdv: 50 }, expense: { ordu: 7, ithalat: 9, afet: 100 } }]; state.centralBank.today = { day: 2, income: { ticaret: 4 }, expense: { ordu: 7, ithalat: 9, enflasyon: 2 } };`,
  );
  // (6−16 + 4−18) / 2 = −12; vergi (kdv) ve tek seferlik afet sayılmaz.
  assert.equal(sim.read(`${D}.centralBank.recurringDaily(state)`), -12);
});
