"use strict";

// FAZ C12 — Dünya haberleri birim testleri:
//9 kategori, tarih/ülke/açıklama, durumdan türetilen kaynaklar,
// **eski haberler silinmez → kroniğe yazılır**, kayıt uyumu.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/core/i18n.js",
  "src/core/chronicle.js",
  "src/core/news.js",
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
const N = data.news;

const plain = (value) => JSON.parse(JSON.stringify(value));

function seeded(seed = 4242) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Zengin bir durum:9 kategorinin de kaynağı olsun.
function richState(over = {}) {
  const st = {
    day: 20,
    countryId: "turkiye",
    money: 3000,
    stability: 65,
    tech: 4,
    researched: ["a", "b", "c"],
    ended: false,
    news: [],
    newsLastDay: 0,
    chronicle: [],
    faith: { harmony: 60, tolerance: 55 },
    // 0.0.0-a6 — savaş kaydının gerçek biçimi (core/war.js).
    wars: [
      {
        id: "war-3-1",
        phase: "active",
        startDay: 3,
        attacker: { iso: "TUR", countryId: "turkiye", name: "Türkiye" },
        defender: { iso: "USA", countryId: "abd", name: "ABD" },
      },
    ],
    unrest: { active: { type: "grev", severity: 2, day: 19 } },
    disaster: {
      reports: [
        {
          type: "sel",
          countryId: "turkiye",
          city: "Ankara",
          title: "Şiddetli Sel",
          deaths: 120,
          damage: 300,
          day: 19,
        },
      ],
      active: null,
      lastDay: 19,
    },
    diplomacy: [
      { countryId: "almanya", relation: 80, trade: true, alliance: true },
      { countryId: "abd", relation: 5, trade: false, alliance: false },
      { countryId: "japonya", relation: 40, trade: true, alliance: false },
    ],
    rivals: [
      { id: "abd", name: "ABD" },
      { id: "almanya", name: "Almanya" },
    ],
    ...over,
  };
  N.normalizeState(st);
  return st;
}

// ---------------------------------------------------------------- KATEGORİLER

test("9 haber kategorisi var ve her birinin ikonu/etiketi var", () => {
  assert.equal(N.CATEGORIES.length, 9, "9 kategori");
  const ids = N.CATEGORIES.map((c) => c.id);
  assert.deepEqual(plain(ids), [
    "ekonomi",
    "siyaset",
    "diplomasi",
    "savas",
    "teknoloji",
    "ticaret",
    "dogal",
    "ic",
    "kultur",
  ]);
  for (const c of N.CATEGORIES) {
    assert.ok(typeof c.icon === "string" && c.icon.length > 0, `${c.id} ikon`);
    assert.ok(
      typeof c.label === "string" && c.label.length > 2,
      `${c.id} etiket`,
    );
  }
  assert.equal(new Set(ids).size, 9, "kategori tekil");
});

// ------------------------------------------------------------------- KAYNAKLAR

test("sources gerçek oyun durumundan9 kategorinin de kaynağını bulur", () => {
  const st = richState();
  const found = new Set(N.sources(st).map((x) => x.category));
  for (const id of N.CATEGORIES.map((c) => c.id)) {
    assert.ok(found.has(id), `kaynak var: ${id}`);
  }
  for (const src of N.sources(st)) {
    assert.ok(typeof src.text === "string" && src.text.length > 5, "açıklama");
    assert.ok(
      N.CATEGORIES.some((c) => c.id === src.category),
      "geçerli kategori",
    );
    assert.ok("countryId" in src, "ülke alanı var (null olabilir)");
  }
});

test("sources boş/bozuk durumda çökmez", () => {
  assert.deepEqual(plain(N.sources(null)), []);
  assert.deepEqual(plain(N.sources({})), []);
  assert.deepEqual(plain(N.sources("bozuk")), []);
});

// ----------------------------------------------------------------------- TİK

