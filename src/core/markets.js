"use strict";

// 1. AŞAMA — PİYASALAR: altın, gümüş, dolar endeksi ve euro/dolar.
//
// Fiyatlar her gün küçük rastgele hareketlerle oynar ve uzun vadede başlangıç
// seviyesine doğru çekilir. Bir ülke başka bir ülkeye saldırınca, büyük bir
// kriz ya da afet olunca "güvenli liman" tepkisi verir: altın ve gümüş
// yükselir, dolar güçlenir, savaşta Avrupa varsa euro zayıflar.
//
// Başlangıç verisi (oyun başında): altın ve gümüş meltvalue.com,
// 17 Aralık 2026 kapanışı (altın 3.694,52 $/ons, gümüş 43,42 $/ons);
// euro/dolar ECB 14 Aralık 2026 referans kurundan (1 $ = 0,9299 €).
// Dolar endeksi 100'den başlayan oyun içi bir göstergedir.
//
// Erişim: globalThis.YeniUfuklarData.markets
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const SOURCE = {
    metals: "meltvalue.com, 17 Aralık 2026 kapanışı",
    fx: "ECB referans kurları, 14 Aralık 2026",
  };
  const ASSETS = {
    gold: { base: 3694.52, vol: 0.009, min: 1500, max: 12000 },
    silver: { base: 43.42, vol: 0.016, min: 12, max: 200 },
    usdIndex: { base: 100, vol: 0.0035, min: 70, max: 140 },
    eurusd: { base: 1 / 0.9299, vol: 0.004, min: 0.7, max: 1.6 },
  };
  const REVERSION = 0.01; // günlük başlangıca çekilme payı
  const HISTORY_LIMIT = 30;

  // Şok tepkileri (oran, güç 1 için). Savaşta Avrupa ülkesi varsa euro
  // ayrıca zayıflar.
  const SHOCKS = {
    war: { gold: 0.04, silver: 0.03, usdIndex: 0.012, eurusd: -0.01 },
    attack: { gold: 0.015, silver: 0.01, usdIndex: 0.004, eurusd: -0.003 },
    crisis: { gold: 0.02, silver: -0.005, usdIndex: 0.006, eurusd: -0.004 },
    disaster: { gold: 0.006, silver: 0.002, usdIndex: 0.002, eurusd: 0 },
    peace: { gold: -0.015, silver: -0.005, usdIndex: -0.004, eurusd: 0.004 },
  };
  const EUROPE_EXTRA = -0.015;
  const EUROPE = new Set([
    "DEU",
    "FRA",
    "ITA",
    "ESP",
    "NLD",
    "BEL",
    "AUT",
    "POL",
    "PRT",
    "GRC",
    "IRL",
    "FIN",
    "SWE",
    "DNK",
    "CZE",
    "HUN",
    "ROU",
    "BGR",
    "HRV",
    "SVK",
    "SVN",
    "LTU",
    "LVA",
    "EST",
    "LUX",
    "almanya",
  ]);

  // Dünyada arada bir çıkan bölgesel çatışmalar (oyuncu dışı). Ortalama
  // 60 günde bir; piyasaları oynatır ve haberlere düşer.
  const CONFLICT_CHANCE = 1 / 60;
  const CONFLICT_PAIRS = [
    [
      "RUS",
      "UKR",
      { tr: "Rusya", en: "Russia" },
      { tr: "Ukrayna", en: "Ukraine" },
    ],
    ["ISR", "IRN", { tr: "İsrail", en: "Israel" }, { tr: "İran", en: "Iran" }],
    [
      "IND",
      "PAK",
      { tr: "Hindistan", en: "India" },
      { tr: "Pakistan", en: "Pakistan" },
    ],
    ["CHN", "TWN", { tr: "Çin", en: "China" }, { tr: "Tayvan", en: "Taiwan" }],
    [
      "ARM",
      "AZE",
      { tr: "Ermenistan", en: "Armenia" },
      { tr: "Azerbaycan", en: "Azerbaijan" },
    ],
    [
      "SRB",
      "XKX",
      { tr: "Sırbistan", en: "Serbia" },
      { tr: "Kosova", en: "Kosovo" },
    ],
  ];

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const rngOf = (rng) => (typeof rng === "function" ? rng : Math.random);
  const r4 = (v) => Math.round(v * 10000) / 10000;

  function fresh() {
    const prices = {};
    for (const [id, asset] of Object.entries(ASSETS)) prices[id] = asset.base;
    return {
      prices,
      prev: { ...prices },
      history: [],
      lastConflictDay: 0,
      lastShock: null,
    };
  }

  function normalizeState(state) {
    if (!isRecord(state)) return null;
    const src = isRecord(state.markets) ? state.markets : {};
    const base = fresh();
    const clean = (book) => {
      const out = {};
      for (const [id, asset] of Object.entries(ASSETS)) {
        const value = Number(book?.[id]);
        out[id] = Number.isFinite(value)
          ? clamp(value, asset.min, asset.max)
          : asset.base;
      }
      return out;
    };
    const history = Array.isArray(src.history)
      ? src.history
          .filter((e) => isRecord(e) && Number.isInteger(e.day))
          .slice(-HISTORY_LIMIT)
          .map((e) => ({ day: e.day, ...clean(e) }))
      : base.history;
    state.markets = {
      prices: clean(src.prices),
      prev: clean(src.prev ?? src.prices),
      history,
      lastConflictDay: Number.isInteger(src.lastConflictDay)
        ? src.lastConflictDay
        : 0,
      // 0.0.0-a3 — eski kayıtta yok: null.
      lastShock: cleanShock(src.lastShock),
    };
    return state.markets;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.markets) || !isRecord(state.markets.prices))
      return normalizeState(state);
    return state.markets;
  }

  function price(state, id) {
    const m = state?.markets;
    const value = Number(m?.prices?.[id]);
    return Number.isFinite(value) ? value : (ASSETS[id]?.base ?? NaN);
  }

  function move(m, id, ratio) {
    const asset = ASSETS[id];
    m.prices[id] = r4(clamp(m.prices[id] * (1 + ratio), asset.min, asset.max));
  }

  // 0.0.0-a3 — Ö55: piyasa kartı son şokun nedenini yazar. Yalnız altını
  // en az bu kadar oynatan şok kaydedilir (savaşın günlük küçük etkisi
  // son şokun üstüne yazılmaz).
  const SHOCK_NOTE_MIN = 0.004;
  const METALS = new Set(["gold", "silver"]);

  // kind: war | attack | crisis | disaster | peace; power ölçek (1 = tam).
  // countries: olaya karışan ülkeler (ISO kodu ya da oyun kimliği).
  // names: isteğe bağlı { tr, en } adları (dünya çatışmaları).
  // metals: false → altın ve gümüş oynamaz (0.0.0-a3 — oyuncunun kendi
  // savaş ilanı ve akını; V14: altınla ilan hilesi kapanır).
  function shock(state, kind, options = {}) {
    const m = ensure(state);
    const table = SHOCKS[kind];
    if (!m || !table) return null;
    const power = clamp(Number(options.power ?? 1) || 1, 0, 3);
    const countries = Array.isArray(options.countries) ? options.countries : [];
    const europe = countries.some((c) => EUROPE.has(c));
    const metals = options.metals !== false;
    const before = { ...m.prices };
    for (const [id, ratio] of Object.entries(table)) {
      if (!metals && METALS.has(id)) continue;
      const extra =
        id === "eurusd" && europe && kind !== "peace" ? EUROPE_EXTRA : 0;
      move(m, id, (ratio + extra) * power);
    }
    const change = {};
    for (const id of Object.keys(ASSETS))
      change[id] = before[id] ? m.prices[id] / before[id] - 1 : 0;
    if (Math.abs(change.gold) >= SHOCK_NOTE_MIN) {
      const names = Array.isArray(options.names)
        ? options.names.filter(isRecord).slice(0, 2).map(cleanName)
        : null;
      m.lastShock = {
        day: Number.isInteger(state.day) ? state.day : 0,
        kind,
        gold: r4(change.gold),
        countries: [
          ...new Set(
            countries.filter((c) => typeof c === "string" && c).map(String),
          ),
        ].slice(0, 4),
        ...(names && names.length ? { names } : {}),
      };
    }
    return { kind, change };
  }

  const cleanName = (n) => ({
    tr: String(n.tr ?? "").slice(0, 40),
    en: String(n.en ?? n.tr ?? "").slice(0, 40),
  });

  // Kayıttan gelen son şok: biçimi bozuksa düşer.
  function cleanShock(raw) {
    if (!isRecord(raw) || !Object.hasOwn(SHOCKS, raw.kind)) return null;
    const day = Number(raw.day);
    const gold = Number(raw.gold);
    if (!Number.isInteger(day) || day < 0 || !Number.isFinite(gold))
      return null;
    const out = {
      day,
      kind: raw.kind,
      gold: clamp(gold, -1, 1),
      countries: Array.isArray(raw.countries)
        ? raw.countries
            .filter((c) => typeof c === "string" && c.length <= 40)
            .slice(0, 4)
        : [],
    };
    if (Array.isArray(raw.names)) {
      const names = raw.names.filter(isRecord).slice(0, 2).map(cleanName);
      if (names.length) out.names = names;
    }
    return out;
  }

  // Günlük hareket; arada bir dünyada çatışma çıkar ve şok uygulanır.
  function tickDaily(state, rng) {
    const m = ensure(state);
    if (!m) return null;
    const rnd = rngOf(rng);
    m.prev = { ...m.prices };
    for (const [id, asset] of Object.entries(ASSETS)) {
      const noise = (rnd() + rnd() + rnd() - 1.5) * asset.vol * 1.4;
      const pull = ((asset.base - m.prices[id]) / asset.base) * REVERSION;
      move(m, id, noise + pull);
    }
    let conflict = null;
    const day = Number.isInteger(state.day) ? state.day : 0;
    if (day - m.lastConflictDay >= 20 && rnd() < CONFLICT_CHANCE) {
      const pair =
        CONFLICT_PAIRS[
          Math.floor(rnd() * CONFLICT_PAIRS.length) % CONFLICT_PAIRS.length
        ];
      m.lastConflictDay = day;
      const result = shock(state, "war", {
        power: 0.6,
        countries: [pair[0], pair[1]],
        names: [pair[2], pair[3]],
      });
      // Çatışan ülkelerin ekonomisi de sarsılır (dünya ekonomisi tablosu).
      data.worldEcon?.applyShock?.(state, pair[0], "war", -30, day);
      data.worldEcon?.applyShock?.(state, pair[1], "war", -40, day);
      conflict = {
        a: pair[2],
        b: pair[3],
        isoA: pair[0],
        isoB: pair[1],
        change: result?.change,
      };
    }
    m.history.push({ day, ...m.prices });
    if (m.history.length > HISTORY_LIMIT)
      m.history.splice(0, m.history.length - HISTORY_LIMIT);
    return { conflict };
  }

  function dayChange(state, id) {
    const m = state?.markets;
    const now = Number(m?.prices?.[id]);
    const prev = Number(m?.prev?.[id]);
    return Number.isFinite(now) && prev > 0 ? now / prev - 1 : 0;
  }

  function monthChange(state, id) {
    const m = state?.markets;
    const first = m?.history?.[0]?.[id];
    const now = Number(m?.prices?.[id]);
    return Number.isFinite(now) && first > 0 ? now / first - 1 : 0;
  }

  data.markets = {
    SOURCE,
    ASSETS,
    SHOCKS,
    HISTORY_LIMIT,
    CONFLICT_PAIRS,
    normalizeState,
    ensure,
    price,
    shock,
    SHOCK_NOTE_MIN,
    tickDaily,
    dayChange,
    monthChange,
  };
})(globalThis);
