"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "../..");
const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

test("madde8 · masaüstü grid üç sütunu (ray + ana alan + panel) içerir", () => {
  assert.match(
    css,
    /\.dashboard \{ display: grid; grid-template-columns: 74px minmax\(0, 1fr\) auto;/,
  );
  assert.match(html, /class="side-tabs"/);
  assert.match(html, /class="main-column"/);
  assert.match(html, /class="side-column"/);
});

test("madde8 · panel kapandığında son sütun kapanır, ana alan genişler", () => {
  assert.match(
    css,
    /@media \(min-width: 601px\) \{\s*body\.side-panel-closed \.dashboard \{ grid-template-columns: 74px minmax\(0, 1fr\); \}/,
  );
  assert.match(
    css,
    /body\.side-panel-closed \.side-column \{ display: none; \}/,
  );
});

test("madde8 · 1100px altında ray üç sütunlu kurala uyar (boş hücre kalmaz)", () => {
  const block = css.slice(css.indexOf("@media (max-width: 1100px)"));
  const end = block.indexOf("@media (max-width: 850px)");
  const media = block.slice(0, end);
  assert.match(
    media,
    /\.dashboard \{ grid-template-columns: 74px minmax\(0, 1fr\) 285px;/,
    "üç sütun: ray + ana alan + panel",
  );
  assert.equal(
    /grid-template-columns: minmax\(0, 1fr\) 285px/.test(media),
    false,
    "eski iki sütunlu kural kalmamalı",
  );
});

test("madde8 · 850px altında ray sabit kalır, panel alt satırı tam doldurur", () => {
  const block = css.slice(css.indexOf("@media (max-width: 850px)"));
  const end = block.indexOf("@media (max-width: 600px)");
  const media = block.slice(0, end);
  assert.match(
    media,
    /\.dashboard \{ grid-template-columns: 74px minmax\(0, 1fr\); \}/,
  );
  assert.match(media, /\.side-column \{[^}]*grid-column: 1 \/ -1;/);
});

test("madde8 ·600px altında mevcut mobil düzen korunur", () => {
  const block = css.slice(
    css.indexOf("/* Mobil: mevcut yatay sekme düzeni korunur"),
  );
  assert.match(block, /\.side-tabs \{ display: flex; \}/);
  assert.match(
    block,
    /\.dashboard \{ grid-template-columns: minmax\(0, 1fr\); gap: 14px; \}/,
  );
  assert.match(
    block,
    /body\.side-panel-closed \.dashboard \{ grid-template-columns: minmax\(0, 1fr\); \}/,
  );
});
