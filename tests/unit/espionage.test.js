"use strict";

// FAZ C15 (17/17) — Casusluk modülünün C5 testinde boş kalan davranışları:
// maliyet/süre sabitleri, başarı ve yakalanma olasılıkları, işlem arındırma
// ve karşı istihbarat satın alma.
//
// Zengin rapor/rapor doğruluğu tarafı spy-c5.test.js içinde kapsamdadır.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/i18n.js", "src/core/espionage.js"];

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
const E = data.espionage;
const plain = (value) => JSON.parse(JSON.stringify(value));

function freshState(over = {}) {
  return {
    day: 10,
    money: 1000,
    tech: 10,
    ended: false,
    counterIntel: 0,
    spyOps: [],
    intel: {},
    rivals: [
      { id: "abd", shortName: "ABD", money: 5000, tech: 4 },
      { id: "almanya", shortName: "Almanya", money: 3000, tech: 8 },
    ],
    ...over,
  };
}

// ── Sabitler ──────────────────────────────────────────────────────────

test("maliyet ve süre sabitleri", () => {
  assert.equal(E.SPY_COST, 150);
  assert.equal(E.SPY_DURATION, 5);
  assert.equal(E.COUNTER_COST, 200);
  assert.equal(E.COUNTER_MAX, 3);
  assert.equal(E.MAX_OPS, 5);
  // İlişki cezaları
  assert.equal(E.RELATION_PENALTY, 20);
  assert.equal(E.FAIL_RELATION, 5);
  assert.equal(E.SCANDAL_RELATION, 3);
  // Tutarlılık: en az bir casusluk işlemi karşılanabilir
  assert.ok(E.SPY_COST > 0 && E.COUNTER_COST > 0);
  assert.ok(E.SPY_DURATION >= 1);
});

// ── successChance ─────────────────────────────────────────────────────

test("successChance teknolojiyle artar ve tavana çarpar", () => {
  // BASE_SUCCESS = 0.6, tech × 0.01, üst sınır 0.85
  assert.equal(E.successChance({ tech: 0 }), 0.6);
  assert.equal(E.successChance({ tech: 10 }), 0.7);
  assert.equal(E.successChance({ tech: 25 }), 0.85);
  // 25 üstü tavanı aşmaz
  assert.equal(E.successChance({ tech: 999 }), 0.85);
  // tech yoksa 0 sayılır
  assert.equal(E.successChance({}), 0.6);
});

// ── catchChance ───────────────────────────────────────────────────────

