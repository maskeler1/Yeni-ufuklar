"use strict";

// 0.63.0 — telefonda (360 px) dokunma hedefleri, yazı boyu ve
// erişilebilirlik. Her sekmede görünen düğme, seçici ve giriş kutusu en az
// 44×44 px; görünen yazılar en az 10 px; alt sekme adları kesilmez; axe
// ciddi/kritik ihlal bulmaz; savaş ilanı iki adımlı onay ister.
//
// 0.92.0 — ölçüm artık bütün kartlar ve açılır bölümler açıkken, 360 px
// koyu ve 412 px açık temada yapılır; pencereler (profil, yuvalar, elçi,
// yardım, olay, savaş istihbaratı, barış, huzursuzluk, afet, sonuç, dönüş)
// ayrıca ölçülür ve taranır. Harita işaretçileri de sayılır; axe
// `page-has-heading-one` da bulmamalı; sekme çubuğunda Home/End çalışır.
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
const VIEWS = [
  { width: 360, scheme: "dark", theme: "dark" },
  { width: 412, scheme: "light", theme: "light" },
];

// Görünen dokunma hedefleri (kök verilirse yalnız onun içi) ve küçük yazılar.
const measure = (page, root) =>
  page.evaluate(
    ({ minTarget, minFont, rootSel }) => {
      const scope = rootSel ? document.querySelector(rootSel) : document.body;
      const top = [...document.querySelectorAll("dialog[open]")].pop();
      const visible = (el) => {
        if (el.closest("[hidden], .visually-hidden, .skip-link")) return false;
        if (el.closest("dialog:not([open])")) return false;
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
      for (const el of scope.querySelectorAll(sel)) {
        if (!visible(el)) continue;
        // Sayfa ölçülürken açık pencerenin arkasında kalanlar sayılmaz.
        if (!rootSel && top && !top.contains(el)) continue;
        // Satır içi metin bağlantıları (WCAG 2.5.8 istisnası) ve SVG
        // içindeki bölge haritası parçaları sayılmaz.
        if (el.matches(".inline-link, p a, li a") || el.closest("svg"))
          continue;
        let r = el.getBoundingClientRect();
        // Etiketli kutu ve düğmede dokunma hedefi etiketin kendisidir.
        const label = el.closest("label");
        if (label && (el.type === "checkbox" || el.type === "radio"))
          r = label.getBoundingClientRect();
        if (r.width < minTarget - 0.5 || r.height < minTarget - 0.5)
          small.push(
            `${nameOf(el)} ${Math.round(r.width)}×${Math.round(r.height)}`,
          );
      }
      const tiny = [];
      const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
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
    { minTarget: MIN_TARGET, minFont: MIN_FONT, rootSel: root || null },
  );

const scan = (page, root) =>
  page.evaluate(async (rootSel) => {
    // Solmakta olan bildirim (toast) ya da sekme yarı saydam ölçülmesin:
    // süren CSS geçişleri bitsin.
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a instanceof CSSTransition)
        .map((a) => a.finished.catch(() => {})),
    );
    const res = await window.axe.run(
      rootSel ? document.querySelector(rootSel) : document,
      { resultTypes: ["violations"] },
    );
    return res.violations
      .filter(
        (v) =>
          v.impact === "serious" ||
          v.impact === "critical" ||
          v.id === "page-has-heading-one",
      )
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
  }, root || null);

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

// Rendersiz gün ilerletme: olaylar ilk seçenekle kapanır, pencereler kapanır.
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
    return state.day;
  }, days);

