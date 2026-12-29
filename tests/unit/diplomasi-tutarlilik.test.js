"use strict";

// 0.57.0 — diplomasi tutarlılığı: pakt ültimatomu sessizce yutmuyor, ittifak
// eşiği her yerde 55, savaştaki ülkeyle pakt yok, büyükelçi bayrağı ısısı
// bitince düşüyor, ticaret ödülü ve pakt bedeli gelirle büyüyor.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const game = () => createSimulation({ countryId: "turkiye", days: 0 }).sim;
const REL = (id) => `state.diplomacy.find((d) => d.countryId === "${id}")`;

test("ültimatom dolunca eski pakt korumaz: rakip paktı bozup savaş açar", () => {
  const sim = game();
  sim.run(
    `state.day = 400; ${REL("almanya")}.relation = 3; ${REL("almanya")}.pact = true; state.army.ultimatum = { rid: "almanya", deadline: 400, hadPact: true, day: 370 };`,
  );
  sim.run(`${D}.army.tickDaily(state, Math.random);`);
  assert.equal(sim.read(`${REL("almanya")}.pact`), false, "pakt bozuldu");
  const war = json(
    sim,
    `${D}.war.activeWars(state).map((w) => w.attacker.countryId)`,
  );
  assert.deepEqual(war, ["almanya"]);
  assert.ok(
    json(sim, "state.news.some((n) => n.id.includes('-p-almanya'))"),
    "paktın bozulduğu haberi çıktı",
  );
});

test("savaş açılamazsa ültimatomun geri çekildiği söylenir", () => {
  const sim = game();
  sim.run(
    `state.day = 400; ${REL("almanya")}.relation = 3; state.wars = [{ id: "w", phase: "ended", endedDay: 390, attacker: { countryId: "almanya", iso: "DEU" }, defender: { countryId: "turkiye", iso: "TUR" }, sides: {} }]; state.army.ultimatum = { rid: "almanya", deadline: 400, hadPact: false, day: 370 };`,
  );
  const out = json(sim, `${D}.army.tickDaily(state, Math.random)`);
  assert.equal(json(sim, `${D}.war.activeWars(state).length`), 0, "ateşkes");
  assert.ok(out.events.some((e) => e.kind === "ultimatumEnd"));
});

test("ittifak her yerde ilişki 55+ ister", () => {
  const sim = game();
  sim.run(
    `state.money = 1e7; state.science = 999; ${REL("abd")}.pact = true; ${REL("abd")}.relation = 40;`,
  );
  sim.call("conductDiplomacy", "abd", "alliance");
  assert.equal(sim.read(`${REL("abd")}.alliance`), false);
  sim.run(`${REL("abd")}.relation = 56;`);
  sim.call("conductDiplomacy", "abd", "alliance");
  assert.equal(sim.read(`${REL("abd")}.alliance`), true);
});

test("savaştaki ülkeyle pakt ve ticaret kurulmaz", () => {
  const sim = game();
  sim.run(
    `state.money = 1e7; ${D}.war.declareWar(state, "almanya", Math.random, state.day, { approved: true }); ${REL("almanya")}.relation = 50;`,
  );
  sim.call("conductDiplomacy", "almanya", "pact");
  sim.call("conductDiplomacy", "almanya", "trade");
  assert.equal(sim.read(`${REL("almanya")}.pact`), false);
  assert.equal(sim.read(`${REL("almanya")}.trade`), false);
});

test("ticaret ödülü ve pakt bedeli gelirle büyür", () => {
  const sim = game();
  sim.run(
    `${D}.config.price = (state, base) => base * 10; state.money = 1e7; ${REL("japonya")}.relation = 50; ${REL("japonya")}.trade = false; ${REL("japonya")}.pact = false;`,
  );
  const m0 = Number(sim.read("state.money"));
  sim.call("conductDiplomacy", "japonya", "trade");
  const m1 = Number(sim.read("state.money"));
  assert.equal(Math.round(m1 - m0), 700);
  sim.run("state.money = 500;");
  sim.call("conductDiplomacy", "japonya", "pact");
  assert.equal(sim.read(`${REL("japonya")}.pact`), false, "1.000 gerekir");
  assert.equal(Number(sim.read("state.money")), 500, "hazine eksiye inmez");
});

test("büyükelçinin bayrağı ısısı bitince düşer", () => {
  const sim = game();
  sim.run(
    `${REL("abd")}.embassy = true; ${REL("abd")}.embassyDay = 1; state.day = 120;`,
  );
  sim.run(`${D}.diplomacy.driftDaily(state, Math.random);`);
  assert.equal(sim.read(`${REL("abd")}.embassy`), false);
});
