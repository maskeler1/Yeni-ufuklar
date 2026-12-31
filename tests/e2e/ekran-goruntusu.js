"use strict";

// v0.7 — Yeni görünüm, gerçek oyun verisiyle: masaüstü (1440×900) ve telefon
// (390×844) ekran görüntüleri. Zorlayıcı veri: büyük ₺ tutarları, uzun ülke
// adı (harita bilgi kartı), dolu haber akışı ve bekleyen işler.
// Kontroller: yatay kaydırma yok, kaynak değerleri kutusuna sığıyor, konsol
// hatası yok. Görüntüler screenshots/ klasörüne yazılır (CI'da yüklenir).

const fs = require("node:fs");
const path = require("node:path");
const { openGame, report } = require("./harness");

const OUT = path.join(__dirname, "../../screenshots");

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { browser, page, errors } = await openGame();
  await page.setViewportSize({ width: 1440, height: 900 });
  const results = [];
  const add = (name, ok, detail = "") =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(400);

  // 40 gün oynat: haber akışı, kronik ve uyarılar dolsun.
  await page.evaluate(() => {
    // Görüntü için oyun 40 günde çökmesin (rastgele olaylar tohumsuz).
    for (let i = 0; i < 40; i += 1) {
      state.stability = Math.max(state.stability, 45);
      state.food = Math.max(state.food, 300);
      advanceDay();
    }
    // Büyük hazine: ₺ milyar düzeyi
    state.money = 2_400_000;
    // 1. aşama: defterde "diğer" satırı şişmesin; sonra biraz para bas ve
    // altın al ki merkez bankası satırları dolu görünsün.
    state.centralBank.seen = state.money;
    globalThis.YeniUfuklarData.centralBank.print(state, 250);
    globalThis.YeniUfuklarData.centralBank.tradeReserve(state, "gold", 100);
    // 3. aşama: iki maden işletmede, bir sondaj sürüyor.
    for (const id of ["tr-bor-eskisehir", "tr-krom-elazig"]) {
      state.mines.sites[id] = {
        status: "open",
        attempts: 1,
        left: 280,
        total: 306,
        stopped: 0,
        openedDay: 20,
      };
    }
    globalThis.YeniUfuklarData.mines.startDrill(
      state,
      "tr-demir-sivas",
      "derin",
    );
    state.paused = true;
    // Görüntü alınırken yeni olay penceresi açılmasın.
    state.nextEventDay = 999999;
    globalThis.YeniUfuklarData.returnDecisions.build(state);
    render();
  });
  await page.waitForTimeout(300);

  async function shot(name) {
    await page.evaluate(() => {
      document.querySelector("#toast")?.classList.remove("show");
      document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    });
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT, `${name}.png`) });
    // İsteğe bağlı: görüntüyü iş günlüğüne de yaz (artifact indirilemeyen
    // ortamlar için). Yalnız elle tetiklenen çalıştırmada açılır.
    if (process.env.NOVA_SHOTS_LOG === "true") {
      const jpg = await page.screenshot({ type: "jpeg", quality: 72 });
      const b64 = jpg.toString("base64");
      const size = 8000;
      for (let i = 0; i * size < b64.length; i += 1)
        console.log(
          `NOVA-SHOT ${name} ${i} ${b64.slice(i * size, (i + 1) * size)}`,
        );
    }
  }

  // Açık olay/karar pencereleri tıklamayı engellemesin. 0.77.0'dan beri
  // bir pencere kapanınca sırada bekleyen (ör. afet raporu) açılır; bu
  // yüzden açık pencere kalmayana dek birkaç kez kapatılır.
  async function closeDialogs() {
    for (let i = 0; i < 6; i += 1) {
      const open = await page.evaluate(() => {
        const list = [...document.querySelectorAll("dialog[open]")];
        list.forEach((d) => d.close());
        return list.length;
      });
      if (!open) return;
      await page.waitForTimeout(80);
    }
  }

  async function openGroup(group) {
    await closeDialogs();
    await page.click(`.side-tab[data-tab="${group}"]`);
    await page.waitForTimeout(300);
  }

  async function layoutChecks(label) {
    const m = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth - window.innerWidth,
      clipped: [...document.querySelectorAll(".top-resource .resource-value")]
        .filter((el) => el.offsetParent && el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.id),
      money: document.getElementById("money-value")?.textContent,
    }));
    add(`${label}: yatay kaydırma yok`, m.scroll <= 1, `fark ${m.scroll}px`);
    add(
      `${label}: kaynak değerleri kutusuna sığıyor`,
      m.clipped.length === 0,
      `${m.money} · kesilen: ${m.clipped.join(",") || "yok"}`,
    );
  }

  // ---- Masaüstü ----
  await openGroup("harita");
  await page.evaluate(() =>
    globalThis.YeniUfuklarData.worldMap.selectCountry("CAF"),
  );
  await page.waitForTimeout(200);
  const dossier = await page.evaluate(
    () => document.querySelector(".map-country-card strong")?.textContent,
  );
  add(
    "Uzun ülke adı bilgi kartında",
    /Orta Afrika/.test(dossier || ""),
    dossier,
  );
  await shot("masaustu-01-harita");
  await layoutChecks("Masaüstü");
  // 3. aşama: maden yatakları paneli (Harita grubu, haritanın altında).
  await page.evaluate(() =>
    document.getElementById("mines-panel")?.scrollIntoView({ block: "start" }),
  );
  await shot("masaustu-08-madenler");
  const mines = await page.evaluate(() => ({
    rows: document.querySelectorAll("#mines-body tr").length,
    open: document.querySelectorAll("#mines-body tr.mine-open").length,
    status: document.getElementById("mines-status")?.textContent || "",
    sites: document.querySelectorAll("#mine-site option").length,
    dots: (document.getElementById("mine-dots")?.getAttribute("d") || "")
      .length,
    openDots: (
      document.getElementById("mine-dots-open")?.getAttribute("d") || ""
    ).length,
  }));
  add(
    "Maden paneli ve haritadaki yataklar dolu",
    mines.rows >= 6 &&
      mines.open === 2 &&
      /Sondaj sürüyor/.test(mines.status) &&
      mines.sites >= 20 &&
      mines.dots > 100 &&
      mines.openDots > 10,
    JSON.stringify(mines),
  );
  await page.evaluate(() => window.scrollTo(0, 0));

  await openGroup("ekonomi");
  await shot("masaustu-02-ekonomi");
  // 1. aşama: merkez bankası, ürün ticareti ve piyasalar.
  await page.evaluate(() =>
    document.getElementById("bank-panel")?.scrollIntoView({ block: "start" }),
  );
  await shot("masaustu-06-merkez-bankasi");
  await page.evaluate(() =>
    document.getElementById("goods-panel")?.scrollIntoView({ block: "start" }),
  );
  await shot("masaustu-07-dis-ticaret");
  const bank = await page.evaluate(() => ({
    rows: document.querySelectorAll("#bank-ledger-body tr").length,
    kdv: document
      .getElementById("bank-ledger-body")
      ?.textContent.includes("KDV"),
    printed: document
      .getElementById("bank-ledger-body")
      ?.textContent.includes("Para basımı"),
    goods: document.querySelectorAll("#goods-body tr").length,
    markets: document.querySelectorAll("#market-list .market-row").length,
    inflation: document.getElementById("inflation-value")?.textContent,
  }));
  add(
    "Merkez bankası defteri, ürün tablosu ve piyasalar dolu",
    bank.rows > 5 &&
      bank.kdv &&
      bank.printed &&
      bank.goods === 4 &&
      bank.markets === 4 &&
      /%/.test(bank.inflation || ""),
    JSON.stringify(bank),
  );
  // 2. aşama: takvim ve mevsim kartı.
  const season = await page.evaluate(() => ({
    date: document.getElementById("calendar-date")?.textContent || "",
    label: document.getElementById("season-label")?.textContent || "",
    title: document.getElementById("season-title")?.textContent || "",
    wind: document.getElementById("season-wind")?.textContent || "",
    risks: document.querySelectorAll("#season-risks dt").length,
  }));
  add(
    "Takvim ve mevsim kartı dolu",
    /Şub/.test(season.date) &&
      /KIŞ/.test(season.label) &&
      /Şubat, 1\. yıl/.test(season.title) &&
      /Rüzgar:/.test(season.wind) &&
      season.risks >= 2,
    JSON.stringify(season),
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await openGroup("devlet");
  await shot("masaustu-03-devlet");
  // 5. aşama: toplum paneli (Devlet grubu): nüfus, teşvik önerisi, yardım.
  await page.evaluate(() => {
    const soc = globalThis.YeniUfuklarData.society;
    state.society.proposal = {
      id: "dogum",
      day: state.day,
      until: state.day + 20,
    };
    soc.onDisaster(state, {
      domestic: false,
      countryId: "brezilya",
      damage: 1800,
      city: "Porto Alegre",
    });
    render();
  });
  await page.waitForTimeout(200);
  await page.evaluate(() =>
    document
      .getElementById("society-panel")
      ?.scrollIntoView({ block: "start" }),
  );
  await shot("masaustu-10-toplum");
  const society = await page.evaluate(() => ({
    stats: document.querySelectorAll("#society-body .soc-stats dt").length,
    cards: document.querySelectorAll("#society-body .soc-card").length,
    approve: Boolean(
      document.querySelector('#society-body button[data-soc="approve"]'),
    ),
    help: Boolean(
      document.querySelector('#society-body button[data-soc="help"]'),
    ),
    text: document.getElementById("society-body")?.textContent || "",
  }));
  add(
    "Toplum paneli: nüfus, teşvik önerisi ve yardım isteği",
    // 0.0.0-a48 — asker tavanı ve emeklilik satırları (Ö48): 6 → 8.
    society.stats === 8 &&
      society.cards >= 2 &&
      society.approve &&
      society.help &&
      /Ortanca yaş/.test(society.text) &&
      /Doğum yardımı/.test(society.text) &&
      /Asker tavanı/.test(society.text) &&
      /Zamanla: genç payı/.test(society.text) &&
      /afet yardımı/.test(society.text),
    JSON.stringify({ ...society, text: society.text.slice(0, 160) }),
  );
  // Danışman kartı: kabine toplantısında üç bakanlığın önerisi.
  await page.evaluate(() => {
    state.council.card = {
      issue: "yatirim",
      day: state.day,
      until: state.day + 15,
    };
    render();
  });
  await page.waitForTimeout(200);
  await page.evaluate(() =>
    document
      .querySelector(".advisor-panel")
      ?.scrollIntoView({ block: "start" }),
  );
  await shot("masaustu-11-kabine");
  const council = await page.evaluate(() => ({
    options: document.querySelectorAll("#advisor-tip button[data-council]")
      .length,
    text: document.getElementById("advisor-tip")?.textContent || "",
  }));
  add(
    "Danışman kartı: kabine toplantısında üç öneri",
    council.options === 3 &&
      /KABİNE TOPLANTISI/.test(council.text) &&
      /Şehir hastaneleri/.test(council.text),
    JSON.stringify({ ...council, text: council.text.slice(0, 160) }),
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await openGroup("kayitlar");
  await shot("masaustu-04-kayitlar");
  // Yıl sonu karnesi: Ulusal karnesi panelinin başında, yıl şimdiye kadar.
  await page.evaluate(() =>
    document
      .querySelector(".achievements-panel")
      ?.scrollIntoView({ block: "start" }),
  );
  await shot("masaustu-12-karne");
  const yearbook = await page.evaluate(() => ({
    card: Boolean(document.querySelector("#achievement-list .yearbook-card")),
    rows: document.querySelectorAll("#achievement-list .yearbook-card tbody tr")
      .length,
    text:
      document.querySelector("#achievement-list .yearbook-card")?.textContent ||
      "",
  }));
  add(
    "Yıl sonu karnesi: yıl şimdiye kadar",
    yearbook.card &&
      yearbook.rows === 6 &&
      /şimdiye kadar/.test(yearbook.text) &&
      /Genel not/.test(yearbook.text),
    JSON.stringify({ ...yearbook, text: yearbook.text.slice(0, 160) }),
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await openGroup("diplomasi");
  await shot("masaustu-05-diplomasi");
  // 4. aşama: silah pazarı, paralı asker ve savaş ekonomisi (Ordu grubu).
  await page.evaluate(() => {
    const army = globalThis.YeniUfuklarData.army;
    const war = globalThis.YeniUfuklarData.war;
    army.buy(state, "k2", 1);
    army.buy(state, "tb2", 2);
    army.hireMercs(state, "tabur");
    war.declareWar(state, "japonya", Math.random, state.day, {
      approved: true,
    });
    for (let i = 0; i < 16; i += 1) {
      state.day += 1;
      war.tickWar(state, Math.random, state.day);
      army.tickDaily(state);
    }
    render();
  });
  await openGroup("ordu");
  await page.evaluate(() =>
    document.getElementById("arms-panel")?.scrollIntoView({ block: "start" }),
  );
  await shot("masaustu-09-ordu");
  const arms = await page.evaluate(() => ({
    rows: document.querySelectorAll("#arms-table tbody tr").length,
    blocked: document.querySelectorAll("#arms-table tbody tr.arms-blocked")
      .length,
    models: document.querySelectorAll("#arms-model option").length,
    packs: document.querySelectorAll("#merc-pack option").length,
    status: document.getElementById("arms-status")?.textContent || "",
  }));
  add(
    "Silah pazarı, paralı asker ve savaş ekonomisi görünüyor",
    arms.rows === 6 &&
      arms.blocked >= 1 &&
      arms.models >= 3 &&
      arms.packs === 3 &&
      /Savaşın/.test(arms.status) &&
      /Paralı asker/.test(arms.status) &&
      /Yaptırım/.test(arms.status) &&
      /Satın alınan teçhizat: \+[1-9]/.test(arms.status),
    JSON.stringify(arms),
  );

  const ui = await page.evaluate(() => {
    const tab = document.getElementById("tab-devlet");
    const money = document.getElementById("money-value");
    return {
      devletCount: tab.dataset.count || "",
      // 0.19.0: sayı dönüş kararları, isyan, kabine kararı, bakan ve
      // teşvik önerileri ile boş bakanlıkları birlikte sayar.
      devletExpected: globalThis.YeniUfuklarData.uiFeedback.badgeText(
        globalThis.YeniUfuklarData.uiFeedback.tabCounts(state, 0, 0).devlet,
      ),
      devletAtLeast:
        Number(tab.dataset.count || 0) >= state.pendingDecisions.length,
      devletName: tab.getAttribute("aria-label") || tab.textContent.trim(),
      tabText: tab.textContent.trim(),
      moneyColor: getComputedStyle(money).color,
      panelBg: getComputedStyle(document.querySelector(".news-card"))
        .backgroundColor,
      bodyBg: getComputedStyle(document.body).backgroundColor,
    };
  });
  add(
    "Devlet sekmesi bekleyen karar sayısını doğru gösterir",
    ui.devletCount === ui.devletExpected &&
      ui.devletAtLeast &&
      ui.tabText === "Devlet",
    JSON.stringify(ui),
  );
  add(
    "Hazine değeri altın",
    ui.moneyColor === "rgb(245, 198, 97)",
    ui.moneyColor,
  );
  add("Kart zemini sayfa zemininden farklı", ui.panelBg !== ui.bodyBg);

  // Değer artınca kaynak kartı kısa bir işaret alır.
  const bump = await page.evaluate(() => {
    state.money += 50_000;
    render();
    return document.querySelector(".money-card").classList.contains("bump-up");
  });
  add("Hazine artınca kart işaretlenir", bump);

  // ---- Telefon ----
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  await openGroup("ekonomi");
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot("telefon-01-ekonomi");
  await layoutChecks("Telefon");
  // 0.37.0 — telefonda 7 sekmenin hepsi görünür, kartlar katlanır, düğmeler
  // en az 44 piksel.
  const phone = await page.evaluate(() => {
    const tabs = [...document.querySelectorAll(".side-tab")].filter((t) => {
      const r = t.getBoundingClientRect();
      return r.left >= 0 && r.right <= window.innerWidth + 1 && r.width > 20;
    }).length;
    const tax = document.getElementById("tax-panel");
    const before = tax.classList.contains("is-collapsed");
    tax.querySelector(".panel-collapse")?.click();
    const after = tax.classList.contains("is-collapsed");
    tax.querySelector(".panel-collapse")?.click();
    const small = [...document.querySelectorAll(".stage button, .stage select")]
      .filter((b) => b.offsetParent !== null)
      .filter((b) => b.getBoundingClientRect().height < 40).length;
    return { tabs, before, after, small };
  });
  add(
    "Telefonda 7 sekme ekranda, kart katlanır, küçük düğme yok",
    phone.tabs === 7 && phone.before !== phone.after && phone.small === 0,
    JSON.stringify(phone),
  );
  await openGroup("harita");
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot("telefon-02-harita");

  // Telefonda ülke kartı haritanın üstüne binmez, altında durur.
  const phoneCard = await page.evaluate(() => {
    globalThis.YeniUfuklarData.worldMap.selectCountry("CAF");
    const card = document.getElementById("map-country-card");
    const canvas = document.getElementById("map-canvas");
    const c = card.getBoundingClientRect();
    const m = canvas.getBoundingClientRect();
    const ox = Math.max(
      0,
      Math.min(c.right, m.right) - Math.max(c.left, m.left),
    );
    const oy = Math.max(
      0,
      Math.min(c.bottom, m.bottom) - Math.max(c.top, m.top),
    );
    return {
      hidden: card.hidden,
      docked: card.classList.contains("is-docked"),
      cover: Math.round(((ox * oy) / (m.width * m.height)) * 1000) / 10,
      cardWidth: Math.round(c.width),
      pageWidth: document.documentElement.clientWidth,
    };
  });
  add(
    "Telefonda ülke kartı haritayı kapatmaz",
    !phoneCard.hidden && phoneCard.docked && phoneCard.cover < 5,
    JSON.stringify(phoneCard),
  );
  add(
    "Telefonda ülke kartı ekrana sığar",
    phoneCard.cardWidth <= phoneCard.pageWidth,
    JSON.stringify(phoneCard),
  );
  await page.evaluate(() =>
    document.getElementById("map-canvas").scrollIntoView({ block: "start" }),
  );
  await shot("telefon-03-ulke-karti");

  // Geniş ekrana dönünce kart yeniden haritanın içine yerleşir.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(200);
  const wideCard = await page.evaluate(() => {
    const card = document.getElementById("map-country-card");
    return {
      inCanvas: card.parentElement?.id === "map-canvas",
      docked: card.classList.contains("is-docked"),
    };
  });
  add(
    "Geniş ekranda ülke kartı haritanın içinde",
    wideCard.inCanvas && !wideCard.docked,
    JSON.stringify(wideCard),
  );

  add("Konsol hatası yok", errors.length === 0, errors.join(" | "));
  await browser.close();
  process.exit(report(results) ? 0 : 1);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
