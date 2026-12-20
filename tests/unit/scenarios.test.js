"use strict";

// FAZ C15 — Senaryolar birim testleri: senaryo listesi, arama, uygulama
// efektleri ve geçersiz kimlik davranışı.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/scenarios.js"];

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
const S = data.scenarios;

function freshState(over = {}) {
  return {
    stability: 70,
    money: 500,
    food: 150,
    energy: 100,
    science: 30,
    factions: { sanayiciler: 50, ciftciler: 50, ordu: 50, aydinlar: 50 },
    scenario: undefined,
    ...over,
  };
}

test("senaryo listesi ve arama", () => {
  assert.ok(Array.isArray(S.SCENARIOS));
  assert.ok(S.SCENARIOS.length >= 3);
  const ids = S.SCENARIOS.map((s) => s.id);
  assert.ok(ids.includes("none"));
  assert.ok(ids.includes("kriz"));
  assert.ok(ids.includes("zengin"));
  // Kimlikler benzersiz
  assert.equal(new Set(ids).size, ids.length);

  assert.equal(S.findScenario("kriz").id, "kriz");
  assert.equal(S.findScenario("yok"), null);
  assert.equal(S.findScenario(null), null);
  for (const scenario of S.SCENARIOS) {
    assert.equal(typeof scenario.apply, "function");
  }
});

test("none senaryosu durumu değiştirmez", () => {
  const state = freshState();
  const before = JSON.parse(JSON.stringify(state));
  const out = S.apply(state, "none");
  assert.equal(out, null);
  assert.equal(state.scenario, "none");
  assert.deepEqual(JSON.parse(JSON.stringify(state)).factions, before.factions);
});

test("kriz senaryosu kaynakları ve hizipleri düşürür", () => {
  const state = freshState();
  const out = S.apply(state, "kriz");
  assert.equal(out.id, "kriz");
  assert.equal(state.scenario, "kriz");
  assert.equal(state.stability, 45); // 70 − 25
  assert.equal(state.money, 300); // 500 − 200
  assert.equal(state.food, 90); // 150 − 60
  assert.equal(state.factions.sanayiciler, 40); // 50 − 10
  assert.ok(out.detail.includes("45"), "detay önceki/sonraki değeri içermeli");
});

test("kriz senaryosu negatif/alt sınırlara düşmez", () => {
  const state = freshState({
    stability: 10,
    money: 50,
    food: 20,
    factions: { sanayiciler: 5, ciftciler: 5, ordu: 5, aydinlar: 5 },
  });
  S.apply(state, "kriz");
  assert.equal(state.stability, 0);
  assert.equal(state.money, 0);
  assert.equal(state.food, 0);
  assert.equal(state.factions.sanayiciler, 0);
});

test("zengin senaryosu parayı artırıp istikrarı düşürür", () => {
  const state = freshState();
  const out = S.apply(state, "zengin");
  assert.equal(out.id, "zengin");
  assert.equal(state.money, 1500); // 500 + 1000
  assert.equal(state.stability, 40); // 70 − 30
  assert.equal(state.energy, 100); // enerji kaynağı kalktı; dokunulmaz
});

test("senaryo olmayan kimlik ve bozuk girdi reddedilir", () => {
  const state = freshState();
  assert.equal(S.apply(state, "yok-senaryo"), null);
  assert.equal(state.scenario, undefined);
  assert.equal(S.apply(null, "kriz"), null);
  assert.equal(S.apply("dize", "kriz"), null);
  assert.equal(S.apply(state, null), null);
});
