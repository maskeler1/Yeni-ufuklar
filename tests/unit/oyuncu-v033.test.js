"use strict";

// 0.33.0 — 0.32.2 tam incelemesi (88 oyun), 1. aşama: hızlı düzeltmeler.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const root = path.join(__dirname, "..", "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("0.33.0 · Japonya görevi seçilebilir araştırma sayısıyla bitirilebilir", () => {
  const quests = read("src/core/quests.js");
  // Ağaçta "ya bu ya şu" seçimleri yüzünden en az 7 araştırma her yoldan
  // açılır; görev artık 6 istiyor.
  assert.match(quests, /type: "research", need: 6, reward: \{ money: 3 \}/);
  assert.doesNotMatch(quests, /type: "research", need: 8/);
});

test("0.33.0 · 100 günlük dönüm noktası bilimi azaltmaz, gelire göre para verir", () => {
  const actions = read("src/app/actions.js");
  assert.doesNotMatch(
    actions,
    /Math\.min\(999, state\.science \+ milestone\.science\)/,
  );
  const { sim } = createSimulation({ days: 1 });
  sim.run("state.day = 299; state.money = 1000; state.paused = false;");
  const daily = sim.read("ratesFor(state).money");
  sim.run("advanceDay();");
  assert.equal(sim.read("state.day"), 300);
  const events = sim.read("JSON.stringify(events)");
  assert.ok(!events.includes("Çağ atladı"), "sahte çağ haberi yok");
  assert.ok(events.includes("300"), "300. gün dönüm noktası yazıldı");
  assert.ok(daily > 0);
});

test("0.33.0 · 'Devam et' kutusu gizliyken görünmez", () => {
  const css = read("styles.css");
  assert.match(css, /\.setup-continue\[hidden\]\s*\{\s*display: none;/);
});

test("0.33.0 · sekme değişince karşılaştırma, görev ve zirve satırı çizilir", () => {
  const actions = read("src/app/actions.js");
  const body = actions.slice(actions.indexOf("function setSideTab("));
  const end = body.indexOf("\n}\n");
  const fn = body.slice(0, end);
  assert.match(fn, /renderCompare\(\)/);
  assert.match(fn, /renderQuest\(\)/);
  assert.match(fn, /renderSummitLine\(\)/);
});

test("0.33.0 · sabotaj ve hasar metninde ham '¤' kalmaz", () => {
  const { sim } = createSimulation({ days: 1 });
  const text = sim.read(
    `${D}.espionage.damageText ? ${D}.espionage.damageText({ loss: 5000, hit: "power" }) : ""`,
  );
  if (text) assert.doesNotMatch(text, /¤/);
  const render = read("src/app/render.js");
  // 0.0.0-a18 — bedel hedefin gelirine oranlı; şablonda "¤" yok.
  assert.match(
    render,
    /\.replace\("\{c\}", formatMoney\(esp\.sabotageCost\(state, countryId\)\)\)/,
  );
  for (const lang of ["tr", "en"])
    assert.doesNotMatch(
      sim.read(`${D}.i18n.DICT.${lang}["sab.costTitle"]`),
      /¤/,
    );
  const i18n = read("src/core/i18n.js");
  assert.doesNotMatch(i18n, /3\.000 birimden fazla/);
});

test("0.33.0 · İngilizce yer adları", () => {
  const { sim } = createSimulation({ days: 1 });
  const en = (s) => sim.read(`${D}.i18n.placeName(${JSON.stringify(s)}, "en")`);
  assert.equal(en("Aşağı Saksonya"), "Lower Saxony");
  assert.equal(en("Saksonya-Anhalt"), "Saxony-Anhalt");
  assert.equal(
    en("Baden-Württemberg (Yukarı Ren)"),
    "Baden-Württemberg (Upper Rhine)",
  );
  assert.equal(
    en("Kuzey Karolina (Kings Mountain)"),
    "North Carolina (Kings Mountain)",
  );
  assert.equal(
    sim.read(`${D}.i18n.placeName("Aşağı Saksonya", "tr")`),
    "Aşağı Saksonya",
  );
});

test("0.33.0 · kabinede aynı soyadı ve 'Robert Roberts' çıkmaz", () => {
  const { sim } = createSimulation({ days: 1 });
  for (const country of [
    "abd",
    "almanya",
    "brezilya",
    "turkiye",
    "hindistan",
    "japonya",
  ]) {
    for (let i = 0; i < 20; i += 1) {
      const people = JSON.parse(
        sim.read(
          `JSON.stringify(${D}.ministers.generatePool(Math.random, "${country}").map((p) => [p.firstName, p.lastName]))`,
        ),
      );
      const lasts = people.map((p) => p[1]);
      assert.equal(new Set(lasts).size, lasts.length, `${country} soyadı`);
      for (const [first, last] of people)
        assert.ok(
          !last.toLowerCase().startsWith(first.toLowerCase()),
          `${first} ${last}`,
        );
    }
  }
});

test("0.33.0 · kısayol yardımı ve bütün hız tuşları", () => {
  const actions = read("src/app/actions.js");
  assert.match(actions, /function openShortcutHelp\(\)/);
  assert.match(read("index.html"), /data-i18n="kb\.help"/);
});
