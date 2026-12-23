"use strict";

// 0.30.0 — Ülkeye özel görev zincirleri.
//
// Her ülkenin gerçek bir sorununa dayalı üç adımlık küçük bir hikâye
// (ör. Türkiye enerji bağımsızlığı, Japonya yaşlanan nüfus). Adımlar sırayla
// açılır; her adım oyunun mevcut ölçülerine bakar (yatırım sayısı,
// araştırma, enflasyon, istikrar, gıda, ilişki, teknoloji). Tutulan adım
// ödül verir; son adımda zincir biter. Süre sınırı yok, zar kullanılmaz.
//
// Oyun mantığı burada; ekran yalnız view() sonucunu çizer.
// Erişim: globalThis.YeniUfuklarData.quests
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const num = (v, fallback = 0) =>
    Number.isFinite(Number(v)) ? Number(v) : fallback;
  const START_DAY = 20;

  const L = (tr, en) => ({ tr, en });

  // Adım türleri ve ölçtükleri değer.
  const MEASURES = {
    build: (state, step) =>
      (state.regions ?? []).reduce(
        (sum, r) => sum + num(r?.buildings?.[step.target]),
        0,
      ),
    research: (state) =>
      Array.isArray(state.researched) ? state.researched.length : 0,
    tech: (state) => num(state.tech),
    stability: (state) => num(state.stability),
    food: (state) => num(state.food),
    inflationBelow: (state) =>
      num(data.currency?.inflationOf?.(state), num(state.inflation)),
    friends: (state, step) =>
      (state.diplomacy ?? []).filter((d) => num(d?.relation) >= step.relation)
        .length,
  };

  const CHAINS = {
    turkiye: {
      icon: "⚡",
      name: L("Enerji bağımsızlığı", "Energy independence"),
      intro: L(
        "Türkiye enerjisinin çoğunu dışarıdan alıyor. Kendi santrallerini kurarak faturayı düşür.",
        "Türkiye imports most of its energy. Build your own power plants to cut the bill.",
      ),
      steps: [
        { type: "build", target: "power", need: 5, reward: { money: 3 } },
        { type: "inflationBelow", need: 25, reward: { stability: 4 } },
        {
          type: "build",
          target: "power",
          need: 12,
          reward: { money: 5, stability: 3 },
        },
      ],
    },
    abd: {
      icon: "🏭",
      name: L("Sanayiyi geri getir", "Bring industry home"),
      intro: L(
        "Fabrikalar yıllardır yurt dışına taşındı. Üretimi ülkeye geri çek.",
        "Factories moved abroad for decades. Bring production back home.",
      ),
      steps: [
        { type: "build", target: "industry", need: 6, reward: { money: 3 } },
        { type: "build", target: "tech", need: 4, reward: { science: 4 } },
        {
          type: "stability",
          need: 70,
          reward: { money: 4, stability: 3 },
        },
      ],
    },
    brezilya: {
      icon: "🌱",
      name: L("Tarım ve orman dengesi", "Farming and forest balance"),
      intro: L(
        "Brezilya dünyanın tarlası ama ormanı da korumalı. Verimi bilimle artır.",
        "Brazil feeds the world but must protect its forest too. Raise yields with science.",
      ),
      steps: [
        { type: "build", target: "farm", need: 6, reward: { food: 5 } },
        { type: "research", need: 6, reward: { science: 4 } },
        { type: "food", need: 300, reward: { money: 4, stability: 3 } },
      ],
    },
    almanya: {
      icon: "🔋",
      name: L("Enerji dönüşümü", "Energy transition"),
      intro: L(
        "Almanya kömürden ve ithal gazdan çıkmak istiyor. Temiz santral ve teknolojiyle dönüştür.",
        "Germany wants to leave coal and imported gas behind. Switch with clean plants and technology.",
      ),
      steps: [
        { type: "build", target: "power", need: 6, reward: { money: 3 } },
        { type: "build", target: "tech", need: 4, reward: { science: 4 } },
        { type: "tech", need: 20, reward: { money: 4, stability: 3 } },
      ],
    },
    hindistan: {
      icon: "💻",
      name: L("Dijital Hindistan", "Digital India"),
      intro: L(
        "Genç ve kalabalık nüfusu dijital ekonomiye taşı.",
        "Bring a young, large population into the digital economy.",
      ),
      steps: [
        { type: "build", target: "tech", need: 5, reward: { money: 3 } },
        { type: "build", target: "lab", need: 4, reward: { science: 4 } },
        { type: "tech", need: 20, reward: { money: 4, stability: 3 } },
      ],
    },
    japonya: {
      icon: "🤖",
      name: L("Yaşlanan nüfus", "Ageing population"),
      intro: L(
        "Japonya'da çalışan sayısı azalıyor. Robotik ve araştırmayla açığı kapat.",
        "Japan's workforce is shrinking. Close the gap with robotics and research.",
      ),
      steps: [
        { type: "build", target: "lab", need: 4, reward: { science: 3 } },
        { type: "research", need: 8, reward: { money: 3 } },
        { type: "stability", need: 75, reward: { money: 4, stability: 3 } },
      ],
    },
  };

  // Adımın ekranda okunan adı.
  const TARGET = {
    power: L("enerji santrali", "power plants"),
    industry: L("sanayi bölgesi", "industrial zones"),
    farm: L("akıllı tarım", "smart farms"),
    lab: L("araştırma laboratuvarı", "research labs"),
    tech: L("teknoloji parkı", "tech parks"),
    port: L("liman", "ports"),
  };

  function stepText(step, lang = "tr") {
    const en = lang === "en";
    switch (step.type) {
      case "build":
        return en
          ? `Have ${step.need} ${TARGET[step.target]?.en ?? step.target} in total`
          : `Toplam ${step.need} ${TARGET[step.target]?.tr ?? step.target} kur`;
      case "research":
        return en
          ? `Finish ${step.need} researches`
          : `${step.need} araştırma tamamla`;
      case "tech":
        return en
          ? `Reach technology level ${step.need}`
          : `Teknoloji seviyesini ${step.need}'ye çıkar`;
      case "stability":
        return en
          ? `Raise stability to ${step.need}`
          : `İstikrarı ${step.need}'e çıkar`;
      case "food":
        return en ? `Store ${step.need} food` : `${step.need} gıda stokla`;
      case "inflationBelow":
        return en
          ? `Bring inflation below ${step.need}%`
          : `Enflasyonu %${step.need}'nin altına indir`;
      case "friends":
        return en
          ? `Have ${step.need} countries at relation ${step.relation}+`
          : `${step.need} ülkeyle ilişkiyi ${step.relation}+ yap`;
      default:
        return "";
    }
  }

  function rewardText(reward, lang = "tr") {
    const en = lang === "en";
    const parts = [];
    if (reward.money)
      parts.push(en ? `income +${reward.money}%` : `gelir +%${reward.money}`);
    if (reward.science)
      parts.push(
        en ? `science +${reward.science}%` : `bilim +%${reward.science}`,
      );
    if (reward.food)
      parts.push(en ? `food +${reward.food}%` : `gıda +%${reward.food}`);
    if (reward.stability)
      parts.push(
        en ? `stability +${reward.stability}` : `istikrar +${reward.stability}`,
      );
    return parts.join(", ");
  }

  function chainFor(countryId) {
    return CHAINS[countryId] ?? null;
  }

  function normalizeState(state) {
    if (!state) return;
    const q = state.quest;
    if (!q || typeof q !== "object" || Array.isArray(q)) {
      state.quest = { step: 0, doneDays: [] };
      return;
    }
    const chain = chainFor(state.countryId);
    const max = chain ? chain.steps.length : 0;
    q.step = Math.max(0, Math.min(max, Math.floor(num(q.step))));
    q.doneDays = Array.isArray(q.doneDays)
      ? q.doneDays.map((d) => Math.floor(num(d))).slice(0, max)
      : [];
  }

  function progressOf(state, step) {
    const have = MEASURES[step.type]?.(state, step) ?? 0;
    const met =
      step.type === "inflationBelow" ? have < step.need : have >= step.need;
    return { have, need: step.need, met };
  }

  function applyReward(state, reward) {
    const m = state.multipliers ?? (state.multipliers = {});
    for (const key of ["money", "science", "food"]) {
      if (reward[key]) m[key] = num(m[key], 1) * (1 + reward[key] / 100);
    }
    if (reward.stability)
      state.stability = Math.min(100, num(state.stability) + reward.stability);
  }

  // Günlük: süren adım tutulduysa ödülü ver ve sonrakine geç. Tutulan adımı
  // döndürür (ekran duyurusu için); yoksa null.
  function tick(state) {
    if (!state || num(state.day) < START_DAY) return null;
    const chain = chainFor(state.countryId);
    if (!chain) return null;
    if (!state.quest) normalizeState(state);
    const q = state.quest;
    if (q.step >= chain.steps.length) return null;
    const step = chain.steps[q.step];
    if (!progressOf(state, step).met) return null;
    applyReward(state, step.reward);
    q.doneDays.push(Math.floor(num(state.day)));
    q.step += 1;
    return {
      chain,
      step,
      index: q.step - 1,
      finished: q.step >= chain.steps.length,
    };
  }

  function view(state, lang = "tr") {
    const chain = chainFor(state?.countryId);
    if (!chain) return null;
    const q = state.quest ?? { step: 0, doneDays: [] };
    const pick = (o) => (lang === "en" ? o.en : o.tr);
    return {
      icon: chain.icon,
      name: pick(chain.name),
      intro: pick(chain.intro),
      total: chain.steps.length,
      current: q.step,
      finished: q.step >= chain.steps.length,
      steps: chain.steps.map((step, i) => ({
        text: stepText(step, lang),
        reward: rewardText(step.reward, lang),
        done: i < q.step,
        active: i === q.step,
        progress: i === q.step ? progressOf(state, step) : null,
        type: step.type,
      })),
    };
  }

  data.quests = {
    START_DAY,
    CHAINS,
    chainFor,
    normalizeState,
    progressOf,
    stepText,
    rewardText,
    tick,
    view,
  };
})(globalThis);
