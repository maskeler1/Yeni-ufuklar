"use strict";

// Madde3 — enerji/gıda harcama ve ihracat testleri.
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
  assert.ok(rt.EXPORT_PRICE.energy > rt.EXPORT_PRICE.food);
});

test("eşik altındaki stok tampon olarak korunur, ihracat geliri yoktur", () => {
  const state = { energy: 300, food: 250, money: 100, military: null };
  const before = plain(state);
  const out = rt.exportSurplus(state);
  assert.deepEqual(plain(state), before, "dokunulmaz tampon değişmemeli");
  assert.equal(out.money, 0);
  assert.equal(out.energy, 0);
  assert.equal(out.food, 0);
});

test("eşik üstü fazlanın tamamı paraya döner ve tavana yığılmaz", () => {
  const state = { energy: 999, food: 950, money: 0, military: null };
  const out = rt.exportSurplus(state);
  assert.equal(state.energy, rt.STOCK_RESERVE, "enerji eşikte sabitlenir");
  assert.equal(state.food, rt.STOCK_RESERVE, "gıda eşikte sabitlenir");
  assert.ok(state.energy <= rt.STOCK_RESERVE && state.food <= rt.STOCK_RESERVE);
  const expected =
    Math.floor((999 - rt.STOCK_RESERVE) * rt.EXPORT_PRICE.energy) +
    Math.floor((950 - rt.STOCK_RESERVE) * rt.EXPORT_PRICE.food);
  assert.equal(out.energy, 999 - rt.STOCK_RESERVE);
  assert.equal(out.food, 950 - rt.STOCK_RESERVE);
  assert.equal(out.money, expected);
  assert.ok(out.money > 0, "fazla ürün gelire dönüşmeli");
});

