"use strict";

// 0.64.0 — Mehmet'in 1, 2 ve 6. kararları: vergi önizlemesi meclis
// desteğinin erimesini önceden söyler, ekonomi politikası değiştikten sonra
// 30 gün beklenir, telefonda öğretici ince bir şerittir.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const root = path.join(__dirname, "../..");

test("ağır vergi önizlemesi desteğin kaç günde %50 altına ineceğini söyler", () => {
  const { sim } = createSimulation({ days: 5 });
  sim.run("state.stability = 80;");
  const top = `Object.fromEntries(Object.keys(${D}.taxes.defaultRates()).map((k) => [k, 40]))`;
  const ce = json(sim, `${D}.taxes.causeEffect(state, ${top})`);
  assert.ok(ce.passes, "şimdi geçer");
  assert.ok(
    Number.isInteger(ce.supportDropDays) && ce.supportDropDays > 0,
    `gün ${ce.supportDropDays}`,
  );
  // Taban oranlar istikrarı aşındırmaz: uyarı yok.
  const base = json(
    sim,
    `${D}.taxes.causeEffect(state, ${D}.taxes.defaultRates())`,
  );
  assert.equal(base.supportDropDays, null);
});

test("ekonomi politikası değişince 30 gün değiştirilemez", () => {
  const { sim } = createSimulation({ days: 5 });
  const change = (v) => sim.run(`changeTaxPolicy(${JSON.stringify(v)});`);
  change("growth");
  assert.equal(sim.read("state.taxPolicy"), "growth");
  assert.equal(sim.read("policyDaysLeft()"), 30);
  change("austerity");
  assert.equal(
    sim.read("state.taxPolicy"),
    "growth",
    "bekleme sürerken değişmez",
  );
  sim.run("for (let i = 0; i < 30; i++) advanceDay();");
  assert.equal(sim.read("policyDaysLeft()"), 0);
  change("austerity");
  assert.equal(sim.read("state.taxPolicy"), "austerity");
  // Kayıt alanı temizlenir: bozuk değer bekleme yaratmaz.
  sim.run(`state.taxPolicyDay = "x"; ${D}.sanitizeState(state);`);
  assert.equal(sim.read("state.taxPolicyDay"), null);
  assert.equal(sim.read("policyDaysLeft()"), 0);
});

test("telefonda öğretici şeridi var", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /id="tut-strip"[^>]*aria-expanded="false"/);
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.match(
    css,
    /\.tutorial-panel:not\(\.is-open\) > :not\(\.tutorial-strip\)/,
  );
});
