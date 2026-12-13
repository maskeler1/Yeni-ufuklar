"use strict";

// FAZ3 — Casusluk / istihbarat: casus gönderme (maliyet, süre, başarı,
// yakalanma riski), karşı istihbarat yatırımı ve rakip istihbaratı.
// İşlemler advanceDay'de resolveDue ile sonuçlanır.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const SPY_COST = 150;
  const SPY_DURATION = 5;
  const COUNTER_COST = 200;
  const COUNTER_MAX = 3;
  const BASE_SUCCESS = 0.6;
  const BASE_CATCH = 0.3;
  const CATCH_STEP = 0.1;
  const MIN_CATCH = 0.05;
  const MAX_OPS = 5;

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const t = (key) => (data.i18n ? data.i18n.t(key) : key);

  function countryName(id) {
    return data.countries?.find((entry) => entry.id === id)?.shortName ?? id;
  }

  function successChance(state) {
    return Math.min(
      0.85,
      BASE_SUCCESS + Math.min(0.25, (state.tech ?? 0) * 0.01),
    );
  }

  function catchChance(state) {
    return Math.max(
      MIN_CATCH,
      BASE_CATCH - (state.counterIntel ?? 0) * CATCH_STEP,
    );
  }

  function sanitizeOps(list, _day) {
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (op) =>
          isRecord(op) &&
          typeof op.targetId === "string" &&
          Number.isInteger(op.sendDay) &&
          Number.isInteger(op.returnDay) &&
          op.sendDay >= 1 &&
          op.returnDay >= op.sendDay,
      )
      .slice(0, MAX_OPS);
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    state.spyOps = sanitizeOps(state.spyOps, state.day);
    if (!isRecord(state.intel)) state.intel = {};
    const level = state.counterIntel;
    state.counterIntel =
      Number.isInteger(level) && level >= 0 && level <= COUNTER_MAX ? level : 0;
    return state;
  }

  function hasPending(state, targetId) {
    return (
      Array.isArray(state?.spyOps) &&
      state.spyOps.some((op) => op.targetId === targetId)
    );
  }

  function canSend(state, targetId) {
    if (!state || state.ended) return false;
    if (!Array.isArray(state.rivals)) return false;
    if (!state.rivals.some((rival) => rival.id === targetId)) return false;
    if (hasPending(state, targetId)) return false;
    if ((state.spyOps?.length ?? 0) >= MAX_OPS) return false;
    return state.money >= SPY_COST;
  }

  function send(state, targetId) {
    if (!state || state.ended) return { ok: false, error: t("spy.errEnded") };
    if (!canSend(state, targetId)) {
      if (
        !Array.isArray(state.rivals) ||
        !state.rivals.some((rival) => rival.id === targetId)
      )
        return { ok: false, error: t("spy.errTarget") };
      if (hasPending(state, targetId))
        return { ok: false, error: t("spy.errPending") };
      return { ok: false, error: t("spy.errMoney") };
    }
    state.money -= SPY_COST;
    const op = {
      targetId,
      sendDay: state.day,
      returnDay: state.day + SPY_DURATION,
    };
    if (!Array.isArray(state.spyOps)) state.spyOps = [];
    state.spyOps.push(op);
    return {
      ok: true,
      op,
      toast: t("spy.sent")
        .replace("{n}", countryName(targetId))
        .replace("{d}", String(op.returnDay)),
    };
  }

  function buyCounter(state) {
    if (!state || state.ended) return { ok: false, error: t("spy.errEnded") };
    if ((state.counterIntel ?? 0) >= COUNTER_MAX)
      return { ok: false, error: t("spy.errCounterMax") };
    if (state.money < COUNTER_COST)
      return { ok: false, error: t("spy.errMoney") };
    state.money -= COUNTER_COST;
    state.counterIntel = (state.counterIntel ?? 0) + 1;
    return {
      ok: true,
      level: state.counterIntel,
      toast: t("spy.counterBought").replace("{n}", String(state.counterIntel)),
    };
  }

  function snapshot(state, targetId) {
    const rival = state.rivals?.find((entry) => entry.id === targetId);
    if (!rival) return null;
    return {
      day: state.day,
      money: rival.money,
      industry: rival.industry,
      power: rival.power,
      labs: rival.labs,
      tech: rival.tech,
      science: rival.science,
    };
  }

  function resolveDue(state, rng = Math.random) {
    if (!state || !Array.isArray(state.spyOps)) return [];
    const due = state.spyOps.filter((op) => op.returnDay <= state.day);
    if (!due.length) return [];
    state.spyOps = state.spyOps.filter((op) => op.returnDay > state.day);
    const outcomes = [];
    for (const op of due) {
      const success = rng() < successChance(state);
      const caught = rng() < catchChance(state);
      const name = countryName(op.targetId);
      let intel = null;
      if (success) {
        intel = snapshot(state, op.targetId);
        if (intel) {
          if (!isRecord(state.intel)) state.intel = {};
          state.intel[op.targetId] = intel;
        }
      }
      let title;
      let detail;
      let toast;
      if (caught) {
        title = t("spy.caughtTitle");
        detail = t("spy.caughtDetail").replace("{n}", name);
        toast = t("spy.caughtToast");
      } else if (success) {
        title = t("spy.successTitle");
        detail = t("spy.successDetail").replace("{n}", name);
        toast = t("spy.successToast");
      } else {
        title = t("spy.failTitle");
        detail = t("spy.failDetail").replace("{n}", name);
        toast = t("spy.failToast");
      }
      outcomes.push({ ...op, success, caught, intel, title, detail, toast });
    }
    return outcomes;
  }

  data.espionage = {
    SPY_COST,
    SPY_DURATION,
    COUNTER_COST,
    COUNTER_MAX,
    RELATION_PENALTY: 20,
    MAX_OPS,
    successChance,
    catchChance,
    sanitizeOps,
    normalizeState,
    canSend,
    send,
    buyCounter,
    resolveDue,
  };
})(globalThis);
