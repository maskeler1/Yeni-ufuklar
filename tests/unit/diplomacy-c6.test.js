"use strict";

// FAZ C6 — Diplomasi birim testleri:
//6 ilişki seviyesi, işlem kapıları (tüm işlemler), izinsiz yardım/savaş
// ilanı YOK, günlük ilişki sürüklemesi, kayıt uyumu.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/core/i18n.js",
  "src/data/world.js",
  "src/core/world-military.js",
  "src/core/war.js",
  "src/core/diplomacy.js",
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
const D = data.diplomacy;
const W = data.war;

const plain = (value) => JSON.parse(JSON.stringify(value));

function seeded(seed = 99) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function freshState(relation = 40) {
  return {
    day: 1,
    countryId: "turkiye",
    money: 5000,
    energy: 300,
    food: 300,
    science: 50,
    ended: false,
    wars: [],
    warRecovery: {},
    diplomacy: [
      {
        countryId: "abd",
        relation,
        trade: false,
        pact: false,
        alliance: false,
      },
      {
        countryId: "almanya",
        relation: 80,
        trade: false,
        pact: true,
        alliance: false,
      },
      {
        countryId: "japonya",
        relation: 5,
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
        energy: 100,
        food: 100,
        stability: 70,
      },
      {
        id: "almanya",
        shortName: "Almanya",
        money: 700,
        energy: 80,
        food: 90,
        stability: 72,
      },
      {
        id: "japonya",
        shortName: "Japonya",
        money: 750,
        energy: 90,
        food: 95,
        stability: 75,
      },
    ],
  };
}

// ----6 seviye --------------------------------------------------------------

test("tam6 ilişki seviyesi tanımlı ve sıralı", () => {
  assert.equal(D.LEVELS.length, 6, "6 seviye");
  const mins = D.LEVELS.map((l) => l.min);
  for (let i = 1; i < mins.length; i++)
    assert.ok(mins[i] > mins[i - 1], "seviyeler artan");
  assert.deepEqual(plain(D.LEVELS.map((l) => l.id)), [
    "war",
    "hostile",
    "tense",
    "neutral",
    "friendly",
    "ally",
  ]);
});

test("ilişki skoru doğru seviyeye eşlenir (sınır dahil)", () => {
  const cases = [
    [0, "hostile"],
    [14, "hostile"],
    [15, "tense"],
    [34, "tense"],
    [35, "neutral"],
    [54, "neutral"],
    [55, "friendly"],
    [74, "friendly"],
    [75, "ally"],
    [100, "ally"],
  ];
  for (const [score, expected] of cases) {
    const st = freshState(score);
    assert.equal(
      D.levelOf(st, "abd").id,
      expected,
      `skor ${score} → ${expected}`,
    );
    assert.equal(
      D.levelIndex(st, "abd"),
      D.LEVELS.findIndex((l) => l.id === expected),
    );
  }
});

test("aktif savaş varsa seviye ne olursa olsun 'war'", () => {
  const st = freshState(90); // normalde müttefik
  W.declareWar(st, "abd", seeded(1), st.day, { approved: true });
  assert.equal(D.levelOf(st, "abd").id, "war");
  assert.equal(D.levelIndex(st, "abd"), 0);
  // Savaş bitince skora döner
  st.day += W.WAR_CFG.PEACE_MIN_DAYS; // 0.52.0: erken barış yok
  W.makePeace(st, st.wars[0].id, {
    reparations: 0,
    territory: [],
    powExchange: true,
    recoveryDays: 5,
  });
  assert.equal(D.levelOf(st, "abd").id, "ally");
});

test("seviye etiketleri i18n anahtarlarına bağlanır", () => {
  const st = freshState(40);
  const label = D.levelLabel(st, "abd");
  assert.equal(typeof label, "string");
  assert.ok(label.length > 0);
  // i18n yüklü olduğu için gerçek metin döner (anahtar değil).
  assert.notEqual(label, "dip.lvlNeutral");
  assert.equal(label, data.i18n.t("dip.lvlNeutral"));
});

// ---- İşlem kapıları -------------------------------------------------------

test("tüm işlemler operations() listesinde ve10 adet", () => {
  const st = freshState(60);
  const ops = D.operations(st, "abd");
  assert.equal(ops.length, 10, `işlem sayısı: ${ops.length}`);
  const actions = ops.map((o) => o.action);
  for (const need of [
    "trade",
    "pact",
    "alliance",
    "aid",
    "ambassador",
    "sanction",
    "normalize",
    "spy",
    "attack",
    "declare-war",
  ])
    assert.ok(actions.includes(need), `${need} listede`);
  for (const o of ops) {
    assert.equal(typeof o.ok, "boolean");
    assert.ok(o.key, `${o.action} i18n anahtarı var`);
  }
});

