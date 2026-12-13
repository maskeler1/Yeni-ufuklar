"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const DAY_LIMIT = 60; // challenge modu gün sınırı (eski 60 günlük dönem)
  const WINNING_SCORE = 220; // challenge modu zafer puanı
  const ENDLESS_DAY_CAP = 100_000; // sonsuz/sandbox için üst gün bandı (sanitize/validate)
  // Dönüm noktası ödülleri (tüm modlar): gün tam değere ulaştığında verilir.
  const DAY_MILESTONES = {
    30: { money: 500, message: "Hazine desteği geldi: +500" },
    60: { stability: 10, science: 20, message: "İstikrar +10, bilim +20" },
    100: { money: 1500, stability: 10, message: "Hazine +1500, istikrar +10" },
    150: { money: 3000, science: 25, message: "Hazine +3000, bilim +25" },
    200: {
      money: 5000,
      stability: 15,
      science: 30,
      message: "Hazine +5000, istikrar +15, bilim +30",
    },
  };
  // Zorluk ölçekleri: gün ilerledikçe rakip AI hızı ve olay şiddeti artar.
  const RIVAL_SPEED_DAY_FACTOR = 300; // rakip hızı = 1 + gün / 300
  const EVENT_SEVERITY_DAY_FACTOR = 400; // olay şiddeti = 1 + gün / 400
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
    DAY_MILESTONES,
    RIVAL_SPEED_DAY_FACTOR,
    EVENT_SEVERITY_DAY_FACTOR,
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
