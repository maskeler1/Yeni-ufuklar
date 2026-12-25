"use strict";

// FAZ C9 — Doğal afetler birim testleri:
// 10 tür, rapor alanları (ülke/şehir/ölüm/hasar/yeniden yapılanma),
// bakanlıkların birlikte çalışması, oyuncu yardımı (onay şartı),
// yeniden yapılanma sayacı, kayıt uyumu.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/core/i18n.js",
  "src/data/world.js",
  "src/data/regions.js",
  "src/core/ministers.js",
  "src/core/diplomacy.js",
  "src/core/disaster.js",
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
const D = data.disaster;

const plain = (value) => JSON.parse(JSON.stringify(value));

// Sabit rng dizisi — deterministik tetik.
function seq(values) {
  const arr = [...values];
  let i = 0;
  return () => arr[Math.min(i++, arr.length - 1)];
}

function freshState(over = {}) {
  const state = {
    day: 20,
    countryId: "turkiye",
    money: 5000,
    food: 100,
    science: 100,
    stability: 70,
    ended: false,
    lang: "tr",
    faith: { tolerance: 60 },
    diplomacy: [{ countryId: "abd", relation: 30 }],
    disaster: null,
    ...over,
  };
  D.normalizeState(state);
  return state;
}

// Atanmış bakanlarla kabine: yetenek + uzmanlık.
function withCabinet(state, ability = 80, expertise = null) {
  const domains = [
    "order",
    "health",
    "transport",
    "agriculture",
    "treasury",
    "energy",
  ];
  const appointed = {};
  const pool = [];
  domains.forEach((domain, i) => {
    const id = `m-${domain}`;
    appointed[domain === "health" ? "saglik" : domain] = id;
    pool.push({
      id,
      name: `Bakan ${i}`,
      ability,
      expertise: expertise ?? domain,
      popularity: 60,
      loyalty: 60,
    });
  });
  // MINISTRIES domain → id eşlemesi (domain adı ministry id ile aynı değil).
  state.cabinet = {
    appointed: {
      icisleri: appointed.order,
      saglik: appointed.health,
      ulasim: appointed.transport,
      tarim: appointed.agriculture,
      hazine: appointed.treasury,
      enerji: appointed.energy,
    },
    pool,
  };
  return state;
}

// ------------------------------------------------------------------- TÜRLER

test("10 afet türü var ve her birinin rapor alanları tanımlı", () => {
  assert.equal(D.TYPES.length, 10, "10 tür");
  const validDomains = new Set(data.ministers.MINISTRIES.map((m) => m.domain));
  for (const type of D.TYPES) {
    assert.ok(typeof type.id === "string" && type.id, "id");
    assert.ok(typeof type.icon === "string" && type.icon, "ikon");
    assert.ok(type.title.length > 3, "başlık");
    assert.ok(type.base.deaths > 0 && type.base.damage > 0, "taban değerler");
    assert.ok(
      Array.isArray(type.ministries) && type.ministries.length >= 2,
      `${type.id}: en az2 bakanlık`,
    );
    for (const d of type.ministries) {
      assert.ok(validDomains.has(d), `${type.id}: geçerli domain ${d}`);
    }
    assert.ok(type.reconstruction > 0, "yeniden yapılanma süresi");
  }
  const ids = D.TYPES.map((t) => t.id);
  assert.equal(new Set(ids).size, 10, "tür kimlikleri tekil");
});

test("bakanlık alanları12 bakanlığın domainleriyle eşleşiyor", () => {
  const domains = new Set(data.ministers.MINISTRIES.map((m) => m.domain));
  assert.equal(domains.size, 12, "12 bakanlık");
  for (const type of D.TYPES) {
    for (const d of type.ministries) assert.ok(domains.has(d), d);
  }
});

// ------------------------------------------------- BAKANLIKLAR BİRLİKTE

test("müdahale kalitesi atanan bakanların gücüyle artar", () => {
  const none = freshState(); // kabine yok
  const weak = withCabinet(freshState({ cabinet: null }), 20);
  const strong = withCabinet(freshState({ cabinet: null }), 95);

  const type = D.TYPES.find((t) => t.id === "deprem");
  const sNone = D.responseFor(none, type).score;
  const sWeak = D.responseFor(weak, type).score;
  const sStrong = D.responseFor(strong, type).score;

  assert.ok(sNone < sWeak, `kabinesiz ${sNone} < zayıf ${sWeak}`);
  assert.ok(sWeak < sStrong, `zayıf ${sWeak} < güçlü ${sStrong}`);
  assert.ok(sStrong > 0.7, `güçlü ekip yüksek puan: ${sStrong}`);
});

