"use strict";

// Aşama 5 — oyuncu araçlarının düzeltmeleri: sürücü (çağ parası, politika
// beklemesi, arayüzden savaş ilanı, boş zorluk), denetim (rakipler arası
// savaş, tarza bağlı muafiyet, kesintisiz koalisyon, kayıt yüklemesi),
// kaotik tarzın eşzamansız kayıt turu, iyi oyuncunun kabinesi ve denge
// aracının V2 ve geri dönüş eşikleri.

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadGame, createSimulation } = require("../helpers/simulate.js");

// Belirli günlerde verilen işi yapan, sonucu kaydeden deneme tarzı.
function denemeTarzi(isler) {
  const sonuc = {};
  return {
    sonuc,
    persona: {
      id: "deneme",
      tarz: "deneme",
      oyna(oyun, d) {
        for (const [gun, ad, is] of isler)
          if (d.day === gun) sonuc[ad] = is(oyun, d);
      },
    },
  };
}

test("sürücü: çağ parası yoksa null, politika 30 gün bekler", async () => {
  const { oyna } = await import("../../tools/oyuncu/surucu.mjs");
  const { persona, sonuc } = denemeTarzi([
    [1, "cag", (o) => o.cagParasi()],
    [1, "ilk", (o) => o.vergiPolitikasi("growth")],
    [2, "erken", (o) => o.vergiPolitikasi("austerity")],
    [2, "bekleme", (o) => o.politikaBekleme()],
    [32, "sonra", (o) => o.vergiPolitikasi("austerity")],
    [
      32,
      "olay",
      (o) =>
        o.read(
          "events.some((e) => JSON.stringify(e).includes('Ekonomi politikası değişti'))",
        ),
    ],
    [3, "fiyat", (o) => o.fiyat()],
  ]);
  const r = oyna(persona, { gun: 33, tohum: 2, kayitAraligi: 0 });
  assert.equal(r.oynananGun, 33);
  assert.equal(sonuc.cag, null, "alınabilir çağ konusu yokken null");
  assert.equal(sonuc.ilk, true);
  assert.equal(sonuc.erken, false, "30 gün dolmadan politika değişmez");
  assert.ok(sonuc.bekleme > 0 && sonuc.bekleme <= 30);
  assert.equal(sonuc.sonra, true);
  assert.equal(sonuc.olay, true, "değişiklik olay kaydına yazılır");
  assert.ok(sonuc.fiyat >= 1);
});

test("sürücü: savaş arayüzün yolundan da ilan edilir", async () => {
  const { oyna } = await import("../../tools/oyuncu/surucu.mjs");
  const { persona, sonuc } = denemeTarzi([
    [
      5,
      "ilan",
      (o, d) => {
        o.run("state.money = Math.max(state.money, 1e7);");
        return o.savasIlan(d.relations[0].id, { arayuz: true });
      },
    ],
    [6, "savas", (o) => o.savaslar().length],
  ]);
  oyna(persona, { gun: 7, tohum: 3, kayitAraligi: 0 });
  assert.equal(sonuc.ilan.ok, true, JSON.stringify(sonuc.ilan));
  assert.equal(sonuc.ilan.arayuz, true);
  assert.equal(sonuc.savas, 1);
});

test("başsız yükleyici: zorluk boşsa normal başlar", () => {
  const sim = loadGame({ seed: 4 });
  sim.run('selectedCountryId = "turkiye"; startGame();');
  assert.equal(sim.read("state.difficulty"), "normal");
  const run = createSimulation({ difficulty: "", days: 3, seed: 4 });
  assert.equal(run.final.day, 3);
});

test("denetim: rakipler arası savaşı sayar, muafiyet tarza bağlı", async () => {
  const { denetciKur } = await import("../../tools/oyuncu/denetim.mjs");
  const gun = (day, ek = {}) => ({
    day,
    money: 100,
    food: 10,
    science: 0,
    stability: 50,
    tech: 0,
    industry: 0,
    power: 0,
    farms: 0,
    labs: 0,
    relations: [],
    wars: [],
    rivalWars: [],
    ...ek,
  });
  const kodlar = (d, son) => d.bitir(son).bulgular.map((b) => b.kod);
  // Rakipler arası savaş varsa "savaşsız dünya" yok.
  const a = denetciKur({ persona: "acemi", tarz: "pasif" });
  a.gun(gun(1, { rivalWars: ["abd>japonya@400"] }));
  const aSon = kodlar(a, gun(1100));
  assert.ok(!aSon.includes("savassiz-dunya"));
  assert.equal(a.bitir(gun(1100)).sayac.rakipSavasi, 1);
  // Hiç savaş yoksa bulgu; barışçı tarz (persona adı ne olursa) muaf.
  const b = denetciKur({ persona: "acemi", tarz: "pasif" });
  b.gun(gun(1));
  assert.ok(kodlar(b, gun(1100)).includes("savassiz-dunya"));
  const c = denetciKur({ persona: "deniz", tarz: "barisci" });
  c.gun(gun(1));
  assert.ok(!kodlar(c, gun(1100)).includes("savassiz-dunya"));
});

