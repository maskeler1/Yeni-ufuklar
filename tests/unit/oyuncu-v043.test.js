"use strict";

// 0.43.0 — yalnız iki hız: 1× (1 gün = 60 sn) ve 2× (1 gün = 30 sn).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const root = path.join(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("0.43.0 · 1× hızda bir gün 60 sn, 2× hızda 30 sn", () => {
  const { sim } = createSimulation({ days: 1 });
  const tick = sim.read(`${D}.config.TICK_DURATION`);
  assert.equal(tick / 1, 60_000);
  assert.equal(tick / 2, 30_000);
  assert.deepEqual(JSON.parse(JSON.stringify(sim.read(`${D}.config.SPEEDS`))), [
    "1",
    "2",
  ]);
  // Ticker gün süresini TICK_DURATION / hız ile hesaplar.
  assert.match(
    read("src/app/actions.js"),
    /const perDay = TICK_DURATION \/ speed;/,
  );
});

test("0.43.0 · kaldırılan hızla kaydedilen oyun 2× açılır", () => {
  const { sim } = createSimulation({ days: 1 });
  const norm = (value) =>
    sim.read(`${D}.config.normalizeSpeed(${JSON.stringify(value)})`);
  assert.equal(norm("1"), "1");
  assert.equal(norm("2"), "2");
  for (const old of ["3", "4", "8", "16", "32", "64"])
    assert.equal(norm(old), "2", old);
  assert.equal(norm(undefined), "1");
  assert.equal(norm("abc"), "1");
});

test("0.43.0 · eski hızlı kayıt doğrulamadan geçer", () => {
  const validation = read("src/core/save-validation.js");
  assert.match(
    validation,
    /\["1", "2", "3", "4", "8", "16", "32", "64"\]\.includes\(saved\.speed\)/,
  );
});

test("0.43.0 · kısayol yardımı yalnız iki hızı yazar", () => {
  const actions = read("src/app/actions.js");
  assert.match(
    actions,
    /Hız: 1× \(1 gün = 1 dakika\), 2× \(1 gün = 30 saniye\)/,
  );
  assert.doesNotMatch(actions, /32×, 64×/);
});
