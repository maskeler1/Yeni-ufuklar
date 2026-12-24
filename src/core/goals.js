"use strict";

// 0.41.0 — isteğe bağlı kişisel zafer hedefleri (B13). Oyun sonsuz kalır;
// isteyen Kayıtlar sekmesinden bir hedef seçer. Hedefe süresinde ulaşınca
// zafer penceresi açılır ve oyun sürer. Sıralama tablosu yoktur; hedef
// yalnız oyuncunun kendisi içindir.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const L = (tr, en) => ({ tr, en });

  const SPAN = 3650; // seçildiği günden 10 yıl

  const GOALS = [
    {
      id: "teknoloji",
      icon: "🔭",
      name: L("Teknoloji öncüsü", "Technology pioneer"),
      text: L(
        "10 yıl içinde teknoloji seviyesini 420'ye çıkar.",
        "Raise your technology level to 420 within 10 years.",
      ),
      progress: (state) => ({ now: Math.round(num(state.tech)), of: 420 }),
    },
    {
      id: "baris",
      icon: "🕊",
      name: L("Barış ve dostluk", "Peace and friendship"),
      text: L(
        "10 yıl içinde hiç savaş açmadan 4 ülkeyle ittifak kur.",
        "Form alliances with 4 countries within 10 years without starting a war.",
      ),
      progress: (state) => ({
        now: (state.diplomacy ?? []).filter((d) => d.alliance).length,
        of: 4,
      }),
    },
    {
      id: "huzur",
      icon: "🌿",
      name: L("Huzurlu ülke", "A calm country"),
      text: L(
        "10 yıl içinde istikrarı 730 gün üst üste 85'in üstünde tut.",
        "Keep stability above 85 for 730 days in a row within 10 years.",
      ),
      progress: (state) => ({ now: num(state.goal?.streak), of: 730 }),
    },
  ];

  function byId(id) {
    return GOALS.find((g) => g.id === id) ?? null;
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const g = state.goal;
    if (g === null || g === undefined) {
      state.goal = null;
      return state;
    }
    if (!isRecord(g) || !byId(g.id)) {
      state.goal = null;
      return state;
    }
    state.goal = {
      id: g.id,
      since: Math.round(num(g.since, 1)),
      deadline: Math.round(num(g.deadline, num(g.since, 1) + SPAN)),
      streak: Math.max(0, Math.round(num(g.streak))),
      peaceful: g.peaceful !== false,
      done: Boolean(g.done),
      doneDay: Number.isFinite(g.doneDay) ? Math.round(g.doneDay) : null,
      failed: Boolean(g.failed),
    };
    return state;
  }

  function choose(state, id) {
    const goal = byId(id);
    if (!isRecord(state) || !goal) return { ok: false, error: "goal" };
    if (state.goal && !state.goal.done && !state.goal.failed)
      return { ok: false, error: "active" };
    const day = Math.round(num(state.day, 1));
    state.goal = {
      id: goal.id,
      since: day,
      deadline: day + SPAN,
      streak: 0,
      peaceful: true,
      done: false,
      doneDay: null,
      failed: false,
    };
    return { ok: true, goal };
  }

  function drop(state) {
    if (!isRecord(state)) return false;
    state.goal = null;
    return true;
  }

  // Oyuncu savaş başlatınca çağrılır.
  function noteWar(state) {
    if (isRecord(state?.goal)) state.goal.peaceful = false;
  }

  function met(state) {
    const g = state.goal;
    const goal = byId(g.id);
    const p = goal.progress(state);
    if (g.id === "baris") return g.peaceful && p.now >= p.of;
    return p.now >= p.of;
  }

  // Günlük: {type:"won"|"failed", goal} ya da null.
  function tickDaily(state) {
    const g = state?.goal;
    if (!isRecord(g) || g.done || g.failed || state.ended) return null;
    const day = num(state.day, 1);
    if (g.id === "huzur")
      g.streak = num(state.stability) > 85 ? g.streak + 1 : 0;
    const goal = byId(g.id);
    if (met(state)) {
      g.done = true;
      g.doneDay = Math.round(day);
      return { type: "won", goal };
    }
    if (g.id === "baris" && !g.peaceful) {
      g.failed = true;
      return { type: "failed", goal };
    }
    if (day >= g.deadline) {
      g.failed = true;
      return { type: "failed", goal };
    }
    return null;
  }

  function view(state) {
    const g = state?.goal;
    if (!isRecord(g)) return null;
    const goal = byId(g.id);
    return {
      goal,
      progress: goal.progress(state),
      daysLeft: Math.max(0, g.deadline - num(state.day, 1)),
      done: g.done,
      failed: g.failed,
      peaceful: g.peaceful,
    };
  }

  data.goals = {
    GOALS,
    SPAN,
    normalizeState,
    choose,
    drop,
    noteWar,
    tickDaily,
    view,
  };
})(globalThis);
