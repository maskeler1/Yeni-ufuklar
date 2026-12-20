"use strict";

// Madde1 + Madde2 — DENGE SİMÜLASYONU
//
// Gerçek oyun kodunu başsız (headless) yükler, üç farklı oyun tarzını
// otomatik oynar ve sıralamayı ölçer:
//
//   * iyi     — her gün yatırım + araştırma, isyanları çözer, politika yönetir
//   * orta    — ara sıra yatırım, ucuz araştırma, politikayı zor yönetir
//   * pasif   — hiç yatırım/araştırma yapmaz, yalnız gün ilerler
//
// Kabul:
//   1)60. günde İYİ oyuncu 1. sırada (sonsuz modda gün tam60'ya ulaşır).
//   2)60. günde ORTA ve PASİF oyuncu 1. sırada DEĞİL.
//   3) Challenge modunda iyi oyuncu60 gün içinde zaferi yakalar; orta ve
//      pasif yakalamaz.
//   4) Puan sıralaması iyi > orta > pasif (her tohumda).
//   5) Rakip büyümesi yavaşlar:120. gündeki lider skoru, eski katlanan
//      eğrinin (~1.728) çok altında kalır ve tempo eğrisi konkavdır.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const SEEDS = [1, 2, 3];
const DIFFICULTY = "normal";
const DAYS = 60;

function endless(seed, strategy) {
  return createSimulation({
    strategy,
    difficulty: DIFFICULTY,
    mode: "endless",
    days: DAYS,
    seed,
  }).final;
}

function challenge(seed, strategy) {
  return createSimulation({
    strategy,
    difficulty: DIFFICULTY,
    mode: "challenge",
    days: DAYS,
    seed,
  }).final;
}

// Zafer: dönem bitti ve oyuncu 1. sırada (erken zafer = puan eşiği + 1. sıra,
// dönem sonu zaferi = 60. günde 1. sıra).
function didWin(entry) {
  return Boolean(entry.ended) && entry.rank === 1;
}

test("Madde1 —60. günde iyi oyuncu1. sırada, orta ve pasif değil", () => {
  for (const seed of SEEDS) {
    const good = endless(seed, "good");
    const average = endless(seed, "average");
    const passive = endless(seed, "passive");

    assert.equal(good.day, DAYS, `tohum ${seed}: iyi oyuncu60 güne ulaşmalı`);
    assert.equal(
      good.rank,
      1,
      `tohum ${seed}: iyi oyuncu60. günde1. sırada olmalı (puan ${good.score})`,
    );
    assert.ok(
      average.rank > 1,
      `tohum ${seed}: orta oyuncu60. günde1. sırada olmamalı (sıra ${average.rank}, puan ${average.score})`,
    );
    assert.ok(
      passive.rank > 1,
      `tohum ${seed}: pasif oyuncu60. günde1. sırada olmamalı (sıra ${passive.rank}, puan ${passive.score})`,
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

test("Madde1 — challenge modunda iyi oyuncu kazanır, orta ve pasif kazanamaz", () => {
  for (const seed of SEEDS) {
    const good = challenge(seed, "good");
    const average = challenge(seed, "average");
    const passive = challenge(seed, "passive");

    assert.ok(
      didWin(good),
      `tohum ${seed}: iyi oyuncu60 gün içinde zaferi kazanmalı (gün ${good.day}, puan ${good.score}, sıra ${good.rank}, ended=${good.ended})`,
    );
    assert.ok(
      good.day <= DAYS,
      `tohum ${seed}: zafer60. günden önce gelmeli (gün ${good.day})`,
    );
    assert.ok(
      !didWin(average),
      `tohum ${seed}: orta oyuncu kazanmamalı (gün ${average.day}, puan ${average.score}, sıra ${average.rank})`,
    );
    assert.ok(
      !didWin(passive),
      `tohum ${seed}: pasif oyuncu kazanmamalı (gün ${passive.day}, puan ${passive.score}, sıra ${passive.rank})`,
    );
    assert.ok(
      passive.rank > 1,
      `tohum ${seed}: pasif oyuncu challenge'da1. sırada olmamalı`,
    );
  }
});

// Yalnız yapılandırma dosyasını yükle (tam oyun gerekmez).
function readConfig() {
  const fs = require("node:fs");
  const path = require("node:path");
  const vm = require("node:vm");
  const file = path.join(__dirname, "../../src/core/game-config.js");
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: file });
  return context.YeniUfuklarData.config;
}

test("Madde2 — rakip büyümesi yavaşlar ve katlanan eski eğrinin çok altında kalır", () => {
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
  // Yavaşlama: eşit60 günlük dilimlerdeki artış azalıyor (konkav eğri).
  const steps = [];
  for (let d = 60; d <= 300; d += 60) {
    steps.push(cfg.rivalTempo(d + 60) - cfg.rivalTempo(d));
  }
  for (let i = 1; i < steps.length; i += 1) {
    assert.ok(
      steps[i] < steps[i - 1],
      `eğri yavaşlamalı: adım ${i} (${steps[i].toFixed(4)}) >= adım ${i - 1} (${steps[i - 1].toFixed(4)})`,
    );
  }

  // Empirik:120 günlük iyi oyunda lider rakip, eski katlanan eğrinin
  // çok altında kalmalı (eski ölçüm: Almanya ~1.728 puan).
  const run = createSimulation({
    strategy: "good",
    difficulty: DIFFICULTY,
    mode: "endless",
    days: 120,
    seed: 1,
  });
  const ranking = JSON.parse(
    run.sim.read(
      "JSON.stringify(getRanking().map(e => ({ name: e.name, score: e.score, player: e.isPlayer })))",
    ),
  );
  const topRival = ranking
    .filter((entry) => !entry.player)
    .reduce((best, entry) => (entry.score > best.score ? entry : best));
  assert.ok(
    topRival.score < 1200,
    `120. günde en güçlü rakip ${topRival.name} ${topRival.score} puan; katlanan eski eğri (~1.728) çok üzerinde kalmamalı`,
  );
  assert.equal(ranking[0].player, true, "iyi oyuncu120. günde de lider");
  assert.ok(
    run.final.score > topRival.score,
    "iyi oyuncu lider rakibi geçebilmeli (sonsuz mod hedefi)",
  );
});

// Madde-A — Challenge fazla kolaydı: iyi oyuncu 220 puanlık eşikle 13-16. günde
// kazanıyordu. Zafer dönemin sonuna yakın gelmeli; erken bitiş yalnız gerçekten
// güçlü bir ulusa (WINNING_SCORE) ve 1. sıraya bağlı.
test("Madde-A — challenge zaferi dönemin sonuna yakın gelir", () => {
  const cfg = readConfig();
  assert.ok(
    cfg.WINNING_SCORE >= 800,
    `zafer puanı (${cfg.WINNING_SCORE}) iyi oyuncunun erken kazanmasını engelleyecek kadar yüksek olmalı`,
  );
  for (const seed of SEEDS) {
    const good = challenge(seed, "good");
    assert.ok(didWin(good), `tohum ${seed}: iyi oyuncu kazanmalı`);
    assert.ok(
      good.day >= 40,
      `tohum ${seed}: iyi oyuncu zaferi 40. günden önce almamalı (gün ${good.day}, puan ${good.score})`,
    );
    assert.ok(
      good.score >= cfg.WINNING_SCORE || good.day === DAYS,
      `tohum ${seed}: zafer ya eşikle ya da dönem sonunda gelmeli (gün ${good.day}, puan ${good.score})`,
    );
  }
});
