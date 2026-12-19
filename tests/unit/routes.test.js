"use strict";

// FAZ C15 — Ticaret rotaları birim testleri: arındırma, aç/kapat/koruma
// durumları, savaş kesiği ve akış çarpanı.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/i18n.js", "src/core/routes.js"];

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
const R = data.routes;

const plain = (value) => JSON.parse(JSON.stringify(value));

// war.js ağır bağımlılıklar istiyor; rotalar yalnız cooldownRemaining kullanıyor.
function setWar(cooldownRemaining) {
  data.war = { cooldownRemaining };
}

function freshState(over = {}) {
  return {
    day: 10,
    money: 500,
    diplomacy: [{ countryId: "rusya", trade: true }],
    routes: [],
    ...over,
  };
}

const NOT_AT_WAR = () => 0;
const AT_WAR = () => 3;

test("sabitler tanımlı", () => {
  assert.equal(R.PROTECT_COST, 100);
});

test("atWar yalnız savaşta olduğunda true döner", () => {
  setWar(NOT_AT_WAR);
  assert.equal(R.atWar(freshState(), "rusya"), false);
  setWar(AT_WAR);
  assert.equal(R.atWar(freshState(), "rusya"), true);
  // Diplomasi kaydı yoksa savaş sayılmaz
  assert.equal(R.atWar(freshState({ diplomacy: [] }), "rusya"), false);
  // war modülü yoksa false
  delete data.war;
  assert.equal(R.atWar(freshState(), "rusya"), false);
  setWar(NOT_AT_WAR);
});

test("findRoute kaydı bulur", () => {
  const state = freshState({
    routes: [
      { countryId: "rusya", active: true, protected: false, warCut: false },
    ],
  });
  assert.equal(R.findRoute(state, "rusya").countryId, "rusya");
  assert.equal(R.findRoute(state, "almanya"), null);
  assert.equal(R.findRoute({}, "rusya"), null);
  assert.equal(R.findRoute({ routes: "dize" }, "rusya"), null);
});

test("sanitizeRoutes kayıtları normalize eder", () => {
  const out = R.sanitizeRoutes(
    [
      { countryId: "rusya", active: true, protected: true, warCut: true },
      { countryId: "almanya" }, // eksik alanlar varsayılana çekilir
      { countryId: 5 }, // dize değil → at
      null,
      { countryId: "x".repeat(50) }, // çok uzun → at
    ],
    null,
  );
  assert.equal(out.length, 2);
  assert.deepEqual(plain(out[0]), {
    countryId: "rusya",
    active: true,
    protected: true,
    warCut: true,
  });
  assert.deepEqual(plain(out[1]), {
    countryId: "almanya",
    active: true,
    protected: false,
    warCut: false,
  });
  assert.equal(plain(R.sanitizeRoutes("dize", null)).length, 0);
  assert.equal(plain(R.sanitizeRoutes(null, null)).length, 0);
});

test("sanitizeRoutes savaş halindeki rotaları eler ve 20 ile sınırlar", () => {
  const state = freshState({
    diplomacy: [{ countryId: "a1", trade: true }],
  });
  const list = [];
  for (let i = 0; i < 25; i++) list.push({ countryId: "a1" });
  list.push({ countryId: "yok-anlasma" });
  const out = R.sanitizeRoutes(list, state);
  assert.equal(out.length, 20); // 20 sınırı
  // diplomacy'de olmayan elenir (state verilmediğinde elenmez)
  assert.equal(
    R.sanitizeRoutes([{ countryId: "yok-anlasma" }], null).length,
    1,
  );
});

test("ensure rotayı oluşturur ve yeniden aktif eder", () => {
  const state = freshState();
  const created = R.ensure(state, "rusya");
  assert.equal(state.routes.length, 1);
  assert.equal(created.active, true);
  assert.equal(created.protected, false);
  assert.equal(created.warCut, false);
  // Kesik rotayı aç
  state.routes[0].active = false;
  state.routes[0].warCut = true;
  R.ensure(state, "rusya");
  assert.equal(state.routes.length, 1); // ikinci kayıt eklenmez
  assert.equal(state.routes[0].active, true);
  assert.equal(state.routes[0].warCut, false);
  assert.equal(R.ensure(null, "rusya"), null);
});

test("cut rotayı keser, olmayan rota için hata döner", () => {
  const state = freshState();
  assert.deepEqual(plain(R.cut(state, "rusya")), { ok: false, reason: "none" });
  R.ensure(state, "rusya");
  const out = R.cut(state, "rusya", { warCut: true });
  assert.equal(out.ok, true);
  assert.equal(state.routes[0].active, false);
  assert.equal(state.routes[0].protected, false);
  assert.equal(state.routes[0].warCut, true);
  // İkinci kesim reddedilir
  assert.deepEqual(plain(R.cut(state, "rusya")), { ok: false, reason: "none" });
});

test("open kesik rotayı açar, savaşta olanı reddeder", () => {
  setWar(AT_WAR);
  const state = freshState();
  R.ensure(state, "rusya");
  R.cut(state, "rusya", { warCut: true });

  const warOpen = R.open(state, "rusya");
  assert.equal(warOpen.ok, false);
  assert.equal(warOpen.error, data.i18n.t("route.errWar"));
  assert.equal(state.routes[0].active, false);

  setWar(NOT_AT_WAR);
  const ok = R.open(state, "rusya");
  assert.equal(ok.ok, true);
  assert.equal(state.routes[0].active, true);
  assert.equal(state.routes[0].warCut, false);

  // Olmayan rota
  const missing = R.open(state, "almanya");
  assert.equal(missing.ok, false);
  assert.equal(missing.error, data.i18n.t("route.errNoTrade"));
});

test("protect savaşta ve yeterli para ile çalışır", () => {
  setWar(AT_WAR);
  const state = freshState({ money: 500 });
  R.ensure(state, "rusya");

  const ok = R.protect(state, "rusya");
  assert.equal(ok.ok, true);
  assert.equal(state.money, 400);
  assert.equal(state.routes[0].active, true);
  assert.equal(state.routes[0].protected, true);

  // Savaş yoksa reddet
  setWar(NOT_AT_WAR);
  const noWar = R.protect(state, "rusya");
  assert.equal(noWar.ok, false);
  assert.equal(noWar.error, data.i18n.t("route.errNoWar"));

  // Para yetersiz
  setWar(AT_WAR);
  state.money = 50; // PROTECT_COST (100) altına çek
  const poor = R.protect(state, "rusya");
  assert.equal(poor.ok, false);
  assert.equal(poor.error, data.i18n.t("route.errMoney"));
  assert.equal(state.money, 50); // para düşülmedi

  // Olmayan rota
  const missing = R.protect(state, "almanya");
  assert.equal(missing.ok, false);
  assert.equal(missing.error, data.i18n.t("route.errNoTrade"));
});

test("flowFactor duruma göre çarpan döndürür", () => {
  setWar(NOT_AT_WAR);
  const state = freshState();
  assert.equal(R.flowFactor(state, "rusya"), 1); // rota yok → tam akış
  R.ensure(state, "rusya");
  assert.equal(R.flowFactor(state, "rusya"), 1); // aktif
  state.routes[0].protected = true;
  assert.equal(R.flowFactor(state, "rusya"), 0.5); // korumalı
  R.cut(state, "rusya");
  assert.equal(R.flowFactor(state, "rusya"), 0); // kesik
});
