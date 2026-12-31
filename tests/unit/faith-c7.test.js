"use strict";

// FAZ C7 — Din / Kültür ve din görevlisi birim testleri:
// profil (gerçek din verisi), görevli havuzu, uygunluk şartı, oyuncu onayı,
// gönderim etkileri, günlük hoşgörü/uyum, kayıt uyumu.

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
  "src/core/faith.js",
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
const F = data.faith;

const plain = (value) => JSON.parse(JSON.stringify(value));

function seeded(seed = 4242) {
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
    ended: false,
    // 0.0.0-a18 — havuz oyunun tohumuyla kurulur; testler sabit tohum verir.
    faith: { seed: 20260712 },
    diplomacy: [
      { countryId: "abd", relation: 40 },
      { countryId: "hindistan", relation: 40 },
      { countryId: "almanya", relation: 40 },
    ],
    rivals: [
      { id: "abd", shortName: "ABD" },
      { id: "hindistan", shortName: "Hindistan" },
      { id: "almanya", shortName: "Almanya" },
    ],
    wars: [],
    warRecovery: {},
  };
}

// ---- Profil ----------------------------------------------------------------

test("religionOf gerçek dünya din dağılımını döndürür", () => {
  const rel = F.religionOf("turkiye");
  assert.ok(rel, "din kaydı var");
  assert.equal(rel.dominant, "İslam");
  assert.ok(rel.share >= 90, "çoğunluk payı yüksek");
  assert.ok(Object.keys(rel.distribution).length >= 2, "dağılım çoklu");
  assert.equal(F.religionOf("yok-bole-ulkede"), null);
});

test("profile din + kültür + hoşgörü + uyum içerir", () => {
  const st = freshState();
  const p = F.profile(st);
  assert.ok(p, "profil var");
  assert.equal(p.religion, "İslam", "oyuncunun baskın dini");
  assert.equal(p.culture, F.CULTURE_BY_COUNTRY.turkiye, "kültür etiketi");
  assert.equal(p.tolerance, 50, "başlangıç hoşgörü");
  assert.equal(p.harmony, 50, "başlangıç uyum");
  assert.ok(p.distribution["İslam"] > 90, "dağılım gerçek veriden");
  assert.equal(p.sentCount, 0);
  assert.ok(st.faith, "state.faith kuruldu");
});

// ---- Havuz -----------------------------------------------------------------

test("görevli havuzu üretilir ve farklı dinler içerir", () => {
  const st = freshState();
  F.ensure(st);
  const pool = st.faith.pool;
  assert.equal(pool.length, F.POOL_SIZE, "havuz boyutu");
  for (const e of pool) {
    assert.ok(typeof e.id === "string" && e.id, "id");
    assert.ok(typeof e.name === "string" && e.name, "isim");
    assert.ok(F.RELIGIONS.includes(e.religion), `din: ${e.religion}`);
    assert.ok(e.skill >= 40 && e.skill <= 95, `beceri: ${e.skill}`);
    assert.equal(e.cost, F.SEND_COST, "maliyet");
  }
  const religions = new Set(pool.map((e) => e.religion));
  assert.ok(religions.size >= 2, "birden fazla din temsil ediliyor");
  // Çoğunluk dininden görevli var (yerel köken)
  assert.ok(
    pool.some((e) => e.religion === "İslam"),
    "çoğunluk dininden görevli var",
  );
});

test("havuz oyunun tohumuyla deterministiktir (kayıt uyumu)", () => {
  // 0.0.0-a18 — havuz sabit tohumla değil oyunun tohumuyla kurulur.
  const a = { ...freshState(), faith: { seed: 77 } };
  const b = { ...freshState(), faith: { seed: 77 } };
  const c = { ...freshState(), faith: { seed: 78 } };
  F.ensure(a);
  F.ensure(b);
  F.ensure(c);
  assert.deepEqual(plain(a.faith.pool), plain(b.faith.pool), "aynı havuz");
  assert.notDeepEqual(
    plain(a.faith.pool),
    plain(c.faith.pool),
    "başka tohum başka havuz",
  );
  // normalizeState havuzu bozmaz
  F.normalizeState(a);
  assert.deepEqual(
    plain(a.faith.pool),
    plain(b.faith.pool),
    "normalize sonrası",
  );
});

