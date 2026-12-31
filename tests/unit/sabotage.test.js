"use strict";

// Oyuncunun düşman ülkelere sabotajı (espionage.js): bedel, bekleme,
// başarı/yakalanma ihtimalleri, hasar (para, maden, fabrika, savunma) ve
// diplomatik sonuçlar.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/data/countries.js",
  "src/core/i18n.js",
  "src/core/espionage.js",
  "src/core/mines.js",
];

function loadData() {
  const context = vm.createContext({});
  for (const file of dataFiles) {
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, {
      filename: file,
    });
  }
  return context.YeniUfuklarData;
}

const data = loadData();
const E = data.espionage;
const seq = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

function freshState(over = {}) {
  return {
    day: 10,
    countryId: "turkiye",
    money: 1000,
    tech: 5,
    stability: 60,
    ended: false,
    intel: {},
    rivals: [
      {
        id: "almanya",
        money: 1000,
        industry: 4,
        power: 2,
        tech: 5,
        personality: "tech",
      },
      {
        id: "japonya",
        money: 500,
        industry: 1,
        power: 1,
        tech: 5,
        personality: "diplomatic",
      },
    ],
    diplomacy: [
      { countryId: "almanya", relation: 50 },
      { countryId: "japonya", relation: 50 },
    ],
    ...over,
  };
}

test("sabotaj bedeli düşer ve operasyon hazırlık süresiyle başlar", () => {
  const state = freshState();
  // 0.0.0-a18 — bedel hedefin 3 günlük geliri (20 + 4 × 13 = 72 → 216);
  // hazine tavanı hasarı kısarsa bedel de düşer (1000 × %12 = 120 → 103).
  assert.equal(E.sabotageCost(state, "almanya"), 103);
  state.rivals[0].money = 5000;
  const cost = E.sabotageCost(state, "almanya");
  assert.equal(cost, 216);
  const out = E.startSabotage(state, "almanya");
  assert.equal(out.ok, true);
  assert.equal(state.money, 1000 - cost);
  assert.equal(state.sabotage.ops.length, 1);
  assert.equal(state.sabotage.ops[0].dueDay, 10 + E.SAB_DURATION);
  assert.equal(E.canSabotage(state, "almanya"), false);
  assert.match(E.startSabotage(state, "almanya").error, /sabotaj/i);
});

test("para yetmezse, hedef rakip değilse ya da bekleme sürüyorsa olmaz", () => {
  assert.equal(E.canSabotage(freshState({ money: 100 }), "almanya"), false);
  assert.equal(E.canSabotage(freshState(), "turkiye"), false);
  assert.equal(E.canSabotage(freshState(), "yok"), false);
  const state = freshState();
  state.sabotage = { ops: [], last: { almanya: 5 }, stats: {} };
  assert.equal(E.sabotageCooldown(state, "almanya"), E.SAB_COOLDOWN - 5);
  assert.equal(E.canSabotage(state, "almanya"), false);
  state.day = 5 + E.SAB_COOLDOWN;
  assert.equal(E.canSabotage(state, "almanya"), true);
});

test("aynı anda en çok iki sabotaj sürer", () => {
  const state = freshState({ money: 5000 });
  state.rivals.push({ id: "abd", money: 900, industry: 3, power: 1, tech: 5 });
  assert.equal(E.startSabotage(state, "almanya").ok, true);
  assert.equal(E.startSabotage(state, "japonya").ok, true);
  assert.equal(E.startSabotage(state, "abd").ok, false);
});

test("taze casus raporu ve savaş başarıyı artırır, yakalanmayı azaltır", () => {
  const base = E.sabotageChances(freshState(), "almanya");
  const withIntel = freshState();
  withIntel.intel.almanya = { day: 5 };
  const intel = E.sabotageChances(withIntel, "almanya");
  assert.ok(intel.success > base.success);
  assert.ok(intel.caught < base.caught);
  const oldIntel = freshState({ day: 100 });
  oldIntel.intel.almanya = { day: 5 };
  assert.equal(E.sabotageChances(oldIntel, "almanya").success, base.success);
  // Teknolojide geride kalmak işi zorlaştırır.
  const behind = freshState({ tech: 0 });
  behind.rivals[0].tech = 15;
  const hard = E.sabotageChances(behind, "almanya");
  assert.ok(hard.success < base.success && hard.caught > base.caught);
  assert.ok(hard.success >= 0.25 && hard.caught <= 0.6);
});

