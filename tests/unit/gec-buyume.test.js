"use strict";

// 0.0.0-a20 — geç oyun: büyüme eğrisi ve bilim (madde 30, 31, 61; Ö29, Ö30,
// Ö43; V7). Yatırımın gelir tabanı 1. günden düşük payla başlar; teknoloji
// bedeli daha yavaş büyür ve yatırımların teknoloji katkısı 90 günde +1;
// krizin yıktığı tesis bölgeden de düşer ve 30 gün yarı fiyatına yeniden
// kurulur; araştırma kuyruğu; ağaç bitince bilim kurumu.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

function game(countryId = "almanya", days = 1) {
  const { sim } = createSimulation({ countryId, days, defeat: false });
  return sim;
}
function day(sim, n = 1) {
  for (let i = 0; i < n; i++)
    sim.run("if (currentEvent) resolveEvent(0); advanceDay();");
}
// Ağacı (çağ konuları dahil) bitmiş say: dal çiftinden biri seçilir.
function finishTree(sim) {
  sim.run(`
    state.day = Math.max(state.day, 1200);
    const done = new Set(state.researched);
    for (const pair of ${D}.researchBranches) done.add(pair[0]);
    for (const t of researchTopics)
      if (!${D}.research.branchLocked(t.id, [...done])) done.add(t.id);
    state.researched = [...done];
  `);
  assert.equal(sim.read("researchTreeDone()"), true);
}

test("madde 30: yatırım tabanı 1. günden düşük payla başlar, 180. günde tam", () => {
  const sim = game();
  const ramp = (d) => sim.read(`${D}.config.projectIncomeRamp(${d})`);
  assert.equal(ramp(1), 0.375);
  assert.ok(ramp(90) > 0.6 && ramp(90) < 0.75);
  assert.equal(ramp(180), 1);
  assert.equal(ramp(5000), 1);
  // Gelir büyüyünce sanayi bedeli taban bedelin üstüne çıkar: 1. günde ~1,5
  // günlük gelir, 90. günde ~2,7 günlük gelir.
  sim.run("state.industry = 60;");
  const cost = (d) =>
    sim.read(
      `(state.day = ${d}, state.incomeSamples = [], projectCost(state, "industry"))`,
    );
  const c1 = cost(1);
  const income = sim.read("dailyIncomeForCost(state)");
  const factor = sim.read(
    `${D}.factions.costFactor(state) * ${D}.regionRules.specialtyFactor(state, "industry")`,
  );
  const base = sim.read(
    `Math.floor(240 * ${D}.factions.costFactor(state) * ${D}.regionRules.specialtyFactor(state, "industry") * ${D}.config.projectCostMultiplier(builtCount(state, "industry")))`,
  );
  const floor1 = Math.floor(1.5 * income * factor);
  assert.ok(floor1 > base, "60 sanayide taban bedelden büyük");
  assert.ok(Math.abs(c1 - floor1) <= 2, `${c1} ${floor1}`);
  assert.ok(cost(90) > c1, "taban 90. günde yükselir");
});

test("V7: teknoloji bedeli 1,014 ile büyür; 420'nin toplamı bilimle ulaşılabilir", () => {
  const sim = game();
  assert.equal(sim.read("techLevelCost(0)"), 100);
  assert.equal(sim.read("techLevelCost(100)"), Math.round(100 * 1.014 ** 100));
  const total = sim.read(
    "(() => { let s = 0; for (let t = 0; t < 420; t++) s += techLevelCost(t); return s; })()",
  );
  // Eskiden (1,025) 128 milyon bilim.
  assert.ok(total > 1.5e6 && total < 3e6, String(total));
});

