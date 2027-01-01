"use strict";

// 0.83.0 — aşama 12: ölçek dışı bedeller I — yardım, zirve, ambargo,
// liman, sanayi tavanı, başarım eşikleri, olayda "N günlük gelir"
// (madde 25, 27, 50, 60; Ö11, Ö15, Ö24).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation, root } = require("../helpers/simulate.js");

const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const D = "globalThis.YeniUfuklarData";

// Fiyat ölçeği sabit: price(x) = x × 100 (ölçek sağlayıcısı 6.000 der).
function game(options = {}) {
  const { sim } = createSimulation({
    countryId: "turkiye",
    days: 1,
    ...options,
  });
  sim.run(`${D}.config.setIncomeProvider(() => 6000);`);
  return sim;
}

// Dost bir ülke hazırlar (yardım kapısı açık).
function friend(sim, id = "almanya") {
  sim.run(
    `(() => { const r = state.diplomacy.find((d) => d.countryId === "${id}"); r.relation = 60; delete r.aidDay; })();`,
  );
  return id;
}

test("yardım kademeleri fiyat ölçeğiyle büyür; ilişki kazancı kademeye bağlı", () => {
  const sim = game();
  const id = friend(sim);
  for (const [tier, base, gain] of [
    ["small", 50, 2],
    ["medium", 150, 6],
    ["large", 300, 12],
  ]) {
    const p = json(
      sim,
      `${D}.diplomacy.aidPreview(state, "${id}", "money", "${tier}")`,
    );
    assert.equal(p.amount, base * 100, tier);
    assert.equal(p.gain, gain, tier);
    assert.equal(p.halved, false);
  }
  // Gıda yardımı gıda biriminde kalır.
  const food = json(
    sim,
    `${D}.diplomacy.aidPreview(state, "${id}", "food", "large")`,
  );
  assert.equal(food.amount, 300);
  assert.equal(food.gain, 12);
  // Kabul: büyük yardım ≥ 3 günlük gelir (gelir = price(60)).
  const large = json(
    sim,
    `${D}.diplomacy.aidPreview(state, "${id}", "money", "large")`,
  );
  assert.ok(large.amount >= 3 * json(sim, `${D}.config.price(state, 60)`));
});

test("aynı ülkeye 30 gün içinde ikinci yardım yarı etkili; 30 gün sonra tam", () => {
  const sim = game();
  const id = friend(sim);
  sim.run("state.money = 1e9; state.day = 100;");
  const aid = () =>
    json(
      sim,
      `${D}.diplomacy.aid(state, "${id}", { type: "money", tier: "large", approved: true })`,
    );
  const rel = () =>
    json(sim, `state.diplomacy.find((d) => d.countryId === "${id}").relation`);
  sim.run(
    `state.diplomacy.find((d) => d.countryId === "${id}").relation = 60;`,
  );
  const m0 = json(sim, "state.money");
  const first = aid();
  assert.equal(first.ok, true);
  assert.equal(first.gain, 12);
  assert.equal(first.halved, false);
  assert.equal(m0 - json(sim, "state.money"), 30000);
  assert.equal(rel(), 72);
  assert.equal(
    json(sim, `state.diplomacy.find((d) => d.countryId === "${id}").aidDay`),
    100,
  );
  sim.run("state.day = 129;");
  const second = aid();
  assert.equal(second.gain, 6);
  assert.equal(second.halved, true);
  assert.equal(rel(), 78);
  sim.run("state.day = 159;");
  assert.equal(aid().gain, 12, "30 gün geçince tam etki");
});

test("onaysız yardım yine reddedilir; yetmeyen hazine ölçekli bedele bakar", () => {
  const sim = game();
  const id = friend(sim);
  sim.run("state.money = 20000;");
  assert.equal(
    json(sim, `${D}.diplomacy.aid(state, "${id}", { tier: "large" })`).error,
    "not-approved",
  );
  // 300 birim eskiden yeterdi; ölçekli bedel 30.000.
  const r = json(
    sim,
    `${D}.diplomacy.aid(state, "${id}", { type: "money", tier: "large", approved: true })`,
  );
  assert.equal(r.ok, false);
  assert.equal(r.error, "insufficient");
  assert.equal(json(sim, "state.money"), 20000);
});

