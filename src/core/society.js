"use strict";

// 5. aşama — Toplum.
//
// · Nüfus yapısı: her oynanabilir ülkenin gerçek ortanca yaşı, doğurganlığı
//   ve doğuşta beklenen yaşam süresiyle başlar. Refah (istikrar, gıda,
//   enflasyon, işsizlik) iyiyse doğurganlık ve yaşam süresi iyileşir; kötüyse
//   doğurganlık düşer, nüfus yaşlanır. Yaşlanma sosyal güvenlik gideri yazar.
// · Teşvikler: doğurganlık düşükse Çalışma ve Sosyal Güvenlik Bakanlığı bir
//   teşvik önerir (doğum yardımı, çocuk parası, kreş desteği). Öneri ülke
//   başkanına, yani oyuncuya gelir; onaylarsan bedeli bütçeden çıkar.
// · Ülkeler arası yardım: diğer ülkeler afette ve gıda sıkıntısında senden
//   yardım ister; sen de onlardan isteyebilirsin. Yardım ilişkiyi güçlendirir.
// · Mutluluğun yayılması: ticaret ortaklarının istikrarı ihracat gelirini
//   etkiler; senin istikrarın da ortaklarına yansır.
// · İşsizlik ve grev: işsizlik yüksekse genel grev çıkabilir.
//
// Veriler (yaklaşık):
// · Ortanca yaş: BM Dünya Nüfus Beklentileri 2024 (2026 tahmini,
//   populationpyramid.net): Türkiye 34,9, ABD 39,7, Almanya 46,8, Brezilya
//   36,2, Hindistan 30,2, Japonya 51,1.
// · Toplam doğurganlık: TÜİK 2024 (1,48), Japonya 2024 (1,15), ABD CDC 2024
//   (~1,6), Almanya Destatis 2024 (1,35), Brezilya ve Hindistan BM 2024.
// · Teşvik örnekleri: Türkiye 2025 yeni doğum yardımı (ilk çocuğa tek
//   seferlik 5.000 TL, ikinciye ayda 1.500 TL, üçüncü ve sonrasına ayda
//   5.000 TL, 5 yaşına kadar; Aile ve Sosyal Hizmetler Bakanlığı); Almanya
//   Kindergeld 2025 çocuk başına ayda 255 € (Bundesagentur für Arbeit).
//
// Bu modülün kendi zar dizisi vardır (gün ve ülkeden türetilir); oyunun genel
// zar sırasını tüketmez.
//
// Erişim: globalThis.YeniUfuklarData.society
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const num = (v, fallback = 0) =>
    Number.isFinite(Number(v)) ? Number(v) : fallback;
  const r2 = (v) => Math.round(v * 100) / 100;
  const r3 = (v) => Math.round(v * 1000) / 1000;

  // median: ortanca yaş; fertility: kadın başına çocuk; life: doğuşta
  // beklenen yaşam; young: 0-14 yaş payı (%); elder: 65+ payı (%).
  const BASE = {
    turkiye: {
      median: 34.9,
      fertility: 1.48,
      life: 77.3,
      young: 21,
      elder: 10.6,
    },
    abd: { median: 39.7, fertility: 1.6, life: 79, young: 17.5, elder: 18 },
    almanya: {
      median: 46.8,
      fertility: 1.35,
      life: 81.2,
      young: 13.9,
      elder: 23,
    },
    brezilya: {
      median: 36.2,
      fertility: 1.6,
      life: 76.4,
      young: 19.8,
      elder: 11,
    },
    hindistan: {
      median: 30.2,
      fertility: 2.0,
      life: 72,
      young: 24.5,
      elder: 7.1,
    },
    japonya: {
      median: 51.1,
      fertility: 1.15,
      life: 84.1,
      young: 11.2,
      elder: 29.3,
    },
  };
  const DEFAULT_COUNTRY = "turkiye";
  const REPLACEMENT = 2.1; // nüfusun kendini yenileme düzeyi

  // Teşvikler. upfront: onayda tek seferlik, daily: her gün, boost:
  // doğurganlığa katkı (kadın başına çocuk).
  const INCENTIVES = [
    {
      id: "dogum",
      icon: "👶",
      upfront: 120,
      daily: 0.8,
      boost: 0.05,
      name: { tr: "Doğum yardımı", en: "Birth grant" },
      ref: {
        tr: "Türkiye 2025: ilk çocuğa tek seferlik 5.000 TL, ikinciye ayda 1.500 TL, üçüncüye ayda 5.000 TL",
        en: "Türkiye 2025: 5,000 TL once for a first child, 1,500 TL a month for a second, 5,000 TL a month for a third",
      },
    },
    {
      id: "cocuk",
      icon: "🧸",
      upfront: 0,
      daily: 2.2,
      boost: 0.08,
      name: { tr: "Çocuk parası", en: "Child allowance" },
      ref: {
        tr: "Almanya 2025: çocuk başına ayda 255 € (Kindergeld)",
        en: "Germany 2025: €255 per child a month (Kindergeld)",
      },
    },
    {
      id: "kres",
      icon: "🏫",
      upfront: 300,
      daily: 1.2,
      boost: 0.06,
      stability: 2,
      name: { tr: "Kreş desteği", en: "Childcare support" },
      ref: {
        tr: "Ücretsiz ya da destekli kreş; çalışan ebeveynin yükünü azaltır",
        en: "Free or subsidised childcare for working parents",
      },
    },
  ];
  const PROPOSAL = {
    below: 1.9, // doğurganlık bunun altındaysa öneri gelir
    every: 30, // iki öneri arası en az gün
    firstDay: 15,
    lasts: 20, // öneri bu kadar gün bekler
  };

  // Yardım.
  const AID = {
    requestFood: 0.0025, // rakip başına günlük gıda yardımı isteği
    requestFoodLow: 0.004, // istikrarı düşük rakipte
    foodQty: 40,
    disasterMin: 60,
    disasterMax: 300,
    expire: 12,
    maxOpen: 3,
    helpRelation: { afet: 10, gida: 8 },
    declineRelation: 3,
    askCooldown: 20,
    askMinRelation: 45,
  };

  // Grev.
  const STRIKE = { chance: 0.02, cooldown: 20, minRate: 8, overBase: 1.5 };

  const LOG_LIMIT = 20;

  // ------------------------------------------------------------ ZAR
  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function dayRng(state) {
    const s = ensure(state);
    return mulberry32(
      hash(`toplum|${state.countryId}|${num(state.day)}|${s.seed}`) ^
        0x85ebca6b,
    );
  }

  function lang() {
    try {
      return data.i18n?.getLang?.() === "en" ? "en" : "tr";
    } catch {
      return "tr";
    }
  }
  const pick = (obj) => (isRecord(obj) ? (obj[lang()] ?? obj.tr) : obj);

  // ------------------------------------------------------------ DURUM
  function baseOf(countryId) {
    return BASE[countryId] ?? BASE[DEFAULT_COUNTRY];
  }

  function fresh(state) {
    const b = baseOf(state?.countryId);
    return {
      seed:
        hash(
          [
            "toplum",
            state?.countryId ?? "",
            num(state?.money),
            ...(Array.isArray(state?.rivals) ? state.rivals : []).map(
              (r) => `${r?.id}:${num(r?.money)}:${num(r?.stability)}`,
            ),
          ].join("|"),
        ) % 1e9,
      median: b.median,
      fertility: b.fertility,
      life: b.life,
      incentives: [],
      proposal: null,
      lastProposalDay: 0,
      rejected: [],
      requests: [],
      lastAskDay: -999,
      lastStrikeDay: -999,
      log: [],
    };
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const base = fresh(state);
    const b = baseOf(state.countryId);
    const s = isRecord(state.society) ? state.society : {};
    const ids = INCENTIVES.map((x) => x.id);
    const out = {
      seed: Number.isInteger(s.seed) ? s.seed : base.seed,
      median: clamp(num(s.median, b.median), 15, 65),
      fertility: clamp(num(s.fertility, b.fertility), 0.6, 6),
      life: clamp(num(s.life, b.life), 40, 95),
      incentives: Array.isArray(s.incentives)
        ? [...new Set(s.incentives.filter((x) => ids.includes(x)))]
        : [],
      proposal:
        isRecord(s.proposal) &&
        ids.includes(s.proposal.id) &&
        Number.isFinite(s.proposal.until)
          ? {
              id: s.proposal.id,
              day: num(s.proposal.day),
              until: s.proposal.until,
            }
          : null,
      lastProposalDay: Math.max(0, num(s.lastProposalDay)),
      rejected: Array.isArray(s.rejected)
        ? s.rejected.filter((x) => ids.includes(x))
        : [],
      requests: Array.isArray(s.requests)
        ? s.requests
            .filter(
              (r) =>
                isRecord(r) &&
                typeof r.id === "string" &&
                typeof r.from === "string" &&
                (r.kind === "afet" || r.kind === "gida") &&
                Number.isFinite(r.until),
            )
            .slice(0, AID.maxOpen)
            .map((r) => ({
              id: r.id,
              from: r.from,
              kind: r.kind,
              amount: Math.max(0, num(r.amount)),
              day: num(r.day),
              until: r.until,
              place: typeof r.place === "string" ? r.place : "",
            }))
        : [],
      lastAskDay: num(s.lastAskDay, -999),
      lastStrikeDay: num(s.lastStrikeDay, -999),
      log: Array.isArray(s.log)
        ? s.log.filter((x) => isRecord(x)).slice(-LOG_LIMIT)
        : [],
    };
    if (out.proposal && out.incentives.includes(out.proposal.id))
      out.proposal = null;
    state.society = out;
    return state;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.society)) normalizeState(state);
    return state.society;
  }

  function note(state, kind, extra = {}) {
    const s = ensure(state);
    s.log.push({ day: num(state.day, 1), kind, ...extra });
    if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
  }

  // ------------------------------------------------------------ GÖSTERGELER
  function playerIso(state) {
    return data.war?.isoFor?.(state?.countryId) ?? null;
  }

  function unemployment(state) {
    const c = data.worldEcon?.countryOf?.(state, playerIso(state));
    const rate = Number(c?.unemployment);
    const base = Number(c?.baseUnemployment);
    return {
      rate: Number.isFinite(rate) ? r2(rate) : null,
      base: Number.isFinite(base) ? r2(base) : null,
    };
  }

  function inflation(state) {
    const v = Number(data.currency?.inflationOf?.(state));
    return Number.isFinite(v) ? v : 10;
  }

  // Refah 0-100: istikrar, gıda, enflasyon ve işsizlikten.
  function welfare(state) {
    const stability = clamp(num(state.stability, 50), 0, 100);
    const food = clamp((num(state.food, 100) / 200) * 100, 0, 100);
    const infl = clamp(100 - ((inflation(state) - 5) / 55) * 100, 0, 100);
    const u = unemployment(state).rate;
    const work = u === null ? 60 : clamp(100 - ((u - 4) / 16) * 100, 0, 100);
    return r2(stability * 0.5 + food * 0.2 + infl * 0.15 + work * 0.15);
  }

  function incentiveById(id) {
    return INCENTIVES.find((x) => x.id === id) ?? null;
  }

  // 0.85.0 — madde 81 (V15): teşvik bedelleri ve emeklilik yükü fiyat
  // ölçeğiyle büyür. Eskiden ham birimdeydi: Japonya'da 1.100 günde bütün
  // teşviklerin gideri yarım günlük geliri bulmuyor, onaylayan ile reddeden
  // aynı yerde bitiyordu. Süren her teşvik 30 günde bir +0,5 istikrar verir.
  // (0.0.0-a48 — Ö48: teşvikin doğurganlık katkısı genç payı üzerinden
  // asker havuzunu büyütür, yaşlı payını ve emeklilik giderini küçültür;
  // aşağıda `POOL` ve `PENSION`.)
  const INCENTIVE_STABILITY = { every: 30, gain: 0.5 };
  function scaleOf(state) {
    return Math.max(1, num(data.config?.costScale?.(state), 1));
  }
  function costOf(state, inc) {
    if (!inc) return { upfront: 0, daily: 0 };
    return {
      upfront: data.config?.price
        ? data.config.price(state, num(inc.upfront))
        : num(inc.upfront),
      daily: r2(num(inc.daily) * scaleOf(state)),
    };
  }
  function incentiveStability(state) {
    const s = ensure(state);
    return r2(s.incentives.length * INCENTIVE_STABILITY.gain);
  }

  function incentiveBoost(state) {
    const s = ensure(state);
    let total = 0;
    for (const id of s.incentives) total += num(incentiveById(id)?.boost);
    return total;
  }

  function incentiveDaily(state) {
    const s = ensure(state);
    let total = 0;
    for (const id of s.incentives) total += num(incentiveById(id)?.daily);
    return r2(total * scaleOf(state));
  }

  // Yaş yapısı: ortanca yaş ve doğurganlığın başlangıçtan farkından.
  // 0.0.0-a48 — Ö48: yaşlı payı doğurganlığa da bağlı (bileşim). Daha çok
  // doğum toplam nüfusu büyütür, yaşlıların payı `(100 − genç) / (100 −
  // genç₀)` oranında küçülür. Eskiden teşviki onaylayan ile reddeden 3 yılda
  // aynı yaşlı payında bitiyordu. Başta çarpan 1. `fertDelta`: öngörü için
  // doğurganlığa eklenecek varsayımsal katkı (state değişmez).
  function sharesOf(state, s, fertDelta = 0) {
    const b = baseOf(state.countryId);
    const young = clamp(
      b.young +
        (s.fertility + fertDelta - b.fertility) * 6 -
        (s.median - b.median) * 0.4,
      5,
      45,
    );
    const elder = clamp(
      (b.elder + (s.median - b.median) * 0.9) *
        ((100 - young) / (100 - b.young)),
      2,
      45,
    );
    return { young, elder };
  }
  function shares(state) {
    const sh = sharesOf(state, ensure(state));
    return { young: r2(sh.young), elder: r2(sh.elder) };
  }

  // 0.0.0-a48 — Ö48 (madde 81, V9): genç payı asker havuzunu belirler.
  // `havuz = 1 + 2 × (genç − genç₀) / genç₀`, 0,85–1,25 arası; kara tavanı
  // gerçek ordu × 1,3 × havuz (worldMil.capShare). Hava ve deniz insan
  // gücüne daha az bağlı: etki yarı. 1. günde havuz 1 (tavan eskisi gibi
  // %130). Genç payı 3 yılda ±1 puan oynuyor; 2 kat eğimle teşvikli ve
  // teşviksiz oyunun kara tavanı 3 yılda ~0,15–0,20 ayrışıyor.
  const POOL = {
    gain: 2,
    min: 0.85,
    max: 1.25,
    weight: { ground: 1, air: 0.5, navy: 0.5 },
  };
  function poolOf(state, young, branch) {
    const b = baseOf(state.countryId);
    const raw = clamp(
      1 + (POOL.gain * (young - b.young)) / b.young,
      POOL.min,
      POOL.max,
    );
    const w = POOL.weight[branch] ?? POOL.weight.ground;
    return 1 + (raw - 1) * w;
  }
  // Kayıtta toplum yoksa (eski ya da yarım state) 1: state'e yazmaz.
  function recruitFactor(state, branch = "ground") {
    if (!isRecord(state) || !isRecord(state.society)) return 1;
    const v = poolOf(state, sharesOf(state, state.society).young, branch);
    return Number.isFinite(v) ? v : 1;
  }

  // 0.0.0-a48 — Ö48: yaşlı payı emeklilik giderini gelire oranla belirler.
  // Oran = (yaşlı − yaşlı₀) × %1,5, %0–%10; günlük gider = oran × fiyat
  // tabanının günlük geliri × fiyat ölçeği (ölçek ≥ 1 iken brüt gelirin
  // `oran` kadarı). Başlangıçtaki yaşlı payı ekonominin içinde sayılır.
  // Eskiden eğim puan başına ~%1'di (0,6 × ölçek ham birim).
  const PENSION = { perPoint: 0.015, max: 0.1 };
  function pensionRate(state, elder) {
    const b = baseOf(state.countryId);
    return clamp((elder - b.elder) * PENSION.perPoint, 0, PENSION.max);
  }
  function pensionShare(state) {
    return r3(pensionRate(state, sharesOf(state, ensure(state)).elder) * 100);
  }
  function pensionBase() {
    return num(data.config?.PRICE_BASE_INCOME, 60);
  }
  // Yaşlanmanın emeklilik gideri (günlük, oyun birimi).
  function pensionLoad(state) {
    const rate = pensionRate(state, sharesOf(state, ensure(state)).elder);
    return r2(rate * pensionBase() * scaleOf(state));
  }

  // 0.0.0-a48 — öneri kartında öngörü: teşvikin doğurganlık katkısı tam
  // yerleşince (bugünkü ortanca yaşla) genç payı, kara tavanı ve emeklilik
  // oranı ne kadar değişir. Yerleşme ~1–2 yıl (doğurganlık günde %0,4 kayar).
  function incentiveOutlook(state, id) {
    const inc = incentiveById(id);
    const s = ensure(state);
    if (!inc || !s) return null;
    const now = sharesOf(state, s);
    const then = sharesOf(state, s, num(inc.boost));
    const base = num(data.worldMil?.RECRUIT_CAP_SHARE, 1.3);
    const cap = (y) => base * poolOf(state, y, "ground") * 100;
    return {
      young: r2(then.young - now.young),
      cap: r2(cap(then.young) - cap(now.young)),
      pension: r2(
        (pensionRate(state, now.elder) - pensionRate(state, then.elder)) * 100,
      ),
    };
  }

  // Ticaret ortaklarının istikrarı ihracata yansır: ortalama 50 → 1.
  function partnerFactor(state) {
    const partners = (state.rivals ?? []).filter((r) =>
      state.diplomacy?.some((d) => d.countryId === r.id && d.trade),
    );
    if (!partners.length) return 1;
    let sum = 0;
    for (const r of partners) sum += clamp(num(r.stability, 50), 0, 100);
    const avg = sum / partners.length;
    return r3(clamp(0.92 + (avg / 100) * 0.16, 0.92, 1.08));
  }

  // ------------------------------------------------------------ TEŞVİK
  function maybePropose(state, out) {
    const s = ensure(state);
    const day = num(state.day, 1);
    if (s.proposal) {
      if (day >= s.proposal.until) {
        out.events.push({ kind: "proposalLapsed", id: s.proposal.id });
        note(state, "lapsed", { id: s.proposal.id });
        // Karar verilmeyen öneri sıranın sonuna geçer.
        // 0.24.0 — sıranın gerçekten sonuna taşınır (eskiden listedeyse
        // yerinde kalıyordu ve hep "Doğum yardımı" geri geliyordu).
        s.rejected = s.rejected.filter((x) => x !== s.proposal.id);
        s.rejected.push(s.proposal.id);
        s.proposal = null;
      }
      return;
    }
    if (day < PROPOSAL.firstDay) return;
    if (day - s.lastProposalDay < PROPOSAL.every) return;
    if (s.fertility >= PROPOSAL.below) return;
    // Önce hiç reddedilmemiş, sonra reddedilmiş teşvik önerilir.
    const open = INCENTIVES.filter((x) => !s.incentives.includes(x.id));
    if (!open.length) return;
    const fresh = open.filter((x) => !s.rejected.includes(x.id));
    // Hepsi reddedildiyse en uzun süredir beklemeyen değil, en eski
    // reddedilen gelir: üç teşvik sırayla döner.
    const oldest = s.rejected
      .map((id) => open.find((x) => x.id === id))
      .find(Boolean);
    const choice = fresh.length ? fresh[0] : (oldest ?? open[0]);
    s.proposal = { id: choice.id, day, until: day + PROPOSAL.lasts };
    s.lastProposalDay = day;
    out.events.push({ kind: "proposal", id: choice.id });
  }

  function approveIncentive(state) {
    const s = ensure(state);
    if (!s?.proposal) return { ok: false, error: "none" };
    if (state.ended) return { ok: false, error: "ended" };
    const inc = incentiveById(s.proposal.id);
    const cost = costOf(state, inc);
    if (!(num(state.money) >= cost.upfront))
      return { ok: false, error: "money", cost: cost.upfront, incentive: inc };
    state.money = r2(num(state.money) - cost.upfront);
    if (cost.upfront > 0)
      data.centralBank?.record?.(state, "tesvik", -cost.upfront);
    if (inc.stability)
      state.stability = clamp(num(state.stability, 50) + inc.stability, 0, 100);
    s.incentives.push(inc.id);
    s.rejected = s.rejected.filter((x) => x !== inc.id);
    s.proposal = null;
    note(state, "approved", { id: inc.id });
    return { ok: true, incentive: inc, cost: cost.upfront, daily: cost.daily };
  }

  function rejectIncentive(state) {
    const s = ensure(state);
    if (!s?.proposal) return { ok: false, error: "none" };
    const inc = incentiveById(s.proposal.id);
    s.rejected = s.rejected.filter((x) => x !== inc.id);
    s.rejected.push(inc.id);
    s.proposal = null;
    note(state, "rejected", { id: inc.id });
    return { ok: true, incentive: inc };
  }

  function cancelIncentive(state, id) {
    const s = ensure(state);
    if (!s?.incentives.includes(id)) return { ok: false, error: "none" };
    s.incentives = s.incentives.filter((x) => x !== id);
    state.stability = clamp(num(state.stability, 50) - 2, 0, 100);
    note(state, "cancelled", { id });
    return { ok: true, incentive: incentiveById(id) };
  }

  // ------------------------------------------------------------ YARDIM
  function rivalByAny(state, idOrIso) {
    if (!idOrIso) return null;
    return (
      (state.rivals ?? []).find(
        (r) => r.id === idOrIso || data.war?.isoFor?.(r.id) === idOrIso,
      ) ?? null
    );
  }

  function relationOf(state, rid) {
    return state.diplomacy?.find((d) => d.countryId === rid) ?? null;
  }

  function countryName(state, rid) {
    const r = (state.rivals ?? []).find((x) => x.id === rid);
    return r?.name ?? r?.shortName ?? rid;
  }

  function addRequest(state, req, out) {
    const s = ensure(state);
    if (s.requests.length >= AID.maxOpen) return null;
    if (s.requests.some((r) => r.from === req.from && r.kind === req.kind))
      return null;
    const day = num(state.day, 1);
    const full = {
      id: `yardim-${day}-${req.from}-${req.kind}`,
      day,
      until: day + AID.expire,
      place: "",
      ...req,
    };
    s.requests.push(full);
    out?.events.push({
      kind: "request",
      req: full,
      name: countryName(state, full.from),
    });
    return full;
  }

  // Afet modülünden: yabancı bir afet bir rakibi vurduysa yardım ister.
  function onDisaster(state, report) {
    if (!isRecord(state) || !isRecord(report) || report.domestic) return null;
    const rival =
      rivalByAny(state, report.countryId) ?? rivalByAny(state, report.iso);
    if (!rival || rival.id === state.countryId) return null;
    const out = { events: [] };
    const amount = Math.round(
      clamp(num(report.damage) * 0.1, AID.disasterMin, AID.disasterMax),
    );
    addRequest(
      state,
      {
        from: rival.id,
        kind: "afet",
        amount,
        place: typeof report.city === "string" ? report.city : "",
      },
      out,
    );
    return out.events[0] ?? null;
  }

  function helpRequest(state, reqId) {
    const s = ensure(state);
    const req = s?.requests.find((r) => r.id === reqId);
    if (!req) return { ok: false, error: "none" };
    if (state.ended) return { ok: false, error: "ended" };
    if (req.kind === "afet") {
      if (!(num(state.money) >= req.amount))
        return { ok: false, error: "money", cost: req.amount };
      state.money = r2(num(state.money) - req.amount);
      data.centralBank?.record?.(state, "yardim", -req.amount);
    } else {
      if (!(num(state.food) >= req.amount))
        return { ok: false, error: "food", cost: req.amount };
      state.food = Math.max(0, num(state.food) - req.amount);
    }
    const rel = relationOf(state, req.from);
    const gain = AID.helpRelation[req.kind];
    if (rel) rel.relation = clamp(num(rel.relation) + gain, 0, 100);
    const rival = (state.rivals ?? []).find((r) => r.id === req.from);
    if (rival) rival.stability = clamp(num(rival.stability, 50) + 3, 0, 100);
    s.requests = s.requests.filter((r) => r.id !== reqId);
    note(state, "helped", { from: req.from, kind: req.kind });
    postNews(state, req, "helped");
    return { ok: true, req, gain, name: countryName(state, req.from) };
  }

  function declineRequest(state, reqId) {
    const s = ensure(state);
    const req = s?.requests.find((r) => r.id === reqId);
    if (!req) return { ok: false, error: "none" };
    const rel = relationOf(state, req.from);
    if (rel)
      rel.relation = Math.max(0, num(rel.relation) - AID.declineRelation);
    s.requests = s.requests.filter((r) => r.id !== reqId);
    note(state, "declined", { from: req.from, kind: req.kind });
    return { ok: true, req, name: countryName(state, req.from) };
  }

  // Oyuncu yardım ister: gıda (gıda azsa) ya da afet (yerel afetten sonra).
  function needOf(state, kind) {
    if (kind === "gida") return num(state.food, 999) < 150;
    if (kind === "afet") {
      const day = num(state.day, 1);
      return Boolean(
        state.disaster?.active ||
        (state.disaster?.reports ?? []).some(
          (r) => r?.domestic && day - num(r.day, -999) <= 30,
        ),
      );
    }
    return false;
  }

  function askAid(state, kind, rng) {
    const s = ensure(state);
    if (!s) return { ok: false, error: "state" };
    if (kind !== "gida" && kind !== "afet") return { ok: false, error: "kind" };
    if (state.ended) return { ok: false, error: "ended" };
    const day = num(state.day, 1);
    if (day - s.lastAskDay < AID.askCooldown)
      return {
        ok: false,
        error: "cooldown",
        left: AID.askCooldown - (day - s.lastAskDay),
      };
    if (!needOf(state, kind)) return { ok: false, error: "noNeed" };
    s.lastAskDay = day;
    const rnd = typeof rng === "function" ? rng : dayRng(state);
    const candidates = (state.rivals ?? [])
      .filter((r) => r.id !== state.countryId)
      .map((r) => ({ r, rel: num(relationOf(state, r.id)?.relation, 50) }))
      .filter((x) => x.rel >= AID.askMinRelation)
      .sort((a, b) => b.rel - a.rel);
    for (const { r, rel } of candidates) {
      const p =
        0.3 +
        (rel - AID.askMinRelation) / 100 +
        (r.personality === "diplomatic" ? 0.2 : 0);
      if (!(rnd() < p)) continue;
      const relation = relationOf(state, r.id);
      if (relation) relation.relation = Math.max(0, num(relation.relation) - 2);
      let amount;
      if (kind === "afet") {
        amount = Math.round(150 + rnd() * 100);
        state.money = r2(num(state.money) + amount);
        data.centralBank?.record?.(state, "yardim", amount);
      } else {
        amount = 60;
        state.food = Math.min(999, num(state.food) + amount);
      }
      note(state, "received", { from: r.id, kind, amount });
      return {
        ok: true,
        kind,
        from: r.id,
        name: countryName(state, r.id),
        amount,
      };
    }
    note(state, "refused", { kind });
    return { ok: false, error: "nobody" };
  }

  function postNews(state, req, what) {
    if (!Array.isArray(state.news)) state.news = [];
    const day = num(state.day, 1);
    const name = countryName(state, req.from);
    const me =
      state.countryName ??
      (data.countries ?? []).find((c) => c.id === state.countryId)?.shortName ??
      state.countryId;
    const en = lang() === "en";
    const kindText =
      req.kind === "afet"
        ? en
          ? "disaster aid"
          : "afet yardımı"
        : en
          ? "food aid"
          : "gıda yardımı";
    const text =
      what === "helped"
        ? en
          ? `${me} sent ${kindText} to ${name}.`
          : `${me}, ${name} yönetimine ${kindText} gönderdi.`
        : en
          ? `${name} asked for ${kindText}.`
          : `${name} ${kindText} istedi.`;
    state.news.unshift({
      id: `n-toplum-${day}-${req.from}-${what}`,
      category: "diplomasi",
      icon: req.kind === "afet" ? "🆘" : "🌾",
      day,
      countryId: req.from,
      countryName: name,
      text,
    });
    state.news = state.news.slice(0, 60);
  }

  function tickRequests(state, rng, out) {
    const s = ensure(state);
    const day = num(state.day, 1);
    // Süresi dolan istekler: ilişki biraz düşer.
    for (const req of [...s.requests]) {
      if (day < req.until) continue;
      const rel = relationOf(state, req.from);
      if (rel) rel.relation = Math.max(0, num(rel.relation) - 1);
      s.requests = s.requests.filter((r) => r.id !== req.id);
      out.events.push({
        kind: "requestExpired",
        req,
        name: countryName(state, req.from),
      });
    }
    // Yeni gıda yardımı istekleri.
    for (const rival of state.rivals ?? []) {
      if (!rival?.id || rival.id === state.countryId) continue;
      const p =
        num(rival.stability, 50) < 45 ? AID.requestFoodLow : AID.requestFood;
      if (!(rng() < p)) continue;
      const req = addRequest(
        state,
        { from: rival.id, kind: "gida", amount: AID.foodQty },
        out,
      );
      if (req) postNews(state, req, "asked");
    }
  }

  // ------------------------------------------------------------ GREV
  function tickStrike(state, rng, out) {
    const s = ensure(state);
    const day = num(state.day, 1);
    if (day - s.lastStrikeDay < STRIKE.cooldown) return;
    const u = unemployment(state);
    if (u.rate === null) return;
    const threshold = Math.max(STRIKE.minRate, num(u.base) + STRIKE.overBase);
    if (u.rate < threshold) return;
    if (!(rng() < STRIKE.chance)) return;
    s.lastStrikeDay = day;
    const loss = r2(Math.min(num(state.money), 30 + rng() * 30));
    state.money = r2(num(state.money) - loss);
    data.centralBank?.record?.(state, "olaylar", -loss);
    state.stability = clamp(num(state.stability, 50) - 2, 0, 100);
    note(state, "strike", { rate: u.rate });
    out.events.push({ kind: "strike", rate: u.rate, loss });
  }

  // ------------------------------------------------------------ GÜNLÜK
  function tickDaily(state, rng) {
    if (!isRecord(state) || state.ended) return null;
    const s = ensure(state);
    const b = baseOf(state.countryId);
    const rnd = typeof rng === "function" ? rng : dayRng(state);
    const out = { events: [], cost: 0, pension: 0, welfare: 0 };
    const w = welfare(state);
    out.welfare = w;
    const atWar = Boolean(data.army?.atWar?.(state));
    // Doğurganlık ve yaşam süresi refaha doğru yavaşça kayar.
    const fTarget = clamp(
      b.fertility * (0.88 + (w / 100) * 0.24) +
        incentiveBoost(state) -
        (atWar ? 0.05 : 0),
      0.7,
      5,
    );
    s.fertility = r3(s.fertility + (fTarget - s.fertility) * 0.004);
    const lTarget = b.life + (w - 60) * 0.06 - (atWar ? 0.5 : 0);
    s.life = r3(s.life + (lTarget - s.life) * 0.003);
    // Ortanca yaş: doğurganlık yenilenme düzeyinin altındaysa ve yaşam
    // uzadıkça yükselir (yıllık değişim / 365).
    const yearly =
      0.12 + 0.3 * (REPLACEMENT - s.fertility) + 0.05 * (s.life - b.life);
    s.median = r3(clamp(s.median + yearly / 365, 15, 65));
    // Teşviklerin günlük bedeli ve yaşlanmanın sosyal güvenlik yükü.
    const daily = incentiveDaily(state);
    if (daily > 0) {
      const paid = Math.min(daily, Math.max(0, num(state.money)));
      state.money = r2(num(state.money) - paid);
      if (paid > 0) data.centralBank?.record?.(state, "tesvik", -paid);
      out.cost = r2(paid);
    }
    const pension = pensionLoad(state);
    if (pension > 0) {
      const paid = Math.min(pension, Math.max(0, num(state.money)));
      state.money = r2(num(state.money) - paid);
      if (paid > 0) data.centralBank?.record?.(state, "sosyal", -paid);
      out.pension = r2(paid);
    }
    // Süren teşvikler 30 günde bir istikrar verir.
    const day = num(state.day, 1);
    if (s.incentives.length && day % INCENTIVE_STABILITY.every === 0) {
      const gain = incentiveStability(state);
      state.stability = clamp(num(state.stability, 50) + gain, 0, 100);
      out.stability = gain;
    }
    // Senin istikrarın ticaret ortaklarına yansır.
    const mine = clamp(num(state.stability, 50), 0, 100);
    for (const r of state.rivals ?? []) {
      if (!state.diplomacy?.some((d) => d.countryId === r.id && d.trade))
        continue;
      r.stability = clamp(
        num(r.stability, 50) + ((mine - 50) / 50) * 0.04,
        0,
        100,
      );
    }
    maybePropose(state, out);
    tickRequests(state, rnd, out);
    tickStrike(state, rnd, out);
    return out;
  }

  // ------------------------------------------------------------ GÖRÜNÜM
  function snapshot(state) {
    if (!isRecord(state)) return null;
    const s = ensure(state);
    const b = baseOf(state.countryId);
    const sh = shares(state);
    const u = unemployment(state);
    const day = num(state.day, 1);
    const incView = (inc) => ({
      id: inc.id,
      icon: inc.icon,
      name: pick(inc.name),
      ref: pick(inc.ref),
      ...costOf(state, inc),
      boost: inc.boost,
      stability: inc.stability ?? 0,
    });
    return {
      median: r2(s.median),
      fertility: r2(s.fertility),
      life: r2(s.life),
      base: { ...b },
      young: sh.young,
      elder: sh.elder,
      unemployment: u.rate,
      welfare: welfare(state),
      pension: pensionLoad(state),
      // 0.0.0-a48 — Ö48: emeklilik oranı (gelirin %'si) ve kara asker
      // tavanı katsayısı (gerçek ordu ×; başta 1,3).
      pensionShare: pensionShare(state),
      pool: {
        ground: r3(
          num(data.worldMil?.RECRUIT_CAP_SHARE, 1.3) *
            recruitFactor(state, "ground"),
        ),
        base: num(data.worldMil?.RECRUIT_CAP_SHARE, 1.3),
      },
      incentiveDaily: incentiveDaily(state),
      incentiveStability: incentiveStability(state),
      incentiveGain: INCENTIVE_STABILITY.gain,
      partnerFactor: partnerFactor(state),
      proposal: s.proposal
        ? {
            ...incView(incentiveById(s.proposal.id)),
            left: Math.max(0, s.proposal.until - day),
            outlook: incentiveOutlook(state, s.proposal.id),
          }
        : null,
      incentives: s.incentives.map((id) => incView(incentiveById(id))),
      requests: s.requests.map((r) => ({
        ...r,
        name: countryName(state, r.from),
        left: Math.max(0, r.until - day),
      })),
      askLeft: Math.max(0, AID.askCooldown - (day - s.lastAskDay)),
      need: { gida: needOf(state, "gida"), afet: needOf(state, "afet") },
    };
  }

  // Nüfus artık sabit değil: başlangıç nüfusu yıllık artış hızıyla büyür
  // ya da küçülür. Yıllık hızlar yaklaşık son değerlerdir (Dünya Bankası
  // ve ulusal istatistik kurumları, 2024 civarı; oyun için yuvarlandı).
  // Doğurganlık başlangıçtan saparsa (teşvikler, kriz) hız da her 0,1
  // çocuk için 0,1 puan kayar.
  const POP_GROWTH = {
    turkiye: 0.3,
    abd: 0.5,
    almanya: 0.0,
    brezilya: 0.4,
    hindistan: 0.9,
    japonya: -0.4,
  };
  function parsePopulation(text) {
    const m = String(text ?? "").match(/([\d.,]+)\s*(milyar|milyon)/i);
    if (!m) return null;
    const n = Number(m[1].replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(n)) return null;
    return m[2].toLowerCase() === "milyar" ? n * 1000 : n;
  }
  // Bugünkü nüfus (milyon kişi); veri yoksa null.
  function populationNow(state) {
    const country = (data.countries ?? []).find(
      (c) => c.id === state?.countryId,
    );
    const start = parsePopulation(country?.population);
    if (start === null) return null;
    const b = BASE[state.countryId];
    const fert = num(state.society?.fertility, b?.fertility ?? 0);
    const rate =
      num(POP_GROWTH[state.countryId], 0) + (b ? (fert - b.fertility) * 1 : 0);
    const years = Math.max(0, num(state.day, 1) - 1) / 365;
    return start * Math.pow(1 + rate / 100, years);
  }
  function formatPopulation(millions, lang = "tr") {
    if (!Number.isFinite(millions)) return "—";
    const locale = lang === "en" ? "en-US" : "tr-TR";
    if (millions >= 1000) {
      const v = (millions / 1000).toLocaleString(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      return lang === "en" ? `${v} billion` : `${v} milyar`;
    }
    const v = millions.toLocaleString(locale, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return lang === "en" ? `${v} million` : `${v} milyon`;
  }

  data.society = {
    POP_GROWTH,
    populationNow,
    formatPopulation,
    BASE,
    INCENTIVES,
    PROPOSAL,
    AID,
    STRIKE,
    REPLACEMENT,
    normalizeState,
    ensure,
    welfare,
    shares,
    pensionLoad,
    pensionShare,
    PENSION,
    POOL,
    recruitFactor,
    incentiveOutlook,
    partnerFactor,
    unemployment,
    incentiveById,
    costOf,
    incentiveStability,
    INCENTIVE_STABILITY,
    approveIncentive,
    rejectIncentive,
    cancelIncentive,
    onDisaster,
    addRequest,
    helpRequest,
    declineRequest,
    askAid,
    needOf,
    tickDaily,
    snapshot,
  };
})(globalThis);
