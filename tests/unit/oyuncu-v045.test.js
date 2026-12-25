"use strict";

// 0.45.0 — 0.42.0 incelemesi, 2. sürüm: koalisyon, savunma savaşı,
// müttefik yardımı, seferberlik, tahkimat, ültimatom ve görev ipuçları.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("0.45.0 · koalisyon: dost ülke katılmaz, pakt üyeyi çıkarır, iki üyenin altında dağılır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.day = 400; state.coalition = null; state.coalitionRest = 0;
     state.diplomacy.forEach((d, i) => { d.relation = i === 0 ? 70 : 30; d.alliance = false; d.pact = false; });`,
  );
  const formed = json(sim, `${D}.diplomacy.balanceTick(state, 1e9)`);
  assert.equal(formed.kind, "formed");
  const first = sim.read("state.diplomacy[0].countryId");
  assert.ok(!formed.members.includes(first), "dost ülke katılmamalı");
  const members = formed.members;
  // Bir üyeyle pakt: üye ayrılır.
  sim.ctx.__m = members;
  sim.run(
    "state.diplomacy.find((d) => d.countryId === globalThis.__m[0]).pact = true;",
  );
  const left = json(sim, `${D}.diplomacy.balanceTick(state, 1e9)`);
  if (members.length > 2) {
    assert.equal(left.kind, "left");
    assert.deepEqual(left.left, [members[0]]);
  } else {
    assert.equal(left.kind, "dissolved");
  }
  // Kalanların hepsinin ilişkisi 60'a çıkınca koalisyon dağılır ve bir yıl
  // yeniden kurulmaz.
  sim.run(
    "for (const d of state.diplomacy) d.relation = Math.max(d.relation, 61);",
  );
  const gone = json(sim, `${D}.diplomacy.balanceTick(state, 1e9)`);
  if (gone) assert.equal(gone.kind, "dissolved");
  assert.equal(sim.read("state.coalition"), null);
  sim.run(
    "for (const d of state.diplomacy) { d.relation = 30; d.pact = false; }",
  );
  assert.equal(sim.read(`${D}.diplomacy.balanceTick(state, 1e9)`), null);
  sim.run("state.day = 900;");
  assert.equal(
    json(sim, `${D}.diplomacy.balanceTick(state, 1e9)`).kind,
    "formed",
  );
});

test("0.45.0 · koalisyon en çok 540 gün sürer", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.day = 400; state.coalitionRest = 0;
     state.diplomacy.forEach((d) => { d.relation = 30; d.alliance = false; d.pact = false; });
     ${D}.diplomacy.balanceTick(state, 1e9); state.day = 940;`,
  );
  const res = json(sim, `${D}.diplomacy.balanceTick(state, 1e9)`);
  assert.equal(res.kind, "dissolved");
  assert.equal(res.why, "time");
});

test("0.45.0 · savunma: yapay zekâ sefer kuvveti yollar, savunan avantajlı", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(`
    const W = ${D}.war;
    state.diplomacy.forEach((d) => { d.alliance = false; d.pact = false; });
    globalThis.__r = W.rivalDeclaresWar(state, "abd", () => 0.5, state.day);
  `);
  assert.equal(sim.read("globalThis.__r.ok"), true);
  const ratio = sim.read(`(() => {
    const W = ${D}.war; const w = globalThis.__r.war;
    return W.sidePower(w.sides[w.attacker.iso]) / W.sidePower(w.sides[w.defender.iso]);
  })()`);
  assert.ok(ratio <= 1.41, `saldıran en çok 1,4 kat güçlü olmalı (${ratio})`);
  assert.equal(
    sim.read("globalThis.__r.war.sides[globalThis.__r.war.defender.iso].bonus"),
    1.3,
  );
});

test("0.45.0 · müttefik cepheye kuvvet yollar", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(`
    state.diplomacy.forEach((d) => { d.alliance = d.countryId === "almanya"; d.pact = d.alliance; });
    globalThis.__r = ${D}.war.rivalDeclaresWar(state, "abd", () => 0.5, state.day);
  `);
  const allies = json(sim, "globalThis.__r.war.allies");
  assert.equal(allies.length, 1);
  assert.equal(allies[0].countryId, "almanya");
  assert.ok(allies[0].troops > 0);
});

test("0.45.0 · seferberlik ve tahkimat savaş başına bir kez", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(`
    state.diplomacy.forEach((d) => { d.alliance = false; d.pact = false; });
    globalThis.__r = ${D}.war.rivalDeclaresWar(state, "almanya", () => 0.5, state.day);
    state.money = 1e9;
  `);
  const id = sim.read("globalThis.__r.war.id");
  sim.ctx.__id = id;
  const stab = sim.read("state.stability");
  const ground = sim.read(
    "globalThis.__r.war.sides[globalThis.__r.war.defender.iso].ground",
  );
  const mob = json(sim, `${D}.war.mobilize(state, globalThis.__id)`);
  assert.equal(mob.ok, true);
  assert.ok(mob.troops > 0);
  assert.equal(
    sim.read(
      "globalThis.__r.war.sides[globalThis.__r.war.defender.iso].ground",
    ),
    ground + mob.troops,
  );
  assert.equal(sim.read("state.stability"), Math.max(0, stab - 4));
  assert.equal(
    json(sim, `${D}.war.mobilize(state, globalThis.__id)`).ok,
    false,
  );
  const fort = json(sim, `${D}.war.fortify(state, globalThis.__id)`);
  assert.equal(fort.ok, true);
  assert.ok(
    Math.abs(
      sim.read(
        "globalThis.__r.war.sides[globalThis.__r.war.defender.iso].bonus",
      ) - 1.5,
    ) < 1e-9,
  );
  assert.equal(json(sim, `${D}.war.fortify(state, globalThis.__id)`).ok, false);
});

test("0.45.0 · görev adımı neden ilerlemediğini söyler", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run("for (const d of state.diplomacy) d.relation = 40;");
  const hint = sim.read(
    `${D}.quests.hintOf(state, { type: "friends", need: 3, relation: 70 }, "tr")`,
  );
  assert.match(hint, /70\+ ilişkide 0\/3 ülke var/);
  assert.match(hint, /Büyükelçi/);
  const done = sim.read(
    `${D}.quests.hintOf(state, { type: "friends", need: 1, relation: 30 }, "tr")`,
  );
  assert.equal(done, "");
});

test("0.45.0 · ültimatom seyrekleşti", () => {
  const { sim } = createSimulation({ days: 1 });
  const src = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "../../src/core/army.js"),
    "utf8",
  );
  assert.match(src, /chance: 0\.004/);
  assert.match(src, /spacing: 120/);
  assert.ok(sim.read("true"));
});
