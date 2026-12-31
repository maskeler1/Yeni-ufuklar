"use strict";

// 0.0.0-a13 — aşama 13: ölçek dışı bedeller II — maden, kabine kartı, ürün,
// toplum, uyarı eşikleri (madde 78, 79, 81, 82, 85, 91; Ö51; V15).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const D = "globalThis.YeniUfuklarData";
const near = (a, b, eps = 0.011) => Math.abs(a - b) <= eps;

// Fiyat ölçeği sabit: price(x) = x × 100 (ölçek sağlayıcısı 6.000 der).
function game(options = {}) {
  const { sim } = createSimulation({
    countryId: "turkiye",
    days: 1,
    ...options,
  });
  sim.run(`${D}.config.setIncomeProvider(() => 6000);`);
  return sim;
}

// ------------------------------------------------------------ MADEN (78, 91)

test("maden geliri fiyat ölçeğiyle büyür; rakip ham değeri alır", () => {
  const sim = game();
  const site = `${D}.mines.sitesOf("turkiye").find((x) => x.id === "tr-bor-bursa")`;
  const raw = json(sim, `${D}.mines.rawValue(state, ${site})`);
  const share = json(sim, `${D}.mines.VALUE_SHARE`);
  assert.ok(raw > 0);
  assert.ok(share > 0 && share < 1);
  assert.ok(
    near(json(sim, `${D}.mines.dailyValue(state, ${site})`), raw * share * 100),
  );
  // Ölçek 1'de (oyun başı) aynı yatak ham değerin VALUE_SHARE'i kadar.
  sim.run(`${D}.config.setIncomeProvider(() => 30);`);
  assert.ok(
    near(json(sim, `${D}.mines.dailyValue(state, ${site})`), raw * share),
  );
});

test("V15: 1. yıldan sonra keşif sondajı 60–150 günde, ömür boyu 1,5–4 katla döner", () => {
  const sim = game();
  const r = json(
    sim,
    `(() => {
      const m = ${D}.mines;
      const sites = m.sitesOf(state.countryId);
      const avg = sites.reduce((a, x) => a + m.dailyValue(state, x), 0) / sites.length;
      const life = sites.reduce((a, x) => a + m.dailyValue(state, x) * x.life, 0) / sites.length;
      const p = m.chance(state, "kesif");
      const c = m.costOf(state, "kesif");
      return { payback: c / p / avg, lifetime: (life * p) / c };
    })()`,
  );
  assert.ok(r.payback >= 60 && r.payback <= 150, `geri dönüş ${r.payback}`);
  assert.ok(r.lifetime >= 1.5 && r.lifetime <= 4, `ömür ${r.lifetime}`);
});

test("maden tablosu kalan ömrü gün olarak verir (madde 91)", () => {
  const sim = game();
  sim.run(
    'state.mines.sites["tr-bor-bursa"] = { status: "open", attempts: 1, left: 37, total: 216, stopped: 0, openedDay: 1 };',
  );
  const row = json(
    sim,
    `${D}.mines.snapshot(state).sites.find((x) => x.id === "tr-bor-bursa")`,
  );
  assert.equal(row.daysLeft, 37);
  assert.equal(row.status, "open");
});

// ------------------------------------------------------------ KABİNE (79, Ö51)

test("kabine kartı tutarları fiyat ölçeğiyle; borç tutarı da", () => {
  const sim = game();
  const fx = (issue, opt) =>
    json(
      sim,
      `${D}.council.effectsOf(state, ${D}.council.issueById("${issue}").options.find((o) => o.id === "${opt}"))`,
    );
  const hastane = fx("yatirim", "hastane");
  assert.equal(hastane.money, -600 * 100);
  assert.equal(hastane.stability, 4);
  assert.equal(fx("butce", "kemer").money, 200 * 100);
  const loan = fx("butce", "borc").loan;
  assert.equal(loan.amount, 400 * 100);
  assert.equal(loan.days, 200);
  assert.equal(loan.rate, 1.2);
  // Ham tanım değişmez (eski kayıttaki süren borç kendi tutarıyla sürer).
  assert.equal(
    json(
      sim,
      `${D}.council.issueById("yatirim").options.find((o) => o.id === "hastane").effects.money`,
    ),
    -600,
  );
  // Seçim ölçekli tutarı düşer.
  sim.run(
    "state.money = 1e6; state.council.card = { issue: 'yatirim', day: 1, until: 16 };",
  );
  const res = json(sim, `${D}.council.choose(state, "hastane")`);
  assert.equal(res.ok, true);
  assert.equal(json(sim, "state.money"), 1e6 - 60000);
});

