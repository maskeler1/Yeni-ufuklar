"use strict";

// 0.0.0-a8 — kayıt güveni ve sağlamlık (inceleme listesi 8. aşama):
// imzasız v1 kırpması, "unknown" kodun V3 kırpması, rezerv ve borç
// taksiti tavanı, "Özel" senaryonun kayıtta kalması (kural 9), şekil
// denetiminin onaydan önce yapılması, boş kutuda Kopyala, bozuk yuva,
// Object.hasOwn denetimleri, yedeğin bir kayıt geride kalması, casus ve
// karşı istihbaratın kaydı.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadGame, createSimulation, root } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

// Kaydı gerçekten yazan oyun (createSimulation persistGame'i boşaltır).
function liveGame({ countryId = "turkiye", days = 20, seed = 7 } = {}) {
  const sim = loadGame({ seed });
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
const toasts = (sim) => json(sim, "globalThis.__toasts");
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

// Modern kaydın gövdesi, imzası silinip sürümü 1 yapılmış (madde 32).
function forgedV1(sim) {
  const s = JSON.parse(sim.read("buildSavePayload()"));
  delete s.checksum;
  delete s.portable;
  s.version = 1;
  s.state.multipliers = {
    ...s.state.multipliers,
    money: 1000,
    food: 1000,
    science: 1000,
  };
  s.state.centralBank.reserves = { gold: 1e12, usd: 1e12, eur: 1e12 };
  for (const k of Object.keys(s.state.army.arms)) s.state.army.arms[k] = 1e6;
  s.state.army.arms.leopard2a8 = 1e6;
  s.state.researched = json(sim, `${D}.researchTopics.map((t) => t.id)`);
  return s;
}

test("imzasız v1 kaydı: v1'de olmayan alanlar varsayılana, çarpan 1000 → 1", async () => {
  const sim = liveGame({ days: 50 });
  const forged = forgedV1(sim);
  const out = json(sim, `parseSave(${JSON.stringify(JSON.stringify(forged))})`);
  assert.ok(out.saved, JSON.stringify(out).slice(0, 200));
  assert.deepEqual(out.notice, { kind: "legacy", clamped: true });
  const st = out.saved.state;
  assert.deepEqual(
    [st.multipliers.money, st.multipliers.food, st.multipliers.science],
    [1, 1, 1],
  );
  assert.equal(st.centralBank, undefined, "merkez bankası v1'de yoktu");
  assert.equal(st.army, undefined, "ordu (silahlar) v1'de yoktu");
  // Ağaçla tutarlı: çağ konuları 51. günde yok, karşı dallar birlikte yok.
  assert.ok(!st.researched.includes("ai-economy"));
  assert.ok(
    !(
      st.researched.includes("automation") &&
      st.researched.includes("renewables")
    ),
  );
  // Yükleme: rezerv ve ordu varsayılandan kurulur, bildirim çıkar.
  sim.run(
    `returnCheckDone = true; applyLoadedGame(parseSave(${JSON.stringify(JSON.stringify(forged))}).saved, { kind: "legacy", clamped: true });`,
  );
  const after = json(
    sim,
    "({ m: state.multipliers.money, res: state.centralBank.reserves, arms: Object.values(state.army.arms).reduce((a, b) => a + b, 0) })",
  );
  assert.equal(after.m, 1);
  assert.deepEqual(after.res, { gold: 0, usd: 0, eur: 0 });
  assert.equal(after.arms, 0);
  assert.match(toasts(sim).at(-1), /eski sürüm kaydı/i);
  await tick();
});

test("gerçek v1 fikstürleri kırpılmadan açılır (çarpan 1,35 kalır)", () => {
  const sim = liveGame({ days: 1 });
  for (const file of ["save-legacy-v1.json", "save-v1.json"]) {
    const raw = fs.readFileSync(
      path.join(root, "tests/fixtures", file),
      "utf8",
    );
    const before = JSON.parse(raw);
    const out = json(sim, `parseSave(${JSON.stringify(raw)})`);
    assert.ok(out.saved, file);
    assert.equal(out.notice.clamped, false, file);
    assert.deepEqual(
      Object.keys(out.saved.state).sort(),
      Object.keys(before.state).sort(),
      file,
    );
    assert.equal(
      out.saved.state.multipliers.money,
      before.state.multipliers.money,
    );
  }
});

test("imzası tutmayan kod onayla açılır ama V3 sınırlarına kırpılır", async () => {
  const sim = liveGame({ days: 40 });
  const s = JSON.parse(sim.read("buildSavePayload()"));
  s.state.multipliers.money = 1000;
  s.state.multipliers.science = 0.5;
  s.state.centralBank.reserves = { gold: 0, usd: 1e12, eur: 0 };
  s.state.researched = json(sim, `${D}.researchTopics.map((t) => t.id)`);
  const text = JSON.stringify(s);
  assert.equal(
    json(sim, `${D}.saveIntegrity.verifyDetail(${text})`),
    "unknown",
  );
  assert.equal(
    await sim.run(`applySaveText(${JSON.stringify(text)}, "code")`),
    false,
  );
  assert.match(toasts(sim).at(-1), /değiştirilmiş görünüyor/);
  assert.equal(
    await sim.run(`applySaveText(${JSON.stringify(text)}, "code")`),
    true,
  );
  const st = json(
    sim,
    "({ m: state.multipliers, res: state.centralBank.reserves, r: state.researched, income: ratesFor(state).money })",
  );
  assert.equal(st.m.money, 3);
  assert.equal(st.m.science, 1);
  assert.ok(
    st.res.usd <= 365 * Math.max(60, st.income) + 1,
    JSON.stringify(st.res),
  );
  assert.ok(st.res.usd > 0);
  assert.ok(!st.r.includes("fusion"));
  assert.match(toasts(sim).at(-1), /kırpıldı/);
  await tick();
});

test("başka cihazın kodu (taşınabilir imza tutuyor) onayla tam açılır", async () => {
  const sim = liveGame({ days: 30 });
  sim.run(
    "state.multipliers.money = 2.5; state.centralBank.reserves.usd = 1e6;",
  );
  const raw = sim.read("buildSavePayload()");
  sim.run(
    `localStorage.setItem(${D}.saveIntegrity.SECRET_STORAGE_KEY, "baska-cihaz");`,
  );
  assert.equal(json(sim, `${D}.saveIntegrity.verifyDetail(${raw})`), "foreign");
  assert.equal(
    await sim.run(`applySaveText(${JSON.stringify(raw)}, "code")`),
    false,
  );
  assert.equal(
    await sim.run(`applySaveText(${JSON.stringify(raw)}, "code")`),
    true,
  );
  assert.equal(sim.read("state.multipliers.money"), 2.5);
  assert.equal(sim.read("state.centralBank.reserves.usd"), 1e6);
  await tick();
});

test("şekli bozuk ve imzası tutmayan kod ilk basışta geçersiz denir", async () => {
  const sim = liveGame({ days: 10 });
  const s = JSON.parse(sim.read("buildSavePayload()"));
  s.state.money = -500;
  const text = JSON.stringify(JSON.stringify(s));
  assert.equal(await sim.run(`applySaveText(${text}, "code")`), false);
  assert.match(toasts(sim).at(-1), /geçersiz/);
  assert.doesNotMatch(toasts(sim).join("|"), /bir kez daha bas/);
});

test("imzalı kayıtta borç taksiti ve dolar rezervi kırpılır (madde 96)", () => {
  const sim = liveGame({ days: 30 });
  sim.run(
    "state.centralBank.reserves = { gold: -5, usd: 1e300, eur: NaN }; state.council.timed = [{ kind: 'loan', value: 1e12, until: 1e9 }, { kind: 'loan', value: 2, until: state.day + 100 }];",
  );
  const raw = sim.read("buildSavePayload()");
  sim.run(
    `returnCheckDone = true; applyLoadedGame(parseSave(${JSON.stringify(raw)}).saved);`,
  );
  const st = json(
    sim,
    "({ res: state.centralBank.reserves, timed: state.council.timed, day: state.day })",
  );
  assert.equal(st.res.gold, 0);
  assert.equal(st.res.eur, 0);
  assert.ok(st.res.usd <= 1e15);
  const [big, small] = st.timed;
  assert.ok(big.until <= st.day + 3650);
  assert.ok(
    big.value * (big.until - st.day) <= 365 * 60 * 50,
    JSON.stringify(big),
  );
  assert.equal(small.value, 2, "oyunun verdiği küçük borç değişmez");
  for (let i = 0; i < 30; i += 1)
    sim.run("currentEvent && resolveEvent(0); advanceDay();");
  assert.ok(sim.read("state.money") > 0);
});

test("Özel senaryo kaydedip açınca ozel ve kriz ×2 kalır (madde 83)", () => {
  const sim = loadGame({ seed: 3 });
  sim.run(
    'selectedCountryId = "almanya"; elements.difficulty.value = "normal"; selectedScenarioId = "ozel";',
  );
  sim.run(
    `readCustomScenario = () => ${D}.scenarios.cleanCustom({ treasury: 1, stability: 70, food: 150, factions: 50, rivals: 1.6, crisis: 2 });`,
  );
  sim.run(
    "startGame(); render = function () {}; showToast = function () {}; persistGame = function () { return Promise.resolve(); };",
  );
  assert.equal(sim.read("state.scenario"), "ozel");
  assert.equal(sim.read(`${D}.config.crisisScale(state)`), 2);
  const raw = sim.read("buildSavePayload()");
  sim.run(
    `returnCheckDone = true; applyLoadedGame(parseSave(${JSON.stringify(raw)}).saved);`,
  );
  assert.equal(sim.read("state.scenario"), "ozel");
  assert.equal(sim.read(`${D}.config.crisisScale(state)`), 2);
  assert.deepEqual(json(sim, `${D}.scenarios.summary(state)`), {
    id: "ozel",
    crisis: 2,
    rivals: 1.6,
  });
  // Ayarı bozuk "ozel" kayıt "Yok"a düşer.
  sim.run("state.customScenario = null;");
  assert.equal(sim.read(`${D}.scenarios.isKnown(state)`), false);
  sim.run('state.scenario = "kriz";');
  assert.deepEqual(json(sim, `${D}.scenarios.summary(state)`), {
    id: "kriz",
    crisis: null,
    rivals: null,
  });
  sim.run('state.scenario = "none";');
  assert.equal(sim.read(`${D}.scenarios.summary(state)`), null);
});

test("boş kod kutusunda Kopyala 'önce oyuna başla' demez (madde 64)", async () => {
  const sim = liveGame({ days: 2 });
  sim.run('document.getElementById("save-code-area").value = "";');
  await sim.run("copySaveCode()");
  const last = toasts(sim).at(-1);
  assert.match(last, /Kutu boş/);
  assert.doesNotMatch(last, /oyuna başla/);
});

test("bozuk kayıt yuvası 'Okunamadı' görünür ve sormadan üstüne yazılmaz (madde 66)", async () => {
  const sim = liveGame({ days: 5 });
  assert.equal(json(sim, "slotMeta(null)"), null);
  assert.deepEqual(json(sim, 'slotMeta("{bozuk")'), { broken: true });
  assert.deepEqual(
    json(sim, 'slotMeta("{\\"state\\":{\\"countryId\\":\\"atlantis\\"}}")'),
    { broken: true },
  );
  sim.run('localStorage.setItem(SAVE_KEY + "-slot-b", "{bozuk");');
  await sim.run("renderSlots()");
  const html = sim.read('document.getElementById("slots-list").innerHTML');
  assert.match(html, /Okunamadı/);
  assert.doesNotMatch(html, /data-slot-load="b"/);
  await sim.run('saveToSlot("b")');
  assert.equal(
    sim.read('localStorage.getItem(SAVE_KEY + "-slot-b")'),
    "{bozuk",
  );
  assert.equal(sim.read("slotConfirm"), "save-b");
  await sim.run('saveToSlot("b")');
  assert.notEqual(
    sim.read('localStorage.getItem(SAVE_KEY + "-slot-b")'),
    "{bozuk",
  );
});

test("iç işlevler kendi alanına bakar: __proto__ ve constructor (madde 75)", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 5 });
  sim.run("state.money = 50000;");
  for (const id of ["__proto__", "constructor", "toString"]) {
    sim.run(`invest(${JSON.stringify(id)});`);
    assert.equal(sim.read("state.money"), 50000, id);
    const out = json(
      sim,
      `${D}.war.declareWar(state, ${JSON.stringify(id)}, Math.random, state.day, { approved: true })`,
    );
    assert.equal(out.ok, false, id);
  }
  assert.equal(sim.read("(state.wars || []).length"), 0);
  // Olay seçimi ve kısayol da yabancı anahtarla fırlatmaz.
  sim.run("triggerRandomEvent();");
  for (const v of ['"__proto__"', '"constructor"', "NaN", "-1"])
    assert.doesNotThrow(() => sim.run(`resolveEvent(${v});`), v);
  assert.ok(sim.read("currentEvent !== null"));
  for (const v of ["-1", "1e9", "({})", "[]"])
    assert.doesNotThrow(() => sim.run(`applyShortcut(${v});`), v);
});

