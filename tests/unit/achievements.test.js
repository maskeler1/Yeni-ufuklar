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

function baseState(overrides = {}) {
  return {
    day: 1,
    money: 500,
    energy: 100,
    food: 100,
    science: 10,
    stability: 80,
    researched: [],
    achievements: [],
    regions: [
      { id: "capital", buildings: { industry: 0, power: 0, farm: 0, lab: 1 } },
      { id: "north", buildings: { industry: 0, power: 0, farm: 0, lab: 0 } },
      { id: "south", buildings: { industry: 0, power: 0, farm: 0, lab: 0 } },
    ],
    ...overrides,
  };
}

test("başarım tanımları eksiksiz ve benzersizdir", () => {
  assert.equal(data.achievements.length, 40); // 0.47.0: 7 geç oyun başarımı
  const ids = data.achievements.map((achievement) => achievement.id);
  assert.equal(new Set(ids).size, ids.length);

  for (const achievement of data.achievements) {
    // FAZ18: çift dilli içerik — her iki dil de dolu olmalı
    assert.equal(typeof achievement.title, "object");
    assert.equal(typeof achievement.description, "object");
    assert.ok(achievement.title.tr.length > 0);
    assert.ok(achievement.title.en.length > 0);
    assert.ok(achievement.description.tr.length > 0);
    assert.ok(achievement.description.en.length > 0);
    assert.equal(typeof achievement.icon, "string");
    assert.equal(typeof achievement.check, "function");
  }
  // FAZ11 kategori dağılımı: zorluk/gizli en azlarından zengin. Tek mod
  // kaldığı için mod başarımı yoktur (sandbox/survival başarımları emekli).
  const byCategory = (category) =>
    data.achievements.filter(
      (achievement) => achievement.category === category,
    );
  assert.equal(byCategory("mod").length, 0, "mod başarımı kalmadı");
  for (const id of data.retiredAchievements)
    assert.ok(!data.achievements.some((achievement) => achievement.id === id));
  assert.ok(byCategory("zorluk").length >= 3, "en az3 zorluk başarımı");
  const hidden = data.achievements.filter(
    (achievement) => achievement.hidden === true,
  );
  assert.ok(hidden.length >= 4, "en az4 gizli başarım");
  for (const achievement of hidden) {
    assert.equal(achievement.category, "gizli");
    assert.equal(typeof achievement.check, "function");
  }
});

test("değerlendirme motoru yeni açılan başarımları döndürür", () => {
  assert.deepEqual(
    [
      ...data.achievementEngine.evaluateAchievements(baseState(), {
        score: 100,
      }),
    ],
    [],
  );

  const early = baseState({ day: 5 });
  assert.deepEqual(
    [...data.achievementEngine.evaluateAchievements(early, { score: 100 })],
    ["ilk-gunler"],
  );

  const rich = baseState({ money: 16000, day: 5 }); // 0.47.0: eşik 15000
  assert.deepEqual(
    [
      ...data.achievementEngine.evaluateAchievements(rich, { score: 100 }),
    ].sort(),
    ["ilk-gunler", "zengin-hazine"],
  );
});

test("zaten açılmış başarımlar tekrar değerlendirilmez", () => {
  const state = baseState({
    day: 40,
    achievements: ["ilk-gunler", "yol-yarisi"],
  });
  assert.deepEqual(
    [...data.achievementEngine.evaluateAchievements(state, { score: 100 })],
    [],
  );
});

test("köklü devlet başarımı puana değil güne bağlıdır (zafer puanı yok)", () => {
  const state = baseState();
  assert.equal(
    data.achievementEngine
      .evaluateAchievements(state, { score: 100000 })
      .includes("kuresel-lider"),
    false,
  );
  const old = baseState({ day: 200 });
  assert.ok(
    data.achievementEngine
      .evaluateAchievements(old, {})
      .includes("kuresel-lider"),
  );
  assert.equal(
    data.achievements.some((a) => a.id === "challenge-ustasi"),
    false,
  );
});

test("bina sayımı bölgelerdeki yapıları toplar", () => {
  const state = baseState({
    regions: [
      { id: "capital", buildings: { industry: 8, power: 4, farm: 3, lab: 0 } }, // 0.47.0: 15 bina
      { id: "north", buildings: { industry: 0, power: 0, farm: 0, lab: 0 } },
      { id: "south", buildings: { industry: 0, power: 0, farm: 0, lab: 0 } },
    ],
  });
  assert.deepEqual(
    [...data.achievementEngine.evaluateAchievements(state, { score: 10 })],
    ["mimar"],
  );
});

test("bozuk durum ve bozuk başarım koşulları çökmez", () => {
  assert.deepEqual(
    [...data.achievementEngine.evaluateAchievements(null, {})],
    [],
  );
  assert.deepEqual(
    [...data.achievementEngine.evaluateAchievements("bozuk", {})],
    [],
  );

  const original = data.achievements[0].check;
  data.achievements[0].check = () => {
    throw new Error("patladı");
  };
  assert.deepEqual(
    [
      ...data.achievementEngine.evaluateAchievements(
        baseState({ day: 10 }),
        {},
      ),
    ],
    [],
  );
  data.achievements[0].check = original;
});

test("kayıt doğrulaması başarım alanını güvenli biçimde doğrular", () => {
  const saved = JSON.parse(readProjectFile("tests/fixtures/save-v1.json"));
  assert.equal(
    data.validateSave(saved),
    true,
    "başarımısız eski kayıt kabul edilmeli",
  );

  const valid = structuredClone(saved);
  valid.state.achievements = ["ilk-gunler", "mimar"];
  assert.equal(data.validateSave(valid), true);

  const unknown = structuredClone(saved);
  unknown.state.achievements = ["olmayan-basarim"];
  assert.equal(data.validateSave(unknown), false);

  const duplicate = structuredClone(saved);
  duplicate.state.achievements = ["mimar", "mimar"];
  assert.equal(data.validateSave(duplicate), false);

  const notArray = structuredClone(saved);
  notArray.state.achievements = "mimar";
  assert.equal(data.validateSave(notArray), false);

  const tooMany = structuredClone(saved);
  tooMany.state.achievements = data.achievements
    .map((achievement) => achievement.id)
    .concat(["fazla"]);
  assert.equal(data.validateSave(tooMany), false);

  const notString = structuredClone(saved);
  notString.state.achievements = [42];
  assert.equal(data.validateSave(notString), false);
});

test("arayüz başarım panelini ve sayaçını tanımlar", () => {
  const html = readProjectFile("index.html");
  assert.match(html, /id="achievement-list"/);
  assert.match(html, /id="achievement-count"/);
  const css = readProjectFile("styles.css");
  assert.match(css, /\.achievement-chip/);
});

test("oyun kodu başarımları değerlendirir, bildirir ve kaydeder", () => {
  const game = readGameBundle();
  assert.match(game, /function syncAchievements\(\)/);
  assert.match(game, /function renderAchievements\(\)/);
  assert.match(
    game,
    /evaluateAchievements\(state, \{ score: scoreFor\(state\) \}\)/,
  );
  assert.match(
    game,
    /state\.achievements = \[\.\.\.\(state\.achievements \?\? \[\]\), \.\.\.fresh\]/,
  );
  assert.match(
    game,
    /if \(!Array\.isArray\(state\.achievements\)\) state\.achievements = \[\];/,
  );
  const syncIndex = game.indexOf("function syncAchievements(");
  assert.ok(syncIndex > 0, "syncAchievements tanımlı olmalı");
});
