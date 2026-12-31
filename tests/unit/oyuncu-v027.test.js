"use strict";

// 0.27.0 — tam inceleme (0.25.0) düzeltmeleri, 2. paket: hizipler, akın,
// yapay zekâ ültimatomu ve savaşı, diplomatik olaylar, bakan önerileri,
// geç oyun parası.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("0.27.0 · bakan önerisi ülkeye bakanlığın alanında somut fayda verir", () => {
  const { sim } = createSimulation({ days: 1 });
  const b = (kind, ministry, full = false) =>
    JSON.parse(
      sim.read(
        `JSON.stringify(${D}.ministers.benefitFor(${D}.ministers.PROPOSAL_KINDS.find((k) => k.kind === "${kind}"), "${ministry}", ${full}))`,
      ),
    );
  assert.deepEqual(b("project", "tarim"), { farms: 2, stability: 2 });
  assert.deepEqual(b("project", "egitim", true), { labs: 2 });
  assert.equal(b("policy", "hazine").incomePct, 2);
  assert.equal(b("policy", "saglik").sciencePct, 3);
  assert.equal(b("policy", "savunma").stability, 5);
  assert.equal(b("policy", "savunma", true).stability, undefined);
  assert.deepEqual(b("reform", "sanayi"), { incomePct: 3, sciencePct: 3 });
  sim.run(
    `state.money = 5000; state.farms = 3; state.cabinetProposals = [{ id: "pf", day: state.day, ministryId: "tarim", kind: "project", cost: 500, benefit: { farms: 2 }, status: "pending" }];`,
  );
  sim.read(`${D}.ministers.approveProposal(state, "pf").ok`);
  assert.equal(sim.read("state.farms"), 5);
});

test("0.27.0 · geç oyunda yatırım bedeli en az birkaç günlük gelir", () => {
  const { sim } = createSimulation({ days: 1 });
  const cost = (day) =>
    sim.read(`(state.day = ${day}, projectCost(state, "industry"))`);
  sim.run("state.industry = 400;");
  const income = sim.read("ratesFor(state).money");
  // 0.0.0-a20 — madde 30: taban 1. günden düşük payla başlar (~1,5 günlük
  // gelir), 180. günde tam değere çıkar.
  assert.ok(cost(100) < income * 4, "erken oyunda taban tam değil");
  // 0.62.0 — taban, sanayinin 300 günlük getirisini aşmaz.
  const cap = sim.read("(state.day = 400, industryReturn(state) * 300)");
  assert.ok(cost(400) >= Math.floor(Math.min(income * 4, cap)) - 1);
  const ramp = json(
    sim,
    `[0, 1, 90, 180, 270, 999].map((d) => Math.round(${D}.config.projectIncomeRamp(d) * 1000) / 1000)`,
  );
  assert.deepEqual(ramp, [0.375, 0.375, 0.686, 1, 1, 1]);
});

test("0.27.0 · akın: paktlı ülkeye kapalı, şans istihbaratla aynı hesaptan", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const rel = "state.diplomacy.find((d) => d.countryId === 'almanya')";
  sim.run(`state.money = 99999; ${rel}.pact = true;`);
  assert.equal(sim.read(`${D}.war.canAttack(state, ${rel}, state.day)`), false);
  sim.run(`${rel}.pact = false; ${rel}.alliance = false;`);
  assert.equal(sim.read(`${D}.war.canAttack(state, ${rel}, state.day)`), true);
  const chance = sim.read(`${D}.war.raidChance(state, "almanya")`);
  const intel = sim.read(
    `${D}.war.intel(state, "almanya", () => 0.5).winChance`,
  );
  assert.ok(chance >= 0.1 && chance <= 0.85);
  // Aynı kuvvet hesabı: istihbarat şansıyla en çok sınır kırpması kadar fark.
  assert.ok(Math.abs(chance - Math.min(0.85, Math.max(0.1, intel))) < 1e-9);
});

test("0.27.0 · rakip ültimatom verir, süre dolunca savaş açar; ilişki düzelirse geri çeker", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const rel = "state.diplomacy.find((d) => d.countryId === 'almanya')";
  sim.run(
    `state.day = 400; ${rel}.relation = 3; ${rel}.pact = false; ${rel}.alliance = false; state.rivals.find((r) => r.id === "almanya").personality = "aggressive"; state.army.lastHostile = {};`,
  );
  let got = null;
  for (let i = 0; i < 4000 && !got; i++) {
    sim.run(`${D}.army.tickDaily(state, Math.random);`);
    got = json(sim, `${D}.army.ultimatumOf(state)`);
    if (!got) sim.run(`state.army.lastHostile = {}; ${rel}.relation = 3;`);
  }
  assert.ok(got, "ültimatom geldi");
  const rid = got.rid;
  // Süre dolunca ilişki hâlâ kötüyse savaş açılır, oyuncu savunan taraftır.
  sim.run(
    `state.day = ${got.deadline}; state.diplomacy.find((d) => d.countryId === "${rid}").relation = 3;`,
  );
  sim.run(`${D}.army.tickDaily(state, Math.random);`);
  const war = json(sim, `${D}.war.warWith(state, "${rid}")`);
  assert.ok(war, "savaş açıldı");
  assert.equal(war.defender.countryId, "turkiye");
  assert.equal(war.aiDeclared, true);
  // Pakt varsa rakip savaş açamaz.
  sim.run(`state.wars = []; ${rel}.pact = true;`);
  assert.equal(
    sim.read(
      `${D}.war.rivalDeclaresWar(state, "almanya", Math.random, state.day).ok`,
    ),
    false,
  );
});

