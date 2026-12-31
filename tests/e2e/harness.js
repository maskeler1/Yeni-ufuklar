"use strict";

const fs = require("node:fs");

// Bu ortamda tarayıcılar /opt altında; normal kurulumlarda varsayılan yol kullanılır.
if (
  !process.env.PLAYWRIGHT_BROWSERS_PATH &&
  fs.existsSync("/opt/playwright/browsers")
) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = "/opt/playwright/browsers";
}

const { chromium } = require("playwright");

const BASE_URL = process.env.GAME_URL || "http://localhost:8080/index.html";

async function openGame(url = BASE_URL) {
  // NOVA_CHROMIUM: Playwright'ın kendi Chromium'u kurulamayan ortamlar
  // (ör. oyuncu ajanlarının kutusu) için başka bir Chromium yolu.
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.NOVA_CHROMIUM
      ? { executablePath: process.env.NOVA_CHROMIUM, args: ["--no-sandbox"] }
      : {}),
  });
  // 0.0.0-a21 — oyun ilk açılışta sistem temasına uyar (Ö41); testler
  // koyu temayla başlar, açık tema ayrıca seçilerek taranır.
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    colorScheme: "dark",
  });
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("requestfailed", (req) => {
    errors.push(
      `requestfailed: ${req.url()} (${(req.failure() || {}).errorText})`,
    );
  });
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(250);
  return { browser, page, errors };
}

function report(results) {
  const failed = results.filter((r) => !r.ok);
  for (const r of results) {
    console.log(
      `${r.ok ? "PASS" : "FAIL"} — ${r.name}${r.detail ? ` :: ${r.detail}` : ""}`,
    );
  }
  console.log(
    `\nSonuç: ${results.length - failed.length}/${results.length} kontrol geçti`,
  );
  return failed.length === 0;
}

module.exports = { openGame, report, BASE_URL };
