"use strict";

// 0.0.0-a24 — aşama 24: savaş, diplomasi ve maden içeriği. Haftalık duruş
// (Ö4), koalisyonun savaşta karşılığı (Ö5), savaş hedefi (Ö8), ortaktan
// özel sipariş (Ö17), madende verim yükseltme ve derin yatak (Ö47), ortakla
// uzun vadeli ürün sözleşmesi (Ö49) ve eski kayıtların açılması.

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const vm = require("node:vm");
const { createSimulation } = require("../helpers/simulate.js");

const root = path.join(__dirname, "../..");
// vm bağlamındaki nesneler başka bir realm'dan gelir: deepEqual için düz kopya.
const plain = (v) => JSON.parse(JSON.stringify(v));

function load(files) {
  const ctx = { console, Math, Date, JSON, globalThis: null };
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
  "src/core/diplomacy.js",
  "src/core/goods.js",
]);
const W = data.war;
const M = data.worldMil;
const G = data.goods;

function state(extra = {}) {
  const st = {
    day: 10,
    countryId: "turkiye",
    difficulty: "normal",
    money: 50000,
    stability: 80,
    industry: 20,
    power: 10,
    farms: 10,
    labs: 5,
    tech: 10,
    rivals: [
      { id: "almanya", name: "Almanya", stability: 70, money: 5000 },
      { id: "japonya", name: "Japonya", stability: 70, money: 5000 },
      { id: "abd", name: "ABD", stability: 70, money: 5000 },
    ],
    diplomacy: [
      { countryId: "almanya", relation: 50, trade: false, pact: false },
      { countryId: "japonya", relation: 50, trade: false, pact: false },
      { countryId: "abd", relation: 50, trade: false, pact: false },
    ],
    wars: [],
    warRecovery: {},
    ...extra,
  };
  M.ensure(st);
  M.ensureWorld(st);
  return st;
}

function declare(st, goal) {
  const res = W.declareWar(st, "almanya", () => 0.5, st.day, {
    approved: true,
    ...(goal ? { goal } : {}),
  });
  assert.equal(res.ok, true, JSON.stringify(res));
  return st.wars.at(-1);
}

// Aynı başlangıçtan aynı zarlarla n gün savaş: [savaş, oyuncu tarafı].
function fight(stance, days = 20) {
  const st = state();
  const war = declare(st);
  if (stance && stance !== "balanced")
    assert.equal(W.setStance(st, war.id, stance).ok, true);
  let seed = 7;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const front0 = war.front;
  for (let i = 0; i < days; i += 1) {
    st.day += 1;
    st.money = 1e9;
    W.tickWar(st, rng, st.day);
  }
  return { war, me: war.sides.TUR, foe: war.sides.DEU, front0, st };
}

// ---- Ö4: duruş -------------------------------------------------------------

test("duruş: ilk seçim hemen, sonra 7 günde bir; bilinmeyen duruş reddedilir", () => {
  const st = state();
  const war = declare(st);
  assert.equal(W.stanceWait(st, war.id), 0);
  assert.equal(W.setStance(st, war.id, "nope").error, "bad-stance");
  assert.equal(W.setStance(st, war.id, "balanced").error, "same");
  assert.equal(W.setStance(st, war.id, "offense").ok, true);
  assert.equal(war.stance, "offense");
  st.day += 3;
  const again = W.setStance(st, war.id, "defense");
  assert.equal(again.ok, false);
  assert.equal(again.error, "wait");
  assert.equal(again.days, 4);
  st.day += 4;
  assert.equal(W.setStance(st, war.id, "defense").ok, true);
  assert.equal(war.stanceChanges, 2);
});

