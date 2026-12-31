"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

function loadData() {
  const context = { globalThis: {} };
  context.globalThis = context;
  vm.createContext(context);
  for (const file of [
    "src/data/random-events.js",
    "src/data/research.js",
    "src/data/projects.js",
  ]) {
    vm.runInContext(read(file), context, { filename: file });
  }
  return context.YeniUfuklarData;
}

const data = loadData();
const actions = read("src/app/actions.js");

test("madde6 · rastgele olay sayısı 80 (16 → 32 → 48 → 0.49.0: 80)", () => {
  assert.equal(data.randomEvents.length, 80);
  const tr = data.randomEvents.map((e) => e.title.tr);
  const en = data.randomEvents.map((e) => e.title.en);
  assert.equal(new Set(tr).size, 80, "TR başlıklar benzersiz");
  assert.equal(new Set(en).size, 80, "EN başlıklar benzersiz");
  for (const event of data.randomEvents) {
    assert.ok(event.choices.length >= 2, event.title.tr);
    assert.ok(event.description.tr.length > 10, event.title.tr);
    assert.ok(event.description.en.length > 10, event.title.tr);
    for (const choice of event.choices) {
      for (const [key, value] of Object.entries(choice.effect)) {
        assert.ok(
          ["money", "energy", "food", "science", "stability"].includes(key),
          key,
        );
        assert.ok(Math.abs(value) <= 200, `${choice.title.tr}/${key}`);
      }
    }
  }
});

test("madde6 · aynı olay kısa aralıkta tekrar etmiyor", () => {
  assert.match(actions, /const RECENT_EVENT_MEMORY = 12/);
  assert.match(actions, /let recentEventTitles = \[\]/);
  assert.match(
    actions,
    /eligible\.filter\(\s*\(entry\) => !recentEventTitles\.includes\(entry\.title\.tr\),\s*\)/,
  );
  assert.match(
    actions,
    /recentEventTitles = \[picked\.title\.tr, \.\.\.recentEventTitles\]\.slice\(/,
  );
  // Oyun başında ve kayıt yüklenince bellek sıfırlanır
  assert.equal(
    (actions.match(/resetRecentEvents\(\);/g) || []).length >= 2,
    true,
  );
});

test("madde6 · yeni araştırma seçenekleri eklendi (10 → 12)", () => {
  assert.equal(data.researchTopics.length, 21); // 0.47.0: +6 çağ konusu; 0.0.0-a27 — +3 Yapay zekâ çağı
  const ids = data.researchTopics.map((t) => t.id);
  assert.ok(ids.includes("quantum"), "quantum");
  assert.ok(ids.includes("blue-economy"), "blue-economy");
  assert.equal(new Set(ids).size, ids.length, "kimlikler benzersiz");
  for (const topic of data.researchTopics) {
    assert.ok(topic.prerequisite === null || ids.includes(topic.prerequisite));
    assert.ok(topic.cost > 0 && topic.money > 0, topic.id);
    assert.ok(topic.factor >= 1 && topic.factor <= 1.5, topic.id);
    assert.ok(
      [
        "moneyMultiplier",
        "energyMultiplier",
        "foodMultiplier",
        "scienceMultiplier",
      ].includes(topic.effect),
      topic.id,
    );
  }
});

test("madde6 · yeni yatırım türleri eklendi (4 → 6)", () => {
  assert.deepEqual(Object.keys(data.projects).sort(), [
    "datacenter",
    "farm",
    "industry",
    "lab",
    "port",
    "power",
    "satellite",
    // 0.0.0-a27 — Ö27: Yapay zekâ çağının yatırımı.
    "smartfactory",
    "tech",
  ]);
  const state = { industry: 0, power: 0, farms: 0, labs: 0 };
  // 0.29.0: çağ yatırımları (veri merkezi, uydu üssü) ayrıca sınanır.
  for (const project of Object.values(data.projects))
    if (!project.era) project.apply(state);
  assert.deepEqual(state, {
    industry: 1,
    power: 1,
    farms: 1,
    labs: 1,
    tech: 1,
    // 0.91.0 — V7: yatırımdan gelen teknolojinin günü (90 günde bir).
    investTechDay: 1,
    money: 90,
    // 0.83.0 — limanın istikrarı invest()'te haftada bir verilir.
  });
});

test("madde6 · yeni yatırım tuşları sayfada ve eski kayıtta güvenli", () => {
  const html = read("index.html");
  assert.match(html, /data-project="tech"/);
  assert.match(html, /data-project="port"/);
  // Eski kayıtta buildings.tech/port yok →0'dan sayılır
  assert.match(
    actions,
    /region\.buildings\[projectId\] = \(region\.buildings\[projectId\] \|\| 0\) \+ 1/,
  );
  assert.match(actions, /tech: 0,/);
  assert.match(actions, /port: 0,/);
});
