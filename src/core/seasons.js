"use strict";

// 2. aşama — Mevsimler ve coğrafya.
//
// Takvim: 1 oyun günü = 1 takvim günü. Oyun 1 Ocak'ta başlar; yıl 365
// gün, her mevsim 3 ay (kış
// aralık-şubat, ilkbahar mart-mayıs, yaz haziran-ağustos, sonbahar
// eylül-kasım). Güney yarımküredeki ülkelerde mevsim adları terstir.
//
// Her gün oyuncunun ülkesinde rüzgar ve yağış belirlenir. Olaylar ayına,
// iline (eyaletine) ve havaya bağlıdır: yağışsız günler uzadıkça yangın,
// yağmur ve lodos varken sel ihtimali artar. Aynı tür olay bir süre tekrar
// çıkmaz, aynı il de bir süre tekrar seçilmez; büyüklük ve bedel her
// seferinde değişir.
//
// Veri:
//   Rüzgar adları — Meteoroloji Genel Müdürlüğü (MGM) sözlüğü; samyeli
//     güneyde esen sıcak yerel rüzgar.
//   Türkiye orman yangını — MGM makalesi (OGM 2005–2022): yangınların %41'i
//     ve yanan alanın %81'i temmuz-ağustosta; büyük yangınların %67'si Muğla,
//     Antalya, İzmir, Kahramanmaraş, Adana, Mersin bölge müdürlüklerinde.
//     OGM 2009–2018: en çok yangın Hatay, İzmir, Antalya (bianet).
//   Türkiye sıcak — en yüksek ölçüm 50,5 °C Silopi (Şırnak), 25 Temmuz
//     2025; ardından Kızıltepe, Cizre, Nusaybin (MGM, NTV).
//   Türkiye sel ve çığ — AFAD 2019 doğa kaynaklı olay istatistikleri: sel
//     en çok Samsun, Trabzon, Afyonkarahisar, Zonguldak, Aksaray; çığ
//     Kahramanmaraş, Tunceli, Artvin, Erzurum, Van, Hakkâri.
//   En yüksek sıcaklıklar (sıcak dalgası ölçüsü ve yerleri):
//     ABD 56,7 °C Furnace Creek, Death Valley (Kaliforniya), 1913 — WMO
//     dünya rekoru. Almanya 41,8 °C Möckern-Drewitz (Saksonya-Anhalt),
//     Haziran 2026, DWD onayı (önceki 41,2 °C Kuzey Ren-Vestfalya, 2019).
//     Brezilya 44,8 °C Araçuaí (Minas Gerais), Kasım 2023 — INMET.
//     Hindistan 51 °C Phalodi (Rajasthan), Mayıs 2016 — IMD. Japonya
//     41,8 °C Isesaki (Gunma), 5 Ağustos 2025; ardından Shizuoka, Saitama,
//     Hyogo, Gifu, Tochigi, Kochi — JMA (nippon.com derlemesi).
//   Diğer ülkelerin olay ayları ve bölgeleri bilinen iklim takvimine göre
//     verildi (NOAA: kasırga mevsimi 1 Haziran-30 Kasım, en yoğun ağustos-
//     ekim; hortum en çok mayısta. IMD: güneybatı musonu haziran-eylül,
//     siklonlar mayıs ve ekim-aralıkta. INPE: Amazon yangınları ağustos-
//     eylülde. JMA: tayfun en çok ağustos-eylülde). Bu ay ve bölge
//     ağırlıkları tek bir resmî tablodan alınmadı; kaynak bulunamayan
//     ağırlıklar oyun içi tahmindir.
//   Yağışlı gün oranları oyun için yaklaşık değerlerdir; ülke bazında aylık
//     yağışlı gün tablosu bulunamadı.
//
// Erişim: globalThis.YeniUfuklarData.seasons
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const num = (v, fallback = 0) =>
    Number.isFinite(Number(v)) ? Number(v) : fallback;

  // ------------------------------------------------------------- TAKVİM
  const MONTHS = [
    { tr: "Ocak", en: "January", days: 31 },
    { tr: "Şubat", en: "February", days: 28 },
    { tr: "Mart", en: "March", days: 31 },
    { tr: "Nisan", en: "April", days: 30 },
    { tr: "Mayıs", en: "May", days: 31 },
    { tr: "Haziran", en: "June", days: 30 },
    { tr: "Temmuz", en: "July", days: 31 },
    { tr: "Ağustos", en: "August", days: 31 },
    { tr: "Eylül", en: "September", days: 30 },
    { tr: "Ekim", en: "October", days: 31 },
    { tr: "Kasım", en: "November", days: 30 },
    { tr: "Aralık", en: "December", days: 31 },
  ];
  const YEAR_DAYS = 365;
  // Oyun 1 Ocak'ta başlar (yılın ilk günü).
  const START_DAY_OF_YEAR = 0;

  const SEASONS = [
    { id: "kis", icon: "❄", name: { tr: "Kış", en: "Winter" } },
    { id: "ilkbahar", icon: "✿", name: { tr: "İlkbahar", en: "Spring" } },
    { id: "yaz", icon: "☀", name: { tr: "Yaz", en: "Summer" } },
    { id: "sonbahar", icon: "❦", name: { tr: "Sonbahar", en: "Autumn" } },
  ];

  // Oyun günü (1'den başlar) → takvim tarihi.
  function dateOf(day) {
    const d = Math.max(1, Math.floor(num(day, 1)));
    const total = START_DAY_OF_YEAR + d - 1;
    const year = 1 + Math.floor(total / YEAR_DAYS);
    let doy = total % YEAR_DAYS;
    let month = 0;
    while (doy >= MONTHS[month].days) {
      doy -= MONTHS[month].days;
      month += 1;
    }
    return { year, month: month + 1, dayOfMonth: doy + 1 };
  }

  // Kuzey yarımkürede ay → mevsim sırası (0 kış … 3 sonbahar).
  function seasonIndex(month, hemisphere = "north") {
    const m = clamp(Math.floor(num(month, 1)), 1, 12);
    const north = m === 12 || m <= 2 ? 0 : m <= 5 ? 1 : m <= 8 ? 2 : 3;
    return hemisphere === "south" ? (north + 2) % 4 : north;
  }

  // Ülkenin yarımküresi: oynanabilir ülkeler için sabit, diğerleri için
  // dünya verisindeki enlem.
  const SOUTH_SLUGS = new Set(["brezilya"]);
  function hemisphereOf(countryId) {
    if (!countryId) return "north";
    if (SOUTH_SLUGS.has(countryId)) return "south";
    const iso =
      data.war?.isoFor?.(countryId) ??
      (/^[A-Z]{3}$/.test(countryId) ? countryId : null);
    const c = iso ? data.world?.COUNTRIES?.find?.((x) => x.id === iso) : null;
    const lat = Array.isArray(c?.latlng) ? Number(c.latlng[0]) : 0;
    return lat < 0 ? "south" : "north";
  }

  function langOf() {
    try {
      return data.i18n?.getLang?.() === "en" ? "en" : "tr";
    } catch {
      return "tr";
    }
  }
  const pick = (obj, lang = langOf()) =>
    isRecord(obj) ? (obj[lang] ?? obj.tr ?? "") : String(obj ?? "");

  function calendar(state) {
    const date = dateOf(state?.day);
    const hemisphere = hemisphereOf(state?.countryId);
    const season = SEASONS[seasonIndex(date.month, hemisphere)];
    return { ...date, hemisphere, season };
  }

  function formatDate(state, lang = langOf()) {
    const c = calendar(state);
    const month = MONTHS[c.month - 1];
    return lang === "en"
      ? `${month.en} ${c.dayOfMonth}, year ${c.year}`
      : `${c.dayOfMonth} ${month.tr}, ${c.year}. yıl`;
  }

  function shortDate(state, lang = langOf()) {
    const c = calendar(state);
    const name = pick(MONTHS[c.month - 1], lang);
    return `${c.dayOfMonth} ${name.slice(0, 3)}`;
  }

  // ------------------------------------------------------------ RÜZGAR
  // weights: mevsim sırasına göre ağırlık [kış, ilkbahar, yaz, sonbahar];
  // boost: olay türü → çarpan (rüzgar o gün esiyorsa).
  const TR_WINDS = [
    {
      id: "yildiz",
      dir: { tr: "kuzey", en: "north" },
      name: { tr: "Yıldız", en: "Yıldız" },
      effect: {
        tr: "Soğuk; kışın soğuk hava ve kar getirir.",
        en: "Cold; brings cold air and snow in winter.",
      },
      weights: [3, 2, 1, 2],
      boost: { kar: 1.6, don: 1.8 },
    },
    {
      id: "poyraz",
      dir: { tr: "kuzeydoğu", en: "northeast" },
      name: { tr: "Poyraz", en: "Poyraz" },
      effect: {
        tr: "Kışın kar ve fırtına; yazın kuru ve sert eser, yangını büyütür.",
        en: "Snow and gales in winter; dry and strong in summer, it spreads fires.",
      },
      weights: [4, 3, 5, 3],
      boost: { kar: 1.5, orman: 1.6 },
    },
    {
      id: "gundogusu",
      dir: { tr: "doğu", en: "east" },
      name: { tr: "Gündoğusu", en: "Gündoğusu" },
      effect: {
        tr: "Soğuk ve kuru; yağışı keser.",
        en: "Cold and dry; it stops the rain.",
      },
      weights: [1, 1, 1, 1],
      boost: { orman: 1.2 },
      dry: true,
    },
    {
      id: "kesisleme",
      dir: { tr: "güneydoğu", en: "southeast" },
      name: { tr: "Keşişleme", en: "Keşişleme" },
      effect: {
        tr: "Çok kuru ve sıcak; yangın ve sıcak riskini artırır.",
        en: "Very dry and hot; it raises fire and heat risk.",
      },
      weights: [1, 1, 2, 1],
      boost: { orman: 1.5, sicak: 1.6 },
      dry: true,
    },
    {
      id: "kible",
      dir: { tr: "güney", en: "south" },
      name: { tr: "Kıble", en: "Kıble" },
      effect: { tr: "Sıcak ve nemli.", en: "Warm and humid." },
      weights: [1, 2, 1, 2],
      boost: {},
    },
    {
      id: "lodos",
      dir: { tr: "güneybatı", en: "southwest" },
      name: { tr: "Lodos", en: "Lodos" },
      effect: {
        tr: "Sıcak ve sert; kar erir, sel ve deniz ulaşımında aksama olur.",
        en: "Warm and strong; snow melts, floods and sea transport delays follow.",
      },
      weights: [3, 3, 1, 3],
      boost: { sel: 1.6, firtina: 2.2, cig: 1.6 },
      wet: true,
    },
    {
      id: "gunbatisi",
      dir: { tr: "batı", en: "west" },
      name: { tr: "Günbatısı", en: "Günbatısı" },
      effect: {
        tr: "Sıcak ve nemli; batıda yağış getirir.",
        en: "Warm and humid; brings rain in the west.",
      },
      weights: [2, 2, 1, 2],
      boost: { sel: 1.3 },
      wet: true,
    },
    {
      id: "karayel",
      dir: { tr: "kuzeybatı", en: "northwest" },
      name: { tr: "Karayel", en: "Karayel" },
      effect: {
        tr: "Yağışlı dönemden sonra günlerce esen soğuk rüzgar.",
        en: "A cold wind that blows for days after a rainy spell.",
      },
      weights: [2, 2, 2, 2],
      boost: { kar: 1.2 },
    },
    {
      id: "samyeli",
      dir: { tr: "güney", en: "south" },
      name: { tr: "Samyeli", en: "Samyeli" },
      effect: {
        tr: "Güneyde esen sıcak ve bunaltıcı yerel rüzgar; buharlaşmayı artırır.",
        en: "A hot, stifling local wind in the south; it speeds up evaporation.",
      },
      weights: [0, 0, 1.5, 0],
      boost: { sicak: 2, orman: 1.4 },
      dry: true,
    },
  ];

  // Diğer oynanabilir ülkeler: hâkim yönler ve bilinen yerel rüzgarlar.
  const generic = (id, trDir, enDir, weights, extra = {}) => ({
    id,
    dir: { tr: trDir, en: enDir },
    name: {
      tr: `${trDir.charAt(0).toLocaleUpperCase("tr")}${trDir.slice(1)} rüzgârı`,
      en: `${enDir.charAt(0).toUpperCase()}${enDir.slice(1)} wind`,
    },
    effect: {
      tr: "Mevsimine göre olağan hava.",
      en: "Usual weather for the season.",
    },
    weights,
    boost: {},
    ...extra,
  });

  const WINDS = {
    turkiye: TR_WINDS,
    abd: [
      generic("bati", "batı", "west", [3, 3, 3, 3]),
      generic("kuzey", "kuzey", "north", [3, 1, 0.5, 1.5], {
        effect: {
          tr: "Kanada'dan soğuk hava ve kar getirir.",
          en: "Brings cold air and snow from Canada.",
        },
        boost: { kar: 1.8 },
      }),
      generic("guney", "güney", "south", [1, 2, 3, 2], {
        effect: {
          tr: "Meksika Körfezi'nden sıcak ve nemli hava.",
          en: "Warm, humid air from the Gulf of Mexico.",
        },
        boost: { sicak: 1.4, hortum: 1.6, firtina: 1.3 },
        wet: true,
      }),
      {
        id: "santaAna",
        dir: { tr: "kuzeydoğu", en: "northeast" },
        name: { tr: "Santa Ana", en: "Santa Ana" },
        effect: {
          tr: "Kaliforniya'da sonbaharda esen kuru, sıcak rüzgar; yangını büyütür.",
          en: "A dry, hot autumn wind in California; it spreads fires.",
        },
        weights: [0.5, 0, 0.3, 2],
        boost: { orman: 2 },
        dry: true,
      },
      {
        id: "chinook",
        dir: { tr: "batı", en: "west" },
        name: { tr: "Chinook", en: "Chinook" },
        effect: {
          tr: "Kayalık Dağlar'dan inen ılık rüzgar; karı hızla eritir.",
          en: "A warm wind off the Rockies; it melts snow fast.",
        },
        weights: [1.5, 1, 0, 0.5],
        boost: { cig: 1.6, sel: 1.2 },
      },
    ],
    almanya: [
      generic("bati", "batı", "west", [4, 3, 3, 4], {
        effect: {
          tr: "Atlantik'ten nemli hava; yağış getirir.",
          en: "Moist Atlantic air; brings rain.",
        },
        boost: { sel: 1.3, firtina: 1.5 },
        wet: true,
      }),
      generic("dogu", "doğu", "east", [2, 1, 1, 1], {
        effect: {
          tr: "Kışın kuru ve dondurucu, yazın sıcak ve kuru.",
          en: "Dry and freezing in winter, hot and dry in summer.",
        },
        boost: { kar: 1.3, sicak: 1.4, orman: 1.3 },
        dry: true,
      }),
      generic("kuzey", "kuzey", "north", [2, 2, 1, 2], { boost: { don: 1.5 } }),
      {
        id: "fon",
        dir: { tr: "güney", en: "south" },
        name: { tr: "Föhn", en: "Föhn" },
        effect: {
          tr: "Alpler'den inen ılık ve kuru rüzgar; kar erir, çığ riski artar.",
          en: "A warm, dry wind off the Alps; snow melts and avalanche risk rises.",
        },
        weights: [1.5, 1.5, 0.3, 1],
        boost: { cig: 2 },
        dry: true,
      },
    ],
    brezilya: [
      generic("alizeler", "doğu", "east", [3, 3, 3, 3], {
        name: { tr: "Alize rüzgârları", en: "Trade winds" },
        effect: {
          tr: "Okyanustan nemli hava getirir.",
          en: "Bring moist ocean air.",
        },
        wet: true,
      }),
      generic("kuzey", "kuzey", "north", [1, 2, 2, 2], {
        effect: {
          tr: "Kuru mevsimde sıcak ve kuru; yangını büyütür.",
          en: "Hot and dry in the dry season; it spreads fires.",
        },
        boost: { orman: 1.5, sicak: 1.3 },
        dry: true,
      }),
      {
        id: "minuano",
        dir: { tr: "güneybatı", en: "southwest" },
        name: { tr: "Minuano", en: "Minuano" },
        effect: {
          tr: "Kışın güneyde esen soğuk rüzgar; don ve ürün kaybı getirir.",
          en: "A cold winter wind in the south; it brings frost and crop losses.",
        },
        weights: [2, 0.5, 0, 0.5],
        boost: { don: 2, firtina: 1.3 },
      },
    ],
    hindistan: [
      {
        id: "musonGB",
        dir: { tr: "güneybatı", en: "southwest" },
        name: { tr: "Güneybatı musonu", en: "Southwest monsoon" },
        effect: {
          tr: "Yazın okyanustan yağmur getirir; sel riski artar.",
          en: "Brings ocean rain in summer; flood risk rises.",
        },
        weights: [0, 0.3, 4, 1],
        boost: { sel: 1.8 },
        wet: true,
      },
      {
        id: "musonKD",
        dir: { tr: "kuzeydoğu", en: "northeast" },
        name: { tr: "Kuzeydoğu musonu", en: "Northeast monsoon" },
        effect: {
          tr: "Kışın kuru; güneydoğu kıyısında yağış ve siklon getirir.",
          en: "Dry in winter; brings rain and cyclones to the southeast coast.",
        },
        weights: [3, 1, 0, 2],
        boost: { firtina: 1.4 },
      },
      {
        id: "loo",
        dir: { tr: "batı", en: "west" },
        name: { tr: "Loo", en: "Loo" },
        effect: {
          tr: "Kuzey ovalarında esen çok sıcak ve kuru rüzgar; sıcak dalgası getirir.",
          en: "A very hot, dry wind over the northern plains; brings heatwaves.",
        },
        weights: [0, 2, 1.2, 0],
        boost: { sicak: 2, orman: 1.4 },
        dry: true,
      },
    ],
    japonya: [
      {
        id: "kisMusonu",
        dir: { tr: "kuzeybatı", en: "northwest" },
        name: { tr: "Kış musonu", en: "Winter monsoon" },
        effect: {
          tr: "Sibirya'dan soğuk hava; Japon Denizi kıyısına yoğun kar yağdırır.",
          en: "Cold Siberian air; heavy snow on the Sea of Japan coast.",
        },
        weights: [4, 1, 0, 1],
        boost: { kar: 1.8, cig: 1.3 },
      },
      generic("guney", "güney", "south", [1, 2, 3, 2], {
        effect: {
          tr: "Pasifik'ten sıcak ve nemli hava.",
          en: "Warm, humid Pacific air.",
        },
        boost: { sicak: 1.4, sel: 1.3, firtina: 1.4 },
        wet: true,
      }),
      {
        id: "yamase",
        dir: { tr: "kuzeydoğu", en: "northeast" },
        name: { tr: "Yamase", en: "Yamase" },
        effect: {
          tr: "Yaz başında Tohoku'da esen serin ve nemli rüzgar; ürünü vurur.",
          en: "A cool, damp early-summer wind in Tohoku; it hurts crops.",
        },
        weights: [0, 0.5, 1, 0],
        boost: { don: 1.6 },
      },
      generic("bati", "batı", "west", [2, 2, 1, 2]),
    ],
  };

  // ------------------------------------------------------------ YAĞIŞ
  // Ay ay yağışlı gün oranı (yaklaşık, oyun için).
  const RAIN = {
    turkiye: [
      0.4, 0.37, 0.35, 0.33, 0.3, 0.18, 0.07, 0.06, 0.12, 0.25, 0.3, 0.4,
    ],
    abd: [0.3, 0.3, 0.32, 0.32, 0.33, 0.3, 0.28, 0.27, 0.24, 0.24, 0.27, 0.3],
    almanya: [
      0.55, 0.5, 0.5, 0.45, 0.48, 0.47, 0.47, 0.45, 0.42, 0.45, 0.52, 0.57,
    ],
    brezilya: [
      0.55, 0.52, 0.5, 0.38, 0.28, 0.18, 0.12, 0.12, 0.2, 0.32, 0.42, 0.52,
    ],
    hindistan: [
      0.05, 0.06, 0.07, 0.08, 0.12, 0.4, 0.65, 0.62, 0.45, 0.15, 0.08, 0.05,
    ],
    japonya: [
      0.3, 0.33, 0.4, 0.4, 0.42, 0.5, 0.45, 0.35, 0.45, 0.35, 0.32, 0.28,
    ],
  };

  // ------------------------------------------------------------ OLAYLAR
  // Tür kataloğu. cost/stability/food/deaths: şiddet 1-2-3 için.
  // measure: haberde yazacak ölçü (hektar, derece, kapanan yol, kayıp %).
  const TYPES = {
    orman: {
      icon: "🔥",
      title: { tr: "Orman yangını", en: "Forest fire" },
      cooldown: 5,
      chance: 0.09,
      cost: [25, 70, 180],
      stability: [0, -1, -3],
      food: [0, 0, -5],
      deaths: [
        [0, 0],
        [0, 2],
        [1, 8],
      ],
      measure: [
        [50, 400],
        [400, 3000],
        [3000, 20000],
      ],
      unit: { tr: "hektar yandı", en: "hectares burned" },
      dryBoost: true,
    },
    sicak: {
      icon: "🌡",
      title: { tr: "Sıcak hava dalgası", en: "Heatwave" },
      cooldown: 8,
      chance: 0.06,
      cost: [10, 30, 60],
      stability: [0, -1, -3],
      food: [0, -3, -8],
      deaths: [
        [0, 5],
        [5, 40],
        [40, 200],
      ],
      unit: { tr: "°C ölçüldü", en: "°C recorded" },
      dryBoost: true,
    },
    kuraklik: {
      icon: "🏜",
      title: { tr: "Kuraklık", en: "Drought" },
      cooldown: 40,
      chance: 0.05,
      cost: [40, 90, 160],
      stability: [0, -1, -3],
      food: [-20, -45, -80],
      deaths: [
        [0, 0],
        [0, 0],
        [0, 0],
      ],
      measure: [
        [10, 25],
        [25, 45],
        [45, 70],
      ],
      unit: { tr: "% hasat kaybı", en: "% harvest loss" },
      minDryDays: 14,
    },
    kar: {
      icon: "🌨",
      title: { tr: "Yoğun kar", en: "Heavy snow" },
      cooldown: 6,
      chance: 0.1,
      cost: [8, 20, 45],
      stability: [0, 0, -1],
      food: [0, 0, -3],
      deaths: [
        [0, 0],
        [0, 1],
        [0, 4],
      ],
      measure: [
        [20, 150],
        [150, 800],
        [800, 2500],
      ],
      unit: { tr: "köy yolu kapandı", en: "village roads closed" },
      needsRain: true,
    },
    cig: {
      icon: "🏔",
      title: { tr: "Çığ", en: "Avalanche" },
      cooldown: 12,
      chance: 0.035,
      cost: [15, 40, 90],
      stability: [0, -1, -3],
      food: [0, 0, 0],
      deaths: [
        [0, 1],
        [1, 5],
        [5, 35],
      ],
      snowBoost: true,
    },
    sel: {
      icon: "🌊",
      title: { tr: "Sel", en: "Flood" },
      cooldown: 7,
      chance: 0.05,
      cost: [30, 80, 200],
      stability: [0, -1, -3],
      food: [0, -5, -15],
      deaths: [
        [0, 2],
        [2, 10],
        [10, 50],
      ],
      measure: [
        [20, 200],
        [200, 1500],
        [1500, 8000],
      ],
      unit: { tr: "ev ve iş yeri su altında", en: "homes and shops flooded" },
      wetBoost: true,
    },
    don: {
      icon: "🥶",
      title: { tr: "Zirai don", en: "Crop frost" },
      cooldown: 20,
      chance: 0.045,
      cost: [10, 25, 50],
      stability: [0, -1, -2],
      food: [-10, -25, -50],
      deaths: [
        [0, 0],
        [0, 0],
        [0, 0],
      ],
      measure: [
        [10, 30],
        [30, 60],
        [60, 95],
      ],
      unit: { tr: "% ürün kaybı", en: "% crop loss" },
    },
    firtina: {
      icon: "🌀",
      title: { tr: "Fırtına", en: "Storm" },
      cooldown: 10,
      chance: 0.035,
      cost: [20, 60, 160],
      stability: [0, -1, -3],
      food: [0, -2, -6],
      deaths: [
        [0, 2],
        [2, 12],
        [12, 80],
      ],
      measure: [
        [60, 90],
        [90, 130],
        [130, 200],
      ],
      unit: { tr: "km/sa rüzgar", en: "km/h winds" },
    },
    hortum: {
      icon: "🌪",
      title: { tr: "Hortum", en: "Tornado" },
      cooldown: 9,
      chance: 0.04,
      cost: [20, 50, 120],
      stability: [0, -1, -3],
      food: [0, 0, 0],
      deaths: [
        [0, 3],
        [3, 20],
        [20, 80],
      ],
      measure: [
        [1, 3],
        [3, 4],
        [4, 5],
      ],
      unit: { tr: "EF ölçeğinde", en: "on the EF scale" },
    },
  };

  // Ülke bazında: hangi türün hangi aylarda (peak: en sık aylar) ve hangi
  // illerde/eyaletlerde (ağırlıklı) çıktığı. label: türün o ülkedeki adı.
  const HAZARDS = {
    turkiye: {
      maxTemp: 50.5,
      orman: {
        months: [5, 6, 7, 8, 9, 10],
        peak: [7, 8],
        places: [
          ["Antalya", 6],
          ["Muğla", 6],
          ["İzmir", 5],
          ["Hatay", 4],
          ["Mersin", 3],
          ["Adana", 3],
          ["Kahramanmaraş", 2],
          ["Çanakkale", 2],
          ["Aydın", 2],
          ["Manisa", 1],
        ],
      },
      sicak: {
        months: [6, 7, 8],
        peak: [7],
        places: [
          ["Şırnak", 5],
          ["Mardin", 4],
          ["Şanlıurfa", 4],
          ["Diyarbakır", 3],
          ["Siirt", 3],
          ["Batman", 3],
          ["Adana", 2],
          ["Antalya", 2],
          ["Hatay", 2],
          ["İzmir", 1],
        ],
      },
      kuraklik: {
        months: [7, 8, 9, 10],
        places: [
          ["Konya", 4],
          ["Şanlıurfa", 3],
          ["Karaman", 2],
          ["Aksaray", 2],
          ["Eskişehir", 2],
          ["Ankara", 2],
          ["Niğde", 1],
        ],
      },
      kar: {
        months: [12, 1, 2, 3],
        peak: [1, 2],
        places: [
          ["Erzurum", 5],
          ["Kars", 4],
          ["Ardahan", 4],
          ["Ağrı", 3],
          ["Van", 3],
          ["Muş", 3],
          ["Bitlis", 3],
          ["Hakkâri", 3],
          ["Bayburt", 2],
          ["Gümüşhane", 2],
          ["Sivas", 2],
          ["Bolu", 1],
          ["Kastamonu", 1],
          ["İstanbul", 1],
        ],
      },
      cig: {
        months: [12, 1, 2, 3, 4],
        peak: [2, 3],
        places: [
          ["Van", 4],
          ["Hakkâri", 4],
          ["Bitlis", 3],
          ["Erzurum", 3],
          ["Kahramanmaraş", 2],
          ["Tunceli", 2],
          ["Artvin", 2],
          ["Rize", 2],
          ["Muş", 2],
          ["Şırnak", 2],
        ],
      },
      sel: {
        months: [5, 6, 9, 10, 11, 12],
        peak: [10, 11],
        places: [
          ["Samsun", 4],
          ["Trabzon", 4],
          ["Rize", 4],
          ["Artvin", 3],
          ["Giresun", 3],
          ["Ordu", 3],
          ["Zonguldak", 3],
          ["Afyonkarahisar", 2],
          ["Kastamonu", 2],
          ["Bartın", 2],
          ["Antalya", 2],
          ["Mersin", 2],
          ["Aksaray", 1],
        ],
      },
      don: {
        months: [3, 4, 5],
        peak: [4],
        places: [
          ["Malatya", 5],
          ["Isparta", 3],
          ["Amasya", 2],
          ["Tokat", 2],
          ["Niğde", 2],
          ["Konya", 2],
          ["Kayseri", 2],
          ["Denizli", 1],
        ],
      },
      firtina: {
        label: { tr: "Lodos fırtınası", en: "Lodos gale" },
        months: [11, 12, 1, 2, 3],
        places: [
          ["İstanbul", 4],
          ["Çanakkale", 3],
          ["Tekirdağ", 3],
          ["Balıkesir", 2],
          ["İzmir", 2],
          ["Kocaeli", 2],
          ["Yalova", 1],
        ],
      },
      // Büyük afetler (disaster.js) için yer listeleri.
      deprem: [
        ["Kahramanmaraş", 3],
        ["Hatay", 3],
        ["Malatya", 2],
        ["İzmir", 2],
        ["Düzce", 2],
        ["Sakarya", 2],
        ["Bingöl", 2],
        ["Elazığ", 2],
        ["Van", 2],
        ["Erzincan", 2],
        ["İstanbul", 3],
      ],
    },
    abd: {
      maxTemp: 56.7,
      orman: {
        months: [6, 7, 8, 9, 10, 11],
        peak: [8, 9],
        places: [
          ["Kaliforniya", 6],
          ["Oregon", 3],
          ["Washington", 2],
          ["Arizona", 2],
          ["Colorado", 2],
          ["Montana", 2],
          ["Idaho", 2],
          ["Alaska", 2],
        ],
      },
      sicak: {
        months: [6, 7, 8, 9],
        peak: [7],
        places: [
          ["Kaliforniya", 5],
          ["Arizona", 5],
          ["Teksas", 4],
          ["Nevada", 3],
          ["Oklahoma", 1],
          ["Louisiana", 1],
        ],
      },
      kuraklik: {
        months: [7, 8, 9, 10],
        places: [
          ["Kaliforniya", 3],
          ["Teksas", 3],
          ["Kansas", 2],
          ["Nebraska", 2],
          ["Oklahoma", 2],
        ],
      },
      kar: {
        label: { tr: "Kar fırtınası", en: "Blizzard" },
        months: [12, 1, 2, 3],
        peak: [1, 2],
        places: [
          ["New York", 4],
          ["Minnesota", 3],
          ["Michigan", 3],
          ["Massachusetts", 2],
          ["Colorado", 2],
          ["Pensilvanya", 2],
          ["Wisconsin", 2],
        ],
      },
      cig: {
        months: [12, 1, 2, 3, 4],
        peak: [2, 3],
        places: [
          ["Colorado", 4],
          ["Utah", 3],
          ["Montana", 2],
          ["Alaska", 2],
          ["Washington", 2],
          ["Wyoming", 2],
        ],
      },
      sel: {
        months: [3, 4, 5, 6, 8, 9, 10],
        peak: [4, 5, 9],
        places: [
          ["Louisiana", 3],
          ["Teksas", 3],
          ["Missouri", 2],
          ["Iowa", 2],
          ["Kentucky", 2],
          ["Kuzey Karolina", 2],
        ],
      },
      don: {
        months: [1, 2, 3, 4],
        places: [
          ["Georgia", 2],
          ["Michigan", 2],
          ["Florida", 2],
          ["Kaliforniya", 1],
        ],
      },
      firtina: {
        label: { tr: "Kasırga", en: "Hurricane" },
        months: [6, 7, 8, 9, 10, 11],
        peak: [8, 9, 10],
        places: [
          ["Florida", 6],
          ["Louisiana", 4],
          ["Teksas", 4],
          ["Kuzey Karolina", 3],
          ["Güney Karolina", 2],
          ["Alabama", 2],
          ["Mississippi", 2],
        ],
      },
      hortum: {
        months: [3, 4, 5, 6],
        peak: [5],
        places: [
          ["Oklahoma", 4],
          ["Kansas", 4],
          ["Teksas", 4],
          ["Alabama", 2],
          ["Mississippi", 2],
          ["Nebraska", 2],
        ],
      },
      deprem: [
        ["Kaliforniya", 6],
        ["Alaska", 4],
        ["Washington", 2],
        ["Nevada", 1],
        ["Utah", 1],
        ["Hawaii", 1],
      ],
      volkan: [
        ["Hawaii", 3],
        ["Alaska", 3],
        ["Washington", 1],
      ],
    },
    almanya: {
      maxTemp: 41.8,
      orman: {
        months: [4, 5, 6, 7, 8, 9],
        peak: [7, 8],
        places: [
          ["Brandenburg", 5],
          ["Saksonya", 2],
          ["Saksonya-Anhalt", 2],
          ["Aşağı Saksonya", 2],
          ["Mecklenburg-Ön Pomeranya", 1],
        ],
      },
      sicak: {
        months: [6, 7, 8],
        peak: [7],
        places: [
          ["Saksonya-Anhalt", 3],
          ["Brandenburg", 3],
          ["Kuzey Ren-Vestfalya", 3],
          ["Baden-Württemberg", 3],
          ["Renanya-Palatina", 2],
          ["Bavyera", 2],
          ["Saksonya", 2],
          ["Berlin", 2],
        ],
      },
      kuraklik: {
        months: [7, 8, 9],
        places: [
          ["Brandenburg", 3],
          ["Saksonya-Anhalt", 3],
          ["Thüringen", 2],
          ["Aşağı Saksonya", 2],
        ],
      },
      kar: {
        months: [12, 1, 2, 3],
        peak: [1, 2],
        places: [
          ["Bavyera", 5],
          ["Baden-Württemberg", 3],
          ["Thüringen", 2],
          ["Saksonya", 2],
          ["Aşağı Saksonya", 1],
        ],
      },
      cig: {
        months: [12, 1, 2, 3, 4],
        peak: [2, 3],
        places: [
          ["Bavyera", 5],
          ["Baden-Württemberg", 1],
        ],
      },
      sel: {
        months: [12, 1, 5, 6, 7, 8],
        peak: [7],
        places: [
          ["Renanya-Palatina", 4],
          ["Kuzey Ren-Vestfalya", 4],
          ["Saksonya", 3],
          ["Bavyera", 3],
          ["Aşağı Saksonya", 2],
        ],
      },
      don: {
        months: [4, 5],
        places: [
          ["Baden-Württemberg", 3],
          ["Renanya-Palatina", 2],
          ["Bavyera", 2],
        ],
      },
      firtina: {
        label: { tr: "Kış fırtınası", en: "Winter storm" },
        months: [10, 11, 12, 1, 2, 3],
        peak: [1, 2],
        places: [
          ["Schleswig-Holstein", 4],
          ["Aşağı Saksonya", 3],
          ["Hamburg", 2],
          ["Kuzey Ren-Vestfalya", 2],
          ["Bremen", 1],
        ],
      },
      deprem: [],
    },
    brezilya: {
      maxTemp: 44.8,
      orman: {
        label: { tr: "Orman yangını (queimada)", en: "Forest fire (queimada)" },
        months: [7, 8, 9, 10],
        peak: [8, 9],
        places: [
          ["Pará", 5],
          ["Mato Grosso", 5],
          ["Amazonas", 4],
          ["Rondônia", 3],
          ["Tocantins", 2],
          ["Maranhão", 2],
          ["Acre", 2],
        ],
      },
      sicak: {
        months: [12, 1, 2, 3, 9, 10, 11],
        peak: [11],
        places: [
          ["Minas Gerais", 4],
          ["São Paulo", 3],
          ["Rio de Janeiro", 3],
          ["Mato Grosso do Sul", 2],
          ["Piauí", 2],
          ["Goiás", 2],
        ],
      },
      kuraklik: {
        months: [8, 9, 10, 11],
        places: [
          ["Ceará", 3],
          ["Pernambuco", 3],
          ["Bahia", 3],
          ["Paraíba", 2],
          ["Piauí", 2],
          ["Amazonas", 2],
        ],
      },
      kar: {
        months: [6, 7, 8],
        places: [
          ["Santa Catarina", 2],
          ["Rio Grande do Sul", 1],
        ],
      },
      sel: {
        months: [12, 1, 2, 3, 4, 5],
        peak: [1, 2],
        places: [
          ["Rio de Janeiro", 3],
          ["São Paulo", 3],
          ["Minas Gerais", 3],
          ["Rio Grande do Sul", 3],
          ["Bahia", 2],
          ["Pernambuco", 2],
        ],
      },
      don: {
        label: { tr: "Don (geada)", en: "Frost (geada)" },
        months: [6, 7, 8],
        peak: [7],
        places: [
          ["Minas Gerais", 4],
          ["Paraná", 4],
          ["São Paulo", 3],
          ["Santa Catarina", 2],
          ["Rio Grande do Sul", 2],
        ],
      },
      firtina: {
        label: { tr: "Ekstratropikal siklon", en: "Extratropical cyclone" },
        months: [6, 7, 8, 9],
        places: [
          ["Rio Grande do Sul", 4],
          ["Santa Catarina", 3],
          ["Paraná", 2],
        ],
      },
      deprem: [],
    },
    hindistan: {
      maxTemp: 51,
      orman: {
        months: [2, 3, 4, 5, 6],
        peak: [3, 4, 5],
        places: [
          ["Uttarakhand", 4],
          ["Odisha", 4],
          ["Madhya Pradesh", 3],
          ["Maharashtra", 3],
          ["Chhattisgarh", 3],
          ["Andhra Pradesh", 2],
          ["Himachal Pradesh", 2],
          ["Mizoram", 2],
        ],
      },
      sicak: {
        months: [4, 5, 6],
        peak: [5],
        places: [
          ["Rajasthan", 5],
          ["Uttar Pradesh", 4],
          ["Delhi", 3],
          ["Haryana", 3],
          ["Bihar", 2],
          ["Odisha", 2],
          ["Telangana", 2],
          ["Andhra Pradesh", 2],
        ],
      },
      kuraklik: {
        months: [7, 8, 9],
        places: [
          ["Maharashtra", 4],
          ["Karnataka", 3],
          ["Rajasthan", 3],
          ["Telangana", 2],
          ["Gujarat", 2],
        ],
      },
      kar: {
        months: [12, 1, 2],
        places: [
          ["Jammu ve Keşmir", 5],
          ["Ladakh", 3],
          ["Himachal Pradesh", 3],
          ["Uttarakhand", 2],
          ["Sikkim", 1],
        ],
      },
      cig: {
        months: [12, 1, 2, 3],
        peak: [1, 2],
        places: [
          ["Jammu ve Keşmir", 5],
          ["Himachal Pradesh", 3],
          ["Ladakh", 3],
          ["Uttarakhand", 2],
          ["Sikkim", 1],
        ],
      },
      sel: {
        label: { tr: "Muson seli", en: "Monsoon flood" },
        months: [6, 7, 8, 9],
        peak: [7, 8],
        places: [
          ["Assam", 5],
          ["Bihar", 5],
          ["Kerala", 3],
          ["Uttar Pradesh", 3],
          ["Batı Bengal", 3],
          ["Maharashtra", 2],
          ["Gujarat", 2],
          ["Uttarakhand", 2],
          ["Himachal Pradesh", 2],
        ],
      },
      don: {
        label: { tr: "Soğuk dalgası", en: "Cold wave" },
        months: [12, 1],
        places: [
          ["Pencap", 2],
          ["Haryana", 2],
          ["Uttar Pradesh", 2],
        ],
      },
      firtina: {
        label: { tr: "Siklon", en: "Cyclone" },
        months: [5, 6, 10, 11, 12],
        peak: [5, 11],
        places: [
          ["Odisha", 5],
          ["Andhra Pradesh", 4],
          ["Batı Bengal", 3],
          ["Tamil Nadu", 3],
          ["Gujarat", 2],
        ],
      },
      deprem: [
        ["Gujarat", 3],
        ["Assam", 2],
        ["Uttarakhand", 2],
        ["Jammu ve Keşmir", 2],
        ["Bihar", 1],
        ["Sikkim", 1],
      ],
      tsunami: [
        ["Tamil Nadu", 2],
        ["Andaman ve Nikobar", 2],
      ],
    },
    japonya: {
      maxTemp: 41.8,
      orman: {
        months: [2, 3, 4, 5],
        peak: [3, 4],
        places: [
          ["Iwate", 2],
          ["Hokkaido", 2],
          ["Nagano", 1],
          ["Hyogo", 1],
        ],
      },
      sicak: {
        months: [7, 8],
        peak: [8],
        places: [
          ["Gunma", 5],
          ["Saitama", 4],
          ["Shizuoka", 4],
          ["Gifu", 3],
          ["Tochigi", 2],
          ["Hyogo", 2],
          ["Tokyo", 2],
          ["Kochi", 1],
        ],
      },
      kar: {
        months: [12, 1, 2],
        peak: [1, 2],
        places: [
          ["Niigata", 5],
          ["Hokkaido", 5],
          ["Aomori", 4],
          ["Akita", 3],
          ["Yamagata", 3],
          ["Toyama", 2],
          ["Fukui", 2],
        ],
      },
      cig: {
        months: [12, 1, 2, 3],
        peak: [2],
        places: [
          ["Niigata", 3],
          ["Nagano", 3],
          ["Toyama", 2],
          ["Hokkaido", 2],
          ["Yamagata", 2],
        ],
      },
      sel: {
        months: [6, 7, 9],
        peak: [7],
        places: [
          ["Kumamoto", 3],
          ["Fukuoka", 3],
          ["Hiroshima", 3],
          ["Okayama", 2],
          ["Kagoshima", 2],
          ["Shizuoka", 2],
          ["Nagano", 1],
        ],
      },
      don: {
        months: [4, 5],
        places: [
          ["Aomori", 2],
          ["Yamanashi", 2],
          ["Nagano", 2],
        ],
      },
      firtina: {
        label: { tr: "Tayfun", en: "Typhoon" },
        months: [7, 8, 9, 10],
        peak: [8, 9],
        places: [
          ["Okinawa", 5],
          ["Kagoshima", 4],
          ["Miyazaki", 3],
          ["Kochi", 3],
          ["Wakayama", 2],
          ["Chiba", 2],
          ["Shizuoka", 2],
        ],
      },
      deprem: [
        ["Tokyo", 3],
        ["Miyagi", 3],
        ["Ishikawa", 2],
        ["Hyogo", 2],
        ["Kumamoto", 2],
        ["Fukushima", 2],
        ["Hokkaido", 2],
      ],
      volkan: [
        ["Kagoshima", 4],
        ["Nagano", 2],
        ["Hokkaido", 2],
        ["Shizuoka", 1],
      ],
      tsunami: [
        ["Miyagi", 3],
        ["Iwate", 3],
        ["Fukushima", 2],
        ["Shizuoka", 1],
      ],
    },
  };
  const DEFAULT_COUNTRY = "turkiye";

  const hazardsOf = (countryId) =>
    HAZARDS[countryId] ?? HAZARDS[DEFAULT_COUNTRY];
  const windsOf = (countryId) => WINDS[countryId] ?? WINDS[DEFAULT_COUNTRY];
  const rainOf = (countryId) => RAIN[countryId] ?? RAIN[DEFAULT_COUNTRY];

  const GLOBAL_COOLDOWN = 2; // iki mevsim olayı arasında en az gün
  const PLACE_COOLDOWN = 20; // aynı il/eyalet bu kadar gün tekrar seçilmez
  const LOG_LIMIT = 20;

  // ------------------------------------------------------------ DURUM
  function defaults() {
    return {
      wind: null,
      windDays: 0,
      rain: false,
      dryDays: 0,
      wetDays: 0,
      snowDays: 0,
      lastDay: 0,
      lastByType: {},
      lastByPlace: {},
      log: [],
      weatherDay: 0,
    };
  }

  function normalizeState(state) {
    if (!isRecord(state)) return null;
    const s = isRecord(state.seasons) ? state.seasons : {};
    const d = defaults();
    const out = {
      wind: typeof s.wind === "string" ? s.wind : d.wind,
      windDays: clamp(Math.floor(num(s.windDays)), 0, 365),
      rain: s.rain === true,
      dryDays: clamp(Math.floor(num(s.dryDays)), 0, 365),
      wetDays: clamp(Math.floor(num(s.wetDays)), 0, 7),
      snowDays: clamp(Math.floor(num(s.snowDays)), 0, 30),
      lastDay: Math.max(0, Math.floor(num(s.lastDay))),
      lastByType: {},
      lastByPlace: {},
      log: [],
      weatherDay: Math.max(0, Math.floor(num(s.weatherDay))),
    };
    if (isRecord(s.lastByType)) {
      for (const [k, v] of Object.entries(s.lastByType))
        if (TYPES[k] && Number.isFinite(Number(v)))
          out.lastByType[k] = Number(v);
    }
    if (isRecord(s.lastByPlace)) {
      for (const [k, v] of Object.entries(s.lastByPlace).slice(0, 60))
        if (
          typeof k === "string" &&
          k.length <= 40 &&
          Number.isFinite(Number(v))
        )
          out.lastByPlace[k] = Number(v);
    }
    if (Array.isArray(s.log)) {
      for (const e of s.log.slice(0, LOG_LIMIT)) {
        if (!isRecord(e) || !TYPES[e.type]) continue;
        out.log.push({
          day: Math.max(0, Math.floor(num(e.day))),
          type: e.type,
          place: typeof e.place === "string" ? e.place.slice(0, 40) : "",
          severity: clamp(Math.floor(num(e.severity, 1)), 1, 3),
        });
      }
    }
    state.seasons = out;
    return out;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.seasons) || !Array.isArray(state.seasons.log))
      return normalizeState(state);
    return state.seasons;
  }

  // ------------------------------------------------------------ HAVA
  function weightedPick(list, weightOf, rng) {
    let total = 0;
    for (const item of list) total += Math.max(0, weightOf(item));
    if (total <= 0) return null;
    let r = rng() * total;
    for (const item of list) {
      r -= Math.max(0, weightOf(item));
      if (r <= 0) return item;
    }
    return list[list.length - 1];
  }

  function currentWind(state) {
    const s = state?.seasons;
    const list = windsOf(state?.countryId);
    return list.find((w) => w.id === s?.wind) ?? null;
  }

  // Günün rüzgarı ve yağışı. Rüzgar birkaç gün sürer.
  function tickWeather(state, rng = Math.random) {
    const s = ensure(state);
    if (!s) return null;
    if (s.weatherDay === state.day) return s;
    s.weatherDay = state.day;
    const cal = calendar(state);
    const idx = SEASONS.indexOf(cal.season);
    const winds = windsOf(state.countryId);
    const keep = s.wind && winds.some((w) => w.id === s.wind) && rng() < 0.6;
    if (keep && (winds.find((w) => w.id === s.wind)?.weights[idx] ?? 0) > 0) {
      s.windDays += 1;
    } else {
      const w =
        weightedPick(winds, (x) => x.weights[idx] ?? 0, rng) ?? winds[0];
      s.windDays = w.id === s.wind ? s.windDays + 1 : 1;
      s.wind = w.id;
    }
    const wind = currentWind(state);
    let p = rainOf(state.countryId)[cal.month - 1] ?? 0.3;
    if (wind?.wet) p = Math.min(0.95, p * 1.5 + 0.05);
    if (wind?.dry) p *= 0.4;
    s.rain = rng() < p;
    if (s.rain) {
      s.dryDays = 0;
      s.wetDays = Math.min(7, s.wetDays + 1);
    } else {
      s.dryDays = Math.min(365, s.dryDays + 1);
      s.wetDays = Math.max(0, s.wetDays - 1);
    }
    // Kar: kış aylarında yağış kar olarak sayılır.
    const winter = cal.season.id === "kis";
    s.snowDays =
      winter && s.rain
        ? Math.min(30, s.snowDays + 1)
        : Math.max(0, s.snowDays - 1);
    return s;
  }

  // Bir türün bugünkü ihtimali (0 = mevsimi değil).
  function chanceOf(state, typeId) {
    const type = TYPES[typeId];
    const hz = hazardsOf(state?.countryId)[typeId];
    if (!type || !isRecord(hz)) return 0;
    const s = state.seasons ?? defaults();
    const { month } = calendar(state);
    if (!hz.months.includes(month)) return 0;
    let p =
      type.chance *
      (Array.isArray(hz.peak) && hz.peak.includes(month) ? 1.6 : 0.7);
    const wind = currentWind(state);
    p *= num(wind?.boost?.[typeId], 1);
    if (type.dryBoost) {
      p *= 1 + Math.min(1.5, s.dryDays / 15);
      if (s.rain) p *= 0.3;
    }
    if (type.wetBoost) p *= s.rain ? 2.2 : 0.6 + s.wetDays * 0.15;
    if (type.needsRain) p *= s.rain ? 2.5 : 0.15;
    if (type.snowBoost) p *= 1 + s.snowDays * 0.25;
    if (type.minDryDays && s.dryDays < type.minDryDays) return 0;
    return clamp(p, 0, 0.6);
  }

  function riskLevel(p) {
    if (p <= 0) return 0;
    if (p < 0.04) return 1;
    if (p < 0.09) return 2;
    if (p < 0.16) return 3;
    return 4;
  }

  // Ekranda gösterilecek iki risk: bu ay en olası iki tür.
  function risks(state, limit = 2) {
    if (!isRecord(state)) return [];
    ensure(state);
    const list = [];
    for (const typeId of Object.keys(TYPES)) {
      const p = chanceOf(state, typeId);
      if (p > 0) list.push({ type: typeId, chance: p, level: riskLevel(p) });
    }
    list.sort((a, b) => b.chance - a.chance);
    return list.slice(0, limit);
  }

  function labelOf(countryId, typeId, lang = langOf()) {
    const hz = hazardsOf(countryId)[typeId];
    return pick(hz?.label ?? TYPES[typeId]?.title, lang);
  }

  // Ağırlıklı il/eyalet seçimi; yakın zamanda seçilenler atlanır.
  function placeFor(state, countryId, typeId, rng = Math.random) {
    const hz = hazardsOf(countryId)[typeId];
    const places = Array.isArray(hz) ? hz : hz?.places;
    if (!Array.isArray(places) || !places.length) return null;
    const recent = state?.seasons?.lastByPlace ?? {};
    const day = num(state?.day, 1);
    const fresh = places.filter(
      ([name]) => !(day - num(recent[name], -999) < PLACE_COOLDOWN),
    );
    const pool = fresh.length ? fresh : places;
    return weightedPick(pool, (p) => p[1], rng)?.[0] ?? null;
  }

  // 0.25.0 — yer listesi olmayan afet türleri (salgın, göktaşı) için
  // ülkenin bütün tehlike listelerinden bir il/eyalet; önceden bu afetler
  // "Kuzey bölgesi", "Güney bölgesi" diye oyunun bölge adını yazıyordu.
  function anyPlaceFor(state, countryId, rng = Math.random) {
    const all = new Map();
    for (const hz of Object.values(hazardsOf(countryId) ?? {})) {
      const places = Array.isArray(hz) ? hz : hz?.places;
      if (!Array.isArray(places)) continue;
      for (const p of places) {
        if (!Array.isArray(p) || typeof p[0] !== "string") continue;
        all.set(p[0], Math.max(all.get(p[0]) ?? 0, num(p[1], 1)));
      }
    }
    if (!all.size) return null;
    return weightedPick([...all.entries()], (p) => p[1], rng)?.[0] ?? null;
  }

  // Büyük afet (disaster.js) bu ülkede bu ayda olabilir mi?
  const ALWAYS = new Set(["salgin", "asteroit"]);
  const GEO = new Set(["deprem", "volkan", "tsunami"]);
  function allowsDisaster(state, countryId, typeId) {
    if (ALWAYS.has(typeId)) return true;
    const hz = HAZARDS[countryId];
    if (hz) {
      const entry = hz[typeId];
      if (GEO.has(typeId)) return Array.isArray(entry) && entry.length > 0;
      if (!isRecord(entry)) return false;
      const { month } = dateOf(state?.day);
      return entry.months.includes(month);
    }
    // Oynanamayan ülkeler: mevsimine göre kaba kural.
    const season =
      SEASONS[seasonIndex(dateOf(state?.day).month, hemisphereOf(countryId))]
        .id;
    if (typeId === "cig") return season === "kis";
    if (typeId === "orman" || typeId === "kuraklik")
      return season === "yaz" || season === "sonbahar";
    return true;
  }

  const between = ([a, b], rng) => a + (b - a) * rng();

  // ------------------------------------------------------------ GÜNLÜK ADIM
  // Hava belirlenir, sonra en çok bir mevsim olayı çıkar.
  function advance(state, rng = Math.random) {
    if (!isRecord(state) || state.ended) return null;
    const s = tickWeather(state, rng);
    if (!s) return null;
    const day = num(state.day, 1);
    // Açılış: ilk 10 gün mevsim olayı yok, 40. güne kadar yarı sıklıkta
    // (oyun kışın başladığı için yeni oyuncu ilk haftalarda ezilmesin).
    if (day < 10) return null;
    const ramp = day < 40 ? 0.5 : 1;
    if (s.lastDay > 0 && day - s.lastDay < GLOBAL_COOLDOWN) return null;
    const candidates = [];
    for (const typeId of Object.keys(TYPES)) {
      const last = num(s.lastByType[typeId], -999);
      if (day - last < TYPES[typeId].cooldown) continue;
      const p = chanceOf(state, typeId) * ramp;
      if (p > 0) candidates.push({ typeId, p });
    }
    // Her aday için ayrı zar; birden çok tutarsa en olası olan çıkar.
    const hits = candidates.filter((c) => rng() < c.p);
    if (!hits.length) return null;
    // Birden çok tutarsa ihtimale göre ağırlıklı seçilir (hep yangın
    // çıkmasın, kuraklık gibi seyrek olaylar da sırasını bulsun).
    const chosen = weightedPick(hits, (c) => c.p, rng) ?? hits[0];
    return fire(state, chosen.typeId, chosen.p, rng);
  }

  function fire(state, typeId, p, rng = Math.random) {
    const s = ensure(state);
    const type = TYPES[typeId];
    const countryId = state.countryId;
    const rawPlace = placeFor(state, countryId, typeId, rng) ?? "";
    const place = data.i18n?.placeName
      ? data.i18n.placeName(rawPlace, langOf(state))
      : rawPlace;
    // Koşullar ağırsa (uzun kuraklık, sert rüzgar) büyük olay ihtimali artar.
    const harsh = p > type.chance * 2;
    const r = rng();
    const severity = harsh
      ? r < 0.45
        ? 1
        : r < 0.83
          ? 2
          : 3
      : r < 0.62
        ? 1
        : r < 0.92
          ? 2
          : 3;
    const i = severity - 1;
    const jitter = 0.75 + rng() * 0.5;
    const money = Math.round(type.cost[i] * jitter);
    const stability = type.stability[i];
    const food = type.food[i];
    const deaths = Math.round(between(type.deaths[i], rng));
    let measure = null;
    if (typeId === "sicak") {
      const max = num(hazardsOf(countryId).maxTemp, 45);
      measure =
        Math.round((max - (3 - severity) * 2.5 - rng() * 2.5) * 10) / 10;
    } else if (type.measure) {
      measure = Math.round(between(type.measure[i], rng));
    }
    // Uygula.
    state.money = Math.max(0, num(state.money) - money);
    state.stability = clamp(num(state.stability, 50) + stability, 0, 100);
    if (food) state.food = clamp(num(state.food) + food, 0, 999);
    // Kuraklık ve don buğday stoğunu da vurur (1. aşama ürün ticareti).
    if ((typeId === "kuraklik" || typeId === "don") && state.goods?.stock) {
      const loss = [0.1, 0.2, 0.35][i];
      const w = num(state.goods.stock.wheat);
      state.goods.stock.wheat = Math.round(w * (1 - loss) * 100) / 100;
    }
    s.lastDay = state.day;
    s.lastByType[typeId] = state.day;
    if (rawPlace) s.lastByPlace[rawPlace] = state.day;
    // Eski il kayıtlarını temizle.
    for (const [k, v] of Object.entries(s.lastByPlace))
      if (state.day - v > PLACE_COOLDOWN * 2) delete s.lastByPlace[k];
    s.log.unshift({ day: state.day, type: typeId, place, severity });
    s.log = s.log.slice(0, LOG_LIMIT);
    return {
      type: typeId,
      icon: type.icon,
      place,
      severity,
      money,
      stability,
      food,
      deaths,
      measure,
      schoolsClosed: typeId === "kar" && severity >= 2,
      title: describeTitle(countryId, typeId, place),
      detail: describeDetail(countryId, typeId, {
        severity,
        money,
        deaths,
        measure,
        place,
      }),
    };
  }

  function describeTitle(countryId, typeId, place, lang = langOf()) {
    const label = labelOf(countryId, typeId, lang);
    return place ? `${label} · ${place}` : label;
  }

  function formatInt(n, lang) {
    try {
      return Math.round(n).toLocaleString(lang === "en" ? "en-US" : "tr-TR");
    } catch {
      return String(Math.round(n));
    }
  }

  function describeDetail(countryId, typeId, r, lang = langOf()) {
    const type = TYPES[typeId];
    const en = lang === "en";
    const parts = [];
    if (r.measure !== null && r.measure !== undefined) {
      if (typeId === "sicak") {
        parts.push(
          en
            ? `${r.measure} °C recorded`
            : `${String(r.measure).replace(".", ",")} °C ölçüldü`,
        );
      } else if (typeId === "hortum") {
        parts.push(`EF${r.measure}`);
      } else {
        const unit = pick(type.unit, lang);
        // Yüzde birimi: Türkçede "%37 ürün kaybı", İngilizcede "37% crop loss".
        if (unit.startsWith("% "))
          parts.push(
            en
              ? `${formatInt(r.measure, lang)}${unit}`
              : `%${formatInt(r.measure, lang)}${unit.slice(1)}`,
          );
        else parts.push(`${formatInt(r.measure, lang)} ${unit}`);
      }
    }
    if (typeId === "kar" && r.severity >= 2)
      parts.push(en ? "schools closed" : "okullar tatil");
    if (typeId === "firtina" && countryId === "turkiye")
      parts.push(en ? "ferries cancelled" : "vapur seferleri iptal");
    if (r.deaths > 0)
      parts.push(
        en
          ? `${formatInt(r.deaths, lang)} dead`
          : `${formatInt(r.deaths, lang)} can kaybı`,
      );
    const sev = en
      ? ["minor", "serious", "major"]
      : ["küçük", "ciddi", "büyük"];
    parts.push(
      en ? `${sev[r.severity - 1]} event` : `${sev[r.severity - 1]} ölçekte`,
    );
    return parts.join(" · ");
  }

  // Ekran için özet.
  function snapshot(state) {
    if (!isRecord(state)) return null;
    ensure(state);
    const cal = calendar(state);
    const wind = currentWind(state);
    return {
      ...cal,
      date: formatDate(state),
      short: shortDate(state),
      wind,
      rain: state.seasons.rain,
      dryDays: state.seasons.dryDays,
      risks: risks(state),
      log: state.seasons.log.slice(0, 5),
    };
  }

  data.seasons = {
    MONTHS,
    SEASONS,
    TYPES,
    HAZARDS,
    WINDS,
    START_DAY_OF_YEAR,
    PLACE_COOLDOWN,
    dateOf,
    seasonIndex,
    hemisphereOf,
    calendar,
    formatDate,
    shortDate,
    normalizeState,
    ensure,
    tickWeather,
    currentWind,
    chanceOf,
    riskLevel,
    risks,
    labelOf,
    placeFor,
    anyPlaceFor,
    allowsDisaster,
    advance,
    fire,
    snapshot,
    pick,
  };
})(globalThis);
