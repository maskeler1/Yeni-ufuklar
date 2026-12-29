"use strict";

// Dönüşte bekleyen kararlar.
//
// Oyun kayıttan açıldığında (oyuncu geri döndüğünde) ülkenin o anki
// durumundan en çok 3 karar kartı hazırlanır. Sen yokken zaman akmaz; yalnız
// masanda karar bekler. Kartlar bir kez belirgin bir pencerede gösterilir,
// kapatılırsa Devlet grubundaki "Bekleyen kararlar" kartında kalır.
//
// Her kartın 2-3 seçeneği vardır; seçenekler hazine (oyun birimi), istikrar,
// kaynak ve hizip etkisi taşır. Hazinesi yetmeyen seçenek seçilemez.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const MAX_CARDS = 3;
  const MIN_GAP_DAYS = 30;

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const num = (value) => (Number.isFinite(value) ? value : 0);
  const clamp = (value) => Math.max(0, Math.min(100, value));

  function lowestFaction(state) {
    const factions = isRecord(state.factions) ? state.factions : null;
    if (!factions) return null;
    let lowest = null;
    for (const [id, value] of Object.entries(factions)) {
      if (!Number.isFinite(value)) continue;
      if (!lowest || value < lowest.value) lowest = { id, value };
    }
    return lowest;
  }

  // Karar şablonları: koşulu tutan ilk MAX_CARDS tanesi seçilir (sıra =
  // öncelik). Etkiler yalnız sayıdır; metinler i18n'den gelir.
  const TEMPLATES = [
    {
      id: "unrest",
      when: (state) => num(state.stability) < 50,
      choices: [
        { id: "package", money: -250, stability: 7 },
        {
          id: "police",
          money: -80,
          stability: 3,
          factions: { aydinlar: -5, ordu: 3 },
        },
        { id: "wait", stability: -2 },
      ],
    },
    {
      id: "faction",
      when: (state) => (lowestFaction(state)?.value ?? 100) < 40,
      target: (state) => lowestFaction(state)?.id ?? null,
      choices: [
        { id: "meet", money: -150, faction: 12 },
        { id: "talk", money: -40, faction: 5 },
        { id: "ignore", faction: -3, stability: -1 },
      ],
    },
    {
      id: "food",
      when: (state) => num(state.food) < 80,
      choices: [
        { id: "import", money: -120, food: 60 },
        { id: "ration", food: 25, stability: -3 },
      ],
    },
    {
      id: "surplus",
      when: (state) => num(state.money) >= 1500,
      choices: [
        {
          id: "invest",
          money: -300,
          industry: 1,
          factions: { sanayiciler: 4 },
        },
        { id: "rebate", money: -200, stability: 4 },
        { id: "save" },
      ],
    },
    {
      id: "science",
      when: (state) => num(state.science) >= 40,
      choices: [
        { id: "fund", money: -120, science: 25, factions: { aydinlar: 5 } },
        { id: "decline", factions: { aydinlar: -3 } },
      ],
    },
    {
      id: "trade",
      when: (state) =>
        Array.isArray(state.diplomacy) && state.diplomacy.length > 0,
      target: (state) => {
        // İlişkisi en iyi olan ülke teklif getirir (sabit, rastgele değil).
        const list = state.diplomacy.filter((entry) => entry?.countryId);
        list.sort((a, b) => num(b.relation) - num(a.relation));
        return list[0]?.countryId ?? null;
      },
      choices: [
        { id: "accept", money: 80, relation: 6 },
        { id: "decline", relation: -2 },
      ],
    },
    {
      id: "budget",
      when: () => true,
      choices: [
        {
          id: "infra",
          money: -150,
          stability: 2,
          factions: { sanayiciler: 3 },
        },
        { id: "schools", money: -150, science: 10, factions: { aydinlar: 3 } },
        { id: "skip" },
      ],
    },
  ];

  function templateById(id) {
    return TEMPLATES.find((template) => template.id === id) ?? null;
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const list = Array.isArray(state.pendingDecisions)
      ? state.pendingDecisions
      : [];
    state.pendingDecisions = list
      .filter((card) => isRecord(card) && templateById(card.kind))
      .slice(0, MAX_CARDS)
      .map((card) => ({
        id: String(card.id ?? card.kind),
        kind: card.kind,
        target: typeof card.target === "string" ? card.target : null,
        day: Number.isInteger(card.day) ? card.day : 0,
      }));
    return state;
  }

  // Dönüşte çağrılır. Bekleyen kart yoksa duruma göre en çok 3 kart kurar.
  // Zaten bekleyen kartlar varsa onları korur (aynı kararlar yeniden çıkmaz).
  function build(state) {
    if (!isRecord(state) || state.ended) return [];
    normalizeState(state);
    if (state.pendingDecisions.length) return state.pendingDecisions;
    // Aynı oyun gününde ikinci kez kart kurulmaz (art arda yükleme ile
    // bedava karar toplanamaz).
    // 0.52.0 — ayrıca son kurulumdan en az 30 oyun günü geçmeli: her gün
    // sayfayı yenileyerek 30 günde 86 kart toplanabiliyordu.
    if (state.decisionsBuiltDay === state.day) return [];
    if (
      Number.isFinite(state.decisionsBuiltDay) &&
      state.decisionsBuiltDay > 0 &&
      state.day - state.decisionsBuiltDay < MIN_GAP_DAYS
    )
      return [];
    state.decisionsBuiltDay = state.day;
    const cards = [];
    for (const template of TEMPLATES) {
      if (cards.length >= MAX_CARDS) break;
      if (!template.when(state)) continue;
      const target = template.target ? template.target(state) : null;
      if (template.target && !target) continue;
      cards.push({
        id: `${template.id}-${state.day}`,
        kind: template.id,
        target,
        day: Number.isInteger(state.day) ? state.day : 0,
      });
    }
    state.pendingDecisions = cards;
    return cards;
  }

  function choicesFor(card) {
    return templateById(card?.kind)?.choices ?? [];
  }

  function canChoose(state, card, choice) {
    if (!choice) return false;
    return num(state?.money) + num(choice.money) >= 0;
  }

  // Seçimi uygular ve kartı listeden düşürür.
  function resolve(state, cardId, choiceId) {
    if (!isRecord(state) || state.ended) return { ok: false, error: "ended" };
    normalizeState(state);
    const card = state.pendingDecisions.find((entry) => entry.id === cardId);
    if (!card) return { ok: false, error: "card" };
    const choice = choicesFor(card).find((entry) => entry.id === choiceId);
    if (!choice) return { ok: false, error: "choice" };
    if (!canChoose(state, card, choice)) return { ok: false, error: "money" };

    state.money = Math.max(0, num(state.money) + num(choice.money));
    if (choice.stability)
      state.stability = clamp(num(state.stability) + choice.stability);
    for (const key of ["food"]) {
      if (choice[key])
        state[key] = Math.max(0, Math.min(999, num(state[key]) + choice[key]));
    }
    if (choice.science)
      state.science = Math.max(0, num(state.science) + choice.science);
    if (choice.industry) state.industry = num(state.industry) + choice.industry;
    if (isRecord(state.factions)) {
      const deltas = { ...(choice.factions ?? {}) };
      if (choice.faction && card.target)
        deltas[card.target] = (deltas[card.target] ?? 0) + choice.faction;
      for (const [id, value] of Object.entries(deltas)) {
        if (Number.isFinite(state.factions[id]))
          state.factions[id] = clamp(state.factions[id] + value);
      }
    }
    if (choice.relation && card.target && Array.isArray(state.diplomacy)) {
      const entry = state.diplomacy.find(
        (item) => item?.countryId === card.target,
      );
      if (entry)
        entry.relation = Math.max(
          0,
          Math.min(100, num(entry.relation) + choice.relation),
        );
    }
    state.pendingDecisions = state.pendingDecisions.filter(
      (entry) => entry.id !== cardId,
    );
    return { ok: true, card, choice };
  }

  data.returnDecisions = {
    MAX_CARDS,
    TEMPLATES,
    templateById,
    normalizeState,
    build,
    choicesFor,
    canChoose,
    resolve,
  };
})(globalThis);
