"use strict";

// FAZ C5 — Casusluk entegrasyonu e2e kontrolü:
// casus gönderme, detaylı rapor (doğruluk · yanlış bilgi · güvenilirlik ·
// tarih · askerî derinlik), C4 savaş istihbaratı köprüsü, başarısızlığın
// diplomatik sonucu, eski kayıt, konsol temizliği.
//
// Çalıştırma: node tests/e2e/faz-c5.js   (sunucu 8080 açıkken)

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  // Gerçek advanceDay akışını çalıştırır ama casus çözümünü deterministik
  // rng ile enjekte eder (Math.random'ı tüm gün boyunca bozmadan).
  const runDayWithSpyRng = (vals) =>
    page.evaluate((sequence) => {
      const esp = globalThis.YeniUfuklarData.espionage;
      const orig = esp.resolveDue;
      let i = 0;
      const rng = () => sequence[i++] ?? 0.5;
      const captured = [];
      esp.resolveDue = (st) => {
        const out = orig(st, rng);
        captured.push(...out);
        return out;
      };
      try {
        advanceDay();
      } finally {
        esp.resolveDue = orig;
      }
      render();
      return captured;
    }, vals);

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(400);
  await page.evaluate(() =>
    document.querySelector('.side-tab[data-tab="diplomasi"]').click(),
  );
  await page.waitForTimeout(200);

  // ---- 1 API ve durum ----
  const init = await page.evaluate(() => {
    const esp = globalThis.YeniUfuklarData.espionage;
    return {
      hasApi:
        Boolean(esp) &&
        typeof esp.reportAccuracy === "function" &&
        typeof esp.disinfoRisk === "function" &&
        typeof esp.reportReliability === "function",
      penalties: {
        caught: esp.RELATION_PENALTY,
        fail: esp.FAIL_RELATION,
        scandal: esp.SCANDAL_RELATION,
      },
      intelCount: Object.keys(state.intel || {}).length,
    };
  });
  add(
    "Casusluk C5 API'si yüklü ve ceza sabitleri tanımlı",
    init.hasApi &&
      init.penalties.caught === 20 &&
      init.penalties.fail === 5 &&
      init.penalties.scandal === 3,
    JSON.stringify(init),
  );

  // ---- 2 Casus gönderme (UI) ----
  const sent = await page.evaluate(() => {
    state.money = 5000;
    render();
    const btn = document.querySelector(
      '[data-diplomacy="abd"][data-action="spy"]',
    );
    const visible = Boolean(btn) && !btn.disabled;
    btn?.click();
    return {
      visible,
      ops: state.spyOps.length,
      money: state.money,
      pending: document.getElementById("spy-pending")?.textContent.trim() || "",
    };
  });
  add(
    "Casus UI ile gönderiliyor (ücret + bekleme kaydı)",
    sent.visible &&
      sent.ops === 1 &&
      sent.money === 4850 &&
      /döner/.test(sent.pending),
    JSON.stringify(sent),
  );

  // ---- 3 Başarılı rapor (deterministik çözüm) ----
  await page.evaluate(() => {
    state.day = state.spyOps[0].returnDay;
  });
  const successOut = await runDayWithSpyRng([0.1, 0.9]);
  const success = await page.evaluate((outs) => {
    const rep = state.intel.abd;
    return {
      outcomes: outs.map((o) => ({
        success: o.success,
        caught: o.caught,
        relationPenalty: o.relationPenalty,
        globalPenalty: o.globalPenalty,
      })),
      ops: state.spyOps.length,
      rep: rep
        ? {
            day: rep.day,
            money: rep.money,
            accuracy: rep.accuracy,
            disinfo: rep.disinfo,
            reliability: rep.reliability,
            reliabilityLabel: rep.reliabilityLabel,
            source: rep.source,
            forces: rep.forces,
            tech: rep.tech,
          }
        : null,
    };
  }, successOut);
  add(
    "Başarılı casus raporu C5 alanlarını içeriyor",
    success.ops === 0 &&
      success.rep &&
      success.rep.day > 0 &&
      success.rep.accuracy >= 0.45 &&
      success.rep.accuracy <= 0.95 &&
      success.rep.disinfo > 0 &&
      success.rep.disinfo <= 0.4 &&
      success.rep.reliability > 0 &&
      success.rep.reliability <= 1 &&
      ["high", "medium", "low"].includes(success.rep.reliabilityLabel) &&
      success.rep.source === "spy",
    JSON.stringify(success.rep),
  );
  add(
    "Rapor askerî derinlik taşıyor (C3 kuvvetleri)",
    success.rep?.forces &&
      success.rep.forces.ground > 0 &&
      success.rep.forces.air > 0 &&
      Number.isFinite(success.rep.forces.techLevel),
    JSON.stringify(success.rep?.forces),
  );
  add(
    "Temiz dönüşte diplomatik ceza yok (penalty0)",
    success.outcomes.length > 0 &&
      success.outcomes.every(
        (o) => o.relationPenalty === 0 && o.globalPenalty === 0,
      ),
    JSON.stringify(success.outcomes),
  );

  // ---- 4 Diplomasi kartı raporu gösteriyor ----
  const card = await page.evaluate(() => {
    // Not: [data-diplomacy] etiketleri butonlarda; rapor kartın kardeş
    // span'inde olduğu için kart üzerinden seçiyoruz (ABD ilk kart).
    const el = document.querySelector(".diplomacy-card .diplomacy-intel");
    return {
      exists: Boolean(el),
      text: el ? el.textContent : "",
    };
  });
  add(
    "Diplomasi kartı doğruluk/yanlış bilgi/güvenilirlik gösteriyor",
    card.exists &&
      /İSTİHBARAT/.test(card.text) &&
      /Doğruluk/.test(card.text) &&
      /Yanlış bilgi/.test(card.text) &&
      /Güvenilirlik/.test(card.text) &&
      /Kara\/Hava\/Deniz/.test(card.text),
    card.text.replace(/\s+/g, " ").slice(0, 170),
  );

  // ---- 5 C4 savaş istihbaratı köprüsü ----
  const bridge = await page.evaluate(() => {
    const war = globalThis.YeniUfuklarData.war;
    const withSpy = war.intel(state, "abd", Math.random);
    const openState = JSON.parse(JSON.stringify(state));
    delete openState.intel.abd;
    const openOnly = war.intel(openState, "abd", Math.random);
    return {
      withSpy: {
        source: withSpy.source,
        confidence: withSpy.confidence,
        band: withSpy.high - withSpy.low,
      },
      openOnly: {
        source: openOnly.source,
        confidence: openOnly.confidence,
        band: openOnly.high - openOnly.low,
      },
    };
  });
  add(
    "Casus raporu savaş istihbaratının güvenini artırıp bandı daraltıyor",
    bridge.withSpy.source === "spy" &&
      bridge.openOnly.source === "open" &&
      bridge.withSpy.confidence > bridge.openOnly.confidence &&
      bridge.withSpy.band < bridge.openOnly.band,
    JSON.stringify(bridge),
  );

  // ---- 6 Yakalanma → diplomatik skandal ----
  await page.evaluate(() => {
    state.money = 5000;
    globalThis.YeniUfuklarData.espionage.send(state, "almanya");
    state.day = state.spyOps[state.spyOps.length - 1].returnDay;
  });
  const caughtOut = await runDayWithSpyRng([0.9, 0.1]);
  const caught = await page.evaluate((outs) => {
    const esp = globalThis.YeniUfuklarData.espionage;
    const o = outs[0] || null;
    return {
      outcome: o
        ? {
            success: o.success,
            caught: o.caught,
            relationPenalty: o.relationPenalty,
            globalPenalty: o.globalPenalty,
          }
        : null,
      expectFail: esp.FAIL_RELATION,
      expectScandal: esp.SCANDAL_RELATION,
      expectCaught: esp.RELATION_PENALTY,
      intelGone: state.intel.almanya === undefined,
      events: document.getElementById("event-list")?.textContent || "",
    };
  }, caughtOut);
  add(
    "Yakalanma cezaları: hedef −20 + skandal −3",
    caught.outcome &&
      caught.outcome.caught === true &&
      caught.outcome.success === false &&
      caught.outcome.relationPenalty === caught.expectCaught &&
      caught.outcome.globalPenalty === caught.expectScandal,
    JSON.stringify(caught.outcome),
  );
  add(
    "Yakalanınca rapor oluşmuyor ve olay kayda geçiyor",
    caught.intelGone && /skandal|Casus yakalandı/.test(caught.events),
    caught.events.replace(/\s+/g, " ").slice(0, 160),
  );

  // ---- 7 Kaçış → şüphe (−5) ----
  await page.evaluate(() => {
    state.money = 5000;
    globalThis.YeniUfuklarData.espionage.send(state, "japonya");
    state.day = state.spyOps[state.spyOps.length - 1].returnDay;
  });
  const escOut = await runDayWithSpyRng([0.9, 0.9]);
  const escaped = await page.evaluate((outs) => {
    const esp = globalThis.YeniUfuklarData.espionage;
    const o = outs[0] || null;
    return {
      outcome: o
        ? {
            success: o.success,
            caught: o.caught,
            relationPenalty: o.relationPenalty,
            globalPenalty: o.globalPenalty,
          }
        : null,
      expectFail: esp.FAIL_RELATION,
      intelGone: state.intel.japonya === undefined,
    };
  }, escOut);
  add(
    "Kaçış şüphesi: hedef −5, skandal yok",
    escaped.outcome &&
      escaped.outcome.success === false &&
      escaped.outcome.caught === false &&
      escaped.outcome.relationPenalty === escaped.expectFail &&
      escaped.outcome.globalPenalty === 0 &&
      escaped.intelGone,
    JSON.stringify(escaped.outcome) + " · rapor yok: " + escaped.intelGone,
  );

  // ---- 8 Eski kayıt (accuracy alanı olmayan rapor) ----
  const legacy = await page.evaluate(() => {
    const war = globalThis.YeniUfuklarData.war;
    const st = JSON.parse(JSON.stringify(state));
    st.intel = {
      abd: {
        day: 5,
        money: 100,
        industry: 1,
        power: 1,
        labs: 1,
        tech: 1,
        science: 1,
      },
    };
    const rep = war.intel(st, "abd", Math.random);
    return {
      recognized: rep.hasSpyIntel === true,
      source: rep.source,
      confidence: rep.confidence,
      ok: rep.ok === true,
    };
  });
  add(
    "Eski casus raporu (accuracy yok) C4 köprüsünde çalışır",
    legacy.recognized &&
      legacy.source === "spy" &&
      legacy.ok &&
      legacy.confidence > 0.45,
    JSON.stringify(legacy),
  );

  // ---- 9 Uzun koşu ----
  const longRun = await page.evaluate(() => {
    const esp = globalThis.YeniUfuklarData.espionage;
    state.money = 100000;
    const start = state.day;
    for (let i = 0; i < 200; i++) {
      state.day += 1;
      if (esp.canSend(state, "abd")) esp.send(state, "abd");
      if (esp.canSend(state, "almanya")) esp.send(state, "almanya");
      for (const out of esp.resolveDue(state)) {
        const rel = state.diplomacy.find((d) => d.countryId === out.targetId);
        if (rel)
          rel.relation = Math.max(0, rel.relation - (out.relationPenalty || 0));
        if (out.globalPenalty > 0) {
          for (const other of state.diplomacy) {
            if (other.countryId === out.targetId) continue;
            other.relation = Math.max(0, other.relation - out.globalPenalty);
          }
        }
      }
    }
    const rels = state.diplomacy.map((d) => d.relation);
    const reps = Object.values(state.intel);
    return {
      days: state.day - start,
      relsOk: rels.every((r) => r >= 0 && r <= 100),
      repsOk: reps.every(
        (r) =>
          r.accuracy >= 0.45 &&
          r.accuracy <= 0.95 &&
          r.disinfo >= 0 &&
          r.disinfo <= 0.4 &&
          r.reliability >= 0 &&
          r.reliability <= 1,
      ),
      reportCount: reps.length,
      opsOk: state.spyOps.length <= esp.MAX_OPS,
      moneyOk: state.money >= 0,
    };
  });
  add(
    "200 günlük casusluk koşusu kararlı",
    longRun.days === 200 &&
      longRun.relsOk &&
      longRun.repsOk &&
      longRun.opsOk &&
      longRun.moneyOk,
    JSON.stringify(longRun),
  );

  // ---- 9b Oyuncunun sabotajı (UI + gün sonu çözümü) ----
  const sab = await page.evaluate(() => {
    const esp = globalThis.YeniUfuklarData.espionage;
    state.ended = false;
    state.money = 5000;
    // 0.0.0-a18 — bedel hedefin günlük gelirine oranlı.
    const target = state.rivals[0];
    const sabCost = esp.sabotageCost(state, target.id);
    state.stability = 70;
    state.sabotage = { ops: [], last: {}, stats: {} };
    render();
    const btn = document.querySelector(
      `[data-diplomacy="${target.id}"][data-action="sabotage"]`,
    );
    const visible = Boolean(btn) && !btn.disabled;
    const title = btn?.title || "";
    btn?.click();
    const pending =
      document.getElementById("spy-pending")?.textContent.trim() || "";
    const money = state.money;
    const ops = state.sabotage.ops.length;
    const disabledAfter = document.querySelector(
      `[data-diplomacy="${target.id}"][data-action="sabotage"]`,
    )?.disabled;
    // Gün sonu çözümü: başarılı, yakalanmadı.
    const orig = esp.resolveSabotage;
    const seqVals = [0.01, 0.99, 0];
    let i = 0;
    let captured = [];
    esp.resolveSabotage = (st) => {
      const out = orig(st, () => seqVals[i++] ?? 0.5);
      captured = captured.concat(out);
      return out;
    };
    try {
      for (let d = 0; d < esp.SAB_DURATION && !state.ended; d++) advanceDay();
    } finally {
      esp.resolveSabotage = orig;
    }
    render();
    const feed = document.body.textContent;
    return {
      visible,
      title,
      pending,
      money,
      ops,
      disabledAfter,
      resolved: captured.length,
      success: captured[0]?.success,
      lostMoney: captured[0]?.damage?.loss > 0,
      left: state.sabotage.ops.length,
      inFeed: /Sabotaj başarılı/.test(feed),
      sabCost,
    };
  });
  add(
    "Sabotaj UI ile başlıyor (bedel, bekleyen kayıt, düğme kilitlenir)",
    sab.visible &&
      /başarı %\d+/.test(sab.title) &&
      sab.money === 5000 - sab.sabCost &&
      sab.ops === 1 &&
      /Sabotaj:/.test(sab.pending) &&
      sab.disabledAfter === true,
    JSON.stringify(sab),
  );
  add(
    "Sabotaj gün sonunda sonuçlanır ve rakip zarar görür",
    sab.resolved === 1 && sab.success && sab.lostMoney && sab.left === 0,
    JSON.stringify(sab),
  );

  // ---- 10 Konsol ----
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
