"use strict";

// 5. aşama — nüfus yapısı, teşvik önerileri, ülkeler arası yardım, grev.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

function game(options = {}) {
  const { sim } = createSimulation({ days: 1, ...options });
  sim.run("state.money = 50000;");
  return sim;
}
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const S = "globalThis.YeniUfuklarData.society";
const days = (sim, n, rng = "() => 0.99") =>
  json(
    sim,
    `(() => { const all = []; for (let i = 0; i < ${n}; i += 1) { state.day += 1; const r = ${S}.tickDaily(state, ${rng}); all.push(...r.events); } return all; })()`,
  );

test("her ülke gerçek nüfus verisiyle başlar", () => {
  const expect = {
    turkiye: { median: 34.9, fertility: 1.48 },
    japonya: { median: 51.1, fertility: 1.15 },
    almanya: { median: 46.8, fertility: 1.35 },
    hindistan: { median: 30.2, fertility: 2.0 },
    abd: { median: 39.7, fertility: 1.6 },
    brezilya: { median: 36.2, fertility: 1.6 },
  };
  for (const [countryId, v] of Object.entries(expect)) {
    const sim = game({ countryId });
    sim.run(`state.society = null; ${S}.normalizeState(state);`);
    const s = json(sim, `${S}.snapshot(state)`);
    assert.equal(s.median, v.median, countryId);
    assert.equal(s.fertility, v.fertility, countryId);
    assert.ok(s.life > 70 && s.life < 86, countryId);
  }
});

test("düşük doğurganlıkta nüfus yaşlanır, yüksek refah doğurganlığı artırır", () => {
  const sim = game({ countryId: "japonya" });
  sim.run(`state.society = null; ${S}.normalizeState(state);`);
  sim.run("state.stability = 95; state.food = 400;");
  days(sim, 365);
  const s = json(sim, `${S}.snapshot(state)`);
  assert.ok(s.median > 51.1 + 0.2, `ortanca ${s.median}`);
  assert.ok(s.elder > 29.3, `yaşlı ${s.elder}`);
  const poor = game({ countryId: "japonya" });
  poor.run(`state.society = null; ${S}.normalizeState(state);`);
  poor.run("state.stability = 5; state.food = 0;");
  days(poor, 365);
  const p = json(poor, `${S}.snapshot(state)`);
  assert.ok(s.fertility > p.fertility, `${s.fertility} > ${p.fertility}`);
  assert.ok(s.life > p.life);
});

test("doğurganlık düşükse teşvik önerisi gelir; onay parayı düşer ve doğurganlığı artırır", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run(`state.day = 20; state.society.lastProposalDay = -100;`);
  const ev = days(sim, 1);
  assert.ok(ev.some((e) => e.kind === "proposal" && e.id === "dogum"));
  const money = json(sim, "state.money");
  // 0.0.0-a13 — peşin bedel fiyat ölçeğiyle (config.price) büyür.
  const cost = json(sim, "globalThis.YeniUfuklarData.config.price(state, 120)");
  assert.ok(cost >= 120);
  const res = json(sim, `${S}.approveIncentive(state)`);
  assert.equal(res.ok, true);
  assert.equal(res.cost, cost);
  assert.ok(Math.abs(money - cost - json(sim, "state.money")) < 0.01);
  assert.deepEqual(json(sim, "state.society.incentives"), ["dogum"]);
  // Günlük bedel deftere "tesvik" olarak yazılır.
  days(sim, 1);
  assert.ok(
    json(
      sim,
      "globalThis.YeniUfuklarData.centralBank.ensure(state).today.expense.tesvik",
    ) > 0,
  );
  // Teşvik doğurganlığı yükseltir (teşviksiz oyuna göre).
  const plain = game({ countryId: "turkiye" });
  plain.run("state.day = 21; state.society.lastProposalDay = 9999;");
  sim.run("state.society.lastProposalDay = 9999;");
  days(sim, 200);
  days(plain, 200);
  assert.ok(
    json(sim, "state.society.fertility") >
      json(plain, "state.society.fertility"),
  );
});

test("reddedilen ya da süresi dolan öneri sıranın sonuna geçer", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run("state.day = 20; state.society.lastProposalDay = -100;");
  days(sim, 1);
  assert.equal(json(sim, `${S}.rejectIncentive(state).ok`), true);
  sim.run("state.society.lastProposalDay = -100;");
  const ev = days(sim, 1);
  const next = ev.find((e) => e.kind === "proposal");
  assert.ok(next && next.id !== "dogum");
  const lapsed = days(sim, 25).filter((e) => e.kind === "proposalLapsed");
  assert.equal(lapsed.length, 1);
});

test("parası yetmeyen teşvik onaylanamaz; kaldırılan teşvik istikrarı düşürür", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run(
    "state.day = 20; state.society.lastProposalDay = -100; state.society.rejected = ['dogum', 'cocuk'];",
  );
  days(sim, 1);
  sim.run("state.money = 10;");
  assert.equal(json(sim, `${S}.approveIncentive(state).error`), "money");
  sim.run("state.money = 5000;");
  assert.equal(json(sim, `${S}.approveIncentive(state).incentive.id`), "kres");
  const stab = json(sim, "state.stability");
  assert.equal(json(sim, `${S}.cancelIncentive(state, "kres").ok`), true);
  assert.equal(json(sim, "state.stability"), Math.max(0, stab - 2));
});

