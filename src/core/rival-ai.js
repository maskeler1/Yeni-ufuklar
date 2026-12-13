"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const profiles = {
    easy: { reserve: 55, foodReserve: 55, decisionInterval: 5 },
    normal: { reserve: 70, foodReserve: 70, decisionInterval: 3 },
    hard: { reserve: 90, foodReserve: 90, decisionInterval: 2 },
  };

  const personalities = ["aggressive", "diplomatic", "tech"];
  const personalityLabels = {
    aggressive: "Saldırgan",
    diplomatic: "Diplomat",
    tech: "Teknoloji odaklı",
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

  function chooseProject(rival, difficulty = "normal") {
    const profile = profiles[difficulty] || profiles.normal;
    const options = [
      {
        id: "power",
        money: 180,
        energy: 10,
        priority:
          rival.energy < profile.reserve
            ? 100 + (profile.reserve - rival.energy) * 0.8
            : rival.power < 2
              ? 32
              : 12,
      },
      {
        id: "farm",
        money: 160,
        energy: 20,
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
        energy: 30,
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
        energy: 35,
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
    return (
      applyPersonalityBias(rival, options)
        .sort((a, b) => b.priority - a.priority)
        .find(
          (project) =>
            rival.money >= project.money && rival.energy >= project.energy,
        ) || null
    );
  }

  data.rivalAI = {
    chooseProject,
    profiles,
    personalities,
    personalityLabels,
    personalityIcons,
    personalityFor,
    applyPersonalityBias,
  };
})(globalThis);
