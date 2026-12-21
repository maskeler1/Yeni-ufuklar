"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  // Oyun düz ve sonsuzdur: zafer puanı, sıralama ve gün sınırıyla biten mod
  // yoktur. Eski "challenge" (60 gün / zafer puanı) ve "story" (30 gün) kayıtları
  // yüklenirken sonsuz moda çevrilir (LEGACY_MODES).
  // Başlangıç hazinesi: her ülkede aynı ve "birkaç fabrika" alacak kadar —
  // 4 sanayi bölgesi (4 × 240) ya da 3–4 karışık yatırım. Ekranda ülkenin
  // kendi parasıyla gösterilir (Türkiye'de ≈ ₺21 milyar, ABD'de ≈ $1 milyar).
  const STARTING_TREASURY = 1000;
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

  // Oyuncu temposu: eskiden doğrusal `1 + gün/300` (5. yılda ×7) gelir ve
  // bilimi sınırsız büyütüyordu. Artık rakipler gibi doygunlaşan bir eğri:
  // 300. günde ≈1,7, uzun vadede en çok ×(1 + PLAYER_GROWTH_CAP). Üst sınır
  // rakiplerinkinden (1,6) yüksek kalır; iyi oyuncu yine öne geçebilir.
  const PLAYER_GROWTH_CAP = 1.4;
  const PLAYER_GROWTH_HALFWAY = 300;
  function playerTempo(day) {
    const d = Math.max(0, Number.isFinite(Number(day)) ? Number(day) : 1);
    return 1 + (PLAYER_GROWTH_CAP * d) / (d + PLAYER_GROWTH_HALFWAY);
  }

  // Teknolojinin günlük bilime katkısı: ilk 10 seviye tam, sonrası
  // logaritmik. Doğrusal katkı "bilim → teknoloji → daha çok bilim"
  // döngüsünü kendini besleyen bir patlamaya çeviriyordu (1 yılda 2 → 2.942).
  const TECH_SCIENCE_LINEAR = 10;
  function techScience(tech) {
    const t = Math.max(0, Number(tech) || 0);
    if (t <= TECH_SCIENCE_LINEAR) return t;
    return TECH_SCIENCE_LINEAR + 8 * Math.log2(t / TECH_SCIENCE_LINEAR);
  }

  // Bilimden teknolojiye otomatik çevrim: araştırma ağacı bitmeden yedek
  // stok korunur ki en pahalı araştırma (180 bilim) alınabilsin.
  const SCIENCE_RESERVE = 200;

  // Yatırım fiyatı aynı türden kurulan her tesisle %3 artar (azalan getiri).
  // Sabit fiyatta sanayi kendini ~18 günde ödeyip katlanarak büyüyordu.
  const PROJECT_COST_STEP = 0.03;
  function projectCostMultiplier(built) {
    return 1 + PROJECT_COST_STEP * Math.max(0, Number(built) || 0);
  }

  // Rakiplerin büyüme/fren çarpanı: yavaşlayan tempo × oyuncu baskısı.
  function rivalGrowthFactor(state, day) {
    const pressure = rivalPressure(state);
    return rivalTempo(day) / (1 + pressure);
  }
  const TICK_DURATION = 60_000;
  const SAVE_KEY = "yeni-ufuklar-save-v1";

  // Mod tanımları (hepsi sonsuz; hiçbiri zaferle veya gün sınırıyla bitmez):
  //   endless   — varsayılan: gün sonsuza akar, yenilgi var (iflas/çöküş/isyan)
  //   sandbox   — sonsuz akış, yenilgi yok (serbest oyun)
  //   survival  — sonsuz + 15. günden sonra istikrar baskısı
  const MODES = {
    endless: { allowsDefeat: true },
    sandbox: { allowsDefeat: false },
    survival: { allowsDefeat: true },
  };
  // Kaldırılan modlar: eski kayıtlarda görülebilir, yüklenince endless olur.
  const LEGACY_MODES = ["challenge", "story"];
  const SURVIVAL_PRESSURE_START = 15;
  const SURVIVAL_PRESSURE_EVERY = 3;
  const SURVIVAL_PRESSURE_HIT = 2;
  const DEFAULT_MODE = "endless";
  const LEGACY_MODE = "endless"; // modsuz veya kaldırılmış moddaki kayıtlar

  function isMode(value) {
    return (
      typeof value === "string" &&
      Object.prototype.hasOwnProperty.call(MODES, value)
    );
  }

  function isLegacyMode(value) {
    return typeof value === "string" && LEGACY_MODES.includes(value);
  }

  function resolveMode(value) {
    return isMode(value) ? value : LEGACY_MODE;
  }

  // Hiçbir mod gün sınırıyla bitmez; doğrulama için tek üst bant kullanılır.
  function dayLimitFor() {
    return ENDLESS_DAY_CAP;
  }

  const difficultySettings = {
    easy: { label: "Kolay", playerIncome: 1.2, rivalGrowth: 0.72 },
    normal: { label: "Normal", playerIncome: 1, rivalGrowth: 1 },
    hard: { label: "Zor", playerIncome: 0.88, rivalGrowth: 1.35 },
  };

  data.config = {
    STARTING_TREASURY,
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
    playerTempo,
    PLAYER_GROWTH_CAP,
    techScience,
    SCIENCE_RESERVE,
    PROJECT_COST_STEP,
    projectCostMultiplier,
    rivalPressure,
    rivalGrowthFactor,
    TICK_DURATION,
    SAVE_KEY,
    difficultySettings,
    MODES,
    SURVIVAL_PRESSURE_START,
    SURVIVAL_PRESSURE_EVERY,
    SURVIVAL_PRESSURE_HIT,
    DEFAULT_MODE,
    LEGACY_MODE,
    LEGACY_MODES,
    isMode,
    isLegacyMode,
    resolveMode,
    dayLimitFor,
  };
})(globalThis);
