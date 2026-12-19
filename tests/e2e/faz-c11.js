"use strict";

// FAZ C11 — AI ülkeler e2e kontrolü:
//6 hedef alanı, panel (hedefler + memnuniyet), günlük tik,
// **oyuncuya ayrıcalık YOK** (aynı rapor/fonksiyon), eski kayıt, konsol.
//
// Çalıştırma: node tests/e2e/faz-c11.js   (sunucu 8080 açıkken)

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

  // ---- 1 API +6 alan ----
  const init = await page.evaluate(() => {
    const A = globalThis.YeniUfuklarData.aiGoals;
    return {
      hasApi:
        Boolean(A) &&
        typeof A.tickDaily === "function" &&
        typeof A.satisfactionOf === "function" &&
        typeof A.report === "function",
      domains: A?.DOMAINS?.map((d) => d.id) ?? [],
      panel: Boolean(document.getElementById("ai-panel")),
      body: Boolean(document.getElementById("ai-body")),
      hasState: Boolean(state.aiGoals),
    };
  });
  add(
    "AI hedefleri API'si +6 alan yüklü",
    init.hasApi &&
      init.domains.join(",") ===
        "ekonomik,siyasi,diplomatik,savunma,ic,ticaret" &&
      init.panel &&
      init.body &&
      init.hasState,
    JSON.stringify(init),
  );

  // ---- 2 Panel: oyuncu + rakipler, memnuniyet0-100 ----
  const panel = await page.evaluate(() => {
    render();
    const rows = [...document.querySelectorAll("#ai-body .ai-row")].map(
      (r) => ({
        name: r.querySelector(".ai-name")?.textContent ?? "",
        sat: r.querySelector(".ai-sat")?.textContent ?? "",
        goals: [...r.querySelectorAll(".ai-goal")].map((g) =>
          g.textContent.trim(),
        ),
        isPlayer: r.classList.contains("is-player"),
      }),
    );
    const fair = document.querySelector(".ai-fair")?.textContent ?? "";
    return { rows, fair };
  });
  add(
    "Panel oyuncu + rakipleri memnuniyet ve hedeflerle gösteriyor",
    panel.rows.length >= 3 &&
      panel.rows.some((r) => r.isPlayer) &&
      panel.rows.filter((r) => !r.isPlayer).length >= 2 &&
      panel.rows.every((r) => /^\d{1,3}$/.test(r.sat)) &&
      panel.rows.every((r) => {
        const n = Number(r.sat);
        return n >= 0 && n <= 100;
      }),
    JSON.stringify(panel.rows.map((r) => `${r.name}:${r.sat}`)),
  );
  add(
    "Panel 'oyuncuya ayrıkalık yok' ilkesini yazıyor",
    /ayrıcalık yok/i.test(panel.fair) && /aynı kurallar/i.test(panel.fair),
    panel.fair,
  );

  // ---- 3 Günlük tik: hedefler atanır, memnuniyet hareket eder ----
  const tick = await page.evaluate(() => {
    const A = globalThis.YeniUfuklarData.aiGoals;
    state.paused = false;
    const before = {};
    for (const id of [state.countryId, ...state.rivals.map((r) => r.id)]) {
      before[id] = A.report(state, id);
    }
    for (let i = 0; i < 25; i++) advanceDay();
    const after = {};
    for (const id of [state.countryId, ...state.rivals.map((r) => r.id)]) {
      after[id] = A.report(state, id);
    }
    const changedSat = Object.keys(before).some(
      (id) => before[id].satisfaction !== after[id].satisfaction,
    );
    const anyGoals = Object.values(after).some((r) => r.goals.length > 0);
    const progressOk = Object.values(after).every((r) =>
      r.goals.every((g) => g.progress >= 0 && g.progress <= 1),
    );
    return { before, after, changedSat, anyGoals, progressOk, day: state.day };
  });
  add(
    "25 günlük tik: hedefler atanır ve memnuniyet hareket eder",
    tick.day >= 25 && tick.anyGoals && tick.changedSat && tick.progressOk,
    JSON.stringify({
      day: tick.day,
      anyGoals: tick.anyGoals,
      changedSat: tick.changedSat,
      sample: Object.entries(tick.after).map(
        ([id, r]) => `${id}:${r.satisfaction}(${r.goals.length})`,
      ),
    }),
  );

  // ---- 4 OYUNCUYA AYRICALIK YOK: aynı formül ----
  const fairness = await page.evaluate(() => {
    const A = globalThis.YeniUfuklarData.aiGoals;
    // Oyuncu ve rakibi birebir aynı bağlama getir, aynı hedefleri ver.
    const rival = state.rivals[0];
    const snapshot = {
      money: state.money,
      stability: state.stability,
      tech: state.tech,
      industry: state.industry,
      power: rival.power,
      rMoney: rival.money,
      rStability: rival.stability,
      rTech: rival.tech,
      rIndustry: rival.industry,
    };
    state.money = 3000;
    state.stability = 70;
    state.tech = 4;
    state.industry = 3;
    delete state.military; // oyuncu power = state.tech (rakip power ile aynı)
    rival.money = 3000;
    rival.stability = 70;
    rival.tech = 4;
    rival.industry = 3;
    rival.power = 4;

    const goals = [
      { domain: "ekonomik", target: 4000, current: 3000, done: false, day: 1 },
      { domain: "siyasi", target: 80, current: 70, done: false, day: 1 },
    ];
    A.ensure(state, state.countryId).goals = JSON.parse(JSON.stringify(goals));
    A.ensure(state, rival.id).goals = JSON.parse(JSON.stringify(goals));

    const player = A.satisfactionOf(state, state.countryId);
    const other = A.satisfactionOf(state, rival.id);
    const playerCtx = A.contextOf(state, state.countryId);
    const rivalCtx = A.contextOf(state, rival.id);

    // Geri al
    Object.assign(state, snapshot);
    state.military = state.military ?? { ground: 0 };
    rival.money = snapshot.rMoney;
    rival.stability = snapshot.rStability;
    rival.tech = snapshot.rTech;
    rival.industry = snapshot.rIndustry;
    rival.power = snapshot.power;

    return {
      player,
      other,
      equal: player === other,
      ctxEqual: ["money", "stability", "power", "industry", "tech"].every(
        (k) => playerCtx[k] === rivalCtx[k],
      ),
      inRange: player >= 0 && player <= 100,
    };
  });
  add(
    "OYUNCUYA AYRICALIK YOK: aynı veri → aynı memnuniyet",
    fairness.equal &&
      fairness.ctxEqual &&
      fairness.inRange &&
      fairness.player === fairness.other,
    JSON.stringify(fairness),
  );

  // ---- 5 Rapor ilerlemesi0-100% ----
  const rep = await page.evaluate(() => {
    const A = globalThis.YeniUfuklarData.aiGoals;
    const rep = A.report(state, state.countryId);
    return {
      satisfaction: rep.satisfaction,
      goals: rep.goals.map((g) => ({
        domain: g.domain,
        label: g.label,
        icon: g.icon,
        progress: Math.round(g.progress * 100),
      })),
    };
  });
  add(
    "Rapor etiket/ikon + ilerleme yüzdesi üretiyor",
    rep.goals.every(
      (g) =>
        g.label.length > 3 &&
        g.icon.length > 0 &&
        g.progress >= 0 &&
        g.progress <= 100,
    ),
    JSON.stringify(rep),
  );

  // ---- 6 Eski kayıt ----
  const legacy = await page.evaluate(() => {
    const A = globalThis.YeniUfuklarData.aiGoals;
    const old = { day: 4, countryId: "turkiye" };
    A.normalizeState(old);
    const dirty = {
      aiGoals: {
        abd: {
          goals: [
            { domain: "ekonomik", target: 100, current: 50 },
            { domain: "bozuk", target: 1 },
            "x",
          ],
          satisfaction: 500,
          lastDay: -2,
        },
      },
    };
    A.normalizeState(dirty);
    return {
      hasAiGoals: Boolean(old.aiGoals),
      count: Object.keys(old.aiGoals).length,
      validGoals: dirty.aiGoals.abd.goals.length,
      sat: dirty.aiGoals.abd.satisfaction,
      lastDay: dirty.aiGoals.abd.lastDay,
      canTick: typeof A.tickDaily === "function",
    };
  });
  add(
    "Eski kayıt (aiGoals alanı yok) bozulmadan tamamlanıyor",
    legacy.hasAiGoals &&
      legacy.count === 0 &&
      legacy.validGoals === 1 &&
      legacy.sat === 100 &&
      legacy.lastDay === 0 &&
      legacy.canTick,
    JSON.stringify(legacy),
  );

  // ---- 7 Konsol ----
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
