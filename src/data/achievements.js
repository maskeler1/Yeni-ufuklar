"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  function totalBuildings(state) {
    if (!Array.isArray(state.regions)) return 0;
    return state.regions.reduce((total, region) => {
      if (!region || typeof region !== "object" || !region.buildings)
        return total;
      return (
        total +
        Object.values(region.buildings).reduce(
          (sum, count) => sum + (Number.isFinite(count) ? count : 0),
          0,
        )
      );
    }, 0);
  }

  // 0.0.0-a12 — hazine başarımlarının eşiği: `days` günlük gelir, en az
  // `floor` (eski sabit eşik). Günlük gelir fiyat ölçeğinden okunur
  // (config.price(state, 60) = en az 60 birim, gelir büyüdükçe gelirin
  // kendisi). Eskiden "Zengin Hazine" 600. günde 1, "Milyoner" ~8 günlük
  // gelirdi; geç oyunda kendiliğinden açılıyordu.
  function treasuryGoal(state, days, floor) {
    const price = data.config?.price;
    const daily = typeof price === "function" ? Number(price(state, 60)) : 60;
    const goal = days * (Number.isFinite(daily) && daily > 0 ? daily : 60);
    return Math.max(floor, goal);
  }

  // Seçilen dallarla açılabilecek konuların hepsi araştırıldı mı?
  function researchTreeDone(state) {
    // 0.47.0 — çağ konuları "Bilgelik"e girmez.
    const topics = Array.isArray(data.researchTopics)
      ? data.researchTopics.filter((t) => !t.era)
      : null;
    const done = Array.isArray(state?.researched) ? state.researched : [];
    if (!Array.isArray(topics) || !topics.length) return false;
    const locked = (id) => Boolean(data.research?.branchLocked?.(id, done));
    const byId = new Map(topics.map((t) => [t.id, t]));
    const unreachable = (id, seen = new Set()) => {
      if (seen.has(id)) return false;
      seen.add(id);
      if (locked(id)) return true;
      const pre = byId.get(id)?.prerequisite;
      return pre ? unreachable(pre, seen) : false;
    };
    return topics.every((t) => done.includes(t.id) || unreachable(t.id));
  }

  function researchLevelTotal(state) {
    const levels = state?.researchLevels;
    if (!levels || typeof levels !== "object") return 0;
    return Object.values(levels).reduce(
      (sum, n) => sum + (Number.isFinite(n) ? n : 0),
      0,
    );
  }

  const achievements = [
    {
      id: "ilk-gunler",
      icon: "🌅",
      title: { tr: "İlk Beş Gün", en: "First Five Days" },
      description: {
        tr: "Yönetimde 5. güne ulaş.",
        en: "Reach day 5 in office.",
      },
      check: (state) => state.day >= 5,
    },
    {
      id: "mimar",
      icon: "🏗️",
      title: { tr: "Mimar", en: "Architect" },
      description: {
        tr: "Toplam 15 bina inşa et.",
        en: "Build 15 buildings in total.",
      },
      check: (state) => totalBuildings(state) >= 15,
    },
    {
      id: "bilim-ordusu",
      icon: "🔬",
      title: { tr: "Bilim Ordusu", en: "Science Army" },
      description: {
        tr: "3 araştırma tamamla.",
        en: "Complete 3 research projects.",
      },
      check: (state) =>
        Array.isArray(state.researched) && state.researched.length >= 3,
    },
    {
      id: "bilgelik",
      icon: "🎓",
      title: { tr: "Bilgelik", en: "Wisdom" },
      description: {
        tr: "Seçtiğin dallarda açılabilecek bütün araştırmaları bitir.",
        en: "Finish every research open to your chosen branches.",
      },
      // 0.25.0 — "geri dönüş yok" dal seçimi 12 konunun ancak 7'sine izin
      // verir; başarım 12 istediği için hiç alınamıyordu. Artık seçtiğin
      // dallarda açılabilecek bütün konular yeter.
      check: (state) => researchTreeDone(state),
    },
    {
      id: "huzur-ulkesi",
      icon: "🕊️",
      title: { tr: "Huzur Ülkesi", en: "Nation of Peace" },
      description: {
        tr: "90. günden sonra istikrarı 95 seviyesine çıkar.",
        en: "Raise stability to 95 after day 90.",
      },
      // 0.69.0 — birçok ülke oyuna 95+ istikrarla başlıyor; başarım 1. günde
      // kendiliğinden açılıyordu (madde 10).
      check: (state) => state.day >= 90 && state.stability >= 95,
    },
    {
      id: "zengin-hazine",
      icon: "💰",
      title: { tr: "Zengin Hazine", en: "Rich Treasury" },
      description: {
        tr: "Hazinende 60 günlük gelir biriktir (en az 7,5 milyar dolar karşılığı).",
        en: "Save 60 days of income in your treasury (at least the equivalent of $7.5 billion).",
      },
      // 0.47.0 — eşik 10 katına çıktı (ilk ayda geliyordu).
      // 0.0.0-a12 — eşik günlük gelirle büyür; açılmış başarım korunur.
      check: (state) => state.money >= treasuryGoal(state, 60, 15000),
    },
    {
      id: "yol-yarisi",
      icon: "⏳",
      title: { tr: "Yolun Yarısı", en: "Halfway" },
      description: {
        tr: "30. güne ulaş.",
        en: "Reach day 30.",
      },
      check: (state) => state.day >= 30,
    },
    {
      id: "kuresel-lider",
      icon: "👑",
      title: { tr: "Köklü Devlet", en: "Enduring State" },
      description: {
        tr: "Ülkeni 200 gün ayakta tut.",
        en: "Keep your country standing for 200 days.",
      },
      check: (state) => state.day >= 200,
    },
    {
      id: "ticaret-ustasi",
      icon: "🤝",
      title: { tr: "Ticaret Ustası", en: "Trade Master" },
      description: {
        tr: "3 ticaret anlaşmasını 180 gün sürdür.",
        en: "Keep 3 trade agreements for 180 days.",
      },
      // 0.69.0 — 1. günde üç tıkla açılıyordu (madde 10); anlaşmanın başlangıç
      // günü tradeDeals'tan okunur.
      check: (state) =>
        Array.isArray(state.diplomacy) &&
        state.diplomacy.filter((entry) => {
          if (!entry?.trade) return false;
          const since = Number(state.tradeDeals?.[entry.countryId]?.since);
          return Number.isFinite(since) && state.day - since >= 180;
        }).length >= 3,
    },
    {
      id: "ittifak-ustasi",
      icon: "🌐",
      title: { tr: "Küresel İttifak", en: "Global Alliance" },
      description: {
        tr: "Rakiplerden biriyle ittifak kur.",
        en: "Form an alliance with a rival.",
      },
      check: (state) =>
        Array.isArray(state.diplomacy) &&
        state.diplomacy.some((entry) => entry && entry.alliance),
    },
    // ——— FAZ11: +15 başarım (mod / zorluk / gizli / genel) ———
    {
      id: "tam-sure",
      icon: "🏁",
      title: { tr: "Tam Süre", en: "Full Term" },
      description: {
        tr: "60. güne ulaş.",
        en: "Reach day 60.",
      },
      category: "genel",
      check: (state) => state.day >= 60,
    },
    {
      id: "milyoner",
      icon: "💎",
      title: { tr: "Milyoner", en: "Millionaire" },
      description: {
        tr: "Hazinende bir yıllık (365 günlük) gelir biriktir (en az 50 milyar dolar karşılığı).",
        en: "Save a year (365 days) of income in your treasury (at least the equivalent of $50 billion).",
      },
      category: "genel",
      // 0.0.0-a12 — eşik günlük gelirle büyür; açılmış başarım korunur.
      check: (state) => state.money >= treasuryGoal(state, 365, 100000),
    },
    {
      id: "dort-dortluk",
      icon: "🏗️",
      title: { tr: "Dört Dörtlük", en: "All Four" },
      description: {
        tr: "Dört bina türünün her birini en az 8'e çıkar.",
        en: "Raise each of the four building types to at least 8.",
      },
      category: "genel",
      // 0.47.0 — 2'de başlangıçta geliyordu ("Dört Dörtlük" 2. günde).
      check: (state) =>
        (state.industry ?? 0) >= 8 &&
        (state.power ?? 0) >= 8 &&
        (state.farms ?? 0) >= 8 &&
        (state.labs ?? 0) >= 8,
    },
    {
      id: "metropol",
      icon: "🌆",
      title: { tr: "Metropol", en: "Metropolis" },
      description: {
        tr: "Toplam 60 bina inşa et.",
        en: "Build 60 buildings in total.",
      },
      category: "genel",
      check: (state) => totalBuildings(state) >= 60,
    },
    {
      id: "cifte-pakt",
      icon: "🧿",
      title: { tr: "Çifte Pakt", en: "Double Pact" },
      description: {
        tr: "İki ülkeyle saldırmazlık paktı kur.",
        en: "Sign a non-aggression pact with two countries.",
      },
      category: "genel",
      check: (state) =>
        Array.isArray(state.diplomacy) &&
        state.diplomacy.filter((entry) => entry && entry.pact).length >= 2,
    },
    {
      id: "sonsuz-gezgin",
      icon: "🌀",
      title: { tr: "Sonsuz Gezgin", en: "Endless Traveler" },
      description: {
        tr: "Sonsuz oyunda 100. güne ulaş.",
        en: "Reach day 100 in the endless game.",
      },
      category: "genel",
      check: (state) => state.day >= 100,
    },
    {
      id: "zorluk-fatihi",
      icon: "💪",
      title: { tr: "Zorluk Fatihi", en: "Difficulty Conqueror" },
      description: {
        tr: "Zor modda 100. güne ulaş.",
        en: "Reach day 100 on Hard.",
      },
      category: "zorluk",
      check: (state) => state.difficulty === "hard" && state.day >= 100,
    },
    {
      id: "veteran",
      icon: "🎖️",
      title: { tr: "Veteran", en: "Veteran" },
      description: {
        tr: "Zor modda 30. güne ulaş.",
        en: "Reach day 30 on Hard.",
      },
      category: "zorluk",
      check: (state) => state.difficulty === "hard" && state.day >= 30,
    },
    {
      id: "antrenor",
      icon: "🧭",
      title: { tr: "Antrenör", en: "Coach" },
      description: {
        tr: "Kolay modda 60. güne ulaş.",
        en: "Reach day 60 on Easy.",
      },
      category: "zorluk",
      check: (state) => state.difficulty === "easy" && state.day >= 60,
    },
    {
      id: "kurtaran",
      icon: "🕊️",
      title: { tr: "Kurtaran", en: "Savior" },
      description: {
        tr: "Büyük bir krizden sonra istikrarı 70'e çıkar.",
        en: "Raise stability to 70 after a major crisis.",
      },
      category: "gizli",
      hidden: true,
      check: (state) => (state.crisisLastDay ?? 0) > 0 && state.stability >= 70,
    },
    {
      id: "ajan-ustasi",
      icon: "🕵️",
      title: { tr: "Ajan Ustası", en: "Spy Master" },
      description: {
        tr: "Diplomasi'den iki ülkeye casus gönder ve istihbaratını topla.",
        en: "Send spies to two countries from Diplomacy and gather their intel.",
      },
      // 0.36.0 — artık gizli değil: hiçbir şey bu başarıma yönlendirmiyordu.
      category: "genel",
      check: (state) =>
        state.intel && typeof state.intel === "object"
          ? Object.keys(state.intel).length >= 2
          : false,
    },
    {
      // 0.36.0 — rakipler arası savaşı arabuluculukla bitir.
      id: "arabulucu",
      icon: "☮",
      title: { tr: "Arabulucu", en: "Peacemaker" },
      description: {
        tr: "İki rakip ülke arasındaki savaşı arabuluculukla bitir.",
        en: "End a war between two rival countries by mediation.",
      },
      category: "gizli",
      hidden: true,
      check: (state) =>
        (state.rivalWars?.wars ?? []).some(
          (w) => w?.outcome === "peace" && w?.mediated === true,
        ),
    },
    {
      id: "rota-ustasi",
      icon: "🔗",
      title: { tr: "Rota Ustası", en: "Route Master" },
      description: {
        tr: "Aynı anda 3 aktif ticaret rotası sürdür.",
        en: "Keep 3 trade routes active at once.",
      },
      category: "gizli",
      hidden: true,
      check: (state) =>
        Array.isArray(state.routes) &&
        state.routes.filter((route) => route && route.active).length >= 3,
    },
    {
      id: "gece-yarisi",
      icon: "🌙",
      title: { tr: "Gece Yarısı", en: "Midnight" },
      description: {
        tr: "100. güne ulaş.",
        en: "Reach day 100.",
      },
      category: "gizli",
      hidden: true,
      check: (state) => state.day >= 100,
    },
    // 0.25.0 — ikinci yıl ve sonrası: altı oyunun hepsi 1. yıl sonunda
    // 18/23'te kalıyordu, sonrasında açılacak başarım yoktu.
    {
      id: "cinar",
      icon: "🌳",
      title: { tr: "Çınar", en: "Old Oak" },
      description: {
        tr: "Ülkeni iki yıl (730 gün) ayakta tut.",
        en: "Keep your country standing for two years (730 days).",
      },
      category: "genel",
      check: (state) => state.day >= 730,
    },
    {
      id: "mega-mimar",
      icon: "🏗️",
      title: { tr: "Mega Mimar", en: "Mega Architect" },
      description: {
        tr: "Üç mega projeyi tamamla.",
        en: "Complete three megaprojects.",
      },
      category: "genel",
      check: (state) =>
        Array.isArray(state.ambitions?.megaDone) &&
        state.ambitions.megaDone.length >= 3,
    },
    {
      id: "hedef-avcisi",
      icon: "🎯",
      title: { tr: "Hedef Avcısı", en: "Goal Hunter" },
      description: {
        tr: "Toplam 10 ulusal hedef tut.",
        en: "Meet 10 national goals in total.",
      },
      category: "genel",
      check: (state) => (Number(state.ambitions?.completedGoals) || 0) >= 10,
    },
    {
      id: "surekli-ilerleme",
      icon: "⟳",
      title: { tr: "Sürekli İlerleme", en: "Steady Progress" },
      description: {
        tr: "Sürekli araştırmalarda toplam 15 seviyeye ulaş.",
        en: "Reach 15 levels in total across repeatable research.",
      },
      category: "genel",
      check: (state) => researchLevelTotal(state) >= 15,
    },
    // 0.28.0 — üçüncü yıl ve sonrası: Almanya 751. günden 1460'a kadar
    // 23/27'de kalıyordu.
    {
      id: "uc-yil",
      icon: "🏛",
      title: { tr: "Kalıcı Devlet", en: "Enduring State" },
      description: {
        tr: "Ülkeni üç yıl (1.095 gün) ayakta tut.",
        en: "Keep your country standing for three years (1,095 days).",
      },
      category: "genel",
      check: (state) => state.day >= 1095,
    },
    {
      id: "bes-yil",
      icon: "👑",
      title: { tr: "Beş Yıllık Plan", en: "Five-Year Plan" },
      description: {
        tr: "Ülkeni beş yıl (1.825 gün) ayakta tut.",
        en: "Keep your country standing for five years (1,825 days).",
      },
      category: "genel",
      check: (state) => state.day >= 1825,
    },
    {
      id: "ucuncu-asama",
      icon: "🏙",
      title: { tr: "Üçüncü Aşama", en: "Third Stage" },
      description: {
        tr: "Bir mega projenin üçüncü aşamasını bitir.",
        en: "Finish the third stage of a megaproject.",
      },
      category: "genel",
      check: (state) =>
        Object.values(state.ambitions?.megaStages ?? {}).some(
          (n) => Number(n) >= 3,
        ),
    },
    {
      id: "uzlasma",
      icon: "🤝",
      title: { tr: "Ulusal Uzlaşma", en: "National Consensus" },
      description: {
        tr: "Dört hizbin dördünü de aynı anda 65 ve üstünde tut.",
        en: "Have all four factions at 65 or more at once.",
      },
      category: "genel",
      // 0.36.0 — eşik 70'ten 65'e: hizipler her gün ülkenin olağan
      // değerine çekildiği için 88 oyunda bir kez bile olmamıştı.
      check: (state) =>
        state.factions &&
        ["sanayiciler", "ciftciler", "ordu", "aydinlar"].every(
          (id) => Number(state.factions[id]) >= 65,
        ),
    },
    {
      id: "savunma-zaferi",
      icon: "🛡",
      title: { tr: "Yurt Savunması", en: "Homeland Defence" },
      description: {
        tr: "Sana savaş açan bir ülkeyi yen.",
        en: "Defeat a country that declared war on you.",
      },
      category: "genel",
      check: (state) =>
        Array.isArray(state.wars) &&
        state.wars.some(
          (w) =>
            w &&
            w.aiDeclared &&
            w.phase === "ended" &&
            w.winner === w.defender?.iso,
        ),
    },
    // 0.47.0 — geç oyun başarımları (B13).
    {
      id: "yedi-yil",
      icon: "🏛",
      title: { tr: "Yedi Yıl", en: "Seven Years" },
      description: {
        tr: "Ülkeni yedi yıl (2.555 gün) ayakta tut.",
        en: "Keep your country standing for seven years (2,555 days).",
      },
      category: "genel",
      check: (state) => state.day >= 2555,
    },
    {
      id: "on-yil",
      icon: "👑",
      title: { tr: "On Yıl", en: "A Decade" },
      description: {
        tr: "Ülkeni on yıl (3.650 gün) ayakta tut.",
        en: "Keep your country standing for ten years (3,650 days).",
      },
      category: "genel",
      check: (state) => state.day >= 3650,
    },
    {
      id: "teknoloji-devi",
      icon: "🛰",
      title: { tr: "Teknoloji Devi", en: "Technology Giant" },
      description: {
        tr: "Teknoloji seviyeni 300'e çıkar.",
        en: "Raise your technology level to 300.",
      },
      category: "genel",
      check: (state) => (Number(state.tech) || 0) >= 300,
    },
    {
      id: "dost-dunya",
      icon: "🤝",
      title: { tr: "Dost Dünya", en: "Friendly World" },
      description: {
        tr: "Bütün ülkelerle ilişkiyi aynı anda 70 ve üstüne çıkar.",
        en: "Have relations of 70 or more with every country at once.",
      },
      category: "genel",
      check: (state) =>
        Array.isArray(state.diplomacy) &&
        state.diplomacy.length > 0 &&
        state.diplomacy.every((d) => Number(d?.relation) >= 70),
    },
    {
      id: "uydu-agi",
      icon: "✦",
      title: { tr: "Uydu Ağı", en: "Satellite Network" },
      description: {
        tr: "Uzay çağında 3 uydu üssü kur.",
        en: "Build 3 satellite bases in the Space era.",
      },
      category: "genel",
      check: (state) =>
        Array.isArray(state.regions) &&
        state.regions.reduce(
          (n, r) => n + (Number(r?.buildings?.satellite) || 0),
          0,
        ) >= 3,
    },
    {
      id: "savunma-ustasi",
      icon: "🏰",
      title: { tr: "Kale Ülke", en: "Fortress Nation" },
      description: {
        tr: "Sana savaş açan ülkeleri üç kez yen.",
        en: "Defeat countries that declared war on you three times.",
      },
      category: "genel",
      check: (state) =>
        Array.isArray(state.wars) &&
        state.wars.filter(
          (w) =>
            w &&
            w.aiDeclared &&
            w.phase === "ended" &&
            w.winner === w.defender?.iso,
        ).length >= 3,
    },
    {
      id: "barisci",
      icon: "🕊",
      title: { tr: "Barış Ülkesi", en: "Land of Peace" },
      description: {
        tr: "Beş yıl (1.825 gün) boyunca hiç savaş açma.",
        en: "Go five years (1,825 days) without starting a war.",
      },
      category: "genel",
      check: (state) =>
        state.day >= 1825 &&
        !(state.wars ?? []).some(
          (w) => w?.attacker?.countryId === state.countryId,
        ),
    },
  ];

  data.achievements = achievements;
  // Kaldırılan modların (sandbox/survival) başarımları: eski kayıtlarda
  // geçerli sayılır, yüklenirken listeden düşülür.
  data.retiredAchievements = ["sandbox-ustasi", "hayatta-kalan"];
})(globalThis);