test("barışçıl işlemler seviyeyle kapılanır", () => {
  // Düşman (5): ticaret/pakt/yardım/büyükelçi kapalı
  const hostile = freshState(5);
  assert.equal(D.canOperate(hostile, "abd", "trade").ok, false);
  assert.equal(D.canOperate(hostile, "abd", "trade").error, "level");
  assert.equal(D.canOperate(hostile, "abd", "pact").ok, false);
  assert.equal(D.canOperate(hostile, "abd", "aid").ok, false);
  assert.equal(D.canOperate(hostile, "abd", "ambassador").ok, false);
  // Düşmanca işlemler açık
  assert.equal(D.canOperate(hostile, "abd", "spy").ok, true);
  assert.equal(D.canOperate(hostile, "abd", "attack").ok, true);
  assert.equal(D.canOperate(hostile, "abd", "declare-war").ok, true);

  // Nötr (40): ticaret/açık, yardım hâlâ kapalı (Dost gerekli)
  const neutral = freshState(40);
  assert.equal(D.canOperate(neutral, "abd", "trade").ok, true);
  assert.equal(D.canOperate(neutral, "abd", "pact").ok, true);
  assert.equal(D.canOperate(neutral, "abd", "ambassador").ok, true);
  assert.equal(D.canOperate(neutral, "abd", "aid").ok, false);
  assert.equal(D.canOperate(neutral, "abd", "alliance").ok, false);

  // Dost (60): yardım açık, ittifak pakt istiyor
  const friendly = freshState(60);
  friendly.diplomacy[0].pact = true;
  assert.equal(D.canOperate(friendly, "abd", "aid").ok, true);
  assert.equal(D.canOperate(friendly, "abd", "alliance").ok, true);

  // Dost ama paktsız → ittifak kapalı
  const noPact = freshState(60);
  assert.equal(D.canOperate(noPact, "abd", "alliance").error, "need-pact");
});

test("savaş halinde barışçıl işlemler kapalı, normalize açık", () => {
  const st = freshState(90);
  W.declareWar(st, "abd", seeded(2), st.day, { approved: true });
  assert.equal(D.canOperate(st, "abd", "trade").error, "at-war");
  assert.equal(D.canOperate(st, "abd", "aid").error, "at-war");
  assert.equal(D.canOperate(st, "abd", "ambassador").error, "at-war");
  assert.equal(D.canOperate(st, "abd", "spy").ok, true);
  assert.equal(D.canOperate(st, "abd", "normalize").ok, true);
});

test("müttefike ambargo yok, bozuk ilişki normalizasyonu", () => {
  const ally = freshState(85);
  ally.diplomacy[0].pact = true;
  ally.diplomacy[0].alliance = true;
  assert.equal(D.canOperate(ally, "abd", "sanction").error, "too-close");

  const good = freshState(70);
  assert.equal(D.canOperate(good, "abd", "normalize").error, "already-good");

  const bad = freshState(10);
  assert.equal(D.canOperate(bad, "abd", "normalize").ok, true);
});

test("oyun bittikten sonra hiçbir işlem yapılamaz", () => {
  const st = freshState(80);
  st.ended = true;
  for (const op of Object.keys(D.OPS))
    assert.equal(D.canOperate(st, "abd", op).ok, false, `${op} kapalı`);
});

// ---- İZİNSİZ YARDIM YOK ---------------------------------------------------

test("onaysız yardım REDDEDİLİR ve hiçbir etki uygulamaz", () => {
  const st = freshState(70); // Dost — kapı açık
  st.diplomacy[0].pact = true;
  const before = {
    money: st.money,
    energy: st.energy,
    food: st.food,
    relation: st.diplomacy[0].relation,
    rivalMoney: st.rivals[0].money,
  };

  const cases = [
    undefined,
    {},
    { approved: false },
    { confirm: true },
    { type: "money", tier: "large" }, // onay anahtarı yok
  ];
  for (const opts of cases) {
    const res = D.aid(st, "abd", opts);
    assert.equal(res.ok, false, `reddedildi: ${JSON.stringify(opts)}`);
    assert.equal(res.error, "not-approved");
    assert.equal(res.unauthorized, true, "yetkisiz işareti");
  }

  assert.equal(st.money, before.money, "hazine değişmedi");
  assert.equal(st.energy, before.energy, "enerji değişmedi");
  assert.equal(st.food, before.food, "gıda değişmedi");
  assert.equal(st.diplomacy[0].relation, before.relation, "ilişki değişmedi");
  assert.equal(st.rivals[0].money, before.rivalMoney, "hedef ülke değişmedi");
});

