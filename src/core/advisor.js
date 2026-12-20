"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const rules = [
    {
      id: "donem-bitti",
      match: (state) => state.ended === true,
      tip: {
        icon: "🏁",
        title: { tr: "Dönem tamamlandı", en: "Term ended" },
        detail: {
          tr: "Yeni bir stratejiyle tekrar dene; kayıtlarını farklı bir yuvada tutabilirsin.",
          en: "Try a new strategy; you can keep your records in a different slot.",
        },
      },
    },
    {
      id: "kritik-gida",
      match: (state) => Number.isFinite(state.food) && state.food <= 20,
      tip: {
        icon: "✳",
        title: { tr: "Gıda stokları kritik", en: "Critical food stocks" },
        detail: {
          tr: "Akıllı tarım yatırımı gıda üretimini hızla artırır; istikrar düşmeden üretimi toparla.",
          en: "Smart farming quickly raises food output; recover production before stability drops.",
        },
      },
    },
    {
      id: "kritik-enerji",
      match: (state) => Number.isFinite(state.energy) && state.energy <= 15,
      tip: {
        icon: "ϟ",
        title: { tr: "Enerji açığı büyüyor", en: "Energy shortage growing" },
        detail: {
          tr: "Enerji santrali kur; sanayi ve araştırma merkezleri enerjisiz üretim yapamaz.",
          en: "Build a power plant — industry and research centers cannot produce without energy.",
        },
      },
    },
    {
      id: "rookie-1",
      match: (state) => Number.isInteger(state.day) && state.day === 1,
      tip: {
        icon: "🎓",
        title: {
          tr: "İlk gün: yatırımla başla",
          en: "Day one: start investing",
        },
        detail: {
          tr: "Sağdaki Kararlar panelinden sanayi veya tarım yatırımı yap; her yatırım her gün kaynak üretir.",
          en: "Invest in industry or farming from the Decisions panel; every investment produces resources each day.",
        },
      },
    },
    {
      id: "rookie-2",
      match: (state) => Number.isInteger(state.day) && state.day === 2,
      tip: {
        icon: "🔬",
        title: {
          tr: "İkinci gün: bilime yatır",
          en: "Day two: invest in science",
        },
        detail: {
          tr: "Bilim birikince Araştırma ağacından ilk teknolojini aç; çarpanlar kalıcı olarak artar.",
          en: "Once science builds up, unlock your first technology from the Research tree; multipliers increase permanently.",
        },
      },
    },
    {
      id: "rookie-3",
      match: (state) => Number.isInteger(state.day) && state.day === 3,
      tip: {
        icon: "⇄",
        title: {
          tr: "Üçüncü gün: dünyaya açılı",
          en: "Day three: open to the world",
        },
        detail: {
          tr: "Diplomasiden ticaret anlaşması yap, kaynak tarihçesini izle ve hedeflerine odaklan.",
          en: "Sign a trade deal via Diplomacy, watch the resource history, and stay focused on your goals.",
        },
      },
    },
    {
      id: "dusuk-istikrar",
      match: (state) =>
        Number.isFinite(state.stability) && state.stability <= 40,
      tip: {
        icon: "🕊️",
        title: { tr: "İstikrar zayıflıyor", en: "Stability is slipping" },
        detail: {
          tr: "Ekonomi politikasını Sosyal refaha çevir; istikrar toparlanana kadar gelirden feragat et.",
          en: "Switch economic policy to Social welfare; sacrifice income until stability recovers.",
        },
      },
    },
    {
      id: "hazine-zayif",
      match: (state) => Number.isFinite(state.money) && state.money < 100,
      tip: {
        icon: "$",
        title: { tr: "Hazine eriyor", en: "Treasury is draining" },
        detail: {
          tr: "Tasarruf politikasına geç ve büyük yatırımları hazine toparlanana kadar ertele.",
          en: "Switch to a savings policy and postpone big investments until the treasury recovers.",
        },
      },
    },
    {
      id: "teknoloji-esigi",
      match: (state) => Number.isFinite(state.science) && state.science >= 95,
      tip: {
        icon: "⌬",
        title: {
          tr: "Teknolojik atılım kapıda",
          en: "Technological breakthrough ahead",
        },
        detail: {
          tr: "Bilim doluma yaklaştı; yeni bir araştırma merkezi bilim akışını kalıcı hızlandırır.",
          en: "Science is nearly full; a new research center permanently speeds up science flow.",
        },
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
        title: {
          tr: "Boş kapasite: ticaret fırsatı",
          en: "Idle capacity: trade opportunity",
        },
        detail: {
          tr: "15 enerji karşılığı günlük hazine geliri sağlayan ilk ticaret anlaşmasını yap.",
          en: "Make your first trade deal — daily treasury income for 15 energy.",
        },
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
        title: {
          tr: "Araştırma altyapısını büyüt",
          en: "Grow research infrastructure",
        },
        detail: {
          tr: "Laboratuvar sayını artır; teknoloji seviyesi yükseldikçe üretimin kalıcı olarak artar.",
          en: "Increase your lab count; as tech level rises your output grows for good.",
        },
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
        title: {
          tr: "Sanayi yatırımı için hazır",
          en: "Ready for industry investment",
        },
        detail: {
          tr: "Yeterli kaynağın var: sanayi bölgesi günlük gelirini kalıcı biçimde artırır.",
          en: "You have enough resources: an industrial zone permanently raises daily income.",
        },
      },
    },
    {
      id: "rotada",
      match: () => true,
      tip: {
        icon: "✦",
        title: { tr: "Stratejin rotada", en: "Strategy on track" },
        detail: {
          tr: "Kaynakların dengeli. Sıradaki hedef: araştırma ağacını derinleştir ve ittifakları güçlendir.",
          en: "Your resources are balanced. Next goal: deepen the research tree and strengthen alliances.",
        },
      },
    },
  ];

  function getAdvisorTip(state, ctx) {
    if (!state || typeof state !== "object") return null;
    for (const rule of rules) {
      try {
        if (rule.match(state, ctx || {}) === true) {
          const resolve = (value) =>
            value && typeof value === "object" && "tr" in value
              ? data.i18n
                ? data.i18n.pick(value)
                : value.tr
              : value;
          return {
            id: rule.id,
            icon: rule.tip.icon,
            title: resolve(rule.tip.title),
            detail: resolve(rule.tip.detail),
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
