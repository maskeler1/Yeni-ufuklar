"use strict";

// FAZ4 — İç siyaset / hizipler: dört hizip memnuniyeti, yatırım etkileri,
// grev/ayaklanma/darbe riski ve memnuniyet bonusları (gelir/bilim/gıda +
// savunma indirimi). Tek bakan sistemi vardır: kabinede (ministers.js) bir
// bakanlığa atama yapılınca o bakanlığın bağlı olduğu hizip memnun olur.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const FACTIONS = [
    { id: "sanayiciler", icon: "🏭" },
    { id: "ciftciler", icon: "🌾" },
    { id: "ordu", icon: "🎖" },
    { id: "aydinlar", icon: "🎓" },
  ];
  const DEFAULT = 50;
  const MIN = 0;
  const MAX = 100;
  const BONUS_THRESHOLD = 70;
  const STRIKE_THRESHOLD = 30;
  const CRISIS_THRESHOLD = 10;
  // Bakanlık → hizip bağı (kabine ataması memnuniyeti böyle etkiler).
  const MINISTRY_FACTION = {
    sanayi: "sanayiciler",
    enerji: "sanayiciler",
    hazine: "sanayiciler",
    calisma: "sanayiciler",
    ulasim: "sanayiciler",
    tarim: "ciftciler",
    savunma: "ordu",
    icisleri: "ordu",
    egitim: "aydinlar",
    saglik: "aydinlar",
    adalet: "aydinlar",
    disisleri: "aydinlar",
  };
  const APPOINT_GAIN = 6;
  const APPOINT_LOSS = 1;

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const clamp = (value) => Math.max(MIN, Math.min(MAX, value));
  const t = (key) => (data.i18n ? data.i18n.t(key) : key);

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const source = isRecord(state.factions) ? state.factions : {};
    const next = {};
    for (const { id } of FACTIONS) {
      const value = source[id];
      next[id] = Number.isFinite(value) ? clamp(value) : DEFAULT;
    }
    state.factions = next;
    // Eski ayrı "hizibe bakan atama" sistemi kaldırıldı.
    delete state.ministerDay;
    return state;
  }

  const INVESTMENT_EFFECTS = {
    industry: { sanayiciler: 6, ordu: 2, ciftciler: -2, aydinlar: -1 },
    power: { sanayiciler: 4, ciftciler: 1, ordu: 1, aydinlar: -1 },
    farm: { ciftciler: 8, sanayiciler: -1 },
    lab: { aydinlar: 7, ordu: 2, sanayiciler: -1, ciftciler: -1 },
  };
  const RESEARCH_EFFECT = {
    aydinlar: 5,
    ordu: 1,
    sanayiciler: -1,
    ciftciler: -1,
  };

  function applyEffect(state, effect) {
    if (!isRecord(state)) return;
    normalizeState(state);
    for (const [id, delta] of Object.entries(effect)) {
      if (id in state.factions)
        state.factions[id] = clamp(state.factions[id] + delta);
    }
  }

  function applyInvestment(state, projectId) {
    const effect = INVESTMENT_EFFECTS[projectId];
    if (!effect) return false;
    applyEffect(state, effect);
    return true;
  }

  function applyResearch(state) {
    applyEffect(state, RESEARCH_EFFECT);
    return true;
  }

  function incomeBonus(state) {
    const factions = isRecord(state?.factions) ? state.factions : null;
    return {
      money: factions && factions.sanayiciler >= BONUS_THRESHOLD ? 1.1 : 1,
      food: factions && factions.ciftciler >= BONUS_THRESHOLD ? 1.15 : 1,
      science: factions && factions.aydinlar >= BONUS_THRESHOLD ? 1.15 : 1,
    };
  }

  function costFactor(state) {
    const factions = isRecord(state?.factions) ? state.factions : null;
    return factions && factions.sanayiciler >= BONUS_THRESHOLD ? 0.9 : 1;
  }

  function defenseFactor(state) {
    const factions = isRecord(state?.factions) ? state.factions : null;
    return factions && factions.ordu >= BONUS_THRESHOLD ? 0.8 : 1;
  }

  const CRISIS_EFFECTS = {
    grev: { stability: -6, money: -80 },
    ayaklanma: { stability: -12, money: -150 },
    darbe: { stability: -18, money: -250 },
  };

  function advance(state, rng = Math.random) {
    if (!isRecord(state)) return [];
    normalizeState(state);
    // Risk, gün başı değerlerine göre hesaplanır (bonuslar aynı gün korunur).
    let lowestId = FACTIONS[0].id;
    for (const { id } of FACTIONS)
      if (state.factions[id] < state.factions[lowestId]) lowestId = id;
    const lowest = state.factions[lowestId];
    let kind = null;
    if (lowest <= CRISIS_THRESHOLD) {
      const roll = rng();
      if (roll < 0.15) kind = "darbe";
      else if (roll < 0.3) kind = "ayaklanma";
    } else if (lowest <= STRIKE_THRESHOLD && rng() < 0.12) {
      kind = "grev";
    }
    let outcomes = [];
    if (kind) {
      const factor = defenseFactor(state);
      const effect = CRISIS_EFFECTS[kind];
      const name = t(`fac.${lowestId}`);
      outcomes = [
        {
          kind,
          faction: lowestId,
          title: t(`fac.crisis.${kind}.title`),
          detail: t(`fac.crisis.${kind}.detail`).replace("{n}", name),
          toast: t(`fac.crisis.${kind}.toast`),
          stabilityDelta: Math.round(effect.stability * factor),
          moneyDelta: Math.round(effect.money * factor),
        },
      ];
    }
    // Memnuniyet yavaşça50'ye kayar (kalıcı kilitlenmeyi önler).
    for (const { id } of FACTIONS) {
      const value = state.factions[id];
      if (value < DEFAULT) state.factions[id] = clamp(value + 0.5);
      else if (value > DEFAULT) state.factions[id] = clamp(value - 0.5);
    }
    return outcomes;
  }

  // Kabineye bakan atandığında çağrılır: bağlı hizip +6, diğerleri −1.
  function applyAppointment(state, ministryId) {
    const factionId = MINISTRY_FACTION[ministryId];
    if (!isRecord(state) || !factionId) return null;
    normalizeState(state);
    state.factions[factionId] = clamp(state.factions[factionId] + APPOINT_GAIN);
    for (const { id } of FACTIONS) {
      if (id !== factionId)
        state.factions[id] = clamp(state.factions[id] - APPOINT_LOSS);
    }
    return factionId;
  }

  data.factions = {
    FACTIONS,
    DEFAULT,
    BONUS_THRESHOLD,
    STRIKE_THRESHOLD,
    CRISIS_THRESHOLD,
    MINISTRY_FACTION,
    INVESTMENT_EFFECTS,
    APPOINT_GAIN,
    APPOINT_LOSS,
    normalizeState,
    applyInvestment,
    applyResearch,
    incomeBonus,
    costFactor,
    defenseFactor,
    advance,
    applyAppointment,
  };
})(globalThis);
