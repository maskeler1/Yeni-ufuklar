"use strict";

// Yasa kartları, ülke kimliği ve dönüşte bekleyen kararlar.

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
    "src/core/i18n.js",
    "src/core/laws.js",
    "src/core/return-decisions.js",
  ]) {
    const full = path.join(root, file);
    vm.runInContext(fs.readFileSync(full, "utf8"), context, { filename: full });
  }
  return context.YeniUfuklarData;
}

const data = load();
const L = data.laws;
const R = data.returnDecisions;
const plain = (value) => JSON.parse(JSON.stringify(value));

function freshState(over = {}) {
  return {
    countryId: "turkiye",
    day: 10,
    money: 1000,
    energy: 150,
    food: 150,
    science: 18,
    stability: 80,
    industry: 3,
    labs: 2,
    tech: 2,
    taxPolicy: "balanced",
    factions: { sanayiciler: 50, ciftciler: 50, ordu: 50, aydinlar: 50 },
    diplomacy: [
      { countryId: "abd", relation: 20 },
      { countryId: "almanya", relation: 35 },
    ],
    ...over,
  };
}

// ---- Yasalar ---------------------------------------------------------------

test("yasalar: 5 yasa, her birinin 3 seçeneği ve TR/EN metni var", () => {
  assert.equal(L.LAWS.length, 5);
  for (const law of L.LAWS) {
    assert.equal(law.options.length, 3, law.id);
    assert.ok(L.optionOf(law, law.default), `${law.id} varsayılanı`);
    for (const lang of ["tr", "en"]) {
      assert.equal(typeof data.i18n.DICT[lang][`laws.${law.id}`], "string");
      for (const option of law.options)
        assert.equal(
          typeof data.i18n.DICT[lang][`laws.${law.id}.${option.id}`],
          "string",
          `${lang} laws.${law.id}.${option.id}`,
        );
    }
    // Varsayılan seçenek etkisizdir (eski kayıtlar aynı oynanır)
    assert.deepEqual(plain(L.optionOf(law, law.default).effects), {});
  }
  assert.deepEqual(plain(L.dailyEffects(L.normalizeState({}))), {
    money: 0,
    food: 0,
    science: 0,
    stability: 0,
  });
});

test("yasalar: değişiklik bedel öder, hizipler tepki verir, bekleme başlar", () => {
  const state = freshState();
  L.normalizeState(state);
  const out = L.change(state, "asgariUcret", "yuksek");
  assert.equal(out.ok, true);
  assert.equal(state.money, 1000 - L.CHANGE_COST);
  assert.equal(state.laws.asgariUcret, "yuksek");
  assert.equal(state.factions.sanayiciler, 44);
  assert.equal(state.factions.aydinlar, 53);
  assert.equal(state.lawChangedDay.asgariUcret, 10);
  // Günlük etki: hazine −8, 10 günde bir istikrar +2
  assert.equal(L.dailyEffects(state).money, -8);
  assert.equal(L.dailyEffects(state).stability, 2);
  // Bekleme: 20 gün içinde aynı yasa değişmez
  assert.equal(L.change(state, "asgariUcret", "dusuk").error, "cooldown");
  state.day = 29;
  assert.equal(L.daysUntilChange(state, "asgariUcret"), 1);
  state.day = 30;
  assert.equal(L.canChange(state, "asgariUcret", "dusuk").ok, true);
  // Başka yasa bekleme olmadan değişebilir
  state.day = 12;
  assert.equal(L.change(state, "saglik", "kamu").ok, true);
});

test("yasalar: geçersiz istekler ve yetersiz hazine reddedilir", () => {
  const state = freshState({ money: 50 });
  L.normalizeState(state);
  assert.equal(L.change(state, "asgariUcret", "yuksek").error, "money");
  assert.equal(L.change(state, "yok", "x").error, "law");
  assert.equal(L.change(state, "asgariUcret", "x").error, "option");
  assert.equal(L.change(state, "asgariUcret", "orta").error, "same");
  assert.equal(
    L.change({ ...state, ended: true }, "asgariUcret", "yuksek").error,
    "ended",
  );
});

