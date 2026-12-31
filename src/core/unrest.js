"use strict";

// FAZ C8 — İsyan / Protesto:9 olay türü, gerçekçi sebep (oyun durumundan
// türetilir),6 çözüm seçeneği ve memnuniyete (hizip + istikrar) yansıma.
//
// Akış:
//   advance(state, rng)   → sebep ağırlığına göre isyan tetikler → active
//   tickDaily(state, rng) → çözülmezse günlük kötüleşme (istikrar −, hizip −)
//   resolve(state, id, rng) → çözümlerden biri uygulanır, active kapanır
//   normalizeState(state) → eski kayıt onarımı
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  // 0.36.0 — ilk 30 gün huzursuzluk çıkmaz (ilk ay öğretici, olaylar ve
  // grevlerle çok yoğundu).
  const TRIGGER_DAY = 30;
  const CHANCE_BASE = 0.05;
  const COOLDOWN = 12;
  const ESCALATION_DAYS = 7;
  const ESCALATION_STABILITY = -2;
  const ESCALATION_FACTION = -2;
  const SEVERITY_MIN = 1;
  const SEVERITY_MAX = 3;

  // Hizip kimlikleri — factions.js'e bağımlı olmamak için yerel liste
  // (factions.js yüklüyse o FACTIONS dizisi esas alınır).
  const FACTION_IDS = ["sanayiciler", "ciftciler", "ordu", "aydinlar"];
  const factionIds = () =>
    Array.isArray(data.factions?.FACTIONS) && data.factions.FACTIONS.length
      ? data.factions.FACTIONS.map((x) => x.id)
      : FACTION_IDS;

  // 0.28.0: isyan metinleri İngilizce modda İngilizce.
  const L = (tr, en) => (data.i18n?.getLang?.() === "en" ? en : tr);

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const r0 = (value) => Math.round(value);

  const rates = (state) =>
    isRecord(state.taxRates) ? state.taxRates : { kdv: 20, gelir: 20 };
  const faction = (state, id) => {
    const f = isRecord(state.factions) ? state.factions : {};
    return Number.isFinite(f[id]) ? f[id] : 50;
  };

  // ---------------------------------------------------------------- SEBEPLER
  // Her tür için ağırlık: sebep ne kadar acıvericiyse o kadar olası.
  // weight →0..1 (yüksek = daha olası). cause(state) → gerçekçi gerekçe.
  const TYPES = [
    {
      id: "grev",
      get title() {
        return L("İşçi Grevi", "Workers' Strike");
      },
      icon: "🏗",
      weight: (state) => clamp((45 - faction(state, "sanayiciler")) / 45, 0, 1),
      cause: (state) =>
        L(
          `Sanayi kesiminde memnuniyet ${r0(faction(state, "sanayiciler"))}/100; işçi talepleri karşılanmadı.`,
          `Industrial satisfaction ${r0(faction(state, "sanayiciler"))}/100; workers' demands were not met.`,
        ),
      get demands() {
        return L("Ücret zammı ve sendikal haklar", "Pay rise and union rights");
      },
    },
    {
      id: "gosteri",
      get title() {
        return L("Vergi Karşıtı Gösteri", "Anti-Tax Protest");
      },
      icon: "✊",
      weight: (state) => {
        const t = rates(state);
        const load = (Number(t.kdv) || 0) + (Number(t.gelir) || 0);
        return clamp((load - 40) / 60, 0, 1);
      },
      cause: (state) => {
        const t = rates(state);
        return L(
          `KDV %${r0(t.kdv ?? 0)} ve gelir vergisi %${r0(t.gelir ?? 0)} — yükü hafifletin çağrısı.`,
          `VAT ${r0(t.kdv ?? 0)}% and income tax ${r0(t.gelir ?? 0)}% — a call to ease the burden.`,
        );
      },
      get demands() {
        return L("Vergi indirimi", "Tax cut");
      },
    },
    {
      id: "gida",
      get title() {
        return L("Gıda İsyanı", "Food Riot");
      },
      icon: "🍞",
      weight: (state) => clamp((40 - (state.food ?? 0)) / 40, 0, 1),
      cause: (state) =>
        L(
          `Gıda stokları ${r0(state.food ?? 0)}/100; fiyatlar ve raflar gerildi.`,
          `Food stocks ${r0(state.food ?? 0)}/100; prices and shelves are strained.`,
        ),
      get demands() {
        return L(
          "Fiyat denetimi ve stok dağıtımı",
          "Price controls and stock distribution",
        );
      },
    },
    {
      id: "ogrenci",
      get title() {
        return L("Öğrenci Hareketi", "Student Movement");
      },
      icon: "🎓",
      weight: (state) => {
        const labs = Number.isFinite(state.labs) ? state.labs : 0;
        const science = Number.isFinite(state.science) ? state.science : 0;
        return clamp((30 - Math.min(science, 20 + labs * 5)) / 40, 0, 1);
      },
      cause: (state) =>
        L(
          `Bilim stoku ${r0(state.science ?? 0)} puanda kaldı; üniversite ve laboratuvar yatırımı yetersiz.`,
          `Science stock stuck at ${r0(state.science ?? 0)}; too little university and lab investment.`,
        ),
      get demands() {
        return L("Eğitim bütçesi artışı", "A bigger education budget");
      },
    },
    {
      id: "isizlik",
      get title() {
        return L("İşsizlik Protestosu", "Unemployment Protest");
      },
      icon: "🧱",
      weight: (state) => {
        const tax = rates(state);
        const burden =
          (Number(tax.gelir) || 0) * 0.6 + (Number(tax.kurumlar) || 0) * 0.4;
        // Eşik 22: varsayılan vergilerle (gelir %20, kurumlar %20 → yük 20)
        // işsizlik protestosu çıkmaz; oyuncu hiçbir şeye dokunmadan şikâyet
        // almıyordu.
        const unemployment = clamp((burden - 22) / 40, 0, 1);
        return unemployment;
      },
      cause: (state) => {
        const tax = rates(state);
        return L(
          `İşveren yükü yüksek (gelir %${r0(tax.gelir ?? 0)}, kurumlar %${r0(tax.kurumlar ?? 0)}); istihdam daralıyor.`,
          `Employer burden is high (income ${r0(tax.gelir ?? 0)}%, corporate ${r0(tax.kurumlar ?? 0)}%); jobs are shrinking.`,
        );
      },
      get demands() {
        return L("İstihdam teşviki", "Job incentives");
      },
    },
    {
      id: "gerilim",
      get title() {
        return L("Toplumsal Gerilim", "Social Tension");
      },
      icon: "☮",
      weight: (state) => {
        const tol = state.faith?.tolerance;
        const t = Number.isFinite(tol) ? tol : 50;
        return clamp((40 - t) / 40, 0, 1);
      },
      cause: (state) => {
        const tol = state.faith?.tolerance;
        const value = Number.isFinite(tol) ? tol : 50;
        return L(
          `Toplumsal hoşgörü ${r0(value)}/100; kimlik gerilimi tırmanıyor.`,
          `Social tolerance ${r0(value)}/100; identity tension is rising.`,
        );
      },
      get demands() {
        return L("Hoşgörü ve birlik çağrısı", "A call for tolerance and unity");
      },
    },
    {
      id: "memur",
      get title() {
        return L("Memur Maaş Eylemi", "Civil Servants' Pay Action");
      },
      icon: "🏛",
      // 0.85.0 — madde 85: ağırlık hazine uyarısıyla aynı eşiğe göre
      // (3 günlük gider, en az eski 300 birim).
      weight: (state) => {
        const line = data.centralBank?.lowTreasuryLine?.(state, 300) ?? 300;
        return clamp((line - (state.money ?? 0)) / line, 0, 1);
      },
      cause: (state) =>
        L(
          `Hazine ${data.currency?.format(state, state.money ?? 0) ?? r0(state.money ?? 0)}; kamu maaşları zamanında ödenemiyor.`,
          `Treasury ${data.currency?.format(state, state.money ?? 0) ?? r0(state.money ?? 0)}; public wages cannot be paid on time.`,
        ),
      get demands() {
        return L(
          "Maaş ödemesi ve personel güvencesi",
          "Paid wages and job security",
        );
      },
    },
    {
      id: "miting",
      get title() {
        return L("İktidar Karşıtı Miting", "Anti-Government Rally");
      },
      icon: "📢",
      weight: (state) => clamp((40 - (state.stability ?? 50)) / 40, 0, 1),
      cause: (state) =>
        L(
          `İstikrar ${r0(state.stability ?? 50)}/100; iktidara güven düşük.`,
          `Stability ${r0(state.stability ?? 50)}/100; trust in the government is low.`,
        ),
      get demands() {
        return L(
          "Yönetim değişikliği ve şeffaflık",
          "A change of government and transparency",
        );
      },
    },
    {
      id: "guvenlik",
      get title() {
        return L("Güvenlik Kuvvetleri Gerilimi", "Security Forces Tension");
      },
      icon: "🪖",
      weight: (state) => clamp((40 - faction(state, "ordu")) / 40, 0, 1),
      cause: (state) =>
        L(
          `Güvenlik kesiminde memnuniyet ${r0(faction(state, "ordu"))}/100; komuta ve özlük sorunları.`,
          `Security forces' satisfaction ${r0(faction(state, "ordu"))}/100; command and personnel problems.`,
        ),
      get demands() {
        return L(
          "Özlük hakları ve komuta düzeni",
          "Personnel rights and chain of command",
        );
      },
    },
  ];

  // --------------------------------------------------------------- ÇÖZÜMLER
  // Her çözüm6 seçenek. Etkiler hizip memnuniyetine (state.factions) ve
  // istikrara (state.stability) yansır; bir kısmı paraya mal olur.
  const SOLUTIONS = [
    {
      id: "suppress",
      icon: "🛡",
      money: 0,
      stability: -4,
      factions: { ordu: 6, sanayiciler: -4, aydinlar: -3, ciftciler: -2 },
      risk: 0.35,
      get riskText() {
        return L(
          "Müdahale sırasında olaylar büyüdü.",
          "Clashes grew during the crackdown.",
        );
      },
      riskStability: -5,
      riskFaction: { ordu: 3, aydinlar: -5 },
    },
    {
      id: "concede",
      icon: "🤝",
      money: 80,
      stability: 5,
      factions: { sanayiciler: 4, ciftciler: 4, aydinlar: 2, ordu: -1 },
      risk: 0.15,
      get riskText() {
        return L(
          "Taviz bütçeyi zorladı; kesimler arasında gerilim kaldı.",
          "The concessions strained the budget; tension between groups remains.",
        );
      },
      riskStability: -3,
      riskFaction: { ordu: -3 },
    },
    {
      id: "negotiate",
      icon: "💬",
      money: 20,
      stability: 3,
      factions: { sanayiciler: 3, ciftciler: 3, aydinlar: 3, ordu: 1 },
      risk: 0.3,
      get riskText() {
        return L(
          "Müzakere tıkandı; talepler karşılanmadı.",
          "Talks stalled; demands were not met.",
        );
      },
      riskStability: -4,
      riskFaction: { sanayiciler: -3, aydinlar: -3 },
    },
    {
      id: "meet",
      icon: "📜",
      money: 220,
      stability: 9,
      factions: { sanayiciler: 7, ciftciler: 7, aydinlar: 6, ordu: 2 },
      risk: 0.1,
      get riskText() {
        return L(
          "Taleplerin tamamı bütçeyi aştı; kısmi uygulama yapıldı.",
          "Meeting every demand exceeded the budget; it was done in part.",
        );
      },
      riskStability: -4,
      riskFaction: { ordu: -4, sanayiciler: -2 },
    },
    {
      id: "army",
      icon: "🪖",
      money: 60,
      stability: -8,
      factions: { ordu: 10, sanayiciler: -7, ciftciler: -6, aydinlar: -8 },
      risk: 0.5,
      get riskText() {
        return L(
          "Sert müdahale çok sayıda yaralı bıraktı; tepki ülke geneline yayıldı.",
          "The harsh crackdown left many injured; anger spread across the country.",
        );
      },
      riskStability: -9,
      riskFaction: { ordu: -4, aydinlar: -6, sanayiciler: -4 },
    },
    {
      id: "sacrifice",
      icon: "⚖",
      money: 0,
      stability: 6,
      factions: { sanayiciler: 5, ciftciler: 4, aydinlar: 4, ordu: -6 },
      risk: 0.25,
      get riskText() {
        return L(
          "Görevden alınanlar yakın çevresiyle tepki gösterdi.",
          "Those dismissed and their circles pushed back.",
        );
      },
      riskStability: -3,
      riskFaction: { ordu: -5, sanayiciler: -2 },
    },
  ];

  // ------------------------------------------------------------------ STATE
  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const src = isRecord(state.unrest) ? state.unrest : {};
    let active = null;
    if (isRecord(src.active) && TYPES.some((x) => x.id === src.active.type)) {
      active = {
        type: src.active.type,
        day: Number.isFinite(src.active.day)
          ? src.active.day
          : (state.day ?? 1),
        severity: clamp(
          Number.isFinite(src.active.severity)
            ? src.active.severity
            : SEVERITY_MIN,
          SEVERITY_MIN,
          SEVERITY_MAX,
        ),
        days: Number.isFinite(src.active.days)
          ? Math.max(0, src.active.days)
          : 0,
      };
      // 0.66.0 — danışman bu protesto için uyardı mı (Kolay).
      if (src.active.warned === true) active.warned = true;
    }
    const history = Array.isArray(src.history)
      ? src.history.filter(
          (h) =>
            isRecord(h) &&
            typeof h.type === "string" &&
            typeof h.solution === "string",
        )
      : [];
    state.unrest = {
      lastDay:
        Number.isInteger(src.lastDay) && src.lastDay >= 0 ? src.lastDay : 0,
      resolvedCount: Number.isInteger(src.resolvedCount)
        ? Math.max(0, src.resolvedCount)
        : 0,
      active,
      history,
    };
    return state;
  }

  // --------------------------------------------------------------- TETİKLEME
  // Sebep ağırlıklarına göre tür seçilir; yüksek ağırlık = daha olası.
  function advance(state, rng = Math.random) {
    if (!isRecord(state) || state.ended) return null;
    normalizeState(state);
    if (state.unrest.active) return null;
    const day = Number.isFinite(state.day) ? state.day : 1;
    if (day < TRIGGER_DAY) return null;
    if (state.unrest.lastDay > 0 && day - state.unrest.lastDay < COOLDOWN) {
      return null;
    }
    // Toplam ağırlık → tetik olasılığı; CHANCE_BASE ile çarpılır.
    const weights = TYPES.map((x) => Math.max(0, x.weight(state)));
    const total = weights.reduce((a, b) => a + b, 0);
    if (total <= 0) return null;
    const chance = Math.min(
      0.6,
      CHANCE_BASE * (1 + total) * (data.config?.crisisScale?.(state) ?? 1),
    );
    if (rng() >= chance) return null;

    // Ağırlığa göre tür seçimi (ağırlıklı rastgele).
    // Not: weight=0 olan türler ATLANIR — "roll <= 0" ilk sıfır ağırlığı
    // yanlışlıkla seçebilirdi (rng()=0 durumunda).
    let roll = rng() * total;
    let index = -1;
    for (let i = 0; i < TYPES.length; i++) {
      if (weights[i] <= 0) continue;
      if (roll < weights[i]) {
        index = i;
        break;
      }
      roll -= weights[i];
    }
    if (index < 0) {
      // Yalnız sıfır-dışı ağırlıklar kalmış olamaz (total>0) — son geçerli.
      for (let i = TYPES.length - 1; i >= 0; i--) {
        if (weights[i] > 0) {
          index = i;
          break;
        }
      }
    }
    const type = TYPES[index];
    const severity = SEVERITY_MIN + Math.floor(rng() * SEVERITY_MAX);
    state.unrest.active = {
      type: type.id,
      day,
      severity,
      days: 0,
    };
    return {
      kind: type.id,
      icon: type.icon,
      severity,
      cause: type.cause(state),
      demands: type.demands,
      day,
    };
  }

  // Cevapsız protestonun kendiliğinden çözüldüğü gün (zorluk tablosundan:
  // Kolay 3, Normal 4, Zor 5; tabloda yoksa 7).
  function daysLimit(state) {
    return (
      data.config?.difficultySettings?.[state?.difficulty]?.unrestDays ??
      ESCALATION_DAYS
    );
  }

  // ------------------------------------------------------------- GÜNLÜK BASKI
  // Aktif isyan çözülmezse kötüleşir: istikrar −, hizip memnuniyeti −.
  function tickDaily(state, rng = Math.random) {
    if (!isRecord(state) || state.ended) return null;
    normalizeState(state);
    const active = state.unrest.active;
    if (!active) return null;
    active.days = (active.days ?? 0) + 1;
    const stabilityHit = ESCALATION_STABILITY * Math.min(active.severity, 3);
    const factionHit = ESCALATION_FACTION;
    state.stability = clamp(
      (Number.isFinite(state.stability) ? state.stability : 50) + stabilityHit,
      0,
      100,
    );
    const f = isRecord(state.factions) ? state.factions : (state.factions = {});
    for (const id of factionIds()) {
      if (Number.isFinite(f[id])) f[id] = clamp(f[id] + factionHit, 0, 100);
    }
    //7. gün: çözüm üretilmezse isyan kendiliğinden kötü sonuçlanır.
    // resolve() çağrılır → active kapanır, çözüm sayacı ve geçmiş yazılır.
    // 0.66.0 — Kolay'da 3 günde müzakereyle (karar 5).
    const limit = daysLimit(state);
    const forcedId =
      data.config?.difficultySettings?.[state.difficulty]?.unrestForced ??
      "army";
    if (active.days >= limit) {
      const forced = SOLUTIONS.find((x) => x.id === forcedId);
      const outcome = resolve(state, forcedId, rng);
      return { forced: true, outcome, solution: forced };
    }
    return {
      forced: false,
      days: active.days,
      stabilityHit,
      factionHit,
      rng,
    };
  }

  // ------------------------------------------------------------- GERİ SAYIM
  // Üst çubuktaki kırmızı uyarı için oyunu bitirebilecek ya da kötüleşecek
  // durumlar, kalan gün sayısıyla (en acil önce). allowsDefeat false ise
  // (serbest oyun) yalnız isyan sayacı döner.
  const DEFEAT_DAYS = 7;
  const COLLAPSE_WARN = 15;
  function countdowns(state, allowsDefeat = true) {
    if (!isRecord(state) || state.ended) return [];
    const out = [];
    const active = isRecord(state.unrest) ? state.unrest.active : null;
    if (active) {
      out.push({
        kind: "unrest",
        days: Math.max(0, daysLimit(state) - (Number(active.days) || 0)),
      });
    }
    if (allowsDefeat) {
      const zero = Number(state.treasuryZeroDays) || 0;
      if (zero > 0)
        out.push({ kind: "bankruptcy", days: Math.max(0, DEFEAT_DAYS - zero) });
      const low = Number(state.unrestDays) || 0;
      if (low > 0)
        out.push({ kind: "uprising", days: Math.max(0, DEFEAT_DAYS - low) });
      const stability = Number(state.stability);
      if (Number.isFinite(stability) && stability <= COLLAPSE_WARN)
        out.push({
          kind: "collapse",
          days: null,
          value: Math.round(stability),
        });
    }
    const rank = (x) => (x.days === null ? 1 : x.days);
    return out.sort((a, b) => rank(a) - rank(b));
  }

  // ------------------------------------------------------------------ ÇÖZÜM
  function applySolution(state, solution, rng, type, severity) {
    const riskRoll = rng();
    const failed = riskRoll < solution.risk * (0.6 + severity * 0.2);
    const stabilityDelta = failed ? solution.riskStability : solution.stability;
    const factionDelta = failed
      ? (solution.riskFaction ?? solution.factions)
      : solution.factions;
    const moneyDelta = solution.money;

    state.stability = clamp(
      (Number.isFinite(state.stability) ? state.stability : 50) +
        stabilityDelta,
      0,
      100,
    );
    state.money = Math.max(
      0,
      (Number.isFinite(state.money) ? state.money : 0) - moneyDelta,
    );
    const f = isRecord(state.factions) ? state.factions : (state.factions = {});
    for (const id of factionIds()) {
      const delta = factionDelta?.[id];
      if (Number.isFinite(delta) && Number.isFinite(f[id])) {
        f[id] = clamp(f[id] + delta, 0, 100);
      }
    }
    return {
      failed,
      stabilityDelta,
      moneyDelta,
      factionDelta: { ...factionDelta },
      text: failed ? solution.riskText : null,
    };
  }

  function resolve(state, solutionId, rng = Math.random) {
    normalizeState(state);
    const active = state.unrest.active;
    if (!active) return { ok: false, error: "no-active" };
    const solution = SOLUTIONS.find((x) => x.id === solutionId);
    if (!solution) return { ok: false, error: "unknown-solution" };
    const type = TYPES.find((x) => x.id === active.type);
    const outcome = applySolution(state, solution, rng, type, active.severity);
    state.unrest.resolvedCount += 1;
    state.unrest.history.unshift({
      type: active.type,
      solution: solution.id,
      day: state.day ?? 1,
      severity: active.severity,
      failed: outcome.failed,
    });
    state.unrest.history = state.unrest.history.slice(0, 40);
    state.unrest.lastDay = Number.isFinite(state.day) ? state.day : 1;
    state.unrest.active = null;
    return {
      ok: true,
      kind: active.type,
      solution: solution.id,
      severity: active.severity,
      ...outcome,
    };
  }

  data.unrest = {
    TRIGGER_DAY,
    CHANCE_BASE,
    COOLDOWN,
    ESCALATION_DAYS,
    ESCALATION_STABILITY,
    SEVERITY_MIN,
    SEVERITY_MAX,
    TYPES,
    SOLUTIONS,
    normalizeState,
    advance,
    daysLimit,
    tickDaily,
    countdowns,
    resolve,
    applySolution,
  };
})(globalThis);