test("duruş: dengeli bugünkü formül, taarruz kaybı ve gideri artırır, savunma kaybı azaltır", () => {
  const base = fight(null);
  const bal = fight("balanced");
  assert.equal(base.me.casualties, bal.me.casualties);
  const off = fight("offense");
  const def = fight("defense");
  assert.ok(
    off.me.casualties > base.me.casualties * 1.15,
    `${off.me.casualties} / ${base.me.casualties}`,
  );
  assert.ok(off.me.spent > base.me.spent * 1.2);
  assert.ok(
    off.foe.casualties > base.foe.casualties,
    "taarruz düşmanı da yorar",
  );
  assert.ok(def.me.casualties < base.me.casualties * 0.85);
});

test("duruş: oyalama cepheyi yavaşlatır, iki tarafın kaybını azaltır, morali eritir", () => {
  const base = fight(null, 15);
  const del = fight("delay", 15);
  assert.ok(
    Math.abs(del.war.front - del.front0) <
      Math.abs(base.war.front - base.front0) * 0.6,
  );
  assert.ok(del.me.casualties < base.me.casualties * 0.75);
  assert.ok(del.foe.casualties < base.foe.casualties * 0.75);
});

test("duruş: rakibin ilan ettiği savaşta da oyuncu seçebilir, rakip hep dengeli", () => {
  const st = state();
  st.diplomacy[0].relation = 5;
  const res = W.rivalDeclaresWar(st, "almanya", () => 0.5, st.day);
  assert.equal(res.ok, true);
  assert.equal(W.setStance(st, res.war.id, "defense").ok, true);
  assert.equal(W.STANCES.balanced.power, 1);
});

// ---- Ö8: savaş hedefi -------------------------------------------------------

test("hedef: bilinmeyen hedefle ilan olmaz; hedefe göre ilişki kaybı", () => {
  const st = state();
  const bad = W.declareWar(st, "almanya", () => 0.5, st.day, {
    approved: true,
    goal: "harita",
  });
  assert.equal(bad.error, "bad-goal");
  const a = state();
  declare(a, "surrender");
  assert.equal(a.diplomacy[0].relation, 0);
  const b = state();
  b.diplomacy[0].relation = 80;
  declare(b, "territory");
  assert.equal(b.diplomacy[0].relation, 35);
  const c = state();
  c.diplomacy[0].relation = 80;
  declare(c);
  assert.equal(c.diplomacy[0].relation, 40, "hedefsiz: bugünkü −40");
});

test("hedef: barışta azami tazminat ve bölge sınırı; teslimiyet tazminatı", () => {
  const run = (goal) => {
    const st = state();
    const war = declare(st, goal);
    war.sides.TUR.spent = 4000;
    war.front = 90;
    war.occupied = ["DEU-1", "DEU-2", "DEU-3", "DEU-4"];
    st.day += W.WAR_CFG.PEACE_MIN_DAYS;
    return { st, war, opts: W.peaceOptions(st, war.id) };
  };
  const raw = Math.round(4000 * 1.2 + 200);
  const legacy = run(null);
  assert.equal(legacy.opts.maxReparations, raw);
  assert.equal(legacy.opts.landCap, Infinity);
  assert.equal(
    W.surrenderReparations(legacy.st, legacy.war, "TUR"),
    Math.round(raw * 1.25),
  );
  const rep = run("reparations");
  assert.equal(rep.opts.maxReparations, raw);
  assert.equal(rep.opts.landCap, 1);
  const land = run("territory");
  assert.equal(land.opts.maxReparations, Math.round(raw * 0.5));
  assert.equal(land.opts.landCap, 4);
  assert.equal(
    W.surrenderReparations(land.st, land.war, "TUR"),
    Math.round(raw * 0.625),
  );
  const sur = run("surrender");
  assert.equal(sur.opts.maxReparations, Math.round(raw * 0.6));
  assert.equal(sur.opts.landCap, 2);
  assert.equal(
    W.surrenderReparations(sur.st, sur.war, "TUR"),
    Math.round(raw * 1.6),
  );
  // makePeace sınırı uygular (180 günlük kendiliğinden barış da bu yoldan).
  const res = W.makePeace(rep.st, rep.war.id, {
    reparations: Number.MAX_SAFE_INTEGER,
    territory: [...rep.war.occupied],
  });
  assert.equal(res.ok, true);
  assert.deepEqual(plain(res.ceded), ["DEU-1"]);
  assert.equal(res.reparations, raw);
});