test("başarılı sabotaj rakibin parasını ve bir fabrikasını götürür", () => {
  const state = freshState();
  E.startSabotage(state, "almanya");
  state.day = 14;
  // başarı (0.1 < ihtimal), yakalanmadı (0.99)
  const [out] = E.resolveSabotage(state, seq(0.1, 0.99, 0.5));
  assert.equal(out.success, true);
  assert.equal(out.caught, false);
  assert.equal(out.damage.hit, "industry");
  assert.equal(state.rivals[0].industry, 3);
  assert.equal(out.damage.loss, 120); // 1000 × %12
  assert.equal(state.rivals[0].money, 880);
  assert.equal(state.diplomacy[0].relation, 50 - 3);
  assert.equal(state.sabotage.ops.length, 0);
  assert.equal(state.sabotage.stats.success, 1);
});

test("açık bir maden varsa sabotaj onu durdurur, maden üretmez", () => {
  const state = freshState();
  state.mines = {
    rivals: {
      almanya: {
        streak: 0,
        drill: null,
        found: 1,
        sites: { x1: { status: "open", left: 100, total: 100 } },
      },
    },
  };
  E.startSabotage(state, "almanya");
  state.day = 14;
  const [out] = E.resolveSabotage(state, seq(0.1, 0.99, 0));
  assert.equal(out.damage.hit, "mine");
  assert.equal(state.mines.rivals.almanya.sites.x1.stopped, E.SAB_MINE_DAYS);
  assert.equal(state.rivals[0].industry, 4);
});

test("fabrikası azsa savunma sanayisi zarar görür", () => {
  const state = freshState();
  E.startSabotage(state, "japonya");
  state.day = 14;
  const [out] = E.resolveSabotage(state, seq(0.1, 0.99));
  assert.equal(out.damage.hit, "power");
  assert.equal(state.rivals[1].power, 0);
  assert.equal(out.damage.loss, 60); // 500 × %12
});

test("yakalanan sabotaj skandaldır: ilişki, dünya ve istikrar cezası", () => {
  const state = freshState();
  E.startSabotage(state, "almanya");
  state.day = 14;
  const [out] = E.resolveSabotage(state, seq(0.99, 0.01));
  assert.equal(out.success, false);
  assert.equal(out.caught, true);
  assert.equal(out.damage, null);
  assert.equal(state.diplomacy[0].relation, 50 - E.SAB_CAUGHT_RELATION);
  assert.equal(state.diplomacy[1].relation, 50 - E.SAB_SCANDAL);
  assert.equal(state.stability, 58);
  assert.equal(state.rivals[0].money, 1000);
});

test("başarısız ama fark edilmeyen sabotaj yalnız şüphe uyandırır", () => {
  const state = freshState();
  E.startSabotage(state, "almanya");
  state.day = 14;
  const [out] = E.resolveSabotage(state, seq(0.99, 0.99));
  assert.equal(out.success, false);
  assert.equal(out.caught, false);
  assert.equal(state.diplomacy[0].relation, 45);
  assert.equal(state.stability, 60);
});

test("günü gelmeyen operasyon beklemeye devam eder", () => {
  const state = freshState();
  E.startSabotage(state, "almanya");
  state.day = 12;
  assert.equal(E.resolveSabotage(state, seq(0.1)).length, 0);
  assert.equal(state.sabotage.ops.length, 1);
});

test("bozuk kayıt temizlenir", () => {
  const state = freshState();
  state.sabotage = {
    ops: [
      { targetId: "almanya", sendDay: 3, dueDay: 7 },
      { targetId: 5, sendDay: 3, dueDay: 7 },
      "x",
      { targetId: "japonya", sendDay: 9, dueDay: 2 },
    ],
    last: "x",
    stats: { sent: "a" },
  };
  E.normalizeState(state);
  assert.equal(state.sabotage.ops.length, 1);
  assert.deepEqual(Object.keys(state.sabotage.last), []);
  assert.equal(state.sabotage.stats.sent, 0);
});

test("durdurulmuş rakip madeni günler geçince yeniden üretir", () => {
  const sites = data.mines.sitesOf("almanya");
  assert.ok(sites.length > 0);
  const site = sites[0];
  const state = freshState({ day: 20 });
  state.rivals = [{ id: "almanya", money: 0, personality: "tech" }];
  state.mines = {
    rivals: {
      almanya: {
        streak: 0,
        drill: { siteId: "yok", tier: "x", endDay: 1e9 },
        found: 1,
        sites: {
          [site.id]: { status: "open", left: 50, total: 50, stopped: 2 },
        },
      },
    },
  };
  data.mines.tickRivals(state, () => 0.99);
  assert.equal(state.rivals[0].money, 0);
  assert.equal(state.mines.rivals.almanya.sites[site.id].stopped, 1);
  data.mines.tickRivals(state, () => 0.99);
  data.mines.tickRivals(state, () => 0.99);
  assert.ok(state.rivals[0].money > 0);
});
