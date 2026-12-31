"use strict";

// Aşama 25 — kalan kolaylıklar: para basmada önce/sonra tablosu (Ö22),
// A/B/C yuvalarında sıkıştırılmış kod (Ö35; okuyucu iki biçimi açar) ve
// yıl karnesinde en büyük üç istikrar kaybı (Ö44).

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadGame } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

function liveGame({ countryId = "turkiye", days = 20, seed = 7, zip } = {}) {
  const sim = loadGame({ seed });
  // Node'un sıkıştırma akışları (kayıt kodu ve yuva için).
  if (zip)
    Object.assign(sim.ctx, {
      CompressionStream: globalThis.CompressionStream,
      DecompressionStream: globalThis.DecompressionStream,
      Response: globalThis.Response,
      Blob: globalThis.Blob,
      TextDecoder: globalThis.TextDecoder,
      TextEncoder: globalThis.TextEncoder,
      btoa: globalThis.btoa,
      atob: globalThis.atob,
    });
  sim.run(`selectedCountryId = ${JSON.stringify(countryId)};`);
  sim.run('elements.difficulty.value = "normal";');
  sim.run("startGame();");
  sim.run(
    [
      "render = function () {};",
      "renderTutorial = function () {};",
      "globalThis.__toasts = [];",
      "showToast = function (m, e) { globalThis.__toasts.push(String(m)); };",
      `${D}.sfx.play = function () {};`,
      `${D}.sfx.startMusic = function () {};`,
      `${D}.sfx.stopMusic = function () {};`,
    ].join(" "),
  );
  for (let i = 0; i < days; i += 1)
    sim.run("currentEvent && resolveEvent(0); advanceDay();");
  return sim;
}
const slotRaw = (sim, slot) =>
  sim.read(`localStorage.getItem(SAVE_KEY + "-slot-${slot}")`);

// ---- Ö22 ---------------------------------------------------------------------

test("basım önizlemesi gerçek durumu değiştirmez ve gerçek basımla aynı sonucu verir", () => {
  const sim = liveGame({ days: 40 });
  const before = json(
    sim,
    "({ money: state.money, cb: state.centralBank, cur: state.currency, s: state.stability })",
  );
  const outlook = json(
    sim,
    `(() => { const o = ${D}.centralBank.printOutlook(state, 250); return { before: o.before, after: o.after, units: o.units }; })()`,
  );
  assert.deepEqual(
    json(
      sim,
      "({ money: state.money, cb: state.centralBank, cur: state.currency, s: state.stability })",
    ),
    before,
    "önizleme durumu değiştirmedi",
  );
  assert.ok(outlook.after.money > outlook.before.money);
  assert.ok(outlook.after.inflation > outlook.before.inflation);
  assert.ok(outlook.after.usdRate > outlook.before.usdRate);
  sim.run(`${D}.centralBank.print(state, 250);`);
  const real = json(
    sim,
    `({ money: state.money, inflation: ${D}.currency.inflationOf(state), usdRate: ${D}.currency.usdRate(state), stability: state.stability })`,
  );
  assert.ok(Math.abs(real.money - outlook.after.money) < 1e-6);
  assert.ok(Math.abs(real.inflation - outlook.after.inflation) < 1e-9);
  assert.ok(Math.abs(real.usdRate - outlook.after.usdRate) < 1e-9);
  assert.equal(real.stability, outlook.after.stability);
});

test("basım önizlemesi yalnız basım adımlarında ve süren oyunda çalışır", () => {
  const sim = liveGame({ days: 5 });
  assert.equal(sim.read(`${D}.centralBank.printOutlook(state, 77)`), null);
  assert.equal(sim.read(`${D}.centralBank.printOutlook(state, "all")`), null);
  sim.run("state.ended = true;");
  assert.equal(sim.read(`${D}.centralBank.printOutlook(state, 50)`), null);
});

test("Bas düğmesinin onayı aynı oyun ve aynı tutar için geçerli", () => {
  const sim = liveGame({ days: 3 });
  assert.equal(sim.read("printConfirmFor(250)"), false);
  sim.run("printConfirm = { state, amount: 250 };");
  assert.equal(sim.read("printConfirmFor(250)"), true);
  assert.equal(sim.read('printConfirmFor("250")'), true);
  assert.equal(sim.read("printConfirmFor(500)"), false);
  // Başka bir oyun açılınca eski onay geçmez.
  sim.run("state = { ...state };");
  assert.equal(sim.read("printConfirmFor(250)"), false);
});

// ---- Ö35 ---------------------------------------------------------------------

