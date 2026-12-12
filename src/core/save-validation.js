"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const numeric = (value) => Number.isFinite(value);
  const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const boundedNumber = (value, min = 0, max = 1_000_000_000) =>
    numeric(value) && value >= min && value <= max;
  const shortText = (value, maxLength = 500) =>
    typeof value === "string" && value.length <= maxLength;

  function hasUniqueIds(items, key) {
    if (!items.every(isRecord)) return false;
    const ids = items.map((item) => item[key]);
    return new Set(ids).size === ids.length;
  }

  function validateSave(saved) {
    if (!isRecord(saved) || saved.version !== 1 || !Array.isArray(saved.events) ||
        saved.events.length > 4) return false;
    if (saved.savedAt !== undefined &&
        (!shortText(saved.savedAt, 40) || !Number.isFinite(Date.parse(saved.savedAt)))) return false;

    const state = saved.state;
    if (!isRecord(state)) return false;
    const country = data.countries?.find((entry) => entry.id === state.countryId);
    if (!country || ["name", "shortName", "flag", "capital", "population"].some((key) =>
      state[key] !== undefined && state[key] !== country[key])) return false;
    if (!data.config?.difficultySettings?.[state.difficulty]) return false;

    const numericFields = ["day", "money", "energy", "food", "science", "stability", "industry", "power", "farms", "labs", "tech"];
    if (!numericFields.every((key) => boundedNumber(state[key]))) return false;
    if (!Number.isInteger(state.day) || state.day < 1 || state.day > data.config.DAY_LIMIT ||
        state.stability > 100) return false;

    if (!Array.isArray(state.rivals) || state.rivals.length > data.countries.length - 1 ||
        !Array.isArray(state.diplomacy) || state.diplomacy.length > data.countries.length - 1 ||
        !Array.isArray(state.regions) || !Array.isArray(state.researched) ||
        !isRecord(state.multipliers)) return false;

    const resourceKeys = ["money", "energy", "food", "science"];
    if (!resourceKeys.every((key) => boundedNumber(state.multipliers[key], Number.MIN_VALUE, 1000))) return false;

    const countryIds = new Set(data.countries.map((country) => country.id));
    if (!hasUniqueIds(state.rivals, "id") || state.rivals.some((rival) => !isRecord(rival) ||
        !countryIds.has(rival.id) || rival.id === state.countryId ||
        !shortText(rival.name, 80) || !shortText(rival.flag, 16) ||
        !["money", "energy", "food", "science", "industry", "power", "farms", "labs", "tech", "stability", "score", "growth", "nextDecisionDay"]
          .every((key) => boundedNumber(rival[key])) ||
        rival.stability > 100 || rival.growth > 10 ||
        (rival.personality !== undefined &&
          !(Array.isArray(data.rivalAI?.personalities) && data.rivalAI.personalities.includes(rival.personality))) ||
        !Number.isInteger(rival.nextDecisionDay))) return false;

    if (!hasUniqueIds(state.diplomacy, "countryId") || state.diplomacy.some((relation) => !isRecord(relation) ||
        !countryIds.has(relation.countryId) || relation.countryId === state.countryId ||
        !boundedNumber(relation.relation, 0, 100) ||
        (relation.lastAttackDay !== undefined &&
          (!Number.isInteger(relation.lastAttackDay) || relation.lastAttackDay < 1 ||
            relation.lastAttackDay > data.config.DAY_LIMIT)) ||
        !["trade", "pact", "alliance"].every((key) => typeof relation[key] === "boolean"))) return false;

    const regionIds = new Set(data.regions.map((region) => region.id));
    if (!hasUniqueIds(state.regions, "id") || state.regions.length !== data.regions.length ||
        state.regions.some((region) => !isRecord(region) || !regionIds.has(region.id) ||
        !isRecord(region.buildings) ||
        !["industry", "power", "farm", "lab"].every((key) =>
          Number.isInteger(region.buildings[key]) && boundedNumber(region.buildings[key], 0, 1_000_000)))) return false;
    if (state.selectedRegion !== undefined && !state.regions.some((region) => region.id === state.selectedRegion)) return false;

    const researchIds = new Set(data.researchTopics.map((topic) => topic.id));
    if (new Set(state.researched).size !== state.researched.length ||
        state.researched.some((id) => typeof id !== "string" || !researchIds.has(id))) return false;

    if (saved.events.some((event) => !isRecord(event) ||
        !shortText(event.symbol, 16) || !shortText(event.title, 160) ||
        !shortText(event.detail, 500) || !Number.isInteger(event.day) ||
        event.day < 1 || event.day > state.day)) return false;
    if (saved.speed !== undefined && !["1", "2", "4"].includes(saved.speed)) return false;
    if (state.history !== undefined) {
      const historyKeys = data.history?.HISTORY_RESOURCE_KEYS ??
        ["money", "energy", "food", "science", "stability", "score"];
      const historyLimit = data.history?.HISTORY_LIMIT ?? data.config.DAY_LIMIT;
      if (!Array.isArray(state.history) || state.history.length > historyLimit) return false;
      if (state.history.some((entry) => !isRecord(entry) ||
          !Number.isInteger(entry.day) || entry.day < 1 || entry.day > data.config.DAY_LIMIT ||
          !historyKeys.every((key) => boundedNumber(entry[key], 0, 1_000_000_000)) ||
          entry.stability > 100)) return false;
    }
    if (state.achievements !== undefined) {
      const definitions = Array.isArray(data.achievements) ? data.achievements : [];
      if (!Array.isArray(state.achievements) ||
          state.achievements.length > definitions.length ||
          new Set(state.achievements).size !== state.achievements.length ||
          state.achievements.some((id) => typeof id !== "string" ||
            !definitions.some((achievement) => achievement && achievement.id === id))) return false;
    }
    if (state.paused !== undefined && typeof state.paused !== "boolean") return false;
    if (state.ended !== undefined && typeof state.ended !== "boolean") return false;
    return true;
  }

  data.validateSave = validateSave;
})(globalThis);
