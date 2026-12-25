"use strict";

// 0.50.0 — liderler (B6). Oyuncunun liderinin iki özelliği var ve küçük,
// kalıcı etkileri oluyor. Rakip ülkelerde lider 2,5–4 yılda bir seçimle ya
// da (istikrarı düşük ülkede) darbeyle değişiyor; yeni liderin tavrı da
// değişebiliyor (Saldırgan, Diplomat, Teknoloji odaklı) ve ilişkiler bundan
// etkileniyor. Adlar uydurma; gerçek kişiler kullanılmaz.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const L = (tr, en) => ({ tr, en });
  const lang = () => (data.i18n?.getLang?.() === "en" ? "en" : "tr");
  const pick = (text) => (isRecord(text) ? (text[lang()] ?? text.tr) : text);

  // Oyuncunun lideri: her oyunda ülkeye göre iki özellik.
  const TRAITS = {
    ekonomist: {
      icon: "💼",
      name: L("Ekonomist", "Economist"),
      effect: L("Gelir +%4", "Income +4%"),
      money: 1.04,
    },
    bilimci: {
      icon: "🔬",
      name: L("Bilim insanı", "Scientist"),
      effect: L("Bilim +%6", "Science +6%"),
      science: 1.06,
    },
    ciftci: {
      icon: "🌾",
      name: L("Çiftçi kökenli", "Farm-born"),
      effect: L("Gıda +%6", "Food +6%"),
      food: 1.06,
    },
    halkci: {
      icon: "🤝",
      name: L("Halkçı", "Populist"),
      effect: L(
        "İstikrar 60'ın altındayken ayda +2",
        "Stability +2 a month while below 60",
      ),
    },
    diplomat: {
      icon: "🕊",
      name: L("Diplomat", "Diplomat"),
      effect: L("Bütün ilişkiler ayda +1", "All relations +1 a month"),
    },
  };
  const TRAIT_IDS = Object.keys(TRAITS);

  // Rakip lideri değişme aralığı (gün) ve darbe eşiği.
  const TERM = [900, 1460];
  const COUP_STABILITY = 40;
  const PERSONALITIES = ["aggressive", "diplomatic", "tech"];
  // Yeni liderin tavrına göre oyuncuyla ilişkiye etkisi.
  const RELATION_SHIFT = { aggressive: -6, diplomatic: 6, tech: 0 };

  function hash(text) {
    let h = 2166136261;
    for (const ch of String(text)) {
      h ^= ch.codePointAt(0);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h;
  }

  function traitsFor(countryId) {
    const h = hash(`lider-${countryId}`);
    const first = TRAIT_IDS[h % TRAIT_IDS.length];
    const rest = TRAIT_IDS.filter((id) => id !== first);
    return [first, rest[Math.floor(h / 13) % rest.length]];
  }

  // Ad havuzu dünya haritasındaki ISO3 koduna göre seçilir ("TUR" →
  // Türkçe adlar); ilk lider haritadaki adla aynıdır.
  function countryOf(id) {
    const iso = data.war?.isoFor?.(id);
    return { id: typeof iso === "string" && iso ? iso : id };
  }

  // Kuşak numarasıyla yeni uydurma ad (aynı ülkede ard arda aynı ad çıkmaz).
  function nameFor(countryId, generation) {
    const country = countryOf(countryId);
    const pool = data.leaderNames?.poolFor?.(country);
    if (!pool || !generation)
      return data.leaderNames?.leaderFor?.(country) ?? "";
    const h = hash(`${countryId}#${generation}`);
    const first = pool.first[h % pool.first.length];
    const last = pool.last[Math.floor(h / 7) % pool.last.length];
    return `${first} ${last}`;
  }

  function firstTerm(countryId, day) {
    const h = hash(`donem-${countryId}`);
    return Math.round(num(day, 1) + TERM[0] + (h % (TERM[1] - TERM[0])));
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const s = isRecord(state.leaders) ? state.leaders : {};
    const playerTraits = Array.isArray(s.player?.traits)
      ? s.player.traits.filter((id) => TRAITS[id]).slice(0, 2)
      : [];
    const player = {
      name:
        typeof s.player?.name === "string" && s.player.name
          ? s.player.name
          : (data.leaderNames?.leaderFor?.(countryOf(state.countryId)) ?? ""),
      traits:
        playerTraits.length === 2 ? playerTraits : traitsFor(state.countryId),
    };
    const rivals = {};
    for (const rival of Array.isArray(state.rivals) ? state.rivals : []) {
      const old = isRecord(s.rivals?.[rival.id]) ? s.rivals[rival.id] : {};
      const generation = Math.max(0, Math.round(num(old.generation, 0)));
      rivals[rival.id] = {
        name:
          typeof old.name === "string" && old.name
            ? old.name
            : nameFor(rival.id, generation),
        generation,
        since: Math.round(num(old.since, 1)),
        next: Math.round(num(old.next, firstTerm(rival.id, state.day))),
        how: old.how === "coup" ? "coup" : "election",
      };
    }
    state.leaders = {
      player,
      rivals,
      monthDay: Math.round(num(s.monthDay, 0)),
    };
    return state;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (
      !isRecord(state.leaders) ||
      !isRecord(state.leaders.rivals) ||
      !isRecord(state.leaders.player)
    )
      normalizeState(state);
    return state.leaders;
  }

  function has(state, traitId) {
    return Boolean(ensure(state)?.player.traits.includes(traitId));
  }

  // ratesFor çarpanı: "money" | "food" | "science".
  function factor(state, kind) {
    const s = ensure(state);
    if (!s) return 1;
    let f = 1;
    for (const id of s.player.traits) f *= TRAITS[id]?.[kind] ?? 1;
    return f;
  }

  function rivalLeader(state, rivalId) {
    return ensure(state)?.rivals[rivalId] ?? null;
  }

  // Günlük: oyuncu liderinin aylık etkileri ve rakip lider değişimleri.
  // Dönüş: [{ rivalId, name, how, personality, before, shift }].
  function tickDaily(state, rng = Math.random) {
    const s = ensure(state);
    if (!s || state.ended) return [];
    const day = num(state.day, 1);
    if (day - s.monthDay >= 30) {
      s.monthDay = day;
      if (has(state, "halkci") && num(state.stability) < 60)
        state.stability = clamp(num(state.stability) + 2, 0, 100);
      if (has(state, "diplomat") && Array.isArray(state.diplomacy))
        for (const rel of state.diplomacy)
          rel.relation = clamp(num(rel.relation) + 1, 0, 100);
    }
    const changes = [];
    for (const rival of Array.isArray(state.rivals) ? state.rivals : []) {
      const entry = s.rivals[rival.id];
      if (!entry || day < entry.next) continue;
      const coup = num(rival.stability, 60) < COUP_STABILITY;
      const before = rival.personality;
      // Darbe çoğunlukla saldırgan bir lider getirir; seçim üç tavırdan
      // birini, öncekine biraz daha yakın olarak.
      let personality;
      if (coup) personality = rng() < 0.7 ? "aggressive" : "tech";
      else {
        const r = rng();
        personality =
          r < 0.4
            ? before
            : PERSONALITIES[Math.floor(rng() * PERSONALITIES.length)];
      }
      if (!PERSONALITIES.includes(personality)) personality = "diplomatic";
      rival.personality = personality;
      entry.generation += 1;
      entry.name = nameFor(rival.id, entry.generation);
      entry.since = day;
      entry.how = coup ? "coup" : "election";
      entry.next = day + TERM[0] + Math.floor(rng() * (TERM[1] - TERM[0]));
      if (coup) rival.stability = clamp(num(rival.stability) + 15, 0, 100);
      const shift =
        personality === before ? 0 : (RELATION_SHIFT[personality] ?? 0);
      const rel = Array.isArray(state.diplomacy)
        ? state.diplomacy.find((d) => d.countryId === rival.id)
        : null;
      if (rel && shift) rel.relation = clamp(num(rel.relation) + shift, 0, 100);
      changes.push({
        rivalId: rival.id,
        name: entry.name,
        how: entry.how,
        personality,
        before,
        shift,
      });
    }
    return changes;
  }

  // Türkçe bulunma eki: "Almanya'da", "ABD'de", "Japonya'da".
  function locative(name) {
    const word = String(name ?? "").trim();
    if (!word) return "";
    const letters = {
      A: "a",
      B: "be",
      C: "ce",
      D: "de",
      E: "e",
      F: "fe",
      G: "ge",
      H: "he",
      I: "ı",
      K: "ka",
      L: "le",
      M: "me",
      N: "ne",
      O: "o",
      P: "pe",
      R: "re",
      S: "se",
      T: "te",
      U: "u",
      V: "ve",
      Y: "ye",
      Z: "ze",
    };
    const spoken =
      word.length <= 4 && word === word.toUpperCase()
        ? (letters[word[word.length - 1]] ?? "e")
        : word.toLocaleLowerCase("tr-TR");
    const vowels = spoken.match(/[aeıioöuü]/g) || ["e"];
    const two = "aıou".includes(vowels[vowels.length - 1]) ? "a" : "e";
    const hard = /[fstkçşhp]$/.test(spoken) ? "t" : "d";
    return `${word}'${hard}${two}`;
  }

  function view(state) {
    const s = ensure(state);
    if (!s) return null;
    return {
      name: s.player.name,
      traits: s.player.traits.map((id) => ({
        id,
        icon: TRAITS[id].icon,
        name: pick(TRAITS[id].name),
        effect: pick(TRAITS[id].effect),
      })),
    };
  }

  data.leaders = {
    TRAITS,
    TERM,
    COUP_STABILITY,
    RELATION_SHIFT,
    traitsFor,
    nameFor,
    normalizeState,
    has,
    factor,
    rivalLeader,
    tickDaily,
    locative,
    view,
  };
})(globalThis);