test("yuva sıkıştırılmış kodu zarfta tutar ve geri açar", async () => {
  const sim = liveGame({ days: 60, zip: true });
  sim.run("state.money = 12345.678; state.stability = 63;");
  const day = sim.read("state.day");
  await sim.run('saveToSlot("a")');
  const raw = slotRaw(sim, "a");
  const env = JSON.parse(raw);
  assert.equal(env.kind, "slot-code");
  assert.equal(env.version, 3);
  assert.match(env.code, /^NOVA1:/);
  assert.deepEqual(env.state, {
    countryId: "turkiye",
    day,
    ended: false,
  });
  // Açık JSON'dan çok küçük.
  assert.ok(raw.length * 3 < sim.read("buildExportPayload(false).length"));
  assert.deepEqual(json(sim, `slotMeta(${JSON.stringify(raw)})`), {
    countryId: "turkiye",
    day,
    ended: false,
    savedAt: env.savedAt,
  });
  sim.run("state.money = 1; state.stability = 10;");
  sim.run("currentEvent && resolveEvent(0); advanceDay();");
  await sim.run('loadFromSlot("a")');
  assert.equal(
    sim.read("slotConfirm"),
    "load-a",
    "süren oyunda ilk basış sorar",
  );
  await sim.run('loadFromSlot("a")');
  assert.equal(sim.read("state.day"), day);
  assert.ok(Math.abs(sim.read("state.money") - 12345.678) < 0.01);
  assert.equal(sim.read("state.stability"), 63);
  // Birincil yuvaya bu cihazın imzasıyla açık kayıt yazıldı.
  const primary = sim.read('localStorage.getItem(SAVE_KEY + "-slot-1")');
  assert.equal(json(sim, `${D}.saveIntegrity.verifyDetail(${primary})`), "ok");
  // Oyun sürer.
  for (let i = 0; i < 10; i += 1)
    sim.run("currentEvent && resolveEvent(0); advanceDay();");
  assert.equal(sim.read("state.day"), day + 10);
});

test("eski açık JSON yuva (0.92.0 biçimi) açılmaya devam eder", async () => {
  const sim = liveGame({ days: 25, zip: true });
  const day = sim.read("state.day");
  const old = sim.read("buildExportPayload(false)");
  sim.run(
    `localStorage.setItem(SAVE_KEY + "-slot-b", ${JSON.stringify(old)});`,
  );
  assert.equal(json(sim, `slotMeta(${JSON.stringify(old)})`).day, day);
  sim.run("currentEvent && resolveEvent(0); advanceDay();");
  await sim.run('loadFromSlot("b")');
  await sim.run('loadFromSlot("b")');
  assert.equal(sim.read("state.day"), day);
});

test("imzasız v1 kayıt (fikstür) A yuvasından açılır", async () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const raw = fs.readFileSync(
    path.join(__dirname, "../fixtures/save-legacy-v1.json"),
    "utf8",
  );
  const sim = liveGame({ days: 3, zip: true });
  sim.run(
    `localStorage.setItem(SAVE_KEY + "-slot-a", ${JSON.stringify(raw)});`,
  );
  const meta = json(sim, `slotMeta(${JSON.stringify(raw)})`);
  assert.equal(meta.countryId, JSON.parse(raw).state.countryId);
  sim.run("state.ended = true;");
  await sim.run('loadFromSlot("a")');
  assert.equal(sim.read("state.ended"), false);
  assert.equal(sim.read("state.countryId"), meta.countryId);
  assert.equal(sim.read("state.day"), meta.day);
});

test("sıkıştırma yoksa yuvaya eski açık JSON yazılır", async () => {
  const sim = liveGame({ days: 5 });
  await sim.run('saveToSlot("c")');
  const raw = slotRaw(sim, "c");
  assert.equal(JSON.parse(raw).kind, undefined);
  assert.equal(JSON.parse(raw).state.countryId, "turkiye");
});

test("bozuk kodlu zarf 'Okunamadı' sayılır, açılmaz", async () => {
  const sim = liveGame({ days: 5, zip: true });
  const env = JSON.stringify({
    version: 3,
    kind: "slot-code",
    state: { countryId: "turkiye", day: 9, ended: false },
    code: "bozuk",
  });
  assert.deepEqual(json(sim, `slotMeta(${JSON.stringify(env)})`), {
    broken: true,
  });
  const bad = JSON.stringify({
    version: 3,
    kind: "slot-code",
    state: { countryId: "turkiye", day: 9, ended: false },
    code: "NOVA1:%%%",
  });
  sim.run(
    `localStorage.setItem(SAVE_KEY + "-slot-a", ${JSON.stringify(bad)});`,
  );
  const day = sim.read("state.day");
  sim.run("state.ended = true;");
  await sim.run('loadFromSlot("a")');
  assert.equal(sim.read("state.day"), day);
  assert.match(json(sim, "globalThis.__toasts").at(-1), /geçersiz/);
});

test("başka cihazda yazılmış yuva kayıt kodu gibi onayla açılır (karar 3)", async () => {
  const sim = liveGame({ days: 30, zip: true });
  await sim.run('saveToSlot("a")');
  const day = sim.read("state.day");
  sim.run(
    `localStorage.setItem(${D}.saveIntegrity.SECRET_STORAGE_KEY, "baska-cihaz");`,
  );
  sim.run("state.ended = true;");
  await sim.run('loadFromSlot("a")');
  assert.equal(sim.read("state.ended"), true, "ilk basışta açılmaz");
  assert.match(json(sim, "globalThis.__toasts").at(-1), /bas/i);
  await sim.run('loadFromSlot("a")');
  assert.equal(sim.read("state.ended"), false);
  assert.equal(sim.read("state.day"), day);
});

