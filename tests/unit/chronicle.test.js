"use strict";

// FAZ C15 — Oyun kroniği birim testleri: tür kümesi (C12'deki 4 yeni tür
// dahil), kayıt arındırma, ekleme/kısıt, sistem kaydı ve v1/v2 → v3 göçü.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/chronicle.js"];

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
const C = data.chronicle;

const plain = (value) => JSON.parse(JSON.stringify(value));

function freshState(over = {}) {
  return { day: 5, chronicle: [], ...over };
}

test("0.28.0 · kronik dolunca önce eski haber/sistem satırları silinir", () => {
  const state = freshState({ day: 1 });
  for (let i = 1; i <= 520; i++) {
    state.day = i;
    C.append(state, {
      type: i % 2 ? "haber" : "savas",
      title: `Kayıt ${i}`,
    });
  }
  assert.equal(state.chronicle.length, 500);
  // En eski savaş kaydı (gün 2) duruyor, en eski haberler silindi.
  assert.equal(state.chronicle[0].title, "Kayıt 2");
  assert.equal(state.chronicle[0].type, "savas");
});

test("0.28.0 · aynı başlık ve metin 30 gün içinde iki kez yazılmaz", () => {
  const state = freshState({ day: 10 });
  assert.equal(
    C.append(state, { type: "haber", title: "A", detail: "x" }),
    true,
  );
  state.day = 20;
  assert.equal(
    C.append(state, { type: "haber", title: "A", detail: "x" }),
    false,
  );
  state.day = 45;
  assert.equal(
    C.append(state, { type: "haber", title: "A", detail: "x" }),
    true,
  );
});

test("tür kümesi C7-C12 türlerini de içeriyor", () => {
  assert.equal(C.TYPES.length, 13);
  for (const type of [
    "olay",
    "savas",
    "diplomasi",
    "arastirma",
    "ekonomi",
    "casusluk",
    "hizip",
    "kriz",
    "sistem",
    "kultur",
    "isyan",
    "afet",
    "haber",
  ]) {
    assert.ok(C.TYPES.includes(type), `eksik tür: ${type}`);
  }
  assert.equal(C.LIMIT, 500);
});

test("sanitize geçerli kaydı olduğu gibi arındırır", () => {
  const out = C.sanitize(
    [
      {
        day: 3,
        type: "haber",
        title: "Başlık",
        detail: "Açıklama",
        result: "Sonuç",
      },
    ],
    10,
  );
  assert.equal(out.length, 1);
  assert.deepEqual(plain(out[0]), {
    day: 3,
    type: "haber",
    title: "Başlık",
    detail: "Açıklama",
    result: "Sonuç",
  });
});

test("sanitize bilinmeyen türü 'olay'a düşürür", () => {
  const out = C.sanitize(
    [{ day: 2, type: "olmayan-tur", title: "X", detail: "", result: "" }],
    10,
  );
  assert.equal(out.length, 1);
  assert.equal(out[0].type, "olay");
  assert.equal(out[0].detail, "");
  assert.equal(out[0].result, "");
});

test("sanitize gün sınırı ve başlık uzunluğunu zorlar", () => {
  const bad = [
    { day: 0, type: "olay", title: "X" },
    { day: 11, type: "olay", title: "X" },
    { day: "3", type: "olay", title: "X" },
    { day: 3, type: "olay" }, // title yok
    { day: 3, type: "olay", title: "x".repeat(161) },
    null,
    [],
    "dize",
  ];
  assert.equal(plain(C.sanitize(bad, 10)).length, 0);
});

test("sanitize liste boyutunu LIMIT ile sınırlar", () => {
  const list = [];
  for (let i = 1; i <= 520; i++) {
    list.push({ day: i, type: "olay", title: `Kayıt ${i}` });
  }
  const out = C.sanitize(list, 600);
  assert.equal(out.length, 500);
  assert.equal(out[out.length - 1].title, "Kayıt 520");
  assert.equal(out[0].title, "Kayıt 21");
});

test("sanitize gün sınırını aşan kayıtları atar", () => {
  const out = C.sanitize(
    [
      { day: 3, type: "olay", title: "Geçerli" },
      { day: 99, type: "olay", title: "İleri gün" },
      { day: 4, type: "olay", title: "Diğer" },
    ],
    10,
  );
  assert.equal(out.length, 2);
  assert.equal(out[0].title, "Geçerli");
  assert.equal(out[1].title, "Diğer");
});