test("hedef: kaybeden oyuncu ve rakibin teklifi; bölge hedefi ek gelir, teslimiyet istikrar verir", () => {
  // Oyuncu kaybederken hedef bir şey değiştirmez.
  const st = state();
  const war = declare(st, "territory");
  war.sides.DEU.spent = 3000;
  war.front = 10;
  war.occupied = ["TUR-1", "TUR-2"];
  st.day += W.WAR_CFG.PEACE_MIN_DAYS;
  const opts = W.peaceOptions(st, war.id);
  assert.equal(opts.reparationsDue, Math.round(3000 * 0.8 + 200));
  // Toprak hedefi: 2 bölge → ganimet +3.
  const a = state();
  const wa = declare(a, "territory");
  wa.front = 92;
  wa.occupied = ["DEU-1", "DEU-2"];
  a.day += W.WAR_CFG.PEACE_MIN_DAYS;
  W.makePeace(a, wa.id, { territory: ["DEU-1", "DEU-2"] });
  assert.equal(a.warSpoils, 3);
  // Teslimiyet hedefi: rakip teslim olunca istikrar +4, bütün bölgeler.
  const b = state();
  const wb = declare(b, "surrender");
  wb.front = 95;
  wb.occupied = ["DEU-1", "DEU-2", "DEU-3"];
  const before = b.stability;
  const res = W.surrender(b, wb.id, "almanya");
  assert.equal(res.ok, true);
  assert.equal(res.ceded.length, 3);
  assert.equal(b.stability, Math.min(100, before + 4));
  // Rakibin uçtaki teklifi hedefin bölge sınırına uyar.
  const c = state();
  const wc = declare(c, "reparations");
  wc.occupied = ["DEU-1", "DEU-2", "DEU-3"];
  wc.front = 97;
  const rngHigh = () => 0.99;
  c.day += 1;
  W.tickWar(c, rngHigh, c.day);
  if (wc.offer) assert.ok(wc.offer.territory.length <= 1);
});

test("hedef: tepki çarpanı saldırganın öteki ülkelerle ilişkisini daha çok eritir", () => {
  const drop = (goal) => {
    const st = state();
    declare(st, goal);
    const before = st.diplomacy[1].relation;
    st.day += 1;
    W.tickWar(st, () => 0.5, st.day);
    return before - st.diplomacy[1].relation;
  };
  const base = drop("reparations");
  assert.ok(Math.abs(drop("territory") - base * 1.3) < 1e-9);
  assert.ok(Math.abs(drop("surrender") - base * 1.5) < 1e-9);
});

// ---- Ö5: koalisyon ----------------------------------------------------------

test("koalisyon: ilandan önce kurulmuşsa üyeler savunana asker yollar (%50 tavan)", () => {
  const none = state();
  const w0 = declare(none);
  const base = w0.sides.DEU.ground + w0.sides.DEU.air + w0.sides.DEU.navy;
  assert.deepEqual(plain(w0.coalition), []);

  const st = state({
    coalition: { since: 5, members: ["almanya", "japonya", "abd"] },
  });
  const war = declare(st);
  const def = war.sides.DEU.ground + war.sides.DEU.air + war.sides.DEU.navy;
  const sent = war.coalition.reduce((a, c) => a + c.troops, 0);
  assert.ok(sent > 0);
  assert.ok(
    war.coalition.every((c) => c.countryId !== "almanya"),
    "hedef kendine asker yollamaz",
  );
  assert.ok(Math.abs(def - base - sent) <= 3);
  assert.ok(sent <= base * W.COALITION_CAP + 3, `${sent} / ${base}`);

  // İlan günü kurulan koalisyon (ilk savaşı kuran) etkilemez.
  const fresh = state({
    coalition: { since: 10, members: ["japonya", "abd"] },
  });
  assert.deepEqual(plain(declare(fresh).coalition), []);
});

