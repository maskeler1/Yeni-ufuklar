"use strict";

// 0.35.0 — 0.32.2 tam incelemesi, 3. aşama 1. bölüm: savaş ve diplomasi.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("0.35.0 · sabit bedeller gelirle büyür", () => {
  const { sim } = createSimulation({ days: 1 });
  // Başta gelir ~60 birim: bedeller aynı.
  assert.equal(sim.read(`${D}.config.price(state, 150)`), 150);
  sim.run(`${D}.config.setIncomeProvider(() => 6000);`);
  sim.run("state.day += 1;");
  assert.equal(sim.read(`${D}.config.costScale(state)`), 100);
  assert.equal(sim.read(`${D}.config.price(state, 150)`), 15000);
  // Sözlükteki "¤150" de aynı ölçekle yazılır.
  const text = sim.read(`${D}.i18n.t("dip.normTitle")`);
  assert.doesNotMatch(text, /¤/);
  // Casus bedeli ölçekle düşülür.
  sim.run("state.money = 1e6;");
  sim.run(`${D}.espionage.send(state, state.rivals[0].id);`);
  assert.equal(sim.read("state.money"), 1e6 - 15000);
});

test("0.35.0 · normalizasyon anlaşmaları bozmaz", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    "const r = state.diplomacy[0]; r.relation = 10; r.trade = true; r.pact = true; state.money = 5000;",
  );
  const res = json(
    sim,
    `${D}.diplomacy.normalize(state, state.diplomacy[0].countryId, { cost: 150 })`,
  );
  assert.equal(res.ok, true);
  assert.equal(sim.read("state.diplomacy[0].trade"), true);
  assert.equal(sim.read("state.diplomacy[0].pact"), true);
});

test("0.35.0 · olayın parası ölçeklenir, istikrar kaybı en çok 12", () => {
  const { sim } = createSimulation({ days: 1 });
  const out = json(
    sim,
    "scaleEventEffect({ money: 100, stability: -28, science: 10 }, 1, 50)",
  );
  assert.equal(out.money, 5000);
  assert.equal(out.stability, -12);
  assert.equal(out.science, 10);
});

test("0.35.0 · savaşta kazanılan toprak geliri artırır", () => {
  const { sim } = createSimulation({ days: 1 });
  const base = sim.read("ratesFor(state).money");
  sim.run("state.warSpoils = 3;");
  const more = sim.read("ratesFor(state).money");
  assert.ok(more > base, `${more} > ${base}`);
  assert.equal(sim.read(`${D}.war.spoilsFactor({ warSpoils: 9 })`), 1.1);
  assert.equal(sim.read(`${D}.war.spoilsFactor({ warSpoils: -2 })`), 0.96);
});

test("0.35.0 · oyuncunun açtığı savaş 180 günde barışla biter", () => {
  const { sim } = createSimulation({ days: 1, defeat: false });
  sim.run("state.money = 1e6;");
  const target = sim.read("state.rivals[0].id");
  const res = json(
    sim,
    `${D}.war.declareWar(state, "${target}", Math.random, state.day, { approved: true })`,
  );
  assert.equal(res.ok, true, JSON.stringify(res));
  // Savaş hiç kırılmadan sürsün: iki taraf da güçlü kalır.
  sim.run(
    "const w = state.wars[0]; for (const s of Object.values(w.sides)) { s.morale = 100; s.initial = 1; } w.startDay = state.day - 180;",
  );
  sim.run("state.paused = false; advanceDay();");
  assert.equal(sim.read("state.wars[0].phase"), "ended");
});

test("0.35.0 · rakipler kendi aralarında savaşır, arabuluculuk bitirir", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    "state.day = 400; state.rivals[0].personality = 'aggressive'; state.rivals[0].score = 1e6; state.rivals[1].score = 10;",
  );
  let started = null;
  for (let i = 0; i < 4000 && !started; i += 1) {
    const evs = json(sim, `${D}.rivalWars.tick(state, Math.random)`);
    started = evs.find((e) => e.kind === "start") ?? null;
  }
  assert.ok(started, "savaş başladı");
  const war = json(sim, `${D}.rivalWars.active(state)[0]`);
  sim.run("state.money = 1e9;");
  const res = json(sim, `${D}.rivalWars.mediate(state, "${war.id}", () => 0)`);
  assert.equal(res.ok, true);
  assert.equal(json(sim, `${D}.rivalWars.active(state)`).length, 0);
});

test("0.35.0 · çok güçlenen oyuncuya karşı koalisyon kurulur ve dağılır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    "state.day = 400; for (const r of state.rivals) r.score = 100; for (const d of state.diplomacy) { d.alliance = false; d.relation = 50; }",
  );
  const formed = json(sim, `${D}.diplomacy.balanceTick(state, 1000)`);
  assert.equal(formed.kind, "formed");
  assert.ok(sim.read("state.coalition.members.length") >= 2);
  const dissolved = json(sim, `${D}.diplomacy.balanceTick(state, 100)`);
  assert.equal(dissolved.kind, "dissolved");
  assert.equal(sim.read("state.coalition"), null);
});

test("0.35.0 · ültimatom eşiği gevşedi", () => {
  const { sim } = createSimulation({ days: 1 });
  const src = sim.read("String(advanceDay)");
  assert.ok(src.length > 0);
  const fs = require("node:fs");
  const path = require("node:path");
  const army = fs.readFileSync(
    path.join(__dirname, "..", "..", "src/core/army.js"),
    "utf8",
  );
  assert.match(army, /trigger: 30,/);
  assert.match(army, /triggerAggressive: 40,/);
  assert.doesNotMatch(army, /!rel\.pact &&\n\s*!rel\.alliance &&/);
});
