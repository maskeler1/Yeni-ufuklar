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
      losses: {},
    };
  }

  // 0.0.0-a25 — Ö44: yıl içinde istikrar defterinin kaynak başına kayıpları
  // (yalnız düşüşler toplanır). Defter 30 gün tutar; bu sayaç yılın
  // tamamını tutar ve karnede en büyük üç kayıp olarak görünür.
  const LOSS_KEY = /^[a-z]{2,16}$/;
  const LOSS_TOP = 3;
  function cleanLosses(raw) {
    const out = {};
    if (!isRecord(raw)) return out;
    for (const [k, v] of Object.entries(raw)) {
      const n = Number(v);
      if (!LOSS_KEY.test(k) || !Number.isFinite(n) || n >= 0) continue;
      out[k] = r2(Math.max(-36500, n));
    }
    return out;
  }
  function topLosses(losses) {
    return Object.entries(cleanLosses(losses))
      .filter(([, v]) => v <= -0.05)
      .sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))
      .slice(0, LOSS_TOP)
      .map(([key, value]) => ({ key, value: r2(value) }));
  }
  function cleanTop(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (e) =>
          isRecord(e) &&
          LOSS_KEY.test(String(e.key)) &&
          Number.isFinite(Number(e.value)) &&
          Number(e.value) < 0,
      )
      .slice(0, LOSS_TOP)
      .map((e) => ({ key: String(e.key), value: r2(Number(e.value)) }));
  }
  // İstikrar defteri her işarette çağırır: `delta` < 0 ise süren yılın
  // kaynak satırına eklenir.
  function noteStability(state, key, delta) {
    if (!isRecord(state) || state.ended) return;
    const d = Number(delta);
    if (!Number.isFinite(d) || d >= 0 || !LOSS_KEY.test(String(key))) return;
    const y = ensure(state);
    if (!isRecord(y.current.losses)) y.current.losses = {};
    const box = y.current.losses;
    box[key] = r2(Math.max(-36500, (Number(box[key]) || 0) + d));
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
              // Eski kayıtta yok: sayaç yüklemeden sonra başlar.
              losses: cleanLosses(cur.losses),
            }
          : freshYear(state),
      reports: Array.isArray(y.reports)
        ? y.reports
            .filter((r) => isRecord(r) && Number.isInteger(r.year))
            .slice(-KEEP)
            .map((r) =>
              r.losses === undefined ? r : { ...r, losses: cleanTop(r.losses) },
            )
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
      losses: topLosses(cur.losses),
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
    LOSS_TOP,
    noteStability,
    topLosses,
  };
})(globalThis);
