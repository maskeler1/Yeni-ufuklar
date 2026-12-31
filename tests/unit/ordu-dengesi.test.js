"use strict";

// 0.0.0-a14 — aşama 14, ordu dengesi: istihbarat penceresi müttefik ve
// seferberliği sayar (madde 8, Ö1), casus raporunun güveni yaşla düşer
// (madde 87, Ö50), sefer kuvveti bonussuz güce (madde 7), savunma penceresi
// (Ö2), kayıplar iki taraftan düşer (madde 6), ordu eğilimi (Ö45) ve eski
// kayıt uyumu.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const W = `${D}.war`;
const M = `${D}.worldMil`;
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

function game(options = {}) {
  const { sim } = createSimulation({ days: 3, ...options });
  sim.run("state.money = 1e6;");
  return sim;
}

const tickWar = (sim, days) =>
  sim.run(
    `for (let i = 0; i < ${days}; i += 1) { state.day += 1; ${W}.tickWar(state, () => 0.5, state.day); }`,
  );

test("istihbarat: müttefikler ve seferberlik şansa girer, %31 için asker yazılır", () => {
  const sim = game({ countryId: "turkiye" });
  const before = json(sim, `${W}.intel(state, "almanya", () => 0.5)`);
  assert.equal(before.ok, true);
  assert.ok(before.mobChance > before.bareChance, "seferberlik şansı artırır");
  assert.ok(
    Math.abs(before.allyChance - before.bareChance) < 1e-3,
    "müttefik yok",
  );
  assert.equal(before.winChance, before.allyChance);
  // Japonya'yla ittifak: Almanya'ya karşı müttefik kuvveti gelir.
  sim.run(
    `state.diplomacy.find((d) => d.countryId === "japonya").alliance = true;`,
  );
  const ally = json(sim, `${W}.intel(state, "almanya", () => 0.5)`);
  assert.ok(ally.allies.length >= 1);
  assert.ok(ally.allyChance > ally.bareChance, "müttefikle şans artar");
  assert.ok(ally.mobChance >= ally.allyChance);
  // Güçlü hedefte %31 için gereken asker eklenince şans %31'e çıkar.
  const usa = json(sim, `${W}.intel(state, "abd", () => 0.5)`);
  assert.ok(usa.troopsFor31 > 0, "ABD'ye karşı asker eksik");
  sim.run(`state.military.ground += ${usa.troopsFor31};`);
  const usa2 = json(sim, `${W}.intel(state, "abd", () => 0.5)`);
  assert.ok(usa2.mobChance >= 0.305, `şans ${usa2.mobChance}`);
  assert.equal(usa2.troopsFor31, 0);
});

test("istihbarat penceresi deneme savaşı kurar ama state'e eklemez", () => {
  const sim = game({ countryId: "turkiye" });
  const wars = json(sim, "state.wars.length");
  json(sim, `${W}.intel(state, "almanya", () => 0.5).ok`);
  assert.equal(json(sim, "state.wars.length"), wars);
});

test("casus raporunun güveni 180 günde raporsuz değere iner", () => {
  const sim = game({ countryId: "turkiye" });
  const open = json(sim, `${W}.intel(state, "almanya").confidence`);
  sim.run(
    `state.intel = state.intel || {}; state.intel.almanya = { day: state.day, accuracy: 0.9, disinfo: 0.05 };`,
  );
  const fresh = json(sim, `${W}.intel(state, "almanya")`);
  assert.ok(fresh.confidence > open + 0.2);
  assert.equal(fresh.reportAge, 0);
  assert.equal(fresh.reportStale, false);
  sim.run("state.day += 90;");
  const mid = json(sim, `${W}.intel(state, "almanya")`);
  assert.ok(
    Math.abs(mid.confidence - (fresh.confidence + open) / 2) < 0.011,
    `90 gün: ${mid.confidence}`,
  );
  sim.run("state.day += 90;");
  const old = json(sim, `${W}.intel(state, "almanya")`);
  assert.ok(
    Math.abs(old.confidence - open) < 1e-9,
    `180 gün: ${old.confidence}`,
  );
  assert.equal(old.reportAge, 180);
  assert.equal(old.reportStale, true);
  sim.run("state.day += 700;");
  assert.ok(
    Math.abs(json(sim, `${W}.intel(state, "almanya").confidence`) - open) <
      1e-9,
  );
});

