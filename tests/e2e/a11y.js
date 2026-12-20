"use strict";

// A11y — axe-core taraması: kurulum, oyun ve rekor ekranlarında
// ciddi/kritik erişilebilirlik ihlali olmamalı + mod/rekor ARIA bağları.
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
  await openTools();
  await page.click("#theme-button");
  await page.waitForTimeout(150);
  const restoredTheme = await page.evaluate(
    () => document.documentElement.dataset.theme,
  );
  add("Tema koyuya geri döndü", restoredTheme === "dark", `=${restoredTheme}`);

  // Mod seçimi + rekor ekranı ARIA
  const aria = await page.evaluate(() => ({
    modeDescribedby: document
      .querySelector("#mode-select")
      .getAttribute("aria-describedby"),
    modeLabel: document
      .querySelector("#mode-select")
      .getAttribute("aria-label"),
    resultModal: document
      .querySelector("#result-dialog")
      .getAttribute("aria-modal"),
    resultDescribedby: document
      .querySelector("#result-dialog")
      .getAttribute("aria-describedby"),
    hintExists: Boolean(document.getElementById("setup-hint-text")),
  }));
  add(
    "Mod seçimi ve rekor ekranı ARIA bağlı",
    aria.modeDescribedby === "setup-hint-text" &&
      Boolean(aria.modeLabel) &&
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
