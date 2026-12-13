"use strict";

// FAZ 3 — İçerik doğrulaması:
// 10 olay, 10 araştırma, 10 başarım doğru yükleniyor mu; araştırma akışı,
// kilit/ön koşul, çarpan etkisi ve başarım açılışı çalışıyor mu?

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="almanya"]');
  await page.click("#start-button");
  await page.waitForTimeout(150);

  // 1) İçerik verileri sayfada doğru yüklendi mi
  const content = await page.evaluate(() => ({
    events: globalThis.YeniUfuklarData.randomEvents.length,
    research: globalThis.YeniUfuklarData.researchTopics.length,
    achievements: globalThis.YeniUfuklarData.achievements.length,
    eventTitles: globalThis.YeniUfuklarData.randomEvents.map((e) => e.title),
    uniqueEventTitles: new Set(
      globalThis.YeniUfuklarData.randomEvents.map((e) => e.title),
    ).size,
  }));
  add("16 rastgele olay yüklendi", content.events === 16, `=${content.events}`);
  add(
    "10 araştırma teknolojisi yüklendi",
    content.research === 10,
    `=${content.research}`,
  );
  add(
    "10 başarım yüklendi",
    content.achievements === 10,
    `=${content.achievements}`,
  );
  add("Olay başlıkları benzersiz", content.uniqueEventTitles === 16);

  // 2) Arayüz tüm kartları çiziyor mu
  const cards = await page.evaluate(() => ({
    research: document.querySelectorAll(".research-card").length,
    achievements: document.querySelectorAll(".achievement-chip").length,
  }));
  add(
    "10 araştırma kartı çizildi",
    cards.research === 10,
    `=${cards.research}`,
  );
  add(
    "10 başarım kartı çizildi",
    cards.achievements === 10,
    `=${cards.achievements}`,
  );

  // 3) Araştırma akışı: karşılanabilir konu araştırılabilir → seviye ve çarpan güncellenir
  const researched = await page.evaluate(() => {
    state.science = 500;
    state.money = 5000;
    render();
    const button = document.querySelector('[data-research="smart-grid"]');
    const wasDisabled = button.disabled;
    button.click();
    return {
      wasDisabled,
      count: state.researched.length,
      hasSmartGrid: state.researched.includes("smart-grid"),
      energyMultiplier: state.multipliers.energy,
      badge: document.querySelector("#research-level").textContent,
    };
  });
  add(
    "Karşılanabilir araştırma yapılabiliyor",
    researched.wasDisabled === false &&
      researched.hasSmartGrid === true &&
      researched.count === 1,
    JSON.stringify(researched),
  );
  add(
    "Araştırma çarpanı faktörden uygulanıyor",
    Math.abs(researched.energyMultiplier - 1.2) < 1e-9,
    `enerji=${researched.energyMultiplier}`,
  );
  add(
    "Araştırma rozeti güncelleniyor",
    researched.badge.includes("1/10"),
    researched.badge,
  );

  // 4) Ön koşul kilidi: kök olmadan alt konu kilitli
  const locked = await page.evaluate(() => {
    const robotics = document.querySelector('[data-research="robotics"]');
    const renewables = document.querySelector('[data-research="renewables"]');
    return {
      roboticsDisabled: robotics.disabled,
      renewablesDisabled: renewables.disabled,
    };
  });
  add(
    "Ön koşulsuz alt teknoloji kilitli",
    locked.roboticsDisabled === true,
    JSON.stringify(locked),
  );
  add(
    "Açık teknoloji tekrar kilitlenmiyor",
    locked.renewablesDisabled === false,
    JSON.stringify(locked),
  );

  // 5) Tamamlanan araştırma "Tamam" durumuna geçer
  const completed = await page.evaluate(() => {
    const button = document.querySelector('[data-research="smart-grid"]');
    return { text: button.textContent.trim(), disabled: button.disabled };
  });
  add(
    "Tamamlanan araştırma 'Tamam' görünüyor",
    completed.text.includes("Tamam") && completed.disabled === true,
    JSON.stringify(completed),
  );

  // 6) Başarım açılışı: 5. güne ulaş → başarım bildirimi ve kilit çözme
  //    (Araştırma testindeki yüksek hazine skor eşiğini aşmasın diye düşürülüyor)
  const achievement = await page.evaluate(() => {
    state.money = 300;
    state.science = 5;
    const unlockedBefore = state.achievements.length;
    while (state.day < 5 && !state.ended) advanceDay();
    return {
      unlockedBefore,
      unlockedAfter: state.achievements.length,
      hasFirstFive: state.achievements.includes("ilk-gunler"),
      ended: state.ended,
      day: state.day,
      unlockedChips: document.querySelectorAll(".achievement-chip.unlocked")
        .length,
      counter: document.querySelector("#achievement-count").textContent,
    };
  });
  add(
    "Gün ilerleyince başarım otomatik açılıyor",
    achievement.hasFirstFive === true &&
      achievement.unlockedAfter > achievement.unlockedBefore &&
      achievement.ended === false &&
      achievement.day >= 5,
    JSON.stringify(achievement),
  );
  add(
    "Açılan başarım kartı görsel olarak işaretleniyor",
    achievement.unlockedChips >= achievement.unlockedAfter,
    `işaretli=${achievement.unlockedChips}, açık=${achievement.unlockedAfter}`,
  );
  add(
    "Başarım sayacı güncelleniyor",
    achievement.counter === `${achievement.unlockedAfter}/10`,
    achievement.counter,
  );

  add(
    "FAZ 3 boyunca konsol hatası yok",
    errors.length === 0,
    errors.join(" | "),
  );

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("FAZ 3 doğrulama çöktü:", error);
  process.exit(1);
});
