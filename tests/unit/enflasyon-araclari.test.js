"use strict";

// 0.0.0-a11 — enflasyon araçları ve Merkez Bankası defteri (madde 24'ün
// kalanı, 58, 62, 89; Ö21, Ö25): vergi göstergesinin fiyat baskısı gerçek
// enflasyona ±1 puanla katılır; faiz kararı enflasyonu düşürüp vergi gelirini
// azaltır; fiyat seviyesinin tavanı; dünya ekonomisi oyuncu ISO'sunu savaş
// modülünden okur; defterde olay geliri, tek kabine satırı ve "Casusluk ve
// din"; uzun dönem grafiğinde gelir ve enflasyon.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

// Harita işaretçisi yok: başsız koşu (madde 62).
function game(countryId = "almanya", days = 1, seed = 20261212) {
  const { sim } = createSimulation({ countryId, days, defeat: false, seed });
  return sim;
}
function day(sim, n = 1) {
  for (let i = 0; i < n; i++)
    sim.run("if (currentEvent) resolveEvent(0); advanceDay();");
}

test("madde 24: vergi göstergesinin fiyat baskısı ±1 puanla sınırlı", () => {
  const sim = game("almanya");
  const press = (rates) =>
    sim.read(
      `${D}.taxes.inflationPressure(Object.assign({}, state.taxRates, ${JSON.stringify(rates)}))`,
    );
  assert.equal(press({}), 0);
  assert.equal(sim.read(`${D}.taxes.inflationPressure(undefined)`), 0);
  // KDV ve ÖTV %40: gösterge +2,9, gerçek enflasyona +1 (tavan).
  assert.equal(press({ kdv: 40, tuketim: 40 }), 1);
  const cut = press({ kdv: 5, tuketim: 5 });
  assert.ok(cut < 0 && cut >= -1, String(cut));
  const big = press({ kdv: 60, tuketim: 60, gelir: 60, kurumlar: 60 });
  assert.ok(big <= 1, String(big));
});

test("madde 24: KDV ve ÖTV %40 yıllık enflasyonu ölçülür biçimde değiştirir", () => {
  const sim = game("almanya", 5);
  const before = sim.read(`${D}.currency.inflationOf(state)`);
  sim.run("state.taxRates.kdv = 40; state.taxRates.tuketim = 40;");
  const after = sim.read(`${D}.currency.inflationOf(state)`);
  assert.ok(Math.abs(after - before - 1) < 1e-9, `${before} → ${after}`);
});

test("Ö21: faiz kararı 30 günde bir, 0–5 puan, aynı faiz reddedilir", () => {
  const sim = game("japonya", 2);
  const set = (n) =>
    json(sim, `${D}.centralBank.setRate(state, ${JSON.stringify(n)})`);
  assert.equal(sim.read(`${D}.centralBank.rateOf(state)`), 0);
  assert.equal(set(0).error, "same");
  assert.equal(set(6).error, "rate");
  assert.equal(set(-1).error, "rate");
  assert.equal(set(1.5).error, "rate");
  const ok = set(3);
  assert.equal(ok.ok, true);
  assert.equal(ok.from, 0);
  assert.equal(sim.read(`${D}.centralBank.rateOf(state)`), 3);
  const wait = set(1);
  assert.equal(wait.error, "wait");
  assert.equal(wait.wait, 30);
  day(sim, 30);
  assert.equal(sim.read(`${D}.centralBank.rateWaitDays(state)`), 0);
  assert.equal(set(1).ok, true);
});

