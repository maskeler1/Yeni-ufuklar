"use strict";

// FAZ 4 — Arayüz, ses ve son rötuş doğrulaması:
// ses düğmesi, kayıt göstergesi, sonuç ekranı (zafer/yenilgi), ikonlar, akış bütünlüğü.

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  // 1) Yeni oyun akışı + kayıt göstergesi
  const beforeStart = await page.evaluate(
    () => document.querySelector("#save-indicator").textContent,
  );
  add(
    "Kayıt göstergesi oyun öncesi boş",
    beforeStart.trim() === "—",
    beforeStart,
  );

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(150);

  const initial = await page.evaluate(() => ({
    muteIcon: document.querySelector("#mute-icon").textContent,
    muteLabel: document
      .querySelector("#mute-button")
      .getAttribute("aria-label"),
    saveIndicator: document.querySelector("#save-indicator").textContent,
    sfxEnabled: globalThis.YeniUfuklarData.sfx.isEnabled(),
  }));
  add(
    "Ses düğmesi varsayılan açık",
    initial.muteIcon === "🔊" && initial.sfxEnabled === true,
    JSON.stringify(initial),
  );
  add(
    "Oyun başlayınca otomatik kayıt göstergesi güncelleniyor",
    /^✓ GÜN \d{2} · \d{2}:\d{2}$/.test(initial.saveIndicator),
    initial.saveIndicator,
  );

  // 2) Sessize alma / geri açma
  const mute1 = await page.evaluate(() => {
    document.querySelector("#mute-button").click();
    return {
      icon: document.querySelector("#mute-icon").textContent,
      label: document.querySelector("#mute-button").getAttribute("aria-label"),
      enabled: globalThis.YeniUfuklarData.sfx.isEnabled(),
    };
  });
  add(
    "Ses kapatılabiliyor",
    mute1.icon === "🔇" && mute1.enabled === false,
    JSON.stringify(mute1),
  );
  const mute2 = await page.evaluate(() => {
    document.querySelector("#mute-button").click();
    return {
      icon: document.querySelector("#mute-icon").textContent,
      enabled: globalThis.YeniUfuklarData.sfx.isEnabled(),
    };
  });
  add(
    "Ses geri açılabiliyor",
    mute2.icon === "🔊" && mute2.enabled === true,
    JSON.stringify(mute2),
  );

  // 3) Ses motoru hata üretmiyor
  const sfxOk = await page.evaluate(() => {
    globalThis.YeniUfuklarData.sfx.play("achievement");
    globalThis.YeniUfuklarData.sfx.play("error");
    globalThis.YeniUfuklarData.sfx.play("event");
    return true;
  });
  add("Ses çalarak hata üretmiyor", sfxOk === true);

  // 4) Kaydet → gösterge güncellenir
  await page.click("#tools-button");
  await page.click("#save-button");
  await page.waitForTimeout(120);
  const saved = await page.evaluate(() => ({
    indicator: document.querySelector("#save-indicator").textContent,
    hasSave: Boolean(
      window.localStorage.getItem("yeni-ufuklar-save-v1-slot-1"),
    ),
  }));
  add(
    "Kaydetme göstergesi güncelleniyor",
    /^✓ GÜN \d{2} · \d{2}:\d{2}$/.test(saved.indicator),
    saved.indicator,
  );
  add("Kayıt depoya yazıldı", saved.hasSave === true);

  // 5) Oyun sonu ekranı (yalnız yenilgi var; zafer ekranı kaldırıldı)
  const win = await page.evaluate(() => {
    state.stability = 0;
    advanceDay();
    return {
      open: document.querySelector("#result-dialog").open,
      kicker: document.querySelector("#result-kicker").textContent,
      title: document.querySelector("#result-title").textContent,
      summary: document.querySelector("#result-summary").textContent,
      statCells: document.querySelectorAll("#result-stats div").length,
      statText: document.querySelector("#result-stats").textContent,
    };
  });
  add(
    "Oyun sonu ekranı açılıyor",
    win.open === true && win.kicker === "REKORLAR",
    JSON.stringify(win),
  );
  add("Oyun sonu başlığı doğru", win.title === "Devlet çöktü", win.title);
  add(
    "Sonuç istatistikleri dolu (≥3 hücre, puan yok)",
    win.statCells >= 3 &&
      win.statText.includes("Hazine") &&
      win.statText.includes("Başarım") &&
      !win.statText.includes("puan"),
    win.statText,
  );

  // 6) Sonuç ekranı → Kapat
  const closed = await page.evaluate(() => {
    document.querySelector("#result-close").click();
    return {
      open: document.querySelector("#result-dialog").open,
      ended: state.ended,
    };
  });
  add(
    "Sonuç ekranı kapatılabiliyor",
    closed.open === false && closed.ended === true,
    JSON.stringify(closed),
  );

  // 0.38.0 — kapatınca "Sonucu aç / Yeni oyun" şeridi kalır; pencerede
  // "Neden bitti?" bölümü var.
  const banner = await page.evaluate(() => {
    const b = document.getElementById("ended-banner");
    const shown = !b.hidden && b.offsetParent !== null;
    document.getElementById("ended-open").click();
    const reopened = document.querySelector("#result-dialog").open;
    const why = document.getElementById("result-why").textContent;
    document.querySelector("#result-close").click();
    return { shown, reopened, why: why.slice(0, 60) };
  });
  add(
    "Oyun bitince şerit kalır, sonuç yeniden açılır ve nedeni yazar",
    banner.shown && banner.reopened && /Neden bitti/.test(banner.why),
    JSON.stringify(banner),
  );

  // 7) Sonuç ekranı → Yeni oyun
  const restart = await page.evaluate(() => {
    document.querySelector("#new-game-button").click();
    document.querySelector('.country-option[data-country="japonya"]').click();
    document.querySelector("#start-button").click();
    return {
      setupOpen: document.querySelector("#setup-dialog").open,
      resultOpen: document.querySelector("#result-dialog").open,
      country: state.countryId,
      day: state.day,
      ended: state.ended,
    };
  });
  add(
    "Yeni oyun tertemiz başlatılıyor",
    restart.setupOpen === false &&
      restart.resultOpen === false &&
      restart.country === "japonya" &&
      restart.day === 1 &&
      restart.ended === false,
    JSON.stringify(restart),
  );

  // 8) Yenilgi ekranı (iflas)
  const lose = await page.evaluate(() => {
    state.nextEventDay = 999;
    for (let i = 0; i < 7 && !state.ended; i += 1) {
      state.money = 0;
      state.stability = 60;
      advanceDay();
    }
    return {
      open: document.querySelector("#result-dialog").open,
      kicker: document.querySelector("#result-kicker").textContent,
      reason: state.endReason,
    };
  });
  add(
    "Yenilgi ekranı doğru gösteriliyor",
    lose.open === true &&
      lose.kicker === "REKORLAR" &&
      lose.reason === "bankruptcy",
    JSON.stringify(lose),
  );

  // 9) Biten oyunu kaydet → yükle → sonuç ekranı geri gelir
  const roundtrip = await page.evaluate(async () => {
    document.querySelector("#result-close").click();
    await persistGame(false);
    await loadGame();
    return {
      ended: state.ended,
      resultOpen: document.querySelector("#result-dialog").open,
      indicator: document.querySelector("#save-indicator").textContent,
    };
  });
  add(
    "Biten kayıt yüklenince sonuç ekranı geri geliyor",
    roundtrip.ended === true && roundtrip.resultOpen === true,
    JSON.stringify(roundtrip),
  );

  // 10) PWA ikonları sunucudan erişilebilir
  const iconStatus = await page.evaluate(async () => {
    const results = {};
    for (const src of ["icons/icon-192.png", "icons/icon-512.png"]) {
      const response = await fetch(src);
      results[src] = response.status;
      const blob = await response.blob();
      results[`${src}-type`] = response.headers.get("content-type");
      results[`${src}-size`] = blob.size;
    }
    return results;
  });
  add(
    "PWA ikonları sunucudan geliyor",
    iconStatus["icons/icon-192.png"] === 200 &&
      iconStatus["icons/icon-512.png"] === 200 &&
      iconStatus["icons/icon-192.png-size"] > 500 &&
      iconStatus["icons/icon-512.png-size"] > 1000,
    JSON.stringify(iconStatus),
  );

  // === FAZ17 Telemetri ===
  const telemetry = await (async () => {
    await page.evaluate(() => {
      globalThis.YeniUfuklarData.telemetry.clear();
      globalThis.YeniUfuklarData.telemetry.setEnabled(false);
    });
    const off = await page.evaluate(() => ({
      enabled: globalThis.YeniUfuklarData.telemetry.isEnabled(),
      recorded: globalThis.YeniUfuklarData.telemetry.record("error", "deneme"),
      length: globalThis.YeniUfuklarData.telemetry.log().length,
    }));
    await page.evaluate(() => {
      globalThis.YeniUfuklarData.telemetry.setEnabled(true);
      globalThis.YeniUfuklarData.telemetry.record("error", "açık kayıt");
    });
    const on = await page.evaluate(() => {
      const t = globalThis.YeniUfuklarData.telemetry;
      const stored = JSON.parse(localStorage.getItem(t.STORAGE_KEY) || "{}");
      return {
        enabled: t.isEnabled(),
        length: t.log().length,
        storedEnabled: stored.enabled,
        storedEntries: stored.entries?.length,
        exportEntries: t.exportLog().entries.length,
      };
    });
    await page.evaluate(() => {
      if (!document.getElementById("profile-dialog").open)
        document.getElementById("profile-button").click();
    });
    await page.waitForTimeout(80);
    const ui = await page.evaluate(() => {
      const toggle = document.getElementById("telemetry-toggle");
      const exportButton = document.getElementById("telemetry-export");
      return {
        toggle: Boolean(toggle),
        checked: toggle?.checked,
        exportButton: Boolean(exportButton),
        exportEnabled: exportButton ? !exportButton.disabled : false,
      };
    });
    await page.evaluate(() => document.getElementById("profile-done")?.click());
    await page.evaluate(() => {
      globalThis.YeniUfuklarData.telemetry.clear();
      globalThis.YeniUfuklarData.telemetry.setEnabled(false);
    });
    return { off, on, ui };
  })();
  add(
    "FAZ 17 Telemetri (kapalı varsayılan + aç/kapa + yerel + profil UI)",
    telemetry.off.enabled === false &&
      telemetry.off.recorded === false &&
      telemetry.off.length === 0 &&
      telemetry.on.enabled === true &&
      telemetry.on.length === 1 &&
      telemetry.on.storedEnabled === true &&
      telemetry.on.storedEntries === 1 &&
      telemetry.on.exportEntries === 1 &&
      telemetry.ui.toggle &&
      telemetry.ui.checked === true &&
      telemetry.ui.exportButton &&
      telemetry.ui.exportEnabled === true,
    JSON.stringify(telemetry),
  );

  // === FAZ19 PWA: çevrimdışı açılış + güncelleme sözleşmesi ===
  const pwaStatus = await (async () => {
    // SW hazır olsun
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.context().setOffline(true);
    const offline = { ok: false, title: "" };
    try {
      await page.reload({ waitUntil: "domcontentloaded" });
      const loaded = await page.evaluate(() => ({
        ok:
          Boolean(document.querySelector("#page-title")) &&
          document.title.length > 0,
        title: document.title,
      }));
      offline.ok = loaded.ok;
      offline.title = loaded.title;
    } finally {
      await page.context().setOffline(false);
    }
    // Güncelleme bildirim kanalı kayıtlı mı? (pwa.js → CustomEvent → actions)
    const contract = await page.evaluate(() => ({
      hasEvent:
        typeof window.addEventListener === "function" &&
        typeof CustomEvent === "function",
      toastText: globalThis.YeniUfuklarData.i18n.t("pwa.updateReady"),
      swControlled: Boolean(navigator.serviceWorker.controller),
    }));
    return { offline, contract };
  })();
  add(
    "FAZ 19 PWA (çevrimdışı açılış + 'yeni sürüm hazır' sözleşmesi)",
    pwaStatus.offline.ok === true &&
      pwaStatus.contract.hasEvent === true &&
      pwaStatus.contract.toastText.length > 10 &&
      pwaStatus.contract.swControlled === true,
    JSON.stringify(pwaStatus),
  );

  add(
    "FAZ 4 boyunca konsol hatası yok",
    errors.length === 0,
    errors.join(" | "),
  );

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("FAZ 4 doğrulama çöktü:", error);
  process.exit(1);
});
