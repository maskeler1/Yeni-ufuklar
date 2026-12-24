"use strict";

// FAZ C15 — Rekorlar birim testleri: boş kayıt şeması, arındırma, oyun sonucu
// işleme ve localStorage kabuğu.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/records.js"];

function readProjectFile(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function makeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => void map.set(key, String(value)),
    removeItem: (key) => void map.delete(key),
    clear: () => map.clear(),
    _dump: () => Object.fromEntries(map),
  };
}

function loadData(storage) {
  const context = vm.createContext(storage ? { localStorage: storage } : {});
  for (const file of dataFiles) {
    vm.runInContext(readProjectFile(file), context, { filename: file });
  }
  return context.YeniUfuklarData;
}

const data = loadData(makeStorage());
const REC = data.records;
const plain = (value) => JSON.parse(JSON.stringify(value));

test("boş rekor şeması tanımlı", () => {
  const empty = REC.emptyRecords();
  assert.equal(empty.games, 0);
  assert.equal(empty.wins, 0);
  for (const key of REC.BEST_KEYS) {
    assert.equal(empty[key], 0, `eksik anahtar: ${key}`);
  }
  assert.equal(REC.STORAGE_KEY, "yeni-ufuklar-records");
});

test("sanitize bozuk girdiyi şemaya çeker", () => {
  assert.deepEqual(plain(REC.sanitize(null)), plain(REC.emptyRecords()));
  assert.deepEqual(plain(REC.sanitize("dize")), plain(REC.emptyRecords()));
  assert.deepEqual(plain(REC.sanitize("{bozuk")), plain(REC.emptyRecords()));
  assert.deepEqual(plain(REC.sanitize(12345)), plain(REC.emptyRecords()));

  const dirty = REC.sanitize(
    JSON.stringify({ games: "3", wins: -5, bestScore: 10 ** 19, gizli: 1 }),
  );
  assert.equal(dirty.games, 3);
  assert.equal(dirty.wins, 0);
  assert.equal(dirty.bestScore, 1e18); // tavan uygulandı (0.34.0: 10^18)
  assert.equal("gizli" in dirty, false);
});

test("recordGame oyun sayısını ve galibiyeti artırır", () => {
  const base = REC.emptyRecords();
  const { records, improved } = REC.recordGame(base, { won: true });
  assert.equal(records.games, 1);
  assert.equal(records.wins, 1);
  assert.equal(improved.length, 0);

  const { records: r2 } = REC.recordGame(records, { won: false });
  assert.equal(r2.games, 2);
  assert.equal(r2.wins, 1);
});

test("recordGame iyileşen rekorları raporlar", () => {
  const base = REC.emptyRecords();
  const { records, improved } = REC.recordGame(base, {
    won: false,
    score: 1200,
    day: 45,
    money: 8000,
    tech: 6,
    achievements: 4,
  });
  assert.equal(records.bestScore, 1200);
  assert.equal(records.bestDay, 45);
  assert.equal(records.bestMoney, 8000);
  assert.equal(records.bestTech, 6);
  assert.equal(records.bestAchievements, 4);
  assert.equal(improved.length, 5);

  // Kötüleşen değer rekoru bozmaz
  const worse = REC.recordGame(records, { won: false, score: 10, day: 3 });
  assert.equal(worse.records.bestScore, 1200);
  assert.equal(worse.records.bestDay, 45);
  assert.equal(worse.improved.length, 0);
});

test("recordGame NaN/bozuk özetle çökmez", () => {
  const { records, improved } = REC.recordGame(REC.emptyRecords(), {
    won: "evet",
    score: NaN,
    day: "yüz",
  });
  assert.equal(records.games, 1);
  assert.equal(records.wins, 0); // won !== true
  assert.equal(improved.length, 0);
  // Özet yoksa sadece sayaçlar artar
  const { records: r2 } = REC.recordGame(records, null);
  assert.equal(r2.games, 2);
});

test("load/save yerel depolama ile çalışır", () => {
  const storage = makeStorage();
  const R = loadData(storage);
  const before = R.records.load();
  assert.equal(before.games, 0);

  const { records } = R.records.recordGame(before, { won: true, score: 500 });
  R.records.save(records);
  assert.ok(storage.getItem(R.records.STORAGE_KEY));

  const after = R.records.load();
  assert.equal(after.games, 1);
  assert.equal(after.wins, 1);
  assert.equal(after.bestScore, 500);
});

test("load depolama yoksa/bozuksa boş şema döner", () => {
  const noStorage = loadData(null);
  assert.deepEqual(
    plain(noStorage.records.load()),
    plain(noStorage.records.emptyRecords()),
  );

  const broken = makeStorage();
  broken.getItem = () => "{bozuk-json";
  const R = loadData(broken);
  assert.deepEqual(plain(R.records.load()), plain(R.records.emptyRecords()));
});

test("submit kaydı kalıcılaştırır ve iyileşmeleri döndürür", () => {
  const storage = makeStorage();
  const R = loadData(storage);
  const first = R.records.submit({ won: true, score: 900, day: 30 });
  assert.equal(first.records.games, 1);
  assert.ok(first.improved.includes("bestScore"));

  const second = R.records.submit({ won: false, score: 400 });
  assert.equal(second.records.games, 2);
  assert.equal(second.improved.length, 0);
  assert.equal(second.records.bestScore, 900);

  const stored = JSON.parse(storage.getItem(R.records.STORAGE_KEY));
  assert.equal(stored.games, 2);
});
