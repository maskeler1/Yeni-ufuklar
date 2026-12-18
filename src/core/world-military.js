"use strict";

// FAZ C3 — Askeri güçler:
// · 167 ülkenin personel türleri (aktif/yedek/paramiliter), maaş ve giderleri,
//   kara/hava/deniz envanteri ve askeri ekonomisi zamanla değişir.
// · Oyuncu asker alır/azaltır; kuvvetler her gün yıpranır, bütçeyle yenilenir.
//
// Para birimi oyun içi birimdir (GSYİH doları değil): başlangıç hazine
// ~800, günlük gelir ~40. Bu yüzden maliyetler küçük ölçeklidir.
//
// Oyuncu ülkesinin kuvvetleri `state.military`'den okunur; dünya tablosundaki
// kayıttan bağımsızdır (FAZ B ekonomisiyle çakışmaz).
//
// Erişim: globalThis.YeniUfuklarData.worldMil

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  // Oyuncu birim maliyetleri (oyun parası)
  const RECRUIT_COST = { ground: 0.5, air: 2, navy: 2.5 };
  const EQUIP_COST = { tank: 8, aircraft: 60, ship: 200 };
  // Günlük kişi başı bakım (oyun parası) — başlangıç ordusu ~5/gün gelirin ~%12'si
  const UPKEEP_PER_SOLDIER = 0.0002;
  const UPKEEP_EQUIP = { tank: 0.004, aircraft: 0.02, ship: 0.05 };
  const ATTRITION = 0.0004; // günde %0,04 yıpranma (~%14/yıl)
  const EQUIP_WEAR = 0.0003; // günde %0,03 donanım aşınması

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function r1(v) {
    return Math.round(v * 10) / 10;
  }

  function r0(v) {
    return Math.round(v);
  }

  function rngOf(rng) {
    return typeof rng === "function" ? rng : Math.random;
  }

  function playerIsoOf(state) {
    return data.worldMap?.playerIsoFor?.(state?.countryId) ?? null;
  }

  // ---- Oyuncu ordusu ------------------------------------------------------
  function playerTemplate(state) {
    const iso = playerIsoOf(state);
    const world = data.world?.COUNTRIES?.find((c) => c.id === iso);
    const m = world?.military;
    // Oyuncu gerçek ülkesinin ordusunun bir bölümünü devralır (başlangıç
    // dengesi: tamamı değil, ileride asker alımıyla büyür).
    const share = 0.35;
    const active = m ? Math.max(20000, r0(m.active * share)) : 60000;
    const ground = m ? r0(m.groundForces * share) : Math.round(active * 0.62);
    const air = m ? r0(m.airForce * share) : Math.round(active * 0.2);
    const navy = Math.max(0, active - ground - air);
    return {
      active,
      reserve: m ? r0(m.reserve * share) : r0(active * 1.4),
      paramilitary: m ? r0(m.paramilitary * share) : r0(active * 0.3),
      ground,
      air,
      navy,
      tanks: m ? r0(m.tanks * share) : 400,
      aircraft: m ? r0(m.aircraft * share) : 120,
      ships: m ? Math.max(4, r0(m.ships * share)) : 30,
      readiness: m ? m.readiness : 60,
      morale: 70,
      monthlyPay: m ? m.monthlyPay : 600,
      techLevel: m ? m.techLevel : 5,
      lastRecruitDay: 0,
    };
  }

  function ensure(state) {
    if (!state) return null;
    if (!state.military || typeof state.military !== "object") {
      state.military = playerTemplate(state);
    }
    const mil = state.military;
    const defaults = playerTemplate(state);
    for (const key of Object.keys(defaults)) {
      if (mil[key] === undefined) mil[key] = defaults[key];
    }
    return mil;
  }

  function playerUpkeep(mil) {
    if (!mil) return { soldiers: 0, equipment: 0, total: 0 };
    const soldiers =
      (mil.active + mil.reserve * 0.25 + mil.paramilitary * 0.5) *
      UPKEEP_PER_SOLDIER;
    const equipment =
      mil.tanks * UPKEEP_EQUIP.tank +
      mil.aircraft * UPKEEP_EQUIP.aircraft +
      mil.ships * UPKEEP_EQUIP.ship;
    return {
      soldiers: r1(soldiers),
      equipment: r1(equipment),
      total: r1(soldiers + equipment),
    };
  }

  function totalForces(mil) {
    if (!mil) return 0;
    return Math.max(0, r0(mil.ground + mil.air + mil.navy));
  }

  function recruit(state, branch, count) {
    const mil = ensure(state);
    if (!mil) return { ok: false, error: "no-state" };
    if (!["ground", "air", "navy"].includes(branch))
      return { ok: false, error: "bad-branch" };
    const n = Math.floor(Number(count));
    if (!Number.isFinite(n) || n < 1 || n > 100000)
      return { ok: false, error: "bad-count" };
    const cost = Math.ceil(n * RECRUIT_COST[branch]);
    if (!Number.isFinite(state.money) || state.money < cost)
      return { ok: false, error: "no-money", cost };
    state.money -= cost;
    mil[branch] = (mil[branch] || 0) + n;
    mil.active = totalForces(mil);
    mil.morale = clamp(mil.morale + 1, 0, 100);
    mil.lastRecruitDay = state.day ?? 0;
    // Mevcut savaş formülü (war.militaryStrength) `state.power` üzerinden çalışır;
    // asker alımı bu gücü yükseltir — mevcut denge bozulmaz.
    state.power = Math.min(
      999,
      (Number(state.power) || 0) + Math.max(1, Math.floor(n / 25000)),
    );
    return { ok: true, cost, branch, count: n, active: mil.active };
  }

  function dismiss(state, branch, count) {
    const mil = ensure(state);
    if (!mil || !["ground", "air", "navy"].includes(branch))
      return { ok: false, error: "bad-branch" };
    const n = Math.floor(Number(count));
    if (!Number.isFinite(n) || n < 1) return { ok: false, error: "bad-count" };
    const current = mil[branch] || 0;
    const remove = Math.min(current, n);
    if (remove <= 0) return { ok: false, error: "nothing" };
    mil[branch] = current - remove;
    mil.active = totalForces(mil);
    mil.morale = clamp(mil.morale - 2, 0, 100);
    return {
      ok: true,
      count: remove,
      refund: Math.ceil(remove * RECRUIT_COST[branch] * 0.4),
    };
  }

  // ---- Oyuncu günlük bakımı ----------------------------------------------
  function tickPlayer(state, rng) {
    const mil = ensure(state);
    if (!mil) return null;
    const rnd = rngOf(rng);
    const upkeep = playerUpkeep(mil);
    if (Number.isFinite(state.money)) {
      state.money = Math.max(0, state.money - upkeep.total);
    }
    // Yıpranma: aktif personel ve donanım yavaşça azalır
    mil.ground = Math.max(0, mil.ground - mil.ground * ATTRITION);
    mil.air = Math.max(0, mil.air - mil.air * ATTRITION);
    mil.navy = Math.max(0, mil.navy - mil.navy * ATTRITION);
    mil.active = totalForces(mil);
    mil.tanks = Math.max(0, mil.tanks - mil.tanks * EQUIP_WEAR);
    mil.aircraft = Math.max(0, mil.aircraft - mil.aircraft * EQUIP_WEAR);
    mil.ships = Math.max(0, mil.ships - mil.ships * EQUIP_WEAR);
    // Hazırlık: bütçe/pay ve moral
    const target = clamp(
      50 + mil.techLevel * 4 + (mil.morale - 50) * 0.3,
      20,
      98,
    );
    mil.readiness = clamp(
      mil.readiness + (target - mil.readiness) * 0.03,
      10,
      100,
    );
    // Moral: enflasyon ve istikrar baskısı
    const pressure = (state.stability ?? 60) < 45 ? -0.3 : 0.15;
    mil.morale = clamp(mil.morale + pressure + (rnd() - 0.5) * 0.4, 10, 100);
    return {
      upkeep,
      active: mil.active,
      readiness: r1(mil.readiness),
      morale: r1(mil.morale),
    };
  }

  // ---- Dünya orduları (167 ülke) ------------------------------------------
  function ensureWorld(state) {
    if (!state || !Array.isArray(data.world?.COUNTRIES)) return null;
    if (!state.worldMil || typeof state.worldMil !== "object") {
      state.worldMil = { tick: 0, countries: {} };
    }
    const w = state.worldMil;
    if (!w.countries || typeof w.countries !== "object") w.countries = {};
    for (const c of data.world.COUNTRIES) {
      if (w.countries[c.id]) continue;
      const m = c.military;
      w.countries[c.id] = {
        iso: c.id,
        active: m.active,
        reserve: m.reserve,
        paramilitary: m.paramilitary,
        ground: m.groundForces,
        air: m.airForce,
        navy: m.navy,
        tanks: m.tanks,
        aircraft: m.aircraft,
        ships: m.ships,
        techLevel: m.techLevel,
        readiness: m.readiness,
        morale: 65,
        defenseBudget: m.defenseBudget,
        researchBudget: m.researchBudget,
        productionCost: m.productionCost,
        monthlyPay: m.monthlyPay,
        dailyPay: m.dailyPay,
        personnelCostDaily: m.personnelCostDaily,
        maintenanceCostDaily: m.maintenanceCostDaily,
        spendShare: c.gdp > 0 ? m.defenseBudget / c.gdp : 0.02,
        isPlayer: false,
      };
    }
    const playerIso = playerIsoOf(state);
    for (const iso of Object.keys(w.countries)) {
      w.countries[iso].isPlayer = iso === playerIso;
    }
    return w;
  }

  function tickWorld(state, rng) {
    const w = ensureWorld(state);
    if (!w) return null;
    const rnd = rngOf(rng);
    const day = state.day ?? 0;
    let sumReadiness = 0;
    let sumActive = 0;
    let count = 0;

    for (const iso of Object.keys(w.countries)) {
      const c = w.countries[iso];
      if (c.isPlayer) continue; // oyuncu kendi ordusunu yönetir

      const world = data.world.COUNTRIES.find((x) => x.id === iso);
      const econ = state.worldEcon?.countries?.[iso];

      // Yıpranma + bütçeyle yenilenme
      c.ground = Math.max(0, c.ground - c.ground * ATTRITION);
      c.air = Math.max(0, c.air - c.air * ATTRITION);
      c.navy = Math.max(0, c.navy - c.navy * ATTRITION);
      c.tanks = Math.max(0, c.tanks - c.tanks * EQUIP_WEAR);
      c.aircraft = Math.max(0, c.aircraft - c.aircraft * EQUIP_WEAR);
      c.ships = Math.max(0, c.ships - c.ships * EQUIP_WEAR);

      // Bütçe payı yüksekse yenileme: aşınmanın bir kısmını geri alır
      const spend = c.spendShare; // GSYİH'ye oran
      const replenish = clamp(spend * 8, 0.0002, 0.004);
      const groundCap = world?.military?.groundForces ?? c.ground;
      const airCap = world?.military?.airForce ?? c.air;
      const navyCap = world?.military?.navy ?? c.navy;
      c.ground = Math.min(groundCap * 1.15, c.ground + groundCap * replenish);
      c.air = Math.min(airCap * 1.15, c.air + airCap * replenish);
      c.navy = Math.min(navyCap * 1.15, c.navy + navyCap * replenish);
      c.tanks = Math.min(
        (world?.military?.tanks ?? c.tanks) * 1.2,
        c.tanks + (world?.military?.tanks ?? c.tanks) * replenish * 1.5,
      );
      c.aircraft = Math.min(
        (world?.military?.aircraft ?? c.aircraft) * 1.2,
        c.aircraft +
          (world?.military?.aircraft ?? c.aircraft) * replenish * 1.5,
      );
      c.ships = Math.min(
        (world?.military?.ships ?? c.ships) * 1.2,
        c.ships + (world?.military?.ships ?? c.ships) * replenish * 1.5,
      );
      c.active = Math.max(0, r0(c.ground + c.air + c.navy));

      // Hazırlık: savunma bütçesi payı + ekonomik durum + savaş baskısı
      const shock =
        econ?.shockKind === "war" && day - (econ?.shockDay ?? -999) <= 20
          ? -8
          : 0;
      const target = clamp(
        45 + spend * 900 + (econ && econ.growth > 3 ? 5 : -3) + shock,
        15,
        99,
      );
      c.readiness = clamp(
        c.readiness + (target - c.readiness) * 0.03 + (rnd() - 0.5) * 0.3,
        5,
        100,
      );
      // Moral: enflasyon baskısı
      const infl = econ?.inflation ?? c.morale;
      const moraleTarget = clamp(
        70 - Math.max(0, (infl ?? 10) - 8) * 1.2 + shock,
        15,
        95,
      );
      c.morale = clamp(c.morale + (moraleTarget - c.morale) * 0.04, 5, 100);

      sumReadiness += c.readiness;
      sumActive += c.active;
      count += 1;
    }

    w.tick = day;
    return {
      countries: count,
      avgReadiness: count ? r1(sumReadiness / count) : 0,
      totalActive: r0(sumActive),
    };
  }

  // ---- Görünüm ------------------------------------------------------------
  function powerIndex(m) {
    if (!m) return 0;
    return r0(
      m.active * 0.5 +
        m.tanks * 6 +
        m.aircraft * 10 +
        m.ships * 18 +
        m.techLevel * 40000 +
        (m.readiness ?? 60) * 800,
    );
  }

  function snapshot(state, iso) {
    const playerIso = playerIsoOf(state);
    if (iso && iso === playerIso) {
      const mil = ensure(state);
      if (!mil) return null;
      const upkeep = playerUpkeep(mil);
      return {
        iso,
        active: r0(mil.active),
        reserve: r0(mil.reserve),
        paramilitary: r0(mil.paramilitary),
        ground: r0(mil.ground),
        air: r0(mil.air),
        navy: r0(mil.navy),
        tanks: r0(mil.tanks),
        aircraft: r0(mil.aircraft),
        ships: r0(mil.ships),
        techLevel: mil.techLevel,
        readiness: r1(mil.readiness),
        morale: r1(mil.morale),
        monthlyPay: mil.monthlyPay,
        defenseBudget: null, // oyuncu bütçesi oyun parasındadır
        personnelCostDaily: upkeep.soldiers,
        maintenanceCostDaily: upkeep.equipment,
        upkeepDaily: upkeep.total,
        powerIndex: powerIndex(mil),
        isPlayer: true,
      };
    }
    const w = ensureWorld(state);
    const c = iso ? w?.countries?.[iso] : null;
    if (!c) return null;
    return {
      iso: c.iso,
      active: r0(c.active),
      reserve: r0(c.reserve),
      paramilitary: r0(c.paramilitary),
      ground: r0(c.ground),
      air: r0(c.air),
      navy: r0(c.navy),
      tanks: r0(c.tanks),
      aircraft: r0(c.aircraft),
      ships: r0(c.ships),
      techLevel: c.techLevel,
      readiness: r1(c.readiness),
      morale: r1(c.morale),
      monthlyPay: c.monthlyPay,
      defenseBudget: c.defenseBudget,
      personnelCostDaily: c.personnelCostDaily,
      maintenanceCostDaily: c.maintenanceCostDaily,
      powerIndex: powerIndex(c),
      isPlayer: false,
    };
  }

  function normalizeState(state) {
    ensure(state);
    ensureWorld(state);
  }

  data.worldMil = {
    RECRUIT_COST,
    EQUIP_COST,
    UPKEEP_PER_SOLDIER,
    ensure,
    ensureWorld,
    playerUpkeep,
    totalForces,
    recruit,
    dismiss,
    tickPlayer,
    tickWorld,
    snapshot,
    powerIndex,
    normalizeState,
    playerTemplate,
  };
})(globalThis);
