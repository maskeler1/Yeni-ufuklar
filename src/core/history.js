"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const HISTORY_LIMIT = 120; // son 120 gün halkası (FAZ 3)
  const HISTORY_RESOURCE_KEYS = [
    "money",
    "energy",
    "food",
    "science",
    "stability",
    "score",
  ];

  function createHistoryEntry(state, score) {
    return {
      day: state.day,
      money: state.money,
      energy: state.energy,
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

  data.history = {
    HISTORY_LIMIT,
    HISTORY_RESOURCE_KEYS,
    createHistoryEntry,
    pushHistory,
    historySeries,
    sparklinePoints,
  };
})(globalThis);
