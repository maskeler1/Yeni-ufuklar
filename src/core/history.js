"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const HISTORY_LIMIT = 120; // son 120 gün halkası (FAZ 3)
  const HISTORY_RESOURCE_KEYS = [
    "money",
    "food",
    "science",
    "stability",
    "score",
  ];

  function createHistoryEntry(state, score) {
    return {
      day: state.day,
      money: state.money,
      food: state.food,
      science: state.science,
      stability: state.stability,
      score: score,
    };
  }

  function pushHistory(history, entry) {
    const list = Array.isArray(history) ? history : [];
    list.push(entry);
    while (list.length > HISTORY_LIMIT) list.shift();
    return list;
  }

  function historySeries(history, key) {
    if (!Array.isArray(history) || !HISTORY_RESOURCE_KEYS.includes(key))
      return [];
    return history
      .filter(
        (entry) =>
          entry && typeof entry === "object" && Number.isFinite(entry[key]),
      )
      .map((entry) => entry[key]);
  }

  function sparklinePoints(series, width, height) {
    if (
      !Array.isArray(series) ||
      series.length === 0 ||
      !Number.isFinite(width) ||
      !Number.isFinite(height)
    )
      return "";
    const padding = 3;
    if (series.length === 1)
      return `0,${(height / 2).toFixed(1)} ${width},${(height / 2).toFixed(1)}`;
    const min = Math.min(...series);
    const max = Math.max(...series);
    const span = max - min;
    if (span === 0) {
      const mid = (height / 2).toFixed(1);
      return series
        .map(
          (value, index) =>
            `${((index / (series.length - 1)) * width).toFixed(1)},${mid}`,
        )
        .join(" ");
    }
    return series
      .map((value, index) => {
        const x = (index / (series.length - 1)) * width;
        const y =
          height - padding - ((value - min) / span) * (height - padding * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }

  // 0.51.0 — uzun dönem (B12): 30 günde bir hazine, istikrar, hizip ve
  // ilişki ortalaması kaydedilir; 240 kayıt = 20 yıl.
  const LONG_STEP = 30;
  const LONG_LIMIT = 240;
  // 0.69.0 — B19: ordu morali ve yedek de kaydedilir. Eski kayıtlarda bu
  // iki çizgi yüklemeden sonraki ilk kayıtla başlar.
  const LONG_KEYS = [
    "money",
    "stability",
    "factions",
    "relations",
    "morale",
    "reserve",
    // 0.0.0-a11 — Ö25: günlük gelir ve yıllık enflasyon. Eski kayıtlarda bu
    // iki çizgi de yüklemeden sonraki ilk kayıtla başlar.
    "income",
    "inflation",
  ];
  const avg = (list) =>
    list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;

  // Günlük gelir: oyunun gelir hesabı (yüklüyse), yoksa fiyat ölçeğinin son
  // brüt gelir örneği.
  function dailyIncome(state) {
    if (typeof global.ratesFor === "function") {
      try {
        const v = Number(global.ratesFor(state)?.money);
        if (Number.isFinite(v)) return v;
      } catch {
        // gelir hesabı kurulmamışsa örneğe düşülür
      }
    }
    const samples = Array.isArray(state.incomeSamples)
      ? state.incomeSamples
      : [];
    const last = samples[samples.length - 1];
    return Array.isArray(last) && Number.isFinite(last[1]) ? last[1] : null;
  }

  function economyFields(state) {
    const out = {};
    const income = dailyIncome(state);
    if (Number.isFinite(income)) out.income = Math.round(income);
    const inflation = Number(data.currency?.inflationOf?.(state));
    if (Number.isFinite(inflation))
      out.inflation = Math.round(inflation * 10) / 10;
    return out;
  }

  function longEntry(state) {
    const factions =
      state.factions && typeof state.factions === "object"
        ? Object.values(state.factions).filter(Number.isFinite)
        : [];
    const relations = Array.isArray(state.diplomacy)
      ? state.diplomacy.map((d) => Number(d?.relation)).filter(Number.isFinite)
      : [];
    return {
      day: state.day,
      money: Math.round(Number(state.money) || 0),
      stability: Math.round(Number(state.stability) || 0),
      factions: Math.round(avg(factions)),
      relations: Math.round(avg(relations)),
      ...economyFields(state),
      ...(state.military && typeof state.military === "object"
        ? {
            morale: Math.round(Number(state.military.morale) || 0),
            reserve: Math.round(Number(state.military.reserve) || 0),
          }
        : {}),
    };
  }

  function pushLong(state) {
    if (!state || typeof state !== "object") return [];
    const list = Array.isArray(state.longHistory)
      ? state.longHistory.filter(
          (e) => e && typeof e === "object" && Number.isFinite(e.day),
        )
      : [];
    const last = list[list.length - 1];
    if (!last || state.day - last.day >= LONG_STEP) list.push(longEntry(state));
    while (list.length > LONG_LIMIT) list.shift();
    state.longHistory = list;
    return list;
  }

  function longSeries(state, key) {
    if (!LONG_KEYS.includes(key) || !Array.isArray(state?.longHistory))
      return [];
    return state.longHistory
      .map((e) => Number(e?.[key]))
      .filter(Number.isFinite);
  }

  data.history = {
    LONG_STEP,
    LONG_LIMIT,
    LONG_KEYS,
    longEntry,
    pushLong,
    longSeries,
    HISTORY_LIMIT,
    HISTORY_RESOURCE_KEYS,
    createHistoryEntry,
    pushHistory,
    historySeries,
    sparklinePoints,
  };
})(globalThis);
