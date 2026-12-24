"use strict";

// 0.39.0 — seçimler, meclis ve muhalefet (B3, B11, B17).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("0.39.0 · ilk seçim 1460. günde, kampanya 90 gün önce", () => {
  const { sim } = createSimulation({ days: 1 });
  assert.equal(sim.read("state.politics.nextElection"), 1460);
  sim.run("state.day = 1300;");
  assert.equal(sim.read(`${D}.politics.campaignDue(state)`), false);
  sim.run("state.day = 1371;");
  assert.equal(sim.read(`${D}.politics.campaignDue(state)`), true);
  const res = json(sim, `${D}.politics.startCampaign(state, "huzur")`);
  assert.equal(res.ok, true);
  assert.equal(sim.read(`${D}.politics.campaignDue(state)`), false);
});

test("0.39.0 · iyi yönetim seçimi kazandırır, vaat oyu artırır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.day = 1400; state.stability = 90; for (const k of Object.keys(state.factions)) state.factions[k] = 70; ${D}.politics.startCampaign(state, "huzur"); state.day = 1460;`,
  );
  const vote = json(sim, `${D}.politics.voteShare(state)`);
  assert.ok(vote.parts.some((p) => p.key === "promise" && p.value === 6));
  const ev = json(sim, `${D}.politics.tickDaily(state, () => 0.5)`);
  assert.equal(ev.type, "won");
  assert.equal(sim.read("state.politics.nextElection"), 1460 + 1460);
});

test("0.39.0 · kaybeden muhalefete düşer: gelir düşer, yasa değişmez, miting oy getirir", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    "state.day = 1460; state.stability = 25; for (const k of Object.keys(state.factions)) state.factions[k] = 30;",
  );
  const ev = json(sim, `${D}.politics.tickDaily(state, () => 0.5)`);
  assert.equal(ev.type, "lost");
  assert.equal(sim.read(`${D}.politics.incomeFactor(state)`), 0.8);
  const gate = json(sim, `${D}.politics.gate(state)`);
  assert.equal(gate.error, "opposition");
  sim.run("state.money = 1e9;");
  const before = sim.read(`${D}.politics.voteShare(state).share`);
  assert.equal(json(sim, `${D}.politics.rally(state)`).ok, true);
  const after = sim.read(`${D}.politics.voteShare(state).share`);
  assert.equal(Math.round((after - before) * 10) / 10, 2);
  // 30 gün dolmadan ikinci miting yok.
  assert.equal(json(sim, `${D}.politics.rally(state)`).error, "cooldown");
});

test("0.39.0 · erken seçimi kazanan iktidara döner, kaybedenin oyunu biter", () => {
  const win = createSimulation({ days: 1 }).sim;
  win.run(
    `state.day = 1460; state.stability = 20; ${D}.politics.tickDaily(state, () => 0.5); state.day = 1460 + 365; state.stability = 95; for (const k of Object.keys(state.factions)) state.factions[k] = 70;`,
  );
  // Muhalefette ülkeyi iyi tutan oyuncu geri döner.
  const back = json(win, `${D}.politics.tickDaily(state, () => 0.5)`);
  assert.equal(back.type, "returned");
  assert.equal(win.read(`${D}.politics.inOpposition(state)`), false);

  const lose = createSimulation({ days: 1, defeat: false }).sim;
  lose.run(
    `state.day = 1460; state.stability = 20; ${D}.politics.tickDaily(state, () => 0.5); state.day = 1460 + 365; state.stability = 30; for (const k of Object.keys(state.factions)) state.factions[k] = 30;`,
  );
  assert.equal(
    json(lose, `${D}.politics.tickDaily(state, () => 0.5)`).type,
    "defeated",
  );
});

test("0.39.0 · meclis desteği düşükse yasa geçmez", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    "state.money = 1e9; state.stability = 30; for (const k of Object.keys(state.factions)) state.factions[k] = 30;",
  );
  assert.ok(sim.read(`${D}.politics.parliamentSupport(state)`) < 50);
  const law = json(sim, `${D}.laws.LAWS[0]`);
  const other = law.options.find(
    (o) => o.id !== sim.read(`state.laws["${law.id}"]`),
  );
  const res = json(
    sim,
    `${D}.laws.canChange(state, "${law.id}", "${other.id}")`,
  );
  assert.equal(res.error, "parliament");
  sim.run(
    "state.stability = 80; for (const k of Object.keys(state.factions)) state.factions[k] = 65;",
  );
  assert.equal(
    json(sim, `${D}.laws.canChange(state, "${law.id}", "${other.id}")`).ok,
    true,
  );
});

test("0.39.0 · Devlet sekmesinde seçim kartı ve yasalarda meclis desteği", () => {
  const { sim } = createSimulation({ days: 5 });
  sim.run("renderPolitics(); renderLaws();");
  const card = sim.read('document.getElementById("politics-body").innerHTML');
  assert.match(card, /Seçime \d+ gün var/);
  assert.match(card, /Meclis desteği/);
  assert.match(sim.read(`${D}.i18n.t("laws.support")`), /Meclis desteği/);
});

test("0.39.0 · hizip yasa ister; karşılanmazsa meclisi tıkar, küskün hizip parti kurar", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    "state.day = 100; state.factionDemand = null; state.factionDemandNext = 100; for (const k of Object.keys(state.factions)) state.factions[k] = 60; state.factions.sanayiciler = 20;",
  );
  // rng: 0 → en küskün hizip, son talep türü (yasa) için 0.99.
  const seq = [0, 0.99, 0];
  let i = 0;
  sim.ctx.__rng = () => seq[Math.min(i++, seq.length - 1)];
  const ev = json(sim, `${D}.factions.tickDemand(state, globalThis.__rng)`);
  assert.equal(ev.type, "new");
  assert.equal(ev.demand.kind, "law");
  assert.ok(ev.demand.option, "yasa seçeneği var");
  const before = sim.read(`${D}.politics.parliamentSupport(state)`);
  sim.run("state.day = state.factionDemand.until;");
  const fail = json(sim, `${D}.factions.tickDemand(state, () => 0.5)`);
  assert.equal(fail.type, "failed");
  const after = sim.read(`${D}.politics.parliamentSupport(state)`);
  assert.ok(before - after >= 9, `${before} → ${after}`);
  const vote = json(sim, `${D}.politics.voteShare(state)`);
  assert.ok(vote.parts.some((p) => p.key === "parties"));
});
