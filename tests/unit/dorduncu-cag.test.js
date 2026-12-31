"use strict";

// 0.0.0-a27 — Ö27: 4. çağ ("Yapay zekâ çağı", 1826. gün). Yeni yatırım
// (Akıllı fabrika), mega proje (Akıllı şehirler), üç otonom araştırma ve
// isteğe bağlı "Akıllı ülke" hedefi. Eski kayıtlar açılır.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const AI_TOPICS = [
  "autonomous-industry",
  "autonomous-farming",
  "autonomous-research",
];

function game(countryId = "almanya", days = 2) {
  const { sim } = createSimulation({ countryId, days, defeat: false });
  return sim;
}
// Geç oyuna benzer bir ülke: sanayi, gelir örnekleri ve gün.
function lateGame(sim, dayNo = 1900) {
  sim.run(`
    state.day = ${dayNo};
    state.industry = 30;
    state.incomeSamples = [];
    state.money = 1e9;
    state.science = 1e7;
  `);
}

test("Ö27: 4. çağ 1826. günde gelir, Dijital çağın müziğini çalar", () => {
  const sim = game();
  const C = `${D}.config`;
  assert.deepEqual(json(sim, `${C}.ERAS.map((e) => [e.id, e.from])`), [
    ["sanayi", 1],
    ["dijital", 731],
    ["uzay", 1096],
    ["yapayzeka", 1826],
  ]);
  assert.equal(sim.read(`${C}.eraOf(1825).id`), "uzay");
  assert.equal(sim.read(`${C}.eraOf(1826).id`), "yapayzeka");
  assert.equal(sim.read(`${C}.eraReached(1825, "yapayzeka")`), false);
  sim.run("state.day = 1900;");
  assert.equal(sim.read("musicMoodFor(state)"), "dijital");
  // Gün 1825 → 1826: haber gelir, oyun durur.
  sim.run(
    "state.day = 1825; state.era = 'uzay'; state.paused = false; events = []; if (currentEvent) resolveEvent(0); advanceDay();",
  );
  assert.equal(sim.read("state.era"), "yapayzeka");
  assert.equal(sim.read("state.paused"), true);
  assert.match(sim.read("lastEraNews.text"), /^Yeni çağ: Yapay zekâ çağı · /);
  assert.equal(sim.read("lastEraNews.day"), 1826);
});

test("Ö27: Akıllı fabrika çağında açılır, sanayi +2 verir, 60–200 günde öder", () => {
  const sim = game();
  lateGame(sim, 1700);
  const before = sim.read("state.industry");
  sim.run('invest("smartfactory");');
  assert.equal(sim.read("state.industry"), before, "çağdan önce kurulmaz");
  sim.run("state.day = 1900; state.incomeSamples = [];");
  const money = sim.read("state.money");
  const cost = sim.read('projectCost(state, "smartfactory")');
  sim.run('invest("smartfactory");');
  assert.equal(sim.read("state.industry"), before + 2);
  assert.equal(sim.read("state.money"), money - cost);
  assert.equal(
    sim.read(
      "state.regions.reduce((n, r) => n + (r.buildings.smartfactory || 0), 0)",
    ),
    1,
  );
  // Teknoloji vermez: V7 beklemesi değişmez.
  assert.equal(sim.read("state.investTechDay ?? null"), null);
  // Geri dönüş: bedel / iki sanayi bölgesinin getirisi.
  for (const industry of [10, 30, 80, 150]) {
    const pay = sim.read(
      `(state.day += 1, state.industry = ${industry}, state.incomeSamples = [], projectCost(state, "smartfactory") / (2 * industryReturn(state)))`,
    );
    assert.ok(pay <= 181, `sanayi ${industry}: ${pay}`);
    assert.ok(pay >= 59, `sanayi ${industry}: ${pay}`);
  }
  // Bedel gelire bağlı: gelir büyüyünce bedel de büyür.
  // (bedel önbelleği güne bağlı: her ölçüm ayrı günde)
  const low = sim.read(
    '(state.day = 1910, state.industry = 30, state.multipliers.money = 1, state.incomeSamples = [], projectCost(state, "smartfactory"))',
  );
  const high = sim.read(
    '(state.day = 1911, state.multipliers.money = 3, state.incomeSamples = [], projectCost(state, "smartfactory"))',
  );
  assert.ok(high > low * 2, `${low} → ${high}`);
});

