"use strict";

// Madde3 — gıda harcama ve ihracat testleri (enerji 1. aşamada kalktı).
//
// Kabul:
//   * Stok eşiğinin altı tampon olarak kalır (dokunulmaz).
//   * Eşik üstü fazla her gün paraya döner; üretim999 tavanına yığılmaz.
//   * İhracat geliri açık ticaret anlaşmalarıyla artar (diplomasi bonusu).
//   * Ordu bakımı yalnız stok fazlasından harcar.
//   * `advanceDay` bu çözümü her gün çağırır (kod sözleşmesi).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { readGameBundle } = require("../helpers/source");

const root = path.join(__dirname, "../..");

function load() {
  const context = vm.createContext({});
  const file = path.join(root, "src/core/resource-trade.js");
  vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: file });
  return context.YeniUfuklarData.resourceTrade;
}

const rt = load();
const plain = (value) => JSON.parse(JSON.stringify(value));

test("stok eşiği ve tavan tanımlı", () => {
  assert.ok(Number.isFinite(rt.STOCK_RESERVE) && rt.STOCK_RESERVE > 0);
  assert.equal(rt.RESOURCE_CAP, 999);
  assert.ok(
    rt.STOCK_RESERVE < rt.RESOURCE_CAP,
    "stok eşiği tavanın altında kalmalı",
  );
  assert.ok(rt.EXPORT_PRICE.food > 0);
  assert.equal(rt.EXPORT_PRICE.energy, undefined, "enerji ihracatı kalktı");
});

test("eşik altındaki stok tampon olarak korunur, ihracat geliri yoktur", () => {
  const state = { food: 250, money: 100, military: null };
  const before = plain(state);
  const out = rt.exportSurplus(state);
  assert.deepEqual(plain(state), before, "dokunulmaz tampon değişmemeli");
  assert.equal(out.money, 0);
  assert.equal(out.food, 0);
});

test("eşik üstü fazlanın tamamı paraya döner ve tavana yığılmaz", () => {
  const state = { food: 950, money: 0, military: null };
  const out = rt.exportSurplus(state);
  assert.equal(state.food, rt.STOCK_RESERVE, "gıda eşikte sabitlenir");
  assert.equal(out.food, 950 - rt.STOCK_RESERVE);
  assert.equal(
    out.money,
    Math.floor((950 - rt.STOCK_RESERVE) * rt.EXPORT_PRICE.food),
  );
  assert.ok(out.money > 0, "fazla ürün gelire dönüşmeli");
});

test("açık ticaret anlaşmaları ihracat gelirini artırır (diplomasi bonusu)", () => {
  const base = { food: 900, money: 0, diplomacy: [] };
  const one = {
    food: 900,
    money: 0,
    diplomacy: [{ countryId: "almanya", relation: 60, trade: true }],
  };
  const many = {
    food: 900,
    money: 0,
    diplomacy: Array.from({ length: 12 }, (_, i) => ({
      countryId: `c${i}`,
      relation: 60,
      trade: true,
    })),
  };
  const mBase = rt.exportSurplus(base).money;
  const mOne = rt.exportSurplus(one).money;
  const mMany = rt.exportSurplus(many).money;
  assert.ok(mOne > mBase, "tek anlaşması olan ülke daha çok kazanmalı");
  assert.ok(mMany > mOne, "çok anlaşmalı ülke daha çok kazanmalı");
  assert.ok(
    rt.tradeBonus(many) <= rt.MAX_TREATY_BONUS,
    "bonus üst sınırlı kalmalı",
  );
  assert.equal(rt.tradeTreatyCount(many), 12);
  const pactOnly = {
    diplomacy: [{ countryId: "x", relation: 80, pact: true, alliance: true }],
  };
  assert.equal(rt.tradeBonus(pactOnly), 0);
});

test("ordu bakımı yalnız stok fazlasından harcar", () => {
  const low = { food: 400, military: { active: 500000 } };
  assert.deepEqual(plain(rt.armyUpkeep(low)), { food: 0 });
  assert.equal(low.food, 400);

  const rich = { food: 999, military: { active: 1000000 } };
  const outRich = rt.armyUpkeep(rich);
  assert.ok(outRich.food > 0, "fazladan harcamalı");
  assert.ok(rich.food >= rt.STOCK_RESERVE, "gıda tamponu korunur");

  const noArmy = { food: 999, military: null };
  assert.deepEqual(plain(rt.armyUpkeep(noArmy)), { food: 0 });
});

test("settle önce bakımı, sonra ihracatı uygular ve oyun bitince durur", () => {
  const state = {
    food: 999,
    money: 500,
    military: { active: 600000 },
    diplomacy: [],
  };
  const out = rt.settle(state);
  assert.ok(out.upkeep.food > 0);
  assert.equal(state.food, rt.STOCK_RESERVE);
  assert.equal(state.money, 500, "settle hazineyi kendisi değiştirmez");
  assert.ok(out.money > 0, "fazla ürün ihracat geliri üretmeli");

  const ended = { ended: true, food: 999, money: 10 };
  const outEnded = rt.settle(ended);
  assert.equal(outEnded.money, 0);
  assert.equal(ended.food, 999, "bitmiş oyun değişmez");
});

test("snapshot fazla miktarını ve ticaret bonusunu bildirir", () => {
  const state = { food: 900, diplomacy: [{ countryId: "a", trade: true }] };
  const snap = rt.snapshot(state);
  assert.equal(snap.reserve, rt.STOCK_RESERVE);
  assert.equal(snap.foodAboveReserve, 900 - rt.STOCK_RESERVE);
  assert.equal(snap.energyAboveReserve, undefined);
  assert.equal(snap.tradeTreaties, 1);
  assert.ok(snap.bonus > 0 && snap.bonus <= rt.MAX_TREATY_BONUS);
});

