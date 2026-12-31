"use strict";

// 0.0.0-a6 — 6. aşama: pencere sırası, bekleyen karar ve kısayollar
// (madde 18, 19, 33, 65; Ö16, Ö32). Gerçek tarayıcıda Esc, Boşluk, afet ve
// yükleme bildirimi.

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    globalThis.YeniUfuklarData.tutorial.skip(state);
    state.money += 50000;
    state.paused = false;
    state.nextEventDay = 1e9;
    render();
  });
  await page.evaluate(() => {
    globalThis.__toasts = [];
    const original = globalThis.showToast;
    globalThis.showToast = function (message, isError) {
      globalThis.__toasts.push(String(message));
      return original.call(this, message, isError);
    };
  });

  // 1) Madde 33: "Asker al" sonrası Boşluk duraklatır, düğmeye yeniden basmaz.
  await page.evaluate(() =>
    document.querySelector('.side-tab[data-tab="ordu"]').click(),
  );
  await page.waitForTimeout(200);
  await page.click("#mil-recruit-btn");
  await page.waitForTimeout(150);
  const afterClick = await page.evaluate(() => ({
    money: state.money,
    focus: document.activeElement?.id,
  }));
  await page.keyboard.press(" ");
  await page.waitForTimeout(150);
  const afterSpace = await page.evaluate(() => ({
    money: state.money,
    paused: state.paused,
  }));
  add(
    "Asker al + Boşluk hazineyi değiştirmez ve oyunu durdurur",
    afterClick.focus === "mil-recruit-btn" &&
      afterSpace.money === afterClick.money &&
      afterSpace.paused === true,
    JSON.stringify({ afterClick, afterSpace }),
  );
  await page.keyboard.press("2");
  await page.waitForTimeout(80);
  const speed2 = await page.evaluate(() => elements.speed.value);
  await page.keyboard.press("1");
  await page.waitForTimeout(80);
  const speed1 = await page.evaluate(() => elements.speed.value);
  add(
    "Düğme odaktayken 1 ve 2 hız kısayolları çalışır",
    speed2 === "2" && speed1 === "1",
    `${speed2}/${speed1}`,
  );

  // 2) Madde 19 / Ö32: Esc olayı silmez; rozet kalır, oynat açar.
  await page.evaluate(() => {
    state.paused = false;
    showEvent(randomEvents[0]);
    render();
  });
  await page.waitForTimeout(150);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  const afterEsc = await page.evaluate(() => {
    const badge = document.getElementById("decision-badge");
    return {
      open: document.getElementById("event-dialog").open,
      pending: Boolean(currentEvent && state.pendingEvent),
      paused: state.paused,
      badge: badge && !badge.hidden ? badge.textContent.trim() : null,
    };
  });
  add(
    "Esc sonrası olay bekliyor, üst çubukta rozet var, oyun durgun",
    !afterEsc.open &&
      afterEsc.pending &&
      afterEsc.paused &&
      /1 karar bekliyor/.test(afterEsc.badge ?? ""),
    JSON.stringify(afterEsc),
  );
  const dayBefore = await page.evaluate(() => state.day);
  await page.click("#pause-button");
  await page.waitForTimeout(200);
  const afterPlay = await page.evaluate(() => ({
    open: document.getElementById("event-dialog").open,
    paused: state.paused,
  }));
  add(
    "Oynat düğmesi bekleyen kararı yeniden açar, oyunu yürütmez",
    afterPlay.open && afterPlay.paused,
    JSON.stringify(afterPlay),
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
  await page.click("#decision-badge");
  await page.waitForTimeout(150);
  const afterBadge = await page.evaluate(
    () => document.getElementById("event-dialog").open,
  );
  add("Rozete basınca karar penceresi açılır", afterBadge);
  await page.click("#event-choices [data-choice='0']");
  await page.waitForTimeout(200);
  const afterChoice = await page.evaluate(() => ({
    pending: Boolean(currentEvent),
    badgeHidden: document.getElementById("decision-badge").hidden,
    day: state.day,
  }));
  add(
    "Karar verilince rozet kalkar; arada gün ilerlemedi",
    !afterChoice.pending &&
      afterChoice.badgeHidden &&
      afterChoice.day === dayBefore,
    JSON.stringify(afterChoice),
  );

  // 3) Madde 18: kendi ülkendeki afet açık pencerenin üstüne açılmaz.
  await page.evaluate(() => document.getElementById("slots-button")?.click());
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    const D = globalThis.YeniUfuklarData;
    state.paused = false;
    state.day = Math.max(state.day, 200);
    D.disaster.normalizeState(state);
    state.disaster.lastDay = 0;
    const original = D.disaster.advance;
    D.disaster.advance = (st) => original(st, () => 0.001);
    try {
      advanceDay();
    } finally {
      D.disaster.advance = original;
    }
    render();
  });
  await page.waitForTimeout(150);
  const disasterDay = await page.evaluate(() => ({
    open: [...document.querySelectorAll("dialog[open]")].map((d) => d.id),
    domestic: globalThis.YeniUfuklarData.disaster.latestReport(state)?.domestic,
  }));
  await page.evaluate(() => document.getElementById("slots-dialog")?.close());
  await page.waitForTimeout(150);
  const afterSlots = await page.evaluate(() =>
    [...document.querySelectorAll("dialog[open]")].map((d) => d.id),
  );
  add(
    "Afet raporu yuva penceresinin üstüne açılmaz, kapanınca sırası gelir",
    disasterDay.domestic === true &&
      disasterDay.open.join() === "slots-dialog" &&
      afterSlots.join() === "disaster-dialog",
    JSON.stringify({ disasterDay, afterSlots }),
  );
  await page.evaluate(() => {
    for (const d of document.querySelectorAll("dialog[open]")) d.close();
  });

  // 4) Madde 65: koddan yüklemede tek bildirim.
  await page.evaluate(() => document.getElementById("tools-button")?.click());
  await page.waitForTimeout(100);
  await page.evaluate(() => document.getElementById("save-code-load").click());
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    document.getElementById("save-code-area").value = buildSavePayload();
    globalThis.__toasts = [];
  });
  await page.evaluate(() => document.getElementById("save-code-load").click());
  await page.waitForTimeout(900);
  const loadToasts = await page.evaluate(() => globalThis.__toasts.slice());
  add(
    "Koddan yüklemede tek bildirim ve 'oynat'a bas' görünür",
    loadToasts.length === 1 &&
      /koddan yüklendi\. Devam etmek için oynat/.test(loadToasts[0]),
    JSON.stringify(loadToasts),
  );

  add("Konsol/sayfa hatası yok", errors.length === 0, errors.join(" | "));
  await browser.close();
  process.exit(report(results) ? 0 : 1);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
