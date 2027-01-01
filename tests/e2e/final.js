"use strict";

// FİNAL KONTROL — Tüm fazlar bittikten sonra bütünsel doğrulama:
// tam akış, güvenlik (bozuk kayıt), UI/UX tutarlılığı, erişilebilirlik,
// performans metrikleri ve veri bütünlüğü.

const fs = require("node:fs");
const path = require("node:path");
const { openGame, report } = require("./harness");

const fixtureSaveRaw = fs.readFileSync(
  path.join(__dirname, "../fixtures/save-v1.json"),
  "utf8",
);

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  // ---- Tam akış: seç → başlat → yatırım → araştırma → diplomasi → olay → kayıt → yükle ----
  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(120);

  const flow = await page.evaluate(async () => {
    const log = [];
    // Yatırım
    state.money = 5000;
    render();
    document.querySelector('.project-card[data-project="industry"]').click();
    log.push(`yatırım:${state.industry}`);
    // Araştırma
    state.science = 200;
    render();
    document.querySelector('[data-research="logistics"]').click();
    log.push(`araştırma:${state.researched.length}`);
    // Diplomasi (ticaret)
    const tradeTarget = state.diplomacy.find((d) => !d.trade);
    conductDiplomacy(tradeTarget.countryId, "trade");
    log.push(`ticaret:${state.diplomacy.filter((d) => d.trade).length}`);
    // Politika değişimi
    elements.taxPolicy.value = "growth";
    elements.taxPolicy.dispatchEvent(new Event("change"));
    log.push(`politika:${state.taxPolicy}`);
    // Kaydet
    await persistGame(true);
    log.push(`kayıt:${document.querySelector("#save-indicator").textContent}`);
    return log;
  });
  add(
    "Tam akış adımları çalışıyor",
    flow.length === 5 && flow[3] === "politika:growth",
    flow.join(" | "),
  );

  const loaded = await page.evaluate(async () => {
    const dayBefore = state.day;
    await loadGame();
    return {
      day: state.day,
      dayBefore,
      industry: state.industry,
      researched: state.researched.length,
      trades: state.diplomacy.filter((d) => d.trade).length,
      taxPolicy: state.taxPolicy,
    };
  });
  add(
    "Kayıt→yükleme veri bütünlüğünü koruyor",
    loaded.researched >= 1 &&
      loaded.trades >= 1 &&
      loaded.taxPolicy === "growth",
    JSON.stringify(loaded),
  );

  // ---- Güvenlik: bozuk/elle değiştirilmiş kayıt reddedilmeli ----
  const tamper = await page.evaluate(async () => {
    const raw = localStorage.getItem("yeni-ufuklar-save-v1-slot-1");
    const backupRaw = localStorage.getItem("yeni-ufuklar-save-v1-slot-auto");
    const autoState = JSON.parse(backupRaw).state;
    const saved = JSON.parse(raw);
    saved.state.money = 999999999;
    saved.state.countryId = "abd";
    localStorage.setItem("yeni-ufuklar-save-v1-slot-1", JSON.stringify(saved));
    await loadGame();
    const after = {
      day: state.day,
      money: state.money,
      country: state.countryId,
      // Yedekten yüklendi mi: durum yedek kaydıyla eşleşmeli.
      fromBackup:
        state.money === autoState.money &&
        state.countryId === autoState.countryId,
      tampered: state.money === 999999999,
    };
    const toast = document.querySelector("#toast").textContent;
    // Temiz kayıt geri yükle
    localStorage.setItem("yeni-ufuklar-save-v1-slot-1", raw);
    await loadGame();
    return { autoState, after, toast, restored: state.countryId };
  });
  add(
    "Bozuk/ele geçirilmiş kayıt reddedilip yedek kayda düşüyor",
    tamper.after.tampered === false &&
      tamper.after.fromBackup &&
      tamper.after.country === tamper.autoState.countryId &&
      /uyumsuz|bozuk|okunamadı|yedek/i.test(tamper.toast),
    JSON.stringify(tamper),
  );
  add(
    "Temiz kayıt geri yüklenebiliyor",
    tamper.restored === "turkiye",
    JSON.stringify(tamper),
  );

  // ---- Eski kayıt (v1) ve imzasız modern kayıt ----
  const legacyFlow = await page.evaluate(async (fixtureRaw) => {
    const preRaw = localStorage.getItem("yeni-ufuklar-save-v1-slot-1");
    // a) Eski (imzasız, modesuz) kayıt → sonsuz modda yüklenir + imzalanır
    //    (challenge modu kaldırıldı; eski kayıtlar sonsuz oyuna geçer)
    localStorage.setItem("yeni-ufuklar-save-v1-slot-1", fixtureRaw);
    await loadGame();
    const legacySaved = JSON.parse(
      localStorage.getItem("yeni-ufuklar-save-v1-slot-1"),
    );
    const legacy = {
      mode: state.mode,
      day: state.day,
      signed: typeof legacySaved.checksum === "string",
    };
    // b) İmzasız modern kayıt (checksum silindi) → reddedilir, auto'ya düşer
    const stripped = { ...legacySaved };
    delete stripped.checksum;
    localStorage.setItem(
      "yeni-ufuklar-save-v1-slot-1",
      JSON.stringify(stripped),
    );
    const moneyBeforeFallback = state.money;
    const backupBefore = JSON.parse(
      localStorage.getItem("yeni-ufuklar-save-v1-slot-auto"),
    ).state;
    await loadGame();
    const unsigned = {
      toast: document.querySelector("#toast").textContent,
      moneyKept: state.money === moneyBeforeFallback,
      fromBackup:
        state.money === backupBefore.money && state.day === backupBefore.day,
    };
    // c) Orijinal kayda dön
    localStorage.setItem("yeni-ufuklar-save-v1-slot-1", preRaw);
    await loadGame();
    return {
      legacy,
      unsigned,
      restored: state.countryId,
      preCountry: JSON.parse(preRaw).state.countryId,
    };
  }, fixtureSaveRaw);
  add(
    "Eski kayıt sonsuz modda yüklenip yeniden imzalanıyor",
    legacyFlow.legacy.mode === "endless" &&
      legacyFlow.legacy.signed === true &&
      legacyFlow.legacy.day >= 1,
    JSON.stringify(legacyFlow.legacy),
  );
  add(
    "İmzasız modern kayıt reddedilip yedek kayda düşüyor",
    legacyFlow.unsigned.moneyKept === true &&
      legacyFlow.unsigned.fromBackup &&
      /bozuk|doğrulanamadı|yedek/i.test(legacyFlow.unsigned.toast),
    JSON.stringify(legacyFlow.unsigned),
  );
  add(
    "Eski kayıt geri dönüşünde orijinal oyun korunuyor",
    legacyFlow.restored === legacyFlow.preCountry,
    JSON.stringify({
      restored: legacyFlow.restored,
      preCountry: legacyFlow.preCountry,
    }),
  );

  // ---- UI/UX tutarlılığı ----
  const ui = await page.evaluate(async () => {
    const visible = (sel) => {
      const el = document.querySelector(sel);
      return Boolean(el) && el.offsetParent !== null;
    };
    // Yeni masaüstü düzeninde aynı anda yalnızca açık grup görünür.
    // Yedi grup (Harita ilk) sırayla açılıp o gruba ait panellerin göründüğü doğrulanır.
    const groupAudit = {};
    let historyVisible = false;
    for (const btn of document.querySelectorAll(".side-tab")) {
      if (!btn.classList.contains("active")) btn.click();
      const active = btn.dataset.tab;
      const shown = [...document.querySelectorAll(".stage > [data-group]")]
        .filter((panel) => panel.id !== "tutorial-panel")
        .filter((panel) => panel.offsetParent !== null);
      groupAudit[active] =
        shown.length > 0 &&
        shown.every((panel) => panel.dataset.group === active);
      if (active === "ekonomi") {
        historyVisible = Boolean(
          document.querySelector(".history-panel")?.offsetParent !== null,
        );
      }
    }
    // Gruplar gezildikten sonra varsayılan gruba dön.
    document.querySelector('.side-tab[data-tab="ekonomi"]')?.click();
    // 0.24.0 — haber akışı yalnız Harita'da görünür.
    const newsHiddenOffMap = !visible(".news-column");
    document.querySelector('.side-tab[data-tab="harita"]')?.click();
    const newsOnMap = visible(".news-column");
    const panelsInDom = [
      ".history-panel",
      ".advisor-panel",
      ".achievements-panel",
      ".military-panel",
      ".news-card",
      "#war-panel",
    ].every((sel) => document.querySelector(sel) !== null);

    // Araçlar menüsü (Madde6): mute düğmesi ölçüm sırasında açılır.
    const toolsBtn = document.getElementById("tools-button");
    const toolsWasOpen =
      Boolean(toolsBtn) && !document.getElementById("tools-panel").hidden;
    if (toolsBtn && !toolsWasOpen) toolsBtn.click();

    return {
      version: document.querySelector(".side-footer b").textContent,
      shortcutHint: visible(".shortcut-hint"),
      newsHiddenOffMap,
      newsOnMap,
      panelsInDom,
      allGroupsOk:
        Object.keys(groupAudit).length === 7 &&
        Object.values(groupAudit).every(Boolean),
      historyPanel: historyVisible,
      muteVisible: visible("#mute-button"),
      saveVisible: visible("#save-button"),
      speedVisible: visible("#speed-select"),
      toolsWasOpen,
      title: document.querySelector("#page-title").textContent,
      dialogsHaveLabel: ["setup-dialog", "event-dialog", "result-dialog"].every(
        (id) => {
          const dialog = document.querySelector(`#${id}`);
          const labelId = dialog.getAttribute("aria-labelledby");
          return Boolean(labelId && document.getElementById(labelId));
        },
      ),
      liveRegions: document.querySelectorAll("[aria-live]").length,
    };
  });
  const pkgVersion = require("../../package.json").version;
  add(
    `Sürüm rozeti güncel (${pkgVersion})`,
    ui.version === pkgVersion,
    ui.version,
  );
  add(
    "Yedi grup açıldığında kendi panelleri görünür (kısayol + paneller DOM'da)",
    ui.shortcutHint === true &&
      ui.panelsInDom === true &&
      ui.allGroupsOk === true &&
      ui.historyPanel === true,
    JSON.stringify(ui),
  );
  add(
    "Haber akışı yalnız Harita sekmesinde görünür",
    ui.newsHiddenOffMap === true && ui.newsOnMap === true,
    JSON.stringify({ off: ui.newsHiddenOffMap, on: ui.newsOnMap }),
  );
  add(
    "HUD kontrolleri görünür (ses, kayıt, hız)",
    ui.muteVisible && ui.saveVisible && ui.speedVisible,
  );
  add(
    "Diğerlendirme etiketleri eksiksiz (aria-labelledby)",
    ui.dialogsHaveLabel === true,
  );
  add(
    "Canlı bölge (aria-live) tanımlı",
    ui.liveRegions >= 3,
    `=${ui.liveRegions}`,
  );

  // ---- Erişilebilirlik: klavye odak ve atlama bağlantısı ----
  const a11y = await page.evaluate(() => ({
    skipLink: Boolean(document.querySelector(".skip-link")),
    pauseLabel: document
      .querySelector("#pause-button")
      .getAttribute("aria-label"),
    muteLabel: document
      .querySelector("#mute-button")
      .getAttribute("aria-label"),
    focusOutline: getComputedStyle(document.documentElement)
      .getPropertyValue("--green")
      .trim(),
  }));
  add(
    "Atlama bağlantısı ve etiketli düğmeler mevcut",
    a11y.skipLink && Boolean(a11y.pauseLabel) && Boolean(a11y.muteLabel),
    JSON.stringify(a11y),
  );

  // ---- Performans metrikleri ----
  const perf = await page.evaluate(() => {
    const samples = [];
    for (let i = 0; i < 50; i += 1) {
      const t0 = performance.now();
      render();
      samples.push(performance.now() - t0);
    }
    samples.sort((a, b) => a - b);
    const saveRaw = JSON.stringify({ version: 1, state, events, speed: "1" });
    const nav = performance.getEntriesByType("navigation")[0] || {};
    return {
      renderMedianMs: Number(samples[25].toFixed(2)),
      renderMaxMs: Number(samples[49].toFixed(2)),
      saveBytes: saveRaw.length,
      domNodes: document.querySelectorAll("*").length,
      loadMs: Math.round(nav.domContentLoadedEventEnd || 0),
    };
  });
  add(
    "Render hızlı (median < 16ms)",
    perf.renderMedianMs < 16,
    JSON.stringify(perf),
  );
  add(
    "Kayıt boyutu sınır altında (<256KB)",
    perf.saveBytes < 256000,
    `${perf.saveBytes} bayt`,
  );
  add(
    // 0.7.0: Ekonomi grubuna merkez bankası, ürün ticareti ve piyasalar
    // panelleri eklendi; bütçe 2000'den 2050'ye çıktı.
    // 0.15.0: her diplomasi kartına sabotaj düğmesi eklendi (5 düğme) ve
    // sonraki küçük eklemelere pay bırakmak için bütçe 2100'e çıktı.
    // 0.72.0: kişisel hedef listesine iki ekonomi hedefi eklendi (2 seçenek);
    // 0.68–0.70'te istikrar defteri ve Kopyala düğmesi gerektiğinde
    // kurulacak biçimde yazılıp bütçe korunmuştu. Bütçe 2150'ye çıktı.
    "DOM makul boyutta (<2150 düğüm)",
    perf.domNodes < 2150,
    `=${perf.domNodes}`,
  );
  // 0.0.0-a26 — Y9: bütçe Devlet sekmesinde Toplum kartı açıkken (Çalışma
  // Bakanlığı önerisiyle) de tutar. Eskiden yalnız Harita'da ölçülüyordu;
  // Toplum kartı açık telefonda sayfa 2.187 düğümdü.
  const domSociety = await page.evaluate(async () => {
    document.querySelector('.side-tab[data-tab="devlet"]')?.click();
    document.getElementById("society-panel")?.classList.remove("is-collapsed");
    const before = state.society.proposal;
    state.society.proposal = {
      id: "cocuk",
      day: state.day,
      until: state.day + 20,
    };
    const body = document.getElementById("society-body");
    if (body) delete body.dataset.signature;
    render();
    await new Promise((r) => setTimeout(r, 100));
    const out = {
      nodes: document.querySelectorAll("*").length,
      society: document.querySelectorAll("#society-body *").length,
      proposal: Boolean(
        document.querySelector('#society-body [data-soc="approve"]'),
      ),
    };
    state.society.proposal = before;
    if (body) delete body.dataset.signature;
    document.querySelector('.side-tab[data-tab="harita"]')?.click();
    render();
    return out;
  });
  add(
    "DOM Devlet'te Toplum kartı açıkken de makul (<2150 düğüm)",
    domSociety.nodes < 2150 && domSociety.society > 20 && domSociety.proposal,
    JSON.stringify(domSociety),
  );
  add(
    "Sayfa hızlı yükleniyor (<1500ms)",
    perf.loadMs < 1500,
    `${perf.loadMs}ms`,
  );

  // ---- Veri bütünlüğü ----
  const integrity = await page.evaluate(() => ({
    countries: globalThis.YeniUfuklarData.countries.length,
    events: globalThis.YeniUfuklarData.randomEvents.length,
    research: globalThis.YeniUfuklarData.researchTopics.length,
    achievements: globalThis.YeniUfuklarData.achievements.length,
    leaderboardRows: document.querySelectorAll(".leader-row").length,
    diplomacyCards: document.querySelectorAll(".diplomacy-card").length,
    saveValid: globalThis.YeniUfuklarData.validateSave(
      JSON.parse(localStorage.getItem("yeni-ufuklar-save-v1-slot-1")),
    ),
  }));
  add(
    // 0.94.0 — +3 Yapay zekâ çağı konusu.
    "İçerik sayıları tutarlı (6/80/21/40)",
    integrity.countries === 6 &&
      integrity.events === 80 &&
      integrity.research === 21 &&
      integrity.achievements === 40,
    JSON.stringify(integrity),
  );
  add(
    "Sıralama tablosu yok, diplomaside 5 ülke kartı var",
    integrity.leaderboardRows === 0 && integrity.diplomacyCards === 5,
    `sıra=${integrity.leaderboardRows}, kart=${integrity.diplomacyCards}`,
  );
  add("Kayıt dosyası doğrulamadan geçiyor", integrity.saveValid === true);

  add(
    "FİNAL boyunca konsol hatası yok",
    errors.length === 0,
    errors.join(" | "),
  );

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("FİNAL kontrol çöktü:", error);
  process.exit(1);
});
