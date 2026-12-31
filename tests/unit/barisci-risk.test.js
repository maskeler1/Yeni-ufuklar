"use strict";

// 0.0.0-a16 — aşama 16: barışçı risk (madde 14, 16, 47, 53; Ö9, Ö10, Ö18;
// V1, V11). İttifakta güven sayacı, müttefik soğuması, arabuluculukta kabul
// şansı ve kırgınlık, iki müttefik savaşırken "Tarafsız kal", "Barış ve
// dostluk" hedefine emek koşulu, ittifak bloğu metni.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation, root } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const rel = (id) =>
  `state.diplomacy.find((d) => d.countryId === ${JSON.stringify(id)})`;

function game() {
  const { sim } = createSimulation({ countryId: "turkiye", days: 2 });
  sim.run("state.money = 1e9;");
  return sim;
}

function ally(sim, id, extra = "") {
  sim.run(
    `Object.assign(${rel(id)}, { alliance: true, pact: true, trade: true, relation: 75 ${extra} });`,
  );
}

function war(sim, a, b, front = 50, start = "state.day") {
  sim.run(
    `${D}.rivalWars.ensure(state).wars.push({ id: "rw-${a}-${b}", a: "${a}", b: "${b}", start: ${start}, front: ${front}, phase: "active", support: null });`,
  );
  return `rw-${a}-${b}`;
}

const ask = (sim) =>
  json(sim, `${D}.diplomacy.allyRequestTick(state, () => 0)`);
const trust = (sim, id) => Number(sim.read(`${rel(id)}.trust`));

test("güven: ret −25, cevapsızlık −15, yardım +15; yeni ülke 70'te başlar", () => {
  const sim = game();
  ally(sim, "almanya");
  assert.equal(json(sim, `${D}.diplomacy.trustOf(${rel("almanya")})`), 70);
  war(sim, "brezilya", "almanya");
  assert.equal(ask(sim).kind, "asked");
  sim.call("answerAllyRequest", false);
  assert.equal(trust(sim, "almanya"), 45);
  // Aynı savaşta 30 gün sonra yeniden ister; cevapsızlık −15.
  sim.run("state.day += 29;");
  assert.equal(ask(sim), null);
  sim.run("state.day += 1;");
  assert.equal(ask(sim).kind, "asked");
  sim.run(`state.day += ${15};`);
  assert.equal(ask(sim).kind, "ignored");
  assert.equal(trust(sim, "almanya"), 30);
  // Yardım +15 ve kırgınlığı siler.
  sim.run("state.day += 30;");
  assert.equal(ask(sim).kind, "asked");
  sim.call("answerAllyRequest", true);
  assert.equal(trust(sim, "almanya"), 45);
  assert.equal(sim.read(`${rel("almanya")}.grudgeUntil ?? null`), null);
});

test("güven 70'in altındaysa kırgınlık geçince ayda +2 dolar, 70'te durur", () => {
  const sim = game();
  ally(sim, "almanya", ", trust: 40");
  sim.run(`${D}.diplomacy.hurtTrust(state, "almanya", 0);`);
  for (let i = 0; i < 179; i += 1)
    sim.run(`state.day += 1; ${D}.diplomacy.allianceTick(state);`);
  assert.ok(Math.abs(trust(sim, "almanya") - 40) < 1e-9, "kırgınlıkta dolmaz");
  for (let i = 0; i < 30; i += 1)
    sim.run(`state.day += 1; ${D}.diplomacy.allianceTick(state);`);
  assert.ok(Math.abs(trust(sim, "almanya") - 42) < 1e-6);
  sim.run(`${rel("almanya")}.trust = 69.99;`);
  for (let i = 0; i < 30; i += 1)
    sim.run(`state.day += 1; ${D}.diplomacy.allianceTick(state);`);
  assert.equal(trust(sim, "almanya"), 70);
  sim.run(`${rel("almanya")}.trust = 90;`);
  sim.run(`state.day += 1; ${D}.diplomacy.allianceTick(state);`);
  assert.equal(trust(sim, "almanya"), 90, "yardımla kazanılan güven sönmez");
});

