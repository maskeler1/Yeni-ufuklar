"use strict";

// A11y — axe-core taraması: kurulum, oyun ve rekor ekranlarında
// ciddi/kritik erişilebilirlik ihlali olmamalı + mod/rekor ARIA bağları.
// 0.0.0-a21 — açık tema her sekmede (masaüstü ve 360 px) ve sistem teması.
//
// Çalıştırma: node tests/e2e/a11y.js   (sunucu8080 açıkken)

const { openGame, report } = require("./harness");

// CSP `script-src 'self'` olduğu için axe aynı kökenden URL ile yüklenir.
const axeUrl = "/node_modules/axe-core/axe.min.js";

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.addScriptTag({ url: axeUrl });

  const scan = () =>
    page.evaluate(async () => {
      const res = await window.axe.run(document, {
        resultTypes: ["violations"],
      });
      return res.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.length,
        // Hata ayıklamayı kolaylaştırır: hangi öğe, hangi renkler.
        targets: violation.nodes.slice(0, 8).map((node) => {
          const info = node.any?.[0]?.data;
          const colors = info?.fgColor
            ? ` ${info.fgColor}/${info.bgColor} ${info.contrastRatio}`
            : "";
          return `${node.target.join(" ")}${colors}`;
        }),
      }));
    });
  const serious = (violations) =>
    violations.filter(
      (violation) =>
        violation.impact === "serious" || violation.impact === "critical",
    );

  const setupViolations = await scan();
  add(
    "Kurulum ekranında ciddi/kritik axe ihlali yok",
    serious(setupViolations).length === 0,
    JSON.stringify(setupViolations),
  );

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(150);
  const gameViolations = await scan();
  add(
    "Oyun ekranında ciddi/kritik axe ihlali yok",
    serious(gameViolations).length === 0,
    JSON.stringify(gameViolations),
  );

  // Denetim P1: açık temada da kontrast korunur (tara ve geri dön).
  // Tema düğmesi artık Araçlar menüsünün içinde (Madde6) — menü kapalıysa aç.
  const openTools = () =>
    page.evaluate(() => {
      const panel = document.getElementById("tools-panel");
      if (panel && panel.hidden)
        document.getElementById("tools-button").click();
      return !panel.hidden;
    });
  await openTools();
  await page.click("#theme-button");
  await page.waitForTimeout(150);
  const lightTheme = await page.evaluate(
    () => document.documentElement.dataset.theme,
  );
  const lightViolations = await scan();
  add(
    "Açık temada ciddi/kritik axe ihlali yok",
    lightTheme === "light" && serious(lightViolations).length === 0,
    `tema=${lightTheme} ${JSON.stringify(lightViolations)}`,
  );

  // 0.0.0-a21 — madde 40: açık temada bütün sekmeler, masaüstünde ve
  // 360 px'te taranır (eskiden yalnız Harita taranıyordu).
  const TABS = [
    "harita",
    "ekonomi",
    "devlet",
    "ordu",
    "diplomasi",
    "arastirma",
    "kayitlar",
  ];
  const scanTabs = async () => {
    const found = [];
    for (const tab of TABS) {
      await page.evaluate((t) => {
        document.querySelector(`.side-tab[data-tab="${t}"]`)?.click();
        document
          .querySelectorAll(".panel.is-collapsed .panel-collapse")
          .forEach((x) => x.click());
        document
          .querySelectorAll(".stage details, .panel details")
          .forEach((d) => {
            d.open = true;
          });
      }, tab);
      // Sekme geçişinin solma animasyonu bitsin.
      await page.waitForTimeout(450);
      for (const v of serious(await scan()))
        found.push(`${tab}: ${v.id} ${v.targets.slice(0, 3).join(", ")}`);
    }
    return found;
  };
  const lightDesktop = await scanTabs();
  add(
    "Açık temada her sekmede ciddi/kritik axe ihlali yok (masaüstü)",
    lightDesktop.length === 0,
    lightDesktop.join(" | "),
  );
  await page.setViewportSize({ width: 360, height: 780 });
  await page.waitForTimeout(200);
  const lightPhone = await scanTabs();
  add(
    "Açık temada her sekmede ciddi/kritik axe ihlali yok (360 px)",
    lightPhone.length === 0,
    lightPhone.join(" | "),
  );
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.evaluate(() =>
    document.querySelector('.side-tab[data-tab="harita"]')?.click(),
  );
  await page.waitForTimeout(200);

  await openTools();
  await page.click("#theme-button");
  await page.waitForTimeout(150);
  const restoredTheme = await page.evaluate(
    () => document.documentElement.dataset.theme,
  );
  add("Tema koyuya geri döndü", restoredTheme === "dark", `=${restoredTheme}`);

  // Kurulum ipucu + rekor ekranı ARIA (mod seçimi kaldırıldı)
  const aria = await page.evaluate(() => ({
    startDescribedby: document
      .querySelector("#start-button")
      .getAttribute("aria-describedby"),
    modeSelectGone: !document.querySelector("#mode-select"),
    resultModal: document
      .querySelector("#result-dialog")
      .getAttribute("aria-modal"),
    resultDescribedby: document
      .querySelector("#result-dialog")
      .getAttribute("aria-describedby"),
    hintExists: Boolean(document.getElementById("setup-hint-text")),
  }));
  add(
    "Kurulum ipucu ve rekor ekranı ARIA bağlı",
    aria.startDescribedby === "setup-hint-text" &&
      aria.modeSelectGone &&
      aria.resultModal === "true" &&
      aria.resultDescribedby === "result-summary" &&
      aria.hintExists,
    JSON.stringify(aria),
  );

  // Rekor ekranını aç (sonsuz mod yenilgisi) ve tara
  const resultOpen = await page.evaluate(() => {
    state.nextEventDay = 999999;
    state.stability = 0;
    advanceDay();
    return document.querySelector("#result-dialog").open;
  });
  add("Yenilgi rekor ekranı açılıyor", resultOpen === true, `=${resultOpen}`);
  const resultViolations = await scan();
  add(
    "Rekor ekranında ciddi/kritik axe ihlali yok",
    serious(resultViolations).length === 0,
    JSON.stringify(resultViolations),
  );

  // Ö41: kayıtlı tercih yokken sistem teması, seçim yapılınca seçilen tema.
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    colorScheme: "light",
  });
  const sysPage = await ctx.newPage();
  await sysPage.goto(page.url(), { waitUntil: "load" });
  const sysFirst = await sysPage.evaluate(
    () => document.documentElement.dataset.theme,
  );
  await sysPage.evaluate(() =>
    globalThis.YeniUfuklarData.theme.setTheme("dark"),
  );
  await sysPage.reload({ waitUntil: "load" });
  const sysChosen = await sysPage.evaluate(
    () => document.documentElement.dataset.theme,
  );
  await ctx.close();
  add(
    "Sistem teması açıkken ilk açılış açık; seçilen koyu tema korunuyor",
    sysFirst === "light" && sysChosen === "dark",
    JSON.stringify({ sysFirst, sysChosen }),
  );

  add(
    "A11y turunda konsol hatası yok",
    errors.length === 0,
    errors.join(" | "),
  );

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("A11y doğrulama çöktü:", error);
  process.exit(1);
});