test("bütçe ve yatırım kartı günlük gelir cinsinden tetiklenir", () => {
  const sim = game();
  const income = json(sim, "ratesFor(state).money");
  const C = `${D}.council`;
  assert.ok(
    near(json(sim, `${C}.budgetLine(state)`), Math.max(300, 5 * income)),
  );
  assert.ok(
    near(json(sim, `${C}.investLine(state)`), Math.max(3000, 60 * income)),
  );
  // Gelir büyükken (eskiden ham 300 / 3.000): 4,9 günlük gelir bütçe
  // kartını açar, 59 günlük gelir yatırım kartını açmaz.
  sim.run("ratesFor = () => ({ money: 20000 });");
  const open = (money) =>
    json(
      sim,
      `(() => { state.day = 400; state.money = ${money}; state.council.card = null; state.council.lastCardDay = -100; state.council.lastIssue = {}; state.stability = 70; return ${C}.ISSUES.filter((i) => ["butce", "yatirim"].includes(i.id) && i.when(state)).map((i) => i.id); })()`,
    );
  assert.deepEqual(open(4.9 * 20000), ["butce"]);
  assert.deepEqual(open(20 * 20000), []);
  assert.deepEqual(open(59 * 20000), []);
  assert.deepEqual(open(61 * 20000), ["yatirim"]);
});

test("karar verilmeyen kabine kartı istikrardan 1 götürür (Ö51)", () => {
  const sim = game();
  assert.equal(json(sim, `${D}.council.CFG.lapsePenalty`), 1);
  sim.run(
    "state.day = 30; state.stability = 60; state.council.card = { issue: 'sehir', day: 30, until: 45 };",
  );
  const snap = json(sim, `${D}.council.snapshot(state).card`);
  assert.equal(snap.lapsePenalty, 1);
  let lapsed = false;
  for (let i = 0; i < 16 && !lapsed; i += 1)
    lapsed = json(
      sim,
      `(() => { state.day += 1; return ${D}.council.tickDaily(state).events.some((e) => e.kind === "lapsed"); })()`,
    );
  assert.ok(lapsed);
  assert.equal(json(sim, "state.stability"), 59);
  // Kolay'da yarısı (hiçbir şey yapmayan oyuncu 3 yıl dayanır).
  sim.run('state.difficulty = "easy";');
  assert.equal(json(sim, `${D}.council.lapsePenaltyOf(state)`), 0.5);
  sim.run('state.difficulty = "hard";');
  assert.equal(json(sim, `${D}.council.lapsePenaltyOf(state)`), 1);
});

test("kabine seçeneğinin tutarı kaç günlük gelir olduğunu da yazar (Ö51)", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const daily = json(sim, "dailyIncomeForCost(state)");
  const text = json(
    sim,
    `councilEffectsText({ money: -${Math.round(daily * 4)}, stability: 2 })`,
  );
  assert.match(text, /≈4 günlük gelir/);
});

// ------------------------------------------------------------ ÜRÜN (82)

