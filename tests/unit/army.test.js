"use strict";

// 4. aşama — silah pazarı, paralı asker, savaş ekonomisi, düşman eylemleri
// ve olay zincirleri.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

function game(options = {}) {
  const { sim } = createSimulation({ days: 1, ...options });
  sim.run("state.money = 50000;");
  return sim;
}
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const A = "globalThis.YeniUfuklarData.army";
const W = "globalThis.YeniUfuklarData.war";
const declare = (sim, target) =>
  json(
    sim,
    `(() => { const r = ${W}.declareWar(state, "${target}", () => 0.5, state.day, { approved: true }); return { ok: r.ok, error: r.error }; })()`,
  );
// Savaşı ve ordu adımını birlikte ilerletir.
const advance = (sim, days, rng = "undefined") =>
  json(
    sim,
    `(() => { const all = []; for (let i = 0; i < ${days}; i += 1) { state.day += 1; ${W}.tickWar(state, () => 0.5, state.day); const r = ${A}.tickDaily(state, ${rng}); all.push(...r.events.map((e) => e.kind)); } return all; })()`,
  );

test("katalog gerçek modelleri ve gerçek referans fiyatları taşır", () => {
  const sim = game();
  const arms = json(sim, `${A}.ARMS`);
  const byId = Object.fromEntries(arms.map((m) => [m.id, m]));
  assert.equal(byId.f35a.usdM, 92);
  assert.equal(byId.f16b70.usdM, 64);
  assert.equal(byId.leopard2a8.usdM, 33);
  assert.equal(byId.k2.usdM, 36);
  for (const m of arms) {
    assert.ok(["tank", "armor", "jet", "drone"].includes(m.kind), m.id);
    assert.ok(m.power > 0 && m.batch > 0, m.id);
    assert.ok(m.ref.tr && m.ref.en && m.maker.tr, m.id);
  }
  // 0.0.0-a14 — oyun fiyatı güç başına asker bedelinden: her model askerden
  // %10–20 iyi; pahalı model pahalı kalır.
  const soldier = json(
    sim,
    "globalThis.YeniUfuklarData.worldMil.RECRUIT_COST.ground",
  );
  for (const m of arms) {
    const ratio =
      json(sim, `${A}.priceOf(state, "${m.id}")`) / m.power / soldier;
    assert.ok(ratio >= 0.8 && ratio <= 0.9, `${m.id}: ${ratio}`);
  }
  assert.ok(
    json(sim, `${A}.priceOf(state, "f35a")`) >
      json(sim, `${A}.priceOf(state, "f16b70")`),
  );
  // Türkiye'nin kendi ürünü (TB2) yerli indirimle gelir (ölçek ayrı).
  const jp = game({ countryId: "japonya" });
  const per = (g) =>
    json(g, `${A}.priceOf(state, "tb2")`) /
    json(g, "globalThis.YeniUfuklarData.config.costScale(state)");
  assert.ok(
    Math.abs(per(sim) / per(jp) - 0.95) < 0.01,
    `${per(sim)} / ${per(jp)}`,
  );
});

test("0.0.0-a14 · silah ve paralı asker fiyatı fiyat ölçeğiyle büyür", () => {
  const sim = game();
  const p1 = json(sim, `${A}.priceOf(state, "k2")`);
  const m1 = json(sim, `${A}.mercUpfront(${A}.MERC_PACKS[1], state)`);
  sim.run("globalThis.YeniUfuklarData.config.costScale = () => 20;");
  assert.ok(Math.abs(json(sim, `${A}.priceOf(state, "k2")`) - p1 * 20) < 0.1);
  assert.ok(
    Math.abs(
      json(sim, `${A}.mercUpfront(${A}.MERC_PACKS[1], state)`) - m1 * 20,
    ) < 0.1,
  );
  // 90 günlük sözleşme güç başına askerin ×0,85'i.
  const soldier =
    json(sim, "globalThis.YeniUfuklarData.worldMil.RECRUIT_COST.ground") * 20;
  const pack = json(sim, `${A}.MERC_PACKS[2]`);
  const total =
    json(sim, `${A}.mercUpfront(${A}.MERC_PACKS[2], state)`) +
    90 * json(sim, `${A}.mercDaily(${pack.size}, state)`);
  const ratio = total / (pack.size * json(sim, `${A}.MERC_QUALITY`)) / soldier;
  assert.ok(ratio >= 0.8 && ratio <= 0.9, `paralı asker ${ratio}`);
});

