"use strict";

// FAZ2 — Proaktif uyarı sistemi: eşik tabanlı bildirimler (hazine,
// istikrar, enflasyon, savaş riski), tür bazlı susturma (localStorage) ve
// oturum içi geçmiş. Oyunu durdurmaz; yalnız toast + köşe paneli.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const TYPES = ["hazine", "istikrar", "enflasyon", "savas", "meclis"];
  // 0.81.0 — Ö42: meclis desteği bu eşiğe inince uyarır (yasa ve vergi
  // %50'nin altında geçmez; kural 2).
  const SUPPORT_ALARM = 55;
  const COOLDOWN_DAYS = 10;
  const HISTORY_LIMIT = 50;
  const STORAGE_KEY = "yeni-ufuklar-alert-mutes";

  let history = [];
  const lastFired = {};

  function loadMutes() {
    try {
      const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(
        Array.isArray(parsed)
          ? parsed.filter((type) => TYPES.includes(type))
          : [],
      );
    } catch {
      return new Set();
    }
  }
  const mutes = loadMutes();

  // Oyuncu ülkesinin yıllık enflasyonu (merkez bankası basımı dahil).
  function inflationOf(state) {
    const value = Number(
      data.currency?.inflationOf
        ? data.currency.inflationOf(state)
        : state?.inflation,
    );
    return Number.isFinite(value) ? value : 0;
  }

  function isMuted(type) {
    return mutes.has(type);
  }

  function setMuted(type, muted) {
    if (!TYPES.includes(type)) return false;
    if (muted) mutes.add(type);
    else mutes.delete(type);
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify([...mutes]));
    } catch {
      // Depolama yoksa oturum içi kalır.
    }
    return true;
  }

  // " (≈1,5 günlük gider)": hazinenin kaç günlük gidere yettiği.
  function expenseDaysText(state, t) {
    const daily = Number(data.centralBank?.dailyExpense?.(state)) || 0;
    if (!(daily > 0)) return "";
    const days = Math.max(0, Number(state.money) || 0) / daily;
    const lang = data.i18n?.getLang?.() === "en" ? "en-US" : "tr-TR";
    const n = new Intl.NumberFormat(lang, {
      maximumFractionDigits: days < 10 ? 1 : 0,
    }).format(days);
    return t("alerts.expenseDays").replace("{d}", n);
  }

  function rulesFor(state) {
    const i18n = data.i18n;
    const t = (key) => (i18n ? i18n.t(key) : key);
    const support = Number(data.politics?.parliamentSupport?.(state));
    const pass = data.politics?.PARLIAMENT_PASS ?? 50;
    const hasSupport = Number.isFinite(support);
    return [
      {
        type: "hazine",
        // 0.0.0-a13 — madde 85: hazine 3 günlük giderin altına inince (en az
        // eski 100 birim eşiği).
        hit:
          state.money <
          (data.centralBank?.lowTreasuryLine?.(state, 100) ?? 100),
        // 0.24.0 — tutar ülkenin parasıyla ("₺412 milyon"), birim değil.
        // 0.0.0-a13 — yanında kaç günlük gidere yettiği de yazar.
        param: `${
          data.currency?.format?.(
            state,
            Math.max(0, Number(state.money) || 0),
          ) ?? Math.max(0, Math.round(state.money))
        }${expenseDaysText(state, t)}`,
      },
      {
        type: "istikrar",
        hit: state.stability <= 35,
        param: Math.round(state.stability),
      },
      {
        // Enerji kaynağı kalktı; yerine merkez bankası enflasyonu izlenir.
        type: "enflasyon",
        hit: inflationOf(state) >= 50,
        param: Math.round(inflationOf(state)),
      },
      {
        type: "savas",
        hit:
          Array.isArray(state.rivals) &&
          state.rivals.some(
            (r) =>
              r.stance === "aggressive" &&
              Number(r.power) > (state.power + state.industry) * 1.5,
          ),
        param: null,
      },
      {
        // Kaç puan daha düşerse kapı kapanır; altındaysa ayrı metin.
        type: "meclis",
        hit: hasSupport && support <= SUPPORT_ALARM,
        param: hasSupport ? support : null,
        key: hasSupport && support < pass ? "meclisLow" : "meclis",
        extra: hasSupport ? Math.max(1, support - pass + 1) : null,
      },
    ].map(({ key, extra, ...rule }) => ({
      ...rule,
      text: t(`alerts.${key ?? rule.type}`)
        .replace("{n}", String(rule.param ?? ""))
        .replace("{k}", String(extra ?? "")),
    }));
  }

  function check(state) {
    if (!state || state.ended || !Number.isInteger(state.day)) return [];
    const fired = [];
    for (const rule of rulesFor(state)) {
      if (!rule.hit || isMuted(rule.type)) continue;
      const last = lastFired[rule.type];
      if (last !== undefined && state.day - last < COOLDOWN_DAYS) continue;
      lastFired[rule.type] = state.day;
      const entry = { day: state.day, type: rule.type, param: rule.param };
      history.push(entry);
      if (history.length > HISTORY_LIMIT)
        history.splice(0, history.length - HISTORY_LIMIT);
      fired.push({ ...entry, text: rule.text });
    }
    return fired;
  }

  function getHistory() {
    return history.slice();
  }

  function clearHistory() {
    history = [];
  }

  data.alerts = {
    TYPES,
    SUPPORT_ALARM,
    COOLDOWN_DAYS,
    HISTORY_LIMIT,
    check,
    getHistory,
    clearHistory,
    isMuted,
    setMuted,
  };
})(globalThis);