test("bakanlar birlikte çalışır: güçlü ekip ölüm ve hasarı azaltır", () => {
  // Aynı rng akışı, yalnız kabine farklı → raporlar karşılaştırılabilir.
  const type = D.TYPES[0];
  const build = (ability) => {
    const st = withCabinet(
      freshState({ countryId: "turkiye", day: 20, stability: 70 }),
      ability,
    );
    return { st, type };
  };
  const { st: strongSt } = build(95);
  const { st: weakSt } = build(20);
  // rng sırası: [şans, tür, ülkeSeç, şiddet, ölüm, hasar, ...]
  // şans 0.02 < 0.035 (0.47.0) ✓ · ülke0.1 <0.35 → YEREL (bakanlık yanıtı kullanılır)
  const seqA = [0.02, 0.5, 0.1, 0.5, 0.5, 0.5, 0.5];
  const seqB = [0.02, 0.5, 0.1, 0.5, 0.5, 0.5, 0.5];

  const strongRep = D.advance(strongSt, seq(seqA));
  const weakRep = D.advance(weakSt, seq(seqB));

  assert.ok(strongRep && weakRep, "ikisi de tetiklendi");
  assert.equal(strongRep.type, weakRep.type, "aynı tür");
  assert.equal(strongRep.severity, weakRep.severity, "aynı şiddet");
  assert.ok(
    strongRep.deaths < weakRep.deaths,
    `güçlü ekip daha az ölüm: ${strongRep.deaths} < ${weakRep.deaths}`,
  );
  assert.ok(
    strongRep.damage < weakRep.damage,
    `güçlü ekip daha az hasar: ${strongRep.damage} < ${weakRep.damage}`,
  );
  assert.ok(strongRep.responseScore > weakRep.responseScore, "müdahale puanı");
  assert.ok(
    strongRep.reconstructionDays < weakRep.reconstructionDays,
    "yeniden yapılanma kısalır",
  );
  assert.ok(strongRep.appointed >= 2, "atanan bakan sayısı");
});

// ------------------------------------------------------------------- TETİK

test("advance: gün eşiği, bekleme ve olasılık uygulanır", () => {
  const early = freshState({ day: 3 });
  assert.equal(
    D.advance(early, () => 0),
    null,
    "gün6'den önce yok",
  );

  const st = freshState({ day: 20 });
  const first = D.advance(st, () => 0);
  assert.ok(first, "ilk tetik");
  st.day += D.COOLDOWN - 1;
  assert.equal(
    D.advance(st, () => 0),
    null,
    "bekleme sürmedi",
  );
  st.day += 1;
  assert.ok(
    D.advance(st, () => 0),
    "bekleme doldu",
  );

  const quiet = freshState({ day: 20 });
  assert.equal(
    D.advance(quiet, () => 0.99),
    null,
    "düşük olasılık tutmadı",
  );
  const ended = freshState({ day: 20, ended: true });
  assert.equal(
    D.advance(ended, () => 0),
    null,
    "oyun bitti",
  );
});

test("rapor tüm alanları üretir: ülke/şehir/ölüm/hasar/yeniden yapılanma", () => {
  const st = freshState({ day: 20 });
  const rep = D.advance(st, () => 0);
  assert.ok(rep, "rapor üretildi");
  assert.equal(rep.type, "deprem", "rng=0 ilk tür");
  assert.equal(rep.countryId, "turkiye", "rng=0 oyuncu ülkesi (yerel)");
  assert.equal(rep.domestic, true);
  assert.ok(rep.countryName.length > 0, "ülke adı");
  assert.ok(rep.city.length > 0, "şehir/bölge");
  assert.ok(Number.isFinite(rep.deaths) && rep.deaths > 0, "ölüm");
  assert.ok(Number.isFinite(rep.damage) && rep.damage > 0, "hasar");
  assert.ok(
    Number.isFinite(rep.reconstructionDays) && rep.reconstructionDays > 0,
    "yeniden yapılanma",
  );
  assert.ok(rep.severity >= 1 && rep.severity <= 3, "şiddet");
  assert.ok(
    Array.isArray(rep.ministries) && rep.ministries.length >= 2,
    "bakanlıklar",
  );
  assert.ok(Number.isFinite(rep.responseScore), "müdahale puanı");
  assert.equal(st.disaster.reports.length, 1, "rapor geçmişe yazıldı");
});

