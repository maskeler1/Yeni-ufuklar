"use strict";

// 0.63.0 — telefonda (360 px) dokunma hedefleri, yazı boyu ve
// erişilebilirlik. Her sekmede görünen düğme, seçici ve giriş kutusu en az
// 44×44 px; görünen yazılar en az 10 px; alt sekme adları kesilmez; axe
// ciddi/kritik ihlal bulmaz; savaş ilanı iki adımlı onay ister.
//
// Çalıştırma: node tests/e2e/telefon-dokunma.js   (sunucu 8080 açıkken)

const fs = require("node:fs");

if (
  !process.env.PLAYWRIGHT_BROWSERS_PATH &&
  fs.existsSync("/opt/playwright/browsers")
) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = "/opt/playwright/browsers";
}
const { chromium } = require("playwright");
const { report, BASE_URL } = require("./harness");

const TABS = [
  "harita",
  "ekonomi",
  "devlet",
  "ordu",
  "diplomasi",
  "arastirma",
  "kayitlar",
];
const MIN_TARGET = 44;
const MIN_FONT = 10;
const axeUrl = "/node_modules/axe-core/axe.min.js";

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

  const page = await browser.newPage({
    viewport: { width: 360, height: 780 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto(BASE_URL, { waitUntil: "load" });

  // Kurulum: "Başla" ilk ekranda görünür (aşağı kaydırmadan).
  await page.click('.country-option[data-country="turkiye"]');
  const start = await page.evaluate(() => {
    const r = document.getElementById("start-button").getBoundingClientRect();
    return { bottom: Math.round(r.bottom), h: innerHeight };
  });
  add(
    "Kurulumda Başla düğmesi ilk ekranda",
    start.bottom <= start.h,
    JSON.stringify(start),
  );
  await page.click("#start-button");
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    // Öğretici açıksa kapat (kendi düğmeleri ayrıca ölçülür).
    document.querySelector("#tutorial-skip, .tutorial-skip")?.click();
  });

  const measure = () =>
    page.evaluate(
      ({ minTarget, minFont }) => {
        const visible = (el) => {
          if (el.closest("[hidden], .visually-hidden, .skip-link"))
            return false;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return false;
          const st = getComputedStyle(el);
          return st.visibility !== "hidden" && st.display !== "none";
        };
        const nameOf = (el) =>
          el.id ||
          el.getAttribute("aria-label") ||
          el.textContent.trim().replace(/\s+/g, " ").slice(0, 24) ||
          el.className;
        const small = [];
        const sel =
          "button, select, input:not([type=hidden]), summary, [role=button], a[href]";
        for (const el of document.querySelectorAll(sel)) {
          if (!visible(el)) continue;
          // Satır içi metin bağlantıları ve harita işaretçileri sayılmaz.
          if (el.matches(".map-marker, .inline-link, p a, li a")) continue;
          const r = el.getBoundingClientRect();
          if (r.width < minTarget - 0.5 || r.height < minTarget - 0.5)
            small.push(
              `${nameOf(el)} ${Math.round(r.width)}×${Math.round(r.height)}`,
            );
        }
        const tiny = [];
        const walker = document.createTreeWalker(
          document.body,
          NodeFilter.SHOW_TEXT,
        );
        const seen = new Set();
        while (walker.nextNode()) {
          const node = walker.currentNode;
          if (!node.textContent.trim()) continue;
          const el = node.parentElement;
          if (!el || seen.has(el) || !visible(el)) continue;
          if (el.closest("svg")) continue;
          seen.add(el);
          const size = parseFloat(getComputedStyle(el).fontSize);
          if (size < minFont - 0.01) tiny.push(`${nameOf(el)} ${size}px`);
        }
        return { small, tiny };
      },
      { minTarget: MIN_TARGET, minFont: MIN_FONT },
    );

  const smallAll = new Map();
  const tinyAll = new Map();
  for (const tab of TABS) {
    await page.evaluate((t) => {
      document.querySelector(`.side-tab[data-tab="${t}"]`)?.click();
      // Diplomasi kartındaki "Diğer" bölümünü de aç.
      for (const d of document.querySelectorAll("details.diplomacy-more"))
        d.open = true;
    }, tab);
    await page.waitForTimeout(150);
    const m = await measure();
    for (const s of m.small)
      smallAll.set(s.replace(/ \d+×\d+$/, ""), s + ` [${tab}]`);
    for (const s of m.tiny) tinyAll.set(s, `${s} [${tab}]`);
  }
  add(
    "360 px'te bütün dokunma hedefleri en az 44×44",
    smallAll.size === 0,
    [...smallAll.values()].join("; "),
  );
  add(
    "360 px'te görünen yazılar en az 10 px",
    tinyAll.size === 0,
    [...tinyAll.values()].slice(0, 30).join("; "),
  );

  // Alt sekme adları kesilmez.
  const cut = await page.evaluate(() =>
    [...document.querySelectorAll(".side-tab-label")]
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.textContent),
  );
  add("Alt sekme adları kesilmiyor", cut.length === 0, cut.join(", "));

  // Menü düğmesinin ve harita işaretçilerinin adı var; sayfada h1 var.
  await page.evaluate(() =>
    document.querySelector('.side-tab[data-tab="harita"]')?.click(),
  );
  // Sekme geçişinin solma animasyonu bitsin (yoksa axe yarı saydam yazıyı
  // ölçer).
  await page.waitForTimeout(800);
  await page.addScriptTag({ url: axeUrl });
  const ax = await page.evaluate(async () => {
    const res = await window.axe.run(document, { resultTypes: ["violations"] });
    return res.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map(
        (v) =>
          `${v.id}: ${v.nodes
            .map(
              (n) =>
                n.target.join(" ") +
                (n.any?.[0]?.data?.fgColor
                  ? ` ${n.any[0].data.fgColor}/${n.any[0].data.bgColor} ${n.any[0].data.contrastRatio}`
                  : ""),
            )
            .slice(0, 4)
            .join(", ")}`,
      );
  });
  add("360 px'te ciddi/kritik axe ihlali yok", ax.length === 0, ax.join(" | "));
  const h1 = await page.evaluate(() => document.querySelectorAll("h1").length);
  add("Sayfada bir h1 var", h1 === 1, `=${h1}`);

  // Savaş ilanı iki adımlı: ilk basış sorar, ikincisi ilan eder.
  const war = await page.evaluate(() => {
    state.money = 1e9;
    state.day = Math.max(state.day, 40);
    const target = state.diplomacy.find((d) => !d.pact && !d.alliance);
    if (target) {
      target.pact = false;
      target.alliance = false;
    }
    openWarIntel(target.countryId);
    const before = (state.wars || []).length;
    confirmDeclareWar?.();
    const afterFirst = (state.wars || []).length;
    confirmDeclareWar?.();
    const afterSecond = (state.wars || []).length;
    return { before, afterFirst, afterSecond };
  });
  add(
    "Savaş ilanı ikinci onayda başlıyor",
    war.afterFirst === war.before && war.afterSecond === war.before + 1,
    JSON.stringify(war),
  );

  add(
    "Telefon turunda sayfa hatası yok",
    errors.length === 0,
    errors.join(" | "),
  );
  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