test("Ö21: faiz etkisi yavaş gelir, enflasyonu düşürür, geliri %3/puan azaltır", () => {
  const sim = game("japonya", 2);
  const base = sim.read(`${D}.currency.inflationOf(state)`);
  const incomeBefore = sim.read(`${D}.centralBank.incomeFactor(state)`);
  sim.run(`${D}.centralBank.setRate(state, 3);`);
  // Gelir kaybı karar günü başlar.
  const incomeAfter = sim.read(`${D}.centralBank.incomeFactor(state)`);
  assert.ok(
    Math.abs(incomeAfter / incomeBefore - 0.91) < 1e-9,
    `${incomeBefore} → ${incomeAfter}`,
  );
  // Enflasyon etkisi ilk gün küçük, 60 günde tamamın en az %95'i.
  sim.run(`${D}.centralBank.tickDaily(state);`);
  const first = sim.read(`${D}.centralBank.rateInflation(state)`);
  assert.ok(first > 0 && first < 0.5, String(first));
  for (let i = 1; i < 60; i++) sim.run(`${D}.centralBank.tickDaily(state);`);
  const full = sim.read(`${D}.centralBank.rateInflation(state)`);
  assert.ok(full >= 3 * 0.95 && full <= 3, String(full));
  const now = sim.read(`${D}.currency.inflationOf(state)`);
  assert.ok(Math.abs(base - full - now) < 1e-9 || now === 0, `${base} ${now}`);
});

test("Ö21: faiz enflasyonu 0'ın altına indirmez", () => {
  const sim = game("japonya", 2);
  sim.run(`
    state.centralBank.rate = 5;
    state.centralBank.rateEffect = 5;
    ${D}.worldEcon.countryOf(state, "JPN").inflation = 1.2;
  `);
  const v = sim.read(`${D}.currency.inflationOf(state)`);
  assert.ok(v >= 0 && v < 0.5, String(v));
});

test("Ö21 kayıt: eski kayıtta faiz 0; bozuk değerler kırpılır; kaydet-aç faizi korur", () => {
  const sim = game("japonya", 3);
  sim.run(`
    delete state.centralBank.rate;
    delete state.centralBank.rateEffect;
    delete state.centralBank.rateDay;
    applyLoadedGame({ version: 3, state: JSON.parse(JSON.stringify(state)) });
  `);
  assert.deepEqual(
    json(
      sim,
      "[state.centralBank.rate, state.centralBank.rateEffect, state.centralBank.rateDay]",
    ),
    [0, 0, null],
  );
  sim.run(`
    state.centralBank.rate = 99;
    state.centralBank.rateEffect = -4;
    state.centralBank.rateDay = "x";
    ${D}.centralBank.normalizeState(state);
  `);
  // Tavanın üstü tavana kırpılır, eksi etki 0, bozuk gün yok sayılır.
  assert.deepEqual(
    json(
      sim,
      "[state.centralBank.rate, state.centralBank.rateEffect, state.centralBank.rateDay]",
    ),
    [5, 0, null],
  );
  sim.run(`
    ${D}.centralBank.setRate(state, 2);
    state.centralBank.rateEffect = 1.25;
    const copy = JSON.parse(JSON.stringify(state));
    ${D}.sanitizeState(copy);
    applyLoadedGame({ version: 3, state: copy });
  `);
  assert.equal(sim.read("state.centralBank.rate"), 2);
  assert.equal(sim.read("state.centralBank.rateEffect"), 1.25);
  assert.equal(sim.read("state.centralBank.rateDay"), sim.read("state.day"));
});

test("madde 58: fiyat seviyesi ve kur kayması tavanda kalır", () => {
  const sim = game("turkiye", 2);
  sim.run(`
    state.currency.priceLevel = 1e20;
    state.currency.fxDrift = 1e18;
    ${D}.currency.tickDaily(state);
  `);
  const cap = sim.read(`${D}.currency.PRICE_LEVEL_CAP`);
  assert.equal(sim.read("state.currency.priceLevel"), cap);
  assert.equal(
    sim.read("state.currency.fxDrift"),
    sim.read(`${D}.currency.FX_DRIFT_CAP`),
  );
  // Basım da tavanı geçemez.
  sim.run(`
    state.money = 1e9;
    for (let i = 0; i < 5; i++) ${D}.centralBank.print(state, 500);
  `);
  assert.ok(sim.read("state.currency.priceLevel") <= cap);
  // Kayıttan gelen aşırı değer de kırpılır.
  sim.run(`
    state.currency.priceLevel = 1e30;
    applyLoadedGame({ version: 3, state: JSON.parse(JSON.stringify(state)) });
  `);
  assert.ok(sim.read("state.currency.priceLevel") <= cap);
});

