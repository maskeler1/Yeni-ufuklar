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

  function successChance(state) {
    return Math.min(
      0.85,
      BASE_SUCCESS + Math.min(0.25, (state.tech ?? 0) * 0.01),
    );
  }

  function catchChance(state) {
    return Math.max(
      MIN_CATCH,
      BASE_CATCH - (state.counterIntel ?? 0) * CATCH_STEP,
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
    return state.money >= SPY_COST;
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
    state.money -= SPY_COST;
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
    if (state.money < COUNTER_COST)
      return { ok: false, error: t("spy.errMoney") };
    state.money -= COUNTER_COST;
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
      const success = rng() < successChance(state);
      const caught = rng() < catchChance(state);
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

  data.espionage = {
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
  };
})(globalThis);
