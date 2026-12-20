"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const worldmap = read("src/app/worldmap.js");
const html = read("index.html");
const css = read("styles.css");
const i18n = read("src/core/i18n.js");

test("madde7 · etkileşimsiz ülkeler soluk gösterilir", () => {
  assert.match(worldmap, /function interactiveIsoSet\(\)/);
  assert.match(
    worldmap,
    /path\.setAttribute\("class", interactive\.has\(c\.id\) \? "wc" : "wc dim"\)/,
  );
  assert.match(css, /\.wc\.dim \{ opacity: 0\.38; \}/);
  assert.match(css, /\.wc\.dim:hover \{ opacity: 0\.8; \}/);
});

test("madde7 · etkileşim yalnız oynanabilir altı ülkeyle sınırlı", () => {
  const markerCount = (html.match(/class="map-marker /g) || []).length;
  const isos = [...html.matchAll(/data-iso="([A-Z]{3})"/g)].map((m) => m[1]);
  assert.equal(markerCount, 6, `işaretçi sayısı: ${markerCount}`);
  assert.equal(isos.length, 6, `ISO sayısı: ${isos.join(",")}`);
  assert.deepEqual([...isos].sort(), [
    "BRA",
    "DEU",
    "IND",
    "JPN",
    "TUR",
    "USA",
  ]);
});

test("madde7 · kartta etkileşim notu ve i18n karşılığı var", () => {
  assert.match(html, /id="map-card-note"/);
  assert.match(html, /class="map-card-note"/);
  assert.match(worldmap, /getElementById\("map-card-note"\)/);
  assert.match(worldmap, /t\("world\.noInteraction"\)/);
  assert.match(css, /\.map-card-note/);
  assert.equal(
    (i18n.match(/"world\.noInteraction"/g) || []).length,
    2,
    "TR + EN",
  );
});
