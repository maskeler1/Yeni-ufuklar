"use strict";

// FAZ C6 — Diplomasi e2e kontrolü:
//6 ilişki seviyesi rozeti, seviye kapıları, tüm işlemler (ticaret/pakt/
// ittifak/yardım/büyükelçi/ambargo/normalizasyon), İZİNSİZ yardım/savaş
// ilanı YOK, günlük ilişki sürüklemesi, eski kayıt, konsol temizliği.
//
// Çalıştırma: node tests/e2e/faz-c6.js   (sunucu 8080 açıkken)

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
    const dip = globalThis.YeniUfuklarData.diplomacy;
    return {
      hasApi:
        Boolean(dip) &&
        typeof dip.levelOf === "function" &&
        typeof dip.canOperate === "function" &&
        typeof dip.aid === "function",
      levels: dip ? dip.LEVELS.map((l) => l.id) : [],
      ops: dip ? Object.keys(dip.OPS).length : 0,
      drift: typeof dip?.driftDaily,
    };
  });
  add(
    "Diplomasi C6 API'si yüklü:6 seviye +10 işlem",
    init.hasApi &&
      init.levels.length === 6 &&
      init.ops === 10 &&
      init.drift === "function",
    JSON.stringify(init),
  );

  // ---- 2 Seviye rozeti ----
  const badge = await page.evaluate(() => {
    const el = document.querySelector(".diplomacy-card .dip-level");
    return {
      exists: Boolean(el),
      text: el ? el.textContent.trim() : "",
      cls: el ? el.className : "",
      cards: document.querySelectorAll(".diplomacy-card").length,
      badges: document.querySelectorAll(".dip-level").length,
    };
  });
  add(
    "Her diplomasi kartında6 seviyeli rozet var",
    badge.exists &&
      badge.badges === badge.cards &&
      badge.cards >= 5 &&
      /lvl-/.test(badge.cls),
    JSON.stringify(badge),
  );

  // ---- 3 Seviye kapıları (Dost ülkeye yardım açık, Nötr'e kapalı) ----
  const gates = await page.evaluate(() => {
    const dip = globalThis.YeniUfuklarData.diplomacy;
    const rel = state.diplomacy.find((d) => d.countryId === "abd");
    rel.relation = 40; // Nötr
    rel.pact = false;
    rel.alliance = false;
    render();
    const aidBtn = document.querySelector(
      '[data-diplomacy="abd"][data-action="aid"]',
    );
    const tradeBtn = document.querySelector(
      '[data-diplomacy="abd"][data-action="trade"]',
    );
    const neutralAid = { disabled: aidBtn.disabled, trade: tradeBtn.disabled };
    const neutralCheck = dip.canOperate(state, "abd", "aid");

    rel.relation = 65; // Dost
    render();
    const aidBtn2 = document.querySelector(
      '[data-diplomacy="abd"][data-action="aid"]',
    );
    const friendlyCheck = dip.canOperate(state, "abd", "aid");
    return {
      neutral: { disabled: neutralAid.disabled, error: neutralCheck.error },
      neutralTradeDisabled: neutralAid.trade,
      friendly: { disabled: aidBtn2.disabled, ok: friendlyCheck.ok },
      levelText: document.querySelector(".diplomacy-card .dip-level")
        ?.textContent,
    };
  });
  add(
    "Seviye kapısı: Nötr'de yardım kapalı, Dost'ta açık",
    gates.neutral.disabled === true &&
      gates.neutral.error === "level" &&
      gates.friendly.disabled === false &&
      gates.friendly.ok === true,
    JSON.stringify(gates),
  );

  // ---- 4 İZİNSİZ YARDIM YOK ----
  const unauthorized = await page.evaluate(() => {
    const dip = globalThis.YeniUfuklarData.diplomacy;
    const before = {
      money: state.money,
      relation: state.diplomacy.find((d) => d.countryId === "abd").relation,
    };
    const attempts = [
      undefined,
      {},
      { approved: false },
      { type: "money", tier: "large" },
    ].map((opts) => {
      const r = dip.aid(state, "abd", opts);
      return { ok: r.ok, error: r.error, unauthorized: r.unauthorized };
    });
    return {
      attempts,
      after: {
        money: state.money,
        relation: state.diplomacy.find((d) => d.countryId === "abd").relation,
      },
      before,
    };
  });
  add(
    "İzinsiz yardım reddediliyor ve hiçbir etki uygulamıyor",
    unauthorized.attempts.every(
      (a) =>
        a.ok === false && a.error === "not-approved" && a.unauthorized === true,
    ) &&
      unauthorized.after.money === unauthorized.before.money &&
      unauthorized.after.relation === unauthorized.before.relation,
    JSON.stringify(unauthorized.attempts),
  );

  // ---- 5 İZİNSİZ SAVAŞ İLANI YOK ----
  const unauthorizedWar = await page.evaluate(() => {
    const war = globalThis.YeniUfuklarData.war;
    const before = { money: state.money, wars: state.wars.length };
    const r1 = war.declareWar(state, "abd", Math.random, state.day);
    const r2 = war.declareWar(state, "abd", Math.random, state.day, {
      approved: false,
    });
    return {
      r1: { ok: r1.ok, error: r1.error, unauthorized: r1.unauthorized },
      r2: { ok: r2.ok, error: r2.error },
      before,
      after: { money: state.money, wars: state.wars.length },
    };
  });
  add(
    "İzinsiz savaş ilanı reddediliyor (onay yok → savaş yok)",
    unauthorizedWar.r1.ok === false &&
      unauthorizedWar.r1.error === "not-approved" &&
      unauthorizedWar.r1.unauthorized === true &&
      unauthorizedWar.r2.ok === false &&
      unauthorizedWar.after.wars === unauthorizedWar.before.wars &&
      unauthorizedWar.after.money === unauthorizedWar.before.money,
    JSON.stringify(unauthorizedWar),
  );

  // ---- 6 Onaylı yardım dialogu (UI) ----
  const aidFlow = await page.evaluate(() => {
    state.money = 5000;
    const rel = state.diplomacy.find((d) => d.countryId === "abd");
    rel.relation = 65;
    rel.pact = false;
    render();
    const btn = document.querySelector(
      '[data-diplomacy="abd"][data-action="aid"]',
    );
    const visible = Boolean(btn) && !btn.disabled;
    btn?.click();
    const dialog = document.getElementById("aid-dialog");
    return {
      visible,
      open: Boolean(dialog && dialog.open),
      title: document.getElementById("aid-title")?.textContent || "",
      note: document.getElementById("aid-note")?.textContent || "",
      // 0.83.0 — onay uyarısı pencerede bir kez (sabit not); canlı not
      // seçilen tutarı ve ilişki etkisini yazar.
      approval:
        document.querySelector("#aid-dialog .choice-note")?.textContent || "",
      tierText: [...document.querySelectorAll('input[name="aid-tier"]')]
        .map((i) => i.nextElementSibling?.textContent || "")
        .join(" | "),
      mediumCost: globalThis.YeniUfuklarData.diplomacy.aidPreview(
        state,
        "abd",
        "money",
        "medium",
      ).amount,
      types: document.querySelectorAll('input[name="aid-type"]').length,
      tiers: document.querySelectorAll('input[name="aid-tier"]').length,
      relationBefore: rel.relation,
      moneyBefore: state.money,
    };
  });
  add(
    "Yardım dialogu açık onayla açılıyor (tür + miktar seçimi)",
    aidFlow.visible &&
      aidFlow.open &&
      aidFlow.title.includes("ABD") &&
      // Enerji yardımı 0.7.0'da kalktı: para ve gıda kaldı.
      aidFlow.types === 2 &&
      aidFlow.tiers === 3 &&
      /onay/.test(aidFlow.approval) &&
      !/onay/.test(aidFlow.note) &&
      /ilişki/.test(aidFlow.note) &&
      (aidFlow.tierText.match(/\+\d+/g) || []).length === 3,
    JSON.stringify(aidFlow),
  );

  const aidDone = await page.evaluate(() => {
    const rel = state.diplomacy.find((d) => d.countryId === "abd");
    document.querySelector('input[name="aid-tier"][value="medium"]')?.click();
    document.getElementById("aid-confirm")?.click();
    return {
      relationAfter: rel.relation,
      moneyAfter: state.money,
      dialogOpen: document.getElementById("aid-dialog")?.open,
      events: document.getElementById("event-list")?.textContent || "",
    };
  });
  add(
    "Onaylı yardım gönderiliyor: hazine düşer, ilişki yükselir",
    aidDone.moneyAfter === aidFlow.moneyBefore - aidFlow.mediumCost &&
      aidFlow.mediumCost >= 150 &&
      aidDone.relationAfter > aidFlow.relationBefore &&
      aidDone.dialogOpen === false &&
      /yardımı/.test(aidDone.events),
    JSON.stringify(aidDone),
  );

  // ---- 7 Ambargo / Büyükelçi / Normalizasyon ----
  const ops = await page.evaluate(() => {
    state.money = 5000;
    const rel = state.diplomacy.find((d) => d.countryId === "almanya");
    rel.relation = 50;
    rel.pact = false;
    rel.alliance = false;
    render();

    const sanctionBefore = { money: state.money, rel: rel.relation };
    document
      .querySelector('[data-diplomacy="almanya"][data-action="sanction"]')
      ?.click();
    const sanction = {
      money: state.money,
      rel: rel.relation,
      drop: sanctionBefore.rel - rel.relation,
      cost: sanctionBefore.money - state.money,
    };

    rel.relation = 45;
    const ambBefore = state.money;
    document
      .querySelector('[data-diplomacy="almanya"][data-action="ambassador"]')
      ?.click();
    const ambassador = {
      money: state.money,
      rel: rel.relation,
      cost: ambBefore - state.money,
      flag: rel.embassy === true,
    };

    rel.relation = 20;
    rel.trade = true;
    rel.pact = true;
    // Düğme durumu elçi sonrası render'da kilitlenmişti — yenile.
    render();
    const normBefore = state.money;
    document
      .querySelector('[data-diplomacy="almanya"][data-action="normalize"]')
      ?.click();
    const normalize = {
      money: state.money,
      rel: rel.relation,
      cost: normBefore - state.money,
      // 0.35.0 — normalizasyon anlaşmaları korur.
      flagsKept: rel.trade === true && rel.pact === true,
    };
    return { sanction, ambassador, normalize };
  });
  add(
    "Ambargo uygulanıyor: −15 ilişki, −100 hazine",
    ops.sanction.drop === 15 && ops.sanction.cost === 100,
    JSON.stringify(ops.sanction),
  );
  add(
    "Büyükelçi atılıyor: +12 ilişki, −200 hazine, bayrak",
    ops.ambassador.rel === 57 &&
      ops.ambassador.cost === 200 &&
      ops.ambassador.flag,
    JSON.stringify(ops.ambassador),
  );
  add(
    "Normalizasyon ilişkiyi onarıyor ve anlaşmaları koruyor",
    ops.normalize.rel === 45 &&
      ops.normalize.cost === 150 &&
      ops.normalize.flagsKept,
    JSON.stringify(ops.normalize),
  );

  // ---- 8 Günlük ilişki sürüklemesi ----
  const drift = await page.evaluate(() => {
    const dip = globalThis.YeniUfuklarData.diplomacy;
    const ally = state.diplomacy.find((d) => d.countryId === "almanya");
    const foe = state.diplomacy.find((d) => d.countryId === "japonya");
    // 0.22.0: 80 üstü soğur; müttefik yalnız sıcak büyükelçilikle ısınır.
    ally.relation = 76;
    ally.embassy = true;
    ally.embassyDay = state.day;
    foe.relation = 5;
    const before = { ally: ally.relation, foe: foe.relation };
    for (let i = 0; i < 10; i++) {
      state.day += 1;
      dip.driftDaily(state, Math.random);
    }
    return {
      before,
      after: { ally: ally.relation, foe: foe.relation },
      inRange: state.diplomacy.every(
        (d) => d.relation >= 0 && d.relation <= 100,
      ),
    };
  });
  add(
    "Günlük sürükleme: müttefik ısınır, düşman soğur, sınırlar korunur",
    drift.after.ally > drift.before.ally &&
      drift.after.foe < drift.before.foe &&
      drift.inRange,
    JSON.stringify(drift),
  );

  // ---- 9 Eski kayıt ----
  const legacy = await page.evaluate(() => {
    const dip = globalThis.YeniUfuklarData.diplomacy;
    const old = {
      day: 3,
      countryId: "turkiye",
      diplomacy: [
        { countryId: "abd", relation: 150 },
        { countryId: "almanya", relation: -5 },
        { countryId: "japonya" },
      ],
    };
    dip.normalizeState(old);
    return {
      rels: old.diplomacy.map((d) => d.relation),
      flags: old.diplomacy.map((d) => [d.trade, d.pact, d.alliance, d.embassy]),
      level: dip.levelOf(old, "abd").id,
    };
  });
  add(
    "Eski kayıt (diplomacy bozuk) onarılıyor ve seviye çalışıyor",
    legacy.rels[0] === 100 &&
      legacy.rels[1] === 0 &&
      legacy.rels[2] === 10 &&
      legacy.flags.every((f) => f.every((v) => v === false)) &&
      legacy.level === "ally",
    JSON.stringify(legacy),
  );

  // ---- 9b 0.0.0-a16 — barışçı risk: güven, tarafsız kal, kabul şansı ----
  const risk = await page.evaluate(() => {
    const D = globalThis.YeniUfuklarData;
    const rel = (id) => state.diplomacy.find((d) => d.countryId === id);
    for (const id of ["almanya", "japonya"])
      Object.assign(rel(id), {
        alliance: true,
        pact: true,
        trade: true,
        relation: 75,
        trust: 70,
      });
    state.money = 1e9;
    D.rivalWars.ensure(state).wars.push({
      id: "rw-e2e",
      a: "japonya",
      b: "almanya",
      start: state.day,
      front: 60,
      phase: "active",
      support: null,
    });
    D.diplomacy.allyRequestTick(state, () => 0);
    render();
    const list = document.getElementById("diplomacy-list");
    const neutral = list.querySelector('[data-ally-answer="neutral"]');
    const mediateText =
      list.querySelector('[data-rw-action="mediate"]')?.textContent ?? "";
    const flagText = list.textContent;
    const box = neutral?.getBoundingClientRect();
    neutral?.click();
    return {
      neutral: Boolean(neutral),
      tall: box ? box.height >= 44 : false,
      closed: state.allyRequest === null,
      rels: [rel("almanya").relation, rel("japonya").relation],
      mediateText,
      trustFlag: /güven 70/.test(flagText),
    };
  });
  add(
    "İki müttefik savaşta: Tarafsız kal çıkar, ikisiyle −4, istek kapanır",
    risk.neutral &&
      risk.tall &&
      risk.closed &&
      risk.rels.every((r) => r === 71),
    JSON.stringify(risk),
  );
  add(
    "Arabulucu düğmesi kabul şansını, ittifak bayrağı güveni yazar",
    /kabul %\d+/.test(risk.mediateText) && risk.trustFlag,
    JSON.stringify(risk),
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
