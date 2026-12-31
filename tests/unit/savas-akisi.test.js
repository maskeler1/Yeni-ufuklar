"use strict";

// 0.0.0-a15 — aşama 15: savaş akışı ve barış. Tazminat iki yönde aynı
// ölçekte (madde 9), kaybeden toprak seçemez (madde 10), cephe uçtayken
// barış teklifi ve 10 günde teslimiyet (madde 11, Ö3), rakibin tohumu
// oyun başında rastgele (madde 12), barış penceresinde 0 gün toparlanma ve
// bölge adları (madde 43), ateşkeste akın yok (madde 45), savaş raporunda
// gelire yansıyan toprak (madde 46).

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");

function load(files, extra = {}) {
  const ctx = { console, Math, Date, JSON, globalThis: null, ...extra };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const file of files)
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), ctx, {
      filename: file,
    });
  return ctx.YeniUfuklarData;
}

const data = load([
  "src/data/world.js",
  "src/core/game-config.js",
  "src/core/world-military.js",
  "src/core/war.js",
]);
const W = data.war;
const M = data.worldMil;

function state() {
  const st = {
    day: 10,
    countryId: "turkiye",
    money: 50000,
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

// ---- Madde 9: tazminat ----------------------------------------------------

test("teslimiyet tazminatı barış tazminatının 1,25 katı (iki yön)", () => {
  const st = state();
  const war = declare(st);
  war.sides.TUR.spent = 4000;
  war.sides.DEU.spent = 3000;
  // Oyuncu kazanıyor: rakip teslim olur.
  war.front = 90;
  st.day += W.WAR_CFG.PEACE_MIN_DAYS;
  const peace = W.peaceOptions(st, war.id).maxReparations;
  assert.equal(peace, Math.round(4000 * 1.2 + 200));
  assert.equal(
    W.surrenderReparations(st, war, "TUR"),
    Math.round(peace * W.WAR_CFG.SURRENDER_REP),
  );
  const before = st.money;
  const res = W.surrender(st, war.id, "almanya");
  assert.equal(res.ok, true);
  assert.ok(res.reparations >= peace, `${res.reparations} ≥ ${peace}`);
  assert.equal(st.money - before, res.reparations);

  // Oyuncu kaybediyor: barışta ödenecek ile teslimiyet aynı ölçekte.
  const st2 = state();
  const war2 = declare(st2);
  war2.sides.TUR.spent = 4000;
  war2.sides.DEU.spent = 3000;
  war2.front = 10;
  st2.day += W.WAR_CFG.PEACE_MIN_DAYS;
  const due = W.peaceOptions(st2, war2.id).reparationsDue;
  assert.equal(due, Math.round(3000 * 0.8 + 200));
  assert.equal(
    W.surrenderCost(st2, war2.id),
    Math.round(due * W.WAR_CFG.SURRENDER_REP),
  );
  const m0 = st2.money;
  W.surrender(st2, war2.id, st2.countryId);
  assert.equal(m0 - st2.money, Math.round(due * W.WAR_CFG.SURRENDER_REP));
  assert.ok(st2.money > 0, "hazine boşalmadı");
});

test("tam zafer 14. gün barışından az kazandırmaz (gerçek savaş turu)", () => {
  const st = state();
  const war = declare(st);
  war.luck = 3;
  let at14 = null;
  for (let i = 0; i < 120 && war.phase === "active"; i += 1) {
    st.day += 1;
    W.tickWar(st, () => 0.5, st.day);
    if (st.day - war.startDay === 14)
      at14 = W.peaceOptions(st, war.id).maxReparations;
    if (war.phase === "active" && war.sides.DEU.morale < 15) break;
  }
  assert.ok(at14 > 0, "14. günde savaş sürüyordu");
  const res = W.surrender(st, war.id, "almanya");
  assert.ok(res.reparations >= at14, `${res.reparations} ≥ ${at14}`);
});

test("yapay zekânın harp gideri de gelir ölçeğiyle birikir", () => {
  const scaled = load(
    [
      "src/data/world.js",
      "src/core/game-config.js",
      "src/core/world-military.js",
      "src/core/war.js",
    ],
    {},
  );
  scaled.config.costScale = () => 10;
  const st = state();
  scaled.worldMil.ensure(st);
  scaled.worldMil.ensureWorld(st);
  const res = scaled.war.declareWar(st, "almanya", () => 0.5, st.day, {
    approved: true,
  });
  const war = res.war;
  st.day += 1;
  scaled.war.tickWar(st, () => 0.5, st.day);
  const ai = war.sides.DEU;
  const forces = ai.ground + ai.air + ai.navy;
  const base =
    scaled.war.WAR_CFG.DAILY_COST_BASE +
    (forces / 10000) * scaled.war.WAR_CFG.DAILY_COST_PER_10K;
  assert.ok(ai.spent > base * 9, `${ai.spent} ~ ${base * 10}`);
});

// ---- Madde 10: kaybeden toprak seçemez --------------------------------------

test("kaybeden oyuncu barışta işgal edilen bütün toprağı verir", () => {
  const st = state();
  const war = declare(st);
  war.front = 5;
  war.occupied = ["TUR-1", "TUR-2", "TUR-3"];
  st.day += W.WAR_CFG.PEACE_MIN_DAYS;
  const opts = W.peaceOptions(st, war.id);
  assert.equal(opts.territoryChoice, false);
  const res = W.makePeace(st, war.id, { territory: [] });
  assert.equal(res.ok, true);
  assert.deepEqual([...res.ceded], ["TUR-1", "TUR-2", "TUR-3"]);
  assert.equal(st.warSpoils, -3);
});

test("kazanan oyuncu hangi bölgeleri alacağını seçer", () => {
  const st = state();
  const war = declare(st);
  war.front = 95;
  war.occupied = ["DEU-1", "DEU-2"];
  st.day += W.WAR_CFG.PEACE_MIN_DAYS;
  assert.equal(W.peaceOptions(st, war.id).territoryChoice, true);
  const res = W.makePeace(st, war.id, { territory: ["DEU-2"] });
  assert.deepEqual([...res.ceded], ["DEU-2"]);
});

// ---- Madde 43: toparlanma 0 gün, bölge adları -------------------------------

test("toparlanma 0 gün seçilince 0 gün uygulanır", () => {
  assert.equal(W.recoveryDaysOf(0), 0);
  assert.equal(W.recoveryDaysOf("0"), 0);
  assert.equal(W.recoveryDaysOf(""), W.WAR_CFG.RECOVERY_DAYS);
  assert.equal(W.recoveryDaysOf(undefined), W.WAR_CFG.RECOVERY_DAYS);
  assert.equal(W.recoveryDaysOf(999), 180);
  const st = state();
  const war = declare(st);
  war.front = 80;
  st.day += W.WAR_CFG.PEACE_MIN_DAYS;
  const res = W.makePeace(st, war.id, { recoveryDays: "0" });
  assert.equal(res.terms.recoveryDays, 0);
  assert.equal(W.recoveryRemaining(st), 0);
});

test("işgal bölgeleri adıyla yazılır (iç kod değil)", () => {
  const st = state();
  assert.equal(W.territoryName(st, "TUR-1"), "Trakya");
  assert.equal(W.territoryName(st, "DEU-3"), "Saksonya");
  assert.doesNotMatch(W.territoryName(st, "USA-2"), /USA-/);
  // Adı olmayan ülke ya da bölge: ülke adı ve sıra.
  assert.match(W.territoryName(st, "TUR-9"), /9\. bölge/);
  data.i18n = { getLang: () => "en" };
  try {
    assert.equal(W.territoryName(st, "TUR-1"), "Thrace");
    assert.match(W.territoryName(st, "JPN-7"), /region 7/);
  } finally {
    delete data.i18n;
  }
});

// ---- Madde 11 ve Ö3: cephe uçta ---------------------------------------------

function pinFront(war, value) {
  // Cephe kayması günlük güç farkından gelir; testte uçta tutmak için
  // savaşın talihi zorlanır.
  war.luck = value >= 50 ? 50 : 0.02;
}

test("cephe uca dayanınca rakip teklif eder, 10 günde teslimiyet olayı", () => {
  const st = state();
  const war = declare(st);
  pinFront(war, 100);
  let offerDay = null;
  let endDay = null;
  for (let i = 0; i < 80 && endDay === null; i += 1) {
    st.day += 1;
    const { events } = W.tickWar(st, () => 0.5, st.day);
    const ev = events.find((e) => e.warId === war.id);
    if (ev?.offerNew) offerDay = st.day;
    if (ev?.edgeEnd) endDay = st.day;
  }
  assert.ok(offerDay !== null, "teklif geldi");
  assert.ok(Number.isFinite(war.edgeSince));
  assert.equal(war.offer.playerWinning, true);
  assert.equal(war.offer.from, "DEU");
  assert.equal(endDay - war.edgeSince, W.WAR_CFG.EDGE_DAYS);
  assert.ok(endDay - offerDay <= W.WAR_CFG.EDGE_DAYS);
});

test("cephe ortaya dönünce uç sayacı ve teklif sıfırlanır", () => {
  const st = state();
  const war = declare(st);
  war.front = 97;
  st.day += 1;
  W.tickWar(st, () => 0.5, st.day);
  assert.ok(war.offer, "uçta teklif var");
  // Kayma sonrası cephe 15–85 arasındaysa sıfırlanır.
  war.luck = 1;
  war.front = 50;
  st.day += 1;
  W.tickWar(st, () => 0.5, st.day);
  assert.ok(war.front > 15 && war.front < 85, `cephe ${war.front}`);
  assert.equal(war.edgeSince, null);
  assert.equal(war.offer, null);
});

function offerState(winning) {
  const st = state();
  const war = declare(st);
  war.sides.TUR.spent = 2000;
  war.sides.DEU.spent = 2000;
  war.front = winning ? 98 : 2;
  war.occupied = winning ? ["DEU-1", "DEU-2"] : ["TUR-1"];
  st.day += 1;
  // Kaymayı durdur: iki taraf eşit talihle değil, cephe yeniden uca konur.
  W.tickWar(st, () => 0.5, st.day);
  war.front = winning ? 98 : 2;
  if (!war.offer) {
    war.edgeSince = null;
    st.day += 1;
    W.tickWar(st, () => 0.5, st.day);
    war.front = winning ? 98 : 2;
  }
  assert.ok(war.offer, "teklif kuruldu");
  return { st, war };
}

test("teklifi kabul et: tazminat ve bütün işgal edilen toprak", () => {
  const { st, war } = offerState(true);
  const due = war.offer.reparations;
  const before = st.money;
  const res = W.acceptOffer(st, war.id);
  assert.equal(res.ok, true);
  assert.equal(war.phase, "ended");
  assert.equal(war.result, "peace");
  assert.equal(st.money - before, due);
  assert.ok(res.ceded.length >= 1);
  assert.equal(war.offer, null);
});

test("kaybederken rakibin şartı kabul edilince oyuncu öder", () => {
  const { st, war } = offerState(false);
  assert.equal(war.offer.playerWinning, false);
  const due = war.offer.reparations;
  const before = st.money;
  W.acceptOffer(st, war.id);
  assert.equal(before - st.money, due);
  assert.ok(war.ceded.includes("TUR-1"));
});

test("pazarlık tutarsa %25 lehine imzalanır, tutmazsa teklif çekilir", () => {
  const win = offerState(true);
  const base = win.war.offer.reparations;
  const m0 = win.st.money;
  const ok = W.haggleOffer(win.st, win.war.id, () => 0.1);
  assert.equal(ok.accepted, true);
  assert.equal(win.st.money - m0, Math.round(base * 1.25));

  const lose = offerState(false);
  const due = lose.war.offer.reparations;
  const m1 = lose.st.money;
  W.haggleOffer(lose.st, lose.war.id, () => 0.1);
  assert.equal(m1 - lose.st.money, Math.round(due * 0.75));

  const fail = offerState(true);
  const res = W.haggleOffer(fail.st, fail.war.id, () => 0.9);
  assert.equal(res.ok, true);
  assert.equal(res.accepted, false);
  assert.equal(fail.war.phase, "active");
  assert.equal(fail.war.offer, null);
  // Aynı uçta yeni teklif gelmez.
  fail.st.day += 1;
  W.tickWar(fail.st, () => 0.5, fail.st.day);
  assert.equal(fail.war.offer, null);
});

test("teklifi reddet: savaş sürer", () => {
  const { st, war } = offerState(true);
  assert.equal(W.rejectOffer(st, war.id).ok, true);
  assert.equal(war.phase, "active");
  assert.equal(war.offer, null);
  assert.equal(W.acceptOffer(st, war.id).ok, false);
});

test("kayıttan gelen şişirilmiş teklif adil tutarın %25 üstüne çıkmaz", () => {
  const { st, war } = offerState(true);
  war.offer.reparations = 1e12;
  W.normalizeState(st);
  const cap = Math.round(W.peaceReparations(st, war, "TUR") * 1.25);
  const before = st.money;
  W.acceptOffer(st, war.id);
  assert.equal(st.money - before, cap);
});

// ---- Kayıt uyumu ---------------------------------------------------------

test("eski kayıttaki savaş uç sayacı ve teklifsiz açılır; bozuk teklif silinir", () => {
  const st = state();
  const war = declare(st);
  delete war.edgeSince;
  delete war.offer;
  delete war.offerClosed;
  W.normalizeState(st);
  assert.equal(war.edgeSince, null);
  assert.equal(war.offer, null);
  assert.equal(war.offerClosed, false);
  war.offer = { winner: "XXX", reparations: "çok" };
  W.normalizeState(st);
  assert.equal(war.offer, null);
  war.offer = "bozuk";
  W.normalizeState(st);
  assert.equal(war.offer, null);
  // Eski kayıtta süren savaş günlük tura devam eder.
  st.day += 1;
  assert.doesNotThrow(() => W.tickWar(st, () => 0.5, st.day));
});

// ---- Madde 45: ateşkeste akın yok ---------------------------------------------

test("ateşkes sürerken akın yapılamaz", () => {
  const st = state();
  const war = declare(st);
  war.front = 80;
  st.day += W.WAR_CFG.PEACE_MIN_DAYS;
  W.makePeace(st, war.id, {});
  st.day += 6;
  const rel = st.diplomacy[0];
  assert.ok(W.raidTruce(st, rel) > 0);
  assert.equal(W.canAttack(st, rel, st.day), false);
  assert.equal(W.resolveAttack(st, st.rivals[0], rel, st.day), null);
  st.day += W.WAR_CFG.CEASEFIRE_DAYS;
  assert.equal(W.raidTruce(st, rel), 0);
  assert.equal(W.canAttack(st, rel, st.day), true);
});

// ---- Madde 46: savaş raporu -------------------------------------------------

test("ganimet tavandayken rapor gelire yansıyan bölgeyi ayrıca yazar", () => {
  const st = state();
  st.warSpoils = 5;
  const war = declare(st);
  war.front = 90;
  war.occupied = ["DEU-1", "DEU-2"];
  st.day += W.WAR_CFG.PEACE_MIN_DAYS;
  W.makePeace(st, war.id, { territory: ["DEU-1", "DEU-2"] });
  assert.equal(war.report.territory, 2);
  assert.equal(war.report.spoils, 0);
  const st2 = state();
  const war2 = declare(st2);
  war2.front = 90;
  war2.occupied = ["DEU-1"];
  st2.day += W.WAR_CFG.PEACE_MIN_DAYS;
  W.makePeace(st2, war2.id, { territory: ["DEU-1"] });
  assert.equal(war2.report.spoils, 1);
});

// ---- Madde 12: rakibin tohumu ------------------------------------------------

function armyWith(random) {
  const fakeMath = Object.create(Math);
  fakeMath.random = random;
  return load(
    [
      "src/data/world.js",
      "src/core/game-config.js",
      "src/core/world-military.js",
      "src/core/war.js",
      "src/core/army.js",
    ],
    { Math: fakeMath },
  ).army;
}

test("rakibin tohumu oyun başında rastgele, kayıttaki tohum korunur", () => {
  const mk = () => ({ countryId: "japonya", money: 1000, day: 1, rivals: [] });
  const a = armyWith(() => 0.1);
  const b = armyWith(() => 0.7);
  const s1 = mk();
  const s2 = mk();
  a.normalizeState(s1);
  b.normalizeState(s2);
  assert.notEqual(s1.army.seed, s2.army.seed, "aynı başlangıç, farklı tohum");
  // Eski kayıt: tohum değişmez, yeni çekiliş yapılmaz.
  const saved = { ...mk(), army: { seed: 231952850 } };
  let draws = 0;
  const c = armyWith(() => {
    draws += 1;
    return 0.3;
  });
  c.normalizeState(saved);
  assert.equal(saved.army.seed, 231952850);
  assert.equal(draws, 0);
});

// ---- Tam oyun: eski kayıt ve oyun döngüsü ---------------------------------

const { createSimulation } = require("../helpers/simulate.js");
const G = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("eski kayıt: süren savaş yeni alanlarsız açılır, tohum korunur, cephe uçta biter", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 3 });
  sim.run(
    `state.money += 100000; ${G}.war.declareWar(state, "almanya", Math.random, state.day, { approved: true });`,
  );
  const saved = JSON.parse(sim.read("buildSavePayload()"));
  const war = saved.state.wars[0];
  delete war.edgeSince;
  delete war.offer;
  delete war.offerClosed;
  saved.state.army.seed = 223436136;
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.equal(sim.read("state.army.seed"), 223436136);
  assert.equal(sim.read("state.wars[0].phase"), "active");
  assert.equal(sim.read("state.wars[0].offer"), null);
  // Rakip ezici: cephe uca dayanır, teklif gelir, en geç 10 gün sonra biter.
  sim.run("state.wars[0].luck = 0.02;");
  let ended = null;
  for (let i = 0; i < 60 && ended === null; i += 1) {
    if (sim.read("Boolean(currentEvent)")) sim.run("resolveEvent(0);");
    sim.run("advanceDay();");
    if (sim.read("state.wars[0].phase") === "ended") ended = i + 1;
  }
  const w = json(
    sim,
    "(({ result, winner, edgeSince, endedDay, report }) => ({ result, winner, edgeSince, endedDay, report }))(state.wars[0])",
  );
  assert.ok(ended !== null, "savaş bitti");
  assert.equal(w.result, "surrender");
  assert.equal(w.winner, "DEU");
  assert.equal(w.edgeSince, null);
  const titles = json(sim, "state.chronicle.map((c) => c.title)").join(" | ");
  assert.match(titles, /barış şartını bildirdi/);
  assert.match(titles, /teslimiyet imzalandı/);
  assert.ok(Number.isFinite(w.report.stability));
});