test("rakip afette yardım ister; yardım ilişkiyi artırır, ret düşürür", () => {
  const sim = game({ countryId: "turkiye" });
  const ev = json(
    sim,
    `${S}.onDisaster(state, { domestic: false, countryId: "brezilya", damage: 1500, city: "Rio" })`,
  );
  assert.equal(ev.kind, "request");
  assert.equal(ev.req.amount, 150);
  const rel = () =>
    json(
      sim,
      "state.diplomacy.find((d) => d.countryId === 'brezilya').relation",
    );
  const before = rel();
  const res = json(sim, `${S}.helpRequest(state, "${ev.req.id}")`);
  assert.equal(res.ok, true);
  assert.equal(rel(), Math.min(100, before + 10));
  // Gıda isteği reddedilirse ilişki düşer.
  const g = json(
    sim,
    `${S}.addRequest(state, { from: "japonya", kind: "gida", amount: 40 })`,
  );
  const jBefore = json(
    sim,
    "state.diplomacy.find((d) => d.countryId === 'japonya').relation",
  );
  json(sim, `${S}.declineRequest(state, "${g.id}")`);
  assert.equal(
    json(
      sim,
      "state.diplomacy.find((d) => d.countryId === 'japonya').relation",
    ),
    Math.max(0, jBefore - 3),
  );
  // Yerel afet istek üretmez.
  assert.equal(
    json(
      sim,
      `${S}.onDisaster(state, { domestic: true, countryId: "turkiye" })`,
    ),
    null,
  );
});

test("gıda yardımı gıda stoğundan çıkar; cevapsız istek düşer", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run("state.food = 300;");
  const g = json(
    sim,
    `${S}.addRequest(state, { from: "abd", kind: "gida", amount: 40 })`,
  );
  json(sim, `${S}.helpRequest(state, "${g.id}")`);
  assert.equal(json(sim, "state.food"), 260);
  json(
    sim,
    `${S}.addRequest(state, { from: "japonya", kind: "afet", amount: 90 })`,
  );
  const ev = days(sim, 13);
  assert.ok(ev.some((e) => e.kind === "requestExpired"));
  assert.equal(json(sim, "state.society.requests.length"), 0);
});

test("oyuncu ihtiyacı varsa yardım isteyebilir; bekleme süresi var", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run("state.food = 500;");
  assert.equal(json(sim, `${S}.askAid(state, "gida").error`), "noNeed");
  sim.run("state.food = 50; for (const d of state.diplomacy) d.relation = 90;");
  const res = json(sim, `${S}.askAid(state, "gida", () => 0.01)`);
  assert.equal(res.ok, true);
  assert.equal(json(sim, "state.food"), 110);
  assert.equal(json(sim, `${S}.askAid(state, "gida").error`), "cooldown");
  // İlişkisi zayıf ülkeler yardım etmez.
  sim.run(
    "state.day += 30; state.food = 50; for (const d of state.diplomacy) d.relation = 10;",
  );
  assert.equal(
    json(sim, `${S}.askAid(state, "gida", () => 0.01).error`),
    "nobody",
  );
});

test("işsizlik yüksekse grev çıkar", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run(
    `(() => { const c = globalThis.YeniUfuklarData.worldEcon.countryOf(state, "TUR"); c.unemployment = 18; c.baseUnemployment = 8; })();`,
  );
  const stab = json(sim, "state.stability");
  const ev = days(sim, 1, "() => 0.001");
  assert.ok(ev.some((e) => e.kind === "strike"));
  assert.ok(json(sim, "state.stability") <= stab - 2 + 0.5);
  // Bekleme süresi: ertesi gün grev yok.
  assert.ok(!days(sim, 1, "() => 0.001").some((e) => e.kind === "strike"));
});

test("ticaret ortaklarının istikrarı ihracata yansır", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run(
    "for (const d of state.diplomacy) d.trade = true; for (const r of state.rivals) r.stability = 90;",
  );
  assert.ok(json(sim, `${S}.partnerFactor(state)`) > 1);
  sim.run("for (const r of state.rivals) r.stability = 10;");
  assert.ok(json(sim, `${S}.partnerFactor(state)`) < 1);
  sim.run("for (const d of state.diplomacy) d.trade = false;");
  assert.equal(json(sim, `${S}.partnerFactor(state)`), 1);
});

test("toplum adımı oyunun genel zar dizisini tüketmez", () => {
  const sim = game();
  const count = json(
    sim,
    `(() => { const orig = Math.random; let n = 0; Math.random = () => { n += 1; return orig(); }; for (let i = 0; i < 30; i += 1) { state.day += 1; ${S}.tickDaily(state); } Math.random = orig; return n; })()`,
  );
  assert.equal(count, 0);
});

test("bozuk kayıt temizlenir", () => {
  const sim = game();
  sim.run(
    `state.society = { median: "x", fertility: 99, incentives: ["dogum", "dogum", "sahte"], proposal: { id: "sahte", until: 5 }, requests: [{ id: 3 }, { id: "a", from: "abd", kind: "afet", until: 9, amount: -5 }] }; ${S}.normalizeState(state);`,
  );
  const s = json(sim, "state.society");
  assert.equal(s.median, 34.9);
  assert.equal(s.fertility, 6);
  assert.deepEqual(s.incentives, ["dogum"]);
  assert.equal(s.proposal, null);
  assert.equal(s.requests.length, 1);
  assert.equal(s.requests[0].amount, 0);
});
