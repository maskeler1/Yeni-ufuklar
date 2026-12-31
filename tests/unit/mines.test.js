"use strict";

// 3. aşama — maden yatakları, sondaj, üretim ve maden olayları.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation, loadGame } = require("../helpers/simulate.js");

function game(options = {}) {
  return createSimulation({ days: 1, ...options }).sim;
}
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const M = "globalThis.YeniUfuklarData.mines";

// rng dizisi: sırayla verilen değerler, sonra son değer.
const seqCode = (values) =>
  `(() => { const a = ${JSON.stringify(values)}; let i = 0; return () => a[Math.min(i++, a.length - 1)]; })()`;

test("her oynanabilir ülkenin gerçek maden yatakları var; veriler geçerli", () => {
  const sim = loadGame();
  const minerals = json(sim, `Object.keys(${M}.MINERALS)`);
  for (const country of [
    "turkiye",
    "abd",
    "almanya",
    "brezilya",
    "hindistan",
    "japonya",
  ]) {
    const sites = json(sim, `${M}.sitesOf("${country}")`);
    assert.ok(sites.length >= 5, `${country}: ${sites.length} yatak`);
    const ids = new Set();
    for (const s of sites) {
      assert.ok(!ids.has(s.id), `kimlik benzersiz ${s.id}`);
      ids.add(s.id);
      assert.ok(minerals.includes(s.mineral), s.id);
      assert.ok(s.lat >= -60 && s.lat <= 75 && s.lng >= -180 && s.lng <= 180);
      assert.ok(s.share > 0 && s.share <= 1, s.id);
      assert.ok(s.reserve === null || s.reserve > 0, s.id);
      assert.ok(s.life >= 180 && s.life <= 540, s.id);
    }
  }
});

test("USGS 2026 rezervleri ülke içinde doğru bölünür", () => {
  const sim = loadGame();
  const total = (country, mineral) =>
    json(sim, `${M}.sitesOf("${country}")`)
      .filter((s) => s.mineral === mineral)
      .reduce((a, s) => a + (s.reserve ?? 0), 0);
  // Türkiye bor 950 milyon t, krom cevheri 27 milyon t, demir cevheri 150 milyon t
  assert.ok(Math.abs(total("turkiye", "bor") - 950e6) < 1);
  assert.ok(Math.abs(total("turkiye", "krom") - 27e6) < 1);
  assert.ok(Math.abs(total("turkiye", "demir") - 150e6) < 1);
  // ABD altın 3.000 t, Brezilya altın 2.500 t, Hindistan krom 79 milyon t
  assert.ok(Math.abs(total("abd", "altin") - 3000) < 1);
  assert.ok(Math.abs(total("brezilya", "altin") - 2500) < 1);
  assert.ok(Math.abs(total("hindistan", "krom") - 79e6) < 1);
  assert.ok(Math.abs(total("abd", "lityum") - 4.4e6) < 1);
});

test("yataklar ülkenin içinde haritaya düşer", () => {
  const sim = game({ countryId: "turkiye" });
  const pts = json(
    sim,
    `${M}.sitesOf("turkiye").map((s) => ${M}.project(s.lat, s.lng))`,
  );
  // Türkiye: enlem 35,8–42,2, boylam 25,6–45 (açık deniz sahası dahil).
  const nw = json(sim, `${M}.project(42.2, 25.6)`);
  const se = json(sim, `${M}.project(35.8, 45)`);
  for (const p of pts) {
    assert.ok(p.x >= nw.x && p.x <= se.x, `x ${p.x}`);
    assert.ok(p.y >= nw.y && p.y <= se.y, `y ${p.y}`);
  }
  const d = sim.read(`${M}.dotsPath(state, () => true)`);
  assert.equal((d.match(/M/g) || []).length, pts.length, "her yatak bir daire");
});

