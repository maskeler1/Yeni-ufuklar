"use strict";

// 0.93.0 — Aşama 22: yatay telefon ve tablet (madde 86, 97, 98; Ö40,
// Ö53). Dokunmatik bağlamda (pointer: coarse) 800×360, 640×360, 768×1024 ve
// 1024×768'de her sekmede bütün kartlar açıkken görünen her dokunma hedefi
// en az 44×44 px; birkaç pencere ve Menü de ölçülür. 640×360 ve 800×360'ta
// sabit/yapışkan çubuklar içeriğe en az 250 px bırakır, kurulumda Başla ilk
// ekranda, sayfa yana kaymaz. Geri tuşu (popstate) açık pencereyi ve Menü'yü
// kapatır; oyun başlamadan kurulum ekranında geçmişe kayıt eklenmez.
// Dışa aktarma bildirimi kayıt koduna yönlendirir.
//
// Çalıştırma: node tests/e2e/yatay-tablet.js   (sunucu 8080 açıkken)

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
const VIEWS = [
  { width: 800, height: 360, mobile: true, landscape: true },
  { width: 640, height: 360, mobile: true, landscape: true },
  { width: 768, height: 1024, mobile: true, landscape: false },
  { width: 1024, height: 768, mobile: false, landscape: false },
];
const MIN_TARGET = 44;
const MIN_CONTENT = 250;

// Görünen dokunma hedefleri (kök verilirse yalnız onun içi).
const measure = (page, root) =>
  page.evaluate(
    ({ minTarget, rootSel }) => {
      const scope = rootSel ? document.querySelector(rootSel) : document.body;
      if (!scope) return { small: ["kök yok"], count: 0 };
      const top = [...document.querySelectorAll("dialog[open]")].pop();
      const visible = (el) => {
        if (el.closest("[hidden], .visually-hidden, .skip-link")) return false;
        if (el.closest("dialog:not([open])")) return false;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        const st = getComputedStyle(el);
        return (
          st.visibility !== "hidden" &&
          st.display !== "none" &&
          Number(st.opacity) > 0.05
        );
      };
      const nameOf = (el) =>
        el.id ||
        el.getAttribute("aria-label") ||
        el.textContent.trim().replace(/\s+/g, " ").slice(0, 24) ||
        el.className;
      const small = [];
      let count = 0;
      const sel =
        "button, select, input:not([type=hidden]), textarea, summary, [role=tab], [role=button], a[href]";
      for (const el of scope.querySelectorAll(sel)) {
        if (!visible(el)) continue;
        if (!rootSel && top && !top.contains(el)) continue;
        if (el.matches(".inline-link, p a, li a") || el.closest("svg"))
          continue;
        count += 1;
        let r = el.getBoundingClientRect();
        const label = el.closest("label");
        if (label && (el.type === "checkbox" || el.type === "radio"))
          r = label.getBoundingClientRect();
        if (r.width < minTarget - 0.5 || r.height < minTarget - 0.5)
          small.push(
            `${nameOf(el)} ${Math.round(r.width)}×${Math.round(r.height)}`,
          );
      }
      return { small: [...new Set(small)], count };
    },
    { minTarget: MIN_TARGET, rootSel: root || null },
  );

// Sayfa kaydırılmışken sahnenin ortasındaki dikey çizgiyi örten sabit ve
// yapışkan öğeler çıkarılınca içeriğe kalan yükseklik.
const contentHeight = (page) =>
  page.evaluate(async () => {
    window.scrollTo(0, 600);
    await new Promise((r) => setTimeout(r, 120));
    const stage = document.querySelector(".stage").getBoundingClientRect();
    const x = stage.left + stage.width / 2;
    const spans = [];
    for (const el of document.querySelectorAll("body *")) {
      const st = getComputedStyle(el);
      if (st.position !== "fixed" && st.position !== "sticky") continue;
      if (el.closest("dialog, .toast, .skip-link, [hidden], .stage")) continue;
      if (st.display === "none" || st.visibility === "hidden") continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.left > x || r.right < x) continue;
      const a = Math.max(0, r.top);
      const b = Math.min(innerHeight, r.bottom);
      if (b > a) spans.push([a, b]);
    }
    spans.sort((p, q) => p[0] - q[0]);
    let covered = 0;
    let end = -1;
    for (const [a, b] of spans) {
      const from = Math.max(a, end);
      if (b > from) {
        covered += b - from;
        end = b;
      }
    }
    window.scrollTo(0, 0);
    return Math.round(innerHeight - covered);
  });