test("Electron köprüsü yuva zarfını kayıt gibi kabul eder", () => {
  const bridge = require("../../electron/save-bridge.cjs");
  const env = JSON.stringify({
    version: 3,
    kind: "slot-code",
    savedAt: "2027-01-01T00:00:00.000Z",
    state: { countryId: "turkiye", day: 3650, ended: false },
    code: "NOVA1:abc",
  });
  assert.equal(bridge.assertPayload(env).kind, "slot-code");
});

// ---- Ö44 ---------------------------------------------------------------------

test("istikrar kayıpları yıl boyunca kaynak başına toplanır, karnede en büyük üçü", () => {
  const sim = liveGame({ days: 2 });
  sim.run(
    [
      `${D}.yearbook.noteStability(state, "tax", -4);`,
      `${D}.yearbook.noteStability(state, "tax", -1.5);`,
      `${D}.yearbook.noteStability(state, "war", -3);`,
      `${D}.yearbook.noteStability(state, "unrest", -7);`,
      `${D}.yearbook.noteStability(state, "food", -0.5);`,
      `${D}.yearbook.noteStability(state, "recovery", 9);`,
      `${D}.yearbook.noteStability(state, "__proto__", -50);`,
    ].join(" "),
  );
  const top = json(sim, `${D}.yearbook.snapshot(state).current.losses`);
  assert.deepEqual(top, [
    { key: "unrest", value: -7 },
    { key: "tax", value: -5.5 },
    { key: "war", value: -3 },
  ]);
});

test("yıl kapanınca karne kayıpları taşır, yeni yıl sıfırdan başlar", () => {
  const sim = liveGame({ days: 1 });
  sim.run("state.yearbook.current.losses = { tax: -12, army: -4 };");
  sim.run(
    `for (let i = 0; i < 370 && !${D}.yearbook.snapshot(state).last; i++) { state.day += 1; ${D}.yearbook.tickDaily(state); }`,
  );
  const snap = json(sim, `${D}.yearbook.snapshot(state)`);
  assert.deepEqual(snap.last.losses.slice(0, 2), [
    { key: "tax", value: -12 },
    { key: "army", value: -4 },
  ]);
  assert.deepEqual(snap.current.losses, []);
});

test("istikrar defteri işaretleri yıl sayacına düşer", () => {
  const sim = liveGame({ days: 3 });
  sim.run('ledgerMark("decision"); state.stability -= 6; ledgerMark("tax");');
  sim.run('state.stability += 2; ledgerMark("recovery");');
  const losses = json(sim, "state.yearbook.current.losses");
  assert.ok(losses.tax <= -6 + 1e-9, JSON.stringify(losses));
  assert.equal(losses.recovery, undefined);
});

test("karne satırı iki dilde, eski karnede yazılmaz", () => {
  const sim = liveGame({ days: 2 });
  const line = (r) => sim.read(`yearLossLine(${JSON.stringify(r)})`);
  const rep = {
    losses: [
      { key: "tax", value: -12.34 },
      { key: "army", value: -4 },
      { key: "zzz", value: -1 },
    ],
  };
  assert.equal(
    line(rep),
    "En büyük istikrar kayıpları: Vergi ve politika −12,3 · Ordu ve düşman eylemleri −4 · Diğer −1.",
  );
  assert.equal(line({ losses: [] }), "Bu yıl istikrar kaybı olmadı.");
  assert.equal(line({ year: 1 }), "");
  sim.run(`${D}.i18n.setLang("en");`);
  assert.equal(
    line(rep),
    "Biggest stability losses: Tax and policy −12.3 · Army and enemy actions −4 · Other −1.",
  );
});

test("eski kayıttaki karne (kayıpsız) yüklenir, bozuk kayıp alanları temizlenir", () => {
  const sim = liveGame({ days: 2 });
  sim.run(
    [
      "delete state.yearbook.current.losses;",
      "state.yearbook.reports = [{ year: 1, overall: 3 }, { year: 2, losses: [{ key: 'tax', value: -3 }, { key: 'X!', value: -2 }, { key: 'war', value: 5 }, 7] }];",
      `${D}.yearbook.normalizeState(state);`,
    ].join(" "),
  );
  const y = json(sim, "state.yearbook");
  assert.deepEqual(y.current.losses, {});
  assert.equal(y.reports[0].losses, undefined);
  assert.deepEqual(y.reports[1].losses, [{ key: "tax", value: -3 }]);
  sim.run(
    "state.yearbook.current.losses = { tax: -2, bad: 'x', war: 4, Kötü: -1 };",
  );
  sim.run(`${D}.yearbook.normalizeState(state);`);
  assert.deepEqual(json(sim, "state.yearbook.current.losses"), { tax: -2 });
});
