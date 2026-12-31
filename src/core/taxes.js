"use strict";

// FAZ B1 — Vergi sistemi: sekiz vergi türü, her biri için ayrı oran,
// ekonomik etki modeli (gelir, alım gücü, şirket maliyeti, enflasyon,
// işsizlik, yatırım, büyüme), onay öncesi önizleme, onay sonrası
// uygulama ve vergi politikası geçmişi.
//
// Tasarım notları:
// - Oranlar "taban oran" (baseline) civarında sapma üretir; sapma0 ise
//   hiçbir gösterge ve gelir çarpanı değişmez (mevcut denge korunur).
// - Laffer yumuşatması: çok yüksek oranlar tahsilat verimini düşürür,
//   böylece sınırsız artırma geliri sonsuz yapmaz.
// - Gösterge değerleri ±50 aralığında kırpılır; oyun etkileri
//   advance() içinde uygulanır.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const DEFAULT_RATES = {
    kdv: 20,
    gelir: 20,
    kurumlar: 20,
    tuketim: 10,
    ithalat: 15,
    ihracat: 5,
    gumruk: 10,
    emlak: 10,
  };

  // revenue: gelir ağırlığı; effects: taban orandan +10 puan sapmanın
  // gösterge etkisi (işaret: artış yönü).
  const TAXES = [
    {
      id: "kdv",
      revenue: 1.4,
      effects: {
        purchasingPower: -0.6,
        companyCost: 0.1,
        inflation: 0.7,
        unemployment: 0.1,
        investment: -0.2,
        growth: -0.3,
      },
    },
    {
      id: "gelir",
      revenue: 1.2,
      effects: {
        purchasingPower: -0.5,
        companyCost: 0.1,
        inflation: 0.1,
        unemployment: 0,
        investment: -0.2,
        growth: -0.2,
      },
    },
    {
      id: "kurumlar",
      revenue: 1.0,
      effects: {
        purchasingPower: 0,
        companyCost: 0.7,
        inflation: 0.2,
        unemployment: 0.4,
        investment: -0.8,
        growth: -0.6,
      },
    },
    {
      id: "tuketim",
      revenue: 0.7,
      effects: {
        purchasingPower: -0.5,
        companyCost: 0,
        inflation: 0.5,
        unemployment: 0,
        investment: -0.3,
        growth: -0.2,
      },
    },
    {
      id: "ithalat",
      revenue: 0.6,
      effects: {
        purchasingPower: -0.3,
        companyCost: 0.4,
        inflation: 0.4,
        unemployment: -0.2,
        investment: -0.2,
        growth: -0.1,
      },
    },
    {
      id: "ihracat",
      revenue: 0.4,
      effects: {
        purchasingPower: 0,
        companyCost: -0.3,
        inflation: 0,
        unemployment: 0.2,
        investment: -0.4,
        growth: -0.3,
      },
    },
    {
      id: "gumruk",
      revenue: 0.5,
      effects: {
        purchasingPower: -0.2,
        companyCost: 0.3,
        inflation: 0.3,
        unemployment: -0.1,
        investment: -0.1,
        growth: -0.1,
      },
    },
    {
      id: "emlak",
      revenue: 0.5,
      effects: {
        purchasingPower: -0.3,
        companyCost: 0.5,
        inflation: 0.2,
        unemployment: 0,
        investment: -0.4,
        growth: -0.3,
      },
    },
  ];

  // Taban oranlar DEFAULT_RATES ile hizalanır (referans/normalizasyon).
  for (const tax of TAXES) tax.rate = DEFAULT_RATES[tax.id];

  const INDICATORS = [
    "purchasingPower",
    "companyCost",
    "inflation",
    "unemployment",
    "investment",
    "growth",
  ];

  const RATE_MIN = 0;
  const RATE_MAX = 40;
  const EFFECT_SCALE = 10; //10 puan sapma → katsayı kadar gösterge etkisi
  // 0.46.0 — vergileri en üste çekmek bedava değil: Laffer 30'da başlar ve
  // daha dik iner; taban oranın üstündeki ortalama yük her gün istikrarı
  // düşürür (BURDEN_STABILITY × ortalama sapma). Sekiz oranın hepsini en
  // üste çekmek geliri 2,5 katına çıkarıyor, istikrar 30 günde yalnız
  // 8 puan düşüyordu.
  const LAFFER_START = 30; // bu oranın üstünde tahsilat verimi düşer
  const LAFFER_STEP = 0.03;
  const BURDEN_STABILITY = 0.02;
  const INDICATOR_CAP = 50;
  const HISTORY_LIMIT = 40;

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const t = (key) => (data.i18n ? data.i18n.t(key) : key);
  const round1 = (value) => Math.round(value * 10) / 10;

  function clampRate(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    return Math.round(clamp(num, RATE_MIN, RATE_MAX));
  }

  function defaultRates() {
    return { ...DEFAULT_RATES };
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const source = isRecord(state.taxRates) ? state.taxRates : {};
    const rates = {};
    for (const tax of TAXES) {
      const value = source[tax.id];
      rates[tax.id] =
        value === undefined || value === null
          ? DEFAULT_RATES[tax.id]
          : clampRate(value);
    }
    state.taxRates = rates;
    if (!Array.isArray(state.taxHistory)) state.taxHistory = [];
    return state;
  }

  // Taban orandan sapmayı10 puanlık birimlere böler.
  function deviation(rates, tax) {
    const current = isRecord(rates) ? Number(rates[tax.id]) : NaN;
    const base = Number.isFinite(current) ? current : DEFAULT_RATES[tax.id];
    return (base - tax.rate) / EFFECT_SCALE;
  }

  // Gösterge değerleri:0 = taban oran dengesi.
  function indicators(rates) {
    const out = {};
    for (const key of INDICATORS) out[key] = 0;
    for (const tax of TAXES) {
      const delta = deviation(rates, tax);
      if (delta === 0) continue;
      for (const [key, weight] of Object.entries(tax.effects))
        out[key] += weight * delta;
    }
    for (const key of INDICATORS)
      out[key] = round1(clamp(out[key], -INDICATOR_CAP, INDICATOR_CAP));
    return out;
  }

  // 0.0.0-a11 — madde 24: vergi göstergesindeki "Enflasyon" gerçek
  // enflasyona katılır. Gösterge puanının %35'i, en çok ±1 puan: KDV ve ÖTV
  // %40 (gösterge +2,9) yıllık enflasyonu 1 puan artırır, indirim aynı
  // ölçüde düşürür. Eskiden gösterge yalnız günlük para ve istikrara giriyor,
  // gerçek enflasyon 60 günde hiç değişmiyordu.
  const TAX_INFLATION_SHARE = 0.35;
  const TAX_INFLATION_CAP = 1;
  function inflationPressure(rates) {
    const v = indicators(rates).inflation * TAX_INFLATION_SHARE;
    const capped = clamp(v, -TAX_INFLATION_CAP, TAX_INFLATION_CAP);
    return Math.round(capped * 100) / 100;
  }

  // Laffer yumuşatması: LAFFER_START üstü her puan için verim düşer.
  function laffer(rate) {
    if (rate <= LAFFER_START) return 1;
    return Math.max(0.15, 1 - (rate - LAFFER_START) * LAFFER_STEP);
  }

  // Taban oranlarda1.0 döner (mevcut gelir dengesi korunur).
  function revenueMultiplier(rates) {
    let sum = 0;
    let base = 0;
    for (const tax of TAXES) {
      const rate = isRecord(rates) ? Number(rates[tax.id]) : NaN;
      const current = Number.isFinite(rate) ? rate : DEFAULT_RATES[tax.id];
      sum += Math.max(0, current) * tax.revenue * laffer(current);
      base += tax.rate * tax.revenue * laffer(tax.rate);
    }
    return base > 0 ? sum / base : 1;
  }

  // Oyun tarafı çarpan (ratesFor içinde kullanılır).
  function incomeMultiplier(state) {
    if (!isRecord(state)) return 1;
    normalizeState(state);
    return revenueMultiplier(state.taxRates);
  }

  // Günlük/aylık/yıllık gelir tahmini (vergi gelirinin toplam içindeki
  // payı ekonomi büyüklüğüyle ölçeklenir).
  // 0.59.0 — oyun yüklüyken (core.js) gerçek gelir hesabı kullanılır: aynı
  // ratesFor, yalnız vergi oranları taslakla değişir. Eskiden ayrı bir
  // formül araştırma, hizip, tempo ve politika çarpanlarını bilmiyordu ve
  // gelir ×2,6 düşük görünüyordu. Yedek formül yalnız oyun dışı kullanım
  // (birim testleri) içindir.
  function incomeEstimate(state, rates) {
    if (!isRecord(state)) return { daily: 0, monthly: 0, yearly: 0 };
    const real = data.taxes?.realIncome;
    let daily;
    if (typeof real === "function") {
      const value = Number(real(state, rates ?? state.taxRates));
      daily = Math.max(0, Math.round(Number.isFinite(value) ? value : 0));
    } else {
      const population = Number(state.population) || 1_000_000;
      const industry = Number(state.industry) || 0;
      const base = 18 + industry * 6 + population / 250_000;
      const multiplier = revenueMultiplier(rates ?? state.taxRates);
      daily = Math.max(0, Math.round(base * multiplier * 4));
    }
    return {
      daily,
      monthly: daily * 30,
      yearly: daily * 365,
    };
  }

  // Oran değişikliğinin önizlemesi: yeni gelir + gösterge farkları.
  function preview(state, nextRates) {
    normalizeState(state);
    const currentRates = state.taxRates;
    const proposed = { ...currentRates };
    if (isRecord(nextRates)) {
      for (const tax of TAXES)
        if (nextRates[tax.id] !== undefined)
          proposed[tax.id] = clampRate(nextRates[tax.id]);
    }
    const before = incomeEstimate(state, currentRates);
    const after = incomeEstimate(state, proposed);
    const indBefore = indicators(currentRates);
    const indAfter = indicators(proposed);
    const deltas = {};
    for (const key of INDICATORS)
      deltas[key] = round1(indAfter[key] - indBefore[key]);
    return {
      rates: proposed,
      before,
      after,
      dailyDelta: after.daily - before.daily,
      monthlyDelta: after.monthly - before.monthly,
      yearlyDelta: after.yearly - before.yearly,
      deltas,
      indicators: indAfter,
      changed: TAXES.some((tax) => proposed[tax.id] !== currentRates[tax.id]),
    };
  }

  // Onay sonrası uygulama + geçmiş kaydı.
  function apply(state, nextRates) {
    if (!isRecord(state)) return { ok: false, error: "state" };
    if (state.ended) return { ok: false, error: t("taxrate.errEnded") };
    normalizeState(state);
    const result = preview(state, nextRates);
    if (!result.changed) return { ok: false, error: t("taxrate.errNoChange") };
    // 0.39.0 — vergi değişikliği de meclisten geçer.
    const vote = data.politics?.gate?.(state);
    if (vote && !vote.ok)
      return {
        ok: false,
        error: t("taxrate.errParliament").replace(
          "{s}",
          String(vote.support ?? 0),
        ),
      };
    const changes = [];
    for (const tax of TAXES) {
      const from = state.taxRates[tax.id];
      const to = result.rates[tax.id];
      if (from !== to) changes.push({ id: tax.id, from, to });
    }
    state.taxRates = result.rates;
    state.taxHistory.unshift({
      day: Number.isInteger(state.day) ? state.day : 0,
      changes,
      dailyDelta: result.dailyDelta,
    });
    if (state.taxHistory.length > HISTORY_LIMIT)
      state.taxHistory.length = HISTORY_LIMIT;
    return {
      ok: true,
      changes,
      dailyDelta: result.dailyDelta,
      toast: t("taxrate.applied").replace("{n}", String(changes.length)),
    };
  }

  // Taban oranların üstündeki ortalama sapma (puan; altındakiler sayılmaz).
  function burden(rates) {
    let sum = 0;
    for (const tax of TAXES) {
      const rate = isRecord(rates) ? Number(rates[tax.id]) : NaN;
      if (Number.isFinite(rate)) sum += Math.max(0, rate - tax.rate);
    }
    return sum / TAXES.length;
  }

  function dailyImpact(ind, rates) {
    return {
      money: ind.growth * 0.4 - ind.inflation * 0.25,
      stability:
        -ind.unemployment * 0.08 -
        ind.inflation * 0.04 +
        ind.growth * 0.04 -
        burden(rates) * BURDEN_STABILITY,
    };
  }

  // Günlük oyun etkileri: enflasyon/inflasyon geliri eritir, işsizlik
  // istikrarı düşürür, büyüme gelir ve istikrarı destekler, ağır vergi
  // yükü istikrarı aşındırır.
  function advanceImpact(state) {
    if (!isRecord(state)) return { money: 0, stability: 0 };
    normalizeState(state);
    const ind = indicators(state.taxRates);
    const fx = dailyImpact(ind, state.taxRates);
    // 0.61.0 — göstergelerin para etkisi gelirle büyür (eskiden −1…−4 birim).
    const scale = data.config?.costScale?.(state) ?? 1;
    // 0.59.0 — istikrar yuvarlanmadan uygulanır (yalnız kayan nokta
    // gürültüsü atılır). Eskiden 0,1'e yuvarlanıyordu: günde −0,05'ten küçük
    // kayıp sıfır oluyor, neden-sonuç satırındaki "ayda" sayısı tutmuyordu.
    return {
      money: Math.round(fx.money * scale),
      stability: Math.round(fx.stability * 10000) / 10000,
    };
  }

  // 0.41.0 — neden-sonuç görünümü (B12): taslak oranların zincirleme
  // etkisi. Oran → gelir; oran → göstergeler → günlük ek gelir/gider ve
  // istikrar; meclis desteği geçer mi.
  function causeEffect(state, nextRates) {
    if (!isRecord(state)) return null;
    normalizeState(state);
    const p = preview(state, nextRates);
    const now = indicators(state.taxRates);
    const next = indicators(p.rates);
    const a = dailyImpact(now, state.taxRates);
    const b = dailyImpact(next, p.rates);
    const vote = data.politics?.gate?.(state) ?? { ok: true };
    // 0.64.0 — B20, Mehmet'in 1. kararı: indirim meclis kuralında kalır,
    // önizleme önceden uyarır. Bu oranların günlük istikrar etkisi meclis
    // desteğini (istikrarın çeyreği kadar) aşındırırsa destek kaç günde
    // %50'nin altına iner? Bir yıldan uzunsa ya da aşınma yoksa null.
    const support = data.politics?.parliamentSupport?.(state) ?? null;
    const pass = data.politics?.PARLIAMENT_PASS ?? 50;
    let supportDropDays = null;
    if (Number.isFinite(support) && support >= pass && b.stability < 0) {
      const perDay = 0.25 * -b.stability;
      const days = Math.ceil((support - pass + 0.5) / perDay);
      if (days <= 365) supportDropDays = days;
    }
    return {
      supportDropDays,
      changed: p.changed,
      dailyDelta: p.dailyDelta,
      deltas: p.deltas,
      impactMoney: Math.round(
        (b.money - a.money) * (data.config?.costScale?.(state) ?? 1),
      ),
      impactStability: round1((b.stability - a.stability) * 30),
      passes: vote.ok,
      support: data.politics?.parliamentSupport?.(state) ?? null,
    };
  }

  data.taxes = {
    causeEffect,
    inflationPressure,
    TAX_INFLATION_CAP,
    TAXES,
    INDICATORS,
    DEFAULT_RATES,
    RATE_MIN,
    RATE_MAX,
    defaultRates,
    normalizeState,
    indicators,
    revenueMultiplier,
    incomeMultiplier,
    incomeEstimate,
    preview,
    apply,
    advanceImpact,
    burden,
    clampRate,
  };
})(globalThis);
