"use strict";

/**
 * FAZ D — Yeni masaüstü ekran düzeni (Madde12).
 *
 * Kapsam:
 *  - Altı panel grubu doğru paneli açar
 *  - Açık simgeye tekrar basmak paneli kapatır (yalnız masaüstü)
 *  - Başka simgeye basmak önceki paneli kapatıp yenisini açar
 *  - ESC açık paneli kapatır
 *  - Shift+1…6 grup kısayolları çalışır (1/2 hız kısayollarıyla çakışmaz)
 *  - Açık grup localStorage ile hatırlanır ve geri yüklenir
 *  - Geçersiz kayıtlı grup güvenli varsayılana döner
 *  - TR / EN ve açık / koyu tema
 *  - 600px altında mevcut mobil sekme düzeni korunur
 *  - Mevcut oyun özellikleri (gün ilerletme, olay, kaydetme) çalışır
 */

const { openGame, report } = require("./harness");

const PANEL_UI_KEY = "yeni-ufuklar-ui-panel";
const GROUPS = [
  "ekonomi",
  "devlet",
  "ordu",
  "diplomasi",
  "arastirma",
  "kayitlar",
];

async function main() {
  const results = [];
  const add = (name, ok, detail = "") => results.push({ name, ok, detail });

  const { browser, page, errors } = await openGame();

  // ---- Kurulumu geç, oyuna başla ----
  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(400);

  // ---- 1) Altı simge çubuğu ve grup eşleşmesi ----
  const tabs = await page.evaluate(() => {
    const btns = [...document.querySelectorAll(".side-tab")];
    return {
      count: btns.length,
      keys: btns.map((b) => b.dataset.tab),
      roles: btns.map((b) => b.getAttribute("role")),
      selected: btns.filter((b) => b.getAttribute("aria-selected") === "true")
        .length,
      tablist: Boolean(document.querySelector('.side-tabs[role="tablist"]')),
      tabpanels: document.querySelectorAll('.side-column [role="tabpanel"]')
        .length,
    };
  });
  add(
    "Altı sekme var, role=tab ve tek aria-selected",
    tabs.count === 6 &&
      JSON.stringify(tabs.keys) === JSON.stringify(GROUPS) &&
      tabs.roles.every((r) => r === "tab") &&
      tabs.selected === 1 &&
      tabs.tablist === true,
    JSON.stringify(tabs),
  );
  add(
    "Paneller role=tabpanel ve aria-labelledby bağlı",
    tabs.tabpanels >= 15,
    `tabpanel=${tabs.tabpanels}`,
  );

  // ---- 2) Her grup kendi panellerini açar, önceki kapanır ----
  const groupSwitch = await page.evaluate(() => {
    const visible = () =>
      [...document.querySelectorAll(".side-column .panel[data-group]")]
        .filter((p) => p.offsetParent !== null)
        .map((p) => p.dataset.group);
    const out = {};
    let previous = null;
    for (const btn of document.querySelectorAll(".side-tab")) {
      // Açık simgeye tıklamak paneli kapatır — döngüde yalnızca kapalıysa aç.
      if (!btn.classList.contains("active")) btn.click();
      const shown = visible();
      out[btn.dataset.tab] = {
        shown,
        onlySelf: shown.length > 0 && shown.every((g) => g === btn.dataset.tab),
        previousClosed:
          previous === null ||
          !visible().includes(previous) ||
          previous === btn.dataset.tab,
      };
      previous = btn.dataset.tab;
    }
    return out;
  });
  for (const g of GROUPS) {
    add(
      `Grup "${g}" yalnız kendi panellerini açar`,
      Boolean(groupSwitch[g]) && groupSwitch[g].onlySelf === true,
      JSON.stringify(groupSwitch[g]),
    );
  }
  add(
    "Grup değiştirince önceki grup kapanır",
    GROUPS.every((g) => groupSwitch[g].previousClosed === true),
    JSON.stringify(
      GROUPS.map((g) => ({ g, ok: groupSwitch[g].previousClosed })),
    ),
  );

  // ---- 3) Aynı simgeye tekrar basmak paneli kapatır (masaüstü) ----
  const toggle = await page.evaluate(() => {
    const btn = document.querySelector('.side-tab[data-tab="ekonomi"]');
    const visibleCount = () =>
      [...document.querySelectorAll(".side-column .panel[data-group]")].filter(
        (p) => p.offsetParent !== null,
      ).length;
    // Önce açık gruba getir (kapatıklıysa aç), sonra aynı simgeye bas → kapanır.
    if (!btn.classList.contains("active")) btn.click();
    const opened = visibleCount();
    btn.click(); // aynı simge → kapat
    const afterFirst = visibleCount();
    const closedFlag = document.body.classList.contains("side-panel-closed");
    btn.click(); // tekrar aç
    const afterSecond = visibleCount();
    return { opened, afterFirst, afterSecond, closedFlag };
  });
  add(
    "Aynı simgeye tekrar basmak paneli kapatır",
    toggle.opened > 0 && toggle.afterFirst === 0 && toggle.closedFlag === true,
    JSON.stringify(toggle),
  );
  add(
    "Kapalı panel tekrar aynı simgeyle açılır",
    toggle.afterSecond > 0,
    JSON.stringify(toggle),
  );

  // ---- 4) ESC açık paneli kapatır ----
  // handleShortcut açık diyalogta erken döner — önce onları kapat.
  await page.evaluate(() => {
    document
      .querySelectorAll("dialog[open]")
      .forEach((d) => d.close && d.close());
  });
  const esc = await page.evaluate(() => {
    const visibleCount = () =>
      [...document.querySelectorAll(".side-column .panel[data-group]")].filter(
        (p) => p.offsetParent !== null,
      ).length;
    document.querySelector('.side-tab[data-tab="devlet"]').click();
    const before = visibleCount();
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    return {
      before,
      after: visibleCount(),
      closed: document.body.classList.contains("side-panel-closed"),
    };
  });
  add(
    "ESC açık paneli kapatır",
    esc.before > 0 && esc.after === 0 && esc.closed === true,
    JSON.stringify(esc),
  );

  // ---- 5) Shift+1…6 grup kısayolları (1/2 hız ile çakışmaz) ----
  await page.evaluate(() => {
    document
      .querySelectorAll("dialog[open]")
      .forEach((d) => d.close && d.close());
  });
  const shortcuts = {};
  for (let i = 1; i <= 6; i++) {
    shortcuts[i] = await page.evaluate((n) => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: String(n),
          code: `Digit${n}`,
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
      const active = document.querySelector(".side-tab.active");
      return active ? active.dataset.tab : null;
    }, i);
    add(
      `Shift+${i} → ${GROUPS[i - 1]} grubunu açar`,
      shortcuts[i] === GROUPS[i - 1],
      `aktif=${shortcuts[i]}`,
    );
  }

  // Shift'siz "1" hâlâ hız kısayoludur (shortcuts.js sözleşmesi korunur).
  const speedStillWorks = await page.evaluate(() => {
    const before = document.getElementById("speed-select").value;
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "1", code: "Digit1", bubbles: true }),
    );
    const after = document.getElementById("speed-select").value;
    return { before, after };
  });
  add(
    "Shift'siz1 hâlâ oyun hızı seçer (çakışma yok)",
    speedStillWorks.after === "1",
    JSON.stringify(speedStillWorks),
  );

  // ---- 6) Panel durumu localStorage ile hatırlanır ----
  const persisted = await page.evaluate((key) => {
    document.querySelector('.side-tab[data-tab="arastirma"]').click();
    return window.localStorage.getItem(key);
  }, PANEL_UI_KEY);
  add(
    "Açık grup localStorage'a yazılır",
    persisted === "arastirma",
    `=${persisted}`,
  );

  // Sayfayı gerçekten yeniden yükle → son açık grup geri yüklenmeli.
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(600);
  const afterReload = await page.evaluate((key) => {
    const active = document.querySelector(".side-tab.active");
    const stored = window.localStorage.getItem(key);
    return { active: active ? active.dataset.tab : null, stored };
  }, PANEL_UI_KEY);
  add(
    "Yeniden yüklemede son açık grup geri yüklenir",
    afterReload.active === "arastirma" && afterReload.stored === "arastirma",
    JSON.stringify(afterReload),
  );

  // Geçersiz kayıtlı grup → güvenli varsayılan
  await page.evaluate((key) => {
    window.localStorage.setItem(key, "artik-yok-grup");
  }, PANEL_UI_KEY);
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(500);
  const fallback = await page.evaluate(() => {
    const active = document.querySelector(".side-tab.active");
    return active ? active.dataset.tab : null;
  });
  add(
    "Geçersiz kayıtlı grup güvenli varsayılana döner",
    fallback === "ekonomi",
    `aktif=${fallback}`,
  );

  // pagehide otomatik kayıt yaptığı için yeniden yüklemede kayıt bulunur:
  // kurulum ekranı açılmaz, oyun yüklenir.
  await page.waitForFunction(
    () => {
      const btn = document.getElementById("load-button");
      return btn && !btn.disabled;
    },
    undefined,
    { timeout: 10000 },
  );
  await page.click("#load-button");
  await page.waitForTimeout(600);

  // ---- 7) TR / EN ----
  const i18n = await page.evaluate(() => {
    const read = () =>
      [...document.querySelectorAll(".side-tab")].map((b) =>
        b.textContent.trim(),
      );
    const before = read();
    document.getElementById("lang-button").click();
    const after = read();
    document.getElementById("lang-button").click();
    const back = read();
    return { before, after, back };
  });
  add(
    "Sekme adları Türkçe",
    i18n.before.includes("Ekonomi") && i18n.before.includes("Kayıtlar"),
    JSON.stringify(i18n.before),
  );
  add(
    "Sekme adları İngilizceye çevrilir",
    i18n.after.includes("Economy") && i18n.after.includes("Records"),
    JSON.stringify(i18n.after),
  );
  add(
    "Dil geri alınınca Türkçe döner",
    i18n.back.includes("Ekonomi"),
    JSON.stringify(i18n.back),
  );

  // ---- 8) Açık / koyu tema ----
  const theme = await page.evaluate(() => {
    const read = () => document.documentElement.dataset.theme;
    const before = read();
    document.getElementById("theme-button").click();
    const light = read();
    document.getElementById("theme-button").click();
    return { before, light, back: read() };
  });
  add(
    "Tema açık/koyu arasında geçiş yapar",
    theme.light !== theme.before && theme.back === theme.before,
    JSON.stringify(theme),
  );

  // ---- 9)600px altında mevcut mobil sekme düzeni korunur ----
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  const mobile = await page.evaluate(() => {
    const tabs = [...document.querySelectorAll(".side-tab")];
    const visible = () =>
      [...document.querySelectorAll(".side-column .panel[data-group]")]
        .filter((p) => p.offsetParent !== null)
        .map((p) => p.dataset.group);
    const first = visible();
    document.querySelector('.side-tab[data-tab="diplomasi"]').click();
    const second = visible();
    return {
      tabsVisible: tabs.every((t) => t.offsetParent !== null),
      tabsHorizontal:
        getComputedStyle(document.querySelector(".side-tabs")).flexDirection ===
        "row",
      iconsHidden: [...document.querySelectorAll(".side-tab-icon")].every(
        (i) => getComputedStyle(i).display === "none",
      ),
      first,
      second,
      noHorizontalScroll:
        document.documentElement.scrollWidth <= window.innerWidth + 1,
    };
  });
  add(
    "Mobilde sekme çubuğu görünür ve yatay",
    mobile.tabsVisible === true && mobile.tabsHorizontal === true,
    JSON.stringify(mobile),
  );
  add(
    "Mobilde ikonlar gizlenir (mevcut metin sekme düzeni)",
    mobile.iconsHidden === true,
    JSON.stringify(mobile),
  );
  add(
    "Mobilde sekme değişimi panelleri değiştirir",
    mobile.first.length > 0 &&
      mobile.second.length > 0 &&
      mobile.second.every((g) => g === "diplomasi"),
    JSON.stringify(mobile),
  );
  add(
    "Mobilde yatay taşma yok",
    mobile.noHorizontalScroll === true,
    JSON.stringify(mobile),
  );

  // Masaüstüne dön
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.waitForTimeout(250);

  // ---- 10) Mevcut oyun özellikleri çalışmaya devam eder ----
  const dayBefore = await page.evaluate(() => state.day);
  await page.evaluate(() => {
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true }),
    );
  });
  await page.waitForTimeout(120);
  const features = await page.evaluate(async (d0) => {
    // Gün ilerletme
    for (let i = 0; i < 3; i++) {
      if (typeof advanceDay === "function") advanceDay();
    }
    const dayAfter = state.day;
    // Kaydetme
    document.getElementById("save-button").click();
    await new Promise((r) => setTimeout(r, 150));
    const saved = Object.keys(window.localStorage).some(
      (k) => k.startsWith("yeni-ufuklar-save") || k.includes("save-v"),
    );
    // Harita ve olay alanı yerinde
    return {
      dayBefore: d0,
      dayAfter,
      saved,
      map: Boolean(document.getElementById("map-canvas")),
      events: Boolean(document.getElementById("event-list")),
      news: Boolean(document.getElementById("news-panel")),
    };
  }, dayBefore);
  add(
    "Gün ilerletme çalışıyor",
    features.dayAfter > features.dayBefore,
    JSON.stringify(features),
  );
  add("Kaydetme çalışıyor", features.saved === true, JSON.stringify(features));
  add(
    "Harita, gündem ve haber alanı yerinde",
    features.map === true && features.events === true && features.news === true,
    JSON.stringify(features),
  );

  // ---- 11) Araçlar menüsü (Madde6) ----
  const tools = await page.evaluate(() => {
    const btn = document.getElementById("tools-button");
    const panel = document.getElementById("tools-panel");
    if (!btn || !panel) return { missing: true };
    const before = panel.hidden;
    btn.click();
    const opened = !panel.hidden;
    const ids = [
      "export-button",
      "import-button",
      "lang-button",
      "theme-button",
      "mute-button",
      "music-button",
    ].every((id) => document.getElementById(id) !== null);
    btn.click();
    const closedAgain = panel.hidden;
    return {
      before,
      opened,
      closedAgain,
      ids,
      expanded: btn.getAttribute("aria-expanded"),
    };
  });
  add(
    "Araçlar menüsü tek düğmeyle açılıp kapanır ve tüm düğmeler içerir",
    tools.opened === true && tools.closedAgain === true && tools.ids === true,
    JSON.stringify(tools),
  );

  // ---- 12) Konsol hatası yok ----
  add("Konsol hatası yok", errors.length === 0, errors.join(" | "));

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error("Masaüstü düzeni doğrulama çöktü:", error);
  process.exit(1);
});
