"use strict";

// FAZ C15 — Tema/renk paleti birim testleri: tercih arındırma, kaydetme/
// yükleme, tema değiştirme ve palet doğrulaması.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/theme.js"];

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
const TH = data.theme;
const plain = (value) => JSON.parse(JSON.stringify(value));

test("tema ve palet listeleri", () => {
  assert.deepEqual(plain(TH.THEMES), ["dark", "light"]);
  assert.ok(TH.PALETTES.includes("turkiye"));
  assert.ok(TH.PALETTES.length >= 4);
  // DEFAULT_PREFS dışa aktarılmıyor → sanitizePrefs boş girdiden oku
  assert.deepEqual(plain(TH.sanitizePrefs(null)), {
    theme: "dark",
    palette: "turkiye",
  });
  assert.equal(typeof TH.STORAGE_KEY, "string");
});

test("sanitizePrefs geçersiz değerleri varsayılana çeker", () => {
  const dflt = { theme: "dark", palette: "turkiye" };
  assert.deepEqual(plain(TH.sanitizePrefs(null)), dflt);
  assert.deepEqual(plain(TH.sanitizePrefs("")), dflt);
  assert.deepEqual(plain(TH.sanitizePrefs("{bozuk")), dflt);
  assert.deepEqual(plain(TH.sanitizePrefs(12345)), dflt);
  assert.deepEqual(plain(TH.sanitizePrefs("[]")), dflt);

  const valid = TH.sanitizePrefs(
    JSON.stringify({ theme: "light", palette: "almanya" }),
  );
  assert.deepEqual(plain(valid), { theme: "light", palette: "almanya" });

  const invalid = TH.sanitizePrefs(
    JSON.stringify({ theme: "neon", palette: "yok", extra: 1 }),
  );
  assert.deepEqual(plain(invalid), dflt);
  assert.equal("extra" in invalid, false);
});

test("getPrefs kopya döner", () => {
  const prefs = TH.getPrefs();
  prefs.theme = "light";
  assert.notEqual(TH.getPrefs().theme, "light");
});

test("setTheme geçerli temayı kaydeder, geçersizi reddeder", () => {
  const storage = makeStorage();
  const R = loadData(storage);
  const out = R.theme.setTheme("light");
  assert.equal(out.theme, "light");
  assert.equal(R.theme.getPrefs().theme, "light");

  const bad = R.theme.setTheme("neon");
  assert.equal(bad.theme, "light"); // değişmedi
  assert.equal(R.theme.getPrefs().theme, "light");

  // Kalıcı
  const stored = JSON.parse(storage.getItem(R.theme.STORAGE_KEY));
  assert.equal(stored.theme, "light");
});

test("toggleTheme açık/kapalı arasında geçer", () => {
  const R = loadData(makeStorage());
  assert.equal(R.theme.getPrefs().theme, "dark");
  assert.equal(R.theme.toggleTheme().theme, "light");
  assert.equal(R.theme.toggleTheme().theme, "dark");
  assert.equal(R.theme.toggleTheme().theme, "light");
});

test("setPalette geçerli paleti uygular, geçersizi reddeder", () => {
  const storage = makeStorage();
  const R = loadData(storage);
  const out = R.theme.setPalette("abd");
  assert.equal(out.palette, "abd");
  assert.equal(R.theme.getPrefs().palette, "abd");

  const bad = R.theme.setPalette("yok-palet");
  assert.equal(bad.palette, "abd"); // değişmedi
  assert.equal(R.theme.getPrefs().palette, "abd");

  const stored = JSON.parse(storage.getItem(R.theme.STORAGE_KEY));
  assert.equal(stored.palette, "abd");
});

test("load kayıtlı tercihleri okur, bozuksa varsayılana döner", () => {
  const storage = makeStorage();
  storage.setItem(
    "yeni-ufuklar-theme",
    JSON.stringify({ theme: "light", palette: "japonya" }),
  );
  const R = loadData(storage);
  assert.deepEqual(plain(R.theme.load()), {
    theme: "light",
    palette: "japonya",
  });

  storage.setItem("yeni-ufuklar-theme", "{bozuk");
  const R2 = loadData(storage);
  assert.deepEqual(plain(R2.theme.load()), {
    theme: "dark",
    palette: "turkiye",
  });
});

test("init tercihleri yükler ve uygular", () => {
  const storage = makeStorage();
  storage.setItem(
    "yeni-ufuklar-theme",
    JSON.stringify({ theme: "light", palette: "brezilya" }),
  );
  const R = loadData(storage);
  const prefs = R.theme.init();
  assert.equal(prefs.theme, "light");
  assert.equal(prefs.palette, "brezilya");
  assert.deepEqual(plain(R.theme.getPrefs()), {
    theme: "light",
    palette: "brezilya",
  });
});

// 0.0.0-a21 — Ö41: sistem temasına uyum.
function loadWithSystem(storage, light) {
  const listeners = [];
  const media = {
    matches: light,
    addEventListener: (type, fn) => listeners.push(fn),
  };
  const context = vm.createContext({
    localStorage: storage,
    matchMedia: (q) => (q === "(prefers-color-scheme: light)" ? media : null),
  });
  for (const file of dataFiles) {
    vm.runInContext(readProjectFile(file), context, { filename: file });
  }
  return {
    TH: context.YeniUfuklarData.theme,
    flip(next) {
      media.matches = next;
      for (const fn of listeners) fn();
    },
  };
}

test("kayıtlı tema yokken sistem teması kullanılır", () => {
  const light = loadWithSystem(makeStorage(), true);
  assert.equal(light.TH.getPrefs().theme, "light");
  assert.equal(light.TH.followsSystem(), true);
  const dark = loadWithSystem(makeStorage(), false);
  assert.equal(dark.TH.getPrefs().theme, "dark");
});

test("oyuncunun seçtiği tema sistem temasından önce gelir", () => {
  const storage = makeStorage();
  storage.setItem(
    "yeni-ufuklar-theme",
    JSON.stringify({ theme: "dark", palette: "turkiye" }),
  );
  const R = loadWithSystem(storage, true);
  assert.equal(R.TH.getPrefs().theme, "dark");
  assert.equal(R.TH.followsSystem(), false);
  R.flip(false);
  R.flip(true);
  assert.equal(R.TH.getPrefs().theme, "dark");
});

test("seçim yapılmadıysa sistem teması değişince tema da değişir", () => {
  const R = loadWithSystem(makeStorage(), false);
  R.flip(true);
  assert.equal(R.TH.getPrefs().theme, "light");
  R.TH.setTheme("dark");
  R.flip(true);
  assert.equal(R.TH.getPrefs().theme, "dark");
  assert.equal(R.TH.followsSystem(), false);
});

test("palet kaydı temayı kilitlemez; tema seçilince kaydedilir", () => {
  const storage = makeStorage();
  const R = loadWithSystem(storage, true);
  R.TH.setPalette("japonya");
  const stored = JSON.parse(storage.getItem(R.TH.STORAGE_KEY));
  assert.equal(stored.palette, "japonya");
  assert.equal("theme" in stored, false);
  const again = loadWithSystem(storage, false);
  assert.equal(again.TH.getPrefs().theme, "dark");
  assert.equal(again.TH.getPrefs().palette, "japonya");
  again.TH.setTheme("light");
  assert.equal(JSON.parse(storage.getItem(R.TH.STORAGE_KEY)).theme, "light");
});

test("matchMedia yoksa koyu tema", () => {
  const R = loadData(makeStorage());
  assert.equal(R.theme.systemTheme(), "dark");
  assert.equal(R.theme.getPrefs().theme, "dark");
});