test("güven 90 gün 30'un altında kalırsa ilişki yüksekken de ittifak çözülür", () => {
  const sim = game();
  ally(sim, "almanya", ", relation: 95, trust: 20");
  const tick = () => json(sim, `${D}.diplomacy.allianceTick(state)`);
  assert.deepEqual(tick(), [
    { kind: "trust-low", countryId: "almanya", days: 90 },
  ]);
  sim.run("state.day += 89;");
  assert.deepEqual(tick(), []);
  sim.run("state.day += 1;");
  assert.deepEqual(tick(), [
    { kind: "broken", countryId: "almanya", cause: "trust" },
  ]);
  assert.equal(sim.read(`${rel("almanya")}.alliance`), false);
  assert.equal(sim.read(`${rel("almanya")}.pact`), true);
  // Güven 50'ye dolmadan yeniden ittifak kurulmaz.
  assert.equal(
    json(sim, `${D}.diplomacy.canOperate(state, "almanya", "alliance")`).error,
    "low-trust",
  );
  sim.run(`${rel("almanya")}.trust = 50;`);
  assert.notEqual(
    json(sim, `${D}.diplomacy.canOperate(state, "almanya", "alliance")`).error,
    "low-trust",
  );
});

test("müttefikle ilişki 70'in üstünde ayda −1 sürüklenir", () => {
  const sim = game();
  sim.run(
    `for (const d of state.diplomacy) { d.alliance = false; d.relation = 72; d.embassy = false; delete d.recoverTo; } Object.assign(${rel("almanya")}, { alliance: true, relation: 75 }); state.rivals.forEach((r) => { r.personality = "balanced"; });`,
  );
  for (let i = 0; i < 30; i += 1)
    sim.run(`${D}.diplomacy.driftDaily(state, () => 0.5);`);
  assert.ok(
    Math.abs(Number(sim.read(`${rel("almanya")}.relation`)) - 74) < 1e-6,
  );
  assert.ok(
    Math.abs(Number(sim.read(`${rel("japonya")}.relation`)) - 72) < 1e-6,
  );
});

test("yüksek gümrük ayda −2 ilişki, müttefikte −3 güven", () => {
  const sim = game();
  ally(sim, "almanya", ", relation: 60");
  sim.run(`${D}.tradeDeals.sync(state);`);
  assert.equal(
    json(sim, `${D}.tradeDeals.setTariff(state, "almanya", "yuksek")`).ok,
    true,
  );
  sim.run(`${D}.tradeDeals.dealOf(state, "almanya").since = state.day - 29;`);
  sim.run(`${D}.tradeDeals.tickDaily(state);`);
  assert.equal(Number(sim.read(`${rel("almanya")}.relation`)), 58);
  assert.equal(trust(sim, "almanya"), 67);
});

test("V11: arabuluculuk kabul şansı cepheye ve süreye bağlı, en az %20", () => {
  const sim = game();
  const chance = (front, age) => {
    sim.run(
      `state.rivalWars = { wars: [{ id: "w", a: "almanya", b: "japonya", start: state.day - ${age}, front: ${front}, phase: "active" }], lastEnd: -9999 };`,
    );
    return Number(
      sim.read(`${D}.rivalWars.mediateChance(state, state.rivalWars.wars[0])`),
    );
  };
  assert.ok(Math.abs(chance(50, 40) - 0.9) < 1e-9);
  assert.ok(Math.abs(chance(70, 40) - 0.66) < 1e-9);
  assert.ok(
    Math.abs(chance(70, 10) - 0.33) < 1e-9,
    "önde olan ilk 30 gün yarı",
  );
  assert.ok(Math.abs(chance(52, 10) - 0.876) < 1e-9, "fark 5'ten azsa tam");
  assert.ok(Math.abs(chance(100, 40) - 0.3) < 1e-9);
  assert.equal(chance(100, 10), 0.2, "en az %20");
});