test("madde 62: başsız koşuda oyuncu ülkesi dünya tablosunda, istikrar 40 altı primi çalışır", () => {
  const sim = game("almanya", 5);
  assert.equal(sim.read("state.worldEcon.countries.DEU.isPlayer"), true);
  for (let i = 0; i < 30; i++)
    sim.run(
      "state.stability = 35; if (currentEvent) resolveEvent(0); advanceDay();",
    );
  assert.ok(sim.read(`${D}.worldEcon.unrestInflation(state)`) > 1);
});

test("madde 89: olumlu olay parası 'Olaylar ve krizler' gelir satırına", () => {
  const sim = game("turkiye", 3);
  sim.run(`
    ${D}.centralBank.beginDay(state);
    state.money += 500;
    ${D}.centralBank.record(state, "olaylar", 500);
  `);
  const d = json(sim, `${D}.centralBank.summary(state).daily`);
  assert.equal(d.income.olaylar, 500);
  assert.equal(d.income.diger ?? 0, 0);
});

test("madde 89: kabine kararı defterde tek satır (Hastane −N, borç +N)", () => {
  const sim = game("almanya", 3);
  sim.run(`
    state.money = 50000;
    ${D}.centralBank.beginDay(state);
    state.council.card = { issue: "yatirim", day: state.day, until: state.day + 15 };
    ${D}.centralBank.track(state, "kabine", () => ${D}.council.choose(state, "hastane"));
  `);
  const d = json(sim, `${D}.centralBank.summary(state).daily`);
  assert.deepEqual(d.income, {});
  assert.deepEqual(Object.keys(d.expense), ["kabine"]);
  assert.ok(d.expense.kabine > 0);
  sim.run(`
    ${D}.centralBank.beginDay(state);
    state.council.card = { issue: "butce", day: state.day, until: state.day + 15 };
    ${D}.centralBank.track(state, "kabine", () => ${D}.council.choose(state, "borc"));
  `);
  const d2 = json(sim, `${D}.centralBank.summary(state).daily`);
  assert.deepEqual(Object.keys(d2.income), ["kabine"]);
  assert.deepEqual(d2.expense, {});
});

test("madde 89: track iç kaydı iki kez saymaz, yazılmamış farkı kendi satırına alır", () => {
  const sim = game("almanya", 3);
  sim.run(`
    state.money = 10000;
    ${D}.centralBank.beginDay(state);
    ${D}.centralBank.track(state, "kabine", () => {
      state.money -= 300;
      ${D}.centralBank.record(state, "kabine", -300);
      state.money -= 50;
    });
  `);
  const d = json(sim, `${D}.centralBank.summary(state).daily`);
  assert.equal(d.expense.kabine, 350);
  assert.equal(d.expense.diger ?? 0, 0);
});

test("madde 89: casus, karşı istihbarat, sabotaj ve din görevlisi 'Casusluk ve din'de", () => {
  const sim = game("turkiye", 120, 5);
  sim.run(`state.money = 1e7;`);
  const rivals = json(sim, "state.rivals.map((r) => r.id)");
  const line = (code) => {
    sim.run(`${D}.centralBank.beginDay(state);`);
    const r = json(
      sim,
      `(() => { const r = ${code}; return { ok: !!(r && r.ok) }; })()`,
    );
    return {
      ok: r.ok,
      expense: json(sim, `${D}.centralBank.summary(state).daily.expense`),
    };
  };
  for (const [name, code] of [
    ["casus", `${D}.espionage.send(state, ${JSON.stringify(rivals[0])})`],
    ["karşı istihbarat", `${D}.espionage.buyCounter(state)`],
    [
      "sabotaj",
      `${D}.espionage.startSabotage(state, ${JSON.stringify(rivals[1])})`,
    ],
  ]) {
    const r = line(code);
    assert.equal(r.ok, true, name);
    assert.deepEqual(Object.keys(r.expense), ["casusluk"], name);
  }
  const envoy = json(
    sim,
    `(() => { const f = ${D}.faith.ensure(state); for (const e of f.pool) for (const d of state.diplomacy) if (${D}.faith.canSend(state, e.id, d.countryId).ok) return [e.id, d.countryId]; return null; })()`,
  );
  if (envoy) {
    const r = line(
      `${D}.faith.send(state, ${JSON.stringify(envoy[0])}, ${JSON.stringify(envoy[1])}, { approved: true })`,
    );
    assert.equal(r.ok, true);
    assert.deepEqual(Object.keys(r.expense), ["casusluk"]);
  }
  assert.ok(sim.read(`${D}.i18n.t("bank.src.casusluk")`).length > 3);
});