test("sondaj ihtimali: ilk %35, her başarısızlıkta +%15, en çok %90; kademe ek puan verir", () => {
  const sim = game();
  assert.equal(Number(sim.read(`${M}.chance(state, "kesif")`)), 0.35);
  assert.ok(
    Math.abs(Number(sim.read(`${M}.chance(state, "derin")`)) - 0.45) < 1e-9,
  );
  assert.ok(
    Math.abs(Number(sim.read(`${M}.chance(state, "ileri")`)) - 0.55) < 1e-9,
  );
  sim.run("state.mines.streak = 2;");
  assert.ok(
    Math.abs(Number(sim.read(`${M}.chance(state, "kesif")`)) - 0.65) < 1e-9,
  );
  sim.run("state.mines.streak = 10;");
  assert.equal(Number(sim.read(`${M}.chance(state, "kesif")`)), 0.9);
  assert.equal(Number(sim.read(`${M}.chance(state, "ileri")`)), 0.95);
});

test("sondaj para ve zaman ister; başarısız sondaj ihtimali artırır, bulunca başa döner", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run("state.money = 5000;");
  const site = "tr-bor-eskisehir";
  const start = json(sim, `${M}.startDrill(state, "${site}", "kesif")`);
  assert.equal(start.ok, true);
  assert.equal(start.days, 6);
  assert.equal(Number(sim.read("state.money")), 5000 - start.cost);
  // Süren sondaj varken ikinci sondaj başlamaz.
  assert.equal(
    json(sim, `${M}.startDrill(state, "tr-krom-elazig", "kesif")`).error,
    "busy",
  );
  // Gün dolmadan sonuç yok.
  sim.run("state.day += 3;");
  assert.equal(
    json(sim, `${M}.tickDaily(state, ${seqCode([0.99])})`).drill,
    null,
  );
  // Gün dolunca: zar 0.99 → boş çıkar, ihtimal artar.
  sim.run("state.day += 3;");
  const dry = json(sim, `${M}.tickDaily(state, ${seqCode([0.99])})`);
  assert.equal(dry.drill.kind, "dry");
  assert.ok(Math.abs(dry.drill.nextChance - 0.5) < 1e-9);
  assert.equal(json(sim, "state.mines.sites")[site].status, "unknown");
  // Aynı yerde yeniden sondaj, zar 0.1 → bulunur, ihtimal başa döner.
  json(sim, `${M}.startDrill(state, "${site}", "kesif")`);
  sim.run("state.day += 6;");
  const found = json(sim, `${M}.tickDaily(state, ${seqCode([0.1, 0.99])})`);
  assert.equal(found.drill.kind, "found");
  assert.equal(json(sim, "state.mines.sites")[site].status, "open");
  assert.equal(Number(sim.read("state.mines.streak")), 0);
  assert.equal(Number(sim.read(`${M}.chance(state, "kesif")`)), 0.35);
  // Açık yatakta yeniden sondaj yapılamaz.
  assert.equal(
    json(sim, `${M}.startDrill(state, "${site}", "kesif")`).error,
    "taken",
  );
});

test("hazine yetmezse sondaj başlamaz", () => {
  const sim = game();
  sim.run("state.money = 100;");
  const r = json(sim, `${M}.startDrill(state, "tr-bor-bursa", "ileri")`);
  assert.equal(r.ok, false);
  assert.equal(r.error, "money");
  assert.equal(Number(sim.read("state.money")), 100);
});

