"use strict";

// FAZ C15 — Kayıt doğrulama ve arındırma birim testleri:
// validateSave reddetme kuralları, sanitizeState anahtar beyaz listesi
// (C7-C14 alanları dahil) ve clamp davranışları, sanitizeEventList filtresi.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/data/countries.js",
  "src/data/world.js",
  "src/data/regions.js",
  "src/data/research.js",
  "src/data/achievements.js",
  "src/core/game-config.js",
  "src/core/rival-ai.js",
  "src/core/history.js",
  "src/core/taxes.js",
  "src/core/chronicle.js",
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
const plain = (value) => JSON.parse(JSON.stringify(value));

// validateSave çok katıdır: regions dizisi data.regions ile aynı uzunlukta,
// tüm sayısal alanlar sınırlı, multipliers dolu olmalıdır.
function minimalState(over = {}) {
  return {
    money: 790,
    energy: 150,
    food: 170,
    science: 18,
    industry: 3,
    power: 3,
    farms: 3,
    labs: 2,
    stability: 80,
    tech: 2,
    countryId: "turkiye",
    day: 1,
    difficulty: "normal",
    mode: "endless",
    rivals: [],
    diplomacy: [],
    regions: data.regions.map((region) => ({
      id: region.id,
      name: region.name,
      description: region.description,
      buildings: { industry: 0, power: 0, farm: 0, lab: 0 },
    })),
    researched: [],
    multipliers: { money: 1, energy: 1, food: 1, science: 1 },
    ...over,
  };
}

function validSave(over = {}) {
  return {
    version: 3,
    checksum: "abcdef0123456789",
    savedAt: "2026-12-12T10:00:00.000Z",
    events: [],
    state: minimalState(),
    ...over,
  };
}

function freshState(over = {}) {
  return minimalState({
    taxPolicy: "balanced",
    taxRates: { income: 12, kdv: 20 },
    chronicle: [],
    history: [],
    achievements: [],
    ...over,
  });
}

// ── validateSave ──────────────────────────────────────────────────────

test("validateSave geçerli v3 kaydı onaylar", () => {
  assert.equal(data.validateSave(validSave()), true);
  assert.equal(
    data.validateSave(validSave({ version: 1, checksum: undefined })),
    true,
  );
  assert.equal(data.validateSave(validSave({ version: 2 })), true);
  assert.equal(
    data.validateSave(
      validSave({ state: minimalState({ mode: "challenge", day: 5 }) }),
    ),
    true,
  );
});

test("validateSave yapısal olmayan girdiyi reddeder", () => {
  assert.equal(data.validateSave(null), false);
  assert.equal(data.validateSave(undefined), false);
  assert.equal(data.validateSave("kayıt"), false);
  assert.equal(data.validateSave([]), false);
  assert.equal(data.validateSave({ version: 99, events: [] }), false);
  assert.equal(data.validateSave({ version: 3, events: "dize" }), false);
  assert.equal(
    data.validateSave({ version: 3, events: [{}, {}, {}, {}, {}] }),
    false,
  );
  assert.equal(data.validateSave(validSave({ state: null })), false);
});

test("validateSave imzasız modern kaydı reddeder", () => {
  const unsigned = validSave();
  delete unsigned.checksum;
  assert.equal(data.validateSave(unsigned), false);
  assert.equal(
    data.validateSave(validSave({ version: 2, checksum: undefined })),
    false,
  );
});

test("validateSave bozuk savedAt ve kroniği reddeder", () => {
  assert.equal(data.validateSave(validSave({ savedAt: "geçersiz" })), false);
  assert.equal(data.validateSave(validSave({ savedAt: 12345 })), false);
  // Bozuk kronik (başlıksız kayıt) → reddet
  assert.equal(
    data.validateSave(validSave({ chronicle: [{ day: 1, type: "olay" }] })),
    false,
  );
  // Sağlam kronik → onayla
  assert.equal(
    data.validateSave(
      validSave({
        chronicle: [
          { day: 1, type: "olay", title: "X", detail: "", result: "" },
        ],
      }),
    ),
    true,
  );
});

