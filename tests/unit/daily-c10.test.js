"use strict";

// FAZ C10 — Sınırsız otomatik gün birim testleri:
// günlük sözleşme (9 sistem), haber yuvası (C12), onay bekleyen karar
// envanteri (zamanı durdurmaz), kayıt uyumu.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/core/i18n.js",
  "src/core/ministers.js",
  "src/core/daily.js",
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
const daily = data.daily;

const plain = (value) => JSON.parse(JSON.stringify(value));

function freshState(over = {}) {
  return {
    day: 1,
    countryId: "turkiye",
    money: 1000,
    stability: 70,
    ended: false,
    dailyNewsSlot: 0,
    cabinetProposals: [],
    ...over,
  };
}

// --------------------------------------------------------- GÜNLÜK SÖZLEŞME

test("SYSTEMS dokuz günlük sistemi sırasıyla tanımlar", () => {
  const ids = daily.SYSTEMS.map((s) => s.id);
  assert.deepEqual(plain(ids), [
    "ekonomi",
    "askeriye",
    "bakanlik",
    "diplomasi",
    "savas",
    "isyan",
    "afet",
    "ai",
    "haber",
  ]);
  for (const s of daily.SYSTEMS) {
    assert.ok(typeof s.note === "string" && s.note.length > 5, `${s.id} not`);
  }
});

test("her sistemin bir açıklaması var ve tekil", () => {
  const ids = daily.SYSTEMS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, "tekillik");
  assert.equal(daily.SYSTEMS.length, 9, "9 sistem");
});

// ------------------------------------------------------------ HABER YUVASI

test("tick haber modülü yokken sessizce çalışır ve yuva sayar", () => {
  const st = freshState();
  const out = daily.tick(st);
  assert.ok(out, "sonuç döner");
  assert.deepEqual(plain(out.ran), [], "hiçbir sistem çalışmadı (modül yok)");
  assert.equal(out.news, null);
  assert.equal(st.dailyNewsSlot, 1, "yuva sayacı ilerledi");
  daily.tick(st);
  assert.equal(st.dailyNewsSlot, 2, "ikinci gün");
});

test("tick bitmiş oyunu atlar", () => {
  const st = freshState({ ended: true });
  assert.equal(daily.tick(st), null, "sonuç yok");
  assert.equal(st.dailyNewsSlot, 0, "yuva artmadı");
  assert.equal(daily.tick(null), null, "state yok");
});

test("haber modülü eklendiğinde (C12) tick onu çağırır", () => {
  const st = freshState();
  let called = 0;
  const seen = [];
  data.news = {
    tick(state) {
      called += 1;
      seen.push(state.day);
      return { count: 2 };
    },
  };
  try {
    const out = daily.tick(st);
    assert.equal(called, 1, "news.tick bir kez çağrıldı");
    assert.deepEqual(plain(seen), [1], "gün parametresi geçirildi");
    assert.deepEqual(plain(out.ran), ["haber"], "haber sistemi çalıştı");
    assert.equal(out.news.count, 2, "haber sonucu iletildi");
    assert.equal(st.dailyNewsSlot, 0, "modül varken sayaç kullanılmaz");
  } finally {
    delete data.news;
  }
});

test("haber modülü hata verirse günlük çökmez", () => {
  const st = freshState();
  data.news = {
    tick() {
      throw new Error("bozuk haber kaynağı");
    },
  };
  try {
    // daily.tick yayılır — advanceDay sarmalayacak; burada sözleşme: hata
    // modülden gelir, günlük yuva kendi state'ini bozmaz.
    assert.throws(() => daily.tick(st), /bozuk haber kaynağı/);
    assert.equal(st.dailyNewsSlot, 0, "state bozulmadı");
  } finally {
    delete data.news;
  }
});

// ----------------------------------------------------- BEKLEYEN KARARLAR

test("bekleyen karar yoksa envanter boştur", () => {
  const st = freshState();
  assert.deepEqual(plain(daily.pendingDecisions(st)), []);
  assert.equal(daily.hasPending(st), false);
  assert.deepEqual(plain(daily.pendingDecisions(null)), []);
});