test("işletmedeki maden her gün gelir verir, defterde Maden olarak görünür ve tükenir", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run(
    'state.money = 1000; state.mines.sites["tr-bor-bursa"] = { status: "open", attempts: 1, left: 2, total: 216, stopped: 0, openedDay: 1 };',
  );
  const before = Number(sim.read("state.money"));
  // 0.85.0 — günlük gelir dailyValue kadar (rekabet en çok −%30).
  const expected = json(
    sim,
    `${M}.dailyValue(state, ${M}.sitesOf("turkiye").find((x) => x.id === "tr-bor-bursa"))`,
  );
  const day1 = json(sim, `${M}.tickDaily(state, ${seqCode([0.99])})`);
  assert.ok(
    day1.income > 2 && day1.income >= expected * 0.7 - 0.01,
    `gelir ${day1.income} / ${expected}`,
  );
  assert.ok(day1.income <= expected + 0.01, `gelir ${day1.income}`);
  assert.ok(
    Math.abs(Number(sim.read("state.money")) - before - day1.income) < 1e-6,
  );
  const today = json(sim, "state.centralBank.today.income");
  assert.ok(today.maden >= day1.income - 1e-6, JSON.stringify(today));
  const day2 = json(sim, `${M}.tickDaily(state, ${seqCode([0.99])})`);
  assert.equal(day2.depleted.length, 1);
  assert.equal(
    json(sim, "state.mines.sites")["tr-bor-bursa"].status,
    "depleted",
  );
});

test("petrol yatağı ham petrol stoğuna ekler", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run(
    'state.mines.sites["tr-petrol-batman"] = { status: "open", attempts: 1, left: 100, total: 324, stopped: 0, openedDay: 1 };',
  );
  const before = Number(sim.read("state.goods.stock.crudeOil"));
  json(sim, `${M}.tickDaily(state, ${seqCode([0.99])})`);
  assert.ok(Number(sim.read("state.goods.stock.crudeOil")) > before);
});

test("altın gelirinin değeri piyasa fiyatına bağlı", () => {
  const sim = game({ countryId: "abd" });
  const site = `${M}.siteById("abd", "us-altin-nevada")`;
  const base = Number(sim.read(`${M}.dailyValue(state, ${site})`));
  sim.run("state.markets.prices.gold *= 1.5;");
  const high = Number(sim.read(`${M}.dailyValue(state, ${site})`));
  assert.ok(high > base * 1.4, `${base} → ${high}`);
});

test("madende grev, kaza ve yeni damar olayları çıkar", () => {
  const sim = game({ countryId: "turkiye" });
  const open = (id) =>
    `state.mines.sites["${id}"] = { status: "open", attempts: 1, left: 100, total: 300, stopped: 0, openedDay: 1 };`;
  sim.run(open("tr-komur-manisa"));
  // Kömürde kaza ihtimali 3 kat: 0.003 × 3 = 0.009 altı zar → kaza.
  const kaza = json(sim, `${M}.tickDaily(state, ${seqCode([0.005, 0.5])})`);
  assert.equal(kaza.events[0].kind, "kaza");
  assert.ok(kaza.events[0].deaths >= 1);
  assert.equal(json(sim, "state.mines.sites")["tr-komur-manisa"].stopped, 7);
  // Durdurulan maden gelir vermez.
  const stopped = json(sim, `${M}.tickDaily(state, ${seqCode([0.99])})`);
  assert.equal(stopped.income, 0);
  sim.run(open("tr-bor-eskisehir"));
  const damar = json(sim, `${M}.tickDaily(state, ${seqCode([0.011])})`);
  assert.equal(
    damar.events.find((e) => e.site.id === "tr-bor-eskisehir")?.kind,
    "damar",
  );
  const s = json(sim, "state.mines.sites")["tr-bor-eskisehir"];
  assert.ok(s.total > 300 && s.left > 99);
});

test("oyun döngüsünde sondaj sonucu haber akışına düşer", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run(
    `state.money = 5000; ${M}.startDrill(state, "tr-demir-sivas", "ileri"); state.mines.drill.endDay = state.day + 1; state.nextEventDay = 999;`,
  );
  sim.run("advanceDay();");
  const log = json(sim, "state.mines.log");
  assert.equal(log[0].siteId, "tr-demir-sivas");
  assert.ok(["found", "dry"].includes(log[0].kind));
});

