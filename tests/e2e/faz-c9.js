"use strict";

// FAZ C9 — Doğal afetler e2e kontrolü:
// rapor alanları (ülke/şehir/ölüm/hasar/yeniden yapılanma), panel + dialog,
// bakanlıkların birlikte çalışması, oyuncu yardımı (onay şartı),
// yeniden yapılanma, eski kayıt, konsol temizliği.
//
// Çalıştırma: node tests/e2e/faz-c9.js   (sunucu 8080 açıkken)

const { openGame, report } = require("./harness");

// rng sırası: [şans, tür, ülkeSeç, şiddet, ölüm, hasar, ...]
// şans 0.02 < 0.035 (0.47.0) ✓ · ülke0.1 <0.35 → YEREL afet
const LOCAL_SEQ = [0.02, 0.4, 0.1, 0.5, 0.5, 0.5, 0.5];
// ülke0.9 ≥0.35 → YABANCI afet
const FOREIGN_SEQ = [0.02, 0.4, 0.9, 0.5, 0.5, 0.5, 0.5];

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

  // ---- 1 API +10 tür ----
  const init = await page.evaluate(() => {
    const D = globalThis.YeniUfuklarData.disaster;
    return {
      hasApi:
        Boolean(D) &&
        typeof D.advance === "function" &&
        typeof D.tickDaily === "function" &&
        typeof D.sendAid === "function",
      types: D?.TYPES?.length ?? 0,
      hasState: Boolean(state.disaster),
      panelHidden: document.getElementById("disaster-panel")?.hidden,
      dialogExists: Boolean(document.getElementById("disaster-dialog")),
    };
  });
  add(
    "Afet API'si +10 tür yüklü",
    init.hasApi && init.types === 10 && init.hasState && init.dialogExists,
    JSON.stringify(init),
  );

  // ---- 2 Yerel afet tetik → rapor alanları ----
  const local = await page.evaluate((seq) => {
    const D = globalThis.YeniUfuklarData.disaster;
    let i = 0;
    const rng = () => seq[Math.min(i++, seq.length - 1)];
    state.day = 20;
    state.money = 8000;
    state.stability = 70;
    state.disaster.lastDay = 0;
    state.disaster.reports = [];
    const rep = D.advance(state, rng);
    render();
    const panel = document.getElementById("disaster-panel");
    return {
      rep,
      money: state.money,
      stability: state.stability,
      active: state.disaster.active,
      panelHidden: panel?.hidden,
      bodyText:
        document
          .getElementById("disaster-body")
          ?.textContent.replace(/\s+/g, " ")
          .trim() ?? "",
    };
  }, LOCAL_SEQ);
  add(
    "Yerel afet raporu: ülke/şehir/ölüm/hasar/yeniden yapılanma",
    local.rep &&
      local.rep.domestic === true &&
      local.rep.countryName.length > 0 &&
      local.rep.city.length > 0 &&
      local.rep.deaths > 0 &&
      local.rep.damage > 0 &&
      local.rep.reconstructionDays > 0 &&
      local.money < 8000 &&
      local.stability < 70 &&
      local.active &&
      local.panelHidden === false,
    JSON.stringify({
      type: local.rep?.type,
      country: local.rep?.countryName,
      city: local.rep?.city,
      deaths: local.rep?.deaths,
      damage: local.rep?.damage,
      recon: local.rep?.reconstructionDays,
      money: local.money,
      stab: local.stability,
    }),
  );
  add(
    "Panel ölüm/hasar/şiddet + müdahale eden bakanlıkları gösteriyor",
    /Ölüm/.test(local.bodyText) &&
      /Hasar/.test(local.bodyText) &&
      /Müdahale eden bakanlıklar/.test(local.bodyText) &&
      /Müdahale kalitesi/.test(local.bodyText) &&
      /Yeniden yapılanma/.test(local.bodyText),
    local.bodyText.slice(0, 200),
  );

  // ---- 3 Dialog: dl/dt/dd yapısı + alanlar ----
  const dialog = await page.evaluate(() => {
    document
      .querySelector('#disaster-body [data-action="disaster-open"]')
      ?.click();
    const d = document.getElementById("disaster-dialog");
    const dl = document.getElementById("disaster-report");
    const terms = [...(dl?.querySelectorAll("dt") ?? [])].map((x) =>
      x.textContent.trim(),
    );
    const defs = [...(dl?.querySelectorAll("dd") ?? [])].map((x) =>
      x.textContent.trim(),
    );
    const direct = dl
      ? [...dl.children].every((c) => ["DT", "DD"].includes(c.tagName))
      : false;
    return {
      open: Boolean(d?.open),
      isDl: dl?.tagName === "DL",
      direct,
      terms,
      defs,
      aidDisabled: document.getElementById("disaster-aid")?.disabled,
      note: document.getElementById("disaster-note")?.textContent ?? "",
    };
  });
  add(
    "Dialog raporu dl/dt/dd ile alanları listeler",
    dialog.open &&
      dialog.isDl &&
      dialog.direct &&
      dialog.terms.length === 7 &&
      [
        "Ülke",
        "Şehir / Bölge",
        "Ölüm",
        "Hasar",
        "Yeniden yapılanma",
        "Müdahale eden bakanlıklar",
        "Müdahale kalitesi",
      ].every((k) => dialog.terms.includes(k)) &&
      dialog.defs.every((v) => v.length > 0) &&
      dialog.aidDisabled === false,
    JSON.stringify({ terms: dialog.terms, defs: dialog.defs.slice(0, 4) }),
  );

  // ---- 4 Bakanlıklar birlikte çalışır: güçlü ekip daha az hasar ----
  const ministries = await page.evaluate((seq) => {
    const D = globalThis.YeniUfuklarData.disaster;
    const build = (ability) => {
      const st = {
        day: 25,
        countryId: "turkiye",
        money: 9000,
        stability: 70,
        ended: false,
        disaster: null,
        diplomacy: [],
        cabinet: null,
      };
      D.normalizeState(st);
      // Bakan atamaları: yetkeni ayarla
      const pool = [];
      const appointed = {};
      const map = {
        icisleri: "order",
        saglik: "health",
        ulasim: "transport",
        tarim: "agriculture",
        hazine: "treasury",
        enerji: "energy",
      };
      for (const [minId, domain] of Object.entries(map)) {
        const id = `m-${minId}`;
        appointed[minId] = id;
        pool.push({
          id,
          name: `Bakan ${minId}`,
          ability,
          expertise: domain,
          popularity: 60,
          loyalty: 60,
        });
      }
      st.cabinet = { appointed, pool };
      return st;
    };
    const mk = (vals) => {
      let i = 0;
      return () => vals[Math.min(i++, vals.length - 1)];
    };
    const strong = D.advance(build(95), mk(seq));
    const weak = D.advance(build(15), mk(seq));
    return { strong, weak };
  }, LOCAL_SEQ);
  add(
    "Bakanlıklar birlikte çalışır: güçlü ekip ölüm/hasarı azaltır",
    ministries.strong &&
      ministries.weak &&
      ministries.strong.type === ministries.weak.type &&
      ministries.strong.severity === ministries.weak.severity &&
      ministries.strong.deaths < ministries.weak.deaths &&
      ministries.strong.damage < ministries.weak.damage &&
      ministries.strong.responseScore > ministries.weak.responseScore &&
      ministries.strong.reconstructionDays < ministries.weak.reconstructionDays,
    JSON.stringify({
      type: ministries.strong?.type,
      strong: `${ministries.strong?.deaths}ölüm/%${ministries.strong?.responseScore}`,
      weak: `${ministries.weak?.deaths}ölüm/%${ministries.weak?.responseScore}`,
    }),
  );

  // ---- 5 İZİNSİZ YARDIM YOK ----
  const unauthorized = await page.evaluate(() => {
    const D = globalThis.YeniUfuklarData.disaster;
    const before = {
      money: state.money,
      stability: state.stability,
      left: state.disaster.active?.left,
      aidTotal: state.disaster.aidTotal ?? 0,
    };
    const attempts = [undefined, {}, { approved: false }, { amount: 999 }].map(
      (opts) => {
        const r = D.sendAid(state, opts);
        return { ok: r.ok, error: r.error, unauthorized: r.unauthorized };
      },
    );
    return {
      attempts,
      before,
      after: {
        money: state.money,
        stability: state.stability,
        left: state.disaster.active?.left,
        aidTotal: state.disaster.aidTotal ?? 0,
      },
    };
  });
  add(
    "İzinsiz yardım reddedilir ve hiçbir etki uygulamaz",
    unauthorized.attempts.every(
      (a) =>
        a.ok === false && a.error === "not-approved" && a.unauthorized === true,
    ) &&
      JSON.stringify(unauthorized.before) ===
        JSON.stringify(unauthorized.after),
    JSON.stringify(unauthorized.attempts),
  );

  // ---- 6 Onaylı yerel yardım (dialog UI) ----
  const aid = await page.evaluate(() => {
    const before = {
      money: state.money,
      stability: state.stability,
      left: state.disaster.active?.left,
      aidTotal: state.disaster.aidTotal ?? 0,
      // 0.35.0 — yardım bedeli gelirle büyür.
      cost: globalThis.YeniUfuklarData.config.price(state, 150),
    };
    document.getElementById("disaster-aid")?.click();
    return {
      before,
      after: {
        money: state.money,
        stability: state.stability,
        left: state.disaster.active?.left,
        aidTotal: state.disaster.aidTotal ?? 0,
      },
      dialogOpen: document.getElementById("disaster-dialog")?.open,
      events: document.getElementById("event-list")?.textContent ?? "",
    };
  });
  add(
    "Onaylı yerel yardım: hazine −, istikrar +, yeniden yapılanma hızlanır",
    aid.after.money === aid.before.money - aid.before.cost &&
      aid.after.stability > aid.before.stability &&
      aid.after.left < aid.before.left &&
      aid.after.aidTotal > aid.before.aidTotal &&
      aid.dialogOpen === false,
    JSON.stringify(aid),
  );
  const aidChronicle = await page.evaluate(() => {
    const entries = state.chronicle ?? [];
    return entries
      .filter((e) => e.type === "afet" || /yardım/i.test(e.detail ?? ""))
      .map((e) => `${e.title} · ${e.detail}`)
      .slice(0, 3);
  });
  add(
    "Yardım olaya ve kroniğe yazılıyor",
    aidChronicle.length > 0 && aidChronicle.some((x) => /yardım/i.test(x)),
    aidChronicle.join(" | ").slice(0, 180) || "kayıt yok",
  );

  // ---- 7 Yabancı afet + ilişki kazancı ----
  const foreign = await page.evaluate((seq) => {
    const D = globalThis.YeniUfuklarData.disaster;
    let i = 0;
    const rng = () => seq[Math.min(i++, seq.length - 1)];
    state.day = 60;
    state.money = 9000;
    state.disaster.lastDay = 0;
    state.disaster.reports = [];
    state.disaster.active = null;
    state.disaster.aidSent = {};
    const rep = D.advance(state, rng);
    if (rep && !state.diplomacy.find((d) => d.countryId === rep.countryId)) {
      state.diplomacy.push({
        countryId: rep.countryId,
        relation: 30,
        trade: false,
        pact: false,
        alliance: false,
      });
    }
    const before = state.diplomacy.find(
      (d) => d.countryId === rep?.countryId,
    )?.relation;
    const res = D.sendAid(state, { approved: true });
    const after = state.disaster.reports[0];
    return {
      domestic: rep?.domestic,
      country: rep?.countryName,
      city: rep?.city,
      before,
      after: state.diplomacy.find((d) => d.countryId === rep?.countryId)
        ?.relation,
      aidOk: res.ok,
      aidGain: res.gain,
      active: state.disaster.active,
      reports: state.disaster.reports.length,
      last: after,
    };
  }, FOREIGN_SEQ);
  add(
    "Yabancı afet raporu + onaylı yardım ilişki kazandırır",
    foreign.domestic === false &&
      foreign.country &&
      foreign.city &&
      foreign.aidOk === true &&
      foreign.aidGain > 0 &&
      foreign.after > foreign.before &&
      foreign.active === null &&
      foreign.reports >= 1,
    JSON.stringify(foreign),
  );

  // ---- 8 Yeniden yapılanma ----
  const recon = await page.evaluate((seq) => {
    const D = globalThis.YeniUfuklarData.disaster;
    let i = 0;
    const rng = () => seq[Math.min(i++, seq.length - 1)];
    state.day = 80;
    state.money = 9000;
    state.stability = 60;
    state.disaster.lastDay = 0;
    state.disaster.reports = [];
    state.disaster.active = null;
    D.advance(state, rng);
    const total = state.disaster.active?.reconstructionDays ?? 0;
    let last = null;
    for (let k = 0; k < total + 2; k++) {
      const tick = D.tickDaily(state, () => 0.5);
      if (!tick) break;
      last = tick;
      if (tick.reconstructed) break;
    }
    return {
      total,
      done: last?.reconstructed,
      active: state.disaster.active,
      reconstructed: state.disaster.reconstructed,
      stability: state.stability,
    };
  }, LOCAL_SEQ);
  add(
    "Yeniden yapılanma geri sayar ve tamamlanınca kapanır",
    recon.total > 0 &&
      recon.done === true &&
      recon.active === null &&
      recon.reconstructed >= 1,
    JSON.stringify(recon),
  );

  // ---- 9 Eski kayıt ----
  const legacy = await page.evaluate(() => {
    const D = globalThis.YeniUfuklarData.disaster;
    const old = { day: 4, countryId: "turkiye" };
    D.normalizeState(old);
    const dirty = {
      day: 9,
      disaster: {
        lastDay: -2,
        reports: [{ type: "deprem", countryId: "x" }, "bad"],
      },
    };
    D.normalizeState(dirty);
    return {
      hasDisaster: Boolean(old.disaster),
      active: old.disaster.active,
      reports: old.disaster.reports.length,
      dirtyReports: dirty.disaster.reports.length,
      canAdvance: typeof D.advance === "function",
    };
  });
  add(
    "Eski kayıt (disaster alanı yok) bozulmadan tamamlanıyor",
    legacy.hasDisaster &&
      legacy.active === null &&
      legacy.reports === 0 &&
      legacy.dirtyReports === 1 &&
      legacy.canAdvance,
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
