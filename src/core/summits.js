"use strict";

// 0.30.0 — Diplomatik zirveler, ittifak bloğu ve ortak proje.
//
// 200. günden sonra arada bir (150–210 günde bir) çok taraflı bir zirve
// toplanır. Zirveye ilişkisi 40 ve üstü olan rakipler gelir; en az iki
// katılımcı yoksa zirve toplanmaz. Oyuncu katılırsa bedel öder ve
// katılımcılarla ilişkisi artar; katılmazsa ilişki biraz düşer.
// "Ortak proje" zirvesi bilimi kalıcı artırır.
//
// İttifak bloğu: oyuncunun en az iki müttefiki varsa blok kurulur. Blok
// üyeleri zirvede ek ilişki kazanır ve ültimatom ihtimali yarıya iner.
//
// Oyun mantığı burada; ekran zirveyi olay penceresinde gösterir.
// Erişim: globalThis.YeniUfuklarData.summits
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const num = (v, fallback = 0) =>
    Number.isFinite(Number(v)) ? Number(v) : fallback;
  const clamp = (v) => Math.max(0, Math.min(100, v));
  const L = (tr, en) => ({ tr, en });

  const FIRST_DAY = 200;
  const GAP_MIN = 150;
  const GAP_SPREAD = 60;
  const MIN_RELATION = 40;
  const MIN_GUESTS = 2;
  const SKIP_DROP = 3;
  const BLOC_BONUS = 2;
  const BLOC_MIN = 2;

  const SUMMITS = [
    {
      id: "iklim",
      icon: "🌍",
      name: L("İklim zirvesi", "Climate summit"),
      text: L(
        "Ülkeler emisyon hedefi üzerinde anlaşmak için toplanıyor.",
        "Countries meet to agree on emission targets.",
      ),
      share: 0.03,
      gain: 6,
      effect: { stability: 2 },
      effectText: L("istikrar +2", "stability +2"),
    },
    {
      id: "ticaret",
      icon: "🤝",
      name: L("Ticaret zirvesi", "Trade summit"),
      text: L(
        "Gümrük vergilerini düşürecek çok taraflı bir anlaşma masada.",
        "A multilateral deal to cut tariffs is on the table.",
      ),
      share: 0.04,
      gain: 5,
      effect: { money: 2 },
      effectText: L("gelir kalıcı +%2", "income +2% for good"),
    },
    {
      id: "guvenlik",
      icon: "🛡️",
      name: L("Güvenlik zirvesi", "Security summit"),
      text: L(
        "Ortak savunma ve sınır güvenliği konuşulacak.",
        "Joint defence and border security are on the agenda.",
      ),
      share: 0.03,
      gain: 7,
      // 0.67.0 — eskiden etkisi yoktu, metin "ilişki +7 · ilişki daha çok
      // artar" diye aynı şeyi iki kez söylüyordu (madde 45).
      effect: { factions: { ordu: 3 } },
      effectText: L("ordu memnuniyeti +3", "army satisfaction +3"),
    },
    {
      id: "ortak-proje",
      icon: "🔬",
      name: L("Ortak proje zirvesi", "Joint project summit"),
      text: L(
        "Katılımcılar ortak bir bilim projesine para koymayı öneriyor.",
        "The guests propose pooling money into a joint science project.",
      ),
      share: 0.07,
      gain: 8,
      effect: { science: 5 },
      effectText: L("bilim kalıcı +%5", "science +5% for good"),
    },
  ];

  function normalizeState(state) {
    if (!state) return;
    const s = state.summits;
    if (!s || typeof s !== "object" || Array.isArray(s)) {
      state.summits = { next: FIRST_DAY, held: 0, joined: 0, last: null };
      return;
    }
    s.next = Math.max(0, Math.floor(num(s.next, FIRST_DAY)));
    s.held = Math.max(0, Math.floor(num(s.held)));
    s.joined = Math.max(0, Math.floor(num(s.joined)));
    if (typeof s.last !== "string") s.last = null;
  }

  // İlişkiler state.diplomacy'de: { countryId, relation, alliance }.
  function blocOf(state) {
    return (state?.diplomacy ?? [])
      .filter((d) => d?.alliance)
      .map((d) => d.countryId);
  }

  function hasBloc(state) {
    return blocOf(state).length >= BLOC_MIN;
  }

  function guestsOf(state) {
    return (state?.diplomacy ?? [])
      .filter(
        (d) =>
          num(d?.relation) >= MIN_RELATION &&
          !data.war?.warWith?.(state, d.countryId),
      )
      .map((d) => d.countryId);
  }

  // Zirvenin bedeli: hazinenin payı, en az birkaç günlük gelir kadar değil
  // yalnız hazineye göre; hazine boşsa bedel küçük kalır.
  // 0.75.0 — "hazine" rezervlerin satış değerini de sayar
  // (centralBank.wealth); hazineyi rezerve park edip zirveyi ~60 kat ucuza
  // getirmek kapandı.
  function costOf(state, summit) {
    const w = Number(data.centralBank?.wealth?.(state));
    const base = Number.isFinite(w) ? w : num(state?.money);
    // 0.0.0-a12 — taban fiyat ölçeğiyle (eskiden sabit 50): hazinesini
    // harcayan oyuncu geç oyunda 0,12 günlük gelire katılıyordu.
    const floor = Number(data.config?.price?.(state, 50)) || 50;
    return Math.max(floor, Math.round(base * summit.share));
  }

  // Günlük: zamanı geldiyse zirve önerisi döndürür (oyuncuya sorulur).
  function tick(state, rng = Math.random) {
    if (!state) return null;
    if (!state.summits) normalizeState(state);
    const s = state.summits;
    if (num(state.day) < s.next) return null;
    s.next = Math.floor(num(state.day) + GAP_MIN + rng() * GAP_SPREAD);
    const guests = guestsOf(state);
    if (guests.length < MIN_GUESTS) return null;
    // Aynı zirve iki kez üst üste gelmez.
    const pool = SUMMITS.filter((x) => x.id !== s.last);
    const summit = pool[Math.floor(rng() * pool.length)] ?? SUMMITS[0];
    s.last = summit.id;
    s.held += 1;
    return {
      summit,
      guests,
      cost: costOf(state, summit),
      bloc: hasBloc(state),
    };
  }

  function raise(state, id, amount) {
    const d = (state.diplomacy ?? []).find((x) => x.countryId === id);
    if (d) d.relation = clamp(num(d.relation) + amount);
  }

  // Katıl: bedel düşülmüş olmalı (olay penceresi düşer). Etkileri uygular.
  function join(state, offer) {
    const bloc = new Set(blocOf(state));
    const bonus = hasBloc(state) ? BLOC_BONUS : 0;
    for (const id of offer.guests)
      raise(state, id, offer.summit.gain + (bloc.has(id) ? bonus : 0));
    const e = offer.summit.effect;
    const m = state.multipliers ?? (state.multipliers = {});
    if (e.money) m.money = num(m.money, 1) * (1 + e.money / 100);
    if (e.science) m.science = num(m.science, 1) * (1 + e.science / 100);
    if (e.stability)
      state.stability = Math.min(100, num(state.stability) + e.stability);
    if (e.factions && state.factions)
      for (const [id, v] of Object.entries(e.factions))
        if (Number.isFinite(state.factions[id]))
          state.factions[id] = clamp(state.factions[id] + v);
    if (bonus) state.stability = Math.min(100, num(state.stability) + 1);
    state.summits.joined += 1;
  }

  function skip(state, offer) {
    for (const id of offer.guests) raise(state, id, -SKIP_DROP);
  }

  // Ültimatom ihtimalinin çarpanı (blok varsa yarıya iner).
  function threatFactor(state) {
    return hasBloc(state) ? 0.5 : 1;
  }

  data.summits = {
    FIRST_DAY,
    MIN_RELATION,
    MIN_GUESTS,
    SKIP_DROP,
    SUMMITS,
    normalizeState,
    blocOf,
    hasBloc,
    guestsOf,
    costOf,
    tick,
    join,
    skip,
    threatFactor,
  };
})(globalThis);
