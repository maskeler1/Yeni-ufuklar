"use strict";

// Ek özellik — Yıl sonu karnesi.
//
// Her takvim yılının sonunda (oyun 1 Ocak'ta başlar, yıl 365 gün) ülkenin
// yılı özetlenir: büyüme (GSYİH değişimi), yıllık ortalama enflasyon,
// mutluluk (ortalama istikrar), nüfus (doğurganlık ve ortanca yaş değişimi)
// ve hazine. Her alan okul karnesi gibi 1–5 arası not alır (5 pekiyi,
// 4 iyi, 3 orta, 2 geçer, 1 geçmez); genel not ortalamadır. Yıl içinde
// "bu yıl şimdiye kadar" görünümü de vardır. Son 10 karne kayıtta tutulur.
//
// Erişim: globalThis.YeniUfuklarData.yearbook
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const num = (v, fallback = 0) =>
    Number.isFinite(Number(v)) ? Number(v) : fallback;
  const r2 = (v) => Math.round(v * 100) / 100;
  const KEEP = 10;

  // Not eşikleri: değer eşiği geçerse o not (yüksekten düşüğe).
  const GRADES = {
    growth: [4, 2.5, 1, 0], // GSYİH büyümesi %
    inflation: [3, 6, 12, 25], // ortalama enflasyon % (düşük iyi)
    happiness: [75, 60, 45, 30], // ortalama istikrar
    population: [0.05, 0.01, -0.01, -0.05], // doğurganlık değişimi
  };

  function grade(area, value) {
    const steps = GRADES[area];
    if (!Number.isFinite(value)) return null;
    for (let i = 0; i < steps.length; i += 1) {
      const ok = area === "inflation" ? value <= steps[i] : value >= steps[i];
      if (ok) return 5 - i;
    }
    return 1;
  }

  function playerIso(state) {
    return data.war?.isoFor?.(state?.countryId) ?? null;
  }

  function yearOf(state) {
    const y = data.seasons?.dateOf?.(state?.day)?.year;
    if (Number.isFinite(y)) return y;
    return 1 + Math.floor((Math.max(1, num(state?.day, 1)) - 1) / 365);
  }

  function gdpOf(state) {
    return num(data.worldEcon?.countryOf?.(state, playerIso(state))?.gdp, NaN);
  }

  function inflationOf(state) {
    const v = Number(data.currency?.inflationOf?.(state));
    return Number.isFinite(v) ? v : NaN;
  }

  function sample(state) {
    return {
      day: num(state.day, 1),
      money: r2(num(state.money)),
      gdp: gdpOf(state),
      fertility: num(state.society?.fertility, NaN),
      median: num(state.society?.median, NaN),
      mines: num(state.mines?.found),
    };
  }

  function freshYear(state) {
    return {
      year: yearOf(state),
      start: sample(state),
      days: 0,
      stabilitySum: 0,
      inflationSum: 0,
      inflationDays: 0,
      warDays: 0,
      disasters: 0,
    };
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const y = isRecord(state.yearbook) ? state.yearbook : {};
    const cur = isRecord(y.current) ? y.current : null;
    state.yearbook = {
      current:
        cur && Number.isInteger(cur.year) && isRecord(cur.start)
          ? {
              year: cur.year,
              start: { ...cur.start },
              days: Math.max(0, num(cur.days)),
              stabilitySum: num(cur.stabilitySum),
              inflationSum: num(cur.inflationSum),
              inflationDays: Math.max(0, num(cur.inflationDays)),
              warDays: Math.max(0, num(cur.warDays)),
              disasters: Math.max(0, num(cur.disasters)),
            }
          : freshYear(state),
      reports: Array.isArray(y.reports)
        ? y.reports
            .filter((r) => isRecord(r) && Number.isInteger(r.year))
            .slice(-KEEP)
        : [],
    };
    return state;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.yearbook)) normalizeState(state);
    return state.yearbook;
  }

  // Bir yılın (bitmiş ya da süren) karnesini hesaplar.
  function build(state, cur, end) {
    const start = cur.start;
    const growth =
      Number.isFinite(start.gdp) && Number.isFinite(end.gdp) && start.gdp > 0
        ? r2((end.gdp / start.gdp - 1) * 100)
        : null;
    const inflation = cur.inflationDays
      ? r2(cur.inflationSum / cur.inflationDays)
      : null;
    const happiness = cur.days ? r2(cur.stabilitySum / cur.days) : null;
    const fertility =
      Number.isFinite(start.fertility) && Number.isFinite(end.fertility)
        ? r2(end.fertility - start.fertility)
        : null;
    const median =
      Number.isFinite(start.median) && Number.isFinite(end.median)
        ? r2(end.median - start.median)
        : null;
    const grades = {
      growth: grade("growth", growth),
      inflation: grade("inflation", inflation),
      happiness: grade("happiness", happiness),
      population: grade("population", fertility),
    };
    const given = Object.values(grades).filter((g) => g !== null);
    const overall = given.length
      ? Math.round(given.reduce((a, b) => a + b, 0) / given.length)
      : null;
    return {
      year: cur.year,
      fromDay: start.day,
      toDay: end.day,
      days: cur.days,
      growth,
      inflation,
      happiness,
      fertility,
      median,
      fertilityEnd: Number.isFinite(end.fertility) ? r2(end.fertility) : null,
      medianEnd: Number.isFinite(end.median) ? r2(end.median) : null,
      money: r2(end.money - start.money),
      moneyEnd: end.money,
      warDays: cur.warDays,
      disasters: cur.disasters,
      mines: Math.max(0, end.mines - start.mines),
      grades,
      overall,
    };
  }

  // Günlük: önce takvim yılı değiştiyse önceki yılın karnesini kapatır,
  // sonra bugünü süren yıla ekler. advanceDay'de gün arttıktan sonra çağrılır.
  function tickDaily(state, info = {}) {
    if (!isRecord(state) || state.ended) return null;
    const y = ensure(state);
    let report = null;
    const year = yearOf(state);
    if (year > y.current.year) {
      report = build(state, y.current, sample(state));
      y.reports.push(report);
      if (y.reports.length > KEEP) y.reports.splice(0, y.reports.length - KEEP);
      y.current = freshYear(state);
    }
    const cur = y.current;
    cur.days += 1;
    cur.stabilitySum += Math.max(0, Math.min(100, num(state.stability, 50)));
    const infl = inflationOf(state);
    if (Number.isFinite(infl)) {
      cur.inflationSum += infl;
      cur.inflationDays += 1;
    }
    if (data.army?.atWar?.(state)) cur.warDays += 1;
    if (info.domesticDisaster) cur.disasters += 1;
    return { report };
  }

  function snapshot(state) {
    if (!isRecord(state)) return null;
    const y = ensure(state);
    return {
      current: build(state, y.current, sample(state)),
      last: y.reports[y.reports.length - 1] ?? null,
      reports: y.reports.slice(),
    };
  }

  data.yearbook = {
    GRADES,
    KEEP,
    grade,
    yearOf,
    normalizeState,
    ensure,
    tickDaily,
    snapshot,
  };
})(globalThis);
