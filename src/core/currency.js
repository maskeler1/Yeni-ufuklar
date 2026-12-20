"use strict";

// Ülke paraları ve alım gücü.
//
// Oyun içi hazine "birim" olarak tutulur ve oynanış her ülkede aynıdır: bir
// sanayi bölgesi her ülkede 240 birimdir. Ekranda bu birim, ülkenin kendi
// parasına ALIM GÜCÜ (PPP) ile çevrilir. Böylece rakamlar gerçek hayattaki
// gibi görünür (Türkiye'de ₺, ABD'de $, Japonya'da ¥ …) ama hiçbir ülke sırf
// parası "değerli" diye güçlü olmaz.
//
//   1 birim = UNIT_INTL_USD uluslararası dolar alım gücü
//   yerel tutar = birim × UNIT_INTL_USD × PPP (yerel para / uluslararası $)
//
// Başlangıç verisi (sabit, oyun başında kullanılır):
//   • PPP: IMF World Economic Outlook, Ekim 2026, "Implied PPP conversion
//     rate" (PPPEX), 2026 değeri.
//   • Piyasa kuru: Avrupa Merkez Bankası referans kurları, 14 Aralık 2026,
//     EUR çaprazından 1 ABD dolarına çevrildi.
// Oyun içinde fiyat seviyesi ülkenin enflasyonuyla, piyasa kuru da ABD ile
// enflasyon farkıyla yavaşça kayar; oynanış değeri (birim) değişmez.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const SOURCE = {
    ppp: "IMF WEO Ekim 2026, PPPEX (2026)",
    fx: "ECB referans kurları, 14 Aralık 2026",
  };
  const UNIT_INTL_USD = 1_000_000; // 1 oyun birimi ≈ 1 milyon uluslararası $
  const US_INFLATION = 2.7; // kur kayması için ABD referans enflasyonu (%)
  const DAYS_PER_YEAR = 365;

  // ppp: yerel para / uluslararası $ · usdRate: yerel para / 1 ABD doları
  const CURRENCIES = {
    turkiye: {
      iso: "TUR",
      code: "TRY",
      symbol: "₺",
      ppp: 21.055,
      usdRate: 51.23,
      inflation: 30,
    },
    abd: {
      iso: "USA",
      code: "USD",
      symbol: "$",
      ppp: 1,
      usdRate: 1,
      inflation: 2.7,
    },
    almanya: {
      iso: "DEU",
      code: "EUR",
      symbol: "€",
      ppp: 0.719,
      usdRate: 0.9299,
      inflation: 2.2,
    },
    japonya: {
      iso: "JPN",
      code: "JPY",
      symbol: "¥",
      ppp: 94.142,
      usdRate: 161.86,
      inflation: 2,
    },
    hindistan: {
      iso: "IND",
      code: "INR",
      symbol: "₹",
      ppp: 20.024,
      usdRate: 92.19,
      inflation: 4.2,
    },
    brezilya: {
      iso: "BRA",
      code: "BRL",
      symbol: "R$",
      ppp: 2.598,
      usdRate: 5.7655,
      inflation: 4.5,
    },
  };
  const FALLBACK_ID = "abd";

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const finite = (value, fallback) =>
    Number.isFinite(value) && value > 0 ? value : fallback;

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
        current.code === info.code ? finite(current.priceLevel, 1) : 1,
      fxDrift: current.code === info.code ? finite(current.fxDrift, 1) : 1,
    };
    return state;
  }

  // Ülkenin canlı enflasyonu (dünya ekonomisi simülasyonu) yoksa başlangıç
  // verisi kullanılır.
  function inflationOf(state) {
    const info = infoFor(state?.countryId);
    const live = data.worldEcon?.countryOf?.(state, info.iso)?.inflation;
    return Number.isFinite(live) ? live : info.inflation;
  }

  function tickDaily(state) {
    if (!isRecord(state)) return state;
    normalizeState(state);
    const inflation = Math.max(-5, Math.min(200, inflationOf(state)));
    const daily = inflation / 100 / DAYS_PER_YEAR;
    const gap = (inflation - US_INFLATION) / 100 / DAYS_PER_YEAR;
    state.currency.priceLevel = state.currency.priceLevel * (1 + daily);
    state.currency.fxDrift = Math.max(0.05, state.currency.fxDrift * (1 + gap));
    return state;
  }

  // Bir oyun birimi bu ülkede kaç yerel para eder (güncel fiyat seviyesiyle).
  function localPerUnit(state) {
    const info = infoFor(state?.countryId);
    const level = finite(state?.currency?.priceLevel, 1);
    return UNIT_INTL_USD * info.ppp * level;
  }

  function toLocal(state, units) {
    return (Number.isFinite(units) ? units : 0) * localPerUnit(state);
  }

  // Güncel piyasa kuru: 1 ABD doları kaç yerel para.
  function usdRate(state) {
    const info = infoFor(state?.countryId);
    return info.usdRate * finite(state?.currency?.fxDrift, 1);
  }

  const SCALES = [
    { value: 1e12, tr: "trilyon", en: "trillion" },
    { value: 1e9, tr: "milyar", en: "billion" },
    { value: 1e6, tr: "milyon", en: "million" },
    { value: 1e3, tr: "bin", en: "thousand" },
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

  // Aynı birimi başka bir ülkenin parasıyla yazar (diplomasi/yardım için).
  function formatFor(countryId, units, options = {}) {
    if (!Number.isFinite(units)) return "—";
    const info = infoFor(countryId);
    return formatLocal(units * UNIT_INTL_USD * info.ppp, info, options);
  }

  // Bir ülkenin yerel tutarını başka bir ülkenin parasına alım gücüyle çevirir.
  function convert(amount, fromId, toId) {
    const from = infoFor(fromId);
    const to = infoFor(toId);
    return (amount / from.ppp) * to.ppp;
  }

  data.currency = {
    SOURCE,
    UNIT_INTL_USD,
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
    formatFor,
    formatLocal,
    convert,
  };
})(globalThis);
