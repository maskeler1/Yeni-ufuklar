"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const DAY_LIMIT = 60; // challenge modu gün sınırı (eski 60 günlük dönem)
  const WINNING_SCORE = 220; // challenge modu zafer puanı
  const ENDLESS_DAY_CAP = 100_000; // sonsuz/sandbox için üst gün bandı (sanitize/validate)
  const TICK_DURATION = 60_000;
  const SAVE_KEY = "yeni-ufuklar-save-v1";

  // Mod tanımları:
  //   endless   — varsayılan: gün sonsuza akar, zafer puanı yok, yenilgi var (FAZ 2)
  //   challenge — eski davranış: 60 gün / 220 puan ile biter, yenilgi yok
  //   sandbox   — sonsuz akış, yenilgi yok (serbest oyun)
  const MODES = {
    endless: { endsByScore: false, endsByDay: false, allowsDefeat: true },
    challenge: { endsByScore: true, endsByDay: true, allowsDefeat: false },
    sandbox: { endsByScore: false, endsByDay: false, allowsDefeat: false },
  };
  const DEFAULT_MODE = "endless";
  const LEGACY_MODE = "challenge"; // modsuz eski kayıtlar challenge olarak yorumlanır

  function isMode(value) {
    return (
      typeof value === "string" &&
      Object.prototype.hasOwnProperty.call(MODES, value)
    );
  }

  function resolveMode(value) {
    return isMode(value) ? value : LEGACY_MODE;
  }

  function dayLimitFor(mode) {
    return resolveMode(mode) === "challenge" ? DAY_LIMIT : ENDLESS_DAY_CAP;
  }

  const difficultySettings = {
    easy: { label: "Kolay", playerIncome: 1.2, rivalGrowth: 0.72 },
    normal: { label: "Normal", playerIncome: 1, rivalGrowth: 1 },
    hard: { label: "Zor", playerIncome: 0.88, rivalGrowth: 1.35 },
  };

  data.config = {
    DAY_LIMIT,
    WINNING_SCORE,
    ENDLESS_DAY_CAP,
    TICK_DURATION,
    SAVE_KEY,
    difficultySettings,
    MODES,
    DEFAULT_MODE,
    LEGACY_MODE,
    isMode,
    resolveMode,
    dayLimitFor,
  };
})(globalThis);