test("0.27.0 · diplomatik olaydan sonra ilişki yavaşça eski düzeyine döner", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run(
    `state.day = 300; state.dipIncidents = { nextDay: 300 }; for (const d of state.diplomacy) { d.relation = 70; d.pact = false; d.alliance = false; d.embassy = false; }`,
  );
  const inc = json(sim, `${D}.diplomacy.incidentTick(state, () => 0.1)`);
  assert.ok(inc && inc.drop > 0 && inc.drop <= 18);
  const id = inc.countryId;
  const relOf = () =>
    sim.read(`state.diplomacy.find((d) => d.countryId === "${id}").relation`);
  const low = relOf();
  // Sonraki olay 70–130 gün sonra.
  assert.ok(sim.read("state.dipIncidents.nextDay") >= 370);
  for (let d = 0; d < 160; d++)
    sim.run(`state.day += 1; ${D}.diplomacy.driftDaily(state, () => 0.5);`);
  assert.ok(relOf() > low + 5, "gerginlik geçince ilişki toparlandı");
  assert.ok(relOf() <= 71);
});

test("0.29.0 · çağlar: 731. günde Dijital, 1096. günde Uzay çağı yeni yatırım ve mega açar", () => {
  const { sim } = createSimulation({ days: 1 });
  const C = `${D}.config`;
  assert.equal(sim.read(`${C}.eraOf(1).id`), "sanayi");
  assert.equal(sim.read(`${C}.eraOf(731).id`), "dijital");
  assert.equal(sim.read(`${C}.eraOf(1096).id`), "uzay");
  assert.equal(sim.read(`${C}.eraReached(500, "dijital")`), false);
  // Çağı gelmeyen mega başlatılamaz.
  sim.run("state.money = 999999; state.day = 400;");
  assert.equal(
    json(sim, `${D}.ambitions.startMega(state, "fiber")`).reason,
    "done",
  );
  sim.run("state.day = 740;");
  assert.equal(json(sim, `${D}.ambitions.startMega(state, "fiber")`).ok, true);
  // Çağ değişimi bir kez duyurulur ve oyunu durdurur.
  sim.run(
    "state.day = 730; state.era = 'sanayi'; state.paused = false; advanceDay();",
  );
  assert.equal(sim.read("state.era"), "dijital");
  assert.equal(sim.read("state.paused"), true);
});

test("0.29.0 · hizip talebi: karşılanınca +12 ve 120 gün kalıcı, dolunca −8", () => {
  const { sim } = createSimulation({ days: 1 });
  const F = `${D}.factions`;
  sim.run(
    "state.day = 100; state.factionDemandNext = 100; state.factions = { sanayiciler: 50, ciftciler: 20, ordu: 50, aydinlar: 50 };",
  );
  // rng 0.1 → en düşük hizip (çiftçiler), ilk seçenek (2 akıllı tarım).
  const ev = json(sim, `${F}.tickDemand(state, () => 0.1)`);
  assert.equal(ev.type, "new");
  assert.equal(ev.demand.faction, "ciftciler");
  assert.equal(ev.demand.kind, "invest");
  sim.run(
    `${F}.noteDemand(state, "invest", "farm"); ${F}.noteDemand(state, "invest", "industry"); ${F}.noteDemand(state, "invest", "farm");`,
  );
  const met = json(sim, `${F}.tickDemand(state, () => 0.1)`);
  assert.equal(met.type, "met");
  assert.equal(sim.read("state.factions.ciftciler"), 32);
  assert.equal(sim.read(`${F}.isLoyal(state, "ciftciler")`), true);
  // Kalıcı hizip 50'ye dönmez.
  sim.run(`state.factions.ciftciler = 80; ${F}.advance(state, () => 0.99);`);
  assert.ok(sim.read("state.factions.ciftciler") >= 79.9);
  // Süresi dolan talep −8.
  sim.run(
    "state.factionDemand = { faction: 'ordu', kind: 'recruit', target: null, count: 2000, progress: 0, day: 100, until: 130 }; state.day = 130; state.factions.ordu = 50;",
  );
  assert.equal(json(sim, `${F}.tickDemand(state, () => 0.1)`).type, "failed");
  assert.equal(sim.read("state.factions.ordu"), 42);
});

test("0.29.0 · yıl sonunda ülke değerleri kaydedilir ve özet penceresi açılır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run("recordYearStats(1);");
  const stats = json(sim, "state.yearStats");
  assert.equal(stats.length, 1);
  assert.equal(stats[0].year, 1);
  assert.equal(Object.keys(stats[0].countries).length, 6);
  for (const v of Object.values(stats[0].countries)) {
    assert.ok(Number.isFinite(v.tech));
    assert.ok(Number.isFinite(v.stability));
  }
  // Aynı yıl ikinci kez yazılmaz, en çok 10 yıl tutulur.
  sim.run("for (let y = 1; y <= 14; y++) recordYearStats(y);");
  assert.equal(sim.read("state.yearStats.length"), 10);
  assert.equal(sim.read("state.yearStats[0].year"), 5);
});
