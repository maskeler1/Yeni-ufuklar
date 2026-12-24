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
    html.indexOf("</header>", html.indexOf('id="tools-panel"')),
  );
  assert.match(tools, /id="export-button"/, "dosya indirme");
  assert.match(tools, /id="import-button"/, "dosya yükleme");
  assert.match(tools, /id="save-code-get"/, "kod kopyalama");
  assert.match(tools, /id="save-code-load"/, "kod ile yükleme");
  assert.match(tools, /id="save-code-area"/, "kod kutusu");
  assert.match(tools, /id="import-file"/);
});

test("madde10 · kayıt kodu aynı imzalı yükü kullanır", () => {
  assert.match(actions, /function buildExportPayload\(pretty = true\)/);
  // Dosya indirme pretty; kod tek satır, ondalıkları kısaltılmış ve imzalı
  assert.match(actions, /function buildCodePayload\(\)/);
  assert.match(actions, /saveCode\.trimNumbers\(exportBody\(\)\)/);
  assert.match(actions, /async function showSaveCode\(\)/);
  assert.match(actions, /async function loadSaveCode\(\)/);
  assert.match(actions, /async function applySaveText\(raw, origin\)/);
  assert.match(actions, /saveIntegrity\.signPayload\(/);
  assert.match(actions, /saveIntegrity\.verifyPayload\(saved\)/);
  assert.match(actions, /validateSave\(saved\)/);
  // Kısa kod açılır; yuvaya her zaman açılmış JSON yazılır
  assert.match(actions, /await saveCode\.toJson\(raw\)/);
  assert.match(actions, /writeSave\(SINGLE_SLOT, json\)/);
});

test("madde10 · dosya ve kod aynı doğrulama yolundan geçer", () => {
  assert.match(actions, /if \(file\.size > SAVE_INPUT_LIMIT\)/);
  assert.match(actions, /await applySaveText\(await file\.text\(\), "file"\)/);
  assert.match(actions, /await applySaveText\(raw, "code"\)/);
  assert.match(actions, /raw\.length > SAVE_INPUT_LIMIT/);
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

// ——— Madde-D — kısa kayıt kodu (davranış testleri) ———

const vm = require("node:vm");
const zlib = require("node:zlib");

const NODE_STREAMS = {
  CompressionStream,
  DecompressionStream,
  Response,
  Blob,
  TextDecoder,
  btoa,
  atob,
};

function loadSaveCode() {
  const context = vm.createContext({ ...NODE_STREAMS });
  vm.runInContext(read("src/core/save-code.js"), context, {
    filename: "src/core/save-code.js",
  });
  return context.YeniUfuklarData.saveCode;
}

const saveCode = loadSaveCode();

// Gerçek oyunu başsız yükler, Node akışlarını bağlar ve N gün oynatır.
function playedGame(days) {
  const { createSimulation } = require("../helpers/simulate.js");
  const run = createSimulation({
    strategy: "good",
    mode: "endless",
    days,
    seed: 5,
  });
  Object.assign(run.sim.ctx, NODE_STREAMS);
  return run.sim;
}

test("madde-D · kod öneki, yalnız URL-güvenli karakterler ve gidiş-dönüş", async () => {
  const json = JSON.stringify({ a: 1, b: "çğış", c: [1.5, 2, 3] });
  const code = await saveCode.encode(json);
  assert.ok(code.startsWith("NOVA1:"));
  assert.match(code.slice(6), /^[A-Za-z0-9_-]+$/);
  assert.equal(await saveCode.decode(code), json);
  // Kopyalarken araya giren boşluk/satır sonu sorun olmaz
  const wrapped = `  ${code.slice(0, 20)}\n${code.slice(20)}  `;
  assert.equal(await saveCode.decode(wrapped), json);
  // Eski JSON kodu olduğu gibi geçer
  assert.equal(await saveCode.toJson(json), json);
  assert.equal(saveCode.isCode(json), false);
});

test("madde-D · trimNumbers ondalıkları 7 basamağa indirir, kaynağı değiştirmez", () => {
  const source = {
    gdp: 3987208048284.2036,
    rate: 2.5413366160806943,
    small: 0.000123456789,
    whole: 120,
    text: "1.23456789",
    list: [1, 0.1 + 0.2],
  };
  const out = saveCode.trimNumbers(source);
  assert.equal(out.gdp, 3987208000000);
  assert.equal(out.rate, 2.541337);
  assert.ok(out.small > 0, "küçük pozitif sayı sıfıra düşmemeli");
  assert.equal(out.whole, 120);
  assert.equal(out.text, "1.23456789");
  assert.equal(out.list[1], 0.3);
  assert.equal(source.rate, 2.5413366160806943, "kaynak nesne değişmemeli");
});

test("madde-D · bozuk ve aşırı büyük kod reddedilir", async () => {
  await assert.rejects(saveCode.decode("NOVA1:@@@@"));
  await assert.rejects(saveCode.decode("NOVA1:"));
  await assert.rejects(saveCode.decode("NOVA1:AAAAAAAA"));
  // Sıkıştırma bombası: 5 milyon boşluk birkaç KB'a sıkışır, açılmamalı
  const bomb = zlib.deflateRawSync(Buffer.alloc(5_000_000, 32));
  const bombCode = `NOVA1:${bomb.toString("base64url")}`;
  assert.ok(bombCode.length < 20_000);
  await assert.rejects(saveCode.decode(bombCode), /çok büyük/);
});

test("madde-D · 60 günlük kayıtta kod eski JSON'un en az %70 altında ve geri yükleniyor", async () => {
  const sim = playedGame(60);
  const oldCode = sim.read("buildExportPayload(false)");
  const json = sim.read("buildCodePayload()");
  const code = await sim.run(
    "globalThis.YeniUfuklarData.saveCode.encode(buildCodePayload())",
  );
  assert.ok(code.startsWith("NOVA1:"));
  assert.ok(
    code.length < oldCode.length * 0.3,
    `kod ${code.length} karakter, eski JSON ${oldCode.length}`,
  );
  // Kısaltılmış yük imzalı ve doğrulanıyor
  assert.equal(
    sim.read(`globalThis.YeniUfuklarData.saveIntegrity.verifyPayload(${json})`),
    true,
  );

  const before = JSON.parse(
    sim.read(
      "JSON.stringify({ day: state.day, money: state.money, labs: state.labs })",
    ),
  );
  sim.run("state.day = 2; state.money = 1; state.labs = 0;");
  sim.ctx.__code = code;
  const ok = await sim.run('applySaveText(globalThis.__code, "code")');
  assert.equal(ok, true, "kısa kod yüklenmeli");
  const after = JSON.parse(
    sim.read(
      "JSON.stringify({ day: state.day, money: state.money, labs: state.labs })",
    ),
  );
  assert.equal(after.day, before.day);
  assert.equal(after.labs, before.labs);
  assert.ok(
    Math.abs(after.money - before.money) <= Math.abs(before.money) * 1e-6,
  );
});

test("madde-D · eski JSON kodu ve 256 binden büyük kayıt dosyası hâlâ yükleniyor", async () => {
  const sim = playedGame(60);
  const pretty = sim.read("buildExportPayload(true)");
  assert.ok(pretty.length > 256_000, `dosya ${pretty.length} karakter`);
  const day = sim.read("state.day");
  sim.run("state.day = 3;");
  sim.ctx.__file = pretty;
  assert.equal(await sim.run('applySaveText(globalThis.__file, "code")'), true);
  assert.equal(sim.read("state.day"), day);

  const legacy = sim.read("buildExportPayload(false)");
  sim.run("state.day = 4;");
  sim.ctx.__legacy = legacy;
  assert.equal(
    await sim.run('applySaveText(globalThis.__legacy, "code")'),
    true,
  );
  assert.equal(sim.read("state.day"), day);

  sim.ctx.__bad = "NOVA1:bozuk";
  assert.equal(await sim.run('applySaveText(globalThis.__bad, "code")'), false);
  assert.equal(sim.read("state.day"), day, "bozuk kod durumu değiştirmemeli");
});

test("madde-D · 30. günden sonraki otomatik kayıt yeniden yüklenebiliyor", async () => {
  // Eski 256 bin sınırı ~20. günden sonra oyunun kendi kaydını reddediyordu.
  const sim = playedGame(30);
  const size = sim.read("buildSavePayload().length");
  // 0.38.0: kayıt küçüldü (kronik bir kez, dünya verisi yuvarlanmış).
  assert.ok(size > 100_000, `kayıt ${size} karakter`);
  const day = sim.read("state.day");
  await sim.run(
    "(async () => { const p = buildSavePayload(); await writeSave(SINGLE_SLOT, p); await writeSave(BACKUP_SLOT, p); state.day = 2; await loadGame(); })()",
  );
  assert.equal(sim.read("state.day"), day);
  const bridge = require("../../electron/save-bridge.cjs");
  assert.ok(
    bridge.MAX_PAYLOAD >= size * 4,
    "masaüstü kayıt köprüsü de büyük kaydı almalı",
  );
});
