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
  ];

  data.achievements = achievements;
})(globalThis);
