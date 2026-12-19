"use strict";

// FAZ C10 — Sınırsız otomatik gün: günlük sözleşme, haber yuvası (C12) ve
// onay bekleyen karar envanteri.
//
// Gün seçimi YOKTUR: oyun1. günden başlar ve zaman kendiliğinden akar
// (1×/2× + duraklat). Bu modül:
//   1) Her gün çalışması gereken sistemlerin sıralı listesini TANIMLAR
//      (advanceDay bunları sırayla çağırır; testler sözleşmeyi doğrular).
//   2) `tick(state)` — gün sonu yuvası: C12'de eklenecek dünya haberleri
//      buradan çağrılır (`data.news`); modül yoksa sessizce atlanır.
//   3) `pendingDecisions(state)` — onay bekleyen kararları listeler.
//      Bekleyen karar ZAMANI DURDURMAZ; yalnız etkisi uygulanmaz.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  // Günlük sistemlerin sırası — advanceDay bu sırayla ilerler.
  const SYSTEMS = [
    { id: "ekonomi", note: "vergi, KDV, gelir vergisi, dünya ekonomisi" },
    { id: "askeriye", note: "ordu bakımı,167 ülkenin kuvvet değişimi" },
    { id: "bakanlik", note: "bakan performansı, öneri üretimi" },
    { id: "diplomasi", note: "ilişki sürüklemesi, seviye döngüsü" },
    { id: "savas", note: "savaş turu: kayıp, maliyet, moral, cephe" },
    { id: "isyan", note: "protesto tetikleme ve günlük kötüleşme" },
    { id: "afet", note: "afet tetikleme ve yeniden yapılanma" },
    { id: "ai", note: "rakip ülkelerin günlük hamleleri" },
    { id: "haber", note: "dünya haberleri (FAZ C12 yuvası)" },
  ];

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);

  // ------------------------------------------------------------ GÜN SONU YUVASI
  // Her günün sonunda çağrılır. Bugün var olan sistemler buraya eklenir;
  // C12'de `data.news.tick(state)` eklenecek — arayüz şimdiden hazır.
  function tick(state) {
    if (!isRecord(state) || state.ended) return null;
    const ran = [];
    const news = data.news;
    if (news && typeof news.tick === "function") {
      const outcome = news.tick(state);
      if (outcome) ran.push("haber");
      return { ran, news: outcome };
    }
    // Haber modülü henüz yok (FAZ C12): yuva sessizce çalışır.
    state.dailyNewsSlot = (state.dailyNewsSlot ?? 0) + 1;
    return { ran, news: null };
  }

  // ----------------------------------------------------- BEKLEYEN KARARLAR
  // Onay bekleyen kararlar ZAMANI DURDURMAZ; etkileri yalnız onayla uygulanır.
  // (Bkz. ministers.pendingProposals — status:"pending" kayıtları.)
  function pendingDecisions(state) {
    if (!isRecord(state)) return [];
    const out = [];
    const ministers = data.ministers;
    if (ministers && typeof ministers.pendingProposals === "function") {
      try {
        for (const p of ministers.pendingProposals(state) ?? []) {
          out.push({
            kind: "proposal",
            id: p.id ?? null,
            title: p.title ?? null,
            ministryId: p.ministryId ?? null,
            day: p.day ?? null,
          });
        }
      } catch {
        /* bozuk kayıt — yok say */
      }
    }
    return out;
  }

  function hasPending(state) {
    return pendingDecisions(state).length > 0;
  }

  // ------------------------------------------------------------------ KAYIT
  function normalizeState(state) {
    if (!isRecord(state)) return state;
    if (!Number.isFinite(state.dailyNewsSlot) || state.dailyNewsSlot < 0) {
      state.dailyNewsSlot = 0;
    }
    return state;
  }

  data.daily = {
    SYSTEMS,
    tick,
    pendingDecisions,
    hasPending,
    normalizeState,
  };
})(globalThis);
