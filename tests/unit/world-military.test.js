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
  // 0.0.0-a14 — ikmal açıkken ordu %115'e yenilenir; yıpranma kapalıyken.
  M.setSupply(state, false);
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
  assert.equal(M.recruit(state, "ground", 20000).ok, true);
  assert.ok(M.playerUpkeep(mil).total > total);
});

// ---- 0.74.0 — asker alımı fiyat ölçeği ve tavanı (V9) -----------------
// Testler data.config ve data.war'ı geçici olarak taklit eder, sonra geri
// koyar (bu dosya yalnız dünya verisi ve askeri modülü yükler).
function withStubs(stubs, fn) {
  const saved = {};
  for (const key of Object.keys(stubs)) {
    saved[key] = data[key];
    data[key] = stubs[key];
  }
  try {
    return fn();
  } finally {
    for (const key of Object.keys(stubs)) {
      if (saved[key] === undefined) delete data[key];
      else data[key] = saved[key];
    }
  }
}
const scaleStub = (s) => ({ costScale: () => s });
const turIso = { isoFor: () => "TUR" };

test("0.74.0 · asker bedeli fiyat ölçeğiyle doğrusal büyür, terhis iadesi de", () => {
  withStubs({ config: scaleStub(30) }, () => {
    const state = freshState();
    state.money = 1e6;
    M.ensure(state);
    const expected = Math.ceil(10000 * M.RECRUIT_COST.ground * 30);
    assert.equal(M.recruitCost(state, "ground", 10000), expected);
    const out = M.recruit(state, "ground", 10000);
    assert.equal(out.ok, true, JSON.stringify(out));
    assert.equal(out.cost, expected);
    assert.equal(state.money, 1e6 - expected);
    const back = M.dismiss(state, "ground", 1000);
    assert.equal(
      back.refund,
      Math.ceil(1000 * M.RECRUIT_COST.ground * 30 * 0.4),
    );
  });
  // Ölçek yoksa (eski kurulum) taban bedel geçer.
  const plainState = freshState();
  M.ensure(plainState);
  assert.equal(
    M.recruitCost(plainState, "air", 1000),
    Math.ceil(1000 * M.RECRUIT_COST.air),
  );
});

test("0.74.0 · 100 bin kara askeri her ölçekte en az bir savaş ilanı (290 × ölçek)", () => {
  for (const s of [1, 1.27, 30, 80]) {
    withStubs({ config: scaleStub(s) }, () => {
      const state = freshState();
      M.ensure(state);
      const cost = M.recruitCost(state, "ground", 100000);
      assert.ok(cost >= Math.round(290 * s), `ölçek ${s}: ${cost}`);
      // Kollar arası oran korunur: hava ve deniz kara askerinden pahalı.
      assert.ok(M.recruitCost(state, "air", 100000) > cost);
      assert.ok(M.recruitCost(state, "navy", 100000) > cost);
    });
  }
});

test("0.74.0 · tavan gerçek ordunun %130'u: aşan alım reddedilir, hazine aynı", () => {
  withStubs({ war: turIso }, () => {
    const state = freshState();
    state.money = 1e9;
    const mil = M.ensure(state);
    const real = data.world.COUNTRIES.find((c) => c.id === "TUR").military;
    assert.equal(
      M.recruitCap(state, "ground"),
      Math.round(real.groundForces * M.RECRUIT_CAP_SHARE),
    );
    assert.equal(
      M.recruitCap(state, "navy"),
      Math.round(real.navy * M.RECRUIT_CAP_SHARE),
    );
    const room = M.recruitRoom(state, "ground");
    assert.equal(room, M.recruitCap(state, "ground") - Math.ceil(mil.ground));
    assert.ok(room > 100000, `oda ${room}`);
    // Tek emir 100 bin; tavana kadar parça parça alınır.
    let left = room;
    while (left > 0) {
      const n = Math.min(100000, left);
      const out = M.recruit(state, "ground", n);
      assert.equal(out.ok, true, JSON.stringify(out));
      left -= n;
    }
    assert.equal(M.recruitRoom(state, "ground"), 0);
    const money = state.money;
    const ground = state.military.ground;
    const over = M.recruit(state, "ground", 100);
    assert.equal(over.ok, false);
    assert.equal(over.error, "cap");
    assert.equal(over.room, 0);
    assert.equal(over.cap, M.recruitCap(state, "ground"));
    assert.equal(state.money, money, "para düşülmedi");
    assert.equal(state.military.ground, ground, "ordu değişmedi");
    // Öteki kolların tavanı ayrı.
    assert.equal(M.recruit(state, "air", 1000).ok, true);
  });
});