test("tick haber üretir: tarih/ülke/açıklama dolu", () => {
  const st = richState();
  const item = N.tick(st, () => 0.01); // düşük rng → tetik
  assert.ok(item, "haber üretildi");
  assert.ok(
    N.CATEGORIES.some((c) => c.id === item.category),
    "geçerli kategori",
  );
  assert.ok(item.day === st.day, "tarih = gün");
  assert.ok(typeof item.text === "string" && item.text.length > 5, "açıklama");
  assert.ok(typeof item.id === "string" && item.id, "kimlik");
  assert.ok(typeof item.icon === "string" && item.icon, "ikon");
  assert.equal(st.news.length, 1, "haber listesine eklendi");
  assert.equal(st.newsLastDay, st.day, "son yayın günü");
});

test("tick olasılık ve minimum aralık uygular", () => {
  const st = richState();
  assert.equal(
    N.tick(st, () => 0.99),
    null,
    "yüksek rng → haber yok",
  );
  assert.ok(
    N.tick(st, () => 0.01),
    "düşük rng → haber var",
  );
  assert.equal(
    N.tick(st, () => 0.01),
    null,
    "aynı gün ikinci haber yok",
  );
  st.day += 1;
  assert.ok(
    N.tick(st, () => 0.01),
    "ertesi gün",
  );

  const ended = richState({ ended: true });
  assert.equal(
    N.tick(ended, () => 0.01),
    null,
    "oyun bitti",
  );
});

test("tick bozuk durumda çökmez", () => {
  assert.equal(
    N.tick(null, () => 0.01),
    null,
  );
  assert.equal(
    N.tick("bozuk", () => 0.01),
    null,
  );
});

// ---------------------------------------------------- ESKİ HABERLER SİLİNMEZ

test("ESKİ HABERLER SİLİNMEZ: her haber kalıcı kroniğe yazılır", () => {
  const st = richState();
  // 0.28.0: aynı haber 30 gün içinde kroniğe ikinci kez yazılmaz; testte
  // haberler arası 31 gün bırakılır.
  for (let i = 0; i < 12; i++) {
    st.day += 31;
    st.newsLastDay = 0;
    N.tick(st, () => 0.01);
  }
  assert.ok(st.news.length >= 5, `haber birikti: ${st.news.length}`);
  assert.ok(
    st.chronicle.length >= st.news.length,
    "kronik en az haber sayısı kadar",
  );

  // Kronikteki haber kayıtları silinmez — gün sırası korunur ve azalmaz.
  const newsEntries = st.chronicle.filter((e) => e.type === "haber");
  assert.ok(newsEntries.length >= st.news.length, "kronikte tüm haberler var");
  const firstDay = newsEntries[newsEntries.length - 1].title;
  assert.ok(firstDay.length > 0, "kronik kaydı başlık içerir");

  // Listeyi temizlesek bile kronik kalır.
  st.news = [];
  N.normalizeState(st);
  assert.equal(st.news.length, 0, "liste temizlendi");
  assert.ok(
    st.chronicle.filter((e) => e.type === "haber").length >= 5,
    "kronik haberleri DURUYOR (silinmedi)",
  );
});

test("haber listesi limiti uygulanır, kronik limiti uygulanmaz", () => {
  const st = richState();
  const total = N.NEWS_LIMIT + 20;
  for (let i = 0; i < total; i++) {
    st.day += 31;
    st.newsLastDay = 0;
    N.tick(st, () => 0.01);
  }
  assert.ok(st.news.length <= N.NEWS_LIMIT, `liste limiti: ${st.news.length}`);
  const chron = st.chronicle.filter((e) => e.type === "haber");
  assert.ok(
    chron.length > N.NEWS_LIMIT,
    `kronik limiti UYGULANMAZ: ${chron.length}`,
  );
});

test("0.28.0 · aynı haber 30 gün içinde kroniğe tekrar yazılmaz", () => {
  const st = richState();
  for (let i = 0; i < 10; i++) {
    st.day += 1;
    st.newsLastDay = 0;
    N.tick(st, () => 0.01);
  }
  const chron = st.chronicle.filter((e) => e.type === "haber");
  assert.ok(chron.length >= 1);
  assert.ok(chron.length < 10, `tekrarlar ayıklandı: ${chron.length}`);
});

