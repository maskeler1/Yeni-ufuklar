"use strict";

// FAZ C3 — Askeri güçler birim testleri:
// oyuncu ordusu kurulumu,167 ülkenin kuvvet kaydı, asker alımı/azaltma,
// günlük bakım ve yıpranma, dünya ordularının zamanla değişmesi,
// eski kayıt geçişi ve uzun koşu kararlılığı.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/data/world.js", "src/core/world-military.js"];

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
const M = data.worldMil;

const plain = (value) => JSON.parse(JSON.stringify(value));

function seeded(seed = 12345) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function freshState() {
  return {
    day: 1,
    countryId: "turkiye",
    money: 1000,
    stability: 60,
    power: 0,
    industry: 2,
    tech: 3,
  };
}

test("oyuncu ordusu kurulur ve gerçek ülke verisinden türetilir", () => {
  const state = freshState();
  const mil = M.ensure(state);
  assert.ok(mil, "ordu kuruldu");
  assert.ok(mil.active > 0, "aktif personel var");
  assert.equal(mil.ground + mil.air + mil.navy, Math.round(mil.active));
  assert.ok(mil.tanks > 0 && mil.aircraft > 0 && mil.ships > 0);
  assert.ok(mil.readiness >= 10 && mil.readiness <= 100);
  assert.ok(state.military, "state.military yazıldı");
  // Gerçek dünya verisi taban alınır (paylı)
  const world = data.world.COUNTRIES.find((c) => c.id === "TUR");
  assert.ok(
    mil.active <= world.military.active,
    "başlangıç ordusu gerçek ordudan küçük",
  );
});

test("167 ülkenin dünya ordusu kaydı kurulur", () => {
  const state = freshState();
  const w = M.ensureWorld(state);
  assert.ok(w);
  assert.equal(Object.keys(w.countries).length, data.world.COUNTRIES.length);
  const syr = w.countries.SYR;
  assert.ok(syr.active > 0 && syr.tanks > 0 && syr.ships >= 0);
  assert.ok(syr.defenseBudget > 0, "savunma bütçesi var");
  assert.ok(syr.personnelCostDaily > 0, "personel gideri var");
  assert.ok(state.worldMil, "state.worldMil yazıldı");
});

test("asker alımı kuvveti artırır, para düşer, power yükseltir", () => {
  const state = freshState();
  M.ensure(state);
  const before = M.totalForces(state.military);
  const beforeGround = state.military.ground;
  const moneyBefore = state.money;
  const out = M.recruit(state, "ground", 1000);
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.equal(out.cost, Math.ceil(1000 * M.RECRUIT_COST.ground));
  assert.equal(state.money, moneyBefore - out.cost);
  assert.equal(M.totalForces(state.military), before + 1000);
  assert.ok(state.power >= 1, "power yükseldi");
  assert.equal(
    state.military.ground,
    beforeGround + 1000,
    "kara kuvveti arttı",
  );
});

test("yetersiz haze ile asker alınamaz", () => {
  const state = freshState();
  state.money = 1;
  M.ensure(state);
  const before = M.totalForces(state.military);
  const out = M.recruit(state, "air", 5000);
  assert.equal(out.ok, false);
  assert.equal(out.error, "no-money");
  assert.equal(M.totalForces(state.military), before);
  assert.equal(state.money, 1, "para düşülmedi");
});

test("geçersiz kol ve sayı reddedilir", () => {
  const state = freshState();
  M.ensure(state);
  assert.equal(M.recruit(state, "space", 1000).error, "bad-branch");
  assert.equal(M.recruit(state, "ground", 0).error, "bad-count");
  assert.equal(M.recruit(state, "ground", 999999).error, "bad-count");
  assert.equal(M.recruit(state, "ground", NaN).error, "bad-count");
});

test("asker azaltma kuvveti düşürür ve kısmi iade verir", () => {
  const state = freshState();
  M.ensure(state);
  const before = M.totalForces(state.military);
  const out = M.dismiss(state, "ground", 500);
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.equal(M.totalForces(state.military), before - 500);
  assert.ok(out.refund > 0, "kısmi iade var");
  // Fazla azaltma sıfırın altına düşmez
  M.dismiss(state, "ground", 999999999);
  assert.ok(state.military.ground >= 0);
});

test("günlük bakım para düşer ve kuvvet yıpranır", () => {
  const state = freshState();
  M.ensure(state);
  const activeBefore = M.totalForces(state.military);
  const moneyBefore = state.money;
  const r = M.tickPlayer(state, seeded(3));
  assert.ok(r, "tik çalıştı");
  assert.ok(r.upkeep.total > 0, "bakım gideri pozitif");
  assert.ok(state.money < moneyBefore, "para düştü");
  assert.ok(state.money >= 0, "para negatife düşmedi");
  const activeAfter = M.totalForces(state.military);
  assert.ok(
    activeAfter <= activeBefore,
    `yıpranma: ${activeBefore} → ${activeAfter}`,
  );
  assert.ok(state.military.readiness >= 10 && state.military.readiness <= 100);
  assert.ok(state.military.morale >= 10 && state.military.morale <= 100);
});

test("bakım gideri oyun parası ölçeğinde (gelirle karşılaştırılabilir)", () => {
  const state = freshState();
  const mil = M.ensure(state);
  const upkeep = M.playerUpkeep(mil);
  // Başlangıç geliri ~40/gün; bakım makul ölçüde kalmalı
  assert.ok(upkeep.total > 0, "bakım var");
  assert.ok(upkeep.total < 60, `bakım çok yüksek: ${upkeep.total}`);
});