test("V7: yatırımların teknoloji katkısı 90 günde en çok +1", () => {
  const sim = game("japonya", 2);
  sim.run("state.day = 800; state.money = 1e7; state.investTechDay = null;");
  const tech0 = sim.read("state.tech");
  sim.call("invest", "tech");
  assert.equal(sim.read("state.tech"), tech0 + 1);
  assert.equal(sim.read("state.investTechDay"), 800);
  // Bekleme: Yazılım vadisi kurulmaz, para harcanmaz.
  const money = sim.read("state.money");
  sim.call("invest", "tech");
  assert.equal(sim.read("state.money"), money);
  assert.equal(sim.read(`${D}.projectRules.waitLeft(state, "tech")`), 90);
  // Veri merkezi kurulur, laboratuvar verir, teknoloji vermez.
  const labs = sim.read("state.labs");
  sim.call("invest", "datacenter");
  assert.equal(sim.read("state.labs"), labs + 1);
  assert.equal(sim.read("state.tech"), tech0 + 1);
  assert.equal(sim.read(`${D}.projectRules.waitLeft(state, "datacenter")`), 0);
  // 90 gün sonra yine +1 (veri merkezi de verebilir).
  sim.run("state.day = 890;");
  assert.equal(sim.read(`${D}.projectRules.techWaitLeft(state)`), 0);
  sim.call("invest", "datacenter");
  assert.equal(sim.read("state.tech"), tech0 + 2);
  // Eski kayıtta alan yok: beklemez; bozuk değer temizlenir.
  sim.run(
    `delete state.investTechDay; ${D}.projectRules.normalizeState(state);`,
  );
  assert.equal(sim.read("state.investTechDay"), null);
  sim.run(
    `state.investTechDay = "x"; ${D}.projectRules.normalizeState(state);`,
  );
  assert.equal(sim.read("state.investTechDay"), null);
});

test("madde 61, Ö30: kriz yıkımı bölgeden de düşer; 30 gün yarı fiyatına yeniden kurulur", () => {
  const sim = game("turkiye", 2);
  sim.run(`
    state.day = 400;
    state.industry = 6;
    state.power = 2;
    state.regions[0].buildings.industry = 1;
    state.regions[1].buildings.industry = 4;
    state.regions[2].buildings.industry = 1;
    state.regions[0].buildings.power = 2;
    globalThis.__q = ${D}.crises.applyEffects(state, ${D}.crises.CRISIS_TYPES[0].effects);
  `);
  // Deprem: bir sanayi ve bir savunma; sanayi en kalabalık bölgeden düşer.
  assert.equal(sim.read("state.industry"), 5);
  assert.equal(sim.read("state.regions[1].buildings.industry"), 3);
  assert.equal(sim.read("state.regions[0].buildings.power"), 1);
  assert.deepEqual(json(sim, "globalThis.__q.rebuild"), {
    industry: 1,
    power: 1,
  });
  assert.deepEqual(json(sim, "state.crisisRebuild"), {
    until: 429,
    items: { industry: 1, power: 1 },
  });
  // Yarı fiyat: bedel, hak yokkenkinin yarısı.
  const half = sim.read('projectCost(state, "industry")');
  const full = sim.read(
    '(() => { const o = state.crisisRebuild; state.crisisRebuild = null; const c = projectCost(state, "industry"); state.crisisRebuild = o; return c; })()',
  );
  assert.ok(Math.abs(half - Math.floor(full * 0.5)) <= 1, `${half} ${full}`);
  assert.equal(sim.read(`${D}.crises.rebuildDaysLeft(state)`), 30);
  // Haberdeki düğme: hazine yettiği kadar kurar, hakkı kullanır.
  sim.run("state.money = 1e8;");
  assert.equal(sim.read("rebuildAfterCrisis()"), 2);
  assert.equal(sim.read("state.industry"), 6);
  assert.equal(sim.read("state.power"), 2);
  assert.equal(sim.read("state.crisisRebuild"), null);
  // Süre dolunca hak kalkar.
  sim.run(
    `state.crisisRebuild = { until: 429, items: { farm: 1 } }; state.day = 430;`,
  );
  assert.deepEqual(json(sim, `${D}.crises.rebuildItems(state)`), {});
  assert.equal(sim.read(`${D}.crises.rebuildFactor(state, "farm")`), 1);
  // Bozuk kayıt değeri temizlenir; eski kayıtta alan yok → null.
  sim.run(
    `state.crisisRebuild = { until: "x", items: { industry: 2 } }; ${D}.crises.normalizeState(state);`,
  );
  assert.equal(sim.read("state.crisisRebuild"), null);
  sim.run(
    `state.crisisRebuild = { until: 500, items: { industry: 99, nope: 3 } }; ${D}.crises.normalizeState(state);`,
  );
  assert.deepEqual(json(sim, "state.crisisRebuild"), {
    until: 500,
    items: { industry: 10 },
  });
  sim.run(`delete state.crisisRebuild; ${D}.crises.normalizeState(state);`);
  assert.equal(sim.read("state.crisisRebuild"), null);
});