test("ürün fiyatı fiyat ölçeğiyle; oyun başında aynı; kıtlıkta ×1,5", () => {
  const sim = game();
  const G = `${D}.goods`;
  const base = json(sim, `${G}.marketPrice(state, "wheat")`);
  // Ölçek 100 × PRICE_SHARE (0,2) = 20.
  assert.equal(json(sim, `${G}.PRICE_SHARE`), 0.2);
  const unit = () => json(sim, `${G}.unitPrice(state, "wheat")`);
  assert.ok(near(unit(), base * 20, 1e-6));
  sim.run("state.goods.shortage.wheat = 2;");
  assert.ok(near(unit(), base * 30, 1e-6));
  // Dünya piyasasından alım ölçekli tutarı düşer, kayıttaki fiyat ham kalır.
  sim.run(
    "state.goods.shortage.wheat = 0; state.goods.stock.wheat = 0; state.money = 1e9;",
  );
  const offer = json(sim, `${G}.offerFrom(state, "dunya", "wheat")`);
  const factor = json(sim, `${D}.centralBank.importFactor(state)`);
  const res = json(sim, `${G}.buy(state, "wheat", 10, "dunya")`);
  assert.equal(res.ok, true);
  assert.ok(near(res.cost, 10 * offer.price * factor, 0.05), `${res.cost}`);
  assert.ok(res.cost > 10 * base * 15, "ölçekli");
  assert.equal(json(sim, "state.goods.prices.wheat"), base);
  // Oyun başında (ölçek < 5) fiyat eskisi gibi.
  sim.run(`${D}.config.setIncomeProvider(() => 240);`);
  assert.ok(near(unit(), base, 1e-6));
});

test("kıtlık günü ürün başına istikrar −0,5", () => {
  const sim = game();
  sim.run(
    `state.money = 0; state.stability = 60; for (const k of Object.keys(state.goods.stock)) { state.goods.stock[k] = 0; state.goods.auto[k] = false; }`,
  );
  const out = json(sim, `${D}.goods.tickDaily(state, () => 0.5)`);
  const short = out.shortage.length;
  assert.ok(short >= 1);
  assert.ok(near(out.stability, -0.5 * short, 1e-9), `${out.stability}`);
  assert.ok(near(json(sim, "state.stability"), 60 - 0.5 * short, 1e-9));
});

// ------------------------------------------------------------ TOPLUM (81)

test("teşvik bedelleri ve emeklilik yükü fiyat ölçeğiyle büyür", () => {
  const sim = game();
  const S = `${D}.society`;
  const cost = json(sim, `${S}.costOf(state, ${S}.incentiveById("kres"))`);
  assert.equal(cost.upfront, 300 * 100);
  assert.ok(near(cost.daily, 1.2 * 100));
  sim.run(`state.society.incentives = ["dogum", "kres"];`);
  assert.ok(
    near(json(sim, `${S}.snapshot(state).incentiveDaily`), (0.8 + 1.2) * 100),
  );
  // Emeklilik yükü: ham yükün 100 katı.
  sim.run(`state.society.median += 6;`);
  const scaled = json(sim, `${S}.pensionLoad(state)`);
  sim.run(`${D}.config.setIncomeProvider(() => 30);`);
  const raw = json(sim, `${S}.pensionLoad(state)`);
  assert.ok(raw > 0);
  assert.ok(near(scaled, raw * 100, 0.6), `${scaled} / ${raw}`);
});

test("süren teşvik 30 günde bir istikrar verir", () => {
  const sim = game();
  const S = `${D}.society`;
  sim.run(
    `state.money = 1e9; state.stability = 50; state.society.incentives = ["dogum", "cocuk"]; state.day = 59;`,
  );
  assert.equal(json(sim, `${S}.incentiveStability(state)`), 1);
  json(sim, `${S}.tickDaily(state, () => 0.99)`);
  const s59 = json(sim, "state.stability");
  sim.run("state.day = 60;");
  const out = json(sim, `${S}.tickDaily(state, () => 0.99)`);
  assert.equal(out.stability, 1);
  assert.ok(json(sim, "state.stability") > s59 + 0.9);
  // Teşviksiz oyunda istikrar kazancı yok.
  sim.run("state.society.incentives = []; state.day = 90;");
  assert.equal(
    json(sim, `${S}.tickDaily(state, () => 0.99)`).stability,
    undefined,
  );
});

// ------------------------------------------------------------ UYARILAR (85)

