"use strict";

// FAZ C8 — İsyan / Protesto birim testleri:
// 9 olay türü, gerçekçi sebep,6 çözüm, memnuniyete yansıma,
// günlük kötüleşme,7. gün zorunlu sonuç, kayıt uyumu.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/core/i18n.js",
  "src/data/world.js",
  "src/core/unrest.js",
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
const U = data.unrest;

const plain = (value) => JSON.parse(JSON.stringify(value));

function seeded(seed = 777) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Rahat bir devlet: hiçbir sebep tetiklenmesin.
function calmState(over = {}) {
  const base = {
    day: 40, // 0.36.0: tetik günü 30
    money: 10000,
    food: 100,
    science: 100,
    labs: 5,
    stability: 95,
    ended: false,
    taxRates: { kdv: 10, gelir: 10, kurumlar: 10 },
    factions: { sanayiciler: 90, ciftciler: 90, ordu: 90, aydinlar: 90 },
    faith: { tolerance: 95 },
    unrest: null,
  };
  const merged = { ...base, ...over };
  // "factions" verildiyse diğer hizipler de eksik olmasın (oyun bunu
  // normalizeState'te yapar; test yalnız unrest.js yüklü).
  if (over.factions) merged.factions = { ...base.factions, ...over.factions };
  return merged;
}

// Sürekli isyan baskısı olan devlet (tetik + uzun koşu için).
function tenseState(over = {}) {
  return calmState({
    stability: 30,
    money: 400,
    food: 20,
    factions: { sanayiciler: 20, ciftciler: 20, ordu: 10, aydinlar: 20 },
    faith: { tolerance: 20 },
    taxRates: { kdv: 55, gelir: 55, kurumlar: 55 },
    ...over,
  });
}

// ---------------------------------------------------------------- TÜRLER

test("9 olay türü var ve her birinin gerçekçi sebebi var", () => {
  assert.equal(U.TYPES.length, 9, "9 tür");
  const st = calmState();
  for (const type of U.TYPES) {
    assert.ok(typeof type.id === "string" && type.id, "id");
    assert.ok(typeof type.icon === "string" && type.icon, "ikon");
    assert.ok(
      typeof type.title === "string" && type.title.length > 3,
      "başlık",
    );
    assert.equal(typeof type.weight, "function", "ağırlık fonksiyonu");
    assert.equal(typeof type.cause, "function", "sebep fonksiyonu");
    const cause = type.cause(st);
    assert.ok(
      typeof cause === "string" && cause.length > 10,
      `sebep: ${cause}`,
    );
    assert.ok(typeof type.demands === "string" && type.demands, "talep");
  }
});

test("sebep oyun durumundan TÜRETLİ (gerçekçi)", () => {
  const poor = calmState({ money: 50, food: 5, stability: 10 });
  const rich = calmState({ money: 10000, food: 100, stability: 95 });

  const memur = U.TYPES.find((x) => x.id === "memur");
  const gida = U.TYPES.find((x) => x.id === "gida");
  const miting = U.TYPES.find((x) => x.id === "miting");

  assert.ok(memur.cause(poor).includes("50"), "memur sebebi hazineyi gösterir");
  assert.ok(gida.cause(poor).includes("5"), "gıda sebebi stoku gösterir");
  assert.ok(
    miting.cause(poor).includes("10"),
    "miting sebebi istikrarı gösterir",
  );
  // Zengin durumda ağırlıklar düşük
  assert.ok(
    miting.weight(rich) < miting.weight(poor),
    "ağırlık duruma göre değişir",
  );
  assert.ok(
    gida.weight(rich) < gida.weight(poor),
    "gıda ağırlığı duruma göre değişir",
  );
});

