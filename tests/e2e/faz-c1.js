"use strict";

// FAZ C1 — Gerçek dünya haritası e2e kontrolü:
// ülke sınırları, işaretçi konumları, bilgi paneli alanları, yakınlaştırma,
// seçim/ev/işgal/savaş vurguları, TR yerelleştirmesi ve konsol temizliği.
//
// Çalıştırma: node tests/e2e/faz-c1.js   (sunucu 8080 açıkken)

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  // Oyunu başlat (kurulum penceresi haritanın üzerinde duruyor)
  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(400);

  // ---- 1/14 Dünya verisi ve ülke yolları ----
  const map = await page.evaluate(() => ({
    count: document.querySelectorAll("#world-countries path.wc").length,
    total: globalThis.YeniUfuklarData?.world?.COUNTRIES?.length ?? 0,
    viewBox: document.getElementById("world-svg")?.getAttribute("viewBox"),
    hasMap: Boolean(globalThis.YeniUfuklarData?.worldMap),
  }));
  add(
    "167 ülke sınırı SVG olarak çiziliyor",
    map.count === 167 && map.total === 167,
    `yol=${map.count} veri=${map.total}`,
  );
  add(
    "Harita viewBox 1000×520",
    map.viewBox === "0 0 1000 520",
    String(map.viewBox),
  );
  add("worldMap modülü yüklü", map.hasMap);

  // ---- 2/14 İşaretçiler gerçek merkez koordinatlarında ----
  const markers = await page.evaluate(() =>
    [...document.querySelectorAll(".map-marker[data-iso]")].map((m) => ({
      iso: m.dataset.iso,
      left: parseFloat(m.style.left),
      top: parseFloat(m.style.top),
    })),
  );
  const allPlaced =
    markers.length === 6 &&
    markers.every(
      (m) => m.left > 0 && m.left < 100 && m.top > 0 && m.top < 100,
    );
  add(
    "6 işaretçi gerçek koordinatta",
    allPlaced,
    JSON.stringify(markers.map((m) => m.iso)),
  );
  const usa = markers.find((m) => m.iso === "USA");
  add(
    "ABD işaretçi Kuzey Amerika'da (sol %15-35)",
    usa && usa.left > 15 && usa.left < 35 && usa.top > 25 && usa.top < 50,
    usa && `left=${usa.left} top=${usa.top}`,
  );

  // ---- 3/14 Ülke seçimi → bilgi paneli ----
  await page.evaluate(() =>
    globalThis.YeniUfuklarData.worldMap.selectCountry("FRA"),
  );
  await page.waitForTimeout(150);
  const panel = await page.evaluate(() => {
    const g = (id) => document.getElementById(id)?.textContent?.trim();
    const card = document.getElementById("map-country-card");
    return {
      hidden: card.hidden,
      iso: card.dataset.iso,
      name: g("map-card-name"),
      capital: g("map-stat-capital"),
      pop: g("map-stat-pop"),
      area: g("map-stat-area"),
      lang: g("map-stat-lang"),
      religion: g("map-stat-religion"),
      gov: g("map-stat-gov"),
      leader: g("map-stat-leader"),
      gdp: g("map-stat-gdp"),
      pc: g("map-stat-pc"),
      inflation: g("map-stat-inflation"),
      unemp: g("map-stat-unemp"),
      budget: g("map-stat-budget"),
      soldiers: g("map-stat-soldiers"),
      milpower: g("map-stat-milpower"),
      defense: g("map-stat-defense"),
      tech: g("map-stat-tech"),
      relations: g("map-stat-relations"),
    };
  });
  add(
    "Tıklanınca bilgi paneli açılıyor",
    !panel.hidden && panel.iso === "FRA",
    `hidden=${panel.hidden} iso=${panel.iso}`,
  );

  const required = [
    ["ad", panel.name],
    ["başkent", panel.capital],
    ["nüfus", panel.pop],
    ["alan", panel.area],
    ["dil", panel.lang],
    ["din", panel.religion],
    ["yönetim", panel.gov],
    ["lider", panel.leader],
    ["GSYİH", panel.gdp],
    ["kişi başı", panel.pc],
    ["enflasyon", panel.inflation],
    ["işsizlik", panel.unemp],
    ["bütçe", panel.budget],
    ["asker", panel.soldiers],
    ["askerî güç", panel.milpower],
    ["savunma", panel.defense],
    ["teknoloji", panel.tech],
    ["diplomasi", panel.relations],
  ];
  const empty = required.filter(([, v]) => !v || v === "—").map(([k]) => k);
  add(
    "Bilgi panelinin 18 alanı dolu",
    empty.length === 0,
    empty.length ? `boş: ${empty.join(", ")}` : "tamam",
  );
  add(
    "Fransa gerçek verilerle (GSYİH trilyon, ordu yüz binlerde)",
    /\btrilyon\b/.test(panel.gdp || "") &&
      /\d{3}\.\d{3}/.test(panel.soldiers || ""),
    `${panel.gdp} / ${panel.soldiers}`,
  );

  // ---- 4/14 Türkçe yerelleştirme ----
  add("TR arayüzde ülke adı Türkçe", panel.name === "Fransa", panel.name);
  const trDetail = await page.evaluate(
    () => document.getElementById("map-card-detail")?.textContent,
  );
  add("Bölge etiketi Türkçe", /Avrupa/.test(trDetail || ""), String(trDetail));
  const trLang = await page.evaluate(
    () => document.getElementById("map-stat-lang")?.textContent,
  );
  add(
    "Dil adı Türkçe (Fransızca)",
    /Fransızca/.test(trLang || ""),
    String(trLang),
  );

  // ---- 5/14 Vurgular ----
  const highlight = await page.evaluate(() => ({
    selected: document.querySelector("#world-countries path.selected")?.dataset
      .iso,
    home: document.querySelector("#world-countries path.home")?.dataset.iso,
  }));
  add(
    "Seçili ülke vurgulanıyor",
    highlight.selected === "FRA",
    String(highlight.selected),
  );
  add(
    "Oyuncunun ülkesi (TUR) ev olarak işaretli",
    highlight.home === "TUR",
    String(highlight.home),
  );

  // ---- 6/14 Gerçek fare tıklaması ----
  const deuBox = await page.evaluate(() => {
    const r = document.getElementById("wc-DEU").getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.click(deuBox.x, deuBox.y);
  await page.waitForTimeout(200);
  const afterClick = await page.evaluate(() => ({
    selected: globalThis.YeniUfuklarData.worldMap.getSelected(),
    name: document.getElementById("map-card-name")?.textContent,
  }));
  add(
    "Fare tıklaması ülkeyi seçiyor",
    afterClick.selected === "DEU" && afterClick.name === "Almanya",
    `${afterClick.selected} / ${afterClick.name}`,
  );

  // ---- 7/14 Yakınlaştırma ----
  const before = await page.evaluate(
    () => document.getElementById("map-zoomable").style.transform,
  );
  await page.click("#zoom-in");
  await page.click("#zoom-in");
  const zoomIn = await page.evaluate(
    () => document.getElementById("map-zoomable").style.transform,
  );
  add(
    "Yakınlaştır çalışıyor",
    zoomIn !== before &&
      /scale\((\d+(\.\d+)?)\)/.test(zoomIn) &&
      parseFloat(zoomIn.match(/scale\(([\d.]+)\)/)[1]) > 1.5,
    zoomIn,
  );
  await page.click("#zoom-out");
  const zoomOut = await page.evaluate(
    () => document.getElementById("map-zoomable").style.transform,
  );
  const kOut = parseFloat((zoomOut.match(/scale\(([\d.]+)\)/) || [0, 1])[1]);
  const kIn = parseFloat((zoomIn.match(/scale\(([\d.]+)\)/) || [0, 1])[1]);
  add("Uzaklaştır çalışıyor", kOut < kIn, `${kIn} → ${kOut}`);
  await page.click("#zoom-reset");
  const reset = await page.evaluate(
    () => document.getElementById("map-zoomable").style.transform,
  );
  add(
    "Sıfırlama görünümü geri alıyor",
    !reset || reset === "translate(0px, 0px) scale(1)",
    reset || "(boş)",
  );

  // ---- 8/14 Sürükleyerek kaydırma ----
  const canvas = await page.evaluate(() => {
    const r = document.querySelector(".map-canvas").getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.click("#zoom-in");
  await page.mouse.move(canvas.x, canvas.y);
  await page.mouse.down();
  await page.mouse.move(canvas.x + 60, canvas.y + 30, { steps: 5 });
  await page.mouse.up();
  const dragged = await page.evaluate(
    () => document.getElementById("map-zoomable").style.transform,
  );
  add(
    "Sürükleyerek kaydırma çalışıyor",
    /translate\((-?\d+(\.\d+)?px)/.test(dragged) &&
      !/translate\(0px, 0px\)/.test(dragged),
    dragged,
  );
  await page.click("#zoom-reset");

  // ---- 9/14 Savaş / işgal renkleri ----
  await page.evaluate(() => {
    globalThis.YeniUfuklarData.worldMap.setWarCountries(["SYR", "IRQ"]);
    globalThis.YeniUfuklarData.worldMap.setOccupiedCountries(["UKR"]);
  });
  await page.waitForTimeout(120);
  const colors = await page.evaluate(() => ({
    war: [...document.querySelectorAll("#world-countries path.war")]
      .map((p) => p.dataset.iso)
      .sort(),
    occupied: [
      ...document.querySelectorAll("#world-countries path.occupied"),
    ].map((p) => p.dataset.iso),
  }));
  add(
    "Savaş ülkesi kırmızı vurgulanıyor",
    JSON.stringify(colors.war) === '["IRQ","SYR"]',
    JSON.stringify(colors.war),
  );
  add(
    "İşgal edilmiş ülke farklı renkte",
    JSON.stringify(colors.occupied) === '["UKR"]',
    JSON.stringify(colors.occupied),
  );
  await page.evaluate(() => {
    globalThis.YeniUfuklarData.worldMap.setWarCountries([]);
    globalThis.YeniUfuklarData.worldMap.setOccupiedCountries([]);
  });

  // ---- 10/14 Panel kapatma ----
  await page.click("#map-card-close");
  const closed = await page.evaluate(() => ({
    hidden: document.getElementById("map-country-card").hidden,
    stillShown: Boolean(
      document.querySelector("#world-countries path.selected"),
    ),
  }));
  add(
    "Kapat düğmesi paneli gizliyor",
    closed.hidden && !closed.stillShown,
    JSON.stringify(closed),
  );

  // ---- 11/14 EN arayüz ----
  await page.evaluate(() => globalThis.YeniUfuklarData.i18n.setLang("en"));
  await page.waitForTimeout(150);
  await page.evaluate(() =>
    globalThis.YeniUfuklarData.worldMap.selectCountry("FRA"),
  );
  await page.waitForTimeout(120);
  const en = await page.evaluate(() => ({
    name: document.getElementById("map-card-name")?.textContent,
    detail: document.getElementById("map-card-detail")?.textContent,
    gdp: document.getElementById("map-stat-gdp")?.textContent,
  }));
  add("EN arayüzde ülke adı İngilizce", en.name === "France", String(en.name));
  add(
    "EN arayüzde bölge İngilizce",
    /Europe/.test(en.detail || ""),
    String(en.detail),
  );
  await page.evaluate(() => globalThis.YeniUfuklarData.i18n.setLang("tr"));
  await page.waitForTimeout(120);

  // ---- 12/14 Kaynak bütçesi ----
  const size = await page.evaluate(async () => {
    const res = await fetch("src/data/world.js");
    const text = await res.text();
    return text.length;
  });
  add(
    "Dünya verisi makul boyutta (<500 KB)",
    size > 50000 && size < 500000,
    `${Math.round(size / 1024)} KB`,
  );

  // ---- 13/14 Yakınlaştırmada kenarlıklar net ----
  await page.click("#zoom-in");
  await page.click("#zoom-in");
  const stroke = await page.evaluate(() => {
    const p = document.querySelector("#world-countries path.wc");
    return getComputedStyle(p).vectorEffect;
  });
  add(
    "Yakınlaştırmada çizgi kalınlığı sabit",
    stroke === "non-scaling-stroke",
    String(stroke),
  );
  await page.click("#zoom-reset");

  // ---- 14/14 Konsol temizliği ----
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
