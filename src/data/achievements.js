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
        tr: "Toplam 6 bina inşa et.",
        en: "Build 6 buildings in total.",
      },
      check: (state) => totalBuildings(state) >= 6,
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
        tr: "Araştırma ağacının tamamını bitir.",
        en: "Finish the entire research tree.",
      },
      check: (state) =>
        Array.isArray(state.researched) &&
        state.researched.length >= (data.researchTopics?.length ?? Infinity),
    },
    {
      id: "huzur-ulkesi",
      icon: "🕊️",
      title: { tr: "Huzur Ülkesi", en: "Nation of Peace" },
      description: {
        tr: "İstikrarı 95 seviyesine çıkar.",
        en: "Raise stability to 95.",
      },
      check: (state) => state.stability >= 95,
    },
    {
      id: "zengin-hazine",
      icon: "💰",
      title: { tr: "Zengin Hazine", en: "Rich Treasury" },
      description: {
        tr: "Hazineni 1500 birime ulaştır.",
        en: "Grow your treasury to 1500.",
      },
      check: (state) => state.money >= 1500,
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
      title: { tr: "Küresel Lider", en: "Global Leader" },
      description: {
        tr: "Kazanma puanına (1000) ulaş.",
        en: "Reach the winning score (1000).",
      },
      check: (state, ctx) =>
        (ctx && Number.isFinite(ctx.score) ? ctx.score : 0) >=
        (data.config?.WINNING_SCORE ?? Infinity),
    },
    {
      id: "ticaret-ustasi",
      icon: "🤝",
      title: { tr: "Ticaret Ustası", en: "Trade Master" },
      description: {
        tr: "3 ticaret anlaşması yap.",
        en: "Sign 3 trade agreements.",
      },
      check: (state) =>
        Array.isArray(state.diplomacy) &&
        state.diplomacy.filter((entry) => entry && entry.trade).length >= 3,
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
        tr: "Hazineni 5000 birime ulaştır.",
        en: "Grow your treasury to 5000.",
      },
      category: "genel",
      check: (state) => state.money >= 5000,
    },
    {
      id: "dort-dortluk",
      icon: "🏗️",
      title: { tr: "Dört Dörtlük", en: "All Four" },
      description: {
        tr: "Dört bina türünün her birini en az 2'ye çıkar.",
        en: "Raise each of the four building types to at least 2.",
      },
      category: "genel",
      check: (state) =>
        (state.industry ?? 0) >= 2 &&
        (state.power ?? 0) >= 2 &&
        (state.farms ?? 0) >= 2 &&
        (state.labs ?? 0) >= 2,
    },
    {
      id: "metropol",
      icon: "🌆",
      title: { tr: "Metropol", en: "Metropolis" },
      description: {
        tr: "Toplam 20 bina inşa et.",
        en: "Build 20 buildings in total.",
      },
      category: "genel",
      check: (state) => totalBuildings(state) >= 20,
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
        tr: "Sonsuz modda 100. güne ulaş.",
        en: "Reach day 100 in Endless mode.",
      },
      category: "mod",
      check: (state) => state.mode === "endless" && state.day >= 100,
    },
    {
      id: "sandbox-ustasi",
      icon: "🧱",
      title: { tr: "Sandbox Ustası", en: "Sandbox Master" },
      description: {
        tr: "Sandbox modunda istikrarı 90'a çıkar.",
        en: "Raise stability to 90 in Sandbox mode.",
      },
      category: "mod",
      check: (state) => state.mode === "sandbox" && state.stability >= 90,
    },
    {
      id: "challenge-ustasi",
      icon: "🏆",
      title: { tr: "Challenge Ustası", en: "Challenge Master" },
      description: {
        tr: "Challenge modunda kazanma puanına ulaş.",
        en: "Reach the winning score in Challenge mode.",
      },
      category: "mod",
      check: (state, ctx) =>
        state.mode === "challenge" &&
        (ctx && Number.isFinite(ctx.score) ? ctx.score : 0) >=
          (data.config?.WINNING_SCORE ?? Infinity),
    },
    {
      id: "zorluk-fatihi",
      icon: "💪",
      title: { tr: "Zorluk Fatihi", en: "Difficulty Conqueror" },
      description: {
        tr: "Zor modda kazanma puanına ulaş.",
        en: "Reach the winning score on Hard.",
      },
      category: "zorluk",
      check: (state, ctx) =>
        state.difficulty === "hard" &&
        (ctx && Number.isFinite(ctx.score) ? ctx.score : 0) >=
          (data.config?.WINNING_SCORE ?? Infinity),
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
        tr: "Kolay modda kazanma puanına ulaş.",
        en: "Reach the winning score on Easy.",
      },
      category: "zorluk",
      check: (state, ctx) =>
        state.difficulty === "easy" &&
        (ctx && Number.isFinite(ctx.score) ? ctx.score : 0) >=
          (data.config?.WINNING_SCORE ?? Infinity),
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
        tr: "İki ülkenin istihbaratını topla.",
        en: "Gather intel on two countries.",
      },
      category: "gizli",
      hidden: true,
      check: (state) =>
        state.intel && typeof state.intel === "object"
          ? Object.keys(state.intel).length >= 2
          : false,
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
  ];

  data.achievements = achievements;
})(globalThis);