test("koalisyon: pencerenin şansı desteği sayar; rakibin ilanında koalisyon yok", () => {
  const bare = state();
  const withC = state({
    coalition: { since: 1, members: ["japonya", "abd"] },
  });
  const a = W.intel(bare, "almanya", () => 0.5);
  const b = W.intel(withC, "almanya", () => 0.5);
  assert.ok(b.coalition.length > 0);
  assert.ok(b.winChance <= a.winChance);
  const st = state({ coalition: { since: 1, members: ["japonya", "abd"] } });
  const res = W.rivalDeclaresWar(st, "almanya", () => 0.5, st.day);
  assert.equal(res.ok, true);
  assert.deepEqual(plain(res.war.coalition), []);
});

test("koalisyon ambargosu: oyuncu saldırırken üyeler ürün satmaz ve almaz", () => {
  const st = state({
    coalition: { since: 1, members: ["japonya", "abd"] },
  });
  G.ensure(st);
  st.goods.rivals.japonya.wheat = 500;
  assert.notEqual(G.offerFrom(st, "japonya", "wheat").reason, "coalition");
  declare(st);
  assert.equal(W.coalitionEmbargo(st, "japonya"), true);
  assert.equal(W.coalitionEmbargo(st, "almanya"), false);
  assert.equal(G.offerFrom(st, "japonya", "wheat").reason, "coalition");
});

test("eski savaş kaydı: duruş dengeli, hedef yok, koalisyon boş; bozuk alanlar temizlenir", () => {
  const st = state();
  const war = declare(st);
  delete war.stance;
  delete war.stanceDay;
  delete war.coalition;
  war.goal = "harita";
  st.wars.push({
    ...JSON.parse(JSON.stringify(war)),
    id: "war-x",
    stance: 7,
    coalition: [{ countryId: 3 }, null, { countryId: "abd", troops: "12" }],
  });
  W.normalizeState(st);
  assert.equal(st.wars[0].stance, "balanced");
  assert.equal(st.wars[0].stanceDay, null);
  assert.equal(st.wars[0].goal, null);
  assert.deepEqual(plain(st.wars[0].coalition), []);
  assert.deepEqual(plain(st.wars[1].coalition), [
    { countryId: "abd", name: "abd", troops: 12 },
  ]);
  st.day += 1;
  W.tickWar(st, () => 0.5, st.day);
});

// ---- Ö17 ve Ö49: ortakla ürün işleri ----------------------------------------

function partnerState(extra = {}) {
  const st = state({ day: 1100, ...extra });
  st.diplomacy[0] = {
    countryId: "almanya",
    relation: 70,
    trade: true,
    pact: true,
    alliance: true,
    trust: 70,
  };
  G.ensure(st);
  return st;
}

// Olay gelene dek (en çok max gün) günü ilerletir.
function untilEvent(st, kind, max = 400, rng = () => 0) {
  for (let i = 0; i < max; i += 1) {
    st.day += 1;
    const ev = G.partnerTick(st, rng).find((e) => e.kind === kind);
    if (ev) return ev;
  }
  return null;
}

function runTicks(st, days, rng = () => 0) {
  const out = [];
  for (let i = 0; i < days; i += 1) {
    st.day += 1;
    out.push(...G.partnerTick(st, rng));
  }
  return out;
}

