"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const DAY_LIMIT = 60; // challenge modu gün sınırı (eski 60 günlük dönem)
  // Madde-A — Challenge zafer puanı 220 iken iyi oynayan bir oyuncu 13-16. günde
  // kazanıyordu. 1000 ile normal zorlukta iyi oyuncu ~46-58. günlerde erken
  // zafer alır; erken zafere ulaşamayan ama 60. günde 1. olan da dönem sonu
  // zaferi kazanır. Orta ve pasif oyuncu 1. sıraya çıkamaz.
  const WINNING_SCORE = 1000; // challenge modu zafer puanı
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
  const RIVAL_SPEED_DAY_FACTOR = 300; // oyuncu geliri = 1 + gün / 300
  const EVENT_SEVERITY_DAY_FACTOR = 400; // olay şiddeti = 1 + gün / 400
  // Madde2 — RAKİP BÜYÜMESİ: doğrusal `1 + gün/300` katlanan bir avantaj
  // üretiyordu (120. günde Almanya ~1.728, oyuncu ~301). Yerine doygunlaşan
  // (yavaşlayan) eğri: üst sınıra yaklaştıkça günlük büyüme artışı azalır.
  const RIVAL_GROWTH_CAP = 0.6; // eğrinin toplam üst katkısı
  const RIVAL_GROWTH_HALFWAY = 240; // üst katkının yarıya ulaştığı gün
  // Madde2 — Rakipler oyuncunun ordusuna ve diplomasisine göre frenlenir:
  // güçlü ordu caydırır, antlaşmalar/ittifaklar rakip pazarını daraltır.
  const RIVAL_POWER_PRESSURE = 0.02; // oyuncunun ordu gücü birimi başına
  const RIVAL_TREATY_PRESSURE = 0.03; // dış ilişki (antlaşma) başına
  const RIVAL_ALLIANCE_PRESSURE = 0.06; // ittifak başına
  // Oyuncunun baskısı üst sınırı: sonsuz modda baskı tükenmesin.
  const RIVAL_PRESSURE_CAP = 0.55;

  // Rakip büyüme çarpanı: yavaşlayan eğri (gün → ∞ olurken RIVAL_GROWTH_CAP).
  function rivalTempo(day) {
    const d = Math.max(0, Number.isFinite(Number(day)) ? Number(day) : 1);
    return 1 + (RIVAL_GROWTH_CAP * d) / (d + RIVAL_GROWTH_HALFWAY);
  }

  // Oyuncunun gücü (ordu) ve diplomasisi (antlaşma/ittifak) rakipleri ne kadar
  // frenliyor?0–RIVAL_PRESSURE_CAP arasında;1 / (1 + baskı) çarpanı döner.
  function rivalPressure(state) {
    const power = Math.max(0, Number(state?.power) || 0);
    const treaties = Array.isArray(state?.diplomacy) ? state.diplomacy : [];
    let alliances = 0;
    for (const entry of treaties) if (entry && entry.alliance) alliances += 1;
    const raw =
      power * RIVAL_POWER_PRESSURE +
      treaties.length * RIVAL_TREATY_PRESSURE +
      alliances * RIVAL_ALLIANCE_PRESSURE;
    return Math.min(RIVAL_PRESSURE_CAP, Math.max(0, raw));
  }

  // Rakiplerin büyüme/fren çarpanı: yavaşlayan tempo × oyuncu baskısı.
  function rivalGrowthFactor(state, day) {
    const pressure = rivalPressure(state);
    return rivalTempo(day) / (1 + pressure);
  }
  const TICK_DURATION = 60_000;
  const SAVE_KEY = "yeni-ufuklar-save-v1";

  // Mod tanımları:
  //   endless   — varsayılan: gün sonsuza akar, zafer puanı yok, yenilgi var (FAZ 2)
  //   challenge — 60 gün / 1000 puan + 1. sıra ile biter, yenilgi yok
  //   sandbox   — sonsuz akış, yenilgi yok (serbest oyun)
  const MODES = {
    endless: { endsByScore: false, endsByDay: false, allowsDefeat: true },
    challenge: { endsByScore: true, endsByDay: true, allowsDefeat: false },
    sandbox: { endsByScore: false, endsByDay: false, allowsDefeat: false },
    // FAZ20 — Hikâye:30 günlük kampanya (yenilgi var, gün limiti biter).
    story: { endsByScore: false, endsByDay: true, allowsDefeat: true },
    // FAZ20 — Hayatta kalma: sonsuz +15. günden sonra istikrar baskısı.
    survival: { endsByScore: false, endsByDay: false, allowsDefeat: true },
  };
  const STORY_DAY_LIMIT = 30;
  const SURVIVAL_PRESSURE_START = 15;
  const SURVIVAL_PRESSURE_EVERY = 3;
  const SURVIVAL_PRESSURE_HIT = 2;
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
    const resolved = resolveMode(mode);
    if (resolved === "challenge") return DAY_LIMIT;
    if (resolved === "story") return STORY_DAY_LIMIT;
    return ENDLESS_DAY_CAP;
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
    RIVAL_GROWTH_CAP,
    RIVAL_GROWTH_HALFWAY,
    RIVAL_POWER_PRESSURE,
    RIVAL_TREATY_PRESSURE,
    RIVAL_ALLIANCE_PRESSURE,
    RIVAL_PRESSURE_CAP,
    rivalTempo,
    rivalPressure,
    rivalGrowthFactor,
    TICK_DURATION,
    SAVE_KEY,
    difficultySettings,
    MODES,
    STORY_DAY_LIMIT,
    SURVIVAL_PRESSURE_START,
    SURVIVAL_PRESSURE_EVERY,
    SURVIVAL_PRESSURE_HIT,
    DEFAULT_MODE,
    LEGACY_MODE,
    isMode,
    resolveMode,
    dayLimitFor,
  };
})(globalThis);
