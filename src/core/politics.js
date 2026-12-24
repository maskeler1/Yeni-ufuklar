"use strict";

// 0.39.0 — seçimler, meclis ve muhalefet (B3, B11, B17).
//
// Seçim: 4 yılda bir (1460. gün, 2920. gün…). Seçimden 90 gün önce kampanya
// başlar ve oyuncu bir vaat seçer (yatırım hamlesi, istikrar sözü ya da en
// küskün hizbe söz). Oy oranı istikrardan, hizip memnuniyetinden, vaadin
// tutulmasından, enflasyondan, savaştan ve iktidar yorgunluğundan çıkar.
// Kazanırsan yeni dönem; kaybedersen muhalefete düşersin.
//
// Muhalefet: 365 gün. Gelir %20 düşer, yasa ve vergi değiştiremezsin;
// "Miting" ile oy toplarsın; ülkenin gidişatı oya daha az yansır. Erken seçimi kazanırsan iktidara dönersin, kaybedersen oyun
// biter.
//
// Meclis: yasa ve vergi değişikliği meclisten geçmeli. Destek hizip
// memnuniyetinden ve istikrardan hesaplanır; seçimi yeni kazanmak destek
// verir. %50'nin altında değişiklik reddedilir.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const r1 = (v) => Math.round(v * 10) / 10;
  const L = (tr, en) => ({ tr, en });

  const TERM_DAYS = 1460;
  const CAMPAIGN_DAYS = 90;
  const OPPOSITION_DAYS = 365;
  const OPPOSITION_INCOME = 0.8;
  const RALLY_COST = 300;
  const RALLY_COOLDOWN = 30;
  const RALLY_GAIN = 2;
  const RALLY_MAX = 5;
  const PROMISE_KEPT = 6;
  const PROMISE_BROKEN = -4;
  const MANDATE_DAYS = 365;
  const PARLIAMENT_PASS = 50;
  const HISTORY_LIMIT = 10;

  const PROMISES = [
    {
      id: "yatirim",
      icon: "🏗",
      name: L("Yatırım hamlesi", "Investment drive"),
      text: L(
        "Seçime kadar 10 yeni yatırım yapacağına söz verirsin.",
        "You promise 10 new investments before the vote.",
      ),
    },
    {
      id: "huzur",
      icon: "🕊",
      name: L("İstikrar sözü", "Stability pledge"),
      text: L(
        "Seçim günü istikrarın en az 70 olacağına söz verirsin.",
        "You promise stability of at least 70 on election day.",
      ),
    },
    {
      id: "hizip",
      icon: "🤝",
      name: L("Küskün hizbe söz", "Pledge to the unhappy faction"),
      text: L(
        "En küskün hizbin memnuniyetini seçime kadar 60'a çıkaracağına söz verirsin.",
        "You promise to lift the unhappiest faction to 60 before the vote.",
      ),
    },
  ];

  function buildings(state) {
    const list = Array.isArray(state?.regions) ? state.regions : [];
    return list.reduce(
      (t, r) =>
        t +
        Object.values(r?.buildings ?? {}).reduce(
          (a, n) => a + (Number(n) || 0),
          0,
        ),
      0,
    );
  }

  function avgFaction(state) {
    const f = isRecord(state?.factions) ? Object.values(state.factions) : [];
    const vals = f.map(Number).filter(Number.isFinite);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 55;
  }

  function lowestFaction(state) {
    const f = isRecord(state?.factions) ? Object.entries(state.factions) : [];
    return f
      .filter(([, v]) => Number.isFinite(Number(v)))
      .sort((a, b) => a[1] - b[1])[0]?.[0];
  }

  function fresh() {
    return {
      nextElection: TERM_DAYS,
      campaign: null,
      wonDay: null,
      terms: 0,
      opposition: null,
      history: [],
    };
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const p = isRecord(state.politics) ? state.politics : fresh();
    p.nextElection = Math.max(1, Math.round(num(p.nextElection, TERM_DAYS)));
    if (
      p.campaign !== null &&
      !(
        isRecord(p.campaign) &&
        PROMISES.some((x) => x.id === p.campaign.promise)
      )
    )
      p.campaign = null;
    p.wonDay = Number.isFinite(p.wonDay) ? Math.round(p.wonDay) : null;
    p.terms = Math.max(0, Math.round(num(p.terms)));
    if (
      p.opposition !== null &&
      !(isRecord(p.opposition) && Number.isFinite(p.opposition.election))
    )
      p.opposition = null;
    p.history = Array.isArray(p.history)
      ? p.history.filter(isRecord).slice(-HISTORY_LIMIT)
      : [];
    state.politics = p;
    return state;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.politics)) normalizeState(state);
    return state.politics;
  }

  function inOpposition(state) {
    return Boolean(state?.politics?.opposition);
  }

  function inflation(state) {
    return num(data.currency?.inflationOf?.(state), 0);
  }

  function atWar(state) {
    return (state?.wars ?? []).some((w) => w?.phase === "active");
  }

  // Vaadin şu anki durumu: { kept, progress, need }.
  function promiseStatus(state) {
    const c = state?.politics?.campaign;
    if (!c) return null;
    if (c.promise === "yatirim") {
      const have = buildings(state) - num(c.baseBuildings);
      return { kept: have >= 10, progress: Math.max(0, have), need: 10 };
    }
    if (c.promise === "huzur") {
      const v = num(state.stability);
      return { kept: v >= 70, progress: Math.round(v), need: 70 };
    }
    const v = num(state.factions?.[c.faction], 0);
    return {
      kept: v >= 60,
      progress: Math.round(v),
      need: 60,
      faction: c.faction,
    };
  }

  // Oy oranı (yüzde). Ayrıntılı parçalarıyla döner; arayüz bunları gösterir.
  function voteShare(state) {
    const p = ensure(state);
    const parts = [];
    const add = (key, value) => {
      if (Math.abs(value) >= 0.1) parts.push({ key, value: r1(value) });
    };
    let share = 50;
    add("stability", (num(state.stability, 50) - 60) * 0.35);
    add("factions", (avgFaction(state) - 55) * 0.5);
    const infl = inflation(state);
    add("inflation", -Math.max(0, infl - 20) * 0.2);
    if (atWar(state)) add("war", -4);
    // Memnuniyeti 25'in altındaki hizip kendi partisini kurar: −4 puan.
    const parties = Object.values(state.factions ?? {}).filter(
      (v) => Number(v) < 25,
    ).length;
    if (parties) add("parties", -4 * parties);
    if (p.opposition) {
      // Muhalefette ülkenin gidişatı daha az yansır; mitingler oy getirir.
      parts.length = 0;
      add("stability", (num(state.stability, 50) - 60) * 0.15);
      add("factions", (avgFaction(state) - 55) * 0.4);
      add(
        "rallies",
        Math.min(RALLY_MAX, num(p.opposition.rallies)) * RALLY_GAIN,
      );
      share = 46;
    } else {
      const status = promiseStatus(state);
      if (status) add("promise", status.kept ? PROMISE_KEPT : PROMISE_BROKEN);
      if (p.terms >= 1) add("fatigue", -3 * p.terms);
    }
    share += parts.reduce((t, x) => t + x.value, 0);
    return { share: r1(clamp(share, 5, 95)), parts };
  }

  // Meclis desteği (yüzde): hizipler ve istikrar; yeni seçim zaferi +6.
  function parliamentSupport(state) {
    const p = ensure(state);
    if (!p) return 100;
    if (p.opposition) return 0;
    const day = num(state.day, 1);
    const mandate =
      Number.isFinite(p.wonDay) && day - p.wonDay <= MANDATE_DAYS ? 6 : 0;
    // 0.39.0 — yasa talebi karşılanmayan hizip meclisi tıkar (B4).
    const obstruct = data.factions?.obstructOf?.(state)
      ? (data.factions.OBSTRUCT_SUPPORT ?? 10)
      : 0;
    const value =
      52 +
      (avgFaction(state) - 55) * 0.8 +
      (num(state.stability, 50) - 60) * 0.25 +
      mandate -
      obstruct;
    return Math.round(clamp(value, 5, 95));
  }

  // Yasa ve vergi kapıları bunu sorar.
  function gate(state) {
    if (!isRecord(state)) return { ok: true };
    if (inOpposition(state)) return { ok: false, error: "opposition" };
    const support = parliamentSupport(state);
    if (support < PARLIAMENT_PASS)
      return { ok: false, error: "parliament", support };
    return { ok: true, support };
  }

  function incomeFactor(state) {
    return inOpposition(state) ? OPPOSITION_INCOME : 1;
  }

  function campaignDue(state) {
    const p = ensure(state);
    if (!p || p.opposition || p.campaign) return false;
    const day = num(state.day, 1);
    return day >= p.nextElection - CAMPAIGN_DAYS && day < p.nextElection;
  }

  function startCampaign(state, promiseId) {
    const p = ensure(state);
    const promise = PROMISES.find((x) => x.id === promiseId);
    if (!p || !promise) return { ok: false, error: "promise" };
    p.campaign = {
      promise: promise.id,
      day: Math.round(num(state.day, 1)),
      baseBuildings: buildings(state),
      faction: promise.id === "hizip" ? lowestFaction(state) : null,
    };
    return { ok: true, promise };
  }

  function rallyCost(state) {
    return data.config?.price
      ? data.config.price(state, RALLY_COST)
      : RALLY_COST;
  }

  function canRally(state) {
    const o = state?.politics?.opposition;
    if (!o) return { ok: false, error: "power" };
    if (num(o.rallies) >= RALLY_MAX) return { ok: false, error: "max" };
    const day = num(state.day, 1);
    if (Number.isFinite(o.lastRally) && day - o.lastRally < RALLY_COOLDOWN)
      return {
        ok: false,
        error: "cooldown",
        remaining: RALLY_COOLDOWN - (day - o.lastRally),
      };
    if (num(state.money) < rallyCost(state))
      return { ok: false, error: "money" };
    return { ok: true };
  }

  function rally(state) {
    const check = canRally(state);
    if (!check.ok) return check;
    const o = state.politics.opposition;
    const cost = rallyCost(state);
    state.money -= cost;
    o.rallies = num(o.rallies) + 1;
    o.lastRally = Math.round(num(state.day, 1));
    return { ok: true, cost, rallies: o.rallies };
  }

  // Günlük: seçim gününde sonucu döndürür. rng yalnız ±3 puanlık şans için.
  // Dönen olaylar: {type:"campaign"} kampanya başlamalı (oyuncu vaat seçer),
  // {type:"won"|"lost"|"returned"|"defeated", share}.
  function tickDaily(state, rng = Math.random) {
    const p = ensure(state);
    if (!p || state.ended) return null;
    const day = num(state.day, 1);
    if (p.opposition) {
      if (day < p.opposition.election) return null;
      const { share } = voteShare(state);
      const final = r1(clamp(share + (rng() - 0.5) * 6, 5, 95));
      const won = final >= 50;
      p.history.push({ day, share: final, won, opposition: true });
      p.history = p.history.slice(-HISTORY_LIMIT);
      if (won) {
        p.opposition = null;
        p.wonDay = day;
        p.terms = 1;
        p.nextElection = day + TERM_DAYS;
        state.stability = clamp(num(state.stability) + 5, 0, 100);
        return { type: "returned", share: final };
      }
      return { type: "defeated", share: final };
    }
    if (campaignDue(state)) return { type: "campaign" };
    if (day < p.nextElection) return null;
    const { share } = voteShare(state);
    const final = r1(clamp(share + (rng() - 0.5) * 6, 5, 95));
    const won = final >= 50;
    const promise = p.campaign?.promise ?? null;
    const kept = promiseStatus(state)?.kept ?? null;
    p.history.push({ day, share: final, won, promise, kept });
    p.history = p.history.slice(-HISTORY_LIMIT);
    p.campaign = null;
    if (won) {
      p.wonDay = day;
      p.terms += 1;
      p.nextElection = day + TERM_DAYS;
      state.stability = clamp(num(state.stability) + 5, 0, 100);
      return { type: "won", share: final, kept };
    }
    p.opposition = {
      since: day,
      election: day + OPPOSITION_DAYS,
      rallies: 0,
      lastRally: null,
    };
    p.terms = 0;
    p.wonDay = null;
    return { type: "lost", share: final, kept };
  }

  function view(state) {
    const p = ensure(state);
    if (!p) return null;
    const day = num(state.day, 1);
    const target = p.opposition ? p.opposition.election : p.nextElection;
    return {
      opposition: Boolean(p.opposition),
      daysLeft: Math.max(0, target - day),
      campaign: p.campaign
        ? {
            promise: PROMISES.find((x) => x.id === p.campaign.promise),
            status: promiseStatus(state),
          }
        : null,
      vote: voteShare(state),
      support: parliamentSupport(state),
      rallies: p.opposition ? num(p.opposition.rallies) : 0,
      rally: p.opposition ? canRally(state) : null,
      rallyCost: rallyCost(state),
      history: p.history.slice(),
    };
  }

  data.politics = {
    TERM_DAYS,
    CAMPAIGN_DAYS,
    OPPOSITION_DAYS,
    OPPOSITION_INCOME,
    RALLY_MAX,
    PARLIAMENT_PASS,
    PROMISES,
    normalizeState,
    inOpposition,
    voteShare,
    parliamentSupport,
    gate,
    incomeFactor,
    campaignDue,
    startCampaign,
    promiseStatus,
    canRally,
    rally,
    tickDaily,
    view,
  };
})(globalThis);