test("ambargonun rakibe zararı ve zirvenin tabanı fiyat ölçeğiyle", () => {
  const sim = game();
  sim.run("state.money = 1e9;");
  const out = json(
    sim,
    `(() => { const rel = state.diplomacy.find((d) => d.countryId === "japonya"); rel.relation = 40; const rv = state.rivals.find((x) => x.id === "japonya"); rv.money = 1e6; const r = ${D}.diplomacy.sanction(state, "japonya", { cost: 100 }); return { ok: r.ok, loss: 1e6 - rv.money }; })()`,
  );
  assert.equal(out.ok, true);
  assert.equal(out.loss, 12000);
  // Boş hazinede zirve bedeli en az price(50).
  sim.run("state.money = 0;");
  assert.equal(
    json(sim, `${D}.summits.costOf(state, ${D}.summits.SUMMITS[0])`),
    5000,
  );
});

test("limanın istikrarı haftada bir ve liman sayısıyla azalır", () => {
  const { sim } = createSimulation({ countryId: "almanya", days: 1 });
  sim.run("state.money = 1e9; state.stability = 40; state.day = 50;");
  // Aynı gün 10 liman: yalnız ilki istikrar verir (+4 liman, +1 yatırım).
  for (let i = 0; i < 10; i += 1) sim.call("invest", "port");
  assert.equal(json(sim, "state.stability"), 45);
  assert.equal(json(sim, "builtCount(state, 'port')"), 10);
  // Bir hafta sonra 11. liman: 4 / (1 + 10 / 20) ≈ 2,7; 0.0.0-a26 — madde
  // 27: ilk limandan kalan sönmüş yük (e^(−7/60) ≈ 0,89) katkıyı böler:
  // 2,67 / 1,89 ≈ 1,4.
  sim.run("state.day = 57;");
  sim.call("invest", "port");
  assert.equal(json(sim, "state.stability"), 45 + 1.4 + 1);
  assert.equal(json(sim, "portCalm(0)"), 4);
  assert.equal(json(sim, "portCalm(20)"), 2);
  assert.equal(json(sim, "portCalm(60)"), 1);
});

test("liman ödülü price(90), ama bedelin sayıdan arınmış %35'ini geçmez", () => {
  const { sim } = createSimulation({ countryId: "almanya", days: 1 });
  sim.run("state.money = 1e9;");
  const p = `${D}.projects.port`;
  // Erken oyun: bedel 260 → ödül 90 (eskisi gibi).
  sim.run(`state.money = 1000; ${p}.apply(state, 260, 0);`);
  assert.equal(json(sim, "state.money"), 1090);
  // 100 liman varken bedel 260 × 4 → ödül yine 90 (sayı çarpanı düşülür).
  sim.run(`state.money = 1000; ${p}.apply(state, 1040, 100);`);
  assert.equal(json(sim, "state.money"), 1090);
  // Geç oyun: ödül price(90)'ı geçmez.
  sim.run(`${D}.config.setIncomeProvider(() => 600);`);
  sim.run(`state.money = 0; ${p}.apply(state, 1e9, 0);`);
  assert.equal(json(sim, "state.money"), 900);
  // Bedel verilmeyen eski çağrı yalnız price(90).
  sim.run(`state.money = 0; ${p}.apply(state);`);
  assert.equal(json(sim, "state.money"), 900);
});

test("liman ticaret ortağı başına gelir verir; anlaşma yoksa vermez", () => {
  const { sim } = createSimulation({ countryId: "almanya", days: 1 });
  sim.run(
    "state.diplomacy.forEach((d) => { d.trade = false; }); state.regions[0].buildings.port = 10;",
  );
  assert.equal(json(sim, "portTradeFactor(state, 0)"), 1);
  assert.equal(json(sim, "portReturn(state)"), 0);
  // Üç ortak (akış 3): 10 liman → 1 + 0,006 × 3 × 10 / 2 = 1,09
  // (0.0.0-a26 — Y10: pay 0,004'ten 0,006'ya).
  const f = json(sim, "portTradeFactor(state, 3)");
  assert.ok(Math.abs(f - 1.09) < 1e-9, String(f));
  // Azalan getiri: ortak başına en çok %6.
  sim.run("state.regions[0].buildings.port = 100000;");
  assert.ok(json(sim, "portTradeFactor(state, 1)") < 1.06);
  sim.run("state.regions[0].buildings.port = 10;");
  sim.run(
    "state.diplomacy.slice(0, 3).forEach((d) => { d.trade = true; globalThis.YeniUfuklarData.routes.ensure(state, d.countryId); });",
  );
  assert.ok(json(sim, "portReturn(state)") > 0, "ortak varken liman gelir");
  // Gelir hesabı liman payını içerir.
  const withPorts = json(sim, "ratesFor(state).money");
  sim.run("state.regions.forEach((r) => { r.buildings.port = 0; });");
  assert.ok(withPorts > json(sim, "ratesFor(state).money"));
});

