"use strict";

// 0.24.0 — oyuncu gözü (0.22.0) düzeltmeleri: din görevlisi adları, teşvik
// sırası, sürekli araştırma, diplomatik olaylar, para metni, yabancı afet.

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadGame } = require("../helpers/simulate.js");

function started(country = "turkiye", seed = 24) {
  const sim = loadGame({ seed });
  sim.run(
    `selectedCountryId = "${country}"; elements.difficulty.value = "normal"; startGame();`,
  );
  return sim;
}

test("din görevlisinin adı dinine uyar", () => {
  const sim = started("abd");
  const pool = sim.read(
    "JSON.parse(JSON.stringify(globalThis.YeniUfuklarData.faith.ensure(state).pool))",
  );
  const byReligion = sim.read(
    "JSON.parse(JSON.stringify(globalThis.YeniUfuklarData.faith.CLERICS_BY_RELIGION))",
  );
  assert.ok(pool.length >= 3);
  for (const envoy of pool) {
    const names = byReligion[envoy.religion] ?? byReligion["Diğer"];
    assert.ok(names.includes(envoy.name), `${envoy.name} / ${envoy.religion}`);
  }
});

test("eski kayıttaki uyumsuz görevli adı yüklemede düzelir", () => {
  const sim = started();
  sim.run(`
    const f = globalThis.YeniUfuklarData.faith.ensure(state);
    f.pool[0].name = "Rabbi Eliyahu";
    f.pool[0].religion = "Hristiyan";
    globalThis.YeniUfuklarData.faith.normalizeState(state);
  `);
  const first = sim.read("state.faith.pool[0].name");
  assert.notEqual(first, "Rabbi Eliyahu");
});

test("teşvik önerileri hepsi reddedilince sırayla döner", () => {
  const sim = started();
  const S = "globalThis.YeniUfuklarData.society";
  const seen = [];
  sim.run(`state.society = ${S}.ensure(state) && state.society;`);
  for (let i = 0; i < 6; i += 1) {
    sim.run(
      `{ const s = ${S}.ensure(state); s.fertility = 1.2; s.proposal = null; s.lastProposalDay = -999; state.day = 400 + ${i} * 40; ${S}.tickDaily(state); }`,
    );
    const id = sim.read("state.society.proposal && state.society.proposal.id");
    seen.push(id);
    sim.run(`${S}.rejectIncentive(state);`);
  }
  assert.ok(new Set(seen.slice(3)).size === 3, seen.join(","));
});

test("sürekli araştırma ağaç bitince açılır ve çarpanı artırır", () => {
  const sim = started();
  sim.run(
    'state.researched = ["smart-grid","precision-farming","logistics","automation","greenhouse","robotics","quantum"]; state.science = 500; state.money = 99999;',
  );
  assert.equal(sim.read("researchTreeDone()"), true);
  const before = sim.read("state.multipliers.money");
  sim.run('researchRepeat("verimlilik");');
  assert.equal(sim.read("state.researchLevels.verimlilik"), 1);
  assert.ok(
    Math.abs(sim.read("state.multipliers.money") - before * 1.03) < 1e-9,
  );
  const cost = sim.read(
    "JSON.parse(JSON.stringify(globalThis.YeniUfuklarData.research.repeatCost(globalThis.YeniUfuklarData.researchRepeatables[0], 40)))",
  );
  assert.ok(cost.science <= 190, "bilim bedeli yedek stokla alınabilir");
});

test("diplomatik olay iyi ilişkiyi düşürür ve arayı açar", () => {
  const sim = started();
  sim.run(
    "state.day = 400; for (const r of state.diplomacy) r.relation = 80; state.dipIncidents = { nextDay: 400 };",
  );
  const inc = sim.read(
    "JSON.parse(JSON.stringify(globalThis.YeniUfuklarData.diplomacy.incidentTick(state, () => 0.1)))",
  );
  assert.ok(inc && inc.drop >= 8, JSON.stringify(inc));
  assert.ok(sim.read("state.dipIncidents.nextDay") >= 470);
  assert.equal(
    sim.read(
      "globalThis.YeniUfuklarData.diplomacy.incidentTick(state, () => 0.1)",
    ),
    null,
  );
});

test("olay seçeneği para tutarını ülkenin parasıyla yazar", () => {
  const sim = started();
  const text = sim.read("describeEffect({ money: -100, stability: -4 })");
  assert.match(text, /^₺.+ harca, 4 istikrar kaybet\.$/);
  assert.doesNotMatch(text, /hazine/);
});
