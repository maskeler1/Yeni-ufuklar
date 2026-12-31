"use strict";

// FAZ3 — Casusluk / istihbarat: casus gönderme (maliyet, süre, başarı,
// yakalanma riski), karşı istihbarat yatırımı ve rakip istihbaratı.
// İşlemler advanceDay'de resolveDue ile sonuçlanır.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const SPY_COST = 150;
  const SPY_DURATION = 5;
  const COUNTER_COST = 200;
  const COUNTER_MAX = 3;
  const BASE_SUCCESS = 0.6;
  const BASE_CATCH = 0.3;
  const CATCH_STEP = 0.1;
  const MIN_CATCH = 0.05;
  const MAX_OPS = 5;
  // FAZ C5 — rapor kalitesi: doğruluk, yanlış bilgi riski, güvenilirlik.
  const ACC_BASE = 0.55;
  const ACC_STEP = 0.015;
  const ACC_MAX = 0.95;
  const ACC_MIN = 0.45;
  const DISINFO_BASE = 0.06;
  const DISINFO_STEP = 0.035;
  const DISINFO_MAX = 0.4;
  const RELATION_PENALTY = 20; // yakalandı → hedefle ilişki kaybı (mevcut)
  const FAIL_RELATION = 5; // kaçtı ama fark edildi → şüphe
  const SCANDAL_RELATION = 3; // yakalandı → diplomatik skandal (diğerleri)

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const t = (key) => (data.i18n ? data.i18n.t(key) : key);
  // 0.35.0 — sabit bedeller ülkenin gelirine göre büyür (bkz. config.price).
  const price = (state, base) =>
    data.config?.price ? data.config.price(state, base) : base;

  function countryName(id) {
    return data.countries?.find((entry) => entry.id === id)?.shortName ?? id;
  }

  // Hedefin ISO3 kodu (C3/C4 askeri kayıtlarına erişim için).
  function isoOf(id) {
    if (!id) return null;
    if (data.war?.isoFor) return data.war.isoFor(id);
    return /^[A-Z]{3}$/.test(id) ? id : null;
  }

  // ---- FAZ C5 — rapor kalitesi ------------------------------------------

  // Doğruluk: oyuncunun teknolojisiyle artar,0.45–0.95 arasında.
  function reportAccuracy(state, targetId) {
    const tech = Number(state?.tech) || 0;
    const acc = ACC_BASE + Math.min(0.35, tech * ACC_STEP);
    // Rakip karşı istihbaratı güçlüyse rapor tam isabetli olamaz.
    const rival = state?.rivals?.find((r) => r.id === targetId);
    const rivalTech = Number(rival?.tech) || 0;
    const gap = Math.max(0, rivalTech - tech) * 0.01;
    return Math.min(ACC_MAX, Math.max(ACC_MIN, acc - gap));
  }

  // Yanlış bilgi ihtimali: rakip teknoloji üstünlüğü ve önceki yakalanmalarla artar.
  function disinfoRisk(state, targetId) {
    const tech = Number(state?.tech) || 0;
    const rival = state?.rivals?.find((r) => r.id === targetId);
    const rivalTech = Number(rival?.tech) || 0;
    const gap = Math.max(0, rivalTech - tech);
    const base = DISINFO_BASE + gap * DISINFO_STEP;
    return Math.min(DISINFO_MAX, Math.max(DISINFO_BASE * 0.5, base));
  }

  // Güvenilirlik0–1: doğruluk yüksek, yanlış bilgi riski düşükse güvenilir.
  function reportReliability(accuracy, disinfo) {
    const value = accuracy * (1 - disinfo);
    return Math.min(1, Math.max(0, Number(value.toFixed(4))));
  }

  function reliabilityLabel(reliability) {
    if (reliability >= 0.7) return "high";
    if (reliability >= 0.5) return "medium";
    return "low";
  }

  // Askerî detay (C3 dünya ordularından) — casus raporunun derinliği.
  function forcesOf(state, targetId) {
    const iso = isoOf(targetId);
    const wm = iso ? state?.worldMil?.countries?.[iso] : null;
    if (wm) {
      return {
        ground: wm.ground,
        air: wm.air,
        navy: wm.navy,
        tanks: wm.tanks,
        aircraft: wm.aircraft,
        ships: wm.ships,
        readiness: Math.round(wm.readiness),
        morale: Math.round(wm.morale),
        defenseBudget: Math.round(wm.defenseBudget),
        techLevel: wm.techLevel,
      };
    }
    // worldMil yoksa (eski kayıt) rakibin eski alanlarından türet.
    const rival = state?.rivals?.find((r) => r.id === targetId);
    if (!rival) return null;
    const active = Math.round(
      (Number(rival.power) || 3) * 25000 + (Number(rival.tech) || 3) * 8000,
    );
    return {
      ground: Math.round(active * 0.62),
      air: Math.round(active * 0.2),
      navy: Math.max(0, active - Math.round(active * 0.82)),
      tanks: Math.round(active * 0.01),
      aircraft: Math.round(active * 0.004),
      ships: Math.max(4, Math.round(active * 0.0008)),
      readiness: 60,
      morale: Math.round(Number(rival.stability) || 60),
      defenseBudget: Math.round(active * 0.9),
      techLevel: Number(rival.tech) || 3,
    };
  }

  // 0.50.0 — ajan ağı (B8): bir ülkeye her başarılı görev ağı bir seviye
  // büyütür (en çok 3). Ağ sonraki görevlerin başarısını artırır, yakalanma
  // ihtimalini azaltır; yakalanan casus ağı dağıtır.
  const NETWORK_MAX = 3;
  const NETWORK_SUCCESS = 0.06;
  const NETWORK_CATCH = 0.05;

  function networkLevel(state, targetId) {
    const level = state?.spyNetwork?.[targetId];
    return Number.isInteger(level)
      ? Math.max(0, Math.min(NETWORK_MAX, level))
      : 0;
  }

  function successChance(state, targetId) {
    return Math.min(
      0.95,
      Math.min(0.85, BASE_SUCCESS + Math.min(0.25, (state.tech ?? 0) * 0.01)) +
        networkLevel(state, targetId) * NETWORK_SUCCESS,
    );
  }

  function catchChance(state, targetId) {
    return Math.max(
      MIN_CATCH,
      BASE_CATCH -
        (state.counterIntel ?? 0) * CATCH_STEP -
        networkLevel(state, targetId) * NETWORK_CATCH,
    );
  }

  function sanitizeOps(list, _day) {
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (op) =>
          isRecord(op) &&
          typeof op.targetId === "string" &&
          Number.isInteger(op.sendDay) &&
          Number.isInteger(op.returnDay) &&
          op.sendDay >= 1 &&
          op.returnDay >= op.sendDay,
      )
      .slice(0, MAX_OPS);
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    state.spyOps = sanitizeOps(state.spyOps, state.day);
    if (!isRecord(state.intel)) state.intel = {};
    const level = state.counterIntel;
    state.counterIntel =
      Number.isInteger(level) && level >= 0 && level <= COUNTER_MAX ? level : 0;
    normalizeSabotage(state);
    const net = isRecord(state.spyNetwork) ? state.spyNetwork : {};
    state.spyNetwork = {};
    for (const [id, level] of Object.entries(net))
      if (Number.isInteger(level) && level > 0)
        state.spyNetwork[id] = Math.min(NETWORK_MAX, level);
    return state;
  }

  function hasPending(state, targetId) {
    return (
      Array.isArray(state?.spyOps) &&
      state.spyOps.some((op) => op.targetId === targetId)
    );
  }

  function canSend(state, targetId) {
    if (!state || state.ended) return false;
    if (!Array.isArray(state.rivals)) return false;
    if (!state.rivals.some((rival) => rival.id === targetId)) return false;
    if (hasPending(state, targetId)) return false;
    if ((state.spyOps?.length ?? 0) >= MAX_OPS) return false;
    return state.money >= price(state, SPY_COST);
  }

  function send(state, targetId) {
    if (!state || state.ended) return { ok: false, error: t("spy.errEnded") };
    if (!canSend(state, targetId)) {
      if (
        !Array.isArray(state.rivals) ||
        !state.rivals.some((rival) => rival.id === targetId)
      )
        return { ok: false, error: t("spy.errTarget") };
      if (hasPending(state, targetId))
        return { ok: false, error: t("spy.errPending") };
      return { ok: false, error: t("spy.errMoney") };
    }
    const spyCost = price(state, SPY_COST);
    state.money -= spyCost;
    // 0.82.0 — madde 89: casusluk giderleri defterde kendi satırında.
    data.centralBank?.record?.(state, "casusluk", -spyCost);
    const op = {
      targetId,
      sendDay: state.day,
      returnDay: state.day + SPY_DURATION,
    };
    if (!Array.isArray(state.spyOps)) state.spyOps = [];
    state.spyOps.push(op);
    return {
      ok: true,
      op,
      toast: t("spy.sent")
        .replace("{n}", countryName(targetId))
        .replace("{d}", String(op.returnDay)),
    };
  }

  function buyCounter(state) {
    if (!state || state.ended) return { ok: false, error: t("spy.errEnded") };
    if ((state.counterIntel ?? 0) >= COUNTER_MAX)
      return { ok: false, error: t("spy.errCounterMax") };
    if (state.money < price(state, COUNTER_COST))
      return { ok: false, error: t("spy.errMoney") };
    const counterCost = price(state, COUNTER_COST);
    state.money -= counterCost;
    data.centralBank?.record?.(state, "casusluk", -counterCost);
    state.counterIntel = (state.counterIntel ?? 0) + 1;
    return {
      ok: true,
      level: state.counterIntel,
      toast: t("spy.counterBought").replace("{n}", String(state.counterIntel)),
    };
  }

  // Casus raporu: mevcut çekirdek alanlar (money/industry/power/labs/tech/
  // science) DEĞİŞTİRİLMEZ — birim testleri birebir doğrular. Yeni alanlar
  // FAZ C5 ile eklenir: doğruluk, yanlış bilgi riski, güvenilirlik, tarih,
  // askerî derinlik (C3).
  function snapshot(state, targetId) {
    const rival = state.rivals?.find((entry) => entry.id === targetId);
    if (!rival) return null;
    const accuracy = reportAccuracy(state, targetId);
    const disinfo = disinfoRisk(state, targetId);
    return {
      day: state.day,
      money: rival.money,
      industry: rival.industry,
      power: rival.power,
      labs: rival.labs,
      tech: rival.tech,
      science: rival.science,
      // --- FAZ C5 ---
      accuracy,
      disinfo,
      reliability: reportReliability(accuracy, disinfo),
      reliabilityLabel: reliabilityLabel(reportReliability(accuracy, disinfo)),
      forces: forcesOf(state, targetId),
      source: "spy",
      accurate: true,
    };
  }

  function resolveDue(state, rng = Math.random) {
    if (!state || !Array.isArray(state.spyOps)) return [];
    const due = state.spyOps.filter((op) => op.returnDay <= state.day);
    if (!due.length) return [];
    state.spyOps = state.spyOps.filter((op) => op.returnDay > state.day);
    const outcomes = [];
    for (const op of due) {
      const success = rng() < successChance(state, op.targetId);
      const caught = rng() < catchChance(state, op.targetId);
      if (!isRecord(state.spyNetwork)) state.spyNetwork = {};
      if (caught) delete state.spyNetwork[op.targetId];
      else if (success)
        state.spyNetwork[op.targetId] = Math.min(
          NETWORK_MAX,
          networkLevel(state, op.targetId) + 1,
        );
      const name = countryName(op.targetId);
      let intel = null;
      if (success) {
        intel = snapshot(state, op.targetId);
        if (intel) {
          if (!isRecord(state.intel)) state.intel = {};
          state.intel[op.targetId] = intel;
        }
      }
      // FAZ C5 — başarısızlığın diplomatik sonucu:
      //  yakalanma → hedefle ilişki −20 (mevcut) + dünyaya skandal (−3)
      //  kaçış   → hedefte şüphe (−5), ispatlanmadı
      let relationPenalty = 0;
      let globalPenalty = 0;
      if (caught) {
        relationPenalty = RELATION_PENALTY;
        globalPenalty = SCANDAL_RELATION;
      } else if (!success) {
        relationPenalty = FAIL_RELATION;
      }
      let title;
      let detail;
      let toast;
      if (caught) {
        title = t("spy.caughtTitle");
        detail =
          t("spy.caughtDetail").replace("{n}", name) +
          " " +
          t("spy.scandalDetail")
            .replace("{n}", name)
            .replace("{d}", String(SCANDAL_RELATION));
        toast = t("spy.caughtToast");
      } else if (success) {
        title = t("spy.successTitle");
        detail = t("spy.successDetail").replace("{n}", name);
        toast = t("spy.successToast");
      } else {
        title = t("spy.failTitle");
        detail =
          t("spy.failDetail").replace("{n}", name) +
          " " +
          t("spy.suspectDetail")
            .replace("{n}", name)
            .replace("{d}", String(FAIL_RELATION));
        toast = t("spy.failToast");
      }
      outcomes.push({
        ...op,
        success,
        caught,
        intel,
        title,
        detail,
        toast,
        relationPenalty,
        globalPenalty,
      });
    }
    return outcomes;
  }

  // ---- Oyuncunun sabotajı ------------------------------------------------
  // Rakip ülkeye ajan gönderip altyapısına zarar verme: hazinesinden para,
  // açık bir madeni, fabrikasını ya da savunma sanayisini hedef alır.
  // Hazırlık birkaç gün sürer; yakalanan operasyon diplomatik skandaldır.
  // 0.0.0-a18 — bedel de hasar da hedefin günlük gelirine oranlı (V16):
  // eskiden bedel oyuncunun geliriyle (price(250)) büyüyor, hasar en çok 400
  // birimde kalıyordu; 365. günde 56.000'lik operasyon 400 götürüyordu.
  // Hasar hedefin 2–5 günlük geliri (en çok hazinesinin %12'si), bedel 3
  // günlük geliri: başarı şansıyla beklenen hasar bedelin %50–100'ü.
  const SAB_COST = 250; // eski sabit taban (yalnız gelir bilinmezse)
  const SAB_COST_DAYS = 3;
  const SAB_COST_MIN = 60;
  const SAB_DAMAGE_MIN_DAYS = 2;
  const SAB_DAMAGE_MAX_DAYS = 5;
  const SAB_TREASURY_SHARE = 0.12;
  const SAB_DURATION = 4;
  const SAB_COOLDOWN = 30; // aynı ülkeye iki operasyon arası (gönderim günü)
  const SAB_MAX_OPS = 2;
  const SAB_BASE_SUCCESS = 0.5;
  const SAB_BASE_CATCH = 0.35;
  const SAB_INTEL_DAYS = 30; // taze casus raporu operasyonu kolaylaştırır
  const SAB_CAUGHT_RELATION = 25;
  const SAB_SCANDAL = 4;
  const SAB_STABILITY = 2;
  const SAB_SUSPECT = 3; // başarılı ama iz bıraktı
  const SAB_FAIL_RELATION = 5;
  const SAB_MINE_DAYS = 10;

  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const r2 = (v) => Math.round(v * 100) / 100;

  function sabState(state) {
    if (!isRecord(state.sabotage)) state.sabotage = {};
    const s = state.sabotage;
    if (!Array.isArray(s.ops)) s.ops = [];
    s.ops = s.ops
      .filter(
        (op) =>
          isRecord(op) &&
          typeof op.targetId === "string" &&
          Number.isInteger(op.sendDay) &&
          Number.isInteger(op.dueDay) &&
          op.dueDay >= op.sendDay,
      )
      .slice(0, SAB_MAX_OPS);
    if (!isRecord(s.last)) s.last = {};
    if (!isRecord(s.stats)) s.stats = {};
    for (const k of ["sent", "success", "caught", "damage"])
      s.stats[k] = num(s.stats[k]);
    return s;
  }

  function rivalOf(state, id) {
    return state?.rivals?.find((r) => r.id === id) ?? null;
  }

  function freshIntel(state, targetId) {
    const intel = state?.intel?.[targetId];
    return Boolean(
      intel && num(state.day, 1) - num(intel.day, -999) <= SAB_INTEL_DAYS,
    );
  }

  // Hedefin bir günlük geliri (rakip ekonomisinin kendi formülü).
  function rivalIncome(state, rival) {
    if (!rival) return 0;
    if (data.config?.rivalDailyIncome)
      return num(data.config.rivalDailyIncome(state, rival));
    const growth = Number.isFinite(rival.growth) ? rival.growth : 1;
    return Math.max(0, Math.floor((20 + num(rival.industry) * 13) * growth));
  }

  // Başarılı operasyonun para hasarı aralığı (en az / en çok).
  function sabotageDamageRange(state, targetId) {
    const rival = rivalOf(state, targetId);
    if (!rival) return { min: 0, max: 0 };
    const income = rivalIncome(state, rival);
    const cap = Math.max(0, num(rival.money)) * SAB_TREASURY_SHARE;
    return {
      min: r2(Math.min(cap, income * SAB_DAMAGE_MIN_DAYS)),
      max: r2(Math.min(cap, income * SAB_DAMAGE_MAX_DAYS)),
    };
  }

  // Operasyonun bedeli: hedefin SAB_COST_DAYS günlük geliri; hazine tavanı
  // hasarı kısıyorsa bedel de aynı oranda düşer (ortalama hasarın 3/3,5'i).
  function sabotageCost(state, targetId) {
    const rival = rivalOf(state, targetId);
    if (!rival) return price(state, SAB_COST);
    const range = sabotageDamageRange(state, targetId);
    const mean = (range.min + range.max) / 2;
    const days = (SAB_DAMAGE_MIN_DAYS + SAB_DAMAGE_MAX_DAYS) / 2;
    return Math.max(SAB_COST_MIN, Math.round((SAB_COST_DAYS * mean) / days));
  }

  function atWarWith(state, targetId) {
    if (data.war?.warWith) return Boolean(data.war.warWith(state, targetId));
    return false;
  }

  function sabotageChances(state, targetId) {
    const tech = num(state?.tech);
    const rival = rivalOf(state, targetId);
    const gap = Math.max(0, num(rival?.tech) - tech);
    const intel = freshIntel(state, targetId);
    const war = atWarWith(state, targetId);
    let success =
      SAB_BASE_SUCCESS +
      Math.min(0.2, tech * 0.01) -
      gap * 0.02 +
      (intel ? 0.1 : 0) +
      (war ? 0.1 : 0);
    let caught =
      SAB_BASE_CATCH -
      Math.min(0.15, tech * 0.01) +
      gap * 0.02 -
      (intel ? 0.05 : 0) +
      (rival?.personality === "aggressive" ? 0.05 : 0);
    success = Math.min(0.85, Math.max(0.25, success));
    caught = Math.min(0.6, Math.max(0.1, caught));
    return {
      success: Math.round(success * 100) / 100,
      caught: Math.round(caught * 100) / 100,
      intel,
      war,
    };
  }

  function sabotageCooldown(state, targetId) {
    const s = isRecord(state?.sabotage) ? state.sabotage : null;
    const last = num(s?.last?.[targetId], -1e9);
    return Math.max(0, last + SAB_COOLDOWN - num(state?.day, 1));
  }

  function sabotagePending(state, targetId) {
    const ops = isRecord(state?.sabotage) ? state.sabotage.ops : null;
    return Array.isArray(ops) && ops.some((op) => op.targetId === targetId);
  }

  function sabotageBlock(state, targetId) {
    if (!state || state.ended) return "spy.errEnded";
    if (!rivalOf(state, targetId) || targetId === state.countryId)
      return "sab.errTarget";
    if (sabotagePending(state, targetId)) return "sab.errPending";
    const ops = isRecord(state.sabotage) ? state.sabotage.ops : null;
    if (Array.isArray(ops) && ops.length >= SAB_MAX_OPS) return "sab.errMax";
    if (sabotageCooldown(state, targetId) > 0) return "sab.errCooldown";
    if (num(state.money) < sabotageCost(state, targetId)) return "sab.errMoney";
    return null;
  }

  function canSabotage(state, targetId) {
    return sabotageBlock(state, targetId) === null;
  }

  function startSabotage(state, targetId) {
    const block = sabotageBlock(state, targetId);
    if (block) {
      const text = t(block)
        .replace("{d}", String(sabotageCooldown(state, targetId)))
        .replace("{c}", moneyText(sabotageCost(state, targetId)));
      return { ok: false, error: text };
    }
    const s = sabState(state);
    const sabCost = sabotageCost(state, targetId);
    state.money = r2(num(state.money) - sabCost);
    data.centralBank?.record?.(state, "casusluk", -sabCost);
    const op = {
      targetId,
      sendDay: num(state.day, 1),
      dueDay: num(state.day, 1) + SAB_DURATION,
    };
    s.ops.push(op);
    s.last[targetId] = op.sendDay;
    s.stats.sent += 1;
    return {
      ok: true,
      op,
      toast: t("sab.sent")
        .replace("{n}", countryName(targetId))
        .replace("{d}", String(op.dueDay)),
    };
  }

  // Başarılı operasyonun hasarı: para her zaman; ayrıca açık bir maden
  // varsa durur, yoksa bir fabrika, o da yoksa savunma sanayisi zarar görür.
  function applyDamage(state, targetId, rng) {
    const rival = rivalOf(state, targetId);
    if (!rival) return null;
    const range = sabotageDamageRange(state, targetId);
    const loss = r2(
      Math.min(
        Math.max(0, num(rival.money)),
        range.min + (range.max - range.min) * rng(),
      ),
    );
    rival.money = r2(num(rival.money) - loss);
    const rm = state.mines?.rivals?.[targetId];
    const open = rm?.sites
      ? Object.entries(rm.sites).filter(
          ([, x]) => x?.status === "open" && !(num(x.stopped) > 0),
        )
      : [];
    let hit = "money";
    let place = null;
    if (open.length) {
      const [siteId, x] = open[Math.floor(rng() * open.length)];
      x.stopped = SAB_MINE_DAYS;
      hit = "mine";
      const site = data.mines?.siteById?.(targetId, siteId);
      place = site?.place ?? siteId;
    } else if (num(rival.industry) >= 2) {
      rival.industry = num(rival.industry) - 1;
      hit = "industry";
    } else if (num(rival.power) >= 1) {
      rival.power = num(rival.power) - 1;
      hit = "power";
    }
    return { loss, hit, place, days: hit === "mine" ? SAB_MINE_DAYS : 0 };
  }

  // 0.0.0-a18 — tutar oyun içi değerdir: formatMoney ile bir kez yazılır
  // (eskiden localizeMoney onu fiyat ölçeğiyle bir kez daha çarpıyordu).
  function moneyText(value) {
    return data.i18n?.formatMoney
      ? data.i18n.formatMoney(value)
      : String(Math.round(num(value)));
  }

  function damageText(damage) {
    // 0.33.0 — kayıp ülke parasıyla yazılır ("¤5000" yerine).
    const base = t("sab.dmgMoney").replace("{m}", moneyText(damage.loss));
    if (damage.hit === "mine")
      return `${base} ${t("sab.dmgMine")
        .replace("{p}", String(damage.place))
        .replace("{d}", String(damage.days))}`;
    if (damage.hit === "industry") return `${base} ${t("sab.dmgIndustry")}`;
    if (damage.hit === "power") return `${base} ${t("sab.dmgPower")}`;
    return base;
  }

  // Günü gelen operasyonları sonuçlandırır. İlişki ve istikrar cezaları
  // burada uygulanır; sonuçlar haber ve bildirim için döner.
  function resolveSabotage(state, rng = Math.random) {
    if (!state || !isRecord(state.sabotage)) return [];
    const s = sabState(state);
    const day = num(state.day, 1);
    const due = s.ops.filter((op) => op.dueDay <= day);
    if (!due.length) return [];
    s.ops = s.ops.filter((op) => op.dueDay > day);
    const outcomes = [];
    for (const op of due) {
      const chances = sabotageChances(state, op.targetId);
      const success = rng() < chances.success;
      const caught = rng() < chances.caught;
      const name = countryName(op.targetId);
      const damage = success ? applyDamage(state, op.targetId, rng) : null;
      const relation = state.diplomacy?.find(
        (d) => d.countryId === op.targetId,
      );
      const relationPenalty = caught
        ? SAB_CAUGHT_RELATION
        : success
          ? SAB_SUSPECT
          : SAB_FAIL_RELATION;
      const globalPenalty = caught ? SAB_SCANDAL : 0;
      const stabilityPenalty = caught ? SAB_STABILITY : 0;
      if (relation)
        relation.relation = Math.max(
          0,
          num(relation.relation) - relationPenalty,
        );
      if (globalPenalty && Array.isArray(state.diplomacy)) {
        for (const other of state.diplomacy) {
          if (other.countryId === op.targetId) continue;
          other.relation = Math.max(0, num(other.relation) - globalPenalty);
        }
      }
      if (stabilityPenalty)
        state.stability = Math.max(
          0,
          num(state.stability, 50) - stabilityPenalty,
        );
      if (success) s.stats.success += 1;
      if (caught) s.stats.caught += 1;
      if (damage) s.stats.damage = r2(s.stats.damage + damage.loss);
      const parts = [];
      if (success) {
        parts.push(t("sab.successDetail").replace("{n}", name));
        parts.push(damageText(damage));
      } else {
        parts.push(t("sab.failDetail").replace("{n}", name));
      }
      if (caught)
        parts.push(
          t("sab.caughtDetail")
            .replace("{n}", name)
            .replace("{r}", String(SAB_CAUGHT_RELATION))
            .replace("{g}", String(SAB_SCANDAL))
            .replace("{s}", String(SAB_STABILITY)),
        );
      else
        parts.push(
          t("sab.suspectDetail")
            .replace("{n}", name)
            .replace("{r}", String(relationPenalty)),
        );
      outcomes.push({
        ...op,
        success,
        caught,
        damage,
        relationPenalty,
        globalPenalty,
        stabilityPenalty,
        title: caught
          ? t("sab.caughtTitle")
          : success
            ? t("sab.successTitle")
            : t("sab.failTitle"),
        detail: parts.join(" "),
        toast: caught
          ? t("sab.caughtToast")
          : success
            ? t("sab.successToast")
            : t("sab.failToast"),
      });
    }
    return outcomes;
  }

  function normalizeSabotage(state) {
    if (isRecord(state) && state.sabotage !== undefined) sabState(state);
    return state;
  }

  data.espionage = {
    NETWORK_MAX,
    NETWORK_SUCCESS,
    NETWORK_CATCH,
    networkLevel,
    SPY_COST,
    SPY_DURATION,
    COUNTER_COST,
    COUNTER_MAX,
    RELATION_PENALTY,
    FAIL_RELATION,
    SCANDAL_RELATION,
    MAX_OPS,
    successChance,
    catchChance,
    sanitizeOps,
    normalizeState,
    canSend,
    send,
    buyCounter,
    resolveDue,
    // FAZ C5
    reportAccuracy,
    disinfoRisk,
    reportReliability,
    reliabilityLabel,
    forcesOf,
    isoOf,
    // Oyuncunun sabotajı
    SAB_COST,
    SAB_COST_DAYS,
    SAB_DAMAGE_MIN_DAYS,
    SAB_DAMAGE_MAX_DAYS,
    SAB_TREASURY_SHARE,
    sabotageCost,
    sabotageDamageRange,
    SAB_DURATION,
    SAB_COOLDOWN,
    SAB_MAX_OPS,
    SAB_CAUGHT_RELATION,
    SAB_SCANDAL,
    SAB_MINE_DAYS,
    sabotageChances,
    sabotageCooldown,
    sabotagePending,
    canSabotage,
    startSabotage,
    resolveSabotage,
    normalizeSabotage,
  };
})(globalThis);
