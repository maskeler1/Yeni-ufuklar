"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

function loadI18n() {
  const sandbox = {
    console,
    localStorage: {
      store: {},
      getItem(key) {
        return this.store[key] ?? null;
      },
      setItem(key, value) {
        this.store[key] = String(value);
      },
    },
    document: {
      documentElement: { lang: "tr" },
      querySelectorAll() {
        return [];
      },
      getElementById() {
        return null;
      },
      addEventListener() {},
    },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("src/core/i18n.js"), sandbox, { filename: "i18n.js" });
  return { i18n: sandbox.YeniUfuklarData.i18n, sandbox };
}

test("i18n sözlüğü TR ve EN aynı anahtar kümesine sahip", () => {
  const { i18n } = loadI18n();
  const tr = Object.keys(i18n.DICT.tr);
  const en = Object.keys(i18n.DICT.en);
  assert.ok(tr.length >= 100, `sözlük küçük: ${tr.length} anahtar`);
  assert.deepEqual(
    [...tr].sort(),
    [...en].sort(),
    "TR/EN anahtarları eşleşmiyor",
  );
  for (const key of tr) {
    assert.ok(i18n.DICT.tr[key].length > 0, `TR boş değer: ${key}`);
    assert.ok(i18n.DICT.en[key].length > 0, `EN boş değer: ${key}`);
  }
});

test("index.html'deki tüm data-i18n anahtarları sözlükte var", () => {
  const { i18n } = loadI18n();
  const html = read("index.html");
  const keys = new Set();
  for (const match of html.matchAll(/data-i18n(?:-html)?="([^"]+)"/g))
    keys.add(match[1]);
  for (const match of html.matchAll(/data-i18n-attr="([^"]+)"/g)) {
    for (const pair of match[1].split(";")) {
      const [, key] = pair.split(":");
      if (key) keys.add(key);
    }
  }
  assert.ok(keys.size >= 60, `data-i18n anahtarı az: ${keys.size}`);
  for (const key of keys) {
    assert.ok(key in i18n.DICT.tr, `TR sözlükte eksik: ${key}`);
    assert.ok(key in i18n.DICT.en, `EN sözlükte eksik: ${key}`);
  }
});

test("Kabuk bağlamı: i18n betiği, dil düğmesi ve SW kaydı yerinde", () => {
  const html = read("index.html");
  assert.match(html, /<script src="src\/core\/i18n\.js" defer><\/script>/);
  assert.match(html, /id="lang-button"/);
  assert.match(html, /data-i18n="hero\.title"/);
  assert.match(html, /data-i18n-html="setup\.title"/);
  const sw = read("service-worker.js");
  assert.match(sw, /"\.\/src\/core\/i18n\.js"/);
});

test("Dinamik kabuk metinleri i18n üzerinden okunuyor", () => {
  const render = read("src/app/render.js");
  assert.match(render, /YeniUfuklarData\.i18n\?\.t\("action\.startWith"\)/);
  const actions = read("src/app/actions.js");
  assert.match(actions, /muteText\.t\("mute\.on"\)/);
  assert.match(actions, /musicText\.t\("music\.off"\)/);
});
