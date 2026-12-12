"use strict";

// Özelliik doğrulamaları — madde madde büyür (1/16 savaş, 2/16 rakip etkileşimi, ...)
// Her madde tamamlandığında ilgili kontroller buraya eklenir.

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) => results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(120);

  // ---- 1/16 Savaş sistemi ----
  const war = await page.evaluate(() => {
    const relation = state.diplomacy.find((entry) => entry.countryId === "abd");
    const rival = state.rivals.find((entry) => entry.id === "abd");
    state.money = 2000;
    state.energy = 200;
    render();
    const button = document.querySelector('[data-diplomacy="abd"][data-action="attack"]');
    const buttonVisible = Boolean(button);
    const before = { money: state.money, energy: state.energy, relation: relation.relation, rivalMoney: rival.money };
    conductDiplomacy("abd", "attack");
    return {
      buttonVisible,
      buttonText: button ? button.textContent.trim() : "",
      before,
      after: {
        money: state.money,
        energy: state.energy,
        relation: relation.relation,
        rivalMoney: rival.money,
        lastAttackDay: relation.lastAttackDay
      },
      day: state.day,
      log: document.querySelector("#event-list").textContent.includes("saldırı")
    };
  });
  add("Savaş düğmesi diplomasi kartında görünüyor", war.buttonVisible === true, JSON.stringify(war));
  add("Saldırı maliyeti uygulanıyor (¤150 · ⚡40)",
    war.after.money === war.before.money - 150 && war.after.energy === war.before.energy - 40,
    JSON.stringify(war.after));
  add("Saldırı ilişki ve günlük kaydı etkiliyor",
    war.after.lastAttackDay === war.day && war.after.relation < war.before.relation,
    JSON.stringify(war.after));

  const cooldown = await page.evaluate(() => {
    const relation = state.diplomacy.find((entry) => entry.countryId === "abd");
    const moneyBefore = state.money;
    conductDiplomacy("abd", "attack");
    const button = document.querySelector('[data-diplomacy="abd"][data-action="attack"]');
    return {
      blocked: state.money === moneyBefore,
      buttonDisabled: button.disabled,
      buttonText: button.textContent.trim(),
      cooldown: globalThis.YeniUfuklarData.war.cooldownRemaining(relation, state.day)
    };
  });
  add("Bekleme süresi ikinci saldırıyı engelliyor",
    cooldown.blocked === true && cooldown.buttonDisabled === true && cooldown.cooldown > 0,
    JSON.stringify(cooldown));
  add("Bekleme düğmesinde gün sayacı gösteriyor",
    /Bekle \d/.test(cooldown.buttonText), cooldown.buttonText);

  const warLog = await page.evaluate(() => {
    state.day += 5; // bekleme süresini atla
    render();
    conductDiplomacy("abd", "attack");
    return {
      relation: state.diplomacy.find((e) => e.countryId === "abd").relation,
      money: state.money
    };
  });
  add("Bekleme dolunca saldırı tekrar mümkün",
    warLog.money < 2000 - 150 || warLog.relation < 40, JSON.stringify(warLog));

  add("Savaş sırasında konsol hatası yok", errors.length === 0, errors.join(" | "));

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("Özellik doğrulama çöktü:", error);
  process.exit(1);
});
