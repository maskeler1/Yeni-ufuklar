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
      id: "yuksek-enflasyon",
      match: (state) => Number(data.centralBank?.printBoost?.(state)) >= 25,
      tip: {
        icon: "₺",
        title: {
          tr: "Basılan para fiyatları yükseltiyor",
          en: "Printed money is driving up prices",
        },
        detail: {
          tr: "Merkez bankası para basmayı bırakırsa enflasyon yavaşça söner; bu sırada vergi gelirinin gerçek değeri erir.",
          en: "If the central bank stops printing, inflation slowly fades; until then tax revenue loses real value.",
        },
      },
    },
    {
      id: "sisen-hazine",
      match: (state) => Number(data.centralBank?.hoardInflation?.(state)) >= 5,
      tip: {
        icon: "₺",
        title: {
          tr: "Hazine fazla şişti",
          en: "The treasury is overflowing",
        },
        detail: {
          tr: "Hazinede ve rezervlerde bir yıllık gelirden fazlası yatıyor ve fiyatları yükseltiyor. Yatırım yap ya da mega proje başlat; rezerve çevirmek bunu değiştirmez.",
          en: "More than a year's income sits idle in the treasury and reserves and pushes prices up. Invest or start a mega project; moving it into reserves does not help.",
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
      // 0.0.0-a13 — madde 85: Uyarılar'la aynı eşik (3 günlük gider).
      match: (state) =>
        Number.isFinite(state.money) &&
        state.money < (data.centralBank?.lowTreasuryLine?.(state, 100) ?? 100),
      tip: {
        icon: "$",
        title: { tr: "Hazine eriyor", en: "Treasury is draining" },
        detail: {
          tr: "Tasarruf politikasına geç ve büyük yatırımları hazine toparlanana kadar ertele.",
          en: "Switch to a savings policy and postpone big investments until the treasury recovers.",
        },
      },
    },
    // 0.26.0 — geç oyun önerileri: eskiden "Teknolojik atılım kapıda" ve
    // "Sanayi yatırımı için hazır" bütün oyun boyunca dönüp duruyordu.
    {
      id: "iliski-gergin",
      match: (state) =>
        Array.isArray(state.diplomacy) &&
        state.diplomacy.some((d) => d && Number(d.relation) < 35),
      tip: {
        icon: "🏛",
        title: {
          tr: "Bir ülkeyle ilişkiler gergin",
          en: "Relations are tense with a country",
        },
        detail: {
          tr: "Diplomasi sekmesinde ilişkisi 35'in altındaki ülkeye büyükelçi ya da normalizasyon gönder; düşmanca ülke sabotaj ve sınır saldırısına başvurabilir.",
          en: "Send an ambassador or normalisation from Diplomacy to the country below 35; a hostile country may sabotage or raid your border.",
        },
      },
    },
    {
      id: "hizip-dusuk",
      match: (state) =>
        state.factions &&
        typeof state.factions === "object" &&
        Object.values(state.factions).some((v) => Number(v) < 35),
      tip: {
        icon: "⚖",
        title: { tr: "Bir hizip huzursuz", en: "A faction is restless" },
        detail: {
          tr: "Devlet sekmesindeki Hizipler kartında en düşük hizbin istediği yatırımı yap; 30'un altında grev başlar.",
          en: "Make the investment the lowest faction wants (Factions card in State); below 30 strikes begin.",
        },
      },
    },
    {
      id: "bakan-bos",
      match: (state) =>
        Number(state.day) > 3 &&
        state.cabinet &&
        typeof state.cabinet.appointed === "object" &&
        Object.values(state.cabinet.appointed).filter(Boolean).length < 12,
      tip: {
        icon: "🏛",
        title: { tr: "Boş bakanlık var", en: "A ministry is empty" },
        detail: {
          tr: "Devlet sekmesindeki Bakanlıklar'dan boş bakanlığa aday ata; afetlerde ve krizlerde müdahale kalitesi bakanlara bağlı.",
          en: "Appoint a candidate to the empty ministry in State; disaster and crisis response depends on ministers.",
        },
      },
    },
    {
      id: "mega-bos",
      match: (state) =>
        Number(state.day) > 60 &&
        state.ambitions &&
        Array.isArray(state.ambitions.megas) &&
        state.ambitions.megas.length === 0 &&
        (globalThis.YeniUfuklarData?.ambitions?.anyMegaLeft?.(state) ??
          (Array.isArray(state.ambitions.megaDone) &&
            state.ambitions.megaDone.length < 9)),
      tip: {
        icon: "🏗",
        title: { tr: "Mega proje yok", en: "No mega project running" },
        detail: {
          tr: "Devlet sekmesindeki Ulusal hedefler kartından bir mega proje başlat; bitince gelir, gıda ya da bilim kalıcı artar.",
          en: "Start a mega project from National goals in State; when finished it raises income, food or science for good.",
        },
      },
    },
    {
      id: "teknoloji-esigi",
      match: (state) =>
        Number.isFinite(state.science) &&
        state.science >= 95 &&
        Number.isFinite(state.labs) &&
        state.labs < 6,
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
        Array.isArray(state.diplomacy) &&
        !state.diplomacy.some((entry) => entry && entry.trade),
      tip: {
        icon: "⇄",
        title: {
          tr: "Boş kapasite: ticaret fırsatı",
          en: "Idle capacity: trade opportunity",
        },
        detail: {
          tr: "Günlük hazine geliri sağlayan ilk ticaret anlaşmasını yap.",
          en: "Make your first trade deal for daily treasury income.",
        },
      },
    },
    {
      id: "arastirma-merkezi",
      match: (state) =>
        Number.isFinite(state.money) &&
        state.money >= 280 &&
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
        state.money >= industryCost(state) &&
        !(Number(state.industry) >= 8),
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

  // 0.0.0-a13 — madde 85: "Sanayi yatırımı için hazır" gerçek yatırım
  // bedeline bakar (eskiden ham 240 birim; geç oyunda bedel bunun yüzlerce
  // katıyken de "hazırsın" diyordu).
  function industryCost(state) {
    const cost = Number(global.projectCost?.(state, "industry"));
    return Number.isFinite(cost) && cost > 0 ? cost : 240;
  }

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