test("yedek yuva bir kayıt geride kalır (Ö33)", async () => {
  const sim = liveGame({ days: 3 });
  const key = (slot) => `localStorage.getItem(SAVE_KEY + "-slot-${slot}")`;
  await sim.run("persistGame(false)");
  assert.equal(sim.read(key("auto")), sim.read(key("1")), "oturumun ilk kaydı");
  sim.run("state.money = 777;");
  await sim.run("persistGame(false)");
  const first = JSON.parse(sim.read(key("auto")));
  assert.notEqual(first.state.money, 777, "yedek bir önceki kayıt");
  assert.equal(JSON.parse(sim.read(key("1"))).state.money, 777);
  sim.run("state.money = 888;");
  await sim.run("persistGame(false)");
  assert.equal(JSON.parse(sim.read(key("auto"))).state.money, 777);
  // Birincil bozulursa yedek (bir önceki kayıt) açılır.
  sim.run(`localStorage.setItem(SAVE_KEY + "-slot-1", "{");`);
  await sim.run("loadGame()");
  assert.equal(sim.read("state.money"), 777);
  // Yeni oyunun ilk kaydı eski oyunu yedekte bırakmaz.
  sim.run('selectedCountryId = "japonya"; startGame();');
  await sim.run("persistGame(false)");
  assert.equal(JSON.parse(sim.read(key("auto"))).state.countryId, "japonya");
  await tick();
});

