"use strict";

// 0.0.0-a19 — aşama 19: zorluk eğrisi (madde 29; Ö7, Ö13, Ö31; V2, V5).
// Normal'de istikrar kaybı yumuşar ve danışman acil gıda ithalatı önerir;
// Zor'un kendi baskısı (toparlanma 18 günde bir, kayıp ×1,2: tabloda);
// diplomasi ve
// savaşta zorluk tablosu (ret bedeli, sefer kuvveti, ültimatom ve olay
// sıklığı).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const sims = {};
function simFor(difficulty, countryId = "turkiye") {
  const key = `${difficulty}/${countryId}`;
  if (!sims[key])
    sims[key] = createSimulation({ countryId, difficulty, days: 1 }).sim;
  return sims[key];
}

test("zorluk tablosu V5 değerlerini taşır; bilinmeyen zorluk Normal sayılır", () => {
  const sim = simFor("normal");
  const table = JSON.parse(
    sim.read(
      `JSON.stringify(Object.fromEntries(["easy", "normal", "hard"].map((k) => { const s = ${D}.config.difficultySettings[k]; return [k, [s.refusalCost, s.expedition, s.ultimatumRate, s.incidentRate, s.stabilityLoss ?? 1, s.recoveryEvery ?? 12]]; })))`,
    ),
  );
  assert.deepEqual(table, {
    easy: [0.7, 1.2, 0.5, 1, 0.35, 6],
    normal: [1, 1.4, 1, 1, 0.55, 12],
    hard: [1.3, 1.6, 1.3, 1.3, 1.2, 18],
  });
  assert.equal(
    sim.read(`${D}.config.difficultyOf({ difficulty: "yok" }).label`),
    "Normal",
  );
  // Kongre oy olasılığı tavanı da zorlukla iner (aşama 17).
  assert.deepEqual(
    JSON.parse(sim.read(`JSON.stringify(${D}.congress.VOTE_CAP)`)),
    { easy: 0.9, normal: 0.85, hard: 0.75 },
  );
});

test("müttefik isteğini reddetmenin ve cevapsız bırakmanın bedeli zorlukla değişir", () => {
  // Güven bedeli de aynı çarpanla (aşama 16: ret −25, cevapsızlık −15).
  for (const [difficulty, refuse, ignore, trustRefuse, trustIgnore] of [
    ["easy", 8, 6, 18, 11],
    ["normal", 12, 8, 25, 15],
    ["hard", 16, 10, 33, 20],
  ]) {
    const sim = simFor(difficulty);
    assert.equal(
      sim.read(
        `[${D}.diplomacy.refuseCost(state, ${D}.diplomacy.ALLY.REFUSE_COST), ${D}.diplomacy.refuseCost(state, ${D}.diplomacy.ALLY.IGNORE_COST)].join()`,
      ),
      `${refuse},${ignore}`,
      difficulty,
    );
    // Gerçek ret: ilişki tablodaki kadar düşer.
    const drop = sim.read(`(() => {
      const rel = state.diplomacy[0];
      rel.relation = 60;
      rel.trust = 70;
      state.allyRequest = { warId: "w", countryId: rel.countryId, enemy: "x", day: state.day, until: state.day + 14 };
      ${D}.diplomacy.answerAlly(state, false);
      return [60 - rel.relation, 70 - rel.trust].join();
    })()`);
    assert.equal(drop, `${refuse},${trustRefuse}`, difficulty);
    assert.equal(
      sim.read(`${D}.diplomacy.refuseCost(state, ${D}.diplomacy.TRUST.IGNORE)`),
      trustIgnore,
      difficulty,
    );
  }
});

test("oyuncuya saldıran rakibin sefer kuvveti tavanı Kolay 1,2, Normal 1,4, Zor 1,6", () => {
  for (const [difficulty, cap] of [
    ["easy", 1.2],
    ["normal", 1.4],
    ["hard", 1.6],
  ]) {
    const { sim } = createSimulation({
      countryId: "turkiye",
      difficulty,
      days: 1,
    });
    // Tavan savunanın bonussuz gücüne göre (0.84.0, aşama 14).
    const ratio = sim.read(`(() => {
      const W = ${D}.war;
      const res = W.rivalDeclaresWar(state, "abd", () => 0.5, state.day);
      if (!res || !res.ok) return null;
      const war = state.wars[state.wars.length - 1];
      return W.sidePower(war.sides[war.attacker.iso]) / W.sidePower({ ...war.sides[war.defender.iso], bonus: 1 });
    })()`);
    assert.ok(Math.abs(ratio - cap) < 0.01, `${difficulty}: ${ratio}`);
  }
});