test("reddedilen arabuluculuk bedel almaz, itibar vermez, 30 gün bekler", () => {
  const sim = game();
  war(sim, "almanya", "japonya");
  const money = Number(sim.read("state.money"));
  const res = json(
    sim,
    `${D}.rivalWars.mediate(state, "rw-almanya-japonya", () => 0.99)`,
  );
  assert.equal(res.ok, true);
  assert.equal(res.accepted, false);
  assert.equal(Number(sim.read("state.money")), money);
  assert.equal(sim.read(`${D}.rivalWars.reputation(state).votes`), 0);
  assert.equal(json(sim, `${D}.rivalWars.active(state)`).length, 1);
  const again = json(
    sim,
    `${D}.rivalWars.mediate(state, "rw-almanya-japonya", () => 0)`,
  );
  assert.equal(again.error, "wait");
  assert.equal(again.days, 30);
  sim.run("state.day += 30;");
  assert.equal(
    json(sim, `${D}.rivalWars.mediate(state, "rw-almanya-japonya", () => 0)`)
      .accepted,
    true,
  );
});

test("isteğe karşı arabuluculuk müttefikte −4 ilişki, −10 güven bırakır", () => {
  const sim = game();
  ally(sim, "almanya");
  war(sim, "brezilya", "almanya");
  assert.equal(ask(sim).kind, "asked");
  const res = json(
    sim,
    `${D}.rivalWars.mediate(state, "rw-brezilya-almanya", () => 0)`,
  );
  assert.equal(res.accepted, true);
  assert.equal(res.resented, "almanya");
  assert.equal(sim.read("state.allyRequest"), null);
  // +6 arabuluculuk, −4 kırgınlık.
  assert.equal(Number(sim.read(`${rel("almanya")}.relation`)), 77);
  assert.equal(trust(sim, "almanya"), 60);
});

test("iki müttefik savaşırken tarafsız kalmak ikisiyle −4, istek biter", () => {
  const sim = game();
  ally(sim, "almanya");
  ally(sim, "japonya");
  war(sim, "japonya", "almanya", 60);
  const ev = ask(sim);
  assert.equal(ev.countryId, "almanya", "geride kalan önce ister");
  assert.equal(json(sim, `${D}.diplomacy.requestBothAllies(state)`), true);
  sim.call("answerAllyRequest", "neutral");
  assert.equal(sim.read("state.allyRequest"), null);
  assert.equal(Number(sim.read(`${rel("almanya")}.relation`)), 71);
  assert.equal(Number(sim.read(`${rel("japonya")}.relation`)), 71);
  assert.equal(trust(sim, "almanya"), 70);
  sim.run("state.day += 60;");
  assert.equal(ask(sim), null, "tarafsız kalınan savaşta yeni istek yok");
  // Tek müttefikte tarafsızlık yok.
  const sim2 = game();
  ally(sim2, "almanya");
  war(sim2, "brezilya", "almanya");
  ask(sim2);
  assert.equal(
    json(sim2, `${D}.diplomacy.answerAlly(state, "neutral")`).error,
    "not-both",
  );
});

test("destek düğmesi bekleyen isteği kapatır; rakibi desteklemek güveni −25 düşürür", () => {
  const sim = game();
  ally(sim, "almanya");
  war(sim, "brezilya", "almanya");
  ask(sim);
  const res = json(
    sim,
    `${D}.rivalWars.support(state, "rw-brezilya-almanya", "brezilya")`,
  );
  assert.equal(res.ok, true);
  assert.equal(res.settled, "betrayed");
  assert.equal(sim.read("state.allyRequest"), null);
  assert.equal(trust(sim, "almanya"), 45);
  const sim2 = game();
  ally(sim2, "almanya");
  war(sim2, "brezilya", "almanya");
  ask(sim2);
  assert.equal(
    json(
      sim2,
      `${D}.rivalWars.support(state, "rw-brezilya-almanya", "almanya")`,
    ).settled,
    "helped",
  );
  assert.equal(trust(sim2, "almanya"), 85);
});

