"use strict";

// 3. aşama — Madenler ve sondaj.
//
// Her oynanabilir ülkenin gerçek maden yatakları il ya da eyalet düzeyinde
// haritada görünür. Oyun başında hiçbiri işletmede değildir: yatağı açmak
// için sondaj yapılır. Sondaj para ve zaman ister; pahalı sondajın çıkma
// ihtimali daha yüksektir. İlk denemede de maden çıkabilir, çıkmazsa bir
// sonraki sondajın ihtimali artar (ilk deneme %35, her başarısız denemede
// +%15, en fazla %90), maden bulununca ihtimal başa döner.
//
// Bulunan maden her gün gelir verir (merkez bankası defterinde "Maden"),
// petrol ise ürün stoğuna ham petrol ekler (1. aşama ticareti). Rezerv
// zamanla azalır ve biter. Madende grev, kaza ve yeni damar olayları çıkar.
//
// Rezerv verisi: USGS Mineral Commodity Summaries 2026 ülke rezervleri,
// ülke içindeki yataklara yaklaşık paylarla bölündü. Türkiye: bor 950
// milyon ton, krom cevheri 27 milyon ton, demir cevheri 150 milyon ton.
// ABD: altın 3.000 t, gümüş 23.000 t, bakır 47 milyon t, demir cevheri 3,6
// milyar t, bor 48 milyon t, krom cevheri 8,5 milyon t, lityum 4,4 milyon t.
// Brezilya: altın 2.500 t, demir cevheri 34 milyar t, krom cevheri 3,9
// milyon t, lityum 540 bin t. Hindistan: gümüş 8.000 t, bakır 2,2 milyon t,
// demir cevheri 5,5 milyar t, krom cevheri 79 milyon t. USGS'nin ayrı
// vermediği yataklarda (ör. Türkiye altını, kömür, petrol) rezerv yazılmaz;
// yerler bilinen işletme ve havzalardır.
//
// Erişim: globalThis.YeniUfuklarData.mines
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const num = (v, fallback = 0) =>
    Number.isFinite(Number(v)) ? Number(v) : fallback;
  const r2 = (v) => Math.round(v * 100) / 100;

  // value: işletmedeki madenin günlük net geliri (oyun birimi).
  // price: değeri piyasa fiyatına bağlı madenler (altın, gümüş).
  const MINERALS = {
    altin: {
      icon: "🥇",
      name: { tr: "Altın", en: "Gold" },
      value: 16,
      price: "gold",
    },
    gumus: {
      icon: "🥈",
      name: { tr: "Gümüş", en: "Silver" },
      value: 7,
      price: "silver",
    },
    bakir: { icon: "🟠", name: { tr: "Bakır", en: "Copper" }, value: 11 },
    demir: { icon: "⛓", name: { tr: "Demir", en: "Iron" }, value: 8 },
    bor: { icon: "💎", name: { tr: "Bor", en: "Boron" }, value: 13 },
    krom: { icon: "🔩", name: { tr: "Krom", en: "Chromium" }, value: 7 },
    lityum: { icon: "🔋", name: { tr: "Lityum", en: "Lithium" }, value: 12 },
    komur: {
      icon: "🪨",
      name: { tr: "Kömür", en: "Coal" },
      value: 6,
      accident: 3,
    },
    petrol: {
      icon: "🛢",
      name: { tr: "Petrol", en: "Oil" },
      value: 3,
      crude: 0.4,
    },
    dogalgaz: {
      icon: "🔥",
      name: { tr: "Doğalgaz", en: "Natural gas" },
      value: 9,
    },
  };

  // [id, yer, maden, enlem, boylam, rezerv (ton) ya da null, pay 0-1]
  // pay: yatağın ülke rezervindeki yaklaşık payı (ömrü belirler).
  const SITES = {
    turkiye: [
      [
        "tr-bor-eskisehir",
        "Eskişehir (Kırka)",
        "bor",
        39.29,
        30.53,
        332.5e6,
        0.35,
      ],
      ["tr-bor-kutahya", "Kütahya (Emet)", "bor", 39.34, 29.26, 285e6, 0.3],
      [
        "tr-bor-balikesir",
        "Balıkesir (Bigadiç)",
        "bor",
        39.39,
        28.13,
        237.5e6,
        0.25,
      ],
      ["tr-bor-bursa", "Bursa (Kestelek)", "bor", 39.97, 28.83, 95e6, 0.1],
      ["tr-krom-elazig", "Elazığ (Guleman)", "krom", 38.55, 39.75, 10.8e6, 0.4],
      ["tr-krom-mugla", "Muğla (Fethiye)", "krom", 36.62, 29.12, 8.1e6, 0.3],
      ["tr-krom-adana", "Adana (Kozan)", "krom", 37.45, 35.82, 8.1e6, 0.3],
      ["tr-demir-sivas", "Sivas (Divriği)", "demir", 39.37, 38.11, 75e6, 0.5],
      [
        "tr-demir-malatya",
        "Malatya (Hekimhan)",
        "demir",
        38.82,
        37.93,
        45e6,
        0.3,
      ],
      [
        "tr-demir-kayseri",
        "Kayseri (Yahyalı)",
        "demir",
        38.1,
        35.36,
        30e6,
        0.2,
      ],
      [
        "tr-altin-erzincan",
        "Erzincan (İliç)",
        "altin",
        39.45,
        38.56,
        null,
        0.5,
      ],
      ["tr-altin-usak", "Uşak (Kışladağ)", "altin", 38.48, 29.15, null, 0.5],
      ["tr-altin-izmir", "İzmir (Bergama)", "altin", 39.03, 27.12, null, 0.4],
      [
        "tr-altin-gumushane",
        "Gümüşhane (Mastra)",
        "altin",
        40.46,
        39.48,
        null,
        0.3,
      ],
      [
        "tr-gumus-kutahya",
        "Kütahya (Gümüşköy)",
        "gumus",
        39.43,
        29.66,
        null,
        0.5,
      ],
      ["tr-bakir-artvin", "Artvin (Murgul)", "bakir", 41.27, 41.56, null, 0.4],
      [
        "tr-bakir-kastamonu",
        "Kastamonu (Küre)",
        "bakir",
        41.8,
        33.71,
        null,
        0.3,
      ],
      ["tr-bakir-rize", "Rize (Çayeli)", "bakir", 41.09, 40.73, null, 0.3],
      [
        "tr-lityum-eskisehir",
        "Eskişehir (Kırka)",
        "lityum",
        39.2,
        30.65,
        null,
        0.5,
      ],
      [
        "tr-komur-kmaras",
        "Kahramanmaraş (Afşin-Elbistan)",
        "komur",
        38.24,
        36.91,
        null,
        0.5,
      ],
      ["tr-komur-manisa", "Manisa (Soma)", "komur", 39.19, 27.61, null, 0.4],
      ["tr-komur-zonguldak", "Zonguldak", "komur", 41.45, 31.79, null, 0.4],
      ["tr-petrol-batman", "Batman", "petrol", 37.88, 41.13, null, 0.4],
      ["tr-petrol-sirnak", "Şırnak (Gabar)", "petrol", 37.5, 42.3, null, 0.5],
      ["tr-petrol-adiyaman", "Adıyaman", "petrol", 37.76, 38.28, null, 0.3],
      [
        "tr-gaz-zonguldak",
        "Zonguldak açıkları (Sakarya sahası)",
        "dogalgaz",
        41.9,
        32.0,
        null,
        0.6,
      ],
    ],
    abd: [
      ["us-altin-nevada", "Nevada", "altin", 39.5, -116.9, 2250, 0.75],
      ["us-altin-alaska", "Alaska", "altin", 64.8, -147.7, 450, 0.15],
      ["us-altin-utah", "Utah", "altin", 40.52, -112.15, 300, 0.1],
      [
        "us-gumus-alaska",
        "Alaska (Greens Creek)",
        "gumus",
        58.08,
        -134.63,
        9200,
        0.4,
      ],
      [
        "us-gumus-idaho",
        "Idaho (Silver Valley)",
        "gumus",
        47.5,
        -116.0,
        6900,
        0.3,
      ],
      ["us-gumus-nevada", "Nevada", "gumus", 40.9, -117.7, 6900, 0.3],
      [
        "us-bakir-arizona",
        "Arizona (Morenci)",
        "bakir",
        33.08,
        -109.36,
        30.55e6,
        0.65,
      ],
      ["us-bakir-utah", "Utah (Bingham)", "bakir", 40.52, -112.15, 9.4e6, 0.2],
      [
        "us-bakir-montana",
        "Montana (Butte)",
        "bakir",
        46.0,
        -112.53,
        7.05e6,
        0.15,
      ],
      [
        "us-demir-minnesota",
        "Minnesota (Mesabi)",
        "demir",
        47.5,
        -92.5,
        3.06e9,
        0.85,
      ],
      ["us-demir-michigan", "Michigan", "demir", 46.5, -87.7, 0.54e9, 0.15],
      [
        "us-bor-kaliforniya",
        "Kaliforniya (Boron)",
        "bor",
        35.03,
        -117.65,
        48e6,
        1,
      ],
      [
        "us-krom-montana",
        "Montana (Stillwater)",
        "krom",
        45.4,
        -109.9,
        8.5e6,
        1,
      ],
      [
        "us-lityum-nevada",
        "Nevada (Thacker Pass)",
        "lityum",
        41.71,
        -118.05,
        3.52e6,
        0.8,
      ],
      [
        "us-lityum-karolina",
        "Kuzey Karolina (Kings Mountain)",
        "lityum",
        35.24,
        -81.34,
        0.88e6,
        0.2,
      ],
      [
        "us-komur-wyoming",
        "Wyoming (Powder River)",
        "komur",
        44.0,
        -105.5,
        null,
        0.6,
      ],
      ["us-komur-wvirginia", "Batı Virginia", "komur", 38.6, -80.6, null, 0.4],
      [
        "us-petrol-teksas",
        "Teksas (Permian)",
        "petrol",
        31.8,
        -102.4,
        null,
        0.6,
      ],
      [
        "us-petrol-dakota",
        "Kuzey Dakota (Bakken)",
        "petrol",
        48.0,
        -103.0,
        null,
        0.3,
      ],
      [
        "us-gaz-pensilvanya",
        "Pensilvanya (Marcellus)",
        "dogalgaz",
        41.5,
        -77.0,
        null,
        0.5,
      ],
    ],
    almanya: [
      [
        "de-komur-nrw",
        "Kuzey Ren-Vestfalya (Ren linyiti)",
        "komur",
        50.95,
        6.5,
        null,
        0.5,
      ],
      [
        "de-komur-lausitz",
        "Brandenburg (Lausitz)",
        "komur",
        51.6,
        14.4,
        null,
        0.4,
      ],
      [
        "de-lityum-ren",
        "Baden-Württemberg (Yukarı Ren)",
        "lityum",
        49.0,
        8.4,
        null,
        0.5,
      ],
      [
        "de-lityum-zinnwald",
        "Saksonya (Zinnwald)",
        "lityum",
        50.73,
        13.76,
        null,
        0.4,
      ],
      [
        "de-bakir-spremberg",
        "Brandenburg (Spremberg)",
        "bakir",
        51.57,
        14.37,
        null,
        0.3,
      ],
      [
        "de-gumus-freiberg",
        "Saksonya (Freiberg)",
        "gumus",
        50.92,
        13.34,
        null,
        0.2,
      ],
      [
        "de-gaz-niedersachsen",
        "Aşağı Saksonya",
        "dogalgaz",
        52.9,
        9.3,
        null,
        0.5,
      ],
      [
        "de-petrol-mittelplate",
        "Schleswig-Holstein (Mittelplate)",
        "petrol",
        54.0,
        8.8,
        null,
        0.3,
      ],
    ],
    brezilya: [
      [
        "br-demir-minas",
        "Minas Gerais (Quadrilátero)",
        "demir",
        -20.1,
        -43.9,
        20.4e9,
        0.6,
      ],
      ["br-demir-para", "Pará (Carajás)", "demir", -6.07, -50.18, 13.6e9, 0.4],
      ["br-altin-para", "Pará", "altin", -6.5, -55.5, 1125, 0.45],
      ["br-altin-minas", "Minas Gerais", "altin", -19.9, -43.5, 875, 0.35],
      ["br-altin-mt", "Mato Grosso", "altin", -10.0, -56.0, 500, 0.2],
      [
        "br-krom-bahia",
        "Bahia (Campo Formoso)",
        "krom",
        -10.4,
        -40.0,
        3.9e6,
        1,
      ],
      [
        "br-lityum-minas",
        "Minas Gerais (Jequitinhonha)",
        "lityum",
        -16.8,
        -42.0,
        540000,
        1,
      ],
      ["br-bakir-para", "Pará (Salobo)", "bakir", -5.8, -50.5, null, 0.5],
      [
        "br-petrol-rj",
        "Rio de Janeiro (tuz altı)",
        "petrol",
        -23.0,
        -41.5,
        null,
        0.6,
      ],
      [
        "br-petrol-sp",
        "São Paulo (Santos havzası)",
        "petrol",
        -25.5,
        -45.0,
        null,
        0.4,
      ],
      [
        "br-komur-rs",
        "Rio Grande do Sul (Candiota)",
        "komur",
        -31.55,
        -53.67,
        null,
        0.5,
      ],
    ],
    hindistan: [
      [
        "in-demir-odisha",
        "Odisha (Keonjhar)",
        "demir",
        21.6,
        85.6,
        2.475e9,
        0.45,
      ],
      [
        "in-demir-chhattisgarh",
        "Chhattisgarh (Bailadila)",
        "demir",
        18.7,
        81.2,
        1.1e9,
        0.2,
      ],
      [
        "in-demir-jharkhand",
        "Jharkhand (Noamundi)",
        "demir",
        22.15,
        85.53,
        1.1e9,
        0.2,
      ],
      [
        "in-demir-karnataka",
        "Karnataka (Bellary)",
        "demir",
        15.15,
        76.9,
        0.825e9,
        0.15,
      ],
      ["in-krom-odisha", "Odisha (Sukinda)", "krom", 21.0, 85.8, 79e6, 1],
      [
        "in-gumus-rajasthan",
        "Rajasthan (Zawar)",
        "gumus",
        24.35,
        73.72,
        8000,
        1,
      ],
      [
        "in-bakir-rajasthan",
        "Rajasthan (Khetri)",
        "bakir",
        28.0,
        75.8,
        0.88e6,
        0.4,
      ],
      [
        "in-bakir-mp",
        "Madhya Pradesh (Malanjkhand)",
        "bakir",
        22.02,
        80.7,
        0.77e6,
        0.35,
      ],
      [
        "in-bakir-jharkhand",
        "Jharkhand (Singhbhum)",
        "bakir",
        22.6,
        86.4,
        0.55e6,
        0.25,
      ],
      [
        "in-altin-karnataka",
        "Karnataka (Hutti)",
        "altin",
        16.2,
        76.66,
        null,
        0.5,
      ],
      [
        "in-komur-jharkhand",
        "Jharkhand (Jharia)",
        "komur",
        23.75,
        86.42,
        null,
        0.4,
      ],
      ["in-komur-odisha", "Odisha (Talcher)", "komur", 20.95, 85.23, null, 0.4],
      [
        "in-petrol-rajasthan",
        "Rajasthan (Barmer)",
        "petrol",
        25.75,
        71.4,
        null,
        0.4,
      ],
      [
        "in-petrol-maharashtra",
        "Maharashtra açıkları (Bombay High)",
        "petrol",
        19.4,
        71.3,
        null,
        0.4,
      ],
      [
        "in-gaz-andhra",
        "Andhra Pradesh (Krishna-Godavari)",
        "dogalgaz",
        16.5,
        82.2,
        null,
        0.5,
      ],
      [
        "in-lityum-kesmir",
        "Jammu ve Keşmir (Reasi)",
        "lityum",
        33.08,
        74.83,
        null,
        0.5,
      ],
    ],
    japonya: [
      [
        "jp-altin-kagoshima",
        "Kagoshima (Hishikari)",
        "altin",
        32.0,
        130.66,
        null,
        0.5,
      ],
      [
        "jp-komur-hokkaido",
        "Hokkaido (Kushiro)",
        "komur",
        42.98,
        144.38,
        null,
        0.3,
      ],
      ["jp-petrol-niigata", "Niigata", "petrol", 37.9, 139.0, null, 0.2],
      ["jp-gaz-niigata", "Niigata", "dogalgaz", 37.6, 138.8, null, 0.3],
      ["jp-gaz-chiba", "Chiba", "dogalgaz", 35.4, 140.3, null, 0.3],
    ],
  };
  const DEFAULT_COUNTRY = "turkiye";

  // Sondaj kademeleri: bedel (birim), süre (gün), ihtimale ek.
  const TIERS = [
    {
      id: "kesif",
      name: { tr: "Keşif", en: "Survey" },
      cost: 150,
      days: 6,
      bonus: 0,
    },
    {
      id: "derin",
      name: { tr: "Derin", en: "Deep" },
      cost: 300,
      days: 9,
      bonus: 0.1,
    },
    {
      id: "ileri",
      name: { tr: "İleri teknoloji", en: "Advanced" },
      cost: 600,
      days: 12,
      bonus: 0.2,
    },
  ];
  const BASE_CHANCE = 0.35;
  const STEP = 0.15;
  const STREAK_CAP = 0.9;
  const MAX_CHANCE = 0.95;
  const LOG_LIMIT = 20;

  function sitesOf(countryId) {
    const list = SITES[countryId] ?? SITES[DEFAULT_COUNTRY];
    return list.map(([id, place, mineral, lat, lng, reserve, share]) => ({
      id,
      place,
      mineral,
      lat,
      lng,
      reserve,
      share,
      life: Math.round(180 + 360 * clamp(share, 0, 1)),
    }));
  }

  function siteById(countryId, id) {
    return sitesOf(countryId).find((s) => s.id === id) ?? null;
  }

  // ------------------------------------------------------------ DURUM
  function normalizeState(state) {
    if (!isRecord(state)) return null;
    const m = isRecord(state.mines) ? state.mines : {};
    const known = new Set(sitesOf(state.countryId).map((s) => s.id));
    const out = {
      streak: clamp(Math.floor(num(m.streak)), 0, 20),
      drill: null,
      sites: {},
      log: [],
      found: Math.max(0, Math.floor(num(m.found))),
      drills: Math.max(0, Math.floor(num(m.drills))),
    };
    if (isRecord(m.drill) && known.has(m.drill.siteId)) {
      const tier = TIERS.find((t) => t.id === m.drill.tier);
      if (tier)
        out.drill = {
          siteId: m.drill.siteId,
          tier: tier.id,
          startDay: Math.max(0, Math.floor(num(m.drill.startDay))),
          endDay: Math.max(0, Math.floor(num(m.drill.endDay))),
          // 0.97.0 — Ö47: biten yatakta derin sondaj.
          ...(m.drill.deep === true ? { deep: true } : {}),
        };
    }
    if (isRecord(m.sites)) {
      for (const [id, s] of Object.entries(m.sites)) {
        if (!known.has(id) || !isRecord(s)) continue;
        const status = ["open", "depleted"].includes(s.status)
          ? s.status
          : "unknown";
        out.sites[id] = {
          status,
          attempts: clamp(Math.floor(num(s.attempts)), 0, 99),
          left: Math.max(0, Math.floor(num(s.left))),
          total: Math.max(1, Math.floor(num(s.total, num(s.left, 1)))),
          stopped: Math.max(0, Math.floor(num(s.stopped))),
          openedDay: Math.max(0, Math.floor(num(s.openedDay))),
          // 0.97.0 — Ö47: verim yükseltme ve derin yatak (eski kayıtta
          // yok: false).
          upgraded: s.upgraded === true,
          deep: s.deep === true,
        };
      }
    }
    if (Array.isArray(m.log)) {
      for (const e of m.log.slice(0, LOG_LIMIT)) {
        if (!isRecord(e) || !known.has(e.siteId)) continue;
        out.log.push({
          day: Math.max(0, Math.floor(num(e.day))),
          siteId: e.siteId,
          kind: typeof e.kind === "string" ? e.kind.slice(0, 16) : "",
        });
      }
    }
    // Yapay zekâ ülkeleri: kendi yataklarında sondaj ve üretim.
    out.rivals = {};
    for (const rival of Array.isArray(state.rivals) ? state.rivals : []) {
      const rid = rival?.id;
      if (!SITES[rid] || rid === state.countryId) continue;
      const src = isRecord(m.rivals?.[rid]) ? m.rivals[rid] : {};
      const ids = new Set(sitesOf(rid).map((x) => x.id));
      const r = {
        streak: clamp(Math.floor(num(src.streak)), 0, 20),
        drill: null,
        sites: {},
        found: Math.max(0, Math.floor(num(src.found))),
      };
      if (isRecord(src.drill) && ids.has(src.drill.siteId)) {
        const tier = TIERS.find((t) => t.id === src.drill.tier);
        if (tier)
          r.drill = {
            siteId: src.drill.siteId,
            tier: tier.id,
            endDay: Math.max(0, Math.floor(num(src.drill.endDay))),
          };
      }
      if (isRecord(src.sites)) {
        for (const [id, x] of Object.entries(src.sites)) {
          if (!ids.has(id) || !isRecord(x)) continue;
          r.sites[id] = {
            status: ["open", "depleted"].includes(x.status)
              ? x.status
              : "unknown",
            left: Math.max(0, Math.floor(num(x.left))),
            total: Math.max(1, Math.floor(num(x.total, num(x.left, 1)))),
          };
          const stopped = Math.floor(num(x.stopped));
          if (stopped > 0) r.sites[id].stopped = Math.min(30, stopped);
        }
      }
      out.rivals[rid] = r;
    }
    state.mines = out;
    return out;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.mines) || !isRecord(state.mines.sites))
      return normalizeState(state);
    return state.mines;
  }

  function siteState(state, id) {
    const m = ensure(state);
    if (!m.sites[id])
      m.sites[id] = {
        status: "unknown",
        attempts: 0,
        left: 0,
        total: 1,
        stopped: 0,
        openedDay: 0,
      };
    return m.sites[id];
  }

  // ------------------------------------------------------------ SONDAJ
  // Sıradaki sondajın ihtimali: başarısız her denemede +%15 (en çok %90),
  // pahalı kademe ek puan verir.
  function chance(state, tierId = "kesif") {
    const m = ensure(state);
    const tier = TIERS.find((t) => t.id === tierId) ?? TIERS[0];
    const streakPart = Math.min(STREAK_CAP, BASE_CHANCE + m.streak * STEP);
    return Math.min(MAX_CHANCE, streakPart + tier.bonus);
  }

  function costOf(state, tierId) {
    // Oyun birimi (1 birim = 1.000 $); ekranda ülke parasıyla gösterilir.
    // 0.35.0 — bedel gelirle büyür (3. yılda sondaj bedava sayılıyordu).
    const tier = TIERS.find((t) => t.id === tierId) ?? TIERS[0];
    return data.config?.price ? data.config.price(state, tier.cost) : tier.cost;
  }

  function canDrill(state, siteId, tierId) {
    const m = ensure(state);
    if (!m) return { ok: false, error: "state" };
    if (state.ended) return { ok: false, error: "ended" };
    if (m.drill) return { ok: false, error: "busy" };
    const site = siteById(state.countryId, siteId);
    if (!site) return { ok: false, error: "site" };
    const s = siteState(state, siteId);
    if (s.status !== "unknown") return { ok: false, error: "taken" };
    const tier = TIERS.find((t) => t.id === tierId);
    if (!tier) return { ok: false, error: "tier" };
    const cost = costOf(state, tier.id);
    if (num(state.money) < cost) return { ok: false, error: "money", cost };
    return { ok: true, cost, tier, site };
  }

  function startDrill(state, siteId, tierId) {
    const check = canDrill(state, siteId, tierId);
    if (!check.ok) return check;
    const m = ensure(state);
    state.money = num(state.money) - check.cost;
    data.centralBank?.record?.(state, "sondaj", check.cost);
    m.drill = {
      siteId,
      tier: check.tier.id,
      startDay: num(state.day, 1),
      endDay: num(state.day, 1) + check.tier.days,
    };
    m.drills += 1;
    return {
      ok: true,
      cost: check.cost,
      days: check.tier.days,
      site: check.site,
    };
  }

  function finishDrill(state, rng = Math.random) {
    const m = ensure(state);
    const drill = m.drill;
    if (!drill) return null;
    const site = siteById(state.countryId, drill.siteId);
    // 0.97.0 — Ö47: derin sondaj bilinen yatakta kesin bulur; ömür ilk
    // ömrün %60'ı, verim yükseltmesi yeniden alınabilir.
    if (drill.deep) {
      const s = siteState(state, drill.siteId);
      m.drill = null;
      const life = deepLife(site);
      s.status = "open";
      s.left = life;
      s.total = life;
      s.openedDay = num(state.day, 1);
      s.deep = true;
      s.upgraded = false;
      log(state, drill.siteId, "deep");
      return { kind: "deep", site, life };
    }
    const p = chance(state, drill.tier);
    const success = rng() < p;
    const s = siteState(state, drill.siteId);
    m.drill = null;
    s.attempts += 1;
    if (success) {
      s.status = "open";
      s.left = site.life;
      s.total = site.life;
      s.openedDay = num(state.day, 1);
      m.streak = 0;
      m.found += 1;
    } else {
      m.streak = Math.min(20, m.streak + 1);
    }
    log(state, drill.siteId, success ? "found" : "dry");
    return {
      kind: success ? "found" : "dry",
      site,
      chance: p,
      nextChance: chance(state, "kesif"),
    };
  }

  // ------------------------------------------------------------ Ö47
  // 0.97.0 — verim yükseltme: işletmedeki madene bir kez +%50 üretim;
  // bedel madenin bugünkü günlük gelirinin 50 katı (en az price(100)):
  // geri dönüş ~100 gün, kalan ömür kısaysa kendini ödemez. Derin yatak:
  // Uzay çağından sonra biten yatak bir kez yeniden açılır (12 gün, kesin,
  // ömür %60); bedel ömür boyu getirinin 1/2,5'i (en az price(150)).
  const UPGRADE = {
    bonus: 0.5,
    costDays: 50,
    minCost: 100,
    deepEra: "uzay",
    deepLife: 0.6,
    deepReturn: 2.5,
    deepDays: 12,
    deepMin: 150,
  };

  function deepLife(site) {
    return Math.max(30, Math.round((site?.life ?? 180) * UPGRADE.deepLife));
  }

  function yieldFactor(state, siteId) {
    return state?.mines?.sites?.[siteId]?.upgraded === true
      ? 1 + UPGRADE.bonus
      : 1;
  }

  function priced(state, base) {
    return data.config?.price ? data.config.price(state, base) : base;
  }

  // Yükseltilmemiş madenin bugünkü günlük geliri (bedel bundan).
  function baseDaily(state, site) {
    const scale = num(data.config?.costScale?.(state), 1);
    return rawValue(state, site) * VALUE_SHARE * Math.max(1, scale);
  }

  function upgradeCost(state, site) {
    return Math.max(
      priced(state, UPGRADE.minCost),
      Math.round(baseDaily(state, site) * UPGRADE.costDays),
    );
  }

  function deepCost(state, site) {
    return Math.max(
      priced(state, UPGRADE.deepMin),
      Math.round(
        (baseDaily(state, site) * deepLife(site)) / UPGRADE.deepReturn,
      ),
    );
  }

  function deepOpen(state) {
    return data.config?.eraReached
      ? data.config.eraReached(state?.day, UPGRADE.deepEra)
      : num(state?.day) >= 1096;
  }

  function canUpgrade(state, siteId) {
    const m = ensure(state);
    if (!m) return { ok: false, error: "state" };
    if (state.ended) return { ok: false, error: "ended" };
    const site = siteById(state.countryId, siteId);
    if (!site) return { ok: false, error: "site" };
    const s = m.sites[siteId];
    if (!s || s.status !== "open") return { ok: false, error: "closed" };
    if (s.upgraded) return { ok: false, error: "done" };
    const cost = upgradeCost(state, site);
    if (num(state.money) < cost) return { ok: false, error: "money", cost };
    return { ok: true, cost, site };
  }

  function upgrade(state, siteId) {
    const check = canUpgrade(state, siteId);
    if (!check.ok) return check;
    state.money = num(state.money) - check.cost;
    data.centralBank?.record?.(state, "sondaj", check.cost);
    ensure(state).sites[siteId].upgraded = true;
    log(state, siteId, "upgrade");
    return { ok: true, cost: check.cost, site: check.site };
  }

  function canDeep(state, siteId) {
    const m = ensure(state);
    if (!m) return { ok: false, error: "state" };
    if (state.ended) return { ok: false, error: "ended" };
    if (!deepOpen(state)) return { ok: false, error: "era" };
    if (m.drill) return { ok: false, error: "busy" };
    const site = siteById(state.countryId, siteId);
    if (!site) return { ok: false, error: "site" };
    const s = m.sites[siteId];
    if (!s || s.status !== "depleted") return { ok: false, error: "taken" };
    if (s.deep) return { ok: false, error: "done" };
    const cost = deepCost(state, site);
    if (num(state.money) < cost) return { ok: false, error: "money", cost };
    return { ok: true, cost, site };
  }

  function startDeep(state, siteId) {
    const check = canDeep(state, siteId);
    if (!check.ok) return check;
    const m = ensure(state);
    state.money = num(state.money) - check.cost;
    data.centralBank?.record?.(state, "sondaj", check.cost);
    m.drill = {
      siteId,
      tier: "ileri",
      startDay: num(state.day, 1),
      endDay: num(state.day, 1) + UPGRADE.deepDays,
      deep: true,
    };
    m.drills += 1;
    return {
      ok: true,
      cost: check.cost,
      days: UPGRADE.deepDays,
      site: check.site,
      life: deepLife(check.site),
    };
  }

  function log(state, siteId, kind) {
    const m = ensure(state);
    m.log.unshift({ day: num(state.day, 1), siteId, kind });
    m.log = m.log.slice(0, LOG_LIMIT);
  }

  // ------------------------------------------------------------ ÜRETİM
  function priceFactor(state, mineral) {
    const key = MINERALS[mineral]?.price;
    if (!key) return 1;
    const now = num(data.markets?.price?.(state, key), 0);
    const base = num(data.markets?.ASSETS?.[key]?.base, 0);
    return now > 0 && base > 0 ? clamp(now / base, 0.5, 2) : 1;
  }

  // Ham günlük değer (oyun birimi, fiyat ölçeği yok). Yapay zekâ ülkeleri
  // bunu alır: hazineleri oyuncunun gelir ölçeğinde değil.
  function rawValue(state, site) {
    const mineral = MINERALS[site.mineral];
    if (!mineral) return 0;
    // Büyük yatak daha çok üretir (pay 0,1 → ×0,8, pay 1 → ×1,4).
    const size = 0.75 + clamp(site.share, 0, 1) * 0.65;
    return (
      mineral.value *
      size *
      priceFactor(state, site.mineral) *
      supplyFactor(state, site.mineral)
    );
  }

  // 0.85.0 — madde 78 (V15): oyuncunun maden geliri sondaj bedeli gibi
  // fiyat ölçeğiyle büyür. Eskiden sondaj config.price ile pahalanırken
  // gelir sabit kalıyordu: 30. günden sonra madenler zarar ettiriyordu
  // (180. günde ömür boyu getiri bedelin 0,05 katı). VALUE_SHARE ham değeri
  // kısar: keşif sondajının geri dönüşü her dönemde ~95–135 gün, ömür boyu
  // getiri bedelin ~2,5–4 katı (eskiden 1. günde 5–9 kat, 1. yıldan sonra
  // binde birler).
  const VALUE_SHARE = 0.41;
  // 0.0.0-a26 — Y13: tek bir yatağın ömür boyu getirisi, temel ihtimalle
  // (BASE_CHANCE) keşfin beklenen bedelinin en çok LIFE_RATIO_MAX katı
  // (V15 bandının üstü). Eskiden zengin yataklar (Brezilya lityumu, ABD
  // boru ve altını) 8,7–9,4 katı veriyordu; ekonomistin Brezilya t2 oyununda
  // ortalama ömür oranı 5,55'e çıkıyordu. Verim yükseltmesi ayrıca ödendiği
  // için tavanın üstüne çarpılır.
  const LIFE_RATIO_MAX = 4;
  // 0.97.0 — Ö47: verimi yükseltilmiş madende ×1,5.
  // Tavan yatağın zenginliğine (piyasa fiyatı ve rekabet hariç) uygulanır;
  // fiyat ve rekabet tavanlı yatakta da geliri değiştirir.
  function dailyValue(state, site) {
    const mineral = MINERALS[site?.mineral];
    if (!mineral) return 0;
    const scale = Math.max(1, num(data.config?.costScale?.(state), 1));
    const size = 0.75 + clamp(site.share, 0, 1) * 0.65;
    let rich = mineral.value * size * VALUE_SHARE * scale;
    const life = num(site?.life, 0);
    if (life > 0)
      rich = Math.min(
        rich,
        (LIFE_RATIO_MAX * TIERS[0].cost * scale) / BASE_CHANCE / life,
      );
    return r2(
      rich *
        priceFactor(state, site.mineral) *
        supplyFactor(state, site.mineral) *
        yieldFactor(state, site?.id),
    );
  }

  // Rekabet: dünyada aynı madenden ne kadar çok işletme açıksa her birinin
  // geliri o kadar düşer (bir işletmeden sonraki her biri −%3, en çok −%30).
  function openCount(state, mineral) {
    let n = 0;
    const m = state?.mines;
    if (!m) return 0;
    for (const site of sitesOf(state.countryId))
      if (site.mineral === mineral && m.sites[site.id]?.status === "open")
        n += 1;
    for (const [rid, r] of Object.entries(m.rivals ?? {})) {
      if (!SITES[rid] || !isRecord(r?.sites)) continue;
      for (const site of sitesOf(rid))
        if (site.mineral === mineral && r.sites[site.id]?.status === "open")
          n += 1;
    }
    return n;
  }

  function supplyFactor(state, mineral) {
    const others = Math.max(0, openCount(state, mineral) - 1);
    return clamp(1 - others * 0.03, 0.7, 1);
  }

  // Madende olaylar: grev, kaza, yeni damar. Kömürde kaza daha sık.
  const EVENT_CHANCE = { grev: 0.006, kaza: 0.003, damar: 0.004 };

  function tickDaily(state, rng = Math.random) {
    if (!isRecord(state) || state.ended) return null;
    const m = ensure(state);
    const out = { income: 0, crude: 0, events: [], drill: null, depleted: [] };
    if (m.drill && num(state.day) >= m.drill.endDay)
      out.drill = finishDrill(state, rng);
    for (const site of sitesOf(state.countryId)) {
      const s = m.sites[site.id];
      if (!s || s.status !== "open") continue;
      if (s.stopped > 0) {
        s.stopped -= 1;
        continue;
      }
      const mineral = MINERALS[site.mineral];
      out.income += dailyValue(state, site);
      if (mineral.crude)
        out.crude += mineral.crude * yieldFactor(state, site.id);
      s.left = Math.max(0, s.left - 1);
      if (s.left <= 0) {
        s.status = "depleted";
        log(state, site.id, "depleted");
        out.depleted.push(site);
        continue;
      }
      const roll = rng();
      const kaza = EVENT_CHANCE.kaza * num(mineral.accident, 1);
      if (roll < kaza) {
        const deaths = 1 + Math.floor(rng() * (mineral.accident ? 14 : 5));
        s.stopped = 7;
        state.stability = clamp(num(state.stability, 50) - 2, 0, 100);
        log(state, site.id, "kaza");
        out.events.push({ kind: "kaza", site, deaths, days: 7 });
      } else if (roll < kaza + EVENT_CHANCE.grev) {
        s.stopped = 5;
        state.stability = clamp(num(state.stability, 50) - 1, 0, 100);
        log(state, site.id, "grev");
        out.events.push({ kind: "grev", site, days: 5 });
      } else if (roll < kaza + EVENT_CHANCE.grev + EVENT_CHANCE.damar) {
        const add = Math.round(site.life * 0.25);
        s.left += add;
        s.total += add;
        log(state, site.id, "damar");
        out.events.push({ kind: "damar", site, days: add });
      }
    }
    out.rivals = tickRivals(state, rng);
    out.income = r2(out.income);
    out.crude = r2(out.crude);
    if (out.income > 0) {
      state.money = num(state.money) + out.income;
      data.centralBank?.record?.(state, "maden", out.income);
    }
    if (out.crude > 0 && isRecord(state.goods?.stock)) {
      state.goods.stock.crudeOil = r2(
        num(state.goods.stock.crudeOil) + out.crude,
      );
    }
    return out;
  }

  // ------------------------------------------------------------ RAKİPLER
  // Yapay zekâ ülkeleri de kendi yataklarında sondaj yapar: kişiliğine göre
  // günlük bir ihtimalle, hazinesine göre kademe seçer. Bulduğu maden
  // hazinesine gelir yazar ve dünyadaki arzı artırır (rekabet). Sondaj
  // ihtimali kuralları oyuncununkiyle aynıdır.
  const RIVAL_DRILL_CHANCE = {
    tech: 0.05,
    diplomatic: 0.035,
    aggressive: 0.025,
  };

  function rivalState(state, rid) {
    const m = ensure(state);
    if (!isRecord(m.rivals)) m.rivals = {};
    if (!isRecord(m.rivals[rid]))
      m.rivals[rid] = { streak: 0, drill: null, sites: {}, found: 0 };
    return m.rivals[rid];
  }

  function rivalChance(r, tierId) {
    const tier = TIERS.find((t) => t.id === tierId) ?? TIERS[0];
    return Math.min(
      MAX_CHANCE,
      Math.min(STREAK_CAP, BASE_CHANCE + r.streak * STEP) + tier.bonus,
    );
  }

  function tickRivals(state, rng = Math.random) {
    const events = [];
    const day = num(state.day, 1);
    for (const rival of Array.isArray(state.rivals) ? state.rivals : []) {
      const rid = rival?.id;
      if (!SITES[rid] || rid === state.countryId) continue;
      const r = rivalState(state, rid);
      const sites = sitesOf(rid);
      // Sondaj sonucu
      if (r.drill && day >= r.drill.endDay) {
        const site = sites.find((x) => x.id === r.drill.siteId);
        const p = rivalChance(r, r.drill.tier);
        r.drill = null;
        if (site && rng() < p) {
          r.sites[site.id] = {
            status: "open",
            left: site.life,
            total: site.life,
          };
          r.streak = 0;
          r.found += 1;
          events.push({ kind: "found", rival, site });
        } else {
          r.streak = Math.min(20, r.streak + 1);
        }
      }
      // Yeni sondaj kararı
      if (!r.drill) {
        const want = RIVAL_DRILL_CHANCE[rival.personality] ?? 0.03;
        const free = sites.filter(
          (x) => (r.sites[x.id]?.status ?? "unknown") === "unknown",
        );
        if (free.length && rng() < want) {
          const money = num(rival.money);
          // Hazinenin yarısından fazlasını sondaja ayırmaz.
          const tier = [...TIERS].reverse().find((t) => t.cost * 2 <= money);
          if (tier) {
            let total = 0;
            for (const x of free) total += x.share;
            let roll = rng() * total;
            const site =
              free.find((x) => (roll -= x.share) <= 0) ?? free[free.length - 1];
            rival.money = money - tier.cost;
            r.drill = {
              siteId: site.id,
              tier: tier.id,
              endDay: day + tier.days,
            };
          }
        }
      }
      // Üretim
      for (const site of sites) {
        const x = r.sites[site.id];
        if (!x || x.status !== "open") continue;
        // Oyuncunun sabotajı madeni birkaç gün durdurabilir.
        if (num(x.stopped) > 0) {
          x.stopped = Math.floor(num(x.stopped)) - 1;
          continue;
        }
        rival.money = r2(num(rival.money) + rawValue(state, site));
        x.left = Math.max(0, x.left - 1);
        if (x.left <= 0) x.status = "depleted";
      }
    }
    for (const ev of events) postRivalNews(state, ev);
    return events;
  }

  // Rakibin bulduğu maden "Dünya" haber sekmesine düşer.
  function postRivalNews(state, ev) {
    if (!Array.isArray(state.news)) state.news = [];
    const lang = (() => {
      try {
        return data.i18n?.getLang?.() === "en" ? "en" : "tr";
      } catch {
        return "tr";
      }
    })();
    const mineral = MINERALS[ev.site.mineral];
    const name = mineral.name[lang] ?? mineral.name.tr;
    const text =
      lang === "en"
        ? `${ev.rival.name ?? ev.rival.id} opened a new ${name.toLowerCase()} mine in ${data.i18n?.placeName?.(ev.site.place, "en") ?? ev.site.place}.`
        : `${ev.rival.name ?? ev.rival.id}, ${ev.site.place} bölgesinde yeni bir ${name.toLocaleLowerCase("tr")} madeni açtı.`;
    const day = num(state.day, 1);
    state.news.unshift({
      id: `n-maden-${day}-${ev.site.id}`,
      category: "ekonomi",
      icon: mineral.icon,
      day,
      countryId: ev.rival.id,
      countryName: ev.rival.name ?? ev.rival.id,
      text,
    });
    state.news = state.news.slice(0, 60);
  }

  // ------------------------------------------------------------ GÖRÜNÜM
  function formatTonnes(t, lang = "tr") {
    if (!Number.isFinite(t) || t <= 0) return "—";
    const en = lang === "en";
    const fmt = (v) => {
      const d = v >= 100 ? 0 : 1;
      try {
        return v.toLocaleString(en ? "en-US" : "tr-TR", {
          maximumFractionDigits: d,
        });
      } catch {
        return String(Math.round(v));
      }
    };
    if (t >= 1e9) return `${fmt(t / 1e9)} ${en ? "billion t" : "milyar t"}`;
    if (t >= 1e6) return `${fmt(t / 1e6)} ${en ? "million t" : "milyon t"}`;
    if (t >= 1e4) return `${fmt(t / 1e3)} ${en ? "thousand t" : "bin t"}`;
    return `${fmt(t)} t`;
  }

  // Harita koordinatı (Mercator, data.world.MAP ile aynı).
  function project(lat, lng) {
    const map = data.world?.MAP ?? { width: 1000, height: 520, latMax: 83 };
    const latMax = map.latMax ?? 83;
    const merc = (l) => {
      const x = clamp(l, -latMax, latMax);
      return Math.log(Math.tan(Math.PI / 4 + (x * Math.PI) / 360));
    };
    const top = merc(latMax);
    const bottom = merc(-latMax);
    return {
      x: ((lng + 180) / 360) * map.width,
      y: ((top - merc(lat)) / (top - bottom)) * map.height,
    };
  }

  // Tek SVG yolu: her yatak küçük bir daire (DOM'u şişirmemek için).
  function dotsPath(state, filter) {
    const r = 1.6;
    const parts = [];
    for (const site of sitesOf(state?.countryId)) {
      const s = state?.mines?.sites?.[site.id];
      const status = s?.status ?? "unknown";
      if (!filter(status)) continue;
      const { x, y } = project(site.lat, site.lng);
      parts.push(
        `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`,
      );
    }
    return parts.join("");
  }

  function snapshot(state) {
    if (!isRecord(state)) return null;
    const m = ensure(state);
    const list = sitesOf(state.countryId).map((site) => {
      const s = m.sites[site.id] ?? {
        status: "unknown",
        attempts: 0,
        left: 0,
        stopped: 0,
      };
      return {
        ...site,
        status: s.status,
        attempts: s.attempts,
        leftPct:
          s.status === "open"
            ? Math.round((s.left / Math.max(1, s.total ?? site.life)) * 100)
            : 0,
        stopped: s.stopped,
        // 0.85.0 — madde 91: kalan ömür gün olarak (tablo "Ömür" sütunu).
        daysLeft:
          s.status === "open" ? Math.max(0, Math.floor(num(s.left))) : 0,
        daily: s.status === "open" && !s.stopped ? dailyValue(state, site) : 0,
        drilling: m.drill?.siteId === site.id,
        // 0.97.0 — Ö47: verim yükseltme ve derin yatak.
        upgraded: s.upgraded === true,
        deep: s.deep === true,
        canUpgrade: s.status === "open" && s.upgraded !== true,
        upgradeCost: s.status === "open" ? upgradeCost(state, site) : 0,
        canDeep:
          s.status === "depleted" &&
          s.deep !== true &&
          !m.drill &&
          deepOpen(state),
        deepCost: s.status === "depleted" ? deepCost(state, site) : 0,
        deepLife: deepLife(site),
      };
    });
    return {
      sites: list,
      drill: m.drill,
      streak: m.streak,
      chances: TIERS.map((t) => ({
        ...t,
        chance: chance(state, t.id),
        cost: costOf(state, t.id),
      })),
      found: m.found,
      rivals: (Array.isArray(state.rivals) ? state.rivals : [])
        .filter((x) => SITES[x?.id] && x.id !== state.countryId)
        .map((x) => {
          const r = m.rivals?.[x.id];
          const open = Object.values(r?.sites ?? {}).filter(
            (y) => y.status === "open",
          ).length;
          return {
            id: x.id,
            name: x.name ?? x.id,
            open,
            drilling: Boolean(r?.drill),
          };
        }),
    };
  }

  data.mines = {
    MINERALS,
    SITES,
    TIERS,
    BASE_CHANCE,
    STEP,
    STREAK_CAP,
    sitesOf,
    siteById,
    normalizeState,
    ensure,
    chance,
    costOf,
    canDrill,
    startDrill,
    finishDrill,
    dailyValue,
    rawValue,
    VALUE_SHARE,
    supplyFactor,
    openCount,
    tickDaily,
    tickRivals,
    rivalChance,
    formatTonnes,
    project,
    dotsPath,
    snapshot,
    // 0.97.0 — Ö47
    UPGRADE,
    upgradeCost,
    canUpgrade,
    upgrade,
    deepCost,
    deepLife,
    deepOpen,
    canDeep,
    startDeep,
  };
})(globalThis);
