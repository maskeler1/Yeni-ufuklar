"use strict";

// 0.65.0 — Mehmet'in 4. kararı: barışçı oyunda hafif risk. İttifak düşük
// ilişkide çözülür, savaştaki müttefik yardım ister, ret ilişkiyi düşürür;
// kongre oyu kesin değil.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const rel = (id) =>
  `state.diplomacy.find((d) => d.countryId === ${JSON.stringify(id)})`;

test("ilişki 60 gün 40'ın altında kalan ittifak çözülür, pakt sürer", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 2 });
  sim.run(
    `Object.assign(${rel("almanya")}, { alliance: true, pact: true, relation: 35 });`,
  );
  const tick = () => json(sim, `${D}.diplomacy.allianceTick(state)`);
  assert.deepEqual(tick(), []);
  sim.run("state.day += 59;");
  assert.deepEqual(tick(), []);
  sim.run("state.day += 1;");
  assert.deepEqual(tick(), [
    { kind: "broken", countryId: "almanya", cause: "relation" },
  ]);
  assert.equal(sim.read(`${rel("almanya")}.alliance`), false);
  assert.equal(sim.read(`${rel("almanya")}.pact`), true);
  // İlişki toparlanırsa sayaç sıfırlanır.
  sim.run(
    `Object.assign(${rel("japonya")}, { alliance: true, relation: 35 });`,
  );
  tick();
  sim.run(`state.day += 30; ${rel("japonya")}.relation = 50;`);
  tick();
  sim.run(`state.day += 40; ${rel("japonya")}.relation = 35;`);
  assert.deepEqual(tick(), []);
});

function allyAtWar() {
  const { sim } = createSimulation({ countryId: "turkiye", days: 2 });
  sim.run(
    `Object.assign(${rel("almanya")}, { alliance: true, pact: true, relation: 70 });
     ${D}.rivalWars.ensure(state).wars.push({ id: "rw-x", a: "brezilya", b: "almanya", start: state.day, front: 50, phase: "active", support: null });
     state.money = 1e9;`,
  );
  const ev = json(sim, `${D}.diplomacy.allyRequestTick(state, () => 0)`);
  assert.equal(ev.kind, "asked");
  assert.equal(ev.countryId, "almanya");
  return sim;
}

test("savaştaki müttefik yardım ister; yardım cepheyi iter, ret ilişkiyi düşürür", () => {
  const sim = allyAtWar();
  // Aynı savaş için ikinci istek gelmez.
  assert.equal(
    sim.read(`${D}.diplomacy.allyRequestTick(state, () => 0)`),
    null,
  );
  sim.call("answerAllyRequest", true);
  assert.equal(sim.read("state.allyRequest"), null);
  assert.equal(sim.read(`${D}.rivalWars.active(state)[0].support`), "almanya");
  assert.equal(sim.read(`${rel("almanya")}.relation`), 80);

  const sim2 = allyAtWar();
  sim2.call("answerAllyRequest", false);
  assert.equal(sim2.read(`${rel("almanya")}.relation`), 70 - 12);
});

test("cevapsız kalan istek süresi dolunca ilişkiyi düşürür", () => {
  const sim = allyAtWar();
  sim.run("state.day += 15;");
  const ev = json(sim, `${D}.diplomacy.allyRequestTick(state, () => 0)`);
  assert.equal(ev.kind, "ignored");
  assert.equal(sim.read(`${rel("almanya")}.relation`), 70 - 8);
  assert.equal(sim.read("state.allyRequest"), null);
});

test("kongre oyu ilişkiye göre olasılıklı", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 2 });
  const p = (r) =>
    sim.read(
      `${D}.congress.voteChance(state, { countryId: "almanya", relation: ${r} })`,
    );
  assert.ok(p(40) <= 0.1);
  // 0.0.0-a17 — V12/V5: Normal'de tavan %85 (Kolay %90, Zor %75).
  assert.ok(p(80) >= 0.85);
  assert.ok(p(60) > 0.3 && p(60) < 0.7);
  // Bütün ilişkiler 65: sonuç bazen kaybedilir.
  sim.run("for (const d of state.diplomacy) d.relation = 65;");
  let lost = 0;
  for (let i = 0; i < 40; i += 1) {
    const r = json(
      sim,
      `${D}.congress.vote(state, "serbest-ticaret", "karbon-vergisi", [])`,
    );
    if (!r.won) lost += 1;
    sim.run("for (const d of state.diplomacy) d.relation = 65;");
  }
  assert.ok(lost > 0 && lost < 40, `kaybedilen ${lost}/40`);
});