test("0.0.0-a14 · teçhizat tavanı: silah gücü gerçek ordunun %30'unu geçmez", () => {
  const sim = game({ countryId: "japonya" });
  sim.run("state.money = 1e9;");
  const cap = json(sim, `${A}.equipCap(state)`);
  assert.ok(cap > 0);
  let res = { ok: true };
  let guard = 0;
  while (res.ok && guard < 500) {
    res = json(sim, `${A}.buy(state, "f35a", 20)`);
    guard += 1;
  }
  assert.equal(res.error, "cap");
  assert.ok(json(sim, `${A}.equipPower(state)`) <= cap);
  assert.ok(res.room >= 0);
});

test("Türkiye F-35 alamaz; başka ülke alabilir", () => {
  const tr = game({ countryId: "turkiye" });
  assert.equal(json(tr, `${A}.buy(state, "f35a", 1).error`), "restricted");
  const us = game({ countryId: "japonya" });
  assert.equal(json(us, `${A}.buy(state, "f35a", 1).ok`), true);
});

test("satın alma parayı düşer, envantere ve deftere yazar, bakım gideri getirir", () => {
  const sim = game();
  const before = json(
    sim,
    "({ money: state.money, tanks: state.military.tanks })",
  );
  const res = json(sim, `${A}.buy(state, "leopard2a8", 1)`);
  assert.equal(res.ok, true);
  assert.equal(res.n, 10);
  const unit = json(sim, `${A}.priceOf(state, "leopard2a8")`);
  assert.ok(Math.abs(res.cost - unit * 10) < 0.01);
  const after = json(
    sim,
    "({ money: state.money, tanks: state.military.tanks })",
  );
  assert.ok(Math.abs(before.money - res.cost - after.money) < 0.01);
  assert.ok(Math.abs(after.tanks - before.tanks - 10) < 0.01);
  assert.equal(json(sim, `${A}.equipPower(state)`), 2200);
  assert.ok(
    json(
      sim,
      "globalThis.YeniUfuklarData.centralBank.ensure(state).today.expense.ordu",
    ) >=
      res.cost - 0.01,
  );
  // Günlük bakım: fiyatın binde 0,8'i × adet.
  const upkeep = json(sim, `${A}.upkeepOf(state).arms`);
  assert.ok(Math.abs(upkeep - res.cost * 0.0008) < 0.01);
  sim.run("state.money = 0;");
  assert.equal(json(sim, `${A}.buy(state, "k2", 1).error`), "money");
});

test("teçhizat ve paralı asker savaş gücüne sayılır", () => {
  const plain = game({ countryId: "turkiye" });
  declare(plain, "almanya");
  const base = json(
    plain,
    `(() => { const w = ${W}.activeWars(state)[0]; return ${W}.sidePower(w.sides[w.attacker.iso]); })()`,
  );
  const armed = game({ countryId: "turkiye" });
  json(armed, `${A}.buy(state, "k2", 4)`);
  json(armed, `${A}.hireMercs(state, "tabur")`);
  declare(armed, "almanya");
  const side = json(
    armed,
    `(() => { const w = ${W}.activeWars(state)[0]; return { ...w.sides[w.attacker.iso], power: ${W}.sidePower(w.sides[w.attacker.iso]) }; })()`,
  );
  assert.equal(side.equip, Math.round(40 * 230 * 0.75));
  // 0.55.0 — oyuncu artık gerçek ordusuyla başlıyor; 0.0.0-a14 — başlangıç
  // payı %70 (Türkiye ~137 bin kara): 40 K2 ve bir tabur bu orduya göre
  // küçük bir pay.
  assert.ok(side.power > base * 1.02, `${side.power} > ${base}`);
  // Savaşta alınan silah ve kiralanan asker cepheye eklenir.
  const before = json(
    armed,
    `(() => { const w = ${W}.activeWars(state)[0]; return w.sides[w.attacker.iso]; })()`,
  );
  json(armed, `${A}.buy(state, "tb2", 1)`);
  json(armed, `${A}.hireMercs(state, "boluk")`);
  const after = json(
    armed,
    `(() => { const w = ${W}.activeWars(state)[0]; return w.sides[w.attacker.iso]; })()`,
  );
  assert.ok(after.equip > before.equip);
  assert.ok(after.ground > before.ground);
});

