"use strict";

// 2. aşama — takvim, mevsimler, rüzgarlar ve mevsime/bölgeye bağlı olaylar.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation, loadGame } = require("../helpers/simulate.js");

function game(options = {}) {
  return createSimulation({ days: 1, ...options }).sim;
}
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const S = "globalThis.YeniUfuklarData.seasons";

// ---- Takvim ---------------------------------------------------------------

test("takvim 1 Ocak'ta başlar, yıl 365 gün ve ay sınırları doğru", () => {
  const sim = loadGame();
  const at = (day) => json(sim, `${S}.dateOf(${day})`);
  assert.deepEqual(at(1), { year: 1, month: 1, dayOfMonth: 1 });
  // Ocak 31 gün: 32. gün 1 Şubat; şubat 28 gün: 60. gün 1 Mart.
  assert.deepEqual(at(32), { year: 1, month: 2, dayOfMonth: 1 });
  assert.deepEqual(at(60), { year: 1, month: 3, dayOfMonth: 1 });
  // 1 Temmuz = 182. gün, 1 Aralık = 335. gün, 31 Aralık = 365. gün.
  assert.deepEqual(at(182), { year: 1, month: 7, dayOfMonth: 1 });
  assert.deepEqual(at(335), { year: 1, month: 12, dayOfMonth: 1 });
  assert.deepEqual(at(365), { year: 1, month: 12, dayOfMonth: 31 });
  assert.deepEqual(at(366), { year: 2, month: 1, dayOfMonth: 1 });
  assert.deepEqual(at(366 + 365), { year: 3, month: 1, dayOfMonth: 1 });
});

test("her mevsim 3 ay; güney yarımkürede mevsimler terstir", () => {
  const sim = loadGame();
  const north = json(
    sim,
    `[1,2,3,4,5,6,7,8,9,10,11,12].map((m) => ${S}.seasonIndex(m, "north"))`,
  );
  assert.deepEqual(north, [0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 0]);
  const south = json(
    sim,
    `[1,2,3,4,5,6,7,8,9,10,11,12].map((m) => ${S}.seasonIndex(m, "south"))`,
  );
  assert.deepEqual(south, [2, 2, 3, 3, 3, 0, 0, 0, 1, 1, 1, 2]);
  assert.equal(sim.read(`${S}.hemisphereOf("brezilya")`), "south");
  assert.equal(sim.read(`${S}.hemisphereOf("turkiye")`), "north");
  assert.equal(sim.read(`${S}.hemisphereOf("AUS")`), "south");
});

test("oyun başında Türkiye'de kış, Brezilya'da yaz", () => {
  const tr = game({ countryId: "turkiye" });
  assert.equal(tr.read(`${S}.calendar(state).season.id`), "kis");
  assert.match(tr.read(`${S}.formatDate(state)`), /^1 Ocak, 1\. yıl$/);
  const br = game({ countryId: "brezilya" });
  assert.equal(br.read(`${S}.calendar(state).season.id`), "yaz");
});

// ---- Rüzgarlar -------------------------------------------------------------

test("Türkiye'de MGM'nin sekiz yön rüzgarı ve samyeli var", () => {
  const sim = loadGame();
  const names = json(sim, `${S}.WINDS.turkiye.map((w) => w.name.tr)`);
  for (const name of [
    "Yıldız",
    "Poyraz",
    "Gündoğusu",
    "Keşişleme",
    "Kıble",
    "Lodos",
    "Günbatısı",
    "Karayel",
    "Samyeli",
  ])
    assert.ok(names.includes(name), name);
  const dirs = json(
    sim,
    `${S}.WINDS.turkiye.filter((w) => w.id !== "samyeli").map((w) => w.dir.tr)`,
  );
  assert.equal(new Set(dirs).size, 8, "sekiz farklı yön");
  // Samyeli yalnız yazın eser.
  assert.deepEqual(
    json(sim, `${S}.WINDS.turkiye.find((w) => w.id === "samyeli").weights`),
    [0, 0, 1.5, 0],
  );
});

test("her gün rüzgar ve yağış belirlenir, kayıtta kalır", () => {
  const run = createSimulation({ countryId: "turkiye", days: 30, seed: 3 });
  const s = json(run.sim, "state.seasons");
  assert.equal(typeof s.wind, "string");
  assert.equal(s.weatherDay, 30);
  assert.ok(s.dryDays >= 0 && s.wetDays >= 0 && s.wetDays <= 7);
});

// ---- Olay verisi -----------------------------------------------------------

