"use strict";

// FAZ12 — Günlük/Haftalık meydan okuma: tarihten üretilen sabit senaryo
// (ülke + zorluk + başlangıç düzenlemeleri) ve tarayıcıda saklanan yerel
// en iyi skor. Aynı gün/hafta herkes aynı senaryoyu görür.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const STORAGE_KEY = "yeni-ufuklar-challenge";
  const KINDS = ["daily", "weekly"];

  function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  // ——— deterministik tohum ———
  function hashString(text) {
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function mulberry32(seed) {
    let value = seed >>> 0;
    return function random() {
      value = (value + 0x6d2b79f5) >>> 0;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pad2(number) {
    return String(number).padStart(2, "0");
  }

  function dailyId(now = new Date()) {
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  }

  function weeklyId(now = new Date()) {
    const date = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
    );
    const day = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
    return `${date.getUTCFullYear()}-W${pad2(week)}`;
  }

  function idFor(kind, now) {
    return kind === "weekly" ? weeklyId(now) : dailyId(now);
  }

  // Senaryo: tohumdan sabit seçim — ülke, zorluk, başlangıç düzenlemeleri.
  function scenarioFor(kind, now = new Date()) {
    const random = mulberry32(hashString(`${kind}:${idFor(kind, now)}`));
    const countries = Array.isArray(data.countries) ? data.countries : [];
    const country =
      countries.length > 0
        ? countries[Math.floor(random() * countries.length)]
        : null;
    const difficulties = ["easy", "normal", "hard"];
    const difficulty = difficulties[Math.floor(random() * difficulties.length)];
    const moneySteps = [0, -80, -150, 100];
    const moneyMod = moneySteps[Math.floor(random() * moneySteps.length)];
    const stabilitySteps = [-8, -4, 0, 5];
    const stabilityMod =
      stabilitySteps[Math.floor(random() * stabilitySteps.length)];
    return {
      countryId: country ? country.id : "turkiye",
      difficulty,
      moneyMod,
      stabilityMod,
    };
  }

  function current(kind, now = new Date()) {
    const safeKind = KINDS.includes(kind) ? kind : "daily";
    return {
      kind: safeKind,
      id: idFor(safeKind, now),
      scenario: scenarioFor(safeKind, now),
    };
  }

  // ——— yerel skor deposu (saf çekirdek + ince depolama kabuğu) ———
  function parseStore(raw) {
    if (typeof raw !== "string" || !raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return isRecord(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function betterScore(store, kind, id, score) {
    if (!KINDS.includes(kind) || typeof id !== "string" || !id) return false;
    if (!Number.isFinite(score) || score < 0) return false;
    const entry = isRecord(store[kind]) ? store[kind] : null;
    if (entry && entry.id === id && Number(entry.score) >= score) return false;
    store[kind] = { id, score: Math.round(score) };
    return true;
  }

  function bestFor(store, kind, id) {
    if (!KINDS.includes(kind)) return null;
    const entry = isRecord(store[kind]) ? store[kind] : null;
    if (!entry || entry.id !== id || !Number.isFinite(Number(entry.score)))
      return null;
    return Number(entry.score);
  }

  function readStore() {
    try {
      return parseStore(globalThis.localStorage?.getItem(STORAGE_KEY));
    } catch {
      return {};
    }
  }

  function writeStore(store) {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      /* depolama kapalıysa sessizce geç */
    }
  }

  function submit(kind, id, score) {
    const store = readStore();
    if (!betterScore(store, kind, id, score)) return false;
    writeStore(store);
    return true;
  }

  function getBest(kind, now = new Date()) {
    return bestFor(readStore(), kind, idFor(kind, now));
  }

  data.challenge = {
    STORAGE_KEY,
    KINDS,
    hashString,
    mulberry32,
    dailyId,
    weeklyId,
    idFor,
    scenarioFor,
    current,
    parseStore,
    betterScore,
    bestFor,
    submit,
    getBest,
  };
})(globalThis);