test("savaş ilanı kroniği 'İlan bedeli' der, ilanda ve ambargoda başarı sesi yok", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 3 });
  sim.run(
    `state.money += 100000; warIntelTarget = "almanya"; coarsePointer = () => false; confirmDeclareWar();`,
  );
  const last = json(sim, "state.chronicle.at(-1)");
  assert.match(last.detail, /^İlan bedeli: −/);
  const src = fs.readFileSync(path.join(root, "src/app/actions.js"), "utf8");
  const body = (start, end) => src.slice(src.indexOf(start), src.indexOf(end));
  const declare = body("function confirmDeclareWar()", "function openPeace(");
  assert.match(declare, /playSfx\("war"\)/);
  assert.doesNotMatch(declare, /playSfx\("achievement"\)/);
  const sanction = body('action === "sanction"', 'action === "ambassador"');
  assert.doesNotMatch(sanction, /playSfx\("achievement"\)/);
});

test("teslimiyetten sonraki istikrar değişimi rapora işlenir", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run(
    "window.__w = { stabilityStart: 70, report: { stability: -2, shown: false } }; state.stability = 60; refreshWarReport(window.__w);",
  );
  assert.equal(sim.read("window.__w.report.stability"), -10);
  // Gösterilmiş rapor değişmez.
  sim.run(
    "window.__w.report.shown = true; state.stability = 50; refreshWarReport(window.__w);",
  );
  assert.equal(sim.read("window.__w.report.stability"), -10);
});
