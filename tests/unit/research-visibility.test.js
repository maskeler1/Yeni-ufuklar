"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

// Tarayıcı betikleri globalThis'e yazar; veri dosyalarını aynı sırayla yükler.
function loadData() {
  const context = { globalThis: {} };
  context.globalThis = context;
  vm.createContext(context);
  for (const file of [
    "src/data/countries.js",
    "src/data/research.js",
    "src/core/game-config.js",
  ]) {
    vm.runInContext(read(file), context, { filename: file });
  }
  return context.YeniUfuklarData;
}

const data = loadData();
const i18nSource = read("src/core/i18n.js");
const renderSource = read("src/app/render.js");

test("madde4 · en ucuz konu ilk günün başlangıç bilimiyle karşılanabilir", () => {
  const cheapest = [...data.researchTopics].sort((a, b) => a.cost - b.cost)[0];
  const science = data.countries.map((c) => c.science);
  const money = data.countries.map((c) => c.money);
  assert.ok(
    cheapest.cost <= Math.min(...science),
    `en ucuz konu ${cheapest.id}=${cheapest.cost} bilim, en düşük başlangıç ${Math.min(...science)}`,
  );
  assert.ok(
    cheapest.money <= Math.min(...money),
    "hazine bedeli de ilk gün karşılanabilir olmalı",
  );
});

test("madde4 · her ülkenin ilk gün açabileceği en az bir konu var", () => {
  for (const country of data.countries) {
    const openable = data.researchTopics.some(
      (topic) => topic.cost <= country.science && topic.money <= country.money,
    );
    assert.ok(openable, `${country.id} ilk gün araştırma açamıyor`);
  }
});

test("madde4 · konu sayısı ve bedeller korundu", () => {
  assert.equal(data.researchTopics.length, 10);
  for (const topic of data.researchTopics) {
    assert.ok(topic.cost > 0 && topic.money > 0, topic.id);
  }
});

test("madde4 · basılamayan düğme 'Araştır' yazmaz, nedeni data-reason ile taşır", () => {
  assert.match(
    renderSource,
    /const buttonLabel = disabled \? reasonText : i18n\.t\("sci\.research"\)/,
  );
  assert.match(renderSource, /data-reason=/);
  assert.match(renderSource, /aria-disabled="true"/);
  assert.match(renderSource, /research-reason/);
});

test("madde4 · eksik bilim/hazine ve ön koşul nedenleri hesaplanıyor", () => {
  assert.match(
    renderSource,
    /const missingScience = Math\.max\(0, topic\.cost - state\.science\)/,
  );
  assert.match(
    renderSource,
    /const missingMoney = Math\.max\(0, topic\.money - state\.money\)/,
  );
  for (const key of ["needPrereq", "needScience", "needMoney", "ended"]) {
    assert.match(renderSource, new RegExp(`sci\\.${key}`), `sci.${key}`);
    assert.equal(
      (i18nSource.match(new RegExp(`"sci\\.${key}"`, "g")) || []).length,
      2,
      `TR+EN sci.${key}`,
    );
  }
});
