"use strict";

// 0.73.0 — kabine kaydı: yeni oyunun alanları, öneri katkısının eski
// kayıtta mevcut çarpandan hesaplanması. Arayüz yolu ozellikler.js'te.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation, root } = require("../helpers/simulate.js");

const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("yeni oyun kabine kaydında boş bekleme ve sıfır öneri katkısıyla başlar", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  assert.deepEqual(json(sim, "state.cabinet.factionGainDay"), {});
  assert.deepEqual(json(sim, "state.cabinet.proposalGain"), {
    money: 0,
    science: 0,
  });
});

test("eski kayıt (yeni alanlar yok) açılır; katkı çarpandan hesaplanır, çarpan korunur", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 30 });
  const saved = JSON.parse(sim.read("buildSavePayload()"));
  delete saved.state.cabinet.proposalGain;
  delete saved.state.cabinet.factionGainDay;
  saved.state.multipliers.money = 1.1;
  saved.state.multipliers.science = 1.8;
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  const gain = json(sim, "state.cabinet.proposalGain");
  assert.ok(Math.abs(gain.money - 0.1) < 1e-9, JSON.stringify(gain));
  // 0.0.0-a26 — madde 76: tavan %20 (eski kayıtta çarpan yine korunur).
  assert.equal(gain.science, 0.2);
  assert.equal(Number(sim.read("state.multipliers.money")), 1.1);
  assert.equal(Number(sim.read("state.multipliers.science")), 1.8);
  assert.deepEqual(json(sim, "state.cabinet.factionGainDay"), {});
});

test("v1 kaydı (kabine alanı yok) açılınca kabine yeni alanlarla kurulur", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 0 });
  const fixture = fs.readFileSync(
    path.join(root, "tests/fixtures/save-v1.json"),
    "utf8",
  );
  const out = json(sim, `parseSave(${JSON.stringify(fixture)})`);
  assert.ok(out.saved);
  sim.run(`applyLoadedGame(${JSON.stringify(out.saved)});`);
  assert.deepEqual(json(sim, "state.cabinet.proposalGain"), {
    money: 0,
    science: 0,
  });
  assert.deepEqual(json(sim, "state.cabinet.factionGainDay"), {});
});
