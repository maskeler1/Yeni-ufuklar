"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  function evaluateAchievements(state, ctx) {
    if (!state || typeof state !== "object") return [];
    const unlocked = Array.isArray(state.achievements)
      ? state.achievements
      : [];
    const definitions = Array.isArray(data.achievements)
      ? data.achievements
      : [];
    return definitions
      .filter(
        (achievement) => achievement && !unlocked.includes(achievement.id),
      )
      .filter((achievement) => {
        if (typeof achievement.check !== "function") return false;
        try {
          return achievement.check(state, ctx || {}) === true;
        } catch (error) {
          return false;
        }
      })
      .map((achievement) => achievement.id);
  }

  function achievementById(id) {
    const definitions = Array.isArray(data.achievements)
      ? data.achievements
      : [];
    return (
      definitions.find((achievement) => achievement && achievement.id === id) ||
      null
    );
  }

  data.achievementEngine = { evaluateAchievements, achievementById };
})(globalThis);
