"use strict";

// FAZ C3 — Askeri güçler e2e kontrolü:
// oyuncu ordusu,167 ülkenin kuvvet kaydı, asker alımı (UI), günlük bakım,
// dünya ordularının değişimi, canlı bilgi paneli ve konsol temizliği.
//
// Çalıştırma: node tests/e2e/faz-c3.js   (sunucu 8080 açıkken)

const { openGame, report } = require("./harness");

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(400);

  // ---- 1/11 Kurulum ----
  const init = await page.evaluate(() => {
    const api = globalThis.YeniUfuklarData.worldMil;
    const mil = api.ensure(state);
    const w = api.ensureWorld(state);
    return {
      active: api.totalForces(mil),
      ground: mil.ground,
      air: mil.air,
      navy: mil.navy,
      tanks: mil.tanks,
      readiness: mil.readiness,
      morale: mil.morale,
      worldCount: Object.keys(w.countries).length,
      expected: globalThis.YeniUfuklarData.world.COUNTRIES.length,
      upkeep: api.playerUpkeep(mil).total,
    };
  });
  add(
    "Oyun başında oyuncu ordusu kuruluyor",
    init.active > 0 &&
      init.ground > 0 &&
      init.air > 0 &&
      init.navy > 0 &&
      init.tanks > 0,
    `aktif=${init.active} kara=${init.ground} hava=${init.air} deniz=${init.navy}`,
  );
  add(
    "167 ülkenin dünya ordusu kaydı var",
    init.worldCount === 167 && init.worldCount === init.expected,
    `${init.worldCount}/${init.expected}`,
  );
  add(
    "Günlük bakım oyun parası ölçeğinde",
    init.upkeep > 0 && init.upkeep < 60,
    `${init.upkeep}/gün`,
  );

  // ---- 2/11 Askerlik paneli görünür ----
  // Askerlik paneli artık "Ordu" grubunda (Madde3) — önce o grubu aç.
  await page.evaluate(() => {
    const btn = document.querySelector('.side-tab[data-tab="ordu"]');
    if (btn && !btn.classList.contains("active")) btn.click();
  });
  await page.waitForTimeout(120);
  const panel = await page.evaluate(() => {
    const g = (id) => document.getElementById(id)?.textContent?.trim();
    const sec = document.getElementById("military-panel");
    const visible =
      sec && getComputedStyle(sec).display !== "none" && !sec.hidden;
    return {
      visible,
      active: g("mil-active"),
      ground: g("mil-ground"),
      equip: g("mil-equip"),
      readiness: g("mil-readiness"),
      morale: g("mil-morale"),
      upkeep: g("mil-upkeep"),
      pay: g("mil-pay"),
      cost: g("mil-cost"),
      power: g("mil-power-badge"),
      empty: [
        "mil-active",
        "mil-ground",
        "mil-air",
        "mil-navy",
        "mil-reserve",
        "mil-equip",
        "mil-readiness",
        "mil-morale",
        "mil-upkeep",
        "mil-pay",
        "mil-cost",
        "mil-cap",
      ].filter((id) => !g(id) || g(id) === "—"),
    };
  });
  add(
    "Askerlik paneli görünür ve dolu",
    panel.visible && panel.empty.length === 0,
    panel.empty.length ? `boş: ${panel.empty.join(", ")}` : "tamam",
  );

  // ---- 3/11 Askeralma (UI) ----
  const recruit = await page.evaluate(() => {
    const api = globalThis.YeniUfuklarData.worldMil;
    state.money = 5000; //2000 ×0.5 =1000 birim — başlangıç hazinesi yetmez
    const before = {
      active: api.totalForces(api.ensure(state)),
      money: state.money,
      power: state.power,
    };
    document.getElementById("mil-branch").value = "ground";
    document.getElementById("mil-count").value = "2000";
    document.getElementById("mil-recruit-form").requestSubmit();
    return {
      before,
      after: {
        active: api.totalForces(api.ensure(state)),
        money: state.money,
        power: state.power,
      },
      note: document.getElementById("mil-note")?.textContent,
    };
  });
  add(
    "Asker alımı kuvveti artırıyor ve para düşürüyor",
    recruit.after.active === recruit.before.active + 2000 &&
      recruit.after.money < recruit.before.money &&
      recruit.after.power >= recruit.before.power,
    `aktif ${recruit.before.active}→${recruit.after.active}, para ${recruit.before.money}→${recruit.after.money}, power ${recruit.before.power}→${recruit.after.power}`,
  );
  add(
    "Asker alımı bildirimi gösteriliyor",
    /2000/.test(recruit.note || ""),
    String(recruit.note),
  );

  // ---- 4/11 Yetersiz hazine ----
  const blocked = await page.evaluate(() => {
    const api = globalThis.YeniUfuklarData.worldMil;
    state.money = 1;
    const before = api.totalForces(api.ensure(state));
    document.getElementById("mil-branch").value = "air";
    // 0.0.0-a14 — ordu %70'le başlıyor: tavana kalan yer 50 binden az olabilir;
    // hazine denetimi tavanın içindeki bir sayıyla sınanır.
    document.getElementById("mil-count").value = String(
      Math.max(100, Math.min(10000, api.recruitRoom(state, "air"))),
    );
    document.getElementById("mil-recruit-form").requestSubmit();
    return {
      after: api.totalForces(api.ensure(state)),
      before,
      money: state.money,
      note: document.getElementById("mil-note")?.textContent,
      err: document.getElementById("mil-note")?.className,
    };
  });
  add(
    "Yetersiz hazineyle asker alınamıyor",
    blocked.after === blocked.before &&
      blocked.money === 1 &&
      /hazine/i.test(blocked.note || ""),
    `${blocked.note} / sınıf=${blocked.err}`,
  );
  await page.evaluate(() => {
    state.money = 5000; // sonraki adımlar için
  });

  // ---- 5/11 Günlük bakım ----
  // Bakım izole ölçülür: advanceDay aynı anda gelir de ekler, bu yüzden
  // önce tickPlayer'ı para geliri olmadan çağırıp düşüşü doğrularız.
  const upkeep = await page.evaluate(() => {
    const api = globalThis.YeniUfuklarData.worldMil;
    const mil = api.ensure(state);
    const day = state.day;
    const moneyBefore = state.money;
    const r = api.tickPlayer(state, Math.random); // yalnız askerî bakım
    const afterIsolated = { money: state.money, r };
    advanceDay(); // gün akışı + gelir
    return {
      day,
      nowDay: state.day,
      moneyBefore,
      afterIsolated,
      activeAfter: api.totalForces(mil),
      moneyAfterDay: state.money,
      upkeep: r.upkeep,
    };
  });
  add(
    "Askerî bakım parayı düşürüyor (izole)",
    upkeep.afterIsolated.money < upkeep.moneyBefore &&
      upkeep.afterIsolated.r.upkeep.total > 0 &&
      upkeep.afterIsolated.money >= 0,
    `${upkeep.moneyBefore} → ${upkeep.afterIsolated.money} (bakım ${upkeep.afterIsolated.r.upkeep.total})`,
  );
  add(
    "Gün akışı ilerliyor ve yıpranma uygulanıyor",
    upkeep.nowDay === upkeep.day + 1 &&
      upkeep.activeAfter > 0 &&
      upkeep.moneyAfterDay >= 0,
    `gün ${upkeep.day}→${upkeep.nowDay}, aktif=${upkeep.activeAfter}`,
  );

  // ---- 6/11 Dünya orduları zamanla değişiyor ----
  const worldBefore = await page.evaluate(() =>
    JSON.parse(
      JSON.stringify({
        fra: globalThis.YeniUfuklarData.worldMil.ensureWorld(state).countries
          .FRA,
        usa: globalThis.YeniUfuklarData.worldMil.ensureWorld(state).countries
          .USA,
      }),
    ),
  );
  for (let i = 0; i < 40; i += 1) {
    await page.evaluate(() => advanceDay());
    await page.waitForTimeout(15);
    const opened = await page.evaluate(
      () => document.getElementById("event-dialog")?.open,
    );
    if (opened) {
      await page.evaluate(() => {
        const b = document.querySelector(
          "#event-choices .event-choice:not([disabled])",
        );
        if (b) b.click();
      });
      await page.waitForTimeout(30);
    }
  }
  const worldAfter = await page.evaluate(() =>
    JSON.parse(
      JSON.stringify({
        fra: globalThis.YeniUfuklarData.worldMil.ensureWorld(state).countries
          .FRA,
        usa: globalThis.YeniUfuklarData.worldMil.ensureWorld(state).countries
          .USA,
        tick: state.worldMil.tick,
        day: state.day,
      }),
    ),
  );
  add(
    "40 gün sonra dünya orduları değişiyor",
    worldAfter.tick === worldAfter.day &&
      (worldAfter.fra.readiness !== worldBefore.fra.readiness ||
        worldAfter.fra.active !== worldBefore.fra.active ||
        worldAfter.usa.active !== worldBefore.usa.active),
    `FRA hazır ${worldBefore.fra.readiness}→${worldAfter.fra.readiness}, USA aktif ${worldBefore.usa.active}→${worldAfter.usa.active}`,
  );

  // ---- 7/11 Canlı askeri bilgi paneli ----
  await page.evaluate(() =>
    globalThis.YeniUfuklarData.worldMap.selectCountry("SAU"),
  );
  await page.waitForTimeout(150);
  const dossier = await page.evaluate(() => {
    const g = (id) => document.getElementById(id)?.textContent?.trim();
    return {
      soldiers: g("map-stat-soldiers"),
      milpower: g("map-stat-milpower"),
      defense: g("map-stat-defense"),
      live: document
        .getElementById("map-stat-soldiers")
        ?.classList.contains("map-stat-live"),
      empty: [
        "map-stat-soldiers",
        "map-stat-milpower",
        "map-stat-defense",
      ].filter((id) => !g(id) || g(id) === "—"),
    };
  });
  add(
    "Bilgi paneli canlı askeri veri gösteriyor",
    dossier.empty.length === 0 &&
      dossier.live &&
      /\d/.test(dossier.soldiers || ""),
    `asker=${dossier.soldiers} güç=${dossier.milpower} bütçe=${dossier.defense} canlı=${dossier.live}`,
  );

  // ---- 8/11 Kayıt anahtarları ----
  const sanitize = await page.evaluate(() => {
    const hadMil = Boolean(state.military);
    const hadWorld = Boolean(state.worldMil);
    globalThis.YeniUfuklarData.sanitizeState(state);
    return {
      hadMil,
      hasMil: Boolean(state.military),
      hadWorld,
      hasWorld: Boolean(state.worldMil),
    };
  });
  add(
    "sanitizeState ordu alanlarını silmiyor",
    sanitize.hadMil &&
      sanitize.hasMil &&
      sanitize.hadWorld &&
      sanitize.hasWorld,
    JSON.stringify(sanitize),
  );

  // ---- 9/11 Eski kayıt geçişi ----
  const migrate = await page.evaluate(() => {
    const active = globalThis.YeniUfuklarData.worldMil.totalForces(
      state.military,
    );
    delete state.military;
    delete state.worldMil;
    globalThis.YeniUfuklarData.worldMil.normalizeState(state);
    return {
      hasMil: Boolean(state.military),
      hasWorld: Boolean(state.worldMil),
      count: Object.keys(state.worldMil.countries).length,
      prevActive: active,
      newActive: globalThis.YeniUfuklarData.worldMil.totalForces(
        state.military,
      ),
      money: state.money,
    };
  });
  add(
    "Eski kayıt (ordu alanı yok) bozulmadan tamamlanıyor",
    migrate.hasMil && migrate.hasWorld && migrate.count === 167,
    `ülke=${migrate.count} aktif=${migrate.newActive}`,
  );

  // ---- 10/11 Uzun koşu kararlılığı ----
  const stable = await page.evaluate(() => {
    const api = globalThis.YeniUfuklarData.worldMil;
    const bad = [];
    for (let i = 0; i < 60; i += 1) {
      state.day += 1;
      api.tickPlayer(state, Math.random);
      api.tickWorld(state, Math.random);
      const mil = api.ensure(state);
      if (!Number.isFinite(mil.active) || mil.active < 0) bad.push("active");
      if (mil.readiness < 10 || mil.readiness > 100) bad.push("readiness");
      if (mil.morale < 10 || mil.morale > 100) bad.push("morale");
      if (state.money < 0) bad.push("money");
      for (const c of Object.values(state.worldMil.countries)) {
        if (!Number.isFinite(c.active) || c.active < 0)
          bad.push(`${c.iso}.active`);
        if (c.readiness < 5 || c.readiness > 100)
          bad.push(`${c.iso}.readiness`);
      }
      if (bad.length) break;
    }
    return { bad: [...new Set(bad)].slice(0, 6) };
  });
  add(
    "60 günlük uzun koşu kararlı",
    stable.bad.length === 0,
    stable.bad.length ? `sorun: ${stable.bad.join(",")}` : "temiz",
  );

  // ---- 0.0.0-a14 · Yıpranma satırı ve ikmal anahtarı (Ö6) ----
  const supply = await page.evaluate(() => {
    render();
    const text = document.getElementById("mil-supply-text")?.textContent || "";
    const btn = document.getElementById("mil-supply-toggle");
    const before = state.military.supply;
    btn?.click();
    const afterOff = state.military.supply;
    const textOff =
      document.getElementById("mil-supply-text")?.textContent || "";
    const pressedOff = btn?.getAttribute("aria-pressed");
    btn?.click();
    return {
      text,
      textOff,
      before,
      afterOff,
      pressedOff,
      afterOn: state.military.supply,
      label: btn?.textContent || "",
    };
  });
  add(
    "Ordu sekmesinde yıpranma ve ikmal satırı, anahtar çalışıyor",
    /yılda ~%\d+ eriyor/.test(supply.text) &&
      /İkmal/.test(supply.text) &&
      supply.before === true &&
      supply.afterOff === false &&
      supply.pressedOff === "false" &&
      /İkmal kapalı/.test(supply.textOff) &&
      supply.afterOn === true &&
      /İkmali kapat/.test(supply.label),
    `${supply.text} | ${supply.textOff}`,
  );

  // ---- 11/11 Konsol temizliği ----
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
