"use strict";

// 0.26.0 — tam inceleme (0.25.0) düzeltmeleri, 1. paket: haritada ülkeye
// göre devlet başkanı adı, savaş ekranında gerçek ülke adları ve kaybedenin
// ödediği tazminat, kalıcı kilitli araştırma etiketi, yüzde biçimi, rakipler
// arası haberler.

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadGame } = require("../helpers/simulate.js");
const { readGameBundle } = require("../helpers/source.js");

function started(country = "turkiye", seed = 26) {
  const sim = loadGame({ seed });
  sim.run(
    `selectedCountryId = "${country}"; elements.difficulty.value = "normal"; startGame();`,
  );
  return sim;
}

test("haritadaki devlet başkanı ülkesinin dilinde bir ad taşır", () => {
  const sim = started();
  const names = sim.read(`JSON.parse(JSON.stringify(
    ["BRA","JPN","USA","DEU","IND","CHN","RUS","EGY","FRA"].map((id) => {
      const c = globalThis.YeniUfuklarData.world.COUNTRIES.find((x) => x.id === id);
      return [id, globalThis.YeniUfuklarData.leaderNames.leaderFor(c)];
    })))`);
  const pools = sim.read(
    "JSON.parse(JSON.stringify(globalThis.YeniUfuklarData.leaderNames.POOLS))",
  );
  const expect = {
    BRA: "pt",
    JPN: "japanese",
    USA: "en",
    DEU: "de",
    IND: "indic",
    CHN: "chinese",
    RUS: "ru",
    EGY: "arabic",
    FRA: "fr",
  };
  for (const [id, name] of names) {
    const pool = pools[expect[id]];
    const [first] = name.split(" ");
    assert.ok(pool.first.includes(first), `${id}: ${name}`);
  }
  // Her oyunda aynı ad.
  const again = sim.read(
    `globalThis.YeniUfuklarData.leaderNames.leaderFor(globalThis.YeniUfuklarData.world.COUNTRIES.find((x) => x.id === "BRA"))`,
  );
  assert.equal(again, names[0][1]);
});

test("savaşta taraflar oyunun ülke adıyla yazılır, kaybeden tazminatı öder", () => {
  const sim = started("brezilya");
  sim.run(`
    state.money = 99999;
    const r = globalThis.YeniUfuklarData.war.declareWar(state, "abd", () => 0.5, state.day, { approved: true });
    globalThis.__war = r;
  `);
  const war = sim.read("JSON.parse(JSON.stringify(state.wars[0]))");
  assert.equal(war.attacker.name, "Brezilya");
  assert.equal(war.defender.name, "ABD");
  sim.run(
    "state.day += 14; state.wars[0].front = 20; state.wars[0].sides[state.wars[0].defender.iso].spent = 500;",
  );
  const opts = sim.read(
    "JSON.parse(JSON.stringify(globalThis.YeniUfuklarData.war.peaceOptions(state, state.wars[0].id)))",
  );
  assert.equal(opts.playerWinning, false);
  assert.ok(opts.reparationsDue > 0);
  const before = sim.read("state.money");
  sim.run(
    "globalThis.__peace = globalThis.YeniUfuklarData.war.makePeace(state, state.wars[0].id, { reparations: 0 });",
  );
  const after = sim.read("state.money");
  assert.equal(Math.round(before - after), opts.reparationsDue);
});

test("kaynak: kayıt açılışta yüklenir, telefon menüsü ekrana sığdırılır", () => {
  const src = readGameBundle();
  assert.match(src, /function resumeSavedGameOnStart\(\)/);
  assert.match(src, /function keepToolsPanelOnScreen\(\)/);
  assert.match(src, /sci\.prereqLocked/);
  assert.match(src, /function formatPercent\(value\)/);
});
