"use strict";

// FAZ B1 — Vergi sistemi birim testleri:
// sekiz vergi kalemi (her biri ayrı oran), onay öncesi önizleme (gelir ·
// alım gücü · şirket maliyeti · enflasyon · işsizlik · yatırım · büyüme),
// onay sonrası uygulama + politika geçmişi, Laffer yumuşatması, günlük
// ilerleme etkisi ve kayıt sürümü tamamlama.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/core/game-config.js",
  "src/core/taxes.js",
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
const TAX_IDS = data.taxes.TAXES.map((tax) => tax.id);

// vm realmsinden gelen diziler/nesneler deepStrictEqual için "yabancı"
// prototiptir; düz kopyaya çevrilerek karşılaştırılır.
const plain = (value) => JSON.parse(JSON.stringify(value));

/** Kayıt doğrulamasının zorunlu gördüğü alanlar + varsayılan vergi durumu. */
function baseState(overrides = {}) {
  return {
    id: "state-1",
    version: 1,
    countryId: "almanya",
    day: 1,
    money: 10000,
    energy: 50,
    food: 50,
    science: 20,
    stability: 60,
    popularity: 50,
    industry: 50,
    agriculture: 40,
    population: 500000,
    unemployment: 8,
    inflation: 5,
    growth: 1.5,
    researchId: null,
    researchPoints: 0,
    researchProgress: 0,
    researchQueue: [],
    factionAppointments: [],
    factionCrisisDay: 0,
    taxRates: data.taxes.defaultRates(),
    taxHistory: [],
    ...overrides,
  };
}

test("sekiz vergi kalemi tam, kimlikler ve varsayılan oranlar tutarlı", () => {
  const { TAXES, INDICATORS, DEFAULT_RATES, RATE_MIN, RATE_MAX } = data.taxes;

  assert.equal(TAXES.length, 8);
  // KDV, gelir, kurumlar, özel tüketim, ithalat, ihracat, gümrük, emlak
  assert.deepEqual(plain(TAX_IDS), [
    "kdv",
    "gelir",
    "kurumlar",
    "tuketim",
    "ithalat",
    "ihracat",
    "gumruk",
    "emlak",
  ]);
  assert.equal(new Set(TAX_IDS).size, 8, "kimlikler tekil olmalı");

  // Gösterge anahtarları: alım gücü, şirket maliyeti, enflasyon,
  // işsizlik, yatırım, büyüme
  assert.deepEqual(plain(INDICATORS), [
    "purchasingPower",
    "companyCost",
    "inflation",
    "unemployment",
    "investment",
    "growth",
  ]);

  // Varsayılan oranlar eksiksiz ve geçerli aralıkta
  assert.deepEqual(Object.keys(DEFAULT_RATES).sort(), [...TAX_IDS].sort());
  for (const id of TAX_IDS) {
    const rate = DEFAULT_RATES[id];
    assert.ok(
      Number.isFinite(rate) && rate >= RATE_MIN && rate <= RATE_MAX,
      `DEFAULT_RATES.${id}=${rate} aralık dışı`,
    );
    assert.ok(rate > 0, `DEFAULT_RATES.${id} tabanı pozitif olmalı`);
  }

  // Her vergi taban oranını, gelir ağırlığını ve6 gösterge etkisini taşır
  for (const tax of TAXES) {
    assert.equal(tax.rate, DEFAULT_RATES[tax.id], `${tax.id} rate hizasız`);
    assert.ok(tax.revenue > 0, `${tax.id} gelir ağırlığı pozitif olmalı`);
    assert.deepEqual(
      Object.keys(tax.effects).sort(),
      plain(INDICATORS).sort(),
      `${tax.id} etki anahtarları eksik`,
    );
    for (const value of Object.values(tax.effects))
      assert.ok(Number.isFinite(value), `${tax.id} etkisi sayısal değil`);
  }

  // Oran sınırı UI ile aynı (0–40 puan)
  assert.equal(RATE_MIN, 0);
  assert.equal(RATE_MAX, 40);
});

