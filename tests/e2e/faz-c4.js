"use strict";

// FAZ C4 — Savaş / Barış simülasyonu e2e kontrolü:
// savaş öncesi istihbarat dialogu, savaş ilanı, harita vurgusu, günlük savaş
// turu (kayıp·maliyet·moral·lojistik·cephe), barış şartları (tazminat·toprak·
// esir·toparlanma), otomatik asker devralmama, eski kayıt geçişi, konsol.
//
// Çalıştırma: node tests/e2e/faz-c4.js   (sunucu 8080 açıkken)

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(400);

  // ---- 1/12 Kurulum ----
  const init = await page.evaluate(() => {
    const war = globalThis.YeniUfuklarData.war;
    return {
      hasApi: Boolean(war && typeof war.declareWar === "function"),
      isArray: Array.isArray(state.wars),
      recovery: typeof state.warRecovery,
      money: state.money,
      iso: war.isoFor(state.countryId),
      existing: state.wars.length,
    };
  });
  add(
    "Savaş API'si yüklü ve state.wars hazır",
    init.hasApi &&
      init.isArray &&
      init.recovery === "object" &&
      init.iso === "TUR",
    JSON.stringify(init),
  );

  // Diplomasi sekmesine geç (masada sekmeler gizli — JS click, ozellikler.js ile aynı)
  await page.evaluate(() =>
    document.querySelector('.side-tab[data-tab="diplomasi"]').click(),
  );
  await page.waitForTimeout(200);

  // ---- 2/12 Diplomasi kartında savaş butonu ----
  const btn = await page.evaluate(() => {
    const el = document.querySelector(
      '[data-diplomacy="abd"][data-action="declare-war"]',
    );
    return {
      exists: Boolean(el),
      text: el ? el.textContent.trim() : "",
      disabled: el ? el.disabled : null,
    };
  });
  add(
    "Diplomasi kartında Savaş butonu var",
    btn.exists && !btn.disabled && /Savaş/.test(btn.text),
    JSON.stringify(btn),
  );

  // ---- 3/12 İstihbarat dialogu ----
  await page.evaluate(() =>
    document
      .querySelector('[data-diplomacy="abd"][data-action="declare-war"]')
      .click(),
  );
  await page.waitForTimeout(250);
  const intel = await page.evaluate(() => {
    const d = document.getElementById("war-intel-dialog");
    const grid = document.getElementById("war-intel-grid");
    const rows = grid
      ? [...grid.querySelectorAll("dt")].map((n) => n.textContent)
      : [];
    const vals = grid
      ? [...grid.querySelectorAll("dd")].map((n) => n.textContent)
      : [];
    return {
      open: Boolean(d && d.open),
      title: document.getElementById("war-intel-title")?.textContent || "",
      rows,
      vals,
      confirmDisabled: document.getElementById("war-intel-confirm")?.disabled,
      note: document.getElementById("war-intel-note")?.textContent || "",
    };
  });
  const rowText = intel.rows.join("|");
  add(
    "İstihbarat dialogu açılıyor ve dolu",
    intel.open &&
      intel.title.includes("ABD") &&
      intel.title.startsWith("🇺🇸") &&
      /Tahmini kuvvet/.test(rowText) &&
      /Güven/.test(rowText) &&
      /Kazanma şansı/.test(rowText) &&
      /Risk/.test(rowText) &&
      intel.vals.length >= 6,
    `${intel.title} · ${intel.rows.join(", ")}`,
  );
  // 0.0.0-a14 — seferberlik, müttefik ve %31 için asker satırı (Ö1).
  add(
    "İstihbarat penceresi seferberlikli şansı ve %31 için askeri yazar",
    /Hazırlıkla/.test(rowText) &&
      intel.vals.some((v) => /seferberlikle %\d+/.test(v)) &&
      intel.vals.some((v) => /%31 için \+[\d.]+ asker|güç eşit/.test(v)),
    intel.vals.join(" / "),
  );
  add(
    "İstihbarat raporunda sayısal değerler var",
    intel.vals.some((v) => /\d/.test(v)) && intel.confirmDisabled === false,
    intel.vals.join(" / "),
  );

  // ---- 4/12 Savaş ilanı ----
  const declared = await page.evaluate(() => {
    const before = { money: state.money };
    const rel = state.diplomacy.find((e) => e.countryId === "abd");
    const relBefore = rel.relation;
    document.getElementById("war-intel-confirm")?.click();
    const war = state.wars[0] || null;
    return {
      before,
      after: { money: state.money },
      relBefore,
      relAfter: rel.relation,
      wars: state.wars.length,
      phase: war && war.phase,
      front: war && war.front,
      sides: war ? Object.keys(war.sides) : [],
      dialogStillOpen: document.getElementById("war-intel-dialog")?.open,
      panelText:
        document.getElementById("war-list")?.textContent.slice(0, 80) || "",
    };
  });
  add(
    "Savaş ilanı maliyeti ve ilişki düşüşü uygulanıyor",
    declared.wars === 1 &&
      declared.after.money < declared.before.money &&
      declared.relAfter < declared.relBefore &&
      declared.phase === "active" &&
      declared.sides.length === 2,
    JSON.stringify(declared),
  );
  add(
    "Savaş ilanından sonra dialog kapanıyor ve cephe paneli doluyor",
    declared.dialogStillOpen === false &&
      /vs/.test(declared.panelText) &&
      declared.panelText.length > 20,
    declared.panelText,
  );

  // ---- 5/12 Harita vurgusu ----
  const map = await page.evaluate(() => {
    const warPaths = [...document.querySelectorAll("path.wc.war")].map(
      (p) => p.dataset.iso,
    );
    return { warPaths };
  });
  add(
    "Haritada savaş ülkeleri vurgulanıyor",
    map.warPaths.includes("TUR") && map.warPaths.includes("USA"),
    JSON.stringify(map.warPaths),
  );

  // ---- 6/12 Günlük savaş turu ----
  const daily = await page.evaluate(() => {
    const war = state.wars[0];
    const me = war.sides.TUR;
    const foe = war.sides.USA;
    const before = {
      day: state.day,
      money: state.money,
      meCas: me.casualties,
      foeCas: foe.casualties,
      meMorale: me.morale,
      meLogi: me.logistics,
      front: war.front,
      spent: me.spent || 0,
    };
    // 0.52.0 — rakip ilk 14 gün barışa yanaşmaz.
    for (let i = 0; i < 14; i++) advanceDay();
    return {
      before,
      after: {
        money: state.money,
        meCas: me.casualties,
        foeCas: foe.casualties,
        meMorale: me.morale,
        meLogi: me.logistics,
        front: war.front,
        spent: me.spent || 0,
        day: state.day,
      },
      troops: me.ground + me.air + me.navy,
      logLines: war.log.length,
    };
  });
  // Not: günlük gelir savaş giderinden büyük olabilir; bu yüzden doğrudan
  // savaş harcamasının birikip birikmediği ölçülür (unit testi izole düşüşü
  // ayrıca doğrular).
  add(
    "Gün akışında savaş harcaması birikiyor",
    daily.after.spent > daily.before.spent &&
      daily.after.day > daily.before.day &&
      Number.isFinite(daily.after.money) &&
      daily.after.money >= 0,
    `gün ${daily.before.day}→${daily.after.day} · harcanan ${daily.before.spent}→${daily.after.spent.toFixed(1)} · hazine ${daily.after.money.toFixed(1)}`,
  );
  add(
    "Kayıp, moral, lojistik ve cephe hareket ediyor",
    daily.after.meCas > daily.before.meCas &&
      daily.after.foeCas > daily.before.foeCas &&
      daily.after.meMorale !== daily.before.meMorale &&
      daily.after.meLogi !== daily.before.meLogi &&
      daily.after.front !== daily.before.front &&
      daily.troops > 0,
    `kayıp ${daily.before.meCas}→${daily.after.meCas} / ${daily.before.foeCas}→${daily.after.foeCas}; moral ${Math.round(daily.before.meMorale)}→${Math.round(daily.after.meMorale)}; lojistik ${Math.round(daily.before.meLogi)}→${Math.round(daily.after.meLogi)}; cephe ${Math.round(daily.before.front)}→${Math.round(daily.after.front)}`,
  );

  // ---- 7/12 Uluslararası tepki ----
  const reaction = await page.evaluate(() => {
    const de = state.diplomacy.find((e) => e.countryId === "almanya");
    return { relation: de.relation, warReaction: state.wars[0].reaction };
  });
  add(
    "Uluslararası tepki birikiyor ve tarafsız ilişki eriyor",
    reaction.warReaction > 0 && reaction.relation < 45,
    JSON.stringify(reaction),
  );

  // ---- 8/12 Barış dialogu ----
  const peaceOpen = await page.evaluate(() => {
    document.querySelector('[data-war-action="peace"][data-war-id]')?.click();
    const d = document.getElementById("peace-dialog");
    return {
      open: Boolean(d && d.open),
      title: document.getElementById("peace-title")?.textContent || "",
      rep: document.getElementById("peace-reparations")?.value,
      maxRep: document.getElementById("peace-max-rep")?.textContent || "",
      recovery: document.getElementById("peace-recovery")?.value,
      pow: document.getElementById("peace-pow")?.checked,
      territoryCount: document.querySelectorAll(".peace-terr").length,
      note: document.getElementById("peace-note")?.textContent || "",
      noTroop:
        d?.querySelector(".choice-note")?.textContent?.slice(0, 40) || "",
    };
  });
  add(
    "Barış dialogu şartlarla açılıyor",
    peaceOpen.open &&
      peaceOpen.title.includes("×") &&
      Number(peaceOpen.rep) >= 0 &&
      peaceOpen.recovery === "30" &&
      peaceOpen.pow === true &&
      /esir/i.test(peaceOpen.note) &&
      peaceOpen.territoryCount >= 0,
    JSON.stringify(peaceOpen),
  );

  // ---- 9/12 Barış imzalanıyor ----
  const peaceDone = await page.evaluate(() => {
    const war = state.wars[0];
    const milBefore = {
      ground: state.military.ground,
      air: state.military.air,
      navy: state.military.navy,
      active: state.military.active,
      tanks: state.military.tanks,
    };
    const foeBefore = {
      ground: war.sides.USA.ground,
      air: war.sides.USA.air,
      navy: war.sides.USA.navy,
      active: war.sides.USA.ground + war.sides.USA.air + war.sides.USA.navy,
    };
    const moneyBefore = state.money;
    document.getElementById("peace-confirm")?.click();
    return {
      milBefore,
      foeBefore,
      milAfter: {
        ground: state.military.ground,
        air: state.military.air,
        navy: state.military.navy,
        active: state.military.active,
        tanks: state.military.tanks,
      },
      foeAfter: {
        ground: war.sides.USA.ground,
        air: war.sides.USA.air,
        navy: war.sides.USA.navy,
        active: war.sides.USA.ground + war.sides.USA.air + war.sides.USA.navy,
      },
      moneyBefore,
      moneyAfter: state.money,
      phase: war.phase,
      result: war.result,
      terms: war.terms,
      armyLost: war.report?.armyLost ?? null,
      recoveryTUR: state.warRecovery.TUR || null,
      recoveryUSA: state.warRecovery.USA || null,
      dialogOpen: document.getElementById("peace-dialog")?.open,
      activeWars: globalThis.YeniUfuklarData.war.activeWars(state).length,
      inRecovery: globalThis.YeniUfuklarData.war.inRecovery(state),
      day: state.day,
    };
  });
  add(
    "Barış phase/result/terms kaydediliyor ve toparlanma başlıyor",
    peaceDone.phase === "ended" &&
      peaceDone.result === "peace" &&
      peaceDone.terms &&
      peaceDone.recoveryTUR > peaceDone.day &&
      peaceDone.recoveryUSA > peaceDone.day &&
      peaceDone.activeWars === 0 &&
      peaceDone.inRecovery === true &&
      peaceDone.dialogOpen === false,
    JSON.stringify({
      phase: peaceDone.phase,
      result: peaceDone.result,
      rec: peaceDone.recoveryTUR,
      active: peaceDone.activeWars,
    }),
  );
  // 0.0.0-a14 — barışta cephedeki kayıplar ordudan düşer (madde 6); asker
  // devralma yine yok: ordu büyümez, yalnız kendi kaybı kadar azalır, rakibin
  // cephe kaydı değişmez, teçhizat aynı kalır.
  const lostSum = peaceDone.armyLost
    ? peaceDone.armyLost.ground +
      peaceDone.armyLost.air +
      peaceDone.armyLost.navy
    : 0;
  add(
    "Otomatik asker devralma YOK (ordu yalnız kendi kaybı kadar azalır)",
    peaceDone.milAfter.active <= peaceDone.milBefore.active &&
      Math.abs(
        peaceDone.milBefore.active - peaceDone.milAfter.active - lostSum,
      ) <= 3 &&
      peaceDone.milAfter.tanks === peaceDone.milBefore.tanks &&
      JSON.stringify(peaceDone.foeBefore) ===
        JSON.stringify(peaceDone.foeAfter),
    `oyuncu ${peaceDone.milBefore.active}→${peaceDone.milAfter.active} (kayıp ${lostSum}) · rakip ${peaceDone.foeBefore.active}→${peaceDone.foeAfter.active}`,
  );
  add(
    "Harita savaş vurgusu barıştan sonra kalkıyor",
    (await page.evaluate(
      () => document.querySelectorAll("path.wc.war").length,
    )) === 0,
    "war sınıfı kalmadı",
  );

  // ---- 10/12 Eski kayıt geçişi ----
  const legacy = await page.evaluate(() => {
    const api = globalThis.YeniUfuklarData.war;
    // 1. aşama: enerji kalktığı için engel artık yalnız hazine (290 birim).
    const old = { day: 7, countryId: "turkiye", money: 100 };
    api.normalizeState(old);
    // Eski kayıtta savaş alanı yok → savaş başlatılamaz ama oyun çalışır.
    const res = api.declareWar(old, "abd", Math.random, old.day, {
      approved: true,
    });
    return {
      wars: Array.isArray(old.wars),
      recovery: typeof old.warRecovery,
      declareBlocked: res.ok === false,
      error: res.error,
    };
  });
  add(
    "Eski kayıt (wars alanı yok) bozulmadan tamamlanıyor",
    legacy.wars && legacy.recovery === "object" && legacy.declareBlocked,
    JSON.stringify(legacy),
  );

  // ---- 11/12 Uzun koşu ----
  const longRun = await page.evaluate(() => {
    // Yeni savaş aç ve60 gün sürdür — değerler sınırlı kalmalı.
    const war = globalThis.YeniUfuklarData.war;
    const rel = state.diplomacy.find((e) => e.countryId === "almanya");
    rel.relation = 60;
    state.money = 9000;
    const res = war.declareWar(state, "almanya", Math.random, state.day, {
      approved: true, // FAZ C6: izinsiz savaş ilanı reddedilir
    });
    if (!res.ok) return { error: res.error };
    // 0.55.0 — savaşın talihi rastgele; kararlılık ölçümü talihsiz koşar.
    res.war.luck = 1;
    for (let i = 0; i < 60; i++) advanceDay();
    const w = state.wars.find((x) => x.phase === "active");
    if (!w)
      return {
        ended: true,
        wars: state.wars.length,
        last: (({ result, winner, endedDay, startDay, front }) => ({
          result,
          winner,
          endedDay,
          startDay,
          front,
        }))(state.wars.at(-1)),
      };
    const sides = Object.values(w.sides);
    return {
      ended: false,
      day: state.day,
      front: w.front,
      sides: sides.map((s) => ({
        morale: Math.round(s.morale),
        logi: Math.round(s.logistics),
        troops: s.ground + s.air + s.navy,
        cas: s.casualties,
      })),
      money: state.money,
      inRecovery: war.inRecovery(state),
      logLines: w.log.length,
    };
  });
  add(
    "60 günlük savaş koşusu kararlı (sınırlar korunuyor)",
    // 0.55.0 — denk güçlerde savaş 60 günden önce teslimiyetle bitebilir;
    // o zaman da sonuç ve cephe geçerli olmalı.
    (longRun.ended === true &&
      ["surrender", "peace"].includes(longRun.last?.result) &&
      longRun.last.front >= 0 &&
      longRun.last.front <= 100) ||
      (longRun.ended === false &&
        longRun.front >= 0 &&
        longRun.front <= 100 &&
        longRun.sides.every(
          (s) =>
            s.morale >= 0 &&
            s.morale <= 100 &&
            s.logi >= 0 &&
            s.logi <= 100 &&
            s.troops >= 0 &&
            s.cas >= 0,
        ) &&
        longRun.money >= 0),
    JSON.stringify(longRun),
  );

  // ---- 12/12 Konsol ----
  add(
    "Konsol hatası yok",
    errors.length === 0,
    errors.slice(0, 3).join(" | ") || "temiz",
  );

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