test("eski kayıtta maden alanı yoksa kurulur, bozuk alan onarılır, temizlemede korunur", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run("delete state.mines;");
  sim.run(`${M}.normalizeState(state);`);
  assert.deepEqual(json(sim, "state.mines.sites"), {});
  sim.run(
    'state.mines = { streak: -3, drill: { siteId: "yok", tier: "kesif" }, sites: { "tr-bor-bursa": { status: "acik", left: -5 }, "x": {} } };',
  );
  sim.run(`${M}.normalizeState(state);`);
  const m = json(sim, "state.mines");
  assert.equal(m.streak, 0);
  assert.equal(m.drill, null);
  assert.deepEqual(Object.keys(m.sites), ["tr-bor-bursa"]);
  assert.equal(m.sites["tr-bor-bursa"].status, "unknown");
  const kept = json(
    sim,
    "globalThis.YeniUfuklarData.sanitizeState(JSON.parse(JSON.stringify(state))).mines",
  );
  assert.ok(kept && kept.sites, "mines silinmedi");
});

test("yapay zekâ ülkeleri kendi yataklarında sondaj yapar ve maden açar", () => {
  // Tek tohumda sondaj şansı tutmayabilir (tohum 5 ve 7'de 2 maden çıkan
  // koşular var); 200 günde rakiplerin maden bulduğu ilk tohum kullanılır.
  let run;
  let rivals;
  let found = 0;
  for (const seed of [5, 6, 7]) {
    run = createSimulation({ countryId: "turkiye", days: 200, seed });
    rivals = json(run.sim, "state.mines.rivals");
    found = Object.values(rivals).reduce((a, r) => a + r.found, 0);
    if (found >= 3) break;
  }
  assert.ok(found >= 3, `rakipler ${found} maden buldu`);
  for (const [rid, r] of Object.entries(rivals)) {
    const ids = json(run.sim, `${M}.sitesOf("${rid}").map((s) => s.id)`);
    for (const id of Object.keys(r.sites)) assert.ok(ids.includes(id), id);
  }
  const news = json(
    run.sim,
    'state.news.filter((n) => n.id.startsWith("n-maden")).map((n) => n.text)',
  );
  assert.ok(news.length >= 1 && /madeni açtı/.test(news[0]), news[0]);
});

test("rakip sondajı oyuncununkiyle aynı ihtimal kurallarına uyar ve hazinenin yarısını aşmaz", () => {
  const sim = game({ countryId: "turkiye" });
  assert.equal(
    Number(sim.read(`${M}.rivalChance({ streak: 0 }, "kesif")`)),
    0.35,
  );
  assert.equal(
    Number(sim.read(`${M}.rivalChance({ streak: 9 }, "kesif")`)),
    0.9,
  );
  // Zar hep 0: sondaj kararı tutar; hazine 400 → yalnız keşif (150×2 ≤ 400).
  sim.run(
    "state.rivals.forEach((r) => { r.money = 400; }); state.mines.rivals = {};",
  );
  json(sim, `${M}.tickRivals(state, () => 0)`);
  const r = json(sim, "state.mines.rivals.abd");
  assert.equal(r.drill.tier, "kesif");
  assert.equal(
    Number(sim.read('state.rivals.find((x) => x.id === "abd").money')),
    250,
  );
});

test("rekabet: dünyada aynı madenden çok işletme geliri düşürür", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run(
    'state.mines.sites["tr-altin-usak"] = { status: "open", attempts: 1, left: 100, total: 360, stopped: 0, openedDay: 1 };',
  );
  const site = `${M}.siteById("turkiye", "tr-altin-usak")`;
  const alone = Number(sim.read(`${M}.dailyValue(state, ${site})`));
  sim.run(
    'state.mines.rivals = { abd: { streak: 0, drill: null, found: 3, sites: { "us-altin-nevada": { status: "open", left: 9, total: 9 }, "us-altin-alaska": { status: "open", left: 9, total: 9 }, "us-altin-utah": { status: "open", left: 9, total: 9 } } } };',
  );
  const crowded = Number(sim.read(`${M}.dailyValue(state, ${site})`));
  assert.ok(Math.abs(crowded / alone - 0.91) < 0.01, `${alone} → ${crowded}`);
  assert.equal(Number(sim.read(`${M}.openCount(state, "altin")`)), 4);
});