test("taban oranlarda önizleme nötr: değişiklik yok, uygulama reddedilir", () => {
  const state = baseState();
  const preview = data.taxes.preview(state, data.taxes.defaultRates());

  assert.equal(preview.changed, false);
  assert.equal(preview.dailyDelta, 0);
  assert.equal(preview.monthlyDelta, 0);
  assert.equal(preview.yearlyDelta, 0);
  assert.deepEqual(plain(preview.after), plain(preview.before));
  assert.deepEqual(plain(preview.rates), plain(data.taxes.defaultRates()));
  for (const key of data.taxes.INDICATORS) {
    assert.equal(preview.deltas[key], 0, `${key} nötr olmalı`);
    assert.equal(preview.indicators[key], 0, `${key} gösterge0 olmalı`);
  }

  // Aynı oranlarla uygulama changesiz olduğu için reddedilir
  const result = data.taxes.apply(state, data.taxes.defaultRates());
  assert.equal(result.ok, false);
  assert.equal(state.taxHistory.length, 0);
});

test("KDV indirimi geliri düşürür ama halkın alım gücünü artırır", () => {
  const state = baseState();
  const next = { ...data.taxes.defaultRates(), kdv: 18 };
  const preview = data.taxes.preview(state, next);

  assert.equal(preview.changed, true);
  assert.equal(preview.rates.kdv, 18);

  // Vergi geliri düşer (günlük / aylık / yıllık birlikte)
  assert.ok(
    preview.dailyDelta < 0,
    `günlük gelir düşmeli: ${preview.dailyDelta}`,
  );
  assert.equal(preview.monthlyDelta, preview.dailyDelta * 30);
  assert.equal(preview.yearlyDelta, preview.dailyDelta * 365);
  assert.ok(preview.after.yearly < preview.before.yearly);

  // Halkın alım gücü artar, enflasyon hafif düşer, büyüme toparlanır
  assert.ok(preview.deltas.purchasingPower > 0, "alım gücü artmalı");
  assert.ok(preview.deltas.inflation < 0, "enflasyon düşmeli");
  assert.ok(preview.deltas.growth > 0, "büyüme desteklenmeli");
});

test("oran artışı geliri artırır ama enflasyonu ve şirket maliyetini yükseltir", () => {
  const state = baseState();
  const next = { ...data.taxes.defaultRates(), kdv: 30 };
  const preview = data.taxes.preview(state, next);

  assert.equal(preview.changed, true);
  assert.ok(preview.dailyDelta > 0, "gelir artmalı");
  assert.ok(preview.deltas.inflation > 0, "enflasyon artmalı");
  assert.ok(preview.deltas.purchasingPower < 0, "alım gücü düşmeli");
  assert.ok(preview.deltas.companyCost > 0, "şirket maliyeti artmalı");
  assert.ok(preview.deltas.growth < 0, "büyüme baskılanmalı");
  assert.ok(preview.deltas.unemployment > 0, "işsizlik artmalı");
});

test("her vergi kalemi ayrı ayrı değiştirilebilir", () => {
  for (const id of TAX_IDS) {
    const state = baseState();
    const rate = data.taxes.DEFAULT_RATES[id] + 5;
    const preview = data.taxes.preview(state, {
      ...data.taxes.defaultRates(),
      [id]: rate,
    });

    assert.equal(preview.changed, true, `${id} değişmeli`);
    assert.equal(preview.rates[id], rate, `${id} oranı uygulanmalı`);
    // Diğer kalemler aynen korunur
    for (const other of TAX_IDS)
      if (other !== id)
        assert.equal(
          preview.rates[other],
          data.taxes.DEFAULT_RATES[other],
          `${other} değişmemeli`,
        );

    // Yanıt en az bir göstergeyi etkiler ve ±50 sınırında kalır
    const deltas = Object.values(preview.deltas);
    assert.ok(
      deltas.some((value) => value !== 0),
      `${id} için en az bir gösterge değişmeli`,
    );
    for (const value of deltas)
      assert.ok(Math.abs(value) <= 50, `${id} deltası sınırı aşıyor: ${value}`);
    assert.ok(Number.isFinite(preview.dailyDelta), `${id} geliri sayısal`);
  }
});

