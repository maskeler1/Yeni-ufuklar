"use strict";

// Ülke paraları (piyasa kuru).
//
// Oyun içi hazine "birim" olarak tutulur ve oynanış her ülkede aynıdır: bir
// sanayi bölgesi her ülkede 240 birimdir. Ekranda bu birim, ülkenin kendi
// parasına PİYASA KURUYLA çevrilir: 1 birim = UNIT_USD ABD doları. Böylece
// başlangıç hazinesi (1000 birim) her ülkede 500 milyon $ değerindedir; ABD'de
// $500 milyon, Türkiye'de yaklaşık ₺25,6 milyar görünür. Ölçek silah
// pazarıyla aynıdır (1 milyon $ = 2 birim): Leopard 2A8 ~33 milyon $ = 66 birim.
// Değer eşit olduğu için
// hiçbir ülke sırf parası "değerli" diye güçlü başlamaz.
//
//   yerel tutar = birim × UNIT_USD × kur (yerel para / 1 $) × fiyat seviyesi
//
// Başlangıç verisi (sabit, oyun başında kullanılır): Avrupa Merkez Bankası
// referans kurları, 14 Aralık 2026, EUR çaprazından 1 ABD dolarına çevrildi.
// Oyun içinde yerel fiyat seviyesi ülkenin enflasyonuyla, kur da ABD ile
// enflasyon farkıyla yavaşça kayar; oynanış değeri (birim) değişmez.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const SOURCE = {
    fx: "ECB referans kurları, 14 Aralık 2026",
  };
  const UNIT_USD = 500_000; // 1 oyun birimi = 500 bin ABD doları (piyasa kuruyla)
  const US_INFLATION = 2.7; // kur kayması için ABD referans enflasyonu (%)
  const DAYS_PER_YEAR = 365;
  // 0.0.0-a11 — madde 58: fiyat seviyesi ve kur kayması başlangıcın en çok
  // 10.000 katı. Yalnız görünen yerel tutarı etkiler (oynanış birimi
  // değişmez); eskiden bir yıl azami basımla tutarlar "kentilyon"u aşıyordu.
  const PRICE_LEVEL_CAP = 10_000;
  const FX_DRIFT_CAP = 10_000;

  // usdRate: yerel para / 1 ABD doları (ECB, 14 Aralık 2026)
  const CURRENCIES = {
    turkiye: {
      iso: "TUR",
      code: "TRY",
      symbol: "₺",
      usdRate: 51.23,
      inflation: 30,
    },
    abd: {
      iso: "USA",
      code: "USD",
      symbol: "$",
      usdRate: 1,
      inflation: 2.7,
    },
    almanya: {
      iso: "DEU",
      code: "EUR",
      symbol: "€",
      usdRate: 0.9299,
      inflation: 2.2,
    },
    japonya: {
      iso: "JPN",
      code: "JPY",
      symbol: "¥",
      usdRate: 161.86,
      inflation: 2,
    },
    hindistan: {
      iso: "IND",
      code: "INR",
      symbol: "₹",
      usdRate: 92.19,
      inflation: 4.2,
    },
    brezilya: {
      iso: "BRA",
      code: "BRL",
      symbol: "R$",
      usdRate: 5.7655,
      inflation: 4.5,
    },
  };
  const FALLBACK_ID = "abd";

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const finite = (value, fallback) =>
    Number.isFinite(value) && value > 0 ? value : fallback;
  const capLevel = (value, cap) => Math.min(cap, value);

  // Fiyat seviyesini ve kur kaymasını tavanda tutar (basım, savaş, gün).
  function clampLevels(state) {
    const c = state?.currency;
    if (!isRecord(c)) return state;
    c.priceLevel = capLevel(finite(c.priceLevel, 1), PRICE_LEVEL_CAP);
    c.fxDrift = capLevel(finite(c.fxDrift, 1), FX_DRIFT_CAP);
    return state;
  }

  function infoFor(countryId) {
    return CURRENCIES[countryId] ?? CURRENCIES[FALLBACK_ID];
  }

  // state.currency = { code, priceLevel, fxDrift }:
  //   priceLevel — oyun başından beri yerel fiyat seviyesi çarpanı (1 = başlangıç)
  //   fxDrift    — piyasa kurunun başlangıca göre çarpanı
  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const info = infoFor(state.countryId);
    const current = isRecord(state.currency) ? state.currency : {};
    state.currency = {
      code: info.code,
      priceLevel:
        current.code === info.code
          ? capLevel(finite(current.priceLevel, 1), PRICE_LEVEL_CAP)
          : 1,
      fxDrift:
        info.code !== "USD" && current.code === info.code
          ? capLevel(finite(current.fxDrift, 1), FX_DRIFT_CAP)
          : 1,
    };
    return state;
  }

  // Ülkenin canlı enflasyonu (dünya ekonomisi simülasyonu) yoksa başlangıç
  // verisi kullanılır.
  function inflationOf(state) {
    const info = infoFor(state?.countryId);
    const live = data.worldEcon?.countryOf?.(state, info.iso)?.inflation;
    const base = Number.isFinite(live) ? live : info.inflation;
    // Merkez bankasının bastığı para enflasyona eklenir (1. aşama).
    const printed =
      Number(data.centralBank?.printBoost?.(state)) +
      // 0.36.0: hazinede yatan fazla para ("sıcak para").
      (Number(data.centralBank?.hoardInflation?.(state)) || 0);
    // Savaş ve yaptırım enflasyonu yükseltir (4. aşama).
    const war =
      Number(data.army?.warInflation?.(state)) +
      // Kabine kararlarının enflasyon etkisi (danışman kartları).
      (Number(data.council?.inflationAdj?.(state)) || 0) +
      // 0.76.0 — madde 24: oyuncunun ekonomi politikası (−1/0/+1).
      (Number(data.worldEcon?.playerPolicyInflation?.(state)) || 0);
    // 0.0.0-a11 — madde 24: vergi göstergesinin fiyat baskısı (±1). Ayrı
    // toplanır: savaş modülü yüklenmemişken de geçerli kalır.
    const taxPressure =
      Number(data.taxes?.inflationPressure?.(state?.taxRates)) || 0;
    const total =
      base +
      (Number.isFinite(printed) ? printed : 0) +
      (Number.isFinite(war) ? war : 0) +
      taxPressure;
    // 0.0.0-a11 — Ö21: faiz enflasyonu düşürür ama 0'ın altına indirmez.
    const rate = Number(data.centralBank?.rateInflation?.(state)) || 0;
    return total - Math.min(Math.max(0, rate), Math.max(0, total));
  }

  function tickDaily(state) {
    if (!isRecord(state)) return state;
    normalizeState(state);
    const inflation = Math.max(-5, Math.min(200, inflationOf(state)));
    const daily = inflation / 100 / DAYS_PER_YEAR;
    const gap = (inflation - US_INFLATION) / 100 / DAYS_PER_YEAR;
    state.currency.priceLevel = state.currency.priceLevel * (1 + daily);
    // 0.59.0 — doların dolara karşı kuru hep 1'dir; ABD'de kayma olmaz.
    state.currency.fxDrift =
      state.currency.code === "USD"
        ? 1
        : Math.max(0.05, state.currency.fxDrift * (1 + gap));
    return clampLevels(state);
  }

  // Bir oyun birimi bu ülkede kaç yerel para eder: başlangıç kuru × yerel
  // fiyat seviyesi (enflasyon). Kur kayması (fxDrift) ile ABD fiyat seviyesi
  // çarpımı yerel fiyat seviyesine eşittir; iki kez sayılmaz.
  function localPerUnit(state) {
    const info = infoFor(state?.countryId);
    const level = finite(state?.currency?.priceLevel, 1);
    return UNIT_USD * info.usdRate * level;
  }

  function toLocal(state, units) {
    return (Number.isFinite(units) ? units : 0) * localPerUnit(state);
  }

  // Güncel piyasa kuru: 1 ABD doları kaç yerel para.
  function usdRate(state) {
    const info = infoFor(state?.countryId);
    if (info.code === "USD") return 1;
    return info.usdRate * finite(state?.currency?.fxDrift, 1);
  }

  // 0.48.0 — short: telefonda üst çubuk için kısa birim ("₺25,6 mr").
  const SCALES = [
    {
      value: 1e18,
      tr: "kentilyon",
      en: "quintillion",
      trShort: "knt",
      enShort: "Qi",
    },
    {
      value: 1e15,
      tr: "katrilyon",
      en: "quadrillion",
      trShort: "ktr",
      enShort: "Q",
    },
    { value: 1e12, tr: "trilyon", en: "trillion", trShort: "tn", enShort: "T" },
    { value: 1e9, tr: "milyar", en: "billion", trShort: "mr", enShort: "B" },
    { value: 1e6, tr: "milyon", en: "million", trShort: "mn", enShort: "M" },
    { value: 1e3, tr: "bin", en: "thousand", trShort: "bin", enShort: "K" },
  ];

  function lang() {
    return data.i18n?.getLang?.() === "en" ? "en" : "tr";
  }

  // Yerel tutarı kısa ve okunur yazar: "₺12,4 milyar", "$790 milyon".
  function formatLocal(amount, info, options = {}) {
    const language = options.lang ?? lang();
    const locale = language === "en" ? "en-US" : "tr-TR";
    const sign = amount < 0 ? "−" : options.signed && amount > 0 ? "+" : "";
    const abs = Math.abs(amount);
    const scale = SCALES.find((entry) => abs >= entry.value);
    if (!scale) {
      return `${sign}${info.symbol}${Math.round(abs).toLocaleString(locale)}`;
    }
    const scaled = abs / scale.value;
    const digits = scaled >= 100 ? 0 : 1;
    const text = scaled.toLocaleString(locale, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    if (options.short) {
      return language === "en"
        ? `${sign}${info.symbol}${text}${scale.enShort}`
        : `${sign}${info.symbol}${text} ${scale.trShort}`;
    }
    return `${sign}${info.symbol}${text} ${scale[language]}`;
  }

  // Oyun birimini oyuncunun ülkesinin parasıyla yazar.
  function format(state, units, options = {}) {
    if (!Number.isFinite(units)) return "—";
    return formatLocal(
      toLocal(state, units),
      infoFor(state?.countryId),
      options,
    );
  }

  // 0.25.0 — gerçek dünya ABD doları tutarını (GSYİH, bütçe, maaş…) oyuncunun
  // ülkesinin parasıyla, güncel kurla yazar. Harita kartı ve ordu maaşı
  // önceden "$1.60 trilyon" diye doların ve noktalı ondalığın yazıyordu.
  function formatUsd(state, usd, options = {}) {
    if (!Number.isFinite(usd)) return "—";
    return formatLocal(
      usd * usdRate(state),
      infoFor(state?.countryId),
      options,
    );
  }

  // Aynı birimi başka bir ülkenin parasıyla yazar (diplomasi/yardım için).
  function formatFor(countryId, units, options = {}) {
    if (!Number.isFinite(units)) return "—";
    const info = infoFor(countryId);
    return formatLocal(units * UNIT_USD * info.usdRate, info, options);
  }

  // Bir ülkenin yerel tutarını başka bir ülkenin parasına başlangıç piyasa
  // kuruyla çevirir (örn. ₺15.000 → yaklaşık $293).
  function convert(amount, fromId, toId) {
    const from = infoFor(fromId);
    const to = infoFor(toId);
    return (amount / from.usdRate) * to.usdRate;
  }

  data.currency = {
    PRICE_LEVEL_CAP,
    FX_DRIFT_CAP,
    clampLevels,
    SOURCE,
    UNIT_USD,
    US_INFLATION,
    CURRENCIES,
    infoFor,
    normalizeState,
    tickDaily,
    inflationOf,
    localPerUnit,
    toLocal,
    usdRate,
    format,
    formatUsd,
    formatFor,
    formatLocal,
    convert,
  };
})(globalThis);
