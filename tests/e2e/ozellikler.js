"use strict";

// Özellik doğrulamaları — madde madde büyür (1/20 kronik, 2/20 bildirim, ...).
// 20 faz paketi: her faz bittiğinde "Madde N/20" kontrolü buraya eklenir.
// (16–20. maddeler ilgili fazlar tamamlandıkça eklenecek.)

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(120);
  // Bu dosya advanceDay() ile çok gün ilerletir ve düğmelere tıklar. Yerel
  // büyük afet penceresi rastgele açılıp tıklamayı kapatmasın: afet ve
  // mevsim olayı bekleme süresi çok uzağa alınır (bu dosyada afet test
  // edilmez; afetler faz-c9.js ve birim testlerinde ayrıca denetlenir).
  await page.evaluate(() => {
    globalThis.YeniUfuklarData.disaster?.normalizeState?.(state);
    if (state.disaster) state.disaster.lastDay = 1e9;
    if (state.seasons) state.seasons.lastDay = 1e9;
  });

  // ---- 1/16 Savaş sistemi ----
  const war = await page.evaluate(() => {
    const relation = state.diplomacy.find((entry) => entry.countryId === "abd");
    const rival = state.rivals.find((entry) => entry.id === "abd");
    state.money = 2000;
    relation.pact = false;
    relation.alliance = false;
    render();
    const button = document.querySelector(
      '[data-diplomacy="abd"][data-action="attack"]',
    );
    const buttonVisible = Boolean(button);
    const idleText = button ? button.textContent.trim() : "";
    const before = {
      money: state.money,
      relation: relation.relation,
      rivalMoney: rival.money,
    };
    // 0.27.0: akın iki tıkla onaylanır; ilk tık yalnız şansı gösterir.
    conductDiplomacy("abd", "attack");
    const armedMoney = state.money;
    const armedText =
      document
        .querySelector('[data-diplomacy="abd"][data-action="attack"]')
        ?.textContent.trim() ?? "";
    conductDiplomacy("abd", "attack");
    return {
      buttonVisible,
      buttonText: idleText,
      armedText,
      armedUntouched: armedMoney === before.money,
      before,
      after: {
        money: state.money,
        energy: state.energy ?? null,
        relation: relation.relation,
        rivalMoney: rival.money,
        lastAttackDay: relation.lastAttackDay,
      },
      day: state.day,
      log: document
        .querySelector("#event-list")
        .textContent.includes("saldırı"),
    };
  });
  add(
    "Savaş düğmesi diplomasi kartında görünüyor",
    war.buttonVisible === true,
    JSON.stringify(war),
  );
  const moneyDelta = war.after.money - war.before.money;
  add(
    "Saldırı maliyeti uygulanıyor (¤175, ganimet varsa geri gelir)",
    war.after.energy === null &&
      moneyDelta >= -175 &&
      moneyDelta <= 125 &&
      war.after.rivalMoney <= war.before.rivalMoney &&
      war.after.rivalMoney >= war.before.rivalMoney - 300,
    JSON.stringify({ ...war.after, moneyDelta }),
  );
  add(
    "Akın ilk tıkta onay ister (şans gösterir, para düşmez)",
    war.armedUntouched === true && /şans/.test(war.armedText),
    war.armedText,
  );
  add(
    "Saldırı ilişki ve günlük kaydı etkiliyor",
    war.after.lastAttackDay === war.day &&
      war.after.relation < war.before.relation,
    JSON.stringify(war.after),
  );

  const cooldown = await page.evaluate(() => {
    const relation = state.diplomacy.find((entry) => entry.countryId === "abd");
    const moneyBefore = state.money;
    conductDiplomacy("abd", "attack");
    const button = document.querySelector(
      '[data-diplomacy="abd"][data-action="attack"]',
    );
    return {
      blocked: state.money === moneyBefore,
      buttonDisabled: button.disabled,
      buttonText: button.textContent.trim(),
      cooldown: globalThis.YeniUfuklarData.war.cooldownRemaining(
        relation,
        state.day,
      ),
    };
  });
  add(
    "Bekleme süresi ikinci saldırıyı engelliyor",
    cooldown.blocked === true &&
      cooldown.buttonDisabled === true &&
      cooldown.cooldown > 0,
    JSON.stringify(cooldown),
  );
  add(
    "Bekleme düğmesinde gün sayacı gösteriyor",
    /Bekle \d/.test(cooldown.buttonText),
    cooldown.buttonText,
  );

  const warLog = await page.evaluate(() => {
    state.day += 5; // bekleme süresini atla
    render();
    conductDiplomacy("abd", "attack");
    return {
      relation: state.diplomacy.find((e) => e.countryId === "abd").relation,
      money: state.money,
    };
  });
  add(
    "Bekleme dolunca saldırı tekrar mümkün",
    warLog.money < 2000 - 150 || warLog.relation < 40,
    JSON.stringify(warLog),
  );

  // ---- 2/16 Rakipler arası etkileşim ----
  const rivalEvents = await page.evaluate(() => {
    state.nextEventDay = 999; // rastgele olayları sustur
    state.day = 7;
    const stabilityBefore = state.rivals.map((r) => r.stability);
    advanceDay(); // gün 8 → etkileşim tetiklenir (0.26.0: 8 günde bir)
    // 0.44.0 — rakipler arası haber "Ülkem"e değil, yalnız kroniğe yazılır.
    const log = (state.chronicle ?? [])
      .filter((e) => e.day === state.day)
      .map((e) => `${e.title} ${e.detail ?? ""}`)
      .join(" ");
    const homeLog = document.querySelector("#event-list").textContent;
    return {
      day: state.day,
      notInHome: !/–/.test(homeLog),
      stabilityBefore,
      stabilityAfter: state.rivals.map((r) => r.stability),
      hasInteraction:
        /ticaret|anlaşma|anlaşmazlığı|büyükelçisini|bilim|araştırma/.test(log),
      interactionText:
        (log.match(
          /ticaret|anlaşma|anlaşmazlığı|büyükelçisini|bilim|araştırma/,
        ) || [])[0] || "",
    };
  });
  add(
    "8. günde rakipler arası dünya haberi çıkıyor",
    rivalEvents.day === 8 &&
      rivalEvents.hasInteraction &&
      rivalEvents.notInHome,
    JSON.stringify(rivalEvents),
  );

  const rivalTrade = await page.evaluate(() => {
    const rolls = [];
    for (let target = 6; target <= 66 && rolls.length < 3; target += 6) {
      state.day = target - 1;
      const scienceBefore = state.rivals.map((r) => r.science);
      const moneyBefore = state.rivals.map((r) => r.money);
      advanceDay();
      const scienceDelta = state.rivals.map(
        (r, i) => r.science - scienceBefore[i],
      );
      const moneyDelta = state.rivals.map((r, i) => r.money - moneyBefore[i]);
      if (scienceDelta.some((d) => d > 0) || moneyDelta.some((d) => d !== 0)) {
        rolls.push({ day: target, scienceDelta, moneyDelta });
      }
    }
    return rolls;
  });
  add(
    "Etkileşimler kaynak transferi üretiyor (ticaret/bilim)",
    rivalTrade.length >= 1,
    JSON.stringify(rivalTrade),
  );

  // ---- 5/16 Yeni oyuncu rehberi ----
  const tutorial = await page.evaluate(() => {
    state.ended = false;
    state.day = 1;
    render();
    const day1 = document.querySelector("#advisor-tip").textContent;
    state.day = 2;
    render();
    const day2 = document.querySelector("#advisor-tip").textContent;
    state.day = 3;
    render();
    const day3 = document.querySelector("#advisor-tip").textContent;
    state.day = 4;
    render();
    // Kurulum ipucu tek: sonsuz oyun, zafer yok (mod seçimi kaldırıldı)
    const endlessHint =
      document.querySelector("#setup-hint-text")?.textContent ?? "";
    return {
      day1,
      day2,
      day3,
      endlessHint,
      modeDescribedby: document
        .querySelector("#start-button")
        .getAttribute("aria-describedby"),
      resultModal: document
        .querySelector("#result-dialog")
        .getAttribute("aria-modal"),
      resultDescribedby: document
        .querySelector("#result-dialog")
        .getAttribute("aria-describedby"),
    };
  });
  add(
    "1. gün danışmanı yatırımı anlatıyor",
    /İlk gün: yatırımla başla/.test(tutorial.day1),
    tutorial.day1.slice(0, 60),
  );
  add(
    "2. gün danışmanı araştırmayı anlatıyor",
    /İkinci gün: bilime yatır/.test(tutorial.day2),
    tutorial.day2.slice(0, 60),
  );
  add(
    "3. gün danışmanı diplomasiyi anlatıyor",
    /Üçüncü gün: dünyaya açılı/.test(tutorial.day3),
    tutorial.day3.slice(0, 60),
  );
  add(
    "Kurulum ipucu sonsuz oyunu anlatıyor",
    tutorial.endlessHint.includes("Sonsuz oyun") &&
      !tutorial.endlessHint.includes("puan"),
    JSON.stringify({ endless: tutorial.endlessHint }),
  );
  add(
    "Kurulum ipucu ve rekor ekranı ARIA bağlı",
    tutorial.modeDescribedby === "setup-hint-text" &&
      tutorial.resultModal === "true" &&
      tutorial.resultDescribedby === "result-summary",
    JSON.stringify({
      describedby: tutorial.modeDescribedby,
      modal: tutorial.resultModal,
      resultDescribedby: tutorial.resultDescribedby,
    }),
  );

  // ---- 6/16 Rakip kişilikleri ----
  const personalities = await page.evaluate(() => ({
    rivals: state.rivals.map((r) => r.personality),
    allowed: globalThis.YeniUfuklarData.rivalAI.personalities,
    badges: document.querySelectorAll(".leader-personality").length,
    sampleTitle:
      document.querySelector(".leader-personality")?.getAttribute("title") ||
      "",
  }));
  add(
    "Tüm rakiplerde kişilik tanımlı",
    personalities.rivals.length === 5 &&
      personalities.rivals.every((p) => personalities.allowed.includes(p)),
    JSON.stringify(personalities),
  );
  add(
    "Diplomasi kartlarında kişilik rozeti var",
    personalities.badges === 5 && personalities.sampleTitle.length > 0,
    `rozet=${personalities.badges}, örnek=${personalities.sampleTitle}`,
  );

  // ---- 8/16 Mobil sekmeli görünüm ----
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  const mobile = await page.evaluate(() => {
    const tabsVisible = [...document.querySelectorAll(".side-tab")].every(
      (tab) => tab.offsetParent !== null,
    );
    const visiblePanels = () =>
      [...document.querySelectorAll(".stage > [data-group]")]
        .filter((panel) => panel.id !== "tutorial-panel")
        .filter((panel) => panel.offsetParent !== null)
        .map((panel) => panel.dataset.group);
    document.querySelector('.side-tab[data-tab="ekonomi"]').click();
    const ekonomi = visiblePanels();
    document.querySelector('.side-tab[data-tab="diplomasi"]').click();
    const diplomasi = visiblePanels();
    document.querySelector('.side-tab[data-tab="kayitlar"]').click();
    const kayitlar = visiblePanels();
    document.querySelector('.side-tab[data-tab="devlet"]').click();
    const back = visiblePanels();
    return { tabsVisible, ekonomi, diplomasi, kayitlar, back };
  });
  add(
    "Mobilde sekme çubuğu görünür",
    mobile.tabsVisible === true,
    JSON.stringify(mobile),
  );
  add(
    "Ekonomi sekmesi yalnızca ekonomi panellerini gösterir",
    mobile.ekonomi.length > 0 && mobile.ekonomi.every((g) => g === "ekonomi"),
    JSON.stringify(mobile.ekonomi),
  );
  add(
    "Diplomasi sekmesi diplomasi panellerine geçiyor",
    mobile.diplomasi.length >= 1 &&
      mobile.diplomasi.every((g) => g === "diplomasi"),
    JSON.stringify(mobile.diplomasi),
  );
  add(
    "Kayıtlar sekmesi kayıt panellerine geçiyor",
    mobile.kayitlar.length >= 2 &&
      mobile.kayitlar.every((g) => g === "kayitlar"),
    JSON.stringify(mobile.kayitlar),
  );
  add(
    "Sekme dönüşü panelleri geri getiriyor",
    mobile.back.length > 0 && mobile.back.every((g) => g === "devlet"),
    JSON.stringify(mobile.back),
  );

  await page.setViewportSize({ width: 1440, height: 960 });
  await page.waitForTimeout(100);
  const desktop = await page.evaluate(() => {
    const tabs = [...document.querySelectorAll(".side-tab")];
    const active = document.querySelector(".side-tab.active");
    const shown = [...document.querySelectorAll(".stage > [data-group]")]
      // Öğretici paneli tamamlayınca/atlantınca bilinçli olarak gizlenir (FAZ10)
      .filter((panel) => panel.id !== "tutorial-panel")
      .filter((panel) => panel.offsetParent !== null);
    return {
      // Yeni düzende masaüstünde yedi grup (Harita ilk) görünürdür.
      tabsVisible:
        tabs.length === 7 && tabs.every((tab) => tab.offsetParent !== null),
      // Aynı anda yalnızca tek grup paneli açıktır.
      singleGroup:
        shown.length > 0 &&
        shown.every((panel) => panel.dataset.group === active?.dataset.tab),
      activeGroup: active ? active.dataset.tab : null,
    };
  });
  add(
    "Masaüstünde yedi grup görünür ve yalnızca tek grup paneli açıktır",
    desktop.tabsVisible === true && desktop.singleGroup === true,
    JSON.stringify(desktop),
  );

  // ---- 10/16 Müzik düğmesi ----
  const music = await page.evaluate(() => {
    const button = document.querySelector("#music-button");
    const before = {
      pressed: button.getAttribute("aria-pressed"),
      label: button.getAttribute("aria-label"),
    };
    button.click();
    const afterOn = {
      pressed: button.getAttribute("aria-pressed"),
      label: button.getAttribute("aria-label"),
      pref: globalThis.YeniUfuklarData.sfx.isMusicEnabled(),
    };
    button.click();
    const afterOff = {
      pressed: button.getAttribute("aria-pressed"),
      pref: globalThis.YeniUfuklarData.sfx.isMusicEnabled(),
    };
    return { before, afterOn, afterOff };
  });
  add(
    "Müzik düğmesi varsayılan kapalı",
    music.before.pressed === "false",
    JSON.stringify(music.before),
  );
  add(
    "Müzik açılıp kapanabiliyor",
    music.afterOn.pressed === "true" &&
      music.afterOn.pref === true &&
      music.afterOn.label === "Müziği kapat" &&
      music.afterOff.pressed === "false" &&
      music.afterOff.pref === false,
    JSON.stringify(music),
  );

  // ---- 12/16 Hile önlemi (imkânsız değer yaptırımı) ----
  const sanitize = await page.evaluate(() => {
    // 0.34.0 — tavan 10^15 birim; testte tavanın üstü verilir.
    state.money = 1e17;
    state.stability = 400;
    state.rivals[0].money = -5000;
    advanceDay(); // sanitizeState gün başında çalışır
    return {
      money: state.money,
      stability: state.stability,
      rivalMoney: state.rivals[0].money,
      cap: globalThis.YeniUfuklarData.SANITIZE.MONEY_CAP,
    };
  });
  add(
    "Konsoldan şişirilen hazine kapağa zorlanıyor",
    sanitize.money >= sanitize.cap &&
      sanitize.money < sanitize.cap + 5000 &&
      sanitize.money < 1e17,
    JSON.stringify(sanitize),
  );
  add(
    "İstikrar ve rakip parası da sınırlandırılıyor",
    sanitize.stability <= 100 &&
      sanitize.rivalMoney >= 0 &&
      sanitize.rivalMoney < 1000,
    JSON.stringify(sanitize),
  );

  const persistSanitized = await page.evaluate(async () => {
    state.money = 1e17;
    await persistGame(false);
    const saved = JSON.parse(
      localStorage.getItem("yeni-ufuklar-save-v1-slot-1"),
    );
    const rawMoney = saved.state.money;
    state.money = 500; // geri al
    return { rawMoney, cap: globalThis.YeniUfuklarData.SANITIZE.MONEY_CAP };
  });
  add(
    "Kayıt dosyasına da sınırlandırılmış değer yazılıyor",
    persistSanitized.rawMoney === persistSanitized.cap,
    JSON.stringify(persistSanitized),
  );

  // ---- 13/16 Çöp veri temizliği ----
  const garbage = await page.evaluate(() => {
    state.ended = false; // test ortamında dönem bitişi erken dönmesin
    state.hileAlanı = { para: 999 };
    state.regions[0].buildings.industry = -7;
    state.rivals[0].gizliGuc = 5000;
    advanceDay();
    return {
      stateGarbage: "hileAlanı" in state,
      building: state.regions[0].buildings.industry,
      rivalGarbage: "gizliGuc" in state.rivals[0],
      pausedFlag: typeof state.paused === "boolean",
      regionCount: state.regions.length,
      day: state.day,
    };
  });
  add(
    "Bilinmeyen state anahtarları tıklamada siliniyor",
    garbage.stateGarbage === false && garbage.rivalGarbage === false,
    JSON.stringify(garbage),
  );
  add(
    "Bölge binaları ve oyun alanları korunur",
    garbage.building >= 0 &&
      garbage.pausedFlag === true &&
      garbage.regionCount > 0,
    JSON.stringify(garbage),
  );

  const stripped = await page.evaluate(async () => {
    const saved = JSON.parse(
      localStorage.getItem("yeni-ufuklar-save-v1-slot-1"),
    );
    saved.state.çöpAnahtarı = "sil";
    saved.state.rivals[0].çöp = 1;
    localStorage.setItem("yeni-ufuklar-save-v1-slot-1", JSON.stringify(saved));
    await loadGame();
    return {
      garbage: "çöpAnahtarı" in state,
      rivalGarbage: "çöp" in state.rivals[0],
    };
  });
  add(
    "Kayıttaki çöp anahtarlar yüklenirken ayıklanıyor",
    stripped.garbage === false && stripped.rivalGarbage === false,
    JSON.stringify(stripped),
  );

  // ---- 14/16 Otomatik yuva ----
  const autoSave = await page.evaluate(async () => {
    await persistGame(false);
    const raw = localStorage.getItem("yeni-ufuklar-save-v1-slot-auto");
    if (!raw) return { exists: false };
    const parsed = JSON.parse(raw);
    return {
      exists: true,
      valid: globalThis.YeniUfuklarData.validateSave(parsed),
      day: parsed.state.day,
      countryId: parsed.state.countryId,
    };
  });
  add(
    "Her kayıtla yedek yuva da güncelleniyor",
    autoSave.exists === true && autoSave.valid === true,
    JSON.stringify(autoSave),
  );

  const autoLoad = await page.evaluate(async () => {
    // Farklı bir durum üret → auto yuvasından yükle
    // (day değiştirilmez: birikmiş olaylar event.day <= day şartını zorlar)
    state.money = 777;
    await persistGame(false);
    // 0.79.0 — yedek bir kayıt geride (Ö33): ikinci kayıtla yedek de
    // 777'li kayda geçer.
    await persistGame(false);
    state.money = 1;
    // FAZ C14: yuva seçici yok — birincili silersek yedekten yüklenir.
    localStorage.removeItem("yeni-ufuklar-save-v1-slot-1");
    localStorage.removeItem("yeni-ufuklar-save-v1");
    await loadGame();
    const restored = {
      money: state.money,
      valid: globalThis.YeniUfuklarData.validateSave(
        JSON.parse(localStorage.getItem("yeni-ufuklar-save-v1-slot-auto")),
      ),
    };
    return restored;
  });
  add(
    "Otomatik yuva seçilip yüklenebiliyor",
    autoLoad.money === 777 && autoLoad.valid === true,
    JSON.stringify(autoLoad),
  );

  // ---- 15/16 i18n (kabuk dili) ----
  const i18n = await page.evaluate(() => {
    const read = () => ({
      title: document.querySelector("#page-title").textContent,
      save: document.querySelector("#save-button").textContent,
      tab: document.querySelector('[data-tab="devlet"] .side-tab-label')
        .textContent,
      lang: document.documentElement.lang,
      stored: localStorage.getItem("yeni-ufuklar-lang"),
      button: document.querySelector("#lang-button").textContent,
      noticeGone: document.querySelector("#lang-notice") === null,
      contentTitle: globalThis.YeniUfuklarData.i18n.pick(
        globalThis.YeniUfuklarData.randomEvents[0].title,
      ),
      contentAchievement: globalThis.YeniUfuklarData.i18n.pick(
        globalThis.YeniUfuklarData.achievements[0].title,
      ),
      contentResearch: globalThis.YeniUfuklarData.i18n.pick(
        globalThis.YeniUfuklarData.researchTopics[0].name,
      ),
      contentProject: globalThis.YeniUfuklarData.i18n.pick(
        globalThis.YeniUfuklarData.projects.industry.name,
      ),
    });
    const before = read();
    document.querySelector("#lang-button").click();
    const after = read();
    document.querySelector("#lang-button").click();
    const back = read();
    return { before, after, back };
  });
  add(
    "Dil düğmesi kabuğu İngilizceye çeviriyor",
    i18n.before.lang === "tr" &&
      i18n.after.lang === "en" &&
      i18n.after.save === "Save" &&
      i18n.after.tab === "State" &&
      i18n.after.stored === "en" &&
      i18n.after.button === "TR",
    JSON.stringify(i18n.after),
  );
  add(
    "Madde 18/20 — etkinlik içerikleri çift dilli + 'uyarı' kaldırıldı (olay/başarım/araştırma/proje)",
    i18n.before.noticeGone === true &&
      i18n.after.noticeGone === true &&
      i18n.before.contentTitle === "Kuraklık tehdidi" &&
      i18n.after.contentTitle === "Drought threat" &&
      i18n.before.contentAchievement === "İlk Beş Gün" &&
      i18n.after.contentAchievement === "First Five Days" &&
      i18n.before.contentResearch === "Akıllı şebeke" &&
      i18n.after.contentResearch === "Smart grid" &&
      i18n.before.contentProject === "Sanayi bölgesi" &&
      i18n.after.contentProject === "Industrial zone",
    JSON.stringify({
      before: {
        event: i18n.before.contentTitle,
        ach: i18n.before.contentAchievement,
        res: i18n.before.contentResearch,
        proj: i18n.before.contentProject,
      },
      after: {
        event: i18n.after.contentTitle,
        ach: i18n.after.contentAchievement,
        res: i18n.after.contentResearch,
        proj: i18n.after.contentProject,
      },
    }),
  );

  add(
    "Dil tercihi geri alınıp kaydediliyor",
    i18n.back.lang === "tr" &&
      i18n.back.save === "Kaydet" &&
      i18n.back.tab === "Devlet" &&
      i18n.back.stored === "tr" &&
      i18n.back.title === i18n.before.title,
    JSON.stringify(i18n.back),
  );

  // ---- Madde N/20:20 faz paketi imza kontrolleri ----
  const madde = await page.evaluate(() => {
    const g = globalThis.YeniUfuklarData;
    return {
      kronik:
        Boolean(g.chronicle) &&
        Boolean(document.querySelector("#chronicle-list")),
      bildirim:
        Boolean(g.alerts) && Boolean(document.querySelector("#alerts-list")),
      casusluk:
        Boolean(g.espionage) && Boolean(document.querySelector(".spy-strip")),
      hizipler:
        Boolean(g.factions) &&
        Boolean(document.querySelector("#factions-list")),
      rotalar:
        Boolean(g.routes) && Boolean(document.querySelector("#routes-list")),
      arastirmaDallari:
        Boolean(g.research?.branchPartner) &&
        document.querySelectorAll(".branch-group").length >= 2,
      krizler: Boolean(g.crises) && g.crises.CRISIS_TYPES.length === 3,
      // Gösterge paneli sade düzende Kayıtlar grubuna (kronik + başarımlar) taşındı.
      dashboard:
        Boolean(document.querySelector('[data-tab="kayitlar"]')) &&
        Boolean(document.querySelector("#chronicle-list")) &&
        !document.querySelector("#dash-trends"),
      tema:
        Boolean(g.theme) && Boolean(document.querySelector("#theme-button")),
      ogretici:
        Boolean(g.tutorial) &&
        Boolean(document.querySelector("#tutorial-panel")),
      basarim25: g.achievements.length === 40, // 0.47.0
      // Günlük/haftalık challenge isteğe göre tamamen kaldırıldı.
      challenge: !g.challenge && !document.querySelector("#chal-daily-start"),
      rekorlar:
        Boolean(g.records) &&
        Boolean(document.querySelector("#profile-dialog")),
      senaryolar:
        Boolean(g.scenarios) &&
        Boolean(document.querySelector('[data-scenario="kriz"]')),
      i18n:
        g.i18n.t("tab.panel") === "Panel" &&
        g.i18n.t("scen.kriz") === "Krizde Ülke",
    };
  });
  const maddeAdlari = {
    kronik: "1/20 Oyun Kroniği",
    bildirim: "2/20 Bildirim/uyarı",
    casusluk: "3/20 Casusluk",
    hizipler: "4/20 Hizipler",
    rotalar: "5/20 Ticaret rotaları",
    arastirmaDallari: "6/20 Araştırma dallanması",
    krizler: "7/20 Büyük krizler",
    dashboard: "8/20 Gösterge paneli (Kayıtlar grubunda)",
    tema: "9/20 Tema",
    ogretici: "10/20 Öğretici",
    basarim25: "11/20 Başarım10→40",
    challenge: "12/20 Challenge kaldırıldı",
    rekorlar: "13/20 Rekorlar/profil",
    senaryolar: "14/20 Senaryolar",
    i18n: "18/20 i18n içerik",
  };
  for (const [key, label] of Object.entries(maddeAdlari)) {
    add(`Madde ${label}`, madde[key], JSON.stringify(madde[key]));
  }
  // Madde17/20 — Telemetri: yerel hata logu + dışa aktarma + varsayılan kapalı
  const telemetry = await (async () => {
    await page.evaluate(() => {
      globalThis.YeniUfuklarData.telemetry.clear();
      globalThis.YeniUfuklarData.telemetry.setEnabled(false);
    });
    const off = await page.evaluate(() => ({
      enabled: globalThis.YeniUfuklarData.telemetry.isEnabled(),
      recorded: globalThis.YeniUfuklarData.telemetry.record("error", "deneme"),
      length: globalThis.YeniUfuklarData.telemetry.log().length,
    }));
    await page.evaluate(() => {
      globalThis.YeniUfuklarData.telemetry.setEnabled(true);
      globalThis.YeniUfuklarData.telemetry.record("error", "açık kayıt");
      globalThis.YeniUfuklarData.telemetry.record("rejection", "reddetme");
    });
    const on = await page.evaluate(() => {
      const t = globalThis.YeniUfuklarData.telemetry;
      const stored = JSON.parse(localStorage.getItem(t.STORAGE_KEY) || "{}");
      return {
        enabled: t.isEnabled(),
        length: t.log().length,
        storedEntries: stored.entries?.length,
        exportEntries: t.exportLog().entries.length,
      };
    });
    await page.evaluate(() => {
      if (!document.getElementById("profile-dialog").open)
        document.getElementById("profile-button").click();
    });
    await page.waitForTimeout(80);
    const ui = await page.evaluate(() => ({
      toggle: Boolean(document.getElementById("telemetry-toggle")),
      exportButton: Boolean(document.getElementById("telemetry-export")),
    }));
    await page.evaluate(() => document.getElementById("profile-done")?.click());
    await page.evaluate(() => {
      globalThis.YeniUfuklarData.telemetry.setEnabled(false);
    });
    const closed = await page.evaluate(() => ({
      recorded: globalThis.YeniUfuklarData.telemetry.record("error", "yok"),
      length: globalThis.YeniUfuklarData.telemetry.log().length,
    }));
    await page.evaluate(() => globalThis.YeniUfuklarData.telemetry.clear());
    return { off, on, ui, closed };
  })();
  add(
    "Madde 17/20 Telemetri (yerel log + dışa aktarma + kapalı varsayılan)",
    telemetry.off.enabled === false &&
      telemetry.off.recorded === false &&
      telemetry.off.length === 0 &&
      telemetry.on.enabled === true &&
      telemetry.on.length === 2 &&
      telemetry.on.storedEntries === 2 &&
      telemetry.on.exportEntries === 2 &&
      telemetry.ui.toggle &&
      telemetry.ui.exportButton &&
      telemetry.closed.recorded === false,
    JSON.stringify(telemetry),
  );

  // Madde16/20 — v1 kaydı yükle → tüm sistemler + v3'e göç
  const v1Raw = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "..", "fixtures", "save-v1.json"),
    "utf8",
  );
  const migration = await (async () => {
    await page.evaluate((raw) => {
      localStorage.setItem("yeni-ufuklar-save-v1-slot-1", raw);
    }, v1Raw);
    await page.evaluate(() => loadGame());
    await page.waitForTimeout(150);
    return page.evaluate(async () => {
      await persistGame(false);
      const saved = JSON.parse(
        localStorage.getItem("yeni-ufuklar-save-v1-slot-1"),
      );
      const chronicle = Array.isArray(saved.chronicle)
        ? saved.chronicle.length
        : Array.isArray(saved.state.chronicle)
          ? saved.state.chronicle.length
          : -1;
      return {
        version: saved.version,
        chronicle,
        factions: Boolean(state.factions?.sanayiciler),
        spy: Boolean(globalThis.YeniUfuklarData.espionage),
        routes: Array.isArray(state.routes),
        tutorial: typeof state.tutorialStep === "number",
        scenario: state.scenario,
        challenge: state.challenge ?? null,
        counterIntel: state.counterIntel,
      };
    });
  })();
  add(
    "Madde 16/20 v3 migration (v1 → tüm sistemler + v3)",
    migration.version === 3 &&
      migration.chronicle >= 1 &&
      migration.factions &&
      migration.spy &&
      migration.routes &&
      migration.tutorial &&
      migration.scenario === "none" &&
      migration.challenge === null &&
      Number.isFinite(migration.counterIntel),
    JSON.stringify(migration),
  );

  // Madde15/20 Test genişletimi — Node tarafı: görsel e2e + birim kapsamı
  const fsMod = require("node:fs");
  const pathMod = require("node:path");
  const e2eFiles = fsMod
    .readdirSync(pathMod.join(__dirname))
    .filter((name) => name.endsWith(".js") && name !== "harness.js");
  const unitFiles = fsMod
    .readdirSync(pathMod.join(__dirname, "..", "unit"))
    .filter((name) => name.endsWith(".test.js"));
  add(
    "Madde 15/20 Test genişletimi",
    e2eFiles.includes("gorsel.js") &&
      e2eFiles.length >= 9 &&
      unitFiles.length >= 8,
    `e2e=${e2eFiles.length}, unit=${unitFiles.length}, gorsel=${e2eFiles.includes("gorsel.js")}`,
  );

  // ---- FAZ B1 — Vergi sistemi (8 kalem, önizleme → onay → geçmiş) ----
  // Vergi paneli Ekonomi grubunda — önce o grubu aç (Madde3).
  await page.evaluate(() => {
    const btn = document.querySelector('.side-tab[data-tab="ekonomi"]');
    if (btn && !btn.classList.contains("active")) btn.click();
  });
  await page.waitForTimeout(120);
  const tax = await page.evaluate(() => {
    const panel = document.querySelector("#tax-panel");
    const rows = [...document.querySelectorAll("#tax-list .tax-row")];
    const kdvRow = document.querySelector('#tax-list .tax-row[data-tax="kdv"]');
    const slider = kdvRow
      ? kdvRow.querySelector('input[data-role="rate"]')
      : null;
    const valueEl = kdvRow ? kdvRow.querySelector('[data-role="value"]') : null;
    const applyBtn = document.querySelector("#tax-apply");
    const out = {
      panel: Boolean(panel),
      panelVisible: Boolean(panel && panel.offsetParent !== null),
      rowCount: rows.length,
      ids: rows.map((row) => row.dataset.tax),
      slider: Boolean(slider),
      applyInitiallyDisabled: applyBtn ? applyBtn.disabled : null,
      valueBefore: valueEl ? valueEl.textContent : "",
      summary: "",
      effects: "",
      draftOnly: null,
    };
    if (!slider) return out;

    // Oran değiştirilir → yalnız taslak güncellenir, oyun durumu değişmez
    slider.value = "18";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    out.applyAfterChange = applyBtn ? !applyBtn.disabled : false;
    out.valueAfterChange = valueEl ? valueEl.textContent : "";
    out.summary = document.querySelector("#tax-summary").textContent;
    out.effects = document.querySelector("#tax-effects").textContent;
    out.draftOnly = state.taxRates.kdv; // henüz onaylanmadı
    out.historyBefore = state.taxHistory.length;
    return out;
  });
  add(
    "FAZ B1 Vergi paneli 8 kalemi ayrı oranla gösterir",
    tax.panel === true &&
      tax.panelVisible === true &&
      tax.rowCount === 8 &&
      tax.ids.join(",") ===
        "kdv,gelir,kurumlar,tuketim,ithalat,ihracat,gumruk,emlak" &&
      tax.slider === true &&
      tax.applyInitiallyDisabled === true &&
      tax.valueBefore.includes("20"),
    JSON.stringify(tax),
  );
  add(
    "FAZ B1 Oran değişikliği önizleme üretir (özet + efektler, uygulama açılır)",
    tax.applyAfterChange === true &&
      tax.valueAfterChange.includes("18") &&
      tax.summary.includes("\u2192") &&
      tax.summary.includes("Günlük") &&
      tax.effects.length > 10 &&
      tax.draftOnly === 20 &&
      tax.historyBefore === 0,
    JSON.stringify({
      apply: tax.applyAfterChange,
      value: tax.valueAfterChange,
      summary: tax.summary,
      summaryHasArrow: tax.summary.includes("\u2192"),
      summaryHasGunluk: tax.summary.includes("Günlük"),
      effectsLen: tax.effects.length,
      draftOnly: tax.draftOnly,
      historyBefore: tax.historyBefore,
    }),
  );

  // Onay → oran kalıcı, geçmişe düşer
  // Vergi paneli Ekonomi grubunda; aradaki testler başka grupları açmış olabilir.
  await page.evaluate(() => {
    const btn = document.querySelector('.side-tab[data-tab="ekonomi"]');
    if (btn && !btn.classList.contains("active")) btn.click();
  });
  await page.waitForTimeout(120);
  await page.click("#tax-apply");
  await page.waitForTimeout(80);
  const taxApplied = await page.evaluate(() => {
    const entry = state.taxHistory[0];
    const names = (entry?.changes ?? [])
      .map((change) => `${change.id}:${change.from}->${change.to}`)
      .join(",");
    return {
      rate: state.taxRates.kdv,
      other: state.taxRates.gelir,
      historyLen: state.taxHistory.length,
      day: entry?.day ?? null,
      names,
      listText: document.querySelector("#tax-history-list").textContent,
      applyDisabled: document.querySelector("#tax-apply").disabled,
      summary: document.querySelector("#tax-summary").textContent,
    };
  });
  add(
    "FAZ B1 Onay sonrası oran uygulanır ve vergi politikası geçmişine yazılır",
    taxApplied.rate === 18 &&
      taxApplied.other === 20 &&
      taxApplied.historyLen === 1 &&
      taxApplied.day >= 1 &&
      taxApplied.names === "kdv:20->18" &&
      taxApplied.listText.includes("20") &&
      taxApplied.applyDisabled === true &&
      // Onaydan sonra taslak uygulanan oranla aynı: günlük özet "X → X".
      // (0.16.0: para ölçeği 1 birim = 500 bin $; tutar "$89,5 milyon")
      /Günlük: (\S+ \S+) → \1/.test(taxApplied.summary),
    JSON.stringify(taxApplied),
  );

  // Sıfırla → taslak varsayılana döner, uygulama yeniden kapanır
  await page.click("#tax-reset");
  await page.waitForTimeout(60);
  const taxReset = await page.evaluate(() => ({
    rate: state.taxRates.kdv, // uygulanmış oran korunur
    draftValue: document.querySelector(
      '#tax-list .tax-row[data-tax="kdv"] [data-role="value"]',
    ).textContent,
    applyDisabled: document.querySelector("#tax-apply").disabled,
  }));
  add(
    "FAZ B1 Sıfırla yalnız taslağı varsayılana alır, uygulanan oran korunur",
    taxReset.rate === 18 &&
      taxReset.draftValue.includes("20") &&
      taxReset.applyDisabled === false,
    JSON.stringify(taxReset),
  );

  // ---- FAZ B3 — Bakanlık sistemi (Devlet Yönetimi) ----
  const ministry = await page.evaluate(() => {
    // 0.18.0: bakanlık listesi Devlet grubu açıkken çizilir.
    if (activeSideTab !== "devlet") setSideTab("devlet");
    const rows = [...document.querySelectorAll("#ministry-list .ministry-row")];
    const first = rows[0];
    first.querySelector(".ministry-head").click();
    const body = first.querySelector('[data-role="body"]');
    const cards = [...body.querySelectorAll(".candidate-card")];
    const stats = cards[0]
      ? [...cards[0].querySelectorAll(".cand-stats > div")]
      : [];
    return {
      rowCount: rows.length,
      ids: rows.map((row) => row.dataset.ministry),
      open: !body.hidden,
      expanded: first
        .querySelector(".ministry-head")
        .getAttribute("aria-expanded"),
      candidateCount: cards.length,
      firstName: cards[0]?.querySelector(".cand-who strong")?.textContent ?? "",
      sub: cards[0]?.querySelector(".cand-sub")?.textContent ?? "",
      statCount: stats.length,
      statLabels: stats.map((row) => row.querySelector("dt")?.textContent),
      portrait: cards[0]?.querySelector(".cand-portrait")?.textContent ?? "",
      appointBtn: Boolean(cards[0]?.querySelector('[data-action="appoint"]')),
      badge: first.querySelector('[data-role="minister"]').textContent,
      report: body.querySelector(".minister-report")?.textContent ?? "",
      historyEmpty: document.querySelector("#ministry-history-list")
        .textContent,
    };
  });
  add(
    "FAZ B3 Bakanlık paneli12 bakanlık ve her biri için aday listesi sunar",
    ministry.rowCount === 12 &&
      new Set(ministry.ids).size === 12 &&
      ministry.open === true &&
      ministry.expanded === "true" &&
      ministry.candidateCount >= 4 &&
      ministry.firstName.length > 3 &&
      ministry.firstName.includes(" ") &&
      /\d{2}/.test(ministry.sub) &&
      ministry.statCount >= 7 &&
      ministry.appointBtn === true &&
      ministry.portrait.length >= 2 &&
      ministry.historyEmpty.includes("Henüz"),
    JSON.stringify(ministry),
  );

  // Aday ataması: rozet dolar, geçmişe yazar, aday listeden çıkar
  const appoint = await page.evaluate(() => {
    if (activeSideTab !== "devlet") setSideTab("devlet");
    const row = document.querySelector("#ministry-list .ministry-row");
    const body = row.querySelector('[data-role="body"]');
    const name = body.querySelector(".cand-who strong").textContent;
    body.querySelector('.candidate-card [data-action="appoint"]').click();
    return {
      name,
      badge: row.querySelector('[data-role="minister"]').textContent,
      historyLen: state.ministerHistory.length,
      appointed: Object.keys(state.cabinet.appointed).length,
      historyText: document.querySelector("#ministry-history-list").textContent,
      report: row.querySelector(".minister-report")?.textContent ?? "",
      currentCard: Boolean(
        body.querySelector(".minister-current .candidate-card"),
      ),
      dismissBtn: Boolean(body.querySelector('[data-action="dismiss"]')),
    };
  });
  add(
    "FAZ B3 Aday ataması bakanı göreve getirir, geçmişe ve rapora yazar",
    appoint.badge === appoint.name &&
      appoint.historyLen >= 1 &&
      appoint.appointed >= 1 &&
      appoint.historyText.includes("atandı") &&
      appoint.currentCard === true &&
      appoint.dismissBtn === true &&
      appoint.report.includes("Günlük Rapor"),
    JSON.stringify(appoint),
  );

  // 0.73.0 — aynı bakanlığa 60 gün dolmadan yeni atama hizbi değiştirmez;
  // haber satırı kalan günü yazar.
  const reappoint = await page.evaluate(() => {
    if (activeSideTab !== "devlet") setSideTab("devlet");
    const row = document.querySelector("#ministry-list .ministry-row");
    const ministryId = row.dataset.ministry;
    const body = row.querySelector('[data-role="body"]');
    const before = JSON.stringify(state.factions);
    body
      .querySelector('.candidate-list .candidate-card [data-action="appoint"]')
      .click();
    return {
      same: JSON.stringify(state.factions) === before,
      wait: globalThis.YeniUfuklarData.factions.appointmentWait(
        state,
        ministryId,
      ),
      news: document.querySelector("#event-list")?.textContent ?? "",
    };
  });
  add(
    "0.73.0 Kabine: 60 gün dolmadan yeniden atama hizbi değiştirmez",
    reappoint.same &&
      reappoint.wait === 60 &&
      reappoint.news.includes("Hizip etkisi 60 gün sonra"),
    JSON.stringify(reappoint).slice(0, 300),
  );

  // Görevden alma: rozet boşalır, geçmişe yazar
  const dismiss = await page.evaluate(() => {
    if (activeSideTab !== "devlet") setSideTab("devlet");
    const row = document.querySelector("#ministry-list .ministry-row");
    row.querySelector('[data-action="dismiss"]').click();
    return {
      badge: row.querySelector('[data-role="minister"]').textContent,
      appointed: Object.keys(state.cabinet.appointed).length,
      historyLen: state.ministerHistory.length,
      historyText: document.querySelector("#ministry-history-list").textContent,
      emptyShown: row
        .querySelector(".minister-current")
        .textContent.includes("henüz kimse"),
    };
  });
  add(
    "FAZ B3 Görevden alma bakanlığı boşaltır ve geçmişe yazar",
    dismiss.badge === "Boş" &&
      dismiss.historyLen >= 2 &&
      dismiss.historyText.includes("görevden alındı") &&
      dismiss.emptyShown === true,
    JSON.stringify(dismiss),
  );

  // Öneri akışı: öneri üret → panelde göster → onayla
  const proposal = await page.evaluate(() => {
    const M = globalThis.YeniUfuklarData.ministers;
    // Kurulum: tüm bakanlık boşsa API ile atanır (UI ataması yukarıda sınandı)
    for (const ministry of M.MINISTRIES) {
      if (M.ministerOf(state, ministry.id)) continue;
      const candidate = M.candidatesFor(state, ministry.id)[0];
      if (candidate) M.appoint(state, ministry.id, candidate.id);
    }
    state.money = 90000;
    for (let i = 0; i < 600 && M.pendingProposals(state).length === 0; i += 1) {
      state.day += 1;
      M.advanceDaily(state);
    }
    render();

    const block = document.querySelector("#proposal-block");
    const card = document.querySelector(".proposal-card");
    const pre = {
      pending: M.pendingProposals(state).length,
      blockVisible: Boolean(block && !block.hidden),
      cardCount: document.querySelectorAll(".proposal-card").length,
      title: card?.querySelector("strong")?.textContent ?? "",
      detail: card?.querySelector(".proposal-detail")?.textContent ?? "",
      hasCost: (
        card?.querySelector(".proposal-meta")?.textContent ?? ""
      ).includes("Maliyet"),
      moneyBefore: state.money,
    };

    const approve = card?.querySelector('[data-action="approve"]');
    if (approve) approve.click();

    return {
      ...pre,
      moneyAfter: state.money,
      pendingAfter: M.pendingProposals(state).length,
      cardsAfter: document.querySelectorAll(".proposal-card").length,
    };
  });
  add(
    "FAZ B3 Bakan önerisi panelde görünür ve onaylayınca uygulanır",
    proposal.pending >= 1 &&
      proposal.blockVisible === true &&
      proposal.cardCount >= 1 &&
      proposal.title.length > 5 &&
      /[₺$€¥₹]|R\$/.test(proposal.detail) &&
      proposal.hasCost === true &&
      proposal.moneyAfter < proposal.moneyBefore &&
      proposal.pendingAfter === proposal.pending - 1 &&
      proposal.cardsAfter === proposal.cardCount - 1,
    JSON.stringify(proposal),
  );

  // Performans: günlük döngüde bakanların itibarı değişir
  const perf = await page.evaluate(() => {
    const M = globalThis.YeniUfuklarData.ministers;
    for (const ministry of M.MINISTRIES) {
      if (M.ministerOf(state, ministry.id)) continue;
      const candidate = M.candidatesFor(state, ministry.id)[0];
      if (candidate) M.appoint(state, ministry.id, candidate.id);
    }
    const pick = M.cabinet(state).filter((entry) => entry.candidate);
    const before = pick.map((entry) => entry.candidate.popularity);
    for (let i = 0; i < 60; i += 1) {
      state.day += 1;
      M.advanceDaily(state);
    }
    const after = pick.map((entry) => entry.candidate.popularity);
    return {
      count: pick.length,
      changed: after.filter((value, i) => value !== before[i]).length,
      rangeOk: after.every((value) => value >= 25 && value <= 100),
      reportDays: pick.filter((entry) => entry.candidate.lastReport).length,
      abilityChanged: pick.filter(
        (entry, i) => entry.candidate.ability !== before[i],
      ).length,
    };
  });
  add(
    "FAZ B3 Bakan performansı zamanla değişir, itibar aralıkta kalır",
    perf.count >= 12 &&
      perf.changed >= 1 &&
      perf.rangeOk === true &&
      perf.reportDays === perf.count,
    JSON.stringify(perf),
  );

  // ---- FAZ B4 — Tamamlanma kriteri (tek akışta üç koşul) ----
  const done = await page.evaluate(() => {
    // 0.18.0: bakanlık listesi Devlet grubu açıkken çizilir.
    if (activeSideTab !== "devlet") setSideTab("devlet");
    const M = globalThis.YeniUfuklarData.ministers;
    const T = globalThis.YeniUfuklarData.taxes;
    const rows = [...document.querySelectorAll("#ministry-list .ministry-row")];
    const open = (r) => {
      const head = r.querySelector(".ministry-head");
      if (head.getAttribute("aria-expanded") !== "true") head.click();
    };

    //1) Vergi oranı değiştirebilme: taslak → önizleme → onay
    const slider = document.querySelector(
      '#tax-list .tax-row[data-tax="kdv"] input[data-role="rate"]',
    );
    if (slider) {
      slider.value = "17";
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      document.querySelector("#tax-apply").click();
    }
    const taxChanged = state.taxRates.kdv === 17;
    // Önizleme özeti uygulanan orana göre yeniden yazılır (Günlük: X → X).
    const taxPreviewSeen = /Günlük: (\S+ \S+) → \1/.test(
      document.querySelector("#tax-summary").textContent,
    );

    //2) Rastgele isim/yaşlı adayları inceleyebilme (satır kapalıysa aç)
    open(rows[0]);
    const cards = [...rows[0].querySelectorAll(".candidate-card")];
    const inspected =
      cards.length >= 4 &&
      cards.every((card) => {
        const name = card.querySelector(".cand-who strong")?.textContent ?? "";
        const sub = card.querySelector(".cand-sub")?.textContent ?? "";
        const stats = card.querySelectorAll(".cand-stats > div").length;
        return name.includes(" ") && /\d{2}/.test(sub) && stats >= 7;
      });

    //3) Tüm bakanları atayabilme (boş olanlar UI ile doldurulur)
    let appointedAll = true;
    for (const r of rows) {
      const ministryId = r.dataset.ministry;
      if (M.ministerOf(state, ministryId)) continue; // zaten dolu
      open(r);
      const btn = r.querySelector('[data-role="body"] [data-action="appoint"]');
      if (btn) btn.click();
      if (!M.ministerOf(state, ministryId)) appointedAll = false;
    }
    const filled = M.MINISTRIES.filter((m) => M.ministerOf(state, m.id)).length;

    return {
      taxChanged,
      taxPreviewSeen,
      candidateCount: cards.length,
      inspected,
      appointedAll,
      filled,
      total: M.MINISTRIES.length,
      rate: T.preview(state, state.taxRates).changed === false,
    };
  });
  add(
    "FAZ B Tamamlanma kriteri: vergi değişir · aday incelenir · tüm bakanlar atanır",
    done.taxChanged === true &&
      done.taxPreviewSeen === true &&
      done.candidateCount >= 4 &&
      done.inspected === true &&
      done.appointedAll === true &&
      done.filled === done.total &&
      done.total === 12 &&
      done.rate === true,
    JSON.stringify(done),
  );

  // 0.75.0 — Ö46: 400 günlük hazine "Hepsi" + "Al" ile (2 işlem) rezerve
  // geçer ve geri döner; bu seçenekte Bas kapalı. Ö55: piyasa kartı son
  // şokun nedenini yazar. Ö23: mega proje satırı "kendini ~N günde öder".
  const rezerv = await page.evaluate(() => {
    const D = globalThis.YeniUfuklarData;
    setSideTab("ekonomi");
    const daily = Math.max(60, D.config.costScale(state) * 60);
    state.money = daily * 400;
    render();
    const amount = document.getElementById("bank-print-amount");
    const out = { options: [...amount.options].map((o) => o.value) };
    let actions = 0;
    amount.value = "all";
    amount.dispatchEvent(new Event("change"));
    actions += 1;
    document.getElementById("bank-reserve-buy").click();
    actions += 1;
    out.actions = actions;
    out.moneyAfterBuy = state.money;
    out.reserveDays = D.centralBank.saleValue(state) / daily;
    out.printDisabled = document.getElementById("bank-print-button").disabled;
    out.preview = document.getElementById("bank-print-preview").textContent;
    document.getElementById("bank-reserve-sell").click();
    out.moneyBack = state.money / daily;
    amount.value = "50";
    amount.dispatchEvent(new Event("change"));
    D.markets.shock(state, "crisis", { countries: [state.countryId] });
    render();
    out.shock =
      document.querySelector("#market-list .market-shock")?.textContent ?? "";
    setSideTab("devlet");
    render();
    out.mega =
      document.querySelector('#mega-select option[value="rail"]')?.dataset
        .detail ?? "";
    return out;
  });
  add(
    "0.75.0 Rezerv: Hepsi/%50/30 günlük gelir, 400 günlük hazine 2 işlemde rezerve",
    ["all", "half", "income30"].every((v) => rezerv.options.includes(v)) &&
      rezerv.actions <= 3 &&
      rezerv.moneyAfterBuy < 1 &&
      rezerv.reserveDays > 390 &&
      rezerv.printDisabled === true &&
      rezerv.preview.includes("yalnız rezerv") &&
      rezerv.moneyBack > 385,
    JSON.stringify(rezerv).slice(0, 400),
  );
  add(
    "0.75.0 Piyasa kartı son şokun nedenini yazar; mega satırı geri dönüşü",
    /Son şok \(gün \d+\): altın .* · Kriz: /.test(rezerv.shock) &&
      /kendini ~\d+ günde öder/.test(rezerv.mega),
    JSON.stringify({ shock: rezerv.shock, mega: rezerv.mega }),
  );

  // 0.0.0-a25 — Ö22: para basma iki basış ister, ilk basış önce/sonra
  // tablosunu açar. Ö35: A yuvası sıkıştırılmış kod tutar ve geri açılır.
  // Ö44: yıl karnesinde en büyük istikrar kayıpları satırı.
  const kolaylik = await page.evaluate(async () => {
    const D = globalThis.YeniUfuklarData;
    setSideTab("ekonomi");
    state.paused = true;
    render();
    const out = {};
    const select = document.getElementById("bank-print-amount");
    select.value = "100";
    select.dispatchEvent(new Event("change"));
    const btn = document.getElementById("bank-print-button");
    const printed = state.centralBank.printed;
    btn.click();
    out.firstPrinted = state.centralBank.printed !== printed;
    out.confirmLabel = btn.textContent.trim();
    const table = document.querySelector(".bank-print-table");
    out.rows = table ? table.querySelectorAll("tr").length : 0;
    out.tableText = table ? table.innerText.replace(/\s+/g, " ") : "";
    btn.click();
    out.secondPrinted = state.centralBank.printed > printed;
    out.tableGone = !document.querySelector(".bank-print-table");
    out.label = btn.textContent.trim();
    // Ö35
    localStorage.removeItem(SAVE_KEY + "-slot-a");
    await saveToSlot("a");
    const raw = localStorage.getItem(SAVE_KEY + "-slot-a") || "";
    out.slotKind = JSON.parse(raw).kind;
    out.slotKB = Math.round(raw.length / 1024);
    out.exportKB = Math.round(buildExportPayload(false).length / 1024);
    const day = state.day;
    state.day += 3;
    await loadFromSlot("a");
    await loadFromSlot("a");
    out.slotDay = state.day === day;
    document.getElementById("slots-dialog")?.close();
    // Ö44
    D.yearbook.noteStability(state, "tax", -9);
    D.yearbook.noteStability(state, "war", -2);
    const report = D.yearbook.snapshot(state).current;
    showYearDialog(report);
    out.yearLine =
      document.querySelector("#year-body .year-losses")?.textContent ?? "";
    document.getElementById("year-dialog").close();
    return out;
  });
  add(
    "0.0.0-a25 Ö22 Para basma iki basış ister; önce/sonra tablosu",
    kolaylik.firstPrinted === false &&
      kolaylik.confirmLabel === "Basımı onayla" &&
      kolaylik.rows === 5 &&
      /Hazine/.test(kolaylik.tableText) &&
      /İstikrar/.test(kolaylik.tableText) &&
      kolaylik.secondPrinted === true &&
      kolaylik.tableGone === true &&
      kolaylik.label === "Bas",
    JSON.stringify(kolaylik).slice(0, 500),
  );
  add(
    "0.0.0-a25 Ö35 Yuva sıkıştırılmış kod tutar ve geri açılır",
    kolaylik.slotKind === "slot-code" &&
      kolaylik.slotKB * 3 < kolaylik.exportKB &&
      kolaylik.slotDay === true,
    JSON.stringify({
      kind: kolaylik.slotKind,
      kb: kolaylik.slotKB,
      exportKB: kolaylik.exportKB,
      day: kolaylik.slotDay,
    }),
  );
  add(
    "0.0.0-a25 Ö44 Yıl karnesinde en büyük istikrar kayıpları",
    /En büyük istikrar kayıpları: Vergi ve politika −9 · Savaş −2/.test(
      kolaylik.yearLine,
    ),
    kolaylik.yearLine,
  );

  // Madde19/20 — PWA: çevrimdışı + "yeni sürüm hazır" bildirimi
  const pwa = await (async () => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    const contract = await page.evaluate(() => ({
      toastText: globalThis.YeniUfuklarData.i18n.t("pwa.updateReady"),
      toastEn: globalThis.YeniUfuklarData.i18n.DICT.en["pwa.updateReady"],
      swScript: typeof navigator.serviceWorker.register === "function",
      controlled: Boolean(navigator.serviceWorker.controller),
    }));
    await page.context().setOffline(true);
    const offline = { ok: false };
    try {
      await page.reload({ waitUntil: "domcontentloaded" });
      offline.ok = await page.evaluate(
        () =>
          Boolean(document.querySelector("#page-title")) &&
          document.title.length > 0,
      );
    } finally {
      await page.context().setOffline(false);
    }
    return { contract, offlineOk: offline.ok };
  })();
  // Madde20/20 — Mod: yalnız sonsuz; mod seçimi yok
  const modes = await page.evaluate(() => {
    const g = globalThis.YeniUfuklarData;
    return {
      selectGone: !document.querySelector("#mode-select"),
      modes: Object.keys(g.config.MODES),
      endlessDefeat: g.config.MODES.endless.allowsDefeat,
    };
  });
  add(
    "Madde 20/20 Mod (yalnız sonsuz; mod seçimi, sandbox, hayatta kalma yok)",
    modes.selectGone === true &&
      modes.modes.length === 1 &&
      modes.modes[0] === "endless" &&
      modes.endlessDefeat === true,
    JSON.stringify(modes),
  );

  add(
    "Madde 19/20 PWA (çevrimdışı açılış + güncelleme bildirimi)",
    pwa.offlineOk === true &&
      pwa.contract.controlled === true &&
      pwa.contract.swScript === true &&
      pwa.contract.toastText.length > 10 &&
      typeof pwa.contract.toastEn === "string" &&
      pwa.contract.toastEn.length > 10,
    JSON.stringify(pwa),
  );

  add(
    "Savaş sırasında konsol hatası yok",
    errors.length === 0,
    errors.join(" | "),
  );

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("Özellik doğrulama çöktü:", error);
  process.exit(1);
});
