"use strict";

// FAZ C15 — Hizip memnuniyeti birim testleri: eşikler, gelir/maliyet çarpanları,
// yatırım & araştırma efektleri, grev/ayaklanma/darbe döngüsü ve bakan ataması.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/i18n.js", "src/core/factions.js"];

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
const F = data.factions;

const plain = (value) => JSON.parse(JSON.stringify(value));

function freshState(over = {}) {
  return {
    day: 10,
    ended: false,
    ministerDay: 0,
    factions: {
      sanayiciler: 50,
      ciftciler: 50,
      ordu: 50,
      aydinlar: 50,
    },
    ...over,
  };
}

test("eşikler ve hizip listesi tanımlı", () => {
  assert.equal(F.DEFAULT, 50);
  assert.equal(F.BONUS_THRESHOLD, 70);
  assert.equal(F.STRIKE_THRESHOLD, 30);
  assert.equal(F.CRISIS_THRESHOLD, 10);
  assert.equal(F.MINISTER_INTERVAL, 30);
  assert.equal(F.FACTIONS.length, 4);
  for (const { id, icon } of F.FACTIONS) {
    assert.ok(typeof icon === "string" && icon.length > 0, `ikon yok: ${id}`);
    assert.ok(data.i18n.t(`fac.${id}`), `etiket yok: ${id}`);
  }
});

test("normalizeState eksik hizipleri 50'ye tamamlar", () => {
  const out = F.normalizeState({});
  assert.deepEqual(plain(out.factions), {
    sanayiciler: 50,
    ciftciler: 50,
    ordu: 50,
    aydinlar: 50,
  });
  assert.equal(out.ministerDay, 0);
  // Sınırlar uygulanır
  assert.equal(
    F.normalizeState({ factions: { sanayiciler: 400, ordu: -20 } }).factions
      .sanayiciler,
    100,
  );
  assert.equal(F.normalizeState({ factions: { ordu: -20 } }).factions.ordu, 0);
  // Bozuk girdi olduğu gibi döner
  assert.equal(F.normalizeState(null), null);
});

test("gelir bonusu eşik üzerinde devreye girer", () => {
  assert.deepEqual(plain(F.incomeBonus(freshState())), {
    money: 1,
    food: 1,
    science: 1,
  });
  const high = freshState({
    factions: { sanayiciler: 75, ciftciler: 72, ordu: 50, aydinlar: 71 },
  });
  assert.equal(F.incomeBonus(high).money, 1.1);
  assert.equal(F.incomeBonus(high).food, 1.15);
  assert.equal(F.incomeBonus(high).science, 1.15);
  // Eşik tam eşit değilse (69) bonus yok
  const low = freshState({
    factions: { sanayiciler: 69, ciftciler: 69, ordu: 69, aydinlar: 69 },
  });
  assert.deepEqual(plain(F.incomeBonus(low)), {
    money: 1,
    food: 1,
    science: 1,
  });
  assert.equal(F.incomeBonus(null).money, 1);
});

test("maliyet ve savunma çarpanları", () => {
  assert.equal(F.costFactor(freshState()), 1);
  assert.equal(
    F.costFactor(
      freshState({ factions: { ...freshState().factions, sanayiciler: 80 } }),
    ),
    0.9,
  );
  assert.equal(F.defenseFactor(freshState()), 1);
  assert.equal(
    F.defenseFactor(
      freshState({ factions: { ...freshState().factions, ordu: 80 } }),
    ),
    0.8,
  );
});

test("applyInvestment bilinen projede etki uygular", () => {
  const state = freshState();
  assert.equal(F.applyInvestment(state, "lab"), true);
  assert.equal(state.factions.aydinlar, 57);
  assert.equal(state.factions.sanayiciler, 49);
  // Bilinmeyen proje → false, değişiklik yok
  const other = freshState();
  assert.equal(F.applyInvestment(other, "yok-proje"), false);
  assert.equal(other.factions.aydinlar, 50);
  // Sınır aşımı clamp'lenir
  const maxed = freshState({
    factions: { sanayiciler: 98, ciftciler: 50, ordu: 50, aydinlar: 50 },
  });
  F.applyInvestment(maxed, "industry");
  assert.equal(maxed.factions.sanayiciler, 100);
});