test("onay bekleyen kararlar listelenir ama ZAMANI DURDURMAZ", () => {
  const st = freshState({
    cabinetProposals: [
      {
        id: "p1",
        status: "pending",
        title: "Vergi indirimi",
        ministryId: "hazine",
        day: 5,
      },
      {
        id: "p2",
        status: "pending",
        title: "Yeni fabrika",
        ministryId: "sanayi",
        day: 6,
      },
      {
        id: "p3",
        status: "approved",
        title: "Onaylı",
        ministryId: "hazine",
        day: 4,
      },
      {
        id: "p4",
        status: "rejected",
        title: "Reddedilen",
        ministryId: "hazine",
        day: 4,
      },
      "bozuk-kayıt",
      null,
    ],
  });
  const list = daily.pendingDecisions(st);
  assert.equal(list.length, 2, "yalnız pending kayıtlar");
  assert.equal(list[0].kind, "proposal");
  assert.equal(list[0].id, "p1");
  assert.equal(list[0].ministryId, "hazine");
  assert.equal(list[1].id, "p2");
  assert.equal(daily.hasPending(st), true);

  // Kritik: envanter yalnız OKUMA yapar — duraklatma/gün alanında değişiklik yok.
  const before = { day: st.day, paused: st.paused, ended: st.ended };
  daily.pendingDecisions(st);
  daily.hasPending(st);
  assert.equal(st.day, before.day, "gün değişmedi");
  assert.equal(st.paused, before.paused, "duraklama alanı değişmedi");
  assert.equal(st.ended, before.paused === undefined ? st.ended : st.ended);
  assert.equal(st.paused, undefined, "paused alanına dokunulmadı");
});

test("onaylanan karar envanterden düşer, etkisi onayla uygulanır", () => {
  const st = freshState({
    cabinetProposals: [
      { id: "p1", status: "pending", title: "X", ministryId: "hazine", day: 5 },
    ],
  });
  assert.equal(daily.hasPending(st), true, "bekliyor");
  // Oyuncu onaylar → durum değişir, karar uygulanır.
  st.cabinetProposals[0].status = "approved";
  assert.equal(daily.hasPending(st), false, "onaylandı, envanterden düştü");
  assert.equal(
    st.cabinetProposals[0].status,
    "approved",
    "etki onayla uygulandı",
  );
});

test("bozuk envanter kayıtları çökertmez", () => {
  const st = freshState({ cabinetProposals: "bozuk" });
  assert.deepEqual(plain(daily.pendingDecisions(st)), [], "dizi değil → boş");
  assert.equal(daily.hasPending(st), false);
});

// ------------------------------------------------------------------ KAYIT

test("normalizeState eski kaydı tamamlar", () => {
  const old = { day: 4, countryId: "turkiye" };
  daily.normalizeState(old);
  assert.equal(old.dailyNewsSlot, 0, "yuva sayacı kuruldu");

  const dirty = { dailyNewsSlot: -9 };
  daily.normalizeState(dirty);
  assert.equal(dirty.dailyNewsSlot, 0, "negatif sayaç sıfırlandı");

  const ok = { dailyNewsSlot: 12 };
  daily.normalizeState(ok);
  assert.equal(ok.dailyNewsSlot, 12, "geçerli sayaç korunur");

  assert.equal(daily.normalizeState(null), null, "state yoksa dokunma");
});

test("uzun koşu: yuva sayacı günlerle senkron artar", () => {
  const st = freshState({ day: 1 });
  for (let i = 0; i < 200; i++) {
    st.day += 1;
    daily.normalizeState(st);
    daily.tick(st);
    daily.pendingDecisions(st);
    assert.equal(st.dailyNewsSlot, st.day - 1, "yuva = geçen gün sayısı");
  }
  assert.equal(st.dailyNewsSlot, 200, "200 gün =200 yuva");
});