// Pencereler: [ad, seçici, açan işlev]. İşlevler sayfada çalışır.
const DIALOGS = [
  ["profil", "#profile-dialog", () => openProfile()],
  ["yuvalar", "#slots-dialog", () => openSlots()],
  ["elçi", "#envoy-dialog", () => openEnvoy("japonya")],
  [
    "yardım",
    "#aid-dialog",
    () => {
      // Yardım için ilişki seviyesi yeterli olmalı.
      const rel = state.diplomacy.find((d) => d.countryId === "brezilya");
      rel.relation = Math.max(rel.relation, 80);
      state.money = 1e12;
      openAid("brezilya");
    },
  ],
  [
    "olay",
    "#event-dialog",
    () => showEvent(globalThis.YeniUfuklarData.randomEvents[0]),
  ],
  [
    "savaş istihbaratı",
    "#war-intel-dialog",
    () => {
      state.money = 1e12;
      state.day = Math.max(state.day, 40);
      openWarIntel("almanya");
    },
  ],
  [
    "barış",
    "#peace-dialog",
    () => {
      state.money = 1e12;
      const target = state.diplomacy.find((d) => !d.alliance);
      target.pact = false;
      openWarIntel(target.countryId);
      confirmDeclareWar();
      confirmDeclareWar();
      for (let i = 0; i < 3; i += 1) {
        state.paused = false;
        advanceDay();
      }
      document.querySelectorAll("dialog[open]").forEach((d) => d.close());
      const war = (state.wars || []).find((x) => x.phase !== "ended");
      openPeace(war.id);
    },
  ],
  [
    "huzursuzluk",
    "#unrest-dialog",
    () => {
      const U = globalThis.YeniUfuklarData.unrest;
      state.unrest.active = null;
      state.unrest.lastDay = 0;
      state.factions = { ...state.factions, ordu: 5 };
      U.advance(state, () => 0);
      openUnrest();
    },
  ],
  [
    "afet",
    "#disaster-dialog",
    () => {
      const D = globalThis.YeniUfuklarData.disaster;
      const seq = [0.02, 0.4, 0.1, 0.5, 0.5, 0.5, 0.5];
      let i = 0;
      state.disaster.lastDay = 0;
      state.disaster.reports = [];
      D.advance(state, () => seq[Math.min(i++, seq.length - 1)]);
      openDisaster();
    },
  ],
  [
    "sonuç",
    "#result-dialog",
    () => {
      state.ended = false;
      endDefeat("uprising");
      showResultScreen();
      const replay = document.getElementById("result-replay");
      if (replay) replay.open = true;
    },
  ],
];