test("validateSave bilinmeyen ülke/zorluk/mod reddeder", () => {
  assert.equal(
    data.validateSave(
      validSave({ state: minimalState({ countryId: "yok-ulke" }) }),
    ),
    false,
  );
  assert.equal(
    data.validateSave(
      validSave({ state: minimalState({ difficulty: "deluxe" }) }),
    ),
    false,
  );
  assert.equal(
    data.validateSave(validSave({ state: minimalState({ mode: "karma" }) })),
    false,
  );
});

test("validateSave ülke alan tutarsızlığını reddeder", () => {
  const bad = validSave();
  bad.state.shortName = "YANLIŞ"; // ülke alanıyla uyuşmuyor
  assert.equal(data.validateSave(bad), false);

  const good = validSave();
  good.state.shortName = "Türkiye"; // data.countries ile eşleşiyor
  assert.equal(data.validateSave(good), true);
});

test("validateSave bölge sayısını data.regions ile eşit ister", () => {
  const bad = validSave();
  bad.state.regions = bad.state.regions.slice(0, 1);
  assert.equal(data.validateSave(bad), false);
});

test("validateSave sonsuz üst bandı zorlar; eski challenge kaydı kabul edilir", () => {
  // 60 günlük challenge sınırı kalktı: eski moddaki 61. gün kaydı geçerli.
  const legacy = validSave({
    state: minimalState({ mode: "challenge", day: 61 }),
  });
  assert.equal(data.validateSave(legacy), true);
  const over = validSave({
    state: minimalState({ day: data.config.ENDLESS_DAY_CAP + 1 }),
  });
  assert.equal(data.validateSave(over), false);
  const unknown = validSave({ state: minimalState({ mode: "god-mode" }) });
  assert.equal(data.validateSave(unknown), false);
});

// ── sanitizeEventList ─────────────────────────────────────────────────

test("sanitizeEventList gün filtresi ve 4 sınırlaması uygular", () => {
  const events = [
    { symbol: "📖", title: "Geçerli", detail: "Açıklama", day: 3 },
    { symbol: "📖", title: "İleri gün", detail: "Açıklama", day: 99 },
    { symbol: "📖", title: "Bozuk", detail: "Açıklama", day: "3" },
    null,
    { symbol: "x".repeat(20), title: "Uzun sembol", detail: "A", day: 2 },
    { symbol: "A", title: "5", detail: "B", day: 2 },
    { symbol: "B", title: "6", detail: "C", day: 2 },
    { symbol: "C", title: "7", detail: "D", day: 2 },
  ];
  const out = data.sanitizeEventList(events, 10);
  assert.equal(out.length, 4);
  assert.equal(out[0].title, "Geçerli");
  assert.ok(out.every((event) => event.day <= 10));
  assert.equal(plain(data.sanitizeEventList("dize", 10)).length, 0);
  assert.equal(plain(data.sanitizeEventList(null, 10)).length, 0);
});

// ── sanitizeState ─────────────────────────────────────────────────────

test("sanitizeState bilinmeyen anahtarları siler", () => {
  const state = freshState({ gizliAlan: "sil beni", __proto__X: 1 });
  const out = data.sanitizeState(state);
  assert.equal("gizliAlan" in out, false);
  assert.equal("__proto__X" in out, false);
  assert.equal(out.countryId, "turkiye");
  assert.equal(out.day, 1);
  assert.equal(out.money, 790);
});