test("onaylı yardım çalışır: kaynak düşer, ilişki yükselir", () => {
  const st = freshState(70);
  st.diplomacy[0].pact = true;
  const before = { money: st.money, relation: st.diplomacy[0].relation };

  const res = D.aid(st, "abd", {
    type: "money",
    tier: "medium",
    approved: true,
  });
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(res.approved, true);
  assert.equal(res.amount, 150);
  assert.equal(st.money, before.money - 150, "hazine düştü");
  assert.ok(st.diplomacy[0].relation > before.relation, "ilişki yükseldi");
  assert.ok(st.rivals[0].money > 900, "hedef ülke zenginleşti");
  assert.ok(res.gain >= 2 && res.gain <= 15, "ilişki kazancı sınırlı");
});

test("yardım kaynağı yetmiyorsa reddedilir", () => {
  const st = freshState(70);
  st.money = 10;
  const res = D.aid(st, "abd", {
    type: "money",
    tier: "large",
    approved: true,
  });
  assert.equal(res.ok, false);
  assert.equal(res.error, "insufficient");
});

test("yardım kapısı Dost seviyesinden önce açılmaz (onay bile yetmez)", () => {
  const st = freshState(40); // Nötr
  const res = D.aid(st, "abd", {
    type: "money",
    tier: "small",
    approved: true,
  });
  assert.equal(res.ok, false);
  assert.equal(res.error, "level");
});

// ---- Diğer işlemler -------------------------------------------------------

test("ambargo ilişkiyi düşürür ve hedefi zayıflatır", () => {
  const st = freshState(45);
  const before = {
    relation: st.diplomacy[0].relation,
    money: st.money,
    rival: st.rivals[0].money,
  };
  const res = D.sanction(st, "abd", { cost: 100 });
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(st.money, before.money - 100, "maliyet");
  assert.equal(st.diplomacy[0].relation, before.relation - 15, "ilişki −15");
  assert.equal(st.diplomacy[0].trade, false, "ticaret kesildi");
  assert.ok(st.rivals[0].money < before.rival, "hedef zayıfladı");
});

test("büyükelçi maliyetle ilişki ve kalıcı bayrak bırakır", () => {
  const st = freshState(45);
  const before = { money: st.money, relation: st.diplomacy[0].relation };
  const res = D.ambassador(st, "abd", { cost: 200 });
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(st.money, before.money - 200);
  assert.equal(st.diplomacy[0].relation, before.relation + 12);
  assert.equal(st.diplomacy[0].embassy, true);
  assert.equal(st.diplomacy[0].embassyDay, st.day);
});

test("normalizasyon ilişkiyi onarır, anlaşmaları korur, 60 gün bekler", () => {
  const st = freshState(15);
  st.diplomacy[0].trade = true;
  st.diplomacy[0].pact = true;
  st.diplomacy[0].lastAttackDay = 3;
  const before = st.money;
  const res = D.normalize(st, "abd", { cost: 150 });
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(st.money, before - 150);
  assert.equal(st.diplomacy[0].relation, 40, "15 +25");
  // 0.35.0 — anlaşmalar korunur (eskiden sessizce iptal ediliyordu).
  assert.equal(st.diplomacy[0].trade, true);
  assert.equal(st.diplomacy[0].pact, true);
  assert.equal(st.diplomacy[0].lastAttackDay, undefined);
  st.diplomacy[0].relation = 15;
  assert.equal(D.normalize(st, "abd", { cost: 150 }).error, "cooldown");
});

// ---- Günlük ilişki sürüklemesi --------------------------------------------

