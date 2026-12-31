"use strict";

// FAZ C2 — Dünya ekonomileri simülasyonu.
// Her ülkenin bağımsız ama etkileşimli ekonomisi: GSYİH, bütçe, borç,
// gelir/gider, vergi/KDV, ihracat/ithalat, enflasyon, işsizlik, üretim,
// turizm, döviz rezervi, ticaret dengesi. Petrol fiyatı, kriz, savaş,
// afet ve ticaret anlaşmaları tüm tabloyu etkiler; her ülkenin kendi
// karar mekanizması vardır.
//
// Oyuncu ülkesi bu simülasyon tarafından yönetilmez (FAZ B ekonomisi
// korunur); yalnız dünya tablosunda görünür ve dış şoklardan etkilenir.
//
// Performans (FAZ C14): günlük + olay bazlı — her ülke her saniye işlenmez.
//
// Erişim: globalThis.YeniUfuklarData.worldEcon

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const OIL_BASE = 82; // $/varil — referans fiyat
  const OIL_MIN = 25;
  const OIL_MAX = 180;
  const DECISION_INTERVAL = 30; // günde bir kez politika değerlendirmesi
  // Gerçekçi sınırlar: Venezuela ~%255, Afganistan deflasyon ~-%6,
  // Katar ~%0,1, Güney Afrika ~%35 işsizlik.
  const INFL_MIN = -6;
  const INFL_MAX = 300;
  const UNEMP_MIN = 0.1;
  const UNEMP_MAX = 40;

  // Varsayılan büyüme: gelir düzeyine göre (düşük gelirli ülkeler daha hızlı)
  function baseGrowth(country) {
    const pc = country.gdpPerCapita || 5000;
    if (pc > 40000) return 1.6;
    if (pc > 20000) return 2.4;
    if (pc > 10000) return 3.2;
    if (pc > 5000) return 4.0;
    return 4.8;
  }

  // Petrole bağımlılık: ihracatçı (pozitif) mi, ithalatçı (negatif) mi?
  function oilBeta(country) {
    const share =
      country.gdp > 0 ? (country.energyProduction || 0) / country.gdp : 0;
    const net = (country.exports || 0) - (country.imports || 0);
    const tradeShare = country.gdp > 0 ? net / country.gdp : 0;
    // Enerji üretimi GSYİH'nin %15'inden fazlaysa ihracatçı
    if (share > 0.15) return 1.6;
    if (share > 0.08) return 0.8;
    // Net ihracatçı
    if (tradeShare > 0.08) return 0.5;
    // Enerji ithalatçısı (sanayi güçlü, rezerv zayıf)
    if (share < 0.04 && tradeShare < 0) return -1.1;
    return -0.3;
  }

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function r1(v) {
    return Math.round(v * 10) / 10;
  }

  function r0(v) {
    return Math.round(v);
  }

  function rngOf(rng) {
    return typeof rng === "function" ? rng : Math.random;
  }

  // ---- Ülke başlangıç kaydı (statik veriden türetilir) --------------------
  function initCountry(c) {
    const pc = c.gdpPerCapita || 5000;
    return {
      iso: c.id,
      gdp: c.gdp,
      growth: baseGrowth(c),
      inflation: c.inflation,
      unemployment: c.unemployment,
      debt: c.debt,
      budgetRevenue: c.budgetRevenue,
      budgetExpense: c.budgetExpense,
      taxRevenue: c.taxRevenue,
      kdvRevenue: c.kdvRevenue,
      dailyIncome: c.dailyIncome,
      dailyExpense: c.dailyExpense,
      monthlyIncome: c.monthlyIncome,
      monthlyExpense: c.monthlyExpense,
      yearlyIncome: c.yearlyIncome,
      exports: c.exports,
      imports: c.imports,
      tradeBalance: c.tradeBalance,
      reserves: c.forexReserves,
      industry: c.industrialProduction,
      agriculture: c.agriculturalProduction,
      energy: c.energyProduction,
      tourism: c.tourismRevenue,
      oilBeta: oilBeta(c),
      taxRatio: c.gdp > 0 ? clamp(c.budgetRevenue / c.gdp, 0.05, 0.6) : 0.25,
      // Karar mekanizması
      policy: "neutral",
      policyUntil: 0,
      lastDecisionDay: 0,
      // Etkileşim: ticaret anlaşmaları [iso, ...]
      tradePartners: [],
      // Son şok (savaş/afet/kriz) — gün damgası + kalan etki
      shockDay: 0,
      shockKind: "",
      shockPower: 0,
      // Oyuncu ülkesi mi? (yönetilmez, yalnız görünür)
      isPlayer: false,
      // Düşük gelirli ülkeler için gelişim payı
      baseGrowth: baseGrowth(c),
      baseInflation: c.inflation,
      baseUnemployment: c.unemployment,
      _pc: pc,
    };
  }

  // 0.38.0 — kayıtta saklanmayan, bütçeden türeyen alanlar (kayıt boyutu).
  const DERIVED = [
    "taxRevenue",
    "kdvRevenue",
    "dailyIncome",
    "dailyExpense",
    "monthlyIncome",
    "monthlyExpense",
    "yearlyIncome",
  ];
  function rederive(c) {
    if (!c || !Number.isFinite(c.budgetRevenue)) return;
    const exp = Number.isFinite(c.budgetExpense) ? c.budgetExpense : 0;
    c.taxRevenue = c.budgetRevenue;
    c.kdvRevenue = r0(c.budgetRevenue * 0.34);
    c.dailyIncome = r0(c.budgetRevenue / 365);
    c.dailyExpense = r0(exp / 365);
    c.monthlyIncome = r0(c.budgetRevenue / 12);
    c.monthlyExpense = r0(exp / 12);
    c.yearlyIncome = c.budgetRevenue;
  }
  function compactForSave(world) {
    if (!world || typeof world !== "object" || !world.countries) return world;
    const countries = {};
    for (const [iso, c] of Object.entries(world.countries)) {
      const copy = { ...c };
      for (const key of DERIVED) delete copy[key];
      countries[iso] = copy;
    }
    return { ...world, countries };
  }

  function ensure(state) {
    if (!state || !Array.isArray(data.world?.COUNTRIES)) return null;
    if (!state.worldEcon || typeof state.worldEcon !== "object") {
      state.worldEcon = { oilPrice: OIL_BASE, tick: 0, countries: {} };
    }
    const w = state.worldEcon;
    if (!w.countries || typeof w.countries !== "object") w.countries = {};
    if (!Number.isFinite(w.oilPrice)) w.oilPrice = OIL_BASE;
    if (!Number.isFinite(w.tick)) w.tick = 0;
    const playerIso = playerIsoOf(state);
    for (const c of data.world.COUNTRIES) {
      if (!w.countries[c.id]) w.countries[c.id] = initCountry(c);
      else if (!Number.isFinite(w.countries[c.id].dailyIncome))
        rederive(w.countries[c.id]);
      w.countries[c.id].isPlayer = c.id === playerIso;
    }
    return w;
  }

  function countryOf(state, iso) {
    ensure(state);
    return state?.worldEcon?.countries?.[iso] ?? null;
  }

  // ---- Şok uygulama (savaş / kriz / afet / ticaret) ----------------------
  // kind: "war" | "crisis" | "disaster" | "trade" | "oil" | "sanction"
  function applyShock(state, iso, kind, power, day) {
    const c = countryOf(state, iso);
    if (!c) return false;
    c.shockDay = day ?? state?.day ?? 0;
    c.shockKind = kind;
    c.shockPower = clamp(power, -100, 100);
    if (kind === "trade") {
      // Ticaret anlaşması kalıcı: ihracat artar, rezerv hızlanır
      c.exports *= 1 + Math.max(0, power) / 100;
      c.imports *= 1 + Math.max(0, power) / 200;
      c.tradeBalance = c.exports - c.imports;
    }
    if (kind === "war" || kind === "crisis" || kind === "disaster") {
      // Anında GSYİH darbesi (güç negatifse küçülme)
      const hit = clamp(-power / 100, 0, 0.6) * 0.18;
      c.gdp = Math.max(1e6, c.gdp * (1 - hit));
      c.reserves = Math.max(0, c.reserves * (1 - hit * 0.7));
    }
    if (kind === "oil") {
      // Petrol fiyatı şoku tüm tabloyu etkiler (aşağıda tick içinde)
      setOilPrice(
        state,
        clamp((state.worldEcon.oilPrice ?? OIL_BASE) + power, OIL_MIN, OIL_MAX),
      );
    }
    return true;
  }

  function setOilPrice(state, price) {
    const w = ensure(state);
    if (!w) return;
    w.oilPrice = clamp(price, OIL_MIN, OIL_MAX);
  }

  function addTradePartner(state, aIso, bIso) {
    const a = countryOf(state, aIso);
    const b = countryOf(state, bIso);
    if (!a || !b || aIso === bIso) return false;
    if (!a.tradePartners.includes(bIso)) a.tradePartners.push(bIso);
    if (!b.tradePartners.includes(aIso)) b.tradePartners.push(aIso);
    applyShock(state, aIso, "trade", 6, state?.day);
    applyShock(state, bIso, "trade", 6, state?.day);
    return true;
  }

  function removeTradePartner(state, aIso, bIso) {
    const a = countryOf(state, aIso);
    const b = countryOf(state, bIso);
    if (a) a.tradePartners = a.tradePartners.filter((x) => x !== bIso);
    if (b) b.tradePartners = b.tradePartners.filter((x) => x !== aIso);
    return true;
  }

  // ---- Karar mekanizması --------------------------------------------------
  // Ülkenin durumuna göre genişleyici/kısıtlayıcı/nötr politika seçer.
  function decide(state, c, day, rng) {
    if (day - c.lastDecisionDay < DECISION_INTERVAL) return null;
    c.lastDecisionDay = day;
    const infl = c.inflation;
    const unemp = c.unemployment;
    const growth = c.growth;
    const debtRatio = c.gdp > 0 ? (c.debt / c.gdp) * 100 : 60;
    let next = "neutral";
    if (infl > 12 && debtRatio < 120) next = "austerity";
    else if (unemp > 10 || growth < 1) next = "stimulus";
    else if (debtRatio > 140) next = "austerity";
    else if (infl < 2 && unemp < 6) next = "stimulus";
    // Karar deterministik değil: %20 olasılıkla mevcut durumu sürdürür
    if (rng() < 0.2) next = c.policy;
    if (next !== c.policy) {
      c.policy = next;
      c.policyUntil = day + DECISION_INTERVAL;
      return next;
    }
    return null;
  }

  function policyEffect(c) {
    if (c.policy === "stimulus")
      return { growth: 0.9, inflation: 1.4, unemp: -1.1 };
    if (c.policy === "austerity")
      return { growth: -0.7, inflation: -1.6, unemp: 0.9 };
    return { growth: 0, inflation: 0, unemp: 0 };
  }

  // 0.76.0 — madde 24, V6: oyuncunun ekonomi politikası enflasyonuna
  // kemer sıkmada −1, büyümede +1 puan ekler (dengeli 0).
  const PLAYER_POLICY_INFLATION = { growth: 1, balanced: 0, austerity: -1 };
  const PLAYER_POLICY_LABEL = {
    growth: "stimulus",
    balanced: "neutral",
    austerity: "austerity",
  };
  function playerPolicyInflation(state) {
    return PLAYER_POLICY_INFLATION[state?.taxPolicy] ?? 0;
  }

  // 0.0.0-a11 — madde 62: oyuncu ISO'su savaş modülünün tablosundan gelir
  // (o yoksa haritadan), ordu modülündeki gibi. Eskiden yalnız
  // harita işaretçisinden okunuyordu: başsız koşuda oyuncu ülkesi dünya
  // tablosunda bulunmuyor, istikrar 40 altı enflasyon primi hiç çalışmıyordu.
  function playerIsoOf(state) {
    const id = state?.countryId;
    return data.war?.isoFor?.(id) ?? data.worldMap?.playerIsoFor?.(id) ?? null;
  }

  // Taban enflasyonun yapısal tabana günlük kayma payı (yarı ömür ≈ 2 yıl).
  const BASE_INFLATION_DRIFT = 0.001;
  function playerCountryOf(state) {
    const playerIso = playerIsoOf(state);
    return playerIso
      ? (state?.worldEcon?.countries?.[playerIso] ?? null)
      : null;
  }

  // Oyuncu ülkesinin yapısal enflasyon tabanı: canlı tablodaki kayma hedefi
  // ya da (tablo yoksa) aynı formülle başlangıç enflasyonundan.
  function structuralInflationOf(state, fallbackInflation) {
    const c = playerCountryOf(state);
    if (c && Number.isFinite(c.structuralInflation))
      return c.structuralInflation;
    const base = Number.isFinite(c?.baseInflation)
      ? c.baseInflation
      : Number(fallbackInflation) || 0;
    return Math.max(3, base * 0.4);
  }

  // 0.76.0 — madde 3: oyuncu hiçbir şey yapmazsa enflasyonu `days` gün
  // sonra nerede olur? Taban yapısal tabana kayar; canlı değerin tabandan
  // farkı (petrol, büyüme) olduğu gibi kalır. Oyuncunun kendi eklemeleri
  // (para basma, sıcak para, savaş, politika) sayılmaz.
  function expectedPlayerInflation(state, fallbackInflation, days) {
    const c = playerCountryOf(state);
    const floor = structuralInflationOf(state, fallbackInflation);
    const fallback = Number(fallbackInflation) || 0;
    const base = Number.isFinite(c?.baseInflation) ? c.baseInflation : fallback;
    const live = Number.isFinite(c?.inflation) ? c.inflation : base;
    const keep = Math.pow(
      1 - BASE_INFLATION_DRIFT,
      Math.max(0, Number(days) || 0),
    );
    return floor + (base - floor) * keep + (live - base);
  }

  // ---- Günlük tik ---------------------------------------------------------
  function tickDaily(state, rng) {
    const w = ensure(state);
    if (!w) return null;
    const rnd = rngOf(rng);
    const day = state.day ?? 0;

    // Petrol: ortalamaya dönüş + hafif gürültü
    const drift = (OIL_BASE - w.oilPrice) * 0.004;
    w.oilPrice = clamp(
      w.oilPrice + drift + (rnd() - 0.5) * 1.6,
      OIL_MIN,
      OIL_MAX,
    );
    const oilDelta = (w.oilPrice - OIL_BASE) / OIL_BASE; // -0.7…+1.2

    let sumGrowth = 0;
    let sumInflation = 0;
    let count = 0;
    // 0.76.0 — madde 24 (politika yarısı): oyuncu ülkesinin enflasyonunu
    // dünya tablosunun kendi gizli kararı (genişleyici +1,4 / kısıtlayıcı
    // −1,6) değil, oyuncunun ekonomi politikası belirler
    // (`playerPolicyInflation`, doğrudan oyuncu enflasyonuna girer). Kararın
    // büyüme ve işsizlik etkisi eskisi gibi kalır (toplum refahı ona bakar).
    const playerIso = playerIsoOf(state);

    for (const iso of Object.keys(w.countries)) {
      const c = w.countries[iso];
      const staticCountry = data.world.COUNTRIES.find((x) => x.id === iso);
      if (!staticCountry) continue;

      const pe =
        iso === playerIso
          ? { ...policyEffect(c), inflation: 0 }
          : policyEffect(c);
      const shockAge = day - c.shockDay;
      const shockActive = c.shockDay > 0 && shockAge >= 0 && shockAge <= 20;
      const shockDecay = shockActive ? 1 - shockAge / 20 : 0;

      // --- Büyüme ---
      let growth = c.baseGrowth;
      growth += pe.growth;
      growth += c.oilBeta * oilDelta * 6; // petrol fiyatının yıllık etkisi
      growth -= (c.unemployment - c.baseUnemployment) * 0.18;
      // Borç yükü: GSYİH'nin %90'ı üzerindeki her puan için hafif fren
      const debtRatio = c.gdp > 0 ? (c.debt / c.gdp) * 100 : 60;
      if (debtRatio > 90) growth -= (debtRatio - 90) * 0.012;
      // Ticaret ortaklarının büyümesinden pay (etkileşim)
      if (c.tradePartners.length) {
        let partnerGrowth = 0;
        for (const p of c.tradePartners) {
          const pc = w.countries[p];
          if (pc) partnerGrowth += pc.growth;
        }
        growth +=
          (partnerGrowth / c.tradePartners.length - c.baseGrowth) * 0.12;
      }
      if (shockActive && c.shockKind !== "trade") {
        growth += c.shockPower * 0.35 * shockDecay;
      }
      growth += (rnd() - 0.5) * 0.7;
      growth = clamp(growth, -12, 15);
      c.growth = r1(growth);

      // --- GSYİH ---
      c.gdp = Math.max(1e6, c.gdp * (1 + growth / 36500));

      // --- Enflasyon ---
      let targetInfl = c.baseInflation;
      targetInfl += pe.inflation;
      targetInfl += c.oilBeta * oilDelta * 7;
      // Oyuncu ülkesinde kararın büyüme payı da enflasyona yansımaz.
      targetInfl -=
        (growth -
          (iso === playerIso ? policyEffect(c).growth : 0) -
          c.baseGrowth) *
        0.4;
      if (shockActive && c.shockKind === "war")
        targetInfl += -c.shockPower * 0.5 * shockDecay;
      if (shockActive && c.shockKind === "disaster")
        targetInfl += -c.shockPower * 0.25 * shockDecay;
      if (shockActive && c.shockKind === "crisis")
        targetInfl += -c.shockPower * 0.35 * shockDecay;
      // Taban enflasyon yavaşça nötr seviyeye kayar (yapısal reform etkisi);
      // böylece hiperenflasyonlu ülkeler zamanla oturur, anormal başlangıç
      // değerleri korunur. Yuvarlama yapılmaz — r1 sabit noktası oluşturuyordu.
      // Kayma hedefi ülkeye özgü yapısal taban: başlangıç enflasyonunun %40'ı
      // (en az %3). Eskiden her ülke %3'e iniyordu; Türkiye'de enflasyon
      // oyuncu hiçbir şey yapmadan %35'ten %4'e düşerken lira değer
      // kaybetmeye devam ediyordu. Kayma da yarı hızda (yarı ömür ≈ 2 yıl).
      if (!Number.isFinite(c.structuralInflation))
        c.structuralInflation = Math.max(3, c.baseInflation * 0.4);
      c.baseInflation +=
        (c.structuralInflation - c.baseInflation) * BASE_INFLATION_DRIFT;
      targetInfl = clamp(targetInfl + (rnd() - 0.5) * 0.6, INFL_MIN, INFL_MAX);
      c.inflation = clamp(
        c.inflation + (targetInfl - c.inflation) * 0.05,
        INFL_MIN,
        INFL_MAX,
      );

      // --- İşsizlik ---
      let targetUnemp = c.baseUnemployment;
      targetUnemp += pe.unemp;
      targetUnemp -= (growth - c.baseGrowth) * 0.35;
      if (shockActive && c.shockKind !== "trade")
        targetUnemp += -c.shockPower * 0.12 * shockDecay;
      targetUnemp = clamp(
        targetUnemp + (rnd() - 0.5) * 0.3,
        UNEMP_MIN,
        UNEMP_MAX,
      );
      c.unemployment = clamp(
        c.unemployment + (targetUnemp - c.unemployment) * 0.04,
        UNEMP_MIN,
        UNEMP_MAX,
      );

      // --- Bütçe / borç ---
      c.taxRatio = clamp(
        c.taxRatio * 0.995 +
          (c.gdp > 0 ? c.budgetRevenue / c.gdp : 0.25) * 0.005,
        0.05,
        0.6,
      );
      c.budgetRevenue = r0(c.gdp * c.taxRatio);
      const deficitRatio = debtRatio > 100 ? 0.14 : 0.08;
      c.budgetExpense = r0(c.budgetRevenue * (1 + deficitRatio));
      // Bütçe rakamları YILLIK; borç günlük olarak birikir (/365)
      c.debt = Math.max(0, c.debt + (c.budgetExpense - c.budgetRevenue) / 365);
      c.taxRevenue = c.budgetRevenue;
      c.kdvRevenue = r0(c.budgetRevenue * 0.34);
      c.dailyIncome = r0(c.budgetRevenue / 365);
      c.dailyExpense = r0(c.budgetExpense / 365);
      c.monthlyIncome = r0(c.budgetRevenue / 12);
      c.monthlyExpense = r0(c.budgetExpense / 12);
      c.yearlyIncome = c.budgetRevenue;

      // --- Ticaret ---
      const openness =
        staticCountry.gdp > 0
          ? (staticCountry.exports + staticCountry.imports) / staticCountry.gdp
          : 0.5;
      const partnerBoost = 1 + c.tradePartners.length * 0.03;
      const shockTrade =
        shockActive && c.shockKind === "war"
          ? 1 + (c.shockPower / 100) * 0.5
          : 1;
      const exportTarget = c.gdp * openness * 0.5 * partnerBoost * shockTrade;
      const importTarget =
        c.gdp * openness * 0.5 * (1 + (c.oilBeta < 0 ? oilDelta * 0.8 : 0));
      c.exports = Math.max(0, c.exports + (exportTarget - c.exports) * 0.03);
      c.imports = Math.max(0, c.imports + (importTarget - c.imports) * 0.03);
      c.tradeBalance = r0(c.exports - c.imports);
      // Döviz rezervi: ticaret dengesi + hafif gürültü
      c.reserves = Math.max(
        0,
        c.reserves +
          (c.tradeBalance / 365) * 0.6 +
          (rnd() - 0.5) * c.gdp * 0.00004,
      );

      // --- Üretim / turizm ---
      const gdpRatio = c.gdp / Math.max(1, staticCountry.gdp);
      c.industry = r0(
        staticCountry.industrialProduction * gdpRatio * (1 + pe.growth / 100),
      );
      c.agriculture = r0(
        staticCountry.agriculturalProduction * gdpRatio * (1 + growth / 400),
      );
      c.energy = r0(staticCountry.energyProduction * gdpRatio);
      const tourismTarget =
        staticCountry.tourismRevenue *
        gdpRatio *
        (c.inflation > 20 ? 0.9 : 1) *
        (c.unemployment > 12 ? 0.95 : 1);
      c.tourism = r0(c.tourism + (tourismTarget - c.tourism) * 0.03);

      // --- Karar ---
      decide(state, c, day, rnd);

      sumGrowth += c.growth;
      sumInflation += c.inflation;
      count += 1;
    }

    w.tick = day;
    return {
      oilPrice: r1(w.oilPrice),
      worldGrowth: count ? r1(sumGrowth / count) : 0,
      worldInflation: count ? r1(sumInflation / count) : 0,
      countries: count,
    };
  }

  // ---- Sorgular -----------------------------------------------------------
  function snapshot(state, iso) {
    const c = countryOf(state, iso);
    if (!c) return null;
    return {
      gdp: r0(c.gdp),
      growth: c.growth,
      inflation: c.inflation,
      unemployment: c.unemployment,
      debt: r0(c.debt),
      budgetRevenue: r0(c.budgetRevenue),
      budgetExpense: r0(c.budgetExpense),
      dailyIncome: r0(c.dailyIncome),
      dailyExpense: r0(c.dailyExpense),
      monthlyIncome: r0(c.monthlyIncome),
      monthlyExpense: r0(c.monthlyExpense),
      yearlyIncome: r0(c.yearlyIncome),
      taxRevenue: r0(c.taxRevenue),
      kdvRevenue: r0(c.kdvRevenue),
      exports: r0(c.exports),
      imports: r0(c.imports),
      tradeBalance: r0(c.tradeBalance),
      reserves: r0(c.reserves),
      industry: r0(c.industry),
      agriculture: r0(c.agriculture),
      energy: r0(c.energy),
      tourism: r0(c.tourism),
      // Oyuncu ülkesinde görünen politika oyuncunun kendi politikasıdır.
      policy:
        c.isPlayer && PLAYER_POLICY_LABEL[state.taxPolicy]
          ? PLAYER_POLICY_LABEL[state.taxPolicy]
          : c.policy,
      tradePartners: [...c.tradePartners],
      isPlayer: c.isPlayer,
      oilPrice: r1(state.worldEcon.oilPrice),
    };
  }

  function oilPrice(state) {
    return r1(ensure(state)?.oilPrice ?? OIL_BASE);
  }

  // Oyuncu ülkesinin FAZ B ekonomisini bozmadan dünya tablosuna yaz
  // 0.80.0 — madde 23: istikrar 40'ın altındayken enflasyona günde +0,3
  // puan huzursuzluk primi eklenir; birikmiş prim en çok +15 puan. Eskiden
  // günde +3'tü: 5'lik günlük geri dönüşle denge hedefin ~60 puan üstüne
  // çıkıyor (30 günde %2'den %48'e), sanayiciler küsüyor, meclis kapanıyordu.
  // Prim enflasyonun hedefe dönüş hızıyla (%5/gün) söner; o an ne kadar
  // olduğu `unrestInflation` ile okunur (defter ve Ekonomi sekmesi için).
  const UNREST_STABILITY = 40;
  const UNREST_INFLATION_STEP = 0.3;
  const UNREST_INFLATION_CAP = 15;
  const UNREST_INFLATION_DECAY = 0.05;
  function syncPlayer(state) {
    const w = ensure(state);
    if (!w) return;
    const playerIso = playerIsoOf(state);
    const c = playerIso ? w.countries[playerIso] : null;
    if (!c) return;
    c.isPlayer = true;
    // Oyuncunun yönettiği alanlar dünya simülasyonundan okunmaz;
    // yalnız dış şokların görünür etkisini taşır.
    const before = Number.isFinite(c.unrestInflation)
      ? clamp(c.unrestInflation, 0, UNREST_INFLATION_CAP)
      : 0;
    let premium = before * (1 - UNREST_INFLATION_DECAY);
    let add = 0;
    if (state.stability < UNREST_STABILITY)
      add = Math.min(
        UNREST_INFLATION_STEP,
        Math.max(0, UNREST_INFLATION_CAP - premium),
      );
    premium += add;
    c.inflation = r1(c.inflation + add);
    // 4 basamak: 2 basamakta 0,1 bir sabit noktaydı (0,095 yine 0,1'e
    // yuvarlanıyordu), prim hiç sönmüyordu.
    c.unrestInflation =
      premium < 0.01 ? 0 : Math.round(premium * 10000) / 10000;
  }

  // Oyuncu enflasyonunun düşük istikrardan gelen o anki payı (puan).
  function unrestInflation(state) {
    const playerIso = playerIsoOf(state);
    const c = playerIso ? state?.worldEcon?.countries?.[playerIso] : null;
    const v = Number(c?.unrestInflation);
    return Number.isFinite(v) ? clamp(v, 0, UNREST_INFLATION_CAP) : 0;
  }

  data.worldEcon = {
    DERIVED,
    compactForSave,
    OIL_BASE,
    OIL_MIN,
    OIL_MAX,
    DECISION_INTERVAL,
    INFL_MIN,
    INFL_MAX,
    UNEMP_MIN,
    UNEMP_MAX,
    ensure,
    countryOf,
    tickDaily,
    applyShock,
    setOilPrice,
    addTradePartner,
    removeTradePartner,
    snapshot,
    oilPrice,
    syncPlayer,
    unrestInflation,
    UNREST_INFLATION_STEP,
    UNREST_INFLATION_CAP,
    playerPolicyInflation,
    structuralInflationOf,
    expectedPlayerInflation,
    // Test/denetim için
    initCountry,
    baseGrowth,
    oilBeta,
  };
})(globalThis);