const openCards = (page) =>
  page.evaluate(() => {
    document
      .querySelectorAll(".panel.is-collapsed .panel-collapse")
      .forEach((x) => x.click());
    document.querySelectorAll(".stage details, .panel details").forEach((d) => {
      d.open = true;
    });
  });

const closeDialogs = (page) =>
  page.evaluate(() =>
    document.querySelectorAll("dialog[open]").forEach((d) => d.close()),
  );

const playDays = (page, days) =>
  page.evaluate((n) => {
    const keep = globalThis.render;
    globalThis.render = function () {};
    for (let i = 0; i < n && !state.ended; i += 1) {
      if (typeof currentEvent !== "undefined" && currentEvent) {
        try {
          resolveEvent(0);
        } catch {
          /* seçilemeyen olay: gün yine ilerler */
        }
      }
      document.querySelectorAll("dialog[open]").forEach((d) => d.close());
      state.paused = false;
      advanceDay();
    }
    globalThis.render = keep;
    render();
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    state.paused = true;
    return state.day;
  }, days);

const DIALOGS = [
  ["profil", "#profile-dialog", () => openProfile()],
  ["yuvalar", "#slots-dialog", () => openSlots()],
  ["elçi", "#envoy-dialog", () => openEnvoy("japonya")],
  [
    "savaş istihbaratı",
    "#war-intel-dialog",
    () => {
      state.money = 1e12;
      state.day = Math.max(state.day, 40);
      openWarIntel("almanya");
    },
  ],
];

