"use strict";

// 0.52.0 — telefonda Menü: 360 ve 412 px'te ☰ açılınca menüdeki her düğme
// ekranda görünmeli ve dokunulabilir olmalı (üstünde başka öğe olmamalı).
// Eskiden üst çubuk dikeyde kırpıldığı için 15 düğmenin 11'i örtülüydü.
//
// Çalıştırma: node tests/e2e/telefon-menu.js   (sunucu 8080 açıkken)

const fs = require("node:fs");

if (
  !process.env.PLAYWRIGHT_BROWSERS_PATH &&
  fs.existsSync("/opt/playwright/browsers")
) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = "/opt/playwright/browsers";
}
const { chromium } = require("playwright");
const { report, BASE_URL } = require("./harness");

(async () => {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.NOVA_CHROMIUM
      ? { executablePath: process.env.NOVA_CHROMIUM, args: ["--no-sandbox"] }
      : {}),
  });
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  for (const width of [360, 412, 1366]) {
    const phone = width < 600;
    const page = await browser.newPage({
      viewport: { width, height: phone ? 780 : 768 },
      isMobile: phone,
      hasTouch: phone,
      colorScheme: "dark",
    });
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(BASE_URL, { waitUntil: "load" });
    await page.click('.country-option[data-country="turkiye"]');
    await page.click("#start-button");
    await page.waitForTimeout(300);
    await page.click("#tools-button");
    await page.waitForTimeout(150);
    const m = await page.evaluate(() => {
      const panel = document.getElementById("tools-panel");
      const blocked = [];
      let total = 0;
      for (const b of panel.querySelectorAll("button, select")) {
        if (b.closest("[hidden]")) continue;
        total += 1;
        const r = b.getBoundingClientRect();
        const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2));
        const y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
        const top = document.elementFromPoint(x, y);
        const inView = r.top >= 0 && r.bottom <= innerHeight && r.width > 0;
        if (!inView || !(top === b || b.contains(top)))
          blocked.push(b.id || b.textContent.trim().slice(0, 20));
      }
      return {
        open: !panel.hidden,
        total,
        blocked,
        sheet: panel.classList.contains("tools-sheet"),
      };
    });
    add(
      `${width} px: Menü açılıyor ve ${m.total} düğmenin hepsine dokunulabiliyor`,
      m.open && m.total >= 10 && m.blocked.length === 0,
      JSON.stringify(m),
    );
    add(
      `${width} px: ${phone ? "alt sayfa olarak" : "üst çubukta"} açılıyor`,
      m.sheet === phone,
      `sheet=${m.sheet}`,
    );
    // Menüdeki bir düğmeye basmak menüyü kendiliğinden kapatmamalı;
    // dışarı dokunmak kapatmalı ve kutu yerine dönmeli.
    await page.click("#tools-panel", { position: { x: 5, y: 5 } });
    const stillOpen = await page.evaluate(
      () => !document.getElementById("tools-panel").hidden,
    );
    await page.mouse.click(3, 120);
    const closed = await page.evaluate(() => {
      const panel = document.getElementById("tools-panel");
      return {
        hidden: panel.hidden,
        home: panel.parentElement?.id === "tools-menu",
      };
    });
    add(
      `${width} px: içeri dokunmak açık bırakıyor, dışarı dokunmak kapatıyor`,
      stillOpen && closed.hidden && closed.home,
      JSON.stringify({ stillOpen, ...closed }),
    );
    add(
      `${width} px: sayfa hatası yok`,
      errors.length === 0,
      errors.join("; "),
    );
    await page.close();
  }

  await browser.close();
  process.exit(report(results) ? 0 : 1);
})();
