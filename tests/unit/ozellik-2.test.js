"use strict";

// 0.69.0 — ajan incelemesi 14. aşama, ikinci parça: B18 istikrar defteri,
// B19 uzun dönem grafiklerinde ordu morali ve yedek.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";

test("B18: defter son 30 günün istikrar değişimiyle birebir tutuyor", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run("render = () => {};");
  const seen = new Map();
  for (let i = 0; i < 120 && !sim.read("state.ended"); i += 1) {
    sim.run("advanceDay();");
    if (sim.read("Boolean(currentEvent)")) sim.run("resolveEvent(0);");
    seen.set(sim.read("state.day"), sim.read("state.stability"));
  }
  const day = sim.read("state.day");
  const change = sim.read("state.stability") - seen.get(day - 30);
  const totals = JSON.parse(sim.read("JSON.stringify(ledgerTotals())"));
  const sum = Object.values(totals).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - change) < 0.05, `defter ${sum}, gerçek ${change}`);
  assert.ok(sim.read("state.stabilityLedger.length") <= 30);
  for (const k of Object.keys(totals))
    assert.notEqual(sim.read(`${D}.i18n.t("ledger.${k}")`), `ledger.${k}`, k);
});

test("B18: kayıt doğrulaması bozuk defteri temizler", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run(
    `state.stabilityLedger = [{ day: 3, by: { unrest: -4, "<x>": 2, war: "a" } }, { day: "x" }, 5]; ${D}.sanitizeState(state);`,
  );
  assert.equal(
    sim.read("JSON.stringify(state.stabilityLedger)"),
    JSON.stringify([{ day: 3, by: { unrest: -4 } }]),
  );
});

test("B19: uzun dönem kaydı ordu morali ve yedeği de tutuyor", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const entry = JSON.parse(
    sim.read(`JSON.stringify(${D}.history.longEntry(state))`),
  );
  assert.ok(Number.isFinite(entry.morale));
  assert.ok(Number.isFinite(entry.reserve));
  assert.ok(
    sim.read(
      `${D}.history.LONG_KEYS.includes("morale") && ${D}.history.LONG_KEYS.includes("reserve")`,
    ),
  );
});

test("madde 10: ticaret ve huzur başarımları 1. günde açılmıyor", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const check = (id) =>
    sim.read(`${D}.achievements.find((a) => a.id === "${id}").check(state)`);
  sim.run(
    `state.stability = 100; for (const d of state.diplomacy.slice(0, 3)) d.trade = true; ${D}.tradeDeals.sync?.(state);`,
  );
  assert.equal(check("huzur-ulkesi"), false);
  assert.equal(check("ticaret-ustasi"), false);
  sim.run(
    "state.day += 180; for (const d of state.diplomacy.slice(0, 3)) state.tradeDeals[d.countryId].since = 1;",
  );
  assert.equal(check("huzur-ulkesi"), true);
  assert.equal(check("ticaret-ustasi"), true);
});