async function runView(browser, view, results) {
  const tag = `${view.width}×${view.height}`;
  const add = (name, ok, detail) =>
    results.push({ name: `${tag}: ${name}`, ok: Boolean(ok), detail });
  const context = await browser.newContext({
    viewport: { width: view.width, height: view.height },
    isMobile: view.mobile,
    hasTouch: true,
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto(BASE_URL, { waitUntil: "load" });
  await page.waitForTimeout(250);

  const env = await page.evaluate(() => ({
    coarse: matchMedia("(pointer: coarse)").matches,
    history: history.length,
    viewport: document.querySelector('meta[name="viewport"]').content,
  }));
  add("Dokunmatik bağlam (pointer: coarse)", env.coarse, JSON.stringify(env));
  add(
    "viewport-fit=cover (madde 97)",
    /viewport-fit=cover/.test(env.viewport),
    env.viewport,
  );

  // Kurulum: Başla ilk ekranda; hedefler; oyun yokken geri tuşu kaydı yok.
  await page.click('.country-option[data-country="turkiye"]');
  const start = await page.evaluate(() => {
    const r = document.getElementById("start-button").getBoundingClientRect();
    return {
      bottom: Math.round(r.bottom),
      h: innerHeight,
      hist: history.length,
    };
  });
  if (view.landscape)
    add(
      "Kurulumda Başla düğmesi ilk ekranda",
      start.bottom <= start.h,
      JSON.stringify(start),
    );
  add(
    "Oyun başlamadan geri tuşu kurulumu yakalamıyor (uygulamadan çıkılır)",
    start.hist === env.history,
    `${env.history}→${start.hist}`,
  );
  const setup = await measure(page, "#setup-dialog");
  add(
    "Kurulumda dokunma hedefleri en az 44×44",
    setup.small.length === 0 && setup.count > 0,
    setup.small.join("; ") || `${setup.count} hedef`,
  );
  await page.selectOption("#difficulty-select", "easy");
  await page.click("#start-button");
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    globalThis.YeniUfuklarData.tutorial.skip(state);
    render();
  });
  await playDays(page, 60);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  add("Sayfa yana kaymıyor", overflow <= 1, `taşma=${overflow}`);
  if (view.landscape) {
    const content = await contentHeight(page);
    add(
      `Kaydırılmışken içeriğe en az ${MIN_CONTENT} px kalıyor`,
      content >= MIN_CONTENT,
      `${content} px`,
    );
    const bars = await page.evaluate(() => ({
      top: getComputedStyle(document.querySelector(".topbar")).position,
      tabs: (() => {
        const r = document.querySelector(".side-tabs").getBoundingClientRect();
        return { left: Math.round(r.left), w: Math.round(r.width) };
      })(),
      stageLeft: Math.round(
        document.querySelector(".stage").getBoundingClientRect().left,
      ),
    }));
    add(
      "Ö53: üst çubuk yapışkan değil, sekmeler solda sütun",
      // 0.0.0-a26 — Y3: üst çubuk `relative` (kendi katmanı, Menü içeriğin
      // önünde); yapışkan ya da sabit olmaması yeterli.
      !["sticky", "fixed"].includes(bars.top) &&
        bars.tabs.w <= 96 &&
        bars.tabs.left + bars.tabs.w <= bars.stageLeft,
      JSON.stringify(bars),
    );
  }

  for (const tab of TABS) {
    await page.evaluate(
      (t) => document.querySelector(`.side-tab[data-tab="${t}"]`)?.click(),
      tab,
    );
    await page.waitForTimeout(120);
    await openCards(page);
    await page.waitForTimeout(150);
    const m = await measure(page);
    add(
      `${tab}: dokunma hedefleri en az 44×44`,
      m.small.length === 0 && m.count > 0,
      m.small.slice(0, 8).join("; ") || `${m.count} hedef`,
    );
  }

  for (const [name, sel, open] of DIALOGS) {
    await closeDialogs(page);
    await page.evaluate(open);
    await page.waitForTimeout(200);
    const isOpen = await page.evaluate(
      (s) => document.querySelector(s)?.open,
      sel,
    );
    if (!isOpen) {
      add(`${name} penceresi açıldı`, false, sel);
      continue;
    }
    const m = await measure(page, sel);
    add(
      `${name} penceresi: hedefler en az 44×44`,
      m.small.length === 0,
      m.small.join("; ") || `${m.count} hedef`,
    );
  }
  await closeDialogs(page);

  // Menü açıkken
  await page.click("#tools-button");
  await page.waitForTimeout(150);
  const menu = await measure(page, "#tools-panel");
  add(
    "Menü: hedefler en az 44×44",
    menu.small.length === 0 && menu.count > 0,
    menu.small.join("; ") || `${menu.count} hedef`,
  );

  // Ö40: geri tuşu Menü'yü kapatır.
  const menuBack = await page.evaluate(async () => {
    const before = history.length;
    history.back();
    await new Promise((r) => setTimeout(r, 200));
    return {
      before,
      closed: document.getElementById("tools-panel").hidden,
    };
  });
  add(
    "Ö40: geri tuşu Menü'yü kapatıyor",
    menuBack.closed,
    JSON.stringify(menuBack),
  );

  // Ö40: geri tuşu açık pencereyi kapatır; pencere düğmeyle kapanınca
  // eklenen kayıt geri alınır (sonraki geri tuşu boşa gitmez).
  const dialogBack = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const base = history.length;
    openProfile();
    await wait(100);
    const armed = history.state && history.state.novaLayer === true;
    history.back();
    await wait(200);
    const closedByBack = !document.getElementById("profile-dialog").open;
    openProfile();
    await wait(100);
    document.getElementById("profile-done").click();
    await wait(250);
    return {
      armed,
      closedByBack,
      afterButton: !(history.state && history.state.novaLayer),
      base,
      now: history.length,
    };
  });
  add(
    "Ö40: geri tuşu açık pencereyi kapatıyor",
    dialogBack.armed && dialogBack.closedByBack,
    JSON.stringify(dialogBack),
  );
  add(
    "Ö40: pencere düğmeyle kapanınca geri kaydı geri alınıyor",
    dialogBack.afterButton,
    JSON.stringify(dialogBack),
  );

  // Madde 98: dışa aktarma bildirimi kayıt koduna yönlendirir.
  if (view.width === 640) {
    const toast = await page.evaluate(async () => {
      document.getElementById("export-button").click();
      await new Promise((r) => setTimeout(r, 100));
      return document.getElementById("toast")?.textContent || "";
    });
    add(
      "Madde 98: dışa aktarma bildirimi kayıt kodunu gösteriyor",
      /Kayıt kodunu al/.test(toast),
      toast,
    );
  }

  add("Sayfa hatası yok", errors.length === 0, errors.slice(0, 3).join(" | "));
  await context.close();
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.NOVA_CHROMIUM
      ? { executablePath: process.env.NOVA_CHROMIUM, args: ["--no-sandbox"] }
      : {}),
  });
  const results = [];
  try {
    for (const view of VIEWS) await runView(browser, view, results);
  } catch (error) {
    results.push({
      name: "beklenmeyen hata",
      ok: false,
      detail: String(error),
    });
  }
  await browser.close();
  process.exit(report(results) ? 0 : 1);
})();