test("append kaydı yazar ve doğru türde saklar", () => {
  const state = freshState();
  assert.equal(C.append(state, { type: "afet", title: "Deprem" }), true);
  assert.equal(state.chronicle.length, 1);
  assert.equal(state.chronicle[0].type, "afet");
  assert.equal(state.chronicle[0].day, 5); // state.day'den
  assert.equal(
    C.append(state, { type: "haber", title: "Haber", day: 6 }),
    false,
  );
  assert.equal(state.chronicle.length, 1); // gün sınırı aşıldı → yazılmadı
});

test("append geçersiz girdiyi reddeder", () => {
  const state = freshState();
  assert.equal(C.append(null, { title: "X" }), false);
  assert.equal(C.append(state, null), false);
  assert.equal(C.append(state, "dize"), false);
  assert.equal(C.append(state, { day: 5 }), false); // title yok
  assert.equal(state.chronicle.length, 0);
});

test("append kronik dizisini otomatik oluşturur", () => {
  const state = { day: 2, chronicle: null };
  assert.equal(C.append(state, { type: "sistem", title: "Başlangıç" }), true);
  assert.ok(Array.isArray(state.chronicle));
  assert.equal(state.chronicle.length, 1);
});

test("logSystem 'sistem' türünde kayıt açar", () => {
  const state = freshState();
  assert.equal(C.logSystem(state, "Oyun başladı", "Türkiye"), true);
  assert.equal(state.chronicle[0].type, "sistem");
  assert.equal(state.chronicle[0].title, "Oyun başladı");
  assert.equal(state.chronicle[0].detail, "Türkiye");
});

test("valid şekil denetimi yapar", () => {
  assert.equal(C.valid([]), true);
  assert.equal(
    C.valid([{ day: 1, type: "olay", title: "X", detail: "", result: "" }]),
    true,
  );
  assert.equal(C.valid(null), false);
  assert.equal(C.valid("dize"), false);
  assert.equal(C.valid([{ day: 1, type: "olay" }]), false); // title yok
  assert.equal(C.valid([{ day: 0, type: "olay", title: "X" }]), false);
  // Bilinmeyen tür reddedilmez, "olay"a normalize edilir.
  assert.equal(
    C.valid([{ day: 1, type: "gecersiz", title: "X", detail: "", result: "" }]),
    true,
  );
  // Limit aşımı → reddet
  const tooMany = [];
  for (let i = 1; i <= 501; i++) {
    tooMany.push({ day: i, type: "olay", title: "X", detail: "", result: "" });
  }
  assert.equal(C.valid(tooMany), false);
});

test("migrate v1/v2 olaylarını kroniğe dönüştürür", () => {
  const saved = {
    version: 2,
    events: [
      { day: 3, title: "Olay A", detail: "Açıklama A" },
      { day: 7, title: "Olay B", detail: "Açıklama B" },
    ],
  };
  const out = C.migrate(plain(saved));
  assert.equal(out.version, 3);
  assert.equal(out.chronicle.length, 2);
  assert.equal(out.chronicle[0].type, "olay");
  assert.equal(out.chronicle[0].title, "Olay A");
  assert.equal(out.chronicle[0].result, "");
  assert.equal(out.events.length, 2); // olaylar korunur
});

test("migrate v3 kaydında kroniği arındırır", () => {
  const out = C.migrate({
    version: 3,
    chronicle: [
      { day: 2, type: "savas", title: "Savaş", detail: "", result: "" },
      { day: 999, type: "olay", title: "İleri" },
      "bozuk", // şekil dışı → atılır
    ],
  });
  assert.equal(out.version, 3);
  // migrate maxDay = Infinity kullanır; yalnız bozuk kayıt elenir.
  assert.equal(out.chronicle.length, 2);
  assert.equal(out.chronicle[0].type, "savas");
  assert.equal(out.chronicle[1].title, "İleri");
});

test("migrate kroniği olmayan v3 kaydına boş dizi koyar", () => {
  const out = C.migrate({ version: 3, state: {} });
  assert.equal(plain(out.chronicle).length, 0);
  // Geçersiz sürüm olduğu gibi döner
  assert.deepEqual(C.migrate({ version: 99 }), { version: 99 });
  assert.equal(C.migrate(null), null);
});
