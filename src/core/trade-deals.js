"use strict";

// 0.50.0 — ülkeyle ayrı ticaret anlaşmaları (B7). Her ticaret anlaşmasının
// süresi (2 yıl), gümrük oranı ve gıda kotası var. Gümrük: düşük oranda
// ortak memnun (ilişki ayda +1) ama gümrük geliri az; yüksek oranda gelir
// çok, ilişki ayda −2 (müttefikte güven de düşer). Kota açıkken ortak her gün biraz gıda alır ve öder.
// Süre dolunca anlaşma yarım akışla sürer; yenilemek için ortak, ilişkiye
// göre koşul ister (iyi ilişkide bedava, kötüde bedelli ya da hiç).
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  const TERM_DAYS = 730;
  const EXPIRED_FLOW = 0.5;
  const TARIFFS = {
    dusuk: { flow: 0.85, relation: 1 },
    orta: { flow: 1, relation: 0 },
    // 0.0.0-a16 — V1: yüksek gümrüğün bedeli ilişki ayda −2 ve müttefikte
    // güven ayda −3 (eskiden yalnız −1 ilişki, ittifak hiç tehlikeye
    // girmiyordu).
    yuksek: { flow: 1.25, relation: -2, trust: -3 },
  };
  const TARIFF_IDS = Object.keys(TARIFFS);
  // Gıda kotası: ortak her gün QUOTA_FOOD gıda alır, karşılığında
  // QUOTA_PRICE (gelirle ölçeklenen) öder; stok QUOTA_RESERVE altına inmez.
  const QUOTA_FOOD = 2;
  const QUOTA_PRICE = 3;
  const QUOTA_RESERVE = 120;
  // Yenileme: ilişki ≥ RENEW_FREE bedava, ≥ RENEW_PAID bedelli, altı ret.
  const RENEW_FREE = 60;
  const RENEW_PAID = 30;
  const RENEW_COST = 120;

  const price = (state, base) =>
    data.config?.price ? data.config.price(state, base) : base;

  function relationOf(state, id) {
    return Array.isArray(state?.diplomacy)
      ? state.diplomacy.find((d) => d.countryId === id)
      : null;
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const old = isRecord(state.tradeDeals) ? state.tradeDeals : {};
    const deals = {};
    for (const rel of Array.isArray(state.diplomacy) ? state.diplomacy : []) {
      if (!rel?.trade) continue;
      const d = isRecord(old[rel.countryId]) ? old[rel.countryId] : {};
      const since = Math.round(num(d.since, num(state.day, 1)));
      deals[rel.countryId] = {
        since,
        until: Math.round(num(d.until, since + TERM_DAYS)),
        tariff: TARIFF_IDS.includes(d.tariff) ? d.tariff : "orta",
        quota: d.quota === true,
        notified: d.notified === true,
      };
    }
    state.tradeDeals = deals;
    return state;
  }

  // Ticaret açık ama kaydı olmayan anlaşmaya (yapay zekâ barışı, eski kayıt)
  // bugünden başlayan kayıt açılır; ticaret kapanınca kayıt silinir.
  function sync(state) {
    if (!isRecord(state)) return {};
    if (!isRecord(state.tradeDeals)) state.tradeDeals = {};
    const deals = state.tradeDeals;
    const day = Math.round(num(state.day, 1));
    const open = new Set();
    for (const rel of Array.isArray(state.diplomacy) ? state.diplomacy : []) {
      if (!rel?.trade) continue;
      open.add(rel.countryId);
      if (!isRecord(deals[rel.countryId]))
        deals[rel.countryId] = {
          since: day,
          until: day + TERM_DAYS,
          tariff: "orta",
          quota: false,
          notified: false,
        };
    }
    for (const id of Object.keys(deals)) if (!open.has(id)) delete deals[id];
    return deals;
  }

  function dealOf(state, id) {
    const rel = relationOf(state, id);
    if (!rel?.trade) return null;
    return sync(state)[id] ?? null;
  }

  function expired(state, deal) {
    return Boolean(deal) && num(state.day, 1) >= deal.until;
  }

  // routeIncome çarpanı.
  function flowFactor(state, id) {
    const deal = dealOf(state, id);
    if (!deal) return 1;
    const tariff = TARIFFS[deal.tariff] ?? TARIFFS.orta;
    return tariff.flow * (expired(state, deal) ? EXPIRED_FLOW : 1);
  }

  function setTariff(state, id, tariff) {
    const deal = dealOf(state, id);
    if (!deal) return { ok: false, error: "none" };
    if (!TARIFF_IDS.includes(tariff)) return { ok: false, error: "tariff" };
    deal.tariff = tariff;
    return { ok: true, deal };
  }

  function toggleQuota(state, id) {
    const deal = dealOf(state, id);
    if (!deal) return { ok: false, error: "none" };
    deal.quota = !deal.quota;
    return { ok: true, deal };
  }

  // Ortağın yenileme koşulu: "free" | "paid" | "refuse".
  function renewTerms(state, id) {
    const rel = relationOf(state, id);
    const r = num(rel?.relation, 0);
    if (r >= RENEW_FREE) return { kind: "free", cost: 0 };
    if (r >= RENEW_PAID)
      return { kind: "paid", cost: price(state, RENEW_COST) };
    return { kind: "refuse", cost: 0 };
  }

  function renew(state, id) {
    const deal = dealOf(state, id);
    if (!deal) return { ok: false, error: "none" };
    if (!expired(state, deal)) return { ok: false, error: "early" };
    const terms = renewTerms(state, id);
    if (terms.kind === "refuse") return { ok: false, error: "refuse" };
    if (num(state.money) < terms.cost) return { ok: false, error: "money" };
    state.money = num(state.money) - terms.cost;
    const day = Math.round(num(state.day, 1));
    deal.since = day;
    deal.until = day + TERM_DAYS;
    deal.notified = false;
    return { ok: true, deal, cost: terms.cost };
  }

  // Günlük: gümrüğün ilişki etkisi (30 günde bir), kota satışı, süre dolumu.
  // Dönüş: süresi bugün dolan ortakların listesi.
  function tickDaily(state) {
    if (!isRecord(state) || state.ended) return [];
    const deals = sync(state);
    const day = Math.round(num(state.day, 1));
    const ended = [];
    for (const [id, deal] of Object.entries(deals)) {
      const rel = relationOf(state, id);
      if (!rel) continue;
      const tariff = TARIFFS[deal.tariff] ?? TARIFFS.orta;
      if (tariff.relation && (day - deal.since) % 30 === 29) {
        rel.relation = clamp(num(rel.relation) + tariff.relation, 0, 100);
        if (tariff.trust && rel.alliance)
          data.diplomacy?.adjustTrust?.(state, id, tariff.trust);
      }
      if (
        deal.quota &&
        !expired(state, deal) &&
        num(state.food) - QUOTA_FOOD >= QUOTA_RESERVE
      ) {
        state.food = num(state.food) - QUOTA_FOOD;
        state.money = num(state.money) + price(state, QUOTA_PRICE);
      }
      if (expired(state, deal) && !deal.notified) {
        deal.notified = true;
        ended.push(id);
      }
    }
    return ended;
  }

  data.tradeDeals = {
    TERM_DAYS,
    EXPIRED_FLOW,
    TARIFFS,
    QUOTA_FOOD,
    QUOTA_PRICE,
    QUOTA_RESERVE,
    RENEW_FREE,
    RENEW_PAID,
    RENEW_COST,
    normalizeState,
    sync,
    dealOf,
    expired,
    flowFactor,
    setTariff,
    toggleQuota,
    renewTerms,
    renew,
    tickDaily,
  };
})(globalThis);
