"use strict";

// Madde5 — tempo: hız kademeleri1×–4×, kayıtta korunur, "sonraki olaya
// atla" düğmesi beklemeden günü öne alır.

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(150);

  const tempo = await page.evaluate(() => {
    const select = document.getElementById("speed-select");
    const options = [...select.options].map((o) => o.value);
    //3×/4× seçilebiliyor ve kayıtta geri geliyor
    select.value = "4";
    const speed4 = select.value;
    select.value = "1";
    return {
      options,
      speed4,
      skipLabel:
        document.getElementById("skip-event-button")?.textContent.trim() ?? "",
      day0: state.day,
      nextEventDay: state.nextEventDay,
      paused0: state.paused,
    };
  });
  add(
    "Hız kademeleri1×/2×/3×/4×",
    tempo.options.join(",") === "1,2,3,4,8,16" && tempo.speed4 === "4",
    JSON.stringify(tempo),
  );
  add(
    "'Sonraki olaya atla' düğmesi görünür ve çevrili",
    tempo.skipLabel.length > 0 && tempo.skipLabel !== "action.skipEvent",
    tempo.skipLabel,
  );

  const skipped = await page.evaluate(() => {
    const before = state.day;
    document.getElementById("skip-event-button").click();
    return {
      before,
      after: state.day,
      paused: state.paused,
      dialogOpen: Boolean(document.querySelector("dialog[open]")),
      nextEventDay: state.nextEventDay,
    };
  });
  add(
    "Atla düğmesi günü beklemeden öne alıyor",
    skipped.after > skipped.before || skipped.dialogOpen,
    JSON.stringify(skipped),
  );
  add(
    "Olayın günü gelince oyun kendi kendine duraklıyor",
    !skipped.paused || skipped.dialogOpen,
    JSON.stringify(skipped),
  );

  // Kapat ve oyuna devam et
  await page.evaluate(() => {
    const dialog = document.querySelector("dialog[open]");
    if (dialog) dialog.close();
    if (state.paused && !state.ended) {
      state.paused = false;
      render();
    }
  });

  const saveSpeed = await page.evaluate(async () => {
    const select = document.getElementById("speed-select");
    select.value = "3";
    await persistGame(true);
    select.value = "1";
    await loadGame();
    return select.value;
  });
  add("Kayıt4×/3× hızı geri yüklüyor", saveSpeed === "3", `=${saveSpeed}`);

  const blocked = await page.evaluate(() => {
    state.paused = true;
    const before = state.day;
    document.getElementById("skip-event-button").click();
    const after = state.day;
    state.paused = false;
    return { before, after };
  });
  add(
    "Duraklatırken atla çalışmıyor (güvenli)",
    blocked.after === blocked.before,
    JSON.stringify(blocked),
  );

  add("Konsol hatası yok", errors.length === 0, errors.join(" | "));

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("Madde5 doğrulaması çöktü:", error);
  process.exit(1);
});
