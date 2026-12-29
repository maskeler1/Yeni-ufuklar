"use strict";

// 0.52.0 — barış istismarı: savaş ilan edip aynı gün 5.000'lik tazminatla
// barış imzalamak bedava para basıyordu. Tazminat azamiyle sınırlı, erken
// barış yok, cephe 50'deyken beyaz barış, barıştan sonra ateşkes var.

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const ctx = { console, Math, Date, JSON, globalThis: null };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const file of [
  "src/data/world.js",
  "src/core/game-config.js",
  "src/core/world-military.js",
  "src/core/war.js",
]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), ctx, {
    filename: file,
  });
}
const data = ctx.YeniUfuklarData;
const W = data.war;
const M = data.worldMil;

function state() {
  const st = {
    day: 10,
    countryId: "turkiye",
    money: 5000,
    stability: 80,
    industry: 20,
    power: 10,
    farms: 10,
    labs: 5,
    tech: 10,
    rivals: [{ id: "almanya", name: "Almanya", stability: 70 }],
    diplomacy: [
      { countryId: "almanya", relation: 50, trade: false, pact: false },
    ],
    wars: [],
    warRecovery: {},
  };
  M.ensure(st);
  M.ensureWorld(st);
  return st;
}

function declare(st) {
  const res = W.declareWar(st, "almanya", () => 0.5, st.day, {
    approved: true,
  });
  assert.equal(res.ok, true, JSON.stringify(res));
  return st.wars.at(-1);
}

test("rakip ilk 14 gün barış masasına oturmaz", () => {
  const st = state();
  const war = declare(st);
  war.front = 80;
  const opts = W.peaceOptions(st, war.id);
  assert.equal(opts.earlyDays, W.WAR_CFG.PEACE_MIN_DAYS);
  const res = W.makePeace(st, war.id, { reparations: 100 });
  assert.equal(res.ok, false);
  assert.equal(res.error, "too-early");
  assert.equal(war.phase, "active");
});

test("tazminat pencerede gösterilen azamiyi geçemez", () => {
  const st = state();
  const war = declare(st);
  war.front = 80;
  st.day += W.WAR_CFG.PEACE_MIN_DAYS;
  const max = W.peaceOptions(st, war.id).maxReparations;
  assert.ok(max > 0 && max < 5000, `azami ${max}`);
  const before = st.money;
  const res = W.makePeace(st, war.id, { reparations: 5000 });
  assert.equal(res.ok, true);
  assert.equal(res.reparations, max);
  assert.equal(st.money, before + max);
});

test("cephe tam 50'deyken kimse kazanmaz: beyaz barış", () => {
  const st = state();
  const war = declare(st);
  war.front = 50;
  st.day += W.WAR_CFG.PEACE_MIN_DAYS;
  const opts = W.peaceOptions(st, war.id);
  assert.equal(opts.tie, true);
  assert.equal(opts.playerWinning, false);
  assert.equal(opts.reparationsDue, 0);
  assert.equal(opts.maxReparations, 0);
  const before = st.money;
  const res = W.makePeace(st, war.id, { reparations: 5000 });
  assert.equal(res.ok, true);
  assert.equal(res.terms.white, true);
  assert.equal(res.reparations, 0);
  assert.equal(st.money, before);
});

test("barıştan ya da teslimiyetten sonra 180 gün ateşkes", () => {
  const st = state();
  const war = declare(st);
  W.surrender(st, war.id, st.countryId);
  st.day += 1;
  const again = W.declareWar(st, "almanya", () => 0.5, st.day, {
    approved: true,
  });
  assert.equal(again.ok, false);
  assert.equal(again.error, "ceasefire");
  assert.ok(again.days > 170);
  // Rakip de ateşkeste savaş açamaz.
  assert.equal(W.rivalDeclaresWar(st, "almanya", () => 0.5).error, "ceasefire");
  st.day += W.WAR_CFG.CEASEFIRE_DAYS;
  assert.equal(W.ceasefireRemaining(st, "almanya"), 0);
});

test("ilan–barış döngüsü artık para basmıyor", () => {
  const st = state();
  st.money = 1000;
  let rounds = 0;
  for (let i = 0; i < 10; i += 1) {
    const res = W.declareWar(st, "almanya", () => 0.5, st.day, {
      approved: true,
    });
    if (!res.ok) break;
    rounds += 1;
    const war = st.wars.at(-1);
    war.front = 80;
    W.makePeace(st, war.id, { reparations: 5000 });
    if (war.phase === "active") W.surrender(st, war.id, st.countryId);
  }
  assert.equal(rounds, 1, "ateşkes ikinci ilanı durdurur");
  assert.ok(st.money < 1000, `hazine ${st.money}`);
});

test("barış rakiple ilişkiyi düzeltir (oyuncu saldırıp kaybetse de)", () => {
  const st = state();
  const war = declare(st);
  const rel = st.diplomacy[0];
  const before = rel.relation;
  war.front = 20;
  st.day += W.WAR_CFG.PEACE_MIN_DAYS;
  W.makePeace(st, war.id, {});
  assert.ok(rel.relation > before, `${before} → ${rel.relation}`);
});
