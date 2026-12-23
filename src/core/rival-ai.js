"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const profiles = {
    easy: { foodReserve: 55, decisionInterval: 5 },
    normal: { foodReserve: 70, decisionInterval: 3 },
    hard: { foodReserve: 90, decisionInterval: 2 },
  };

  const personalities = ["aggressive", "diplomatic", "tech"];
  const isEn = () => data.i18n?.getLang?.() === "en";
  const personalityLabels = {
    get aggressive() {
      return isEn() ? "Aggressive" : "Saldırgan";
    },
    get diplomatic() {
      return isEn() ? "Diplomatic" : "Diplomat";
    },
    get tech() {
      return isEn() ? "Tech-focused" : "Teknoloji odaklı";
    },
  };
  const personalityIcons = { aggressive: "⚔", diplomatic: "⇄", tech: "⌬" };

  function personalityFor(index) {
    return personalities[
      (((Number.isFinite(index) ? index : 0) % personalities.length) +
        personalities.length) %
        personalities.length
    ];
  }

  function applyPersonalityBias(rival, options) {
    const personality = rival && rival.personality;
    return options.map((option) => {
      let priority = option.priority;
      if (
        personality === "aggressive" &&
        (option.id === "power" || option.id === "industry")
      )
        priority += 18;
      else if (personality === "tech" && option.id === "lab") priority += 18;
      else if (personality === "diplomatic" && option.id === "industry")
        priority += 8;
      return { ...option, priority };
    });
  }

  // costOf(id, base): rakibin o tesis için ödeyeceği fiyat. Oyuncu gibi
  // aynı türden her yeni tesis (ilk 10'dan sonra) %3 pahalanır; verilmezse
  // taban fiyat kullanılır (eski davranış).
  function chooseProject(rival, difficulty = "normal", costOf = null) {
    const profile = profiles[difficulty] || profiles.normal;
    const options = [
      {
        // Savunma sanayii (eski enerji santrali): enerji yok, güç için.
        id: "power",
        money: 180,
        priority: rival.power < 2 ? 32 : 12,
      },
      {
        id: "farm",
        money: 160,
        priority:
          rival.food < profile.foodReserve
            ? 98 + (profile.foodReserve - rival.food) * 0.8
            : rival.farms < 2
              ? 28
              : 10,
      },
      {
        id: "industry",
        money: 240,
        priority:
          rival.industry < rival.labs + 2
            ? 72 + (rival.labs + 2 - rival.industry) * 8
            : rival.industry < 7
              ? 38
              : 18,
      },
      {
        id: "lab",
        money: 280,
        priority:
          rival.labs < 2 || rival.science < 35
            ? 58 +
              (2 - Math.min(rival.labs, 2)) * 12 +
              Math.max(0, 35 - rival.science) * 0.35
            : rival.tech < 5
              ? 34
              : 14,
      },
    ];
    const priced =
      typeof costOf === "function"
        ? options.map((option) => {
            const cost = Number(costOf(option.id, option.money));
            return Number.isFinite(cost) && cost > 0
              ? { ...option, money: cost }
              : option;
          })
        : options;
    return (
      applyPersonalityBias(rival, priced)
        .sort((a, b) => b.priority - a.priority)
        .find((project) => rival.money >= project.money) || null
    );
  }

  // Rakip yatırım temposu: karar sıklığı tesis sayısına bağlıdır. Sabit
  // aralıkta (2–3 günde bir tesis) rakip sanayisi yılda ~100 artıyor, oyuncu
  // ise 3 yılda 15'te kalıyordu. İlk BUILD_FREE tesisten sonra her
  // BUILD_SLOWDOWN tesis karar aralığını bir taban aralık daha uzatır;
  // erken oyun aynı kalır, uzun oyunda büyüme oyuncununkine yaklaşır.
  const BUILD_FREE = 20;
  const BUILD_SLOWDOWN = 10;
  function decisionSlowdown(rival) {
    const n = (key) => Math.max(0, Number(rival?.[key]) || 0);
    const built = n("industry") + n("power") + n("farms") + n("labs");
    return 1 + Math.max(0, built - BUILD_FREE) / BUILD_SLOWDOWN;
  }

  data.rivalAI = {
    chooseProject,
    decisionSlowdown,
    profiles,
    personalities,
    personalityLabels,
    personalityIcons,
    personalityFor,
    applyPersonalityBias,
  };
})(globalThis);
