"use strict";

// 0.0.0-a10 — yasa tuzağı ve istikrar defteri (madde 21, 28; Ö20, Ö26, Ö42;
// V10): para yasalarının istikrar bedeli 15 günde −1; yasa kartı ayda etkiyi
// ve meclis uyarısını yazar; defterde "Ordu ve düşman eylemleri" ayrı satır,
// "Kabine, nüfus, hedefler" yalnız kabine, nüfus ve hedef olaylarını taşır;
// Uyarılar'da meclis desteği 55 alarmı.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createSimulation } = require("../helpers/simulate.js");

const root = path.join(__dirname, "../..");
const plain = (value) => JSON.parse(JSON.stringify(value));

function load(files) {
  const context = vm.createContext({});
  for (const file of files)
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, {
      filename: file,
    });
  return context.YeniUfuklarData;
}

const data = load([
  "src/core/i18n.js",
  "src/core/politics.js",
  "src/core/laws.js",
  "src/core/alerts.js",
]);
const L = data.laws;
const PARA = {
  asgariUcret: "dusuk",
  emeklilik: "gec",
  saglik: "ozel",
  calisma: "uzun",
  cevre: "gevsek",
};

function stateOf(over = {}) {
  return {
    day: 1,
    money: 1e6,
    stability: 80,
    ended: false,
    factions: { sanayiciler: 55, ciftciler: 55, ordu: 55, aydinlar: 55 },
    rivals: [],
    power: 10,
    industry: 10,
    ...over,
  };
}

test("V10: para seçeneklerinin hepsi 15 günde −1 istikrar, beşi ayda −10", () => {
  for (const law of L.LAWS)
    for (const option of law.options)
      if ((option.effects.money ?? 0) > 0)
        assert.equal(option.effects.stability, -1, `${law.id}.${option.id}`);
  assert.equal(L.STABILITY_COST_EVERY, 15);
  assert.equal(L.STABILITY_EVERY, 10);
  const state = L.normalizeState(stateOf());
  state.laws = { ...PARA };
  assert.equal(L.stabilityPerMonth(state), -10);
  // Eskisi ayda −18'di (−6 / 10 gün).
  let lost = 0;
  for (let day = 1; day <= 30; day++) {
    state.day = day;
    lost += L.tickDaily(state);
  }
  assert.equal(lost, -10);
  assert.equal(state.stability, 70);
});

test("V10: kazanç 10 günde, bedel 15 günde bir işler", () => {
  const state = L.normalizeState(stateOf({ stability: 50 }));
  state.laws.asgariUcret = "yuksek"; // +2 / 10 gün
  state.laws.saglik = "ozel"; // −1 / 15 gün
  const at = (day) => {
    state.day = day;
    return L.tickDaily(state);
  };
  assert.equal(at(10), 2);
  assert.equal(at(15), -1);
  assert.equal(at(20), 2);
  assert.equal(at(29), 0);
  assert.equal(at(30), 1); // ikisi aynı gün
  assert.equal(L.stabilityPerMonth(state), 6 - 2);
  assert.equal(L.optionStabilityPerMonth(L.optionOf(L.LAWS[0], "yuksek")), 6);
  assert.equal(L.optionStabilityPerMonth(L.optionOf(L.LAWS[0], "dusuk")), -2);
  assert.equal(L.optionStabilityPerMonth(L.optionOf(L.LAWS[0], "orta")), 0);
});

test("Ö20: görünüm destek kaç günde %50'nin altına iner, altındaysa kilitli", () => {
  const state = L.normalizeState(stateOf({ stability: 80 }));
  // Hizipler 55 → 0; istikrar 80 → +5; destek 57.
  assert.equal(data.politics.parliamentSupport(state), 57);
  const calm = L.outlook(state);
  assert.equal(calm.monthly, 0);
  assert.equal(calm.supportDropDays, null);
  state.laws = { ...PARA };
  const v = L.outlook(state);
  assert.equal(v.monthly, -10);
  // Günde 0,25 × 10/30 destek: (57 − 50 + 0,5) / (1/12) = 90 gün.
  assert.equal(v.supportDropDays, 90);
  assert.equal(v.blocked, false);
  const low = L.outlook({ ...state, stability: 20 });
  assert.equal(low.blocked, true);
  assert.equal(low.supportDropDays, null);
});