async function runView(browser, view, results) {
  const add = (name, ok, detail) =>
    results.push({
      name: `${view.width} px ${view.theme}: ${name}`,
      ok: Boolean(ok),
      detail,
    });
  const context = await browser.newContext({
    viewport: { width: view.width, height: 780 },
    isMobile: true,
    hasTouch: true,
    colorScheme: view.scheme,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto(BASE_URL, { waitUntil: "load" });
  await page.waitForTimeout(250);

  // Ö41: kayıtlı tercih yokken oyun sistem temasıyla açılır.
  const startTheme = await page.evaluate(
    () => document.documentElement.dataset.theme,
  );
  add("Sistem temasıyla açılıyor", startTheme === view.theme, `=${startTheme}`);
  await page.addScriptTag({ url: axeUrl });

  // Kurulum: "Başla" düğmesi ilk ekranda (aşağı kaydırmadan); senaryo
  // düzenleyici ve kod kutusu açıkken hedefler ölçülür.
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
  await page.evaluate(() => {
    document.querySelectorAll("#setup-dialog details").forEach((d) => {
      d.open = true;
    });
    document.querySelector('.scenario-chip[data-scenario="ozel"]')?.click();
  });
  const setup = await measure(page, "#setup-dialog");
  const setupAxe = await scan(page, "#setup-dialog");
  add(
    "Kurulumda bütün dokunma hedefleri en az 44×44",
    setup.small.length === 0,
    setup.small.join("; "),
  );
  add(
    "Kurulumda ciddi axe ihlali yok",
    setupAxe.length === 0,
    setupAxe.join(" | "),
  );
  await page.evaluate(() =>
    document.querySelector('.scenario-chip[data-scenario="none"]')?.click(),
  );
  // Kolay: 120 günlük oyun isyanla bitmesin (pencereler oyun sürerken açılır).
  await page.selectOption("#difficulty-select", "easy");
  await page.click("#start-button");
  await page.waitForTimeout(300);

  // Öğretici şeridi kendi kapsayıcısını değil açılan içeriği gösterir.
  const tut = await page.evaluate(() => {
    const strip = document.getElementById("tut-strip");
    const ids = (strip?.getAttribute("aria-controls") || "")
      .split(/\s+/)
      .filter(Boolean);
    const targets = ids.map((id) => document.getElementById(id));
    return {
      ids,
      allExist: ids.length > 0 && targets.every(Boolean),
      containsStrip: targets.some((t) => t && t.contains(strip)),
    };
  });
  add(
    "Öğretici şeridinin aria-controls'ü açılan içeriği gösteriyor",
    tut.allExist && !tut.containsStrip,
    JSON.stringify(tut),
  );
  await page.evaluate(() => {
    globalThis.YeniUfuklarData.tutorial.skip(state);
    render();
  });

  // Sekme çubuğu: Home ilk, End son sekme.
  const keyResult = async (key) => {
    await page.keyboard.press(key);
    return page.evaluate(() => ({
      focus: document.activeElement?.dataset?.tab,
      selected: document.querySelector(".side-tab[aria-selected=true]")?.dataset
        ?.tab,
    }));
  };
  await page.focus('.side-tab[data-tab="harita"]');
  const end = await keyResult("End");
  const home = await keyResult("Home");
  add(
    "Sekme çubuğunda End son, Home ilk sekmeye gidiyor",
    end.focus === "kayitlar" &&
      end.selected === "kayitlar" &&
      home.focus === "harita" &&
      home.selected === "harita",
    JSON.stringify({ end, home }),
  );

  // Her sekme: 1. gün ve oynanmış oyun, bütün kartlar açık.
  const smallAll = new Map();
  const tinyAll = new Map();
  const axeAll = new Map();
  for (const phase of ["g1", "g120"]) {
    if (phase === "g120") await playDays(page, 119);
    for (const tab of TABS) {
      await page.evaluate((t) => {
        document.querySelector(`.side-tab[data-tab="${t}"]`)?.click();
      }, tab);
      await openCards(page);
      // Sekme geçişinin solma animasyonu bitsin (yoksa axe yarı saydam
      // yazıyı ölçer).
      await page.waitForTimeout(450);
      const m = await measure(page);
      for (const s of m.small)
        smallAll.set(s.replace(/ \d+×\d+$/, ""), `${s} [${tab} ${phase}]`);
      for (const s of m.tiny) tinyAll.set(s, `${s} [${tab} ${phase}]`);
      for (const v of await scan(page))
        axeAll.set(v.split(":")[0] + tab, `${v} [${tab} ${phase}]`);
    }
  }
  add(
    "Kartlar açıkken bütün dokunma hedefleri en az 44×44",
    smallAll.size === 0,
    [...smallAll.values()].join("; "),
  );
  add(
    "Görünen yazılar en az 10 px",
    tinyAll.size === 0,
    [...tinyAll.values()].slice(0, 30).join("; "),
  );
  add(
    "Her sekmede ciddi axe ihlali ve page-has-heading-one yok",
    axeAll.size === 0,
    [...axeAll.values()].join(" | "),
  );

  // Alt sekme adları kesilmez; sayfada bir h1 var.
  const cut = await page.evaluate(() =>
    [...document.querySelectorAll(".side-tab-label")]
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.textContent),
  );
  add("Alt sekme adları kesilmiyor", cut.length === 0, cut.join(", "));
  const h1 = await page.evaluate(() => document.querySelectorAll("h1").length);
  add("Sayfada bir h1 var", h1 === 1, `=${h1}`);

  // Pencereler: her biri açılır, içindeki hedefler ölçülür ve taranır.
  for (const [label, sel, open] of DIALOGS) {
    await closeDialogs(page);
    const err = await page
      .evaluate(open)
      .then(() => "")
      .catch((e) => String(e).slice(0, 160));
    await page.waitForTimeout(250);
    const isOpen = await page.evaluate(
      (s) => Boolean(document.querySelector(s)?.open),
      sel,
    );
    if (!isOpen) {
      add(`${label} penceresi açılıyor`, false, err);
      continue;
    }
    const m = await measure(page, sel);
    const ax = await scan(page, sel);
    add(
      `${label} penceresinde hedefler 44×44 ve ciddi axe ihlali yok`,
      m.small.length === 0 && ax.length === 0,
      [...m.small, ...ax].join("; "),
    );
  }

  // Dönüş penceresi: yeni oyun, birkaç gün, kaydet, yeniden aç.
  await closeDialogs(page);
  await page.evaluate(() =>
    document.getElementById("result-new-game")?.click(),
  );
  await page.waitForTimeout(250);
  await page.click('.country-option[data-country="japonya"]');
  await page.click("#start-button");
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    globalThis.YeniUfuklarData.tutorial.skip(state);
    for (let i = 0; i < 5; i += 1) {
      state.paused = false;
      advanceDay();
    }
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    await persistGame(false);
  });
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(900);
  const returnOpen = await page.evaluate(
    () => document.getElementById("return-dialog")?.open,
  );
  if (returnOpen) {
    await page.addScriptTag({ url: axeUrl });
    const m = await measure(page, "#return-dialog");
    const ax = await scan(page, "#return-dialog");
    add(
      "Dönüş penceresinde hedefler 44×44 ve ciddi axe ihlali yok",
      m.small.length === 0 && ax.length === 0,
      [...m.small, ...ax].join("; "),
    );
  } else {
    add("Dönüş penceresi açılıyor", false, `=${returnOpen}`);
  }

  add(
    "Telefon turunda sayfa hatası yok",
    errors.length === 0,
    errors.join(" | "),
  );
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
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  for (const view of VIEWS) await runView(browser, view, results);

  // Savaş ilanı iki adımlı: ilk basış sorar, ikincisi ilan eder.
  const page = await browser.newPage({
    viewport: { width: 360, height: 780 },
    isMobile: true,
    hasTouch: true,
    colorScheme: "dark",
  });
  await page.goto(BASE_URL, { waitUntil: "load" });
  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(300);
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

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