test("özel sipariş: 1.096. günden önce yok; sonra müttefik ister, teslimde ödeme ve ilişki", () => {
  const early = partnerState({ day: 600 });
  assert.equal(
    runTicks(early, 400).filter((e) => e.kind === "order").length,
    0,
  );
  const st = partnerState();
  const ask = untilEvent(st, "order");
  assert.ok(ask, "sipariş geldi");
  const o = G.orderOf(st);
  assert.equal(o.countryId, "almanya");
  assert.equal(o.until - o.day, G.ORDER.DAYS);
  assert.equal(o.qty, Math.round(G.consumption("turkiye", o.good) * 20));
  st.goods.stock[o.good] = 0;
  assert.equal(G.deliverOrder(st).error, "stock");
  st.goods.stock[o.good] = o.qty + 3;
  const money = st.money;
  const rel = st.diplomacy[0].relation;
  const res = G.deliverOrder(st);
  assert.equal(res.ok, true);
  assert.equal(st.goods.stock[o.good], 3);
  assert.equal(st.money, money + o.pay);
  assert.equal(st.diplomacy[0].relation, rel + G.ORDER.REL_GAIN);
  assert.equal(st.diplomacy[0].trust, 75);
  assert.equal(G.orderOf(st), null);
  assert.equal(st.goods.orderStats.delivered, 1);
});

test("özel sipariş: ret ve cevapsızlık zorlukla ölçeklenir; savaşta düşer", () => {
  const cost = (difficulty, how) => {
    const st = partnerState({ difficulty });
    assert.ok(untilEvent(st, "order"));
    const rel = st.diplomacy[0].relation;
    if (how === "refuse") G.refuseOrder(st);
    else runTicks(st, G.ORDER.DAYS + 1);
    return rel - st.diplomacy[0].relation;
  };
  assert.equal(cost("easy", "refuse"), Math.round(4 * 0.7));
  assert.equal(cost("normal", "refuse"), 4);
  assert.equal(cost("hard", "refuse"), Math.round(4 * 1.3));
  assert.equal(cost("normal", "ignore"), 6);
  assert.equal(cost("hard", "ignore"), Math.round(6 * 1.3));
  const st = partnerState();
  untilEvent(st, "order");
  declare(st);
  const evs = runTicks(st, 1);
  assert.equal(evs[0]?.kind, "order-dropped");
  assert.equal(G.orderOf(st), null);
});

test("sözleşme: 731. günden önce öneri yok; satış teslimi sabit fiyatla, 6 teslimde biter", () => {
  const early = partnerState({ day: 300 });
  assert.equal(
    runTicks(early, 400).filter((e) => e.kind === "contract-offer").length,
    0,
  );
  const st = partnerState({ day: 800 });
  untilEvent(st, "contract-offer");
  const offer = G.contractOfferOf(st);
  assert.ok(offer, "öneri geldi");
  // Türkiye buğdayda fazlalı: satış.
  assert.equal(offer.side, "sell");
  assert.equal(offer.good, "wheat");
  assert.equal(G.acceptContract(st).ok, true);
  const c = G.contractOf(st);
  st.goods.prices.wheat *= 2; // fiyat değişse de sözleşme fiyatı sabit
  for (let k = 0; k < 6; k += 1) {
    st.goods.stock.wheat = c.qty + 10;
    const money = st.money;
    runTicks(st, 30);
    assert.equal(st.goods.stock.wheat, 10);
    assert.ok(Math.abs(st.money - money - c.qty * c.price) < 0.05);
  }
  assert.equal(G.contractOf(st), null);
  assert.equal(st.goods.contractStats.completed, 1);
  assert.equal(st.goods.contractStats.deliveries, 6);
});

test("sözleşme: iki eksik teslimde bozulur; kıtlıktaki üründe istikrar −1; bozmak zorlukla ölçeklenir", () => {
  const st = partnerState({ day: 800, difficulty: "hard" });
  untilEvent(st, "contract-offer");
  assert.equal(G.acceptContract(st).ok, true);
  const rel = st.diplomacy[0].relation;
  st.goods.stock.wheat = 0;
  st.goods.shortage.wheat = 2;
  const stab = st.stability;
  const evs = runTicks(st, 30);
  const short = evs.find((e) => e.kind === "contract-short");
  assert.ok(short);
  assert.equal(st.stability, stab - 1);
  assert.equal(st.diplomacy[0].relation, rel - Math.round(3 * 1.3));
  st.goods.stock.wheat = 0;
  const evs2 = runTicks(st, 30);
  const second = evs2.find((e) => e.kind === "contract-short");
  assert.ok(second.broken);
  assert.equal(second.broken.relation, Math.round(8 * 1.3));
  assert.equal(G.contractOf(st), null);
  assert.equal(st.goods.contractStats.broken, 1);
});

