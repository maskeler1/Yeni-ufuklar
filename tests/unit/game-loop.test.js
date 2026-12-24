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

test("kazanma koşulu yok: oyun yalnız yenilgiyle biter", () => {
  assert.doesNotMatch(game, /WINNING_SCORE/);
  assert.doesNotMatch(game, /DAY_LIMIT/);
  assert.doesNotMatch(game, /getRanking/);
  assert.match(game, /function endDefeat\(reason\)/);
  assert.match(game, /state\.ended = true;/);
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
  // 1. aşama: enerji kaynağı kalktı; vergi geliri merkez bankası defterine yazılır.
  assert.doesNotMatch(advance, /state\.energy/);
  assert.match(advance, /bank\?\.recordTaxIncome\(/);
  assert.match(advance, /state\.food = Math\.max\(0, Math\.min\(999/);
  assert.match(advance, /state\.stability = clampStability\(/);
  assert.match(game, /return Math\.max\(0, Math\.min\(100, value\)\)/);
  assert.match(
    advance,
    /state\.science >= scienceReserve \+ techLevelCost\(state\.tech\)/,
  );
});

test("rakipler her gün kaynak üretir ve yatırım kararı alır", () => {
  assert.match(game, /function advanceRivals\(\)/);
  assert.match(game, /rivalAI\.chooseProject\(\s*rival,\s*state\.difficulty,/);
  assert.match(game, /rival\.score = scoreFor\(rival\)/);
});

test("her rakibe bir kişilik atanır ve diplomasi kartında gösterilir", () => {
  assert.match(
    game,
    /personality: globalThis\.YeniUfuklarData\.rivalAI\.personalityFor\(index\)/,
  );
  // Liderlik tablosu kaldırıldı; kişilik rozeti artık diplomasi kartında.
  assert.match(game, /class="leader-personality"/);
  assert.doesNotMatch(game, /leader-rank/);
});

test("rakipler sekiz günde bir birbirleriyle etkileşir (rastgele, çeşitli metin)", () => {
  assert.match(game, /function advanceRivalRelations\(\)/);
  assert.match(game, /state\.day % 8 !== 0/);
  assert.match(game, /advanceRivalRelations\(\);/);
  const relations = game.slice(
    game.indexOf("function advanceRivalRelations("),
    game.indexOf("function triggerRandomEvent("),
  );
  assert.match(relations, /rivalrel\.trade\$\{variant\}/);
  assert.match(relations, /rivalrel\.tension\$\{variant\}/);
  assert.match(relations, /rivalrel\.science\$\{variant\}/);
  assert.match(relations, /Math\.random\(\)/);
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
  assert.match(trigger, /state\.nextEventDay = state\.day \+ 10/); // 0.36.0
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
