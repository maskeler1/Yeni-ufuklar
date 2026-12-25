"use strict";

// FAZ C9 — Doğal afetler:10 tür, ayrı rapor (ülke/şehir/ölüm/hasar/
// yeniden yapılanma), oyuncu yardım gönderir, bakanlıklar birlikte çalışır.
//
// Akış:
//   advance(state, rng)      → yeni afet üretir; rapor `state.disaster.reports`
//   tickDaily(state, rng)    → yeniden yapılanma sayacı ilerler
//   sendAid(state, opts)     → oyuncu yardımı (approved:true şartı)
//   normalizeState(state)    → eski kayıt onarımı
//
// Yerel afette `ministerResponse()` ilgili bakanların performansını birleştirir:
// yüksek uyum + yetenek → ölüm/hasar azalır, yeniden yapılanma kısalır.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const TRIGGER_DAY = 6;
  // 0.47.0 — afet seyrekleşti: 10 yılda 40–56 afet penceresi çıkıyordu
  // (Almanya'da "Çığ · Bavyera" 17 kez). Bekleme 9 günden 30 güne, günlük
  // ihtimal %5,5'ten %3,5'e; aynı afet türü üst üste gelmez.
  const CHANCE = 0.035;
  const COOLDOWN = 30;
  const REPORT_LIMIT = 30;
  const AID_COST = 150;
  const AID_COOLDOWN = 20;
  const FOREIGN_AID_RELATION = 14;

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const r0 = (value) => Math.round(value);

  // -------------------------------------------------------------10 AFET TÜRÜ
  // base: {deaths, damage} → şiddet (1-3) ile ölçeklenir.
  // ministries: afete müdahalede görevli bakanlık domainleri (birlikte çalışır).
  const TYPES = [
    {
      id: "deprem",
      icon: "🌍",
      get title() {
        return data.i18n?.getLang?.() === "en"
          ? "Major Earthquake"
          : "Büyük Deprem";
      },
      base: { deaths: 900, damage: 420 },
      ministries: ["order", "health", "transport"],
      reconstruction: 22,
    },
    {
      id: "tsunami",
      icon: "🌊",
      get title() {
        return data.i18n?.getLang?.() === "en" ? "Tsunami" : "Tsunami";
      },
      base: { deaths: 700, damage: 380 },
      ministries: ["transport", "order", "health"],
      reconstruction: 18,
    },
    {
      id: "sel",
      icon: "🌧",
      get title() {
        return data.i18n?.getLang?.() === "en"
          ? "Severe Flood"
          : "Şiddetli Sel";
      },
      base: { deaths: 380, damage: 260 },
      ministries: ["transport", "agriculture", "order"],
      reconstruction: 14,
    },
    {
      id: "kuraklik",
      icon: "☀️",
      get title() {
        return data.i18n?.getLang?.() === "en"
          ? "Long Drought"
          : "Uzun Süreli Kuraklık";
      },
      base: { deaths: 210, damage: 300 },
      ministries: ["agriculture", "treasury", "energy"],
      reconstruction: 30,
    },
    {
      id: "orman",
      icon: "🔥",
      get title() {
        return data.i18n?.getLang?.() === "en"
          ? "Forest Fire"
          : "Orman Yangını";
      },
      base: { deaths: 160, damage: 220 },
      ministries: ["order", "transport", "agriculture"],
      reconstruction: 12,
    },
    {
      id: "firtina",
      icon: "🌀",
      get title() {
        return data.i18n?.getLang?.() === "en"
          ? "Hurricane / Severe Storm"
          : "Kasırga / Şiddetli Fırtına";
      },
      base: { deaths: 460, damage: 330 },
      ministries: ["transport", "energy", "order"],
      reconstruction: 16,
    },
    {
      id: "volkan",
      icon: "🌋",
      get title() {
        return data.i18n?.getLang?.() === "en"
          ? "Volcanic Eruption"
          : "Volkanik Patlama";
      },
      base: { deaths: 540, damage: 350 },
      ministries: ["order", "health", "transport"],
      reconstruction: 25,
    },
    {
      id: "salgin",
      icon: "🦠",
      get title() {
        return data.i18n?.getLang?.() === "en" ? "Epidemic" : "Salgın Hastalık";
      },
      base: { deaths: 620, damage: 240 },
      ministries: ["health", "education", "treasury"],
      reconstruction: 20,
    },
    {
      id: "cig",
      icon: "❄️",
      get title() {
        return data.i18n?.getLang?.() === "en"
          ? "Avalanche / Glacier Collapse"
          : "Çığ / Buzul Çökmesi";
      },
      base: { deaths: 240, damage: 170 },
      ministries: ["transport", "order", "health"],
      reconstruction: 10,
    },
    {
      id: "asteroit",
      icon: "☄️",
      get title() {
        return data.i18n?.getLang?.() === "en"
          ? "Meteor Strike"
          : "Meteor Çarpması";
      },
      base: { deaths: 800, damage: 520 },
      ministries: ["order", "health", "energy", "transport"],
      reconstruction: 35,
    },
  ];

  // ------------------------------------------------------ BAKANLIKLAR BİRLİKTE
  // İlgili bakanlıkların atanan üyelerinin uyum + yetenek ortalaması →
  //0..1 müdahale kalitesi.0 = bakan yok (tam hasar),1 = kusursuz ekip.
  function ministerResponse(state) {
    const ministers = data.ministers;
    if (!ministers || !isRecord(state)) return { score: 0.35, appointed: 0 };
    let list;
    try {
      list = ministers.cabinet(state);
    } catch {
      return { score: 0.35, appointed: 0 };
    }
    if (!Array.isArray(list) || !list.length)
      return { score: 0.35, appointed: 0 };
    const byDomain = new Map();
    for (const entry of list) {
      if (entry?.ministry?.domain && entry.candidate) {
        byDomain.set(entry.ministry.domain, entry.candidate);
      }
    }
    return { byDomain, score: 0.35, appointed: byDomain.size };
  }

  // Türün bakanlıkları için müdahale puanı (0..1).
  function responseFor(state, type) {
    const { byDomain } = ministerResponse(state);
    if (!byDomain || !byDomain.size) return { score: 0.3, appointed: 0 };
    let sum = 0;
    let n = 0;
    for (const domain of type.ministries) {
      const c = byDomain.get(domain);
      if (!c) continue;
      const fit = data.ministers.fitScore
        ? data.ministers.fitScore(c, domainOfMinistry(domain))
        : 50;
      const ability = Number.isFinite(c.ability) ? c.ability : 50;
      sum += clamp(fit * 0.5 + ability * 0.5, 0, 100);
      n += 1;
    }
    if (!n) return { score: 0.3, appointed: 0 };
    return { score: clamp(sum / n / 100, 0, 1), appointed: n };
  }

  function domainOfMinistry(domain) {
    const m = data.ministers?.MINISTRIES?.find((x) => x.domain === domain);
    return m?.id ?? domain;
  }

  // ------------------------------------------------------------------- ŞEHİR
  function cityFor(state, countryId, typeId, rng = Math.random) {
    if (countryId === state.countryId) {
      // 2. aşama: gerçek il/eyalet (yoksa eski bölge adı).
      const raw =
        data.seasons?.placeFor?.(state, countryId, typeId, rng) ??
        data.seasons?.anyPlaceFor?.(state, countryId, rng);
      // 0.33.0 — İngilizce modda yer adı İngilizce yazılır.
      const place = data.i18n?.placeName
        ? data.i18n.placeName(raw, langOf(state))
        : raw;
      if (place) return place;
      const regions = Array.isArray(data.regions) ? data.regions : [];
      const idx = Math.floor(Math.random() * Math.max(1, regions.length));
      return regions[idx]?.name ?? "Başkent bölgesi";
    }
    const list = data.world?.COUNTRIES;
    const c = Array.isArray(list)
      ? list.find((x) => x?.id === countryId)
      : list?.[countryId];
    // 0.24.0 — dünya verisindeki başkent adları İngilizce (Copenhagen,
    // Warsaw…); Türkçe oyunda yabancı afet "başkent çevresi" diye yazılır,
    // ülke adı zaten raporda Türkçe durur.
    if (langOf(state) !== "en") return "Başkent çevresi";
    return c?.capital ?? c?.name ?? countryId;
  }

  function countryNameOf(countryId, lang) {
    if (!countryId) return "";
    // 1) Slug listesi (data.countries — oynanabilir/rakip ülkeler).
    const slug = data.countries?.find?.((x) => x.id === countryId);
    if (slug) return slug.shortName ?? slug.name ?? countryId;
    // 2) slug → ISO3 → dünya listesi (COUNTRIES bir dizi, anahtarı ISO3).
    const iso =
      data.war?.isoFor?.(countryId) ??
      (/^[A-Z]{3}$/.test(countryId) ? countryId : null);
    const c = iso ? data.world?.COUNTRIES?.find?.((x) => x.id === iso) : null;
    if (c)
      return lang === "en"
        ? (c.shortName ?? c.name ?? countryId)
        : (c.nameTR ?? c.name ?? countryId);
    return countryId;
  }

  // ------------------------------------------------------------------ TETİK
  function advance(state, rng = Math.random) {
    if (!isRecord(state) || state.ended) return null;
    normalizeState(state);
    const day = Number.isFinite(state.day) ? state.day : 1;
    if (day < TRIGGER_DAY) return null;
    const last = state.disaster.lastDay;
    if (last > 0 && day - last < COOLDOWN) return null;
    if (rng() >= CHANCE) return null;

    // Zar sırası korunur: önce tür zarı, sonra ülke. Tür, seçilen ülkenin
    // coğrafyasına ve mevsimine uyan afetler arasından bu zarla seçilir
    // (2. aşama: Türkiye'de yanardağ, yazın çığ çıkmaz; göktaşı çok seyrek).
    const typeRoll = rng();
    // Ülke seçimi: %35 olasılıkla oyuncunun kendi ülkesi.
    const countryId = pickCountry(state, rng);
    const domestic = countryId === state.countryId;
    const allowed = TYPES.filter(
      (t) => data.seasons?.allowsDisaster?.(state, countryId, t.id) ?? true,
    );
    const fresh = allowed.filter((t) => t.id !== state.disaster.lastType);
    const pool = fresh.length ? fresh : allowed.length ? allowed : TYPES;
    const type = pickType(pool, typeRoll);
    const severity = 1 + Math.floor(rng() * 3); //1..3
    const response = domestic
      ? responseFor(state, type)
      : { score: 0.3, appointed: 0 };

    // Müdahale kalitesi ölüm ve hasarı azaltır (0..1 → %0..%55 azalma).
    const relief = 1 - response.score * 0.55;
    const deaths = Math.max(
      1,
      r0(type.base.deaths * severity * relief * (0.7 + rng() * 0.6)),
    );
    const damage = Math.max(
      20,
      r0(type.base.damage * severity * relief * (0.7 + rng() * 0.6)),
    );
    const reconstructionDays = Math.max(
      4,
      r0(type.reconstruction * severity * (1 - response.score * 0.4)),
    );
    const city = cityFor(state, countryId, type.id, rng);

    const report = {
      type: type.id,
      icon: type.icon,
      title: type.title,
      countryId,
      countryName: countryNameOf(countryId, langOf(state)),
      city,
      severity,
      deaths,
      damage,
      reconstructionDays,
      domestic,
      ministries: [...type.ministries],
      responseScore: r0(response.score * 100),
      appointed: response.appointed,
      day,
    };

    state.disaster.lastDay = day;
    state.disaster.lastType = type.id;
    state.disaster.reports.unshift(report);
    state.disaster.reports = state.disaster.reports.slice(0, REPORT_LIMIT);
    state.disaster.aidSent = state.disaster.aidSent ?? {};

    if (domestic) {
      // Yerel afet: hasar hazineyi vurur, istikrar düşer; yeniden yapılanma başlar.
      state.money = Math.max(0, (state.money ?? 0) - damage);
      const stabilityHit = Math.min(14, r0(severity * 4));
      state.stability = clamp(
        (Number.isFinite(state.stability) ? state.stability : 50) -
          stabilityHit,
        0,
        100,
      );
      state.disaster.active = {
        type: type.id,
        day,
        city,
        deaths,
        damage,
        reconstructionDays,
        left: reconstructionDays,
        // 0.46.0 — yeniden yapılanma en çok kaybedilen istikrarı geri
        // verir (eskiden her gün +1 veriyordu; afet sonunda ülke afetten
        // öncekinden daha istikrarlı çıkıyordu).
        recover: stabilityHit,
      };
    } else {
      state.disaster.active = null;
    }
    return report;
  }

  // Göktaşı çok seyrek; deprem, tsunami ve yanardağ hava kaynaklı
  // afetlerden daha seyrek seçilir.
  const TYPE_WEIGHT = { asteroit: 0.1, deprem: 0.4, tsunami: 0.4, volkan: 0.4 };
  function pickType(pool, roll) {
    let total = 0;
    for (const t of pool) total += TYPE_WEIGHT[t.id] ?? 1;
    let r = roll * total;
    for (const t of pool) {
      r -= TYPE_WEIGHT[t.id] ?? 1;
      if (r <= 0) return t;
    }
    return pool[pool.length - 1];
  }

  function pickCountry(state, rng) {
    // Dünya listesi bir dizidir; ülke kimliği ISO3 kodudur (eskiden dizi
    // sırası seçiliyordu ve haberde ülke adı yerine sayı çıkıyordu).
    const list = data.world?.COUNTRIES;
    const ids = Array.isArray(list)
      ? list.map((c) => c?.id).filter((id) => typeof id === "string")
      : Object.keys(list ?? {});
    if (!ids.length) return state.countryId;
    if (rng() < 0.35) return state.countryId;
    return ids[Math.floor(rng() * ids.length) % ids.length];
  }

  function langOf(state) {
    try {
      return data.i18n?.getLang?.() ?? "tr";
    } catch {
      return state?.lang ?? "tr";
    }
  }

  // ------------------------------------------------------ YENİDEN YAPILANMA
  function tickDaily(state, _rng = Math.random) {
    if (!isRecord(state) || state.ended) return null;
    normalizeState(state);
    const active = state.disaster.active;
    if (!active) return null;
    active.left = Math.max(0, (active.left ?? 0) - 1);
    // Yeniden yapılanma ilerledikçe istikrar yavaşça toparlanır.
    if ((active.recover ?? 0) > 0) {
      active.recover -= 1;
      state.stability = clamp(
        (Number.isFinite(state.stability) ? state.stability : 50) + 1,
        0,
        100,
      );
    }
    if (active.left <= 0) {
      const done = { ...active };
      state.disaster.active = null;
      state.disaster.reconstructed = (state.disaster.reconstructed ?? 0) + 1;
      return { reconstructed: true, report: done };
    }
    return { reconstructed: false, left: active.left, report: active };
  }

  // ------------------------------------------------------------- YARDIM
  // Yerel afet → afet yardım harcaması (hazine −, istikrar +).
  // Yabancı afet → diplomatik yardım (ilişki +, hazine −).
  // Onaysız çağrı hiçbir etki uygulamadan reddedilir.
  function sendAid(state, opts = {}) {
    if (opts.approved !== true) {
      return { ok: false, error: "not-approved", unauthorized: true };
    }
    normalizeState(state);
    if (state.ended) return { ok: false, error: "ended" };
    const report = state.disaster.lastReport ?? latestReport(state);
    if (!report) return { ok: false, error: "no-disaster" };
    const aidCost = data.config?.price
      ? data.config.price(state, AID_COST)
      : AID_COST;
    if ((state.money ?? 0) < aidCost)
      return { ok: false, error: "insufficient" };
    const day = Number.isFinite(state.day) ? state.day : 1;
    const sent = state.disaster.aidSent ?? (state.disaster.aidSent = {});
    const lastSent = sent[report.countryId];
    if (lastSent && day - lastSent < AID_COOLDOWN) {
      return {
        ok: false,
        error: "cooldown",
        remaining: AID_COOLDOWN - (day - lastSent),
      };
    }
    state.money = Math.max(0, (state.money ?? 0) - aidCost);
    sent[report.countryId] = day;

    if (report.domestic) {
      // Yerel yardım: hasarı kısmen telafi eder, istikrar toparlanır.
      const refund = Math.round(aidCost * 0.5);
      state.stability = clamp(
        (Number.isFinite(state.stability) ? state.stability : 50) + 5,
        0,
        100,
      );
      if (state.disaster.active) {
        state.disaster.active.left = Math.max(
          0,
          (state.disaster.active.left ?? 0) - 3,
        );
      }
      state.disaster.aidTotal = (state.disaster.aidTotal ?? 0) + aidCost;
      return {
        ok: true,
        domestic: true,
        amount: aidCost,
        refund,
        stabilityGain: 5,
        toast:
          langOf(state) === "en"
            ? "Local disaster aid sent: stability recovered."
            : "Yerel afet yardımı gönderildi: istikrar toparlandı.",
      };
    }
    // Yabancı yardım: ilişki kazancı (diplomasi modülü varsa).
    let gain = FOREIGN_AID_RELATION;
    const dip = data.diplomacy;
    if (dip && Array.isArray(state.diplomacy)) {
      const rel = state.diplomacy.find((d) => d.countryId === report.countryId);
      if (rel) {
        const before = rel.relation;
        rel.relation = clamp(rel.relation + FOREIGN_AID_RELATION, 0, 100);
        gain = rel.relation - before;
      }
    }
    state.disaster.aidTotal = (state.disaster.aidTotal ?? 0) + aidCost;
    return {
      ok: true,
      domestic: false,
      amount: aidCost,
      gain,
      countryId: report.countryId,
      countryName: report.countryName,
      toast: `${report.countryName} afetine ${data.currency?.format(state, aidCost) ?? aidCost} yardım gönderildi; +${gain} ilişki.`,
    };
  }

  function latestReport(state) {
    // state henüz kurulmamış olabilir (init/render) — null-güvenli.
    return isRecord(state) ? (state.disaster?.reports?.[0] ?? null) : null;
  }

  // ------------------------------------------------------------------ KAYIT
  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const src = isRecord(state.disaster) ? state.disaster : {};
    const reports = Array.isArray(src.reports)
      ? src.reports.filter(
          (r) =>
            isRecord(r) &&
            typeof r.type === "string" &&
            typeof r.countryId === "string",
        )
      : [];
    let active = null;
    if (isRecord(src.active) && TYPES.some((t) => t.id === src.active.type)) {
      active = {
        type: src.active.type,
        day: Number.isFinite(src.active.day)
          ? src.active.day
          : (state.day ?? 1),
        city: typeof src.active.city === "string" ? src.active.city : "—",
        deaths: Number.isFinite(src.active.deaths)
          ? Math.max(0, src.active.deaths)
          : 0,
        damage: Number.isFinite(src.active.damage)
          ? Math.max(0, src.active.damage)
          : 0,
        reconstructionDays: Number.isFinite(src.active.reconstructionDays)
          ? Math.max(1, src.active.reconstructionDays)
          : 1,
        left: Number.isFinite(src.active.left)
          ? Math.max(0, src.active.left)
          : 0,
        recover: Number.isFinite(src.active.recover)
          ? Math.max(0, Math.min(14, Math.round(src.active.recover)))
          : 3,
      };
    }
    const aidSent = {};
    if (isRecord(src.aidSent)) {
      for (const [k, v] of Object.entries(src.aidSent)) {
        if (typeof k === "string" && Number.isInteger(v) && v >= 0)
          aidSent[k] = v;
      }
    }
    state.disaster = {
      lastDay:
        Number.isInteger(src.lastDay) && src.lastDay >= 0 ? src.lastDay : 0,
      lastType: TYPES.some((t) => t.id === src.lastType) ? src.lastType : null,
      reconstructed:
        Number.isInteger(src.reconstructed) && src.reconstructed >= 0
          ? src.reconstructed
          : 0,
      aidTotal:
        Number.isFinite(src.aidTotal) && src.aidTotal >= 0 ? src.aidTotal : 0,
      reports: reports.slice(0, REPORT_LIMIT),
      aidSent,
      active,
    };
    return state;
  }

  data.disaster = {
    TRIGGER_DAY,
    CHANCE,
    COOLDOWN,
    REPORT_LIMIT,
    AID_COST,
    AID_COOLDOWN,
    FOREIGN_AID_RELATION,
    TYPES,
    responseFor,
    ministerResponse,
    advance,
    tickDaily,
    sendAid,
    latestReport,
    normalizeState,
  };
})(globalThis);