test("SANITIZE limitleri tanımlı ve uygulanır", () => {
  assert.equal(data.SANITIZE.MONEY_CAP, 10_000_000);
  assert.equal(data.SANITIZE.BUILDING_CAP, 10_000);
  // Bina sınırı sanitizeState tarafından gerçekten uygulanır
  const out = data.sanitizeState(
    freshState({ industry: data.SANITIZE.BUILDING_CAP + 500, farms: -3 }),
  );
  assert.equal(out.industry, data.SANITIZE.BUILDING_CAP);
  assert.equal(out.farms, 0);
  // validateSave sayısal alanları 0..1_000_000_000 aralığında ister
  // (sanitizeState'in BUILDING_CAP tavanı daha sıkıdır).
  const ok = validSave({
    state: minimalState({ industry: data.SANITIZE.BUILDING_CAP }),
  });
  assert.equal(data.validateSave(ok), true);
  const bad = validSave({
    state: minimalState({ industry: 1_000_000_001 }),
  });
  assert.equal(data.validateSave(bad), false);
  const negative = validSave({ state: minimalState({ farms: -1 }) });
  assert.equal(data.validateSave(negative), false);
});

test("sanitizeState C7-C14 modül anahtarlarını korur", () => {
  const critical = [
    "faith",
    "unrest",
    "disaster",
    "dailyNewsSlot",
    "aiGoals",
    "news",
    "newsLastDay",
    "military",
    "wars",
    "warRecovery",
    "spyOps",
    "intel",
    "factions",
    "chronicle",
    "cabinet",
    "ministerHistory",
    "cabinetProposals",
    "routes",
    "crisisLastDay",
    "tutorialStep",
    "scenario",
    // v0.6 — ülke parası, yasalar, dönüş kararları
    "currency",
    "laws",
    "lawChangedDay",
    "pendingDecisions",
    "decisionsBuiltDay",
    "nextEventDay",
    "paused",
    "ended",
    "difficulty",
    "mode",
  ];
  const state = freshState();
  for (const key of critical) if (!(key in state)) state[key] = null;
  const out = data.sanitizeState(state);
  for (const key of critical) {
    assert.ok(key in out, `kritik anahtar silindi: ${key}`);
  }
});

test("sanitizeState para/bina sınırlarını uygular", () => {
  const out = data.sanitizeState(
    freshState({ money: 10 ** 12, energy: 5000, food: -50, science: -3 }),
  );
  assert.equal(out.money, data.SANITIZE.MONEY_CAP);
  assert.equal(out.energy, undefined); // enerji kaynağı kalktı
  assert.equal(out.food, 0);
  assert.equal(out.science, 0);
});

test("sanitizeState istikrarı 0-100 aralığında tutar", () => {
  assert.equal(
    data.sanitizeState(freshState({ stability: 250 })).stability,
    100,
  );
  assert.equal(data.sanitizeState(freshState({ stability: -20 })).stability, 0);
  assert.equal(
    data.sanitizeState(freshState({ stability: "bozuk" })).stability,
    50,
  );
});

test("sanitizeState rakip kayıtlarını RIVAL_KEYS ile temizler", () => {
  const state = freshState({
    rivals: [
      { id: "abd", name: "ABD", money: 100, gizli: "sil", stability: 40 },
      "bozuk-kayıt",
      null,
    ],
  });
  const out = data.sanitizeState(state);
  // Kayıt dışı girdiler atlanır (dizide kalır), nesne kayıtlar temizlenir.
  assert.equal(out.rivals.length, 3);
  assert.equal(out.rivals[0].id, "abd");
  assert.equal("gizli" in out.rivals[0], false);
  assert.equal(out.rivals[0].money, 100);
  assert.equal(out.rivals[0].stability, 40);
  // Sınırlar uygulanır
  const capped = data.sanitizeState(
    freshState({
      rivals: [{ ...state.rivals[0], money: 10 ** 12, stability: 500 }],
    }),
  );
  assert.equal(capped.rivals[0].money, data.SANITIZE.MONEY_CAP);
  assert.equal(capped.rivals[0].stability, 100);
});

test("sanitizeState bozuk girdiyi olduğu gibi döndürmez", () => {
  assert.equal(data.sanitizeState(null), null);
  assert.equal(data.sanitizeState("dize"), "dize");
  const out = data.sanitizeState({});
  assert.equal(typeof out, "object");
  assert.ok(!Array.isArray(out));
});
