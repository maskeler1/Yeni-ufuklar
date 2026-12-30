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
  const BARIS_DAYS = 1095;
  const BARIS_ALLIES = 4;
  const HUZUR_DAYS = 545;
  const HUZUR_MIN = 80;
  // 0.72.0 — B17: isteğe bağlı ekonomi hedefleri (Mehmet'in kararı, 30
  // Aralık). Hedef, seçildiği günün değerine göre konur; sıralama yok.
  const FIYAT_DAYS = 365;
  const FIYAT_SHARE = 0.6; // enflasyon seçildiği günün %60'ının altında
  const FIYAT_FLOOR = 2; // ama hedef en az %2
  const BUYUME_FACTOR = 2; // günlük gelir seçildiği günün 2 katı
  const inflationNow = (state) => num(data.currency?.inflationOf?.(state), 0);
  // Oyunun gelir hesabı (app/core.js ratesFor); yoksa 0.
  const incomeNow = (state) =>
    typeof global.ratesFor === "function"
      ? num(global.ratesFor(state)?.money, 0)
      : 0;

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
      // 0.46.0 — 4 ittifak 4 ayda kuruluyordu; artık 3 yıl korunmalı.
      text: L(
        "10 yıl içinde hiç savaş açmadan 4 ülkeyle ittifakı 1.095 gün (3 yıl) üst üste koru.",
        "Within 10 years, keep alliances with 4 countries for 1,095 days (3 years) in a row without starting a war.",
      ),
      progress: (state) => ({ now: num(state.goal?.streak), of: BARIS_DAYS }),
    },
    {
      id: "huzur",
      icon: "🌿",
      name: L("Huzurlu ülke", "A calm country"),
      // 0.46.0 — olaylar artık bedava istikrar vermiyor; eşik 85'ten 80'e,
      // süre 730'dan 545 güne.
      text: L(
        "10 yıl içinde istikrarı 545 gün (1,5 yıl) üst üste 80'in üstünde tut.",
        "Keep stability above 80 for 545 days (1.5 years) in a row within 10 years.",
      ),
      progress: (state) => ({ now: num(state.goal?.streak), of: HUZUR_DAYS }),
    },
    {
      id: "fiyat",
      icon: "💹",
      name: L("Fiyat istikrarı", "Price stability"),
      text: L(
        "10 yıl içinde enflasyonu 365 gün üst üste seçtiğin günkünün %60'ının altında tut (hedef en az %2).",
        "Within 10 years, keep inflation below 60% of its level on the day you chose this goal for 365 days in a row (target at least 2%).",
      ),
      progress: (state) => ({ now: num(state.goal?.streak), of: FIYAT_DAYS }),
    },
    {
      id: "buyume",
      icon: "📈",
      name: L("Büyüyen ekonomi", "Growing economy"),
      text: L(
        "10 yıl içinde günlük gelirini seçtiğin günkünün 2 katına çıkar.",
        "Within 10 years, double your daily income from the day you chose this goal.",
      ),
      progress: (state) => ({
        now: Math.round(Math.max(0, incomeNow(state))),
        of: Math.round(num(state.goal?.target)),
        money: true,
      }),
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
      ...(Number.isFinite(g.target) && g.target >= 0
        ? { target: g.target }
        : {}),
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
    if (goal.id === "fiyat")
      state.goal.target =
        Math.round(
          Math.max(FIYAT_FLOOR, inflationNow(state) * FIYAT_SHARE) * 10,
        ) / 10;
    if (goal.id === "buyume")
      state.goal.target = Math.round(
        Math.max(1, incomeNow(state)) * BUYUME_FACTOR,
      );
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
    if (g.id === "huzur") return p.now >= p.of;
    return p.now >= p.of;
  }

  // Günlük: {type:"won"|"failed", goal} ya da null.
  function tickDaily(state) {
    const g = state?.goal;
    if (!isRecord(g) || g.done || g.failed || state.ended) return null;
    const day = num(state.day, 1);
    if (g.id === "huzur")
      g.streak = num(state.stability) > HUZUR_MIN ? g.streak + 1 : 0;
    if (g.id === "fiyat")
      g.streak =
        inflationNow(state) < num(g.target, FIYAT_FLOOR) ? g.streak + 1 : 0;
    if (g.id === "baris")
      g.streak =
        (state.diplomacy ?? []).filter((d) => d.alliance).length >= BARIS_ALLIES
          ? g.streak + 1
          : 0;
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
      target: Number.isFinite(g.target) ? g.target : null,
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
