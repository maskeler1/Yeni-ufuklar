"use strict";

// 1. aşama — ekonomi çekirdeği: merkez bankası defteri, para basma ve
// enflasyon, altın/döviz piyasaları, ülkeler arası ürün ticareti ve enerjinin
// kaldırılması.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation, loadGame } = require("../helpers/simulate.js");

const root = path.join(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

function game(options = {}) {
  return createSimulation({ days: 1, ...options }).sim;
}
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

// ---- Merkez bankası -------------------------------------------------------

test("vergi geliri vergi türlerine ve cezalara bölünür, toplam korunur", () => {
  const sim = game();
  const parts = json(
    sim,
    "globalThis.YeniUfuklarData.centralBank.splitTaxIncome(state, 100)",
  );
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 100) < 0.05, `toplam ${total}`);
  for (const key of ["kdv", "gelir", "kurumlar", "trafikCezasi", "vergiCezasi"])
    assert.ok(parts[key] > 0, key);
  assert.ok(parts.kdv > parts.emlak, "KDV en büyük kalemlerden");
  assert.ok(parts.trafikCezasi < 5 && parts.vergiCezasi < 5, "cezalar küçük");
});

test("defter hazinedeki gerçek değişimle birebir uyuşur", () => {
  const run = createSimulation({ strategy: "good", days: 25, seed: 4 });
  const sim = run.sim;
  const summary = json(
    sim,
    "globalThis.YeniUfuklarData.centralBank.summary(state)",
  );
  const start = 1000; // başlangıç hazinesi (oyun birimi)
  const money = sim.read("state.money");
  assert.ok(summary.monthly.days <= 30);
  assert.ok(
    Math.abs(summary.monthly.net - (money - start)) < 1,
    `defter net ${summary.monthly.net}, hazine farkı ${money - start}`,
  );
  assert.ok(summary.monthly.income.kdv > 0, "KDV gelir yazılmış");
  assert.ok(summary.monthly.expense.yatirim > 0, "yatırım gideri yazılmış");
  assert.ok(summary.daily.totalIncome > 0, "bugünün geliri var");
});

test("defter yalnız son 30 günü tutar", () => {
  const run = createSimulation({ days: 45, seed: 2 });
  const days = json(run.sim, "state.centralBank.days.map((d) => d.day)");
  assert.ok(days.length <= 30);
  assert.equal(days[days.length - 1], run.sim.read("state.day") - 1);
});

test("para basmak hazineyi artırır, enflasyonu yükseltir, parayı düşürür", () => {
  const sim = game();
  const before = json(
    sim,
    "({ money: state.money, fx: state.currency.fxDrift, infl: globalThis.YeniUfuklarData.currency.inflationOf(state), income: ratesFor(state).money })",
  );
  const result = json(
    sim,
    "globalThis.YeniUfuklarData.centralBank.print(state, 250)",
  );
  assert.equal(result.ok, true);
  const after = json(
    sim,
    "({ money: state.money, fx: state.currency.fxDrift, infl: globalThis.YeniUfuklarData.currency.inflationOf(state), boost: state.centralBank.printBoost, factor: globalThis.YeniUfuklarData.centralBank.incomeFactor(state), import: globalThis.YeniUfuklarData.centralBank.importFactor(state), income: ratesFor(state).money, printed: state.centralBank.printed })",
  );
  assert.equal(after.money, before.money + 250);
  assert.equal(after.printed, 250);
  assert.ok(after.boost > 0, "basım enflasyonu");
  assert.ok(after.infl > before.infl, "enflasyon yükseldi");
  assert.ok(after.fx > before.fx, "kur yükseldi (para değer kaybetti)");
  assert.ok(after.factor < 1, "vergi gelirinin gerçek değeri erir");
  assert.ok(after.import > 1, "ithalat pahalılaşır");
  assert.ok(after.income < before.income, "günlük gelir düştü");
  const ledger = json(sim, "state.centralBank.today.income");
  assert.equal(ledger.basim, 250, "basım deftere yazıldı");
});

test("daha çok basmak daha çok enflasyon ve kur kaybı getirir", () => {
  const small = json(
    game(),
    "globalThis.YeniUfuklarData.centralBank.previewPrint(state, 50)",
  );
  const big = json(
    game(),
    "globalThis.YeniUfuklarData.centralBank.previewPrint(state, 500)",
  );
  assert.ok(big.inflationRise > small.inflationRise * 5);
  assert.ok(big.depreciation > small.depreciation * 5);
  assert.equal(
    json(game(), "globalThis.YeniUfuklarData.centralBank.print(state, 77)").ok,
    false,
    "yalnız tanımlı adımlar",
  );
});

