"use strict";

// 0.0.0-a48 — aşama 48 (Ö48; madde 81, 2; V9): nüfus asker havuzuna ve
// emeklilik giderine bağlanır. Genç payı kara asker tavanını, yaşlı payı
// gelire oranla emeklilik giderini belirler; Toplum kartı karar kartı olur.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const D = "globalThis.YeniUfuklarData";
const S = `${D}.society`;
const M = `${D}.worldMil`;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

function game(countryId = "japonya") {
  const { sim } = createSimulation({ countryId, days: 1 });
  return sim;
}

const COUNTRIES = [
  "turkiye",
  "abd",
  "almanya",
  "brezilya",
  "hindistan",
  "japonya",
];

test("1. günde havuz 1: tavan her ülkede gerçek ordunun %130'u", () => {
  for (const id of COUNTRIES) {
    const sim = game(id);
    for (const b of ["ground", "air", "navy"]) {
      assert.ok(
        near(json(sim, `${D}.society.recruitFactor(state, "${b}")`), 1),
        `${id} ${b}`,
      );
      assert.ok(near(json(sim, `${M}.capShare(state, "${b}")`), 1.3));
    }
    assert.equal(json(sim, `${S}.snapshot(state).pool.ground`), 1.3);
    assert.equal(json(sim, `${S}.pensionLoad(state)`), 0, id);
    assert.equal(json(sim, `${S}.snapshot(state).pensionShare`), 0);
  }
});

test("genç payı arttıkça kara tavanı büyür; hava ve deniz yarı etkilenir", () => {
  const sim = game("japonya");
  const base = json(sim, `${M}.recruitCap(state, "ground")`);
  // Doğurganlık +0,2 → genç payı +1,2 puan (11,2'de) → havuz +%21,4.
  sim.run("state.society.fertility += 0.2;");
  const young = json(sim, `${S}.shares(state).young`);
  const raw = 1 + (2 * (young - 11.2)) / 11.2;
  const g = json(sim, `${S}.recruitFactor(state, "ground")`);
  const a = json(sim, `${S}.recruitFactor(state, "air")`);
  assert.ok(near(g, raw, 0.002), `${g} / ${raw}`);
  assert.ok(near(a - 1, (g - 1) / 2, 1e-9));
  assert.ok(json(sim, `${M}.recruitCap(state, "ground")`) > base * 1.15);
  const lim = json(sim, `${M}.recruitLimit(state, "ground")`);
  assert.ok(near(lim.share, Math.round(1.3 * g * 100) / 100));
});

test("havuz 0,85–1,25 arasında kırpılır; uç kayıt değerleri tavanı patlatmaz", () => {
  const sim = game("japonya");
  sim.run("state.society.fertility = 6; state.society.median = 15;");
  assert.equal(json(sim, `${S}.recruitFactor(state, "ground")`), 1.25);
  sim.run("state.society.fertility = 0.6; state.society.median = 65;");
  assert.equal(json(sim, `${S}.recruitFactor(state, "ground")`), 0.85);
  assert.ok(near(json(sim, `${M}.capShare(state, "ground")`), 1.3 * 0.85));
  // Toplum verisi yoksa (eski/yarım state) katsayı 1 ve state'e yazılmaz.
  sim.run("globalThis.__s = { countryId: 'japonya' };");
  assert.equal(json(sim, `${S}.recruitFactor(globalThis.__s)`), 1);
  assert.equal(json(sim, "'society' in globalThis.__s"), false);
});

test("yaşlı payı doğurganlığa da bağlı: daha çok doğum yaşlı payını küçültür", () => {
  const sim = game("almanya");
  const before = json(sim, `${S}.shares(state)`);
  sim.run("state.society.fertility += 0.19;");
  const after = json(sim, `${S}.shares(state)`);
  assert.ok(after.young > before.young);
  const expect = 23 * ((100 - after.young) / (100 - 13.9));
  assert.ok(near(after.elder, Math.round(expect * 100) / 100, 0.011));
  assert.ok(after.elder < before.elder);
});

test("emeklilik gideri yaşlı payıyla gelire oranlı; %10'da durur", () => {
  const sim = game("turkiye");
  sim.run(`${D}.config.setIncomeProvider(() => 6000);`);
  sim.run("state.society.median += 2;"); // yaşlı payı ~+1,8 puan
  const elder = json(sim, `${S}.shares(state).elder`);
  const rate = (elder - 10.6) * 0.015;
  // Fiyat ölçeği 6000 / 60 = 100: gider = oran × 60 × 100 = oran × 6000.
  assert.ok(near(json(sim, `${S}.pensionLoad(state)`), rate * 6000, 1));
  assert.ok(
    near(json(sim, `${S}.snapshot(state).pensionShare`), rate * 100, 0.011),
  );
  sim.run("state.society.median = 65;");
  assert.equal(json(sim, `${S}.snapshot(state).pensionShare`), 10);
  assert.ok(near(json(sim, `${S}.pensionLoad(state)`), 600, 0.01));
  // Gider her gün hazineden düşer ve deftere "sosyal" yazılır.
  sim.run("state.money = 1e9;");
  const out = json(sim, `${S}.tickDaily(state, () => 0.99)`);
  assert.ok(near(out.pension, 600, 0.01));
});

test("öneri kartı teşvikin öngörüsünü verir: genç +, tavan +, emeklilik −", () => {
  const sim = game("japonya");
  sim.run("state.society.median += 2;"); // emeklilik oranı > 0
  const o = json(sim, `${S}.incentiveOutlook(state, "cocuk")`);
  assert.ok(near(o.young, 0.08 * 6, 0.011), JSON.stringify(o));
  assert.ok(o.cap > 0 && o.cap < 20, JSON.stringify(o));
  assert.ok(o.pension > 0, JSON.stringify(o));
  sim.run(
    "state.society.proposal = { id: 'dogum', day: state.day, until: state.day + 20 };",
  );
  const p = json(sim, `${S}.snapshot(state).proposal`);
  assert.ok(p.outlook && p.outlook.young > 0);
  assert.equal(json(sim, `${S}.incentiveOutlook(state, "yok")`), null);
});

test("ikmal hedefi tavanı geçmez (yaşlanan ülkede tavan %115'in altında)", () => {
  const sim = game("japonya");
  sim.run("state.society.fertility = 0.6; state.society.median = 65;");
  const cap = json(sim, `${M}.capShare(state, "ground")`);
  assert.ok(cap < 1.15);
  const plan = json(sim, `${M}.supplyPlan(state)`);
  assert.ok(near(plan.target, cap, 1e-9), `${plan.target} / ${cap}`);
});

test("eski kayıt (yeni alan yok) açılır; havuz ve gider sonlu", () => {
  const sim = game("almanya");
  sim.run(
    "const raw = JSON.parse(JSON.stringify(state)); delete raw.incomeSamples; raw.society = { median: 49, fertility: 1.2, life: 81 }; state = raw; globalThis.YeniUfuklarData.society.normalizeState(state);",
  );
  const snap = json(sim, `${S}.snapshot(state)`);
  assert.ok(Number.isFinite(snap.pool.ground) && snap.pool.ground < 1.3);
  assert.ok(Number.isFinite(snap.pension) && snap.pension > 0);
  assert.ok(snap.pensionShare > 0 && snap.pensionShare <= 10);
});