test("Ö27: üç otonom araştırma çağında açılır, bedeli üretim ve price() ile", () => {
  const sim = game();
  lateGame(sim, 1800);
  const topics = json(
    sim,
    `${D}.researchTopics.filter((t) => t.era === "yapayzeka").map((t) => t.id)`,
  );
  assert.deepEqual(topics, AI_TOPICS);
  sim.run('research("autonomous-industry");');
  assert.equal(
    sim.read('state.researched.includes("autonomous-industry")'),
    false,
  );
  sim.run("state.day = 1826; state.incomeSamples = [];");
  const price = json(
    sim,
    `researchCostOf(state, ${D}.researchTopics.find((t) => t.id === "autonomous-industry"))`,
  );
  const daily = sim.read("ratesFor(state).science");
  assert.equal(price.science, Math.max(1200, Math.round(daily * 90)));
  assert.equal(price.money, sim.read(`${D}.config.price(state, 1200)`));
  const mult = sim.read("state.multipliers.money");
  sim.run('research("autonomous-industry");');
  assert.equal(
    sim.read('state.researched.includes("autonomous-industry")'),
    true,
  );
  assert.ok(Math.abs(sim.read("state.multipliers.money") - mult * 1.15) < 1e-9);
  // Çağ konuları ağaç bitti hesabına girmez (sürekli araştırma kilitlenmez).
  assert.equal(
    json(
      sim,
      `${D}.researchTopics.filter((t) => t.era === "yapayzeka").every((t) => Number.isFinite(t.costDays))`,
    ),
    true,
  );
});

test("Ö27: bilim kurumu açık çağ konusunun bilim bedelini korur", () => {
  const sim = game("japonya");
  sim.run(`
    state.day = 1900;
    const done = new Set(state.researched);
    for (const pair of ${D}.researchBranches) done.add(pair[0]);
    for (const t of researchTopics)
      if (!t.era || t.era !== "yapayzeka")
        if (!${D}.research.branchLocked(t.id, [...done])) done.add(t.id);
    state.researched = [...done];
    state.scienceUse = "money";
  `);
  assert.equal(sim.read("researchTreeDone()"), true);
  const target = sim.read("eraScienceTarget(state)");
  assert.ok(target > 200, `hedef ${target}`);
  sim.run(`state.science = ${target} + 500; scienceInstitutionTick();`);
  assert.equal(sim.read("state.science"), target);
  // Çağ konuları bitince eski davranış: yedeğin üstü çevrilir.
  sim.run(
    `state.researched.push(${AI_TOPICS.map((id) => JSON.stringify(id)).join(", ")}); state.science = 5000; scienceInstitutionTick();`,
  );
  assert.equal(sim.read("state.science"), 200);
});

test("Ö27: Akıllı şehirler çağında açılır, bedeli gelire bağlı", () => {
  const sim = game();
  const A = `${D}.ambitions`;
  lateGame(sim, 1800);
  sim.run("state.money = 10;");
  assert.equal(sim.read(`${A}.megaLocked(state, "smart-cities")`), true);
  assert.equal(
    sim.read(`${A}.startMega(state, "smart-cities").reason`),
    "done",
  );
  sim.run("state.day = 1826; state.incomeSamples = [];");
  assert.equal(sim.read(`${A}.megaLocked(state, "smart-cities")`), false);
  const m = `${A}.megaById("smart-cities")`;
  const floor = sim.read(`${D}.config.price(state, 900)`);
  assert.ok(floor > 4000, `taban ${floor}`);
  assert.equal(sim.read(`${A}.costFor(state, ${m})`), floor);
  // Hazine büyükse hazinenin %30'u.
  sim.run("state.money = 1e7;");
  assert.equal(sim.read(`${A}.costFor(state, ${m})`), 3e6);
  // Bitince etkiler.
  sim.run(
    `state.stability = 50; state.multipliers.money = 1; state.multipliers.food = 1; ${A}.ensure(state).megas = []; ${A}.startMega(state, "smart-cities"); state.ambitions.megas[0].daysDone = 239; ${A}.tickDaily(state);`,
  );
  assert.equal(sim.read(`${A}.stageOf(state, "smart-cities")`), 1);
  assert.ok(Math.abs(sim.read("state.multipliers.money") - 1.08) < 1e-9);
  assert.ok(Math.abs(sim.read("state.multipliers.food") - 1.05) < 1e-9);
  assert.ok(sim.read("state.stability") >= 56);
  // Eski projelerin bedeli aynı kuralla (yazılı bedelin dörtte birinin
  // gelire bağlı fiyatı, en az yazılı bedel).
  sim.run("state.money = 0;");
  assert.equal(
    sim.read(`${A}.costFor(state, ${A}.megaById("moonbase"))`),
    Math.max(50000, sim.read(`${D}.config.price(state, 12500)`)),
  );
});