test("ağırlıklar0..1 aralığında ve gerçek durumda pozitif", () => {
  const bad = calmState({
    money: 10,
    food: 0,
    science: 0,
    stability: 5,
    taxRates: { kdv: 60, gelir: 60, kurumlar: 60 },
    factions: { sanayiciler: 5, ciftciler: 5, ordu: 5, aydinlar: 5 },
    faith: { tolerance: 5 },
  });
  const good = calmState();
  for (const type of U.TYPES) {
    const w = type.weight(bad);
    assert.ok(w >= 0 && w <= 1, `${type.id} ağırlık sınırlı: ${w}`);
    assert.ok(w > 0, `${type.id} kötü durumda tetiklenebilir`);
    assert.ok(type.weight(good) <= w, `${type.id} iyi durumda daha düşük`);
  }
});

// ---------------------------------------------------------------- ÇÖZÜMLER

test("6 çözüm seçeneği var ve tümü memnuniyete yansır", () => {
  assert.equal(U.SOLUTIONS.length, 6, "6 çözüm");
  const ids = U.SOLUTIONS.map((s) => s.id);
  for (const expected of [
    "suppress",
    "concede",
    "negotiate",
    "meet",
    "army",
    "sacrifice",
  ]) {
    assert.ok(ids.includes(expected), `çözüm: ${expected}`);
  }
  for (const sol of U.SOLUTIONS) {
    assert.ok(typeof sol.icon === "string" && sol.icon, "ikon");
    assert.ok(Number.isFinite(sol.money), "maliyet");
    assert.ok(Number.isFinite(sol.stability), "istikrar etkisi");
    assert.ok(Number.isFinite(sol.risk), "risk0..1");
    assert.ok(sol.risk >= 0 && sol.risk <= 1, "risk sınırlı");
    assert.ok(Object.keys(sol.factions).length === 4, "dört hizbe de yansır");
    assert.ok(typeof sol.riskText === "string" && sol.riskText, "risk metni");
    assert.ok(Number.isFinite(sol.riskStability), "risk istikrarı");
    assert.ok(
      sol.riskFaction && Object.keys(sol.riskFaction).length > 0,
      "risk hizbi",
    );
  }
});

test("çözümler birbirinden farklı sonuç verir", () => {
  const stabs = new Set(U.SOLUTIONS.map((s) => s.stability));
  assert.ok(stabs.size >= 4, "farklı istikrar etkileri");
  assert.ok(
    U.SOLUTIONS.some((s) => s.stability > 0),
    "pozitif çözüm var",
  );
  assert.ok(
    U.SOLUTIONS.some((s) => s.stability < 0),
    "negatif çözüm var",
  );
  assert.ok(
    U.SOLUTIONS.some((s) => s.money === 0),
    "bedava çözüm var",
  );
  assert.ok(
    U.SOLUTIONS.some((s) => s.money > 0),
    "paralı çözüm var",
  );
});

// ---------------------------------------------------------------- TETİKLEME

test("advance: tetik, tür seçimi sebebe göre ve cooldown uygulanır", () => {
  // Yalnız ordu memnuniyeti düşük → "guvenlik" türü seçilmeli
  const st = calmState({ factions: { ordu: 5 } });
  U.normalizeState(st);
  assert.equal(st.unrest.active, null);
  const res = U.advance(st, () => 0); // rng=0 → her zaman tetik
  assert.ok(res, "tetiklendi");
  assert.equal(res.kind, "guvenlik", "sebebe uygun tür");
  assert.equal(st.unrest.active.type, "guvenlik");
  assert.ok(res.cause.includes("5"), "sebep değeri içerir");
  assert.ok(res.demands.length > 0, "talep var");
  assert.ok(res.severity >= 1 && res.severity <= 3, "şiddet sınırlı");

  // İkinci kez tetiklenmez (aktif varken)
  assert.equal(
    U.advance(st, () => 0),
    null,
    "aktifken yeni isyan yok",
  );
});

