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
  // 0.0.0-a23 — madde 51: sayının okunuşuna uyan ek ("115'e", "%40'ın").
  const sx = (n, kind) =>
    data.i18n?.suffix ? data.i18n.suffix(String(n), kind) : `${n}'e`;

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
        { type: "research", need: 6, reward: { money: 3 } },
        { type: "stability", need: 75, reward: { money: 4, stability: 3 } },
      ],
    },
  };

  // 0.36.0 — görev ağacı: her ülkenin üç bölümü var (Hearts of Iron IV'ün
  // ulusal odak ağacından). 1. bölüm baştan açık; 2. bölüm Dijital çağda
  // (731. gün), 3. bölüm Uzay çağında (1096. gün) açılır. Üçü de bitince her
  // yıl ülkenin o günkü durumuna göre yeni bir "Yeni ufuk" bölümü gelir.
  // Eskiden görev ilk yılda bitiyor ve kutu yıllarca "Görev tamamlandı"
  // yazıyordu.
  const LATER = {
    turkiye: [
      {
        era: "dijital",
        icon: "🛰",
        name: L("Teknoloji üssü", "Technology hub"),
        intro: L(
          "Genç mühendisleri ülkede tut: veri merkezleri ve teknoloji parklarıyla bölgenin teknoloji üssü ol.",
          "Keep young engineers at home: become the region's tech hub with data centres and tech parks.",
        ),
        steps: [
          {
            type: "build",
            target: "datacenter",
            need: 12,
            reward: { money: 3 },
          },
          { type: "build", target: "tech", need: 18, reward: { science: 4 } },
          {
            type: "friends",
            need: 3,
            relation: 70,
            reward: { money: 3, stability: 3 },
          },
        ],
      },
      {
        era: "uzay",
        icon: "🚀",
        name: L("Uzay programı", "Space programme"),
        intro: L(
          "Kendi uydularını fırlat ve gökyüzündeki payını al.",
          "Launch your own satellites and take your share of the sky.",
        ),
        steps: [
          {
            type: "build",
            target: "satellite",
            need: 15,
            reward: { science: 5 },
          },
          { type: "tech", need: 330, reward: { money: 4 } },
          { type: "stability", need: 85, reward: { money: 4, stability: 4 } },
        ],
      },
    ],
    abd: [
      {
        era: "dijital",
        icon: "💾",
        name: L("Çip egemenliği", "Chip sovereignty"),
        intro: L(
          "Yonga üretimini ülkeye taşı; veri merkezlerini ve laboratuvarları büyüt.",
          "Bring chip making home; grow data centres and labs.",
        ),
        steps: [
          { type: "build", target: "lab", need: 16, reward: { science: 4 } },
          {
            type: "build",
            target: "datacenter",
            need: 12,
            reward: { money: 3 },
          },
          { type: "tech", need: 260, reward: { money: 3, stability: 3 } },
        ],
      },
      {
        era: "uzay",
        icon: "🌙",
        name: L("Ay'a dönüş", "Back to the Moon"),
        intro: L(
          "Uydu ağını kur ve müttefiklerinle birlikte Ay'a dön.",
          "Build a satellite network and return to the Moon with your allies.",
        ),
        steps: [
          {
            type: "build",
            target: "satellite",
            need: 16,
            reward: { science: 5 },
          },
          { type: "friends", need: 3, relation: 70, reward: { money: 4 } },
          { type: "tech", need: 340, reward: { money: 4, stability: 4 } },
        ],
      },
    ],
    brezilya: [
      {
        era: "dijital",
        icon: "🚢",
        name: L("Dünyanın sofrası", "The world's table"),
        intro: L(
          "Limanları büyüt, tarımı akıllı hâle getir ve dünyaya gıda sat.",
          "Grow the ports, make farming smart and sell food to the world.",
        ),
        steps: [
          { type: "build", target: "port", need: 16, reward: { money: 3 } },
          { type: "build", target: "farm", need: 20, reward: { food: 5 } },
          {
            type: "friends",
            need: 3,
            relation: 70,
            reward: { money: 3, stability: 3 },
          },
        ],
      },
      {
        era: "uzay",
        icon: "🌳",
        name: L("Amazon gözlemi", "Watching the Amazon"),
        intro: L(
          "Uydularla ormanı izle, yangını ve kaçak kesimi erken yakala.",
          "Watch the forest from orbit and catch fires and illegal logging early.",
        ),
        steps: [
          {
            type: "build",
            target: "satellite",
            need: 14,
            reward: { science: 4 },
          },
          { type: "stability", need: 85, reward: { stability: 4 } },
          { type: "tech", need: 320, reward: { money: 4, food: 3 } },
        ],
      },
    ],
    almanya: [
      {
        era: "dijital",
        icon: "⚙",
        name: L("Sanayi 4.0", "Industry 4.0"),
        intro: L(
          "Fabrikaları dijitale taşı: sanayi bölgeleri ve veri merkezleri birlikte büyüsün.",
          "Move factories online: grow industrial zones and data centres together.",
        ),
        steps: [
          { type: "build", target: "industry", need: 18, reward: { money: 3 } },
          {
            type: "build",
            target: "datacenter",
            need: 12,
            reward: { science: 4 },
          },
          {
            type: "inflationBelow",
            need: 6,
            reward: { money: 3, stability: 3 },
          },
        ],
      },
      {
        era: "uzay",
        icon: "🛰",
        name: L("Avrupa uzay ortaklığı", "European space partnership"),
        intro: L(
          "Komşularınla birlikte uydu ağı kur.",
          "Build a satellite network together with your neighbours.",
        ),
        steps: [
          {
            type: "build",
            target: "satellite",
            need: 15,
            reward: { science: 5 },
          },
          { type: "friends", need: 4, relation: 70, reward: { money: 4 } },
          { type: "tech", need: 340, reward: { money: 4, stability: 4 } },
        ],
      },
    ],
    hindistan: [
      {
        era: "dijital",
        icon: "📱",
        name: L("Dünyanın yazılım ofisi", "The world's software office"),
        intro: L(
          "Veri merkezleri ve laboratuvarlarla yazılım ihracatını büyüt.",
          "Grow software exports with data centres and labs.",
        ),
        steps: [
          {
            type: "build",
            target: "datacenter",
            need: 13,
            reward: { money: 3 },
          },
          { type: "build", target: "lab", need: 18, reward: { science: 4 } },
          { type: "stability", need: 80, reward: { money: 3, stability: 3 } },
        ],
      },
      {
        era: "uzay",
        icon: "🚀",
        name: L("Mars'a ucuz yol", "A cheap road to Mars"),
        intro: L(
          "Düşük bütçeli uzay görevleriyle dünyaya örnek ol.",
          "Set an example with low-budget space missions.",
        ),
        steps: [
          {
            type: "build",
            target: "satellite",
            need: 14,
            reward: { science: 5 },
          },
          { type: "tech", need: 320, reward: { money: 4 } },
          { type: "food", need: 500, reward: { money: 3, stability: 4 } },
        ],
      },
    ],
    japonya: [
      {
        era: "dijital",
        icon: "🦾",
        name: L("Robot toplumu", "Robot society"),
        intro: L(
          "Bakım ve fabrikada robotları yaygınlaştır.",
          "Spread robots in care homes and factories.",
        ),
        steps: [
          { type: "build", target: "tech", need: 18, reward: { money: 3 } },
          {
            type: "build",
            target: "industry",
            need: 16,
            reward: { science: 4 },
          },
          { type: "stability", need: 85, reward: { money: 3, stability: 3 } },
        ],
      },
      {
        era: "uzay",
        icon: "🛰",
        name: L("Asteroit madenciliği", "Asteroid mining"),
        intro: L(
          "Uydular ve ileri teknolojiyle uzaydaki madenlere uzan.",
          "Reach the mines of space with satellites and advanced technology.",
        ),
        steps: [
          {
            type: "build",
            target: "satellite",
            need: 15,
            reward: { science: 5 },
          },
          { type: "tech", need: 350, reward: { money: 4 } },
          {
            type: "friends",
            need: 3,
            relation: 70,
            reward: { money: 4, stability: 4 },
          },
        ],
      },
    ],
  };
  const ERA_DAY = { sanayi: 1, dijital: 731, uzay: 1096 };
  const BUILD_TYPES = [
    "power",
    "industry",
    "farm",
    "lab",
    "tech",
    "port",
    "datacenter",
    "satellite",
  ];

  // Üç bölüm bitince her yıl yeni bir bölüm: ülkenin en zayıf yatırım türü,
  // teknoloji ve istikrar hedefi bugünkü değerlerden türetilir.
  function makeHorizon(state, n) {
    const counts = BUILD_TYPES.map((t) => [
      t,
      MEASURES.build(state, { target: t }),
    ]);
    counts.sort((a, b) => a[1] - b[1]);
    const [weak, have] = counts[0];
    const tech = Math.floor(num(state.tech));
    return {
      era: null,
      icon: "✦",
      name: L(`Yeni ufuk ${n}`, `New horizon ${n}`),
      intro: L(
        "Ülkenin bugünkü durumuna göre bu yılın hedefleri.",
        "This year's targets, set from where the country stands today.",
      ),
      steps: [
        { type: "build", target: weak, need: have + 6, reward: { money: 2 } },
        { type: "tech", need: tech + 12, reward: { science: 3 } },
        { type: "stability", need: 80, reward: { money: 2, stability: 3 } },
      ],
    };
  }

  function chapterOf(state) {
    const chain = chainFor(state?.countryId);
    if (!chain) return null;
    const q = state.quest ?? {};
    const ch = Math.max(0, Math.floor(num(q.chapter)));
    if (ch === 0) return { ...chain, era: "sanayi", index: 0 };
    const later = LATER[state.countryId] ?? [];
    if (ch <= later.length) return { ...later[ch - 1], index: ch };
    if (q.horizon && Array.isArray(q.horizon.steps))
      return { ...q.horizon, index: ch };
    return null;
  }

  // Bölüm bittiyse ve sonraki açılabiliyorsa sonrakine geçer.
  function advanceChapter(state) {
    const chain = chainFor(state?.countryId);
    if (!chain) return null;
    const q = state.quest;
    const current = chapterOf(state);
    if (!current || q.step < current.steps.length) return null;
    const later = LATER[state.countryId] ?? [];
    const next = Math.floor(num(q.chapter)) + 1;
    const day = num(state.day);
    if (next <= later.length) {
      if (day < (ERA_DAY[later[next - 1].era] ?? 0)) return null;
      q.chapter = next;
      q.step = 0;
      q.chapterDays = [...(q.chapterDays ?? []), Math.floor(day)];
      return chapterOf(state);
    }
    // "Yeni ufuk": önceki bölüm bittikten en az 365 gün sonra.
    const lastDone = num(q.doneDays?.[q.doneDays.length - 1], day);
    if (day - lastDone < 365) return null;
    q.chapter = next;
    q.step = 0;
    q.horizon = makeHorizon(state, next - later.length);
    q.chapterDays = [...(q.chapterDays ?? []), Math.floor(day)];
    return chapterOf(state);
  }

  function nextUnlock(state) {
    const q = state?.quest ?? {};
    const later = LATER[state?.countryId] ?? [];
    const next = num(q.chapter) + 1;
    if (next <= later.length)
      return { era: later[next - 1].era, day: ERA_DAY[later[next - 1].era] };
    const lastDone = num(q.doneDays?.[q.doneDays.length - 1], num(state?.day));
    return { era: null, day: lastDone + 365 };
  }

  // Adımın ekranda okunan adı.
  const TARGET = {
    power: L("enerji santrali", "power plants"),
    industry: L("sanayi bölgesi", "industrial zones"),
    farm: L("akıllı tarım", "smart farms"),
    lab: L("araştırma laboratuvarı", "research labs"),
    tech: L("teknoloji parkı", "tech parks"),
    port: L("liman", "ports"),
    datacenter: L("veri merkezi", "data centres"),
    satellite: L("uydu üssü", "satellite bases"),
  };

  function stepText(step, lang = "tr") {
    // 0.36.0 — Türkçe ekler sayıya uyar ("14'ye" yerine "14'e").
    const text = rawStepText(step, lang);
    return lang === "en" ? text : (data.i18n?.fixSuffixes?.(text) ?? text);
  }

  function rawStepText(step, lang = "tr") {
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
          : `Teknoloji seviyesini ${sx(step.need, "dat")} çıkar`;
      case "stability":
        return en
          ? `Raise stability to ${step.need}`
          : `İstikrarı ${sx(step.need, "dat")} çıkar`;
      case "food":
        return en ? `Store ${step.need} food` : `${step.need} gıda stokla`;
      case "inflationBelow":
        return en
          ? `Bring inflation below ${step.need}%`
          : `Enflasyonu %${sx(step.need, "gen")} altına indir`;
      case "friends":
        return en
          ? `Have ${step.need} countries at relation ${step.relation}+`
          : `${step.need} ülkeyle ilişkiyi ${step.relation}+ yap`;
      default:
        return "";
    }
  }

  // 0.45.0 — B10: süren adımın neden ilerlemediğini ve ne yapılacağını
  // söyleyen kısa ipucu.
  function hintOf(state, step, lang = "tr") {
    const en = lang === "en";
    const p = progressOf(state, step);
    if (p.met) return "";
    switch (step.type) {
      case "friends": {
        const names = (state.diplomacy ?? [])
          .filter((d) => num(d?.relation) < step.relation)
          .sort((a, b) => num(b.relation) - num(a.relation))
          .slice(0, 3)
          .map((d) => {
            const c = (data.countries ?? []).find((x) => x.id === d.countryId);
            return `${c?.shortName ?? d.countryId} ${Math.floor(num(d.relation))}`;
          })
          .join(", ");
        const coal = (state.coalition?.members ?? []).length
          ? en
            ? " Coalition members cool off every day."
            : " Koalisyon üyeleri her gün soğur."
          : "";
        return en
          ? `${p.have} of ${p.need} countries are at ${step.relation}+. Closest: ${names}. An ambassador, a pact and normalisation warm relations.${coal}`
          : `${step.relation}+ ilişkide ${p.have}/${p.need} ülke var. En yakınlar: ${names}. Büyükelçi, pakt ve normalizasyon ilişkiyi ısıtır.${coal}`;
      }
      case "build":
        return en
          ? `${Math.floor(p.have)} of ${p.need} built. Build them from Investments in the Economy tab.`
          : `${Math.floor(p.have)}/${p.need} kuruldu. Ekonomi sekmesindeki yatırımlardan kurulur.`;
      case "research":
        return en
          ? `${p.have} of ${p.need} researches done. Ongoing research in the Research tab does not count here.`
          : `${p.have}/${p.need} araştırma bitti. Araştırma sekmesindeki konular sayılır; sürekli araştırma sayılmaz.`;
      case "tech":
        return en
          ? "Technology rises as science goes above the reserve; labs and tech parks speed it up."
          : "Teknoloji, bilim yedeğin üstüne çıktıkça yükselir; laboratuvar ve teknoloji parkı hızlandırır.";
      case "stability":
        return en
          ? "Answer unrest, keep factions above 35 and pick calming event options."
          : "İsyanları çöz, hizipleri 35'in üstünde tut, olaylarda yatıştıran seçeneği seç.";
      case "food":
        return en
          ? "Smart farms and food investments raise the stock; selling food lowers it."
          : "Akıllı tarım ve gıda yatırımı stoğu artırır; gıda satışı düşürür.";
      case "inflationBelow":
        return en
          ? "Raise the interest rate in the central bank and avoid hoarding money."
          : "Merkez bankasında faizi artır, hazinede fazla para biriktirme.";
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
      state.quest = { step: 0, doneDays: [], chapter: 0, chapterDays: [] };
      return;
    }
    q.chapter = Math.max(0, Math.min(200, Math.floor(num(q.chapter))));
    if (
      q.horizon &&
      !(typeof q.horizon === "object" && Array.isArray(q.horizon.steps))
    )
      delete q.horizon;
    const chapter = chapterOf(state);
    if (!chapter) {
      q.chapter = 0;
      delete q.horizon;
    }
    const max = (chapterOf(state)?.steps ?? []).length;
    q.step = Math.max(0, Math.min(max, Math.floor(num(q.step))));
    q.doneDays = Array.isArray(q.doneDays)
      ? q.doneDays.map((d) => Math.floor(num(d))).slice(-60)
      : [];
    q.chapterDays = Array.isArray(q.chapterDays)
      ? q.chapterDays.map((d) => Math.floor(num(d))).slice(-60)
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
    if (!chainFor(state.countryId)) return null;
    if (!state.quest) normalizeState(state);
    const q = state.quest;
    const chain = chapterOf(state);
    if (!chain) return null;
    if (q.step >= chain.steps.length) {
      const opened = advanceChapter(state);
      if (!opened) return null;
      return {
        chain: opened,
        step: null,
        index: -1,
        finished: false,
        opened: true,
      };
    }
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
    if (!chainFor(state?.countryId)) return null;
    const chain = chapterOf(state) ?? chainFor(state.countryId);
    const q = state.quest ?? { step: 0, doneDays: [] };
    const pick = (o) => (lang === "en" ? o.en : o.tr);
    const finished = q.step >= chain.steps.length;
    return {
      icon: chain.icon,
      name: pick(chain.name),
      chapter: num(q.chapter) + 1,
      next: finished ? nextUnlock(state) : null,
      intro: pick(chain.intro),
      total: chain.steps.length,
      current: q.step,
      finished,
      steps: chain.steps.map((step, i) => ({
        text: stepText(step, lang),
        reward: rewardText(step.reward, lang),
        done: i < q.step,
        active: i === q.step,
        progress: i === q.step ? progressOf(state, step) : null,
        hint: i === q.step ? hintOf(state, step, lang) : "",
        type: step.type,
      })),
    };
  }

  data.quests = {
    START_DAY,
    CHAINS,
    chainFor,
    chapterOf,
    advanceChapter,
    LATER,
    ERA_DAY,
    normalizeState,
    progressOf,
    hintOf,
    stepText,
    rewardText,
    tick,
    view,
  };
})(globalThis);