test("Ö27: 'Akıllı ülke' hedefi çağdan önce seçilmez, parçalarıyla tutulur", () => {
  const sim = game();
  const G = `${D}.goals`;
  sim.run("state.day = 1500; state.goal = null;");
  const early = json(sim, `${G}.choose(state, "akilli")`);
  assert.equal(early.ok, false);
  assert.equal(early.error, "era");
  assert.equal(early.days, 326);
  assert.equal(json(sim, `${G}.preview(state, "akilli")`).lockedDays, 326);
  sim.run("state.day = 1830;");
  assert.equal(json(sim, `${G}.choose(state, "akilli")`).ok, true);
  let p = json(sim, `${G}.view(state).progress`);
  assert.deepEqual(p.parts, {
    research: [0, 3],
    mega: [0, 1],
    factory: [0, 10],
  });
  assert.equal(p.of, 14);
  assert.equal(sim.read(`${G}.tickDaily(state)`), null);
  sim.run(`
    state.researched.push(${AI_TOPICS.map((id) => JSON.stringify(id)).join(", ")});
    ${D}.ambitions.ensure(state).megaStages["smart-cities"] = 1;
    state.regions[0].buildings.smartfactory = 6;
    state.regions[1].buildings.smartfactory = 3;
  `);
  p = json(sim, `${G}.view(state).progress`);
  assert.equal(p.now, 13);
  assert.equal(sim.read(`${G}.tickDaily(state)`), null);
  sim.run("state.regions[2].buildings.smartfactory = 1;");
  assert.equal(json(sim, `${G}.tickDaily(state)`).type, "won");
  // İlerleme satırı parçaları yazar (iki dilde).
  sim.run("state.goal.done = false;");
  assert.match(
    sim.read(`goalProgressText(${G}.view(state))`),
    /Çağ araştırması 3\/3 · Akıllı şehirler 1\/1 · Akıllı fabrika 10\/10/,
  );
});

test("Ö27: eski kayıt 4. çağdan önceki çağla açılır, çağ haberi bir kez gelir", () => {
  const sim = game("turkiye", 1);
  const text = fs.readFileSync(
    path.join(__dirname, "../fixtures", "save-v1.json"),
    "utf8",
  );
  sim.run(`
    const out = parseSave(${JSON.stringify(text)});
    if (!out.saved) throw new Error("açılmadı");
    applyLoadedGame(out.saved);
    state.ended = false;
    state.day = 1900;
    state.era = "uzay";
    for (const r of state.regions) delete r.buildings.smartfactory;
  `);
  assert.equal(sim.read('projectCost(state, "smartfactory") > 0'), true);
  sim.run(
    "events = []; state.paused = false; if (currentEvent) resolveEvent(0); advanceDay();",
  );
  assert.equal(sim.read("state.era"), "yapayzeka");
  sim.run(
    "events = []; state.paused = false; if (currentEvent) resolveEvent(0); advanceDay();",
  );
  assert.doesNotMatch(
    sim.read("events.map((e) => e.title).join('|')"),
    /Yeni çağ/,
  );
  // Yeni alanlar kaydet-aç zincirinden geçer.
  sim.run(`
    state.money = 1e9; state.incomeSamples = [];
    invest("smartfactory");
    state.researched.push("autonomous-farming");
    ${D}.goals.choose(state, "akilli");
    ${D}.ambitions.ensure(state).megaStages["smart-cities"] = 2;
  `);
  const raw = sim.read("buildSavePayload()");
  sim.run(`
    const back = parseSave(${JSON.stringify(raw)});
    if (!back.saved) throw new Error("yeni kayıt açılmadı: " + back.error);
    applyLoadedGame(back.saved);
  `);
  assert.deepEqual(
    json(
      sim,
      `[state.era, state.goal.id, state.researched.includes("autonomous-farming"), ${D}.ambitions.stageOf(state, "smart-cities"), state.regions.reduce((n, r) => n + (r.buildings.smartfactory || 0), 0)]`,
    ),
    ["yapayzeka", "akilli", true, 2, 1],
  );
});

test("Ö27: metinler iki dilde", () => {
  const sim = game("almanya", 1);
  const keys = [
    "proj.smartfactory.name",
    "proj.smartfactory.sub",
    "goal.eraToast",
    "goal.eraPreview",
    "goal.part.research",
    "goal.part.mega",
    "goal.part.factory",
    "sci.era.yapayzeka",
    "sci.tier.era-yapayzeka",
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
  // İçerik metinleri {tr, en}.
  const content = json(
    sim,
    `[
      ...${D}.researchTopics.filter((t) => t.era === "yapayzeka").flatMap((t) => [t.name, t.description]),
      ${D}.projects.smartfactory.name,
      ${D}.ambitions.megaById("smart-cities").name,
      ${D}.ambitions.megaById("smart-cities").effect,
      ${D}.goals.GOALS.find((g) => g.id === "akilli").name,
      ${D}.goals.GOALS.find((g) => g.id === "akilli").text,
      ${D}.config.ERAS.at(-1).name,
      ${D}.config.ERAS.at(-1).unlocks,
    ]`,
  );
  for (const item of content) {
    assert.ok(item.tr && item.en && item.tr !== item.en, JSON.stringify(item));
  }
  // Yatırım kartı çağ gelince kurulur (sayfada kilitli kart yok; DOM
  // bütçesi). Kartın kendisi e2e'de (faz3) sınanır.
  const html = fs.readFileSync(
    path.join(__dirname, "../../index.html"),
    "utf8",
  );
  assert.doesNotMatch(html, /data-project="smartfactory"/);
  const render = fs.readFileSync(
    path.join(__dirname, "../../src/app/render.js"),
    "utf8",
  );
  assert.match(render, /LAZY_PROJECT_CARDS = \[\{ id: "smartfactory"/);
  assert.match(render, /data-i18n="proj\.\$\{id\}\.name"/);
});
