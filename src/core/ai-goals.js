"use strict";

// FAZ C11 — AI ülkeler: ekonomik/siyasi/diplomatik/savunma/iç/ticaret
// hedefleri ve memnuniyet.
//
// **Oyuncuya ayrıcalık YOK:** bu modül tüm ülkeler için AYNI kuralları
// uygular — `ensure/assignGoals/tickDaily/satisfactionOf` ülke kimliğine
// göre ayrım yapmaz. Oyuncunun ülkesi de aynı kayıtta, aynı formülle
// ölçülür (bkz. fairness testi).
//
// state.aiGoals = {
//   [countryId]: { goals:[{domain,target,current,done,day}], satisfaction, lastDay }
// }
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const SATISFACTION_START = 50;
  const SATISFACTION_MIN = 0;
  const SATISFACTION_MAX = 100;
  const MAX_ACTIVE_GOALS = 2;
  const COMPLETION_BONUS = 8;
  const FAILURE_PENALTY = 3;
  const DRIFT = 0.35;
  const TICK_INTERVAL = 1; // her gün

  // ---------------------------------------------------------------- HEDEFLER
  // Her alan için hedef üretici: ülkeden gerçek bir ölçüyü hedefler.
  // `measure` = ülkenin o anki değeri; `target` = istenen taban.
  const DOMAINS = [
    {
      id: "ekonomik",
      label: { tr: "Ekonomik büyüme", en: "Economic growth" },
      icon: "📈",
      // 0.36.0 — hedef bugünkü değerden türer: eskiden sabit eşikler
      // (2.500 birim, 300 güç) ilk gün tutuluyor, yerine gelen yeni hedef
      // panelde yıllarca "%0" görünüyordu.
      base: (c) => Math.max(2500, Math.round((c.money ?? 0) * 1.5)),
      measure: (c) => c.money ?? 0,
    },
    {
      id: "siyasi",
      label: { tr: "Siyasi istikrar", en: "Political stability" },
      icon: "🏛",
      base: (c) =>
        Math.min(95, Math.max(75, Math.round((c.stability ?? 50) + 8))),
      measure: (c) => c.stability ?? 50,
    },
    {
      id: "diplomatik",
      label: { tr: "Diplomatik nüfuz", en: "Diplomatic influence" },
      icon: "🤝",
      base: (c) =>
        Math.min(90, Math.max(55, Math.round((c.__avgRelation ?? 30) + 10))),
      measure: (c) => c.__avgRelation ?? 30,
    },
    {
      id: "savunma",
      label: { tr: "Savunma gücü", en: "Defence strength" },
      icon: "🛡",
      base: (c) =>
        Math.max(
          300,
          Math.round(
            ((c.power ?? 1) * 40 +
              (c.industry ?? 0) * 25 +
              (c.tech ?? 1) * 30) *
              1.2,
          ),
        ),
      measure: (c) =>
        Math.round(
          (c.power ?? 1) * 40 + (c.industry ?? 0) * 25 + (c.tech ?? 1) * 30,
        ),
    },
    {
      id: "ic",
      label: {
        tr: "İç huzur (memnuniyet)",
        en: "Domestic peace (satisfaction)",
      },
      icon: "☺",
      base: (c) =>
        Math.min(
          95,
          Math.max(
            70,
            Math.round((c.__satisfaction ?? SATISFACTION_START) + 8),
          ),
        ),
      measure: (c) => c.__satisfaction ?? SATISFACTION_START,
    },
    {
      id: "ticaret",
      label: { tr: "Ticaret ağı", en: "Trade network" },
      icon: "📦",
      base: (c) => Math.min(8, Math.max(3, (c.__tradeCount ?? 0) + 1)),
      measure: (c) => c.__tradeCount ?? 0,
    },
  ];

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  // ------------------------------------------------------------------ STATE
  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const src = isRecord(state.aiGoals) ? state.aiGoals : {};
    const next = {};
    for (const [key, value] of Object.entries(src)) {
      if (!isRecord(value)) continue;
      const goals = Array.isArray(value.goals)
        ? value.goals.filter(
            (g) =>
              isRecord(g) &&
              typeof g.domain === "string" &&
              DOMAINS.some((d) => d.id === g.domain) &&
              (key === state.countryId || g.domain !== "ticaret") &&
              Number.isFinite(g.target),
          )
        : [];
      next[key] = {
        goals,
        satisfaction: clamp(
          Number.isFinite(value.satisfaction)
            ? value.satisfaction
            : SATISFACTION_START,
          SATISFACTION_MIN,
          SATISFACTION_MAX,
        ),
        lastDay:
          Number.isInteger(value.lastDay) && value.lastDay >= 0
            ? value.lastDay
            : 0,
      };
    }
    state.aiGoals = next;
    return state;
  }

  function ensure(state, countryId) {
    // YERİNDE mutasyon: normalizeState her çağrıda nesneyi yeniden
    // kuruyordu → dış referanslar bayatlıyordu (tik sonuçları kayboluyordu).
    if (!isRecord(state.aiGoals)) state.aiGoals = {};
    let entry = state.aiGoals[countryId];
    if (!isRecord(entry)) {
      entry = { goals: [], satisfaction: SATISFACTION_START, lastDay: 0 };
      state.aiGoals[countryId] = entry;
      return entry;
    }
    if (!Array.isArray(entry.goals)) entry.goals = [];
    if (!Number.isFinite(entry.satisfaction))
      entry.satisfaction = SATISFACTION_START;
    if (!Number.isInteger(entry.lastDay) || entry.lastDay < 0)
      entry.lastDay = 0;
    return entry;
  }

  // ------------------------------------------------------- ÜLKE ÖLÇÜMLERİ
  // Oyuncu ve rakipler için AYNI ölçüm fonksiyonu kullanılır (ayrıcalık yok).
  function contextOf(state, countryId) {
    if (countryId === state.countryId) {
      // Oyuncu: state alanlarından aynı isimlerle ölçülür.
      const relations = Array.isArray(state.diplomacy)
        ? state.diplomacy.reduce((sum, d) => sum + (d.relation ?? 0), 0) /
          Math.max(1, state.diplomacy.length)
        : 30;
      const tradeCount = Array.isArray(state.diplomacy)
        ? state.diplomacy.filter((d) => d.trade).length
        : 0;
      return {
        money: state.money ?? 0,
        stability: state.stability ?? 50,
        power: state.military?.techLevel ?? state.tech ?? 1,
        industry: state.industry ?? 0,
        tech: state.tech ?? 1,
        __avgRelation: relations,
        __tradeCount: tradeCount,
        __satisfaction:
          state.aiGoals?.[countryId]?.satisfaction ?? SATISFACTION_START,
      };
    }
    const rival = (state.rivals ?? []).find((r) => r.id === countryId);
    if (!rival) return null;
    // 0.28.0: rakibin ölçüsü kendi verisinden. Eskiden her rakip oyuncunun
    // ortalama ilişkisini ve ticaret sayısını görüyordu; altı ülkenin hepsi
    // "Diplomatik nüfuz 29/55" ve "Ticaret 0/3" gösteriyordu.
    const rel = Array.isArray(state.diplomacy)
      ? state.diplomacy.find((d) => d.countryId === countryId)
      : null;
    const relations = Number.isFinite(rel?.relation) ? rel.relation : 30;
    const iso = data.war?.isoFor?.(countryId);
    const partners = iso
      ? (state.worldEcon?.countries?.[iso]?.tradePartners?.length ?? 0)
      : 0;
    const tradeCount = partners + (rel?.trade ? 1 : 0);
    return {
      money: rival.money ?? 0,
      stability: rival.stability ?? 50,
      power: rival.power ?? 1,
      industry: rival.industry ?? 0,
      tech: rival.tech ?? 1,
      __avgRelation: relations,
      __tradeCount: tradeCount,
      __satisfaction:
        state.aiGoals?.[countryId]?.satisfaction ?? SATISFACTION_START,
    };
  }

  // ------------------------------------------------------------- HEDEF ATAMA
  // Kişiliğe ve zayıf alanlara göre1-2 aktif hedef seçer.
  function assignGoals(state, countryId, rng = Math.random) {
    const entry = ensure(state, countryId);
    if (entry.goals.length >= MAX_ACTIVE_GOALS) return entry.goals;
    const ctx = contextOf(state, countryId);
    if (!ctx) return entry.goals;
    const rival = (state.rivals ?? []).find((r) => r.id === countryId);
    const personality = rival?.personality ?? "diplomatic";

    // Kişilik önceliği: saldırgan → savunma, teknoloji → siyasi/bilim, diplomat → diplomasi/ticaret.
    const bias = {
      aggressive: ["savunma", "ekonomik"],
      diplomatic: ["diplomatik", "ticaret"],
      tech: ["siyasi", "ekonomik"],
    }[personality] ?? ["ekonomik"];

    const isPlayer = countryId === state.countryId;
    const candidates = DOMAINS.filter(
      (d) =>
        !entry.goals.some((g) => g.domain === d.id) &&
        // Rakipler arası ticaret oyunda izlenmez; rakibe ticaret hedefi verilmez.
        (isPlayer || d.id !== "ticaret"),
    )
      .map((d) => {
        const target = d.base(ctx);
        const current = d.measure(ctx);
        let priority = 50;
        if (bias.includes(d.id)) priority += 25;
        // Eksik olan alanlar önceliklidir (gerçekçi hedef).
        if (target > 0 && current < target) priority += 30;
        return { domain: d.id, target, current, priority };
      })
      .filter((c) => c.current < c.target);
    if (!candidates.length) return entry.goals;
    candidates.sort((a, b) => b.priority - a.priority);

    while (
      entry.goals.length < MAX_ACTIVE_GOALS &&
      candidates.length &&
      rng() < 0.85
    ) {
      const pick = candidates.shift();
      entry.goals.push({
        domain: pick.domain,
        target: pick.target,
        current: pick.current,
        done: false,
        day: state.day ?? 1,
      });
    }
    // Hiçbirini seçmediyse en yüksek öncelikliyi al.
    if (!entry.goals.length && candidates.length) {
      const pick = candidates[0];
      entry.goals.push({
        domain: pick.domain,
        target: pick.target,
        current: pick.current,
        done: false,
        day: state.day ?? 1,
      });
    }
    return entry.goals;
  }

  // -------------------------------------------------------------- MEMNUNİYET
  // Memnuniyet = hedef ilerlemesi (%60) + istikrar (%20) + rezervler (%20).
  // Oyuncu ve rakip AYNI formülle ölçülür.
  function satisfactionOf(state, countryId) {
    const entry = ensure(state, countryId);
    const ctx = contextOf(state, countryId);
    if (!ctx) return entry.satisfaction;
    const goals = entry.goals;
    let progress = 1;
    if (goals.length) {
      let sum = 0;
      for (const g of goals) {
        sum += clamp(g.target > 0 ? g.current / g.target : 1, 0, 1);
      }
      progress = sum / goals.length;
    }
    const stabilityPart = clamp((ctx.stability ?? 50) / 100, 0, 1);
    const reservePart = clamp(
      ((ctx.money ?? 0) / 3000 + (ctx.__tradeCount ?? 0) / 8) / 2,
      0,
      1,
    );
    return Math.round(
      clamp(
        progress * 60 + stabilityPart * 20 + reservePart * 20,
        SATISFACTION_MIN,
        SATISFACTION_MAX,
      ),
    );
  }

  // ------------------------------------------------------------------ TİK
  function tickDaily(state, countryId, rng = Math.random) {
    if (!isRecord(state) || state.ended) return null;
    // normalizeState ÇAĞRILMAZ: ensure yerinde mutasyon yapar ve bayat
    // referansları korur.
    const entry = ensure(state, countryId);
    const day = Number.isFinite(state.day) ? state.day : 1;
    if (entry.lastDay && day - entry.lastDay < TICK_INTERVAL) return null;
    entry.lastDay = day;
    if (!entry.goals.length) assignGoals(state, countryId, rng);

    const ctx = contextOf(state, countryId);
    if (!ctx) return null;

    const completed = [];
    for (const g of entry.goals) {
      const domain = DOMAINS.find((d) => d.id === g.domain);
      if (!domain) continue;
      const current = domain.measure(ctx);
      g.current = current;
      if (!g.done && current >= g.target) {
        g.done = true;
        completed.push(g.domain);
      }
    }
    // Tamamlanan hedeflerin yerine yenisi atanır.
    entry.goals = entry.goals.filter((g) => !g.done);
    if (completed.length) assignGoals(state, countryId, rng);

    // Memnuniyet hedefe doğru kayar; tamamlama bonusu / boşa çıkarma cezası.
    const target = satisfactionOf(state, countryId);
    let next = entry.satisfaction + (target - entry.satisfaction) * DRIFT;
    if (completed.length) next += COMPLETION_BONUS;
    const stalled = entry.goals.some(
      (g) => !g.done && g.current < g.target * 0.5,
    );
    if (stalled && !completed.length) next -= FAILURE_PENALTY;
    entry.satisfaction = Math.round(
      clamp(next, SATISFACTION_MIN, SATISFACTION_MAX),
    );
    return {
      countryId,
      satisfaction: entry.satisfaction,
      completed,
      goals: entry.goals.map((g) => g.domain),
    };
  }

  // -------------------------------------------------------------- GÖRÜNÜM
  function report(state, countryId) {
    const entry = ensure(state, countryId);
    return {
      countryId,
      satisfaction: entry.satisfaction,
      goals: entry.goals.map((g) => {
        const domain = DOMAINS.find((d) => d.id === g.domain);
        return {
          domain: g.domain,
          label: domain?.label
            ? (data.i18n?.pick?.(domain.label) ?? domain.label.tr)
            : g.domain,
          icon: domain?.icon ?? "•",
          target: g.target,
          current: g.current,
          progress: g.target > 0 ? clamp(g.current / g.target, 0, 1) : 1,
        };
      }),
    };
  }

  data.aiGoals = {
    SATISFACTION_START,
    SATISFACTION_MIN,
    SATISFACTION_MAX,
    MAX_ACTIVE_GOALS,
    COMPLETION_BONUS,
    FAILURE_PENALTY,
    DOMAINS,
    normalizeState,
    ensure,
    contextOf,
    assignGoals,
    satisfactionOf,
    tickDaily,
    report,
  };
})(globalThis);
