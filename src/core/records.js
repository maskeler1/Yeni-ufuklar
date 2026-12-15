"use strict";

// FAZ13 — Kalıcı rekorlar: oyunlar arası en iyi değerler tarayıcıda
// saklanır (kayıt slotlarından bağımsız). Profil ekranı ve sonuç
// ekranı bu veriyi okur.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const STORAGE_KEY = "yeni-ufuklar-records";
  const COUNTER_KEYS = ["games", "wins"];
  const BEST_KEYS = [
    "bestScore",
    "bestDay",
    "bestMoney",
    "bestTech",
    "bestAchievements",
  ];

  function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function clampInt(value, min, max) {
    const number = Number(value);
    if (!Number.isFinite(number)) return min;
    return Math.min(max, Math.max(min, Math.round(number)));
  }

  function emptyRecords() {
    const records = { games: 0, wins: 0 };
    for (const key of BEST_KEYS) records[key] = 0;
    return records;
  }

  function sanitize(raw) {
    const parsed =
      typeof raw === "string"
        ? (() => {
            try {
              return JSON.parse(raw);
            } catch {
              return null;
            }
          })()
        : raw;
    const source = isRecord(parsed) ? parsed : {};
    const records = emptyRecords();
    for (const key of COUNTER_KEYS)
      records[key] = clampInt(source[key], 0, 1_000_000);
    for (const key of BEST_KEYS)
      records[key] = clampInt(source[key], 0, 1_000_000_000);
    return records;
  }

  function load() {
    try {
      return sanitize(globalThis.localStorage?.getItem(STORAGE_KEY));
    } catch {
      return emptyRecords();
    }
  }

  function save(records) {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      /* depolama kapalıysa sessizce geç */
    }
  }

  // Bir dönemin sonucunu işler; iyileşen anahtarları döndürür.
  function recordGame(records, summary) {
    const next = sanitize(JSON.stringify(records));
    next.games += 1;
    if (summary && summary.won === true) next.wins += 1;
    const improved = [];
    const consider = (key, value) => {
      if (Number.isFinite(value) && value > next[key]) {
        next[key] = Math.round(value);
        improved.push(key);
      }
    };
    if (isRecord(summary)) {
      consider("bestScore", summary.score);
      consider("bestDay", summary.day);
      consider("bestMoney", summary.money);
      consider("bestTech", summary.tech);
      consider("bestAchievements", summary.achievements);
    }
    return { records: next, improved };
  }

  function submit(summary) {
    const before = load();
    const { records, improved } = recordGame(before, summary);
    save(records);
    return { records, improved };
  }

  data.records = {
    STORAGE_KEY,
    BEST_KEYS,
    emptyRecords,
    sanitize,
    load,
    save,
    recordGame,
    submit,
  };
})(globalThis);