// ---- Uygunluk şartı -------------------------------------------------------

test("uygunluk hedefin diniyle uyuma göre değişir", () => {
  const st = freshState();
  F.ensure(st);
  // Hindistan'a Hindu görevli vs İslam görevli
  const hindu = st.faith.pool.find((e) => e.religion === "Hindu");
  const muslim = st.faith.pool.find((e) => e.religion === "İslam");
  assert.ok(hindu && muslim, "her iki dinden görevli var");

  const sHindu = F.suitability(st, hindu.id, "hindistan");
  const sMuslim = F.suitability(st, muslim.id, "hindistan");
  assert.equal(sHindu.ok, true);
  assert.equal(sMuslim.ok, true);
  assert.ok(
    sHindu.score > sMuslim.score,
    `Hindu görevli daha uygun: ${sHindu.score} > ${sMuslim.score}`,
  );
  assert.equal(sHindu.targetDominant, "Hindu", "hedefin baskın dini");
  assert.ok(sHindu.targetShare >= 70, "Hindistan Hindu çoğunluğunda");
  assert.ok(sHindu.match > sMuslim.match, "eşleşme oranı");
});

test("uygunluk eşik altında ise gönderim ENGELLENİR", () => {
  const st = freshState();
  F.ensure(st);
  // Düşük becerili + hedefte çok az temsil edilen din (ABD'de %2 Yahudi).
  // 0.0.0-a18 — payı 0 olan din artık "no-community" ile ayrıca kapanır.
  const lowSkill = {
    id: "cleric-low",
    name: "Düşük Becerili",
    religion: "Yahudi",
    skill: 5,
    cost: F.SEND_COST,
  };
  st.faith.pool.push(lowSkill);
  const s = F.suitability(st, "cleric-low", "abd");
  assert.ok(s.score < F.MIN_SUITABILITY, `düşük skor: ${s.score}`);
  const gate = F.canSend(st, "cleric-low", "abd");
  assert.equal(gate.ok, false);
  assert.equal(gate.error, "unsuitable");
  assert.equal(gate.score, s.score);

  // Uygun bir görevli geçer
  const good = st.faith.pool.find((e) => e.religion === "İslam");
  const okGate = F.canSend(st, good.id, "abd");
  assert.equal(okGate.ok, true, JSON.stringify(okGate));
});

test("canSend bekleme süresi ve kaynağı da denetler", () => {
  const st = freshState();
  F.ensure(st);
  const envoy = st.faith.pool.find((e) => F.canSend(st, e.id, "abd").ok);
  // Kaynak yok
  st.money = 10;
  assert.equal(F.canSend(st, envoy.id, "abd").error, "insufficient");
  st.money = 5000;
  // Bilinmeyen hedef
  assert.equal(F.canSend(st, envoy.id, "olmayan-ulke").error, "no-relation");
  assert.equal(F.canSend(st, "cleric-yok", "abd").error, "no-envoy");
  // Oyun bitti
  st.ended = true;
  assert.equal(F.canSend(st, envoy.id, "abd").error, "ended");
  st.ended = false;
  // Bekleme
  const sent = F.send(st, envoy.id, "abd", { approved: true });
  assert.equal(sent.ok, true, JSON.stringify(sent));
  const again = F.canSend(st, envoy.id, "abd");
  assert.equal(again.error, "cooldown");
  assert.ok(again.remaining > 0 && again.remaining <= F.COOLDOWN_DAYS);
});