test("Ö25: uzun dönem kaydı günlük gelir ve enflasyonu taşır; eski kayıt çizgisiz açılır", () => {
  const sim = game("brezilya", 2);
  const keys = json(sim, `${D}.history.LONG_KEYS`);
  assert.ok(keys.includes("income") && keys.includes("inflation"));
  const e = json(sim, `${D}.history.longEntry(state)`);
  assert.ok(Number.isFinite(e.income) && e.income > 0, JSON.stringify(e));
  assert.ok(Number.isFinite(e.inflation), JSON.stringify(e));
  sim.run(`
    state.longHistory = [{ day: 1, money: 10, stability: 80 }, { day: 31, money: 20, stability: 81 }];
    applyLoadedGame({ version: 3, state: JSON.parse(JSON.stringify(state)) });
  `);
  assert.deepEqual(json(sim, `${D}.history.longSeries(state, "income")`), []);
  assert.deepEqual(
    json(sim, `${D}.history.longSeries(state, "money")`),
    [10, 20],
  );
});

test("TR ve EN: yeni Merkez Bankası ve vergi metinleri iki dilde", () => {
  const sim = game("turkiye", 1);
  const keys = [
    "bank.rateLabel",
    "bank.rateButton",
    "bank.rateBase",
    "bank.ratePoint",
    "bank.rateNow",
    "bank.rateNowBase",
    "bank.rateNowStart",
    "bank.ratePreview",
    "bank.rateWaitNote",
    "bank.rateWait",
    "bank.rateSame",
    "bank.rateTitle",
    "bank.rateSet",
    "bank.hoard",
    "bank.hoardOn",
    "bank.hoardOff",
    "bank.hoardTitle",
    "bank.src.casusluk",
    "taxrate.inflationTitle",
  ];
  for (const lang of ["tr", "en"]) {
    sim.run(`${D}.i18n.setLang(${JSON.stringify(lang)});`);
    for (const key of keys) {
      const text = sim.read(`${D}.i18n.t(${JSON.stringify(key)})`);
      assert.notEqual(text, key, `${lang} ${key}`);
    }
  }
  sim.run(`${D}.i18n.setLang("tr");`);
});

test("kural 9: eski kayıt fikstürleri faiz 0 ile açılır ve 60 gün oynar", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  for (const file of ["save-legacy-v1.json", "save-v1.json"]) {
    const sim = game("turkiye", 1);
    const text = fs.readFileSync(
      path.join(__dirname, "../fixtures", file),
      "utf8",
    );
    sim.run(`
      const out = parseSave(${JSON.stringify(text)});
      if (!out.saved) throw new Error("açılmadı: " + JSON.stringify(out).slice(0, 200));
      applyLoadedGame(out.saved);
    `);
    assert.equal(sim.read("state.centralBank.rate"), 0, file);
    assert.equal(sim.read(`${D}.centralBank.rateInflation(state)`), 0, file);
    sim.run("state.ended = false;");
    day(sim, 60);
    const v = sim.read(`${D}.currency.inflationOf(state)`);
    assert.ok(Number.isFinite(v), `${file} ${v}`);
    assert.ok(Number.isFinite(sim.read("state.currency.priceLevel")), file);
  }
});
