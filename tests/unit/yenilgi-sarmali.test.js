"use strict";

// 0.52.0 — yenilgi sarmalı: kaybedilen savaştan sonra moral, yedek ve gelir
// hiç toparlanmıyordu. Mehmet'in kararı: ordu yaklaşık bir yılda yeniden
// savaşabilir hâle gelsin.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const game = () => createSimulation({ countryId: "turkiye", days: 0 }).sim;

test("çökmüş ordunun morali iyi istikrarla bir yılda 60'ı geçer", () => {
  const sim = game();
  sim.run("state.military.morale = 12;");
  for (let i = 0; i < 365; i += 1)
    sim.run(`state.stability = 70; ${D}.worldMil.tickPlayer(state);`);
  const morale = Number(sim.read("state.military.morale"));
  assert.ok(morale > 60 && morale <= 71, `moral ${morale}`);
});

test("düşük istikrar morali 40'ın altına itmez", () => {
  const sim = game();
  sim.run("state.military.morale = 70;");
  for (let i = 0; i < 400; i += 1)
    sim.run(`state.stability = 30; ${D}.worldMil.tickPlayer(state);`);
  const morale = Number(sim.read("state.military.morale"));
  assert.ok(morale >= 39 && morale < 45, `moral ${morale}`);
});

test("yedek bir yılda dolar; seferberlik yedekleri barışta döner", () => {
  const sim = game();
  const full = Number(sim.read("state.military.reserve"));
  sim.run("state.money = 1e7;");
  sim.run(
    `${D}.war.declareWar(state, "almanya", Math.random, state.day, { approved: true });`,
  );
  const war = "state.wars[0]";
  json(sim, `${D}.war.mobilize(state, ${war}.id)`);
  const called = Number(sim.read(`${war}.mobilizedTroops`));
  assert.ok(called > 0);
  const afterCall = Number(sim.read("state.military.reserve"));
  assert.ok(afterCall < full);
  sim.run(`state.day += 14; ${war}.front = 50;`);
  json(sim, `${D}.war.makePeace(state, ${war}.id, {})`);
  const back = Number(sim.read("state.military.reserve"));
  assert.ok(back > afterCall, `yedek döndü ${afterCall} → ${back}`);
  for (let i = 0; i < 365; i += 1)
    sim.run(`state.stability = 70; ${D}.worldMil.tickPlayer(state);`);
  assert.ok(
    Number(sim.read("state.military.reserve")) >= full - 1,
    "yedek doldu",
  );
});

test("toprak kaybının gelir cezası savaşsız 180 günde bir adım silinir", () => {
  const sim = game();
  sim.run(
    "state.warSpoils = -5; state.wars = [{ id: 'w', phase: 'ended', endedDay: 10, attacker: {}, defender: {}, sides: {} }];",
  );
  const step = (day) =>
    sim.read(`state.day = ${day}; ${D}.war.decaySpoils(state)`);
  assert.equal(step(100), false);
  assert.equal(step(190), true);
  assert.equal(Number(sim.read("state.warSpoils")), -4);
  for (const d of [370, 550, 730, 910]) step(d);
  assert.equal(Number(sim.read("state.warSpoils")), 0);
  assert.equal(step(1090), false, "sıfırda durur");
  // Kazanılan toprağın getirisi silinmez.
  sim.run("state.warSpoils = 3;");
  assert.equal(step(1270), false);
  assert.equal(Number(sim.read("state.warSpoils")), 3);
});

test("akın kazancının tavanı gelirle büyür", () => {
  const sim = game();
  sim.run(
    `${D}.config.price = (state, base) => base * 10; const r = state.rivals[0]; r.money = 1e6; state.money = 1e7; const rel = state.diplomacy.find((d) => d.countryId === r.id); rel.pact = false; rel.alliance = false; rel.lastAttackDay = undefined;`,
  );
  const gain = Number(
    sim.read(
      `${D}.war.resolveAttack(state, state.rivals[0], state.diplomacy.find((d) => d.countryId === state.rivals[0].id), 999, () => 0, 1).gain`,
    ),
  );
  assert.equal(gain, 3000);
});
