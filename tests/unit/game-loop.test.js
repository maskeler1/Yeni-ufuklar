"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readGameBundle } = require("../helpers/source");

const game = readGameBundle();

test("olay penceresi soft-lock önleyici yedek seçeneğe sahip", () => {
  assert.match(game, /const eventFallbackChoice = \{/);
  assert.match(game, /title: \{ tr: "Beklemeyi seç"/);
  assert.match(game, /effect: \{\}/);
  assert.match(
    game,
    /const anyAffordable = event\.choices\.some\(\(choice\) =>\s*canAffordEffects\(choice\.effect\),?\s*\)/,
  );
  assert.match(
    game,
    /currentChoices = anyAffordable\s*\?\s*event\.choices\s*:\s*\[\.\.\.event\.choices, eventFallbackChoice\]/,
  );
});

test("olay çözümü ekrandaki seçenekler üzerinden çalışır", () => {
  const resolve = game.slice(
    game.indexOf("function resolveEvent("),
    game.indexOf("function getRanking("),
  );
  assert.match(resolve, /const choice = currentChoices\[choiceIndex\]/);
  assert.match(
    resolve,
    /if \(!canAffordEffects\(effect\)\)\s*return showToast/,
  );
  assert.doesNotMatch(resolve, /currentEvent\.choices\[choiceIndex\]/);
});

test("kazanma koşulu puan ve sıralamayı birlikte değerlendirir", () => {
  assert.match(game, /scoreFor\(state\) >= WINNING_SCORE && playerRank === 1/);
  assert.match(game, /state\.ended = true;/);
  assert.match(game, /state\.day >= DAY_LIMIT/);
});

test("kaynaklar günlük akışta tabana vurur", () => {
  const advance = game.slice(
    game.indexOf("function advanceDay("),
    game.indexOf("function advanceRivals("),
  );
  assert.match(
    advance,
    /state\.money = Math\.max\(0, state\.money \+ rates\.money\)/,
  );
  assert.match(advance, /state\.energy = Math\.max\(0, Math\.min\(999/);
  assert.match(advance, /state\.food = Math\.max\(0, Math\.min\(999/);
  assert.match(advance, /state\.stability = clampStability\(/);
  assert.match(game, /function stabilityFloor\(\)/);
  assert.match(game, /allowsDefeat \? 0 : 20/);
  assert.match(advance, /state\.science >= 100/);
});

test("rakipler her gün kaynak üretir ve yatırım kararı alır", () => {
  assert.match(game, /function advanceRivals\(\)/);
  assert.match(game, /rivalAI\.chooseProject\(\s*rival,\s*state\.difficulty,/);
  assert.match(game, /rival\.score = scoreFor\(rival\)/);
});

test("her rakibe bir kişilik atanır ve liderlik tablosunda gösterilir", () => {
  assert.match(
    game,
    /personality: globalThis\.YeniUfuklarData\.rivalAI\.personalityFor\(index\)/,
  );
  assert.match(game, /leader-personality/);
  assert.match(game, /personalityLabels\[personality\]/);
});

test("rakipler altı günde bir birbirleriyle etkileşir", () => {
  assert.match(game, /function advanceRivalRelations\(\)/);
  assert.match(game, /state\.day % 6 !== 0/);
  assert.match(game, /advanceRivalRelations\(\);/);
  const relations = game.slice(
    game.indexOf("function advanceRivalRelations("),
    game.indexOf("function triggerRandomEvent("),
  );
  assert.match(relations, /ticareti/);
  assert.match(relations, /gerginliği/);
  assert.match(relations, /bilim paylaştı/);
  assert.match(relations, /first\.money -= amount/);
  assert.match(
    relations,
    /second\.stability = Math\.max\(20, second\.stability - 2\)/,
  );
});

test("olay akışı duraklatmayı korur ve sıradaki olayı planlar", () => {
  const trigger = game.slice(
    game.indexOf("function triggerRandomEvent("),
    game.indexOf("function canAffordEffects("),
  );
  assert.match(trigger, /state\.eventWasPaused = state\.paused/);
  assert.match(trigger, /state\.paused = true/);
  assert.match(trigger, /state\.nextEventDay = state\.day \+ 6/);
  const resolve = game.slice(
    game.indexOf("function resolveEvent("),
    game.indexOf("function getRanking("),
  );
  assert.match(resolve, /state\.paused = state\.eventWasPaused/);
});

test("geçersiz seçim ve yetersiz kaynak durumları güvenli", () => {
  const resolve = game.slice(
    game.indexOf("function resolveEvent("),
    game.indexOf("function getRanking("),
  );
  assert.match(resolve, /if \(!choice\) return;/);
  assert.match(resolve, /if \(!state \|\| !currentEvent\) return;/);
});
