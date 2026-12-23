"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const regions = [
    {
      id: "capital",
      name: "Başkent bölgesi",
      description: "Yönetim ve hizmetler",
      icon: "⌂",
      label: { tr: "Başkent bölgesi", en: "Capital region" },
      about: { tr: "Yönetim ve hizmetler", en: "Government and services" },
      // 0.28.0: bölge uzmanlığı — bu yatırımlar bu bölgede %15 ucuz.
      specialty: ["lab", "tech"],
    },
    {
      id: "north",
      name: "Kuzey bölgesi",
      description: "Sanayi ve lojistik koridoru",
      icon: "↗",
      label: { tr: "Kuzey bölgesi", en: "Northern region" },
      about: {
        tr: "Sanayi ve lojistik koridoru",
        en: "Industry and logistics corridor",
      },
      specialty: ["industry", "power"],
    },
    {
      id: "south",
      name: "Güney bölgesi",
      description: "Tarım ve ticaret merkezi",
      icon: "✳",
      label: { tr: "Güney bölgesi", en: "Southern region" },
      about: { tr: "Tarım ve ticaret merkezi", en: "Farming and trade hub" },
      specialty: ["farm", "port"],
    },
  ];
  data.regions = regions;
  // 0.28.0 — bölgeler: uzmanlık yatırımı bölgesinde %15 ucuz; üç bölgede
  // de en az 10 yatırım varsa "dengeli kalkınma" geliri %5 artırır.
  // Eskiden bütün yatırımlar seçili bölgeye gidiyor, seçimin farkı yoktu.
  data.regionRules = {
    SPECIALTY_DISCOUNT: 0.85,
    BALANCE_MIN: 10,
    BALANCE_BONUS: 1.05,
    specialtyFactor(state, projectId) {
      const region = regions.find((r) => r.id === state?.selectedRegion);
      return region?.specialty?.includes(projectId) ? 0.85 : 1;
    },
    balanceFactor(state) {
      const list = Array.isArray(state?.regions) ? state.regions : [];
      if (list.length < 3) return 1;
      const counts = list.map((r) =>
        Object.values(r?.buildings ?? {}).reduce(
          (t, n) => t + (Number(n) || 0),
          0,
        ),
      );
      return Math.min(...counts) >= 10 ? 1.05 : 1;
    },
  };
})(globalThis);