test("advanceDay gıda fazlasını her gün settle ile çözer", () => {
  const game = readGameBundle();
  assert.match(
    game,
    /globalThis\.YeniUfuklarData\.resourceTrade\?\.settle\?\.\(\s*state,?\s*\)/,
  );
  assert.match(game, /resourceSettle\.money > 0/);
  assert.match(game, /state\.resourceExportNoted/);
  assert.match(game, /i18n\.t\("res\.exportTitle"\)/);
  assert.match(game, /Math\.min\(999, state\.food \+ rates\.food\)/);
  assert.doesNotMatch(game, /state\.energy/, "enerji kaynağı kalktı");
});

test("i18n anahtarları TR ve EN olarak tanımlı", () => {
  const i18nFile = path.join(root, "src/core/i18n.js");
  const source = fs.readFileSync(i18nFile, "utf8");
  for (const key of ["res.exportTitle", "res.exportDetail"]) {
    const count = (source.match(new RegExp(`"${key}"`, "g")) || []).length;
    assert.equal(count, 2, `${key} hem TR hem EN tanımlı olmalı`);
  }
});

// Madde-B — oyuncu ihracat payını seçer.
test("ihracat payı varsayılanı %100: eski davranış korunur", () => {
  assert.deepEqual([...rt.EXPORT_SHARE_STEPS], [0, 25, 50, 75, 100]);
  assert.equal(rt.DEFAULT_EXPORT_SHARE, 100);
  const state = { food: 800, money: 0 };
  assert.equal(rt.exportShare(state, "food"), 100);
  const out = rt.exportSurplus(state);
  assert.equal(out.food, 200);
  assert.equal(state.food, rt.STOCK_RESERVE);
});

test("ihracat payı yarıya inince fazlanın yarısı satılır, kalanı stokta kalır", () => {
  const half = { food: 800, money: 0, exportShare: { food: 50 } };
  const out = rt.exportSurplus(half);
  assert.equal(out.food, 100, "gıda fazlasının yarısı satılmalı");
  assert.equal(half.food, 700, "satılmayan yarı stokta kalmalı");
  assert.equal(out.money, Math.floor(100 * rt.EXPORT_PRICE.food));
  const none = { food: 800, money: 0, exportShare: { food: 0 } };
  assert.equal(rt.exportSurplus(none).food, 0, "%0 payda gıda satılmamalı");
  assert.equal(none.food, 800);
});

test("setExportShare yalnız bilinen kaynak ve adımları kabul eder", () => {
  const state = { food: 700 };
  assert.equal(rt.setExportShare(state, "food", "25"), true);
  assert.deepEqual(plain(state.exportShare), { food: 25 });
  assert.equal(rt.setExportShare(state, "energy", 50), false, "enerji yok");
  assert.equal(rt.setExportShare(state, "food", 33), false);
  assert.equal(rt.setExportShare(state, "money", 50), false);
  assert.equal(rt.setExportShare(null, "food", 50), false);
  assert.deepEqual(plain(state.exportShare), { food: 25 });
});

test("normalizeExportShare bozuk değerleri varsayılana düşürür", () => {
  assert.deepEqual(plain(rt.normalizeExportShare(undefined)), { food: 100 });
  assert.deepEqual(
    plain(rt.normalizeExportShare({ energy: 75, food: -5, x: 1 })),
    { food: 100 },
  );
  assert.deepEqual(plain(rt.snapshot({ food: 0 }).share), { food: 100 });
});

test("ihracat payı kayıtta korunur, bozuk değer temizlenir; arayüz seçicisi bağlı", () => {
  const { loadGame } = require("../helpers/simulate.js");
  const sim = loadGame({ seed: 7 });
  const kept = JSON.parse(
    sim.read(
      "JSON.stringify(globalThis.YeniUfuklarData.sanitizeState({ food: 1, exportShare: { energy: 25, food: 0 }, resourceExportNoted: true }))",
    ),
  );
  assert.deepEqual(kept.exportShare, { food: 0 }, "eski enerji payı atılır");
  assert.equal(kept.resourceExportNoted, true);
  const fixed = JSON.parse(
    sim.read(
      'JSON.stringify(globalThis.YeniUfuklarData.sanitizeState({ food: 1, exportShare: { food: "x" } }))',
    ),
  );
  assert.deepEqual(fixed.exportShare, { food: 100 });

  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /<select id="export-food">/);
  assert.doesNotMatch(html, /export-energy/);
  const game = readGameBundle();
  assert.match(game, /setExportShare\(state,\s*resource/);
  assert.match(game, /exportShare:\s*\{\s*food:\s*100\s*\}/);
});

test("ihracat %0 seçilince oyunda stok tamponun üstünde birikir", () => {
  const { createSimulation } = require("../helpers/simulate.js");
  const keep = createSimulation({
    strategy: "good",
    mode: "sandbox",
    days: 1,
    seed: 3,
  });
  keep.sim.run(
    'state.food = 650; globalThis.YeniUfuklarData.resourceTrade.setExportShare(state, "food", 0); state.military = null;',
  );
  const moneyBefore = keep.sim.read("state.money");
  keep.sim.run("advanceDay();");
  assert.ok(
    keep.sim.read("state.food") > rt.STOCK_RESERVE,
    "satış kapalıyken fazla stokta kalmalı",
  );
  assert.ok(Number.isFinite(moneyBefore));
});
