"use strict";

// 0.0.0-a6 — 2026-12-30 incelemesi, 6. aşama: haber, pencere sırası ve
// kısayollar (madde 4, 18, 19, 33, 65; Ö16, Ö32).

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");
const { readGameBundle } = require("../helpers/source.js");

const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

// Zirve tick'i için en az MIN_GUESTS ilişkili ülke gerekir; 60 günlük oyun
// diplomasi listesini kurar.
function summitReady() {
  const { sim } = createSimulation({ days: 60, defeat: false });
  sim.run("if (currentEvent) resolveEvent(0);");
  sim.run("state.money += 1e7; state.paused = false;");
  return sim;
}

test("Ö16 · zirve ile olay aynı güne düşünce zirve görünür, olay ertesi güne kalır", () => {
  const sim = summitReady();
  sim.run(
    "state.summits.next = state.day + 1; state.nextEventDay = state.day + 1;",
  );
  const held = sim.read("state.summits.held");
  sim.run("advanceDay();");
  assert.equal(sim.read("state.summits.held"), held + 1, "zirve yapıldı");
  assert.equal(
    sim.read("currentChoices.map((c) => c.title.tr).join('|')"),
    "Katıl|Katılma",
    "açık pencere zirve daveti",
  );
  assert.equal(
    sim.read("state.nextEventDay"),
    sim.read("state.day + 1"),
    "olay ertesi güne kaldı",
  );
  const joined = sim.read("state.summits.joined");
  sim.run("resolveEvent(0);");
  assert.equal(sim.read("state.summits.joined"), joined + 1, "katılım işledi");
});

test("Ö16 · kongre ile olay aynı güne düşünce kongre oylanır", () => {
  const sim = summitReady();
  sim.run(
    "state.summits.next = state.day + 1; state.nextEventDay = state.day + 50;",
  );
  sim.run("advanceDay();");
  sim.run("resolveEvent(0);"); // Katıl → kongre bekler
  sim.run("state.nextEventDay = state.day + 1;");
  const before = sim.read("state.congress.history.length");
  sim.run("advanceDay();");
  assert.match(
    sim.read("currentEvent && currentEvent.title.tr"),
    /kongre/i,
    "kongre penceresi olayla silinmedi",
  );
  sim.run("resolveEvent(0);");
  assert.equal(sim.read("state.congress.history.length"), before + 1);
  // Olay ertesi gün kendi penceresinde.
  sim.run("advanceDay();");
  assert.ok(sim.read("Boolean(currentEvent && state.pendingEvent)"));
});

test("madde 19 · Esc ile kapatılan olay silinmez, oynat kararı yeniden açar", () => {
  const { sim } = createSimulation({ days: 5 });
  sim.run("if (currentEvent) resolveEvent(0); state.paused = false;");
  sim.run("showEvent(randomEvents[0]);");
  const title = sim.read("state.pendingEvent");
  assert.equal(sim.read("elements.eventDialog.open"), true);
  // Esc'in yaptığı: pencere kapanır (cancel → close).
  sim.run("elements.eventDialog.close();");
  assert.equal(sim.read("decisionHidden()"), true, "karar bekliyor");
  // Oynat (düğme ya da Boşluk) oyunu yürütmez, pencereyi geri açar.
  sim.run('applyShortcut("toggle-pause");');
  assert.equal(sim.read("state.paused"), true);
  assert.equal(
    sim.read("elements.eventDialog.open"),
    true,
    "pencere geri açıldı",
  );
  assert.equal(sim.read("state.pendingEvent"), title, "olay aynı");
  // Karar verilince her şey normale döner.
  sim.run("resolveEvent(0);");
  assert.equal(sim.read("decisionPending()"), false);
  assert.equal(sim.read("state.pendingEvent"), null);
});

test("Ö32 · bekleyen karar rozeti yalnız kapatılmış kararda görünür", () => {
  const { sim } = createSimulation({ days: 5 });
  sim.run("if (currentEvent) resolveEvent(0);");
  const badge = 'document.getElementById("decision-badge")';
  sim.run("renderDecisionBadge();");
  assert.equal(sim.read(`${badge}.hidden`), true, "karar yokken gizli");
  sim.run("showEvent(randomEvents[0]); renderDecisionBadge();");
  assert.equal(sim.read(`${badge}.hidden`), true, "pencere açıkken gizli");
  sim.run("elements.eventDialog.close(); renderDecisionBadge();");
  assert.equal(sim.read(`${badge}.hidden`), false, "kapatılınca görünür");
  assert.match(sim.read(`${badge}.textContent`), /1 karar bekliyor/);
  sim.run("reopenPendingDecision(); resolveEvent(0); renderDecisionBadge();");
  assert.equal(sim.read(`${badge}.hidden`), true, "karar verilince gizli");
});

test("Ö32 · bekleyen karar varken saat gün ilerletmez; kaynak bağlantıları", () => {
  const game = readGameBundle();
  assert.match(
    game,
    /if \(!state \|\| state\.paused \|\| state\.ended \|\| currentEvent\)/,
  );
  assert.match(game, /eventDialog\.addEventListener\("cancel"/);
  assert.match(game, /eventDialog\.addEventListener\("close"/);
  assert.match(game, /if \(reopenPendingDecision\(\)\) return;/);
  // Afet raporu açık pencerenin üstüne açılmaz (madde 18).
  assert.match(game, /whenNoDialogOpen\(openDisaster\)/);
});

test("madde 33 · Boşluk düğmede kısayol olunca bırakışta da engellenir", () => {
  const game = readGameBundle();
  assert.match(
    game,
    /document\.addEventListener\("keyup", handleShortcutKeyup\)/,
  );
  const { sim } = createSimulation({ days: 2 });
  const fake = (tag) =>
    `({ matches: (q) => q.split(",").map((x) => x.trim()).includes(${JSON.stringify(tag)}), isContentEditable: false })`;
  assert.equal(sim.read(`isFormFieldTarget(${fake("button")})`), false);
  assert.equal(sim.read(`isFormFieldTarget(${fake("input")})`), true);
  assert.equal(sim.read(`isFormFieldTarget(${fake("textarea")})`), true);
});

test("madde 65 · yuvadan ve koddan yüklemede tek bildirim, 'oynat'a bas' dahil", async () => {
  const { sim } = createSimulation({ days: 3 });
  sim.run("if (currentEvent) resolveEvent(0);");
  sim.run(
    "globalThis.__toasts = []; showToast = (m) => globalThis.__toasts.push(String(m));",
  );
  sim.run("returnCheckDone = true;");
  sim.run(
    '(async () => { await writeSave(SINGLE_SLOT, buildSavePayload()); await loadGame({ text: tl("Yuva A yüklendi.", "Slot A loaded.") }); globalThis.__done = true; })()',
  );
  for (let i = 0; i < 50 && !sim.read("globalThis.__done === true"); i += 1)
    await new Promise((r) => setTimeout(r, 10));
  const toasts = json(sim, "globalThis.__toasts");
  assert.equal(toasts.length, 1, JSON.stringify(toasts));
  assert.match(
    toasts[0],
    /^Yuva A yüklendi\. Devam etmek için oynat düğmesine bas\.$/,
  );
  // Notsuz yükleme eski metni korur.
  sim.run(
    "globalThis.__toasts = []; globalThis.__done = false; (async () => { await loadGame(); globalThis.__done = true; })()",
  );
  for (let i = 0; i < 50 && !sim.read("globalThis.__done === true"); i += 1)
    await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(json(sim, "globalThis.__toasts"), [
    "Kayıt yüklendi. Devam etmek için oynat düğmesine bas.",
  ]);
});