test("yerel afet hazineyi ve istikrarı vurur, active kurulur", () => {
  const st = freshState({ day: 20, money: 5000, stability: 70 });
  D.advance(st, () => 0);
  assert.ok(st.money < 5000, "hazine düştü");
  assert.ok(st.stability < 70, "istikrar düştü");
  assert.ok(st.disaster.active, "yeniden yapılanma aktif");
  assert.equal(st.disaster.active.left, st.disaster.active.reconstructionDays);
  assert.equal(st.disaster.active.city, st.disaster.reports[0].city);
});

test("yabancı afette active kurulmaz, yalnız rapor üretilir", () => {
  // pickCountry için rng≥0.35 → yabancı ülke
  const st = freshState({ day: 20, money: 9000, stability: 70 });
  const rep = D.advance(st, seq([0.02, 0.5, 0.9, 0.5, 0.5, 0.5, 0.5, 0.5]));
  assert.ok(rep, "rapor");
  assert.equal(rep.domestic, false, "yabancı");
  assert.equal(st.disaster.active, null, "active yok");
  assert.equal(st.money, 9000, "hazine değişmedi");
  assert.equal(st.stability, 70, "istikrar değişmedi");
  assert.ok(rep.countryName.length > 0, "ülke adı raporda");
});

// ----------------------------------------------------- YENİDEN YAPILANMA

test("tickDaily yeniden yapılanmayı geri sayar ve tamamlanınca kapatır", () => {
  const st = freshState({ day: 20, stability: 60 });
  D.advance(st, () => 0);
  const total = st.disaster.active.reconstructionDays;
  assert.ok(total > 0);

  let done = null;
  for (let i = 0; i < total; i++) {
    done = D.tickDaily(st, () => 0.5);
    assert.ok(done, "tik");
    if (done.reconstructed) break;
  }
  assert.ok(done?.reconstructed, "tamamlandı");
  assert.equal(st.disaster.active, null, "active kapandı");
  assert.equal(st.disaster.reconstructed, 1, "sayıcı");
  assert.ok(st.stability >= 60, "istikrar toparlandı");
  // Aktif yokken tik null döner
  assert.equal(
    D.tickDaily(st, () => 0.5),
    null,
  );
});

// ------------------------------------------------------------- YARDIM

test("onaysız yardım REDDEDİLİR ve hiçbir etki uygulamaz", () => {
  const st = freshState({ day: 20, money: 5000, stability: 70 });
  D.advance(st, () => 0);
  const before = {
    money: st.money,
    stability: st.stability,
    left: st.disaster.active.left,
    aidTotal: st.disaster.aidTotal,
    relation: st.diplomacy[0].relation,
  };
  for (const opts of [undefined, {}, { approved: false }, { amount: 999 }]) {
    const r = D.sendAid(st, opts);
    assert.equal(r.ok, false, `reddedildi: ${JSON.stringify(opts)}`);
    assert.equal(r.error, "not-approved");
    assert.equal(r.unauthorized, true, "yetkisiz işareti");
  }
  assert.equal(st.money, before.money, "hazine değişmedi");
  assert.equal(st.stability, before.stability, "istikrar değişmedi");
  assert.equal(
    st.disaster.active.left,
    before.left,
    "yeniden yapılanma değişmedi",
  );
  assert.equal(st.disaster.aidTotal ?? 0, before.aidTotal ?? 0, "yardım yok");
  assert.equal(st.diplomacy[0].relation, before.relation, "ilişki değişmedi");
});

test("onaylı yerel yardım: hazine −, istikrar +, yeniden yapılanma hızlanır", () => {
  const st = freshState({ day: 20, money: 5000, stability: 70 });
  D.advance(st, () => 0);
  const before = {
    money: st.money,
    stability: st.stability,
    left: st.disaster.active.left,
  };
  const res = D.sendAid(st, { approved: true });
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(res.domestic, true);
  assert.equal(st.money, before.money - D.AID_COST, "maliyet");
  assert.ok(st.stability > before.stability, "istikrar arttı");
  assert.ok(
    st.disaster.active.left < before.left,
    "yeniden yapılanma hızlandı",
  );
  assert.equal(st.disaster.aidTotal, D.AID_COST, "yardım toplamı");

  // Bekleme
  const again = D.sendAid(st, { approved: true });
  assert.equal(again.ok, false);
  assert.equal(again.error, "cooldown");
  assert.ok(again.remaining > 0 && again.remaining <= D.AID_COOLDOWN);
  st.day += D.AID_COOLDOWN;
  assert.equal(D.sendAid(st, { approved: true }).ok, true, "bekleme doldu");
});

