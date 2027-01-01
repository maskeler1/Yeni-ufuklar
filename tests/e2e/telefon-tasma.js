"use strict";

// 0.0.0-a26 — Y2 (madde 37'nin kalanı): 412 ve 430 px telefonda 1.100. gün
// kaydıyla sayfa yana taşmamalı, alt sekme çubuğunun yedi sekmesi de ekranda
// kalmalı. Eskiden diplomasi düğmeleri 44 px'e sıkışıyor, taşan yazıları
// ("☮ Normalizasyon") sayfayı 412 px'te 9, 430 px'te 5 px genişletiyor ve
// "Kayıtlar" sekmesi ekran dışına düşüyordu. Kayıt, telefon oyuncusunun
// kullandığı 1.100. gün oyunudur (acemi, Türkiye Kolay, tohum 7).
//
// Çalıştırma: node tests/e2e/telefon-tasma.js   (sunucu 8080 açıkken)

const fs = require("node:fs");

if (
  !process.env.PLAYWRIGHT_BROWSERS_PATH &&
  fs.existsSync("/opt/playwright/browsers")
) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = "/opt/playwright/browsers";
}
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const { report, BASE_URL } = require("./harness");

const SEKMELER = [
  "harita",
  "ekonomi",
  "devlet",
  "ordu",
  "diplomasi",
  "arastirma",
  "kayitlar",
];

(async () => {
  const root = path.join(__dirname, "../..");
  const surucu = await import(
    pathToFileURL(path.join(root, "tools/oyuncu/surucu.mjs")).href
  );
  const { personalar } = await import(
    pathToFileURL(path.join(root, "tools/oyuncu/personalar.mjs")).href
  );
  const gec = surucu.oyna(personalar.acemi, {
    ulke: "turkiye",
    zorluk: "kolay",
    tohum: 7,
    gun: 1100,
    kayitAraligi: 0,
    kayitMetni: true,
  });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.NOVA_CHROMIUM
      ? { executablePath: process.env.NOVA_CHROMIUM, args: ["--no-sandbox"] }
      : {}),
  });
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  const olc = () => {
    const vw = visualViewport.width;
    const disari = [...document.querySelectorAll(".side-tab")]
      .filter((b) => {
        const r = b.getBoundingClientRect();
        return r.width > 0 && (r.right > vw + 0.5 || r.left < -0.5);
      })
      .map((b) => b.dataset.tab);
    const sikisik = [...document.querySelectorAll(".diplomacy-actions button")]
      .filter(
        (b) =>
          b.getBoundingClientRect().width > 0 &&
          b.scrollWidth > b.clientWidth + 1,
      )
      .map((b) => b.textContent.trim().slice(0, 20));
    return {
      tasma: Math.max(0, Math.round(document.documentElement.scrollWidth - vw)),
      disari,
      sikisik: [...new Set(sikisik)].slice(0, 4),
    };
  };

  for (const [width, height] of [
    [360, 800],
    [412, 915],
    [430, 932],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
      colorScheme: "dark",
    });
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(BASE_URL, { waitUntil: "load" });
    await page.click('.country-option[data-country="turkiye"]');
    await page.click("#start-button");
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      globalThis.YeniUfuklarData.tutorial.skip(state);
      state.paused = true;
      render();
    });
    const yeni = await page.evaluate(olc);
    add(
      `${width} px yeni oyun: sayfa taşmıyor, yedi sekme ekranda`,
      yeni.tasma === 0 && yeni.disari.length === 0,
      JSON.stringify(yeni),
    );
    const acildi = await page.evaluate(async (raw) => {
      const ilk = await applySaveText(raw, "file");
      const ok = ilk || (await applySaveText(raw, "file"));
      for (const d of document.querySelectorAll("dialog[open]")) d.close();
      if (state) state.paused = true;
      render();
      return { ok, day: state?.day ?? null };
    }, gec.kayitMetni);
    add(
      `${width} px: 1.100. gün kaydı açılıyor`,
      acildi.ok && acildi.day >= 1100,
      JSON.stringify(acildi),
    );
    for (const tema of ["koyu", "acik"]) {
      const light = await page.evaluate(
        () => document.documentElement.dataset.theme === "light",
      );
      if ((tema === "acik") !== light)
        await page.evaluate(() =>
          document.getElementById("theme-button")?.click(),
        );
      await page.waitForTimeout(120);
      const kotu = [];
      for (const sekme of SEKMELER) {
        await page.evaluate(
          (t) => document.querySelector(`.side-tab[data-tab="${t}"]`)?.click(),
          sekme,
        );
        await page.waitForTimeout(120);
        const o = await page.evaluate(olc);
        if (o.tasma || o.disari.length || o.sikisik.length)
          kotu.push({ sekme, ...o });
      }
      add(
        `${width} px 1.100. gün (${tema} tema): hiçbir sekmede taşma yok, sekmeler ve diplomasi düğmeleri sığıyor`,
        kotu.length === 0,
        JSON.stringify(kotu.slice(0, 3)),
      );
    }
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