test("apply oranları değiştirir, geçmişi kaydeder ve sınırı korur", () => {
  const state = baseState({ day: 7 });
  const next = { ...data.taxes.defaultRates(), gelir: 35, emlak: 4 };

  const result = data.taxes.apply(state, next);

  assert.equal(result.ok, true);
  assert.equal(result.changes.length, 2);
  assert.deepEqual(plain(state.taxRates), next);
  assert.equal(state.taxRates.kdv, 20, "dokunulmayan oran korunur");

  // Geçmiş kaydı: gün, değişen kalemler (başlangıç → yeni) ve gelir farkı
  assert.equal(state.taxHistory.length, 1);
  const entry = state.taxHistory[0];
  assert.equal(entry.day, 7);
  assert.equal(entry.dailyDelta, result.dailyDelta);
  assert.ok(entry.dailyDelta > 0);
  const gelirChange = entry.changes.find((change) => change.id === "gelir");
  assert.deepEqual(plain(gelirChange), { id: "gelir", from: 20, to: 35 });
  const emlakChange = entry.changes.find((change) => change.id === "emlak");
  assert.deepEqual(plain(emlakChange), { id: "emlak", from: 10, to: 4 });

  // Geçmiş sınırı (40) aşılmaz, en yeni kayıt başta kalır
  for (let i = 0; i < 50; i += 1) {
    state.day = 10 + i;
    data.taxes.apply(state, {
      ...state.taxRates,
      kdv: i % 2 === 0 ? 21 : 19,
    });
  }
  assert.equal(state.taxHistory.length, 40);
  assert.equal(state.taxHistory[0].day, 59);
});

test("Laffer yumuşatması: tabanda1, kesim geliri düşürür, aşırı oran verimi eritir", () => {
  const base = data.taxes.defaultRates();

  // Taban oranlarda çarpan tam1 (mevcut gelir dengesi korunur)
  assert.equal(data.taxes.revenueMultiplier(base), 1);

  // Oran kesimi tahsilatı düşürür
  assert.ok(data.taxes.revenueMultiplier({ ...base, kdv: 18 }) < 1);
  // Oran artışı tahsilatı artırır (40 puanlık sınırın altında)
  assert.ok(data.taxes.revenueMultiplier({ ...base, kdv: 40 }) > 1);

  // Laffer:35 puan üzeri her puan verimi düşürür;40'tan çok daha yüksek
  // oran (90) daha AZ gelir üretir — sınırsız artış geliri sonsuz yapmaz.
  const extreme = data.taxes.revenueMultiplier({ ...base, kdv: 90 });
  const high = data.taxes.revenueMultiplier({ ...base, kdv: 40 });
  assert.ok(
    extreme < high,
    `aşırı oran daha az getirmeli: ${extreme} < ${high}`,
  );
});

test("günlük gelir tahmini vergi çarpanıyla ölçeklenir", () => {
  const state = baseState();
  const base = data.taxes.incomeEstimate(state);

  assert.ok(Number.isFinite(base.daily) && base.daily > 0);
  assert.equal(base.monthly, base.daily * 30);
  assert.equal(base.yearly, base.daily * 365);

  const cut = data.taxes.incomeEstimate(state, {
    ...data.taxes.defaultRates(),
    kdv: 18,
  });
  assert.ok(cut.daily < base.daily, "KDV kesimi tahmini düşürmeli");

  const raise = data.taxes.incomeEstimate(state, {
    ...data.taxes.defaultRates(),
    kdv: 30,
  });
  assert.ok(raise.daily > base.daily, "KDV artışı tahmini yükseltmeli");

  // Bozuk durumda da çökmez
  assert.equal(data.taxes.incomeEstimate(null).daily, 0);
});

