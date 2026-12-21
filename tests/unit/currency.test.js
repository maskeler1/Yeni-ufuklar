"use strict";

// Ülke paraları: piyasa kuruyla yerel fiyat, oynanış değeri eşit.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createSimulation } = require("../helpers/simulate.js");

const root = path.join(__dirname, "../..");

function load() {
  const context = vm.createContext({});
  for (const file of [
    "src/data/countries.js",
    "src/core/game-config.js",
    "src/core/currency.js",
  ]) {
    const full = path.join(root, file);
    vm.runInContext(fs.readFileSync(full, "utf8"), context, { filename: full });
  }
  return context.YeniUfuklarData;
}

const data = load();
const C = data.currency;

test("her oyun ülkesinin kendi gerçek parası var", () => {
  const expected = {
    turkiye: ["TRY", "₺"],
    abd: ["USD", "$"],
    almanya: ["EUR", "€"],
    japonya: ["JPY", "¥"],
    hindistan: ["INR", "₹"],
    brezilya: ["BRL", "R$"],
  };
  for (const country of data.countries) {
    const info = C.infoFor(country.id);
    assert.deepEqual(
      [info.code, info.symbol],
      expected[country.id],
      country.id,
    );
    assert.ok(info.usdRate > 0, `${country.id} kur verisi`);
    assert.equal(info.ppp, undefined, "alım gücü çarpanı kullanılmıyor");
  }
  // Kaynak ve tarih kodda yazılı
  assert.match(C.SOURCE.fx, /ECB/);
  assert.match(C.SOURCE.fx, /2026/);
});

test("piyasa kuru: aynı birim her ülkede kendi parasıyla gerçekçi tutar", () => {
  const units = 240; // bir sanayi bölgesi
  const tr = C.toLocal({ countryId: "turkiye" }, units);
  const us = C.toLocal({ countryId: "abd" }, units);
  const jp = C.toLocal({ countryId: "japonya" }, units);
  assert.equal(C.UNIT_USD, 500_000);
  assert.equal(us, 120_000_000); // $120 milyon
  // Türkiye'de aynı iş ₺ ile, ABD'de $ ile; oran piyasa kuru kadar
  assert.ok(Math.abs(tr / us - C.CURRENCIES.turkiye.usdRate) < 1e-9);
  assert.ok(Math.abs(jp / us - C.CURRENCIES.japonya.usdRate) < 1e-9);
  // Kullanıcının örneği: ₺15.000 yaklaşık $300 eder
  const dollars = C.convert(15_000, "turkiye", "abd");
  assert.ok(dollars > 280 && dollars < 310, `$${dollars.toFixed(0)}`);
});

test("oynanış değeri eşit: para yalnız gösterimdir", () => {
  // Çeviri iki yönlü tutarlıdır; değerli para avantaj sağlamaz
  const local = C.toLocal({ countryId: "turkiye" }, 100);
  const back = C.convert(local, "turkiye", "abd") / C.UNIT_USD;
  assert.ok(Math.abs(back - 100) < 1e-6);
  const viaJapan = C.convert(
    C.convert(1_000_000, "almanya", "japonya"),
    "japonya",
    "almanya",
  );
  assert.ok(Math.abs(viaJapan - 1_000_000) < 1e-3);
});

test("biçim: kısa, okunur, işaretli", () => {
  const tr = { countryId: "turkiye" };
  // Başlangıç hazinesi (1000 birim) = 500 milyon $ değerinde
  assert.equal(C.format(tr, 1000, { lang: "tr" }), "₺25,6 milyar");
  assert.equal(
    C.format({ countryId: "abd" }, 1000, { lang: "en" }),
    "$500 million",
  );
  assert.equal(
    C.format({ countryId: "abd" }, 1000, { lang: "tr" }),
    "$500 milyon",
  );
  assert.match(C.format(tr, 50, { signed: true, lang: "tr" }), /^\+₺\d/);
  assert.match(C.format(tr, -50, { lang: "tr" }), /^−₺\d/);
  assert.equal(C.format(tr, NaN), "—");
  assert.match(C.formatFor("brezilya", 100, { lang: "tr" }), /^R\$/);
});

test("kur ve fiyat seviyesi oyunda enflasyonla kayar", () => {
  const state = { countryId: "turkiye", day: 1 };
  C.normalizeState(state);
  assert.equal(state.currency.code, "TRY");
  assert.equal(state.currency.priceLevel, 1);
  const before = C.toLocal(state, 100);
  for (let i = 0; i < 365; i += 1) C.tickDaily(state);
  const after = C.toLocal(state, 100);
  // Bir yılda yerel fiyat yaklaşık enflasyon kadar artar
  const growth = after / before - 1;
  assert.ok(
    Math.abs(growth - 0.35) < 0.05,
    `yıllık artış ${growth.toFixed(3)}`,
  );
  assert.ok(C.usdRate(state) > C.CURRENCIES.turkiye.usdRate);
  // ABD için kur kayması yok denecek kadar az
  const us = { countryId: "abd" };
  C.normalizeState(us);
  for (let i = 0; i < 365; i += 1) C.tickDaily(us);
  assert.ok(Math.abs(C.usdRate(us) - 1) < 0.01);
});

test("ülke değişince kayıtlı fiyat seviyesi sıfırlanır, bozuk değer onarılır", () => {
  const state = {
    countryId: "abd",
    currency: { code: "TRY", priceLevel: 9, fxDrift: 9 },
  };
  C.normalizeState(state);
  assert.deepEqual(
    { ...state.currency },
    { code: "USD", priceLevel: 1, fxDrift: 1 },
  );
  const broken = {
    countryId: "turkiye",
    currency: { code: "TRY", priceLevel: -1, fxDrift: "x" },
  };
  C.normalizeState(broken);
  assert.equal(broken.currency.priceLevel, 1);
  assert.equal(broken.currency.fxDrift, 1);
});

test("başlangıç hazinesi her ülkede 500 milyon $ değerinde ve birkaç fabrikalık", () => {
  const cfg = data.config;
  const industry = 240;
  assert.equal(cfg.STARTING_TREASURY, 1000);
  assert.ok(cfg.STARTING_TREASURY >= 4 * industry, "en az 4 sanayi bölgesi");
  assert.ok(cfg.STARTING_TREASURY < 6 * industry, "çok bol değil: 3-4 yatırım");
  assert.equal(
    C.toLocal({ countryId: "abd" }, cfg.STARTING_TREASURY),
    500_000_000,
  );
  for (const countryId of ["turkiye", "abd", "japonya"]) {
    const run = createSimulation({ countryId, days: 1 });
    assert.equal(run.sim.read("state.money"), 1000, countryId);
    assert.equal(
      run.sim.read("state.currency.code"),
      C.infoFor(countryId).code,
    );
  }
});

test("oyunda hazine ülke parasıyla yazılır (formatMoney)", () => {
  const run = createSimulation({ countryId: "turkiye", days: 1 });
  const text = run.sim.read("formatMoney(state.money)");
  assert.match(text, /^₺/);
  // Sözlükteki sabit tutar da ülke parasına çevrilir
  const label = run.sim.read(
    'globalThis.YeniUfuklarData.i18n.t("spy.counterBuy")',
  );
  assert.doesNotMatch(label, /¤/);
  assert.match(label, /₺/);
});
