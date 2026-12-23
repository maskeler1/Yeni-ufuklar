"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const countries = [
    {
      id: "abd",
      name: "Amerika Birleşik Devletleri",
      shortName: "ABD",
      flag: "🇺🇸",
      capital: "Washington, D.C.",
      population: "335 milyon",
      money: 920,
      food: 175,
      science: 22,
      industry: 4,
      power: 3,
      farms: 3,
      labs: 2,
      stability: 78,
      tech: 3,
      x: 27,
      y: 38,
    },
    {
      id: "brezilya",
      name: "Brezilya",
      shortName: "Brezilya",
      flag: "🇧🇷",
      capital: "Brasília",
      population: "216 milyon",
      money: 760,
      food: 220,
      science: 16,
      industry: 3,
      power: 3,
      farms: 5,
      labs: 1,
      stability: 76,
      tech: 2,
      x: 36,
      y: 69,
    },
    {
      id: "almanya",
      name: "Almanya",
      shortName: "Almanya",
      flag: "🇩🇪",
      capital: "Berlin",
      population: "84 milyon",
      money: 850,
      food: 150,
      science: 25,
      industry: 4,
      power: 3,
      farms: 2,
      labs: 3,
      stability: 84,
      tech: 3,
      x: 52,
      y: 34,
    },
    {
      id: "turkiye",
      name: "Türkiye",
      shortName: "Türkiye",
      flag: "🇹🇷",
      capital: "Ankara",
      population: "86 milyon",
      money: 790,
      food: 170,
      science: 18,
      industry: 3,
      power: 3,
      farms: 3,
      labs: 2,
      stability: 80,
      tech: 2,
      x: 57,
      y: 40,
    },
    {
      id: "hindistan",
      name: "Hindistan",
      shortName: "Hindistan",
      flag: "🇮🇳",
      capital: "Yeni Delhi",
      population: "1,43 milyar",
      money: 820,
      food: 195,
      science: 21,
      industry: 3,
      power: 3,
      farms: 4,
      labs: 2,
      stability: 75,
      tech: 2,
      x: 67,
      y: 52,
    },
    {
      id: "japonya",
      name: "Japonya",
      shortName: "Japonya",
      flag: "🇯🇵",
      capital: "Tokyo",
      population: "124 milyon",
      money: 880,
      food: 145,
      science: 26,
      industry: 4,
      power: 2,
      farms: 2,
      labs: 3,
      stability: 86,
      tech: 3,
      x: 78,
      y: 39,
    },
  ];
  // 0.31.0 — tam İngilizce: ülke adı ve nüfus metni dile göre okunur.
  const EN = {
    abd: { name: "United States of America", shortName: "USA" },
    brezilya: { name: "Brazil", shortName: "Brazil" },
    almanya: { name: "Germany", shortName: "Germany" },
    turkiye: { name: "Türkiye", shortName: "Türkiye" },
    hindistan: { name: "India", shortName: "India" },
    japonya: { name: "Japan", shortName: "Japan" },
  };
  const isEn = () => data.i18n?.getLang?.() === "en";
  for (const country of countries) {
    const tr = {
      name: country.name,
      shortName: country.shortName,
      population: country.population,
    };
    const en = {
      ...EN[country.id],
      population: String(tr.population)
        .replace("milyar", "billion")
        .replace("milyon", "million"),
    };
    for (const key of ["name", "shortName", "population"]) {
      Object.defineProperty(country, key, {
        enumerable: true,
        configurable: true,
        get: () => (isEn() ? (en[key] ?? tr[key]) : tr[key]),
      });
    }
  }
  data.countries = countries;
})(globalThis);
