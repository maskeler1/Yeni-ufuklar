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
  "src/core/save-validation.js",
];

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

test("kısayol haritası beklenen tuşları tanımlar", () => {
  assert.deepEqual(
    Object.entries(data.shortcuts.SHORTCUTS)
      .map(([key, action]) => `${key}:${action}`)
      .sort(),
    [
      " :toggle-pause",
      "1:speed-1",
      "2:speed-2",
      "3:speed-4",
      "S:save",
      "Spacebar:toggle-pause",
      "L:load",
      "s:save",
      "l:load",
    ].sort(),
  );
});

test("çözümleyici temel tuşları doğru eylemlere bağlar", () => {
  assert.equal(data.shortcuts.resolveShortcut({ key: " " }), "toggle-pause");
  assert.equal(
    data.shortcuts.resolveShortcut({ key: "Spacebar" }),
    "toggle-pause",
  );
  assert.equal(data.shortcuts.resolveShortcut({ key: "1" }), "speed-1");
  assert.equal(data.shortcuts.resolveShortcut({ key: "2" }), "speed-2");
  assert.equal(data.shortcuts.resolveShortcut({ key: "3" }), "speed-4");
  assert.equal(data.shortcuts.resolveShortcut({ key: "s" }), "save");
  assert.equal(data.shortcuts.resolveShortcut({ key: "S" }), "save");
  assert.equal(data.shortcuts.resolveShortcut({ key: "l" }), "load");
  assert.equal(data.shortcuts.resolveShortcut({ key: "L" }), "load");
});

test("düzenleyici tuşlar ve bilinmeyen tuşlar yok sayılır", () => {
  assert.equal(
    data.shortcuts.resolveShortcut({ key: "s", ctrlKey: true }),
    null,
  );
  assert.equal(
    data.shortcuts.resolveShortcut({ key: "s", metaKey: true }),
    null,
  );
  assert.equal(
    data.shortcuts.resolveShortcut({ key: "1", altKey: true }),
    null,
  );
  assert.equal(data.shortcuts.resolveShortcut({ key: "Enter" }), null);
  assert.equal(data.shortcuts.resolveShortcut({ key: "q" }), null);
  assert.equal(data.shortcuts.resolveShortcut(null), null);
  assert.equal(data.shortcuts.resolveShortcut({}), null);
  assert.equal(data.shortcuts.resolveShortcut({ key: 5 }), null);
});

test("oyun kodu klavye olaylarını çözümleyiciye bağlar", () => {
  const game = readGameBundle();
  assert.match(game, /function applyShortcut\(action\)/);
  assert.match(game, /function handleShortcut\(event\)/);
  assert.match(game, /document\.addEventListener\("keydown", handleShortcut\)/);
  assert.match(game, /resolveShortcut\(event\)/);
  assert.match(game, /dialog\[open\]/);
  assert.match(game, /event\.preventDefault\(\)/);
  assert.match(game, /action === "toggle-pause"/);
  assert.match(game, /action === "save"/);
  assert.match(game, /action === "load"/);
  assert.match(game, /action\.startsWith\("speed-"\)/);
});

test("girdi odaktayken kısayollar tetiklenmez", () => {
  const game = readGameBundle();
  const handler = game.slice(
    game.indexOf("function isFormFieldTarget("),
    game.indexOf('document.addEventListener("keydown"'),
  );
  assert.match(handler, /input, select, textarea, button/);
  assert.match(handler, /isContentEditable/);
  assert.match(handler, /dialog\[open\]/);
});

test("arayüz kısayol ipuçlarını gösterir", () => {
  const html = readProjectFile("index.html");
  assert.match(html, /class="shortcut-hint"/);
  assert.match(html, /<kbd>Boşluk<\/kbd>/);
  assert.match(html, /<kbd>S<\/kbd>/);
  assert.match(html, /<kbd>L<\/kbd>/);
  const css = readProjectFile("styles.css");
  assert.match(css, /\.shortcut-hint/);
  assert.match(css, /kbd/);
});

test("kısayol modülü sayfada game.js'den önce yüklenir", () => {
  const html = readProjectFile("index.html");
  const scriptPaths = [
    ...html.matchAll(/<script\s+src="([^"]+)"\s+defer><\/script>/g),
  ].map((match) => match[1]);
  const shortcutIndex = scriptPaths.indexOf("src/core/shortcuts.js");
  const gameIndex = scriptPaths.indexOf("src/app/core.js");
  assert.ok(shortcutIndex >= 0, "kısayol modülü sayfada yükleniyor");
  assert.ok(
    shortcutIndex < gameIndex,
    "kısayol modülü game.js'den önce yüklenmeli",
  );
});

test("hız kademesi yalnızca geçerli seçeneklerle atanır", () => {
  const game = readGameBundle();
  assert.match(
    game,
    /if \(!\["1", "2", "4"\]\.includes\(nextSpeed\)\) return;/,
  );
  // Ticker geçersiz/boş değerde donmaz, en az1 adım atar
  assert.match(
    game,
    /const speed = Math\.max\(1, Number\(elements\.speed\.value\) \|\| 1\)/,
  );
});
