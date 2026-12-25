"use strict";

// 0.50.0 — 0.42.0 incelemesi, 6. sürüm 1. bölüm: liderler (B6), ülkeyle
// ayrı ticaret anlaşmaları (B7), ajan ağı ve casus hikâyesi (B8).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("0.50.0 · oyuncunun liderinin iki özelliği var ve üretimi etkiler", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const traits = json(sim, "state.leaders.player.traits");
  assert.equal(traits.length, 2);
  assert.notEqual(traits[0], traits[1]);
  assert.match(sim.read("state.leaders.player.name"), /\S+ \S+/);
  sim.run('state.leaders.player.traits = ["ekonomist", "bilimci"];');
  const withTraits = json(sim, "ratesFor(state)");
  sim.run('state.leaders.player.traits = ["halkci", "diplomat"];');
  const without = json(sim, "ratesFor(state)");
  assert.ok(withTraits.money > without.money);
  assert.ok(withTraits.science >= without.science);
  // Diplomat: ayda bir bütün ilişkiler +1.
  sim.run(
    "state.leaders.monthDay = state.day - 30; state.diplomacy.forEach((d) => (d.relation = 40));",
  );
  sim.run(`${D}.leaders.tickDaily(state, () => 0.99);`);
  assert.ok(
    json(sim, "state.diplomacy.map((d) => d.relation)").every((r) => r === 41),
  );
});

test("0.50.0 · rakipte lider değişir; düşük istikrarda darbe olur", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const first = sim.read("state.leaders.rivals.almanya.name");
  sim.run(
    `state.leaders.rivals.almanya.next = state.day; state.rivals.find((r) => r.id === "almanya").stability = 20;
     globalThis.__ch = ${D}.leaders.tickDaily(state, () => 0.1);`,
  );
  const ch = json(sim, "globalThis.__ch");
  assert.equal(ch.length, 1);
  assert.equal(ch[0].how, "coup");
  assert.equal(ch[0].personality, "aggressive");
  assert.notEqual(sim.read("state.leaders.rivals.almanya.name"), first);
  assert.ok(
    sim.read("state.leaders.rivals.almanya.next") >=
      sim.read("state.day") + 900,
  );
  assert.equal(sim.read(`${D}.leaders.locative("ABD")`), "ABD'de");
  assert.equal(sim.read(`${D}.leaders.locative("Almanya")`), "Almanya'da");
});

test("0.50.0 · ticaret anlaşması: süre, gümrük, kota, yenileme", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run('conductDiplomacy("almanya", "trade");');
  const deal = json(sim, `${D}.tradeDeals.dealOf(state, "almanya")`);
  assert.equal(deal.until - deal.since, 730);
  assert.equal(deal.tariff, "orta");
  const base = sim.read(`${D}.tradeDeals.flowFactor(state, "almanya")`);
  sim.run('conductDiplomacy("almanya", "tariff", { tariff: "yuksek" });');
  assert.ok(sim.read(`${D}.tradeDeals.flowFactor(state, "almanya")`) > base);
  // Kota: ortak gıda alır ve öder.
  sim.run(
    'conductDiplomacy("almanya", "quota"); state.food = 300; globalThis.__m = state.money;',
  );
  sim.run(`${D}.tradeDeals.tickDaily(state);`);
  assert.equal(sim.read("state.food"), 298);
  assert.ok(sim.read("state.money") > sim.read("globalThis.__m"));
  // Süre dolunca akış yarıya iner; iyi ilişkide bedava yenilenir.
  sim.run("state.tradeDeals.almanya.until = state.day;");
  assert.deepEqual(json(sim, `${D}.tradeDeals.tickDaily(state)`), ["almanya"]);
  assert.ok(sim.read(`${D}.tradeDeals.flowFactor(state, "almanya")`) < 1);
  sim.run(
    'state.diplomacy.find((d) => d.countryId === "almanya").relation = 20;',
  );
  assert.equal(
    sim.read(`${D}.tradeDeals.renew(state, "almanya").error`),
    "refuse",
  );
  sim.run(
    'state.diplomacy.find((d) => d.countryId === "almanya").relation = 70;',
  );
  assert.equal(sim.read(`${D}.tradeDeals.renew(state, "almanya").ok`), true);
  assert.equal(
    sim.read(`${D}.tradeDeals.dealOf(state, "almanya").until`),
    sim.read("state.day") + 730,
  );
  // Ticaret kapanınca kayıt silinir.
  sim.run(
    `state.diplomacy.find((d) => d.countryId === "almanya").trade = false; ${D}.tradeDeals.sync(state);`,
  );
  assert.equal(sim.read("state.tradeDeals.almanya ?? null"), null);
});

test("0.50.0 · ajan ağı başarıyla büyür, yakalanınca dağılır", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const p0 = sim.read(`${D}.espionage.successChance(state, "almanya")`);
  sim.run("state.spyNetwork = { almanya: 2 };");
  assert.ok(sim.read(`${D}.espionage.successChance(state, "almanya")`) > p0);
  assert.ok(
    sim.read(`${D}.espionage.catchChance(state, "almanya")`) <
      sim.read(`${D}.espionage.catchChance(state, "abd")`),
  );
  sim.run(
    `state.spyOps = [{ targetId: "almanya", sendDay: state.day, returnDay: state.day }];
     ${D}.espionage.resolveDue(state, () => 0.0);`,
  );
  // rng 0 → başarılı ve yakalandı: ağ dağılır.
  assert.equal(sim.read("state.spyNetwork.almanya ?? 0"), 0);
  sim.run(
    `state.spyOps = [{ targetId: "abd", sendDay: state.day, returnDay: state.day }];
     (() => { const q = [0.0, 0.99]; let i = 0; ${D}.espionage.resolveDue(state, () => q[i++ % 2]); })();`,
  );
  assert.equal(sim.read("state.spyNetwork.abd"), 1);
});

test("0.50.0 · casus hikâyesi ve eski kayıt uyumu", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  assert.ok(
    json(sim, `${D}.stories.STORIES.map((s) => s.id)`).includes("casus"),
  );
  sim.run(
    `delete state.leaders; delete state.tradeDeals; delete state.spyNetwork;
     ${D}.leaders.normalizeState(state); ${D}.tradeDeals.normalizeState(state); ${D}.espionage.normalizeState(state);`,
  );
  assert.equal(sim.read("state.leaders.player.traits.length"), 2);
  assert.deepEqual(json(sim, "state.spyNetwork"), {});
  sim.run("for (let i = 0; i < 40; i++) advanceDay();");
  assert.equal(sim.read("Boolean(state.leaders.rivals.abd)"), true);
});