test("Ö30: kriz haberinde yeniden kurma düğmesi; hak bitince kalkar", () => {
  const sim = game("turkiye", 2);
  sim.run(`
    state.day = 400; state.money = 1e8;
    state.crisisRebuild = { until: 429, items: { industry: 1 } };
    events = []; addEvent("🌍", "Deprem", "x", "kriz", { rebuild: true });
  `);
  assert.match(sim.read("elements.eventList.innerHTML"), /data-rebuild/);
  sim.run("rebuildAfterCrisis(); renderEvents();");
  assert.doesNotMatch(sim.read("elements.eventList.innerHTML"), /data-rebuild/);
});

test("Ö43: araştırma kuyruğu kapalı başlar; açıkken sıradaki konuyu alır", () => {
  const sim = game("almanya", 2);
  assert.equal(sim.read("state.autoResearch"), false);
  sim.run("state.science = 5000; state.money = 1e7;");
  const before = sim.read("state.researched.length");
  day(sim, 1);
  assert.equal(sim.read("state.researched.length"), before, "kapalıyken almaz");
  sim.run("setAutoResearch(true);");
  assert.equal(sim.read("state.autoResearch"), true);
  sim.run("state.science = 5000; state.money = 1e7;");
  day(sim, 1);
  assert.equal(sim.read("state.researched.length"), before + 1);
  // Dal seçimi oyuncuda kalır: iki yollu konular kuyruktan geçmez.
  for (let i = 0; i < 40; i++) {
    sim.run("state.science = 5000; state.money = 1e7;");
    day(sim, 1);
  }
  const done = json(sim, "state.researched");
  for (const pair of json(sim, `${D}.researchBranches`))
    for (const id of pair) assert.ok(!done.includes(id), id);
  // Hazinede en az 5 günlük gelir kalır.
  sim.run("state.science = 5000; state.money = 10;");
  const n = sim.read("state.researched.length");
  sim.run("autoResearchTick();");
  assert.equal(sim.read("state.researched.length"), n);
});

test("Ö43: ağaç bitince kuyruk en düşük seviyeli sürekli araştırmayı alır", () => {
  const sim = game("almanya", 2);
  finishTree(sim);
  sim.run(
    "state.autoResearch = true; state.researchLevels = { verimlilik: 2, 'tarim-verimi': 1, 'bilim-altyapisi': 3 }; state.science = 5000; state.money = 1e9;",
  );
  assert.equal(sim.read("autoResearchTick()"), "tarim-verimi");
  assert.equal(sim.read("state.researchLevels['tarim-verimi']"), 2);
});

