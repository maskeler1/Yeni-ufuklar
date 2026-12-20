"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const projects = {
    industry: {
      name: { tr: "Sanayi bölgesi", en: "Industrial zone" },
      symbol: "↗",
      money: 240,
      energy: 30,
      apply: (state) => {
        state.industry += 1;
      },
    },
    power: {
      name: { tr: "Enerji santrali", en: "Power plant" },
      symbol: "ϟ",
      money: 180,
      energy: 10,
      apply: (state) => {
        state.power += 1;
      },
    },
    farm: {
      name: { tr: "Akıllı tarım", en: "Smart farming" },
      symbol: "✳",
      money: 160,
      energy: 20,
      apply: (state) => {
        state.farms += 1;
      },
    },
    lab: {
      name: { tr: "Araştırma merkezi", en: "Research center" },
      symbol: "⌬",
      money: 280,
      energy: 35,
      apply: (state) => {
        state.labs += 1;
      },
    },
    // Madde6 — yeni yatırım türleri
    tech: {
      name: { tr: "Yazılım vadisi", en: "Software valley" },
      symbol: "⌘",
      money: 300,
      energy: 40,
      apply: (state) => {
        state.tech = (state.tech ?? 0) + 1;
      },
    },
    port: {
      name: { tr: "İhracat limanı", en: "Export port" },
      symbol: "⚓",
      money: 260,
      energy: 25,
      apply: (state) => {
        state.money = (state.money ?? 0) + 90;
        state.stability = Math.min(100, (state.stability ?? 0) + 4);
      },
    },
  };
  data.projects = projects;
})(globalThis);
