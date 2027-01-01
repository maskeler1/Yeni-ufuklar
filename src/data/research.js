"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const researchTopics = [
    {
      id: "smart-grid",
      name: { tr: "Akıllı şebeke", en: "Smart grid" },
      description: {
        tr: "Akıllı şebeke kesintileri azaltır; sanayi gelirini kalıcı olarak %6 artırır.",
        en: "Smart grids cut outages; permanently increases industry income by 6%.",
      },
      cost: 45,
      money: 120,
      icon: "ϟ",
      prerequisite: null,
      effect: "moneyMultiplier",
      factor: 1.06,
    },
    {
      id: "precision-farming",
      name: { tr: "Hassas tarım", en: "Precision farming" },
      description: {
        tr: "Gıda üretimini kalıcı olarak %25 artırır.",
        en: "Permanently increases food production by 25%.",
      },
      cost: 55,
      money: 140,
      icon: "✳",
      prerequisite: null,
      effect: "foodMultiplier",
      factor: 1.25,
    },
    {
      id: "logistics",
      name: { tr: "Lojistik ağı", en: "Logistics network" },
      description: {
        tr: "Sanayi ve ticaret gelirini kalıcı olarak %15 artırır.",
        en: "Permanently increases industry and trade income by 15%.",
      },
      // Madde4 — en ucuz konu ilk günlerde açılabilir: oyuncu18 bilimle
      // başlar,15 bilim1. gün karşılanır (eski40 →5. güne kalıyordu).
      cost: 15,
      money: 50,
      icon: "⇄",
      prerequisite: null,
      effect: "moneyMultiplier",
      factor: 1.15,
    },
    {
      id: "automation",
      name: { tr: "Endüstriyel otomasyon", en: "Industrial automation" },
      description: {
        tr: "Sanayi gelirini kalıcı olarak %25 artırır.",
        en: "Permanently increases industry income by 25%.",
      },
      cost: 75,
      money: 190,
      icon: "↗",
      prerequisite: "smart-grid",
      effect: "moneyMultiplier",
      factor: 1.2,
    },
    {
      id: "renewables",
      name: { tr: "Yenilenebilir kaynaklar", en: "Renewable sources" },
      description: {
        tr: "Ucuz yenilenebilir elektrik sanayi gelirini kalıcı olarak %8 artırır.",
        en: "Cheap renewable power permanently increases industry income by 8%.",
      },
      cost: 60,
      money: 150,
      icon: "☀",
      prerequisite: "smart-grid",
      effect: "moneyMultiplier",
      factor: 1.08,
    },
    {
      id: "greenhouse",
      name: { tr: "Sera teknolojileri", en: "Greenhouse tech" },
      description: {
        tr: "Gıda üretimini kalıcı olarak %20 artırır.",
        en: "Permanently increases food production by 20%.",
      },
      cost: 65,
      money: 155,
      icon: "❀",
      prerequisite: "precision-farming",
      effect: "foodMultiplier",
      factor: 1.2,
    },
    {
      id: "open-science",
      name: { tr: "Açık bilim ağı", en: "Open science network" },
      description: {
        tr: "Bilim üretimini kalıcı olarak %30 artırır.",
        en: "Permanently increases science production by 30%.",
      },
      cost: 90,
      money: 220,
      icon: "⌬",
      prerequisite: "precision-farming",
      effect: "scienceMultiplier",
      factor: 1.3,
    },
    {
      id: "robotics",
      name: { tr: "Robotik üretim", en: "Robotics production" },
      description: {
        tr: "Sanayi gelirini kalıcı olarak %25 artırır.",
        en: "Permanently increases industry income by 25%.",
      },
      cost: 95,
      money: 230,
      icon: "⚙",
      prerequisite: "automation",
      effect: "moneyMultiplier",
      factor: 1.25,
    },
    {
      id: "nuclear",
      name: { tr: "Nükleer enerji", en: "Nuclear energy" },
      description: {
        tr: "Kesintisiz ve ucuz elektrik sanayi gelirini kalıcı olarak %10 artırır.",
        en: "Steady, cheap power permanently increases industry income by 10%.",
      },
      cost: 120,
      money: 260,
      icon: "☢",
      prerequisite: "renewables",
      effect: "moneyMultiplier",
      factor: 1.1,
    },
    {
      id: "data-center",
      name: { tr: "Ulusal veri merkezi", en: "National data center" },
      description: {
        tr: "Bilim üretimini kalıcı olarak %25 artırır.",
        en: "Permanently increases science production by 25%.",
      },
      cost: 100,
      money: 240,
      icon: "▤",
      prerequisite: "open-science",
      effect: "scienceMultiplier",
      factor: 1.25,
    },
    {
      // Madde6 — yeni araştırma seçeneği (geç oyun)
      id: "quantum",
      name: { tr: "Kuantum hesaplama", en: "Quantum computing" },
      description: {
        tr: "Bilim üretimini kalıcı olarak %30 artırır.",
        en: "Permanently increases science output by 30%.",
      },
      cost: 180,
      money: 700,
      icon: "◈",
      prerequisite: "automation",
      effect: "scienceMultiplier",
      factor: 1.3,
    },
    {
      // Madde6 — yeni araştırma seçeneği (geç oyun)
      id: "blue-economy",
      name: { tr: "Mavi ekonomi", en: "Blue economy" },
      description: {
        tr: "Gıda üretimini kalıcı olarak %20 artırır.",
        en: "Permanently increases food output by 20%.",
      },
      cost: 170,
      money: 750,
      icon: "≈",
      prerequisite: "renewables",
      effect: "foodMultiplier",
      factor: 1.2,
    },
    // 0.47.0 — B3: çağlara göre yeni araştırma katmanları. Dijital çağda
    // (731. gün) ve Uzay çağında (1096. gün) üçer konu açılır. Bilim
    // bedeli o günkü bilim üretiminin costDays günlük karşılığıdır (en az
    // cost), hazine bedeli gelirle büyür. Eskiden ağaç ilk ayda bitiyor,
    // sonra bilim yalnız sürekli araştırmaya gidiyordu.
    {
      id: "ai-economy",
      era: "dijital",
      name: { tr: "Yapay zekâ ekonomisi", en: "AI economy" },
      description: {
        tr: "Gelirini kalıcı olarak %12 artırır.",
        en: "Permanently increases income by 12%.",
      },
      cost: 400,
      costDays: 45,
      money: 900,
      icon: "◎",
      prerequisite: null,
      effect: "moneyMultiplier",
      factor: 1.12,
    },
    {
      id: "vertical-farms",
      era: "dijital",
      name: { tr: "Dikey tarım", en: "Vertical farming" },
      description: {
        tr: "Gıda üretimini kalıcı olarak %20 artırır.",
        en: "Permanently increases food production by 20%.",
      },
      cost: 350,
      costDays: 40,
      money: 800,
      icon: "▥",
      prerequisite: null,
      effect: "foodMultiplier",
      factor: 1.2,
    },
    {
      id: "cloud-research",
      era: "dijital",
      name: { tr: "Bulut araştırma ağı", en: "Cloud research grid" },
      description: {
        tr: "Bilim üretimini kalıcı olarak %20 artırır.",
        en: "Permanently increases science production by 20%.",
      },
      cost: 450,
      costDays: 50,
      money: 950,
      icon: "☁",
      prerequisite: null,
      effect: "scienceMultiplier",
      factor: 1.2,
    },
    {
      id: "fusion",
      era: "uzay",
      name: { tr: "Füzyon enerjisi", en: "Fusion power" },
      description: {
        tr: "Gelirini kalıcı olarak %15 artırır.",
        en: "Permanently increases income by 15%.",
      },
      cost: 900,
      costDays: 70,
      money: 1800,
      icon: "✺",
      prerequisite: null,
      effect: "moneyMultiplier",
      factor: 1.15,
    },
    {
      id: "orbital-farming",
      era: "uzay",
      name: { tr: "Yörünge tarımı", en: "Orbital agriculture" },
      description: {
        tr: "Gıda üretimini kalıcı olarak %20 artırır.",
        en: "Permanently increases food production by 20%.",
      },
      cost: 800,
      costDays: 65,
      money: 1600,
      icon: "◐",
      prerequisite: null,
      effect: "foodMultiplier",
      factor: 1.2,
    },
    {
      id: "deep-space",
      era: "uzay",
      name: { tr: "Derin uzay gözlemi", en: "Deep space observatory" },
      description: {
        tr: "Bilim üretimini kalıcı olarak %25 artırır.",
        en: "Permanently increases science production by 25%.",
      },
      cost: 1000,
      costDays: 80,
      money: 2000,
      icon: "✧",
      prerequisite: null,
      effect: "scienceMultiplier",
      factor: 1.25,
    },
    // 0.94.0 — Ö27: Yapay zekâ çağında (1.826. gün) üç konu daha. Bilim
    // bedeli 80–100 günlük üretim; Otonom üretimin para bedeli ~20 günlük
    // gelir, geliri %15 artırır (kendini ~130 günde öder).
    {
      id: "autonomous-industry",
      era: "yapayzeka",
      name: { tr: "Otonom üretim", en: "Autonomous production" },
      description: {
        tr: "Gelirini kalıcı olarak %15 artırır.",
        en: "Permanently increases income by 15%.",
      },
      cost: 1200,
      costDays: 90,
      money: 1200,
      icon: "⎈",
      prerequisite: null,
      effect: "moneyMultiplier",
      factor: 1.15,
    },
    {
      id: "autonomous-farming",
      era: "yapayzeka",
      name: { tr: "Otonom tarım", en: "Autonomous farming" },
      description: {
        tr: "Gıda üretimini kalıcı olarak %20 artırır.",
        en: "Permanently increases food production by 20%.",
      },
      cost: 1100,
      costDays: 80,
      money: 1000,
      icon: "✿",
      prerequisite: null,
      effect: "foodMultiplier",
      factor: 1.2,
    },
    {
      id: "autonomous-research",
      era: "yapayzeka",
      name: { tr: "Otonom araştırma", en: "Autonomous research" },
      description: {
        tr: "Bilim üretimini kalıcı olarak %25 artırır.",
        en: "Permanently increases science production by 25%.",
      },
      cost: 1300,
      costDays: 100,
      money: 1300,
      icon: "⌖",
      prerequisite: null,
      effect: "scienceMultiplier",
      factor: 1.25,
    },
  ];
  data.researchTopics = researchTopics;

  // FAZ6 — Geri dönüşsüz dal seçimleri: aynı ebeveyni paylaşan çiftler.
  const researchBranches = [
    ["automation", "renewables"],
    ["greenhouse", "open-science"],
  ];

  function branchPartner(topicId) {
    for (const pair of researchBranches) {
      if (pair[0] === topicId) return pair[1];
      if (pair[1] === topicId) return pair[0];
    }
    return null;
  }

  function branchLocked(topicId, researched) {
    if (!Array.isArray(researched) || researched.includes(topicId))
      return false;
    const partner = branchPartner(topicId);
    return Boolean(partner) && researched.includes(partner);
  }

  // 0.24.0 — sürekli araştırma: açılabilecek ağaç bitince her biri
  // sınırsız seviyeli üç konu. Bilim bedeli 190'da durur (yedek stok 200
  // olduğu için her zaman alınabilir); hazine bedeli seviyeyle büyür.
  const researchRepeatables = [
    {
      id: "verimlilik",
      icon: "⟳",
      name: { tr: "Verimlilik programı", en: "Productivity programme" },
      description: {
        tr: "Her seviye geliri kalıcı olarak artırır (ilk seviye %3, sonrakiler giderek daha az).",
        en: "Each level permanently raises income (3% at first, less with every level).",
      },
      effect: "moneyMultiplier",
      factor: 1.03,
      cost: 120,
      money: 300,
    },
    {
      id: "tarim-verimi",
      icon: "❦",
      name: { tr: "Tarım verimi", en: "Crop yields" },
      description: {
        tr: "Her seviye gıda üretimini kalıcı olarak artırır (ilk seviye %4, sonrakiler giderek daha az).",
        en: "Each level permanently raises food output (4% at first, less with every level).",
      },
      effect: "foodMultiplier",
      factor: 1.04,
      cost: 110,
      money: 250,
    },
    {
      id: "bilim-altyapisi",
      icon: "⌬",
      name: { tr: "Bilim altyapısı", en: "Science infrastructure" },
      description: {
        tr: "Her seviye bilim üretimini kalıcı olarak artırır (ilk seviye %4, sonrakiler giderek daha az).",
        en: "Each level permanently raises science output (4% at first, less with every level).",
      },
      effect: "scienceMultiplier",
      factor: 1.04,
      cost: 130,
      money: 350,
    },
  ];
  const REPEAT_STEP = 1.12;
  // 0.0.0-a26 — Y11: para bedelinin seviye başına artışı %4'ten %3'e.
  // Sürekli araştırmanın darboğazı para: ekonomistte iki seviye arası en
  // çok 145–360 gündü (eşik 120), şimdi 55–89.
  const REPEAT_MONEY_STEP = 1.03;
  const REPEAT_MONEY_SHARE = 0.6;
  // Bilim bedeli 190'da kalır (fazla bilim her gün teknolojiye çevrilir,
  // stok bunun üstüne çıkamaz); para bedeli seviyeyle büyümeye devam eder.
  // 0.27.0: Almanya 4 yılda "Verimlilik programı"nı 74. seviyeye taşıyor,
  // her seviye +%3 bileşik gelir veriyordu; artık her seviyenin katkısı
  // azalır ve yalnız ilk 10 seviye teknoloji seviyesine sayılır.
  const REPEAT_SCIENCE_CAP = 190;
  // Her seviyenin katkısı azalır: seviye n'de etki = taban / (1 + n/10).
  function repeatFactor(item, level) {
    const n = Math.max(0, Math.floor(level) || 0);
    return 1 + (item.factor - 1) / (1 + n / 10);
  }
  // Teknoloji seviyesine yalnız ilk 10 seviye sayılır.
  const REPEAT_TECH_LEVELS = 10;

  // 0.61.0 — para bedeli gelirle de büyür (state verilirse) ve seviyeyle
  // daha yavaş artar. Eskiden sabit tabandı: ekonomist 450 günde 115 seviye
  // alıyordu, sonra bedel 1,12^seviye yüzünden ilerleme durdu. Şimdi
  // ekonomist ve tüccar 450. günden sonra da her 5–6 haftada bir seviye
  // alıyor.
  function repeatCost(item, level, state) {
    const n = Math.max(0, Math.floor(level) || 0);
    const step = Math.pow(REPEAT_STEP, n);
    // Gelirle ölçeklenen bedel daha yavaş büyür (seviye başına ×1,04).
    const money =
      state && data.config?.price
        ? item.money * REPEAT_MONEY_SHARE * Math.pow(REPEAT_MONEY_STEP, n)
        : item.money * step;
    return {
      science: Math.min(REPEAT_SCIENCE_CAP, Math.round(item.cost * step)),
      money: Math.round(
        state && data.config?.price ? data.config.price(state, money) : money,
      ),
    };
  }

  // 0.59.0 — araştırma sayacı: payda yalnız alınabilecek konuları sayar.
  // Karşı dal seçildiği için kapanan konu (ve ona bağlı olanlar) ile çağı
  // henüz gelmemiş konu dışarıda kalır; eskiden sayaç yıllarca "7/18"de
  // duruyordu.
  function progressCount(state, eraOpen) {
    const topics = Array.isArray(data.researchTopics)
      ? data.researchTopics
      : [];
    const done = Array.isArray(state?.researched) ? state.researched : [];
    const byId = new Map(topics.map((t) => [t.id, t]));
    const open = typeof eraOpen === "function" ? eraOpen : () => true;
    const unreachable = (id, seen = new Set()) => {
      if (seen.has(id)) return false;
      seen.add(id);
      if (branchLocked(id, done)) return true;
      const pre = byId.get(id)?.prerequisite;
      return pre ? unreachable(pre, seen) : false;
    };
    let total = 0;
    let finished = 0;
    for (const topic of topics) {
      if (done.includes(topic.id)) {
        total += 1;
        finished += 1;
      } else if (!unreachable(topic.id) && open(topic)) total += 1;
    }
    return { done: finished, total };
  }

  data.researchBranches = researchBranches;
  data.researchRepeatables = researchRepeatables;
  data.research = {
    branchPartner,
    branchLocked,
    progressCount,
    repeatCost,
    repeatFactor,
    REPEAT_TECH_LEVELS,
    REPEAT_STEP,
    REPEAT_SCIENCE_CAP,
  };
})(globalThis);
