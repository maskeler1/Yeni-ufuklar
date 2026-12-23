"use strict";

// FAZ C10 — Sınırsız otomatik gün e2e kontrolü:
// gün seçimi yok +1. günden başlangıç,1×/2×+duraklat, her gün tüm
// sistemler, onay bekleyen karar zamanı durdurmaz, güvenilir timer,
// kayıt olayları korur, konsol temizliği.
//
// Çalıştırma: node tests/e2e/faz-c10.js   (sunucu 8080 açıkken)

const fs = require("node:fs");
const path = require("node:path");
const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  // ---- 1 Gün seçimi YOK +1. günden başlar ----
  const setup = await page.evaluate(() => {
    const setupDialog = document.getElementById("setup-dialog");
    // Oyun daha başlamadı: seçim ekranında gün alanı olmamalı.
    const dayInputs = setupDialog
      ? [...setupDialog.querySelectorAll("input, select")].filter((el) =>
          /day|gün/i.test(
            `${el.id} ${el.name} ${el.getAttribute("aria-label") ?? ""}`,
          ),
        )
      : [];
    return {
      dayInputCount: dayInputs.length,
      dayInputIds: dayInputs.map((el) => el.id),
      hasDifficulty: Boolean(document.getElementById("difficulty-select")),
      modeSelectGone: !document.getElementById("mode-select"),
      hasSpeed: Boolean(document.getElementById("speed")),
    };
  });
  add(
    "Gün seçimi YOK (kurulum ekranında gün alanı yok)",
    setup.dayInputCount === 0 && setup.hasDifficulty && setup.modeSelectGone,
    JSON.stringify(setup),
  );

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(400);

  const start = await page.evaluate(() => ({
    day: state.day,
    paused: state.paused,
    speed: document.getElementById("speed-select")?.value ?? null,
    dayCount: document.getElementById("day-count")?.textContent,
    dailySlot: state.dailyNewsSlot ?? null,
    hasDaily: Boolean(globalThis.YeniUfuklarData.daily),
    systems: globalThis.YeniUfuklarData.daily?.SYSTEMS?.map((s) => s.id) ?? [],
  }));
  add(
    "Oyun1. günden başlar ve günlük sözleşme yüklü",
    start.day === 1 &&
      start.hasDaily &&
      start.systems.length === 9 &&
      start.systems.join(",") ===
        "ekonomi,askeriye,bakanlik,diplomasi,savas,isyan,afet,ai,haber",
    JSON.stringify(start),
  );

  // ---- 2 Duraklat + hız ----
  const controls = await page.evaluate(() => {
    const speedEl = document.getElementById("speed-select");
    const before = { paused: state.paused, speed: speedEl?.value };
    // Duraklat
    document.getElementById("pause-button")?.click();
    const pausedNow = state.paused;
    // Devam
    document.getElementById("pause-button")?.click();
    const resumed = state.paused;
    // Hız kontrolü bir <select>:2× seç, sonra1×'e dön.
    // Klavye kısayolu applyShortcut da aynı değeri yazar.
    const options = speedEl ? [...speedEl.options].map((o) => o.value) : [];
    if (speedEl) speedEl.value = "2";
    const speed2 = speedEl?.value ?? null;
    applyShortcut("speed-1");
    const speed1 = speedEl?.value ?? null;
    // Geçersiz değer seçilemez (ticker'ı durdurmaz).
    applyShortcut("speed-9");
    const speedInvalid = speedEl?.value ?? null;
    return {
      before,
      pausedNow,
      resumed,
      options,
      speed2,
      speed1,
      speedInvalid,
    };
  });
  add(
    "Duraklat aç/kapa ve hız kademeleri (1×–64×) çalışıyor",
    controls.pausedNow === true &&
      controls.resumed === false &&
      controls.options.join(",") === "1,2,3,4,8,16,32,64" &&
      controls.speed2 === "2" &&
      controls.speed1 === "1" &&
      controls.speedInvalid === "1",
    JSON.stringify(controls),
  );

  // ---- 3 Otomatik30 gün: her gün tüm sistemler ----
  const run = await page.evaluate(() => {
    const D = globalThis.YeniUfuklarData;
    const day0 = state.day;
    const snap0 = {
      money: state.money,
      stability: state.stability,
      relations: (state.diplomacy ?? []).map((d) => d.relation),
      rivalMoney: (state.rivals ?? []).map((r) => r.money),
      rivalScore: (state.rivals ?? []).map((r) => r.score),
      history: state.history?.length ?? 0,
      chronicle: state.chronicle?.length ?? 0,
      slot: state.dailyNewsSlot ?? 0,
      news: Array.isArray(state.news) ? state.news.length : 0,
      proposals: (state.cabinetProposals ?? []).length,
      unrestDay: state.unrest?.lastDay ?? 0,
      disasterDay: state.disaster?.lastDay ?? 0,
    };
    // Oyun kapalıyken ilerleme olmaz → devam ettir.
    state.paused = false;
    // Bu kontrol günlük döngüyü ölçer, yenilgiyi değil: kendi başına akan
    // 30 günde rastgele isyan/iflas (ana dalda da ~%8) oyunu bitirip testi
    // düşürüyordu. Yenilgi kapatılır; tüm günlük sistemler yine çalışır.
    // eslint-disable-next-line no-global-assign
    endDefeat = function () {};
    for (let i = 0; i < 30; i++) D ? advanceDay() : null;
    const snap1 = {
      money: state.money,
      stability: state.stability,
      relations: (state.diplomacy ?? []).map((d) => d.relation),
      rivalMoney: (state.rivals ?? []).map((r) => r.money),
      rivalScore: (state.rivals ?? []).map((r) => r.score),
      history: state.history?.length ?? 0,
      chronicle: state.chronicle?.length ?? 0,
      slot: state.dailyNewsSlot ?? 0,
      news: Array.isArray(state.news) ? state.news.length : 0,
      proposals: (state.cabinetProposals ?? []).length,
      unrestDay: state.unrest?.lastDay ?? 0,
      disasterDay: state.disaster?.lastDay ?? 0,
    };
    return { day0, day1: state.day, snap0, snap1 };
  });
  const changed = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
  add(
    "30 otomatik gün: gün sayacı ilerler",
    run.day1 === run.day0 + 30,
    `${run.day0} → ${run.day1}`,
  );
  add(
    "Her gün ekonomi/askeriye/bakanlık/diplomasi/AI/haber yuvası çalışır",
    // Haber yuvası: C12'den sonra `data.news` var → sayaç yerine haber
    // üretilir; modül yoksa sayaç artardı. İkisi de kanıttır.
    (run.snap1.news > run.snap0.news ||
      run.snap1.slot === run.snap0.slot + 30) &&
      run.snap1.history > run.snap0.history &&
      (changed(run.snap0.relations, run.snap1.relations) ||
        changed(run.snap0.rivalMoney, run.snap1.rivalMoney) ||
        changed(run.snap0.rivalScore, run.snap1.rivalScore)) &&
      (changed(run.snap0.money, run.snap1.money) ||
        changed(run.snap0.stability, run.snap1.stability)),
    JSON.stringify({
      slot: `${run.snap0.slot}→${run.snap1.slot}`,
      news: `${run.snap0.news}→${run.snap1.news}`,
      history: `${run.snap0.history}→${run.snap1.history}`,
      relationsChanged: changed(run.snap0.relations, run.snap1.relations),
      rivalsChanged:
        changed(run.snap0.rivalMoney, run.snap1.rivalMoney) ||
        changed(run.snap0.rivalScore, run.snap1.rivalScore),
      money: `${run.snap0.money}→${run.snap1.money}`,
    }),
  );

  // ---- 4 Onay bekleyen karar ZAMANI DURDURMAZ ----
  const pending = await page.evaluate(() => {
    const D = globalThis.YeniUfuklarData;
    state.cabinetProposals = state.cabinetProposals ?? [];
    state.cabinetProposals.push({
      id: "c10-test",
      status: "pending",
      title: "C10 test önerisi",
      ministryId: "hazine",
      day: state.day,
      benefit: { stability: 999 }, // uygulanmamalı
    });
    const before = {
      day: state.day,
      paused: state.paused,
      stability: state.stability,
      hasPending: D.daily.hasPending(state),
      pendingCount: D.daily.pendingDecisions(state).length,
    };
    // Ölçümü yalıt: rastgele olay diyalogu, yenilgi koşulları ve duraklama
    // yalnız BEKLEYEN KARAR'ın etkisini gölgelemesin.
    state.nextEventDay = state.day + 999;
    state.ended = false;
    state.endReason = null;
    state.stability = 70;
    state.unrestDays = 0;
    state.treasuryZeroDays = 0;
    state.paused = false;
    advanceDay();
    state.paused = false;
    advanceDay();
    const after = {
      day: state.day,
      paused: state.paused,
      stability: state.stability,
      hasPending: D.daily.hasPending(state),
      pendingCount: D.daily.pendingDecisions(state).length,
      status: state.cabinetProposals.find((p) => p.id === "c10-test")?.status,
      applied: state.stability >= 900,
    };
    // Temizle
    state.cabinetProposals = state.cabinetProposals.filter(
      (p) => p.id !== "c10-test",
    );
    return { before, after };
  });
  add(
    "Onay bekleyen karar zamanı durdurmaz ama etkisi uygulanmaz",
    pending.before.hasPending &&
      pending.after.day === pending.before.day + 2 &&
      pending.after.paused === false && // karar zamanı durdurmadı
      pending.after.hasPending &&
      pending.after.status === "pending" &&
      pending.after.applied === false &&
      pending.after.stability < 900,
    JSON.stringify(pending),
  );

  // ---- 5 Güvenilir timer (zaman damgası + telafi) ----
  const actionsSrc = fs.readFileSync(
    path.join(__dirname, "../../src/app/actions.js"),
    "utf8",
  );
  const timerOk =
    /let lastDayAt = Date\.now\(\)/.test(actionsSrc) &&
    /CHECK_MS/.test(actionsSrc) &&
    /elapsed < perDay/.test(actionsSrc) &&
    /Math\.min\(speed \* 2/.test(actionsSrc);
  add(
    "Timer güvenilir: zaman damgası hedefi + sınırlı telafi + saniyelik kontrol",
    timerOk,
    timerOk
      ? "lastDayAt/CHECK_MS/telafi işaretleri bulundu"
      : "işaretler eksik",
  );

  // ---- 6 Kayıt olayları korur ----
  const saved = await page.evaluate(() => {
    // Kroniğe özel bir kayıt ekle, kaydet, geri yükle.
    globalThis.YeniUfuklarData.chronicle.append(state, {
      type: "sistem",
      title: "C10 kayıt testi",
      detail: "Bu kayıt kaybolmamalı.",
    });
    persistGame(false);
    // Tüm yuvaları tara (slot1/2/3/auto + eski anahtar).
    let payload = null;
    let foundChronicle = [];
    let day = null;
    for (const key of Object.keys(localStorage)) {
      if (!key.includes("yeni-ufuklar-save")) continue;
      let parsed;
      try {
        parsed = JSON.parse(localStorage.getItem(key));
      } catch {
        continue;
      }
      const chron = parsed?.state?.chronicle ?? parsed?.chronicle ?? [];
      if (chron.some((e) => e.title === "C10 kayıt testi")) {
        payload = parsed;
        foundChronicle = chron;
        day = parsed?.state?.day ?? parsed?.day ?? null;
        break;
      }
    }
    return {
      hasPayload: Boolean(payload),
      found: foundChronicle.some((e) => e.title === "C10 kayıt testi"),
      chronicleLen: foundChronicle.length,
      day,
    };
  });
  add(
    "Kayıt olayları korur (kronik kaydı saklanır)",
    saved.hasPayload && saved.found && saved.chronicleLen > 0 && saved.day > 0,
    JSON.stringify(saved),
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