test("Ö29: bilim kurumu ağaç bitince fazla bilimi gelire ya da istikrara çevirir", () => {
  const sim = game("japonya", 2);
  assert.equal(sim.read("state.scienceUse"), "tech");
  // Ağaç bitmeden seçim etkisiz.
  sim.run(
    "state.scienceUse = 'money'; state.science = 5000; scienceInstitutionTick();",
  );
  assert.equal(sim.read("state.science"), 5000);
  finishTree(sim);
  const money = sim.read("state.money");
  const gain = sim.read("scienceUseYield(state, 'money', 4800)");
  assert.ok(gain > 0);
  sim.run("scienceInstitutionTick();");
  assert.equal(sim.read("state.science"), 200);
  assert.equal(sim.read("state.money"), money + gain);
  assert.ok(sim.read("state.centralBank.today.income.bilim") >= gain);
  // İstikrar: 15 günlük bilim üretimi +1 istikrar.
  sim.run(
    "setScienceUse('stability'); state.stability = 50; state.science = 200 + 15 * Math.max(1, ratesFor(state).science); scienceInstitutionTick();",
  );
  assert.ok(Math.abs(sim.read("state.stability") - 51) < 0.05);
  // Teknolojiye: kurum bir şey yapmaz, bilim teknolojiye akar.
  sim.run("setScienceUse('tech'); state.science = 1e6;");
  const tech = sim.read("state.tech");
  day(sim, 1);
  assert.ok(sim.read("state.tech") > tech);
  // Bilinmeyen değer teknolojiye döner.
  sim.run("state.scienceUse = 'x';");
  assert.equal(sim.read("scienceUseOf(state)"), "tech");
});

test("kural 9: eski kayıt fikstürleri yeni alanlarla açılır ve 60 gün oynar", () => {
  for (const file of ["save-legacy-v1.json", "save-v1.json"]) {
    const sim = game("turkiye", 1);
    const text = fs.readFileSync(
      path.join(__dirname, "../fixtures", file),
      "utf8",
    );
    sim.run(`
      const out = parseSave(${JSON.stringify(text)});
      if (!out.saved) throw new Error("açılmadı: " + JSON.stringify(out).slice(0, 200));
      applyLoadedGame(out.saved);
    `);
    assert.deepEqual(
      json(
        sim,
        "[state.autoResearch, state.scienceUse, state.crisisRebuild, state.investTechDay]",
      ),
      [false, "tech", null, null],
      file,
    );
    sim.run("state.ended = false;");
    day(sim, 60);
    assert.ok(Number.isFinite(sim.read("state.tech")), file);
  }
});

test("kayıt: yeni alanlar kaydet-aç zincirinde korunur", () => {
  const sim = game("almanya", 3);
  sim.run(`
    state.autoResearch = true;
    state.scienceUse = "money";
    state.investTechDay = 2;
    state.crisisRebuild = { until: state.day + 10, items: { lab: 1 } };
    const copy = JSON.parse(JSON.stringify(state));
    ${D}.sanitizeState(copy);
    applyLoadedGame({ version: 3, state: copy });
  `);
  assert.deepEqual(
    json(
      sim,
      "[state.autoResearch, state.scienceUse, state.investTechDay, state.crisisRebuild.items]",
    ),
    [true, "money", 2, { lab: 1 }],
  );
});

test("metinler iki dilde", () => {
  const sim = game("almanya", 1);
  const keys = [
    "proj.wait",
    "proj.techWait",
    "proj.waitToast",
    "proj.rebuildNote",
    "crisis.rebuildNote",
    "crisis.rebuild",
    "crisis.rebuildTitle",
    "crisis.rebuildShort",
    "crisis.rebuildGone",
    "sci.queue",
    "sci.queueTitle",
    "sci.queueOn",
    "sci.queueOff",
    "sci.queueDone",
    "sci.use",
    "sci.useTitle",
    "sci.use.tech",
    "sci.use.money",
    "sci.use.stability",
    "sci.use.tech.toast",
    "sci.use.money.toast",
    "sci.use.stability.toast",
    "bank.src.bilim",
  ];
  const seen = {};
  for (const lang of ["tr", "en"]) {
    sim.run(`${D}.i18n.setLang(${JSON.stringify(lang)});`);
    for (const key of keys) {
      const text = sim.read(`${D}.i18n.t(${JSON.stringify(key)})`);
      assert.notEqual(text, key, `${lang} ${key}`);
      if (lang === "en") assert.notEqual(text, seen[key], `çevrilmemiş ${key}`);
      seen[key] = text;
    }
  }
  sim.run(`${D}.i18n.setLang("tr");`);
});