// ---- OYUNCU ONAYI ---------------------------------------------------------

test("onaysız gönderim REDDEDİLİR ve hiçbir etki uygulamaz", () => {
  const st = freshState();
  F.ensure(st);
  const envoy = st.faith.pool[0];
  const before = {
    money: st.money,
    relation: st.diplomacy[0].relation,
    harmony: st.faith.harmony,
    tolerance: st.faith.tolerance,
    sentCount: st.faith.sentCount,
    envoyDay: st.faith.envoyDay,
  };

  const attempts = [
    undefined,
    {},
    { approved: false },
    { confirm: true },
    { approved: "true" }, // tür yanlışı
  ];
  for (const opts of attempts) {
    const r = F.send(st, envoy.id, "abd", opts);
    assert.equal(r.ok, false, `reddedildi: ${JSON.stringify(opts)}`);
    assert.equal(r.error, "not-approved");
    assert.equal(r.unauthorized, true, "yetkisiz işareti");
  }

  assert.equal(st.money, before.money, "hazine değişmedi");
  assert.equal(st.diplomacy[0].relation, before.relation, "ilişki değişmedi");
  assert.equal(st.faith.harmony, before.harmony, "uyum değişmedi");
  assert.equal(st.faith.tolerance, before.tolerance, "hoşgörü değişmedi");
  assert.equal(st.faith.sentCount, before.sentCount, "sayı değişmedi");
  assert.equal(st.faith.envoyDay, before.envoyDay, "gün değişmedi");
});

test("onaylı gönderim ilişki, uyum ve hoşgörüyü artırır", () => {
  const st = freshState();
  F.ensure(st);
  const envoy = st.faith.pool.find((e) => e.religion === "İslam");
  const before = {
    money: st.money,
    relation: st.diplomacy[0].relation,
    harmony: st.faith.harmony,
    tolerance: st.faith.tolerance,
  };

  const res = F.send(st, envoy.id, "abd", { approved: true });
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(res.approved, true);
  assert.ok(res.score >= F.MIN_SUITABILITY, "uygunluk şartı karşılandı");
  assert.equal(st.money, before.money - F.SEND_COST, "maliyet");
  assert.ok(st.diplomacy[0].relation > before.relation, "ilişki arttı");
  assert.ok(st.faith.harmony > before.harmony, "uyum arttı");
  assert.ok(st.faith.tolerance > before.tolerance, "hoşgörü arttı");
  assert.equal(st.faith.sentCount, 1, "sayaç");
  assert.equal(st.faith.sentLog.abd, st.day, "ülke günlüğü");
  assert.ok(res.gain >= 1 && res.gain <= F.GAIN_MAX, "ilişki kazancı sınırlı");
  assert.ok(res.toast.length > 0, "toast");
});

test("gönderim bekleme süresi COOLDOWN_DAYS (60 gün)", () => {
  const st = freshState();
  F.ensure(st);
  const envoy = st.faith.pool.find((e) => e.religion === "İslam");
  F.send(st, envoy.id, "abd", { approved: true });
  st.day += F.COOLDOWN_DAYS - 1;
  assert.equal(F.canSend(st, envoy.id, "abd").error, "cooldown");
  st.day += 1;
  assert.equal(F.canSend(st, envoy.id, "abd").ok, true, "bekleme doldu");
});

// ---- Günlük tik -----------------------------------------------------------

test("tickDaily hoşgörü ve uyumu sınırlar içinde tutar", () => {
  const st = freshState();
  F.ensure(st);
  const rng = seeded(11);
  for (let i = 0; i < 300; i++) {
    st.day += 1;
    F.tickDaily(st, rng);
    assert.ok(st.faith.harmony >= 0 && st.faith.harmony <= 100, "uyum sınırlı");
    assert.ok(
      st.faith.tolerance >= 0 && st.faith.tolerance <= 100,
      "hoşgörü sınırlı",
    );
  }
});

