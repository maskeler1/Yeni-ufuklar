"use strict";

// 0.44.0 — 0.42.0 tam incelemesinin hızlı düzeltmeleri (C bölümü, 1. sürüm).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const root = path.join(__dirname, "../..");

test("0.44.0 · çağ yatırımı çağına gelmeden kurulamaz", () => {
  const { sim } = createSimulation({ days: 2 });
  sim.run("state.money = 1e9; globalThis.__tech = state.tech;");
  sim.run('invest("satellite"); invest("datacenter");');
  assert.equal(sim.read("state.tech"), sim.read("globalThis.__tech"));
  // Uzay çağında açılır.
  sim.run(`state.day = 1200; state.money = 1e9; invest("satellite");`);
  assert.equal(sim.read("state.tech"), sim.read("globalThis.__tech") + 1);
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.match(css, /\.project-card\[hidden\]\s*\{\s*display:\s*none/);
});

test("0.44.0 · sürekli araştırma Aydınlar'ın araştırma talebine sayılır", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.factionDemand = { faction: "aydinlar", kind: "research", count: 1, progress: 0 };
     ${D}.factions.noteDemand(state, "research", null);`,
  );
  assert.equal(sim.read("state.factionDemand.progress"), 1);
  const actions = fs.readFileSync(
    path.join(root, "src/app/actions.js"),
    "utf8",
  );
  const body = actions.slice(actions.indexOf("function researchRepeat"));
  assert.match(
    body.slice(0, 2500),
    /noteDemand\?\.\(state, "research", null\)/,
  );
});

test("0.44.0 · kongre: oy çoğunluğu gerekir, dost olmayan dünya kararı düşürür", () => {
  const { sim } = createSimulation({ days: 1 });
  // Konukların ilişkisi 45 (zirveye gelebilir), kimse 60'ın üstünde değil.
  // 0.65.0 — oy olasılıklı; zar 0,5 sabit: 45'te olasılık ~%16, 70'te ~%72.
  sim.run(
    `${D}.congress.normalizeState(state); for (const d of state.diplomacy) d.relation = 45;`,
  );
  sim.ctx.__guests = json(
    sim,
    "state.diplomacy.slice(0, 3).map((d) => d.countryId)",
  );
  const lost = json(
    sim,
    `${D}.congress.vote(state, "serbest-ticaret", "karbon-vergisi", globalThis.__guests, () => 0.5)`,
  );
  assert.equal(lost.won, false);
  assert.equal(lost.votes, 0);
  // Üç ülke 70'te: geçer. 0.0.0-a17 — saldırgan lider lobi yapar (Ö12);
  // çoğunluk denetimi için liderler teknoloji odaklı.
  const { sim: sim2 } = createSimulation({ days: 1 });
  sim2.run(
    `${D}.congress.normalizeState(state); for (const r of state.rivals) r.personality = "tech"; state.diplomacy.forEach((d, i) => { d.relation = i < 3 ? 70 : 40; });`,
  );
  sim2.ctx.__guests = json(
    sim2,
    "state.diplomacy.slice(0, 3).map((d) => d.countryId)",
  );
  const won = json(
    sim2,
    `${D}.congress.vote(state, "serbest-ticaret", "karbon-vergisi", globalThis.__guests, () => 0.5)`,
  );
  assert.equal(won.won, true);
  assert.equal(won.votes, 3);
});

test("0.44.0 · özel senaryo en alt istikrarı 35, oyun sonu istikrarı senaryodan ölçer", () => {
  const { sim } = createSimulation({ days: 1 });
  const clean = json(
    sim,
    `${D}.scenarios.cleanCustom({ stability: 10, food: 0, factions: 20 })`,
  );
  assert.equal(clean.stability, 35);
  assert.equal(clean.food, 50);
  assert.equal(clean.factions, 35);
  const actions = fs.readFileSync(
    path.join(root, "src/app/actions.js"),
    "utf8",
  );
  const start = actions.slice(actions.indexOf("function startGame"));
  assert.ok(
    start.indexOf("scenarios.apply(") < start.indexOf("state.history = push"),
    "ilk geçmiş kaydı senaryodan sonra yazılmalı",
  );
  // Başarımlar "son ağır gelişmeler"e girmez.
  sim.run(
    `state.chronicle = [{ day: 1, type: "olay", title: "Başarım: Dört Dörtlük", detail: "" },
      { day: 1, type: "kriz", title: "Kuraklık", detail: "" }];`,
  );
  const recent = json(sim, `${D}.postmortem.recentBlows(state)`);
  assert.deepEqual(
    recent.map((r) => r.title),
    ["Kuraklık"],
  );
});

test("0.44.0 · ilişki bildirimi eşikte gidip gelmez", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `const d = state.diplomacy[0]; d.relation = 40; ${D}.diplomacy.levelChanges(state);`,
  );
  // 35 sınırının hemen altı: henüz "Gergin" sayılmaz.
  sim.run("state.diplomacy[0].relation = 33;");
  assert.equal(json(sim, `${D}.diplomacy.levelChanges(state)`).length, 0);
  sim.run("state.diplomacy[0].relation = 36;");
  assert.equal(json(sim, `${D}.diplomacy.levelChanges(state)`).length, 0);
  // Sınırın 4 puan altı: bir kez bildirilir.
  sim.run("state.diplomacy[0].relation = 30;");
  const changes = json(sim, `${D}.diplomacy.levelChanges(state)`);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].to, "tense");
  // Geri 36'ya çıkmak "Nötr" bildirimi vermez (39'a kadar tampon).
  sim.run("state.diplomacy[0].relation = 36;");
  assert.equal(json(sim, `${D}.diplomacy.levelChanges(state)`).length, 0);
});

test("0.44.0 · rakip adı dile göre okunur", () => {
  const { sim } = createSimulation({ days: 1 });
  const id = sim.read("state.rivals.find((r) => r.id === 'almanya')?.id");
  if (!id) return; // oyuncu Almanya ise
  assert.equal(
    sim.read("state.rivals.find((r) => r.id === 'almanya').name"),
    "Almanya",
  );
  sim.run(`${D}.i18n.setLang?.("en");`);
  assert.equal(
    sim.read("state.rivals.find((r) => r.id === 'almanya').name"),
    "Germany",
  );
  sim.run(`${D}.i18n.setLang?.("tr");`);
  // Kayıtta ad yine düz metin olarak yazılır.
  const saved = json(sim, "state.rivals.find((r) => r.id === 'almanya')");
  assert.equal(saved.name, "Almanya");
});

test("0.44.0 · kayıt kodunda kronik bir kez yazılır", () => {
  const { sim } = createSimulation({ days: 20 });
  const body = JSON.parse(sim.read("buildCodePayload()"));
  assert.ok(Array.isArray(body.chronicle));
  assert.equal(body.state.chronicle, undefined);
  assert.equal(body.telemetry, undefined);
});

test("0.44.0 · metinler ve stiller", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  // Üst çubuktaki ülke adı dil çevirisiyle "Ülke seç"e dönmez.
  assert.doesNotMatch(html, /id="country-name" data-i18n=/);
  assert.match(html, /id="scen-stability" min="35"/);
  assert.match(html, /map\.legendPlayable/);
  assert.doesNotMatch(html, /Zafer yok/);
  assert.match(
    css,
    /pointer: coarse\)[\s\S]{0,80}\.shortcut-hint \{ display: none/,
  );
  assert.match(css, /\.mil-stats dd \{[^}]*color: var\(--text/);
});

test("0.44.0 · sürekli araştırmanın seviye bildirimi önemsiz sayılır", () => {
  const { sim } = createSimulation({ days: 1 });
  assert.equal(sim.read('isMinorToast("Tarım verimi seviye 4 oldu.")'), true);
  assert.equal(
    sim.read('isMinorToast("Science infrastructure reached level 3.")'),
    true,
  );
  assert.equal(sim.read('isMinorToast("Brezilya savaş ilan etti")'), false);
});
