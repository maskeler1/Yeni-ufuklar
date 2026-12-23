"use strict";

// FAZ C2 — Dünya ekonomileri e2e kontrolü:
//167 ülkenin canlı ekonomisi, günlük tik, petrol göstergesi, canlı bilgi
// paneli, şok/ticaret API'leri, kayıt anahtarı ve konsol temizliği.
//
// Çalıştırma: node tests/e2e/faz-c2.js   (sunucu 8080 açıkken)

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(400);

  // ---- 1/12 Kayıt kurulumu ----
  const init = await page.evaluate(() => {
    const w = state.worldEcon;
    return {
      has: Boolean(w),
      count: w ? Object.keys(w.countries).length : 0,
      expected: globalThis.YeniUfuklarData.world.COUNTRIES.length,
      oil: w?.oilPrice,
      tur: w?.countries?.TUR ? Object.keys(w.countries.TUR).length : 0,
    };
  });
  add(
    "Oyun başında dünya ekonomisi kuruluyor",
    init.has && init.count === init.expected && init.count === 167,
    `${init.count}/${init.expected}`,
  );
  add(
    "Petrol fiyatı geçerli aralıkta",
    init.oil >= 25 && init.oil <= 180,
    String(init.oil),
  );
  add(
    "Her ülke kaydında yeterli alan var",
    init.tur >= 25,
    `TUR alanı=${init.tur}`,
  );

  // ---- 2/12 Günlük tik değerleri hareket ettiriyor ----
  const before = await page.evaluate(() => ({
    gdp: state.worldEcon.countries.FRA.gdp,
    oil: state.worldEcon.oilPrice,
    day: state.day,
  }));
  for (let i = 0; i < 5; i += 1) {
    await page.evaluate(() => advanceDay());
    await page.waitForTimeout(40);
  }
  const after = await page.evaluate(() => ({
    gdp: state.worldEcon.countries.FRA.gdp,
    oil: state.worldEcon.oilPrice,
    day: state.day,
    tick: state.worldEcon.tick,
  }));
  add(
    "5 gün sonra GSYİH ve petrol değişiyor",
    after.day === before.day + 5 &&
      after.gdp !== before.gdp &&
      after.tick === after.day,
    `gün ${before.day}→${after.day}, GSYİH ${Math.round(before.gdp)}→${Math.round(after.gdp)}, petrol ${before.oil.toFixed(1)}→${after.oil.toFixed(1)}`,
  );

  // ---- 3/12 Petrol göstergesi arayüzde ----
  const oilUi = await page.evaluate(() => ({
    text: document.getElementById("oil-price")?.textContent,
    visible: Boolean(document.getElementById("oil-price")?.offsetParent),
  }));
  add(
    "Petrol göstergesi arayüzde görünüyor",
    oilUi.visible && /^\$\d+[.,]\d$/.test(oilUi.text || ""),
    String(oilUi.text),
  );

  // ---- 4/12 Canlı bilgi paneli ----
  await page.evaluate(() =>
    globalThis.YeniUfuklarData.worldMap.selectCountry("FRA"),
  );
  await page.waitForTimeout(150);
  const live = await page.evaluate(() => {
    const g = (id) => document.getElementById(id)?.textContent;
    const cls = (id) =>
      document.getElementById(id)?.classList.contains("map-stat-live");
    return {
      gdp: g("map-stat-gdp"),
      growth: g("map-stat-growth"),
      policy: g("map-stat-policy"),
      debt: g("map-stat-debt"),
      reserves: g("map-stat-reserves"),
      exports: g("map-stat-exports"),
      imports: g("map-stat-imports"),
      tradebal: g("map-stat-tradebal"),
      daily: g("map-stat-daily"),
      gdpLive: cls("map-stat-gdp"),
      growthLive: cls("map-stat-growth"),
      empty: [
        "map-stat-growth",
        "map-stat-policy",
        "map-stat-debt",
        "map-stat-reserves",
        "map-stat-exports",
        "map-stat-imports",
        "map-stat-tradebal",
        "map-stat-daily",
      ].filter((id) => !g(id) || g(id) === "—"),
    };
  });
  add(
    "Bilgi panelinin C2 alanları dolu",
    live.empty.length === 0,
    live.empty.length ? `boş: ${live.empty.join(", ")}` : "tamam",
  );
  add(
    "Ekonomi alanları canlı olarak işaretli",
    live.gdpLive && live.growthLive,
    `gdp=${live.gdpLive} growth=${live.growthLive}`,
  );
  add(
    "Büyüme/oran biçimlendirmesi doğru",
    /^[+−]%\d+,\d$/.test(live.growth || "") &&
      /^−?(R\$|[₺$€¥₹])\d/.test(live.debt || ""),
    `${live.growth} / ${live.debt}`,
  );

  // ---- 5/12 Petrol şoku ----
  const oilShock = await page.evaluate(() => {
    const E = globalThis.YeniUfuklarData.worldEcon;
    const before = E.oilPrice(state);
    E.applyShock(state, "SAU", "oil", 50, state.day);
    return { before, after: E.oilPrice(state) };
  });
  add(
    "Petrol şoku fiyatı yükseltiyor",
    oilShock.after > oilShock.before,
    `${oilShock.before.toFixed(1)} → ${oilShock.after.toFixed(1)}`,
  );

  // ---- 6/12 Savaş şoku ----
  const warShock = await page.evaluate(() => {
    const E = globalThis.YeniUfuklarData.worldEcon;
    const before = E.snapshot(state, "SYR").gdp;
    E.applyShock(state, "SYR", "war", -50, state.day);
    const hit = E.snapshot(state, "SYR").gdp;
    return { before, hit, dropped: hit < before };
  });
  add(
    "Savaş şoku anında GSYİH düşürüyor",
    warShock.dropped,
    `${Math.round(warShock.before)} → ${Math.round(warShock.hit)}`,
  );

  // ---- 7/12 Ticaret anlaşması ----
  const trade = await page.evaluate(() => {
    const E = globalThis.YeniUfuklarData.worldEcon;
    const before = E.snapshot(state, "TUR").exports;
    E.addTradePartner(state, "TUR", "JPN");
    const after = E.snapshot(state, "TUR").exports;
    return {
      before,
      after,
      partners: E.snapshot(state, "TUR").tradePartners,
      reverse: E.snapshot(state, "JPN").tradePartners,
    };
  });
  add(
    "Ticaret anlaşması ihracatı artırıyor",
    trade.after > trade.before &&
      trade.partners.includes("JPN") &&
      trade.reverse.includes("TUR"),
    `${Math.round(trade.before)} → ${Math.round(trade.after)}, ortak=${trade.partners.join(",")}`,
  );

  // ---- 8/12 Politika karar mekanizması ----
  const policy = await page.evaluate(() => {
    const E = globalThis.YeniUfuklarData.worldEcon;
    const seen = new Set();
    for (let i = 0; i < 60; i += 1) {
      state.day += 1;
      E.tickDaily(state, Math.random);
      seen.add(state.worldEcon.countries.TUR.policy);
    }
    return {
      seen: [...seen],
      last: state.worldEcon.countries.TUR.lastDecisionDay,
    };
  });
  add(
    "Politika karar mekanizması çalışıyor",
    policy.seen.length >= 1 && policy.last > 0,
    `görülen=${policy.seen.join(",")} sonKarar=${policy.last}`,
  );

  // ---- 9/12 Kayıt anahtarı (STATE_KEYS) ----
  const sanitize = await page.evaluate(() => {
    const had = Boolean(state.worldEcon);
    globalThis.YeniUfuklarData.sanitizeState(state);
    return { had, has: Boolean(state.worldEcon) };
  });
  add(
    "sanitizeState dünya ekonomisini silmiyor",
    sanitize.had && sanitize.has,
    JSON.stringify(sanitize),
  );

  // ---- 10/12 Eski kayıt geçişi (alanı sil → yeniden kur) ----
  const migrate = await page.evaluate(() => {
    const snapshot = JSON.parse(JSON.stringify(state.worldEcon));
    delete state.worldEcon;
    const had = Boolean(state.worldEcon);
    globalThis.YeniUfuklarData.worldEcon.ensure(state);
    return {
      had,
      has: Boolean(state.worldEcon),
      count: Object.keys(state.worldEcon.countries).length,
      oilKept: snapshot.oilPrice,
      oilNow: state.worldEcon.oilPrice,
    };
  });
  add(
    "Eski kayıt (worldEcon yok) bozulmadan tamamlanıyor",
    !migrate.had && migrate.has && migrate.count === 167,
    `ülke=${migrate.count}`,
  );

  // ---- 11/12 Tüm ülkelerde geçerli değerler ----
  const health = await page.evaluate(() => {
    const E = globalThis.YeniUfuklarData.worldEcon;
    for (let i = 0; i < 30; i += 1) {
      state.day += 1;
      E.tickDaily(state, Math.random);
    }
    const bad = [];
    for (const [iso, c] of Object.entries(state.worldEcon.countries)) {
      for (const f of [
        "gdp",
        "debt",
        "exports",
        "imports",
        "reserves",
        "industry",
        "tourism",
      ]) {
        if (!Number.isFinite(c[f]) || c[f] < 0) bad.push(`${iso}.${f}`);
      }
      if (
        !Number.isFinite(c.inflation) ||
        c.inflation < -6 ||
        c.inflation > 300
      )
        bad.push(`${iso}.inflation`);
      if (
        !Number.isFinite(c.unemployment) ||
        c.unemployment < 0.1 ||
        c.unemployment > 40
      )
        bad.push(`${iso}.unemployment`);
      if (!Number.isFinite(c.growth) || c.growth < -12 || c.growth > 15)
        bad.push(`${iso}.growth`);
    }
    return { bad: bad.slice(0, 6), total: bad.length };
  });
  add(
    "30 gün sonra167 ülke de geçerli",
    health.total === 0,
    health.total ? `hatalı=${health.total} ${health.bad.join(",")}` : "temiz",
  );

  // ---- 12/12 Konsol temizliği ----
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
