"use strict";

// 0.48.0 — 0.42.0 incelemesi, 4. sürüm: telefon (madde 27, 28, 30, B14).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const root = path.join(__dirname, "../..");
const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
const block = css.slice(css.indexOf("0.48.0 · Telefon"));

test("0.48.0 · telefonda sekmeler ekranın altında sabit, yedisi tek satır", () => {
  assert.match(
    block,
    /\.side-tabs \{\s*position: fixed;[\s\S]*?bottom: 0;[\s\S]*?grid-template-columns: repeat\(7, minmax\(0, 1fr\)\);/,
  );
  // İçerik sekme çubuğunun altında kalmaz; bildirim çubuğun üstünde çıkar.
  assert.match(block, /\.app-shell \{ padding-bottom: calc\(76px/);
  assert.match(block, /\.toast \{ bottom: calc\(68px/);
});

test("0.48.0 · üst çubukta dört kaynak tek satır, hazine kısa birimle", () => {
  assert.match(
    block,
    /\.top-resources \{\s*display: grid;\s*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/,
  );
  const { sim } = createSimulation({ days: 1 });
  const short = sim.read(
    `${D}.currency.format(state, state.money, { short: true })`,
  );
  const long = sim.read(`${D}.currency.format(state, state.money)`);
  assert.match(long, / milyar$/);
  assert.match(short, / mr$/);
  assert.ok(short.length < long.length);
  sim.run(`${D}.i18n.setLang?.("en");`);
  assert.match(
    sim.read(`${D}.currency.format(state, state.money, { short: true })`),
    /\dB$/,
  );
});

test("0.48.0 · araştırma rozeti alt satıra iner, öğretici her sekmede en üstte", () => {
  assert.match(block, /\.panel-heading \{ flex-wrap: wrap;/);
  assert.match(
    block,
    /\.panel-heading \.tech-badge \{ order: 3; white-space: normal; \}/,
  );
  assert.match(
    block,
    /\.stage > \.tutorial-panel\[data-group\]:not\(\[hidden\]\) \{ order: -2; \}/,
  );
  // Yatırımlar kartı -1'de; öğretici ondan önce gelir.
  assert.match(css, /\.stage > \.projects-panel \{ order: -1; \}/);
  assert.match(block, /html \{ overflow-anchor: none; \}/);
});
