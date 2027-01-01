"use strict";

// 0.0.0-a26 — 0.98.0 doğrulama turunun açık bıraktıkları (aşama 26).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation, loadGame } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const ROOT = path.join(__dirname, "../..");
const src = (file) =>
  fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n");

test("Y1: hazine tam teklife yetmezse Kolay alınabildiği kadar ithal eder", () => {
  const { sim } = createSimulation({
    countryId: "almanya",
    difficulty: "easy",
    days: 1,
  });
  // Günde 30 gıda açığı; teklif 12 günlük açık (10–15 gün bandı).
  sim.run(
    "ratesFor = ((orig) => (g) => ({ ...orig(g), food: -30 }))(ratesFor);",
  );
  sim.run("state.food = 0; state.money = 1e9; state.autoFoodDay = null;");
  const full = sim.read("JSON.stringify(foodImportQuote())");
  const q = JSON.parse(full);
  assert.equal(q.full, 360);
  assert.equal(q.amount, 360);
  assert.equal(q.partial, false);
  // Hazine tam tutarın yarısına yeter: yarısı alınır (en az 10 gün = 300
  // gıdanın altına düşerse hiç alınmaz).
  sim.run(`state.money = ${Math.ceil(q.fullCost * 0.9)};`);
  const part = JSON.parse(sim.read("JSON.stringify(foodImportQuote())"));
  assert.equal(part.partial, true);
  assert.ok(part.amount >= 300 && part.amount < 360, String(part.amount));
  assert.ok(part.cost <= sim.read("state.money"));
  assert.equal(sim.read("emergencyFoodImport()"), true);
  assert.equal(sim.read("state.food"), part.amount);
  assert.ok(sim.read("state.money") >= 0);
  // 10 günlük açığa bile yetmiyorsa ithalat yok.
  sim.run(
    `state.food = 0; state.day += 20; state.money = ${Math.floor(q.fullCost * 0.5)};`,
  );
  assert.equal(sim.read("foodImportQuote().ok"), false);
  assert.equal(sim.read("emergencyFoodImport()"), false);
});

test("Y1: Normal'in öneri kartı kısmi alımı ve ≈N günlük geliri yazar", () => {
  const { sim } = createSimulation({
    countryId: "almanya",
    difficulty: "normal",
    days: 1,
  });
  sim.run(
    "ratesFor = ((orig) => (g) => ({ ...orig(g), food: -30 }))(ratesFor);",
  );
  sim.run("state.food = 0; state.money = 1e9; state.autoFoodDay = null;");
  const q = JSON.parse(sim.read("JSON.stringify(foodImportQuote())"));
  sim.run(`state.money = ${Math.ceil(q.fullCost * 0.9)}; updateFoodOffer();`);
  assert.equal(sim.read("foodOfferOpen()"), true);
  const card = sim.read("foodOfferCardHtml()");
  assert.match(card, /günlük gelir\)/);
  assert.match(card, /yettiği kadar alınır/);
  assert.doesNotMatch(card, /disabled/);
  assert.equal(sim.read("acceptFoodOffer()"), true);
  assert.ok(sim.read("state.food") >= 300);
});

test("Y5: ilan bedeli yetmeyince bildirim gerçek bedeli ve 'Savaş ilanı' yazar", () => {
  const { sim } = createSimulation({
    countryId: "abd",
    difficulty: "normal",
    days: 30,
  });
  const cost = sim.read(`${D}.war.declareCost(state)`);
  sim.run(`state.money = ${Math.floor(cost / 2)};`);
  const res = JSON.parse(
    sim.read(
      `JSON.stringify(${D}.war.declareWar(state, "brezilya", Math.random, state.day, { approved: true }))`,
    ),
  );
  assert.equal(res.error, "no-money");
  assert.equal(res.cost.money, cost);
  for (const lang of ["tr", "en"]) {
    sim.run(`${D}.i18n.setLang(${JSON.stringify(lang)});`);
    const text = sim.read(`${D}.i18n.t("war.noMoney")`);
    assert.doesNotMatch(text, /Seferberlik|Mobili[sz]ation/);
    assert.match(text, /\{m\}/);
  }
  sim.run(`${D}.i18n.setLang("tr");`);
  // Bildirim yedek 250 birimi değil, ilan bedelini yazar.
  const toasts = sim.read(`(() => {
    const out = [];
    showToast = (m) => out.push(String(m));
    warIntelTarget = "brezilya";
    confirmDeclareWar();
    confirmDeclareWar();
    return out.join(" | ");
  })()`);
  assert.match(toasts, /Savaş ilanı için/);
  assert.ok(toasts.includes(sim.read(`formatMoney(${cost})`)), toasts);
});

