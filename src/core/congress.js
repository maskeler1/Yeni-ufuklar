"use strict";

// 0.41.0 — dünya kongresi (B10). Zirveye katılınca iki karar oylanır; oyuncu
// birini destekler. Destek için diplomatik itibar harcanır (katılımcılarla
// ilişki −2). Katılımcıların ortalama ilişkisi 50 ve üstüyse oyuncunun
// desteklediği karar geçer, değilse öteki geçer. Geçen karar bir sonraki
// zirveye kadar (180 gün) bütün ülkeler için geçerlidir.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const L = (tr, en) => ({ tr, en });

  const DURATION = 180;
  // 0.44.0 — oy: ilişkisi 60 ve üstü olan ülke seninle oy verir; 5 ülkeden
  // 3'ü gerekir. 0.65.0 — oy artık kesin değil: ilişki ne kadar iyiyse
  // olasılık o kadar yüksek (40'ta %5, 60'ta %50, 78'de %95); saldırgan lider
  // daha az, diplomat lider daha çok destekler. Eskiden barışçı oyuncu 5
  // oylamanın 5'ini kazanıyordu ve pencere sonucu önceden söylüyordu.
  const VOTE_RELATION = 60;
  const PASS_VOTES = 3;
  const VOTE_COST = 2;

  const RESOLUTIONS = [
    {
      id: "serbest-ticaret",
      icon: "🚢",
      name: L("Serbest ticaret", "Free trade"),
      text: L("Gelir +%4.", "Income +4%."),
      money: 1.04,
    },
    {
      id: "bilim-fonu",
      icon: "🔬",
      name: L("Ortak bilim fonu", "Joint science fund"),
      text: L("Bilim +%6.", "Science +6%."),
      science: 1.06,
    },
    {
      id: "gida-guvencesi",
      icon: "🌾",
      name: L("Gıda güvencesi", "Food security"),
      text: L("Gıda üretimi +%6.", "Food output +6%."),
      food: 1.06,
    },
    {
      id: "karbon-vergisi",
      icon: "🌍",
      name: L("Karbon vergisi", "Carbon tax"),
      text: L(
        "Gelir −%3, istikrar her 30 günde +1.",
        "Income −3%, stability +1 every 30 days.",
      ),
      money: 0.97,
      stability: 1,
    },
    {
      id: "silah-ambargosu",
      icon: "🛡",
      name: L("Silah ambargosu", "Arms embargo"),
      text: L(
        "Savaş açmak ve savaş gideri %30 pahalı.",
        "Declaring and waging war costs 30% more.",
      ),
      war: 1.3,
    },
    {
      id: "kalkinma-yardimi",
      icon: "🤲",
      name: L("Kalkınma yardımı", "Development aid"),
      text: L(
        "Gelir −%2, bütün ülkelerle ilişki her 30 günde +1.",
        "Income −2%, relations with all +1 every 30 days.",
      ),
      money: 0.98,
      relations: 1,
    },
  ];

  function byId(id) {
    return RESOLUTIONS.find((r) => r.id === id) ?? null;
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const c = isRecord(state.congress) ? state.congress : {};
    state.congress = {
      active:
        isRecord(c.active) &&
        byId(c.active.id) &&
        Number.isFinite(c.active.until)
          ? { id: c.active.id, until: Math.round(c.active.until) }
          : null,
      history: Array.isArray(c.history)
        ? c.history.filter(isRecord).slice(-10)
        : [],
    };
    return state;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.congress)) normalizeState(state);
    return state.congress;
  }

  function active(state) {
    const c = state?.congress;
    if (!isRecord(c?.active)) return null;
    return num(state.day, 1) < c.active.until ? byId(c.active.id) : null;
  }

  // İki farklı karar önerir.
  function propose(state, rng = Math.random) {
    const pool = RESOLUTIONS.slice();
    const a = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    const b = pool[Math.floor(rng() * pool.length)];
    return [a, b];
  }

  // 0.44.0 — oylamada bütün ülkeler oy verir: ilişkisi VOTE_RELATION ve
  // üstünde olan, seninle savaşta ya da sana karşı koalisyonda olmayan ülke
  // desteklediğin karara oy verir. Çoğunluk (PASS_VOTES) gerekir. Eskiden
  // yalnız ilişkisi 40'ın üstündeki zirve konukları sayılıyor, ortalama 50
  // isteniyordu; 172 oylamanın 169'u geçmişti.
  function supporters(state) {
    return (state?.diplomacy ?? []).filter((d) => {
      if (num(d.relation) < VOTE_RELATION) return false;
      if (data.war?.warWith?.(state, d.countryId)) return false;
      if (data.diplomacy?.inCoalition?.(state, d.countryId)) return false;
      return true;
    }).length;
  }

  // 0.65.0 — bir ülkenin seninle oy verme olasılığı.
  function voteChance(state, d) {
    if (!d) return 0;
    if (data.war?.warWith?.(state, d.countryId)) return 0;
    if (data.diplomacy?.inCoalition?.(state, d.countryId)) return 0;
    const persona = (state.rivals ?? []).find(
      (r) => r?.id === d.countryId,
    )?.personality;
    const lean =
      persona === "aggressive" ? -0.15 : persona === "diplomatic" ? 0.1 : 0;
    const p = 0.05 + ((num(d.relation) - 40) / 40) * 0.9 + lean;
    return Math.min(0.95, Math.max(0.05, p));
  }

  // Beklenen oy sayısı (pencerede gösterilir).
  function expectedVotes(state) {
    return (
      (state?.diplomacy ?? []).reduce((t, d) => t + voteChance(state, d), 0) +
      (data.rivalWars?.reputation?.(state).votes ?? 0)
    );
  }

  // Oy: backed desteklenen, other öteki karar. guests: zirve katılımcıları.
  function vote(state, backedId, otherId, guests = [], rng = Math.random) {
    const c = ensure(state);
    const backed = byId(backedId);
    const other = byId(otherId);
    if (!c || !backed || !other) return { ok: false, error: "resolution" };
    let votes = 0;
    for (const d of state.diplomacy ?? [])
      if (rng() < voteChance(state, d)) votes += 1;
    // 0.71.0 — B10: arabuluculuk itibarı oy ekler (en çok 1,5).
    const bonus = data.rivalWars?.reputation?.(state).votes ?? 0;
    votes += bonus;
    const voters = (state.diplomacy ?? []).length;
    for (const d of state.diplomacy ?? [])
      if (guests.includes(d.countryId))
        d.relation = Math.max(0, num(d.relation) - VOTE_COST);
    const passed = votes >= PASS_VOTES ? backed : other;
    const day = Math.round(num(state.day, 1));
    c.active = { id: passed.id, until: day + DURATION };
    c.history.push({ day, backed: backed.id, passed: passed.id });
    c.history = c.history.slice(-10);
    return {
      ok: true,
      passed,
      won: passed.id === backed.id,
      votes,
      voters,
    };
  }

  const factor = (key) => (state) => active(state)?.[key] ?? 1;

  // Her 30 günde istikrar/ilişki etkisi.
  function tickDaily(state) {
    const r = active(state);
    if (!r || num(state.day, 1) % 30 !== 0) return null;
    if (r.stability)
      state.stability = Math.min(100, num(state.stability) + r.stability);
    if (r.relations)
      for (const d of state.diplomacy ?? [])
        d.relation = Math.min(100, num(d.relation) + r.relations);
    return r;
  }

  data.congress = {
    RESOLUTIONS,
    DURATION,
    VOTE_RELATION,
    PASS_VOTES,
    supporters,
    voteChance,
    expectedVotes,
    normalizeState,
    active,
    propose,
    vote,
    moneyFactor: factor("money"),
    scienceFactor: factor("science"),
    foodFactor: factor("food"),
    warFactor: factor("war"),
    tickDaily,
  };
})(globalThis);
