"use strict";

// FAZ C15 — Eğitim (tutorial) birim testleri: adım sırası, tetikleyici
// eşleşmesi, bitirme/atlama ve10 günlük süre dolumu.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/tutorial.js"];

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
const T = data.tutorial;

function freshState(over = {}) {
  return {
    day: 1,
    tutorialStep: 0,
    tutorialDone: false,
    tutorialSkipped: false,
    ...over,
  };
}

test("adım listesi ve süre sınırı tanımlı", () => {
  assert.equal(T.DEADLINE_DAY, 30);
  assert.equal(T.STEPS.length, 5);
  const triggers = T.STEPS.map((s) => s.trigger);
  assert.deepEqual(JSON.parse(JSON.stringify(triggers)), [
    "start",
    "invest",
    "research",
    "diplomacy",
    "save",
  ]);
  for (const step of T.STEPS) {
    assert.ok(step.id && step.icon && step.trigger);
  }
});

test("isFinished done/skipped durumunu algılar", () => {
  assert.equal(T.isFinished(freshState()), false);
  assert.equal(T.isFinished(freshState({ tutorialDone: true })), true);
  assert.equal(T.isFinished(freshState({ tutorialSkipped: true })), true);
  assert.equal(T.isFinished(null), false);
  assert.equal(T.isFinished(undefined), false);
});

test("normalizeState bozuk adım değerlerini sıfırlar", () => {
  assert.equal(T.normalizeState({ tutorialStep: -3 }).tutorialStep, 0);
  assert.equal(T.normalizeState({ tutorialStep: 99 }).tutorialStep, 0);
  assert.equal(T.normalizeState({ tutorialStep: "x" }).tutorialStep, 0);
  assert.equal(T.normalizeState({ tutorialStep: 2.5 }).tutorialStep, 0);
  // Terminal adım yalnız done/skipped ile korunur
  assert.equal(
    T.normalizeState({ tutorialStep: 5, tutorialDone: true }).tutorialStep,
    5,
  );
  assert.equal(
    T.normalizeState({ tutorialStep: 5, tutorialDone: false }).tutorialStep,
    0,
  );
  // Geçerli ara adım korunur
  assert.equal(T.normalizeState({ tutorialStep: 3 }).tutorialStep, 3);
  assert.equal(T.normalizeState(null), null);
});

test("advance doğru tetikleyiciyle adımı ilerletir", () => {
  const state = freshState();
  assert.equal(T.advance(state, "start"), true);
  assert.equal(state.tutorialStep, 1);
  assert.equal(T.advance(state, "invest"), true);
  assert.equal(state.tutorialStep, 2);
  // Yanlış tetikleyici ilerletmez
  assert.equal(T.advance(state, "save"), false);
  assert.equal(state.tutorialStep, 2);
});

test("advance son adımda done döner", () => {
  const state = freshState({ tutorialStep: 4 });
  assert.equal(T.advance(state, "save"), "done");
  assert.equal(state.tutorialStep, 5);
  assert.equal(state.tutorialDone, true);
  assert.equal(T.isFinished(state), true);
  // Bittikten sonra ilerleme yok
  assert.equal(T.advance(state, "start"), false);
});

test("advance tamamlanmış/atlantılmış durumda çalışmaz", () => {
  const done = freshState({ tutorialDone: true });
  assert.equal(T.advance(done, "start"), false);
  const skipped = freshState({ tutorialSkipped: true });
  assert.equal(T.advance(skipped, "start"), false);
  assert.equal(T.advance(null, "start"), false);
});

test("expire yalnız son gün ve üzerinde kapatır", () => {
  const early = freshState({ day: T.DEADLINE_DAY - 1 });
  assert.equal(T.expire(early), false);
  assert.equal(early.tutorialDone, false);

  const due = freshState({ day: T.DEADLINE_DAY });
  assert.equal(T.expire(due), true);
  assert.equal(due.tutorialDone, true);
  // Zaten bittiyse tekrar kapatmaz
  assert.equal(T.expire(due), false);
  // Bozuk gün
  assert.equal(T.expire(freshState({ day: "x" })), false);
  assert.equal(T.expire(null), false);
});

test("skip tutorialı kapatır ve tekrar kapatılamaz", () => {
  const state = freshState();
  assert.equal(T.skip(state), true);
  assert.equal(state.tutorialSkipped, true);
  assert.equal(T.isFinished(state), true);
  assert.equal(T.skip(state), false);
  assert.equal(T.expire(state), false); // zaten bitti
  assert.equal(T.skip(null), false);
});

test("tüm adımlar sırayla tamamlanınca biter", () => {
  const state = freshState();
  for (const step of T.STEPS) {
    assert.notEqual(T.advance(state, step.trigger), false);
  }
  assert.equal(state.tutorialStep, T.STEPS.length);
  assert.equal(state.tutorialDone, true);
});