test("basmayı bırakınca basım enflasyonu söner", () => {
  const run = createSimulation({ days: 1, seed: 9 });
  // Ölçülen şey sönme hızı, hayatta kalma değil: hiç oynanmayan oyun 40
  // günde çökerse günlük adım durur. Yenilgi kapatılır.
  run.sim.run("endDefeat = function () {};");
  run.sim.run("globalThis.YeniUfuklarData.centralBank.print(state, 500);");
  const first = run.sim.read("state.centralBank.printBoost");
  for (let i = 0; i < 40; i += 1) run.sim.run("advanceDay();");
  const later = run.sim.read("state.centralBank.printBoost");
  assert.ok(later < first / 2, `${first} → ${later}`);
});

test("altın rezervi alınıp satılır; alış-satış farkı vardır", () => {
  const sim = game();
  const money = sim.read("state.money");
  const buy = json(
    sim,
    'globalThis.YeniUfuklarData.centralBank.tradeReserve(state, "gold", 100)',
  );
  assert.equal(buy.ok, true);
  assert.equal(sim.read("state.money"), money - 100);
  assert.ok(sim.read("state.centralBank.reserves.gold") > 0);
  const sell = json(
    sim,
    'globalThis.YeniUfuklarData.centralBank.tradeReserve(state, "gold", -1000)',
  );
  assert.equal(sell.ok, true);
  const back = sim.read("state.money");
  assert.ok(back < money && back > money - 5, "küçük bir fark kalır");
  assert.equal(
    json(
      sim,
      'globalThis.YeniUfuklarData.centralBank.tradeReserve(state, "eur", -50)',
    ).ok,
    false,
    "olmayan rezerv satılamaz",
  );
});

test("rezerv para basımının kura etkisini yumuşatır", () => {
  const plain = json(
    game(),
    "globalThis.YeniUfuklarData.centralBank.previewPrint(state, 250)",
  );
  const sim = game();
  sim.run(
    'globalThis.YeniUfuklarData.centralBank.tradeReserve(state, "usd", 500);',
  );
  const shielded = json(
    sim,
    "globalThis.YeniUfuklarData.centralBank.previewPrint(state, 250)",
  );
  assert.ok(shielded.depreciation < plain.depreciation);
});

// ---- Piyasalar -------------------------------------------------------------

test("piyasalar gerçek başlangıç fiyatlarıyla açılır", () => {
  const sim = game();
  const prices = json(sim, "state.markets.prices");
  assert.ok(prices.gold > 3000 && prices.gold < 4500, `altın ${prices.gold}`);
  assert.ok(prices.silver > 30 && prices.silver < 60);
  assert.ok(prices.eurusd > 1 && prices.eurusd < 1.2);
});

test("savaş altını ve doları yükseltir; Avrupa savaşı euroyu düşürür", () => {
  const sim = game();
  const before = json(sim, "state.markets.prices");
  sim.run(
    'globalThis.YeniUfuklarData.markets.shock(state, "war", { countries: ["TUR", "USA"] });',
  );
  const mid = json(sim, "state.markets.prices");
  assert.ok(mid.gold > before.gold);
  assert.ok(mid.silver > before.silver);
  assert.ok(mid.usdIndex > before.usdIndex);
  assert.ok(mid.eurusd < before.eurusd);
  const europe = game();
  europe.run(
    'globalThis.YeniUfuklarData.markets.shock(state, "war", { countries: ["DEU"] });',
  );
  const eu = json(europe, "state.markets.prices");
  assert.ok(eu.eurusd < mid.eurusd, "Avrupa varsa euro daha çok düşer");
  sim.run('globalThis.YeniUfuklarData.markets.shock(state, "peace");');
  assert.ok(
    sim.read("state.markets.prices.gold") < mid.gold,
    "barış yatıştırır",
  );
});

