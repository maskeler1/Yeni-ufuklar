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

test("madde5 · hız seçeneği1×/2×/3×/4×", () => {
  const options = [
    ...html.matchAll(/<option value="(\d+)">\d+×<\/option>/g),
  ].map((m) => m[1]);
  assert.deepEqual(options, ["1", "2", "3", "4"]);
  assert.match(html, /id="skip-event-button"/);
});

test("madde5 · kayıt3×/4× hızı geri yükler (eski1×/2× kayıt aynen)", () => {
  assert.match(
    actions,
    /\["1", "2", "3", "4"\]\.includes\(saved\.speed\)\s*\? saved\.speed\s*: "1"/,
  );
});

test("madde5 · 'sonraki olaya atla' güvenli sınırlarla çalışıyor", () => {
  assert.match(actions, /const SKIP_EVENT_MAX_DAYS = 8/);
  assert.match(actions, /function skipToNextEvent\(\)/);
  assert.match(actions, /if \(!state \|\| state\.ended\)/);
  assert.match(actions, /if \(state\.paused\)/);
  assert.match(actions, /document\.querySelector\("dialog\[open\]"\)/);
  assert.match(
    actions,
    /document\s*\n?\s*\.getElementById\("skip-event-button"\)\s*\n?\s*\?\.addEventListener\("click", skipToNextEvent\)/,
  );
});

test("madde5 · kayıt doğrulaması3×/4× hızı kabul eder", () => {
  const validation = read("src/core/save-validation.js");
  assert.match(validation, /\["1", "2", "3", "4"\]\.includes\(saved\.speed\)/);
  assert.equal(
    /\["1", "2"\]\.includes\(saved\.speed\)/.test(validation),
    false,
  );
});

test("madde5 · hız kısayolları1/2 olarak korunur (çakışma yok)", () => {
  assert.match(shortcuts, /1: "speed-1"/);
  assert.match(shortcuts, /2: "speed-2"/);
  assert.equal(
    /\b3:\s*"speed-/.test(shortcuts),
    false,
    "3 kısayolu hız değildir",
  );
});

test("madde5 · i18n anahtarları TR ve EN'de var", () => {
  for (const key of [
    "action.skipEvent",
    "speed.skipped",
    "speed.skipBlocked",
  ]) {
    assert.equal(
      (i18n.match(new RegExp(`"${key}"`, "g")) || []).length,
      2,
      key,
    );
  }
});