test("tickDaily hoşgörü eşiği olayını üretir", () => {
  const st = freshState();
  F.ensure(st);
  st.faith.harmony = 39;
  // Sabit rng → ortalamaya kayış
  const ev1 = F.tickDaily(st, () => 0.5);
  assert.ok(ev1.harmony >= 39, "uyum yükseldi");
  st.faith.harmony = 66;
  const ev2 = F.tickDaily(st, () => 0.5);
  assert.ok(ev2.harmony <= 66, "uyum düştü");
  assert.ok(ev2.event, "olay üretildi");
  assert.equal(ev2.event.type, "harmony-down");
});

// ---- Kayıt uyumu ----------------------------------------------------------

test("normalizeState eski kaydı tamamlar ve havuzu onarır", () => {
  const old = { day: 3, countryId: "turkiye" }; // faith alanı yok
  F.normalizeState(old);
  assert.ok(old.faith, "faith kuruldu");
  assert.equal(old.faith.religion, "İslam");
  assert.equal(old.faith.tolerance, 50);
  assert.equal(old.faith.harmony, 50);
  assert.equal(old.faith.pool.length, F.POOL_SIZE);

  const dirty = {
    countryId: "turkiye",
    faith: {
      religion: "İslam",
      culture: "X",
      tolerance: 500,
      harmony: -20,
      pool: [null, "bozuk", { id: "a", name: "b", religion: "İslam" }],
      sentLog: { abd: "yok" },
      envoyDay: "x",
      sentCount: "y",
    },
  };
  F.normalizeState(dirty);
  assert.equal(dirty.faith.tolerance, 100, "hoşgörü100'e kırpıldı");
  assert.equal(dirty.faith.harmony, 0, "uyum0'a kırpıldı");
  // Bozuk kayıtlar ayıklanır ve aynı çağrıda havuz yeniden doldurulur.
  assert.equal(
    dirty.faith.pool.length,
    F.POOL_SIZE,
    "havuz yeniden doldurulur",
  );
  for (const e of dirty.faith.pool) {
    assert.ok(typeof e.id === "string" && e.id, "temiz id");
    assert.ok(typeof e.name === "string" && e.name, "temiz isim");
    assert.ok(F.RELIGIONS.includes(e.religion), "geçerli din");
    assert.ok(Number.isFinite(e.skill), "beceri sayısal");
  }
  assert.deepEqual(
    plain(dirty.faith.sentLog),
    {},
    "bozuk gün günlüğü temizlendi",
  );
  assert.equal(dirty.faith.envoyDay, 0);
  assert.equal(dirty.faith.sentCount, 0);
});

// ---- Uzun koşu -------------------------------------------------------------

test("500 günlük koşu: gönderim + tik kararlı", () => {
  const st = freshState();
  F.ensure(st);
  st.money = 1000000;
  const rng = seeded(909);
  for (let i = 0; i < 500; i++) {
    st.day += 1;
    // Uygun her hedefe sırayla gönder (onaylı)
    for (const rel of st.diplomacy) {
      const gate = F.canSend(st, st.faith.pool[0].id, rel.countryId);
      if (gate.ok)
        F.send(st, st.faith.pool[0].id, rel.countryId, { approved: true });
    }
    F.tickDaily(st, rng);
    assert.ok(st.faith.harmony >= 0 && st.faith.harmony <= 100);
    assert.ok(st.faith.tolerance >= 0 && st.faith.tolerance <= 100);
    assert.ok(st.money >= 0, "hazine negatif değil");
    assert.ok(st.faith.sentCount >= 0);
    for (const rel of st.diplomacy)
      assert.ok(rel.relation >= 0 && rel.relation <= 100, "ilişki sınırlı");
  }
  assert.ok(st.day > 500, "günler ilerledi");
  assert.ok(st.faith.sentCount > 0, "en az bir gönderim yapıldı");
});
