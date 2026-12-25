"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const html = read("index.html");
const actions = read("src/app/actions.js");
const i18n = read("src/core/i18n.js");
const shortcuts = read("src/core/shortcuts.js");

test("0.43.0 · hız seçeneği yalnız 1× ve 2×", () => {
  const options = [
    ...html.matchAll(/<option value="(\d+)">\d+×<\/option>/g),
  ].map((m) => m[1]);
  assert.deepEqual(options, ["1", "2"]);
  // "Sonraki olaya atla" kaldırıldı: olaylar zaten kendiliğinden gelir.
  assert.doesNotMatch(html, /id="skip-event-button"/);
});

test("0.43.0 · kayıttaki hız normalizeSpeed ile yüklenir", () => {
  assert.match(
    actions,
    /elements\.speed\.value = globalThis\.YeniUfuklarData\.config\.normalizeSpeed\(\s*saved\.speed,?\s*\)/,
  );
});

test("'sonraki olaya atla' kaldırıldı", () => {
  assert.doesNotMatch(actions, /SKIP_EVENT_MAX_DAYS/);
  assert.doesNotMatch(actions, /function skipToNextEvent\(\)/);
});

test("0.43.0 · kayıt doğrulaması kaldırılan hızları da kabul eder", () => {
  const validation = read("src/core/save-validation.js");
  assert.match(
    validation,
    /\["1", "2", "3", "4", "8", "16", "32", "64"\]\.includes\(saved\.speed\)/,
  );
  assert.equal(
    /\["1", "2"\]\.includes\(saved\.speed\)/.test(validation),
    false,
  );
});

test("0.43.0 · yalnız 1 ve 2 tuşları hız seçer", () => {
  assert.match(shortcuts, /1: "speed-1"/);
  assert.match(shortcuts, /2: "speed-2"/);
  assert.doesNotMatch(shortcuts, /"speed-(3|4|8|16|32|64)"/);
  assert.match(shortcuts, /SPEED_STEPS = \["1", "2"\]/);
});

test("madde5 · hız i18n anahtarları TR ve EN'de var, atla metinleri kalktı", () => {
  for (const key of ["speed.label", "speed.aria"]) {
    assert.equal(
      (i18n.match(new RegExp(`"${key}"`, "g")) || []).length,
      2,
      key,
    );
  }
  for (const key of ["action.skipEvent", "speed.skipped", "speed.skipBlocked"])
    assert.equal(i18n.includes(`"${key}"`), false, key);
});
