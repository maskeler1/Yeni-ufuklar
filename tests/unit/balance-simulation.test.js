"use strict";

// DENGE SİMÜLASYONU (sonsuz oyun)
//
// Gerçek oyun kodunu başsız (headless) yükler ve üç oyun tarzını otomatik
// oynar:
//
//   * iyi     — her gün yatırım + araştırma, isyanları çözer, politika yönetir
//   * orta    — ara sıra yatırım, ucuz araştırma
//   * pasif   — hiç yatırım/araştırma yapmaz, yalnız gün ilerler
//
// Oyun düz ve sonsuzdur: zafer, sıralama ya da dönem sonu yoktur. Bu testler
// ekonominin oynanabilir kaldığını ölçer:
//   1) İyi ve orta oyuncu 60. güne yenilmeden ulaşır.
//   2) Ulusal güç sırası iyi > orta > pasif (her tohumda).
//   3) İyi oyuncu 120. güne ayakta ulaşır ve ekonomisi büyür.
//   4) Diğer ülkelerin büyüme temposu yavaşlayan bir eğridir.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createSimulation } = require("../helpers/simulate.js");

const SEEDS = [1, 2, 3];
const DIFFICULTY = "normal";
const DAYS = 60;

function endless(seed, strategy, days = DAYS) {
  return createSimulation({
    strategy,
    difficulty: DIFFICULTY,
    mode: "endless",
    days,
    seed,
  }).final;
}

function readConfig() {
  const file = path.join(__dirname, "../../src/core/game-config.js");
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: file });
  return context.YeniUfuklarData.config;
}

test("sonsuz oyun · iyi ve orta oyuncu 60. güne yenilmeden ulaşır, sıra iyi > orta > pasif", () => {
  for (const seed of SEEDS) {
    const good = endless(seed, "good");
    const average = endless(seed, "average");
    const passive = endless(seed, "passive");

    assert.equal(good.day, DAYS, `tohum ${seed}: iyi oyuncu 60 güne ulaşmalı`);
    assert.equal(good.ended, false, `tohum ${seed}: iyi oyuncu yenilmemeli`);
    assert.equal(
      average.ended,
      false,
      `tohum ${seed}: orta oyuncu 60. güne ayakta ulaşmalı`,
    );
    assert.ok(
      good.score > average.score,
      `tohum ${seed}: iyi (${good.score}) > orta (${average.score})`,
    );
    assert.ok(
      average.score > passive.score,
      `tohum ${seed}: orta (${average.score}) > pasif (${passive.score})`,
    );
  }
});

test("sonsuz oyun · iyi oyuncu 120. güne ayakta ulaşır ve ekonomisi büyür", () => {
  const run = createSimulation({
    strategy: "good",
    difficulty: DIFFICULTY,
    mode: "endless",
    days: 120,
    seed: 1,
  });
  const start = run.samples[0];
  assert.equal(run.final.day, 120);
  assert.equal(run.final.ended, false);
  assert.ok(
    run.final.industry > start.industry,
    `sanayi büyümeli (${start.industry} → ${run.final.industry})`,
  );
  assert.ok(
    run.final.score > start.score * 2,
    `ulusal güç en az iki katına çıkmalı (${start.score} → ${run.final.score})`,
  );
});

test("sonsuz oyun · kazanma koşulu yok: oyun 60. günde de 120. günde de bitmez", () => {
  const sixty = endless(1, "good", 60);
  const later = endless(1, "good", 120);
  assert.equal(sixty.ended, false);
  assert.equal(later.ended, false);
  const cfg = readConfig();
  assert.equal(cfg.WINNING_SCORE, undefined, "zafer puanı kaldırıldı");
  assert.equal(cfg.DAY_LIMIT, undefined, "60 günlük dönem sınırı kaldırıldı");
});

test("diğer ülkelerin büyümesi yavaşlar (konkav tempo eğrisi)", () => {
  const cfg = readConfig();
  const days = [30, 60, 120, 300];
  const tempo = days.map((d) => cfg.rivalTempo(d));
  const old = days.map((d) => 1 + d / 300);
  for (let i = 0; i < tempo.length; i += 1) {
    assert.ok(
      tempo[i] < old[i],
      `tempo(${days[i]})=${tempo[i].toFixed(3)} eski doğrusaldan (${old[i].toFixed(3)}) düşük olmalı`,
    );
  }
  const steps = [];
  for (let d = 60; d <= 300; d += 60) {
    steps.push(cfg.rivalTempo(d + 60) - cfg.rivalTempo(d));
  }
  for (let i = 1; i < steps.length; i += 1) {
    assert.ok(steps[i] < steps[i - 1], `eğri yavaşlamalı: adım ${i}`);
  }
});
