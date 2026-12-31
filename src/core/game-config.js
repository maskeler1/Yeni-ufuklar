"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  // Oyun düz ve sonsuzdur: tek mod vardır (endless), mod seçimi yoktur.
  // Eski "challenge" (60 gün / zafer puanı), "story" (30 gün), "sandbox" ve
  // "survival" kayıtları yüklenirken sonsuz moda çevrilir (LEGACY_MODES).
  // Başlangıç hazinesi: her ülkede aynı ve "birkaç fabrika" alacak kadar —
  // 4 sanayi bölgesi (4 × 240) ya da 3–4 karışık yatırım. Ekranda ülkenin
  // kendi parasıyla gösterilir (Türkiye'de ≈ ₺21 milyar, ABD'de ≈ $1 milyar).
  const STARTING_TREASURY = 1000;
  const ENDLESS_DAY_CAP = 100_000; // sonsuz oyun için üst gün bandı (sanitize/validate)
  // Dönüm noktası ödülleri: gün tam değere ulaştığında verilir.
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

  // 0.35.0 — sabit bedellerin (diplomasi, casusluk, sabotaj, akın, savaş
  // ilanı, yasa, sondaj, yardım, olay parası) ölçeği. Bedeller oyunun
  // başındaki günlük gelire (~60 birim) göre yazılmıştı; gelir büyüyünce
  // aynı oranda büyür. Eskiden 3. yılda normalizasyon hazinenin binde biri
  // bile değildi.
  const PRICE_BASE_INCOME = 60;
  // 0.80.0 — madde 20: ölçek brüt yapısal gelirin 30 günlük kayan
  // ortalamasından gelir. Eskiden net gelirden (yasa parası dahil) ve tek
  // günden hesaplanıyordu: yasa parası gelirin kendisinden ölçekleniyor,
  // gelir bir gün gecikmeli geri beslemeyle gün gün salınıyor, para yasaları
  // geliri kartta yazandan çok büyütüyordu. Gelir sağlayıcı (`app/core.js`)
  // yasa parasını ve fiyat ölçekli kalemleri saymaz; olaylar zaten günlük
  // gelirin dışındadır. Günlük örnekler kayda yazılır (`state.incomeSamples`,
  // [gün, brüt gelir] çiftleri); eski kayıtta alan yoksa o günün brüt geliri
  // kullanılır ve ortalama 30 günde dolar.
  const INCOME_AVERAGE_DAYS = 30;
  let incomeProvider = null;
  let priceCache = { state: null, day: null, value: 1 };
  // 0.61.0 — gelir hesabının içinden ölçek sorulursa sonsuz döngüye girmez:
  // o güne kadar kaydedilmiş örnekler (ya da 1) kullanılır.
  let computing = false;
  function setIncomeProvider(fn) {
    incomeProvider = typeof fn === "function" ? fn : null;
    priceCache = { state: null, day: null, value: 1 };
  }
  // Kayıttan gelen örnek listesini temizler: [gün, gelir] çiftleri, gün
  // sırasıyla, en çok INCOME_AVERAGE_DAYS tane, gelir 0…tavan.
  function normalizeIncomeSamples(list, cap = 1e15) {
    if (!Array.isArray(list)) return [];
    const byDay = new Map();
    for (const entry of list) {
      if (!Array.isArray(entry) || entry.length !== 2) continue;
      const [day, value] = entry;
      if (!Number.isInteger(day) || day < 0) continue;
      if (!Number.isFinite(value)) continue;
      byDay.set(day, Math.min(cap, Math.max(0, value)));
    }
    return [...byDay.entries()]
      .sort((a, b) => a[0] - b[0])
      .slice(-INCOME_AVERAGE_DAYS);
  }
  function liveIncome(state) {
    computing = true;
    try {
      return Math.max(0, Number(incomeProvider(state)) || 0);
    } catch {
      return 0;
    } finally {
      computing = false;
    }
  }
  // Son 30 günün (bugün dahil) brüt gelir ortalaması. Bugünün örneği henüz
  // yazılmadıysa o anki brüt gelir sayılır; pencere dışındaki eski örnekler
  // (gün atlayan kayıt) sayılmaz. Ortalama bugünkü gelirin üçte biri ile üç
  // katı arasında tutulur: elle değiştirilmiş bir kayıttaki uç örnekler
  // fiyatları 30 gün boyunca bedavaya ya da ulaşılmaz yapamaz (oyun içinde
  // 30 günde gelir bu kadar oynamaz; ölçüm: erken oyunda en çok ~×1,9).
  const INCOME_AVERAGE_BAND = 3;
  function averageIncome(state) {
    const day = Number.isInteger(state.day) ? state.day : 0;
    const samples = Array.isArray(state.incomeSamples)
      ? state.incomeSamples
      : [];
    let sum = 0;
    let count = 0;
    let today = null;
    for (const entry of samples) {
      if (!Array.isArray(entry)) continue;
      const [d, v] = entry;
      if (!Number.isInteger(d) || !Number.isFinite(v)) continue;
      if (d > day || d <= day - INCOME_AVERAGE_DAYS) continue;
      if (d === day) today = Math.max(0, v);
      sum += Math.max(0, v);
      count += 1;
    }
    let partial = false;
    if (today === null) {
      if (computing) {
        if (!count) return null;
        partial = true;
      } else {
        today = liveIncome(state);
        sum += today;
        count += 1;
      }
    }
    let value = sum / count;
    if (today !== null)
      value = Math.min(
        today * INCOME_AVERAGE_BAND,
        Math.max(today / INCOME_AVERAGE_BAND, value),
      );
    return { value, partial };
  }
  function costScale(state) {
    if (!state || !incomeProvider) return 1;
    if (priceCache.state === state && priceCache.day === state.day)
      return priceCache.value;
    const avg = averageIncome(state);
    if (!avg) return priceCache.state === state ? priceCache.value : 1;
    const value = Math.max(1, avg.value / PRICE_BASE_INCOME);
    if (!avg.partial) priceCache = { state, day: state.day, value };
    return value;
  }
  // advanceDay'in başında bir kez: bugünün brüt gelirini örneğe yazar.
  function recordIncomeSample(state) {
    if (!state || typeof state !== "object" || !incomeProvider) return null;
    if (!Number.isInteger(state.day)) return null;
    const samples = normalizeIncomeSamples(state.incomeSamples).filter(
      ([d]) => d < state.day && d > state.day - INCOME_AVERAGE_DAYS,
    );
    state.incomeSamples = samples;
    const value = Math.round(liveIncome(state) * 100) / 100;
    samples.push([state.day, value]);
    priceCache = { state: null, day: null, value: 1 };
    return value;
  }
  function price(state, base) {
    const n = Number(base) || 0;
    return Math.round(n * costScale(state));
  }

  // 0.27.0 — yatırımın en düşük bedeli: bu kadar günlük gelir.
  // 0.91.0 — 1. günden düşük payla başlar (projectIncomeRamp).
  const PROJECT_INCOME_DAYS = {
    industry: 4,
    power: 3,
    farm: 2.5,
    lab: 4,
    tech: 4.5,
    port: 4,
    datacenter: 5,
    satellite: 6,
    // 0.0.0-a27 — Ö27: Akıllı fabrika (sanayi +2) iki sanayi bölgesi kadar.
    smartfactory: 8,
  };
  // 0.29.0 — geç oyun çağları. Her çağ yeni bir yatırım türü ve yeni bir
  // mega proje açar; çağ değişince oyun durur ve haber verir. 3. yıldan
  // sonra yapılacak yeni iş kalmıyordu.
  const ERAS = [
    {
      id: "sanayi",
      from: 1,
      name: { tr: "Sanayi çağı", en: "Industrial era" },
    },
    {
      id: "dijital",
      from: 731,
      name: { tr: "Dijital çağ", en: "Digital era" },
      unlocks: {
        tr: "Veri merkezi yatırımı ve Ulusal fiber ağı mega projesi açıldı.",
        en: "Data centre investment and the National fibre network megaproject are open.",
      },
    },
    {
      id: "uzay",
      from: 1096,
      name: { tr: "Uzay çağı", en: "Space era" },
      unlocks: {
        tr: "Uydu üssü yatırımı ve Ay üssü mega projesi açıldı.",
        en: "Satellite base investment and the Moon base megaproject are open.",
      },
    },
    // 0.0.0-a27 — Ö27: 4. çağ, 5 yıl dolunca. Ağaç 1.440–1.800. günde
    // bitiyor, Uzay çağı 1.096. günde açılıyordu; 5. yıldan sonra yeni iş
    // kalmıyordu. Müzikte Dijital çağın parçası çalar (`mood`).
    {
      id: "yapayzeka",
      from: 1826,
      mood: "dijital",
      name: { tr: "Yapay zekâ çağı", en: "AI era" },
      unlocks: {
        tr: "Akıllı fabrika yatırımı, Akıllı şehirler mega projesi, üç otonom araştırma ve Akıllı ülke hedefi açıldı.",
        en: "The Smart factory investment, the Smart cities megaproject, three autonomous research topics and the Smart nation goal are open.",
      },
    },
  ];
  function eraOf(day) {
    const d = Number(day) || 1;
    let current = ERAS[0];
    for (const era of ERAS) if (d >= era.from) current = era;
    return current;
  }
  function eraReached(day, eraId) {
    if (!eraId) return true;
    const era = ERAS.find((e) => e.id === eraId);
    return !era || (Number(day) || 1) >= era.from;
  }

  // 0.91.0 — madde 30: taban 1. günden düşük bir payla başlar
  // (sanayide ~1,5 günlük gelir) ve PROJECT_RAMP_FULL. günde tam değere
  // çıkar. Eskiden 180. güne kadar taban yoktu: ilk 6 ayda sanayi kendini
  // 10–17 günde ödüyor, gelir ilk yılda ×18–70 büyüyor, sonra duruyordu.
  const PROJECT_RAMP_START = 0.375;
  const PROJECT_RAMP_FULL = 180;
  function projectIncomeRamp(day) {
    const d = Math.max(1, Number(day) || 1);
    const t = Math.min(1, (d - 1) / (PROJECT_RAMP_FULL - 1));
    return PROJECT_RAMP_START + (1 - PROJECT_RAMP_START) * t;
  }

  // Rakiplerin büyüme/fren çarpanı: yavaşlayan tempo × oyuncu baskısı.
  function rivalGrowthFactor(state, day) {
    const pressure = rivalPressure(state);
    return rivalTempo(day) / (1 + pressure);
  }
  // 0.89.0 — rakibin bir günlük geliri (advanceRivals ile aynı formül);
  // sabotajın bedeli ve hasarı buna oranlanır.
  function rivalDailyIncome(state, rival) {
    if (!rival) return 0;
    const growth =
      (Number.isFinite(rival.growth) ? rival.growth : 1) *
      rivalGrowthFactor(state, state?.day);
    const industry = Number(rival.industry) || 0;
    return Math.max(0, Math.floor((20 + industry * 13) * growth));
  }
  // 0.43.0 — yalnız iki hız: 1× hızda bir gün 60 saniye, 2× hızda 30
  // saniye (0.34.0'daki 10 sn ve 3×–64× kademeleri kaldırıldı).
  const TICK_DURATION = 60_000;
  // Seçilebilen hızlar ve kaldırılan eski kademeler (eski kayıtlar 2× açılır).
  const SPEEDS = ["1", "2"];
  const LEGACY_SPEEDS = ["3", "4", "8", "16", "32", "64"];
  // Kayıttaki hız: geçerliyse aynen, kaldırılmış kademeyse 2×, yoksa 1×.
  function normalizeSpeed(value) {
    const text = String(value ?? "");
    if (SPEEDS.includes(text)) return text;
    if (LEGACY_SPEEDS.includes(text)) return "2";
    return "1";
  }
  const SAVE_KEY = "yeni-ufuklar-save-v1";

  // Tek mod: endless — gün sonsuza akar, zafer yok, yenilgi var
  // (iflas/çöküş/isyan). Mod seçimi kaldırıldı.
  const MODES = {
    endless: { allowsDefeat: true },
  };
  // Kaldırılan modlar: eski kayıtlarda görülebilir, yüklenince endless olur.
  const LEGACY_MODES = ["challenge", "story", "sandbox", "survival"];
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

  // 0.90.0 — diplomasi ve savaşta zorluk tablosu (V5). Eskiden
  // diplomasi, kongre, zirve ve rakip savaşlarında zorluk hiç okunmuyordu;
  // barışçı oyun üç zorlukta aynı geçiyordu. Her alan bir çarpandır:
  //  refusalCost  müttefik isteğini reddetme ya da cevapsız bırakmanın
  //               ilişki bedeli (×0,7 / ×1 / ×1,3)
  //  expedition   oyuncuya saldıran rakibin sefer kuvveti tavanı, oyuncunun
  //               cephe gücünün katı (1,2 / 1,4 / 1,6)
  //  ultimatumRate  ültimatom sıklığı (×0,5 bugünkü gibi / ×1 / ×1,3)
  //  incidentRate   diplomatik olay sıklığı (Kolay ve Normal ×1, Zor ×1,3;
  //                 Kolay'ın olayları bugünkü gibi kalır, karar 5 ölçümü
  //                 değişmesin)
  // Kongre oy olasılığı tavanı (%90 / %85 / %75) congress.js VOTE_CAP'te.
  const DIFFICULTY_WAR = {
    easy: {
      refusalCost: 0.7,
      expedition: 1.2,
      ultimatumRate: 0.5,
      incidentRate: 1,
    },
    normal: {
      refusalCost: 1,
      expedition: 1.4,
      ultimatumRate: 1,
      incidentRate: 1,
    },
    hard: {
      refusalCost: 1.3,
      expedition: 1.6,
      ultimatumRate: 1.3,
      incidentRate: 1.3,
    },
  };

  // 0.27.0: zorluk yalnız gelir ve rakip hızını değil, iç karışıklığı da
  // ölçekler (isyan ve kriz olasılığı, olay şiddeti). Eskiden Kolay ABD,
  // Normal Türkiye'den önce isyanla düşebiliyordu.
  const difficultySettings = {
    easy: {
      label: "Kolay",
      playerIncome: 1.2,
      rivalGrowth: 0.72,
      crisisScale: 0.6,
      eventSeverity: 0.8,
      // 0.66.0 — Mehmet'in 5. kararı: Kolay'da hiçbir şey yapmayan oyuncu
      // en az 3 yıl dayanır. Günün istikrar kaybı bu oranla çarpılır.
      // 0.90.0 — 0,4'ten 0,35'e: tohum 6–10'da da 30 oyunun biri (0,4'te)
      // 3 yıl dolmadan düşüyordu; 0,35'le tohum 1–10'da 60/60.
      stabilityLoss: 0.35,
      // Cevapsız kalan protesto 3 günde kendiliğinden müzakereyle çözülür
      // (0.90.0 — Normal ve Zor'da 4 günde; eskiden 7 günde orduyla).
      unrestDays: 3,
      unrestForced: "negotiate",
      // 70'in altındaki istikrar her 6 günde +1 toparlanır (Normal 12, Zor 18).
      recoveryEvery: 6,
      // Gıda biterse kabine kendiliğinden acil ithalat yapar.
      autoFoodImport: true,
      // Danışman protesto sürerken istikrar 40'ın altına inerse uyarır.
      advisorWarnings: true,
      // 0.84.0 — olağan değerinin altına düşen hizip iki kat hızlı
      // toparlanır (yarı ömür ~23 gün; Normal'de ~46).
      factionRecovery: 2,
      ...DIFFICULTY_WAR.easy,
    },
    normal: {
      label: "Normal",
      playerIncome: 1,
      rivalGrowth: 1,
      crisisScale: 1,
      eventSeverity: 1,
      // 0.90.0 — zorluk eğrisi (V2): Kolay ile Normal arasındaki uçurum
      // kapanır. Hiçbir şey yapmayan oyuncu Normal'de 72–397. günde
      // düşüyordu (medyan 182). Günün istikrar kaybı ×0,6 (Kolay ×0,35);
      // ölçümde ×0,7 medyanı 358 günde bırakıyordu (V2 hedefi ≥ 1 yıl).
      // 0.90.0 (yeniden taban) — 0,6'dan 0,55'e: aşama 14–17'den sonra ×0,6 medyanı 346
      // güne indirdi; ×0,55 tohum 1–3'te 377,5 gün.
      stabilityLoss: 0.55,
      // Cevapsız protesto 4 günde müzakereyle kapanır (Kolay 3 gün; eskiden
      // 7 günde orduyla, istikrar −8 ve üç hizip −6/−8: protesto sarmalı
      // hiçbir şey yapmayan oyuncuyu öldüren asıl kalemdi).
      unrestDays: 4,
      unrestForced: "negotiate",
      // Gıda bitmek üzereyken hazine yetiyorsa danışman acil ithalat önerir;
      // oyuncu elle onaylar (Kolay'da kabine kendiliğinden yapar).
      foodOffer: true,
      ...DIFFICULTY_WAR.normal,
    },
    hard: {
      label: "Zor",
      playerIncome: 0.88,
      rivalGrowth: 1.35,
      crisisScale: 1.3,
      eventSeverity: 1.15,
      // 0.90.0 — Zor'un kendi baskısı: 70'in altındaki istikrar 18 günde
      // bir toparlanır (Normal 12, Kolay 6) ve günün istikrar kaybı büyür.
      // Eskiden dikkatli oyuncu Zor'da Normal'den uzun yaşıyordu (medyan
      // 1.154 / 997 gün).
      recoveryEvery: 18,
      // 0.90.0 (yeniden taban) — aşama 14–17'den sonra ×1,4 ve 5 günlük protestoyla hiçbir
      // şey yapmayan oyuncunun medyanı 150 güne indi (V2 hedefi ≥ 6 ay).
      // ×1,2 ve 4 günle tohum 1–3'te 190,5 gün; Zor yine Normal'in iki
      // katından sert kaybediyor ve üç kat yavaş toparlanıyor.
      stabilityLoss: 1.2,
      // Cevapsız protesto 4 günde müzakereyle kapanır (eskiden 7 günde
      // orduyla).
      unrestDays: 4,
      unrestForced: "negotiate",
      ...DIFFICULTY_WAR.hard,
    },
  };
  // Zorluğun ayarı; bilinmeyen zorluk Normal sayılır.
  function difficultyOf(state) {
    return difficultySettings[state?.difficulty] ?? difficultySettings.normal;
  }
  function crisisScale(state) {
    // 0.42.0: özel senaryonun kriz sıklığı da çarpılır.
    const custom =
      global.YeniUfuklarData?.scenarios?.crisisFactor?.(state) ?? 1;
    return (difficultySettings[state?.difficulty]?.crisisScale ?? 1) * custom;
  }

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
    PROJECT_INCOME_DAYS,
    PRICE_BASE_INCOME,
    INCOME_AVERAGE_DAYS,
    setIncomeProvider,
    costScale,
    recordIncomeSample,
    normalizeIncomeSamples,
    price,
    ERAS,
    eraOf,
    eraReached,
    projectIncomeRamp,
    rivalPressure,
    rivalGrowthFactor,
    rivalDailyIncome,
    TICK_DURATION,
    SPEEDS,
    LEGACY_SPEEDS,
    normalizeSpeed,
    SAVE_KEY,
    difficultySettings,
    DIFFICULTY_WAR,
    difficultyOf,
    crisisScale,
    MODES,
    DEFAULT_MODE,
    LEGACY_MODE,
    LEGACY_MODES,
    isMode,
    isLegacyMode,
    resolveMode,
    dayLimitFor,
  };
})(globalThis);