test("applyResearch aydınlara yazar", () => {
  const state = freshState();
  assert.equal(F.applyResearch(state), true);
  assert.equal(state.factions.aydinlar, 55);
  assert.equal(state.factions.sanayiciler, 49);
});

test("advance memnuniyeti yavaşça 50'ye çeker", () => {
  const state = freshState({
    day: 20,
    factions: { sanayiciler: 90, ciftciler: 20, ordu: 50, aydinlar: 50 },
  });
  const out = F.advance(state, () => 0.99); // grev/kriz tetiklemez
  assert.equal(plain(out).length, 0);
  assert.equal(state.factions.sanayiciler, 89.5);
  assert.equal(state.factions.ciftciler, 20.5);
  assert.equal(state.factions.ordu, 50);
});

test("advance en düşük hizip kriz eşiğinde olay üretir", () => {
  // En düşük hizip ciftciler (5) → darbe (rng 0 < 0.15)
  const state = freshState({
    day: 30,
    factions: { sanayiciler: 50, ciftciler: 5, ordu: 50, aydinlar: 50 },
  });
  const out = F.advance(state, () => 0);
  assert.equal(out.length, 1);
  assert.equal(out[0].kind, "darbe");
  assert.equal(out[0].faction, "ciftciler");
  assert.equal(out[0].stabilityDelta, -18); // savunma yok
  assert.equal(out[0].moneyDelta, -250);
  // Ordu ≥ 70 ise savunma faktörü (×0.8) darbe hasarını azaltır
  const defended = freshState({
    day: 30,
    factions: { sanayiciler: 50, ciftciler: 5, ordu: 80, aydinlar: 50 },
  });
  const out2 = F.advance(defended, () => 0);
  assert.equal(out2.length, 1);
  assert.equal(out2[0].kind, "darbe");
  assert.equal(out2[0].faction, "ciftciler");
  assert.equal(out2[0].stabilityDelta, -14); // round(-18 × 0.8)
});

test("advance grev eşiğinde grev üretir", () => {
  const state = freshState({
    day: 30,
    factions: { sanayiciler: 50, ciftciler: 25, ordu: 50, aydinlar: 50 },
  });
  // rng 0.05 < 0.12 → grev
  const out = F.advance(state, () => 0.05);
  assert.equal(out.length, 1);
  assert.equal(out[0].kind, "grev");
  assert.equal(out[0].faction, "ciftciler");
});

test("canAppoint / appoint bekleme kuralına uyar", () => {
  const state = freshState({ day: 10, ministerDay: 0 });
  assert.equal(F.canAppoint(state), false); // 10 < 30
  const ready = freshState({ day: 31, ministerDay: 0 });
  assert.equal(F.canAppoint(ready), true);

  const ok = F.appoint(ready, "ordu");
  assert.equal(ok.ok, true);
  assert.ok(ok.toast.length > 0);
  assert.equal(ready.factions.ordu, 65);
  assert.equal(ready.factions.sanayiciler, 47);
  assert.equal(ready.ministerDay, 31);
  // Aynı gün ikinci atama engellenir
  assert.equal(F.canAppoint(ready), false);
  const again = F.appoint(ready, "ordu");
  assert.equal(again.ok, false);
  assert.equal(again.error, data.i18n.t("fac.errCooldown"));
});

test("appoint geçersiz hedef ve biten oyunu reddeder", () => {
  const state = freshState({ day: 40 });
  const bad = F.appoint(state, "yok-hizip");
  assert.equal(bad.ok, false);
  assert.equal(bad.error, data.i18n.t("fac.errTarget"));

  const ended = freshState({ day: 40, ended: true });
  const done = F.appoint(ended, "ordu");
  assert.equal(done.ok, false);
  assert.equal(done.error, data.i18n.t("fac.errEnded"));
});
