"use strict";

// Yasa kartları ve ülke kimliği.
//
// Vergilerin dışında kalıcı yasalar: asgari ücret, emeklilik yaşı, sağlık
// sistemi, çalışma süresi ve çevre yasası. Her yasanın 3 seçeneği vardır;
// seçilen seçenek her gün bütçeye (oyun birimi), gıda/bilim üretimine
// ve istikrara etki eder: istikrar kazancı 10 günde bir, para seçeneğinin
// istikrar bedeli 15 günde bir işler. Değiştirmenin bir bedeli vardır
// (hazine + ilgili hiziplerin tepkisi) ve aynı yasa LAW_COOLDOWN gün
// içinde yeniden değiştirilemez.
//
// Ülke kimliği: yasalar, ekonomi politikası ve yatırımlardan bir eğilim
// puanı hesaplanır; en güçlü eğilim ülkenin yönetim tipini verir
// ("Refah devleti", "Serbest piyasa ülkesi" …). Kimlik bir etiket ve
// açıklamadır, oynanışa ayrıca bonus vermez.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const LAW_COOLDOWN = 20; // gün
  const STABILITY_EVERY = 10; // istikrar kazancı kaç günde bir uygulanır
  // 0.0.0-a10 — madde 21, V10: para seçeneklerinin istikrar bedeli 10 günde
  // −1/−2'den 15 günde −1'e indi. Eskiden beş para yasası birden ayda −18
  // istikrar yiyordu; istikrar ~52'nin altına inince meclis desteği %50'nin
  // altına düşüyor, istikrar yasasına dönüş "parliament" ile reddediliyordu.
  // Meclis kapısı kalır (kural 2); bedel küçülür, kart ve Uyarılar önceden
  // haber verir. Şimdi beşi birden ayda −10.
  const STABILITY_COST_EVERY = 15;
  // Ay hesabı (kart "ayda" yazar): 30 günde kazanç 3, bedel 2 kez işler.
  const MONTH = 30;
  // Meclis desteğinde istikrarın payı (politics.supportParts: × 0,25).
  const SUPPORT_PER_STABILITY = 0.25;
  // Uyarının bakacağı en uzak gün; daha uzaksa uyarı yazmaz.
  const OUTLOOK_DAYS = 365;
  const CHANGE_COST = 120; // yasa değiştirme bedeli (oyun birimi)
  // 0.35.0 — bedel gelirle büyür.
  function costOf(state) {
    return data.config?.price
      ? data.config.price(state, CHANGE_COST)
      : CHANGE_COST;
  }

  // effects: money (günlük birim), food/science (günlük),
  // stability (artı: 10 günde bir; eksi: STABILITY_COST_EVERY günde bir), factions (değişiklik anında bir kez),
  // identity (kimlik eğilim puanları).
  const LAWS = [
    {
      id: "asgariUcret",
      icon: "💼",
      options: [
        {
          id: "dusuk",
          effects: { money: 6, stability: -1 },
          factions: { sanayiciler: 6, aydinlar: -3, ciftciler: -2 },
          identity: { piyasa: 2 },
        },
        {
          id: "orta",
          effects: {},
          factions: {},
          identity: {},
        },
        {
          id: "yuksek",
          effects: { money: -8, stability: 2 },
          factions: { sanayiciler: -6, ciftciler: 3, aydinlar: 3 },
          identity: { refah: 2 },
        },
      ],
      default: "orta",
    },
    {
      id: "emeklilik",
      icon: "🧓",
      options: [
        {
          id: "erken",
          effects: { money: -7, stability: 2 },
          factions: { ciftciler: 3, sanayiciler: -4 },
          identity: { refah: 2 },
        },
        { id: "standart", effects: {}, factions: {}, identity: {} },
        {
          id: "gec",
          effects: { money: 6, stability: -1 },
          factions: { sanayiciler: 4, ciftciler: -3, aydinlar: -2 },
          identity: { piyasa: 1 },
        },
      ],
      default: "standart",
    },
    {
      id: "saglik",
      icon: "🏥",
      options: [
        {
          id: "kamu",
          effects: { money: -6, stability: 1, science: 1 },
          factions: { aydinlar: 4, sanayiciler: -3 },
          identity: { refah: 2 },
        },
        { id: "karma", effects: {}, factions: {}, identity: {} },
        {
          id: "ozel",
          effects: { money: 5, stability: -1 },
          factions: { sanayiciler: 4, aydinlar: -3, ciftciler: -2 },
          identity: { piyasa: 2 },
        },
      ],
      default: "karma",
    },
    {
      id: "calisma",
      icon: "⏱",
      options: [
        {
          id: "kisa",
          effects: { money: -5, stability: 1, science: 1 },
          factions: { aydinlar: 3, sanayiciler: -4 },
          identity: { refah: 1, bilim: 1 },
        },
        { id: "normal", effects: {}, factions: {}, identity: {} },
        {
          id: "uzun",
          effects: { money: 6, stability: -1 },
          factions: { sanayiciler: 5, ciftciler: -2, aydinlar: -3 },
          identity: { sanayi: 2 },
        },
      ],
      default: "normal",
    },
    {
      id: "cevre",
      icon: "🌿",
      options: [
        {
          id: "gevsek",
          effects: { money: 5, food: -1, stability: -1 },
          factions: { sanayiciler: 5, ciftciler: -4, aydinlar: -3 },
          identity: { sanayi: 2 },
        },
        { id: "dengeli", effects: {}, factions: {}, identity: {} },
        {
          id: "siki",
          effects: { money: -4, food: 2, science: 1 },
          factions: { ciftciler: 4, aydinlar: 4, sanayiciler: -5 },
          identity: { bilim: 1, refah: 1 },
        },
      ],
      default: "dengeli",
    },
  ];

  // Ekonomi politikası da kimliğe katkı verir.
  const POLICY_IDENTITY = {
    growth: { piyasa: 2, sanayi: 1 },
    austerity: { piyasa: 1 },
    welfare: { refah: 3 },
    balanced: {},
  };

  // Kimlikler: en yüksek eğilim seçilir; hiçbiri IDENTITY_MIN'e ulaşmazsa
  // ülke "dengeli" sayılır.
  const IDENTITIES = ["refah", "piyasa", "sanayi", "bilim", "guvenlik"];
  const IDENTITY_MIN = 3;

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const t = (key) => (data.i18n ? data.i18n.t(key) : key);

  function lawById(lawId) {
    return LAWS.find((law) => law.id === lawId) ?? null;
  }

  function optionOf(law, optionId) {
    return law.options.find((option) => option.id === optionId) ?? null;
  }

  function defaults() {
    const laws = {};
    for (const law of LAWS) laws[law.id] = law.default;
    return laws;
  }

  // state.laws = { asgariUcret: "orta", … } · state.lawChangedDay = { id: gün }
  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const source = isRecord(state.laws) ? state.laws : {};
    const next = {};
    for (const law of LAWS) {
      next[law.id] = optionOf(law, source[law.id])
        ? source[law.id]
        : law.default;
    }
    state.laws = next;
    const changed = isRecord(state.lawChangedDay) ? state.lawChangedDay : {};
    const cleanChanged = {};
    for (const law of LAWS) {
      if (Number.isInteger(changed[law.id]) && changed[law.id] >= 0)
        cleanChanged[law.id] = changed[law.id];
    }
    state.lawChangedDay = cleanChanged;
    return state;
  }

  function activeOptions(state) {
    const laws = isRecord(state?.laws) ? state.laws : defaults();
    return LAWS.map(
      (law) => optionOf(law, laws[law.id]) ?? optionOf(law, law.default),
    );
  }

  // Günlük toplam etkiler (gelir/üretim hesabına eklenir).
  function dailyEffects(state) {
    const total = { money: 0, food: 0, science: 0, stability: 0 };
    for (const option of activeOptions(state)) {
      for (const key of Object.keys(total)) {
        const value = option.effects[key] ?? 0;
        // 0.61.0 — yasaların günlük parası gelirle büyür. Eskiden ±5–8
        // birim sabitti: geç oyunda gelirin binde ikisiydi, refah yasaları
        // bedava istikrar veriyordu. 0.80.0 — madde 20: her yasa kendi
        // kartında yazan yuvarlanmış tutarla sayılır; kart, Merkez Bankası
        // defteri ve gerçek etki aynı sayıyı gösterir.
        total[key] +=
          key === "money" && value
            ? (data.config?.price?.(state, value) ?? value)
            : value;
      }
    }
    return total;
  }

  // İstikrar etkisi iki parça: kazanç (artılar, 10 günde bir) ve bedel
  // (eksiler, 15 günde bir). `laws` verilirse o seçenekler için hesaplar.
  function stabilitySplit(state, laws) {
    const source = laws ? { ...state, laws } : state;
    let gain = 0;
    let cost = 0;
    for (const option of activeOptions(source)) {
      const value = option.effects.stability ?? 0;
      if (value > 0) gain += value;
      else cost += value;
    }
    return { gain, cost };
  }

  // Tek seçeneğin 30 günlük istikrar etkisi (kartta seçenek başına).
  function optionStabilityPerMonth(option) {
    const value = Number(option?.effects?.stability) || 0;
    return value > 0
      ? value * (MONTH / STABILITY_EVERY)
      : value * (MONTH / STABILITY_COST_EVERY);
  }

  // Yasaların 30 günlük istikrar toplamı (kartın "ayda" sayısı).
  function stabilityPerMonth(state, laws) {
    const { gain, cost } = stabilitySplit(state, laws);
    return (
      gain * (MONTH / STABILITY_EVERY) + cost * (MONTH / STABILITY_COST_EVERY)
    );
  }

  // Gün sonunda çağrılır: kazanç STABILITY_EVERY, bedel STABILITY_COST_EVERY
  // günde bir uygulanır.
  function tickDaily(state) {
    if (!isRecord(state) || !Number.isInteger(state.day)) return 0;
    const { gain, cost } = stabilitySplit(state);
    let delta = 0;
    if (state.day % STABILITY_EVERY === 0) delta += gain;
    if (state.day % STABILITY_COST_EVERY === 0) delta += cost;
    if (delta !== 0 && Number.isFinite(state.stability))
      state.stability = Math.max(0, Math.min(100, state.stability + delta));
    return delta;
  }

  // 0.0.0-a10 — Ö20: yasaların meclis görünümü. Ayda istikrar ve bu gidişle
  // meclis desteği kaç günde %50'nin altına iner (vergi önizlemesindeki
  // B20 uyarısının yasa eşi). Destek zaten %50'nin altındaysa `blocked`:
  // istikrar yasasına dönüş de meclisten geçmez.
  function outlook(state, laws) {
    const monthly = stabilityPerMonth(state, laws);
    const support = data.politics?.parliamentSupport?.(state) ?? null;
    const pass = data.politics?.PARLIAMENT_PASS ?? 50;
    let supportDropDays = null;
    const blocked = Number.isFinite(support) && support < pass;
    if (Number.isFinite(support) && !blocked && monthly < 0) {
      const perDay = (SUPPORT_PER_STABILITY * -monthly) / MONTH;
      const days = Math.ceil((support - pass + 0.5) / perDay);
      if (days <= OUTLOOK_DAYS) supportDropDays = days;
    }
    return { monthly, support, pass, supportDropDays, blocked };
  }

  // Bir seçeneğe geçilirse görünüm ne olur (düğme ipucu ve bildirim için).
  function preview(state, lawId, optionId) {
    const law = lawById(lawId);
    if (!isRecord(state) || !law || !optionOf(law, optionId)) return null;
    const current = isRecord(state.laws) ? state.laws : defaults();
    const next = { ...current, [lawId]: optionId };
    // Hizip tepkisi değişiklik anında işler; destek onunla hesaplanır.
    const before = optionOf(law, current[lawId]) ?? optionOf(law, law.default);
    const after = optionOf(law, optionId);
    let factions = state.factions;
    if (isRecord(state.factions)) {
      factions = { ...state.factions };
      const delta = {};
      for (const [id, value] of Object.entries(before.factions ?? {}))
        delta[id] = (delta[id] ?? 0) - value;
      for (const [id, value] of Object.entries(after.factions ?? {}))
        delta[id] = (delta[id] ?? 0) + value;
      for (const [id, value] of Object.entries(delta))
        if (Number.isFinite(factions[id]))
          factions[id] = Math.max(0, Math.min(100, factions[id] + value));
    }
    return {
      ...outlook({ ...state, factions }, next),
      monthlyNow: stabilityPerMonth(state),
    };
  }

  function daysUntilChange(state, lawId) {
    const last = state?.lawChangedDay?.[lawId];
    if (!Number.isInteger(last)) return 0;
    return Math.max(0, last + LAW_COOLDOWN - (state.day ?? 0));
  }

  function canChange(state, lawId, optionId) {
    const law = lawById(lawId);
    if (!isRecord(state) || state.ended) return { ok: false, error: "ended" };
    if (!law) return { ok: false, error: "law" };
    if (!optionOf(law, optionId)) return { ok: false, error: "option" };
    if (state.laws?.[lawId] === optionId) return { ok: false, error: "same" };
    if (daysUntilChange(state, lawId) > 0)
      return { ok: false, error: "cooldown" };
    // 0.39.0 — meclis: destek %50'nin altındaysa yasa geçmez.
    const vote = data.politics?.gate?.(state);
    if (vote && !vote.ok) return { ok: false, error: vote.error };
    if ((state.money ?? 0) < costOf(state))
      return { ok: false, error: "money" };
    return { ok: true };
  }

  // Yasayı değiştirir: bedel öder, hizip tepkisini uygular, bekleme başlar.
  function change(state, lawId, optionId) {
    normalizeState(state);
    const gate = canChange(state, lawId, optionId);
    if (!gate.ok) return gate;
    const law = lawById(lawId);
    const before = optionOf(law, state.laws[lawId]);
    const after = optionOf(law, optionId);
    const cost = costOf(state);
    state.money -= cost;
    // Önceki seçeneğin hizip etkisi geri alınır, yenisininki uygulanır.
    const factionDelta = {};
    for (const [id, value] of Object.entries(before.factions))
      factionDelta[id] = (factionDelta[id] ?? 0) - value;
    for (const [id, value] of Object.entries(after.factions))
      factionDelta[id] = (factionDelta[id] ?? 0) + value;
    if (isRecord(state.factions)) {
      for (const [id, value] of Object.entries(factionDelta)) {
        if (Number.isFinite(state.factions[id]))
          state.factions[id] = Math.max(
            0,
            Math.min(100, state.factions[id] + value),
          );
      }
    }
    state.laws[lawId] = optionId;
    state.lawChangedDay[lawId] = Number.isInteger(state.day) ? state.day : 0;
    return { ok: true, law, before, after, factionDelta, cost };
  }

  // Kimlik eğilim puanları: yasalar + ekonomi politikası + yatırımlar.
  function identityScores(state) {
    const scores = Object.fromEntries(IDENTITIES.map((id) => [id, 0]));
    const add = (source) => {
      for (const [id, value] of Object.entries(source ?? {}))
        if (id in scores) scores[id] += value;
    };
    for (const option of activeOptions(state)) add(option.identity);
    add(POLICY_IDENTITY[state?.taxPolicy]);
    // Yatırımlar: sanayi ağırlığı, araştırma ağırlığı, güçlü ordu.
    const industry = Number(state?.industry) || 0;
    const labs = Number(state?.labs) || 0;
    if (industry >= 6) scores.sanayi += 2;
    if (labs >= 5 || (Number(state?.tech) || 0) >= 6) scores.bilim += 2;
    if ((Number(state?.factions?.ordu) || 0) >= 70) scores.guvenlik += 2;
    if (
      Array.isArray(state?.wars) &&
      state.wars.some((war) => war?.phase === "active")
    )
      scores.guvenlik += 3;
    return scores;
  }

  function identity(state) {
    const scores = identityScores(state);
    let best = "dengeli";
    let bestScore = IDENTITY_MIN - 1;
    for (const id of IDENTITIES) {
      if (scores[id] > bestScore) {
        best = id;
        bestScore = scores[id];
      }
    }
    return {
      id: best,
      label: t(`identity.${best}`),
      detail: t(`identity.${best}.detail`),
      scores,
    };
  }

  data.laws = {
    LAWS,
    LAW_COOLDOWN,
    STABILITY_EVERY,
    STABILITY_COST_EVERY,
    CHANGE_COST,
    costOf,
    IDENTITIES,
    IDENTITY_MIN,
    defaults,
    lawById,
    optionOf,
    normalizeState,
    dailyEffects,
    stabilitySplit,
    stabilityPerMonth,
    optionStabilityPerMonth,
    outlook,
    preview,
    tickDaily,
    daysUntilChange,
    canChange,
    change,
    identityScores,
    identity,
  };
})(globalThis);
