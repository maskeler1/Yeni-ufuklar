"use strict";

// 0.0.0-a23 — aşama 23: metin, biçim ve dil (madde 51, 55, 56, 71, 88, 94).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const str = (sim, expr) => sim.read(`String(${expr})`);

test("Türkçe ek adın ve kısaltmanın okunuşuna uyar (madde 51)", () => {
  const { sim } = createSimulation({ days: 1 });
  const sfx = (w, k) =>
    str(sim, `${D}.i18n.suffix(${JSON.stringify(w)}, ${JSON.stringify(k)})`);
  assert.equal(sfx("ABD", "dat"), "ABD'ye");
  assert.equal(sfx("Hindistan", "dat"), "Hindistan'a");
  assert.equal(sfx("Yuva B", "dat"), "Yuva B'ye");
  assert.equal(sfx("Almanya", "dat"), "Almanya'ya");
  assert.equal(sfx("Japonya", "acc"), "Japonya'yı");
  assert.equal(sfx("ABD", "acc"), "ABD'yi");
  assert.equal(sfx("Türkiye", "acc"), "Türkiye'yi");
  assert.equal(sfx("Brezilya", "acc"), "Brezilya'yı");
  assert.equal(sfx("Irak", "loc"), "Irak'ta");
  assert.equal(sfx("Hindistan", "abl"), "Hindistan'dan");
  assert.equal(sfx("Nepal", "dat"), "Nepal'e");
  assert.equal(sfx("115", "dat"), "115'e");
  assert.equal(sfx("40", "gen"), "40'ın");
  // Sayı ekleri eski denetimden geçmeye devam eder.
  assert.equal(
    str(sim, `${D}.i18n.fixSuffixes("Teknoloji seviyesini 17'e çıkar")`),
    "Teknoloji seviyesini 17'ye çıkar",
  );
  assert.equal(str(sim, `${D}.i18n.fixSuffixes("2026'da")`), "2026'da");
  assert.equal(str(sim, `${D}.i18n.fixSuffixes("1000'den")`), "1000'den");
});

test("rakipler arası savaş başlığı ve kayıt bildirimi doğru ekle yazılır", () => {
  const { sim } = createSimulation({ days: 1 });
  const src = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "../../src/core/rival-wars.js"),
    "utf8",
  );
  assert.doesNotMatch(src, /\}'ya savaş açtı/);
  assert.equal(str(sim, `trSuffix("ABD", "acc")`), "ABD'yi");
  assert.equal(str(sim, `trSuffix("Yuva B", "dat")`), "Yuva B'ye");
});

test("formatPercent: eksi başta, ondalık dilin ayırıcısıyla (madde 55)", () => {
  const { sim } = createSimulation({ days: 1 });
  assert.equal(str(sim, "formatPercent(-23)"), "−%23");
  assert.equal(str(sim, 'formatPercent("-13,3")'), "−%13,3");
  assert.equal(str(sim, "formatPercent(1.8)"), "%1,8");
  assert.equal(str(sim, "formatPercent(-0.04)"), "%0");
  assert.equal(str(sim, "formatPercent(42)"), "%42");
  sim.run(`${D}.i18n.setLang("en")`);
  assert.equal(str(sim, "formatPercent(-23)"), "−23%");
  assert.equal(str(sim, "formatPercent(1.8)"), "1.8%");
  assert.equal(str(sim, "formatPercent(36.9)"), "36.9%");
  assert.equal(str(sim, "formatNumber(185705)"), "185,705");
  assert.equal(str(sim, "pctText(36.9)"), "36.9%");
  sim.run(`${D}.i18n.setLang("tr")`);
  assert.equal(str(sim, "formatNumber(185705)"), "185.705");
  assert.equal(str(sim, "pctText(36.9)"), "%36,9");
});

test("senaryo satırı oyunun diliyle ve ülkenin parasıyla yazılır (madde 56, 88)", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(`${D}.i18n.setLang("en")`);
  const en = JSON.parse(
    sim.read(
      `JSON.stringify(${D}.scenarios.apply(JSON.parse(JSON.stringify(state)), "kriz", () => 0.5))`,
    ),
  );
  assert.match(en.detail, /^Stability \d+→\d+, treasury /);
  assert.doesNotMatch(en.detail, /hazine|İstikrar|1000→800/);
  sim.run(`${D}.i18n.setLang("tr")`);
  const tr = JSON.parse(
    sim.read(
      `JSON.stringify(${D}.scenarios.apply(JSON.parse(JSON.stringify(state)), "kriz", () => 0.5))`,
    ),
  );
  assert.match(tr.detail, /^İstikrar \d+→\d+, hazine /);
  assert.doesNotMatch(tr.detail, /hazine 1000→800/);
});

test("hizip adları her dilde kendi adıyla (madde 56: Intellectuals (%24))", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run("state.factions.aydinlar = 24;");
  const causes = JSON.parse(
    sim.read(`JSON.stringify(${D}.postmortem.causes(state))`),
  );
  const fac = causes.find((c) => c.kind === "factions");
  assert.ok(fac, "küskün hizip nedeni var");
  assert.match(fac.text.tr, /Aydınlar \(%24\)/);
  assert.match(fac.text.en, /\(24%\)/);
  assert.doesNotMatch(fac.text.en, /%24/);
});

test("dünya piyasası alımı 'ülkesinden' demez (madde 94)", () => {
  const { sim } = createSimulation({ days: 1 });
  assert.equal(
    str(sim, `${D}.i18n.t("goods.boughtWorldDetail")`),
    "Dünya piyasasından {q} parti alındı: {m}.",
  );
  sim.run(`${D}.i18n.setLang("en")`);
  assert.equal(
    str(sim, `${D}.i18n.t("goods.boughtWorldDetail")`),
    "Bought {q} lots on the world market: {m}.",
  );
});