test("Y6: imzası tutmayan kodda hazine ve bilim 3.650 günlük gelire/üretime kırpılır", async () => {
  const sim = loadGame({ seed: 7 });
  sim.run(
    'selectedCountryId = "turkiye"; elements.difficulty.value = "normal";',
  );
  sim.run("startGame();");
  sim.run(
    "render = function () {}; renderTutorial = function () {}; showToast = function () {};",
  );
  for (let i = 0; i < 40; i += 1)
    sim.run("currentEvent && resolveEvent(0); advanceDay();");
  const s = JSON.parse(sim.read("buildSavePayload()"));
  s.state.money = 1e15;
  s.state.science = 1e12;
  const text = JSON.stringify(s);
  assert.equal(sim.read(`${D}.saveIntegrity.verifyDetail(${text})`), "unknown");
  await sim.run(`applySaveText(${JSON.stringify(text)}, "code")`);
  assert.equal(
    await sim.run(`applySaveText(${JSON.stringify(text)}, "code")`),
    true,
  );
  const st = JSON.parse(
    sim.read(
      "JSON.stringify({ money: state.money, science: state.science, r: ratesFor(state) })",
    ),
  );
  assert.ok(st.money <= 3650 * Math.max(60, st.r.money) + 1, String(st.money));
  assert.ok(st.money > 0);
  assert.ok(
    st.science <= 3650 * Math.max(10, st.r.science) + 1,
    String(st.science),
  );
  assert.equal(sim.read("lastLoadNotice"), "untrusted");
  // İmzalı (güvenilen) kayıtta tavan yoktur: kendi kaydı olduğu gibi açılır.
  sim.run("state.money = 5e9;");
  const own = sim.read("buildSavePayload()");
  assert.equal(
    await sim.run(`applySaveText(${JSON.stringify(own)}, "code")`),
    true,
  );
  assert.equal(sim.read("state.money"), 5e9);
});