test("sözleşme: alım sözleşmesi açığı olan üründe, kıtlık zammı olmadan gelir", () => {
  // Japonya: hiçbir üründe fazlası yok → alım.
  const st = partnerState({ day: 800, countryId: "japonya" });
  st.diplomacy = st.diplomacy.filter((d) => d.countryId !== "japonya");
  st.rivals = st.rivals.filter((r) => r.id !== "japonya");
  G.normalizeState(st);
  untilEvent(st, "contract-offer");
  const offer = G.contractOfferOf(st);
  assert.ok(offer);
  assert.equal(offer.side, "buy");
  G.acceptContract(st);
  const c = G.contractOf(st);
  st.goods.stock[c.good] = 0;
  st.goods.shortage[c.good] = 3;
  const money = st.money;
  runTicks(st, 30);
  assert.equal(st.goods.stock[c.good], c.qty);
  assert.ok(Math.abs(money - st.money - c.qty * c.price) < 0.05);
  assert.ok(c.price < G.unitPrice(st, c.good));
  // Oyuncu bozar: ilişki −8, müttefik güveni −10.
  const rel = st.diplomacy[0].relation;
  const res = G.breakContract(st);
  assert.equal(res.ok, true);
  assert.equal(st.diplomacy[0].relation, rel - 8);
});

test("eski ürün kaydı: sipariş ve sözleşme alanları yok ya da bozuk → temiz", () => {
  const st = partnerState();
  st.goods = {
    stock: { wheat: 10 },
    order: { countryId: "mars", good: "wheat", qty: 10, pay: 5, until: 9 },
    contract: { countryId: "almanya", good: "gold", side: "sell" },
    contractOffer: "x",
    orderStats: { asked: -3, delivered: "2" },
  };
  G.normalizeState(st);
  assert.equal(st.goods.order, null);
  assert.equal(st.goods.contract, null);
  assert.equal(st.goods.contractOffer, null);
  assert.equal(st.goods.orderStats.asked, 0);
  assert.equal(st.goods.orderStats.delivered, 2);
  const ok = partnerState();
  ok.goods.order = {
    countryId: "almanya",
    good: "wheat",
    qty: 120,
    pay: 300,
    day: 1100,
    until: 1160,
  };
  G.normalizeState(ok);
  assert.equal(G.orderOf(ok).qty, 120);
});

// ---- Ö47: maden verimi ve derin yatak (oyunun kendisiyle) --------------------

const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const MN = "globalThis.YeniUfuklarData.mines";

function mineGame() {
  const sim = createSimulation({ days: 1, defeat: false }).sim;
  sim.run(`state.money = 1e7;
    const site = ${MN}.sitesOf(state.countryId)[0];
    const s = ${MN}.ensure(state);
    s.sites[site.id] = { status: "open", attempts: 1, left: 300, total: 300, stopped: 0, openedDay: 1 };
    globalThis.__site = site;`);
  return sim;
}

