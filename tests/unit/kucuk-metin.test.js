"use strict";

// 0.67.0 — ajan incelemesi 13. aşama: madde 41, 45, 46.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";

test("güvenlik zirvesi ilişkiyi iki kez söylemiyor; ordu memnuniyeti veriyor", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const text = sim.read(
    `${D}.summits.SUMMITS.find((s) => s.id === "guvenlik").effectText.tr`,
  );
  assert.doesNotMatch(text, /ilişki/);
  sim.run("state.factions.ordu = 40;");
  sim.run(
    `${D}.summits.join(state, { guests: [], summit: ${D}.summits.SUMMITS.find((s) => s.id === "guvenlik") });`,
  );
  assert.equal(sim.read("state.factions.ordu"), 43);
});

test("Boğaz olayında kılavuz kaptanlık bilim vermiyor", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const choice = JSON.parse(
    sim.read(
      `JSON.stringify(${D}.randomEvents.flatMap((e) => e.choices).find((c) => c.title.tr === "Kılavuz kaptanlığı zorunlu yap"))`,
    ),
  );
  assert.equal(choice.effect.science, undefined);
  assert.doesNotMatch(choice.detail.tr, /bilim/);
});

test("gün dönümünde kayıt ertelenir ve arka arkaya istekler tek kayda iner", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run(
    "globalThis.__saves = 0; persistGame = () => { __saves += 1; return Promise.resolve(true); }; globalThis.__idle = []; window.requestIdleCallback = (f) => __idle.push(f);",
  );
  sim.run("queueSave(); queueSave(); queueSave();");
  assert.equal(sim.read("__saves"), 0);
  assert.equal(sim.read("__idle.length"), 1);
  sim.run("__idle.shift()();");
  assert.equal(sim.read("__saves"), 1);
  sim.run("queueSave();");
  assert.equal(sim.read("__idle.length"), 1);
});

test("imza tek metinle de eski imzayla aynı", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const ok = sim.read(`(() => {
    const I = ${D}.saveIntegrity;
    const p = { version: 3, savedAt: "x", state: { day: 5, n: "ç" }, speed: "1" };
    const s = I.signPayload(p);
    return I.verifyDetail(s) === "ok" &&
      s.portable === I.checksum(JSON.stringify(p) + "\\u0000yeni-ufuklar-save-checksum-v1");
  })()`);
  assert.equal(ok, true);
});