test("savaş ilanı piyasaları ve tahıl fiyatlarını oynatır", () => {
  const actions = read("src/core/war.js");
  assert.match(actions, /data\.markets\?\.shock\?\.\(state, "war"/);
  assert.match(actions, /data\.goods\?\.shock\?\.\(state, 0\.05\)/);
  assert.match(read("src/core/crises.js"), /shock\?\.\(state, "crisis"/);
});

test("fiyatlar günlük oynar ama makul sınırlarda kalır", () => {
  const run = createSimulation({ days: 200, seed: 5 });
  const prices = json(run.sim, "state.markets.prices");
  const assets = json(run.sim, "globalThis.YeniUfuklarData.markets.ASSETS");
  for (const [id, asset] of Object.entries(assets)) {
    assert.ok(prices[id] >= asset.min && prices[id] <= asset.max, id);
    assert.ok(
      Math.abs(prices[id] / asset.base - 1) < 0.6,
      `${id} başlangıçtan çok uzaklaşmamalı`,
    );
  }
  assert.ok(json(run.sim, "state.markets.history").length <= 30);
});

test("bozuk piyasa kaydı temizlenir", () => {
  const sim = game();
  const out = json(
    sim,
    'globalThis.YeniUfuklarData.markets.normalizeState({ markets: { prices: { gold: "x", silver: -5, eurusd: 99 }, history: [null, { day: "a" }] } })',
  );
  assert.ok(out.prices.gold > 3000);
  assert.equal(out.prices.silver, 12, "alt sınır");
  assert.equal(out.prices.eurusd, 1.6, "üst sınır");
  assert.deepEqual(out.history, []);
});

// ---- Ürün ticareti ---------------------------------------------------------

test("üretim/tüketim oranları gerçek veriye dayanır", () => {
  const sim = game();
  const ratio = (country, good) =>
    sim.read(
      `globalThis.YeniUfuklarData.goods.production(${JSON.stringify(country)}, ${JSON.stringify(good)}) / globalThis.YeniUfuklarData.goods.consumption(${JSON.stringify(country)}, ${JSON.stringify(good)})`,
    );
  assert.ok(ratio("turkiye", "crudeOil") < 0.15, "Türkiye petrol ithalatçısı");
  assert.ok(ratio("brezilya", "crudeOil") > 1, "Brezilya petrol fazlası");
  assert.ok(ratio("abd", "wheat") > 1.2, "ABD buğday ihracatçısı");
  assert.ok(ratio("japonya", "wheat") < 0.3, "Japonya buğday ithalatçısı");
  assert.ok(ratio("hindistan", "rice") > 1, "Hindistan pirinç fazlası");
  assert.ok(
    ratio("turkiye", "sunflowerOil") < 1,
    "Türkiye ayçiçek yağı ithal eder",
  );
});

test("satıcı ülke ne kadar satacağına kendisi karar verir", () => {
  const sim = game();
  sim.run(
    'state.goods.rivals.abd.wheat = 200; const rel = state.diplomacy.find((d) => d.countryId === "abd"); rel.relation = 80;',
  );
  const friendly = json(
    sim,
    'globalThis.YeniUfuklarData.goods.offerFrom(state, "abd", "wheat")',
  );
  assert.ok(friendly.qty > 0, "fazlası olan dost ülke satar");
  sim.run('state.diplomacy.find((d) => d.countryId === "abd").relation = 20;');
  const cold = json(
    sim,
    'globalThis.YeniUfuklarData.goods.offerFrom(state, "abd", "wheat")',
  );
  assert.ok(cold.qty < friendly.qty, "ilişki kötüyse daha az satar");
  assert.ok(cold.price > friendly.price, "ve daha pahalıya satar");
  sim.run('state.diplomacy.find((d) => d.countryId === "abd").relation = 5;');
  assert.equal(
    json(
      sim,
      'globalThis.YeniUfuklarData.goods.offerFrom(state, "abd", "wheat")',
    ).reason,
    "relation",
  );
  // Kendi açığı olan ülke satmaz (stoğu tüketim tamponunun altında; ilişki
  // iyi olsa bile — başlangıç ilişkileri artık ülke çiftine göre)
  sim.run(
    'state.goods.rivals.japonya.crudeOil = 0; state.diplomacy.find((d) => d.countryId === "japonya").relation = 80;',
  );
  assert.equal(
    json(
      sim,
      'globalThis.YeniUfuklarData.goods.offerFrom(state, "japonya", "crudeOil")',
    ).qty,
    0,
  );
  const world = json(
    sim,
    'globalThis.YeniUfuklarData.goods.offerFrom(state, "dunya", "wheat")',
  );
  assert.ok(world.price > friendly.price, "dünya piyasası daha pahalı");
});

test("savaştaki ülke satmaz", () => {
  const sim = game();
  sim.run(
    'state.goods.rivals.abd.wheat = 200; state.wars = [{ id: "w1", phase: "active", attacker: { countryId: "turkiye", iso: "TUR" }, defender: { countryId: "abd", iso: "USA" } }];',
  );
  const offer = json(
    sim,
    'globalThis.YeniUfuklarData.goods.offerFrom(state, "abd", "wheat")',
  );
  assert.equal(offer.qty, 0);
  assert.equal(offer.reason, "war");
});

test("satın alma hazineden öder, stoğu artırır, satıcıya para verir", () => {
  const sim = game();
  sim.run(
    'state.goods.rivals.abd.wheat = 200; state.diplomacy.find((d) => d.countryId === "abd").relation = 80;',
  );
  const before = json(
    sim,
    "({ money: state.money, stock: state.goods.stock.wheat, seller: state.goods.rivals.abd.wheat, rivalMoney: state.rivals.find((r) => r.id === 'abd').money })",
  );
  const res = json(
    sim,
    'globalThis.YeniUfuklarData.goods.buy(state, "wheat", 10, "abd")',
  );
  assert.equal(res.ok, true);
  assert.equal(res.qty, 10);
  const after = json(
    sim,
    "({ money: state.money, stock: state.goods.stock.wheat, seller: state.goods.rivals.abd.wheat, rivalMoney: state.rivals.find((r) => r.id === 'abd').money, ledger: state.centralBank.today.expense.ithalat })",
  );
  assert.ok(Math.abs(after.money - (before.money - res.cost)) < 0.01);
  assert.equal(after.stock, before.stock + 10);
  assert.equal(after.seller, before.seller - 10);
  assert.ok(after.rivalMoney > before.rivalMoney);
  assert.ok(
    Math.abs(after.ledger - res.cost) < 0.01,
    "ithalat deftere yazıldı",
  );
});

test("otomatik ithalat stoğu korur; para bitince kıtlık istikrarı düşürür", () => {
  const run = createSimulation({ days: 20, seed: 6 });
  const stock = json(run.sim, "state.goods.stock");
  const cons = run.sim.read(
    'globalThis.YeniUfuklarData.goods.consumption("turkiye", "crudeOil")',
  );
  assert.ok(stock.crudeOil >= cons * 9, "petrol stoğu hedefte tutuluyor");
  const poor = game();
  poor.run(
    "state.money = 0; state.goods.stock.crudeOil = 0; state.stability = 60; state.military = null;",
  );
  const before = poor.read("state.stability");
  for (let i = 0; i < 3; i += 1)
    poor.run(
      "state.money = 0; globalThis.YeniUfuklarData.goods.tickDaily(state, () => 0.5);",
    );
  assert.equal(poor.read("state.goods.shortage.crudeOil"), 3);
  assert.ok(poor.read("state.stability") < before, "kıtlık istikrarı düşürür");
});

test("otomatik ithalat kapatılabilir", () => {
  const sim = game();
  sim.run(
    'globalThis.YeniUfuklarData.goods.setAuto(state, "crudeOil", false); state.goods.stock.crudeOil = 5;',
  );
  sim.run("globalThis.YeniUfuklarData.goods.tickDaily(state, () => 0.5);");
  assert.ok(
    sim.read("state.goods.stock.crudeOil") < 5,
    "otomatik alım yapılmadı",
  );
});

test("satış hazineye para kazandırır", () => {
  const sim = game();
  const money = sim.read("state.money");
  const res = json(
    sim,
    'globalThis.YeniUfuklarData.goods.sell(state, "wheat", 20)',
  );
  assert.equal(res.ok, true);
  assert.ok(res.earned > 0);
  assert.ok(sim.read("state.money") > money);
});

// ---- Enerji kalktı, kayıt taşıması ------------------------------------------

test("yeni oyunda enerji kaynağı yok", () => {
  const sim = game();
  assert.equal(sim.read("state.energy"), undefined);
  assert.equal(sim.read("state.multipliers.energy"), undefined);
  assert.equal(sim.read("ratesFor(state).energy"), undefined);
  assert.deepEqual(json(sim, "state.exportShare"), { food: 100 });
});

test("eski kayıt taşınır: enerji atılır, enerji araştırması sanayi gelirine döner", () => {
  const sim = loadGame({ seed: 1 });
  const out = json(
    sim,
    'globalThis.YeniUfuklarData.sanitizeState({ day: 5, money: 100, energy: 300, food: 100, science: 1, stability: 60, industry: 1, power: 2, farms: 1, labs: 1, tech: 1, researched: ["smart-grid", "renewables"], multipliers: { money: 1, energy: 1.5, food: 1, science: 1 }, rivals: [{ id: "abd", name: "ABD", flag: "x", energy: 100, money: 1 }], exportShare: { energy: 50, food: 25 } })',
  );
  assert.equal(out.energy, undefined);
  assert.equal(out.multipliers.energy, undefined);
  assert.ok(Math.abs(out.multipliers.money - 1.06 * 1.08) < 1e-9);
  assert.equal(out.rivals[0].energy, undefined);
  assert.deepEqual(out.exportShare, { food: 25 });
  assert.equal(out.power, 2, "santraller savunma sanayii olarak kalır");
});

test("eski kayıt yüklenince merkez bankası, piyasalar ve stoklar kurulur", () => {
  const sim = game();
  sim.run(
    "delete state.centralBank; delete state.markets; delete state.goods; globalThis.YeniUfuklarData.centralBank.normalizeState(state); globalThis.YeniUfuklarData.markets.normalizeState(state); globalThis.YeniUfuklarData.goods.normalizeState(state);",
  );
  assert.ok(sim.read("state.centralBank.printBoost") === 0);
  assert.ok(sim.read("state.markets.prices.gold") > 0);
  assert.ok(sim.read("state.goods.stock.wheat") > 0);
  const keys = json(
    sim,
    "Object.keys(globalThis.YeniUfuklarData.sanitizeState({ ...state }))",
  );
  for (const key of ["centralBank", "markets", "goods"])
    assert.ok(keys.includes(key), `${key} kayıtta korunur`);
});

// ---- Arayüz ve çeviri -------------------------------------------------------

test("Ekonomi grubunda merkez bankası, dış ticaret ve piyasalar paneli var", () => {
  const html = read("index.html");
  for (const id of [
    "bank-panel",
    "bank-ledger-body",
    "bank-print-button",
    "bank-reserve-buy",
    "goods-panel",
    "goods-body",
    "goods-buy",
    "markets-panel",
    "market-list",
    "inflation-value",
  ])
    assert.match(html, new RegExp(`id="${id}"`), id);
  assert.match(html, /class="panel bank-panel" data-group="ekonomi"/);
  assert.doesNotMatch(
    html,
    /energy-value|export-energy|aid-type" value="energy"/,
  );
});

test("yeni metinler TR ve EN olarak tanımlı", () => {
  const sim = loadGame({ seed: 1 });
  const dict = json(sim, "globalThis.YeniUfuklarData.i18n.DICT");
  const keys = Object.keys(dict.tr).filter((k) =>
    /^(bank|goods|mkt)\./.test(k),
  );
  assert.ok(keys.length > 60);
  for (const key of keys) assert.equal(typeof dict.en[key], "string", key);
  const html = read("index.html");
  for (const match of html.matchAll(/data-i18n="((?:bank|goods|mkt)\.[^"]+)"/g))
    assert.equal(typeof dict.tr[match[1]], "string", match[1]);
});

// 0.52.0 — para basma çift ölçek hatası: geç oyunda (fiyat ölçeği > 1)
// basımın etkisi önizlemenin onlarca katıydı.
test("geç oyunda basımın etkisi önizlemeyle aynı", () => {
  const sim = game();
  sim.run(
    "globalThis.YeniUfuklarData.config.price = (state, base) => base * 40;",
  );
  const preview = json(
    sim,
    "globalThis.YeniUfuklarData.centralBank.previewPrint(state, 50)",
  );
  const before = json(
    sim,
    "({ money: state.money, boost: state.centralBank.printBoost, fx: state.currency.fxDrift })",
  );
  const result = json(
    sim,
    "globalThis.YeniUfuklarData.centralBank.print(state, 50)",
  );
  assert.equal(result.ok, true);
  assert.equal(result.units, preview.amount, "hazineye giren = önizleme");
  assert.ok(
    Math.abs(result.inflationRise - preview.inflationRise) < 1e-9,
    `enflasyon ${result.inflationRise} / önizleme ${preview.inflationRise}`,
  );
  assert.ok(Math.abs(result.ratio - preview.ratio) < 1e-9);
  const after = json(
    sim,
    "({ money: state.money, boost: state.centralBank.printBoost, fx: state.currency.fxDrift })",
  );
  assert.ok(Math.abs(after.money - before.money - preview.amount) < 0.01);
  assert.ok(
    Math.abs(after.fx / before.fx - (1 + preview.depreciation)) < 1e-9,
    "kur kaybı önizlemedeki kadar",
  );
});
