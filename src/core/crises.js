"use strict";

// FAZ7 — Büyük krizler: rastgele olay katmanının ÜSTÜNDE seyrek, ağır
// olaylar (deprem / salgın / ekonomik kriz). Yatırımları (bina seviyeleri)
// doğrudan azaltır, istikrar/hazine/gıda-bilim vurur.30 gün bekleme +
// %4 tetik olasılığı (15. günden itibaren).
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const TRIGGER_DAY = 15;
  // 0.47.0 — büyük kriz seyrekleşti: "Salgın" 10 yılda 23–31 kez (yılda
  // ~3) çıkıyordu. Bekleme 30 günden 90 güne, ihtimal %4'ten %3'e; aynı
  // kriz üst üste gelmez.
  const COOLDOWN = 90;
  const CHANCE = 0.03;

  const CRISIS_TYPES = [
    {
      id: "deprem",
      icon: "🌍",
      get title() {
        return data.i18n?.getLang?.() === "en"
          ? "Major earthquake"
          : "Büyük deprem";
      },
      get detail() {
        return data.i18n?.getLang?.() === "en"
          ? "Industrial and defence infrastructure was damaged; emergency spending strained the treasury."
          : "Sanayi ve savunma altyapısı hasar gördü; acil yardım harcamaları hazineyi zorladı.";
      },
      get toast() {
        return data.i18n?.getLang?.() === "en"
          ? "Earthquake: infrastructure damage and emergency spending!"
          : "Deprem oldu: altyapı hasarı ve acil harcama!";
      },
      effects: {
        stability: -12,
        money: -150,
        food: -40,
        buildings: { industry: -1, power: -1 },
      },
    },
    {
      id: "salgin",
      icon: "🦠",
      get title() {
        return data.i18n?.getLang?.() === "en" ? "Epidemic" : "Salgın";
      },
      get detail() {
        return data.i18n?.getLang?.() === "en"
          ? "The epidemic hit food stocks and labs; production slowed."
          : "Salgın gıda stoklarını ve laboratuvarları vurdu; üretim yavaşladı.";
      },
      get toast() {
        return data.i18n?.getLang?.() === "en"
          ? "Epidemic: food and science output collapsed!"
          : "Salgın: gıda ve bilim üretimi çöktü!";
      },
      effects: {
        stability: -10,
        science: -40,
        food: -60,
        buildings: { farms: -1, labs: -1 },
      },
    },
    {
      id: "kriz",
      icon: "📉",
      get title() {
        return data.i18n?.getLang?.() === "en"
          ? "Economic crisis"
          : "Ekonomik kriz";
      },
      get detail() {
        return data.i18n?.getLang?.() === "en"
          ? "A financial crash drained the treasury and industry; confidence was shaken."
          : "Finansal çöküş hazineyi ve sanayiyi eritti; güven sarsıldı.";
      },
      get toast() {
        return data.i18n?.getLang?.() === "en"
          ? "Economic crisis: treasury and industry melted away!"
          : "Ekonomik kriz: hazine ve sanayi eridi!";
      },
      effects: {
        // 0.35.0 — tek günde en çok 12 puan (eskiden 15).
        stability: -12,
        moneyPct: 0.15,
        buildings: { industry: -1 },
      },
    },
  ];

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    if (!Number.isFinite(state.crisisLastDay) || state.crisisLastDay < 0)
      state.crisisLastDay = 0;
    return state;
  }

  function applyEffects(state, effects) {
    const result = {
      stabilityDelta: effects.stability ?? 0,
      // 0.61.0 — krizin hazine kaybı gelirle büyür (eskiden sabit −150,
      // geç oyunda günlük gelirin %2'si).
      moneyDelta: effects.money
        ? (data.config?.price?.(state, effects.money) ?? effects.money)
        : 0,
      foodDelta: effects.food ?? 0,
      scienceDelta: effects.science ?? 0,
      buildings: {},
    };
    // 0.0.0-a3 — yüzdeli kayıp "hazine + rezervlerin satış değeri"nden
    // (centralBank.wealth) hesaplanır; hazine yetmezse kalanı rezervden
    // satılır. Eskiden hazineyi rezerve park eden kaybı ~60 kat küçültüyordu.
    let fromReserve = 0;
    if (effects.moneyPct) {
      const w = Number(data.centralBank?.wealth?.(state));
      const base = Number.isFinite(w) ? w : state.money;
      const loss = Math.round(base * effects.moneyPct);
      result.moneyDelta -= loss;
      const short = loss - Math.max(0, state.money);
      if (short > 0) {
        // Satış hazineye girer ve hemen kayba gider.
        fromReserve = Number(data.centralBank?.liquidate?.(state, short)) || 0;
      }
    }
    state.stability = Math.max(
      0,
      Math.min(100, state.stability + result.stabilityDelta),
    );
    state.money = Math.max(0, state.money + result.moneyDelta);
    if (fromReserve) result.fromReserve = fromReserve;
    state.food = Math.max(0, (state.food ?? 0) + result.foodDelta);
    state.science = Math.max(0, (state.science ?? 0) + result.scienceDelta);
    for (const [key, delta] of Object.entries(effects.buildings ?? {})) {
      if (!Number.isFinite(state[key])) continue;
      const before = state[key];
      // Kriz yalnız yıkar: eskiden üst sınır 6 olduğu için 20 sanayisi
      // olan oyuncunun sanayisi tek depremde 6'ya iniyordu.
      state[key] = Math.max(0, before + delta);
      result.buildings[key] = state[key] - before;
    }
    return result;
  }

  // Tetik: gün ≥15, son krizden ≥30 gün, %4 olasılık. rng test için verilebilir.
  function advance(state, rng = Math.random) {
    if (!isRecord(state) || state.ended) return null;
    const day = Number.isFinite(state.day) ? state.day : 1;
    if (day < TRIGGER_DAY) return null;
    const lastDay = Number.isFinite(state.crisisLastDay)
      ? state.crisisLastDay
      : 0;
    // lastDay0 = henüz kriz olmadı → yalnız ilk eşik (15) geçerli;
    // ilk krizden sonra30 gün bekleme uygulanır.
    if (lastDay > 0 && day - lastDay < COOLDOWN) return null;
    if (rng() >= CHANCE * (data.config?.crisisScale?.(state) ?? 1)) return null;
    const roll = rng();
    const pool = CRISIS_TYPES.filter((c) => c.id !== state.crisisLastType);
    const list = pool.length ? pool : CRISIS_TYPES;
    const type =
      list[Math.min(list.length - 1, Math.floor(roll * list.length))];
    state.crisisLastType = type.id;
    const moneyBefore = state.money;
    const outcome = applyEffects(state, type.effects);
    state.crisisLastDay = day;
    // 1. aşama: kriz deftere "olaylar" gideri olarak yazılır, piyasalar
    // güvenli limana kaçar (altın ve dolar yükselir).
    // 0.0.0-a3 — rezervden satılan kısım deftere zaten "rezerv" geliri
    // olarak yazıldı; olay gideri yalnız kaybın kendisidir.
    data.centralBank?.record?.(
      state,
      "olaylar",
      state.money - moneyBefore - (outcome.fromReserve ?? 0),
    );
    data.markets?.shock?.(state, "crisis", { countries: [state.countryId] });
    return {
      kind: type.id,
      icon: type.icon,
      title: type.title,
      detail: type.detail,
      toast: type.toast,
      ...outcome,
    };
  }

  data.crises = {
    TRIGGER_DAY,
    COOLDOWN,
    CHANCE,
    CRISIS_TYPES,
    normalizeState,
    applyEffects,
    advance,
  };
})(globalThis);
