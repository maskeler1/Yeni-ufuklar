"use strict";

// FAZ C15 — Dünya krizleri birim testleri: tetikleme kuralları (gün eşiği,
// bekleme, olasılık), efekt uygulama ve sınır davranışları.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/crises.js"];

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
const CR = data.crises;

function freshState(over = {}) {
  return {
    day: CR.TRIGGER_DAY,
    ended: false,
    money: 500,
    food: 120,
    science: 60,
    stability: 70,
    industry: 4,
    power: 4,
    farms: 4,
    labs: 3,
    crisisLastDay: 0,
    ...over,
  };
}

test("sabitler ve kriz türleri tanımlı", () => {
  assert.equal(CR.TRIGGER_DAY, 15);
  assert.equal(CR.COOLDOWN, 30);
  assert.equal(CR.CHANCE, 0.04);
  assert.equal(CR.CRISIS_TYPES.length, 3);
  const ids = CR.CRISIS_TYPES.map((c) => c.id);
  assert.deepEqual(JSON.parse(JSON.stringify(ids)), [
    "deprem",
    "salgin",
    "kriz",
  ]);
  for (const c of CR.CRISIS_TYPES) {
    assert.ok(c.title && c.detail && c.toast && c.icon);
    assert.ok(c.effects && typeof c.effects === "object");
  }
});

test("normalizeState kriz izini otomatik kurar", () => {
  const out = CR.normalizeState({});
  assert.equal(out.crisisLastDay, 0);
  // Bozuk değer düzeltilir
  assert.equal(CR.normalizeState({ crisisLastDay: -5 }).crisisLastDay, 0);
  assert.equal(CR.normalizeState({ crisisLastDay: "x" }).crisisLastDay, 0);
  // Bozuk girdi olduğu gibi döner
  assert.equal(CR.normalizeState(null), null);
});

test("gün eşiğinden önce kriz tetiklenmez", () => {
  const state = freshState({ day: CR.TRIGGER_DAY - 1 });
  assert.equal(
    CR.advance(state, () => 0),
    null,
  );
  assert.equal(state.crisisLastDay, 0);
});

test("bekleme süresi dolmadan yeni kriz tetiklenmez", () => {
  const state = freshState({
    day: CR.TRIGGER_DAY + 5,
    crisisLastDay: CR.TRIGGER_DAY,
  });
  assert.equal(
    CR.advance(state, () => 0),
    null,
  );
  // Bekleme dolunca tetiklenebilir
  const ready = freshState({
    day: CR.TRIGGER_DAY + CR.COOLDOWN,
    crisisLastDay: CR.TRIGGER_DAY,
  });
  assert.notEqual(
    CR.advance(ready, () => 0),
    null,
  );
});

test("olasılık tutmadığında kriz olmaz", () => {
  // rng() = 0.5 → CHANCE (0.04) üzerinde
  const state = freshState();
  assert.equal(
    CR.advance(state, () => 0.5),
    null,
  );
  assert.equal(state.crisisLastDay, 0);
});

test("oyun bittiyse kriz tetiklenmez", () => {
  const state = freshState({ ended: true });
  assert.equal(
    CR.advance(state, () => 0),
    null,
  );
});

test("başarılı tetikleme efektleri uygular ve kaydı günceller", () => {
  const state = freshState();
  // rng:0 → şans tutar; 0.1 → ilk tür (deprem)
  const outcome = CR.advance(state, () => 0.0);
  assert.ok(outcome, "kriz tetiklenmedi");
  assert.equal(outcome.kind, "deprem");
  assert.equal(state.crisisLastDay, CR.TRIGGER_DAY);
  // Deprem: stability −12, money −150, food −40, bina −1
  assert.equal(state.stability, 58);
  assert.equal(state.money, 350);
  assert.equal(state.food, 80);
  assert.equal(state.industry, 3);
  assert.equal(state.power, 3);
  assert.equal(outcome.buildings.industry, -1);
});

test("applyEffects kaynakları sıfıra kadar düşürür", () => {
  const state = freshState({ money: 50, food: 10, science: 5, stability: 5 });
  CR.applyEffects(state, {
    stability: -12,
    money: -150,
    food: -40,
    science: -60,
  });
  assert.equal(state.money, 0);
  assert.equal(state.food, 0);
  assert.equal(state.science, 0);
  assert.equal(state.stability, 0);
});

test("applyEffects para yüzdesini uygular", () => {
  const state = freshState({ money: 1000 });
  const out = CR.applyEffects(state, { moneyPct: 0.15, stability: -5 });
  assert.equal(state.money, 850);
  assert.equal(out.moneyDelta, -150);
  assert.equal(state.stability, 65);
});

test("applyEffects tesisleri yalnız bir eksiltir, üst sınıra kesmez", () => {
  const state = freshState({ industry: 24, power: 0 });
  const out = CR.applyEffects(state, {
    buildings: { industry: -1, power: -1 },
  });
  // 24 sanayi 23'e iner (eskiden 6'ya kesiliyordu); alt sınırda 0'da durur
  assert.equal(state.industry, 23);
  assert.equal(out.buildings.industry, -1);
  assert.equal(state.power, 0);
  assert.equal(out.buildings.power, 0);
});

test("applyEffects bozuk bina anahtarını yok sayar", () => {
  const state = freshState({ industry: "bozuk" });
  const out = CR.applyEffects(state, { buildings: { industry: -1 } });
  assert.equal(state.industry, "bozuk"); // Number.isFinite değil → dokunulmadı
  assert.equal("industry" in out.buildings, false);
});
