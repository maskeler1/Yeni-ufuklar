"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const projects = {
    industry: {
      name: "Sanayi bölgesi",
      symbol: "↗",
      money: 240,
      energy: 30,
      apply: (state) => {
        state.industry += 1;
      },
    },
    power: {
      name: "Enerji santrali",
      symbol: "ϟ",
      money: 180,
      energy: 10,
      apply: (state) => {
        state.power += 1;
      },
    },
    farm: {
      name: "Akıllı tarım",
      symbol: "✳",
      money: 160,
      energy: 20,
      apply: (state) => {
        state.farms += 1;
      },
    },
    lab: {
      name: "Araştırma merkezi",
      symbol: "⌬",
      money: 280,
      energy: 35,
      apply: (state) => {
        state.labs += 1;
      },
    },
  };
  data.projects = projects;
})(globalThis);