test("seviye ilişkisi belirler: müttefik ısınır, düşman soğur", () => {
  const st = freshState(78);
  st.diplomacy[0].relation = 78; // ally
  // 0.22.0: dostluk/müttefiklik yalnız sıcak büyükelçilikle kendiliğinden ısınır.
  st.diplomacy[0].embassy = true;
  st.diplomacy[0].embassyDay = Number.isFinite(st.day) ? st.day : 0;
  st.diplomacy[2].relation = 5; // hostile
  const allyBefore = st.diplomacy[0].relation;
  const foeBefore = st.diplomacy[2].relation;

  const rng = seeded(5); // deterministik, ortalamaya yakın
  D.driftDaily(st, rng);

  assert.ok(
    st.diplomacy[0].relation > allyBefore,
    `müttefik ısındı: ${allyBefore} → ${st.diplomacy[0].relation}`,
  );
  assert.ok(
    st.diplomacy[2].relation < foeBefore,
    `düşman soğudu: ${foeBefore} → ${st.diplomacy[2].relation}`,
  );
  for (const rel of st.diplomacy)
    assert.ok(rel.relation >= 0 && rel.relation <= 100, "ilişki sınırlı");
});

test("büyükelçilik ilişkiye ek ısı verir", () => {
  const withEmbassy = freshState(45);
  withEmbassy.diplomacy[0].embassy = true;
  const without = freshState(45);
  const rngA = seeded(11);
  const rngB = seeded(11);
  // Aynı rng dizisi → büyükelçilik farkı açıkça görülür.
  D.driftDaily(withEmbassy, () => 0.5);
  D.driftDaily(without, () => 0.5);
  assert.ok(
    withEmbassy.diplomacy[0].relation > without.diplomacy[0].relation,
    `büyükelçilik farkı: ${withEmbassy.diplomacy[0].relation} > ${without.diplomacy[0].relation}`,
  );
  void rngA;
  void rngB;
});

test("sürüklemesi200 gün boyunca sınırları korur", () => {
  const st = freshState(50);
  const rng = seeded(77);
  for (let i = 0; i < 200; i++) {
    st.day += 1;
    D.driftDaily(st, rng);
    for (const rel of st.diplomacy)
      assert.ok(rel.relation >= 0 && rel.relation <= 100, "ilişki sınırlı");
  }
});

// ---- Kayıt uyumu ----------------------------------------------------------

test("normalizeState ilişkiyi0-100'e çeker ve bayrakları onarır", () => {
  const dirty = {
    diplomacy: [
      { countryId: "abd", relation: 150 },
      { countryId: "almanya", relation: -20 },
      { countryId: "japonya" }, // ilişki yok
      "bozuk",
    ],
  };
  D.normalizeState(dirty);
  assert.equal(dirty.diplomacy[0].relation, 100);
  assert.equal(dirty.diplomacy[1].relation, 0);
  assert.equal(dirty.diplomacy[2].relation, 10);
  assert.equal(dirty.diplomacy[2].trade, false);
  assert.equal(dirty.diplomacy[2].pact, false);
  assert.equal(dirty.diplomacy[2].alliance, false);
  assert.equal(dirty.diplomacy[2].embassy, false);
  assert.equal(dirty.diplomacy.length, 4, "bozuk kayıt korunur (dizide kalır)");
});

// ---- İZİNSİZ SAVAŞ İLANI YOK (çapraz modül garantisi) ----------------------

test("diplomasi modülü savaş ilanını da onaysız reddettirir", () => {
  const st = freshState(5);
  // diplomacy modülü kendi kapısını da sunar (ops listesi) —
  // asıl garanti war.declareWar'da; burada çapraz doğrulama:
  const r = W.declareWar(st, "abd", seeded(1), st.day);
  assert.equal(r.ok, false);
  assert.equal(r.error, "not-approved");
  assert.equal(r.unauthorized, true);
  // Onaylı savaş açınca normalizasyon kapısı açılır (barış yolu)
  W.declareWar(st, "abd", seeded(1), st.day, { approved: true });
  assert.equal(D.atWar(st, "abd"), true);
  assert.equal(D.levelOf(st, "abd").id, "war");
});

test("0.20.0: gergin ilişki kendiliğinden kötüleşmez", () => {
  const st = freshState(25);
  for (let i = 0; i < 300; i++) {
    st.day += 1;
    D.driftDaily(st, () => 0.5);
  }
  assert.equal(st.diplomacy[0].relation, 25);
});

test("0.20.0: seviye değişimi bir kez bildirilir, ilk görüş sessizdir", () => {
  const st = freshState(40);
  assert.deepEqual(plain(D.levelChanges(st)), []);
  st.diplomacy[0].relation = 10;
  const changes = plain(D.levelChanges(st));
  assert.equal(changes.length, 1);
  assert.equal(changes[0].countryId, "abd");
  assert.equal(changes[0].from, "neutral");
  assert.equal(changes[0].to, "hostile");
  assert.equal(changes[0].worse, true);
  assert.deepEqual(plain(D.levelChanges(st)), []);
});