test("diplomatik olay aralığı Zor'da ×1,3 sık; Kolay ve Normal 70–130 gün", () => {
  for (const [difficulty, min, max] of [
    ["easy", 70, 130],
    ["normal", 70, 130],
    ["hard", 54, 100],
  ]) {
    const sim = simFor(difficulty, "almanya");
    for (const r of [0, 0.999]) {
      const gap = sim.read(`(() => {
        state.day = 400;
        for (const d of state.diplomacy) { d.relation = 80; delete d.lastIncidentDay; }
        state.dipIncidents = { nextDay: 400 };
        ${D}.diplomacy.incidentTick(state, () => ${r});
        return state.dipIncidents.nextDay - 400;
      })()`);
      assert.ok(gap >= min && gap <= max, `${difficulty} r=${r}: ${gap}`);
    }
  }
  // Ültimatom olasılığı zorluk tablosundan okunur (Kolay ×0,5, Zor ×1,3).
  const src = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "../../src/core/army.js"),
    "utf8",
  );
  assert.match(src, /difficultyOf\?\.\(state\)\?\.ultimatumRate/);
});

test("Normal'de gıda bitmek üzereyken danışman acil ithalat önerir; elle onaylanır", () => {
  const { sim } = createSimulation({
    countryId: "japonya",
    difficulty: "normal",
    days: 1,
  });
  sim.run("state.food = 0; state.money = 1e7; state.autoFoodDay = null;");
  // Normal'de kabine kendiliğinden ithal etmez.
  assert.equal(sim.read("emergencyFoodImport()"), false);
  sim.run("updateFoodOffer();");
  assert.equal(sim.read("foodOfferOpen()"), true);
  const card = sim.read("foodOfferCardHtml()");
  assert.match(card, /data-food-offer="accept"/);
  assert.match(card, /data-food-offer="dismiss"/);
  assert.match(card, /Gıda stokları bitti/);
  // Devlet rozeti bekleyen öneriyi sayar.
  sim.run(
    require("node:fs").readFileSync(
      require("node:path").join(__dirname, "../../src/core/ui-feedback.js"),
      "utf8",
    ),
  );
  const counts = (open) =>
    sim.read(
      `${D}.uiFeedback.tabCounts({ foodOffer: { day: 1, open: ${open} } }, 0, 0).devlet`,
    );
  assert.equal(counts(true) - counts(false), 1);
  const money = sim.read("state.money");
  assert.equal(sim.read("acceptFoodOffer()"), true);
  assert.ok(sim.read("state.food") >= 80);
  assert.ok(sim.read("state.money") < money);
  assert.equal(sim.read("foodOfferOpen()"), false);
  assert.equal(sim.read("foodOfferCardHtml()"), "");
  // 20 gün dolmadan yeni öneri gelmez.
  sim.run("state.food = 0; state.day += 5; updateFoodOffer();");
  assert.equal(sim.read("foodOfferOpen()"), false);
  sim.run("state.day += 20; updateFoodOffer();");
  assert.equal(sim.read("foodOfferOpen()"), true);
  // Ertelenen öneri 20 gün kapalı kalır.
  assert.equal(sim.read("dismissFoodOffer()"), true);
  sim.run("state.day += 10; updateFoodOffer();");
  assert.equal(sim.read("foodOfferOpen()"), false);
  sim.run("state.day += 10; updateFoodOffer();");
  assert.equal(sim.read("foodOfferOpen()"), true);
  // Gıda düzelince öneri kendiliğinden kapanır.
  sim.run("state.food = 900; updateFoodOffer();");
  assert.equal(sim.read("foodOfferOpen()"), false);
  // Hazine yetmezse öneri açılmaz.
  sim.run(
    "state.food = 0; state.money = 0; state.day += 30; updateFoodOffer();",
  );
  assert.equal(sim.read("foodOfferOpen()"), false);
});

test("Kolay ve Zor'da acil gıda önerisi yok", () => {
  for (const difficulty of ["easy", "hard"]) {
    const { sim } = createSimulation({
      countryId: "japonya",
      difficulty,
      days: 1,
    });
    sim.run("state.food = 0; state.money = 1e7; updateFoodOffer();");
    assert.equal(sim.read("foodOfferOpen()"), false, difficulty);
    assert.equal(sim.read("state.foodOffer ?? null"), null, difficulty);
  }
});

test("kayıt: foodOffer saklanır, bozuk değer düşer, eski kayıtta yok", () => {
  const sim = simFor("normal");
  const clean = (value) =>
    sim.read(`(() => {
      const s = JSON.parse(JSON.stringify(state));
      s.foodOffer = ${JSON.stringify(value)};
      const out = ${D}.sanitizeState(s);
      return JSON.stringify(out.foodOffer ?? null);
    })()`);
  // STATE_KEYS'te olmasa sanitizeState alanı silerdi.
  assert.equal(clean({ day: 40, open: true }), '{"day":40,"open":true}');
  assert.equal(clean({ day: 40, open: "evet" }), '{"day":40,"open":false}');
  assert.equal(clean({ day: -3, open: true }), "null");
  assert.equal(clean("bozuk"), "null");
  // Eski kayıt (alan yok): alan eklenmez, öneri kapalı sayılır.
  assert.equal(
    sim.read(`(() => {
      const s = JSON.parse(JSON.stringify(state));
      delete s.foodOffer;
      return "foodOffer" in ${D}.sanitizeState(s);
    })()`),
    false,
  );
  sim.run("delete state.foodOffer;");
  assert.equal(sim.read("foodOfferOpen()"), false);
});