test("Ö18: Barış ve dostluk bir yardım ya da arabuluculuk ister", () => {
  const sim = game();
  sim.run(
    `${D}.goals.choose(state, "baris"); state.diplomacy.slice(0, 4).forEach((d) => { d.alliance = true; }); state.goal.streak = 1094;`,
  );
  sim.run(`${D}.goals.tickDaily(state);`);
  assert.equal(sim.read("state.goal.done"), false);
  assert.equal(json(sim, `${D}.goals.view(state)`).deedsOf, 1);
  war(sim, "almanya", "japonya");
  sim.run(`${D}.rivalWars.mediate(state, "rw-almanya-japonya", () => 0);`);
  assert.equal(sim.read("state.goal.deeds"), 1);
  sim.run(`${D}.goals.tickDaily(state);`);
  assert.equal(sim.read("state.goal.done"), true);
  // Müttefik olmayanı desteklemek emek sayılmaz.
  const sim2 = game();
  sim2.run(`${D}.goals.choose(state, "baris");`);
  sim2.run(`for (const d of state.diplomacy) d.alliance = false;`);
  war(sim2, "almanya", "japonya");
  sim2.run(`${D}.rivalWars.support(state, "rw-almanya-japonya", "almanya");`);
  assert.equal(sim2.read("state.goal.deeds"), 0);
});

test("madde 53: ittifak bloğu satırı gerçeği söyler (TR/EN)", () => {
  const sim = game();
  assert.match(
    sim.read(`${D}.i18n.t("sum.blocLine")`),
    /müttefiklerden ültimatom gelmez/,
  );
  sim.run(`${D}.i18n.setLang("en");`);
  assert.match(
    sim.read(`${D}.i18n.t("sum.blocLine")`),
    /allies send no ultimatums/,
  );
});

test("kayıt: eski kayıtta güven 70, bozuk değer düşer, aralık dışı kırpılır", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 20 });
  const saved = JSON.parse(sim.read("buildSavePayload()"));
  for (const d of saved.state.diplomacy) {
    delete d.trust;
    delete d.grudgeUntil;
  }
  for (const w of saved.state.rivalWars?.wars ?? []) delete w.asks;
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.deepEqual(
    json(sim, "state.diplomacy.map((d) => d.trust)"),
    saved.state.diplomacy.map(() => 70),
  );
  saved.state.diplomacy[0].trust = "x";
  saved.state.diplomacy[1].trust = 250;
  saved.state.diplomacy[2].grudgeUntil = 1.5;
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.equal(json(sim, "state.diplomacy[0].trust"), 70);
  assert.equal(json(sim, "state.diplomacy[1].trust"), 100);
  assert.equal(json(sim, "state.diplomacy[2].grudgeUntil ?? null"), null);
  // Yeni alanlar kayıtta kalır.
  sim.run(
    `state.diplomacy[0].trust = 33; state.diplomacy[0].grudgeUntil = 99;`,
  );
  const again = JSON.parse(sim.read("buildSavePayload()"));
  assert.equal(again.state.diplomacy[0].trust, 33);
  assert.equal(again.state.diplomacy[0].grudgeUntil, 99);
  // v1 kaydı açılır, ilişkiler güven 70 alır.
  const fixture = fs.readFileSync(
    path.join(root, "tests/fixtures/save-legacy-v1.json"),
    "utf8",
  );
  const parsed = json(sim, `parseSave(${JSON.stringify(fixture)})`);
  assert.ok(parsed.saved);
  sim.run(`applyLoadedGame(parseSave(${JSON.stringify(fixture)}).saved);`);
  assert.ok(
    json(sim, "state.diplomacy.every((d) => d.trust === 70)"),
    "eski kayıtta güven 70",
  );
});

test("eski kayıt: askedPlayer tutan savaşta istek 30 gün sonra yeniden gelir", () => {
  const sim = game();
  ally(sim, "almanya");
  sim.run(
    `${D}.rivalWars.ensure(state).wars.push({ id: "rw-o", a: "brezilya", b: "almanya", start: state.day - 10, front: 50, phase: "active", support: null, askedPlayer: true });`,
  );
  assert.equal(ask(sim), null);
  sim.run("state.day += 20;");
  assert.equal(ask(sim).kind, "asked");
});
