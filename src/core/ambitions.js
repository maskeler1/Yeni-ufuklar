"use strict";

// 0.19.0 — Ulusal hedefler ve mega projeler.
//
// Oyuncu geri bildirimi: hazine yıl içinde çok büyüyor ama harcanacak büyük
// bir şey yok, 1. yıldan sonra da devam etmek için bir hedef yok.
//
// 1) Yıllık ulusal hedefler: her takvim yılının başında (1 Ocak) ülkenin
//    durumuna göre 3 hedef seçilir (ör. "bu yıl 10 yatırım yap",
//    "enflasyonu %25'in altına indir", "tüm bakanlıkları doldur"). Tutulan
//    her hedef hazine ve bilim ödülü verir; üçü de tutulursa istikrar +5.
//    Yıl bitince tutulmayanlar düşer. Seçim zar kullanmaz (yıl ve ülkeye göre
//    döner), oyunun rastgele dizisini değiştirmez.
// 2) Mega projeler: hazinenin büyük kısmını isteyen 5 tek seferlik proje.
//    Bedel inşa süresine bölünüp her gün ödenir; hazine yetmezse inşaat
//    durur, para gelince devam eder. Aynı anda tek mega proje yapılır.
//    Biten proje kalıcı çarpan ya da istikrar verir.
//
// Erişim: globalThis.YeniUfuklarData.ambitions
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const num = (v, fallback = 0) =>
    Number.isFinite(Number(v)) ? Number(v) : fallback;
  const YEAR = 365;
  const GOALS_PER_YEAR = 3;
  const REWARD = { money: 1500, science: 40 };
  const ALL_DONE_STABILITY = 5;

  // ------------------------------------------------------------ MEGA PROJE
  const MEGA = [
    {
      id: "rail",
      icon: "🚄",
      cost: 4000,
      days: 60,
      name: { tr: "Hızlı tren ağı", en: "High-speed rail network" },
      effect: {
        tr: "gelir kalıcı +%8, istikrar +3",
        en: "income +8% for good, stability +3",
      },
      apply(state) {
        state.multipliers.money *= 1.08;
        state.stability = Math.min(100, num(state.stability) + 3);
      },
    },
    {
      id: "hospitals",
      icon: "🏥",
      cost: 6000,
      days: 75,
      name: { tr: "Şehir hastaneleri ağı", en: "City hospital network" },
      effect: {
        tr: "istikrar +8, gıda kalıcı +%5",
        en: "stability +8, food +5% for good",
      },
      apply(state) {
        state.stability = Math.min(100, num(state.stability) + 8);
        state.multipliers.food *= 1.05;
      },
    },
    {
      id: "port",
      icon: "⚓",
      cost: 9000,
      days: 90,
      name: { tr: "Mega liman ve kanal", en: "Mega port and canal" },
      effect: {
        tr: "gelir kalıcı +%10, gıda kalıcı +%10",
        en: "income +10%, food +10% for good",
      },
      apply(state) {
        state.multipliers.money *= 1.1;
        state.multipliers.food *= 1.1;
      },
    },
    {
      id: "olympics",
      icon: "🏅",
      cost: 14000,
      days: 120,
      name: { tr: "Olimpiyat ev sahipliği", en: "Hosting the Olympics" },
      effect: {
        tr: "istikrar +12, gelir kalıcı +%4",
        en: "stability +12, income +4% for good",
      },
      apply(state) {
        state.stability = Math.min(100, num(state.stability) + 12);
        state.multipliers.money *= 1.04;
      },
    },
    {
      id: "space",
      icon: "🚀",
      cost: 24000,
      days: 180,
      name: { tr: "Uzay programı", en: "Space programme" },
      effect: {
        tr: "bilim kalıcı +%25, teknoloji +5, askerî güç +2",
        en: "science +25% for good, tech +5, military +2",
      },
      apply(state) {
        state.multipliers.science *= 1.25;
        state.tech = num(state.tech) + 5;
        state.power = num(state.power) + 2;
      },
    },
  ];

  function megaById(id) {
    return MEGA.find((m) => m.id === id) ?? null;
  }

  // ------------------------------------------------------------ HEDEFLER
  function inflationNow(state) {
    const v = Number(data.currency?.inflationOf?.(state));
    return Number.isFinite(v) ? v : null;
  }
  function emptyMinistries(state) {
    const list = data.ministers?.MINISTRIES ?? [];
    return list.filter((m) => !data.ministers?.ministerOf?.(state, m.id))
      .length;
  }
  function openMines(state) {
    const sites = state?.mines?.sites;
    if (!isRecord(sites)) return 0;
    return Object.values(sites).filter(
      (s) => isRecord(s) && s.status === "open",
    ).length;
  }

  // kind → {make(state) → hedef ya da null, check(state, goal) → bool}
  const KINDS = {
    invest: {
      make: () => ({ kind: "invest", target: 10 }),
      done: (state, g, a) => num(a.counts.invest) >= g.target,
      progress: (state, g, a) =>
        `${Math.min(g.target, num(a.counts.invest))}/${g.target}`,
    },
    research: {
      make: (state) => {
        // Dal seçimi yüzünden ağacın hepsi açılamaz; 7 konudan sonra hedef yok.
        const all = Math.min(7, data.researchTopics?.length ?? 12);
        const done = Array.isArray(state.researched)
          ? state.researched.length
          : 0;
        if (done >= all - 1) return null;
        return { kind: "research", target: 2 };
      },
      done: (state, g, a) => num(a.counts.research) >= g.target,
      progress: (state, g, a) =>
        `${Math.min(g.target, num(a.counts.research))}/${g.target}`,
    },
    inflation: {
      make: (state) => {
        const inf = inflationNow(state);
        if (inf === null || inf <= 6) return null;
        return {
          kind: "inflation",
          target: Math.max(5, Math.floor(inf - Math.max(3, inf * 0.25))),
        };
      },
      done: (state, g) => {
        const inf = inflationNow(state);
        return inf !== null && inf <= g.target;
      },
      progress: (state) => {
        const inf = inflationNow(state);
        return inf === null ? "—" : `%${Math.round(inf)}`;
      },
    },
    treasury: {
      make: (state) => ({
        kind: "treasury",
        target:
          Math.round(
            Math.max(num(state.money) * 2, num(state.money) + 2000) / 100,
          ) * 100,
      }),
      done: (state, g) => num(state.money) >= g.target,
      progress: (state, g) =>
        `%${Math.min(100, Math.floor((num(state.money) / Math.max(1, g.target)) * 100))}`,
    },
    ministers: {
      make: (state) =>
        emptyMinistries(state) > 0 ? { kind: "ministers", target: 0 } : null,
      done: (state) => emptyMinistries(state) === 0,
      progress: (state) => {
        const total = data.ministers?.MINISTRIES?.length ?? 0;
        return `${total - emptyMinistries(state)}/${total}`;
      },
    },
    mine: {
      make: (state) =>
        state?.mines
          ? { kind: "mine", target: 1, base: openMines(state) }
          : null,
      done: (state, g) => openMines(state) >= num(g.base) + g.target,
      progress: (state, g) =>
        `${Math.max(0, Math.min(g.target, openMines(state) - num(g.base)))}/${g.target}`,
    },
    mega: {
      make: (state, a) =>
        a.megaDone.length < MEGA.length && num(state.day) > YEAR
          ? { kind: "mega", target: 1 }
          : null,
      done: (state, g, a) => num(a.counts.mega) >= g.target,
      progress: (state, g, a) =>
        `${Math.min(g.target, num(a.counts.mega))}/${g.target}`,
    },
    stability: {
      make: (state) =>
        num(state.stability) < 90 ? { kind: "stability", target: 90 } : null,
      done: (state, g) => num(state.stability) >= g.target,
      progress: (state) => `${Math.round(num(state.stability))}`,
    },
  };
  const KIND_ORDER = Object.keys(KINDS);

  // ------------------------------------------------------------ DURUM
  function fresh() {
    return {
      year: 0,
      goals: [],
      counts: { invest: 0, research: 0, mega: 0 },
      mega: null,
      megaDone: [],
      completedGoals: 0,
    };
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const a = isRecord(state.ambitions) ? state.ambitions : {};
    const out = fresh();
    out.year = Math.max(0, Math.floor(num(a.year)));
    if (Array.isArray(a.goals))
      out.goals = a.goals
        .filter(
          (g) => isRecord(g) && KINDS[g.kind] && Number.isFinite(g.target),
        )
        .slice(0, GOALS_PER_YEAR)
        .map((g) => ({
          kind: g.kind,
          target: g.target,
          ...(Number.isFinite(g.base) ? { base: g.base } : {}),
          done: g.done === true,
        }));
    if (isRecord(a.counts))
      for (const k of Object.keys(out.counts))
        out.counts[k] = Math.max(0, Math.floor(num(a.counts[k])));
    if (Array.isArray(a.megaDone))
      out.megaDone = [...new Set(a.megaDone.filter((id) => megaById(id)))];
    if (
      isRecord(a.mega) &&
      megaById(a.mega.id) &&
      !out.megaDone.includes(a.mega.id)
    )
      out.mega = {
        id: a.mega.id,
        paid: Math.max(0, num(a.mega.paid)),
        daysDone: Math.max(0, Math.floor(num(a.mega.daysDone))),
        stalled: a.mega.stalled === true,
      };
    out.completedGoals = Math.max(0, Math.floor(num(a.completedGoals)));
    if (!isRecord(state.multipliers))
      state.multipliers = { money: 1, food: 1, science: 1 };
    state.ambitions = out;
    return state;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.ambitions)) normalizeState(state);
    return state.ambitions;
  }

  function yearOf(day) {
    return Math.floor((Math.max(1, num(day, 1)) - 1) / YEAR) + 1;
  }

  // Yılın hedeflerini seç (zar yok: yıl ve ülkeye göre döner).
  function pickGoals(state, a, year) {
    const seed =
      year * 3 +
      String(state.countryId ?? "")
        .split("")
        .reduce((n, ch) => n + ch.charCodeAt(0), 0);
    const goals = [];
    // Bakanlıklar boşsa ilk hedef her zaman bakan atamaktır.
    const ordered = [...KIND_ORDER];
    for (
      let i = 0;
      i < ordered.length && goals.length < GOALS_PER_YEAR;
      i += 1
    ) {
      const kind =
        i === 0 && KINDS.ministers.make(state)
          ? "ministers"
          : ordered[(seed + i * 5) % ordered.length];
      if (goals.some((g) => g.kind === kind)) continue;
      const g = KINDS[kind].make(state, a);
      if (g) goals.push({ ...g, done: false });
    }
    // Seed çakışmalarında listeyi sırayla tamamla.
    for (const kind of ordered) {
      if (goals.length >= GOALS_PER_YEAR) break;
      if (goals.some((g) => g.kind === kind)) continue;
      const g = KINDS[kind].make(state, a);
      if (g) goals.push({ ...g, done: false });
    }
    return goals;
  }

  // Oyuncu eylemleri: yatırım, araştırma.
  function note(state, kind) {
    const a = ensure(state);
    if (!a || !(kind in a.counts)) return;
    a.counts[kind] += 1;
  }

  function startMega(state, id) {
    const a = ensure(state);
    const m = megaById(id);
    if (!a || !m) return { ok: false, reason: "unknown" };
    if (a.mega) return { ok: false, reason: "busy" };
    if (a.megaDone.includes(id)) return { ok: false, reason: "done" };
    const daily = Math.ceil(m.cost / m.days);
    if (num(state.money) < daily) return { ok: false, reason: "money" };
    a.mega = { id, paid: 0, daysDone: 0, stalled: false };
    return { ok: true, daily };
  }

  function megaStatus(state) {
    const a = ensure(state);
    if (!a?.mega) return null;
    const m = megaById(a.mega.id);
    return {
      id: m.id,
      icon: m.icon,
      name: m.name,
      daysDone: a.mega.daysDone,
      days: m.days,
      percent: Math.floor((a.mega.daysDone / m.days) * 100),
      daily: Math.ceil(m.cost / m.days),
      stalled: a.mega.stalled,
    };
  }

  // Yıl değiştiyse yeni hedefleri kur (oyun başında da çağrılır).
  function ensureYear(state, out) {
    const a = ensure(state);
    if (!a) return null;
    const year = yearOf(state.day);
    if (year === a.year) return null;
    if (out && a.year > 0) out.expired = a.goals.filter((g) => !g.done);
    a.year = year;
    a.counts = { invest: 0, research: 0, mega: 0 };
    a.goals = pickGoals(state, a, year);
    return year;
  }

  // Günlük adım. Dönen nesne arayüzün haber/bildirim yazması içindir.
  function tickDaily(state) {
    const a = ensure(state);
    const out = {
      newYear: null,
      goalsDone: [],
      allDone: false,
      megaDone: null,
      expired: [],
    };
    if (!a) return out;
    out.newYear = ensureYear(state, out);
    // Mega proje: günlük taksit.
    if (a.mega) {
      const m = megaById(a.mega.id);
      const daily = Math.ceil(m.cost / m.days);
      if (num(state.money) >= daily) {
        state.money -= daily;
        data.centralBank?.record?.(state, "yatirim", -daily);
        a.mega.paid += daily;
        a.mega.daysDone += 1;
        a.mega.stalled = false;
      } else {
        a.mega.stalled = true;
      }
      if (a.mega.daysDone >= m.days) {
        m.apply(state);
        a.megaDone.push(m.id);
        a.counts.mega += 1;
        out.megaDone = m;
        a.mega = null;
      }
    }
    // Hedef kontrolü.
    for (const g of a.goals) {
      if (g.done) continue;
      if (KINDS[g.kind].done(state, g, a)) {
        g.done = true;
        a.completedGoals += 1;
        state.money = num(state.money) + REWARD.money;
        state.science = num(state.science) + REWARD.science;
        out.goalsDone.push(g);
      }
    }
    if (
      out.goalsDone.length &&
      a.goals.length === GOALS_PER_YEAR &&
      a.goals.every((g) => g.done)
    ) {
      state.stability = Math.min(
        100,
        num(state.stability) + ALL_DONE_STABILITY,
      );
      out.allDone = true;
    }
    return out;
  }

  function goalProgress(state, g) {
    const a = ensure(state);
    return a ? KINDS[g.kind].progress(state, g, a) : "";
  }

  data.ambitions = {
    MEGA,
    KINDS,
    REWARD,
    GOALS_PER_YEAR,
    megaById,
    normalizeState,
    ensure,
    yearOf,
    pickGoals,
    ensureYear,
    note,
    startMega,
    megaStatus,
    tickDaily,
    goalProgress,
    emptyMinistries,
  };
})(globalThis);