test("Y8: seçim yenilgisinin anahtarı ve metni yok; seçimle biten eski kayıt genel metinle açılır", async () => {
  const i18n = src("src/core/i18n.js");
  assert.doesNotMatch(i18n, /defeat\.election/);
  assert.doesNotMatch(src("src/app/actions.js"), /election:\s*"defeat/);
  assert.doesNotMatch(
    src("src/core/postmortem.js"),
    /endReason === "election"/,
  );
  const sim = loadGame({ seed: 3 });
  sim.run(
    'selectedCountryId = "turkiye"; elements.difficulty.value = "normal";',
  );
  sim.run("startGame();");
  sim.run(
    "render = function () {}; renderTutorial = function () {}; showToast = function () {};",
  );
  sim.run("for (let i = 0; i < 10; i += 1) advanceDay();");
  const body = JSON.parse(sim.read("buildSavePayload()"));
  body.state.ended = true;
  body.state.endReason = "election";
  assert.equal(sim.read(`${D}.validateSave(${JSON.stringify(body)})`), true);
  const signed = sim.read(
    `JSON.stringify(${D}.saveIntegrity.signPayload(${JSON.stringify(body)}))`,
  );
  assert.equal(
    await sim.run(`applySaveText(${JSON.stringify(signed)}, "code")`),
    true,
  );
  assert.equal(sim.read("state.endReason"), "election");
  sim.run("resultShown = false; showResultScreen();");
  const title = sim.read("elements.resultTitle.textContent");
  assert.equal(title, sim.read(`${D}.i18n.t("result.title")`));
  assert.doesNotMatch(title, /election|seçim/i);
});

test("Y7: düşük enflasyonlu ülkede fiyat hedefi kemer sıkmanın en az 0,5 puan üstünde; önizleme ulaşılır mı der", () => {
  const ISO = { turkiye: "TUR", japonya: "JPN", almanya: "DEU", abd: "USA" };
  const game = (countryId) => {
    const { sim } = createSimulation({ countryId, days: 1 });
    sim.run(
      `${D}.worldMap.playerIsoFor = (id) => (${JSON.stringify(ISO)})[id] ?? null; ${D}.worldEcon.syncPlayer(state);`,
    );
    return sim;
  };
  for (const id of ["japonya", "almanya", "abd"]) {
    const sim = game(id);
    const p = JSON.parse(
      sim.read(`JSON.stringify(${D}.goals.preview(state, "fiyat"))`),
    );
    assert.ok(
      p.target - p.austerity >= 0.5 - 1e-9,
      `${id} ${JSON.stringify(p)}`,
    );
    assert.equal(p.reachable, true, id);
    // Hedef hiçbir şey yapmayanın düzeyinin altında kalır.
    const level = sim.read(
      `Math.min(${D}.worldEcon.expectedPlayerInflation(state, ${D}.currency.infoFor(state.countryId).inflation, 3650), ${D}.currency.inflationOf(state))`,
    );
    assert.ok(p.target < level, `${id}: ${p.target} < ${level}`);
    const text = sim.read(
      `goalPreviewText(${D}.goals.preview(state, "fiyat"))`,
    );
    assert.match(
      text,
      /Kemer sıkmayla enflasyon ~%[\d,]+'[a-zıüöç]+ iner: hedefe ulaşılır\./,
    );
    sim.run(`${D}.i18n.setLang("en");`);
    assert.match(
      sim.read(`goalPreviewText(${D}.goals.preview(state, "fiyat"))`),
      /Austerity brings inflation to ~[\d.]+%: the target is reachable\./,
    );
  }
  // Yüksek enflasyonlu ülkede kemer sıkma tek başına yetmez: önizleme faizi
  // söyler, hedef eski kuralda kalır.
  const tr = game("turkiye");
  const p = JSON.parse(
    tr.read(`JSON.stringify(${D}.goals.preview(state, "fiyat"))`),
  );
  assert.equal(p.reachable, false);
  assert.match(
    tr.read(`goalPreviewText(${D}.goals.preview(state, "fiyat"))`),
    /faizi de yükselt/,
  );
});

test("madde 27: haftada bir liman istikrarı sürekli pompalamaz; seyrek liman tam etki verir", () => {
  const { sim } = createSimulation({ countryId: "almanya", days: 1 });
  sim.run("state.money = 1e12; state.stability = 20; state.day = 100;");
  // Yalnız limanın katkısı: yatırımın haftalık +1'i ayrı sayılır.
  sim.run("state.investCalmDay = 1e9;");
  const gains = [];
  for (let w = 0; w < 20; w += 1) {
    const before = sim.read("state.stability");
    sim.call("invest", "port");
    gains.push(sim.read("state.stability") - before);
    sim.run("state.day += 7;");
  }
  const first10 = gains.slice(0, 10).reduce((a, b) => a + b, 0);
  assert.ok(first10 <= 13, `10 hafta: ${first10}`);
  assert.ok(gains[19] < 0.5, `20. hafta: ${gains[19]}`);
  assert.ok(gains[0] === 4);
  // 90 günde bir kurulan liman neredeyse tam etki verir.
  const { sim: rare } = createSimulation({ countryId: "almanya", days: 1 });
  rare.run(
    "state.money = 1e12; state.stability = 20; state.day = 100; state.investCalmDay = 1e9;",
  );
  rare.call("invest", "port");
  rare.run("state.day += 90;");
  const b = rare.read("state.stability");
  rare.call("invest", "port");
  assert.ok(rare.read("state.stability") - b >= 3, "seyrek liman");
});

test("madde 27: eski kayıtta portCalmLoad yok; yeni alan kayıtta kalır, bozuk değer zarar vermez", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 20 });
  const saved = JSON.parse(sim.read("buildSavePayload()"));
  delete saved.state.portCalmLoad;
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  sim.run(
    "state.money = 1e9; state.stability = 40; state.investCalmDay = 1e9;",
  );
  sim.call("invest", "port");
  assert.equal(sim.read("state.stability"), 44, "ilk liman tam etki");
  const again = JSON.parse(sim.read("buildSavePayload()"));
  assert.equal(again.state.portCalmLoad, 1);
  assert.equal(sim.read(`${D}.validateSave(${JSON.stringify(again)})`), true);
  sim.run('state.portCalmLoad = "x"; state.day += 7;');
  sim.call("invest", "port");
  assert.ok(Number.isFinite(sim.read("state.stability")));
  assert.ok(Number.isFinite(sim.read("state.portCalmLoad")));
});