test("casus gönderince ve karşı istihbaratta kayıt yazılır, olay satırı çıkar (madde 95)", () => {
  const sim = liveGame({ days: 5 });
  sim.run(
    "globalThis.__saves = 0; persistGame = function () { globalThis.__saves += 1; return Promise.resolve(true); }; state.money = 1e6;",
  );
  const target = sim.read("state.diplomacy[0].countryId");
  sim.run(`conductDiplomacy(${JSON.stringify(target)}, "spy");`);
  assert.equal(sim.read("state.spyOps.length"), 1);
  assert.equal(sim.read("globalThis.__saves"), 1);
  sim.run("buyCounterIntel();");
  assert.equal(sim.read("state.counterIntel"), 1);
  assert.equal(sim.read("globalThis.__saves"), 2);
  assert.equal(sim.read("events[0].title"), "Karşı istihbarat güçlendi");
});

test("yeni kayıt metinleri iki dilde", () => {
  const sim = loadGame({ seed: 1 });
  for (const key of [
    "save.copyEmpty",
    "save.legacyNotice",
    "save.legacyNoticeTitle",
    "save.clampNotice",
    "save.clampNoticeTitle",
    "save.unknownAsk",
    "scen.menuRow",
    "scen.menuOzel",
    "spy.counterTitle",
  ]) {
    const tr = sim.read(`${D}.i18n.t(${JSON.stringify(key)})`);
    sim.run(`${D}.i18n.setLang("en");`);
    const en = sim.read(`${D}.i18n.t(${JSON.stringify(key)})`);
    sim.run(`${D}.i18n.setLang("tr");`);
    assert.notEqual(tr, key, key);
    assert.notEqual(en, key, key);
    assert.notEqual(tr, en, key);
  }
});