test("üreticiyle savaştayken o ülkenin silahı alınamaz", () => {
  const sim = game({ countryId: "turkiye" });
  declare(sim, "almanya");
  assert.equal(json(sim, `${A}.buy(state, "leopard2a8", 1).error`), "war");
  assert.equal(json(sim, `${A}.buy(state, "boxer", 1).error`), "war");
  assert.equal(json(sim, `${A}.buy(state, "k2", 1).ok`), true);
});

test("paralı asker: peşin bedel, yüksek günlük ücret, ödenmezse kaçar", () => {
  const sim = game();
  const res = json(sim, `${A}.hireMercs(state, "tabur")`);
  assert.equal(res.ok, true);
  // 0.0.0-a14 — bedel ölçekli: peşin bedel 90 günlük ücretten az.
  assert.equal(
    res.cost,
    json(sim, `${A}.mercUpfront(${A}.MERC_PACKS[1], state)`),
  );
  assert.ok(res.cost > 0 && res.cost < res.daily * 90);
  // Düzenli askerin gerçek günlük bakımından (ölçekli) çok pahalı.
  const regular =
    2000 *
    json(sim, "globalThis.YeniUfuklarData.worldMil.UPKEEP_PER_SOLDIER") *
    json(sim, "state.military.upkeepScale");
  assert.ok(res.daily > regular * 5, `${res.daily} > ${regular} × 5`);
  const money = json(sim, "state.money");
  json(sim, `${A}.tickDaily(state, () => 0.99)`);
  assert.ok(money - json(sim, "state.money") >= res.daily - 0.01);
  // Hazine boş: iki gün ödenmezse yarısı kaçar.
  sim.run("state.money = 0;");
  json(sim, `${A}.tickDaily(state, () => 0.99)`);
  const ev = json(sim, `${A}.tickDaily(state, () => 0.99).events`);
  assert.ok(ev.some((e) => e.kind === "desert" && e.unpaid));
  assert.equal(json(sim, "state.army.mercs.count"), 1000);
  // Sözleşme bitirilince sıfırlanır.
  assert.equal(json(sim, `${A}.dismissMercs(state).count`), 1000);
  assert.equal(json(sim, "state.army.mercs.count"), 0);
});

test("moral düşünce paralı askerler azar azar kaçar", () => {
  const sim = game();
  json(sim, `${A}.hireMercs(state, "tugay")`);
  sim.run("state.army.mercs.morale = 20;");
  const ev = json(sim, `${A}.tickDaily(state, () => 0.5).events`);
  const desert = ev.find((e) => e.kind === "desert");
  assert.ok(desert && desert.n > 0 && desert.n < 5000);
});

