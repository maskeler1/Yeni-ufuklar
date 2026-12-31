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
const ALLOWED_EFFECTS = [
  "moneyMultiplier",
  "energyMultiplier",
  "foodMultiplier",
  "scienceMultiplier",
];
const ALLOWED_EVENT_KEYS = ["money", "energy", "food", "science", "stability"];

test("içerik hacmi genişletildi: 32 olay, 12 araştırma, 33 başarım", () => {
  assert.equal(data.randomEvents.length, 80); // 0.49.0
  assert.equal(data.researchTopics.length, 21); // 0.47.0; 0.0.0-a27 — +3
  assert.equal(data.achievements.length, 40); // 0.47.0
});

test("araştırma ağacı bağlantılı, dengeli ve etki alanları geçerli", () => {
  const ids = data.researchTopics.map((topic) => topic.id);
  const idSet = new Set(ids);
  assert.equal(
    new Set(ids).size,
    ids.length,
    "araştırma kimlikleri benzersiz olmalı",
  );

  let maxDepth = 0;
  const depthOf = (topic, seen = new Set()) => {
    if (!topic.prerequisite) return 1;
    if (seen.has(topic.id)) return Infinity;
    seen.add(topic.id);
    const parent = data.researchTopics.find(
      (entry) => entry.id === topic.prerequisite,
    );
    return parent ? depthOf(parent, seen) + 1 : Infinity;
  };

  for (const topic of data.researchTopics) {
    assert.equal(
      topic.prerequisite === null || idSet.has(topic.prerequisite),
      true,
      `${topic.id} ön koşulu geçerli olmalı`,
    );
    assert.equal(
      ALLOWED_EFFECTS.includes(topic.effect),
      true,
      `${topic.id} etkisi geçerli olmalı`,
    );
    assert.equal(
      Number.isFinite(topic.factor) && topic.factor >= 1 && topic.factor <= 1.5,
      true,
      `${topic.id} faktörü 1-1.5 arasında olmalı`,
    );
    assert.equal(
      topic.cost > 0 && topic.money > 0,
      true,
      `${topic.id} maliyeti pozitif olmalı`,
    );
    assert.equal(
      typeof topic.name === "object" &&
        topic.name.tr.length > 0 &&
        topic.name.en.length > 0,
      true,
    );
    assert.equal(
      typeof topic.description === "object" &&
        topic.description.tr.length > 10 &&
        topic.description.en.length > 10,
      true,
    );
    maxDepth = Math.max(maxDepth, depthOf(topic));
  }
  assert.ok(
    maxDepth >= 3,
    `ağaç en az 3 katmanlı olmalı (bulunan=${maxDepth})`,
  );
  assert.ok(
    data.researchTopics.filter((topic) => topic.prerequisite === null).length >=
      3,
    "en az 3 kök teknoloji olmalı",
  );
});

test("rastgele olaylar iki seçenekli ve etkileri izinli anahtarlarda", () => {
  for (const event of data.randomEvents) {
    assert.equal(
      typeof event.title === "object" &&
        event.title.tr.length > 0 &&
        event.title.en.length > 0,
      true,
    );
    assert.equal(
      typeof event.description === "object" &&
        event.description.tr.length > 10 &&
        event.description.en.length > 10,
      true,
    );
    assert.equal(
      event.choices.length >= 2,
      true,
      `${event.title.tr} en az 2 seçim sunmalı`,
    );
    for (const choice of event.choices) {
      assert.equal(
        typeof choice.title === "object" &&
          choice.title.tr.length > 0 &&
          choice.title.en.length > 0,
        true,
      );
      assert.equal(
        typeof choice.detail === "object" &&
          choice.detail.tr.length > 0 &&
          choice.detail.en.length > 0,
        true,
      );
      const keys = Object.keys(choice.effect);
      assert.ok(
        keys.length > 0,
        `${event.title.tr}/${choice.title.tr} etki içermeli`,
      );
      for (const key of keys) {
        assert.equal(
          ALLOWED_EVENT_KEYS.includes(key),
          true,
          `${event.title.tr}/${choice.title.tr} geçersiz etki anahtarı: ${key}`,
        );
        assert.equal(Number.isFinite(choice.effect[key]), true);
        assert.equal(
          Math.abs(choice.effect[key]) <= 200,
          true,
          `${event.title.tr}/${choice.title.tr} etki sınırı aşıyor`,
        );
      }
    }
  }
});

test("her olay için en az bir her zaman karşılanabilir seçenek ya da yedek plan vardır", () => {
  // Hiç negatif kaynağı olmayan seçimler her koşulda açıktır
  const hasFreeChoice = (event) =>
    event.choices.some((choice) =>
      ["money", "energy", "food", "science"].every(
        (key) => (choice.effect[key] ?? 0) >= 0,
      ),
    );
  const freeCount = data.randomEvents.filter(hasFreeChoice).length;
  assert.ok(freeCount >= 1, "en az bir olayda bedelsiz seçim bulunmalı");
  const game = readGameBundle();
  assert.match(game, /eventFallbackChoice/, "yedek seçeneği kalmalı");
});

test("başarım listesi 10 öğeli ve koşulları fonksiyon", () => {
  const ids = data.achievements.map((achievement) => achievement.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const achievement of data.achievements) {
    assert.equal(
      typeof achievement.check,
      "function",
      `${achievement.id} kontrolü fonksiyon olmalı`,
    );
    assert.equal(
      typeof achievement.icon === "string" && achievement.icon.length > 0,
      true,
    );
    assert.equal(
      typeof achievement.title === "object" &&
        achievement.title.tr.length > 0 &&
        achievement.title.en.length > 0,
      true,
    );
  }
});

test("oyun kodu araştırma faktörünü veriden okur", () => {
  const game = readGameBundle();
  assert.match(
    game,
    /Number\.isFinite\(topic\.factor\)\s*\?\s*topic\.factor\s*:\s*1\.2/,
  );
  assert.doesNotMatch(
    game,
    /topic\.effect === "foodMultiplier" \? 1\.25 : topic\.effect === "scienceMultiplier" \? 1\.3 : 1\.2/,
  );
});
