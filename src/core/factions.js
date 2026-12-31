"use strict";

// FAZ4 — İç siyaset / hizipler: dört hizip memnuniyeti, yatırım etkileri,
// grev/ayaklanma/darbe riski ve memnuniyet bonusları (gelir/bilim/gıda +
// savunma indirimi). Tek bakan sistemi vardır: kabinede (ministers.js) bir
// bakanlığa atama yapılınca o bakanlığın bağlı olduğu hizip memnun olur.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const FACTIONS = [
    { id: "sanayiciler", icon: "🏭" },
    { id: "ciftciler", icon: "🌾" },
    { id: "ordu", icon: "🎖" },
    { id: "aydinlar", icon: "🎓" },
  ];
  const DEFAULT = 50;
  // 0.36.0 — ülkenin kendi siyasi yapısı: hiziplerin başlangıç memnuniyeti
  // ve kendiliğinden döndükleri değer ülkeye göre değişir. Eskiden aynı
  // hamlelerle Türkiye ve ABD'de hizipler virgülüne kadar aynıydı.
  const HOME = {
    turkiye: { sanayiciler: 54, ciftciler: 58, ordu: 62, aydinlar: 44 },
    abd: { sanayiciler: 62, ciftciler: 50, ordu: 60, aydinlar: 54 },
    brezilya: { sanayiciler: 48, ciftciler: 64, ordu: 52, aydinlar: 46 },
    almanya: { sanayiciler: 63, ciftciler: 46, ordu: 44, aydinlar: 62 },
    hindistan: { sanayiciler: 52, ciftciler: 62, ordu: 56, aydinlar: 50 },
    japonya: { sanayiciler: 62, ciftciler: 46, ordu: 42, aydinlar: 60 },
  };
  function homeOf(state, id) {
    // Senaryo (Krizde Ülke, Zengin İstikrarsız) ilk 3 yıl hizipleri aşağı
    // çeker; Zengin İstikrarsız'da Sanayiciler hariç.
    const shift =
      state?.scenario === "zengin" && id === "sanayiciler"
        ? 0
        : (data.scenarios?.factionShift?.(state) ?? 0);
    return (HOME[state?.countryId]?.[id] ?? DEFAULT) + shift;
  }
  const MIN = 0;
  const MAX = 100;
  const BONUS_THRESHOLD = 70;
  const STRIKE_THRESHOLD = 30;
  const CRISIS_THRESHOLD = 10;
  // Bakanlık → hizip bağı (kabine ataması memnuniyeti böyle etkiler).
  const MINISTRY_FACTION = {
    sanayi: "sanayiciler",
    enerji: "sanayiciler",
    hazine: "sanayiciler",
    calisma: "sanayiciler",
    ulasim: "sanayiciler",
    tarim: "ciftciler",
    savunma: "ordu",
    icisleri: "ordu",
    egitim: "aydinlar",
    saglik: "aydinlar",
    adalet: "aydinlar",
    disisleri: "aydinlar",
  };
  const APPOINT_GAIN = 6;
  const APPOINT_LOSS = 1;

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const clamp = (value) => Math.max(MIN, Math.min(MAX, value));
  const t = (key) => (data.i18n ? data.i18n.t(key) : key);

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const source = isRecord(state.factions) ? state.factions : {};
    const next = {};
    for (const { id } of FACTIONS) {
      const value = source[id];
      next[id] = Number.isFinite(value) ? clamp(value) : homeOf(state, id);
    }
    state.factions = next;
    // Eski ayrı "hizibe bakan atama" sistemi kaldırıldı.
    delete state.ministerDay;
    return state;
  }

  const INVESTMENT_EFFECTS = {
    industry: { sanayiciler: 6, ordu: 1, ciftciler: -3, aydinlar: -2 },
    power: { sanayiciler: 4, ciftciler: 1, ordu: 1, aydinlar: -1 },
    farm: { ciftciler: 8, sanayiciler: -1 },
    lab: { aydinlar: 7, ordu: 2, sanayiciler: -1, ciftciler: -1 },
    datacenter: { aydinlar: 4, sanayiciler: 3, ciftciler: -1 },
    satellite: { ordu: 4, aydinlar: 3, ciftciler: -1 },
    // 0.0.0-a27 — Ö27: Akıllı fabrika.
    smartfactory: { sanayiciler: 5, aydinlar: 3, ciftciler: -2 },
  };
  const RESEARCH_EFFECT = {
    aydinlar: 5,
    ordu: 1,
    sanayiciler: -1,
    ciftciler: -1,
  };

  // 0.27.0: uçlara yaklaştıkça aynı yatırım daha az etki eder; böylece
  // sürekli aynı yatırım hizbi 100'e kilitlemez, ama %70 bonusu
  // bilinçli bir oyunla tutulabilir.
  function scaledDelta(value, delta) {
    if (delta > 0) return delta * Math.min(1, (MAX - value) / 40);
    if (delta < 0) return delta * Math.min(1, (value - MIN) / 40);
    return 0;
  }

  function applyEffect(state, effect) {
    if (!isRecord(state)) return;
    normalizeState(state);
    for (const [id, delta] of Object.entries(effect)) {
      if (id in state.factions)
        state.factions[id] = clamp(
          state.factions[id] + scaledDelta(state.factions[id], delta),
        );
    }
  }

  // Aynı gün art arda yapılan yatırımlar hizbi giderek daha az etkiler
  // (2. yatırım yarı, 3. üçte bir…): tek günde 16 sanayi bölgesi kurmak
  // sanayicileri bir anda 100'e çıkarmaz.
  function applyInvestment(state, projectId) {
    const effect = INVESTMENT_EFFECTS[projectId];
    if (!effect) return false;
    const day = Number(state?.day) || 0;
    const mark = isRecord(state.factionInvestDay) ? state.factionInvestDay : {};
    const count = mark.day === day ? Number(mark.count) || 0 : 0;
    state.factionInvestDay = { day, count: count + 1 };
    const factor = 1 / (count + 1);
    const scaled = {};
    for (const [id, delta] of Object.entries(effect))
      scaled[id] = delta * factor;
    applyEffect(state, scaled);
    noteDemand(state, "invest", projectId);
    return true;
  }

  function applyResearch(state) {
    applyEffect(state, RESEARCH_EFFECT);
    noteDemand(state, "research", null);
    return true;
  }

  function incomeBonus(state) {
    const factions = isRecord(state?.factions) ? state.factions : null;
    return {
      money: factions && factions.sanayiciler >= BONUS_THRESHOLD ? 1.1 : 1,
      food: factions && factions.ciftciler >= BONUS_THRESHOLD ? 1.15 : 1,
      science: factions && factions.aydinlar >= BONUS_THRESHOLD ? 1.15 : 1,
    };
  }

  function costFactor(state) {
    const factions = isRecord(state?.factions) ? state.factions : null;
    return factions && factions.sanayiciler >= BONUS_THRESHOLD ? 0.9 : 1;
  }

  function defenseFactor(state) {
    const factions = isRecord(state?.factions) ? state.factions : null;
    return factions && factions.ordu >= BONUS_THRESHOLD ? 0.8 : 1;
  }

  // 0.35.0 — tek günde en çok 12 puan: darbe eskiden bir günde 18 puan
  // düşürüyordu. Para kaybı gelirle büyür (config.price).
  const CRISIS_EFFECTS = {
    grev: { stability: -6, money: -80 },
    ayaklanma: { stability: -10, money: -150 },
    darbe: { stability: -12, money: -250 },
  };

  const DRIFT = 0.015;

  // Her hizbin günlük kendiliğinden değişimi (oyunun gidişatına göre).
  //  Çiftçiler: gıda azsa küser, ambar doluysa memnun.
  //  Sanayiciler: %50 üstü enflasyon ve kemer sıkma küstürür, büyüme memnun eder.
  //  Ordu: kaybedilen savaş küstürür, kazanılan memnun eder.
  //  Aydınlar: kemer sıkma ve hiç laboratuvarı olmayan ülke küstürür.
  function dailyPressure(state) {
    const out = { sanayiciler: 0, ciftciler: 0, ordu: 0, aydinlar: 0 };
    const food = Number(state.food);
    if (Number.isFinite(food)) {
      if (food <= 40) out.ciftciler -= 0.2;
      else if (food >= 400) out.ciftciler += 0.04;
    }
    const inflation = Number(data.currency?.inflationOf?.(state));
    if (Number.isFinite(inflation) && inflation >= 50) out.sanayiciler -= 0.1;
    if (state.taxPolicy === "growth") out.sanayiciler += 0.05;
    else if (state.taxPolicy === "austerity") {
      out.sanayiciler -= 0.05;
      out.aydinlar -= 0.03;
    }
    const wars = Array.isArray(state.wars)
      ? state.wars.filter((w) => w && w.phase === "active")
      : [];
    for (const war of wars) {
      const playerAttacks = war.attacker?.countryId === state.countryId;
      const front = Number(war.front) || 50;
      const ours = playerAttacks ? front : 100 - front;
      if (ours < 40) out.ordu -= 0.3;
      else if (ours > 60) out.ordu += 0.15;
    }
    if (Number(state.labs) === 0 && Number(state.day) > 60)
      out.aydinlar -= 0.03;
    return out;
  }

  function advance(state, rng = Math.random) {
    if (!isRecord(state)) return [];
    normalizeState(state);
    // Risk, gün başı değerlerine göre hesaplanır (bonuslar aynı gün korunur).
    let lowestId = FACTIONS[0].id;
    for (const { id } of FACTIONS)
      if (state.factions[id] < state.factions[lowestId]) lowestId = id;
    const lowest = state.factions[lowestId];
    let kind = null;
    // 0.66.0 — Kolay'da hizip krizleri de seyrek (karar 5); Normal ve Zor
    // eskisi gibi.
    const scale = Math.min(1, data.config?.crisisScale?.(state) ?? 1);
    if (lowest <= CRISIS_THRESHOLD) {
      const roll = rng();
      if (roll < 0.15 * scale) kind = "darbe";
      else if (roll < 0.3 * scale) kind = "ayaklanma";
    } else if (lowest <= STRIKE_THRESHOLD && rng() < 0.12 * scale) {
      kind = "grev";
    }
    let outcomes = [];
    if (kind) {
      const factor = defenseFactor(state);
      const effect = CRISIS_EFFECTS[kind];
      const name = t(`fac.${lowestId}`);
      outcomes = [
        {
          kind,
          faction: lowestId,
          title: t(`fac.crisis.${kind}.title`),
          detail: t(`fac.crisis.${kind}.detail`).replace("{n}", name),
          toast: t(`fac.crisis.${kind}.toast`),
          stabilityDelta: Math.round(effect.stability * factor),
          moneyDelta: Math.round(
            (data.config?.price
              ? data.config.price(state, effect.money)
              : effect.money) * factor,
          ),
        },
      ];
    }
    // 0.27.0: memnuniyet eskiden her gün 0,5 puan 50'ye dönüyordu; uzun
    // oyunlarda dört hizip hep %50–57'de kalıyor, %70 bonusu ve %30 grevi
    // hiç görülmüyordu. Dönüş artık uzaklığın günde %1,5'i (yarı ömür ~46
    // gün) ve her hizip ülkenin gidişatına göre kendiliğinden kıpırdar.
    const pressure = dailyPressure(state);
    // 0.84.0 — Kolay'da küsen hizip ülkenin olağan değerine iki kat hızlı
    // döner (karar 5); memnun hizip eskisi gibi döner. Normal ve Zor aynı.
    const recovery =
      Number(
        data.config?.difficultySettings?.[state.difficulty]?.factionRecovery,
      ) || 1;
    for (const { id } of FACTIONS) {
      let value = state.factions[id] + (pressure[id] ?? 0);
      // Talebi karşılanan hizip 120 gün 50'ye dönmez.
      if (!isLoyal(state, id)) {
        const home = homeOf(state, id);
        value -= (value - home) * (value < home ? DRIFT * recovery : DRIFT);
      }
      state.factions[id] = clamp(Math.round(value * 100) / 100);
    }
    return outcomes;
  }

  // 0.73.0 — hizip etkisi bakanlık başına 60 günde bir. Eskiden her
  // atama etki veriyordu; iki aday arasında 60 tıkla bütün hizipler 90'ın
  // üstüne, meclis desteği %55'ten %88'e çıkıyordu. Son etkinin günü kayıtta
  // (`cabinet.factionGainDay[bakanlık]`); görevden alma etkiyi geri almaz.
  const APPOINT_COOLDOWN = 60;

  function gainDays(state) {
    if (!isRecord(state)) return {};
    if (!isRecord(state.cabinet)) state.cabinet = {};
    if (!isRecord(state.cabinet.factionGainDay))
      state.cabinet.factionGainDay = {};
    return state.cabinet.factionGainDay;
  }

  /** Bakanlığa yapılacak atamanın hizip etkisi için kalan gün (0 = hazır). */
  function appointmentWait(state, ministryId) {
    if (!isRecord(state) || !MINISTRY_FACTION[ministryId]) return 0;
    const last = isRecord(state.cabinet?.factionGainDay)
      ? state.cabinet.factionGainDay[ministryId]
      : undefined;
    if (!Number.isFinite(last)) return 0;
    const day = Number(state.day) || 0;
    return Math.max(0, last + APPOINT_COOLDOWN - day);
  }

  // Kabineye bakan atandığında çağrılır: bağlı hizip +6, diğerleri −1.
  // Bekleme dolmadıysa hiçbir hizip değişmez ve null döner.
  function applyAppointment(state, ministryId) {
    const factionId = MINISTRY_FACTION[ministryId];
    if (!isRecord(state) || !factionId) return null;
    normalizeState(state);
    if (appointmentWait(state, ministryId) > 0) return null;
    gainDays(state)[ministryId] = Number.isInteger(state.day) ? state.day : 0;
    state.factions[factionId] = clamp(state.factions[factionId] + APPOINT_GAIN);
    for (const { id } of FACTIONS) {
      if (id !== factionId)
        state.factions[id] = clamp(state.factions[id] - APPOINT_LOSS);
    }
    return factionId;
  }

  // ------------------------------------------------------------ TALEPLER
  // 0.29.0 — hizip talepleri: 60. günden sonra 45–75 günde bir bir hizip
  // somut bir istekte bulunur (30 gün süre). Karşılanırsa hizip +12 ve
  // 120 gün 50'ye dönmez (memnuniyet kalıcı olur); süre dolarsa −8.
  const DEMAND_START = 60;
  const DEMAND_DAYS = 30;
  const DEMAND_GAP = [45, 75];
  const DEMAND_REWARD = 12;
  const DEMAND_PENALTY = 8;
  const DEMAND_LOYAL_DAYS = 120;
  const DEMANDS = {
    ciftciler: [
      { kind: "invest", target: "farm", count: 2 },
      { kind: "food", count: 300 },
      { kind: "law" },
    ],
    sanayiciler: [
      { kind: "invest", target: "industry", count: 2 },
      { kind: "policy", target: "growth" },
      { kind: "law" },
    ],
    ordu: [
      { kind: "invest", target: "power", count: 2 },
      { kind: "recruit", count: 2000 },
      { kind: "law" },
    ],
    aydinlar: [
      { kind: "invest", target: "lab", count: 1 },
      { kind: "research", count: 1 },
      { kind: "law" },
    ],
  };
  // 0.39.0 — hizip yasa ister (B4): kendisine yarayan bir yasa seçeneği.
  // 45 gün içinde geçmezse hizip −8 ve 120 gün meclisi tıkar (destek −10).
  const LAW_DEMAND_DAYS = 45;
  const OBSTRUCT_DAYS = 120;
  const OBSTRUCT_SUPPORT = 10;
  function lawWish(state, faction, rng) {
    const laws = data.laws?.LAWS ?? [];
    const wishes = [];
    for (const law of laws)
      for (const option of law.options)
        if (
          (option.factions?.[faction] ?? 0) >= 3 &&
          state.laws?.[law.id] !== option.id
        )
          wishes.push({ law: law.id, option: option.id });
    if (!wishes.length) return null;
    return wishes[Math.floor(rng() * wishes.length)];
  }
  function obstructOf(state) {
    const o = state?.factionObstruct;
    if (!isRecord(o) || !Number.isFinite(o.until)) return null;
    return (Number(state.day) || 0) < o.until ? o : null;
  }

  function demandOf(state) {
    return isRecord(state?.factionDemand) ? state.factionDemand : null;
  }

  function noteDemand(state, kind, target, amount = 1) {
    const d = demandOf(state);
    if (!d || d.kind !== kind) return;
    if (d.target && target && d.target !== target) return;
    d.progress = (Number(d.progress) || 0) + amount;
  }

  function demandDone(state, d) {
    if (d.kind === "food") return Number(state.food) >= d.count;
    if (d.kind === "policy") return state.taxPolicy === d.target;
    if (d.kind === "law") return state.laws?.[d.target] === d.option;
    return (Number(d.progress) || 0) >= d.count;
  }

  function demandProgress(state, d) {
    if (d.kind === "food")
      return {
        now: Math.min(d.count, Math.round(Number(state.food) || 0)),
        of: d.count,
      };
    if (d.kind === "policy")
      return { now: state.taxPolicy === d.target ? 1 : 0, of: 1 };
    if (d.kind === "law")
      return { now: state.laws?.[d.target] === d.option ? 1 : 0, of: 1 };
    return { now: Math.min(d.count, Number(d.progress) || 0), of: d.count };
  }

  // Günlük: yeni talep, tamamlanma ya da süre dolumu. Dönen olay arayüz
  // içindir ({type:"new"|"met"|"failed", demand}).
  function tickDemand(state, rng = Math.random) {
    if (!isRecord(state)) return null;
    normalizeState(state);
    const day = Number(state.day) || 0;
    const d = demandOf(state);
    if (d) {
      if (demandDone(state, d)) {
        state.factions[d.faction] = clamp(
          state.factions[d.faction] + DEMAND_REWARD,
        );
        state.factionLoyal = {
          ...(isRecord(state.factionLoyal) ? state.factionLoyal : {}),
          [d.faction]: day + DEMAND_LOYAL_DAYS,
        };
        state.factionDemand = null;
        state.factionDemandNext =
          day +
          DEMAND_GAP[0] +
          Math.floor(rng() * (DEMAND_GAP[1] - DEMAND_GAP[0]));
        return { type: "met", demand: d };
      }
      if (day >= d.until) {
        state.factions[d.faction] = clamp(
          state.factions[d.faction] - DEMAND_PENALTY,
        );
        if (d.kind === "law")
          state.factionObstruct = {
            faction: d.faction,
            until: day + OBSTRUCT_DAYS,
          };
        state.factionDemand = null;
        state.factionDemandNext =
          day +
          DEMAND_GAP[0] +
          Math.floor(rng() * (DEMAND_GAP[1] - DEMAND_GAP[0]));
        return { type: "failed", demand: d };
      }
      return null;
    }
    if (day < DEMAND_START) return null;
    if (!Number.isFinite(state.factionDemandNext))
      state.factionDemandNext = day + Math.floor(rng() * 20);
    if (day < state.factionDemandNext) return null;
    // En düşük memnuniyetli iki hizipten biri talepte bulunur.
    const sorted = FACTIONS.map((f) => f.id).sort(
      (a, b) => state.factions[a] - state.factions[b],
    );
    const faction = sorted[rng() < 0.7 ? 0 : 1];
    const options = DEMANDS[faction];
    const spec = options[Math.floor(rng() * options.length)];
    if (spec.kind === "policy" && state.taxPolicy === spec.target) return null;
    if (spec.kind === "food" && Number(state.food) >= spec.count) return null;
    const wish = spec.kind === "law" ? lawWish(state, faction, rng) : null;
    if (spec.kind === "law" && !wish) return null;
    const demand = {
      faction,
      kind: spec.kind,
      target: wish ? wish.law : (spec.target ?? null),
      option: wish ? wish.option : undefined,
      count: spec.count ?? 1,
      progress: 0,
      day,
      until: day + (wish ? LAW_DEMAND_DAYS : DEMAND_DAYS),
    };
    if (!wish) delete demand.option;
    state.factionDemand = demand;
    return { type: "new", demand };
  }

  function isLoyal(state, factionId) {
    const until = state?.factionLoyal?.[factionId];
    return Number.isFinite(until) && (Number(state.day) || 0) < until;
  }

  data.factions = {
    DEMANDS,
    OBSTRUCT_SUPPORT,
    obstructOf,
    DEMAND_DAYS,
    tickDemand,
    noteDemand,
    demandOf,
    demandProgress,
    isLoyal,
    FACTIONS,
    DEFAULT,
    HOME,
    homeOf,
    BONUS_THRESHOLD,
    STRIKE_THRESHOLD,
    CRISIS_THRESHOLD,
    MINISTRY_FACTION,
    INVESTMENT_EFFECTS,
    APPOINT_GAIN,
    APPOINT_LOSS,
    APPOINT_COOLDOWN,
    appointmentWait,
    normalizeState,
    applyInvestment,
    applyResearch,
    incomeBonus,
    costFactor,
    defenseFactor,
    advance,
    dailyPressure,
    DRIFT,
    applyAppointment,
  };
})(globalThis);
