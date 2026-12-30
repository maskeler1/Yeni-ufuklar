"use strict";

// FAZ C15 — Hizip memnuniyeti birim testleri: eşikler, gelir/maliyet çarpanları,
// yatırım & araştırma efektleri, grev/ayaklanma/darbe döngüsü ve bakan ataması.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/core/i18n.js",
  "src/core/factions.js",
  "src/core/ministers.js",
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
  assert.equal(out.ministerDay, undefined);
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
  // 0.27.0: uca yaklaştıkça etki küçülür, 100'ü aşmaz.
  assert.ok(maxed.factions.sanayiciler > 98);
  assert.ok(maxed.factions.sanayiciler < 99);
});

test("applyResearch aydınlara yazar", () => {
  const state = freshState();
  assert.equal(F.applyResearch(state), true);
  assert.equal(state.factions.aydinlar, 55);
  assert.equal(state.factions.sanayiciler, 49);
});

test("0.27.0 · aynı gün art arda yatırım hizbi giderek daha az etkiler", () => {
  const state = freshState({ day: 5 });
  F.applyInvestment(state, "farm");
  F.applyInvestment(state, "farm");
  assert.equal(state.factions.ciftciler, 62); // 8 + 4
  state.day = 6;
  F.applyInvestment(state, "farm");
  assert.ok(state.factions.ciftciler > 69);
});

test("0.27.0 · hizipler ülkenin gidişatına göre kıpırdar", () => {
  const hungry = freshState({ day: 90, food: 10, labs: 0 });
  const p = F.dailyPressure(hungry);
  assert.ok(p.ciftciler < 0, "kıtlıkta çiftçiler küser");
  assert.ok(p.aydinlar < 0, "laboratuvarsız ülkede aydınlar küser");
  const war = freshState({
    countryId: "turkiye",
    wars: [
      {
        phase: "active",
        front: 25,
        attacker: { countryId: "turkiye" },
        defender: { countryId: "abd" },
      },
    ],
  });
  assert.ok(F.dailyPressure(war).ordu < 0, "kaybedilen savaş orduyu küstürür");
});

test("advance memnuniyeti yavaşça 50'ye çeker", () => {
  const state = freshState({
    day: 20,
    factions: { sanayiciler: 90, ciftciler: 20, ordu: 50, aydinlar: 50 },
  });
  const out = F.advance(state, () => 0.99); // grev/kriz tetiklemez
  assert.equal(plain(out).length, 0);
  // 0.27.0: dönüş uzaklığın günde %1,5'i (eskiden sabit 0,5).
  assert.equal(state.factions.sanayiciler, 89.4);
  assert.equal(state.factions.ciftciler, 20.45);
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
  assert.equal(out[0].stabilityDelta, -12); // savunma yok (0.35.0: −12)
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
  assert.equal(out2[0].stabilityDelta, -10); // round(-12 × 0.8)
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

test("tek bakan sistemi: kabine ataması bağlı hizbi memnun eder", () => {
  // Eski ayrı "hizibe bakan ata" sistemi kaldırıldı.
  assert.equal(F.canAppoint, undefined);
  assert.equal(F.appoint, undefined);
  const state = freshState({ day: 5 });
  assert.equal(F.applyAppointment(state, "savunma"), "ordu");
  assert.equal(state.factions.ordu, 50 + F.APPOINT_GAIN);
  assert.equal(state.factions.sanayiciler, 50 - F.APPOINT_LOSS);
  assert.equal(F.applyAppointment(state, "tarim"), "ciftciler");
  assert.equal(state.factions.ciftciler, 50 - F.APPOINT_LOSS + F.APPOINT_GAIN);
  // Bilinmeyen bakanlık hiçbir şeyi değiştirmez
  const before = JSON.stringify(state.factions);
  assert.equal(F.applyAppointment(state, "yok"), null);
  assert.equal(JSON.stringify(state.factions), before);
  // 12 bakanlığın hepsi bir hizbe bağlı
  for (const ministry of data.ministers.MINISTRIES)
    assert.ok(
      F.MINISTRY_FACTION[ministry.id],
      `bağsız bakanlık: ${ministry.id}`,
    );
});

test("0.0.0-a1 — hizip etkisi bakanlık başına 60 günde bir", () => {
  const state = freshState({ day: 21 });
  assert.equal(F.APPOINT_COOLDOWN, 60);
  assert.equal(F.appointmentWait(state, "savunma"), 0);
  assert.equal(F.applyAppointment(state, "savunma"), "ordu");
  assert.equal(state.factions.ordu, 56);
  assert.equal(state.cabinet.factionGainDay.savunma, 21);
  // Aynı bakanlığa 60 tık: hiçbir hizip değişmez, kalan gün yazılır.
  const before = JSON.stringify(state.factions);
  for (let i = 0; i < 60; i += 1)
    assert.equal(F.applyAppointment(state, "savunma"), null);
  assert.equal(JSON.stringify(state.factions), before);
  assert.equal(F.appointmentWait(state, "savunma"), 60);
  state.day = 80;
  assert.equal(F.appointmentWait(state, "savunma"), 1);
  assert.equal(F.applyAppointment(state, "savunma"), null);
  // Başka bakanlığın beklemesi ayrı.
  assert.equal(F.applyAppointment(state, "tarim"), "ciftciler");
  // 60 gün dolunca yine +6.
  state.day = 81;
  const ordu = state.factions.ordu;
  assert.equal(F.applyAppointment(state, "savunma"), "ordu");
  assert.equal(state.factions.ordu, ordu + F.APPOINT_GAIN);
  assert.equal(state.cabinet.factionGainDay.savunma, 81);
});

test("0.0.0-a1 — 21. günde dört bakanlıkta 60 atama hizipleri en çok bir tur değiştirir", () => {
  const M = data.ministers;
  const state = freshState({
    day: 21,
    countryId: "turkiye",
    cabinet: { pool: [], appointed: {} },
  });
  M.ensurePool(state, () => 0.42);
  const ministries = ["tarim", "savunma", "egitim", "sanayi"];
  for (let round = 0; round < 15; round += 1)
    for (const ministryId of ministries) {
      const current = M.ministerOf(state, ministryId);
      const next = M.candidatesFor(state, ministryId).find(
        (c) => c.id !== current,
      );
      const outcome = M.appoint(state, ministryId, next.id);
      assert.equal(outcome.ok, true);
      F.applyAppointment(state, ministryId);
    }
  // Her hizip bir kez +6, üç kez −1: 50 → 53.
  for (const { id } of F.FACTIONS) assert.equal(state.factions[id], 53);
  // Görevden alma etkiyi geri almaz.
  M.dismiss(state, "tarim");
  assert.equal(state.factions.ciftciler, 53);
});