test("sefer kuvveti oyuncunun bonussuz gücünün 1,4 katını geçmez", () => {
  const sim = game({ countryId: "japonya" });
  const r = json(
    sim,
    `(() => { const r = ${W}.rivalDeclaresWar(state, "abd", () => 0.5, state.day); return { ok: r.ok }; })()`,
  );
  assert.equal(r.ok, true);
  const p = json(
    sim,
    `(() => { const w = state.wars[state.wars.length - 1]; const a = w.sides[w.attacker.iso]; const d = w.sides[w.defender.iso]; return { a: ${W}.sidePower(a), d: ${W}.sidePower({ ...d, bonus: 1 }), exp: w.expedition }; })()`,
  );
  assert.ok(p.exp < 100, "ABD sefer kuvveti kesildi");
  assert.ok(Math.abs(p.a / p.d - 1.4) < 0.01, `oran ${p.a / p.d}`);
});

test("savunma penceresi: sefer kuvveti, şans ve hazırlıkla şans", () => {
  const sim = game({ countryId: "japonya" });
  json(sim, `${W}.rivalDeclaresWar(state, "abd", () => 0.5, state.day).ok`);
  const id = json(sim, "state.wars[state.wars.length - 1].id");
  const o = json(sim, `${W}.defenseOutlook(state, "${id}")`);
  assert.ok(o.expedition > 0 && o.expeditionShare < 100);
  assert.ok(o.foeTotal > o.expedition);
  assert.ok(o.chance > 0.3 && o.chance < 0.7, `şans ${o.chance}`);
  assert.ok(o.prepChance > o.chance, "hazırlık şansı artırır");
  assert.equal(o.canPrep, true);
  sim.run(`${W}.mobilize(state, "${id}"); ${W}.fortify(state, "${id}");`);
  const after = json(sim, `${W}.defenseOutlook(state, "${id}")`);
  assert.equal(after.canPrep, false);
  assert.ok(Math.abs(after.chance - o.prepChance) < 0.01);
  // Saldıran oyuncunun savaşında savunma penceresi yok.
  const sim2 = game({ countryId: "turkiye" });
  json(
    sim2,
    `${W}.declareWar(state, "almanya", () => 0.5, state.day, { approved: true }).ok`,
  );
  const id2 = json(sim2, "state.wars[0].id");
  assert.equal(json(sim2, `${W}.defenseOutlook(state, "${id2}")`), null);
});

test("barışta kayıplar iki tarafın ordusundan düşer, rakip bir yılda toparlanır", () => {
  const sim = game({ countryId: "turkiye" });
  const before = json(
    sim,
    `({ me: state.military.ground, foe: state.worldMil.countries.DEU.ground, reserve: state.military.reserve })`,
  );
  json(
    sim,
    `${W}.declareWar(state, "almanya", () => 0.5, state.day, { approved: true }).ok`,
  );
  tickWar(sim, 30);
  const war = json(
    sim,
    `(() => { const w = state.wars[0]; return { a: w.sides[w.attacker.iso], d: w.sides[w.defender.iso] }; })()`,
  );
  assert.ok(war.a.casualties > 0 && war.d.casualties > 0);
  assert.ok(war.a.lost.ground > 0, "kol başına kayıp tutulur");
  const res = json(
    sim,
    `(() => { const r = ${W}.makePeace(state, state.wars[0].id, {}, () => 0.5); return { ok: r.ok }; })()`,
  );
  assert.equal(res.ok, true);
  const after = json(
    sim,
    `({ me: state.military.ground, foe: state.worldMil.countries.DEU.ground, rec: state.worldMil.countries.DEU.recover, reserve: state.military.reserve, report: state.wars[0].report })`,
  );
  const meFrac = war.a.casualties / war.a.initial;
  const meLost = war.a.start.ground * meFrac;
  assert.ok(
    Math.abs(before.me - after.me - meLost) < 2,
    `oyuncu ${before.me - after.me} ~ ${meLost}`,
  );
  const foeFrac = war.d.casualties / war.d.initial;
  assert.ok(
    Math.abs(before.foe - after.foe - war.d.start.ground * foeFrac) < 2,
    "rakip ordusu düştü",
  );
  assert.ok(after.rec && after.rec.until === json(sim, "state.day") + 365);
  assert.ok(after.report.armyLost.ground > 0, "rapor kaybı yazar");
  // Seferberlik yoksa yedek kayıptan etkilenmez (eskiden yarısı düşüyordu).
  assert.equal(after.reserve, before.reserve);
});