test("Ö20: önizleme geçişin ayda etkisini ve hizip tepkisini hesaba katar", () => {
  const state = L.normalizeState(stateOf({ stability: 80 }));
  const p = L.preview(state, "calisma", "uzun");
  assert.equal(p.monthlyNow, 0);
  assert.equal(p.monthly, -2);
  // Hizip tepkisi: sanayiciler +5, çiftçiler −2, aydınlar −3 → ortalama 55.
  assert.equal(p.support, 57);
  assert.ok(p.supportDropDays === null || p.supportDropDays > 300);
  state.laws = { ...PARA, calisma: "normal" };
  const q = L.preview(state, "calisma", "uzun");
  assert.equal(q.monthlyNow, -8);
  assert.equal(q.monthly, -10);
  assert.ok(Number.isInteger(q.supportDropDays));
  // Dönüş (istikrar yasası) ekside kalırsa da görünür; geçersiz istek null.
  assert.equal(L.preview(state, "yok", "x"), null);
  assert.equal(L.preview(state, "calisma", "x"), null);
  // Önizleme durumu değiştirmez.
  assert.equal(state.laws.calisma, "normal");
  assert.equal(state.factions.sanayiciler, 55);
});

test("Ö20: metinler TR ve EN", () => {
  for (const lang of ["tr", "en"]) {
    const dict = data.i18n.DICT[lang];
    for (const key of [
      "laws.fx.month",
      "laws.outlook",
      "laws.outlookDrop",
      "laws.outlookBlocked",
      "ledger.army",
      "ledger.unrestInflation",
      "ledger.unrestInflationValue",
      "alerts.type.meclis",
      "alerts.meclis",
      "alerts.meclisLow",
    ])
      assert.equal(typeof dict[key], "string", `${lang} ${key}`);
    assert.match(dict["laws.outlookDrop"], /\{m\}.*\{d\}/);
    assert.match(dict["alerts.meclis"], /\{n\}.*\{k\}/);
  }
  assert.notEqual(
    data.i18n.DICT.tr["ledger.army"],
    data.i18n.DICT.tr["ledger.admin"],
  );
});

test("Ö42: meclis desteği 55'e inince Uyarılar'da alarm, 50 altında ayrı metin", () => {
  const A = load([
    "src/core/i18n.js",
    "src/core/politics.js",
    "src/core/alerts.js",
  ]).alerts;
  assert.ok(A.TYPES.includes("meclis"));
  assert.equal(A.SUPPORT_ALARM, 55);
  // Destek 57: alarm yok.
  assert.equal(
    A.check(stateOf({ day: 5, stability: 80 })).filter(
      (f) => f.type === "meclis",
    ).length,
    0,
  );
  // İstikrar 72 → destek 55: "6 puan daha düşerse".
  const hit = A.check(stateOf({ day: 20, stability: 72 })).find(
    (f) => f.type === "meclis",
  );
  assert.ok(hit, "55'te alarm");
  assert.equal(hit.param, 55);
  assert.match(hit.text, /%55/);
  assert.match(hit.text, /6 puan/);
  // 10 gün bekleme sonrası destek 47: geçmiyor metni.
  const low = A.check(stateOf({ day: 40, stability: 40 })).find(
    (f) => f.type === "meclis",
  );
  assert.ok(low);
  assert.match(low.text, /geçmiyor/);
  // Susturulabilir.
  A.setMuted("meclis", true);
  assert.equal(
    A.check(stateOf({ day: 80, stability: 40 })).filter(
      (f) => f.type === "meclis",
    ).length,
    0,
  );
});

test("madde 28: ordu ve düşman eylemleri kendi satırında, maden ekonomi satırında", () => {
  const { sim } = createSimulation({
    countryId: "turkiye",
    days: 1,
    defeat: false,
  });
  sim.run(`
    const D = globalThis.YeniUfuklarData;
    D.army.tickDaily = (s) => { s.stability -= 3; return null; };
    D.mines.tickDaily = (s) => { s.stability -= 2; return null; };
    state.stability = 70;
    state.stabilityLedger = [];
    if (currentEvent) resolveEvent(0);
    advanceDay();
    advanceDay();
  `);
  const ledger = plain(
    sim.read("JSON.parse(JSON.stringify(state.stabilityLedger))"),
  );
  const today = ledger.at(-1);
  assert.ok(today, JSON.stringify(ledger));
  assert.equal(today.by.army, -3, JSON.stringify(today));
  assert.ok((today.by.economy ?? 0) <= -2, JSON.stringify(today));
  assert.ok(!((today.by.admin ?? 0) <= -2), JSON.stringify(today));
});

test("madde 28: kayıt doğrulaması yeni ve eski defter satırlarını korur", () => {
  const { sim } = createSimulation({
    countryId: "turkiye",
    days: 1,
    defeat: false,
  });
  sim.run(`
    state.stabilityLedger = [
      { day: 3, by: { admin: -4, economy: -1 } },
      { day: 4, by: { army: -2, "Kötü": 5 } },
    ];
    globalThis.YeniUfuklarData.sanitizeState(state);
  `);
  const ledger = plain(
    sim.read("JSON.parse(JSON.stringify(state.stabilityLedger))"),
  );
  assert.deepEqual(ledger, [
    { day: 3, by: { admin: -4, economy: -1 } },
    { day: 4, by: { army: -2 } },
  ]);
});