test("yasalar: istikrar etkisi 10 günde bir uygulanır", () => {
  const state = freshState({ day: 9 });
  L.normalizeState(state);
  state.laws.asgariUcret = "yuksek";
  state.laws.emeklilik = "erken";
  assert.equal(L.tickDaily(state), 0);
  assert.equal(state.stability, 80);
  state.day = 10;
  assert.equal(L.tickDaily(state), 4);
  assert.equal(state.stability, 84);
});

test("yasalar: bozuk kayıt onarılır", () => {
  const state = {
    laws: { asgariUcret: "uydurma", saglik: "kamu" },
    lawChangedDay: { saglik: -4, cevre: 3 },
  };
  L.normalizeState(state);
  assert.equal(state.laws.asgariUcret, "orta");
  assert.equal(state.laws.saglik, "kamu");
  assert.equal(state.laws.cevre, "dengeli");
  assert.deepEqual(plain(state.lawChangedDay), { cevre: 3 });
});

test("oyunda yasa geliri günlük orana eklenir", () => {
  const run = createSimulation({ days: 1 });
  const base = run.sim.read("ratesFor(state).money");
  run.sim.run('state.laws.asgariUcret = "dusuk";');
  assert.equal(run.sim.read("ratesFor(state).money"), base + 6);
  run.sim.run('state.laws.asgariUcret = "yuksek";');
  assert.equal(run.sim.read("ratesFor(state).money"), base - 8);
});

// ---- Ülke kimliği -----------------------------------------------------------

test("kimlik: varsayılan yasalarla dengeli devlet", () => {
  const state = freshState();
  L.normalizeState(state);
  assert.equal(L.identity(state).id, "dengeli");
  assert.equal(L.identity(state).label, "Dengeli devlet");
});

test("kimlik: yasalar ve politika yönetim tipini değiştirir", () => {
  const welfare = freshState({ taxPolicy: "welfare" });
  L.normalizeState(welfare);
  welfare.laws.asgariUcret = "yuksek";
  assert.equal(L.identity(welfare).id, "refah");
  assert.equal(L.identity(welfare).label, "Refah devleti");

  const market = freshState({ taxPolicy: "growth" });
  L.normalizeState(market);
  market.laws.saglik = "ozel";
  market.laws.asgariUcret = "dusuk";
  assert.equal(L.identity(market).id, "piyasa");

  const industrial = freshState({ industry: 7 });
  L.normalizeState(industrial);
  industrial.laws.calisma = "uzun";
  industrial.laws.cevre = "gevsek";
  assert.equal(L.identity(industrial).id, "sanayi");

  const security = freshState({ wars: [{ phase: "active" }] });
  L.normalizeState(security);
  assert.equal(L.identity(security).id, "guvenlik");
  for (const id of [...L.IDENTITIES, "dengeli"]) {
    assert.equal(typeof data.i18n.DICT.tr[`identity.${id}`], "string");
    assert.equal(typeof data.i18n.DICT.en[`identity.${id}.detail`], "string");
  }
});

// ---- Dönüşte bekleyen kararlar ---------------------------------------------

test("dönüş kararları: en çok 3 kart, öncelik sırasıyla, durumdan türer", () => {
  const state = freshState({ stability: 40, food: 50 });
  state.factions.ciftciler = 30;
  const cards = R.build(state);
  assert.equal(cards.length, 3);
  // Enerji kartı 1. aşamada kalktı; gıda açığı onun yerini alır.
  assert.deepEqual(plain(cards.map((card) => card.kind)), [
    "unrest",
    "faction",
    "food",
  ]);
  assert.equal(cards[1].target, "ciftciler");
  for (const card of cards) {
    for (const lang of ["tr", "en"]) {
      assert.equal(
        typeof data.i18n.DICT[lang][`decisions.${card.kind}.title`],
        "string",
      );
      for (const choice of R.choicesFor(card))
        assert.equal(
          typeof data.i18n.DICT[lang][`decisions.${card.kind}.${choice.id}`],
          "string",
        );
    }
  }
});

