"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { readGameBundle } = require("../helpers/source");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/data/countries.js",
  "src/data/projects.js",
  "src/data/research.js",
  "src/data/regions.js",
  "src/data/random-events.js",
  "src/data/achievements.js",
  "src/core/game-config.js",
  "src/core/rival-ai.js",
  "src/core/history.js",
  "src/core/achievements.js",
  "src/core/shortcuts.js",
  "src/core/advisor.js",
  "src/core/save-validation.js",
];

function readProjectFile(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function loadData() {
  const context = vm.createContext({});
  for (const file of dataFiles) {
    vm.runInContext(readProjectFile(file), context, { filename: file });
  }
  return context.YeniUfuklarData;
}

const data = loadData();

function healthyState(overrides = {}) {
  return {
    day: 10,
    money: 600,
    energy: 120,
    food: 150,
    science: 40,
    stability: 75,
    labs: 1,
    ended: false,
    diplomacy: [
      {
        countryId: "abd",
        relation: 60,
        trade: false,
        pact: false,
        alliance: false,
      },
    ],
    ...overrides,
  };
}

test("danışman durum olmadan öneri döndürmez", () => {
  assert.equal(data.advisor.getAdvisorTip(null), null);
  assert.equal(data.advisor.getAdvisorTip(undefined), null);
  assert.equal(data.advisor.getAdvisorTip("bozuk"), null);
});

test("kritik gıda önerisi diğer tüm önerileri önceliklendirir", () => {
  const tip = data.advisor.getAdvisorTip(
    healthyState({ food: 5, money: 50, stability: 30 }),
  );
  assert.equal(tip.id, "kritik-gida");
  assert.equal(tip.icon, "✳");
  assert.ok(tip.title.length > 0);
  assert.ok(tip.detail.length > 20);
});

test("ilk üç gün yeni oyuncuya adım adım rehberlik verir", () => {
  assert.equal(
    data.advisor.getAdvisorTip(healthyState({ day: 1 })).id,
    "rookie-1",
  );
  assert.equal(
    data.advisor.getAdvisorTip(healthyState({ day: 2 })).id,
    "rookie-2",
  );
  assert.equal(
    data.advisor.getAdvisorTip(healthyState({ day: 3 })).id,
    "rookie-3",
  );
  const day1Tip = data.advisor.getAdvisorTip(healthyState({ day: 1 }));
  assert.ok(
    day1Tip.detail.includes("yatırım"),
    "1. gün ipucu yatırımı anlatmalı",
  );
  // Kritik durumlar rehberlikten önce gelir
  assert.equal(
    data.advisor.getAdvisorTip(healthyState({ day: 1, food: 5 })).id,
    "kritik-gida",
  );
});

test("kurulum ekranı sonsuz oyunu açıklar (zafer hedefi yok)", () => {
  const html = readProjectFile("index.html");
  assert.match(
    html,
    /Sonsuz oyun · İstersen kişisel bir hedef seç, oyun yine sürer/,
  ); // 0.44.0
  assert.doesNotMatch(html, /Hedef: 1000 güç puanı/);
});

test("yüksek basım enflasyonu ve düşük istikrar sırayla devreye girer", () => {
  data.centralBank = { printBoost: (state) => state.printBoost ?? 0 };
  const inflationTip = data.advisor.getAdvisorTip(
    healthyState({ food: 150, printBoost: 40 }),
  );
  assert.equal(inflationTip.id, "yuksek-enflasyon");

  const stabilityTip = data.advisor.getAdvisorTip(
    healthyState({ food: 150, printBoost: 0, stability: 35 }),
  );
  assert.equal(stabilityTip.id, "dusuk-istikrar");
  delete data.centralBank;
});

test("biten dönem için kapanış önerisi verilir", () => {
  const tip = data.advisor.getAdvisorTip(
    healthyState({ ended: true, food: 5 }),
  );
  assert.equal(tip.id, "donem-bitti");
});

test("dengeli durumda sıradaki en iyi öneri verilir", () => {
  const withTrade = {
    ...healthyState(),
    diplomacy: [
      {
        countryId: "abd",
        relation: 60,
        trade: true,
        pact: false,
        alliance: false,
      },
    ],
  };

  const tradeTip = data.advisor.getAdvisorTip(healthyState());
  assert.equal(tradeTip.id, "ticaret-firsati");

  const labTip = data.advisor.getAdvisorTip(withTrade);
  assert.equal(labTip.id, "arastirma-merkezi");

  const industryTip = data.advisor.getAdvisorTip({
    ...withTrade,
    money: 900,
    energy: 200,
    labs: 4,
  });
  assert.equal(industryTip.id, "sanayi-yatirimi");

  const calm = data.advisor.getAdvisorTip({
    ...withTrade,
    money: 150,
    energy: 50,
    labs: 4,
    science: 20,
    stability: 90,
  });
  assert.equal(calm.id, "rotada");
});

test("eksik veya bozuk durum alanları danışmanı çökertmez", () => {
  assert.doesNotThrow(() => data.advisor.getAdvisorTip({}));
  assert.doesNotThrow(() =>
    data.advisor.getAdvisorTip({ food: "bozuk", diplomacy: null }),
  );
  const tip = data.advisor.getAdvisorTip({
    food: 300,
    energy: 300,
    stability: 300,
  });
  assert.equal(typeof tip, "object");
  assert.notEqual(tip, null);
});

test("arayüz danışman panelini tanımlar", () => {
  const html = readProjectFile("index.html");
  assert.match(html, /id="advisor-tip"/);
  assert.match(html, /STRATEJİ DANIŞMANI/);
  const css = readProjectFile("styles.css");
  assert.match(css, /\.advisor-card/);
});

test("oyun kodu danışmanı render akışına bağlar", () => {
  const game = readGameBundle();
  assert.match(game, /function renderAdvisor\(\)/);
  assert.match(game, /getAdvisorTip\(state, \{ score:/);
  assert.match(game, /escapeHtml\(i18nApiPick\(tip\.title\)\)/);
  assert.match(game, /escapeHtml\(i18nApiPick\(tip\.detail\)\)/);
  assert.match(game, /renderAdvisor\(\);/);
});

test("0.26.0 · gergin ilişki, boş bakanlık ve mega proje önerileri", () => {
  const base = {
    ...healthyState(),
    day: 120,
    diplomacy: [{ countryId: "abd", relation: 20, trade: true }],
  };
  assert.equal(data.advisor.getAdvisorTip(base).id, "iliski-gergin");
  const calm = {
    ...base,
    diplomacy: [{ countryId: "abd", relation: 70, trade: true }],
    cabinet: { appointed: { icisleri: "x" } },
  };
  assert.equal(data.advisor.getAdvisorTip(calm).id, "bakan-bos");
});