test("maden: verim yükseltme günlük geliri ×1,5 yapar, bedel 50 günlük gelir, bir kez", () => {
  const sim = mineGame();
  const before = Number(sim.read(`${MN}.dailyValue(state, __site)`));
  const cost = Number(sim.read(`${MN}.upgradeCost(state, __site)`));
  assert.ok(Math.abs(cost - before * 50) <= 1 || cost >= before * 50);
  const money = Number(sim.read("state.money"));
  const res = json(sim, `${MN}.upgrade(state, __site.id)`);
  assert.equal(res.ok, true);
  assert.equal(Number(sim.read("state.money")), money - cost);
  const after = Number(sim.read(`${MN}.dailyValue(state, __site)`));
  assert.ok(Math.abs(after - before * 1.5) < 0.02, `${after} / ${before}`);
  assert.equal(json(sim, `${MN}.upgrade(state, __site.id)`).error, "done");
  const snap = json(
    sim,
    `${MN}.snapshot(state).sites.find((x) => x.id === __site.id)`,
  );
  assert.equal(snap.upgraded, true);
  assert.equal(snap.canUpgrade, false);
});

test("maden: derin yatak Uzay çağından önce yok; sonra biten yatak bir kez %60 ömürle açılır", () => {
  const sim = mineGame();
  sim.run(
    `state.mines.sites[__site.id] = { status: "depleted", attempts: 1, left: 0, total: 300, stopped: 0, openedDay: 1, upgraded: true };`,
  );
  assert.equal(json(sim, `${MN}.startDeep(state, __site.id)`).error, "era");
  sim.run("state.day = 1100;");
  const start = json(sim, `${MN}.startDeep(state, __site.id)`);
  assert.equal(start.ok, true, JSON.stringify(start));
  assert.equal(start.days, 12);
  assert.equal(json(sim, `${MN}.startDeep(state, __site.id)`).error, "busy");
  sim.run("state.day = 1112;");
  const res = json(sim, `${MN}.tickDaily(state, () => 0.99)`);
  assert.equal(res.drill.kind, "deep");
  const s = json(sim, `state.mines.sites[__site.id]`);
  assert.equal(s.status, "open");
  assert.equal(s.deep, true);
  assert.equal(s.upgraded, false, "derin yatakta verim yeniden alınır");
  const life = Number(sim.read(`${MN}.deepLife(__site)`));
  assert.equal(life, Math.round(json(sim, "__site").life * 0.6));
  sim.run(`state.mines.sites[__site.id].status = "depleted";`);
  assert.equal(json(sim, `${MN}.startDeep(state, __site.id)`).error, "done");
  // Ömür boyu getiri bugünkü fiyatla bedelin ~2,5 katı.
  const cost = Number(sim.read(`${MN}.deepCost(state, __site)`));
  const daily = Number(sim.read(`${MN}.dailyValue(state, __site)`));
  assert.ok((daily * life) / cost > 1.5 && (daily * life) / cost < 4);
});

test("maden: eski kayıt (verim ve derin alanı yok) açılır, alanlar korunur", () => {
  const sim = mineGame();
  sim.run(
    `state.mines.sites[__site.id].upgraded = true; state.mines.drill = { siteId: __site.id, tier: "ileri", startDay: 1, endDay: 13, deep: true };`,
  );
  sim.run(`${MN}.normalizeState(state);`);
  assert.equal(json(sim, `state.mines.sites[__site.id].upgraded`), true);
  assert.equal(json(sim, `state.mines.drill.deep`), true);
  sim.run(
    `delete state.mines.sites[__site.id].upgraded; delete state.mines.drill; ${MN}.normalizeState(state);`,
  );
  assert.equal(json(sim, `state.mines.sites[__site.id].upgraded`), false);
  assert.equal(json(sim, `state.mines.sites[__site.id].deep`), false);
});

// ---- Kayıt: 0.93.0 kaydı (yeni alanlar yok) açılır ve oynanır ---------------

