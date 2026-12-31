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

  // Oyuncu birim maliyetleri (oyun parası, fiyat ölçeği 1'de)
  // 0.28.0: 1.000 kara askeri ₺13,6 milyar tutuyordu (asker başı ~$250 bin,
  // bir sanayi bölgesinden pahalı). Asker başı eğitim ve donatım ~$75 bin.
  // 0.74.0 — asker bedeli de öteki bedeller gibi gelirle büyür
  // (config.costScale, doğrusal). Eskiden sabit 0,15'ti: 3. günde Japonya'nın
  // Türkiye'ye %31 şansa çıkması ~590 günlük gelir tutuyordu, geç oyunda
  // (fiyat çarpanı 30+) 100 bin asker savaş ilanından ucuzdu. Taban onda
  // birine iner: eşit güce (%31) çıkmak her dönemde ~60–120 günlük gelir,
  // 100 bin kara askeri her dönemde ~5 savaş ilanı bedelinde.
  const RECRUIT_COST = { ground: 0.015, air: 0.06, navy: 0.08 };
  // 0.74.0 — tavan: her kol en çok gerçek ordudaki karşılığının %130'u
  // (rakipler kendi gerçek ordularının %115'ine kadar yenilenir; üstü
  // savunma payı). Eskiden alım sayısının sınırı yoktu, ABD ve Hindistan
  // 4 yılda 27–30 savaşı kaybetmeden kazanıyordu. Tek alım en çok 100 bin.
  const RECRUIT_CAP_SHARE = 1.3;
  const RECRUIT_ORDER_MAX = 100000;
  const BRANCHES = ["ground", "air", "navy"];
  // Oyuncu gerçek ordunun bu payıyla başlar (playerTemplate).
  // 0.84.0 — %35'ten %70'e (V4). Eskiden oyuncu ordusu gerçeğin %35'iyle
  // başlıyor ve yenilenmeden eriyordu, dünya orduları %115'e yenileniyordu:
  // 3. günde gösterilen şansların %87'si %10 altında ya da %90 üstündeydi.
  // V4'ün önerdiği %60 ile 3. gün şanslarının %30'u bantta kalıyordu
  // (hedef %35–45); %70 ile %40.
  // Eski kayıttaki ordu büyütülmez: payı kayda yazılır (`baseShare`), payı
  // olmayan eski kayıt %35 sayılır.
  const PLAYER_SHARE = 0.7;
  const LEGACY_SHARE = 0.35;
  // 0.84.0 — ikmal (V4, Ö6): oyuncunun ordusu da rakiplerin formülüyle
  // yenilenir (günde gerçek ordunun en çok binde 4'ü, gerçek ordunun
  // %115'ine kadar). Bedel bakım bütçesine bağlıdır: yenilenen asker alım
  // bedelinin yarısını öder, günlük ikmal harcaması en çok günlük bakımın
  // yarısı (fiyat ölçeğiyle) kadardır; hazine 20 günlük ikmal bütçesinin
  // altındaysa ikmal durur. Ordu sekmesindeki anahtarla kapatılabilir.
  const SUPPLY_TARGET = 1.15;
  const SUPPLY_COST_SHARE = 0.5;
  const SUPPLY_BUDGET_SHARE = 0.5;
  const SUPPLY_FLOOR_DAYS = 20;
  // 0.84.0 — savaşta kaybeden dünya ordusu kaybını bir yılda geri alır
  // (eskiden savaş kayıpları rakip ordusundan hiç düşmüyordu).
  const WAR_RECOVERY_DAYS = 365;
  // 0.84.0 — rakip kartındaki ordu eğilimi (Ö45): 30 günde bir örnek,
  // %1'den büyük değişim büyüyor/eriyor sayılır.
  const TREND_EVERY = 30;
  const TREND_EPS = 0.01;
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

  // 0.55.0 — ISO kodu savaş modülünün sabit tablosundan (harita varsa önce
  // haritadan) gelir; eskiden yalnız harita işaretçisinden okunuyordu ve
  // harita olmadan her ülke 60.000'lik aynı orduyla başlıyordu.
  function playerIsoOf(state) {
    const id = state?.countryId;
    return data.war?.isoFor?.(id) ?? data.worldMap?.playerIsoFor?.(id) ?? null;
  }

  // ---- Oyuncu ordusu ------------------------------------------------------
  function playerTemplate(state, shareIn) {
    const iso = playerIsoOf(state);
    const world = data.world?.COUNTRIES?.find((c) => c.id === iso);
    const m = world?.military;
    // Oyuncu gerçek ülkesinin ordusunun bir bölümünü devralır (başlangıç
    // dengesi: tamamı değil, ileride asker alımıyla büyür).
    const share =
      Number.isFinite(shareIn) && shareIn > 0 ? shareIn : PLAYER_SHARE;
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

  // Bakım ölçeği: gerçek ordu büyüklüğü bakıma doğrudan yansıyınca büyük
  // ordulu ülkeler ilk iki haftada iflas ediyordu (ABD 215, Hindistan 237
  // birim/gün bakım; başlangıç geliri ise 59–72). Başlangıç bakımı Türkiye
  // ölçeğine (≈7/gün, gelirin ~%12'si) çekilir ve 4–12/gün bandında kalır;
  // büyük ordu yine daha pahalıdır ama hazineyi tek başına bitirmez.
  // Ölçek ülkeye özgüdür ve kayda yazılır; sonradan alınan asker ve
  // donanım da aynı ölçekle ödenir.
  const UPKEEP_BASE_SCALE = 0.14;
  const START_UPKEEP_MIN = 4;
  const START_UPKEEP_MAX = 12;

  function rawUpkeep(mil) {
    const soldiers =
      ((Number(mil.active) || 0) +
        (Number(mil.reserve) || 0) * 0.25 +
        (Number(mil.paramilitary) || 0) * 0.5) *
      UPKEEP_PER_SOLDIER;
    const equipment =
      (Number(mil.tanks) || 0) * UPKEEP_EQUIP.tank +
      (Number(mil.aircraft) || 0) * UPKEEP_EQUIP.aircraft +
      (Number(mil.ships) || 0) * UPKEEP_EQUIP.ship;
    return { soldiers, equipment };
  }

  function upkeepScaleFor(template) {
    const raw = rawUpkeep(template);
    const total = raw.soldiers + raw.equipment;
    if (!(total > 0)) return 1;
    const target = clamp(
      total * UPKEEP_BASE_SCALE,
      START_UPKEEP_MIN,
      START_UPKEEP_MAX,
    );
    return target / total;
  }

  // Başlangıç payı kayıttan (0.84.0 öncesi kayıtta yok → %35).
  function shareOf(mil) {
    const s = Number(mil?.baseShare);
    return Number.isFinite(s) && s > 0 && s <= 1 ? s : LEGACY_SHARE;
  }

  function ensure(state) {
    if (!state) return null;
    if (!state.military || typeof state.military !== "object") {
      state.military = playerTemplate(state);
      state.military.baseShare = PLAYER_SHARE;
      // Bakım ölçeği eski paydaki ordunun bakımına göre kurulur: %70'lik
      // başlangıç ordusu ilk gün eskisi kadar bakım öder, ikmalle büyüdükçe
      // bakım da büyür.
      state.military.upkeepScale =
        upkeepScaleFor(playerTemplate(state, LEGACY_SHARE)) *
        (rawTotal(playerTemplate(state, LEGACY_SHARE)) /
          Math.max(1e-9, rawTotal(state.military)));
    }
    const mil = state.military;
    mil.baseShare = shareOf(mil);
    if (typeof mil.supply !== "boolean") mil.supply = true;
    const defaults = playerTemplate(state, mil.baseShare);
    for (const key of Object.keys(defaults)) {
      if (mil[key] === undefined) mil[key] = defaults[key];
    }
    if (!Number.isFinite(mil.upkeepScale) || mil.upkeepScale <= 0)
      mil.upkeepScale = upkeepScaleFor(defaults);
    return mil;
  }

  function rawTotal(mil) {
    const raw = rawUpkeep(mil);
    return raw.soldiers + raw.equipment;
  }

  function playerUpkeep(mil) {
    if (!mil) return { soldiers: 0, equipment: 0, total: 0 };
    const raw = rawUpkeep(mil);
    const scale =
      Number.isFinite(mil.upkeepScale) && mil.upkeepScale > 0
        ? mil.upkeepScale
        : 1;
    const soldiers = raw.soldiers * scale;
    const equipment = raw.equipment * scale;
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

  // ---- Asker alımı: bedel ve tavan ----------------------------------------
  // 0.74.0 — fiyat ölçeği (savaş ilanı, akın, seferberlikle aynı).
  function costScale(state) {
    const s = Number(data.config?.costScale?.(state));
    return Number.isFinite(s) && s > 0 ? s : 1;
  }

  function unitCost(state, branch) {
    return (RECRUIT_COST[branch] ?? 0) * costScale(state);
  }

  function recruitCost(state, branch, count) {
    const n = Math.max(0, Math.floor(Number(count) || 0));
    return Math.ceil(n * unitCost(state, branch));
  }

  // Oyuncu ülkesinin gerçek ordusu (kol başına). Dünya verisi yoksa
  // başlangıç şablonundan geri hesaplanır (şablon gerçeğin %35'i).
  function realForces(state) {
    const iso = playerIsoOf(state);
    const m = data.world?.COUNTRIES?.find((c) => c.id === iso)?.military;
    if (m)
      return {
        ground: Number(m.groundForces) || 0,
        air: Number(m.airForce) || 0,
        navy: Number(m.navy) || 0,
      };
    const t = playerTemplate(state);
    return {
      ground: t.ground / PLAYER_SHARE,
      air: t.air / PLAYER_SHARE,
      navy: t.navy / PLAYER_SHARE,
    };
  }

  // 0.84.0 — tavan payı tek yerden; çağıranlar değişmez.
  // 0.0.0-a48 — Ö48: tavan nüfusun genç payına bağlı
  // (society.recruitFactor: 0,85–1,25; hava ve deniz için etki yarı).
  // 1. günde katsayı 1, tavan gerçek ordunun %130'u. Toplum verisi yoksa 1.
  function capShare(state, branch) {
    const f = Number(data.society?.recruitFactor?.(state, branch));
    return RECRUIT_CAP_SHARE * (Number.isFinite(f) && f > 0 ? f : 1);
  }
  // İkmal hedefi tavanı geçmez (yaşlanan ülkede tavan %115'in altına
  // inebilir).
  function supplyTarget(state, branch) {
    return Math.min(SUPPLY_TARGET, capShare(state, branch));
  }

  function recruitCap(state, branch) {
    if (!BRANCHES.includes(branch)) return 0;
    return r0((realForces(state)[branch] || 0) * capShare(state, branch));
  }

  // ---- İkmal (0.84.0, V4 · Ö6) ------------------------------------------
  // Rakiplerin yenilenme hızı: savunma bütçesinin GSYİH payına bağlı.
  function replenishRate(spendShare) {
    const spend = Number.isFinite(spendShare) ? spendShare : 0.02;
    return clamp(spend * 8, 0.0002, 0.004);
  }

  function playerSpendShare(state) {
    const iso = playerIsoOf(state);
    const c = data.world?.COUNTRIES?.find((x) => x.id === iso);
    const m = c?.military;
    return c?.gdp > 0 && m?.defenseBudget > 0 ? m.defenseBudget / c.gdp : 0.02;
  }

  // Bugünkü ikmal planı (yapmaz, yalnız hesaplar): kol başına yenilenecek
  // asker, toplam bedel, durum ("off" | "full" | "low-money" | "on").
  function supplyPlan(state) {
    const mil = ensure(state);
    if (!mil) return null;
    const real = realForces(state);
    const rate = replenishRate(playerSpendShare(state));
    const scale = costScale(state);
    const budget = playerUpkeep(mil).total * scale * SUPPLY_BUDGET_SHARE;
    const want = {};
    let wantCost = 0;
    for (const b of BRANCHES) {
      const target = (real[b] || 0) * supplyTarget(state, b);
      const gap = Math.max(0, target - (Number(mil[b]) || 0));
      want[b] = Math.min(gap, (real[b] || 0) * rate);
      wantCost += want[b] * unitCost(state, b) * SUPPLY_COST_SHARE;
    }
    const wantTotal = want.ground + want.air + want.navy;
    // Günlük yıpranma (asker): ikmal bunun altında kalırsa ordu yine erir.
    let wear = 0;
    for (const b of BRANCHES) wear += (Number(mil[b]) || 0) * ATTRITION;
    const base = {
      on: mil.supply !== false,
      target: supplyTarget(state, "ground"),
      budget: r1(budget),
      wear: r0(wear),
      // Kara kuvvetinin gerçek orduya oranı (%): başlangıç payıyla aynı
      // ölçü (hava ve deniz şablonu gerçek veriden sapabiliyor).
      share: r1(
        ((real.ground > 0 ? (Number(mil.ground) || 0) / real.ground : 0) *
          1000) /
          10,
      ),
    };
    if (mil.supply === false)
      return { ...base, status: "off", n: 0, cost: 0, add: {} };
    if (!(wantTotal >= 1))
      return { ...base, status: "full", n: 0, cost: 0, add: {} };
    // Hedefe %0,5'ten yakın: ordu dolu, ikmal yalnız günlük yıpranmayı
    // karşılar.
    const nearFull = BRANCHES.every(
      (b) =>
        (Number(mil[b]) || 0) >=
        (real[b] || 0) * supplyTarget(state, b) * 0.995,
    );
    const money = Number.isFinite(state.money) ? state.money : 0;
    if (!(budget > 0) || money < budget * SUPPLY_FLOOR_DAYS)
      return { ...base, status: "low-money", n: 0, cost: 0, add: {} };
    const k = wantCost > budget ? budget / wantCost : 1;
    const add = {};
    let n = 0;
    for (const b of BRANCHES) {
      add[b] = want[b] * k;
      n += add[b];
    }
    return {
      ...base,
      // Bütçe yıpranmaya yetmiyorsa ordu ikmale rağmen erir (büyük ordular).
      status: nearFull ? "full" : k < 1 && n + 0.5 < wear ? "short" : "on",
      n: r0(n),
      cost: Math.round(wantCost * k * 100) / 100,
      add,
    };
  }

  function setSupply(state, on) {
    const mil = ensure(state);
    if (!mil) return null;
    mil.supply = Boolean(on);
    return mil.supply;
  }

  // Yıllık yıpranma payı (Ö6 satırı): günde ATTRITION, bir yılda bileşik.
  function yearlyAttrition() {
    return 1 - Math.pow(1 - ATTRITION, 365);
  }

  // ---- Savaş kayıpları (0.84.0, madde 6) --------------------------------
  // Barışta cephedeki kayıplar ordudan düşer. Oyuncu: kol başına.
  function applyPlayerLosses(state, loss) {
    const mil = ensure(state);
    if (!mil || !loss) return null;
    const out = {};
    for (const b of BRANCHES) {
      const n = Math.max(0, Number(loss[b]) || 0);
      const before = Number(mil[b]) || 0;
      mil[b] = Math.max(0, before - n);
      out[b] = r0(before - mil[b]);
    }
    mil.active = totalForces(mil);
    return out;
  }

  // Dünya ordusu: kayıp düşer, kayıp bir yılda (WAR_RECOVERY_DAYS) doğrusal
  // geri gelir (tickWorld). Üst üste savaşta kalan kayıp toplanır.
  function applyWorldLosses(state, iso, loss, day) {
    const w = ensureWorld(state);
    const c = w?.countries?.[iso];
    if (!c || !loss) return null;
    const today = Number.isFinite(day) ? day : (state.day ?? 0);
    const prev =
      c.recover && today < c.recover.until
        ? c.recover
        : { ground: 0, air: 0, navy: 0 };
    const leftDays = prev.until ? Math.max(0, prev.until - today) : 0;
    const out = {};
    const rec = { until: today + WAR_RECOVERY_DAYS };
    for (const b of BRANCHES) {
      const n = Math.max(0, Number(loss[b]) || 0);
      const before = Number(c[b]) || 0;
      c[b] = Math.max(0, before - n);
      out[b] = r0(before - c[b]);
      // Günlük geri dönüş: yeni kayıp + önceki savaştan kalan kayıp.
      const pending = (Number(prev[b]) || 0) * leftDays;
      rec[b] = (out[b] + pending) / WAR_RECOVERY_DAYS;
    }
    c.active = Math.max(0, r0(c.ground + c.air + c.navy));
    c.recover = rec;
    return out;
  }

  // ---- Ordu eğilimi (0.84.0, Ö45) ----------------------------------------
  function trendOf(state, iso) {
    const c = state?.worldMil?.countries?.[iso];
    if (!c || !Number.isFinite(c.trendPrev) || !(c.trendPrev > 0)) return null;
    const now = Number(c.active) || 0;
    const change = (now - c.trendPrev) / c.trendPrev;
    return {
      dir: change > TREND_EPS ? "up" : change < -TREND_EPS ? "down" : "flat",
      change: Math.round(change * 1000) / 10,
    };
  }

  // Tavana kadar alınabilecek asker (eski kayıtta tavanı aşan ordu
  // kesilmez; yalnız yeni alım durur).
  function recruitRoom(state, branch) {
    const mil = ensure(state);
    if (!mil || !BRANCHES.includes(branch)) return 0;
    return Math.max(
      0,
      recruitCap(state, branch) - Math.ceil(Number(mil[branch]) || 0),
    );
  }

  // Ordu sekmesindeki "en çok N asker" satırı: tavan ve hazine birlikte.
  function recruitLimit(state, branch) {
    const room = recruitRoom(state, branch);
    const unit = unitCost(state, branch);
    const money = Number.isFinite(state?.money) ? Math.max(0, state.money) : 0;
    const affordable = unit > 0 ? Math.floor(money / unit) : room;
    return {
      max: Math.max(0, Math.min(room, affordable)),
      room,
      affordable,
      cap: recruitCap(state, branch),
      // 0.0.0-a48 — tavan katsayısı (gerçek ordu ×), Ordu sekmesinde yazılır.
      share: Math.round(capShare(state, branch) * 100) / 100,
      unit,
    };
  }

  function recruit(state, branch, count) {
    const mil = ensure(state);
    if (!mil) return { ok: false, error: "no-state" };
    if (!BRANCHES.includes(branch)) return { ok: false, error: "bad-branch" };
    const n = Math.floor(Number(count));
    if (!Number.isFinite(n) || n < 1 || n > RECRUIT_ORDER_MAX)
      return { ok: false, error: "bad-count" };
    const room = recruitRoom(state, branch);
    if (n > room)
      return { ok: false, error: "cap", room, cap: recruitCap(state, branch) };
    const cost = recruitCost(state, branch, n);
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
    if (!mil || !BRANCHES.includes(branch))
      return { ok: false, error: "bad-branch" };
    const n = Math.floor(Number(count));
    if (!Number.isFinite(n) || n < 1) return { ok: false, error: "bad-count" };
    const current = mil[branch] || 0;
    const remove = Math.min(current, n);
    if (remove <= 0) return { ok: false, error: "nothing" };
    mil[branch] = current - remove;
    mil.active = totalForces(mil);
    mil.morale = clamp(mil.morale - 2, 0, 100);
    // 0.74.0 — iade alım bedeliyle aynı ölçekte (bugünkü bedelin %40'ı).
    return {
      ok: true,
      count: remove,
      refund: Math.ceil(remove * unitCost(state, branch) * 0.4),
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
    // 0.84.0 — ikmal: yıpranmadan önce planlanır (bugünkü bütçeyle).
    const supply = supplyPlan(state);
    if (supply && supply.cost > 0) {
      const pay = Math.min(supply.cost, Math.max(0, state.money));
      const k = supply.cost > 0 ? pay / supply.cost : 0;
      state.money = Math.max(0, state.money - pay);
      for (const b of BRANCHES)
        mil[b] = (mil[b] || 0) + (supply.add[b] || 0) * k;
      supply.paid = Math.round(pay * 100) / 100;
    }
    mil.lastSupply = supply
      ? { status: supply.status, n: r0(supply.n || 0), cost: supply.paid ?? 0 }
      : null;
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
    // Moral: istikrar iyiyken her gün +0,15 artar (en çok 100); istikrar
    // 45'in altındayken 40'a doğru yürür. 0.56.0 — eskiden düşük istikrarda
    // her gün −0,3 düşüyordu; kaybedilen savaştan sonra ordu hiç
    // toparlanmıyor, sonraki her savaş teslimiyetle bitiyordu. Bugün çökmüş
    // bir ordu (moral 12) iyi istikrarla yaklaşık bir yılda 60'ı geçer.
    const noise = (rnd() - 0.5) * 0.4;
    if ((state.stability ?? 60) >= 45) {
      mil.morale = clamp(mil.morale + 0.15 + noise, 10, 100);
    } else {
      const floor = 40;
      const step = mil.morale < floor ? 0.05 : -0.1;
      const next = mil.morale + step + noise;
      mil.morale = clamp(
        step > 0 ? Math.min(next, floor + 0.2) : Math.max(next, floor - 0.2),
        10,
        100,
      );
    }
    // Yedek de yaklaşık bir yılda dolar (seferberlik onu eritiyordu).
    const base = Math.max(
      0,
      Number(playerTemplate(state, shareOf(mil)).reserve) || 0,
    );
    if (Number.isFinite(mil.reserve) && mil.reserve < base)
      mil.reserve = Math.min(base, mil.reserve + base / 365);
    return {
      upkeep,
      supply: mil.lastSupply,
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
      // 0.84.0 — savaştan sonraki yıl: yıpranma ve kaybın 1/365'i geri
      // gelir (kayıp bir yılda döner); yıl dolunca olağan yenilenme.
      const rec = c.recover;
      if (rec && day < rec.until) {
        const back = (b, cap) =>
          Math.min(
            cap * 1.15,
            c[b] + c[b] * (ATTRITION / (1 - ATTRITION)) + (Number(rec[b]) || 0),
          );
        c.ground = back("ground", groundCap);
        c.air = back("air", airCap);
        c.navy = back("navy", navyCap);
      } else {
        if (rec) delete c.recover;
        c.ground = Math.min(groundCap * 1.15, c.ground + groundCap * replenish);
        c.air = Math.min(airCap * 1.15, c.air + airCap * replenish);
        c.navy = Math.min(navyCap * 1.15, c.navy + navyCap * replenish);
      }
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
      // 0.84.0 — ordu eğilimi örneği (Ö45).
      if (!Number.isFinite(c.trendDay) || day - c.trendDay >= TREND_EVERY) {
        c.trendPrev = Number.isFinite(c.trendNow) ? c.trendNow : c.active;
        c.trendNow = c.active;
        c.trendDay = day;
      }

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
    RECRUIT_CAP_SHARE,
    RECRUIT_ORDER_MAX,
    EQUIP_COST,
    UPKEEP_PER_SOLDIER,
    ensure,
    ensureWorld,
    playerUpkeep,
    upkeepScaleFor,
    totalForces,
    recruit,
    recruitCost,
    recruitCap,
    recruitRoom,
    recruitLimit,
    realForces,
    capShare,
    supplyPlan,
    setSupply,
    yearlyAttrition,
    applyPlayerLosses,
    applyWorldLosses,
    trendOf,
    PLAYER_SHARE,
    LEGACY_SHARE,
    SUPPLY_TARGET,
    WAR_RECOVERY_DAYS,
    ATTRITION,
    dismiss,
    tickPlayer,
    tickWorld,
    snapshot,
    powerIndex,
    normalizeState,
    playerTemplate,
  };
})(globalThis);
