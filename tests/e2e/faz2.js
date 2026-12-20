"use strict";

// FAZ 2 — Ana oynanış döngüsü doğrulaması:
// olay akışı (soft-lock düzeltmesi), kazanma/kaybetme, rakip ilerlemesi, kenar durumlar.

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  // Açık olay penceresi varsa kapat (adımlar arası temiz durum)
  const clearEvent = () =>
    page.evaluate(() => {
      if (!document.querySelector("#event-dialog").open)
        return { wasOpen: false };
      const button = [...document.querySelectorAll(".event-choice")].find(
        (b) => !b.disabled,
      );
      if (button) button.click();
      if (document.querySelector("#event-dialog").open) {
        elements.eventDialog.close();
        state.paused = state.eventWasPaused ?? false;
      }
      return { wasOpen: true, paused: state.paused };
    });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(150);

  // 1) Soft-lock senaryosu: her iki seçeneğin de kaynak gerektirdiği Kuraklık olayında
  //    tüm kaynaklar yetersiz → yedek seçenek açılmalı
  const locked = await page.evaluate(() => {
    const list = globalThis.YeniUfuklarData.randomEvents;
    const original = list.slice();
    list.length = 0;
    list.push(original[0]); // Kuraklık: her iki seçim de kaynak gerektirir
    state.money = 0;
    state.energy = 0;
    state.food = 0;
    state.science = 0;
    state.nextEventDay = state.day;
    advanceDay();
    const buttons = [...document.querySelectorAll(".event-choice")];
    const result = {
      title: document.querySelector("#event-title").textContent,
      dialogOpen: document.querySelector("#event-dialog").open,
      total: buttons.length,
      enabled: buttons.filter((b) => !b.disabled).length,
      enabledText: buttons
        .filter((b) => !b.disabled)
        .map((b) => b.querySelector("strong").textContent),
      paused: state.paused,
    };
    list.length = 0;
    list.push(...original);
    return result;
  });
  add(
    "Yetersiz kaynakla olay penceresi açıldı",
    locked.dialogOpen === true && locked.title === "Kuraklık tehdidi",
    JSON.stringify(locked),
  );
  add(
    "Soft-lock yok: her zaman seçilebilir seçenek var",
    locked.enabled === 1 && locked.enabledText.includes("Beklemeyi seç"),
    JSON.stringify(locked),
  );
  add("Olay sırasında oyun duraklıyor", locked.paused === true);

  // 2) Yedek seçeneğe tıkla → pencere kapansın, oyun sürsün
  const afterFallback = await page.evaluate(() => {
    const button = [...document.querySelectorAll(".event-choice")].find(
      (b) => !b.disabled,
    );
    button.click();
    return {
      dialogOpen: document.querySelector("#event-dialog").open,
      paused: state.paused,
      day: state.day,
    };
  });
  add(
    "Yedek seçim pencereyi kapatıyor",
    afterFallback.dialogOpen === false,
    JSON.stringify(afterFallback),
  );
  add(
    "Oyun kaldığı yerden devam ediyor",
    afterFallback.paused === false && afterFallback.day >= 1,
  );

  // 3) Normal olay akışı: karşılanabilir seçim etkisini uygular
  const normalEvent = await page.evaluate(() => {
    state.money = 3000;
    state.energy = 200;
    state.food = 200;
    state.science = 50;
    state.nextEventDay = state.day;
    advanceDay();
    const open = document.querySelector("#event-dialog").open;
    const buttons = [...document.querySelectorAll(".event-choice")];
    const target = buttons.find((b) => !b.disabled);
    target.click();
    return {
      open,
      buttons: buttons.length,
      enabled: buttons.filter((b) => !b.disabled).length,
      closed: !document.querySelector("#event-dialog").open,
    };
  });
  add(
    "Normal olay penceresi açıldı",
    normalEvent.open === true,
    JSON.stringify(normalEvent),
  );
  add(
    "Normal seçim etki uygulayıp kapanıyor",
    normalEvent.closed === true &&
      normalEvent.buttons >= 2 &&
      normalEvent.enabled >= 1,
    JSON.stringify(normalEvent),
  );

  // 4) Rakip ilerlemesi (düşman zekâsı)
  const rivals = await page.evaluate(() => {
    const snapshot = state.rivals.map((r) => ({
      id: r.id,
      money: r.money,
      score: r.score,
    }));
    for (let i = 0; i < 5; i += 1) advanceDay();
    return {
      before: snapshot,
      after: state.rivals.map((r) => ({
        id: r.id,
        money: r.money,
        score: r.score,
      })),
      day: state.day,
    };
  });
  const rivalProgress = rivals.after.every(
    (r, i) => r.score >= rivals.before[i].score,
  );
  add(
    "Rakipler gün geçtikçe gelişiyor",
    rivalProgress && rivals.day >= 6,
    JSON.stringify(rivals.after),
  );

  await clearEvent();

  // 5) Kenar durum: gıda ve enerji sıfıra düşünce istikrar düşer, kaynak 0'ın altına inmez
  const starvation = await page.evaluate(() => {
    state.farms = 0;
    state.food = 0;
    state.power = 0;
    state.industry = 10;
    state.labs = 0;
    state.energy = 0;
    const stabilityBefore = state.stability;
    advanceDay();
    return {
      food: state.food,
      energy: state.energy,
      stabilityBefore,
      stabilityAfter: state.stability,
    };
  });
  add(
    "Kaynaklar tabana vuruyor (0 altı yok)",
    starvation.food === 0 &&
      starvation.energy === 0 &&
      starvation.stabilityAfter < starvation.stabilityBefore,
    JSON.stringify(starvation),
  );

  await clearEvent();

  // 6) Bilim taşması → teknoloji seviyesi artar
  await clearEvent();
  const techUp = await page.evaluate(() => {
    const techBefore = state.tech;
    state.science = 99;
    advanceDay();
    return { techBefore, techAfter: state.tech, science: state.science };
  });
  add(
    "Bilim taşması teknolojiyi artırıyor",
    techUp.techAfter === techUp.techBefore + 1,
    JSON.stringify(techUp),
  );

  await clearEvent();

  // 7) Kazanma koşulu: yüksek puan + 1. sıra → dönem biter
  const win = await page.evaluate(() => {
    state.mode = "challenge"; // zafer koşulu challenge moduna bağlı
    state.money = 90000;
    state.industry = 12;
    state.power = 10;
    state.farms = 10;
    state.labs = 12;
    state.tech = 30;
    state.science = 80;
    state.stability = 100;
    state.rivals.forEach((r) => {
      r.money = 0;
      r.industry = 0;
      r.power = 0;
      r.farms = 0;
      r.labs = 0;
      r.tech = 0;
      r.science = 0;
      r.score = 0;
    });
    advanceDay();
    return {
      ended: state.ended,
      score: scoreFor(state),
      rank: getRanking().findIndex((e) => e.isPlayer),
    };
  });
  add(
    "Kazanma koşulu tetikleniyor",
    win.ended === true && win.score >= 1000 && win.rank === 0,
    JSON.stringify(win),
  );

  await clearEvent();

  // 8) Kaybetme koşulu (yeni oyun): 60. gün dolunca lider rakipse biter
  await page.evaluate(() => {
    document.querySelector("#new-game-button").click();
    document.querySelector('.country-option[data-country="japonya"]').click();
    document.querySelector("#start-button").click();
    state.mode = "challenge"; // dönem sonu challenge modunda
    state.day = 59;
    state.money = 10;
    state.nextEventDay = 999;
    state.rivals.forEach((r) => {
      r.money = 99999;
      r.industry = 20;
      r.power = 20;
      r.farms = 20;
      r.labs = 20;
      r.tech = 40;
      r.score = 9999;
    });
    advanceDay();
  });
  const lose = await page.evaluate(() => ({
    ended: state.ended,
    day: state.day,
    isPlayer: getRanking()[0].isPlayer,
  }));
  add(
    "Kaybetme koşulu (60. gün + lider rakip) çalışıyor",
    lose.ended === true && lose.day === 60 && lose.isPlayer === false,
    JSON.stringify(lose),
  );

  // 9) Sonsuz mod yenilgi koşulları + rekorlar ekranı
  const defeatChecks = await page.evaluate(() => {
    const results = {};
    const restart = (mode) => {
      const resultDialog = document.querySelector("#result-dialog");
      if (resultDialog.open) document.querySelector("#result-close").click();
      document.querySelector("#new-game-button").click();
      document.querySelector('.country-option[data-country="turkiye"]').click();
      const modeSelect = document.querySelector("#mode-select");
      modeSelect.value = mode;
      modeSelect.dispatchEvent(new Event("change"));
      document.querySelector("#start-button").click();
      state.nextEventDay = 999;
    };

    // a) Sonsuz modda zafer koşulu yok (220+ puan ve 1. sıra bile)
    restart("endless");
    state.money = 99999;
    state.industry = 12;
    state.power = 10;
    state.farms = 10;
    state.labs = 12;
    state.tech = 30;
    state.science = 80;
    state.stability = 60;
    state.rivals.forEach((r) => {
      r.money = 0;
      r.score = 0;
      r.industry = 0;
      r.power = 0;
      r.farms = 0;
      r.labs = 0;
      r.tech = 0;
      r.science = 0;
    });
    advanceDay();
    results.endlessNoWin = {
      ended: state.ended,
      mode: state.mode,
      score: scoreFor(state),
    };

    // b) İstikrar 0 → devlet çöktü + rekorlar ekranı
    state.stability = 0;
    advanceDay();
    results.collapse = {
      ended: state.ended,
      reason: state.endReason,
      open: document.querySelector("#result-dialog").open,
      kicker: document.querySelector("#result-kicker").textContent,
      title: document.querySelector("#result-title").textContent,
      stats: document.querySelector("#result-stats").textContent,
    };

    // c) 7 gün başında boş hazine → iflas
    restart("endless");
    for (let i = 0; i < 7 && !state.ended; i += 1) {
      state.money = 0;
      state.stability = 60;
      advanceDay();
    }
    results.bankruptcy = { ended: state.ended, reason: state.endReason };

    // d) 7 gün istikrar ≤ 20 → halk ayaklanması
    restart("endless");
    for (let i = 0; i < 7 && !state.ended; i += 1) {
      state.stability = 15;
      state.money = 500;
      advanceDay();
    }
    results.uprising = { ended: state.ended, reason: state.endReason };

    // e) Sandbox: yenilgi yok
    restart("sandbox");
    state.stability = 0;
    advanceDay();
    results.sandbox = {
      ended: state.ended,
      mode: state.mode,
      stability: state.stability,
    };

    // f) Challenge: eski 20 istikrar tabanı korunuyor
    restart("challenge");
    state.stability = 0;
    advanceDay();
    results.challengeFloor = {
      ended: state.ended,
      stability: state.stability,
      mode: state.mode,
    };
    return results;
  });
  add(
    "Endless modda zafer koşulu yok (220+ puanla bile)",
    defeatChecks.endlessNoWin.ended === false &&
      defeatChecks.endlessNoWin.mode === "endless" &&
      defeatChecks.endlessNoWin.score >= 220,
    JSON.stringify(defeatChecks.endlessNoWin),
  );
  add(
    "İstikrar 0 → yenilgi + rekorlar ekranı",
    defeatChecks.collapse.ended === true &&
      defeatChecks.collapse.reason === "collapse" &&
      defeatChecks.collapse.open === true &&
      defeatChecks.collapse.kicker === "REKORLAR" &&
      defeatChecks.collapse.title === "Devlet çöktü" &&
      defeatChecks.collapse.stats.includes("En yüksek güç puanı") &&
      defeatChecks.collapse.stats.includes("En uzun liderlik"),
    JSON.stringify(defeatChecks.collapse),
  );
  add(
    "7 gün boş hazine → iflas yenilgisi",
    defeatChecks.bankruptcy.ended === true &&
      defeatChecks.bankruptcy.reason === "bankruptcy",
    JSON.stringify(defeatChecks.bankruptcy),
  );
  add(
    "7 gün düşük istikrar → halk ayaklanması",
    defeatChecks.uprising.ended === true &&
      defeatChecks.uprising.reason === "uprising",
    JSON.stringify(defeatChecks.uprising),
  );
  add(
    "Sandbox modunda yenilgi yok",
    defeatChecks.sandbox.ended === false &&
      defeatChecks.sandbox.mode === "sandbox" &&
      defeatChecks.sandbox.stability >= 20,
    JSON.stringify(defeatChecks.sandbox),
  );
  add(
    "Challenge modunda istikrar tabanı 20 korunuyor",
    defeatChecks.challengeFloor.ended === false &&
      defeatChecks.challengeFloor.stability === 20 &&
      defeatChecks.challengeFloor.mode === "challenge",
    JSON.stringify(defeatChecks.challengeFloor),
  );

  // FAZ20 — Hikâye modu:29. gün → advance →30. gün kampanya sonu
  const story = await page.evaluate(() => {
    if (document.querySelector("#result-dialog").open)
      document.querySelector("#result-dialog").close();
    // eslint-disable-next-line no-global-assign
    resultShown = false;
    state.mode = "story";
    state.day = 29;
    state.ended = false;
    state.storyCompleted = false;
    state.endReason = null;
    state.nextEventDay = 999;
    state.crisisLastDay = 29;
    state.stability = 60;
    advanceDay();
    return {
      day: state.day,
      ended: state.ended,
      storyCompleted: state.storyCompleted,
      endReason: state.endReason ?? null,
      dialogOpen: document.querySelector("#result-dialog").open,
      title: document.querySelector("#result-title").textContent,
      kicker: document.querySelector("#result-kicker").textContent,
    };
  });
  add(
    "FAZ20 — Hikâye modu30. günde tamamlanıyor (sonuç ekranı)",
    story.day === 30 &&
      story.ended === true &&
      story.storyCompleted === true &&
      story.endReason === null &&
      story.dialogOpen === true &&
      story.title === "Hikâye tamamlandı" &&
      story.kicker === "HİKÂYE BİTTİ",
    JSON.stringify(story),
  );

  // FAZ20 — Hayatta kalma baskısı:15. günde istikrar -2 (endless'e göre)
  const survival = await page.evaluate(() => {
    if (document.querySelector("#result-dialog").open)
      document.querySelector("#result-dialog").close();
    // eslint-disable-next-line no-global-assign
    resultShown = false;
    const prepare = (mode) => {
      state.mode = mode;
      state.day = 14; // advance sonrası15. gün — baskı günü
      state.ended = false;
      state.endReason = null;
      state.storyCompleted = false;
      state.stability = 50;
      state.money = 400;
      state.crisisLastDay = 15; // kriz eşikleri tetiklenmesin
      state.nextEventDay = 999; // olay penceresi açılmasın
      state.treasuryZeroDays = 0;
      state.unrestDays = 0;
      state.survivalPressureNoted = false;
      // Ölçüm yalnız hayatta kalma baskısını yansıtmalı: diğer rastgele
      // istikrar kaynakları kapatılır (aksi hâlde sonuç koşuya göre
      // değişiyordu — isyan/afet günlük etkisi + vergi politikası).
      state.taxPolicy = "balanced";
      if (state.unrest) {
        state.unrest.active = null;
        state.unrest.lastDay = state.day; // bekleme süresi → tetiklenmez
      }
      if (state.disaster) {
        state.disaster.active = null;
        state.disaster.lastDay = state.day;
      }
    };
    prepare("endless");
    advanceDay();
    const endlessDelta = 50 - state.stability;
    prepare("survival");
    advanceDay();
    const survivalDelta = 50 - state.stability;
    return {
      endlessDelta,
      survivalDelta,
      noted: state.survivalPressureNoted,
      stability: state.stability,
      ended: state.ended,
    };
  });
  add(
    "FAZ20 — Hayatta kalma modunda15. gün istikrar baskısı (-2)",
    survival.endlessDelta === 0 &&
      survival.survivalDelta === 2 &&
      survival.noted === true &&
      survival.ended === false &&
      survival.stability === 48,
    JSON.stringify(survival),
  );

  add(
    "Oyun sonuna kadar konsol hatası yok",
    errors.length === 0,
    errors.join(" | "),
  );

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("FAZ 2 doğrulama çöktü:", error);
  process.exit(1);
});
