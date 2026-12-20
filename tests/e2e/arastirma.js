"use strict";

// Madde4 — araştırma erişilebilirliği: ilk gün en az bir konu açık,
// basılamayan düğme "Araştır" yazmıyor, neden + eksik bilim görünüyor.

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(150);

  // 1) Hile yok, gün1: en az bir araştırma düğmesi basılabilir
  const day1 = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll("[data-research]")];
    return {
      total: buttons.length,
      enabled: buttons.filter((b) => !b.disabled).length,
      enabledIds: buttons
        .filter((b) => !b.disabled)
        .map((b) => b.dataset.research),
      science: state.science,
      money: state.money,
    };
  });
  add(
    "İlk gün en az bir araştırma açılabilir",
    day1.enabled >= 1 && day1.total > 0,
    JSON.stringify(day1),
  );

  // 2) Başta tümü kapalıyken (bilim sıfırla) hiçbir düğme "Araştır" yazmıyor
  const locked = await page.evaluate(() => {
    state.science = 0;
    state.money = 0;
    render();
    const buttons = [...document.querySelectorAll("[data-research]")];
    return {
      total: buttons.length,
      allDisabled: buttons.every((b) => b.disabled),
      texts: [...new Set(buttons.map((b) => b.textContent.trim()))],
      emptyReason: buttons
        .filter((b) => !b.dataset.reason)
        .map((b) => b.dataset.research),
    };
  });
  add(
    "Kapalı düğmeler 'Araştır' yazmıyor",
    locked.allDisabled && !locked.texts.includes("Araştır"),
    JSON.stringify(locked),
  );
  add(
    "Her kapalı düğmede neden (data-reason) var",
    locked.emptyReason.length === 0 && locked.total > 0,
    JSON.stringify(locked.emptyReason),
  );

  // 3) Eksik bilim nedeni sayı içeriyor
  const scienceReason = await page.evaluate(() => {
    const button = document.querySelector('[data-research="smart-grid"]');
    const reason = document.querySelector(
      `.research-card [data-reason="sci.needScience"]`,
    );
    return {
      label: button.textContent.trim(),
      reason: reason ? reason.textContent.trim() : "",
      hasNumber: /\d/.test(button.textContent),
    };
  });
  add(
    "'N bilim eksik' hem düğmede hem satırda",
    scienceReason.hasNumber && scienceReason.reason.includes("bilim eksik"),
    JSON.stringify(scienceReason),
  );

  // 4) Ön koşul nedeni adı gösteriyor
  const prereq = await page.evaluate(() => {
    const button = document.querySelector('[data-research="robotics"]');
    const reason = document.querySelector(
      '.research-card [data-reason="sci.needPrereq"]',
    );
    return {
      label: button ? button.textContent.trim() : "",
      reason: reason ? reason.textContent.trim() : "",
    };
  });
  add(
    "Ön koşulu olmayan konuda neden yazıyor",
    prereq.reason.includes("Ön koşul") && prereq.label !== "Araştır",
    JSON.stringify(prereq),
  );

  // 5) İngilizce arayüzde de aynı kural
  const en = await page.evaluate(() => {
    globalThis.YeniUfuklarData.i18n.setLang("en");
    const buttons = [...document.querySelectorAll("[data-research]")];
    const disabled = buttons.filter((b) => b.disabled);
    const out = {
      anyResearch: disabled.some((b) => b.textContent.trim() === "Research"),
      texts: [...new Set(disabled.map((b) => b.textContent.trim()))],
    };
    globalThis.YeniUfuklarData.i18n.setLang("tr");
    return out;
  });
  add(
    "İngilizce'de de kapalı düğme 'Research' yazmıyor",
    en.anyResearch === false && en.texts.length > 0,
    JSON.stringify(en),
  );

  add("Konsol hatası yok", errors.length === 0, errors.join(" | "));

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("Madde4 doğrulaması çöktü:", error);
  process.exit(1);
});
