"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const projects = {
    industry: {
      name: { tr: "Sanayi bölgesi", en: "Industrial zone" },
      symbol: "↗",
      money: 240,
      apply: (state) => {
        state.industry += 1;
      },
    },
    // Savunma sanayii (eski "Enerji santrali"; kimlik kayıt uyumu için
    // "power" kaldı). Askerî gücü artırır; enerji kaynağı oyundan çıktı.
    power: {
      name: { tr: "Savunma sanayii", en: "Defense industry" },
      symbol: "⛨",
      money: 180,
      apply: (state) => {
        state.power += 1;
      },
    },
    farm: {
      name: { tr: "Akıllı tarım", en: "Smart farming" },
      symbol: "✳",
      money: 160,
      apply: (state) => {
        state.farms += 1;
      },
    },
    lab: {
      name: { tr: "Araştırma merkezi", en: "Research center" },
      symbol: "⌬",
      money: 280,
      apply: (state) => {
        state.labs += 1;
      },
    },
    // Madde6 — yeni yatırım türleri
    tech: {
      name: { tr: "Yazılım vadisi", en: "Software valley" },
      symbol: "⌘",
      money: 300,
      apply: (state) => {
        state.tech = (state.tech ?? 0) + 1;
      },
    },
    port: {
      name: { tr: "İhracat limanı", en: "Export port" },
      symbol: "⚓",
      money: 260,
      apply: (state) => {
        state.money = (state.money ?? 0) + 90;
        state.stability = Math.min(100, (state.stability ?? 0) + 4);
      },
    },
    // 0.29.0 — çağ yatırımları (çağa gelince açılır).
    datacenter: {
      name: { tr: "Veri merkezi", en: "Data centre" },
      symbol: "▦",
      money: 360,
      era: "dijital",
      apply: (state) => {
        state.tech = (state.tech ?? 0) + 1;
        state.labs = (state.labs ?? 0) + 1;
      },
    },
    satellite: {
      name: { tr: "Uydu üssü", en: "Satellite base" },
      symbol: "✦",
      money: 420,
      era: "uzay",
      apply: (state) => {
        state.tech = (state.tech ?? 0) + 1;
        state.power = (state.power ?? 0) + 1;
      },
    },
  };
  data.projects = projects;
})(globalThis);
