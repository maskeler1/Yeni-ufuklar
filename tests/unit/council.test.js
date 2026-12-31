"use strict";

// Danışman kartları — kabine toplantısında bakanların farklı önerileri.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

function game(options = {}) {
  const { sim } = createSimulation({ days: 1, ...options });
  sim.run("state.money = 1000; state.stability = 60; state.food = 300;");
  return sim;
}
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const C = "globalThis.YeniUfuklarData.council";
const tick = (sim) =>
  json(sim, `(() => { state.day += 1; return ${C}.tickDaily(state); })()`);

test("her konunun farklı bakanlıklardan üç seçeneği var", () => {
  const sim = game();
  const issues = json(
    sim,
    `${C}.ISSUES.map((i) => ({ id: i.id, options: i.options }))`,
  );
  assert.ok(issues.length >= 6);
  const ministries = json(
    sim,
    "globalThis.YeniUfuklarData.ministers.MINISTRIES.map((m) => m.id)",
  );
  for (const issue of issues) {
    assert.equal(issue.options.length, 3, issue.id);
    const set = new Set(issue.options.map((o) => o.ministry));
    assert.equal(set.size, 3, `${issue.id} üç ayrı bakanlık`);
    for (const o of issue.options) assert.ok(ministries.includes(o.ministry));
  }
});

test("sorun belirince kart açılır; seçim etkiyi uygular", () => {
  const sim = game();
  sim.run(
    "state.day = 20; state.stability = 30; state.council.lastCardDay = -100; state.council.lastIssue = { enflasyon: 19 };",
  );
  const out = tick(sim);
  assert.ok(
    out.events.some((e) => e.kind === "card" && e.issue === "istikrar"),
  );
  // 0.0.0-a13 — tutar fiyat ölçeğiyle (config.price) büyür.
  const cost = json(sim, "globalThis.YeniUfuklarData.config.price(state, 250)");
  const res = json(sim, `${C}.choose(state, "paket")`);
  assert.equal(res.ok, true);
  assert.equal(json(sim, "state.stability"), 37);
  assert.equal(json(sim, "state.money"), 1000 - cost);
  assert.equal(json(sim, "state.council.card"), null);
  // Aynı konu 60 gün tekrar gelmez; iki kart arasında 25 gün olur.
  sim.run("state.stability = 30;");
  for (let i = 0; i < 30; i += 1) {
    const ev = tick(sim).events;
    assert.ok(!ev.some((e) => e.kind === "card" && e.issue === "istikrar"));
  }
});

test("karar verilmezse kart 15 gün sonra düşer", () => {
  const sim = game();
  sim.run(
    "state.day = 20; state.stability = 30; state.council.lastCardDay = -100; state.council.lastIssue = { enflasyon: 19 };",
  );
  tick(sim);
  sim.run("state.stability = 30;");
  let lapsed = false;
  for (let i = 0; i < 16; i += 1)
    if (tick(sim).events.some((e) => e.kind === "lapsed")) lapsed = true;
  assert.ok(lapsed);
  assert.equal(json(sim, "state.council.card"), null);
});

test("parası yetmeyen seçenek seçilemez", () => {
  const sim = game();
  sim.run(
    "state.day = 20; state.council.lastCardDay = -100; state.council.lastIssue = { enflasyon: 19 };",
  );
  // Yatırım kartı hazine 60 günlük geliri geçince gelir.
  sim.run(`state.money = ${C}.investLine(state) + 500;`);
  tick(sim);
  assert.equal(json(sim, "state.council.card.issue"), "yatirim");
  sim.run("state.money = 100;");
  assert.equal(json(sim, `${C}.choose(state, "ulasim").error`), "money");
});

