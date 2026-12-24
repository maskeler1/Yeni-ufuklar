"use strict";

// FAZ C8 — İsyan / Protesto e2e kontrolü:
// panel +6 çözüm, gerçekçi sebep, hazine kapısı, çözüm etkisi,
// günlük kötüleşme,7. gün zorunlu sonuç, eski kayıt, konsol temizliği.
//
// Çalıştırma: node tests/e2e/faz-c8.js   (sunucu 8080 açıkken)

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(400);
  await page.evaluate(() =>
    document.querySelector('.side-tab[data-tab="diplomasi"]').click(),
  );
  await page.waitForTimeout(200);

  // ---- 1 API ----
  const init = await page.evaluate(() => {
    const U = globalThis.YeniUfuklarData.unrest;
    return {
      hasApi:
        Boolean(U) &&
        typeof U.advance === "function" &&
        typeof U.tickDaily === "function" &&
        typeof U.resolve === "function",
      types: U?.TYPES?.length ?? 0,
      solutions: U?.SOLUTIONS?.length ?? 0,
      panelHidden: document.getElementById("unrest-panel")?.hidden,
      hasState: Boolean(state.unrest),
    };
  });
  add(
    "İsyan API'si +9 tür +6 çözüm yüklü",
    init.hasApi && init.types === 9 && init.solutions === 6 && init.hasState,
    JSON.stringify(init),
  );

  // ---- 2 Sebebe göre tetik → panel + dialog ----
  const trigger = await page.evaluate(() => {
    const U = globalThis.YeniUfuklarData.unrest;
    // Yalnız ordu memnuniyeti düşük → "guvenlik" türü zorunlu seçilir.
    // Diğer tüm sebep ağırlıklarını0'a çek (rng=0 ilk sıfır-olmayanı seçer).
    state.day = 40; // 0.36.0: huzursuzluk 30. günden sonra
    state.stability = 95;
    state.science = 200;
    state.labs = 5;
    state.food = 200;
    state.money = 10000;
    state.taxRates = { kdv: 5, gelir: 5, kurumlar: 5 };
    state.faith = { ...(state.faith ?? {}), tolerance: 95 };
    state.factions = { sanayiciler: 90, ciftciler: 90, ordu: 5, aydinlar: 90 };
    state.unrest.lastDay = 0;
    const res = U.advance(state, () => 0);
    render();
    const panel = document.getElementById("unrest-panel");
    const body = document.getElementById("unrest-body");
    return {
      kind: res?.kind,
      cause: res?.cause,
      demands: res?.demands,
      severity: res?.severity,
      panelHidden: panel?.hidden,
      bodyText: body?.textContent.replace(/\s+/g, " ").trim() ?? "",
      hasButton: Boolean(body?.querySelector('[data-action="unrest-open"]')),
    };
  });
  add(
    "Tetik: sebebe uygun tür + panel görünür",
    trigger.kind === "guvenlik" &&
      trigger.panelHidden === false &&
      trigger.hasButton &&
      /memnuniyet/.test(trigger.cause) &&
      trigger.bodyText.includes("5"),
    JSON.stringify({ ...trigger, cause: trigger.cause?.slice(0, 70) }),
  );

  // ---- 3 Dialog:6 çözüm + gerçekçi sebep ----
  const dialog = await page.evaluate(() => {
    document.querySelector('#unrest-body [data-action="unrest-open"]')?.click();
    const d = document.getElementById("unrest-dialog");
    const options = [
      ...document.querySelectorAll("#unrest-solutions .envoy-option"),
    ].map((o) => ({
      name: o.querySelector(".envoy-main strong")?.textContent ?? "",
      score: o.querySelector(".envoy-score")?.textContent ?? "",
      disabled: o.querySelector("input")?.disabled ?? null,
      checked: o.querySelector("input")?.checked ?? false,
    }));
    return {
      open: Boolean(d?.open),
      title: document.getElementById("unrest-title")?.textContent ?? "",
      target: document.getElementById("unrest-target")?.textContent ?? "",
      note: document.getElementById("unrest-note")?.textContent ?? "",
      confirmDisabled:
        document.getElementById("unrest-confirm")?.disabled ?? null,
      options,
    };
  });
  add(
    "Dialog6 çözüm ve gerçekçi sebep gösteriyor",
    dialog.open &&
      dialog.options.length === 6 &&
      dialog.options.every((o) => o.name.length > 2 && /[-+−]/.test(o.score)) &&
      /Sebep/.test(dialog.target) &&
      /Talep/.test(dialog.target) &&
      /Şiddet/.test(dialog.target),
    `${dialog.options.length} çözüm · ${dialog.target.slice(0, 90)}`,
  );

  // ---- 4 Hazine kapısı: yetersiz parada çözüm seçilemez ----
  const gate = await page.evaluate(() => {
    state.money = 10; // "meet" (220₺) ve "concede" (80₺) karşılanamaz
    openUnrest();
    const options = [
      ...document.querySelectorAll("#unrest-solutions .envoy-option"),
    ].map((o) => ({
      id: o.querySelector("input")?.value,
      disabled: o.querySelector("input")?.disabled ?? null,
      why: o.querySelector(".envoy-why")?.textContent ?? "",
    }));
    return { money: state.money, options };
  });
  add(
    "Yetersiz hazine pahalı çözümleri kapatır",
    gate.options.some(
      (o) => ["meet", "concede"].includes(o.id) && o.disabled === true,
    ) &&
      gate.options.some((o) => o.disabled === false) &&
      gate.options
        .filter((o) => o.disabled)
        .every((o) => /hazine/i.test(o.why)),
    JSON.stringify(gate.options.map((o) => `${o.id}:${o.disabled}`)),
  );

  // ---- 5 Çözüm uygulanır: istikrar, hizip, hazine, panel kapanır ----
  const resolved = await page.evaluate(() => {
    state.money = 5000;
    openUnrest();
    const before = {
      stability: state.stability,
      money: state.money,
      factions: { ...state.factions },
    };
    const pick = document.querySelector(
      '#unrest-solutions input[value="negotiate"]:not([disabled])',
    );
    if (pick) pick.checked = true;
    document.getElementById("unrest-confirm")?.click();
    return {
      before,
      after: {
        stability: state.stability,
        money: state.money,
        factions: { ...state.factions },
      },
      active: state.unrest.active,
      resolvedCount: state.unrest.resolvedCount,
      history: state.unrest.history.length,
      panelHidden: document.getElementById("unrest-panel")?.hidden,
      dialogOpen: document.getElementById("unrest-dialog")?.open,
      events: document.getElementById("event-list")?.textContent ?? "",
    };
  });
  add(
    "Çözüm uygulanır: istikrar/hizip/hazine yansır, panel kapanır",
    resolved.active === null &&
      resolved.resolvedCount === 1 &&
      resolved.history === 1 &&
      resolved.panelHidden === true &&
      resolved.dialogOpen === false &&
      resolved.after.stability !== resolved.before.stability &&
      Object.keys(resolved.before.factions).some(
        (k) => resolved.after.factions[k] !== resolved.before.factions[k],
      ),
    JSON.stringify({
      stab: `${resolved.before.stability}→${resolved.after.stability}`,
      money: `${resolved.before.money}→${resolved.after.money}`,
      count: resolved.resolvedCount,
    }),
  );
  add(
    "Çözüm olaya ve kroniğe yazılıyor",
    /Çözüm|Müzakere|çözüldü|çözüm/i.test(resolved.events),
    resolved.events.replace(/\s+/g, " ").slice(0, 120),
  );

  // ---- 6 Günlük kötüleşme ----
  const escalate = await page.evaluate(() => {
    const U = globalThis.YeniUfuklarData.unrest;
    state.day = 50;
    state.stability = 95;
    state.science = 200;
    state.labs = 5;
    state.food = 200;
    state.money = 10000;
    state.taxRates = { kdv: 5, gelir: 5, kurumlar: 5 };
    state.faith = { ...(state.faith ?? {}), tolerance: 95 };
    state.factions = { sanayiciler: 90, ciftciler: 90, ordu: 5, aydinlar: 90 };
    state.unrest.lastDay = 0;
    U.advance(state, () => 0);
    const before = {
      stability: state.stability,
      aydinlar: state.factions.aydinlar,
      days: state.unrest.active.days,
    };
    const tick = U.tickDaily(state, () => 0.5);
    render();
    return {
      before,
      after: {
        stability: state.stability,
        aydinlar: state.factions.aydinlar,
        days: state.unrest.active.days,
      },
      forced: tick?.forced,
      panelHidden: document.getElementById("unrest-panel")?.hidden,
      bodyText:
        document
          .getElementById("unrest-body")
          ?.textContent.replace(/\s+/g, " ") ?? "",
    };
  });
  add(
    "Günlük çözüm yoksa istikrar ve hizip memnuniyeti düşer",
    escalate.forced === false &&
      escalate.after.stability < escalate.before.stability &&
      escalate.after.aydinlar < escalate.before.aydinlar &&
      escalate.after.days === escalate.before.days + 1 &&
      escalate.panelHidden === false &&
      /Çözülmedi|Kötüleşmeye|1\/7/.test(escalate.bodyText),
    JSON.stringify(escalate).slice(0, 200),
  );

  // ---- 7 Yedinci gün: zorunlu sert sonuç ----
  const forced = await page.evaluate(() => {
    const U = globalThis.YeniUfuklarData.unrest;
    let last = null;
    for (let i = 0; i < U.ESCALATION_DAYS + 2; i++) {
      const tick = U.tickDaily(state, () => 0.5);
      if (!tick) break; // aktif kapanınca tick null döner
      last = tick;
      if (tick.forced) break;
    }
    return {
      forced: last?.forced,
      active: state.unrest.active,
      resolvedCount: state.unrest.resolvedCount,
      history: state.unrest.history.length,
      stability: state.stability,
    };
  });
  add(
    "Yedinci gün zorunlu sonuç: isyan kapanır ve çözüm sayılır",
    forced.forced === true &&
      forced.active === null &&
      forced.resolvedCount >= 2 &&
      forced.history >= 2,
    JSON.stringify(forced),
  );

  // ---- 8 Eski kayıt ----
  const legacy = await page.evaluate(() => {
    const U = globalThis.YeniUfuklarData.unrest;
    const old = { day: 5, countryId: "turkiye", money: 100 };
    U.normalizeState(old);
    const dirty = {
      day: 9,
      unrest: { lastDay: -3, resolvedCount: "x", active: { type: "yok" } },
    };
    U.normalizeState(dirty);
    return {
      hasUnrest: Boolean(old.unrest),
      active: old.unrest.active,
      count: old.unrest.resolvedCount,
      dirtyActive: dirty.unrest.active,
      dirtyLast: dirty.unrest.lastDay,
      canAdvance: typeof U.advance === "function",
    };
  });
  add(
    "Eski kayıt (unrest alanı yok) bozulmadan tamamlanıyor",
    legacy.hasUnrest &&
      legacy.active === null &&
      legacy.count === 0 &&
      legacy.dirtyActive === null &&
      legacy.dirtyLast === 0 &&
      legacy.canAdvance,
    JSON.stringify(legacy),
  );

  // ---- 9 Konsol ----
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