test("savaş ekonomisi: enflasyon ve kur yükselir, ihracat düşer; oyuncunun savaşı altını oynatmaz", () => {
  const sim = game({ countryId: "turkiye" });
  assert.equal(json(sim, `${A}.warInflation(state)`), 0);
  assert.equal(json(sim, `${A}.tradeFactor(state)`), 1);
  const infl0 = json(
    sim,
    "globalThis.YeniUfuklarData.currency.inflationOf(state)",
  );
  declare(sim, "japonya");
  assert.ok(json(sim, `${A}.warInflation(state)`) >= 3);
  assert.equal(json(sim, `${A}.tradeFactor(state)`), 0.8);
  assert.ok(
    json(sim, "globalThis.YeniUfuklarData.currency.inflationOf(state)") >=
      infl0 + 3,
  );
  const before = json(
    sim,
    "({ fx: state.currency.fxDrift, gold: state.markets.prices.gold })",
  );
  advance(sim, 10, "() => 0.99");
  const after = json(
    sim,
    "({ fx: state.currency.fxDrift, gold: state.markets.prices.gold })",
  );
  assert.ok(after.fx > before.fx);
  // 0.75.0 — V14: oyuncunun kendi açtığı savaş altını oynatmaz.
  assert.equal(after.gold, before.gold);
});

test("0.75.0 · rakibin açtığı savaşta altın her gün çıkar", () => {
  const sim = game({ countryId: "turkiye" });
  const r = json(
    sim,
    `(() => { const r = ${W}.rivalDeclaresWar(state, "japonya", () => 0.5, state.day); return { ok: r.ok, error: r.error }; })()`,
  );
  assert.equal(r.ok, true, JSON.stringify(r));
  const before = json(sim, "state.markets.prices.gold");
  advance(sim, 10, "() => 0.99");
  assert.ok(json(sim, "state.markets.prices.gold") > before);
});

test("ihracat geliri savaşta düşer", () => {
  const peace = game({ countryId: "turkiye" });
  const war = game({ countryId: "turkiye" });
  declare(war, "japonya");
  const sell = (sim) =>
    json(
      sim,
      `(() => { state.goods.stock.wheat = 1000; return globalThis.YeniUfuklarData.goods.sell(state, "wheat", 100).earned; })()`,
    );
  const a = sell(peace);
  const b = sell(war);
  assert.ok(b < a, `${b} < ${a}`);
});

test("uzun saldırı savaşı yaptırım getirir; ticaret kesilir, sonra kalkar", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run(
    "for (const d of state.diplomacy) { d.trade = true; d.relation = 60; }",
  );
  declare(sim, "japonya");
  const kinds = advance(sim, 16, "() => 0.99");
  assert.ok(kinds.includes("sanctions"));
  const snap = json(sim, `${A}.snapshot(state)`);
  assert.ok(snap.sanctions && snap.sanctions.by.length >= 1);
  const by = json(sim, "state.army.sanctions.by");
  for (const rid of by) {
    assert.equal(
      json(sim, `state.diplomacy.find((d) => d.countryId === "${rid}").trade`),
      false,
    );
    assert.equal(json(sim, `${A}.sanctionedBy(state, "${rid}")`), true);
  }
  assert.ok(json(sim, `${A}.tradeFactor(state)`) < 0.8);
  // Barış yapılır, süre dolunca yaptırım kalkar.
  sim.run(
    `state.day += 14; ${W}.makePeace(state, ${W}.activeWars(state)[0].id, {}, () => 0.5);`,
  );
  const later = advance(sim, 50, "() => 0.99");
  assert.ok(later.includes("sanctionsEnd"));
  assert.equal(json(sim, "state.army.sanctions"), null);
});

test("savaş uzayınca yorgunluk protestoları istikrarı düşürür", () => {
  const sim = game({ countryId: "turkiye" });
  declare(sim, "japonya");
  sim.run("state.stability = 80;");
  const kinds = advance(sim, 25, "() => 0.3");
  assert.ok(kinds.includes("weary"));
  assert.ok(json(sim, "state.stability") < 80);
});