test("eski kayıt: aşama 24 alanları olmadan kaydedilmiş oyun açılır ve sürer", () => {
  const sim = createSimulation({ days: 1, defeat: false }).sim;
  sim.run(`state.day = 1100; state.money = 1e6;
    const D = globalThis.YeniUfuklarData;
    state.diplomacy[0].relation = 80; state.diplomacy[0].trade = true; state.diplomacy[0].alliance = true;
    D.war.declareWar(state, state.diplomacy[1].countryId, Math.random, state.day, { approved: true, goal: "territory" });
    D.war.setStance(state, state.wars.at(-1).id, "offense");`);
  for (let i = 0; i < 5; i += 1) sim.run("advanceDay(); currentEvent = null;");
  const raw = sim.read("buildSavePayload()");
  const payload = JSON.parse(raw);
  const strip = (st) => {
    for (const w of st.wars ?? []) {
      delete w.stance;
      delete w.stanceDay;
      delete w.stanceChanges;
      delete w.goal;
      delete w.coalition;
    }
    for (const k of [
      "order",
      "orderNext",
      "orderStats",
      "contract",
      "contractOffer",
      "contractNext",
      "contractStats",
    ])
      delete st.goods?.[k];
    for (const s of Object.values(st.mines?.sites ?? {})) {
      delete s.upgraded;
      delete s.deep;
    }
  };
  strip(payload.state);
  // 0.93.0 kaydı gibi yeniden imzalanır (oyunun kendi imzasıyla).
  const old = sim.read(
    `JSON.stringify(globalThis.YeniUfuklarData.saveIntegrity.signPayload(${JSON.stringify(payload)}))`,
  );
  const parsed = json(
    sim,
    `(() => { const p = parseSave(${JSON.stringify(old)}); return { ok: Boolean(p.saved), error: p.error || null }; })()`,
  );
  assert.equal(parsed.ok, true, JSON.stringify(parsed));
  sim.run(
    `(() => { const p = parseSave(${JSON.stringify(old)}); applyLoadedGame(p.saved); })();`,
  );
  for (let i = 0; i < 40; i += 1) sim.run("advanceDay(); currentEvent = null;");
  const w = json(sim, "state.wars.at(-1)");
  assert.ok(["balanced", "offense"].includes(w.stance));
  assert.ok(Array.isArray(w.coalition));
  assert.ok(json(sim, "state.goods.orderStats"));
  assert.ok(Number.isInteger(json(sim, "state.goods.orderNext")));
});

test("kayıt: süren sözleşme, sipariş, duruş, hedef ve maden verimi kaydedip açınca korunur", () => {
  const sim = createSimulation({ days: 1, defeat: false }).sim;
  sim.run(`state.day = 1100; state.money = 1e6;
    const D = globalThis.YeniUfuklarData;
    const other = state.diplomacy[0].countryId;
    state.diplomacy[0].relation = 80; state.diplomacy[0].trade = true;
    state.goods.order = { countryId: other, good: "wheat", qty: 120, pay: 400, day: 1100, until: 1160 };
    state.goods.contract = { countryId: other, good: "wheat", side: "sell", qty: 27, price: 1.4, start: 1090, next: 1120, end: 1270, done: 0, missed: 1 };
    const site = D.mines.sitesOf(state.countryId)[0];
    D.mines.ensure(state).sites[site.id] = { status: "open", attempts: 1, left: 200, total: 300, stopped: 0, openedDay: 1, upgraded: true };
    D.war.declareWar(state, state.diplomacy[1].countryId, Math.random, state.day, { approved: true, goal: "surrender" });
    D.war.setStance(state, state.wars.at(-1).id, "delay");
    globalThis.__site = site.id;`);
  const raw = sim.read("buildSavePayload()");
  sim.run(
    `(() => { const p = parseSave(${JSON.stringify(raw)}); applyLoadedGame(p.saved); })();`,
  );
  const back = json(
    sim,
    `({ order: state.goods.order, contract: state.goods.contract, war: { stance: state.wars.at(-1).stance, goal: state.wars.at(-1).goal }, up: state.mines.sites[__site].upgraded })`,
  );
  assert.equal(back.order.qty, 120);
  assert.equal(back.contract.missed, 1);
  assert.equal(back.contract.next, 1120);
  assert.deepEqual(back.war, { stance: "delay", goal: "surrender" });
  assert.equal(back.up, true);
});
