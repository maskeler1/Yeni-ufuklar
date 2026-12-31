"use strict";

// FAZ 1 — Temel yapı / çekirdek mekanik doğrulaması:
// sayfa açılıyor mu, oyuncu kontrolü (menü, seçim, duraklat, hız) çalışıyor mu,
// temel hareket (gün akışı) ilerliyor mu, panel/kamera görünümü render ediliyor mu.

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];

  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  // 1) Sayfa ve iskelet
  const title = await page.title();
  add("Sayfa başlığı yüklendi", title.includes("NOVA"), title);
  add("Üst çubuk (HUD) görünür", await page.isVisible("#pause-button"));
  add("Konsol/istek hatası yok", errors.length === 0, errors.join(" | "));

  // 2) Menü / oyuncu kontrolü: kurulum penceresi ve ülke seçimi
  const dialogOpen = await page.evaluate(
    () => document.querySelector("#setup-dialog").open,
  );
  add("Kurulum penceresi açıldı", dialogOpen === true);
  const countryCount = await page.locator(".country-option").count();
  add(
    "6 başlangıç ülkesi listelendi",
    countryCount === 6,
    `sayı=${countryCount}`,
  );
  const startDisabled = await page.locator("#start-button").isDisabled();
  add("Ülke seçilmeden başlat kapalı", startDisabled === true);

  const modeMenu = await page.evaluate(() => ({
    selectGone: !document.querySelector("#mode-select"),
    hint: document.querySelector("#setup-hint-text")?.textContent ?? "",
  }));
  add(
    "Mod seçimi yok; ipucu sonsuz oyunu anlatıyor",
    modeMenu.selectGone === true && modeMenu.hint.includes("Sonsuz oyun"),
    JSON.stringify(modeMenu),
  );

  await page.click('.country-option[data-country="turkiye"]');
  const startEnabled = !(await page.locator("#start-button").isDisabled());
  add("Ülke seçimi başlat düğmesini açtı", startEnabled);

  // 3) Oyunu başlat — temel sahne
  await page.click("#start-button");
  await page.waitForTimeout(200);
  const boot = await page.evaluate(() => ({
    hasState: typeof state !== "undefined" && state !== null,
    day: state && state.day,
    country: state && state.countryId,
    dialogClosed: !document.querySelector("#setup-dialog").open,
  }));
  add(
    "Oyun durumu oluştu",
    boot.hasState && boot.day === 1 && boot.country === "turkiye",
    JSON.stringify(boot),
  );
  add("Kurulum penceresi kapandı", boot.dialogClosed);

  const modeSaved = await page.evaluate(async () => {
    await persistGame(false);
    const saved = JSON.parse(
      localStorage.getItem("yeni-ufuklar-save-v1-slot-1"),
    );
    return {
      stateMode: state.mode,
      savedMode: saved && saved.state && saved.state.mode,
    };
  });
  add(
    "Oyun hep sonsuz modda; mod kayda yazılıyor",
    modeSaved.stateMode === "endless" && modeSaved.savedMode === "endless",
    JSON.stringify(modeSaved),
  );

  // 4) Temel hareket: gün akışı elle ilerletiliyor
  const moved = await page.evaluate(() => {
    const before = state.day;
    advanceDay();
    advanceDay();
    return {
      before,
      after: state.day,
      history: state.history.length,
      money: state.money,
    };
  });
  add(
    "Gün akışı ilerliyor (hareket)",
    moved.after === moved.before + 2,
    JSON.stringify(moved),
  );
  add(
    "Tarihçe günlere göre büyüyor",
    moved.history === 3,
    `girdi=${moved.history}`,
  );

  // 5) Oyuncu kontrolü: duraklat / devam
  const pause1 = await page.evaluate(() => {
    state.paused = false;
    render();
    return state.paused;
  });
  await page.click("#pause-button");
  const pause2 = await page.evaluate(() => state.paused);
  const pauseIcon = await page.textContent("#pause-icon");
  add(
    "Duraklat düğmesi çalışıyor",
    pause1 === false && pause2 === true && pauseIcon.trim() === "▶",
    `icon=${pauseIcon}`,
  );

  // 6) Hız kontrolü
  await page.selectOption("#speed-select", "2");
  const speed = await page.inputValue("#speed-select");
  add("Hız kontrolü çalışıyor (yalnız1×/2×)", speed === "2", speed);
  const speedOptions = await page.$$eval("#speed-select option", (os) =>
    os.map((o) => o.value),
  );
  add(
    "Hız seçenekleri yalnız 1× ve 2× (0.43.0)",
    JSON.stringify(speedOptions) === '["1","2"]',
    JSON.stringify(speedOptions),
  );

  // 7) Kamera/görünüm: tüm paneller render edildi mi
  const panels = await page.evaluate(() => {
    // 0.18.0: gizli gruplardaki uzun listeler grup açılınca çizilir.
    const countIn = (group, selector) => {
      const back = activeSideTab;
      setSideTab(group);
      const n = document.querySelectorAll(selector).length;
      setSideTab(back);
      return n;
    };
    return {
      regions: document.querySelectorAll(".region-card").length,
      research: document.querySelectorAll(".research-card").length,
      diplomacy: document.querySelectorAll(".diplomacy-card").length,
      laws: countIn("devlet", ".law-row"),
      history: document.querySelectorAll(".history-row").length,
      // 0.28.0: kilitli başarımlar düğmeyle açılır.
      achievements: (() => {
        const back = activeSideTab;
        setSideTab("kayitlar");
        document.querySelector('[data-ach-locked="show"]')?.click();
        const n = document.querySelectorAll(".achievement-chip").length;
        setSideTab(back);
        return n;
      })(),
      advisor: document.querySelectorAll(".advisor-card").length,
      events: document.querySelectorAll(".event-item").length,
      money: document.querySelector("#money-value").textContent,
    };
  });
  add("Bölgeler render edildi", panels.regions === 3, `=${panels.regions}`);
  add(
    "Araştırma kartları render edildi",
    panels.research === 18, // 0.47.0: +6 çağ konusu; 0.0.0-a27 — Yapay zekâ çağının 3 konusu çağ gelince çizilir
    `=${panels.research}`,
  );
  add(
    "Diplomasi kartları render edildi",
    panels.diplomacy === 5,
    `=${panels.diplomacy}`,
  );
  add("Yasa kartları render edildi", panels.laws === 5, `=${panels.laws}`);
  add(
    // Hazine, gıda, bilim (enerji 1. aşamada kalktı).
    "Kaynak tarihçesi render edildi",
    panels.history === 3,
    `=${panels.history}`,
  );
  add(
    "Başarımlar render edildi",
    panels.achievements === 40, // 0.47.0
    `=${panels.achievements}`,
  );
  add(
    "Danışman kartı render edildi",
    panels.advisor >= 1,
    `=${panels.advisor}`,
  );
  add("Günlük gündem render edildi", panels.events >= 1, `=${panels.events}`);
  add(
    "Hazine üst çubukta ülke parasıyla görünüyor",
    /^₺\d/.test(panels.money),
    panels.money,
  );

  // 8) Etkileşim: yatırım butonu çalışıyor mu (çekirdek mekanik)
  const invest = await page.evaluate(() => {
    const farmsBefore = state.farms;
    state.money = 5000;
    render();
    const button = document.querySelector('.project-card[data-project="farm"]');
    button.disabled = false;
    button.click();
    return {
      farmsBefore,
      farmsAfter: state.farms,
      money: state.money,
      toast: document.querySelector("#toast").textContent,
    };
  });
  add(
    "Yatırım etkileşimi çalışıyor",
    invest.farmsAfter === invest.farmsBefore + 1 && invest.money === 5000 - 160,
    JSON.stringify(invest),
  );

  // 9) Hız kısayolları: 1/2 kademe seçer; 3 hız seçmez (0.43.0, oyun donmaz).
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("2");
  const speedAfter2 = await page.evaluate(
    () => document.querySelector("#speed-select").value,
  );
  await page.keyboard.press("3");
  const speedAfter3 = await page.evaluate(
    () => document.querySelector("#speed-select").value,
  );
  await page.keyboard.press("1");
  const speedAfter1 = await page.evaluate(
    () => document.querySelector("#speed-select").value,
  );
  add(
    "Hız kısayolu 2 → 2× seçiyor",
    speedAfter2 === "2",
    `=${JSON.stringify(speedAfter2)}`,
  );
  add(
    // 0.43.0 — yalnız iki hız var; 3 tuşu hızı değiştirmez.
    "Hız kısayolu 3 hızı değiştirmiyor",
    speedAfter3 === "2",
    `=${JSON.stringify(speedAfter3)}`,
  );
  add(
    "Hız kısayolu 1 → 1× seçiyor",
    speedAfter1 === "1",
    `=${JSON.stringify(speedAfter1)}`,
  );

  add(
    "Etkileşim sonrası konsol hatası yok",
    errors.length === 0,
    errors.join(" | "),
  );

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("FAZ 1 doğrulama çöktü:", error);
  process.exit(1);
});
