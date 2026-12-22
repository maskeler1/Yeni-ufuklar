"use strict";

// FAZ C15 — Rakip yapay zekâ birim testleri: kişilik kümeleri, kişilik
// önyargısı, proje seçimi ve zorluk profilleri.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/rival-ai.js"];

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
const AI = data.rivalAI;

function rival(over = {}) {
  return {
    id: "abd",
    money: 900,
    energy: 120,
    food: 150,
    science: 20,
    industry: 4,
    power: 3,
    farms: 3,
    labs: 2,
    tech: 3,
    stability: 75,
    personality: "aggressive",
    ...over,
  };
}

test("kişilik listesi ve etiketleri tanımlı", () => {
  assert.ok(Array.isArray(AI.personalities));
  assert.ok(AI.personalities.length >= 3);
  for (const p of AI.personalities) {
    assert.ok(AI.personalityLabels[p], `etiket yok: ${p}`);
    assert.ok(AI.personalityIcons[p], `ikon yok: ${p}`);
  }
  assert.ok(AI.profiles.easy && AI.profiles.normal && AI.profiles.hard);
});

test("personalityFor indeksi güvenli biçimde sarar", () => {
  const first = AI.personalityFor(0);
  assert.equal(AI.personalityFor(0), first);
  // Negatif / NaN / taşma indeksleri çökmez
  assert.ok(AI.personalities.includes(AI.personalityFor(-1)));
  assert.ok(AI.personalities.includes(AI.personalityFor(NaN)));
  assert.ok(
    AI.personalities.includes(
      AI.personalityFor(AI.personalities.length * 3 + 1),
    ),
  );
});

test("applyPersonalityBias kişiliğe göre önceliği değiştirir", () => {
  const options = [
    { id: "power", priority: 10 },
    { id: "industry", priority: 10 },
    { id: "lab", priority: 10 },
    { id: "farm", priority: 10 },
  ];

  const aggressive = AI.applyPersonalityBias(
    rival({ personality: "aggressive" }),
    options,
  );
  assert.equal(aggressive.find((o) => o.id === "power").priority, 28);
  assert.equal(aggressive.find((o) => o.id === "industry").priority, 28);
  assert.equal(aggressive.find((o) => o.id === "lab").priority, 10);

  const tech = AI.applyPersonalityBias(rival({ personality: "tech" }), options);
  assert.equal(tech.find((o) => o.id === "lab").priority, 28);
  assert.equal(tech.find((o) => o.id === "power").priority, 10);

  const diplomatic = AI.applyPersonalityBias(
    rival({ personality: "diplomatic" }),
    options,
  );
  assert.equal(diplomatic.find((o) => "industry" === o.id).priority, 18);
  assert.equal(diplomatic.find((o) => o.id === "power").priority, 10);

  // Bilinmeyen kişilik → değişiklik yok
  const none = AI.applyPersonalityBias(rival({ personality: "yok" }), options);
  assert.deepEqual(
    none.map((o) => o.priority),
    [10, 10, 10, 10],
  );
  // Girdi bozulmaz (orijinal öncelik korunur)
  assert.equal(options[0].priority, 10);
});

test("chooseProject kaynak yeterliliğine göre proje döndürür", () => {
  const rich = AI.chooseProject(rival({ money: 900 }), "normal");
  assert.ok(rich, "zengin rakip proje seçemiyor");
  assert.equal(typeof rich.id, "string");
  assert.ok(Number.isFinite(rich.money));
  assert.equal(rich.energy, undefined, "projeler enerji istemez");

  // Parasız rakip proje seçemez
  const poor = AI.chooseProject(rival({ money: 0 }), "normal");
  assert.equal(poor, null);
});

test("chooseProject bilinmeyen zorlukta normal profiline düşer", () => {
  const a = AI.chooseProject(rival({ money: 900 }), "deluxe");
  const b = AI.chooseProject(rival({ money: 900 }), "normal");
  assert.ok(a && b);
  assert.equal(a.id, b.id);
});

test("zorluk profilleri tutarlı", () => {
  // Kolay → yüksek rezerv, seyrek karar; zor → düşük rezerv, sık karar
  assert.ok(AI.profiles.easy.foodReserve < AI.profiles.normal.foodReserve);
  assert.ok(AI.profiles.hard.foodReserve > AI.profiles.normal.foodReserve);
  assert.ok(
    AI.profiles.easy.decisionInterval > AI.profiles.normal.decisionInterval,
  );
  assert.ok(
    AI.profiles.hard.decisionInterval < AI.profiles.normal.decisionInterval,
  );
  for (const profile of Object.values(AI.profiles)) {
    assert.equal(profile.reserve, undefined, "enerji rezervi kalktı");
    assert.ok(Number.isFinite(profile.foodReserve) && profile.foodReserve > 0);
    assert.ok(
      Number.isFinite(profile.decisionInterval) &&
        profile.decisionInterval >= 1,
    );
  }
});

test("0.17.0 · rakip artan tesis fiyatını öder (costOf)", () => {
  const r = rival({ money: 300, industry: 1, labs: 6 });
  // Taban fiyatta sanayi (240) alınabilir.
  assert.equal(AI.chooseProject(r, "normal").id, "industry");
  // Fiyat 2 katına çıkınca 300 yetmez; en öncelikli alınabilir başka tesis seçilir.
  const pick = AI.chooseProject(r, "normal", (id, base) => base * 2);
  assert.ok(!pick || pick.money <= 300, JSON.stringify(pick));
  assert.notEqual(pick?.id, "industry");
  if (pick) assert.equal(pick.money % 2, 0);
});

test("0.17.0 · rakip hazinesi günlük gelirin 120 katıyla sınırlı", () => {
  const actions = readProjectFile("src/app/actions.js");
  assert.match(actions, /const RIVAL_RESERVE_DAYS = 120;/);
  assert.match(
    actions,
    /if \(rival\.money > reserveCap\) rival\.money = reserveCap;/,
  );
  assert.match(
    actions,
    /projectCostMultiplier\(\s*builtCount\(rival, id\),?\s*\)/,
  );
});

test("0.18.0 · rakip karar aralığı tesis sayısıyla uzar", () => {
  // İlk 20 tesise kadar tempo aynı.
  assert.equal(
    AI.decisionSlowdown(rival({ industry: 5, power: 5, farms: 5, labs: 5 })),
    1,
  );
  // 60 tesiste aralık 5 katı: yılda ~100 sanayi yerine oyuncuya yakın büyüme.
  assert.equal(
    AI.decisionSlowdown(
      rival({ industry: 30, power: 10, farms: 10, labs: 10 }),
    ),
    5,
  );
  assert.equal(AI.decisionSlowdown({}), 1);
});
