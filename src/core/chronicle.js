"use strict";

// Oyun kroniği: olayların, kararların ve sonuçların kalıcı günlüğü.
// Kayıt şeması v3 ile birlikte gelir (v1/v2 kayıtları migrate ile
// dönüştürülür); son300 kayıt saklanır, tür/gün filtresiyle okunur.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  // 0.28.0: sınır 300'den 500'e çıktı; dolunca önce eski haber ve sistem
  // satırları silinir, savaş ve kriz gibi önemli kayıtlar daha uzun kalır.
  // Aynı başlık ve metin 30 gün içinde tekrar yazılmaz (ticaret haberi
  // kronikteki satırların %22'siydi).
  const CHRONICLE_LIMIT = 500;
  const MINOR_TYPES = ["haber", "sistem", "ekonomi"];
  const KEEP_RECENT = 120;
  const DEDUPE_DAYS = 30;
  const TYPES = [
    "olay",
    "savas",
    "diplomasi",
    "arastirma",
    "ekonomi",
    "casusluk",
    "hizip",
    "kriz",
    "sistem",
    // FAZ C7-C12 eklenen türler (yoksa "olay"a düşerdi).
    "kultur",
    "isyan",
    "afet",
    "haber",
  ];

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const shortText = (value, maxLength) =>
    typeof value === "string" && value.length <= maxLength;

  function sanitizeEntry(entry, maxDay) {
    if (!isRecord(entry)) return null;
    if (!Number.isInteger(entry.day) || entry.day < 1 || entry.day > maxDay)
      return null;
    if (!shortText(entry.title, 160)) return null;
    const detail = entry.detail === undefined ? "" : entry.detail;
    const result = entry.result === undefined ? "" : entry.result;
    if (!shortText(detail, 500) || !shortText(result, 300)) return null;
    const type = TYPES.includes(entry.type) ? entry.type : "olay";
    return { day: entry.day, type, title: entry.title, detail, result };
  }

  function sanitize(list, day) {
    if (!Array.isArray(list)) return [];
    const maxDay = Number.isInteger(day) ? day : Number.POSITIVE_INFINITY;
    const cleaned = [];
    for (const entry of list) {
      const record = sanitizeEntry(entry, maxDay);
      if (record) cleaned.push(record);
    }
    return cleaned.slice(-CHRONICLE_LIMIT);
  }

  function append(state, entry) {
    if (!isRecord(state)) return false;
    const day = Number.isInteger(state.day) ? state.day : 1;
    const record = sanitizeEntry(
      isRecord(entry) ? { ...entry, day: entry.day ?? day } : entry,
      day,
    );
    if (!record) return false;
    if (!Array.isArray(state.chronicle)) state.chronicle = [];
    const list = state.chronicle;
    for (let i = list.length - 1; i >= Math.max(0, list.length - 40); i -= 1) {
      const prev = list[i];
      if (record.day - prev.day > DEDUPE_DAYS) break;
      if (prev.title === record.title && prev.detail === record.detail)
        return false;
    }
    list.push(record);
    while (list.length > CHRONICLE_LIMIT) {
      const cut = list.length - KEEP_RECENT;
      const minor = list.findIndex(
        (x, i) => i < cut && MINOR_TYPES.includes(x.type),
      );
      list.splice(minor >= 0 ? minor : 0, 1);
    }
    return true;
  }

  // Sistem kaydı (oyun başlangıcı vb.) — nesne anahtarı kalıbı olmadan.
  function logSystem(state, title, detail) {
    return append(state, { type: "sistem", title, detail });
  }

  function valid(list) {
    if (!Array.isArray(list) || list.length > CHRONICLE_LIMIT) return false;
    return list.every(
      (entry) => sanitizeEntry(entry, Number.POSITIVE_INFINITY) !== null,
    );
  }

  // v1/v2 → v3: sürüm yükseltilir, mevcut olay kayıtları kroniğe tohumlanır.
  function migrate(saved) {
    if (!isRecord(saved)) return saved;
    if (saved.version === 1 || saved.version === 2) {
      const seed = Array.isArray(saved.events)
        ? saved.events.map((event) => ({
            day: event?.day,
            type: "olay",
            title: event?.title,
            detail: event?.detail,
            result: "",
          }))
        : [];
      return {
        ...saved,
        version: 3,
        chronicle: sanitize(seed, Number.POSITIVE_INFINITY),
      };
    }
    if (saved.version === 3) {
      return {
        ...saved,
        chronicle: Array.isArray(saved.chronicle)
          ? sanitize(saved.chronicle, Number.POSITIVE_INFINITY)
          : [],
      };
    }
    return saved;
  }

  data.chronicle = {
    TYPES,
    LIMIT: CHRONICLE_LIMIT,
    sanitize,
    append,
    logSystem,
    valid,
    migrate,
  };
})(globalThis);
