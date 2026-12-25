"use strict";

// 0.51.0 — 0.42.0 incelemesi, 6. sürüm 2. bölüm: müzik (madde 38, B9),
// haftalık özet (B11), uzun dönem grafikleri (B12).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("0.51.0 · müzik: beş ruh hali, her birinin kendi dizisi ve akorları", () => {
  const { sim } = createSimulation({ days: 1 });
  const moods = json(sim, `Object.keys(${D}.sfx.MOODS)`);
  assert.deepEqual(moods, ["sanayi", "dijital", "uzay", "savas", "afet"]);
  for (const id of moods) {
    const m = json(sim, `${D}.sfx.MOODS.${id}`);
    assert.ok(m.progressions.length >= 2, id);
    // Yürüyüşte en az iki farklı akor var: tek akor dönmüyor.
    for (const p of m.progressions) assert.ok(new Set(p).size >= 2, id);
  }
  // Sanayi I akoru: Do majör (60, 64, 67).
  assert.deepEqual(
    json(sim, `${D}.sfx.chordOf(${D}.sfx.MOODS.sanayi, 0)`),
    [60, 64, 67],
  );
  assert.equal(sim.read(`${D}.sfx.setMusicMood("yok")`), false);
});

test("0.51.0 · müziğin ruh hali oyuna göre seçilir", () => {
  const { sim } = createSimulation({ days: 1 });
  assert.equal(sim.read("musicMoodFor(state)"), "sanayi");
  sim.run("state.day = 800;");
  assert.equal(sim.read("musicMoodFor(state)"), "dijital");
  sim.run("state.day = 1200;");
  assert.equal(sim.read("musicMoodFor(state)"), "uzay");
  sim.run("state.crisisLastDay = 1195;");
  assert.equal(sim.read("musicMoodFor(state)"), "afet");
  sim.run(
    'state.wars = [{ id: "w", phase: "active", attacker: { countryId: "abd" }, defender: { countryId: state.countryId } }];',
  );
  assert.equal(sim.read("musicMoodFor(state)"), "savas");
});

test("0.51.0 · gizlenen küçük bildirimler haftada bir özetlenir", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `minorDigest = [];
     for (let i = 0; i < 3; i++) noteMinorToast("Sanayi bölgesi yatırımı üretime başladı.");
     noteMinorToast("Tarım verimi seviye 4 oldu");
     noteMinorToast("Tarım verimi seviye 5 oldu");
     state.day = 14;`,
  );
  const out = json(sim, "flushDigest()");
  assert.match(
    out.text,
    /^Bu hafta: 3× Sanayi bölgesi yatırımı üretime başladı · 2× Tarım verimi/,
  );
  assert.equal(out.total, 5);
  assert.equal(sim.read("minorDigest.length"), 0);
  // Hafta dolmadan özet çıkmaz.
  sim.run('noteMinorToast("x"); state.day = 15;');
  assert.equal(sim.read("flushDigest()"), null);
});

test("0.51.0 · uzun dönem kaydı 30 günde bir, 20 yılla sınırlı", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run("state.longHistory = []; for (let i = 0; i < 95; i++) advanceDay();");
  const list = json(sim, "state.longHistory");
  assert.ok(list.length >= 3 && list.length <= 4, String(list.length));
  for (const key of ["money", "stability", "factions", "relations"])
    assert.ok(Number.isFinite(list[0][key]), key);
  sim.run(
    `state.longHistory = Array.from({ length: 300 }, (_, i) => ({ day: i * 30 + 1, money: 1, stability: 1, factions: 1, relations: 1 }));
     state.day = 9100; ${D}.history.pushLong(state);`,
  );
  assert.equal(sim.read("state.longHistory.length"), 240);
});