test("her ülkenin olay takvimi geçerli: aylar 1-12, en sık aylar içinde, yer ağırlıkları pozitif", () => {
  const sim = loadGame();
  const hazards = json(sim, `${S}.HAZARDS`);
  const types = json(sim, `Object.keys(${S}.TYPES)`);
  for (const country of [
    "turkiye",
    "abd",
    "almanya",
    "brezilya",
    "hindistan",
    "japonya",
  ]) {
    const hz = hazards[country];
    assert.ok(hz, country);
    for (const type of types) {
      const entry = hz[type];
      if (!entry) continue;
      for (const m of entry.months)
        assert.ok(m >= 1 && m <= 12, `${country}.${type} ay ${m}`);
      for (const m of entry.peak ?? [])
        assert.ok(
          entry.months.includes(m),
          `${country}.${type} en sık ay ${m}`,
        );
      assert.ok(entry.places.length > 0, `${country}.${type} yer`);
      for (const [name, w] of entry.places) {
        assert.equal(typeof name, "string");
        assert.ok(w > 0, `${country}.${type}.${name}`);
      }
    }
  }
  // Gerçek veri: Türkiye'de orman yangınının en sık ayları temmuz-ağustos,
  // en ağır iller Antalya ve Muğla; çığ kışın doğuda.
  assert.deepEqual(hazards.turkiye.orman.peak, [7, 8]);
  assert.ok(
    hazards.turkiye.orman.places
      .slice(0, 2)
      .every(([n]) => ["Antalya", "Muğla"].includes(n)),
  );
  assert.ok(!hazards.turkiye.cig.months.includes(7), "temmuzda çığ yok");
  assert.equal(hazards.turkiye.maxTemp, 50.5);
});

test("mevsimi olmayan olay çıkmaz: Ocak'ta Türkiye'de orman yangını yok", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run("state.day = 366;"); // 1 Ocak (2. yıl)
  assert.equal(Number(sim.read(`${S}.chanceOf(state, "orman")`)), 0);
  assert.ok(Number(sim.read(`${S}.chanceOf(state, "kar")`)) > 0, "kar var");
  sim.run("state.day = 192;"); // 11 Temmuz
  assert.ok(Number(sim.read(`${S}.chanceOf(state, "orman")`)) > 0);
  assert.equal(Number(sim.read(`${S}.chanceOf(state, "kar")`)), 0);
});

test("uzun kuraklık yangını, yağmur seli artırır", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run(
    'state.day = 192; state.seasons.wind = "kible"; state.seasons.rain = false; state.seasons.dryDays = 0;',
  );
  const fresh = Number(sim.read(`${S}.chanceOf(state, "orman")`));
  sim.run("state.seasons.dryDays = 25;");
  const dry = Number(sim.read(`${S}.chanceOf(state, "orman")`));
  assert.ok(dry > fresh * 2, `kurak ${dry} > ${fresh}`);
  sim.run("state.seasons.rain = true;");
  assert.ok(Number(sim.read(`${S}.chanceOf(state, "orman")`)) < dry);
  // Sel: 1 Kasım (sonbahar, en sık ay).
  sim.run(
    'state.day = 305; state.seasons.wind = "kible"; state.seasons.rain = false; state.seasons.wetDays = 0;',
  );
  const noRain = Number(sim.read(`${S}.chanceOf(state, "sel")`));
  sim.run('state.seasons.rain = true; state.seasons.wind = "lodos";');
  const lodos = Number(sim.read(`${S}.chanceOf(state, "sel")`));
  assert.ok(lodos > noRain * 3, `lodos ve yağmur ${lodos} > ${noRain}`);
});

test("olay il seçer, bedeli hazineden düşer ve haber metni değişkendir", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run("state.day = 192; state.money = 5000;");
  const r = json(sim, `${S}.fire(state, "orman", 0.1, Math.random)`);
  assert.equal(r.type, "orman");
  const places = json(
    sim,
    `${S}.HAZARDS.turkiye.orman.places.map((p) => p[0])`,
  );
  assert.ok(places.includes(r.place), r.place);
  assert.ok(r.title.includes(r.place));
  assert.match(r.detail, /hektar yandı/);
  assert.equal(Number(sim.read("state.money")), 5000 - r.money);
  assert.equal(json(sim, "state.seasons.log[0]").place, r.place);
});

test("aynı il bekleme süresinde tekrar seçilmez", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run("state.day = 192;");
  const seen = [];
  for (let i = 0; i < 5; i++) {
    sim.run("state.day += 1;");
    seen.push(json(sim, `${S}.fire(state, "sicak", 0.05, Math.random)`).place);
  }
  assert.equal(new Set(seen).size, seen.length, seen.join(", "));
});

test("bir yılda her ülkede mevsimine uygun olaylar çıkar", () => {
  for (const countryId of ["turkiye", "hindistan", "brezilya"]) {
    const sim = game({ countryId, seed: 11 });
    const counts = json(
      sim,
      `(() => { const c = {}; for (let i = 0; i < 365; i++) { state.day += 1; state.ended = false; state.money = 99999; const r = ${S}.advance(state, Math.random); if (r) { c[r.type] = (c[r.type] || 0) + 1; const m = ${S}.dateOf(state.day).month; if (!${S}.HAZARDS[state.countryId][r.type].months.includes(m)) c.bad = (c.bad || 0) + 1; } } return c; })()`,
    );
    assert.equal(counts.bad, undefined, `${countryId} mevsim dışı olay`);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    assert.ok(total >= 15 && total <= 90, `${countryId}: ${total} olay`);
    assert.ok(Object.keys(counts).length >= 4, JSON.stringify(counts));
  }
});

