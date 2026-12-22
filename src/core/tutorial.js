"use strict";

// FAZ10 — Öğretici: ilk 30 gün içinde tamamlanan5 adımlık rehber.
// Adımlar ilgili eylem başarılı olunca ilerler; istenirse atlanır;
//30. gün sonunda otomatik kapanır. Durum oyun kaydında saklanır.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const DEADLINE_DAY = 30;
  const STEPS = [
    { id: "start", trigger: "start", icon: "👋" },
    { id: "invest", trigger: "invest", icon: "🏗", tab: "ekonomi" },
    { id: "research", trigger: "research", icon: "🔬", tab: "arastirma" },
    { id: "diplomacy", trigger: "diplomacy", icon: "🌍", tab: "diplomasi" },
    { id: "save", trigger: "save", icon: "💾" },
  ];

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);

  function isFinished(state) {
    return Boolean(state?.tutorialDone || state?.tutorialSkipped);
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    // Terminal adım (== uzunluk) yalnız done/skipped ile korunur;
    // bozuk/ters değerler sıfırlanır.
    if (
      !Number.isInteger(state.tutorialStep) ||
      state.tutorialStep < 0 ||
      state.tutorialStep > STEPS.length ||
      (state.tutorialStep === STEPS.length &&
        !state.tutorialDone &&
        !state.tutorialSkipped)
    )
      state.tutorialStep = 0;
    state.tutorialDone = state.tutorialDone === true;
    state.tutorialSkipped = state.tutorialSkipped === true;
    return state;
  }

  // İlgili eylem geldiğinde güncel adımı ilerletir; adın sonunda done.
  function advance(state, trigger) {
    if (!isRecord(state) || isFinished(state)) return false;
    normalizeState(state);
    const step = STEPS[state.tutorialStep];
    if (!step || step.trigger !== trigger) return false;
    state.tutorialStep += 1;
    if (state.tutorialStep >= STEPS.length) {
      state.tutorialStep = STEPS.length;
      state.tutorialDone = true;
      return "done";
    }
    return true;
  }

  //30 günlük hedef süresi dolduysa kapat.
  function expire(state) {
    if (!isRecord(state) || isFinished(state)) return false;
    if (!Number.isFinite(state.day) || state.day < DEADLINE_DAY) return false;
    state.tutorialDone = true;
    return true;
  }

  function skip(state) {
    if (!isRecord(state) || isFinished(state)) return false;
    state.tutorialSkipped = true;
    return true;
  }

  data.tutorial = {
    DEADLINE_DAY,
    STEPS,
    isFinished,
    normalizeState,
    advance,
    expire,
    skip,
  };
})(globalThis);