test("catchChance karşı istihbaratla düşer, tabana çarpar", () => {
  // BASE_CATCH = 0.3, her seviye −0.1, taban 0.05
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} !== ${b}`);
  near(E.catchChance({ counterIntel: 0 }), 0.3);
  near(E.catchChance({ counterIntel: 1 }), 0.2);
  near(E.catchChance({ counterIntel: 2 }), 0.1);
  assert.equal(E.catchChance({ counterIntel: 3 }), 0.05); // MIN_CATCH
  // 3 üstü tabanı aşmaz
  assert.equal(E.catchChance({ counterIntel: 10 }), 0.05);
  assert.equal(E.catchChance({}), 0.3); // counterIntel yoksa 0
  // Olasılıklar her zaman0-1 aralığında
  for (const level of [0, 1, 2, 3, 5]) {
    const p = E.catchChance({ counterIntel: level });
    assert.ok(p >= 0 && p <= 1, `geçersiz olasılık: ${p}`);
  }
});

// ── sanitizeOps ───────────────────────────────────────────────────────

test("sanitizeOps bozuk işlemleri eler", () => {
  const ops = [
    { targetId: "abd", sendDay: 5, returnDay: 10 },
    { targetId: "abd", sendDay: "5", returnDay: 10 }, // sendDay tam sayı değil
    { targetId: "abd", sendDay: 0, returnDay: 10 }, // sendDay < 1
    { targetId: "abd", sendDay: 10, returnDay: 5 }, // returnDay < sendDay
    { targetId: 5, sendDay: 1, returnDay: 2 }, // targetId dize değil
    { targetId: "abd", sendDay: 1 }, // returnDay yok
    null,
    "dize",
    [],
  ];
  const out = E.sanitizeOps(ops, 20);
  assert.equal(out.length, 1);
  assert.equal(out[0].targetId, "abd");
  assert.equal(out[0].sendDay, 5);
  assert.equal(out[0].returnDay, 10);
});

test("sanitizeOps MAX_OPS ile sınırlanır", () => {
  const ops = [];
  for (let i = 0; i < 12; i++) {
    ops.push({ targetId: `hedef${i}`, sendDay: 1, returnDay: 6 });
  }
  const out = E.sanitizeOps(ops, 20);
  assert.equal(out.length, E.MAX_OPS);
  assert.equal(out[out.length - 1].targetId, "hedef4");
  // Liste değilse boş döner
  assert.equal(plain(E.sanitizeOps("dize", 1)).length, 0);
  assert.equal(plain(E.sanitizeOps(null, 1)).length, 0);
});

test("normalizeState spyOps ve counterIntel'i onarır", () => {
  const state = freshState({
    spyOps: [
      { targetId: "abd", sendDay: 5, returnDay: 10 },
      "bozuk",
      { targetId: "almanya", sendDay: 0, returnDay: 9 },
    ],
    counterIntel: "yedi",
    intel: "dize",
  });
  const out = E.normalizeState(state);
  assert.equal(out.spyOps.length, 1);
  assert.equal(out.spyOps[0].targetId, "abd");
  assert.equal(out.counterIntel, 0);
  assert.equal(typeof out.intel, "object");
  // Aşırı/negatif seviye aralık dışıysa sıfırlanır (clamp değil)
  assert.equal(
    E.normalizeState(freshState({ counterIntel: 99 })).counterIntel,
    0,
  );
  assert.equal(
    E.normalizeState(freshState({ counterIntel: -4 })).counterIntel,
    0,
  );
  // Geçerli seviye korunur
  assert.equal(
    E.normalizeState(freshState({ counterIntel: 3 })).counterIntel,
    3,
  );
  assert.equal(E.normalizeState(null), null);
});

// ── canSend ───────────────────────────────────────────────────────────

test("canSend para, hedef ve işlem limitine uyar", () => {
  assert.equal(E.canSend(freshState({ money: 1000 }), "abd"), true);
  assert.equal(E.canSend(freshState({ money: 149 }), "abd"), false); // parasız
  assert.equal(E.canSend(freshState({ money: 150 }), "abd"), true); // tam
  assert.equal(E.canSend(freshState({ money: 1000 }), "yok"), false); // hedef yok
  assert.equal(E.canSend(freshState({ ended: true }), "abd"), false);
  assert.equal(E.canSend(null, "abd"), false);
  // Aynı hedefe bekleyen işlem varsa reddet
  const pending = freshState({
    spyOps: [{ targetId: "abd", sendDay: 5, returnDay: 10 }],
  });
  assert.equal(E.canSend(pending, "abd"), false);
  assert.equal(E.canSend(pending, "almanya"), true); // farklı hedef serbest
  // Limit dolu
  const full = freshState({
    spyOps: Array.from({ length: E.MAX_OPS }, (_, i) => ({
      targetId: `hedef${i}`,
      sendDay: 1,
      returnDay: 6,
    })),
  });
  assert.equal(E.canSend(full, "abd"), false);
  // Rival dizisi yok
  assert.equal(E.canSend(freshState({ rivals: undefined }), "abd"), false);
});

// ── buyCounter ────────────────────────────────────────────────────────

test("buyCounter karşı istihbarat seviyesini artırır", () => {
  const state = freshState({ money: 1000, counterIntel: 0 });
  const out = E.buyCounter(state);
  assert.equal(out.ok, true);
  assert.equal(out.level, 1);
  assert.equal(state.counterIntel, 1);
  assert.equal(state.money, 800); // 1000 − 200
  assert.ok(typeof out.toast === "string" && out.toast.length > 0);

  const second = E.buyCounter(state);
  assert.equal(second.level, 2);
  assert.equal(state.money, 600);
});

test("buyCounter sınırda, parasızken ve bitmiş oyunda reddeder", () => {
  // Maksimum seviye
  const maxed = freshState({ money: 5000, counterIntel: E.COUNTER_MAX });
  const atMax = E.buyCounter(maxed);
  assert.equal(atMax.ok, false);
  assert.equal(atMax.error, data.i18n.t("spy.errCounterMax"));
  assert.equal(maxed.money, 5000); // para düşülmedi

  // Yetersiz para
  const poor = freshState({ money: 199, counterIntel: 0 });
  const noMoney = E.buyCounter(poor);
  assert.equal(noMoney.ok, false);
  assert.equal(noMoney.error, data.i18n.t("spy.errMoney"));
  assert.equal(poor.money, 199);
  assert.equal(poor.counterIntel, 0);

  // Tam para
  const exact = freshState({ money: E.COUNTER_COST, counterIntel: 0 });
  assert.equal(E.buyCounter(exact).ok, true);
  assert.equal(exact.money, 0);

  // Oyun bitti
  const ended = freshState({ ended: true, money: 9999 });
  const done = E.buyCounter(ended);
  assert.equal(done.ok, false);
  assert.equal(done.error, data.i18n.t("spy.errEnded"));
  assert.equal(ended.counterIntel, 0);

  // Bozuk girdi
  assert.equal(E.buyCounter(null).ok, false);
  assert.equal(E.buyCounter(undefined).ok, false);
});

// ── Bütünlük: olasılıklar ve satın alma birlikte ──────────────────────

test("satın alınan istihbarat yakalanma olasılığını düşürür", () => {
  const state = freshState({ money: 1000, counterIntel: 0 });
  const before = E.catchChance(state);
  E.buyCounter(state);
  const after = E.catchChance(state);
  assert.ok(after < before, "her satın alma yakalanma riskini düşürmeli");
  assert.ok(after >= 0.05, "risk tabanın altına inmemeli");
});

test("casus gönderme maliyeti successChance tabanıyla tutarlı", () => {
  const state = freshState({ money: E.SPY_COST, tech: 0 });
  assert.equal(E.canSend(state, "abd"), true);
  E.send(state, "abd");
  assert.equal(state.money, 0);
  assert.equal(state.spyOps.length, 1);
  assert.equal(state.spyOps[0].sendDay, state.day);
  assert.equal(state.spyOps[0].returnDay, state.day + E.SPY_DURATION);
  assert.equal(E.canSend(state, "abd"), false); // artık para yok
});
