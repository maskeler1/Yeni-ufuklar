"use strict";

// 0.49.0 — 0.42.0 incelemesi, 5. sürüm: içerik (madde 10, B4).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const COUNTRIES = [
  "turkiye",
  "abd",
  "almanya",
  "japonya",
  "brezilya",
  "hindistan",
];

test("0.49.0 · 80 olay: her ülkeye 4 özel, her geç çağa 4 olay", () => {
  const { sim } = createSimulation({ days: 1 });
  const ev = json(
    sim,
    `${D}.randomEvents.map((e) => ({ c: e.countries ?? null, era: e.era ?? null, ch: e.choices.map((x) => x.effect) }))`,
  );
  assert.equal(ev.length, 80);
  for (const id of COUNTRIES)
    assert.equal(ev.filter((e) => e.c && e.c.includes(id)).length, 4, id);
  assert.equal(ev.filter((e) => e.era === "dijital").length, 4);
  assert.equal(ev.filter((e) => e.era === "uzay").length, 4);
  // Yeni olaylarda iki seçeneğin de bedeli var.
  for (const e of ev.filter((x) => x.c || x.era))
    for (const effect of e.ch)
      assert.ok(
        Object.values(effect).some((v) => v < 0),
        JSON.stringify(effect),
      );
});

test("0.49.0 · ülke olayı başka ülkede, çağ olayı çağından önce çıkmaz", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run("state.recentEvents = []; resetRecentEvents();");
  const seen = new Set();
  for (let i = 0; i < 120; i += 1) {
    sim.run(
      "state.recentEvents = []; resetRecentEvents(); triggerRandomEvent();",
    );
    seen.add(sim.read("currentEvent.title.tr"));
  }
  const events = json(
    sim,
    `${D}.randomEvents.map((e) => ({ t: e.title.tr, c: e.countries ?? null, era: e.era ?? null }))`,
  );
  for (const e of events) {
    if (e.c && !e.c.includes("turkiye")) assert.ok(!seen.has(e.t), e.t);
    if (e.era) assert.ok(!seen.has(e.t), e.t);
  }
  assert.ok(
    events.some((e) => e.c?.includes("turkiye") && seen.has(e.t)),
    "Türkiye olayı çıktı",
  );
  sim.run("state.day = 1200;");
  const later = new Set();
  for (let i = 0; i < 160; i += 1) {
    sim.run(
      "state.recentEvents = []; resetRecentEvents(); triggerRandomEvent();",
    );
    later.add(sim.read("currentEvent.title.tr"));
  }
  assert.ok(
    events.some((e) => e.era === "uzay" && later.has(e.t)),
    "Uzay çağı olayı çıktı",
  );
});

test("0.49.0 · 10 hikâye; her yol sonuca varır", () => {
  const { sim } = createSimulation({ days: 1 });
  const ids = json(sim, `${D}.stories.STORIES.map((s) => s.id)`);
  assert.equal(ids.length, 11); // 0.50.0: +casus
  for (const id of [
    "salgin",
    "baraj",
    "beyin",
    "siber",
    "olimpiyat",
    "kooperatif",
  ])
    assert.ok(ids.includes(id), id);
  for (const id of ids) {
    const paths = json(
      sim,
      `(() => {
        const st = ${D}.stories.STORIES.find((s) => s.id === "${id}");
        const r = (v, f) => (typeof v === "function" ? v(f) : v);
        const out = [];
        for (const a of r(st.steps[0].choices, []))
          for (const b of r(st.steps[1].choices, [a.id]))
            out.push({ text: r(st.steps[2].text, [a.id, b.id]).tr, effect: r(st.steps[2].effect, [a.id, b.id]) });
        return out;
      })()`,
    );
    assert.equal(paths.length, 4, id);
    for (const p of paths) {
      assert.ok(p.text.length > 10, id);
      assert.ok(Object.keys(p.effect).length > 0, id);
    }
    // Dört yolun sonucu aynı değil.
    assert.ok(new Set(paths.map((p) => p.text)).size >= 3, id);
  }
});

test("0.49.0 · yeni hikâye oyunda başlar ve biter", () => {
  const { sim } = createSimulation({ days: 1 });
  sim.run(
    `state.day = 200; ${D}.stories.normalizeState(state);
     state.stories.done = ["yolsuzluk", "grev", "goc", "girisim", "baraj", "beyin", "siber", "olimpiyat", "kooperatif"];
     ${D}.stories.begin(state, () => 0);`,
  );
  assert.equal(sim.read("state.stories.active.id"), "salgin");
  sim.run(`${D}.stories.choose(state, "bekle"); state.day += 60;`);
  assert.match(sim.read(`${D}.stories.current(state).text.tr`), /hastaneler/);
  sim.run(`${D}.stories.choose(state, "kapanma"); state.day += 120;`);
  assert.equal(sim.read(`${D}.stories.current(state).final`), true);
  assert.equal(sim.read(`${D}.stories.choose(state).final`), true);
  assert.equal(sim.read("state.stories.active"), null);
});