test("advance: tetik günü ve bekleme süresi", () => {
  const early = calmState({ day: 3, factions: { ordu: 5 } });
  assert.equal(
    U.advance(early, () => 0),
    null,
    "gün 30dan önce yok",
  );

  const st = calmState({ day: 40, factions: { ordu: 5 } });
  const first = U.advance(st, () => 0);
  assert.ok(first, "ilk tetik");
  U.resolve(st, "negotiate", () => 0.9);
  st.day += U.COOLDOWN - 1;
  assert.equal(
    U.advance(st, () => 0),
    null,
    "bekleme süresi dolmadı",
  );
  st.day += 1;
  assert.ok(
    U.advance(st, () => 0),
    "bekleme doldu",
  );
});

test("advance: bitmiş oyun veya ağır durumda tetiklenmez", () => {
  const ended = calmState({ ended: true, factions: { ordu: 5 } });
  assert.equal(
    U.advance(ended, () => 0),
    null,
    "oyun bittiyse yok",
  );
  // Tüm ağırlıklar0 → tetik yok
  const quiet = calmState();
  assert.equal(
    U.advance(quiet, () => 0),
    null,
    "sebep yoksa tetik yok",
  );
});

// ---------------------------------------------------------------- ÇÖZÜM

test("çözüm uygulanır: istikrar, hizip memnuniyeti ve hazine değişir", () => {
  const st = calmState({
    stability: 50,
    money: 1000,
    day: 40,
    factions: { ordu: 5 },
  });
  U.advance(st, () => 0);
  const before = {
    stability: st.stability,
    money: st.money,
    factions: plain(st.factions),
  };
  const res = U.resolve(st, "meet", () => 0.99); // yüksek rng → risk tutmaz
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(res.failed, false);
  assert.ok(st.stability > before.stability, "istikrar arttı");
  assert.ok(st.money < before.money, "hazine azaldı");
  assert.ok(
    st.factions.sanayiciler > before.factions.sanayiciler,
    "hizip memnuniyeti arttı",
  );
  assert.equal(st.unrest.active, null, "isyan kapandı");
  assert.equal(st.unrest.resolvedCount, 1);
  assert.equal(st.unrest.history.length, 1);
  assert.equal(st.unrest.history[0].solution, "meet");
});

test("çözüm riski tutarsa farklı sonuç verir", () => {
  const st = calmState({
    stability: 50,
    money: 1000,
    day: 40,
    factions: { ordu: 5 },
  });
  U.advance(st, () => 0);
  const res = U.resolve(st, "army", () => 0.01); // düşük rng → risk tutar
  assert.equal(res.ok, true);
  assert.equal(res.failed, true, "risk gerçekleşti");
  assert.ok(res.text && res.text.length > 5, "risk metni döndü");
  assert.equal(st.unrest.active, null, "yine de kapandı");
});

test("çözüm: bilinmeyen çözüm veya aktif isyan yoksa reddedilir", () => {
  const st = tenseState();
  U.normalizeState(st);
  assert.equal(U.resolve(st, "meet").ok, false);
  assert.equal(U.resolve(st, "meet").error, "no-active");

  U.advance(st, () => 0);
  assert.equal(U.resolve(st, "yok-boyle").ok, false);
  assert.equal(U.resolve(st, "yok-boyle").error, "unknown-solution");
  assert.ok(st.unrest.active, "isyan duruyor");
});

// ------------------------------------------------------------ GÜNLÜK BASKI

test("tickDaily: çözülmeyen isyan istikrarı ve hizipleri düşürür", () => {
  const st = calmState({ stability: 60, day: 40, factions: { ordu: 5 } });
  U.advance(st, () => 0);
  const before = {
    stability: st.stability,
    factions: plain(st.factions),
    days: st.unrest.active.days,
  };
  const tick = U.tickDaily(st, () => 0.5);
  assert.ok(tick && tick.forced === false, "günlük baskı");
  assert.ok(st.stability < before.stability, "istikrar düştü");
  assert.ok(
    st.factions.aydinlar < before.factions.aydinlar,
    "hizip memnuniyeti düştü (memnuniyete yansıma)",
  );
  assert.equal(st.unrest.active.days, before.days + 1, "gün sayacı");
});