test("günlük ilerleme etkisi taban oranlarda nötr", () => {
  const state = baseState();
  assert.deepEqual(plain(data.taxes.advanceImpact(state)), {
    money: 0,
    stability: 0,
  });

  // Bozuk/eksik durumlarda da çökmez
  assert.deepEqual(plain(data.taxes.advanceImpact({})), {
    money: 0,
    stability: 0,
  });
  assert.deepEqual(plain(data.taxes.advanceImpact(null)), {
    money: 0,
    stability: 0,
  });

  // Sert vergi rejimi etki üretir (enflasyon/inşisizlik istikrarı aşındırır)
  const tight = baseState({
    taxRates: {
      kdv: 40,
      gelir: 40,
      kurumlar: 40,
      tuketim: 40,
      ithalat: 40,
      ihracat: 0,
      gumruk: 40,
      emlak: 40,
    },
  });
  const impact = data.taxes.advanceImpact(tight);
  assert.ok(Number.isFinite(impact.money));
  assert.ok(Number.isFinite(impact.stability));
  assert.notDeepEqual(plain(impact), { money: 0, stability: 0 });
});

test("normalizeState eksik vergi alanlarını tamamlar (kayıt sürümü)", () => {
  // Eski kayıt: alan hiç yok
  const empty = {};
  data.taxes.normalizeState(empty);
  assert.deepEqual(plain(empty.taxRates), plain(data.taxes.defaultRates()));
  assert.deepEqual(plain(empty.taxHistory), []);

  // Kısmi/bozuk kayıt: geçerli değer korunur, eksik tamamlanır,
  // sayısal olmayan ve aralık dışı değerler sınırda toplanır
  const partial = data.taxes.normalizeState({
    taxRates: { kdv: 25, gelir: "x", tuketim: -5, emlak: 999, yok: 7 },
    taxHistory: null,
  });
  assert.equal(partial.taxRates.kdv, 25);
  assert.equal(partial.taxRates.kurumlar, data.taxes.DEFAULT_RATES.kurumlar);
  assert.equal(partial.taxRates.gelir, 0); // sayısal olmayan → alt sınır
  assert.equal(partial.taxRates.tuketim, 0); // negatif → alt sınır
  assert.equal(partial.taxRates.emlak, data.taxes.RATE_MAX); // üst sınır
  assert.ok(!("yok" in partial.taxRates), "yabancı anahtar atılır");
  assert.deepEqual(plain(partial.taxHistory), []);

  // sanitizeState (kayıt yükleyici) de vergi alanlarını tamamlar
  const loaded = baseState({ taxRates: undefined, taxHistory: undefined });
  delete loaded.taxRates;
  delete loaded.taxHistory;
  data.sanitizeState(loaded);
  assert.deepEqual(plain(loaded.taxRates), plain(data.taxes.defaultRates()));
  assert.deepEqual(plain(loaded.taxHistory), []);
});

test("STATE_KEYS vergi alanlarını içerir ve startGame alanlarıyla eşleşir", () => {
  const saveSource = readProjectFile("src/core/save-validation.js");
  const keysBlock = saveSource.slice(
    saveSource.indexOf("const STATE_KEYS"),
    saveSource.indexOf("const STATE_KEYS") + 2000,
  );
  assert.match(keysBlock, /"taxRates"/, "STATE_KEYS.taxRates eksik");
  assert.match(keysBlock, /"taxHistory"/, "STATE_KEYS.taxHistory eksik");

  const gameSource = readProjectFile("src/app/actions.js");
  assert.match(
    gameSource,
    /taxRates:\s*globalThis\.YeniUfuklarData\.taxes\.defaultRates\(\)/,
    "startGame taxRates eksik",
  );
  assert.match(gameSource, /taxHistory:\s*\[\]/, "startGame taxHistory eksik");

  // Yükleme akışı vergi taslağını sıfırlar (eski taslak taşınmaz)
  assert.match(gameSource, /taxDraft = null;/);
});