test("sanayinin 300 günlük geri dönüş tavanı sonuca uygulanır (madde 60)", () => {
  const { sim } = createSimulation({ countryId: "almanya", days: 1 });
  // Çok sanayi: taban bedel 240 × (1 + 0,03 × 2990) tavanı geçer.
  sim.run("state.industry = 3000; state.day = 700;");
  const out = json(
    sim,
    `(() => { const c = projectCost(state, "industry"); const r = industryReturn(state); return { c, r, base: ${D}.projects.industry.money * ${D}.config.projectCostMultiplier(2990) }; })()`,
  );
  assert.ok(out.r > 0);
  assert.ok(out.base > out.r * 300, JSON.stringify(out));
  assert.ok(out.c <= Math.ceil(out.r * 300), JSON.stringify(out));
});

test("hazine başarımlarının eşiği günlük gelirle büyür; açılmış başarım kalır", () => {
  const sim = game();
  const check = (id) =>
    json(
      sim,
      `${D}.achievements.find((a) => a.id === "${id}").check(state, {})`,
    );
  // Günlük gelir price(60) = 6.000: Zengin Hazine 360.000, Milyoner 2.190.000.
  sim.run("state.money = 15000;");
  assert.equal(check("zengin-hazine"), false, "eski sabit eşik yetmez");
  sim.run("state.money = 360000;");
  assert.equal(check("zengin-hazine"), true);
  assert.equal(check("milyoner"), false);
  sim.run("state.money = 2190000;");
  assert.equal(check("milyoner"), true);
  // Ölçek 1'de eski taban eşikler (15.000 / 100.000) geçerli.
  sim.run(`${D}.config.setIncomeProvider(() => 10);`);
  sim.run("state.money = 14999;");
  assert.equal(check("zengin-hazine"), false);
  sim.run("state.money = 15000;");
  assert.equal(check("zengin-hazine"), true);
  // Açılmış başarım yeniden değerlendirilmez, listeden düşmez.
  sim.run("state.money = 0; state.achievements = ['zengin-hazine'];");
  const fresh = json(
    sim,
    `[...${D}.achievementEngine.evaluateAchievements(state, { score: 0 })]`,
  );
  assert.equal(fresh.includes("zengin-hazine"), false);
  assert.deepEqual(json(sim, "state.achievements"), ["zengin-hazine"]);
});

test("olay seçeneği tutarın kaç günlük gelir olduğunu yazar (Ö24)", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const daily = json(sim, "dailyIncomeForCost(state)");
  assert.ok(daily > 0);
  const text = json(
    sim,
    `describeEffect({ money: -${Math.round(daily * 2.5)}, stability: -4 })`,
  );
  assert.match(text, /\(≈2,5 günlük gelir\) harca, 4 istikrar kaybet\.$/);
  sim.run(`${D}.i18n.setLang("en");`);
  const en = json(sim, `describeEffect({ money: ${Math.round(daily * 12)} })`);
  assert.match(en, /^gain .+ \(≈12 days of income\)\.$/);
  // Çok küçük tutar için yazılmaz.
  sim.run(`${D}.i18n.setLang("tr");`);
  assert.doesNotMatch(
    json(
      sim,
      `describeEffect({ money: -${Math.max(1, Math.floor(daily / 50))} })`,
    ),
    /günlük gelir/,
  );
});

test("eski kayıt açılır: portCalmDay ve aidDay yoksa sorun yok, bozuk aidDay düşer", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 20 });
  const saved = JSON.parse(sim.read("buildSavePayload()"));
  delete saved.state.portCalmDay;
  for (const d of saved.state.diplomacy) delete d.aidDay;
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.equal(json(sim, "state.day"), 20);
  sim.run("state.money = 1e9; state.stability = 40;");
  sim.call("invest", "port");
  assert.equal(json(sim, "state.stability"), 45, "ilk liman tam etki");
  // Yeni alanlar kayıtta kalır.
  const again = JSON.parse(sim.read("buildSavePayload()"));
  assert.equal(again.state.portCalmDay, 20);
  saved.state.diplomacy[0].aidDay = "x";
  saved.state.diplomacy[1].aidDay = 7;
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.equal(json(sim, "state.diplomacy[0].aidDay ?? null"), null);
  assert.equal(json(sim, "state.diplomacy[1].aidDay"), 7);
  // v1 kaydı da açılır.
  const fixture = fs.readFileSync(
    path.join(root, "tests/fixtures/save-v1.json"),
    "utf8",
  );
  assert.ok(json(sim, `parseSave(${JSON.stringify(fixture)})`).saved);
});
