"use strict";

// FAZ 3 — İçerik doğrulaması:
// 80 olay (0.49.0), 21 araştırma (0.94.0 —), 40 başarım (0.47.0) doğru yükleniyor mu; araştırma akışı,
// kilit/ön koşul, çarpan etkisi ve başarım açılışı çalışıyor mu?

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="almanya"]');
  await page.click("#start-button");
  await page.waitForTimeout(150);

  // 1) İçerik verileri sayfada doğru yüklendi mi
  const content = await page.evaluate(() => ({
    events: globalThis.YeniUfuklarData.randomEvents.length,
    research: globalThis.YeniUfuklarData.researchTopics.length,
    achievements: globalThis.YeniUfuklarData.achievements.length,
    eventTitles: globalThis.YeniUfuklarData.randomEvents.map((e) =>
      globalThis.YeniUfuklarData.i18n.pick(e.title),
    ),
    uniqueEventTitles: new Set(
      globalThis.YeniUfuklarData.randomEvents.map((e) =>
        globalThis.YeniUfuklarData.i18n.pick(e.title),
      ),
    ).size,
  }));
  add("80 rastgele olay yüklendi", content.events === 80, `=${content.events}`);
  add(
    // 0.94.0 — +3 Yapay zekâ çağı konusu.
    "21 araştırma teknolojisi yüklendi",
    content.research === 21,
    `=${content.research}`,
  );
  add(
    "40 başarım yüklendi",
    content.achievements === 40,
    `=${content.achievements}`,
  );
  add("Olay başlıkları benzersiz", content.uniqueEventTitles === 80);

  // 2) Arayüz tüm kartları çiziyor mu
  const cards = await page.evaluate(() => {
    // 0.18.0: gizli gruplardaki uzun listeler grup açılınca çizilir.
    return {
      research: document.querySelectorAll(".research-card").length,
      // 0.28.0: kilitli başarımlar düğmeyle açılır.
      achievements: (() => {
        const back = activeSideTab;
        setSideTab("kayitlar");
        document.querySelector('[data-ach-locked="show"]')?.click();
        const n = document.querySelectorAll(".achievement-chip").length;
        setSideTab(back);
        return n;
      })(),
    };
  });
  add(
    // 0.94.0 — Yapay zekâ çağının 3 konusu çağ gelince çizilir.
    "18 araştırma kartı çizildi",
    cards.research === 18,
    `=${cards.research}`,
  );
  add(
    "40 başarım kartı çizildi",
    cards.achievements === 40,
    `=${cards.achievements}`,
  );

  // 3) Araştırma akışı: karşılanabilir konu araştırılabilir → seviye ve çarpan güncellenir
  const researched = await page.evaluate(() => {
    state.science = 500;
    state.money = 5000;
    render();
    const button = document.querySelector('[data-research="smart-grid"]');
    const wasDisabled = button.disabled;
    button.click();
    return {
      wasDisabled,
      count: state.researched.length,
      hasSmartGrid: state.researched.includes("smart-grid"),
      moneyMultiplier: state.multipliers.money,
      energyMultiplier: state.multipliers.energy ?? null,
      badge: document.querySelector("#research-level").textContent,
    };
  });
  add(
    "Karşılanabilir araştırma yapılabiliyor",
    researched.wasDisabled === false &&
      researched.hasSmartGrid === true &&
      researched.count === 1,
    JSON.stringify(researched),
  );
  add(
    "Araştırma çarpanı faktörden uygulanıyor",
    // Akıllı şebeke 1. aşamada sanayi gelirini %6 artırır (enerji kalktı).
    Math.abs(researched.moneyMultiplier - 1.06) < 1e-9 &&
      researched.energyMultiplier === null,
    `para=${researched.moneyMultiplier} enerji=${researched.energyMultiplier}`,
  );
  add(
    "Araştırma rozeti güncelleniyor",
    // 0.59.0 — payda yalnız alınabilecek konular: 18 konunun 6'sı çağ
    // konusu, 1. günde sayılmaz.
    researched.badge.includes("1/12"),
    researched.badge,
  );

  // 4) Ön koşul kilidi: kök olmadan alt konu kilitli
  const locked = await page.evaluate(() => {
    const robotics = document.querySelector('[data-research="robotics"]');
    const renewables = document.querySelector('[data-research="renewables"]');
    return {
      roboticsDisabled: robotics.disabled,
      renewablesDisabled: renewables.disabled,
    };
  });
  add(
    "Ön koşulsuz alt teknoloji kilitli",
    locked.roboticsDisabled === true,
    JSON.stringify(locked),
  );
  add(
    "Açık teknoloji tekrar kilitlenmiyor",
    locked.renewablesDisabled === false,
    JSON.stringify(locked),
  );

  // 5) Tamamlanan araştırma "Tamam" durumuna geçer
  const completed = await page.evaluate(() => {
    const button = document.querySelector('[data-research="smart-grid"]');
    return { text: button.textContent.trim(), disabled: button.disabled };
  });
  add(
    "Tamamlanan araştırma 'Tamam' görünüyor",
    completed.text.includes("Tamam") && completed.disabled === true,
    JSON.stringify(completed),
  );

  // 6) Başarım açılışı: 5. güne ulaş → başarım bildirimi ve kilit çözme
  //    (Araştırma testindeki yüksek hazine skor eşiğini aşmasın diye düşürülüyor)
  const achievement = await page.evaluate(() => {
    state.money = 300;
    state.science = 5;
    const unlockedBefore = state.achievements.length;
    while (state.day < 5 && !state.ended) advanceDay();
    return {
      unlockedBefore,
      unlockedAfter: state.achievements.length,
      hasFirstFive: state.achievements.includes("ilk-gunler"),
      ended: state.ended,
      day: state.day,
      unlockedChips: (() => {
        const back = activeSideTab;
        setSideTab("kayitlar");
        const n = document.querySelectorAll(
          ".achievement-chip.unlocked",
        ).length;
        setSideTab(back);
        return n;
      })(),
      counter: document.querySelector("#achievement-count").textContent,
    };
  });
  add(
    "Gün ilerleyince başarım otomatik açılıyor",
    achievement.hasFirstFive === true &&
      achievement.unlockedAfter > achievement.unlockedBefore &&
      achievement.ended === false &&
      achievement.day >= 5,
    JSON.stringify(achievement),
  );
  add(
    "Açılan başarım kartı görsel olarak işaretleniyor",
    achievement.unlockedChips >= achievement.unlockedAfter,
    `işaretli=${achievement.unlockedChips}, açık=${achievement.unlockedAfter}`,
  );
  add(
    "Başarım sayacı güncelleniyor",
    achievement.counter === `${achievement.unlockedAfter}/40`,
    achievement.counter,
  );

  // 4) Dönüm noktası, tarihçe taşması ve zorluk ölçekleri
  const progression = await page.evaluate(() => {
    const out = {};
    // a) 30. gün milestone ödülü
    state.money = 1000;
    state.stability = 60;
    state.day = 29;
    state.nextEventDay = 999;
    // bakanlık krizi (crises.advance, %4) da aynı şekilde milestone gününü
    // rastgele bozmasın: soğuma gününü bugüne çekerek o adım dışına itilir.
    state.crisisLastDay = state.day;
    events.length = 0; // olay akışı temizlensin (modül seviyesi liste)
    // Kriz izolasyonu: bakanlık krizleri (grev/ayaklanma/darbe) rastgele
    // milestone ödülünü bozar. Eşikler (grev≤30, kriz≤10) üzerine çıkarılır,
    // adım sonunda orijinal değerler geri alınır.
    const factionBackup = { ...state.factions };
    for (const key of Object.keys(state.factions)) state.factions[key] = 60;
    // İsyan ve afet de rastgele günlük istikrar kaybı (−4) verir; ölçüm
    // yalnız milestone ödülünü yansıtsın diye bu adımda susturulur.
    if (state.unrest) {
      state.unrest.active = null;
      state.unrest.lastDay = state.day;
    }
    if (state.disaster) {
      state.disaster.active = null;
      state.disaster.lastDay = state.day;
    }
    // 2. aşama: mevsim olayı da bu adımda çıkmasın.
    if (state.seasons) state.seasons.lastDay = state.day;
    const moneyBefore = state.money;
    const stabilityBefore = state.stability;
    advanceDay();
    out.milestone = {
      day: state.day,
      moneyGained: state.money - moneyBefore,
      stabilityGained: state.stability - stabilityBefore,
      hasEvent: events.some((e) => e.title.includes("30. gün")),
    };
    Object.assign(state.factions, factionBackup);

    // b) Tarihçe halkası: 130 gün ilerlet →120 girişe taşar
    state.stability = 60;
    for (let i = 0; i < 130 && !state.ended; i += 1) {
      state.money = Math.max(state.money, 100);
      state.stability = Math.max(state.stability, 40);
      advanceDay();
    }
    out.history = {
      length: state.history.length,
      lastDay: state.history[state.history.length - 1].day,
      day: state.day,
      ended: state.ended,
    };

    // c) Rakip geliri gün ilerledikçe hızlanır (yatırım susturulur)
    const rival = state.rivals[0];
    rival.nextDecisionDay = 999999;
    // Rakibin maden sondajı da bir harcamadır (3. aşama); ölçülen gün
    // sondaj başlarsa gelir düşük görünür. Süren bir sondajla susturulur.
    const mineState = globalThis.YeniUfuklarData.mines?.ensure(state);
    if (mineState && typeof mineState === "object" && mineState.sites) {
      if (!mineState.rivals) mineState.rivals = {};
      mineState.rivals[rival.id] = {
        streak: 0,
        drill: { siteId: "-", tier: "kesif", endDay: 1e9 },
        sites: {},
        found: 0,
      };
    }
    rival.money = 0;
    state.day = 1;
    advanceDay();
    const gainDay1 = rival.money;
    rival.money = 0;
    state.day = 400;
    state.stability = 60;
    advanceDay();
    const gainDay400 = rival.money;
    out.rivalGain = { gainDay1, gainDay400 };

    // d) Olay şiddeti ölçeklemesi davranışsal olarak çalışır
    out.severity = {
      day1: 1 + 1 / EVENT_SEVERITY_DAY_FACTOR,
      day300: 1 + 300 / EVENT_SEVERITY_DAY_FACTOR,
      scaled: scaleEventEffect({ money: -100, stability: -4 }, 2),
      described: describeEffect({ money: -100, stability: -4 }),
    };
    return out;
  });
  add(
    "30. gün milestone ödülü veriliyor",
    progression.milestone.day === 30 &&
      progression.milestone.moneyGained >= 500 &&
      progression.milestone.stabilityGained === 0 &&
      progression.milestone.hasEvent,
    JSON.stringify(progression.milestone),
  );
  add(
    "Tarihçe son 120 güne taşınıyor",
    progression.history.length === 120 &&
      progression.history.lastDay === progression.history.day &&
      progression.history.ended === false,
    JSON.stringify(progression.history),
  );
  add(
    "Rakip AI geliri gün ilerledikçe hızlanıyor",
    progression.rivalGain.gainDay400 > progression.rivalGain.gainDay1,
    JSON.stringify(progression.rivalGain),
  );
  add(
    "Olay şiddeti gününe göre ölçekleniyor ve metni güncelliyor",
    progression.severity.day300 > progression.severity.day1 &&
      // 0.80.0 — madde 22: gün şiddeti yalnız istikrara; para
      // yalnız gelir ölçeğiyle büyür (burada ölçek 1).
      progression.severity.scaled.money === -100 &&
      progression.severity.scaled.stability === -8 &&
      // 0.24.0 — para ülkenin parasıyla yazılır ("€… harca"), "hazine" birimi yok.
      /^€.+ harca, 4 istikrar kaybet\.$/.test(progression.severity.described),
    JSON.stringify(progression.severity),
  );

  // 0.94.0 — Ö27: 4. çağ. Akıllı fabrika kartı çağ gelince kurulur,
  // sanayi +2 verir ve geri dönüşünü yazar; araştırmada Yapay zekâ çağı
  // katmanı ve kişisel hedeflerde "Akıllı ülke" var.
  const aiEra = await page.evaluate(() => {
    const before = document.querySelector(
      '.project-card[data-project="smartfactory"]',
    );
    const back = {
      day: state.day,
      era: state.era,
      money: state.money,
      industry: state.industry,
    };
    state.day = 1900;
    state.era = "yapayzeka";
    state.money = 1e9;
    state.incomeSamples = [];
    render();
    renderResearch();
    const card = document.querySelector(
      '.project-card[data-project="smartfactory"]',
    );
    const out = {
      before: Boolean(before),
      card: Boolean(card),
      hidden: card ? card.hidden : null,
      name: card?.querySelector("strong")?.textContent ?? "",
      cost: card?.querySelector(".project-cost")?.textContent ?? "",
      pay: card?.querySelector(".project-payback")?.textContent ?? "",
      tier: elements.researchList.innerHTML.includes(
        'data-tier="era-yapayzeka"',
      ),
      // 0.0.0-a23 — hedefler seçici değil kart listesi (Ö39).
      goal: Boolean(document.querySelector('[data-goal-choose="akilli"]')),
    };
    const industry = state.industry;
    card?.click();
    out.gain = state.industry - industry;
    state.day = back.day;
    state.era = back.era;
    state.money = back.money;
    state.industry = back.industry;
    state.incomeSamples = [];
    render();
    return out;
  });
  add(
    "4. çağ: Akıllı fabrika kartı çağda kurulur, sanayi +2 verir",
    aiEra.before === false &&
      aiEra.card &&
      aiEra.hidden === false &&
      aiEra.name === "Akıllı fabrika" &&
      /^€/.test(aiEra.cost) &&
      /\d/.test(aiEra.pay) &&
      aiEra.gain === 2,
    JSON.stringify(aiEra),
  );
  add(
    "4. çağ: araştırma katmanı ve 'Akıllı ülke' hedefi görünür",
    aiEra.tier && aiEra.goal,
    JSON.stringify(aiEra),
  );

  add(
    "FAZ 3 boyunca konsol hatası yok",
    errors.length === 0,
    errors.join(" | "),
  );

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("FAZ 3 doğrulama çöktü:", error);
  process.exit(1);
});