test("tickDaily:7. gün zorunlu sert sonuç uygulanır", () => {
  const st = calmState({ stability: 60, day: 40, factions: { ordu: 5 } });
  U.advance(st, () => 0);
  let last = null;
  for (let i = 0; i < U.ESCALATION_DAYS; i++) {
    last = U.tickDaily(st, () => 0.5);
  }
  assert.ok(last?.forced, "7. gün zorunlu sonuç");
  assert.ok(last.outcome && typeof last.outcome.stabilityDelta === "number");
  assert.equal(st.unrest.active, null, "isyan kapandı");
  assert.equal(st.unrest.resolvedCount, 1, "çözüm sayıldı");
});

test("tickDaily: aktif isyan yoksa hiçbir şey yapmaz", () => {
  const st = calmState({ stability: 60 });
  U.normalizeState(st);
  const before = { stability: st.stability, factions: plain(st.factions) };
  assert.equal(
    U.tickDaily(st, () => 0.5),
    null,
  );
  assert.equal(st.stability, before.stability, "değişmedi");
  assert.deepEqual(plain(st.factions), before.factions, "hizip değişmedi");
});

test("uzun koşu: istikrar ve hizipler sınırlı kalır", () => {
  const st = tenseState({ day: 1, money: 3000 });
  U.normalizeState(st);
  const rng = seeded(31337);
  for (let i = 0; i < 400; i++) {
    st.day += 1;
    U.tickDaily(st, rng);
    if (!st.unrest.active) U.advance(st, rng);
    if (st.unrest.active && i % 3 === 0) {
      const pick = U.SOLUTIONS[Math.floor(rng() * U.SOLUTIONS.length)];
      U.resolve(st, pick.id, rng);
    }
    assert.ok(
      st.stability >= 0 && st.stability <= 100,
      `istikrar sınırlı: ${st.stability}`,
    );
    for (const [id, v] of Object.entries(st.factions)) {
      assert.ok(v >= 0 && v <= 100, `hizip ${id} sınırlı: ${v}`);
    }
    assert.ok(st.money >= 0, "hazine negatif değil");
  }
  assert.ok(st.unrest.resolvedCount > 0, "en az bir isyan çözüldü");
});

// ---------------------------------------------------------------- KAYIT

test("normalizeState eski kaydı tamamlar ve aktif türü doğrular", () => {
  const old = { day: 4, countryId: "turkiye" };
  U.normalizeState(old);
  assert.ok(old.unrest, "unrest kuruldu");
  assert.equal(old.unrest.active, null);
  assert.equal(old.unrest.resolvedCount, 0);
  assert.deepEqual(plain(old.unrest.history), []);

  const dirty = {
    day: 10,
    unrest: {
      lastDay: -5,
      resolvedCount: "yok",
      active: { type: "boyle-bir-tur", day: 3, severity: 99, days: -2 },
      history: [{ type: "grev", solution: "meet" }, "bozuk", null],
    },
  };
  U.normalizeState(dirty);
  assert.equal(dirty.unrest.active, null, "bilinmeyen tür reddedildi");
  assert.equal(dirty.unrest.lastDay, 0, "negatif gün onarıldı");
  assert.equal(dirty.unrest.resolvedCount, 0, "metin sayaç sıfırlandı");
  assert.equal(dirty.unrest.history.length, 1, "geçersiz kayıt ayıklandı");

  const valid = {
    day: 10,
    unrest: { active: { type: "grev", day: 8, severity: 2, days: 3 } },
  };
  U.normalizeState(valid);
  assert.equal(valid.unrest.active.type, "grev");
  assert.equal(valid.unrest.active.severity, 2);
  assert.equal(valid.unrest.active.days, 3);
});