test("enflasyon önlemi 60 gün sürer ve enflasyonu düşürür", () => {
  const sim = game();
  sim.run(
    "state.day = 20; state.council.lastCardDay = -100; state.council.lastIssue = { enflasyon: 19 }; state.council.card = { issue: 'enflasyon', day: 20, until: 35 };",
  );
  const before = json(
    sim,
    "globalThis.YeniUfuklarData.currency.inflationOf(state)",
  );
  json(sim, `${C}.choose(state, "faiz")`);
  const after = json(
    sim,
    "globalThis.YeniUfuklarData.currency.inflationOf(state)",
  );
  assert.ok(Math.abs(before - 4 - after) < 0.01, `${before} → ${after}`);
  sim.run("state.day += 61;");
  tick(sim);
  assert.equal(json(sim, `${C}.inflationAdj(state)`), 0);
});

test("dış borç bugün para getirir, taksitle geri ödenir", () => {
  const sim = game();
  sim.run(
    "state.day = 30; state.money = 100; state.council.card = { issue: 'butce', day: 30, until: 45 };",
  );
  const amount = json(
    sim,
    "globalThis.YeniUfuklarData.config.price(state, 400)",
  );
  assert.ok(amount >= 400);
  json(sim, `${C}.choose(state, "borc")`);
  assert.equal(json(sim, "state.money"), 100 + amount);
  const out = tick(sim);
  const daily = (amount * 1.2) / 200;
  assert.ok(Math.abs(out.repaid - daily) < 0.01, `${out.repaid}`);
  // Toplam geri ödeme borcun 1,2 katı.
  const total = json(
    sim,
    `(() => { let t = 0; for (let i = 0; i < 250; i += 1) { state.day += 1; state.money = 1e6; t += ${C}.tickDaily(state).repaid || 0; } return t; })()`,
  );
  assert.ok(Math.abs(total + out.repaid - amount * 1.2) < 0.5, `${total}`);
});

test("atanmış bakan öneriyi getirir; seçilen bakanın sadakati artar", () => {
  const sim = game();
  sim.run(
    `(() => {
      const M = globalThis.YeniUfuklarData.ministers;
      M.ensurePool(state);
      for (const id of ["icisleri", "calisma", "adalet"]) {
        const c = M.candidatesFor(state, id)[0];
        M.appoint(state, id, c.id);
      }
      state.day = 20; state.stability = 30; state.council.lastCardDay = -100; state.council.lastIssue = { enflasyon: 19 };
    })();`,
  );
  tick(sim);
  const card = json(sim, `${C}.snapshot(state).card`);
  assert.ok(card.options.every((o) => o.name));
  const byId = Object.fromEntries(
    card.options.map((o) => [o.id, o.candidateId]),
  );
  const loyalty = (cid) =>
    json(sim, `state.cabinet.pool.find((c) => c.id === "${cid}").loyalty`);
  const before = {
    paket: loyalty(byId.paket),
    guvenlik: loyalty(byId.guvenlik),
  };
  json(sim, `${C}.choose(state, "paket")`);
  assert.equal(loyalty(byId.paket), Math.min(100, before.paket + 3));
  assert.equal(loyalty(byId.guvenlik), Math.max(0, before.guvenlik - 2));
});

test("bozuk kayıt temizlenir", () => {
  const sim = game();
  sim.run(
    `state.council = { card: { issue: "sahte", until: 5 }, timed: [{ kind: "x" }, { kind: "loan", value: 2, until: 90 }], lastIssue: { sahte: 3, gida: 4 } }; ${C}.normalizeState(state);`,
  );
  const c = json(sim, "state.council");
  assert.equal(c.card, null);
  assert.equal(c.timed.length, 1);
  assert.deepEqual(c.lastIssue, { gida: 4 });
});

test("0.20.0: krizden sonra en uzun süredir gelmeyen konu seçilir", () => {
  const sim = game();
  sim.run(
    "state.day = 100; state.money = 3500; state.science = 200; state.stability = 80; state.council.lastCardDay = -100; state.council.lastIssue = { enflasyon: 99, yatirim: 10 };",
  );
  const out = tick(sim);
  const card = out.events.find((e) => e.kind === "card");
  assert.ok(card);
  assert.notEqual(card.issue, "yatirim");
  assert.notEqual(card.issue, "enflasyon");
});
