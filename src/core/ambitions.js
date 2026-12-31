"use strict";

// 0.19.0 — Ulusal hedefler ve mega projeler.
//
// Oyuncu geri bildirimi: hazine yıl içinde çok büyüyor ama harcanacak büyük
// bir şey yok, 1. yıldan sonra da devam etmek için bir hedef yok.
//
// 1) Yıllık ulusal hedefler: her takvim yılının başında (1 Ocak) ülkenin
//    durumuna göre 3 hedef seçilir (ör. "bu yıl 10 yatırım yap",
//    "enflasyonu %25'in altına indir", "tüm bakanlıkları doldur"). Tutulan
//    her hedef hazine ve bilim ödülü verir; üçü de tutulursa istikrar +5.
//    Yıl bitince tutulmayanlar düşer. Seçim zar kullanmaz (yıl ve ülkeye göre
//    döner), oyunun rastgele dizisini değiştirmez.
// 2) Mega projeler: hazinenin büyük kısmını isteyen 5 tek seferlik proje.
//    Bedel inşa süresine bölünüp her gün ödenir; hazine yetmezse inşaat
//    durur, para gelince devam eder. Aynı anda tek mega proje yapılır.
//    Biten proje kalıcı çarpan ya da istikrar verir.
//
// Erişim: globalThis.YeniUfuklarData.ambitions
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const num = (v, fallback = 0) =>
    Number.isFinite(Number(v)) ? Number(v) : fallback;
  const YEAR = 365;
  const GOALS_PER_YEAR = 3;
  const REWARD = { money: 1500, science: 40 };
  const ALL_DONE_STABILITY = 5;
  // 0.20.0: ödül hazineyle büyür (en az REWARD): hazinenin %5'i ve bilimin
  // %20'si. Eskiden yıl sonunda ödül hazinenin ~%1'iydi, hissedilmiyordu.
  const REWARD_SHARE = { money: 0.05, science: 0.2 };
  // 0.20.0: tutulan hedefin yerine yılda en çok 3 yeni hedef gelir.
  // 0.47.0 — yılda en çok 1 yeni hedef (yerine gelenler de hemen
  // tutuluyordu; üç hedef 15. günde bitiyordu).
  const REFILLS_PER_YEAR = 1;
  // 0.20.0: aynı anda en çok 2 mega proje.
  const MEGA_SLOTS = 2;
  // 0.28.0 — mega projeler aşamalı: biten proje iki kez daha (2. ve 3.
  // aşama) yapılabilir; her aşama bir öncekinin 1,8 katı tutar ve aynı
  // etkiyi yeniden verir. Almanya'da 9 projenin 9'u ~900. günde bitiyor,
  // 3. yıldan sonra yapılacak büyük iş kalmıyordu.
  const MEGA_STAGES = 3;
  const STAGE_COST = 1.8;

  // ------------------------------------------------------------ MEGA PROJE
  // 0.75.0 — `income`: projenin gelir çarpanı (apply ile aynı); kart
  // "kendini ~N günde öder" satırını bununla hesaplar (Ö23).
  const MEGA = [
    {
      id: "rail",
      income: 1.08,
      share: 0.2,
      icon: "🚄",
      cost: 4000,
      days: 60,
      name: { tr: "Hızlı tren ağı", en: "High-speed rail network" },
      effect: {
        tr: "gelir kalıcı +%8, istikrar +3",
        en: "income +8% for good, stability +3",
      },
      apply(state) {
        state.multipliers.money *= 1.08;
        state.stability = Math.min(100, num(state.stability) + 3);
      },
    },
    {
      id: "hospitals",
      share: 0.3,
      icon: "🏥",
      cost: 6000,
      days: 75,
      name: { tr: "Şehir hastaneleri ağı", en: "City hospital network" },
      effect: {
        tr: "istikrar +8, gıda kalıcı +%5",
        en: "stability +8, food +5% for good",
      },
      apply(state) {
        state.stability = Math.min(100, num(state.stability) + 8);
        state.multipliers.food *= 1.05;
      },
    },
    {
      id: "port",
      income: 1.1,
      share: 0.45,
      icon: "⚓",
      cost: 9000,
      days: 90,
      name: { tr: "Mega liman ve kanal", en: "Mega port and canal" },
      effect: {
        tr: "gelir kalıcı +%10, gıda kalıcı +%10",
        en: "income +10%, food +10% for good",
      },
      apply(state) {
        state.multipliers.money *= 1.1;
        state.multipliers.food *= 1.1;
      },
    },
    {
      id: "olympics",
      income: 1.04,
      share: 0.65,
      icon: "🏅",
      cost: 14000,
      days: 120,
      name: { tr: "Olimpiyat ev sahipliği", en: "Hosting the Olympics" },
      effect: {
        tr: "istikrar +12, gelir kalıcı +%4",
        en: "stability +12, income +4% for good",
      },
      apply(state) {
        state.stability = Math.min(100, num(state.stability) + 12);
        state.multipliers.money *= 1.04;
      },
    },
    {
      id: "space",
      share: 0.9,
      icon: "🚀",
      cost: 24000,
      days: 180,
      name: { tr: "Uzay programı", en: "Space programme" },
      effect: {
        tr: "bilim kalıcı +%25, teknoloji +5, askerî güç +2",
        en: "science +25% for good, tech +5, military +2",
      },
      apply(state) {
        state.multipliers.science *= 1.25;
        state.tech = num(state.tech) + 5;
        state.power = num(state.power) + 2;
      },
    },
    // 0.24.0 — geç oyun: ilk beş proje 2. yılda bitiyordu; dört büyük
    // proje daha 3. ve 4. yıla iş bırakır.
    {
      id: "dams",
      share: 0.6,
      icon: "💧",
      cost: 18000,
      days: 120,
      name: { tr: "Baraj ve sulama ağı", en: "Dam and irrigation network" },
      effect: {
        tr: "gıda kalıcı +%15, istikrar +4",
        en: "food +15% for good, stability +4",
      },
      apply(state) {
        state.multipliers.food *= 1.15;
        state.stability = Math.min(100, num(state.stability) + 4);
      },
    },
    {
      id: "grid",
      income: 1.07,
      share: 0.7,
      icon: "⚡",
      cost: 22000,
      days: 150,
      name: { tr: "Ulusal enerji şebekesi", en: "National power grid" },
      effect: {
        tr: "gelir kalıcı +%7, bilim kalıcı +%5",
        en: "income +7%, science +5% for good",
      },
      apply(state) {
        state.multipliers.money *= 1.07;
        state.multipliers.science *= 1.05;
      },
    },
    {
      id: "defense-base",
      income: 1.03,
      share: 0.75,
      icon: "🛡",
      cost: 26000,
      days: 160,
      name: { tr: "Savunma sanayii üssü", en: "Defence industry hub" },
      effect: {
        tr: "askerî güç +4, gelir kalıcı +%3, istikrar +3",
        en: "military +4, income +3% for good, stability +3",
      },
      apply(state) {
        state.power = num(state.power) + 4;
        state.multipliers.money *= 1.03;
        state.stability = Math.min(100, num(state.stability) + 3);
      },
    },
    {
      id: "ai-center",
      income: 1.05,
      share: 1,
      icon: "🧠",
      cost: 36000,
      days: 210,
      name: { tr: "Yapay zekâ merkezi", en: "National AI centre" },
      effect: {
        tr: "bilim kalıcı +%20, gelir kalıcı +%5, teknoloji +8",
        en: "science +20%, income +5% for good, tech +8",
      },
      apply(state) {
        state.multipliers.science *= 1.2;
        state.multipliers.money *= 1.05;
        state.tech = num(state.tech) + 8;
      },
    },
    // 0.29.0 — çağ mega projeleri.
    {
      id: "fiber",
      income: 1.06,
      era: "dijital",
      share: 0.8,
      icon: "🌐",
      cost: 30000,
      days: 150,
      name: { tr: "Ulusal fiber ağı", en: "National fibre network" },
      effect: {
        tr: "gelir kalıcı +%6, bilim kalıcı +%8, istikrar +3",
        en: "income +6%, science +8% for good, stability +3",
      },
      apply(state) {
        state.multipliers.money *= 1.06;
        state.multipliers.science *= 1.08;
        state.stability = Math.min(100, num(state.stability) + 3);
      },
    },
    {
      id: "moonbase",
      era: "uzay",
      share: 1.1,
      icon: "🌕",
      cost: 50000,
      days: 240,
      name: { tr: "Ay üssü", en: "Moon base" },
      effect: {
        tr: "bilim kalıcı +%20, teknoloji +10, istikrar +5",
        en: "science +20% for good, tech +10, stability +5",
      },
      apply(state) {
        state.multipliers.science *= 1.2;
        state.tech = num(state.tech) + 10;
        state.stability = Math.min(100, num(state.stability) + 5);
      },
    },
    // 0.0.0-a27 — Ö27: Yapay zekâ çağının mega projesi. Tabanı sabit sayı
    // değil, `price()` ile 15 günlük gelir (priceBase / 60): eski sabit
    // tabanlar tüccar için 200, ekonomist için 15 günlük gelirdi. Gelir
    // +%8 ile kendini ~190 günde öder; hazine payı da düşük (%30), dolu
    // hazinede geri dönüş 1 yılı pek geçmez.
    {
      id: "smart-cities",
      era: "yapayzeka",
      share: 0.3,
      icon: "🏙",
      cost: 4000,
      priceBase: 900,
      days: 240,
      name: { tr: "Akıllı şehirler", en: "Smart cities" },
      effect: {
        tr: "gelir kalıcı +%8, gıda kalıcı +%5, istikrar +6",
        en: "income +8%, food +5% for good, stability +6",
      },
      apply(state) {
        state.multipliers.money *= 1.08;
        state.multipliers.food *= 1.05;
        state.stability = Math.min(100, num(state.stability) + 6);
      },
    },
  ];

  function megaById(id) {
    return MEGA.find((m) => m.id === id) ?? null;
  }

  // 0.20.0: mega projenin bedeli hazineyle ölçeklenir: en az taban bedel,
  // ya da başlarken hazinenin projeye göre %20–90'ı. Bedel başlarken sabitlenir.
  function stageOf(state, id) {
    const stages = state?.ambitions?.megaStages;
    return isRecord(stages) ? Math.max(0, Math.floor(num(stages[id]))) : 0;
  }

  function megaOpen(state, id) {
    const m = megaById(id);
    if (m?.era && !data.config?.eraReached?.(state?.day, m.era)) return false;
    return stageOf(state, id) < MEGA_STAGES;
  }

  function megaLocked(state, id) {
    const m = megaById(id);
    return Boolean(m?.era && !data.config?.eraReached?.(state?.day, m.era));
  }

  // 0.75.0 — madde 26 / 77: taban bedel price() ile gelirle büyür ve
  // hazineden bağımsızdır; pay "hazine + rezervlerin satış değeri"nden
  // (centralBank.wealth) alınır. Eskiden taban ham birimdeydi: hazineyi
  // boşaltıp (ya da rezerve park edip) başlatan projeyi ~4 günde geri alıyordu.
  // Ölçekli taban yazılı bedelin dörtte biri: hızlı tren ~17 günlük gelir,
  // boş hazinede ~210 günde öder (tam bedel ~830 gün olurdu, geç projeler
  // 400–830 günlük gelire çıkıyordu). Erken oyunda yazılı bedel geçerli.
  const MEGA_BASE_SCALE = 0.25;
  function wealthOf(state) {
    const w = Number(data.centralBank?.wealth?.(state));
    return Number.isFinite(w) ? w : Math.max(0, num(state?.money));
  }
  function baseCost(state, m) {
    const p = Number(data.config?.price?.(state, m.cost * MEGA_BASE_SCALE));
    return Number.isFinite(p) ? Math.max(m.cost, p) : m.cost;
  }
  function costFor(state, m) {
    if (!m) return 0;
    const scaled = Math.round((wealthOf(state) * num(m.share)) / 100) * 100;
    const stage = stageOf(state, m.id);
    // 0.0.0-a27 — gelire bağlı taban (yalnız priceBase taşıyan projede).
    const priced =
      m.priceBase && typeof data.config?.price === "function"
        ? num(data.config.price(state, m.priceBase))
        : 0;
    return Math.round(
      Math.max(baseCost(state, m), priced, scaled) *
        Math.pow(STAGE_COST, stage),
    );
  }

  // Başlatılabilecek (bitmemiş ve şu an yürümeyen) proje var mı?
  function anyMegaLeft(state) {
    const a = state?.ambitions;
    const running = Array.isArray(a?.megas) ? a.megas.map((x) => x.id) : [];
    return MEGA.some((m) => megaOpen(state, m.id) && !running.includes(m.id));
  }

  function rewardFor(state) {
    return {
      money: Math.max(
        REWARD.money,
        Math.round((num(state?.money) * REWARD_SHARE.money) / 10) * 10,
      ),
      science: Math.max(
        REWARD.science,
        Math.round(num(state?.science) * REWARD_SHARE.science),
      ),
    };
  }

  // ------------------------------------------------------------ HEDEFLER
  function inflationNow(state) {
    const v = Number(data.currency?.inflationOf?.(state));
    return Number.isFinite(v) ? v : null;
  }
  function emptyMinistries(state) {
    const list = data.ministers?.MINISTRIES ?? [];
    return list.filter((m) => !data.ministers?.ministerOf?.(state, m.id))
      .length;
  }
  function openMines(state) {
    const sites = state?.mines?.sites;
    if (!isRecord(sites)) return 0;
    return Object.values(sites).filter(
      (s) => isRecord(s) && s.status === "open",
    ).length;
  }

  // Müttefik seviyesindeki (75+) ülke sayısı.
  function allyCount(state) {
    const rels = Array.isArray(state?.diplomacy) ? state.diplomacy : [];
    return rels.filter((r) => isRecord(r) && num(r.relation) >= ALLY_MIN)
      .length;
  }
  const ALLY_MIN = 75;

  // kind → {make(state) → hedef ya da null, check(state, goal) → bool}
  const KINDS = {
    invest: {
      make: (state, a) => ({
        kind: "invest",
        // 0.47.0 — 10 yatırım ilk haftada bitiyordu; yılda 30.
        target: num(a?.counts?.invest) + 30,
      }),
      done: (state, g, a) => num(a.counts.invest) >= g.target,
      progress: (state, g, a) =>
        `${Math.min(g.target, num(a.counts.invest))}/${g.target}`,
    },
    research: {
      make: (state, a) => {
        // Dal seçimi yüzünden ağacın hepsi açılamaz; 7 konudan sonra hedef yok.
        const all = Math.min(7, data.researchTopics?.length ?? 12);
        const done = Array.isArray(state.researched)
          ? state.researched.length
          : 0;
        if (done >= all - 1) return null;
        return { kind: "research", target: num(a?.counts?.research) + 2 };
      },
      done: (state, g, a) => num(a.counts.research) >= g.target,
      progress: (state, g, a) =>
        `${Math.min(g.target, num(a.counts.research))}/${g.target}`,
    },
    inflation: {
      make: (state) => {
        const inf = inflationNow(state);
        if (inf === null || inf <= 6) return null;
        return {
          kind: "inflation",
          target: Math.max(5, Math.floor(inf - Math.max(3, inf * 0.25))),
        };
      },
      done: (state, g) => {
        const inf = inflationNow(state);
        return inf !== null && inf <= g.target;
      },
      progress: (state) => {
        const inf = inflationNow(state);
        return inf === null ? "—" : `%${Math.round(inf)}`;
      },
    },
    treasury: {
      make: (state) => ({
        kind: "treasury",
        target:
          Math.round(
            Math.max(num(state.money) * 2, num(state.money) + 2000) / 100,
          ) * 100,
      }),
      done: (state, g) => num(state.money) >= g.target,
      progress: (state, g) =>
        `%${Math.min(100, Math.floor((num(state.money) / Math.max(1, g.target)) * 100))}`,
    },
    // 0.20.0: artık seçilmez (4. günde bitiyordu); eski kayıtlar için durur.
    ministers: {
      make: () => null,
      done: (state) => emptyMinistries(state) === 0,
      progress: (state) => {
        const total = data.ministers?.MINISTRIES?.length ?? 0;
        return `${total - emptyMinistries(state)}/${total}`;
      },
    },
    mine: {
      make: (state) =>
        state?.mines
          ? { kind: "mine", target: 1, base: openMines(state) }
          : null,
      done: (state, g) => openMines(state) >= num(g.base) + g.target,
      progress: (state, g) =>
        `${Math.max(0, Math.min(g.target, openMines(state) - num(g.base)))}/${g.target}`,
    },
    mega: {
      make: (state, a) =>
        anyMegaLeft(state) && num(state.day) > YEAR
          ? { kind: "mega", target: num(a.counts.mega) + 1 }
          : null,
      done: (state, g, a) => num(a.counts.mega) >= g.target,
      progress: (state, g, a) =>
        `${Math.min(g.target, num(a.counts.mega))}/${g.target}`,
    },
    stability: {
      make: (state) =>
        num(state.stability) < 90 ? { kind: "stability", target: 90 } : null,
      done: (state, g) => num(state.stability) >= g.target,
      progress: (state) => `${Math.round(num(state.stability))}`,
    },
    // 0.21.0 — yeni hedefler: bir ülkeyi müttefik seviyesine taşı, teknoloji.
    ally: {
      make: (state) => {
        const rels = Array.isArray(state?.diplomacy) ? state.diplomacy : [];
        if (!rels.length || allyCount(state) >= rels.length) return null;
        return { kind: "ally", target: 1, base: allyCount(state) };
      },
      done: (state, g) => allyCount(state) >= num(g.base) + g.target,
      progress: (state, g) =>
        `${Math.max(0, Math.min(g.target, allyCount(state) - num(g.base)))}/${g.target}`,
    },
    tech: {
      make: (state) => {
        if (!Number.isFinite(Number(state?.tech))) return null;
        const tech = num(state.tech);
        return {
          kind: "tech",
          // 0.34.0 — teknoloji fiyatı katlanarak arttığı için hedef de
          // ölçülü: en az 8, en fazla bugünkü seviyenin %12'si kadar.
          // 0.47.0 — en az 15, bugünkü seviyenin %20'si.
          target: Math.round(tech + Math.max(15, tech * 0.2)),
        };
      },
      done: (state, g) => num(state.tech) >= g.target,
      progress: (state, g) => `${Math.round(num(state.tech))}/${g.target}`,
    },
  };
  const KIND_ORDER = Object.keys(KINDS);

  // ------------------------------------------------------------ DURUM
  function fresh() {
    return {
      year: 0,
      goals: [],
      counts: { invest: 0, research: 0, mega: 0 },
      megas: [],
      megaDone: [],
      completedGoals: 0,
      doneThisYear: 0,
      refills: 0,
      lastKinds: [],
      usedKinds: [],
    };
  }

  function activeMegas(a) {
    return Array.isArray(a?.megas) ? a.megas : [];
  }

  function normMega(raw, stages) {
    if (!isRecord(raw)) return null;
    const m = megaById(raw.id);
    if (!m || num(stages[raw.id]) >= MEGA_STAGES) return null;
    return {
      id: raw.id,
      cost: Math.max(m.cost, num(raw.cost, m.cost)),
      paid: Math.max(0, num(raw.paid)),
      daysDone: Math.max(0, Math.floor(num(raw.daysDone))),
      stalled: raw.stalled === true,
    };
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const a = isRecord(state.ambitions) ? state.ambitions : {};
    const out = fresh();
    out.year = Math.max(0, Math.floor(num(a.year)));
    if (Array.isArray(a.goals))
      out.goals = a.goals
        .filter(
          (g) => isRecord(g) && KINDS[g.kind] && Number.isFinite(g.target),
        )
        .slice(0, GOALS_PER_YEAR)
        .map((g) => ({
          kind: g.kind,
          target: g.target,
          ...(Number.isFinite(g.base) ? { base: g.base } : {}),
          done: g.done === true,
        }));
    if (isRecord(a.counts))
      for (const k of Object.keys(out.counts))
        out.counts[k] = Math.max(0, Math.floor(num(a.counts[k])));
    if (Array.isArray(a.megaDone))
      out.megaDone = [...new Set(a.megaDone.filter((id) => megaById(id)))];
    // Aşama sayısı; eski kayıtta biten proje 1. aşama sayılır.
    out.megaStages = {};
    for (const id of out.megaDone) out.megaStages[id] = 1;
    if (isRecord(a.megaStages))
      for (const [id, v] of Object.entries(a.megaStages))
        if (megaById(id))
          out.megaStages[id] = Math.max(
            out.megaStages[id] ?? 0,
            Math.min(MEGA_STAGES, Math.floor(num(v))),
          );
    // 0.19.0 kayıtları tek "mega" alanı tutuyordu.
    const rawMegas = Array.isArray(a.megas) ? a.megas : a.mega ? [a.mega] : [];
    for (const raw of rawMegas) {
      const m = normMega(raw, out.megaStages);
      if (
        m &&
        !out.megas.some((x) => x.id === m.id) &&
        out.megas.length < MEGA_SLOTS
      )
        out.megas.push(m);
    }
    out.completedGoals = Math.max(0, Math.floor(num(a.completedGoals)));
    out.doneThisYear = Math.max(0, Math.floor(num(a.doneThisYear)));
    out.refills = Math.max(0, Math.floor(num(a.refills)));
    if (Array.isArray(a.lastKinds))
      out.lastKinds = a.lastKinds.filter((k) => KINDS[k]).slice(0, 12);
    if (Array.isArray(a.usedKinds))
      out.usedKinds = a.usedKinds.filter((k) => KINDS[k]).slice(0, 12);
    if (!isRecord(state.multipliers))
      state.multipliers = { money: 1, food: 1, science: 1 };
    state.ambitions = out;
    return state;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.ambitions) || !Array.isArray(state.ambitions.megas))
      normalizeState(state);
    return state.ambitions;
  }

  function yearOf(day) {
    return Math.floor((Math.max(1, num(day, 1)) - 1) / YEAR) + 1;
  }

  // Yılın hedeflerini seç (zar yok: yıl ve ülkeye göre döner).
  function pickGoals(state, a, year) {
    const seed =
      year * 3 +
      String(state.countryId ?? "")
        .split("")
        .reduce((n, ch) => n + ch.charCodeAt(0), 0);
    const goals = [];
    // Bakanlıklar boşsa ilk hedef her zaman bakan atamaktır.
    const ordered = [...KIND_ORDER];
    for (
      let i = 0;
      i < ordered.length && goals.length < GOALS_PER_YEAR;
      i += 1
    ) {
      const kind =
        i === 0 && KINDS.ministers.make(state)
          ? "ministers"
          : ordered[(seed + i * 5) % ordered.length];
      if (goals.some((g) => g.kind === kind)) continue;
      if (kind !== "ministers" && (a.lastKinds ?? []).includes(kind)) continue;
      const g = KINDS[kind].make(state, a);
      if (g) goals.push({ ...g, done: false });
    }
    // Seed çakışmalarında listeyi sırayla tamamla (önce yeni türler).
    for (const kind of ordered) {
      if (goals.length >= GOALS_PER_YEAR) break;
      if (goals.some((g) => g.kind === kind)) continue;
      if ((a.lastKinds ?? []).includes(kind)) continue;
      const g = KINDS[kind].make(state, a);
      if (g) goals.push({ ...g, done: false });
    }
    for (const kind of ordered) {
      if (goals.length >= GOALS_PER_YEAR) break;
      if (goals.some((g) => g.kind === kind)) continue;
      const g = KINDS[kind].make(state, a);
      if (g) goals.push({ ...g, done: false });
    }
    return goals;
  }

  // Oyuncu eylemleri: yatırım, araştırma.
  function note(state, kind) {
    const a = ensure(state);
    if (!a || !(kind in a.counts)) return;
    a.counts[kind] += 1;
  }

  function startMega(state, id) {
    const a = ensure(state);
    const m = megaById(id);
    if (!a || !m) return { ok: false, reason: "unknown" };
    if (!megaOpen(state, id)) return { ok: false, reason: "done" };
    if (a.megas.some((x) => x.id === id))
      return { ok: false, reason: "active" };
    if (a.megas.length >= MEGA_SLOTS) return { ok: false, reason: "busy" };
    const cost = costFor(state, m);
    const daily = Math.ceil(cost / m.days);
    if (num(state.money) < daily) return { ok: false, reason: "money" };
    a.megas.push({ id, cost, paid: 0, daysDone: 0, stalled: false });
    return { ok: true, daily, cost };
  }

  function statusOf(entry) {
    const m = megaById(entry.id);
    return {
      id: m.id,
      icon: m.icon,
      name: m.name,
      daysDone: entry.daysDone,
      days: m.days,
      percent: Math.floor((entry.daysDone / m.days) * 100),
      daily: Math.ceil(entry.cost / m.days),
      cost: entry.cost,
      stalled: entry.stalled,
    };
  }

  // İlk aktif proje (geri uyum) ve hepsi.
  function megaStatus(state) {
    const a = ensure(state);
    return a?.megas?.length ? statusOf(a.megas[0]) : null;
  }
  function megaStatuses(state) {
    const a = ensure(state);
    return a ? a.megas.map(statusOf) : [];
  }

  // Yıl değiştiyse yeni hedefleri kur (oyun başında da çağrılır).
  function ensureYear(state, out) {
    const a = ensure(state);
    if (!a) return null;
    const year = yearOf(state.day);
    if (year === a.year) return null;
    if (out && a.year > 0) out.expired = a.goals.filter((g) => !g.done);
    // 0.21.0 — geçen yılın hedef türleri bu yıl ilk sırada seçilmez.
    a.lastKinds = [
      ...new Set([...(a.usedKinds ?? []), ...a.goals.map((g) => g.kind)]),
    ];
    a.usedKinds = [];
    a.year = year;
    a.counts = { invest: 0, research: 0, mega: 0 };
    a.doneThisYear = 0;
    a.refills = 0;
    a.goals = pickGoals(state, a, year);
    return year;
  }

  // 0.21.0 — süren mega projelerin günlük taksit toplamı (üst çubuktaki
  // günlük hazine değişimine katılır).
  function megaDailyTotal(state) {
    const a = ensure(state);
    if (!a) return 0;
    let total = 0;
    for (const entry of a.megas) {
      const m = megaById(entry.id);
      if (m) total += Math.ceil(num(entry.cost) / m.days);
    }
    return total;
  }

  // Günlük adım. Dönen nesne arayüzün haber/bildirim yazması içindir.
  function tickDaily(state) {
    const a = ensure(state);
    const out = {
      newYear: null,
      goalsDone: [],
      allDone: false,
      megaDone: null,
      expired: [],
    };
    if (!a) return out;
    out.newYear = ensureYear(state, out);
    // Mega projeler: günlük taksit.
    out.megasDone = [];
    for (const entry of [...a.megas]) {
      const m = megaById(entry.id);
      const daily = Math.ceil(entry.cost / m.days);
      if (num(state.money) >= daily) {
        state.money -= daily;
        data.centralBank?.record?.(state, "mega", -daily);
        entry.paid += daily;
        entry.daysDone += 1;
        entry.stalled = false;
      } else {
        entry.stalled = true;
      }
      if (entry.daysDone >= m.days) {
        m.apply(state);
        if (!isRecord(a.megaStages)) a.megaStages = {};
        a.megaStages[m.id] = Math.min(MEGA_STAGES, num(a.megaStages[m.id]) + 1);
        if (!a.megaDone.includes(m.id)) a.megaDone.push(m.id);
        a.counts.mega += 1;
        out.megaDone = m;
        out.megasDone.push(m);
        a.megas = a.megas.filter((x) => x.id !== m.id);
      }
    }
    // Hedef kontrolü.
    for (const g of a.goals) {
      if (g.done) continue;
      if (KINDS[g.kind].done(state, g, a)) {
        const reward = rewardFor(state);
        g.done = true;
        g.reward = reward;
        a.completedGoals += 1;
        a.doneThisYear += 1;
        state.money = num(state.money) + reward.money;
        data.centralBank?.record?.(state, "hedef", reward.money);
        state.science = num(state.science) + reward.science;
        out.goalsDone.push(g);
      }
    }
    const allDoneNow =
      out.goalsDone.length &&
      a.doneThisYear - out.goalsDone.length < GOALS_PER_YEAR &&
      a.doneThisYear >= GOALS_PER_YEAR;
    // Tutulan hedefin yerine yeni hedef (yılda en çok REFILLS_PER_YEAR).
    out.refilled = [];
    if (out.goalsDone.length) {
      a.goals.forEach((g, i) => {
        if (!g.done || a.refills >= REFILLS_PER_YEAR) return;
        // 0.24.0 — tutulan tür önce kullanılmış sayılır ve yerine aynı tür
        // hiç gelmez (ABD'de "Müttefik" hedefi 121. ve 138. günde iki kez).
        a.usedKinds = [...new Set([...(a.usedKinds ?? []), g.kind])];
        const next = refillGoal(state, a, g.kind);
        if (!next) return;
        a.goals[i] = next;
        a.refills += 1;
        out.refilled.push(next);
      });
    }
    if (allDoneNow) {
      state.stability = Math.min(
        100,
        num(state.stability) + ALL_DONE_STABILITY,
      );
      out.allDone = true;
    }
    return out;
  }

  // Yeni hedef: listede olmayan, hemen tutulmayan bir tür.
  // 0.21.0 — önce bu yıl hiç görülmemiş türler; yoksa tutulmuş türler.
  function refillGoal(state, a, avoidKind = null) {
    const start = (num(state.day) + a.refills * 3) % KIND_ORDER.length;
    for (const strict of [true, false]) {
      for (let i = 0; i < KIND_ORDER.length; i += 1) {
        const kind = KIND_ORDER[(start + i) % KIND_ORDER.length];
        if (kind === avoidKind) continue;
        if (a.goals.some((g) => g.kind === kind && (strict || !g.done)))
          continue;
        if (strict && (a.usedKinds ?? []).includes(kind)) continue;
        const g = KINDS[kind].make(state, a);
        if (!g) continue;
        const goal = { ...g, done: false };
        if (KINDS[kind].done(state, goal, a)) continue;
        return goal;
      }
    }
    return null;
  }

  function goalProgress(state, g) {
    const a = ensure(state);
    return a ? KINDS[g.kind].progress(state, g, a) : "";
  }

  data.ambitions = {
    MEGA,
    KINDS,
    REWARD,
    REWARD_SHARE,
    REFILLS_PER_YEAR,
    MEGA_SLOTS,
    GOALS_PER_YEAR,
    megaById,
    MEGA_STAGES,
    stageOf,
    megaOpen,
    megaLocked,
    anyMegaLeft,
    costFor,
    MEGA_BASE_SCALE,
    rewardFor,
    activeMegas,
    megaStatuses,
    normalizeState,
    ensure,
    yearOf,
    pickGoals,
    ensureYear,
    note,
    startMega,
    megaStatus,
    megaDailyTotal,
    tickDaily,
    goalProgress,
    emptyMinistries,
  };
})(globalThis);
