"use strict";

// FAZ C12 — Dünya haberleri e2e kontrolü:
//9 kategori, tarih/ülke/açıklama, panel, **eski haberler silinmez →
// kroniğe yazılır**, günlük akış, eski kayıt, konsol temizliği.
//
// Çalıştırma: node tests/e2e/faz-c12.js   (sunucu 8080 açıkken)

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(400);
  await page.evaluate(() =>
    document.querySelector('.side-tab[data-tab="kayitlar"]').click(),
  );
  await page.waitForTimeout(200);

  // ---- 1 API +9 kategori ----
  const init = await page.evaluate(() => {
    const N = globalThis.YeniUfuklarData.news;
    return {
      hasApi:
        Boolean(N) &&
        typeof N.tick === "function" &&
        typeof N.sources === "function" &&
        typeof N.normalizeState === "function",
      categories: N?.CATEGORIES?.map((c) => c.id) ?? [],
      panel: Boolean(document.getElementById("news-panel")),
      body: Boolean(document.getElementById("news-body")),
      hasState: Array.isArray(state.news),
      // C10 yuvası bağlı mı: daily.tick → news.tick
      dailyHook: Boolean(globalThis.YeniUfuklarData.daily),
    };
  });
  add(
    "Haber API'si +9 kategori + panel yüklü",
    init.hasApi &&
      init.categories.join(",") ===
        "ekonomi,siyaset,diplomasi,savas,teknoloji,ticaret,dogal,ic,kultur" &&
      init.panel &&
      init.body &&
      init.hasState &&
      init.dailyHook,
    JSON.stringify(init),
  );

  // ---- 2 Zengin durumda9 kategorinin kaynağı var ----
  const sources = await page.evaluate(() => {
    const N = globalThis.YeniUfuklarData.news;
    // 0.0.0-a6 — savaş kaydının gerçek biçimi (core/war.js); eski sahte
    // `peace`/`attackerId` alanları oyunda hiç yoktu. Sahte savaş yalnız
    // kaynak taramasında durur, çizimi bozmasın diye sonra geri alınır.
    const realWars = state.wars;
    state.wars = [
      {
        id: "war-3-1",
        phase: "active",
        startDay: 3,
        attacker: { iso: "TUR", countryId: "turkiye", name: "Türkiye" },
        defender: { iso: "USA", countryId: "abd", name: "ABD" },
        sides: {},
        allies: [],
        log: [],
      },
    ];
    state.unrest = { active: { type: "grev", severity: 2, day: state.day } };
    state.disaster = {
      reports: [
        {
          type: "sel",
          icon: "🌧",
          countryId: "turkiye",
          countryName: "Türkiye",
          city: "Ankara",
          title: "Şiddetli Sel",
          deaths: 120,
          damage: 300,
          severity: 2,
          reconstructionDays: 14,
          ministries: ["transport", "agriculture", "order"],
          responseScore: 55,
          day: state.day,
        },
      ],
      active: null,
      lastDay: state.day,
      aidSent: {},
    };
    state.faith = state.faith ?? { harmony: 60, tolerance: 55 };
    if (!Array.isArray(state.researched) || !state.researched.length)
      state.researched = ["a", "b"];
    state.tech = Math.max(3, state.tech ?? 0);
    if (!state.diplomacy.some((d) => d.trade)) state.diplomacy[0].trade = true;
    // 0.16.0: başlangıç ilişkileri ülke çiftine göre, artık kimse 1. günde
    // düşman değil; diplomasi haberi için zengin duruma bir ittifak eklenir.
    if (!state.diplomacy.some((d) => d.alliance))
      state.diplomacy[0].alliance = true;
    const cats = [...new Set(N.sources(state).map((x) => x.category))];
    state.wars = realWars;
    return { cats, expected: N.CATEGORIES.map((c) => c.id) };
  });
  add(
    "9 kategorinin de kaynağı mevcut durumdan türetiliyor",
    sources.expected.every((id) => sources.cats.includes(id)),
    `bulunan: ${sources.cats.join(", ")}`,
  );

  // ---- 3 Haber üret: tarih/ülke/açıklama ----
  const gen = await page.evaluate(() => {
    const N = globalThis.YeniUfuklarData.news;
    state.news = [];
    state.newsLastDay = 0;
    state.chronicleBefore = state.chronicle.length;
    const item = N.tick(state, () => 0.01);
    render();
    return {
      item,
      day: state.day,
      list: state.news.slice(),
      chronicleGrew: state.chronicle.length > state.chronicleBefore,
      newsInChronicle: state.chronicle.filter((e) => e.type === "haber").length,
    };
  });
  add(
    "Haber üretilir: tarih/ülke/açıklama dolu",
    gen.item &&
      gen.item.day === gen.day &&
      typeof gen.item.text === "string" &&
      gen.item.text.length > 5 &&
      gen.item.category.length > 0 &&
      gen.list.length === 1,
    JSON.stringify(gen.item),
  );
  add(
    "Haber anında kroniğe yazılır (kalıcı)",
    gen.chronicleGrew && gen.newsInChronicle >= 1,
    `kronik haberi: ${gen.newsInChronicle}`,
  );

  // ---- 4 Panel: kategori + gün + açıklama ----
  const panel = await page.evaluate(() => {
    render();
    const items = [...document.querySelectorAll("#news-body .news-item")].map(
      (el) => ({
        category: el.dataset.category ?? "",
        cat: el.querySelector(".news-cat")?.textContent ?? "",
        day: el.querySelector(".news-day")?.textContent ?? "",
        text: el.querySelector(".news-text")?.textContent ?? "",
      }),
    );
    const note = document.querySelector(".news-note")?.textContent ?? "";
    return { items, note };
  });
  add(
    "Panel kategori/gün/açıklama gösteriyor",
    panel.items.length >= 1 &&
      panel.items[0].cat.length > 2 &&
      /^GÜN \d{2}$/.test(panel.items[0].day) &&
      panel.items[0].text.length > 5 &&
      panel.items[0].category.length > 0,
    JSON.stringify(panel.items[0] ?? null),
  );
  add(
    "Panel 'haberler silinmez' notunu taşıyor",
    /silinmez/i.test(panel.note) && /kroniğe/i.test(panel.note),
    panel.note,
  );

  // ---- 5 ESKİ HABERLER SİLİNMEZ ----
  const durable = await page.evaluate(() => {
    const N = globalThis.YeniUfuklarData.news;
    // Çok gün üret; liste limitlensin ama kronik büyümeye devam etsin.
    // 0.28.0: aynı haber 30 gün içinde kroniğe tekrar yazılmaz; günler
    // arası 31 gün bırakılır.
    for (let i = 0; i < N.NEWS_LIMIT + 25; i++) {
      state.day += 31;
      state.newsLastDay = 0;
      N.tick(state, () => 0.01);
    }
    const chronCount = state.chronicle.filter((e) => e.type === "haber").length;
    // Listeyi tamamen temizle → kronik hâlâ duruyor mu?
    const kept = state.chronicle.filter((e) => e.type === "haber").length;
    state.news = [];
    N.normalizeState(state);
    return {
      listLen: state.news.length,
      listCap: N.NEWS_LIMIT,
      chronBefore: chronCount,
      chronAfter: state.chronicle.filter((e) => e.type === "haber").length,
      kept,
    };
  });
  add(
    "Eski haberler silinmez: liste limitlenir, kronik büyümeye devam eder",
    durable.chronBefore > durable.listCap &&
      durable.chronAfter === durable.chronBefore &&
      durable.listLen === 0,
    JSON.stringify(durable),
  );

  // ---- 6 Günlük akış: advanceDay → daily.tick → news.tick ----
  const flow = await page.evaluate(() => {
    const before = state.news.length;
    state.paused = false;
    state.nextEventDay = state.day + 999;
    // C10 yuvası gerçekten news.tick'i çağırıyor mu?
    state.newsLastDay = 0;
    const hook = globalThis.YeniUfuklarData.daily.tick(state);
    for (let i = 0; i < 12; i++) {
      state.newsLastDay = 0; // her gün yayın şansı (test amaçlı)
      advanceDay();
    }
    return {
      before,
      after: state.news.length,
      hookShape: Boolean(hook && Array.isArray(hook.ran) && "news" in hook),
      day: state.day,
    };
  });
  add(
    "Günlük akış: advanceDay → daily yuvası → haber üretimi",
    flow.hookShape && flow.after > flow.before && flow.day >= 13,
    JSON.stringify(flow),
  );

  // ---- 7 Eski kayıt ----
  const legacy = await page.evaluate(() => {
    const N = globalThis.YeniUfuklarData.news;
    const old = { day: 4, countryId: "turkiye" };
    N.normalizeState(old);
    const dirty = {
      news: [
        { id: "n1", category: "ekonomi", text: "x", day: 5 },
        { id: "n2", category: "bozuk", text: "y", day: 5 },
        "junk",
      ],
      newsLastDay: -3,
    };
    N.normalizeState(dirty);
    return {
      hasNews: Array.isArray(old.news),
      len: old.news.length,
      lastDay: old.newsLastDay,
      valid: dirty.news.length,
      canTick: typeof N.tick === "function",
    };
  });
  add(
    "Eski kayıt (news alanı yok) bozulmadan tamamlanıyor",
    legacy.hasNews &&
      legacy.len === 0 &&
      legacy.lastDay === 0 &&
      legacy.valid === 1 &&
      legacy.canTick,
    JSON.stringify(legacy),
  );

  // ---- 8 Konsol ----
  add(
    "Konsol hatası yok",
    errors.length === 0,
    errors.slice(0, 3).join(" | ") || "temiz",
  );

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