test("ilişkisi kötü ülkeler protesto, sabotaj ve sınır saldırısı yapar", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run(
    `for (const d of state.diplomacy) d.relation = 5;
     for (const r of state.rivals) r.personality = "aggressive";`,
  );
  const ground = json(sim, "state.military.ground");
  // Saldırı eşiğinin altında zar: önce sınır saldırısı.
  const ev = json(sim, `${A}.tickDaily(state, () => 0.001).events`);
  assert.ok(ev.some((e) => e.kind === "attack"));
  assert.ok(json(sim, "state.military.ground") < ground);
  assert.ok(json(sim, "state.news.some((n) => n.id.startsWith('n-ordu-'))"));
  // Bekleme süresi: aynı ülke 10 gün yeniden saldırmaz.
  sim.run("state.day += 1;");
  const again = json(sim, `${A}.tickDaily(state, () => 0.001).events`);
  assert.ok(!again.some((e) => e.kind === "attack"));
  // Sabotaj hazineyi ya da madeni vurur.
  sim.run("state.day += 20; state.army.lastHostile = {};");
  const sab = json(sim, `${A}.tickDaily(state, () => 0.007).events`);
  assert.ok(sab.some((e) => e.kind.startsWith("sabotage")));
});

test("karşı istihbarat sabotajı önleyebilir", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run(
    `for (const d of state.diplomacy) d.relation = 10;
     for (const r of state.rivals) r.personality = "diplomatic";
     state.counterIntel = 3;`,
  );
  const ev = json(sim, `${A}.tickDaily(state, () => 0.003).events`);
  assert.ok(ev.some((e) => e.kind === "foiled"));
});

test("barıştan sonra esir değişimi ve teçhizat kaybı işlenir", () => {
  const sim = game({ countryId: "turkiye" });
  json(sim, `${A}.buy(state, "k2", 3)`);
  json(sim, `${A}.hireMercs(state, "tabur")`);
  declare(sim, "japonya");
  sim.run(
    `(() => { const w = ${W}.activeWars(state)[0]; const s = w.sides[w.attacker.iso]; s.equip = s.equipStart * 0.5; s.ground *= 0.6; w.pow[w.defender.iso] = 300; })();`,
  );
  sim.run(
    `state.day += 14; ${W}.makePeace(state, ${W}.activeWars(state)[0].id, {}, () => 0.5);`,
  );
  const ev = json(sim, `${A}.tickDaily(state, () => 0.99).events`);
  const pow = ev.find((e) => e.kind === "pow");
  assert.ok(pow && pow.n === 300);
  const losses = ev.find((e) => e.kind === "losses");
  assert.ok(losses && losses.arms.length && losses.mercs > 0);
  assert.ok(json(sim, "state.army.arms.k2") < 30);
  // Bir kez işlenir.
  const again = json(sim, `${A}.tickDaily(state, () => 0.99).events`);
  assert.ok(!again.some((e) => e.kind === "pow" || e.kind === "losses"));
});

test("rakipler de silah alır ve dünya haberine düşer", () => {
  const sim = game();
  sim.run("for (const r of state.rivals) r.money = 100000;");
  const out = json(sim, `${A}.tickDaily(state, () => 0.001)`);
  assert.ok(out.rivalBuys.length > 0);
  // F-35 Türkiye'ye satılmaz; rakip listesinde de Türkiye F-35 almaz.
  assert.ok(json(sim, "state.news.some((n) => n.id.startsWith('n-ordu-'))"));
});

test("ordu adımı oyunun genel zar dizisini tüketmez", () => {
  const sim = game();
  const count = json(
    sim,
    `(() => { const orig = Math.random; let n = 0; Math.random = () => { n += 1; return orig(); }; for (let i = 0; i < 20; i += 1) { state.day += 1; ${A}.tickDaily(state); } Math.random = orig; return n; })()`,
  );
  assert.equal(count, 0);
});

test("bozuk kayıt temizlenir", () => {
  const sim = game();
  sim.run(
    `state.army = { arms: { k2: "x", f35a: -5, leopard2a8: 12, fake: 9 }, mercs: { count: 1e9, morale: 500 }, sanctions: "x", chain: 3 }; ${A}.normalizeState(state);`,
  );
  const a = json(sim, "state.army");
  assert.deepEqual(a.arms, { leopard2a8: 12 });
  assert.equal(a.mercs.count, 30000);
  assert.equal(a.mercs.morale, 100);
  assert.equal(a.sanctions, null);
  assert.deepEqual(a.chain.sanctioned, []);
});
