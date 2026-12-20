"use strict";

// Madde8 — panel kapanınca harita alanı dolu kalsın: üç sütunlu masaüstü
// grid'inde (ray + ana alan + panel) hiçbir genişlikte boş hücre bırakılmaz.

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(150);

  const measure = () =>
    page.evaluate(() => {
      window.scrollTo(0, 0);
      const dash = document.querySelector(".dashboard");
      const kids = [...dash.children].map((el) => {
        const r = el.getBoundingClientRect();
        return {
          cls: el.className.split(" ")[0],
          w: Math.round(r.width),
          x: Math.round(r.x),
          y: Math.round(r.y),
        };
      });
      const map = document.querySelector(".map-canvas").getBoundingClientRect();
      return {
        closed: document.body.classList.contains("side-panel-closed"),
        cols: getComputedStyle(dash).gridTemplateColumns,
        dashW: Math.round(dash.getBoundingClientRect().width),
        kids,
        map: Math.round(map.width),
        vw: window.innerWidth,
      };
    });

  const byClass = (m, cls) => m.kids.find((k) => k.cls === cls);

  // ---- 1440: panel açıkken üç sütun, kapanınca harita tam genişlik ----
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.waitForTimeout(120);
  let m = await measure();
  const rail1440 = byClass(m, "side-tabs");
  const main1440 = byClass(m, "main-column");
  const side1440 = byClass(m, "side-column");
  add(
    "1440px: ray + ana alan + panel yan yana",
    rail1440.w <= 90 &&
      main1440.w > 400 &&
      side1440.w > 300 &&
      rail1440.x < main1440.x &&
      main1440.x < side1440.x &&
      side1440.y === main1440.y,
    JSON.stringify(m),
  );

  await page.click('.side-tab[data-tab="ekonomi"]');
  await page.waitForTimeout(120);
  m = await measure();
  add(
    "1440px: panel kapanınca harita alanı doluyor",
    m.closed === true && m.map >= m.vw - 260 && byClass(m, "side-tabs").w <= 90,
    JSON.stringify({ map: m.map, vw: m.vw, cols: m.cols }),
  );
  await page.click('.side-tab[data-tab="ekonomi"]'); // geri aç
  await page.waitForTimeout(100);

  // ---- 1100px: eski iki sütunlu kural boş hücre bırakıyordu ----
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.waitForTimeout(150);
  m = await measure();
  const rail1100 = byClass(m, "side-tabs");
  const main1100 = byClass(m, "main-column");
  const side1100 = byClass(m, "side-column");
  add(
    "1100px: ray dar, ana alan geniş, panel aynı satırda (boş hücre yok)",
    rail1100.w <= 90 &&
      main1100.w >= Math.round(m.vw * 0.5) &&
      side1100.w >= 250 &&
      rail1100.x < main1100.x &&
      main1100.x < side1100.x &&
      side1100.y === main1100.y,
    JSON.stringify(m),
  );

  await page.click('.side-tab[data-tab="ekonomi"]');
  await page.waitForTimeout(120);
  m = await measure();
  const mainClosed = byClass(m, "main-column");
  add(
    "1100px: panel kapanınca ana alan tüm genişliği alıyor",
    m.closed === true && mainClosed.w >= m.vw - 200 && m.map >= m.vw - 260,
    JSON.stringify({ main: mainClosed.w, map: m.map, vw: m.vw }),
  );
  await page.click('.side-tab[data-tab="ekonomi"]');
  await page.waitForTimeout(100);

  // ---- 800px: ray tam genişliğe taşmamalı, panel alt satırı doldurmalı ----
  await page.setViewportSize({ width: 800, height: 900 });
  await page.waitForTimeout(150);
  m = await measure();
  const rail800 = byClass(m, "side-tabs");
  const main800 = byClass(m, "main-column");
  const side800 = byClass(m, "side-column");
  add(
    "800px: ray sabit, ana alan daralmıyor, panel alt satırı tam dolduruyor",
    rail800.w <= 90 &&
      main800.w >= 500 &&
      side800.w >= m.dashW - 4 &&
      side800.y > main800.y,
    JSON.stringify(m),
  );

  await page.click('.side-tab[data-tab="ekonomi"]');
  await page.waitForTimeout(120);
  m = await measure();
  add(
    "800px: panel kapanınca boş alan kalmıyor",
    m.closed === true && byClass(m, "main-column").w >= m.vw - 140,
    JSON.stringify(m),
  );

  add("Konsol hatası yok", errors.length === 0, errors.join(" | "));

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("Madde8 doğrulaması çöktü:", error);
  process.exit(1);
});