test("dünya orduları zamanla değişir (hazırlık + aktif)", () => {
  const state = freshState();
  M.ensure(state);
  M.ensureWorld(state);
  const before = plain({
    read: state.worldMil.countries.FRA.readiness,
    active: state.worldMil.countries.FRA.active,
    tanks: state.worldMil.countries.FRA.tanks,
  });
  for (let i = 0; i < 90; i += 1) {
    state.day += 1;
    M.tickWorld(state, seeded(400 + i));
  }
  const after = state.worldMil.countries.FRA;
  assert.ok(
    after.readiness !== before.read ||
      after.active !== before.active ||
      after.tanks !== before.tanks,
    "değişim var",
  );
  assert.ok(after.readiness >= 5 && after.readiness <= 100);
  assert.ok(after.active > 0);
  assert.ok(after.tanks >= 0 && Number.isFinite(after.tanks));
});

test("snapshot oyuncu ve dünya ülkesini ayrı döndürür", () => {
  const state = freshState();
  M.ensure(state);
  M.ensureWorld(state);
  const player = M.snapshot(state, "TUR"); // playerIso yok → dünya kaydı
  assert.ok(player, "kayıt var");
  assert.ok(player.active > 0);
  assert.ok(player.powerIndex > 0);
  assert.equal(typeof player.isPlayer, "boolean");
  const other = M.snapshot(state, "FRA");
  assert.ok(other && other.defenseBudget > 0);
  assert.equal(M.snapshot(state, "XXX"), null, "bilinmeyen iso null");
});

test("powerIndex kuvvetle artar", () => {
  const small = {
    active: 10000,
    tanks: 10,
    aircraft: 5,
    ships: 2,
    techLevel: 2,
    readiness: 40,
  };
  const big = {
    active: 500000,
    tanks: 2000,
    aircraft: 800,
    ships: 200,
    techLevel: 9,
    readiness: 90,
  };
  assert.ok(M.powerIndex(big) > M.powerIndex(small));
  assert.equal(M.powerIndex(null), 0);
});

test("eski kayıt (ordu alanı olmayan) bozulmadan tamamlanır", () => {
  const state = {
    day: 200,
    countryId: "abd",
    money: 4000,
    ended: false,
    power: 5,
  };
  assert.equal(state.military, undefined);
  M.normalizeState(state);
  assert.ok(state.military, "ordu kuruldu");
  assert.ok(state.worldMil, "dünya ordusu kuruldu");
  assert.equal(
    Object.keys(state.worldMil.countries).length,
    data.world.COUNTRIES.length,
  );
  // Eski alanlar korunur
  assert.equal(state.money, 4000);
  assert.equal(state.power, 5);
  assert.equal(state.day, 200);
});

test("300 günlük koşu: değerler geçerli, asker sayısı patlamaz", () => {
  const state = freshState();
  M.ensure(state);
  M.ensureWorld(state);
  for (let i = 0; i < 300; i += 1) {
    state.day += 1;
    M.tickPlayer(state, seeded(6000 + i));
    M.tickWorld(state, seeded(7000 + i));
  }
  const mil = state.military;
  assert.ok(Number.isFinite(mil.active) && mil.active >= 0);
  assert.ok(mil.readiness >= 10 && mil.readiness <= 100);
  assert.ok(mil.morale >= 10 && mil.morale <= 100);
  assert.ok(state.money >= 0, "para negatif değil");
  for (const c of Object.values(state.worldMil.countries)) {
    assert.ok(Number.isFinite(c.active) && c.active >= 0, `${c.iso} aktif`);
    assert.ok(
      c.readiness >= 5 && c.readiness <= 100,
      `${c.iso} hazırlık=${c.readiness}`,
    );
    assert.ok(Number.isFinite(c.tanks) && c.tanks >= 0, `${c.iso} tank`);
  }
});

test("0.17.0 · büyük ordunun başlangıç bakımı geliri tek başına bitirmez", () => {
  // ABD'nin devraldığı ordu (gerçek ordunun %35'i): ölçeksiz bakım ≈215/gün,
  // başlangıç geliri ise ≈72/gün. Ölçekli bakım 4–12/gün bandında kalır.
  const usa = {
    active: 464800,
    reserve: 299950,
    paramilitary: 0,
    tanks: 1630,
    aircraft: 4623,
    ships: 165,
  };
  const scale = M.upkeepScaleFor(usa);
  const scaled = M.playerUpkeep({ ...usa, upkeepScale: scale });
  assert.ok(scaled.total <= 12.05, `ABD bakımı ${scaled.total}`);
  assert.ok(scaled.total >= 4, `ABD bakımı ${scaled.total}`);
  // Küçük ordu da en az 4/gün öder; ölçek kayda yazılır.
  const state = freshState();
  const mil = M.ensure(state);
  assert.ok(Number.isFinite(mil.upkeepScale) && mil.upkeepScale > 0);
  const total = M.playerUpkeep(mil).total;
  assert.ok(total >= 3.95 && total <= 12.05, `başlangıç bakımı ${total}`);
  // Sonradan alınan asker de aynı ölçekle ödenir: bakım artar.
  state.money = 1e9;
  M.recruit(state, "ground", 50000);
  assert.ok(M.playerUpkeep(mil).total > total);
});