test("Y10: liman kartı 'N ortakla ~M günde öder' yazar", () => {
  const { sim } = createSimulation({ countryId: "almanya", days: 1 });
  sim.run(
    `state.diplomacy.slice(0, 3).forEach((d) => { d.trade = true; ${D}.routes.ensure(state, d.countryId); });`,
  );
  const ret = sim.read("portReturn(state)");
  assert.ok(ret > 0);
  const days = Math.round(sim.read('projectCost(state, "port")') / ret);
  assert.ok(days < 400, String(days));
  const tr = sim.read(`${D}.i18n.t("proj.portPayback")`);
  assert.equal(tr, "{p} ortakla ~{n} günde öder");
  sim.run(`${D}.i18n.setLang("en");`);
  assert.match(sim.read(`${D}.i18n.t("proj.portPayback")`), /\{p\} partners/);
  assert.match(src("src/app/render.js"), /proj\.portPayback/);
});

test("madde 57: welfare canlı politika; büyüme hedefi refah politikasını da dondurur", () => {
  // Politika seçicide ve gelir tablosunda var; POLICY_IDENTITY anahtarı ölü değil.
  assert.match(src("index.html"), /<option value="welfare"/);
  assert.match(src("src/app/core.js"), /welfare:\s*\{\s*income: 0\.9/);
  assert.match(src("src/core/laws.js"), /welfare:\s*\{\s*refah: 3\s*\}/);
  const { sim } = createSimulation({ countryId: "almanya", days: 1 });
  sim.run('state.day = 200; state.taxPolicy = "welfare";');
  sim.run(`${D}.goals.choose(state, "buyume");`);
  assert.equal(sim.read("state.goal.taxPolicy"), "welfare");
});

test("madde 51: Ordu ikmal satırı ve savunma satırı sayı eklerini okunuşa göre yazar", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  const fix = (text) =>
    sim.read(`${D}.i18n.fixSuffixes(${JSON.stringify(text)})`);
  assert.equal(
    fix("kara ordun şimdi gerçeğin %89'i"),
    "kara ordun şimdi gerçeğin %89'u",
  );
  assert.equal(
    fix("gerçek ordunun %130'ine kadar"),
    "gerçek ordunun %130'una kadar",
  );
  assert.equal(fix("ordusunun %60'i"), "ordusunun %60'ı");
  const render = src("src/app/render.js");
  assert.match(render, /supplyText\.textContent = dict\.fixSuffixes\(/);
  assert.match(render, /return D\.i18n\.fixSuffixes\(\s*t\(o\.canPrep/);
});

test("madde 56: din görevlisi notu İngilizcede unvanı çevirir", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run(`${D}.i18n.setLang("en");`);
  assert.equal(sim.read('clericName("Vaiz Helena")'), "Preacher Helena");
  assert.match(
    src("src/app/actions.js"),
    /t\("faith\.picked"\)[\s\S]{0,200}\.replace\("\{n\}", clericName\(entry\.envoy\.name\)\)/,
  );
});

test("madde 82: dünya piyasasında arz kesintisi; kayıtta kalır, oyunun zarını tüketmez", () => {
  const { sim } = createSimulation({ countryId: "japonya", days: 5 });
  const G = `${D}.goods`;
  const id = sim.read(`${G}.GOODS[0].id`);
  sim.run(`state.goods.disrupt = { [${JSON.stringify(id)}]: state.day + 12 };`);
  const world = JSON.parse(
    sim.read(
      `JSON.stringify(${G}.sellers(state, ${JSON.stringify(id)}).find((s) => s.id === ${G}.WORLD))`,
    ),
  );
  assert.equal(world.qty, 0);
  assert.equal(world.reason, "disrupted");
  assert.ok(sim.read(`${D}.i18n.t("goods.no.disrupted")`).length > 3);
  // Kayıt: alan kalır, bozuk değer ve süresi geçmiş kesinti düşer.
  const saved = JSON.parse(sim.read("buildSavePayload()"));
  assert.equal(saved.state.goods.disrupt[id], sim.read("state.day") + 12);
  saved.state.goods.disrupt = { [id]: "x", bogus: 5 };
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.deepEqual(
    JSON.parse(sim.read("JSON.stringify(state.goods.disrupt)")),
    {},
  );
  delete saved.state.goods.disrupt;
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.deepEqual(
    JSON.parse(sim.read("JSON.stringify(state.goods.disrupt)")),
    {},
  );
  // Kesinti zamanlaması Math.random'a bakmaz: aynı gün aynı sonuç.
  const a = JSON.parse(
    sim.read(
      `(() => { let n = 0; const r = () => { n += 1; return 0.5; }; ${G}.tickDaily(state, r); return JSON.stringify(n); })()`,
    ),
  );
  assert.ok(Number.isFinite(a));
  assert.match(src("src/core/goods.js"), /function mix01\(/);
});

test("araçlar: kaotik persona v1 denemesinden sonra asıl kaydına döner", async () => {
  const { oynaAsenkron } = await import("../../tools/oyuncu/surucu.mjs");
  const { personalar } = await import("../../tools/oyuncu/personalar.mjs");
  // v1 kırpması ordu tohumunu ve merkez bankasını sıfırlar; asıl kayda
  // dönülünce tohum 50. günden sonra da aynı kalır.
  let seed = null;
  let degisti = false;
  const p = {
    ...personalar.kaotik,
    oyna(oyun, d) {
      const s = oyun.read("state.army && state.army.seed");
      if (seed !== null && s !== seed) degisti = true;
      seed = s;
      personalar.kaotik.oyna(oyun, d);
    },
  };
  const r = await oynaAsenkron(p, { gun: 53, tohum: 3, kayitAraligi: 0 });
  assert.equal(r.oynananGun, 53);
  assert.equal(degisti, false, "v1 kopyasıyla sürmemeli");
  assert.ok(!r.bulgular.some((b) => b.kod === "kaotik-asil"));
});

test("araçlar: denge 7 tohum ve kat başına 40 savaş; maden ömrü temel ihtimalle", async () => {
  const denge = await import("../../tools/oyuncu/denge.mjs");
  assert.deepEqual(denge.HAYATTA_TOHUMLAR, [1, 2, 3, 4, 5, 6, 7]);
  assert.ok(denge.KALIBRASYON_N >= 40);
  assert.ok(denge.ESIKLER.kalibrasyonEnAz >= 30);
  const kaynak = src("tools/oyuncu/denge.mjs");
  assert.match(
    kaynak,
    /omurOran: bedel > 0 \? Math\.round\(\(\(omur \* taban\)/,
  );
});

test("araçlar: savaşçı kapalı ilan düğmesine basmaz, ateşkesteki ülkeyi seçmez", async () => {
  const { personalar } = await import("../../tools/oyuncu/personalar.mjs");
  const { oyna } = await import("../../tools/oyuncu/surucu.mjs");
  let kapali = null;
  const p = {
    ...personalar.savasci,
    oyna(oyun, d) {
      if (d.day === 5) {
        oyun.run("state.money = 0;");
        kapali = oyun.savasIlan("almanya", { arayuz: true });
      }
      personalar.savasci.oyna(oyun, d);
    },
  };
  oyna(p, { ulke: "turkiye", gun: 6, tohum: 2 });
  assert.equal(kapali.ok, false);
  assert.equal(kapali.error, "kapali");
  assert.match(kapali.not, /Savaş ilanı için/);
  const kaynak = src("tools/oyuncu/personalar.mjs");
  assert.match(
    kaynak,
    /ceasefireRemaining\(state, \$\{JSON\.stringify\(rel\.id\)\}\) > 0/,
  );
});

test("araçlar: tüccar limanı en çok 90 günde bir ve sanayiden sonra alır", async () => {
  const { personalar } = await import("../../tools/oyuncu/personalar.mjs");
  const { oyna } = await import("../../tools/oyuncu/surucu.mjs");
  const gunler = [];
  let once = 0;
  const p = {
    ...personalar.tuccar,
    oyna(oyun, d) {
      personalar.tuccar.oyna(oyun, d);
      const n = oyun.read("builtCount(state, 'port')");
      if (n > once) gunler.push(d.day);
      once = n;
    },
  };
  oyna(p, { ulke: "japonya", gun: 400, tohum: 1 });
  for (let i = 1; i < gunler.length; i += 1)
    assert.ok(gunler[i] - gunler[i - 1] >= 90, gunler.join(","));
  assert.ok(gunler.length <= 5, gunler.join(","));
});

test("Y11: sürekli araştırmanın para bedeli seviye başına %3 artar", () => {
  const { sim } = createSimulation({ countryId: "almanya", days: 30 });
  const item = `${D}.researchRepeatables[0]`;
  const c0 = sim.read(`${D}.research.repeatCost(${item}, 0, state).money`);
  const c20 = sim.read(`${D}.research.repeatCost(${item}, 20, state).money`);
  assert.ok(Math.abs(c20 / c0 - 1.03 ** 20) < 0.02, String(c20 / c0));
});

test("Y13: tek yatağın ömür boyu getirisi temel ihtimalle keşif bedelinin en çok 4 katı", () => {
  const { sim } = createSimulation({ countryId: "brezilya", days: 400 });
  const M = `${D}.mines`;
  const ratios = JSON.parse(
    sim.read(
      `JSON.stringify((() => { const b = ${M}.costOf(state, "kesif"); const p = ${M}.BASE_CHANCE; return ${M}.sitesOf(state.countryId).map((x) => ${M}.dailyValue(state, x) * x.life * p / b / (${M}.supplyFactor(state, x.mineral) || 1)); })())`,
    ),
  );
  // Piyasa fiyatı tavanın üstüne çarpılır; 400. günde fiyat ±%10 içinde.
  for (const r of ratios) assert.ok(r <= 4 * 1.25, String(r));
  assert.ok(Math.max(...ratios) > 3, "zengin yatak tavana yakın");
  assert.ok(
    ratios.some((r) => r < 2),
    "yoksul yatak etkilenmez",
  );
});

test("madde 30: yatırım tabanı para yasalarının gelirini saymaz", () => {
  const { sim } = createSimulation({ countryId: "almanya", days: 90 });
  const base = sim.read('projectCost(state, "industry")');
  // Para getiren yasalar: net gelir artar ama sanayi tabanı değişmez.
  sim.run(
    'state.laws = { asgariUcret: "dusuk", emeklilik: "gec", saglik: "ozel", calisma: "uzun", cevre: "gevsek" };',
  );
  const law = sim.read(`${D}.laws.dailyEffects(state).money`);
  assert.ok(law > 0);
  sim.run("incomeCostCache.delete(state);");
  assert.ok(
    Math.abs(sim.read('projectCost(state, "industry")') - base) <= 1,
    "taban aynı",
  );
  assert.ok(
    sim.read("investIncomeForCost(state)") <
      sim.read("dailyIncomeForCost(state)"),
  );
});
