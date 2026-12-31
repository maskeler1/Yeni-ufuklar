"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

// Tarayıcı betikleri globalThis'e yazar; veri dosyalarını aynı sırayla yükler.
function loadData() {
  const context = { globalThis: {} };
  context.globalThis = context;
  vm.createContext(context);
  for (const file of [
    "src/data/countries.js",
    "src/data/research.js",
    "src/core/game-config.js",
  ]) {
    vm.runInContext(read(file), context, { filename: file });
  }
  return context.YeniUfuklarData;
}

const data = loadData();
const i18nSource = read("src/core/i18n.js");
const renderSource = read("src/app/render.js");

test("madde4 · en ucuz konu ilk günün başlangıç bilimiyle karşılanabilir", () => {
  const cheapest = [...data.researchTopics].sort((a, b) => a.cost - b.cost)[0];
  const science = data.countries.map((c) => c.science);
  const money = data.countries.map((c) => c.money);
  assert.ok(
    cheapest.cost <= Math.min(...science),
    `en ucuz konu ${cheapest.id}=${cheapest.cost} bilim, en düşük başlangıç ${Math.min(...science)}`,
  );
  assert.ok(
    cheapest.money <= Math.min(...money),
    "hazine bedeli de ilk gün karşılanabilir olmalı",
  );
});

test("madde4 · her ülkenin ilk gün açabileceği en az bir konu var", () => {
  for (const country of data.countries) {
    const openable = data.researchTopics.some(
      (topic) => topic.cost <= country.science && topic.money <= country.money,
    );
    assert.ok(openable, `${country.id} ilk gün araştırma açamıyor`);
  }
});

test("madde4 · konu sayısı ve bedeller korundu", () => {
  assert.equal(data.researchTopics.length, 21); // 0.47.0; 0.0.0-a27 — +3
  for (const topic of data.researchTopics) {
    assert.ok(topic.cost > 0 && topic.money > 0, topic.id);
  }
});

test("madde4 · basılamayan düğme 'Araştır' yazmaz, nedeni data-reason ile taşır", () => {
  assert.match(
    renderSource,
    /const buttonLabel = disabled \? reasonText : i18n\.t\("sci\.research"\)/,
  );
  assert.match(renderSource, /data-reason=/);
  assert.match(renderSource, /aria-disabled="true"/);
  assert.match(renderSource, /research-reason/);
});

test("madde4 · eksik bilim/hazine ve ön koşul nedenleri hesaplanıyor", () => {
  assert.match(
    renderSource,
    // 0.47.0 — bedel researchCostOf ile (çağ konularında üretimle büyür).
    /const missingScience = Math\.max\(0, price\.science - state\.science\)/,
  );
  assert.match(
    renderSource,
    /const missingMoney = Math\.max\(0, price\.money - state\.money\)/,
  );
  for (const key of ["needPrereq", "needScience", "needMoney", "ended"]) {
    assert.match(renderSource, new RegExp(`sci\\.${key}`), `sci.${key}`);
    assert.equal(
      (i18nSource.match(new RegExp(`"sci\\.${key}"`, "g")) || []).length,
      2,
      `TR+EN sci.${key}`,
    );
  }
});

// Madde-C — eksik bilim nedeni iki kez yazıyordu (kart satırı + düğme) ve
// ileri katmanın 5 kartı geniş panelde dar sütunlara sıkışıyordu.
test("madde-C · kapalı konunun nedeni yalnız düğmede yazar, kartta tekrar etmez", () => {
  const { loadGame } = require("../helpers/simulate.js");
  const sim = loadGame({ seed: 11 });
  sim.run(
    'selectedCountryId = "turkiye"; elements.difficulty.value = "normal"; startGame();',
  );
  sim.run("state.science = 0; state.money = 0; renderResearch();");
  const html = sim.read("elements.researchList.innerHTML");
  const cards = html.split('<div class="research-card').slice(1);
  // 0.0.0-a27 — Yapay zekâ çağının konuları çağ gelene kadar çizilmez.
  assert.equal(
    cards.length,
    data.researchTopics.filter((t) => t.era !== "yapayzeka").length,
  );
  let checked = 0;
  for (const card of cards) {
    const button = card.match(/<button[^>]*>([^<]*)<\/button>/);
    assert.ok(button, "kartta düğme yok");
    const label = button[1].trim();
    const reasons = [
      ...card.matchAll(/class="research-reason"[^>]*>([^<]*)</g),
    ].map((m) => m[1]);
    for (const text of reasons) {
      assert.ok(
        !text.includes(label),
        `neden iki kez yazıyor: düğme "${label}", satır "${text}"`,
      );
    }
    if (/bilim eksik/.test(label)) checked += 1;
  }
  assert.ok(checked > 0, "en az bir düğme eksik bilimi göstermeli");

  // Bilim tamam, hazine eksik: düğme hazineyi, satır ek bir şey yazmaz.
  sim.run("state.science = 999; state.money = 0; renderResearch();");
  const moneyOnly = sim.read("elements.researchList.innerHTML");
  // 0.24.0 — eksik hazine ülkenin parasıyla yazılır ("₺… eksik").
  const MONEY_SHORT = /₺[^<]* eksik<\/button>/;
  assert.match(moneyOnly, MONEY_SHORT);
  for (const card of moneyOnly.split('<div class="research-card').slice(1)) {
    if (!MONEY_SHORT.test(card)) continue;
    assert.doesNotMatch(
      card,
      /research-reason/,
      "düğme hazineyi yazıyorsa satırda tekrar olmamalı",
    );
  }

  // İkisi de eksik: düğme bilimi, satır yalnız hazineyi yazar.
  sim.run("state.science = 0; state.money = 0; renderResearch();");
  const both = sim.read("elements.researchList.innerHTML");
  assert.match(both, /data-reason="extra">₺[^<]+ eksik</);
});

test("madde-C · araştırma katmanları okunur ızgarada (masaüstü + mobil)", () => {
  const css = read("styles.css");
  const tier = css.match(/\.tier-cards \{([^}]*)\}/);
  assert.ok(tier, ".tier-cards kuralı yok");
  assert.match(tier[1], /display:\s*grid/);
  assert.match(
    tier[1],
    /repeat\(auto-fill,\s*minmax\(min\(2[0-9]{2}px,\s*100%\),\s*1fr\)\)/,
    "kartlar en az ~200px genişlikte kalmalı, dar ekranda tek sütuna inmeli",
  );
  assert.match(
    css,
    /\.research-tree \.research-card \{[^}]*grid-template-columns:\s*29px minmax\(0,\s*1fr\)/,
    "ağaç kartında düğme metnin altına inmeli",
  );
});