test("0.74.0 · dünya verisi yoksa tavan başlangıç şablonundan hesaplanır", () => {
  const state = freshState();
  const mil = M.ensure(state);
  const t = M.playerTemplate(state);
  assert.equal(
    M.recruitCap(state, "ground"),
    Math.round((t.ground / M.PLAYER_SHARE) * M.RECRUIT_CAP_SHARE),
  );
  assert.ok(M.recruitRoom(state, "ground") > 0);
  assert.equal(M.recruitCap(state, "space"), 0);
  assert.equal(M.recruitRoom(state, "space"), 0);
  assert.ok(mil.ground < M.recruitCap(state, "ground"));
});

test("0.74.0 · eski kayıtta tavanı aşan ordu kesilmez, yalnız yeni alım durur", () => {
  withStubs({ war: turIso }, () => {
    const state = freshState();
    state.money = 1e9;
    const mil = M.ensure(state);
    const cap = M.recruitCap(state, "ground");
    mil.ground = cap + 250000; // 0.72.0'da sınırsız alınmış ordu
    M.ensure(state);
    assert.equal(state.military.ground, cap + 250000);
    assert.equal(M.recruitRoom(state, "ground"), 0);
    assert.equal(M.recruit(state, "ground", 100).error, "cap");
    // Terhis yine çalışır ve ordu tavanın altına inince alım açılır.
    M.dismiss(state, "ground", 260000);
    assert.ok(M.recruitRoom(state, "ground") > 0);
  });
});

test("0.74.0 · 'en çok N asker' sınırı tavanla hazinenin küçüğü", () => {
  withStubs({ war: turIso, config: scaleStub(10) }, () => {
    const state = freshState();
    M.ensure(state);
    const unit = M.RECRUIT_COST.ground * 10;
    state.money = 1500; // 10.000 asker
    let lim = M.recruitLimit(state, "ground");
    assert.equal(lim.affordable, Math.floor(1500 / unit));
    assert.equal(lim.max, Math.min(lim.room, lim.affordable));
    assert.equal(lim.max, 10000);
    assert.equal(lim.cap, M.recruitCap(state, "ground"));
    state.money = 1e9;
    lim = M.recruitLimit(state, "ground");
    assert.equal(lim.max, lim.room, "hazine bolken tavan belirler");
    state.money = Number.NaN;
    assert.equal(M.recruitLimit(state, "ground").max, 0);
  });
});

// ---- 0.0.0-a14 — başlangıç payı, ikmal, savaş kayıpları, eğilim (aşama 14) ----
test("0.0.0-a14 · yeni oyun %70 payla başlar, ilk gün bakımı eski paydaki kadar", () =>
  withStubs({ war: turIso }, () => {
    const state = freshState();
    const mil = M.ensure(state);
    assert.equal(mil.baseShare, M.PLAYER_SHARE);
    assert.equal(mil.supply, true);
    const old = M.playerTemplate(state, M.LEGACY_SHARE);
    assert.ok(mil.ground > old.ground * 1.6, `${mil.ground} > ${old.ground}`);
    const oldUpkeep = M.playerUpkeep({
      ...old,
      upkeepScale: M.upkeepScaleFor(old),
    }).total;
    assert.ok(Math.abs(M.playerUpkeep(mil).total - oldUpkeep) < 0.15);
  }));

test("0.0.0-a14 · eski kayıt: %35'lik ordu büyütülmez, ikmal açık başlar", () => {
  const state = freshState();
  const old = M.playerTemplate(state, M.LEGACY_SHARE);
  state.military = { ...old, upkeepScale: M.upkeepScaleFor(old) };
  M.normalizeState(state);
  assert.equal(state.military.ground, old.ground, "ordu aynı kaldı");
  assert.equal(state.military.baseShare, M.LEGACY_SHARE);
  assert.equal(state.military.supply, true);
  // Yedek tabanı da eski payda kalır: yedek eski tabanın üstüne dolmaz.
  state.military.reserve = old.reserve - 10;
  state.money = 0;
  M.tickPlayer(state, seeded(4));
  assert.ok(state.military.reserve <= old.reserve + 1e-6);
});