test("seferberlikle çağrılan yedek kayıp payı kadar eksik döner", () => {
  const sim = game({ countryId: "turkiye" });
  const reserve0 = json(sim, "state.military.reserve");
  json(
    sim,
    `${W}.declareWar(state, "almanya", () => 0.5, state.day, { approved: true }).ok`,
  );
  const mob = json(sim, `${W}.mobilize(state, state.wars[0].id)`);
  assert.equal(mob.ok, true);
  tickWar(sim, 20);
  const side = json(
    sim,
    "(() => { const w = state.wars[0]; return w.sides[w.attacker.iso]; })()",
  );
  json(sim, `${W}.makePeace(state, state.wars[0].id, {}, () => 0.5).ok`);
  const frac = side.casualties / (side.initial + mob.troops);
  const expect = reserve0 - mob.troops + Math.round(mob.troops * (1 - frac));
  assert.ok(Math.abs(json(sim, "state.military.reserve") - expect) <= 1);
});

test("eski kayıttaki süren savaş (start alanı yok) barışta bozulmaz", () => {
  const sim = game({ countryId: "turkiye" });
  json(
    sim,
    `${W}.declareWar(state, "almanya", () => 0.5, state.day, { approved: true }).ok`,
  );
  tickWar(sim, 20);
  sim.run(
    "for (const s of Object.values(state.wars[0].sides)) { delete s.start; delete s.lost; }",
  );
  const g = json(sim, "state.military.ground");
  const res = json(
    sim,
    `(() => { const r = ${W}.makePeace(state, state.wars[0].id, {}, () => 0.5); return { ok: r.ok }; })()`,
  );
  assert.equal(res.ok, true);
  const g2 = json(sim, "state.military.ground");
  assert.ok(g2 < g && g2 > g * 0.7, `${g} → ${g2}`);
  assert.ok(Number.isFinite(json(sim, "state.worldMil.countries.DEU.ground")));
});

test("rakip kartı ordu eğilimi: savaştan sonra rakip büyüyor görünür", () => {
  const sim = game({ countryId: "turkiye" });
  // Başta dünya orduları %115'e doğru büyür; dolunca sabit görünür.
  sim.run(
    `for (let i = 0; i < 400; i += 1) { state.day += 1; ${M}.tickWorld(state); }`,
  );
  assert.equal(json(sim, `${M}.trendOf(state, "DEU").dir`), "flat");
  sim.run(
    `${M}.applyWorldLosses(state, "DEU", { ground: state.worldMil.countries.DEU.ground * 0.3 }, state.day);`,
  );
  sim.run(
    `for (let i = 0; i < 61; i += 1) { state.day += 1; ${M}.tickWorld(state); }`,
  );
  assert.equal(json(sim, `${M}.trendOf(state, "DEU").dir`), "up");
});

test("eski kayıt: payı olmayan ordu %35 sayılır, ikmal açık başlar, kayıtta korunur", async () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 5 });
  sim.run(
    "delete state.military.baseShare; delete state.military.supply; state.military.ground = 68000;",
  );
  await sim.run(
    "(async () => { returnCheckDone = true; await writeSave(SINGLE_SLOT, buildSavePayload()); state = null; await loadGame(); })()",
  );
  const mil = json(
    sim,
    "({ share: state.military.baseShare, supply: state.military.supply, ground: state.military.ground })",
  );
  assert.equal(mil.share, 0.35);
  assert.equal(mil.supply, true);
  assert.equal(mil.ground, 68000, "eski ordu büyütülmedi");
  // Kapatılan ikmal kaydedilip açılınca kapalı kalır.
  sim.run(`${M}.setSupply(state, false);`);
  await sim.run(
    "(async () => { await writeSave(SINGLE_SLOT, buildSavePayload()); state = null; await loadGame(); })()",
  );
  assert.equal(json(sim, "state.military.supply"), false);
  assert.equal(json(sim, "state.military.baseShare"), 0.35);
});