test("denetim: koalisyon kesintisiz süreyle ölçülür, yükleme atlama sayılmaz", async () => {
  const { denetciKur } = await import("../../tools/oyuncu/denetim.mjs");
  const durum = (day, coalition) => ({
    day,
    money: day,
    food: 10,
    science: 0,
    stability: 50,
    tech: 0,
    industry: 0,
    power: 0,
    farms: 0,
    labs: 0,
    relations: [],
    wars: [],
    coalition,
  });
  // 300 + 300 gün iki ayrı koalisyon: toplam 600, en uzun 300 → bulgu yok.
  const d = denetciKur({ persona: "test" });
  let day = 1;
  for (const [n, k] of [
    [300, true],
    [50, false],
    [300, true],
  ])
    for (let i = 0; i < n; i += 1) d.gun(durum(day++, k));
  const r = d.bitir(durum(day, false));
  assert.equal(r.sayac.koalisyonGunu, 600);
  assert.equal(r.sayac.koalisyonEnUzun, 300);
  assert.ok(!r.bulgular.some((b) => b.kod === "koalisyon-uzun"));
  // 541 gün kesintisiz → bulgu.
  const e = denetciKur({ persona: "test" });
  for (let i = 1; i <= 541; i += 1) e.gun(durum(i, true));
  assert.ok(
    e.bitir(durum(541, true)).bulgular.some((b) => b.kod === "koalisyon-uzun"),
  );
  // Kayıt yüklenip gün geriye gidince "gün atladı" bulgusu yok.
  const f = denetciKur({ persona: "test" });
  f.gun(durum(10, false));
  f.yuklendi(durum(4, false));
  f.gun(durum(5, false));
  assert.ok(!f.bitir(durum(5, false)).bulgular.some((b) => b.onem === "A"));
});

test("kaotik tarz kayıt kodu, dosya, yuva, başka cihaz ve bozuk kodları dener", async () => {
  const { oynaAsenkron } = await import("../../tools/oyuncu/surucu.mjs");
  const { personalar, bozukKodlar } =
    await import("../../tools/oyuncu/personalar.mjs");
  assert.equal(
    Object.keys(bozukKodlar("NOVA1:" + "A".repeat(300), "{}")).length,
    24,
  );
  const r = await oynaAsenkron(personalar.kaotik, {
    gun: 52,
    tohum: 3,
    kayitAraligi: 0,
  });
  assert.equal(r.oynananGun, 52);
  const hatalar = r.bulgular.filter((b) => b.onem === "A");
  assert.deepEqual(hatalar, [], JSON.stringify(hatalar));
  const tur = r.gunluk.find(
    (n) => n.tur === "kayit" && n.mesaj.startsWith("tur:"),
  );
  assert.ok(tur, "50. günde kayıt turu koşmalı");
  assert.match(tur.mesaj, /24 bozuk kod/);
  assert.ok(
    !r.gunluk.some((n) => /Bozuk kod .* açıldı/.test(n.mesaj)),
    "bozuk kod açılmamalı",
  );
});

test("iyi oyuncu bakan atar ve öneriye karar verir", () => {
  const run = createSimulation({ strategy: "good", days: 120, seed: 5 });
  const atanan = run.sim.read("Object.keys(state.cabinet.appointed).length");
  assert.equal(atanan, 12);
  // Öneriler bekletilmez: gün sonunda gelen dışında hepsine karar verilmiş.
  const oneriler = JSON.parse(
    run.sim.read(
      "JSON.stringify({ gun: state.day, liste: state.cabinetProposals.map((p) => ({ day: p.day, status: p.status })) })",
    ),
  );
  assert.ok(
    oneriler.liste.some(
      (p) => p.status === "approved" || p.status === "rejected",
    ),
    "en az bir öneriye karar verilmeli",
  );
  assert.ok(
    oneriler.liste.every(
      (p) => p.status !== "pending" || p.day >= oneriler.gun - 1,
    ),
  );
  // Kabineyi ölçüm betiğine bırakan iyi oyuncu bakan atamaz.
  const sim = loadGame({ seed: 5 });
  sim.run('selectedCountryId = "turkiye"; startGame();');
  const { strategies } = require("../helpers/simulate.js");
  strategies.good(sim, { kabine: false });
  assert.equal(sim.read("Object.keys(state.cabinet.appointed).length"), 0);
});

test("denge: V2 hayatta kalma ve geri dönüş eşikleri", async () => {
  const { hayattaBulgulari, geriDonusBulgulari, ESIKLER } =
    await import("../../tools/oyuncu/denge.mjs");
  const satir = (oyuncu, zorluk, gun) => ({ oyuncu, zorluk, gun });
  const kotu = hayattaBulgulari([
    satir("hicbir", "normal", 200),
    satir("hicbir", "zor", 100),
    satir("dikkatli", "normal", 400),
    satir("dikkatli", "zor", 400),
  ]).map((b) => b.kod);
  for (const kod of [
    "normal-hic-medyan",
    "zor-hic-medyan",
    "normal-dikkatli",
    "zor-dikkatli",
    "zor-normalden-uzun",
  ])
    assert.ok(kotu.includes(kod), kod);
  const iyi = hayattaBulgulari([
    satir("hicbir", "normal", 400),
    satir("hicbir", "zor", 200),
    satir("dikkatli", "normal", 1200),
    satir("dikkatli", "zor", 600),
  ]);
  assert.deepEqual(iyi, []);
  const olcum = (gun) => ({
    gun,
    yatirim: { industry: { gun: 500 }, port: { gun: 40 } },
    maden: { gun: 900, omurOran: 0.4 },
    kart: { "yatirim/hastane": { bedelGun: 0.1 } },
  });
  const kodlar = geriDonusBulgulari("x", [olcum(400), olcum(430)]).map(
    (b) => b.kod,
  );
  assert.ok(kodlar.includes("geri-donus-industry"));
  assert.ok(!kodlar.includes("geri-donus-port"));
  for (const kod of ["maden-geri-donus", "maden-omur", "kart-bedava"])
    assert.ok(kodlar.includes(kod), kod);
  assert.equal(ESIKLER.esitSans, 0.31);
});
