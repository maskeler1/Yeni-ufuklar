"use strict";

// 0.25.0 — oyuncu gözü (0.24.0) düzeltmeleri: ülkeye göre bakan adları,
// Bilgelik başarımı, geç oyun başarımları, diplomatik gerginlik ve sınır
// çatışması, hazine defteri kalemleri, ülke parasıyla dolar tutarları.

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadGame } = require("../helpers/simulate.js");

function started(country = "turkiye", seed = 25) {
  const sim = loadGame({ seed });
  sim.run(
    `selectedCountryId = "${country}"; elements.difficulty.value = "normal"; startGame();`,
  );
  return sim;
}

test("bakan adayları ülkenin ad havuzundan gelir", () => {
  for (const country of [
    "abd",
    "brezilya",
    "almanya",
    "hindistan",
    "japonya",
  ]) {
    const sim = started(country);
    sim.run("globalThis.YeniUfuklarData.ministers.ensurePool(state);");
    const pool = sim.read(
      "JSON.parse(JSON.stringify(state.cabinet.pool.map((c) => [c.firstName, c.lastName, c.gender])))",
    );
    const names = sim.read(
      `JSON.parse(JSON.stringify(globalThis.YeniUfuklarData.ministers.namesFor("${country}")))`,
    );
    assert.ok(pool.length > 0);
    for (const [first, last, gender] of pool) {
      assert.ok(names.last.includes(last), `${country}: ${first} ${last}`);
      assert.ok(
        (gender === "f" ? names.f : names.m).includes(first),
        `${country}: ${first} ${last}`,
      );
    }
  }
});

test("Türkiye Türkçe adları korur, eski kayıt bir kez yeniden adlandırılır", () => {
  const tr = started("turkiye");
  tr.run("globalThis.YeniUfuklarData.ministers.ensurePool(state);");
  const trLast = tr.read(
    "JSON.parse(JSON.stringify(globalThis.YeniUfuklarData.ministers.namesFor('turkiye').last))",
  );
  assert.ok(trLast.includes(tr.read("state.cabinet.pool[0].lastName")));

  const br = started("brezilya");
  br.run(`
    globalThis.YeniUfuklarData.ministers.ensurePool(state);
    state.cabinet.pool[0].firstName = "Gökhan";
    state.cabinet.pool[0].lastName = "Kaplan";
    delete state.cabinet.namesCountry;
    globalThis.YeniUfuklarData.ministers.ensurePool(state);
  `);
  assert.notEqual(br.read("state.cabinet.pool[0].lastName"), "Kaplan");
});

test("Bilgelik seçilen dallardaki bütün konularla açılır", () => {
  const sim = started();
  const check = `globalThis.YeniUfuklarData.achievements.find((a) => a.id === "bilgelik").check(state)`;
  sim.run(
    'state.researched = ["smart-grid","precision-farming","logistics","automation","greenhouse","robotics"];',
  );
  assert.equal(sim.read(check), false);
  sim.run('state.researched.push("quantum");');
  assert.equal(sim.read(check), true);
});

test("geç oyun başarımları var ve koşulları çalışır", () => {
  const sim = started();
  const ids = sim.read(
    "globalThis.YeniUfuklarData.achievements.map((a) => a.id)",
  );
  for (const id of ["cinar", "mega-mimar", "hedef-avcisi", "surekli-ilerleme"])
    assert.ok(ids.includes(id), id);
  const check = (id) =>
    sim.read(
      `globalThis.YeniUfuklarData.achievements.find((a) => a.id === "${id}").check(state)`,
    );
  assert.equal(check("cinar"), false);
  sim.run(
    "state.day = 730; state.researchLevels = { verimlilik: 8, 'tarim-verimi': 7 };",
  );
  assert.equal(check("cinar"), true);
  assert.equal(check("surekli-ilerleme"), true);
});

test("diplomatik olay ilişkiyi gerer, ikinci olay sınır çatışması olur", () => {
  const sim = started();
  sim.run(
    "state.day = 400; for (const r of state.diplomacy) r.relation = 80; state.dipIncidents = { nextDay: 400 };",
  );
  const D = "globalThis.YeniUfuklarData.diplomacy";
  const first = sim.read(
    `JSON.parse(JSON.stringify(${D}.incidentTick(state, () => 0.1)))`,
  );
  assert.equal(first.escalated, false);
  const rel = `state.diplomacy.find((d) => d.countryId === "${first.countryId}")`;
  assert.equal(sim.read(`${D}.isTense(${rel}, state.day + 10)`), true);
  // Gergin dönemde büyükelçi yarı etkili.
  sim.run(
    `state.money = 99999; ${rel}.relation = 50; state.day = 410; state.lastActionDay = {};`,
  );
  const amb = sim.read(
    `JSON.parse(JSON.stringify(${D}.ambassador(state, "${first.countryId}")))`,
  );
  if (amb.ok) assert.ok(amb.gain <= 6, JSON.stringify(amb));
  // Aynı ülkeyle 150 gün içinde ikinci olay → çatışma ve düşmanlık.
  sim.run(
    `state.day = 460; for (const r of state.diplomacy) r.relation = r.countryId === "${first.countryId}" ? 80 : 40; state.dipIncidents.nextDay = 460;`,
  );
  const second = sim.read(
    `JSON.parse(JSON.stringify(${D}.incidentTick(state, () => 0.1)))`,
  );
  assert.equal(second.countryId, first.countryId);
  assert.equal(second.escalated, true);
  assert.equal(second.kind, "clash");
  assert.equal(sim.read(`${D}.isHostile(${rel}, 470)`), true);
});

test("defterde bakan önerisi, mega taksit ve hedef ödülü ayrı kalem", () => {
  const sim = started();
  const bank = sim.read(
    "JSON.parse(JSON.stringify({ i: globalThis.YeniUfuklarData.centralBank.INCOME, e: globalThis.YeniUfuklarData.centralBank.EXPENSE }))",
  );
  for (const key of ["mega", "oneri", "kabine"])
    assert.ok(bank.e.includes(key));
  assert.ok(bank.i.includes("hedef"));
});

test("dolar tutarı oyuncunun parasıyla ve virgülle yazılır", () => {
  const sim = started();
  const text = sim.read(
    "globalThis.YeniUfuklarData.currency.formatUsd(state, 1.6e12)",
  );
  assert.match(text, /^₺\d+(,\d)? (trilyon|milyar)$/);
  const council = sim.read(
    'globalThis.YeniUfuklarData.i18n.t("council.issue.butceDetail")',
  );
  assert.doesNotMatch(council, /birim/);
});
