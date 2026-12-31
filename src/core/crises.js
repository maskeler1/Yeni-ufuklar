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

  // 0.0.0-a20 — madde 61, Ö30: krizin yıktığı tesis bölge sayacından da
  // düşer (eskiden yalnız ülke toplamından düşüyor, bölge dengesi ve bölge
  // görünümü yıkılan tesisi saymaya devam ediyordu) ve REBUILD_DAYS gün
  // boyunca yarı fiyatına yeniden kurulabilir.
  const REBUILD_DAYS = 30;
  const REBUILD_PRICE = 0.5;
  // state alanı → yatırım kimliği (bölge sayacındaki anahtar).
  const BUILDING_PROJECT = {
    industry: "industry",
    power: "power",
    farms: "farm",
    labs: "lab",
  };
  const PROJECT_IDS = Object.values(BUILDING_PROJECT);

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    if (!Number.isFinite(state.crisisLastDay) || state.crisisLastDay < 0)
      state.crisisLastDay = 0;
    // Eski kayıtta alan yok; bozuk değer atılır.
    const offer = state.crisisRebuild;
    if (offer === undefined || offer === null) state.crisisRebuild = null;
    else {
      const items = isRecord(offer?.items) ? offer.items : null;
      const clean = {};
      if (items)
        for (const id of PROJECT_IDS) {
          const n = Math.floor(Number(items[id]) || 0);
          if (n > 0) clean[id] = Math.min(n, 10);
        }
      if (
        !isRecord(offer) ||
        !Number.isFinite(Number(offer.until)) ||
        !Object.keys(clean).length
      )
        state.crisisRebuild = null;
      else
        state.crisisRebuild = {
          until: Math.floor(Number(offer.until)),
          items: clean,
        };
    }
    return state;
  }

  // Yıkılan tesis, o türden en çok tesisi olan bölgeden düşer.
  function removeFromRegions(state, projectId, count) {
    const regions = Array.isArray(state.regions) ? state.regions : [];
    for (let i = 0; i < count; i += 1) {
      let best = null;
      for (const region of regions) {
        const n = Number(region?.buildings?.[projectId]) || 0;
        if (n > 0 && (!best || n > (Number(best.buildings[projectId]) || 0)))
          best = region;
      }
      if (!best) return;
      best.buildings[projectId] = Math.max(
        0,
        (Number(best.buildings[projectId]) || 0) - 1,
      );
    }
  }

  // Açık yeniden kurma hakkı: { id: adet } (süresi geçtiyse boş).
  function rebuildItems(state) {
    const offer = isRecord(state) ? state.crisisRebuild : null;
    if (!isRecord(offer) || !isRecord(offer.items)) return {};
    const day = Number.isFinite(state.day) ? state.day : 1;
    if (!(day <= Number(offer.until))) return {};
    const out = {};
    for (const id of PROJECT_IDS) {
      const n = Math.floor(Number(offer.items[id]) || 0);
      if (n > 0) out[id] = n;
    }
    return out;
  }
  function rebuildDaysLeft(state) {
    const offer = isRecord(state) ? state.crisisRebuild : null;
    if (!Object.keys(rebuildItems(state)).length) return 0;
    const day = Number.isFinite(state.day) ? state.day : 1;
    return Math.max(0, Math.floor(Number(offer.until)) - day + 1);
  }
  // Yatırım bedelinin çarpanı: hakkı varsa yarı fiyat.
  function rebuildFactor(state, projectId) {
    return rebuildItems(state)[projectId] > 0 ? REBUILD_PRICE : 1;
  }
  // Yatırım yapıldı: hakkı varsa biri kullanılır. Kullanıldıysa true.
  function useRebuild(state, projectId) {
    const items = rebuildItems(state);
    if (!(items[projectId] > 0)) return false;
    const left = items[projectId] - 1;
    if (left > 0) state.crisisRebuild.items[projectId] = left;
    else delete state.crisisRebuild.items[projectId];
    if (!Object.keys(state.crisisRebuild.items).length)
      state.crisisRebuild = null;
    return true;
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
    // 0.75.0 — yüzdeli kayıp "hazine + rezervlerin satış değeri"nden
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
    const lost = {};
    for (const [key, delta] of Object.entries(effects.buildings ?? {})) {
      if (!Number.isFinite(state[key])) continue;
      const before = state[key];
      // Kriz yalnız yıkar: eskiden üst sınır 6 olduğu için 20 sanayisi
      // olan oyuncunun sanayisi tek depremde 6'ya iniyordu.
      state[key] = Math.max(0, before + delta);
      result.buildings[key] = state[key] - before;
      const projectId = BUILDING_PROJECT[key];
      const count = before - state[key];
      if (projectId && count > 0) {
        removeFromRegions(state, projectId, count);
        lost[projectId] = count;
      }
    }
    if (Object.keys(lost).length) {
      const day = Number.isFinite(state.day) ? state.day : 1;
      state.crisisRebuild = { until: day + REBUILD_DAYS - 1, items: lost };
      result.rebuild = { ...lost };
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
    // 0.75.0 — rezervden satılan kısım deftere zaten "rezerv" geliri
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
    REBUILD_DAYS,
    REBUILD_PRICE,
    BUILDING_PROJECT,
    normalizeState,
    applyEffects,
    advance,
    rebuildItems,
    rebuildDaysLeft,
    rebuildFactor,
    useRebuild,
  };
})(globalThis);
