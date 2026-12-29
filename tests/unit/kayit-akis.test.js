"use strict";

// 0.58.0 — kayıt ve akış: açık olay kayda girer, başka cihazın kodu onayla
// açılır, imzasız eski kayıt kırpılır, L kısayolu iki basışla çalışır,
// dönüş kartları 30 günde bir kurulur.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation, root } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("açık olay kaydedilip yüklenince pencere yeniden açılır", async () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 3 });
  sim.run("triggerRandomEvent();");
  const title = sim.read("currentEvent.title.tr");
  assert.equal(sim.read("state.pendingEvent"), title);
  await sim.run(
    "(async () => { returnCheckDone = true; await writeSave(SINGLE_SLOT, buildSavePayload()); currentEvent = null; await loadGame(); })()",
  );
  assert.equal(sim.read("currentEvent && currentEvent.title.tr"), title);
  sim.run("resolveEvent(0);");
  assert.equal(sim.read("state.pendingEvent"), null);
});

test("başka cihazın kodu iki basışla açılır ve bu cihazda yeniden imzalanır", async () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 5 });
  const raw = sim.read("buildSavePayload()");
  assert.equal(
    json(
      sim,
      `${D}.saveIntegrity.verifyDetail(${JSON.stringify(JSON.parse(raw))})`,
    ),
    "ok",
  );
  // Başka cihaz: bu tarayıcının gizli anahtarı değişir.
  sim.run(
    `localStorage.setItem(${D}.saveIntegrity.SECRET_STORAGE_KEY, "baska-cihaz");`,
  );
  const parsed = JSON.parse(raw);
  assert.equal(
    json(sim, `${D}.saveIntegrity.verifyDetail(${JSON.stringify(parsed)})`),
    "foreign",
  );
  const tampered = { ...parsed, state: { ...parsed.state, money: 5e8 } };
  assert.equal(
    json(sim, `${D}.saveIntegrity.verifyDetail(${JSON.stringify(tampered)})`),
    "unknown",
  );
  const first = await sim.run(`applySaveText(${JSON.stringify(raw)}, "code")`);
  assert.equal(first, false, "ilk basış onay ister");
  const second = await sim.run(`applySaveText(${JSON.stringify(raw)}, "code")`);
  assert.equal(second, true, "ikinci basış açar");
  assert.equal(sim.read("state.day"), 5);
});

test("imzasız eski (v1) kayıt açılır ama o sürümün sınırlarına kırpılır", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 0 });
  const fixture = JSON.parse(
    fs.readFileSync(path.join(root, "tests/fixtures/save-v1.json"), "utf8"),
  );
  fixture.state.money = 5e8;
  const out = json(
    sim,
    `parseSave(${JSON.stringify(JSON.stringify(fixture))})`,
  );
  assert.ok(out.saved, JSON.stringify(out).slice(0, 200));
  assert.equal(out.saved.state.money, 9999);
});

test("L kısayolu ilk basışta sorar, ikincide yükler", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 2 });
  sim.run(
    "globalThis.__loads = 0; loadGame = () => { globalThis.__loads += 1; return Promise.resolve(); };",
  );
  sim.run('applyShortcut("load");');
  assert.equal(Number(sim.read("globalThis.__loads")), 0);
  sim.run('applyShortcut("load");');
  assert.equal(Number(sim.read("globalThis.__loads")), 1);
});

test("gizli kod kutusuna 'Koddan yükle' önce kutuyu açar", async () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run('document.getElementById("save-code-area").hidden = true;');
  await sim.run("loadSaveCode()");
  assert.equal(
    sim.read('document.getElementById("save-code-area").hidden'),
    false,
  );
});