// ---- Büyük afetler ---------------------------------------------------------

test("büyük afet ülkenin coğrafyasına ve mevsimine uyar", () => {
  const sim = game({ countryId: "turkiye" });
  sim.run("state.day = 192;"); // temmuz
  const allows = (c, t) =>
    sim.read(`${S}.allowsDisaster(state, ${JSON.stringify(c)}, "${t}")`);
  assert.equal(allows("turkiye", "volkan"), false, "Türkiye'de yanardağ yok");
  assert.equal(allows("turkiye", "cig"), false, "temmuzda çığ yok");
  assert.equal(allows("turkiye", "orman"), true);
  assert.equal(allows("turkiye", "deprem"), true);
  assert.equal(allows("almanya", "deprem"), false);
  assert.equal(allows("japonya", "volkan"), true);
  // Oynanamayan ülke: Avustralya'da temmuz kıştır, çığ olabilir.
  assert.equal(allows("AUS", "cig"), true);
  assert.equal(allows("CAN", "cig"), false);
});

test("dünyadaki afetlerde ülke adı ve başkent çıkar, sayı değil", () => {
  const sim = game({ countryId: "turkiye" });
  const reports = json(
    sim,
    `(() => { const out = []; for (let i = 0; i < 4000 && out.length < 8; i++) { state.day = 60 + i; state.disaster.lastDay = 0; const r = globalThis.YeniUfuklarData.disaster.advance(state, Math.random); if (r && !r.domestic) out.push(r); } return out; })()`,
  );
  assert.ok(reports.length >= 5);
  for (const r of reports) {
    assert.match(r.countryId, /^[A-Z]{3}$/, r.countryId);
    assert.doesNotMatch(r.countryName, /^\d+$/, r.countryName);
    assert.doesNotMatch(r.city, /^\d+$/);
  }
});

test("yerel büyük afet gerçek bir ilde olur", () => {
  const sim = game({ countryId: "turkiye" });
  const r = json(
    sim,
    `(() => { for (let i = 0; i < 4000; i++) { state.day = 60 + i; state.disaster.lastDay = 0; const r = globalThis.YeniUfuklarData.disaster.advance(state, Math.random); if (r && r.domestic && r.type === "deprem") return r; } return null; })()`,
  );
  assert.ok(r, "yerel deprem");
  const places = json(sim, `${S}.HAZARDS.turkiye.deprem.map((p) => p[0])`);
  assert.ok(places.includes(r.city), r.city);
});

// ---- Kayıt ve diğer bağlar -------------------------------------------------

test("eski kayıtta mevsim alanı yoksa kurulur, bozuk alan onarılır", () => {
  const sim = game();
  sim.run("delete state.seasons;");
  sim.run(`${S}.normalizeState(state);`);
  const s = json(sim, "state.seasons");
  assert.ok(Array.isArray(s.log) && s.log.length === 0);
  sim.run(
    'state.seasons = { wind: 5, dryDays: -4, log: [{ type: "yok" }, { type: "orman", place: "Muğla", day: 3, severity: 9 }], lastByType: { orman: 2, x: 1 } };',
  );
  sim.run(`${S}.normalizeState(state);`);
  const fixed = json(sim, "state.seasons");
  assert.equal(fixed.wind, null);
  assert.equal(fixed.dryDays, 0);
  assert.equal(fixed.log.length, 1);
  assert.equal(fixed.log[0].severity, 3);
  assert.deepEqual(fixed.lastByType, { orman: 2 });
});

test("kayıt temizleme mevsim alanını korur", () => {
  const sim = createSimulation({ countryId: "turkiye", days: 10, seed: 2 }).sim;
  const kept = json(
    sim,
    "globalThis.YeniUfuklarData.sanitizeState(JSON.parse(JSON.stringify(state))).seasons",
  );
  assert.ok(kept && Array.isArray(kept.log), "seasons silinmedi");
  assert.equal(kept.weatherDay, 10);
});

test("kuraklık olayı yalnız yaz ve sonbaharda çıkar", () => {
  const sim = loadGame();
  const ev = json(
    sim,
    'randomEvents.find((e) => e.title.tr === "Kuraklık tehdidi").seasons',
  );
  assert.deepEqual(ev, ["yaz", "sonbahar"]);
});

test("ayçiçek yağı oranları USDA verisine göre", () => {
  const sim = loadGame();
  const r = (c) =>
    Number(
      sim.read(
        `globalThis.YeniUfuklarData.goods.SELF_SUFFICIENCY.${c}.sunflowerOil`,
      ),
    );
  assert.ok(Math.abs(r("turkiye") - 1077 / 1415) < 0.001);
  assert.ok(Math.abs(r("almanya") - 3846 / 5488) < 0.001);
  assert.ok(r("hindistan") < 0.1);
});
