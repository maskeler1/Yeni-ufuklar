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
const fixture = JSON.parse(read("tests/fixtures/save-v1.json"));

test("madde10 · Araçlar menüsünde dosya ve kod yolları görünür", () => {
  const tools = html.slice(
    html.indexOf('id="tools-panel"'),
    html.indexOf("</div>", html.indexOf('id="tools-panel"')) + 6,
  );
  assert.match(tools, /id="export-button"/, "dosya indirme");
  assert.match(tools, /id="import-button"/, "dosya yükleme");
  assert.match(tools, /id="save-code-get"/, "kod kopyalama");
  assert.match(tools, /id="save-code-load"/, "kod ile yükleme");
  assert.match(tools, /id="save-code-area"/, "kod kutusu");
  assert.match(tools, /id="import-file"/);
});

test("madde10 · kayıt kodu aynı imzalı yükü kullanır, biçim değişmez", () => {
  assert.match(actions, /function buildExportPayload\(pretty = true\)/);
  // Dosya indirme pretty, kod tek satır (compact)
  assert.match(actions, /buildExportPayload\(false\)/);
  assert.match(actions, /function showSaveCode\(\)/);
  assert.match(actions, /async function loadSaveCode\(\)/);
  assert.match(actions, /async function applySaveText\(raw, origin\)/);
  assert.match(actions, /saveIntegrity\.signPayload\(/);
  assert.match(actions, /saveIntegrity\.verifyPayload\(saved\)/);
  assert.match(actions, /validateSave\(saved\)/);
  assert.match(actions, /writeSave\(SINGLE_SLOT, raw\)/);
});

test("madde10 · dosya ve kod aynı doğrulama yolundan geçer", () => {
  assert.match(actions, /if \(file\.size > 256_000\)/);
  assert.match(actions, /await applySaveText\(await file\.text\(\), "file"\)/);
  assert.match(actions, /await applySaveText\(raw, "code"\)/);
  assert.match(actions, /raw\.length > 256_000/);
});

test("madde10 · sunucu tarafı kayıt yok (kod yalnız yerelde üretilir)", () => {
  const savePath = actions.slice(
    actions.indexOf("function buildExportPayload"),
    actions.indexOf("async function importGame"),
  );
  assert.equal(
    /fetch\s*\(|XMLHttpRequest|WebSocket|navigator\.sendBeacon/.test(savePath),
    false,
  );
  assert.match(actions, /navigator\.clipboard\.writeText\(payload\)/);
});

test("madde10 · i18n anahtarları TR ve EN'de var", () => {
  for (const key of [
    "save.codeGet",
    "save.codeLoad",
    "save.codeArea",
    "save.codeCopied",
    "save.codeShown",
    "save.codeEmpty",
    "save.codeTooLong",
    "save.codeInvalid",
    "save.codeLoaded",
    "save.codeNoGame",
  ]) {
    assert.equal(
      (i18n.match(new RegExp(`"${key}"`, "g")) || []).length,
      2,
      key,
    );
  }
});

test("madde10 · eski kayıt biçimi değişmedi (v1 örneği hâlâ geçerli)", () => {
  assert.equal(fixture.version, 1);
  assert.equal(typeof fixture.state.day, "number");
  assert.equal(typeof fixture.state.countryId, "string");
  // Yeni alan zorunlu değil: eski kayıtta speed olmasa da yüklenir
  const data = read("src/core/save-validation.js");
  assert.match(data, /saved\.speed !== undefined/);
});
