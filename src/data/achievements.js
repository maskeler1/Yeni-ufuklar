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
      title: "İlk Beş Gün",
      description: "Yönetimde 5. güne ulaş.",
      check: (state) => state.day >= 5,
    },
    {
      id: "mimar",
      icon: "🏗️",
      title: "Mimar",
      description: "Toplam 6 bina inşa et.",
      check: (state) => totalBuildings(state) >= 6,
    },
    {
      id: "bilim-ordusu",
      icon: "🔬",
      title: "Bilim Ordusu",
      description: "3 araştırma tamamla.",
      check: (state) =>
        Array.isArray(state.researched) && state.researched.length >= 3,
    },
    {
      id: "bilgelik",
      icon: "🎓",
      title: "Bilgelik",
      description: "Araştırma ağacının tamamını bitir.",
      check: (state) =>
        Array.isArray(state.researched) &&
        state.researched.length >= (data.researchTopics?.length ?? Infinity),
    },
    {
      id: "huzur-ulkesi",
      icon: "🕊️",
      title: "Huzur Ülkesi",
      description: "İstikrarı 95 seviyesine çıkar.",
      check: (state) => state.stability >= 95,
    },
    {
      id: "zengin-hazine",
      icon: "💰",
      title: "Zengin Hazine",
      description: "Hazineni 1500 birime ulaştır.",
      check: (state) => state.money >= 1500,
    },
    {
      id: "yol-yarisi",
      icon: "⏳",
      title: "Yolun Yarısı",
      description: "30. güne ulaş.",
      check: (state) => state.day >= 30,
    },
    {
      id: "kuresel-lider",
      icon: "👑",
      title: "Küresel Lider",
      description: "Kazanma puanına (220) ulaş.",
      check: (state, ctx) =>
        (ctx && Number.isFinite(ctx.score) ? ctx.score : 0) >=
        (data.config?.WINNING_SCORE ?? Infinity),
    },
    {
      id: "ticaret-ustasi",
      icon: "🤝",
      title: "Ticaret Ustası",
      description: "3 ticaret anlaşması yap.",
      check: (state) =>
        Array.isArray(state.diplomacy) &&
        state.diplomacy.filter((entry) => entry && entry.trade).length >= 3,
    },
    {
      id: "ittifak-ustasi",
      icon: "🌐",
      title: "Küresel İttifak",
      description: "Rakiplerden biriyle ittifak kur.",
      check: (state) =>
        Array.isArray(state.diplomacy) &&
        state.diplomacy.some((entry) => entry && entry.alliance),
    },
    // ——— FAZ11: +15 başarım (mod / zorluk / gizli / genel) ———
    {
      id: "tam-sure",
      icon: "🏁",
      title: "Tam Süre",
      description: "60. güne ulaş.",
      category: "genel",
      check: (state) => state.day >= 60,
    },
    {
      id: "milyoner",
      icon: "💎",
      title: "Milyoner",
      description: "Hazineni 5000 birime ulaştır.",
      category: "genel",
      check: (state) => state.money >= 5000,
    },
    {
      id: "dort-dortluk",
      icon: "🏗️",
      title: "Dört Dörtlük",
      description: "Dört bina türünün her birini en az 2'ye çıkar.",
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
      title: "Metropol",
      description: "Toplam 20 bina inşa et.",
      category: "genel",
      check: (state) => totalBuildings(state) >= 20,
    },
    {
      id: "cifte-pakt",
      icon: "🧿",
      title: "Çifte Pakt",
      description: "İki ülkeyle saldırmazlık paktı kur.",
      category: "genel",
      check: (state) =>
        Array.isArray(state.diplomacy) &&
        state.diplomacy.filter((entry) => entry && entry.pact).length >= 2,
    },
    {
      id: "sonsuz-gezgin",
      icon: "🌀",
      title: "Sonsuz Gezgin",
      description: "Sonsuz modda 100. güne ulaş.",
      category: "mod",
      check: (state) => state.mode === "endless" && state.day >= 100,
    },
    {
      id: "sandbox-ustasi",
      icon: "🧱",
      title: "Sandbox Ustası",
      description: "Sandbox modunda istikrarı 90'a çıkar.",
      category: "mod",
      check: (state) => state.mode === "sandbox" && state.stability >= 90,
    },
    {
      id: "challenge-ustasi",
      icon: "🏆",
      title: "Challenge Ustası",
      description: "Challenge modunda kazanma puanına ulaş.",
      category: "mod",
      check: (state, ctx) =>
        state.mode === "challenge" &&
        (ctx && Number.isFinite(ctx.score) ? ctx.score : 0) >=
          (data.config?.WINNING_SCORE ?? Infinity),
    },
    {
      id: "zorluk-fatihi",
      icon: "💪",
      title: "Zorluk Fatihi",
      description: "Zor modda kazanma puanına ulaş.",
      category: "zorluk",
      check: (state, ctx) =>
        state.difficulty === "hard" &&
        (ctx && Number.isFinite(ctx.score) ? ctx.score : 0) >=
          (data.config?.WINNING_SCORE ?? Infinity),
    },
    {
      id: "veteran",
      icon: "🎖️",
      title: "Veteran",
      description: "Zor modda 30. güne ulaş.",
      category: "zorluk",
      check: (state) => state.difficulty === "hard" && state.day >= 30,
    },
    {
      id: "antrenor",
      icon: "🧭",
      title: "Antrenör",
      description: "Kolay modda kazanma puanına ulaş.",
      category: "zorluk",
      check: (state, ctx) =>
        state.difficulty === "easy" &&
        (ctx && Number.isFinite(ctx.score) ? ctx.score : 0) >=
          (data.config?.WINNING_SCORE ?? Infinity),
    },
    {
      id: "kurtaran",
      icon: "🕊️",
      title: "Kurtaran",
      description: "Büyük bir krizden sonra istikrarı 70'e çıkar.",
      category: "gizli",
      hidden: true,
      check: (state) => (state.crisisLastDay ?? 0) > 0 && state.stability >= 70,
    },
    {
      id: "ajan-ustasi",
      icon: "🕵️",
      title: "Ajan Ustası",
      description: "İki ülkenin istihbaratını topla.",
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
      title: "Rota Ustası",
      description: "Aynı anda 3 aktif ticaret rotası sürdür.",
      category: "gizli",
      hidden: true,
      check: (state) =>
        Array.isArray(state.routes) &&
        state.routes.filter((route) => route && route.active).length >= 3,
    },
    {
      id: "gece-yarisi",
      icon: "🌙",
      title: "Gece Yarısı",
      description: "100. güne ulaş.",
      category: "gizli",
      hidden: true,
      check: (state) => state.day >= 100,
    },
  ];

  data.achievements = achievements;
})(globalThis);