test("dönüş kararları: sakin ülkede de masada karar olur (ticaret, bütçe)", () => {
  const state = freshState();
  const cards = R.build(state);
  assert.ok(cards.length >= 1 && cards.length <= 3);
  assert.deepEqual(plain(cards.map((card) => card.kind)), ["trade", "budget"]);
  // En iyi ilişkili ülke teklif getirir
  assert.equal(cards[0].target, "almanya");
});

test("dönüş kararları: aynı gün art arda yükleme yeni kart üretmez", () => {
  const state = freshState();
  const first = R.build(state);
  assert.ok(first.length > 0);
  // Bekleyen kartlar korunur
  assert.equal(R.build(state), state.pendingDecisions);
  for (const card of [...state.pendingDecisions])
    R.resolve(state, card.id, R.choicesFor(card).at(-1).id);
  assert.equal(state.pendingDecisions.length, 0);
  assert.equal(R.build(state).length, 0, "aynı gün ikinci kez yok");
  // 0.58.0 — yeni kartlar için son kurulumdan 30 gün geçmeli (her gün
  // sayfa yenilenerek kart toplanıyordu).
  state.day += 10;
  assert.equal(R.build(state).length, 0, "10 gün sonra yine yok");
  state.day += 20;
  assert.ok(R.build(state).length > 0, "30 gün sonra yeniden");
});

test("dönüş kararları: seçim etkisi uygulanır, kart düşer, para yetmezse reddedilir", () => {
  const state = freshState({ stability: 40, money: 200 });
  R.build(state);
  const unrest = state.pendingDecisions.find((card) => card.kind === "unrest");
  assert.equal(R.resolve(state, unrest.id, "package").error, "money");
  const out = R.resolve(state, unrest.id, "police");
  assert.equal(out.ok, true);
  assert.equal(state.money, 120);
  assert.equal(state.stability, 43);
  assert.equal(state.factions.aydinlar, 45);
  assert.equal(state.factions.ordu, 53);
  assert.ok(!state.pendingDecisions.some((card) => card.id === unrest.id));
  assert.equal(R.resolve(state, unrest.id, "police").error, "card");
});

test("dönüş kararları: biten oyunda kart yok, bozuk kayıt temizlenir", () => {
  assert.deepEqual(plain(R.build(freshState({ ended: true }))), []);
  const state = freshState({
    pendingDecisions: [
      { id: "a", kind: "unrest", day: 3 },
      { id: "b", kind: "uydurma" },
      null,
      { id: "c", kind: "trade", target: 5 },
    ],
  });
  R.normalizeState(state);
  assert.deepEqual(plain(state.pendingDecisions.map((card) => card.kind)), [
    "unrest",
    "trade",
  ]);
  assert.equal(state.pendingDecisions[1].target, null);
});

test("oyunda yükleme dönüş kartlarını kurar ve pencereyi açar", async () => {
  const run = createSimulation({ days: 12 });
  const sim = run.sim;
  // Oturumun ilk yüklemesi = oyuna dönüş (yeni oyun başlatılmamış gibi).
  await sim.run(
    "(async () => { returnCheckDone = false; const p = buildSavePayload(); await writeSave(SINGLE_SLOT, p); await loadGame(); })()",
  );
  const count = sim.read("state.pendingDecisions.length");
  assert.ok(count >= 1 && count <= 3, `kart sayısı ${count}`);
  assert.equal(sim.read('document.getElementById("return-dialog").open'), true);

  // Oyun içinde menüden tekrar yükleme pencereyi yeniden açmaz.
  await sim.run(
    '(async () => { document.getElementById("return-dialog").close(); await loadGame(); })()',
  );
  assert.equal(
    sim.read('document.getElementById("return-dialog").open'),
    false,
  );
});
