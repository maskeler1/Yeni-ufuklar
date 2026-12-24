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
  // 0.31.0 — bölgelerin ülkeye göre gerçek adı (bölge haritasında ve
  // kartlarda). Anahtarlar oyunun üç bölgesidir: başkent (yönetim, bilim),
  // kuzey (sanayi, enerji), güney (tarım, liman).
  const P = (tr, en) => ({ tr, en });
  data.regionPlaces = {
    turkiye: {
      capital: P("İç Anadolu (Ankara)", "Central Anatolia (Ankara)"),
      north: P("Marmara ve Karadeniz", "Marmara and Black Sea"),
      south: P("Ege ve Akdeniz", "Aegean and Mediterranean"),
    },
    abd: {
      capital: P("Doğu Kıyısı (Washington)", "East Coast (Washington)"),
      north: P("Ortabatı sanayi kuşağı", "Midwest industrial belt"),
      south: P("Güney ve Teksas", "South and Texas"),
    },
    brezilya: {
      capital: P("Merkez-Batı (Brasília)", "Centre-West (Brasília)"),
      north: P("Güneydoğu (São Paulo)", "Southeast (São Paulo)"),
      south: P("Güney ve kıyı limanları", "South and coastal ports"),
    },
    almanya: {
      capital: P("Berlin-Brandenburg", "Berlin-Brandenburg"),
      north: P("Ruhr ve Ren havzası", "Ruhr and Rhine valley"),
      south: P("Bavyera ve kuzey limanları", "Bavaria and northern ports"),
    },
    hindistan: {
      capital: P("Delhi ve kuzey ovası", "Delhi and the northern plain"),
      north: P("Maharashtra ve Gujarat", "Maharashtra and Gujarat"),
      south: P("Güney kıyıları ve Pencap", "Southern coast and Punjab"),
    },
    japonya: {
      capital: P("Kanto (Tokyo)", "Kanto (Tokyo)"),
      north: P("Kansai ve Chubu", "Kansai and Chubu"),
      south: P("Kyushu ve Hokkaido", "Kyushu and Hokkaido"),
    },
  };
  // 0.28.0 — bölgeler: uzmanlık yatırımı bölgesinde %15 ucuz; üç bölgede
  // de en az 10 yatırım varsa "dengeli kalkınma" geliri %5 artırır.
  // Eskiden bütün yatırımlar seçili bölgeye gidiyor, seçimin farkı yoktu.
  data.regionRules = {
    SPECIALTY_DISCOUNT: 0.85,
    BALANCE_MIN: 10,
    BALANCE_BONUS: 1.05,
    specialtyFactor(state, projectId) {
      const region = regions.find((r) => r.id === state?.selectedRegion);
      const special = region?.specialty?.includes(projectId) ? 0.85 : 1;
      return special * data.regionRules.crowdFactor(state);
    },
    // 0.36.0 — kalabalık bölge: seçili bölgede ülkenin yatırımlarının
    // yarısından fazlası varsa yatırım pahalanır (hepsi oradaysa %60).
    // Türkiye'de 5. yılda İç Anadolu 260 yatırıma, öteki iki bölge 1'e
    // kalıyordu.
    crowdFactor(state) {
      const list = Array.isArray(state?.regions) ? state.regions : [];
      const count = (r) =>
        Object.values(r?.buildings ?? {}).reduce(
          (t, n) => t + (Number(n) || 0),
          0,
        );
      const total = list.reduce((t, r) => t + count(r), 0);
      if (total < 15) return 1;
      const here = list.find((r) => r?.id === state?.selectedRegion);
      const share = here ? count(here) / total : 0;
      return share > 0.5 ? 1 + (share - 0.5) * 1.2 : 1;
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
      // 0.36.0 — dengeli kalkınma kademeli: 10'ar yatırımda %5, 25'er
      // yatırımda %8.
      const least = Math.min(...counts);
      return least >= 25 ? 1.08 : least >= 10 ? 1.05 : 1;
    },
  };
})(globalThis);
