"use strict";

// 0.78.0 — görünür telefon ve arayüz hataları (madde 34–39; Ö36–Ö38):
// pencere açıkken bildirim pencerenin içinde görünür, teslim düğmesi "Emin
// misin?" olur, koyu temada pasif ana düğmeler gri, telefonda Toplum kartı
// açılır, diplomasi kartının bilgi satırı pasif düğmeye dokununca nedeni
// yazar, geç oyunda Kayıtlar sayfası 360 px'i taşmaz, istikrar tam sayıdır.
//
// Çalıştırma: node tests/e2e/telefon-gorunur.js   (sunucu 8080 açıkken)

const fs = require("node:fs");

if (
  !process.env.PLAYWRIGHT_BROWSERS_PATH &&
  fs.existsSync("/opt/playwright/browsers")
) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = "/opt/playwright/browsers";
}
const { chromium } = require("playwright");
const { report, BASE_URL } = require("./harness");

const GOLD = "rgb(242, 182, 64)";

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

  const ctx = await browser.newContext({
    viewport: { width: 360, height: 780 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    colorScheme: "dark",
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto(BASE_URL, { waitUntil: "load" });
  await page.waitForTimeout(250);

  const bg = (sel) =>
    page.evaluate((s) => {
      const el = document.querySelector(s);
      return {
        disabled: el.disabled,
        bg: getComputedStyle(el).backgroundColor,
      };
    }, sel);

  // 35 — koyu tema varsayılan; ülke seçilmeden "Ülkeni seç" pasif ve gri.
  const start = await bg("#start-button");
  add(
    "Koyu temada pasif 'Ülkeni seç' altın değil",
    start.disabled && start.bg !== GOLD,
    JSON.stringify(start),
  );

  await page.click('.country-option[data-country="turkiye"]');
  await page.selectOption("#difficulty-select", "easy");
  await page.click("#start-button");
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    globalThis.YeniUfuklarData.tutorial.skip(state);
    state.paused = true;
    render();
  });

  // 36 — Toplum kartı telefonda açılır (dil değişince de düğme durur).
  const tab = async (id) => {
    await page.evaluate(
      (t) => document.querySelector(`.side-tab[data-tab="${t}"]`)?.click(),
      id,
    );
    await page.waitForTimeout(150);
  };
  await tab("devlet");
  const society = async () => {
    const btn = await page.$("#society-panel .panel-collapse");
    if (!btn) return { button: false };
    const closed = await page.evaluate(() =>
      document
        .getElementById("society-panel")
        .classList.contains("is-collapsed"),
    );
    if (closed) await btn.tap();
    await page.waitForTimeout(100);
    return page.evaluate(() => ({
      button: true,
      open: !document
        .getElementById("society-panel")
        .classList.contains("is-collapsed"),
      body: getComputedStyle(document.getElementById("society-body")).display,
    }));
  };
  const socTr = await society();
  await page.evaluate(() => document.getElementById("lang-button").click());
  await page.waitForTimeout(150);
  const socEn = await society();
  await page.evaluate(() => document.getElementById("lang-button").click());
  await page.waitForTimeout(150);
  add(
    "360 px: Toplum ve nüfus kartı açılıyor (TR ve dil değişiminden sonra)",
    socTr.button &&
      socTr.open &&
      socTr.body !== "none" &&
      socEn.button &&
      socEn.open,
    JSON.stringify({ socTr, socEn }),
  );
  const missing = await page.evaluate(() =>
    [...document.querySelectorAll(".stage > .panel[data-group]")]
      .filter(
        (p) =>
          p.id !== "tutorial-panel" &&
          p.querySelector(
            ":scope > .panel-heading, :scope > h2, :scope > header",
          ) &&
          !p.querySelector(".panel-collapse"),
      )
      .map((p) => p.id || p.className),
  );
  add(
    "Dil değişiminden sonra her kartın aç/kapat düğmesi duruyor",
    missing.length === 0,
    missing.join(", "),
  );

  // 39 / Ö36 — diplomasi kartının tek bilgi satırı.
  await tab("diplomasi");
  const dipDefault = await page.evaluate(() =>
    document.querySelector(".diplomacy-card .dip-info")?.textContent.trim(),
  );
  add(
    "Diplomasi kartında bedel satırı var",
    /Pakt/.test(dipDefault || "") && /₺/.test(dipDefault || ""),
    dipDefault,
  );
  const target = await page.evaluate(
    () =>
      document.querySelector(
        '.diplomacy-card button[data-action="alliance"]:disabled',
      )?.dataset.diplomacy ?? null,
  );
  let dipTap = null;
  if (target) {
    await page.tap(
      `.diplomacy-card button[data-diplomacy="${target}"][data-action="alliance"]`,
      { force: true },
    );
    // Yüklü makinede dokunmanın işlenmesi 100 ms'yi geçebiliyor: satır
    // düğmenin ipucuna dönene kadar bekle (en çok 3 sn).
    await page
      .waitForFunction(
        (id) => {
          const btn = document.querySelector(
            `.diplomacy-card button[data-diplomacy="${id}"][data-action="alliance"]`,
          );
          const line = btn
            ?.closest(".diplomacy-card")
            ?.querySelector(".dip-info");
          return line && line.textContent.trim() === btn.title;
        },
        target,
        { timeout: 3000 },
      )
      .catch(() => {});
    // Yeniden çizimden sonra da seçili düğmenin satırı kalır.
    await page.evaluate(() => render());
    dipTap = await page.evaluate((id) => {
      const btn = document.querySelector(
        `.diplomacy-card button[data-diplomacy="${id}"][data-action="alliance"]`,
      );
      const line = btn.closest(".diplomacy-card").querySelector(".dip-info");
      if (!line) return { line: null, title: btn.title, visible: false };
      const r = line.getBoundingClientRect();
      return {
        line: line.textContent.trim(),
        title: btn.title,
        visible: r.width > 0 && r.height > 0,
      };
    }, target);
  }
  add(
    "Pasif İttifak'a dokununca bedel ve nedeni kart satırında görünür",
    dipTap &&
      dipTap.visible &&
      dipTap.line === dipTap.title &&
      /—/.test(dipTap.line),
    JSON.stringify(dipTap),
  );

  // 34 / Ö37 + 35 — barış penceresi.
  await page.evaluate(() => {
    openWarIntel("almanya");
    // Dokunmatikte iki basış: ilki "Emin misin?", ikincisi ilan eder.
    confirmDeclareWar();
    confirmDeclareWar();
    for (let i = 0; i < 2; i += 1) {
      state.paused = false;
      advanceDay();
    }
    state.paused = true;
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    // 0.86.0 — Teslim Ol yalnız cephe aleyhteyken görünür; saldıran
    // oyuncu için cephe 50'nin altına çekilir.
    const war = state.wars.find((w) => w.phase !== "ended");
    war.front = 30;
    openPeace(war.id);
  });
  await page.waitForTimeout(200);
  const sign = await bg("#peace-confirm");
  add(
    "Koyu temada pasif 'Barışı İmzala' altın değil",
    sign.disabled && sign.bg !== GOLD,
    JSON.stringify(sign),
  );
  await page.tap("#peace-surrender");
  await page.waitForTimeout(200);
  const first = await page.evaluate(() => {
    const line = document.querySelector("#peace-dialog .dialog-toast");
    const r = line?.getBoundingClientRect();
    const top = r
      ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      : null;
    return {
      open: document.getElementById("peace-dialog").open,
      label: document.getElementById("peace-surrender").textContent.trim(),
      line: line?.textContent ?? null,
      onTop: Boolean(line && top && (top === line || line.contains(top))),
      inView: Boolean(r && r.top >= 0 && r.bottom <= innerHeight),
    };
  });
  add(
    "360 px: teslimin ilk basışında onay metni pencerenin içinde görünür",
    first.open && first.onTop && first.inView && /₺/.test(first.line || ""),
    JSON.stringify(first),
  );
  add(
    "Teslim düğmesi ilk basışta 'Emin misin?' olur",
    /Emin misin/.test(first.label),
    first.label,
  );
  await page.tap("#peace-surrender");
  await page.waitForTimeout(300);
  const second = await page.evaluate(() => ({
    open: document.getElementById("peace-dialog").open,
    lines: document.querySelectorAll(".dialog-toast").length,
    toast: document.getElementById("toast").className,
    war: state.wars.some((w) => w.phase !== "ended"),
  }));
  add(
    "İkinci basış teslim eder; pencere kapanınca bildirim sayfada görünür",
    !second.open &&
      second.lines === 0 &&
      !second.war &&
      /show/.test(second.toast),
    JSON.stringify(second),
  );

  // 37 + 38 — geç oyun: 1.100. gün.
  await page.evaluate(() => {
    const keep = globalThis.render;
    globalThis.render = function () {};
    for (let i = 0; i < 1200 && state.day < 1100 && !state.ended; i += 1) {
      if (typeof currentEvent !== "undefined" && currentEvent) {
        let idx = 0;
        const ch = currentChoices || [];
        for (let k = 0; k < ch.length; k += 1)
          if (canAffordEffects(ch[k].effect || {})) {
            idx = k;
            break;
          }
        resolveEvent(idx);
      }
      const U = globalThis.YeniUfuklarData.unrest;
      if (state.unrest?.active && state.day % 3 === 0)
        for (const s of U.SOLUTIONS)
          if (U.resolve(state, s.id, Math.random).ok) break;
      document.querySelectorAll("dialog[open]").forEach((d) => d.close());
      state.paused = false;
      advanceDay();
    }
    globalThis.render = keep;
    state.paused = true;
    render();
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  });
  const day = await page.evaluate(() => state.day);
  for (const lang of ["tr", "en"]) {
    if (lang === "en")
      await page.evaluate(() => document.getElementById("lang-button").click());
    await tab("kayitlar");
    await page.evaluate(() => {
      document
        .querySelectorAll(".stage > .panel.is-collapsed .panel-collapse")
        .forEach((b) => b.click());
    });
    await page.waitForTimeout(200);
    const m = await page.evaluate(() => ({
      iw: innerWidth,
      vv: Math.round(visualViewport.width),
      sw: document.documentElement.scrollWidth,
      table: Boolean(document.querySelector("#compare-body table")),
      years: (state.yearStats || []).length,
    }));
    add(
      `${day}. gün, 360 px, ${lang.toUpperCase()}: Kayıtlar sayfası yana taşmıyor`,
      m.table && Math.max(m.iw, m.vv, m.sw) <= 360,
      JSON.stringify(m),
    );
  }
  await page.evaluate(() => {
    state.stability = 81.39999999999988;
    render();
  });
  const stab = await page.evaluate(() => ({
    text: document.getElementById("stability-value").textContent,
    body: /81[.,]\d/.test(document.body.innerText),
  }));
  add(
    "İstikrar tam sayı yazılır",
    /^(%81|81%)$/.test(stab.text) && !stab.body,
    JSON.stringify(stab),
  );
  add("Sayfa hatası yok", errors.length === 0, errors.join(" | "));

  await browser.close();
  process.exit(report(results) ? 0 : 1);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
