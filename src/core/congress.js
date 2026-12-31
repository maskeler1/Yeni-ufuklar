"use strict";

// 0.41.0 — dünya kongresi (B10). Zirveye katılınca iki karar oylanır; oyuncu
// birini destekler. Destek için diplomatik itibar harcanır (katılımcılarla
// ilişki −2). Geçen karar bir sonraki zirveye kadar (180 gün) geçerlidir.
// Ekonomi kararları (gelir, bilim, gıda, istikrar, ilişki) oyuncuya işler;
// 0.0.0-a17 — "Silah ambargosu" rakipler arası savaşları da seyrekleştirir
// (rival-wars.js). Eskiden dosya başı "bütün ülkeler" diyordu ama hiçbir
// karar rakiplere dokunmuyordu.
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
  // 0.0.0-a17 — madde 15, V12, Ö12: barışçı oyuncu yine 173 oylamanın
  // 173'ünü kazanıyordu. Şimdi:
  //  - olasılık tavanı zorluğa bağlı (Kolay %90, Normal %85, Zor %75; V5);
  //  - saldırgan liderli ülke öteki kararı destekler (olasılık −0,25) ve
  //    seninle oy vermezse karşı lobi yapar: +1 karşı oy (en çok 2);
  //  - arabuluculuk itibarı tam oy (rival-wars.js, en çok 2);
  //  - sayım "senin tarafın – karşı taraf": çoğunluk alan karar geçer,
  //    eşitlikte öteki karar geçer. Payda bütün oylardır (ülkeler + itibar
  //    + lobi); "5,5/5 oy" gibi paydadan büyük pay artık yazılmaz.
  const VOTE_RELATION = 60;
  const PASS_VOTES = 3; // eski sabit: lobi ve itibar yokken 5 ülkede çoğunluk
  const VOTE_COST = 2;
  const VOTE_CAP = { easy: 0.9, normal: 0.85, hard: 0.75 };
  const AGGRESSIVE_LEAN = 0.25;
  const DIPLOMATIC_LEAN = 0.1;
  const LOBBY_MAX = 2;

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
        "Savaş açmak ve savaş gideri %30 pahalı; ülkeler arası yeni savaş daha seyrek.",
        "Declaring and waging war costs 30% more; new wars between other countries are rarer.",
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

  function personaOf(state, id) {
    return (state?.rivals ?? []).find((r) => r?.id === id)?.personality;
  }
  function voteCap(state) {
    return VOTE_CAP[state?.difficulty] ?? VOTE_CAP.normal;
  }

  // 0.65.0 — bir ülkenin seninle oy verme olasılığı.
  function voteChance(state, d) {
    if (!d) return 0;
    if (data.war?.warWith?.(state, d.countryId)) return 0;
    if (data.diplomacy?.inCoalition?.(state, d.countryId)) return 0;
    const persona = personaOf(state, d.countryId);
    const base =
      0.05 +
      ((num(d.relation) - 40) / 40) * 0.9 +
      (persona === "diplomatic" ? DIPLOMATIC_LEAN : 0);
    const p = Math.min(voteCap(state), Math.max(0.05, base));
    // Saldırgan lider öteki kararı destekler: tavanın altına da iner.
    return persona === "aggressive" ? Math.max(0.05, p - AGGRESSIVE_LEAN) : p;
  }

  // Lobi yapabilecek ülke: saldırgan liderli, seninle savaşta değil (savaştaki
  // ve koalisyondaki ülke zaten karşı oy verir).
  function lobbies(state, d) {
    return personaOf(state, d?.countryId) === "aggressive";
  }

  // 0.0.0-a17 — Ö12: pencerede iki taraf. Beklenen oylar (kesin değil).
  function tally(state) {
    const list = state?.diplomacy ?? [];
    const rep = data.rivalWars?.reputation?.(state).votes ?? 0;
    let yours = 0;
    let theirs = 0;
    // Karşı lobi: seninle oy vermeyen saldırgan lider sayısının beklenen
    // değeri, LOBBY_MAX ile kesilmiş (küçük n, tam dağılım).
    let dist = [1];
    for (const d of list) {
      const p = voteChance(state, d);
      yours += p;
      theirs += 1 - p;
      if (!lobbies(state, d)) continue;
      const next = new Array(dist.length + 1).fill(0);
      dist.forEach((q, k) => {
        next[k] += q * p;
        next[k + 1] += q * (1 - p);
      });
      dist = next;
    }
    const lobby = dist.reduce((t, q, k) => t + q * Math.min(LOBBY_MAX, k), 0);
    return {
      countries: list.length,
      yours: yours + rep,
      theirs: theirs + lobby,
      reputation: rep,
      lobby,
      lobbyists: list.filter((d) => lobbies(state, d)).length,
      total: list.length + rep + lobby,
    };
  }

  // Beklenen oy sayısı (senin tarafın: ülkeler + itibar).
  function expectedVotes(state) {
    return tally(state).yours;
  }

  // Oy: backed desteklenen, other öteki karar. guests: zirve katılımcıları.
  function vote(state, backedId, otherId, guests = [], rng = Math.random) {
    const c = ensure(state);
    const backed = byId(backedId);
    const other = byId(otherId);
    if (!c || !backed || !other) return { ok: false, error: "resolution" };
    let yes = 0;
    let no = 0;
    let lobby = 0;
    for (const d of state.diplomacy ?? []) {
      if (rng() < voteChance(state, d)) yes += 1;
      else {
        no += 1;
        if (lobbies(state, d)) lobby += 1;
      }
    }
    lobby = Math.min(LOBBY_MAX, lobby);
    // 0.71.0 — B10: arabuluculuk itibarı oy ekler. 0.0.0-a17 — tam oy.
    const reputation = data.rivalWars?.reputation?.(state).votes ?? 0;
    const votes = yes + reputation;
    const against = no + lobby;
    for (const d of state.diplomacy ?? [])
      if (guests.includes(d.countryId))
        d.relation = Math.max(0, num(d.relation) - VOTE_COST);
    const passed = votes > against ? backed : other;
    const day = Math.round(num(state.day, 1));
    c.active = { id: passed.id, until: day + DURATION };
    c.history.push({ day, backed: backed.id, passed: passed.id });
    c.history = c.history.slice(-10);
    return {
      ok: true,
      passed,
      won: passed.id === backed.id,
      votes,
      against,
      yes,
      no,
      reputation,
      lobby,
      voters: votes + against,
      countries: (state.diplomacy ?? []).length,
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
    VOTE_CAP,
    AGGRESSIVE_LEAN,
    LOBBY_MAX,
    voteCap,
    tally,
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
