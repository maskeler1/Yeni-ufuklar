"use strict";

// 0.0.0-a24 — aşama 24: savaş hedefi seçici (Ö8), haftalık duruş (Ö4),
// koalisyon satırı (Ö5), özel sipariş (Ö17) ve ürün sözleşmesi (Ö49)
// kartları, madende verim ve derin yatak düğmeleri (Ö47). Gerçek tarayıcıda,
// 1440 px ve 360 px, TR ve EN.

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    globalThis.YeniUfuklarData.tutorial.skip(state);
    state.money += 1e6;
    state.paused = true;
    state.nextEventDay = 1e9;
    render();
  });

  // 1) Ö8: istihbarat penceresinde hedef seçici; seçilen hedefle ilan.
  await page.evaluate(() => openWarIntel("almanya"));
  await page.waitForTimeout(150);
  const goalSel = await page.evaluate(() => {
    const sel = document.getElementById("war-goal");
    const r = sel?.getBoundingClientRect();
    return {
      options: sel ? [...sel.options].map((o) => o.value) : [],
      value: sel?.value,
      height: r ? Math.round(r.height) : 0,
      label: document.querySelector('label[for="war-goal"]')?.textContent,
    };
  });
  add(
    "Savaş penceresinde hedef seçici: üç hedef, varsayılan tazminat, ≥44 px",
    goalSel.options.join(",") === "reparations,territory,surrender" &&
      goalSel.value === "reparations" &&
      goalSel.height >= 44 &&
      goalSel.label === "Savaş hedefi",
    JSON.stringify(goalSel),
  );
  await page.selectOption("#war-goal", "territory");
  await page.click("#war-intel-confirm");
  await page.waitForTimeout(150);
  const war = await page.evaluate(() => {
    const w = state.wars.at(-1);
    return w ? { goal: w.goal, phase: w.phase, id: w.id } : null;
  });
  add(
    "Seçilen hedef savaş kaydına yazılır",
    war?.goal === "territory" && war.phase === "active",
    JSON.stringify(war),
  );

  // 2) Ö4: cephe kartında dört duruş düğmesi; taarruz seçilince diğerleri
  // 7 gün kapalı.
  await page.evaluate(() =>
    document.querySelector('.side-tab[data-tab="ordu"]').click(),
  );
  await page.waitForTimeout(200);
  const stance0 = await page.evaluate(() => {
    const btns = [...document.querySelectorAll(".war-stance button")];
    return {
      n: btns.length,
      pressed: btns
        .filter((b) => b.getAttribute("aria-pressed") === "true")
        .map((b) => b.textContent.trim()),
      minH: Math.min(
        ...btns.map((b) => Math.round(b.getBoundingClientRect().height)),
      ),
      note: document.querySelector(".war-stance-note")?.textContent ?? "",
    };
  });
  add(
    "Cephe kartında 4 duruş düğmesi (≥44 px), dengeli seçili, hedef satırda",
    stance0.n === 4 &&
      stance0.pressed.join() === "Dengeli" &&
      stance0.minH >= 44 &&
      stance0.note.includes("Hedef: Toprak"),
    JSON.stringify(stance0),
  );
  await page.click('.war-stance button[data-war-action="stance-offense"]');
  await page.waitForTimeout(150);
  const stance1 = await page.evaluate(() => ({
    stance: state.wars.at(-1).stance,
    disabled: [...document.querySelectorAll(".war-stance button")]
      .filter((b) => b.disabled)
      .map((b) => b.dataset.warAction),
    note: document.querySelector(".war-stance-note")?.textContent ?? "",
  }));
  add(
    "Taarruz seçilir; öteki duruşlar 7 gün kapalı, not bekleme yazar",
    stance1.stance === "offense" &&
      stance1.disabled.length === 3 &&
      stance1.note.includes("7 gün sonra"),
    JSON.stringify(stance1),
  );

  // 3) Ö5: koalisyon ilandan önce kurulmuşsa pencerede destek satırı.
  const coal = await page.evaluate(() => {
    state.coalition = {
      since: state.day - 5,
      members: ["japonya", "abd"],
      reason: "war",
    };
    const r = globalThis.YeniUfuklarData.war.intel(state, "hindistan");
    openWarIntel("hindistan");
    const rows = [...document.querySelectorAll("#war-intel-grid dt")].map(
      (d) => d.textContent,
    );
    closeWarIntel();
    return { n: r.coalition.length, rows };
  });
  add(
    "Koalisyon desteği şansa ve pencereye girer",
    coal.n === 2 && coal.rows.includes("Koalisyon desteği"),
    JSON.stringify(coal),
  );

  // 4) Ö17 ve Ö49: Diplomasi'de sipariş ve sözleşme kartları.
  await page.evaluate(() => {
    state.coalition = null;
    const G = globalThis.YeniUfuklarData.goods;
    const rel = state.diplomacy.find((d) => d.countryId === "japonya");
    rel.relation = 80;
    rel.trade = true;
    state.goods.stock.wheat = 500;
    state.goods.order = {
      countryId: "japonya",
      good: "wheat",
      qty: 120,
      pay: 400,
      day: state.day,
      until: state.day + G.ORDER.DAYS,
    };
    state.goods.contractOffer = {
      countryId: "japonya",
      good: "wheat",
      side: "sell",
      qty: 27,
      price: 1.4,
      until: state.day + 20,
    };
    document.querySelector('.side-tab[data-tab="diplomasi"]').click();
    render();
  });
  await page.waitForTimeout(200);
  const cards = await page.evaluate(() => ({
    order: document.querySelector(".partner-order strong")?.textContent ?? "",
    contract:
      document.querySelector(".partner-contract strong")?.textContent ?? "",
    deliverOff: document.querySelector('[data-order-answer="deliver"]')
      ?.disabled,
  }));
  add(
    "Sipariş ve sözleşme önerisi kartları görünür, stok yetince Teslim et açık",
    cards.order.includes("özel sipariş") &&
      cards.contract.includes("180 günlük") &&
      cards.deliverOff === false,
    JSON.stringify(cards),
  );
  const before = await page.evaluate(() => state.money);
  await page.click('[data-order-answer="deliver"]');
  await page.click('[data-contract-answer="accept"]');
  await page.waitForTimeout(150);
  const after = await page.evaluate(() => ({
    gain: state.money,
    order: state.goods.order,
    contract: Boolean(state.goods.contract),
    line: document.querySelector(".partner-deal")?.textContent ?? "",
  }));
  add(
    "Teslim ödemeyi getirir, sözleşme imzalanır ve satırı Boz düğmesiyle görünür",
    after.gain >= before + 400 &&
      after.order === null &&
      after.contract &&
      after.line.includes("Boz"),
    JSON.stringify({ ...after, before }),
  );
  await page.click('[data-contract-answer="break"]');
  await page.waitForTimeout(100);
  add(
    "Boz sözleşmeyi bitirir",
    await page.evaluate(() => state.goods.contract === null),
  );

  // 5) Ö47: maden tablosunda verim ve derin yatak düğmeleri.
  await page.evaluate(() => {
    const M = globalThis.YeniUfuklarData.mines;
    const [a, b] = M.sitesOf(state.countryId);
    const m = M.ensure(state);
    m.sites[a.id] = {
      status: "open",
      attempts: 1,
      left: 300,
      total: 300,
      stopped: 0,
      openedDay: 1,
    };
    m.sites[b.id] = {
      status: "depleted",
      attempts: 1,
      left: 0,
      total: 300,
      stopped: 0,
      openedDay: 1,
    };
    document.querySelector('.side-tab[data-tab="harita"]').click();
    render();
  });
  await page.waitForTimeout(200);
  const mine0 = await page.evaluate(() => ({
    up: document.querySelectorAll("[data-mine-upgrade]").length,
    deep: document.querySelectorAll("[data-mine-deep]").length,
  }));
  await page.evaluate(() =>
    document.querySelector("[data-mine-upgrade]")?.click(),
  );
  await page.waitForTimeout(100);
  const mine1 = await page.evaluate(() => {
    state.day = 1100;
    render();
    return {
      upgraded: Object.values(state.mines.sites).some((s) => s.upgraded),
      deep: document.querySelectorAll("[data-mine-deep]").length,
      status: document.querySelector(".mine-open td:last-child")?.textContent,
    };
  });
  add(
    "Maden: verim düğmesi işletmede, derin yatak yalnız Uzay çağında",
    mine0.up === 1 &&
      mine0.deep === 0 &&
      mine1.upgraded &&
      mine1.deep === 1 &&
      mine1.status.includes("verim +%50"),
    JSON.stringify({ mine0, mine1 }),
  );

  // 6) 360 px: cephe kartı taşmaz, duruş düğmeleri iki sıra.
  await page.setViewportSize({ width: 360, height: 780 });
  await page.evaluate(() => {
    document.querySelector('.side-tab[data-tab="ordu"]').click();
    render();
    // Telefonda kart kapalı gelebilir: başlığından açılır.
    const panel = document.getElementById("war-panel");
    if (panel?.classList.contains("is-collapsed"))
      panel.querySelector(".panel-collapse")?.click();
  });
  await page.waitForTimeout(250);
  const phone = await page.evaluate(() => {
    const card = document.querySelector(".war-card");
    const btns = [...document.querySelectorAll(".war-stance button")];
    const rows = new Set(
      btns.map((b) => Math.round(b.getBoundingClientRect().top)),
    );
    return {
      overflow: card ? card.scrollWidth - card.clientWidth : -1,
      rows: rows.size,
      minW: Math.min(
        ...btns.map((b) => Math.round(b.getBoundingClientRect().width)),
      ),
    };
  });
  add(
    "360 px: cephe kartı taşmaz, duruş düğmeleri ≥44 px genişlikte",
    phone.overflow <= 1 && phone.rows <= 2 && phone.minW >= 44,
    JSON.stringify(phone),
  );

  // 7) EN: düğme ve not metinleri İngilizce.
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.evaluate(() => {
    globalThis.YeniUfuklarData.i18n.setLang("en");
    render();
  });
  await page.waitForTimeout(200);
  const en = await page.evaluate(() => ({
    buttons: [...document.querySelectorAll(".war-stance button")].map((b) =>
      b.textContent.trim(),
    ),
    note: document.querySelector(".war-stance-note")?.textContent ?? "",
  }));
  add(
    "EN: duruş düğmeleri ve hedef satırı İngilizce",
    en.buttons.join() === "Balanced,Offensive,Defensive,Delay" &&
      en.note.startsWith("Goal: Territory"),
    JSON.stringify(en),
  );

  add("Konsol hatası yok", errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();
  process.exit(report(results) ? 0 : 1);
})();