// ------------------------------------------------------------------ KAYIT

test("normalizeState eski kaydı tamamlar ve bozuk haberleri ayıklar", () => {
  const old = { day: 4, countryId: "turkiye" };
  N.normalizeState(old);
  assert.deepEqual(plain(old.news), [], "haber listesi kuruldu");
  assert.equal(old.newsLastDay, 0);

  const dirty = {
    news: [
      { id: "n1", category: "ekonomi", text: "Petrol düştü.", day: 5 },
      { id: "n2", category: "boyle-bir-kategori", text: "x", day: 5 },
      { id: "n3", category: "savas" }, // açıklamasız
      "bozuk",
      null,
    ],
    newsLastDay: -7,
  };
  N.normalizeState(dirty);
  assert.equal(dirty.news.length, 1, "yalnız geçerli haber kaldı");
  assert.equal(dirty.news[0].category, "ekonomi");
  assert.equal(dirty.newsLastDay, 0, "negatif gün onarıldı");
});

// ------------------------------------------------- SAVAŞ HABERİ (madde 4)

test("savaş haberi gerçek tarafları ve savaşın gününü yazar", () => {
  const st = richState({ day: 20 });
  const war = N.sources(st).find((x) => x.category === "savas");
  assert.ok(war, "süren savaş haber kaynağı");
  assert.doesNotMatch(war.text, /\?/, "taraf adı soru işareti değil");
  assert.match(war.text, /turkiye — ABD/);
  assert.match(war.text, /\(3\. günden beri\)/, "savaşın başladığı gün");
  assert.equal(war.countryId, "turkiye");
});

test("biten savaş haber olmaz; 30 günlük koşuda 'Savaş sürüyor' yok", () => {
  const st = richState({ day: 40 });
  st.wars[0].phase = "ended";
  st.wars[0].endedDay = 30;
  assert.equal(N.activeWarOf(st), null);
  assert.ok(!N.sources(st).some((x) => x.category === "savas"));
  const rng = seeded(7);
  for (let i = 0; i < 30; i++) {
    st.day += 1;
    N.tick(st, rng);
  }
  const lines = st.chronicle.filter((e) =>
    /Savaş sürüyor|War continues/.test(`${e.title ?? ""} ${e.detail ?? ""}`),
  );
  assert.equal(lines.length, 0);
});

test("eski biçimdeki savaş kaydı (peace/attackerId) haber üretmez", () => {
  const st = richState({ day: 20 });
  st.wars = [{ attackerId: "turkiye", defenderId: "abd", peace: false }];
  assert.equal(N.activeWarOf(st), null);
  assert.ok(!N.sources(st).some((x) => x.category === "savas"));
});

// --------------------------------------------------------------- UZUN KOŞU

test("200 günlük koşu: haber birikir, kronik büyür, alanlar korunur", () => {
  const st = richState({ day: 1 });
  const rng = seeded(31337);
  const before = st.chronicle.length;
  for (let i = 0; i < 200; i++) {
    st.day += 1;
    N.normalizeState(st);
    N.tick(st, rng);
    assert.ok(st.news.length <= N.NEWS_LIMIT, "liste limiti");
    for (const n of st.news) {
      assert.ok(
        N.CATEGORIES.some((c) => c.id === n.category),
        "kategori geçerli",
      );
      assert.ok(typeof n.text === "string" && n.text.length > 0, "açıklama");
      assert.ok(Number.isInteger(n.day) && n.day > 0, "tarih");
    }
  }
  const chron = st.chronicle.filter((e) => e.type === "haber");
  assert.ok(chron.length > 0, "kronikte haber var");
  assert.ok(st.chronicle.length >= before, "kronik azalmadı");
  assert.ok(st.news.length > 0, "liste dolu");
});
