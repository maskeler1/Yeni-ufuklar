"use strict";

// 1. AŞAMA — ÜRÜN TİCARETİ: buğday, ayçiçek yağı, ham petrol, pirinç.
//
// Her ülke bu ürünleri üretir ve tüketir; üretimin tüketime oranı gerçek
// verilerden alınmıştır (aşağıdaki SELF_SUFFICIENCY). Açığı olan ülke ithal
// eder, fazlası olan satar. Satıcı ülkenin yapay zekâsı ne kadar
// satacağına kendisi karar verir: kendi stoğunu ve ihtiyacını, seninle
// ilişkisini, aranızda savaş olup olmadığını ve kişiliğini tartar.
// Kimse satmazsa dünya piyasasından daha pahalıya alınır.
//
// Oyun ölçeği: miktarlar "parti" (lot) cinsindendir ve tüketim ülkelerin
// beslenme/sanayi yapısını yansıtan küçük oyun sayılarıdır; gerçek ton ve
// varil miktarları oyun hazinesine göre çok büyük olduğu için ölçeklendi.
// Oranlar gerçektir, mutlak miktarlar oyun içidir.
//
// Veri (üretim / tüketim oranı):
//   Buğday ve pirinç — USDA FAS, Grain: World Markets and Trade, Aralık 2026
//     (2026/27). Almanya için AB toplamı kullanıldı. Brezilya buğdayı:
//     Conab Kasım 2026, 2026 hasadı 5,26 milyon ton, tüketim 13,2 milyon
//     ton. Japonya buğdayı: MAFF 2024 mali yılı gıda kendine yeterlik
//     oranı %16 (yerli üretim yaklaşık 1 milyon ton, talep 6,35 milyon ton).
//     Türkiye pirinç: USDA FAS Ankara, Grain and Feed Update TU2026-0019
//     (15 Temmuz 2026), 2026/27 öğütülmüş pirinç 580 / tüketim 790 bin ton.
//   Ham petrol — ABD Enerji Bilgi İdaresi (EIA), üretim Ocak 2026; tüketim
//     2026 (ABD 2023), Wikipedia derlemesi üzerinden.
//   Ayçiçek yağı — USDA FAS, Oilseeds: World Markets and Trade, Kasım 2026
//     (2026/27): Türkiye üretim 1.077 / tüketim 1.415 bin ton; AB 3.846 /
//     5.488 (Almanya için). Hindistan: USDA FAS New Delhi, Oilseeds and
//     Products Update IN2026-0002 (4 Şubat 2026), 2025/26 ayçiçek yağı
//     üretimi 36 / tüketimi 2.226 bin ton (ofis tahmini). ABD: National
//     Sunflower Association, 2025/26 (Ocak 2026): üretim 189 / yurt içi
//     kullanım 315 bin ton. Japonya: MAFF 2024 mali yılı bitkisel ve
//     hayvansal yağlar kendine yeterliği %4 (ayçiçek yağı ayrı verilmiyor;
//     hemen tamamı ithal). Brezilya için güvenilir bir üretim/tüketim
//     kaynağı bulunamadı; oran tahmindir (ülke ağırlıkla soya yağı tüketir).
//
// Erişim: globalThis.YeniUfuklarData.goods
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const GOODS = [
    {
      id: "wheat",
      icon: "🌾",
      name: { tr: "Buğday", en: "Wheat" },
      basePrice: 1.2,
      vol: 0.006,
    },
    {
      id: "sunflowerOil",
      icon: "🌻",
      name: { tr: "Ayçiçek yağı", en: "Sunflower oil" },
      basePrice: 2,
      vol: 0.008,
    },
    {
      id: "crudeOil",
      icon: "🛢",
      name: { tr: "Ham petrol", en: "Crude oil" },
      basePrice: 2.5,
      oilLinked: true,
    },
    {
      id: "rice",
      icon: "🍚",
      name: { tr: "Pirinç", en: "Rice" },
      basePrice: 1.5,
      vol: 0.005,
    },
  ];
  const IDS = GOODS.map((g) => g.id);
  const OIL_BASE = 82; // dünya ekonomisi modülündeki referans petrol fiyatı

  // Günlük tüketim (parti) — oyun ölçeği.
  const CONSUMPTION = {
    turkiye: { wheat: 6, sunflowerOil: 2, crudeOil: 3, rice: 1 },
    abd: { wheat: 5, sunflowerOil: 1, crudeOil: 4, rice: 1 },
    almanya: { wheat: 5, sunflowerOil: 1.5, crudeOil: 3, rice: 1 },
    brezilya: { wheat: 4, sunflowerOil: 1, crudeOil: 3, rice: 3 },
    japonya: { wheat: 3, sunflowerOil: 1, crudeOil: 4, rice: 4 },
    hindistan: { wheat: 5, sunflowerOil: 2, crudeOil: 3, rice: 6 },
  };
  // Üretim / tüketim (gerçek veri; kaynaklar dosya başında).
  const SELF_SUFFICIENCY = {
    turkiye: {
      wheat: 23.5 / 18.8,
      sunflowerOil: 1.077 / 1.415,
      crudeOil: 0.118 / 1.107,
      rice: 0.58 / 0.79,
    },
    abd: {
      wheat: 41.7 / 30.1,
      sunflowerOil: 0.189 / 0.315,
      crudeOil: 13.246 / 20.25,
      rice: 5 / 4.7,
    },
    almanya: {
      wheat: 133.8 / 115.3,
      sunflowerOil: 3.846 / 5.488,
      crudeOil: 0.032 / 2.062,
      rice: 0,
    },
    brezilya: {
      wheat: 5.26 / 13.2,
      sunflowerOil: 0.3,
      crudeOil: 3.953 / 3.163,
      rice: 7.4 / 7.3,
    },
    japonya: {
      wheat: 0.16,
      sunflowerOil: 0.04,
      crudeOil: 0.003 / 3.14,
      rice: 7.4 / 8,
    },
    hindistan: {
      wheat: 122.1 / 111.5,
      sunflowerOil: 0.036 / 2.226,
      crudeOil: 0.564 / 5.271,
      rice: 144 / 125,
    },
  };
  const DEFAULT_COUNTRY = "turkiye";

  const START_DAYS = 15; // başlangıç stoğu: 15 günlük tüketim
  const TARGET_DAYS = 10; // otomatik ithalat bu seviyenin altında alır
  const HIGH_DAYS = 30; // otomatik ihracat bunun üstünü satar
  const MAX_DAYS = 90; // depo sınırı
  const SELLER_RESERVE_DAYS = 12; // satıcı kendi ihtiyacı için bunu tutar
  const RIVAL_MAX_DAYS = 60;
  const WORLD_PREMIUM = 0.15; // dünya piyasası daha pahalı
  const WORLD_BID = 0.88; // dünya piyasası daha ucuza alır
  // 0.85.0 — madde 82 (V15): kıtlık günü ürün başına −0,5 istikrar
  // (eskiden her 3 günde −1) ve kıtlıktaki ürün ×1,5 fiyatla alınır.
  const SHORTAGE_STABILITY = 0.5;
  const SHORTAGE_PREMIUM = 1.5;
  const PERSONALITY_SHARE = { aggressive: 0.6, diplomatic: 1, tech: 0.85 };
  const WORLD = "dunya";
  // 0.0.0-a26 — madde 82: dünya piyasasında ara sıra arz kesintisi. Ürün
  // başına ~200 günde bir, 10–18 gün sürer; bu sürede dünya piyasası
  // satmaz, rakipler fazlalarının yarısını tutar. Otomatik ithalat kıtlığı
  // eskiden hep önlüyordu (3 ülkede 1.100 günde kıtlık günü 0); depodaki
  // ~10 günlük stok kesintinin çoğunu karşılar, kıtlık kısa ve seyrek kalır.
  // Zamanlama oyunun zarından değil, gün ve üründen türeyen sabit bir
  // karıştırmadan gelir (öteki rastgele olayların sırası değişmez).
  const DISRUPT = { chance: 1 / 200, min: 10, max: 18, rivalShare: 0.5 };

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const num = (v, f = 0) => (Number.isFinite(v) ? v : f);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const r2 = (v) => Math.round(v * 100) / 100;
  const rngOf = (rng) => (typeof rng === "function" ? rng : Math.random);

  function goodById(id) {
    return GOODS.find((g) => g.id === id) ?? null;
  }

  function consumption(countryId, goodId) {
    return (
      (CONSUMPTION[countryId] ?? CONSUMPTION[DEFAULT_COUNTRY])[goodId] ?? 0
    );
  }

  function production(countryId, goodId) {
    const ratio =
      (SELF_SUFFICIENCY[countryId] ?? SELF_SUFFICIENCY[DEFAULT_COUNTRY])[
        goodId
      ] ?? 0;
    return r2(consumption(countryId, goodId) * ratio);
  }

  function defaultStocks(countryId) {
    const out = {};
    for (const id of IDS) out[id] = r2(consumption(countryId, id) * START_DAYS);
    return out;
  }

  function cleanStocks(src, countryId) {
    const def = defaultStocks(countryId);
    const out = {};
    for (const id of IDS) {
      const value = Number(src?.[id]);
      const cap = consumption(countryId, id) * MAX_DAYS;
      out[id] = Number.isFinite(value)
        ? r2(clamp(value, 0, Math.max(cap, 0)))
        : def[id];
    }
    return out;
  }

  function normalizeState(state) {
    if (!isRecord(state)) return null;
    const src = isRecord(state.goods) ? state.goods : {};
    const playerId = state.countryId;
    const prices = {};
    for (const good of GOODS) {
      const value = Number(src.prices?.[good.id]);
      prices[good.id] = Number.isFinite(value)
        ? clamp(value, good.basePrice * 0.3, good.basePrice * 4)
        : good.basePrice;
    }
    const auto = {};
    for (const id of IDS) auto[id] = src.auto?.[id] !== false; // varsayılan açık
    const shortage = {};
    for (const id of IDS)
      shortage[id] = Math.max(0, Math.round(num(Number(src.shortage?.[id]))));
    const rivals = {};
    for (const rival of Array.isArray(state.rivals) ? state.rivals : []) {
      if (!isRecord(rival) || typeof rival.id !== "string") continue;
      rivals[rival.id] = cleanStocks(src.rivals?.[rival.id], rival.id);
    }
    // 0.0.0-a26 — madde 82: süren arz kesintileri (ürün → bitiş günü).
    const disrupt = {};
    const today = Math.max(0, Math.round(num(state.day)));
    if (isRecord(src.disrupt))
      for (const id of IDS) {
        const until = Number(src.disrupt[id]);
        if (
          Number.isInteger(until) &&
          until > today &&
          until <= today + DISRUPT.max
        )
          disrupt[id] = until;
      }
    state.goods = {
      stock: cleanStocks(src.stock, playerId),
      auto,
      shortage,
      prices,
      rivals,
      disrupt,
      // 0.97.0 — Ö17 özel sipariş ve Ö49 ürün sözleşmesi (eski kayıtta
      // yok: sipariş, öneri ve sözleşme yok; ilk günler yeniden hesaplanır).
      ...cleanPartner(src, state),
    };
    return state.goods;
  }

  // ---- 0.97.0 — ortakla ürün işleri (Ö17, Ö49) -------------------------
  // Özel sipariş: 3. yıldan sonra müttefik ya da ticaret ortağı 60 günde N
  // parti ürün ister. Sözleşme: 2. yıldan sonra ticaret ortağı 180 günlük,
  // 30 günde bir sabit miktar ve imza günü sabitlenen fiyatla satış ya da
  // alım önerir. Ret, cevapsızlık ve bozma ilişkiyi biraz düşürür (karar 4:
  // hafif risk); bedel zorluğa göre ölçeklenir (refuseCost).
  const ORDER = {
    START: 1096,
    FIRST_MIN: 30,
    FIRST_SPAN: 90,
    GAP_MIN: 120,
    GAP_SPAN: 120,
    DAYS: 60,
    QTY_DAYS: 20,
    MIN_QTY: 5,
    PREMIUM: 1.25,
    REL_GAIN: 6,
    TRUST_GAIN: 5,
    REFUSE: 4,
    IGNORE: 6,
    IGNORE_TRUST: 5,
    MIN_RELATION: 55,
  };
  const CONTRACT = {
    START: 731,
    FIRST_MIN: 30,
    FIRST_SPAN: 90,
    GAP_MIN: 150,
    GAP_SPAN: 120,
    OFFER_DAYS: 20,
    DAYS: 180,
    EVERY: 30,
    SELL_SHARE: 0.6,
    BUY_SHARE: 0.5,
    MIN_QTY: 5,
    SELL_PRICE: 1.1,
    BUY_PRICE: 0.92,
    REL_GAIN: 1,
    SHORT_REL: 3,
    SHORT_STABILITY: 1,
    SHORT_LIMIT: 2,
    BREAK_REL: 8,
    BREAK_TRUST: 10,
    MIN_RELATION: 50,
  };
  const ORDER_STATS = ["asked", "delivered", "refused", "lapsed", "dropped"];
  const CONTRACT_STATS = [
    "offered",
    "signed",
    "passed",
    "completed",
    "broken",
    "ended",
    "deliveries",
    "short",
  ];

  const int = (v) => (Number.isInteger(v) ? v : null);
  function cleanStats(src, keys) {
    const out = {};
    for (const k of keys)
      out[k] = Math.max(0, Math.floor(num(Number(src?.[k]))));
    return out;
  }
  function knownRival(state, id) {
    return (
      typeof id === "string" &&
      (state.rivals ?? []).some((r) => isRecord(r) && r.id === id)
    );
  }

  function cleanPartner(src, state) {
    const out = {
      order: null,
      orderNext: int(src.orderNext),
      orderStats: cleanStats(src.orderStats, ORDER_STATS),
      contractOffer: null,
      contract: null,
      contractNext: int(src.contractNext),
      contractStats: cleanStats(src.contractStats, CONTRACT_STATS),
    };
    const o = src.order;
    if (
      isRecord(o) &&
      knownRival(state, o.countryId) &&
      IDS.includes(o.good) &&
      Number(o.qty) > 0 &&
      Number.isFinite(Number(o.pay)) &&
      Number.isInteger(o.until)
    )
      out.order = {
        countryId: o.countryId,
        good: o.good,
        qty: r2(Number(o.qty)),
        pay: Math.max(0, Math.round(Number(o.pay))),
        day: int(o.day) ?? o.until - ORDER.DAYS,
        until: o.until,
      };
    const cleanDeal = (c) =>
      isRecord(c) &&
      knownRival(state, c.countryId) &&
      IDS.includes(c.good) &&
      (c.side === "sell" || c.side === "buy") &&
      Number(c.qty) > 0 &&
      Number(c.price) > 0
        ? {
            countryId: c.countryId,
            good: c.good,
            side: c.side,
            qty: r2(Number(c.qty)),
            price: r2(Number(c.price)),
          }
        : null;
    const offer = cleanDeal(src.contractOffer);
    if (offer && Number.isInteger(src.contractOffer.until))
      out.contractOffer = { ...offer, until: src.contractOffer.until };
    const deal = cleanDeal(src.contract);
    const c = src.contract;
    if (deal && Number.isInteger(c.start) && Number.isInteger(c.next))
      out.contract = {
        ...deal,
        start: c.start,
        next: c.next,
        end: int(c.end) ?? c.start + CONTRACT.DAYS,
        done: clamp(Math.floor(num(Number(c.done))), 0, 6),
        missed: clamp(Math.floor(num(Number(c.missed))), 0, 2),
      };
    return out;
  }

  function dayOf(state) {
    return Number.isInteger(state?.day) ? state.day : 0;
  }
  function refuse(state, base) {
    return num(Number(data.diplomacy?.refuseCost?.(state, base)), base);
  }
  function changeRelation(state, countryId, delta) {
    const rel = relationOf(state, countryId);
    if (rel && Number.isFinite(rel.relation))
      rel.relation = clamp(rel.relation + delta, 0, 100);
    return rel;
  }
  function changeTrust(state, countryId, delta) {
    const rel = relationOf(state, countryId);
    if (rel?.alliance) data.diplomacy?.adjustTrust?.(state, countryId, delta);
  }
  // Ham birim fiyat × ölçek (kıtlık zammı yok): sipariş ve sözleşme tutarı.
  function baseUnit(state, goodId) {
    return marketPrice(state, goodId) * scaleOf(state);
  }
  function earn(state, amount, kind) {
    const cap = data.SANITIZE?.MONEY_CAP ?? 1e15;
    const before = num(state.money);
    state.money = Math.min(cap, before + amount);
    ledger(state, kind, state.money - before);
  }

  function orderPartnerOk(state, id) {
    const rel = relationOf(state, id);
    return Boolean(
      rel &&
      knownRival(state, id) &&
      (rel.alliance || rel.trade) &&
      num(rel.relation) >= ORDER.MIN_RELATION &&
      !atWarWith(state, id) &&
      !data.diplomacy?.inCoalition?.(state, id),
    );
  }
  function contractPartnerOk(state, id) {
    const rel = relationOf(state, id);
    return Boolean(
      rel &&
      knownRival(state, id) &&
      rel.trade &&
      num(rel.relation) >= CONTRACT.MIN_RELATION &&
      !atWarWith(state, id) &&
      !data.diplomacy?.inCoalition?.(state, id),
    );
  }

  // Siparişin ürünü: oyuncunun ürettiği ürünlerden önce fazlası olanlar,
  // onların içinde ortağın açığı olanı, sonra kendine yeterliği en yüksek
  // olanı.
  function orderGood(state, partnerId) {
    const me = state.countryId;
    const list = IDS.filter((id) => production(me, id) > 0).map((id) => {
      const ratio = production(me, id) / Math.max(0.01, consumption(me, id));
      return {
        id,
        surplus: ratio >= 1 ? 1 : 0,
        need: production(partnerId, id) < consumption(partnerId, id) ? 1 : 0,
        ratio,
      };
    });
    list.sort(
      (a, b) => b.surplus - a.surplus || b.need - a.need || b.ratio - a.ratio,
    );
    return list[0]?.id ?? null;
  }

  function newOrder(state, rnd) {
    const g = ensure(state);
    const day = dayOf(state);
    const pool = (state.diplomacy ?? [])
      .filter((rel) => isRecord(rel) && orderPartnerOk(state, rel.countryId))
      .sort((a, b) => Number(b.alliance) - Number(a.alliance));
    if (!pool.length) return null;
    const allies = pool.filter((rel) => rel.alliance);
    const from = (allies.length ? allies : pool)[
      Math.floor(rnd() * (allies.length || pool.length))
    ];
    const good = orderGood(state, from.countryId);
    if (!good) return null;
    const qty = Math.max(
      ORDER.MIN_QTY,
      Math.round(consumption(state.countryId, good) * ORDER.QTY_DAYS),
    );
    g.order = {
      countryId: from.countryId,
      good,
      qty,
      pay: Math.round(qty * baseUnit(state, good) * ORDER.PREMIUM),
      day,
      until: day + ORDER.DAYS,
    };
    g.orderStats.asked += 1;
    return g.order;
  }

  function orderOf(state) {
    const o = state?.goods?.order;
    return isRecord(o) ? o : null;
  }

  function closeOrder(state, stat) {
    const g = ensure(state);
    g.order = null;
    g.orderNext = null;
    g.orderStats[stat] += 1;
  }

  function deliverOrder(state) {
    const g = ensure(state);
    const o = orderOf(state);
    if (!g || !o) return { ok: false, error: "none" };
    if (state.ended) return { ok: false, error: "ended" };
    if (atWarWith(state, o.countryId)) return { ok: false, error: "war" };
    if (num(g.stock[o.good]) + 1e-9 < o.qty)
      return { ok: false, error: "stock", stock: g.stock[o.good] };
    g.stock[o.good] = r2(Math.max(0, g.stock[o.good] - o.qty));
    earn(state, o.pay, "ihracat");
    changeRelation(state, o.countryId, ORDER.REL_GAIN);
    changeTrust(state, o.countryId, ORDER.TRUST_GAIN);
    closeOrder(state, "delivered");
    return { ok: true, ...o };
  }

  function refuseOrder(state) {
    const o = orderOf(state);
    if (!o) return { ok: false, error: "none" };
    const cost = refuse(state, ORDER.REFUSE);
    changeRelation(state, o.countryId, -cost);
    closeOrder(state, "refused");
    return { ok: true, ...o, cost };
  }

  // Sözleşme önerisi: oyuncunun en büyük fazlası olan üründe satış, fazla
  // yoksa en büyük açığı olan üründe alım.
  function contractTerms(state) {
    const me = state.countryId;
    const nets = IDS.map((id) => ({
      id,
      net: production(me, id) - consumption(me, id),
    })).sort((a, b) => b.net - a.net);
    const best = nets[0];
    const worst = nets[nets.length - 1];
    if (best && best.net > 0.05) {
      return {
        good: best.id,
        side: "sell",
        qty: Math.max(
          CONTRACT.MIN_QTY,
          Math.round(best.net * CONTRACT.EVERY * CONTRACT.SELL_SHARE),
        ),
        price: r2(baseUnit(state, best.id) * CONTRACT.SELL_PRICE),
      };
    }
    if (!worst || !(worst.net < 0)) return null;
    return {
      good: worst.id,
      side: "buy",
      qty: Math.max(
        CONTRACT.MIN_QTY,
        Math.round(-worst.net * CONTRACT.EVERY * CONTRACT.BUY_SHARE),
      ),
      price: r2(baseUnit(state, worst.id) * CONTRACT.BUY_PRICE),
    };
  }

  function newContractOffer(state, rnd) {
    const g = ensure(state);
    const pool = (state.diplomacy ?? []).filter(
      (rel) => isRecord(rel) && contractPartnerOk(state, rel.countryId),
    );
    if (!pool.length) return null;
    const from = pool[Math.floor(rnd() * pool.length)];
    const terms = contractTerms(state);
    if (!terms) return null;
    g.contractOffer = {
      countryId: from.countryId,
      ...terms,
      until: dayOf(state) + CONTRACT.OFFER_DAYS,
    };
    g.contractStats.offered += 1;
    return g.contractOffer;
  }

  function contractOfferOf(state) {
    const o = state?.goods?.contractOffer;
    return isRecord(o) ? o : null;
  }
  function contractOf(state) {
    const c = state?.goods?.contract;
    return isRecord(c) ? c : null;
  }

  function acceptContract(state) {
    const g = ensure(state);
    const offer = contractOfferOf(state);
    if (!g || !offer) return { ok: false, error: "none" };
    if (state.ended) return { ok: false, error: "ended" };
    if (contractOf(state)) return { ok: false, error: "busy" };
    if (!contractPartnerOk(state, offer.countryId))
      return { ok: false, error: "partner" };
    const day = dayOf(state);
    const { until, ...terms } = offer;
    g.contract = {
      ...terms,
      start: day,
      next: day + CONTRACT.EVERY,
      end: day + CONTRACT.DAYS,
      done: 0,
      missed: 0,
    };
    g.contractOffer = null;
    g.contractStats.signed += 1;
    return { ok: true, contract: g.contract, until };
  }

  function declineContract(state) {
    const g = ensure(state);
    const offer = contractOfferOf(state);
    if (!g || !offer) return { ok: false, error: "none" };
    g.contractOffer = null;
    g.contractNext = null;
    g.contractStats.passed += 1;
    return { ok: true, ...offer };
  }

  function breakContract(state, cause = "player") {
    const g = ensure(state);
    const c = contractOf(state);
    if (!g || !c) return { ok: false, error: "none" };
    const rel = refuse(state, CONTRACT.BREAK_REL);
    const trust = refuse(state, CONTRACT.BREAK_TRUST);
    changeRelation(state, c.countryId, -rel);
    changeTrust(state, c.countryId, -trust);
    g.contract = null;
    g.contractNext = null;
    g.contractStats.broken += 1;
    return { ok: true, ...c, cause, relation: rel, trust };
  }

  // Bir teslim günü: satışta stoktan düşer ve ödeme gelir; alımda ödeme
  // gider ve stok artar. Eksik teslimde ilişki −3 (kıtlıktaki üründe
  // istikrar −1); ikinci eksikte sözleşme bozulur.
  function deliverContract(state) {
    const g = ensure(state);
    const c = contractOf(state);
    const out = { kind: "contract-delivery", contract: c, qty: 0, amount: 0 };
    let short = false;
    if (c.side === "sell") {
      const give = r2(Math.min(num(g.stock[c.good]), c.qty));
      g.stock[c.good] = r2(Math.max(0, g.stock[c.good] - give));
      const amount = r2(give * c.price);
      if (amount > 0) earn(state, amount, "ihracat");
      out.qty = give;
      out.amount = amount;
      short = give + 0.01 < c.qty;
    } else {
      const cap = consumption(state.countryId, c.good) * MAX_DAYS;
      const take = r2(Math.min(c.qty, Math.max(0, cap - g.stock[c.good])));
      const amount = r2(take * c.price);
      if (num(state.money) >= amount) {
        state.money = r2(num(state.money) - amount);
        ledger(state, "ithalat", -amount);
        g.stock[c.good] = r2(g.stock[c.good] + take);
        out.qty = take;
        out.amount = amount;
      } else short = true;
    }
    c.done += 1;
    c.next += CONTRACT.EVERY;
    if (short) {
      c.missed += 1;
      g.contractStats.short += 1;
      out.kind = "contract-short";
      out.relation = refuse(state, CONTRACT.SHORT_REL);
      changeRelation(state, c.countryId, -out.relation);
      if (num(g.shortage[c.good]) > 0 && Number.isFinite(state.stability)) {
        state.stability = Math.max(
          0,
          state.stability - CONTRACT.SHORT_STABILITY,
        );
        out.stability = -CONTRACT.SHORT_STABILITY;
      }
      if (c.missed >= CONTRACT.SHORT_LIMIT)
        return { ...out, broken: breakContract(state, "short") };
    } else {
      g.contractStats.deliveries += 1;
      changeRelation(state, c.countryId, CONTRACT.REL_GAIN);
    }
    if (c.done >= CONTRACT.DAYS / CONTRACT.EVERY) {
      g.contract = null;
      g.contractNext = null;
      g.contractStats.completed += 1;
      out.completed = true;
    }
    return out;
  }

  // Günlük: siparişin ve sözleşmenin akışı. Dönüş: olay listesi.
  function partnerTick(state, rng) {
    const g = ensure(state);
    if (!g || state.ended) return [];
    const rnd = rngOf(rng);
    const day = dayOf(state);
    const events = [];
    // --- Özel sipariş
    const o = orderOf(state);
    if (o) {
      if (!orderPartnerOk(state, o.countryId)) {
        closeOrder(state, "dropped");
        events.push({ kind: "order-dropped", order: o });
      } else if (day > o.until) {
        const rel = refuse(state, ORDER.IGNORE);
        const trust = refuse(state, ORDER.IGNORE_TRUST);
        changeRelation(state, o.countryId, -rel);
        changeTrust(state, o.countryId, -trust);
        closeOrder(state, "lapsed");
        events.push({ kind: "order-lapsed", order: o, relation: rel, trust });
      }
    } else {
      if (!Number.isInteger(g.orderNext))
        g.orderNext = g.orderStats.asked
          ? day + ORDER.GAP_MIN + Math.floor(rnd() * ORDER.GAP_SPAN)
          : Math.max(day, ORDER.START) +
            ORDER.FIRST_MIN +
            Math.floor(rnd() * ORDER.FIRST_SPAN);
      if (day >= ORDER.START && day >= g.orderNext) {
        const made = newOrder(state, rnd);
        if (made) events.push({ kind: "order", order: made });
        else g.orderNext = day + 30;
      }
    }
    // --- Sözleşme
    const offer = contractOfferOf(state);
    if (
      offer &&
      (day > offer.until || !contractPartnerOk(state, offer.countryId))
    ) {
      g.contractOffer = null;
      g.contractNext = null;
      g.contractStats.passed += 1;
    }
    const c = contractOf(state);
    if (c) {
      const rel = relationOf(state, c.countryId);
      if (!rel?.trade || atWarWith(state, c.countryId)) {
        g.contract = null;
        g.contractNext = null;
        g.contractStats.ended += 1;
        events.push({ kind: "contract-ended", contract: c });
      } else if (day >= c.next) {
        if (data.war?.coalitionEmbargo?.(state, c.countryId)) {
          // Ambargoda teslim yapılmaz, bedel de yok (dönem geçer).
          c.done += 1;
          c.next += CONTRACT.EVERY;
          events.push({ kind: "contract-embargo", contract: c });
          if (c.done >= CONTRACT.DAYS / CONTRACT.EVERY) {
            g.contract = null;
            g.contractNext = null;
            g.contractStats.completed += 1;
          }
        } else events.push(deliverContract(state));
      }
    } else if (!contractOfferOf(state)) {
      if (!Number.isInteger(g.contractNext))
        g.contractNext = g.contractStats.offered
          ? day + CONTRACT.GAP_MIN + Math.floor(rnd() * CONTRACT.GAP_SPAN)
          : Math.max(day, CONTRACT.START) +
            CONTRACT.FIRST_MIN +
            Math.floor(rnd() * CONTRACT.FIRST_SPAN);
      if (day >= CONTRACT.START && day >= g.contractNext) {
        const made = newContractOffer(state, rnd);
        if (made) events.push({ kind: "contract-offer", offer: made });
        else g.contractNext = day + 30;
      }
    }
    return events;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.goods) || !isRecord(state.goods.stock))
      return normalizeState(state);
    return state.goods;
  }

  function marketPrice(state, goodId) {
    const good = goodById(goodId);
    if (!good) return 0;
    return num(Number(state?.goods?.prices?.[goodId]), good.basePrice);
  }

  // 0.85.0 — madde 82: oyuncunun ödediği ve aldığı fiyat gelirle büyür
  // (config.costScale). Eskiden fiyatlar ham birimdeydi: 1.100. günde ithalat
  // gelirin binde biriydi, elle Al/Sat hiçbir kararı değiştirmiyordu.
  // Kayıttaki fiyatlar (state.goods.prices) ham kalır; ölçek işlemde uygulanır.
  // Yapay zekâ ülkelerinin hazinesi ham birimdedir: onlara giden ya da
  // onlardan gelen tutar ölçeksiz hesaplanır.
  // PRICE_SHARE ölçeği kısar: oyun başında (ölçek < 5) fiyatlar eskisi gibi,
  // sonra ithalatın gelire oranı her dönemde oyun başındaki gibi kalır
  // (Japonya ~%6, Almanya ~%3,5, Türkiye ~%3). Tam ölçek ithalatı gelirin
  // %15–30'una çıkarıyordu.
  const PRICE_SHARE = 0.2;
  function scaleOf(state) {
    return Math.max(
      1,
      num(Number(data.config?.costScale?.(state)), 1) * PRICE_SHARE,
    );
  }

  // Oyuncunun bugün bir parti için ödediği taban fiyat (kıtlıkta ×1,5).
  function unitPrice(state, goodId) {
    const short = num(Number(state?.goods?.shortage?.[goodId])) > 0;
    return (
      marketPrice(state, goodId) *
      scaleOf(state) *
      (short ? SHORTAGE_PREMIUM : 1)
    );
  }

  function relationOf(state, countryId) {
    const entry = (state?.diplomacy ?? []).find(
      (d) => d && d.countryId === countryId,
    );
    return entry ?? null;
  }

  function atWarWith(state, countryId) {
    return Boolean(data.war?.warWith?.(state, countryId));
  }

  // 0.0.0-a26 — madde 82: ürün bugün kesintide mi? Zaman: gün ve ürünün
  // sabit karıştırması (FNV-1a), oyunun zarını tüketmez.
  function mix01(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h / 0x100000000;
  }
  function disruptedNow(state, goodId) {
    const until = Number(state?.goods?.disrupt?.[goodId]);
    return Number.isFinite(until) && until > num(state?.day);
  }
  function tickDisruptions(state, report) {
    const g = state.goods;
    if (!isRecord(g.disrupt)) g.disrupt = {};
    const day = Math.round(num(state.day));
    for (const id of IDS) {
      const until = Number(g.disrupt[id]);
      if (Number.isFinite(until) && until > day) continue;
      if (id in g.disrupt) delete g.disrupt[id];
      const key = `${state.countryId}|${id}|${day}`;
      if (mix01(key) >= DISRUPT.chance) continue;
      const span =
        DISRUPT.min +
        Math.floor(mix01(`${key}|len`) * (DISRUPT.max - DISRUPT.min + 1));
      g.disrupt[id] = day + span;
      report.disrupted.push({ id, days: span });
    }
  }

  // Satıcı ülkenin kararı: ne kadar, hangi fiyata satar?
  function offerFrom(state, sellerId, goodId) {
    const g = ensure(state);
    const good = goodById(goodId);
    if (!g || !good) return { qty: 0, price: 0, reason: "good" };
    const base = unitPrice(state, goodId);
    const disrupted = disruptedNow(state, goodId);
    if (sellerId === WORLD)
      return disrupted
        ? { qty: 0, price: r2(base * (1 + WORLD_PREMIUM)), reason: "disrupted" }
        : {
            qty: Infinity,
            price: r2(base * (1 + WORLD_PREMIUM)),
            reason: "world",
          };
    const rival = (state.rivals ?? []).find((r) => r.id === sellerId);
    if (!rival) return { qty: 0, price: 0, reason: "seller" };
    if (atWarWith(state, sellerId)) return { qty: 0, price: 0, reason: "war" };
    // 0.97.0 — Ö5: oyuncu saldırırken koalisyon üyesi satmaz.
    if (data.war?.coalitionEmbargo?.(state, sellerId))
      return { qty: 0, price: 0, reason: "coalition" };
    const rel = relationOf(state, sellerId);
    const relation = clamp(num(rel?.relation, 20), 0, 100);
    if (relation < 10) return { qty: 0, price: 0, reason: "relation" };
    const stock = num(g.rivals[sellerId]?.[goodId]);
    const keep = consumption(sellerId, goodId) * SELLER_RESERVE_DAYS;
    const spare = Math.max(0, stock - keep);
    const share =
      (0.5 + relation / 200) * (PERSONALITY_SHARE[rival.personality] ?? 0.85);
    // Zor durumdaki ülke (düşük istikrar) stoğuna sıkı sarılır.
    const hoard =
      (num(rival.stability, 60) < 35 ? 0.5 : 1) *
      (disrupted ? DISRUPT.rivalShare : 1);
    const qty = Math.floor(spare * share * hoard * 10) / 10;
    const markup =
      0.05 +
      (relation < 30 ? 0.12 : 0) -
      (rel?.trade ? 0.05 : 0) -
      (rel?.alliance ? 0.03 : 0);
    return {
      qty: qty > 0 ? qty : 0,
      price: r2(base * (1 + Math.max(0, markup))),
      reason: qty > 0 ? "ok" : "no-surplus",
    };
  }

  function sellers(state, goodId) {
    const out = (state?.rivals ?? []).map((rival) => ({
      id: rival.id,
      ...offerFrom(state, rival.id, goodId),
    }));
    out.push({ id: WORLD, ...offerFrom(state, WORLD, goodId) });
    return out;
  }

  function ledger(state, kind, amount) {
    data.centralBank?.record?.(state, kind, amount);
  }

  // Oyuncu satın alır. sellerId verilmezse en ucuz satıcıdan(lardan) alır.
  function buy(state, goodId, qty, sellerId) {
    const g = ensure(state);
    const good = goodById(goodId);
    if (!g || !good || state.ended) return { ok: false, error: "good" };
    let want = Number(qty);
    if (!(want > 0)) return { ok: false, error: "amount" };
    const cap = consumption(state.countryId, goodId) * MAX_DAYS;
    want = Math.min(want, Math.max(0, cap - g.stock[goodId]));
    if (!(want > 0)) return { ok: false, error: "full" };
    const factor = num(data.centralBank?.importFactor?.(state), 1);
    const list = sellerId
      ? [{ id: sellerId, ...offerFrom(state, sellerId, goodId) }]
      : sellers(state, goodId)
          .filter((s) => s.qty > 0)
          .sort((a, b) => a.price - b.price);
    let bought = 0;
    let paid = 0;
    const parts = [];
    for (const seller of list) {
      if (want <= 0) break;
      if (!(seller.qty > 0)) continue;
      const unit = seller.price * factor;
      const affordable = Math.floor((num(state.money) / unit) * 10) / 10;
      const take = Math.min(want, seller.qty, affordable);
      if (!(take > 0)) break;
      const cost = r2(take * unit);
      state.money = r2(num(state.money) - cost);
      g.stock[goodId] = r2(g.stock[goodId] + take);
      if (seller.id !== WORLD) {
        g.rivals[seller.id][goodId] = r2(
          Math.max(0, g.rivals[seller.id][goodId] - take),
        );
        const rival = state.rivals.find((r) => r.id === seller.id);
        if (rival)
          rival.money =
            num(rival.money) + (take * seller.price) / scaleOf(state);
      }
      want = r2(want - take);
      bought = r2(bought + take);
      paid = r2(paid + cost);
      parts.push({ seller: seller.id, qty: take, cost });
    }
    if (!(bought > 0)) {
      const reason =
        list.length && list.every((s) => !(s.qty > 0))
          ? (list[0]?.reason ?? "no-seller")
          : "money";
      return { ok: false, error: reason };
    }
    ledger(state, "ithalat", -paid);
    return { ok: true, qty: bought, cost: paid, parts };
  }

  // Oyuncu satar: önce açığı olan ülkeler alır, kalan dünya piyasasına gider.
  function sell(state, goodId, qty) {
    const g = ensure(state);
    const good = goodById(goodId);
    if (!g || !good || state.ended) return { ok: false, error: "good" };
    let left = Math.min(Number(qty), g.stock[goodId]);
    if (!(left > 0)) return { ok: false, error: "amount" };
    const base = marketPrice(state, goodId);
    const scale = scaleOf(state);
    let earned = 0;
    let sold = 0;
    const buyers = (state.rivals ?? [])
      .filter(
        (rival) =>
          !atWarWith(state, rival.id) &&
          !data.army?.sanctionedBy?.(state, rival.id) &&
          // 0.97.0 — Ö5: koalisyon ambargosu (oyuncu saldırırken).
          !data.war?.coalitionEmbargo?.(state, rival.id),
      )
      .map((rival) => {
        const need = Math.max(
          0,
          consumption(rival.id, goodId) * SELLER_RESERVE_DAYS -
            num(g.rivals[rival.id]?.[goodId]),
        );
        return { rival, need };
      })
      .filter((b) => b.need > 0)
      .sort((a, b) => b.need - a.need);
    for (const { rival, need } of buyers) {
      if (left <= 0) break;
      const take = Math.min(left, need, Math.max(0, num(rival.money)) / base);
      if (!(take > 0)) continue;
      const value = take * base * 0.97;
      rival.money = num(rival.money) - value;
      g.rivals[rival.id][goodId] = r2(num(g.rivals[rival.id][goodId]) + take);
      left -= take;
      sold += take;
      earned += value * scale;
    }
    if (left > 0) {
      earned += left * base * WORLD_BID * scale;
      sold += left;
    }
    sold = r2(sold);
    // Savaşta ve yaptırımda ihracat geliri düşer (4. aşama).
    earned = r2(
      earned *
        num(data.army?.tradeFactor?.(state), 1) *
        num(data.society?.partnerFactor?.(state), 1),
    );
    g.stock[goodId] = r2(Math.max(0, g.stock[goodId] - sold));
    const cap = data.SANITIZE?.MONEY_CAP ?? 1e15;
    const before = num(state.money);
    state.money = Math.min(cap, before + earned);
    ledger(state, "ihracat", state.money - before);
    return { ok: true, qty: sold, earned };
  }

  function setAuto(state, goodId, value) {
    const g = ensure(state);
    if (!g || !IDS.includes(goodId)) return false;
    g.auto[goodId] = value === true;
    return true;
  }

  // Fiyatlar: petrol dünya ekonomisindeki petrol fiyatını izler, diğerleri
  // küçük rastgele hareket + başlangıca çekilme.
  function tickPrices(state, rnd) {
    const g = ensure(state);
    const oil = num(data.worldEcon?.oilPrice?.(state), OIL_BASE);
    for (const good of GOODS) {
      if (good.oilLinked) {
        g.prices[good.id] = r2(good.basePrice * (oil / OIL_BASE));
        continue;
      }
      const noise = (rnd() + rnd() - 1) * good.vol * 1.7;
      const pull =
        ((good.basePrice - g.prices[good.id]) / good.basePrice) * 0.02;
      g.prices[good.id] =
        Math.round(
          clamp(
            g.prices[good.id] * (1 + noise + pull),
            good.basePrice * 0.3,
            good.basePrice * 4,
          ) * 1000,
        ) / 1000;
    }
  }

  // Savaş/kriz tahıl ve yağ fiyatlarını yükseltir (petrol dünya
  // ekonomisinden gelir).
  function shock(state, ratio) {
    const g = ensure(state);
    if (!g) return;
    for (const good of GOODS) {
      if (good.oilLinked) continue;
      g.prices[good.id] =
        Math.round(
          clamp(
            g.prices[good.id] * (1 + ratio),
            good.basePrice * 0.3,
            good.basePrice * 4,
          ) * 1000,
        ) / 1000;
    }
  }

  function tickRivals(state) {
    const g = ensure(state);
    for (const rival of state.rivals ?? []) {
      if (!isRecord(rival)) continue;
      if (!g.rivals[rival.id]) g.rivals[rival.id] = defaultStocks(rival.id);
      const stocks = g.rivals[rival.id];
      for (const good of GOODS) {
        const cons = consumption(rival.id, good.id);
        let stock = num(stocks[good.id]) + production(rival.id, good.id) - cons;
        const price = marketPrice(state, good.id);
        if (stock < cons * SELLER_RESERVE_DAYS * 0.5) {
          // Dünyadan ithal eder (kendi hazinesinden).
          const need = cons * SELLER_RESERVE_DAYS * 0.5 - stock;
          rival.money = Math.max(
            0,
            num(rival.money) - need * price * (1 + WORLD_PREMIUM),
          );
          stock += need;
        }
        const cap = cons * RIVAL_MAX_DAYS;
        if (stock > cap) {
          rival.money = num(rival.money) + (stock - cap) * price * WORLD_BID;
          stock = cap;
        }
        stocks[good.id] = r2(Math.max(0, stock));
      }
    }
  }

  // Günlük: fiyatlar, rakip stokları, oyuncunun üretim/tüketimi, otomatik
  // ithalat/ihracat ve kıtlık.
  function tickDaily(state, rng) {
    const g = ensure(state);
    if (!g || state.ended) return null;
    const rnd = rngOf(rng);
    tickPrices(state, rnd);
    tickRivals(state);
    const report = {
      imported: {},
      exported: {},
      shortage: [],
      disrupted: [],
      stability: 0,
      cost: 0,
      earned: 0,
    };
    tickDisruptions(state, report);
    for (const good of GOODS) {
      const id = good.id;
      const cons = consumption(state.countryId, id);
      const prod = production(state.countryId, id);
      g.stock[id] = r2(g.stock[id] + prod - cons);
      if (g.auto[id]) {
        if (g.stock[id] < cons * TARGET_DAYS) {
          const res = buy(state, id, r2(cons * TARGET_DAYS - g.stock[id]));
          if (res.ok) {
            report.imported[id] = res.qty;
            report.cost = r2(report.cost + res.cost);
          }
        } else if (g.stock[id] > cons * HIGH_DAYS) {
          const res = sell(state, id, r2(g.stock[id] - cons * HIGH_DAYS));
          if (res.ok) {
            report.exported[id] = res.qty;
            report.earned = r2(report.earned + res.earned);
          }
        }
      }
      if (g.stock[id] < 0) {
        g.stock[id] = 0;
        g.shortage[id] += 1;
        report.shortage.push(id);
        report.stability -= SHORTAGE_STABILITY;
      } else {
        g.shortage[id] = 0;
      }
      const cap = cons * MAX_DAYS;
      if (g.stock[id] > cap) g.stock[id] = r2(cap);
    }
    if (report.stability && Number.isFinite(state.stability))
      state.stability = Math.max(0, state.stability + report.stability);
    return report;
  }

  function snapshot(state) {
    const g = ensure(state);
    if (!g) return [];
    return GOODS.map((good) => {
      const cons = consumption(state.countryId, good.id);
      const prod = production(state.countryId, good.id);
      const stock = g.stock[good.id];
      return {
        id: good.id,
        icon: good.icon,
        name: good.name,
        stock,
        prod,
        cons,
        net: r2(prod - cons),
        days: cons > 0 ? stock / cons : Infinity,
        price: unitPrice(state, good.id),
        auto: g.auto[good.id],
        shortageDays: g.shortage[good.id],
      };
    });
  }

  data.goods = {
    GOODS,
    IDS,
    CONSUMPTION,
    SELF_SUFFICIENCY,
    WORLD,
    DISRUPT,
    disruptedNow,
    TARGET_DAYS,
    HIGH_DAYS,
    MAX_DAYS,
    START_DAYS,
    SELLER_RESERVE_DAYS,
    WORLD_PREMIUM,
    goodById,
    consumption,
    production,
    normalizeState,
    ensure,
    marketPrice,
    unitPrice,
    scaleOf,
    PRICE_SHARE,
    SHORTAGE_STABILITY,
    SHORTAGE_PREMIUM,
    offerFrom,
    sellers,
    buy,
    sell,
    setAuto,
    shock,
    tickDaily,
    snapshot,
    // 0.97.0 — Ö17 özel sipariş, Ö49 ürün sözleşmesi.
    ORDER,
    CONTRACT,
    orderOf,
    deliverOrder,
    refuseOrder,
    contractOfferOf,
    contractOf,
    acceptContract,
    declineContract,
    breakContract,
    partnerTick,
  };
})(globalThis);
