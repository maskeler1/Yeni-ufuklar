"use strict";

// FAZ C7 — Din / Kültür + din görevlisi e2e kontrolü:
// profil paneli, görevli dialogu, uygunluk şartı, oyuncu seçimi ve onayı,
// izinsiz gönderim reddi, günlük hoşgörü/uyum, eski kayıt, konsol temizliği.
//
// Çalıştırma: node tests/e2e/faz-c7.js   (sunucu 8080 açıkken)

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

  // ---- 1 API + panel ----
  const init = await page.evaluate(() => {
    const faith = globalThis.YeniUfuklarData.faith;
    const box = document.getElementById("faith-body");
    return {
      hasApi:
        Boolean(faith) &&
        typeof faith.suitability === "function" &&
        typeof faith.canSend === "function" &&
        typeof faith.send === "function" &&
        typeof faith.tickDaily === "function",
      minSuit: faith?.MIN_SUITABILITY,
      pool: faith?.ensure(state)?.pool?.length || 0,
      panelVisible: Boolean(
        document.getElementById("faith-panel") &&
        !document.getElementById("faith-panel").hidden,
      ),
      text: box ? box.textContent.replace(/\s+/g, " ").trim() : "",
      hasFaith: Boolean(state.faith),
    };
  });
  add(
    "Din/kültür API'si ve paneli yüklü",
    init.hasApi &&
      init.minSuit === 35 &&
      init.pool === 5 &&
      init.panelVisible &&
      init.hasFaith,
    JSON.stringify({ ...init, text: init.text.slice(0, 90) }),
  );
  add(
    "Panel gerçek din ve kültür bilgisi gösteriyor",
    /İslam/.test(init.text) &&
      /kültürü/.test(init.text) &&
      /Hoşgörü/.test(init.text),
    init.text.slice(0, 140),
  );

  // ---- 2 Diplomasi kartında görevli butonu ----
  const btn = await page.evaluate(() => {
    const el = document.querySelector(
      '[data-diplomacy="hindistan"][data-action="envoy"]',
    );
    return {
      exists: Boolean(el),
      text: el ? el.textContent.trim() : "",
      disabled: el ? el.disabled : null,
    };
  });
  add(
    "Diplomasi kartında Din görevlisi butonu var",
    btn.exists && !btn.disabled && /görevlisi/i.test(btn.text),
    JSON.stringify(btn),
  );

  // ---- 3 Görevli dialogu: hedef profili + uygunluk skorları ----
  const dialog = await page.evaluate(() => {
    document
      .querySelector('[data-diplomacy="hindistan"][data-action="envoy"]')
      ?.click();
    const d = document.getElementById("envoy-dialog");
    const options = [...document.querySelectorAll(".envoy-option")].map(
      (o) => ({
        score: o.querySelector(".envoy-score")?.textContent || "",
        why: o.querySelector(".envoy-why")?.textContent || "",
        disabled: o.querySelector("input")?.disabled ?? null,
        checked: o.querySelector("input")?.checked ?? false,
        name: o.querySelector(".envoy-main strong")?.textContent || "",
        religion: o.querySelector(".envoy-main small")?.textContent || "",
      }),
    );
    return {
      open: Boolean(d && d.open),
      title: document.getElementById("envoy-title")?.textContent || "",
      target: document.getElementById("envoy-target")?.textContent || "",
      note: document.getElementById("envoy-note")?.textContent || "",
      options,
      confirmDisabled: document.getElementById("envoy-confirm")?.disabled,
    };
  });
  add(
    "Görevli dialogu hedef profili ve uygunluk skorlarıyla açılıyor",
    dialog.open &&
      dialog.title.includes("Hindistan") &&
      /baskın dini/.test(dialog.target) &&
      /Hindu/.test(dialog.target) &&
      /Minimum uygunluk/.test(dialog.target) &&
      dialog.options.length === 5 &&
      dialog.options.every((o) => /%/.test(o.score)),
    `${dialog.title} · ${dialog.target.slice(0, 70)} · ${dialog.options.length} aday`,
  );

  // ---- 4 Uygunluk şartı: eşik altı aday SEÇİLEMİZ ----
  const gate = await page.evaluate(() => {
    const faith = globalThis.YeniUfuklarData.faith;
    // Havuza eşik altı bir aday enjekte et (Hindistan'da %2,3 Hristiyan +
    // çok düşük beceri). 0.0.0-a18 — hedefte hiç topluluğu olmayan din
    // (Budizm) ayrıca "topluluk yok" ile kapanır.
    state.faith.pool.push({
      id: "cleric-unsuitable",
      name: "Uygunsuz Aday",
      religion: "Hristiyan",
      skill: 3,
      cost: faith.SEND_COST,
    });
    state.faith.pool.push({
      id: "cleric-nocommunity",
      name: "Topluluksuz Aday",
      religion: "Budizm",
      skill: 95,
      cost: faith.SEND_COST,
    });
    const s = faith.suitability(state, "cleric-unsuitable", "hindistan");
    const can = faith.canSend(state, "cleric-unsuitable", "hindistan");
    const none = faith.canSend(state, "cleric-nocommunity", "hindistan");
    render();
    document
      .querySelector('[data-diplomacy="hindistan"][data-action="envoy"]')
      ?.click();
    const opt = [...document.querySelectorAll(".envoy-option")].find((o) =>
      o.textContent.includes("Uygunsuz Aday"),
    );
    const noneOpt = [...document.querySelectorAll(".envoy-option")].find((o) =>
      o.textContent.includes("Topluluksuz Aday"),
    );
    state.faith.pool = state.faith.pool.filter(
      (e) => e.id !== "cleric-nocommunity",
    );
    return {
      score: s.score,
      min: faith.MIN_SUITABILITY,
      canOk: can.ok,
      canError: can.error,
      domDisabled: opt ? opt.querySelector("input").disabled : null,
      domWhy: opt ? opt.querySelector(".envoy-why").textContent : "",
      noneError: none.error,
      noneDisabled: noneOpt ? noneOpt.querySelector("input").disabled : null,
      noneWhy: noneOpt ? noneOpt.querySelector(".envoy-why").textContent : "",
    };
  });
  add(
    "Uygunluk şartı: eşik altı aday gönderilemez ve seçilemez",
    gate.score < gate.min &&
      gate.canOk === false &&
      gate.canError === "unsuitable" &&
      gate.domDisabled === true &&
      /eşik/.test(gate.domWhy),
    JSON.stringify(gate),
  );
  add(
    "Uyum 0: hedefte o dinden topluluk yoksa görevli gönderilemez",
    gate.noneError === "no-community" &&
      gate.noneDisabled === true &&
      /topluluk yok/.test(gate.noneWhy),
    JSON.stringify(gate),
  );

  // ---- 5 İZİNSİZ GÖNDERİM YOK ----
  const unauthorized = await page.evaluate(() => {
    const faith = globalThis.YeniUfuklarData.faith;
    const good = state.faith.pool.find((e) => e.religion === "İslam");
    const before = {
      money: state.money,
      relation: state.diplomacy.find((d) => d.countryId === "hindistan")
        .relation,
      harmony: state.faith.harmony,
      tolerance: state.faith.tolerance,
      sentCount: state.faith.sentCount,
    };
    const attempts = [
      undefined,
      {},
      { approved: false },
      { confirm: true },
    ].map((opts) => {
      const r = faith.send(state, good.id, "hindistan", opts);
      return { ok: r.ok, error: r.error, unauthorized: r.unauthorized };
    });
    return {
      attempts,
      before,
      after: {
        money: state.money,
        relation: state.diplomacy.find((d) => d.countryId === "hindistan")
          .relation,
        harmony: state.faith.harmony,
        tolerance: state.faith.tolerance,
        sentCount: state.faith.sentCount,
      },
    };
  });
  add(
    "İzinsiz gönderim reddedilir ve hiçbir etki uygulamaz",
    unauthorized.attempts.every(
      (a) =>
        a.ok === false && a.error === "not-approved" && a.unauthorized === true,
    ) &&
      JSON.stringify(unauthorized.before) ===
        JSON.stringify(unauthorized.after),
    JSON.stringify(unauthorized.attempts),
  );

  // ---- 6 Onaylı gönderim (dialog UI) ----
  const sent = await page.evaluate(() => {
    const rel = state.diplomacy.find((d) => d.countryId === "hindistan");
    const before = {
      money: state.money,
      relation: rel.relation,
      harmony: state.faith.harmony,
      tolerance: state.faith.tolerance,
      sentCount: state.faith.sentCount,
    };
    // Uygun ilk adayı seç ve onayla
    const pick = [...document.querySelectorAll(".envoy-option input")].find(
      (i) => !i.disabled,
    );
    if (pick) pick.checked = true;
    document.getElementById("envoy-confirm")?.click();
    return {
      before,
      after: {
        money: state.money,
        relation: rel.relation,
        harmony: state.faith.harmony,
        tolerance: state.faith.tolerance,
        sentCount: state.faith.sentCount,
      },
      dialogOpen: document.getElementById("envoy-dialog")?.open,
      events: document.getElementById("event-list")?.textContent || "",
      envoyDay: state.faith.envoyDay,
    };
  });
  add(
    "Onaylı gönderim: hazine düşer, ilişki/uyum/hoşgörü artar",
    sent.after.money === sent.before.money - 120 &&
      sent.after.relation > sent.before.relation &&
      sent.after.harmony > sent.before.harmony &&
      sent.after.tolerance > sent.before.tolerance &&
      sent.after.sentCount === sent.before.sentCount + 1 &&
      sent.dialogOpen === false,
    JSON.stringify(sent),
  );
  add(
    "Gönderim olaya ve günlüğe yazılıyor",
    /din görevlisi|Uygunluk|gönderildi/i.test(sent.events) && sent.envoyDay > 0,
    sent.events.replace(/\s+/g, " ").slice(0, 150),
  );

  // ---- 7 Bekleme süresi ----
  const cooldown = await page.evaluate(() => {
    const faith = globalThis.YeniUfuklarData.faith;
    const envoy = state.faith.pool.find((e) => e.religion === "İslam");
    const first = faith.canSend(state, envoy.id, "hindistan");
    state.day += faith.COOLDOWN_DAYS - 1;
    const mid = faith.canSend(state, envoy.id, "hindistan");
    state.day += 1;
    const end = faith.canSend(state, envoy.id, "hindistan");
    return { first, mid, end };
  });
  add(
    "Bekleme süresi30 gün sonra doluyor",
    cooldown.first.error === "cooldown" &&
      cooldown.mid.error === "cooldown" &&
      cooldown.mid.remaining === 1 &&
      cooldown.end.ok === true,
    JSON.stringify({
      first: cooldown.first.error,
      mid: cooldown.mid.remaining,
      end: cooldown.end.ok,
    }),
  );

  // ---- 8 Günlük hoşgörü/uyum ----
  const tick = await page.evaluate(() => {
    const faith = globalThis.YeniUfuklarData.faith;
    const before = {
      harmony: state.faith.harmony,
      tolerance: state.faith.tolerance,
    };
    for (let i = 0; i < 30; i++) {
      state.day += 1;
      faith.tickDaily(state, Math.random);
    }
    return {
      before,
      after: {
        harmony: state.faith.harmony,
        tolerance: state.faith.tolerance,
      },
      inRange:
        state.faith.harmony >= 0 &&
        state.faith.harmony <= 100 &&
        state.faith.tolerance >= 0 &&
        state.faith.tolerance <= 100,
    };
  });
  add(
    "30 günlük tik hoşgörü/uyumu sınırlı tutuyor",
    tick.inRange &&
      tick.after.harmony !== undefined &&
      tick.after.tolerance !== undefined,
    JSON.stringify(tick),
  );

  // ---- 9 Eski kayıt ----
  const legacy = await page.evaluate(() => {
    const faith = globalThis.YeniUfuklarData.faith;
    const old = { day: 5, countryId: "turkiye", money: 100 };
    faith.normalizeState(old);
    return {
      hasFaith: Boolean(old.faith),
      religion: old.faith.religion,
      culture: old.faith.culture,
      pool: old.faith.pool.length,
      tolerance: old.faith.tolerance,
      canProfile: Boolean(faith.profile(old)),
    };
  });
  add(
    "Eski kayıt (faith alanı yok) bozulmadan tamamlanıyor",
    legacy.hasFaith &&
      legacy.religion === "İslam" &&
      /kültürü/.test(legacy.culture) &&
      legacy.pool === 5 &&
      legacy.tolerance === 50 &&
      legacy.canProfile,
    JSON.stringify(legacy),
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
