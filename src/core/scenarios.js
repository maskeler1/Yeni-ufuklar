"use strict";

// FAZ14 — Başlangıç senaryoları: kurulum menüsünden seçilir, oyun
// başlarken ülkenin başlangıç durumunu değiştirir (krizde ülke /
// zengin-istikrarsız). "Yok" normal başlatır.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const clamp = (value, min, max) =>
    Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

  const SCENARIOS = [
    {
      id: "none",
      apply: () => null,
    },
    {
      id: "kriz",
      apply: (state) => {
        const before = {
          stability: state.stability,
          money: state.money,
          food: state.food,
        };
        state.stability = clamp(state.stability - 25, 0, 100);
        state.money = Math.max(0, state.money - 200);
        state.food = Math.max(0, state.food - 60);
        if (state.factions && typeof state.factions === "object") {
          for (const key of Object.keys(state.factions)) {
            state.factions[key] = clamp(
              (state.factions[key] ?? 50) - 10,
              0,
              100,
            );
          }
        }
        return {
          id: "kriz",
          detail: `İstikrar ${before.stability}→${state.stability}, hazine ${before.money}→${state.money}, gıda ${before.food}→${state.food}; hizipler −10.`,
        };
      },
    },
    {
      id: "zengin",
      apply: (state) => {
        const beforeStability = state.stability;
        state.money += 1000;
        state.stability = clamp(state.stability - 30, 0, 100);
        state.energy = Math.max(0, state.energy - 30);
        return {
          id: "zengin",
          detail: `Hazine +${data.currency?.format(state, 1000) ?? 1000} (${data.currency?.format(state, state.money) ?? state.money}), istikrar ${beforeStability}→${state.stability}, enerji −30.`,
        };
      },
    },
  ];

  function findScenario(id) {
    return SCENARIOS.find((scenario) => scenario.id === id) ?? null;
  }

  function apply(state, id) {
    if (!state || typeof state !== "object") return null;
    const scenario = findScenario(id);
    if (!scenario) return null;
    const outcome = scenario.apply(state);
    if (outcome) state.scenario = outcome.id;
    else state.scenario = "none";
    return outcome;
  }

  data.scenarios = { SCENARIOS, findScenario, apply };
})(globalThis);