test("0.0.0-a14 · ikmal orduyu %115'e kadar bakım bütçesiyle yeniler", () => {
  const state = freshState();
  const mil = M.ensure(state);
  state.money = 1e6;
  const real = M.realForces(state);
  const before = M.totalForces(mil);
  const plan = M.supplyPlan(state);
  assert.equal(plan.status, "on");
  assert.ok(plan.cost <= plan.budget + 1e-6, "bütçeyi aşmaz");
  const moneyBefore = state.money;
  const r = M.tickPlayer(state, seeded(5));
  assert.ok(M.totalForces(mil) > before, "ordu büyüdü");
  assert.ok(
    r.supply.cost > 0 && moneyBefore - state.money > r.supply.cost - 1e-6,
  );
  for (let i = 0; i < 4000; i += 1) {
    state.day += 1;
    state.money = 1e6;
    M.tickPlayer(state, seeded(10 + i));
  }
  for (const b of ["ground", "air"])
    assert.ok(
      mil[b] <= real[b] * M.SUPPLY_TARGET * 1.001 && mil[b] >= real[b] * 1.1,
      `${b}: ${mil[b]} / ${real[b]}`,
    );
  // Dolu orduda ikmal yalnız günlük yıpranmayı karşılar.
  const keep = M.supplyPlan(state);
  const realTotal = real.ground + real.air + real.navy;
  assert.ok(keep.n <= realTotal * 0.001, `bakım ikmali ${keep.n}`);
});

test("0.0.0-a14 · ikmal kapalıyken ya da hazine azken harcamaz", () => {
  const state = freshState();
  M.ensure(state);
  state.money = 1e6;
  M.setSupply(state, false);
  assert.equal(M.supplyPlan(state).status, "off");
  M.setSupply(state, true);
  state.money = 5;
  assert.equal(M.supplyPlan(state).status, "low-money");
  const before = state.military.ground;
  M.tickPlayer(state, seeded(2));
  assert.ok(state.military.ground <= before);
});

test("0.0.0-a14 · savaş kaybı dünya ordusundan düşer ve bir yılda döner", () => {
  const state = freshState();
  M.ensure(state);
  const w = M.ensureWorld(state);
  for (let i = 0; i < 400; i += 1) {
    state.day += 1;
    M.tickWorld(state, seeded(100 + i));
  }
  const deu = w.countries.DEU;
  const full = deu.ground;
  const out = M.applyWorldLosses(
    state,
    "DEU",
    { ground: full * 0.3, air: 0, navy: 0 },
    state.day,
  );
  assert.ok(Math.abs(out.ground - full * 0.3) < 2);
  assert.ok(deu.ground < full * 0.71);
  for (let i = 0; i < 180; i += 1) {
    state.day += 1;
    M.tickWorld(state, seeded(900 + i));
  }
  const half = deu.ground;
  assert.ok(
    half > full * 0.8 && half < full * 0.9,
    `yarı yolda ${half / full}`,
  );
  assert.equal(M.trendOf(state, "DEU").dir, "up", "eğilim büyüyor");
  for (let i = 0; i < 200; i += 1) {
    state.day += 1;
    M.tickWorld(state, seeded(2000 + i));
  }
  assert.ok(deu.ground > full * 0.98, `bir yılda döndü ${deu.ground / full}`);
  assert.equal(deu.recover, undefined);
});

test("0.0.0-a14 · oyuncu kaybı kol başına ordudan düşer", () => {
  const state = freshState();
  const mil = M.ensure(state);
  const g = mil.ground;
  const out = M.applyPlayerLosses(state, { ground: 1000, air: 0, navy: 0 });
  assert.equal(out.ground, 1000);
  assert.equal(mil.ground, g - 1000);
  assert.equal(mil.active, M.totalForces(mil));
});

test("0.0.0-a14 · yıllık yıpranma ~%14", () => {
  const a = M.yearlyAttrition();
  assert.ok(a > 0.13 && a < 0.14, String(a));
});
