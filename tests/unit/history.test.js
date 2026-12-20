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
  "src/core/game-config.js",
  "src/core/rival-ai.js",
  "src/core/history.js",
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

test("tarihçe araçları yapılandırmasını tanımlar", () => {
  assert.equal(data.history.HISTORY_LIMIT, 120); // son 120 gün halkası
  assert.deepEqual([...data.history.HISTORY_RESOURCE_KEYS].slice(0, 3), [
    "money",
    "food",
    "science",
  ]);
  assert.ok(!data.history.HISTORY_RESOURCE_KEYS.includes("energy"));
  assert.equal(typeof data.history.createHistoryEntry, "function");
  assert.equal(typeof data.history.pushHistory, "function");
  assert.equal(typeof data.history.historySeries, "function");
  assert.equal(typeof data.history.sparklinePoints, "function");
});

test("tarihçe girdisi oyun durumundan doğru alanları türetir", () => {
  const state = {
    day: 7,
    money: 940,
    energy: 120,
    food: 150,
    science: 45,
    stability: 82,
  };
  const entry = data.history.createHistoryEntry(state, 133);
  assert.deepEqual(
    { ...entry },
    {
      day: 7,
      money: 940,
      food: 150,
      science: 45,
      stability: 82,
      score: 133,
    },
  );
});

test("tarihçe sınırı aşıldığında en eski kayıt düşer", () => {
  const limit = data.history.HISTORY_LIMIT;
  const history = [];
  for (let day = 1; day <= limit + 5; day += 1) {
    data.history.pushHistory(
      history,
      data.history.createHistoryEntry(
        { day, money: day, energy: 0, food: 0, science: 0, stability: 50 },
        day,
      ),
    );
  }
  assert.equal(history.length, limit);
  assert.equal(history[0].day, 6);
  assert.equal(history[history.length - 1].day, limit + 5);
});

test("tarihçe serisi yalnızca istenen anahtarın geçerli sayılarını döndürür", () => {
  const history = [
    {
      day: 1,
      money: 100,
      energy: "bozuk",
      food: 20,
      science: 5,
      stability: 70,
      score: 40,
    },
    {
      day: 2,
      money: 120,
      energy: null,
      food: 22,
      science: 6,
      stability: 71,
      score: 44,
    },
    {
      day: 3,
      money: 140,
      energy: 90,
      food: 24,
      science: 7,
      stability: 72,
      score: 48,
    },
  ];
  assert.deepEqual(
    data.history.historySeries(history, "money"),
    [100, 120, 140],
  );
  // Eski kayıtlardaki enerji serisi yok sayılır (1. aşamada kalktı).
  assert.deepEqual([...data.history.historySeries(history, "energy")], []);
  assert.deepEqual([...data.history.historySeries(history, "bilinmeyen")], []);
  assert.deepEqual([...data.history.historySeries(null, "money")], []);
});

test("sparkline noktaları verilen kutuya sığar", () => {
  const points = data.history.sparklinePoints([10, 20, 30], 200, 50);
  const pairs = points.split(" ").map((pair) => pair.split(",").map(Number));
  assert.equal(pairs.length, 3);
  for (const [x, y] of pairs) {
    assert.equal(Number.isFinite(x), true);
    assert.equal(Number.isFinite(y), true);
    assert.ok(x >= 0 && x <= 200, `x=${x} sınırlar içinde olmalı`);
    assert.ok(y >= 0 && y <= 50, `y=${y} sınırlar içinde olmalı`);
  }
  assert.equal(data.history.sparklinePoints([], 200, 50), "");
  assert.equal(data.history.sparklinePoints([42], 200, 50), "0,25.0 200,25.0");
});

test("düz seri sparkline yatay çizgi üretir", () => {
  const points = data.history.sparklinePoints([5, 5, 5], 100, 40).split(" ");
  assert.equal(points.length, 3);
  for (const pair of points) {
    assert.equal(pair.split(",")[1], "20.0");
  }
});

test("tarayıcı betikleri tarihçe modülünü oyun kodundan önce yükler", () => {
  const html = readProjectFile("index.html");
  const scriptPaths = [
    ...html.matchAll(/<script\s+src="([^"]+)"\s+defer><\/script>/g),
  ].map((match) => match[1]);
  const historyIndex = scriptPaths.indexOf("src/core/history.js");
  const gameIndex = scriptPaths.indexOf("src/app/core.js");
  assert.ok(historyIndex >= 0, "tarihçe modülü sayfada yükleniyor");
  assert.ok(
    historyIndex < gameIndex,
    "tarihçe modülü game.js'den önce yüklenmeli",
  );
  for (const file of dataFiles) {
    assert.ok(scriptPaths.includes(file), `${file} sayfada yükleniyor`);
  }
});

test("oyun kodu tarihçeyi günlük ilerleme ve kayıt akışına bağlar", () => {
  const game = readGameBundle();
  assert.match(game, /state\.history = pushHistory\(/);
  assert.match(game, /createHistoryEntry\(state, scoreFor\(state\)\)/);
  assert.match(game, /function renderHistory\(\)/);
  assert.match(game, /historySeries\(state\.history/);
  assert.match(game, /sparklinePoints\(series, 220, 54\)/);
  assert.match(
    game,
    /if \(!Array\.isArray\(state\.history\)\) state\.history = \[\];/,
  );
});

test("geçmiş kayıtları içeren arayüz paneli vardır", () => {
  const html = readProjectFile("index.html");
  assert.match(html, /id="history-list"/);
  assert.match(html, /id="history-count"/);
  const css = readProjectFile("styles.css");
  assert.match(css, /\.history-row/);
  assert.match(css, /\.history-spark/);
});

test("kayıt doğrulaması bozuk tarihçe alanlarını reddeder", () => {
  const saved = JSON.parse(readProjectFile("tests/fixtures/save-v1.json"));

  assert.equal(
    data.validateSave(saved),
    true,
    "tarihçesiz eski kayıt kabul edilmeli",
  );

  const goodEntry = {
    day: 3,
    money: 100,
    energy: 10,
    food: 10,
    science: 5,
    stability: 70,
    score: 40,
  };
  const withHistory = structuredClone(saved);
  withHistory.state.history = [goodEntry];
  assert.equal(data.validateSave(withHistory), true);

  const nanHistory = structuredClone(saved);
  nanHistory.state.history = [{ ...goodEntry, money: NaN }];
  assert.equal(data.validateSave(nanHistory), false);

  const badDay = structuredClone(saved);
  badDay.state.history = [
    { ...goodEntry, day: data.config.ENDLESS_DAY_CAP + 1 },
  ];
  assert.equal(data.validateSave(badDay), false);

  const oversized = structuredClone(saved);
  oversized.state.history = Array.from(
    { length: data.history.HISTORY_LIMIT + 1 },
    (_, index) => ({ ...goodEntry, day: index + 1 }),
  );
  assert.equal(data.validateSave(oversized), false);

  const notArray = structuredClone(saved);
  notArray.state.history = { day: 1 };
  assert.equal(data.validateSave(notArray), false);

  const badStability = structuredClone(saved);
  badStability.state.history = [{ ...goodEntry, stability: 150 }];
  assert.equal(data.validateSave(badStability), false);
});