test("açık ticaret anlaşmaları ihracat gelirini artırır (diplomasi bonusu)", () => {
  const base = { energy: 800, food: 600, money: 0, diplomacy: [] };
  const one = {
    energy: 800,
    food: 600,
    money: 0,
    diplomacy: [{ countryId: "almanya", relation: 60, trade: true }],
  };
  const many = {
    energy: 800,
    food: 600,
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
  // Pakt/ittifak tek başına bonus vermez; yalnız açık ticaret anlaşması.
  const pactOnly = {
    diplomacy: [{ countryId: "x", relation: 80, pact: true, alliance: true }],
  };
  assert.equal(rt.tradeBonus(pactOnly), 0);
});

test("ordu bakımı yalnız stok fazlasından harcar", () => {
  // Fazla yokken dokunmaz.
  const low = { energy: 500, food: 400, military: { active: 500000 } };
  const outLow = rt.armyUpkeep(low);
  assert.deepEqual(plain(outLow), { energy: 0, food: 0 });
  assert.equal(low.energy, 500);

  // Fazla varken harcar, ama eşiğin altına indirmez.
  const rich = { energy: 999, food: 999, military: { active: 1000000 } };
  const outRich = rt.armyUpkeep(rich);
  assert.ok(outRich.energy > 0 && outRich.food > 0, "fazladan harcamalı");
  assert.ok(rich.energy >= rt.STOCK_RESERVE, "stok tamponu korunur");
  assert.ok(rich.food >= rt.STOCK_RESERVE, "gıda tamponu korunur");

  // Ordu yoksa harcama yok.
  const noArmy = { energy: 999, food: 999, military: null };
  assert.deepEqual(plain(rt.armyUpkeep(noArmy)), { energy: 0, food: 0 });
});

test("settle önce bakımı, sonra ihracatı uygular ve oyun bitince durur", () => {
  const state = {
    energy: 999,
    food: 999,
    money: 500,
    military: { active: 600000 },
    diplomacy: [],
  };
  const out = rt.settle(state);
  assert.ok(out.upkeep.energy > 0 || out.upkeep.food > 0);
  assert.equal(
    state.energy,
    rt.STOCK_RESERVE,
    "yatırımdan artan kısım ihracat",
  );
  assert.equal(state.food, rt.STOCK_RESERVE);
  // `settle` parayı kendisi eklemez; geliri döndürür, `advanceDay` uygular.
  assert.equal(state.money, 500, "settle hazineyi kendisi değiştirmez");
  assert.ok(out.money > 0, "fazla ürün ihracat geliri üretmeli");

  const ended = { ended: true, energy: 999, food: 999, money: 10 };
  const outEnded = rt.settle(ended);
  assert.equal(outEnded.money, 0);
  assert.equal(ended.energy, 999, "bitmiş oyun değişmez");
});

test("snapshot fazla miktarını ve ticaret bonusunu bildirir", () => {
  const state = {
    energy: 900,
    food: 500,
    diplomacy: [{ countryId: "a", trade: true }],
  };
  const snap = rt.snapshot(state);
  assert.equal(snap.reserve, rt.STOCK_RESERVE);
  assert.equal(snap.energyAboveReserve, 900 - rt.STOCK_RESERVE);
  assert.equal(snap.foodAboveReserve, 0);
  assert.equal(snap.tradeTreaties, 1);
  assert.ok(snap.bonus > 0 && snap.bonus <= rt.MAX_TREATY_BONUS);
});

test("advanceDay enerji/gıda fazlasını her gün settle ile çözer", () => {
  const game = readGameBundle();
  assert.match(
    game,
    /globalThis\.YeniUfuklarData\.resourceTrade\?\.settle\?\.\(\s*state,?\s*\)/,
  );
  // Fazla ürün hazineye eklenir ve ilk seferde oyuncuya bildirilir.
  assert.match(game, /resourceSettle\.money > 0/);
  assert.match(game, /state\.resourceExportNoted/);
  assert.match(game, /i18n\.t\("res\.exportTitle"\)/);
  // Mevcut999 sert tavanı korunur (kayıt şeması değişmedi).
  assert.match(game, /Math\.min\(999, state\.energy \+ rates\.energy\)/);
  assert.match(game, /Math\.min\(999, state\.food \+ rates\.food\)/);
});

test("i18n anahtarları TR ve EN olarak tanımlı", () => {
  const i18nFile = path.join(root, "src/core/i18n.js");
  const source = fs.readFileSync(i18nFile, "utf8");
  for (const key of ["res.exportTitle", "res.exportDetail"]) {
    const count = (source.match(new RegExp(`"${key}"`, "g")) || []).length;
    assert.equal(count, 2, `${key} hem TR hem EN tanımlı olmalı`);
  }
});

// Madde-B — oyuncu ihracat payını seçer (kaynak başına).
test("ihracat payı varsayılanı %100: eski davranış korunur", () => {
  assert.deepEqual([...rt.EXPORT_SHARE_STEPS], [0, 25, 50, 75, 100]);
  assert.equal(rt.DEFAULT_EXPORT_SHARE, 100);
  const state = { energy: 900, food: 800, money: 0 };
  assert.equal(rt.exportShare(state, "energy"), 100);
  const out = rt.exportSurplus(state);
  assert.equal(out.energy, 300);
  assert.equal(out.food, 200);
  assert.equal(state.energy, rt.STOCK_RESERVE);
});

test("ihracat payı yarıya inince fazlanın yarısı satılır, kalanı stokta kalır", () => {
  const state = {
    energy: 900,
    food: 800,
    money: 0,
    exportShare: { energy: 50, food: 0 },
  };
  const out = rt.exportSurplus(state);
  assert.equal(out.energy, 150, "enerji fazlasının yarısı satılmalı");
  assert.equal(state.energy, 750, "satılmayan yarı stokta kalmalı");
  assert.equal(out.food, 0, "%0 payda gıda satılmamalı");
  assert.equal(state.food, 800, "gıda stokta tutulmalı");
  assert.equal(out.money, Math.floor(150 * rt.EXPORT_PRICE.energy));
});

test("setExportShare yalnız bilinen kaynak ve adımları kabul eder", () => {
  const state = { energy: 700, food: 700 };
  assert.equal(rt.setExportShare(state, "energy", 25), true);
  assert.deepEqual(plain(state.exportShare), { energy: 25, food: 100 });
  assert.equal(rt.setExportShare(state, "food", "0"), true);
  assert.equal(state.exportShare.food, 0);
  assert.equal(rt.setExportShare(state, "energy", 33), false);
  assert.equal(rt.setExportShare(state, "money", 50), false);
  assert.equal(rt.setExportShare(null, "energy", 50), false);
  assert.deepEqual(plain(state.exportShare), { energy: 25, food: 0 });
});

test("normalizeExportShare bozuk değerleri varsayılana düşürür", () => {
  assert.deepEqual(plain(rt.normalizeExportShare(undefined)), {
    energy: 100,
    food: 100,
  });
  assert.deepEqual(
    plain(rt.normalizeExportShare({ energy: 75, food: -5, x: 1 })),
    { energy: 75, food: 100 },
  );
  assert.deepEqual(plain(rt.snapshot({ energy: 0, food: 0 }).share), {
    energy: 100,
    food: 100,
  });
});

test("ihracat payı kayıtta korunur, bozuk değer temizlenir; arayüz seçicileri bağlı", () => {
  const { loadGame } = require("../helpers/simulate.js");
  const sim = loadGame({ seed: 7 });
  const kept = JSON.parse(
    sim.read(
      "JSON.stringify(globalThis.YeniUfuklarData.sanitizeState({ energy: 1, food: 1, exportShare: { energy: 25, food: 0 }, resourceExportNoted: true }))",
    ),
  );
  assert.deepEqual(kept.exportShare, { energy: 25, food: 0 });
  assert.equal(kept.resourceExportNoted, true);
  const fixed = JSON.parse(
    sim.read(
      'JSON.stringify(globalThis.YeniUfuklarData.sanitizeState({ energy: 1, food: 1, exportShare: { energy: 42, food: "x" } }))',
    ),
  );
  assert.deepEqual(fixed.exportShare, { energy: 100, food: 100 });

  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  for (const id of ["export-energy", "export-food"]) {
    assert.match(html, new RegExp(`<select id="${id}">`));
  }
  const game = readGameBundle();
  assert.match(game, /setExportShare\(state,\s*resource/);
  assert.match(game, /exportShare:\s*\{\s*energy:\s*100,\s*food:\s*100\s*\}/);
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
    'state.energy = 650; state.food = 650; globalThis.YeniUfuklarData.resourceTrade.setExportShare(state, "energy", 0); globalThis.YeniUfuklarData.resourceTrade.setExportShare(state, "food", 0); state.military = null;',
  );
  const moneyBefore = keep.sim.read("state.money");
  keep.sim.run("advanceDay();");
  assert.ok(
    keep.sim.read("state.energy") > rt.STOCK_RESERVE ||
      keep.sim.read("state.food") > rt.STOCK_RESERVE,
    "satış kapalıyken fazla stokta kalmalı",
  );
  assert.ok(Number.isFinite(moneyBefore));
});
