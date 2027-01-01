"use strict";

// 0.41.0 — isteğe bağlı kişisel zafer hedefleri (B13). Oyun sonsuz kalır;
// isteyen Kayıtlar sekmesinden bir hedef seçer. Hedefe süresinde ulaşınca
// zafer penceresi açılır ve oyun sürer. Sıralama tablosu yoktur; hedef
// yalnız oyuncunun kendisi içindir.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const L = (tr, en) => ({ tr, en });

  const SPAN = 3650; // seçildiği günden 10 yıl
  const BARIS_DAYS = 1095;
  const BARIS_ALLIES = 4;
  const BARIS_DEEDS = 1; // 0.87.0 — Ö18: yardım ya da arabuluculuk
  const HUZUR_DAYS = 545;
  const HUZUR_MIN = 80;
  // 0.72.0 — B17: isteğe bağlı ekonomi hedefleri (Mehmet'in kararı, 30
  // Aralık). Hedef, seçildiği günün değerine göre konur; sıralama yok.
  const FIYAT_DAYS = 365;
  // 0.72.0 kuralı: fiyat hedefi seçilen günün %60'ı (en az %2), büyüme
  // hedefi net gelirin 2 katıydı. Eski kayıtta seçili hedef kaydındaki
  // sayıyla ve eski ölçüyle sürer.
  const FIYAT_FLOOR = 2;
  // 0.76.0 — madde 3, V6: hedefler kendiliğinden gelmesin, oyuncunun
  // eylemine bağlı olsun. Yeni seçimler `rule: 2` taşır.
  //  - Fiyat: hedef, oyuncu hiçbir şey yapmazsa 10 yıl içinde enflasyonun
  //    inebileceği en düşük düzeyin (bugünkü ya da 10 yıl sonraki, hangisi
  //    düşükse; taban yapısal tabana kayar) %85'i, en az %1,5. Türkiye'de
  //    beklemek yetmez; enflasyonu yükselen ülkede bugünün altına inmek
  //    gerekir. Ekonomi politikası oyuncu enflasyonuna −1/+1 puan ekler;
  //    kemer sıkma düşük enflasyonlu ülkede hedefi getirir.
  //  - Büyüme: 180. günden önce seçilemez; ölçü, yasa ve olay parası
  //    hariç brüt yapısal gelir (vergi oranları, politika ve oyuncu temposu
  //    seçilen günde sabitlenir), hedef 1,5 katı.
  const RULE = 2;
  const FIYAT_EXPECT_SHARE = 0.85;
  const FIYAT_MIN = 1.5;
  const BUYUME_MIN_DAY = 180;
  const BUYUME_FACTOR_V2 = 1.5;
  // 0.0.0-a26 — madde 57: "Sosyal refah" (welfare) da seçilebilir bir
  // politika (index.html, app/core.js fiscalPolicies); listede yoktu, refah
  // politikasındayken seçilen büyüme hedefi politikayı "dengeli" diye
  // donduruyor, hedef seçildiği gün %11 kendiliğinden ilerliyordu.
  const POLICIES = ["balanced", "growth", "austerity", "welfare"];
  // 0.94.0 — Ö27: "Akıllı ülke" yalnız Yapay zekâ çağında seçilir;
  // çağın üç konusu, Akıllı şehirler (1. aşama) ve 10 akıllı fabrika.
  const AKILLI_ERA = "yapayzeka";
  const AKILLI_FACTORIES = 10;
  const AKILLI_MEGA = "smart-cities";
  const eraDay = (id) =>
    num(data.config?.ERAS?.find((e) => e.id === id)?.from, Infinity);
  const akilliParts = (state) => {
    const topics = (data.researchTopics ?? []).filter(
      (t) => t.era === AKILLI_ERA,
    );
    const done = Array.isArray(state?.researched) ? state.researched : [];
    const factories = (Array.isArray(state?.regions) ? state.regions : [])
      .map((r) => num(r?.buildings?.smartfactory))
      .reduce((a, b) => a + Math.max(0, b), 0);
    const mega = num(data.ambitions?.stageOf?.(state, AKILLI_MEGA)) > 0;
    return {
      research: [
        topics.filter((t) => done.includes(t.id)).length,
        topics.length,
      ],
      mega: [mega ? 1 : 0, 1],
      factory: [Math.min(AKILLI_FACTORIES, factories), AKILLI_FACTORIES],
    };
  };
  const inflationNow = (state) => num(data.currency?.inflationOf?.(state), 0);
  // Oyunun gelir hesabı (app/core.js ratesFor); yoksa 0.
  const incomeNow = (state) =>
    typeof global.ratesFor === "function"
      ? num(global.ratesFor(state)?.money, 0)
      : 0;
  const startInflation = (state) =>
    num(data.currency?.infoFor?.(state?.countryId)?.inflation, 0);
  const floorOf = (state) =>
    num(
      data.worldEcon?.structuralInflationOf?.(state, startInflation(state)),
      Math.max(3, startInflation(state) * 0.4),
    );
  // Yapısal gelir: app/core.js `goals.structuralIncome` (ratesFor'un
  // sabitlenmiş vergi ve politikayla, yasa parası hariç hâli).
  const structuralIncome = (state, frozen) =>
    typeof data.goals?.structuralIncome === "function"
      ? num(data.goals.structuralIncome(state, frozen), 0)
      : incomeNow(state);
  const frozenOf = (g) => ({
    taxRates: isRecord(g?.taxRates) ? g.taxRates : undefined,
    taxPolicy: g?.taxPolicy,
    since: Number.isFinite(g?.since) ? g.since : undefined,
  });
  const r1 = (x) => Math.round(x * 10) / 10;

  // Seçilirse konacak hedef (önizleme ve seçim aynı hesabı kullanır).
  // 0.0.0-a26 — Y7: düşük enflasyonlu ülkede fiyat hedefi kemer sıkmayla
  // ulaşılabilir kalır. Hedef, oyuncu hiçbir şey yapmazsa enflasyonun
  // ineceği düzeyin (`level`) %85'i; kemer sıkmanın götüreceği düzey
  // (`austerity`, level − 1) bu hedefin altındaysa (düşük enflasyonlu ülke)
  // hedef ondan en az FIYAT_REACH_MARGIN yukarıda durur. Eskiden pay 0,1
  // puana iniyordu: Japonya t2'de hedef %2,6, kemer sıkmada enflasyon %2,7'de
  // duruyordu. Pay 0,5'in üstünde (0,65), dünya ekonomisinin yavaş
  // kaymasını da karşılar; hedef yine hiçbir şey yapmayanın altında kalır.
  // Yüksek enflasyonlu ülkede (Türkiye) kemer sıkma tek başına yetmez, faiz
  // de gerekir; hedef eskisi gibi kalır, önizleme bunu söyler.
  const FIYAT_REACH_MARGIN = 0.65;
  const AUSTERITY_SHIFT = -1;
  function fiyatLevels(state) {
    // Seçilen günün enflasyonu politikasız sayılır: kemer sıkmadayken
    // seçen oyuncunun hedefi bir puan daha aşağı inmez.
    const now =
      inflationNow(state) -
      num(data.worldEcon?.playerPolicyInflation?.(state), 0);
    const expected = num(
      data.worldEcon?.expectedPlayerInflation?.(
        state,
        startInflation(state),
        SPAN,
      ),
      floorOf(state),
    );
    const level = Math.min(expected, now);
    return { level, austerity: level + AUSTERITY_SHIFT };
  }

  // Seçilirse konacak hedef (önizleme ve seçim aynı hesabı kullanır).
  function targetFor(state, id) {
    if (id === "fiyat") {
      const { level, austerity } = fiyatLevels(state);
      const share = level * FIYAT_EXPECT_SHARE;
      const reach = austerity < share ? austerity + FIYAT_REACH_MARGIN : 0;
      return r1(Math.max(FIYAT_MIN, share, reach));
    }
    if (id === "buyume") {
      const frozen = {
        taxRates: isRecord(state?.taxRates) ? { ...state.taxRates } : undefined,
        taxPolicy: state?.taxPolicy,
      };
      return Math.round(
        Math.max(1, structuralIncome(state, frozen)) * BUYUME_FACTOR_V2,
      );
    }
    return null;
  }

  // Seçmeden önce ülkeye göre önizleme (Ö28).
  function preview(state, id) {
    if (!isRecord(state)) return null;
    const day = Math.round(num(state.day, 1));
    if (id === "fiyat") {
      const target = targetFor(state, id);
      const austerity = r1(Math.max(0, fiyatLevels(state).austerity));
      return {
        id,
        target,
        now: r1(inflationNow(state)),
        floor: r1(floorOf(state)),
        // 0.0.0-a26 — Y7: kemer sıkmanın götüreceği düzey ve hedefin ona
        // göre ulaşılabilir olup olmadığı (en az 0,5 puan pay).
        austerity,
        reachable: target - austerity >= 0.5 - 1e-9,
      };
    }
    if (id === "akilli") {
      const lockedDays = Math.max(0, Math.ceil(eraDay(AKILLI_ERA) - day));
      return {
        id,
        lockedDays: Number.isFinite(lockedDays) ? lockedDays : 0,
        day: eraDay(AKILLI_ERA),
        parts: akilliParts(state),
      };
    }
    if (id === "buyume") {
      const lockedDays = Math.max(0, BUYUME_MIN_DAY - day);
      return {
        id,
        lockedDays,
        target: lockedDays ? null : targetFor(state, id),
        now: Math.round(Math.max(0, structuralIncome(state, {}))),
      };
    }
    return null;
  }

  const GOALS = [
    {
      id: "teknoloji",
      icon: "🔭",
      name: L("Teknoloji öncüsü", "Technology pioneer"),
      text: L(
        "10 yıl içinde teknoloji seviyesini 420'ye çıkar.",
        "Raise your technology level to 420 within 10 years.",
      ),
      progress: (state) => ({ now: Math.round(num(state.tech)), of: 420 }),
    },
    {
      id: "baris",
      icon: "🕊",
      name: L("Barış ve dostluk", "Peace and friendship"),
      // 0.46.0 — 4 ittifak 4 ayda kuruluyordu; artık 3 yıl korunmalı.
      // 0.87.0 — Ö18: beklemek yetmez; en az bir kez müttefike yardım ya
      // da kabul edilen bir arabuluculuk gerekir (5 uzun oyunun 5'inde
      // hedef kendiliğinden tamamlanıyordu).
      text: L(
        "10 yıl içinde hiç savaş açmadan 4 ülkeyle ittifakı 1.095 gün (3 yıl) üst üste koru ve en az bir kez savaştaki müttefikine yardım et ya da bir savaşı arabuluculukla bitir.",
        "Within 10 years, keep alliances with 4 countries for 1,095 days (3 years) in a row without starting a war, and at least once help an ally at war or end a war through mediation.",
      ),
      progress: (state) => ({ now: num(state.goal?.streak), of: BARIS_DAYS }),
    },
    {
      id: "huzur",
      icon: "🌿",
      name: L("Huzurlu ülke", "A calm country"),
      // 0.46.0 — olaylar artık bedava istikrar vermiyor; eşik 85'ten 80'e,
      // süre 730'dan 545 güne.
      text: L(
        "10 yıl içinde istikrarı 545 gün (1,5 yıl) üst üste 80'in üstünde tut.",
        "Keep stability above 80 for 545 days (1.5 years) in a row within 10 years.",
      ),
      progress: (state) => ({ now: num(state.goal?.streak), of: HUZUR_DAYS }),
    },
    {
      id: "fiyat",
      icon: "💹",
      name: L("Fiyat istikrarı", "Price stability"),
      text: L(
        "10 yıl içinde enflasyonu 365 gün üst üste hedefin altında tut. Hedef, beklemekle inilecek düzeyin altındadır; kemer sıkma enflasyonu 1 puan düşürür.",
        "Within 10 years, keep inflation below the target for 365 days in a row. The target is below where inflation would drift on its own; austerity lowers inflation by 1 point.",
      ),
      oldText: L(
        "10 yıl içinde enflasyonu 365 gün üst üste seçtiğin günkünün %60'ının altında tut (hedef en az %2).",
        "Within 10 years, keep inflation below 60% of its level on the day you chose this goal for 365 days in a row (target at least 2%).",
      ),
      progress: (state) => ({ now: num(state.goal?.streak), of: FIYAT_DAYS }),
    },
    {
      id: "buyume",
      icon: "📈",
      name: L("Büyüyen ekonomi", "Growing economy"),
      text: L(
        "10 yıl içinde yapısal günlük gelirini seçtiğin günkünün 1,5 katına çıkar. Vergi oranları ve politika seçtiğin günkü gibi sayılır; yasa geliri ve zamanla kendiliğinden gelen büyüme sayılmaz. 180. günden önce seçilemez.",
        "Within 10 years, raise your structural daily income to 1.5 times its level on the day you chose this goal. Tax rates and policy count as on that day; law income and the growth that comes on its own over time do not count. Cannot be chosen before day 180.",
      ),
      oldText: L(
        "10 yıl içinde günlük gelirini seçtiğin günkünün 2 katına çıkar.",
        "Within 10 years, double your daily income from the day you chose this goal.",
      ),
      progress: (state) => ({
        now: Math.round(
          Math.max(
            0,
            state.goal?.rule >= RULE
              ? structuralIncome(state, frozenOf(state.goal))
              : incomeNow(state),
          ),
        ),
        of: Math.round(num(state.goal?.target)),
        money: true,
      }),
    },
    {
      id: "akilli",
      icon: "🤖",
      name: L("Akıllı ülke", "Smart nation"),
      text: L(
        "Yapay zekâ çağında (1826. gün) seçilir. 10 yıl içinde çağın üç araştırmasını bitir, Akıllı şehirler projesini tamamla ve 10 akıllı fabrika kur.",
        "Chosen in the AI era (day 1826). Within 10 years, finish the era's three research topics, complete the Smart cities project and build 10 smart factories.",
      ),
      progress: (state) => {
        const parts = akilliParts(state);
        const list = Object.values(parts);
        return {
          now: list.reduce((n, p) => n + p[0], 0),
          of: list.reduce((n, p) => n + p[1], 0),
          parts,
        };
      },
    },
  ];

  function byId(id) {
    return GOALS.find((g) => g.id === id) ?? null;
  }

  // Eski kuralla seçilmiş hedef eski metniyle görünür.
  function textOf(g) {
    const goal = byId(g?.id);
    if (!goal) return null;
    return goal.oldText && !(g.rule >= RULE) ? goal.oldText : goal.text;
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const g = state.goal;
    if (g === null || g === undefined) {
      state.goal = null;
      return state;
    }
    if (!isRecord(g) || !byId(g.id)) {
      state.goal = null;
      return state;
    }
    state.goal = {
      id: g.id,
      since: Math.round(num(g.since, 1)),
      deadline: Math.round(num(g.deadline, num(g.since, 1) + SPAN)),
      streak: Math.max(0, Math.round(num(g.streak))),
      peaceful: g.peaceful !== false,
      done: Boolean(g.done),
      doneDay: Number.isFinite(g.doneDay) ? Math.round(g.doneDay) : null,
      failed: Boolean(g.failed),
      ...(Number.isFinite(g.target) && g.target >= 0
        ? { target: g.target }
        : {}),
      // 0.76.0 — yeni kural; alanı olmayan eski kayıt 0.72.0 kuralıyla sürer.
      ...(Number.isInteger(g.rule) && g.rule >= RULE ? { rule: RULE } : {}),
      ...(isRecord(g.taxRates)
        ? {
            taxRates: Object.fromEntries(
              Object.entries(g.taxRates)
                .filter(([, v]) => Number.isFinite(v))
                .map(([k, v]) => [k, Math.max(0, Math.min(100, v))]),
            ),
          }
        : {}),
      ...(POLICIES.includes(g.taxPolicy) ? { taxPolicy: g.taxPolicy } : {}),
      // 0.87.0 — Ö18: eski kayıtta emek sayılmamış (0).
      ...(g.id === "baris"
        ? { deeds: Math.max(0, Math.round(num(g.deeds))) }
        : {}),
    };
    return state;
  }

  function choose(state, id) {
    const goal = byId(id);
    if (!isRecord(state) || !goal) return { ok: false, error: "goal" };
    if (state.goal && !state.goal.done && !state.goal.failed)
      return { ok: false, error: "active" };
    const day = Math.round(num(state.day, 1));
    if (goal.id === "buyume" && day < BUYUME_MIN_DAY)
      return { ok: false, error: "early", days: BUYUME_MIN_DAY - day };
    if (goal.id === "akilli" && !data.config?.eraReached?.(day, AKILLI_ERA))
      return {
        ok: false,
        error: "era",
        days: Math.max(0, Math.ceil(eraDay(AKILLI_ERA) - day)),
        day: eraDay(AKILLI_ERA),
      };
    const target = targetFor(state, goal.id);
    state.goal = {
      id: goal.id,
      since: day,
      deadline: day + SPAN,
      streak: 0,
      peaceful: true,
      done: false,
      doneDay: null,
      failed: false,
    };
    if (target !== null) {
      state.goal.target = target;
      state.goal.rule = RULE;
    }
    if (goal.id === "buyume") {
      if (isRecord(state.taxRates)) state.goal.taxRates = { ...state.taxRates };
      state.goal.taxPolicy = POLICIES.includes(state.taxPolicy)
        ? state.taxPolicy
        : "balanced";
    }
    if (goal.id === "baris") state.goal.deeds = 0;
    return { ok: true, goal };
  }

  function drop(state) {
    if (!isRecord(state)) return false;
    state.goal = null;
    return true;
  }

  // Oyuncu savaş başlatınca çağrılır.
  function noteWar(state) {
    if (isRecord(state?.goal)) state.goal.peaceful = false;
  }

  // 0.87.0 — Ö18: savaştaki müttefike yardım ya da kabul edilen
  // arabuluculuk (rival-wars.js) "Barış ve dostluk" hedefine emek yazar.
  function noteDeed(state) {
    const g = state?.goal;
    if (!isRecord(g) || g.id !== "baris" || g.done || g.failed) return false;
    g.deeds = Math.max(0, Math.round(num(g.deeds))) + 1;
    return true;
  }

  function met(state) {
    const g = state.goal;
    const goal = byId(g.id);
    const p = goal.progress(state);
    if (g.id === "baris")
      return g.peaceful && p.now >= p.of && num(g.deeds) >= BARIS_DEEDS;
    if (g.id === "huzur") return p.now >= p.of;
    return p.now >= p.of;
  }

  // Günlük: {type:"won"|"failed", goal} ya da null.
  function tickDaily(state) {
    const g = state?.goal;
    if (!isRecord(g) || g.done || g.failed || state.ended) return null;
    const day = num(state.day, 1);
    if (g.id === "huzur")
      g.streak = num(state.stability) > HUZUR_MIN ? g.streak + 1 : 0;
    if (g.id === "fiyat")
      g.streak =
        inflationNow(state) <
        num(g.target, g.rule >= RULE ? FIYAT_MIN : FIYAT_FLOOR)
          ? g.streak + 1
          : 0;
    if (g.id === "baris")
      g.streak =
        (state.diplomacy ?? []).filter((d) => d.alliance).length >= BARIS_ALLIES
          ? g.streak + 1
          : 0;
    const goal = byId(g.id);
    if (met(state)) {
      g.done = true;
      g.doneDay = Math.round(day);
      return { type: "won", goal };
    }
    if (g.id === "baris" && !g.peaceful) {
      g.failed = true;
      return { type: "failed", goal };
    }
    if (day >= g.deadline) {
      g.failed = true;
      return { type: "failed", goal };
    }
    return null;
  }

  function view(state) {
    const g = state?.goal;
    if (!isRecord(g)) return null;
    const goal = byId(g.id);
    return {
      goal,
      text: textOf(g),
      progress: goal.progress(state),
      daysLeft: Math.max(0, g.deadline - num(state.day, 1)),
      done: g.done,
      failed: g.failed,
      peaceful: g.peaceful,
      target: Number.isFinite(g.target) ? g.target : null,
      ...(g.id === "baris"
        ? { deeds: Math.max(0, num(g.deeds)), deedsOf: BARIS_DEEDS }
        : {}),
    };
  }

  // app/core.js daha önce `structuralIncome` eklemiş olabilir; koru.
  data.goals = {
    ...(isRecord(data.goals) ? data.goals : {}),
    GOALS,
    SPAN,
    RULE,
    BUYUME_MIN_DAY,
    AKILLI_FACTORIES,
    targetFor,
    preview,
    textOf,
    normalizeState,
    choose,
    drop,
    noteWar,
    noteDeed,
    BARIS_DEEDS,
    tickDaily,
    view,
  };
})(globalThis);
