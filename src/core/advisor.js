"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const rules = [
    {
      id: "donem-bitti",
      match: (state) => state.ended === true,
      tip: {
        icon: "🏁",
        title: "Dönem tamamlandı",
        detail:
          "Yeni bir stratejiyle tekrar dene; kayıtlarını farklı bir yuvada tutabilirsin.",
      },
    },
    {
      id: "kritik-gida",
      match: (state) => Number.isFinite(state.food) && state.food <= 20,
      tip: {
        icon: "✳",
        title: "Gıda stokları kritik",
        detail:
          "Akıllı tarım yatırımı gıda üretimini hızla artırır; istikrar düşmeden üretimi toparla.",
      },
    },
    {
      id: "kritik-enerji",
      match: (state) => Number.isFinite(state.energy) && state.energy <= 15,
      tip: {
        icon: "ϟ",
        title: "Enerji açığı büyüyor",
        detail:
          "Enerji santrali kur; sanayi ve araştırma merkezleri enerjisiz üretim yapamaz.",
      },
    },
    {
      id: "rookie-1",
      match: (state) => Number.isInteger(state.day) && state.day === 1,
      tip: {
        icon: "🎓",
        title: "İlk gün: yatırımla başla",
        detail:
          "Sağdaki Kararlar panelinden sanayi veya tarım yatırımı yap; her yatırım her gün kaynak üretir.",
      },
    },
    {
      id: "rookie-2",
      match: (state) => Number.isInteger(state.day) && state.day === 2,
      tip: {
        icon: "🔬",
        title: "İkinci gün: bilime yatır",
        detail:
          "Bilim birikince Araştırma ağacından ilk teknolojini aç; çarpanlar kalıcı olarak artar.",
      },
    },
    {
      id: "rookie-3",
      match: (state) => Number.isInteger(state.day) && state.day === 3,
      tip: {
        icon: "⇄",
        title: "Üçüncü gün: dünyaya açılı",
        detail:
          "Diplomasiden ticaret anlaşması yap, kaynak tariçesini izle ve 60 günlük hedefe odaklan.",
      },
    },
    {
      id: "dusuk-istikrar",
      match: (state) =>
        Number.isFinite(state.stability) && state.stability <= 40,
      tip: {
        icon: "🕊️",
        title: "İstikrar zayıflıyor",
        detail:
          "Ekonomi politikasını Sosyal refaha çevir; istikrar toparlanana kadar gelirden feragat et.",
      },
    },
    {
      id: "hazine-zayif",
      match: (state) => Number.isFinite(state.money) && state.money < 100,
      tip: {
        icon: "¤",
        title: "Hazine eriyor",
        detail:
          "Tasarruf politikasına geç ve büyük yatırımları hazine toparlanana kadar ertele.",
      },
    },
    {
      id: "teknoloji-esigi",
      match: (state) => Number.isFinite(state.science) && state.science >= 95,
      tip: {
        icon: "⌬",
        title: "Teknolojik atılım kapıda",
        detail:
          "Bilim doluma yaklaştı; yeni bir araştırma merkezi bilim akışını kalıcı hızlandırır.",
      },
    },
    {
      id: "ticaret-firsati",
      match: (state) =>
        Number.isFinite(state.energy) &&
        state.energy >= 15 &&
        Array.isArray(state.diplomacy) &&
        !state.diplomacy.some((entry) => entry && entry.trade),
      tip: {
        icon: "⇄",
        title: "Boş kapasite: ticaret fırsatı",
        detail:
          "15 enerji karşılığı günlük hazine geliri sağlayan ilk ticaret anlaşmasını yap.",
      },
    },
    {
      id: "arastirma-merkezi",
      match: (state) =>
        Number.isFinite(state.money) &&
        state.money >= 280 &&
        Number.isFinite(state.energy) &&
        state.energy >= 35 &&
        Number.isFinite(state.labs) &&
        state.labs < 3,
      tip: {
        icon: "🔬",
        title: "Araştırma altyapısını büyüt",
        detail:
          "Laboratuvar sayını artır; teknoloji seviyesi yükseldikçe rakiplerden ayrışırsın.",
      },
    },
    {
      id: "sanayi-yatirimi",
      match: (state) =>
        Number.isFinite(state.money) &&
        state.money >= 240 &&
        Number.isFinite(state.energy) &&
        state.energy >= 30,
      tip: {
        icon: "↗",
        title: "Sanayi yatırımı için hazır",
        detail:
          "Yeterli kaynağın var: sanayi bölgesi günlük gelirini kalıcı biçimde artırır.",
      },
    },
    {
      id: "rotada",
      match: () => true,
      tip: {
        icon: "✦",
        title: "Stratejin rotada",
        detail:
          "Kaynakların dengeli. Sıradaki hedef: araştırma ağacını derinleştir ve ittifakları güçlendir.",
      },
    },
  ];

  function getAdvisorTip(state, ctx) {
    if (!state || typeof state !== "object") return null;
    for (const rule of rules) {
      try {
        if (rule.match(state, ctx || {}) === true) {
          return {
            id: rule.id,
            icon: rule.tip.icon,
            title: rule.tip.title,
            detail: rule.tip.detail,
          };
        }
      } catch (error) {
        continue;
      }
    }
    return null;
  }

  data.advisor = { getAdvisorTip };
})(globalThis);
