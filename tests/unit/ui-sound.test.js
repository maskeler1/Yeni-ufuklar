"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { readGameBundle } = require("../helpers/source");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/data/countries.js",
  "src/data/projects.js",
  "src/data/research.js",
  "src/data/regions.js",
  "src/data/random-events.js",
  "src/data/achievements.js",
  "src/core/game-config.js",
  "src/core/rival-ai.js",
  "src/core/history.js",
  "src/core/achievements.js",
  "src/core/shortcuts.js",
  "src/core/advisor.js",
  "src/core/sfx.js",
  "src/core/save-validation.js",
];

function readProjectFile(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function loadData(extra = {}) {
  const context = vm.createContext(extra);
  for (const file of dataFiles) {
    vm.runInContext(readProjectFile(file), context, { filename: file });
  }
  return context.YeniUfuklarData;
}

const data = loadData();

test("ses modülü arayüzün beklediği API'yi sunar", () => {
  assert.equal(typeof data.sfx.play, "function");
  assert.equal(typeof data.sfx.isEnabled, "function");
  assert.equal(typeof data.sfx.setEnabled, "function");
  assert.equal(data.sfx.STORAGE_KEY, "yeni-ufuklar-sfx");
  assert.equal(typeof data.sfx.isEnabled(), "boolean");
});

test("ses modülü AudioContext olmadan çökmez", () => {
  assert.doesNotThrow(() => data.sfx.play("achievement"));
  assert.doesNotThrow(() => data.sfx.play("bilinmeyen-cue"));
  assert.doesNotThrow(() => data.sfx.play("error"));
});

test("sessize alma tercihi değişir ve geri alınabilir", () => {
  const before = data.sfx.isEnabled();
  assert.equal(data.sfx.setEnabled(false), false);
  assert.equal(data.sfx.isEnabled(), false);
  assert.doesNotThrow(() => data.sfx.play("click"));
  assert.equal(data.sfx.setEnabled(before), before);
});

test("localStorage'sız ortamda ses tercihi hata vermez", () => {
  const bare = loadData({});
  assert.doesNotThrow(() => bare.sfx.setEnabled(true));
  assert.equal(bare.sfx.isEnabled(), true);
});

test("arayüz ses düğmesi, kayıt göstergesi ve sonuç ekranını tanımlar", () => {
  const html = readProjectFile("index.html");
  assert.match(html, /id="mute-button"/);
  assert.match(html, /id="mute-icon"/);
  assert.match(html, /id="save-indicator"/);
  assert.match(html, /id="result-dialog"/);
  assert.match(html, /id="result-new-game"/);
  assert.match(html, /id="result-stats"/);
});

test("oyun kodu ses, gösterge ve sonuç ekranını akışa bağlar", () => {
  const game = readGameBundle();
  assert.match(game, /function showResultScreen\(\)/);
  assert.match(game, /if \(state\.ended\) showResultScreen\(\);/);
  assert.match(game, /function updateMuteUI\(\)/);
  assert.match(game, /setSfxEnabled\(next\)/);
  // FAZ C14: gösterge yuva numarası yerine gün + saat damgası taşır.
  assert.match(game, /elements\.saveIndicator\.textContent =\s*\n?\s*`✓ GÜN/);
  assert.match(game, /\$\{saveClock\(\)\}/);
  assert.match(game, /playSfx\("achievement"\)/);
  assert.match(game, /playSfx\("error"\)/);
  assert.match(game, /playSfx\("event"\)/);
  assert.match(game, /resultShown = false/);
});

test("PWA ikonları manifestte tanımlı ve dosyalar geçerli PNG", () => {
  const manifest = JSON.parse(readProjectFile("manifest.webmanifest"));
  assert.equal(Array.isArray(manifest.icons), true);
  assert.equal(manifest.icons.length, 2);
  for (const icon of manifest.icons) {
    const file = path.join(root, icon.src);
    assert.equal(fs.existsSync(file), true, `${icon.src} bulunamalı`);
    const buffer = fs.readFileSync(file);
    assert.deepEqual(
      [...buffer.slice(0, 8)],
      [137, 80, 78, 71, 13, 10, 26, 10],
      "PNG imzası",
    );
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    assert.equal(
      `${width}x${height}`,
      icon.sizes,
      `${icon.src} boyutu manifestle eşleşmeli`,
    );
    assert.equal(icon.type, "image/png");
  }
});

test("service worker ve Electron paketi yeni varlıkları kapsar", () => {
  const worker = readProjectFile("service-worker.js");
  assert.match(worker, /\.\/src\/core\/sfx\.js/);
  assert.match(worker, /\.\/icons\/icon-192\.png/);
  assert.match(worker, /\.\/icons\/icon-512\.png/);
  const packageJson = JSON.parse(readProjectFile("package.json"));
  assert.equal(packageJson.build.files.includes("icons/**/*"), true);
});

test("ses modülü sayfada game.js'den önce yüklenir", () => {
  const html = readProjectFile("index.html");
  const scriptPaths = [
    ...html.matchAll(/<script\s+src="([^"]+)"\s+defer><\/script>/g),
  ].map((match) => match[1]);
  const sfxIndex = scriptPaths.indexOf("src/core/sfx.js");
  const gameIndex = scriptPaths.indexOf("src/app/core.js");
  assert.ok(sfxIndex >= 0, "sfx modülü sayfada yükleniyor");
  assert.ok(sfxIndex < gameIndex, "sfx modülü game.js'den önce yüklenmeli");
});

test("mobil görünümde yan kolon panelleri sekmeli gruplanır", () => {
  const html = readProjectFile("index.html");
  assert.match(html, /class="side-tabs" role="tablist"/);
  // Altı masaüstü panel grubunun tamamı sekme çubuğunda temsil edilir.
  const groups = [
    "ekonomi",
    "devlet",
    "ordu",
    "diplomasi",
    "arastirma",
    "kayitlar",
  ];
  for (const group of groups) {
    assert.match(
      html,
      new RegExp(`data-tab="${group}"`),
      `${group} sekmesi bulunmalı`,
    );
  }
  // Her grubun en az bir paneli olmalı (Ordu tek panellidir: içinde savaş bölümü barındırır).
  for (const group of groups) {
    assert.equal(
      (html.match(new RegExp(`data-group="${group}"`, "g")) || []).length >= 1,
      true,
      `${group} grubunda en az 1 panel olmalı`,
    );
  }
  // Çok panelli gruplar en az 2 panel barındırır — eski güçlü beklenti korunur.
  for (const group of [
    "ekonomi",
    "devlet",
    "diplomasi",
    "arastirma",
    "kayitlar",
  ]) {
    assert.equal(
      (html.match(new RegExp(`data-group="${group}"`, "g")) || []).length >= 2,
      true,
      `${group} grubunda en az 2 panel olmalı`,
    );
  }
  const css = readProjectFile("styles.css");
  assert.match(
    css,
    /@media \(max-width: 600px\)[\s\S]*?\.side-tabs \{ display: flex; \}/,
  );
  assert.match(
    css,
    /\.side-column \.panel\[data-group\]:not\(\.side-visible\) \{ display: none; \}/,
  );
  const game = readGameBundle();
  assert.match(game, /function setSideTab\(tab,/);
  assert.match(
    game,
    /setSideTab\(readSavedPanelGroup\(\) \|\| DEFAULT_PANEL_GROUP\);/,
  );
});

test("müzik API'si, düğmesi ve tercihi tanımlıdır", () => {
  assert.equal(typeof data.sfx.startMusic, "function");
  assert.equal(typeof data.sfx.stopMusic, "function");
  assert.equal(typeof data.sfx.isMusicEnabled, "function");
  assert.equal(typeof data.sfx.setMusicEnabled, "function");
  assert.equal(data.sfx.MUSIC_STORAGE_KEY, "yeni-ufuklar-music");
  assert.equal(data.sfx.isMusicEnabled(), false, "müzik varsayılan kapalı");

  // AudioContext'siz ortamda çökmemeli
  assert.doesNotThrow(() => data.sfx.startMusic());
  const before = data.sfx.isMusicEnabled();
  assert.equal(data.sfx.setMusicEnabled(true), true);
  assert.equal(data.sfx.isMusicEnabled(), true);
  assert.doesNotThrow(() => data.sfx.stopMusic());
  assert.equal(data.sfx.setMusicEnabled(before), before);

  const html = readProjectFile("index.html");
  assert.match(html, /id="music-button"/);
  assert.match(html, /aria-pressed="false" aria-label="Müziği aç"/);
  const game = readGameBundle();
  assert.match(game, /function updateMusicUI\(\)/);
  assert.match(game, /setMusicEnabled\(!isMusicEnabled\(\)\)/);
  assert.match(game, /updateMusicUI\(\);/);
  const css = readProjectFile("styles.css");
  assert.match(css, /\.music-button\[aria-pressed="false"\]/);
});