test("onaylı yabancı yardım ilişki kazandırır", () => {
  const st = freshState({
    day: 20,
    money: 5000,
    diplomacy: [{ countryId: "abd", relation: 30 }],
  });
  const rep = D.advance(st, seq([0.02, 0.5, 0.9, 0.5, 0.5, 0.5, 0.5, 0.5]));
  assert.ok(rep && rep.domestic === false, "yabancı afet");
  // İlişki kaydı olmayan ülkeye yardım: kayıt varmış gibi kur (oyunda
  // diplomasi modülü kendi normalizeState'inde doğrular).
  if (!st.diplomacy.find((d) => d.countryId === rep.countryId)) {
    st.diplomacy.push({
      countryId: rep.countryId,
      relation: 30,
      trade: false,
      pact: false,
      alliance: false,
    });
  }
  const before = st.diplomacy.find(
    (d) => d.countryId === rep.countryId,
  ).relation;
  const res = D.sendAid(st, { approved: true });
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(res.domestic, false);
  assert.ok(res.gain > 0, `ilişki kazancı: ${res.gain}`);
  const after = st.diplomacy.find(
    (d) => d.countryId === rep.countryId,
  ).relation;
  assert.ok(after > before, `ilişki arttı: ${before} → ${after}`);
});

test("yardım yetersiz hazineyle reddedilir", () => {
  const st = freshState({ day: 20, money: 5000 });
  D.advance(st, () => 0);
  st.money = 10;
  const res = D.sendAid(st, { approved: true });
  assert.equal(res.ok, false);
  assert.equal(res.error, "insufficient");
  assert.equal(st.money, 10, "hazine değişmedi");
});

// ------------------------------------------------------------------ KAYIT

test("normalizeState eski kaydı tamamlar ve bozuk raporları ayıklar", () => {
  const old = { day: 4, countryId: "turkiye" };
  D.normalizeState(old);
  assert.ok(old.disaster, "disaster kuruldu");
  assert.equal(old.disaster.active, null);
  assert.equal(old.disaster.reports.length, 0);
  assert.equal(old.disaster.lastDay, 0);
  assert.equal(old.disaster.reconstructed, 0);

  const dirty = {
    day: 12,
    disaster: {
      lastDay: -4,
      reconstructed: "yok",
      aidTotal: -10,
      reports: [
        { type: "deprem", countryId: "turkiye" },
        { type: "bozuk" },
        "nonsense",
        null,
      ],
      aidSent: { abd: 9, bozuk: "x", almanya: -3 },
      active: { type: "yok-boyle", day: 3 },
    },
  };
  D.normalizeState(dirty);
  assert.equal(dirty.disaster.lastDay, 0, "negatif gün onarıldı");
  assert.equal(dirty.disaster.reconstructed, 0);
  assert.equal(dirty.disaster.aidTotal, 0);
  assert.equal(dirty.disaster.reports.length, 1, "geçersiz raporlar ayıklandı");
  assert.deepEqual(
    plain(dirty.disaster.aidSent),
    { abd: 9 },
    "geçerli yardım kaydı",
  );
  assert.equal(dirty.disaster.active, null, "bilinmeyen tür reddedildi");

  const valid = {
    day: 12,
    disaster: {
      active: {
        type: "sel",
        day: 9,
        city: "Ankara",
        deaths: 100,
        damage: 200,
        reconstructionDays: 14,
        left: 5,
      },
    },
  };
  D.normalizeState(valid);
  assert.equal(valid.disaster.active.type, "sel");
  assert.equal(valid.disaster.active.left, 5);
  assert.equal(valid.disaster.active.city, "Ankara");
});

// --------------------------------------------------------------- UZUN KOŞU

test("300 günlük koşu: raporlar sınırlı, hazine/istikrar sınırlı", () => {
  const st = freshState({ day: 1, money: 20000, stability: 60 });
  let seqI = 0;
  const rng = () => {
    seqI += 1;
    return (seqI * 0.37) % 1;
  };
  for (let i = 0; i < 300; i++) {
    st.day += 1;
    D.tickDaily(st, rng);
    D.advance(st, rng);
    if (st.disaster.active && i % 4 === 0) D.sendAid(st, { approved: true });
    assert.ok(st.money >= 0, "hazine negatif değil");
    assert.ok(st.stability >= 0 && st.stability <= 100, "istikrar sınırlı");
    assert.ok(st.disaster.reports.length <= D.REPORT_LIMIT, "rapor limiti");
    if (st.disaster.active) {
      assert.ok(st.disaster.active.left >= 0, "geri sayım negatif değil");
    }
  }
  assert.ok(st.disaster.reports.length > 0, "en az bir rapor");
});
