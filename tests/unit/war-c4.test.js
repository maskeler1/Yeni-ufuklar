"use strict";

// FAZ C4 — Savaş / Barış simülasyonu birim testleri:
// savaş öncesi istihbarat, savaş turu (kayıp·maliyet·moral·lojistik·cephe·
// uluslararası tepki), teslimiyet, barış şartları (tazminat·toprak·esir·
// toparlanma), otomatik asker devralmama, eski kayıt geçişi, uzun koşu.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/data/world.js",
  "src/core/world-military.js",
  "src/core/war.js",
];

function readProjectFile(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function loadData() {
  const context = vm.createContext({});
  for (const file of dataFiles) {
    vm.runInContext(readProjectFile(file), context, { filename: file });
  }
  return context.YeniUfuklarData;
}

const data = loadData();
const W = data.war;
const M = data.worldMil;

const plain = (value) => JSON.parse(JSON.stringify(value));

// FAZ C6 — izinsiz savaş ilanı reddedilir; testler açık onay kullanır.
const declareWarApproved = (state, countryId, rng, day) =>
  W.declareWar(state, countryId, rng, day, { approved: true });

function seeded(seed = 12345) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function freshState() {
  return {
    day: 1,
    countryId: "turkiye",
    money: 5000,
    energy: 300,
    stability: 60,
    power: 0,
    industry: 2,
    tech: 3,
    wars: [],
    warRecovery: {},
    intel: {},
    diplomacy: [
      {
        countryId: "abd",
        relation: 60,
        trade: false,
        pact: false,
        alliance: false,
      },
      {
        countryId: "almanya",
        relation: 45,
        trade: false,
        pact: false,
        alliance: false,
      },
      {
        countryId: "japonya",
        relation: 40,
        trade: false,
        pact: false,
        alliance: false,
      },
    ],
    rivals: [
      {
        id: "abd",
        shortName: "ABD",
        money: 900,
        stability: 78,
        power: 3,
        tech: 3,
        industry: 4,
      },
      {
        id: "almanya",
        shortName: "Almanya",
        money: 700,
        stability: 72,
        power: 3,
        tech: 5,
        industry: 5,
      },
      {
        id: "japonya",
        shortName: "Japonya",
        money: 750,
        stability: 75,
        power: 3,
        tech: 6,
        industry: 5,
      },
    ],
  };
}

function warReadyState() {
  const state = freshState();
  M.ensure(state);
  M.ensureWorld(state);
  return state;
}

// ---- Temel eşleme --------------------------------------------------------

test("isoFor ülke kimliğini ISO3'e eşler (DOM yokken sabit eşleşme)", () => {
  assert.equal(W.isoFor("turkiye"), "TUR");
  assert.equal(W.isoFor("abd"), "USA");
  assert.equal(W.isoFor("almanya"), "DEU");
  assert.equal(W.isoFor("japonya"), "JPN");
  assert.equal(W.isoFor("brezilya"), "BRA");
  assert.equal(W.isoFor("hindistan"), "IND");
  assert.equal(W.isoFor(null), null);
  assert.equal(W.isoFor("bilinmeyen"), null);
});

// ---- Savaş öncesi istihbarat ----------------------------------------------

test("intel tahmini kuvvet, güven aralığı ve kazanma şansı döner", () => {
  const state = warReadyState();
  const rng = seeded();
  const rep = W.intel(state, "abd", rng);
  assert.equal(rep.ok, true);
  assert.equal(rep.iso, "USA");
  assert.ok(rep.estimate.total > 0, "tahmini kuvvet pozitif");
  assert.ok(
    rep.estimate.ground + rep.estimate.air + rep.estimate.navy ===
      rep.estimate.total,
    "şubeler toplama eşit",
  );
  assert.ok(rep.low <= rep.estimate.total, "alt bant tahminin altında");
  assert.ok(rep.high >= rep.estimate.total, "üst bant tahminin üstünde");
  assert.ok(rep.confidence >= 0.3 && rep.confidence <= 0.9, "güven sınırlı");
  assert.ok(rep.winChance > 0 && rep.winChance < 1, "kazanma şansı0-1");
  assert.ok(["low", "medium", "high"].includes(rep.risk), "risk sınıfı");
  assert.ok(["strong", "adequate", "strained"].includes(rep.logistics));
  assert.equal(rep.source, "open");
  assert.equal(rep.hasSpyIntel, false);
  assert.equal(rep.cost.money, W.WAR_CFG.DECLARE_COST.money);
  assert.equal(rep.cost.energy, W.WAR_CFG.DECLARE_COST.energy);
});

test("intel aynı parametrelerle deterministik (rng sabitlenince)", () => {
  const a = W.intel(warReadyState(), "abd", seeded(7));
  const b = W.intel(warReadyState(), "abd", seeded(7));
  assert.deepEqual(plain(a.estimate), plain(b.estimate));
  assert.equal(a.winChance, b.winChance);
});

test("casus raporu varsa istihbarat güveni artar (C5 köprüsü)", () => {
  const state = warReadyState();
  const open = W.intel(state, "abd", seeded(3));
  state.intel.USA = {
    day: 1,
    money: 1,
    industry: 1,
    power: 1,
    labs: 1,
    tech: 1,
  };
  const spy = W.intel(state, "abd", seeded(3));
  assert.equal(open.hasSpyIntel, false);
  assert.equal(spy.hasSpyIntel, true);
  assert.equal(spy.source, "spy");
  assert.ok(spy.confidence > open.confidence, "casus raporu güveni artırır");
  // Güven arttıkça tahmin daha dar bantta kalır.
  assert.ok(
    spy.high - spy.low < open.high - open.low,
    "casus raporu belirsizliği daraltır",
  );
});

test("intel bilmeyen hedef için hata döner", () => {
  assert.equal(W.intel(null, "abd").ok, false);
  assert.equal(W.intel(freshState(), null).ok, false);
});

// ---- Savaş ilanı ----------------------------------------------------------

test("declareWar maliyet uygular, ilişkiyi çökertir ve savaş açar", () => {
  const state = warReadyState();
  const before = { money: state.money };
  const rel = state.diplomacy.find((d) => d.countryId === "abd");
  const relBefore = rel.relation;

  const res = declareWarApproved(state, "abd", seeded(1), state.day);
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(state.wars.length, 1);
  assert.equal(state.money, before.money - W.WAR_CFG.DECLARE_COST.money);
  assert.equal(
    W.WAR_CFG.DECLARE_COST.energy,
    undefined,
    "enerji bedeli kalktı",
  );
  assert.ok(rel.relation < relBefore, "ilişki düştü");
  assert.equal(rel.lastAttackDay, state.day, "bekleme süresi başladı");
  assert.equal(rel.trade, false, "ticaret kesildi");
  assert.equal(rel.pact, false, "pakt bozuldu");

  const war = state.wars[0];
  assert.equal(war.phase, "active");
  assert.equal(war.attacker.iso, "TUR");
  assert.equal(war.defender.iso, "USA");
  assert.equal(war.front, 50, "başlangıç cephe dengede");
  assert.ok(war.sides.TUR.ground > 0, "oyuncu cephe kuvveti var");
  assert.ok(war.sides.USA.ground > 0, "savunan cephe kuvveti var");
  // Cepheye COMMIT_SHARE kadar kuvvet sürülür.
  assert.ok(war.sides.TUR.initial < state.military.active);
  assert.ok(war.log.length > 0, "savaş günlüğü tutuluyor");
});

test("declareWar geçersiz durumları reddeder (onaylı)", () => {
  const ok = (st, id, rng, day) =>
    W.declareWar(st, id, rng, day, { approved: true });

  const self = freshState();
  assert.equal(ok(self, "turkiye").ok, false);

  const poor = freshState();
  poor.money = 10;
  assert.equal(ok(poor, "abd").error, "no-money");

  // Enerji kalktı: hazinesi yeten ülke enerjisi olmasa da savaş ilan eder.
  const noEnergy = warReadyState();
  delete noEnergy.energy;
  assert.equal(ok(noEnergy, "abd").ok, true);

  const atWar = warReadyState();
  ok(atWar, "abd", seeded(1), atWar.day);
  assert.equal(ok(atWar, "abd", seeded(1), atWar.day).error, "already-at-war");

  const many = warReadyState();
  ok(many, "abd", seeded(1), many.day);
  ok(many, "almanya", seeded(1), many.day);
  assert.equal(ok(many, "japonya", seeded(1), many.day).error, "too-many-wars");
  assert.equal(W.activeWars(many).length, W.WAR_CFG.MAX_ACTIVE_WARS);

  const ended = freshState();
  ended.ended = true;
  assert.equal(ok(ended, "abd").error, "ended");
});

test("FAZ C6 — izinsiz savaş ilanı REDDEDİLİR (onay yoksa etki yok)", () => {
  const state = warReadyState();
  const before = {
    money: state.money,
    energy: state.energy,
    wars: state.wars.length,
    relation: state.diplomacy.find((d) => d.countryId === "abd").relation,
  };

  //1) Hiç opts yok
  const r1 = W.declareWar(state, "abd", seeded(1), state.day);
  assert.equal(r1.ok, false);
  assert.equal(r1.error, "not-approved");
  assert.equal(r1.unauthorized, true);

  //2) approved:false
  const r2 = W.declareWar(state, "abd", seeded(1), state.day, {
    approved: false,
  });
  assert.equal(r2.ok, false);
  assert.equal(r2.error, "not-approved");

  //3) approved olmayan başka anahtar
  const r3 = W.declareWar(state, "abd", seeded(1), state.day, {
    confirm: true,
  });
  assert.equal(r3.ok, false);
  assert.equal(r3.error, "not-approved");

  // Hiçbir etki uygulanmadı
  assert.equal(state.money, before.money, "hazine değişmedi");
  assert.equal(state.energy, before.energy, "enerji değişmedi");
  assert.equal(state.wars.length, before.wars, "savaş açılmadı");
  assert.equal(
    state.diplomacy.find((d) => d.countryId === "abd").relation,
    before.relation,
    "ilişki değişmedi",
  );

  // Onaylı çağrı çalışır
  const r4 = W.declareWar(state, "abd", seeded(1), state.day, {
    approved: true,
  });
  assert.equal(r4.ok, true, JSON.stringify(r4));
  assert.equal(state.wars.length, before.wars + 1);
});

test("aynı ülkeyle ikinci savaş engellenir (warWith)", () => {
  const state = warReadyState();
  declareWarApproved(state, "abd", seeded(1), state.day);
  assert.ok(W.warWith(state, "abd"), "savaş bulundu");
  assert.ok(W.warWith(state, "USA"), "ISO ile de bulundu");
  assert.equal(W.warWith(state, "almanya"), null, "savaş olmayan ülke null");
});

// ---- Günlük savaş turu ----------------------------------------------------

test("tickWar günlük maliyet, kayıp, moral, lojistik ve cephe hareketi üretir", () => {
  const state = warReadyState();
  declareWarApproved(state, "abd", seeded(11), state.day);
  const war = state.wars[0];
  const moneyBefore = state.money;
  const side = war.sides.TUR;
  const enemy = war.sides.USA;
  const frontBefore = war.front;
  const casBefore = side.casualties;

  const rng = seeded(99);
  for (let i = 0; i < 10; i++) {
    state.day += 1;
    W.tickWar(state, rng, state.day);
  }

  assert.ok(state.money < moneyBefore, "savaş harcaması hazineyi düşürdü");
  assert.ok(side.spent > 0, "harcanan tutar kaydedildi");
  assert.ok(side.casualties > casBefore, "kayıp oluştu");
  assert.ok(side.ground + side.air + side.navy > 0, "kuvvet tamamen tükenmedi");
  assert.ok(side.morale <= 100 && side.morale >= 0, "moral sınırlı");
  assert.ok(side.logistics <= 100 && side.logistics >= 0, "lojistik sınırlı");
  assert.ok(enemy.casualties > 0, "savunan taraf da kayıp veriyor");
  assert.notEqual(war.front, frontBefore, "cephe hareket etti");
  assert.ok(war.front >= 0 && war.front <= 100, "cephe0-100");
  assert.ok(war.lastDay > war.startDay, "son gün güncellendi");
  assert.ok(war.log.length > 0, "günlük kaydı sürüyor");
});

test("tickWar ödeme yapamayınca lojistiği eritir", () => {
  const state = warReadyState();
  declareWarApproved(state, "abd", seeded(5), state.day);
  state.money = 0; // seferberlik sonrası hazine tamamen boş
  const war = state.wars[0];
  const side = war.sides.TUR;
  const start = side.logistics;
  for (let i = 0; i < 5; i++) {
    state.day += 1;
    W.tickWar(state, seeded(i + 1), state.day);
  }
  assert.ok(side.logistics < start, "ödeme yokken lojistik eridi");
  assert.ok(side.paidToday === false || side.logistics < start);
});

test("tickWar uluslararası tepki saldırganın ilişkilerini düşürür", () => {
  const state = warReadyState();
  declareWarApproved(state, "abd", seeded(2), state.day);
  const bystander = state.diplomacy.find((d) => d.countryId === "almanya");
  const before = bystander.relation;
  for (let i = 0; i < 10; i++) {
    state.day += 1;
    W.tickWar(state, seeded(i + 40), state.day);
  }
  assert.ok(
    bystander.relation < before,
    "tarafsız ülkenin ilişkisi eridi: " + before + "→" + bystander.relation,
  );
  // Tarafların ilişkisi tepki turunda ayrıca düşürülmez (onlar zaten savaşta).
  const foe = state.diplomacy.find((d) => d.countryId === "abd");
  assert.ok(foe.relation <= 60, "savaşan tarafın ilişkisi zaten düşük");
});

test("tickWar teslimiyet eşiğini bildirir", () => {
  const state = warReadyState();
  declareWarApproved(state, "abd", seeded(8), state.day);
  const war = state.wars[0];
  // Savunan kuvveti ve morali eşiğin altına çek.
  war.sides.USA.ground = 100;
  war.sides.USA.air = 10;
  war.sides.USA.navy = 5;
  war.sides.USA.initial = 100000;
  war.sides.USA.morale = 5;
  state.day += 1;
  const { events } = W.tickWar(state, seeded(4), state.day);
  assert.ok(events.length > 0, "olay döndü");
  assert.equal(events[0].dBreak, true, "savunan teslimiyet eşiğinde");
});

test("tickWar savaş yorgunluğunu bildirir", () => {
  const state = warReadyState();
  declareWarApproved(state, "abd", seeded(6), state.day);
  state.day = state.wars[0].startDay + W.WAR_CFG.MAX_DURATION + 1;
  const { events } = W.tickWar(state, seeded(6), state.day);
  assert.equal(events[0].weariness, true, "yorgunluk eşiği aşıldı");
});

test("uzun koşu kararlı:500 gün savaş, değerler sınırlı kalır", () => {
  const state = warReadyState();
  declareWarApproved(state, "abd", seeded(1), state.day);
  const war = state.wars[0];
  const rng = seeded(2024);
  for (let i = 0; i < 500; i++) {
    state.day += 1;
    W.tickWar(state, rng, state.day);
    if (war.phase !== "active") break;
  }
  const a = war.sides.TUR;
  const d = war.sides.USA;
  for (const s of [a, d]) {
    assert.ok(s.morale >= 0 && s.morale <= 100, "moral sınırlı");
    assert.ok(s.logistics >= 0 && s.logistics <= 100, "lojistik sınırlı");
    assert.ok(
      s.ground >= 0 && s.air >= 0 && s.navy >= 0,
      "kuvvet negatif değil",
    );
    assert.ok(Number.isFinite(s.casualties), "kayıp sonlu");
  }
  assert.ok(war.front >= 0 && war.front <= 100, "cephe sınırlı");
  assert.ok(state.money >= 0, "hazine negatife düşmedi");
});

// ---- Teslimiyet -----------------------------------------------------------

test("surrender ağır şartlar uygular ve asker devralmaz", () => {
  const state = warReadyState();
  declareWarApproved(state, "abd", seeded(3), state.day);
  const war = state.wars[0];
  const troopKeys = [
    "ground",
    "air",
    "navy",
    "active",
    "reserve",
    "paramilitary",
    "tanks",
    "aircraft",
    "ships",
  ];
  const troopPick = (m) => Object.fromEntries(troopKeys.map((k) => [k, m[k]]));
  const milBefore = troopPick(state.military);
  const enemyBefore = troopPick(war.sides.USA);

  const res = W.surrender(state, war.id, "turkiye", seeded(9));
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(res.noTroopTakeover, true, "asker devralınmadı sözleşmesi");
  assert.equal(war.phase, "ended");
  assert.equal(war.result, "surrender");
  assert.ok(res.terms.reparations > 0, "tazminat var");

  // Asker devralımı YOK: asker sayıları birebir değişmez.
  assert.deepEqual(
    troopPick(state.military),
    milBefore,
    "oyuncu ordusunun asker sayısı değişmedi",
  );
  assert.deepEqual(
    troopPick(war.sides.USA),
    enemyBefore,
    "savunan kuvveti devralınmadı",
  );
});

// ---- Barış ----------------------------------------------------------------

test("peaceOptions savaşın durumunu raporlar", () => {
  const state = warReadyState();
  declareWarApproved(state, "abd", seeded(4), state.day);
  const war = state.wars[0];
  state.day += 5;
  W.tickWar(state, seeded(12), state.day);

  const opts = W.peaceOptions(state, war.id);
  assert.equal(opts.ok, true);
  assert.equal(opts.warId, war.id);
  assert.equal(opts.isPlayerAttacker, true);
  assert.ok(opts.duration >= 5, "süre kaydedildi");
  assert.ok(Number.isFinite(opts.powHeld), "esir sayısı var");
  assert.ok(Number.isFinite(opts.powAgainst), "rakip esir sayısı var");
  assert.ok(Array.isArray(opts.occupied), "işgal listesi var");
  assert.ok(opts.maxReparations >= 0, "azami tazminat tanımlı");
  assert.ok(opts.sides.TUR && opts.sides.USA, "iki tarafın durumu da var");
  assert.ok(opts.sides.TUR.casualties >= 0);
  assert.equal(W.peaceOptions(state, "yok-boyle-bir-savas").ok, false);
});

test("makePeace tazminat, toprak, esir ve toparlanmayı uygular", () => {
  const state = warReadyState();
  declareWarApproved(state, "abd", seeded(5), state.day);
  const war = state.wars[0];
  // İşgal oluştur (cepheyi ilerlet).
  war.front = 80;
  state.day += 1;
  W.tickWar(state, seeded(15), state.day);
  const occupied = [...war.occupied];
  assert.ok(
    occupied.length > 0,
    "cephe ilerleyince işgal oluştu: " + occupied.length,
  );

  state.day += W.WAR_CFG.PEACE_MIN_DAYS; // 0.52.0: erken barış yok
  const maxRep = W.peaceOptions(state, war.id).maxReparations;
  const moneyBefore = state.money;
  const res = W.makePeace(state, war.id, {
    reparations: 400,
    territory: occupied,
    powExchange: true,
    recoveryDays: 25,
  });

  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(res.noTroopTakeover, true, "asker devralınmadı");
  // 0.52.0 — istenen 400, pencerede gösterilen azamiyle sınırlanır.
  const cap = Math.min(400, maxRep);
  assert.equal(res.reparations, cap, "tazminat azamiyle sınırlı işlendi");
  // Cephe80 → oyuncu kazanan tarafta: tazminat ALIR.
  assert.equal(state.money, moneyBefore + cap, "hazine kazanan tarafa yazıldı");
  assert.deepEqual(
    plain(res.ceded),
    plain(occupied),
    "topraklar tescil edildi",
  );
  assert.ok(war.ceded.length > 0, "savaş kaydında toprak var");
  assert.ok(war.occupied.length === 0, "işgal listesi temizlendi");
  assert.equal(war.phase, "ended");
  assert.equal(war.result, "peace");
  assert.ok(res.recoveryEndDay > state.day, "toparlanma günü belirlendi");
  assert.ok(state.warRecovery.TUR, "oyuncu toparlanmada");
  assert.ok(state.warRecovery.USA, "rakip toparlanmada");
  assert.equal(res.powReleased.TUR >= 0, true, "esir kaydı serbest bırakıldı");
  assert.equal(war.pow.TUR, 0, "esirler sıfırlandı (devralım yok)");
  assert.equal(war.pow.USA, 0);
});

test("makePeace toprakları yalnız işgal edilenlerle sınırlar", () => {
  const state = warReadyState();
  declareWarApproved(state, "abd", seeded(6), state.day);
  const war = state.wars[0];
  state.day += W.WAR_CFG.PEACE_MIN_DAYS; // 0.52.0: erken barış yok
  const res = W.makePeace(state, war.id, {
    reparations: 0,
    territory: ["USA-99"], // işgal edilmemiş
    powExchange: true,
    recoveryDays: 10,
  });
  assert.equal(res.ok, true);
  assert.deepEqual(
    plain(res.ceded),
    [],
    "işgal edilmemiş toprak tescil edilmez",
  );
});

test("toparlanma süresi gün ilerledikçe azalır ve biter", () => {
  const state = warReadyState();
  declareWarApproved(state, "abd", seeded(7), state.day);
  state.day += W.WAR_CFG.PEACE_MIN_DAYS;
  W.makePeace(state, state.wars[0].id, {
    reparations: 0,
    territory: [],
    powExchange: true,
    recoveryDays: 20,
  });
  assert.equal(W.inRecovery(state), true);
  assert.ok(W.recoveryRemaining(state) > 15, "kalan süre20'ye yakın");

  state.day += 10;
  assert.ok(W.recoveryRemaining(state) < 15, "süre azaldı");

  state.day += 15;
  assert.equal(W.inRecovery(state), false, "toparlanma bitti");
  assert.equal(W.recoveryRemaining(state), 0);
});

// ---- Kayıt uyumu ----------------------------------------------------------

test("normalizeState eski kaydı tamamlar, bozuk savaşları ayıklar", () => {
  const old = { day: 3, countryId: "turkiye" }; // v1/v2/v3 — savaş alanı yok
  W.normalizeState(old);
  assert.deepEqual(plain(old.wars), []);
  assert.deepEqual(plain(old.warRecovery), {});

  const dirty = {
    wars: [
      {
        id: "w1",
        attacker: { iso: "TUR" },
        defender: { iso: "USA" },
        sides: {},
        phase: "active",
      },
      null,
      "bozuk",
      { phase: "active" }, // id yok
      {
        id: "w2",
        attacker: { iso: "TUR" },
        defender: { iso: "DEU" },
        sides: {},
        phase: "ended",
      },
    ],
  };
  W.normalizeState(dirty);
  assert.equal(dirty.wars.length, 2, "yalnız yapısal olarak sağlam kayıtlar");
  assert.deepEqual(plain(dirty.warRecovery), {});
});

test("mevcut savaş API'si (akın) bozulmadı", () => {
  // FAZ A davranışları korunmalı.
  // 1. aşama: eski 40 enerjilik bedel paraya eklendi (150 + 25).
  assert.equal(data.war.ATTACK_COST.money, 175);
  assert.equal(data.war.ATTACK_COST.energy, undefined);
  assert.equal(data.war.COOLDOWN_DAYS, 5);
  assert.equal(
    data.war.militaryStrength({ power: 4, tech: 5, industry: 4 }),
    77,
  );
  const p = { money: 1000, energy: 100, stability: 60 };
  const r = { money: 900, stability: 70 };
  const rel = { relation: 60 };
  const out = data.war.resolveAttack(p, r, rel, 10, () => 0);
  assert.equal(out.success, true);
  assert.ok(out.gain > 0);
  assert.equal(p.money, 1000 - 175 + out.gain);
  assert.equal(rel.relation, 35);
});

test("kuvvet okuma dünya ordusundan ve rakip yedeğinden çalışır", () => {
  const state = warReadyState();
  const player = W.forcesOf(state, "TUR", "turkiye");
  assert.ok(player.isPlayer, "oyuncu tarafı");
  assert.ok(player.ground > 0 && player.air > 0);
  const usa = W.forcesOf(state, "USA", "abd");
  assert.equal(usa.isPlayer, false);
  assert.ok(usa.active > 0);

  // worldMil yoksa rakibin eski alanlarından türetilir.
  const bare = freshState();
  const fallback = W.forcesOf(bare, "USA", "abd");
  assert.ok(fallback.active > 0, "yedek kuvvet türetildi");
  assert.equal(fallback.isPlayer, false);
});