// Defterin son 30 günü günde `expense` gider yazar.
function withExpense(sim, expense) {
  sim.run(
    `(() => { const cb = ${D}.centralBank.ensure(state); cb.days = Array.from({ length: 30 }, (_, i) => ({ day: state.day - 30 + i, income: { kdv: ${expense} }, expense: { yatirim: ${expense}, rezerv: 1e9 } })); })()`,
  );
}

test("hazine uyarısı 3 günlük giderin altında; rezerv alımı gider sayılmaz", () => {
  const sim = game();
  withExpense(sim, 20000);
  assert.equal(json(sim, `${D}.centralBank.dailyExpense(state)`), 20000);
  assert.equal(
    json(sim, `${D}.centralBank.lowTreasuryLine(state, 100)`),
    60000,
  );
  // Her denetim bekleme süresinin dışında, yeni bir günde.
  let later = 1000;
  const fires = (money) => {
    later += 100;
    return json(
      sim,
      `(() => { state.money = ${money}; ${D}.alerts.clearHistory(); return ${D}.alerts.check(Object.assign({}, state, { day: ${later} })).filter((a) => a.type === "hazine").map((a) => a.text); })()`,
    );
  };
  const low = fires(2.5 * 20000);
  assert.equal(low.length, 1);
  assert.match(low[0], /≈2,5 günlük gider/);
  assert.equal(fires(3.5 * 20000).length, 0);
  // Danışman ve memur eylemi aynı eşiğe bakar.
  sim.run("state.day = 40; state.money = 50000;");
  assert.equal(
    json(sim, `${D}.advisor.getAdvisorTip(state)?.id`),
    "hazine-zayif",
  );
  const memur = (money) =>
    json(
      sim,
      `(() => { state.money = ${money}; return ${D}.unrest.TYPES.find((x) => x.id === "memur").weight(state); })()`,
    );
  assert.ok(memur(30000) > 0.4);
  assert.equal(memur(70000), 0);
  // Gidersiz oyun başında eski eşikler kalır.
  withExpense(sim, 0);
  assert.equal(json(sim, `${D}.centralBank.lowTreasuryLine(state, 100)`), 100);
  assert.equal(fires(99).length, 1);
  assert.equal(fires(101).length, 0);
});

test("'Sanayi yatırımı için hazır' gerçek yatırım bedeline bakar", () => {
  const sim = game();
  // Geç oyun: gelir büyük, sanayi bedeli eski 240'ın çok üstünde.
  sim.run("state.day = 400; ratesFor = () => ({ money: 20000 });");
  withExpense(sim, 0);
  const cost = json(sim, `projectCost(state, "industry")`);
  assert.ok(cost > 10000, `${cost}`);
  const rule = (money) =>
    json(
      sim,
      `(() => { state.money = ${money}; state.industry = 2; return ${D}.advisor.getAdvisorTip(state)?.id; })()`,
    );
  // Eskiden 240 birimle "hazır" derdi; artık bedel yetmeden demez.
  assert.notEqual(rule(cost - 1), "sanayi-yatirimi");
  assert.notEqual(rule(300), "sanayi-yatirimi");
});

// ------------------------------------------------------------ KAYIT

test("eski kayıt: süren teşvik, açık maden ve süren borç aynen sürer", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 20 });
  sim.run(
    `state.society.incentives = ["dogum"]; state.mines.sites["tr-bor-bursa"] = { status: "open", attempts: 1, left: 50, total: 216, stopped: 0, openedDay: 5 }; state.council.timed.push({ kind: "loan", value: 2.4, until: 220 });`,
  );
  const saved = JSON.parse(sim.read("buildSavePayload()"));
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.deepEqual(json(sim, "state.society.incentives"), ["dogum"]);
  assert.equal(json(sim, 'state.mines.sites["tr-bor-bursa"].left'), 50);
  assert.ok(
    json(sim, "state.council.timed").some(
      (t) => t.kind === "loan" && t.value === 2.4,
    ),
  );
  // Ürün fiyatları kayıtta ham kalır.
  const prices = json(sim, "state.goods.prices");
  for (const v of Object.values(prices)) assert.ok(v > 0 && v < 20, `${v}`);
});
