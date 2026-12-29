"use strict";

// Oyuncu ajanlarının araçları ve ajan tanımları: her tarz kısa bir oyunu
// hatasız oynar, denetçi rapor alanlarını doldurur ve her ajan dosyası
// geçerli bir başlık taşıyıp NOVA kurallarına bağlanır.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "../..");
const agentsDir = path.join(root, ".claude/agents");

test("her oyuncu tarzı 25 günü hatasız oynar ve rapor üretir", async () => {
  const { oyna } = await import("../../tools/oyuncu/surucu.mjs");
  const { personalar } = await import("../../tools/oyuncu/personalar.mjs");
  assert.deepEqual(Object.keys(personalar).sort(), [
    "acemi",
    "ekonomist",
    "kaotik",
    "savasci",
    "tuccar",
  ]);
  for (const persona of Object.values(personalar)) {
    const sonuc = oyna(persona, { gun: 25, tohum: 7, kayitAraligi: 10 });
    assert.equal(sonuc.persona, persona.id);
    assert.equal(sonuc.oynananGun, 25, `${persona.id} 25. güne varmalı`);
    const hatalar = sonuc.bulgular.filter((b) => b.onem === "A");
    assert.deepEqual(hatalar, [], `${persona.id}: ${JSON.stringify(hatalar)}`);
    assert.ok(Array.isArray(sonuc.ornekler));
    assert.ok(sonuc.sayac.enBuyukKayitKB > 0, "kayıt turu çalışmalı");
  }
});

test("denetçi bozulmaları yakalar", async () => {
  const { denetciKur } = await import("../../tools/oyuncu/denetim.mjs");
  const d = denetciKur({ persona: "test", ulke: "turkiye" });
  const gun = {
    day: 1,
    money: Number.NaN,
    food: -1,
    science: 0,
    stability: 120,
    tech: 0,
    industry: 0,
    power: 0,
    farms: 0,
    labs: 0,
    relations: [{ id: "abd", r: 140 }],
    wars: [],
  };
  d.gun(gun);
  d.gun({ ...gun, day: 3 });
  const kodlar = d.bitir({ ...gun, day: 3 }).bulgular.map((b) => b.kod);
  for (const kod of [
    "sayi:money",
    "negatif-stok",
    "istikrar-aralik",
    "iliski:abd",
    "gun-atladi",
  ])
    assert.ok(kodlar.includes(kod), `${kod} bulunmalı`);
});

test("ajan dosyaları geçerli ve kurallara bağlı", () => {
  const files = fs.readdirSync(agentsDir).filter((f) => f.endsWith(".md"));
  const names = files.map((f) => f.replace(/\.md$/, "")).sort();
  assert.deepEqual(names, [
    "nova-kodcu",
    "nova-tasarimci",
    "nova-testci",
    "oyuncu-denge",
    "oyuncu-ekonomist",
    "oyuncu-kaotik",
    "oyuncu-savasci",
    "oyuncu-telefon",
    "oyuncu-tuccar",
  ]);
  for (const file of files) {
    // Windows'ta checkout satır sonlarını CRLF yapabilir.
    const text = fs
      .readFileSync(path.join(agentsDir, file), "utf8")
      .replace(/\r\n/g, "\n");
    const head = text.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(head, `${file}: başlık bloğu yok`);
    assert.match(
      head[1],
      new RegExp(`^name: ${file.replace(".md", "")}$`, "m"),
    );
    assert.match(head[1], /^description: .{40,}$/m);
    assert.match(head[1], /^tools: /m);
    assert.ok(
      text.includes("docs/NOVA-KURALLARI.md"),
      `${file}: kurallar dosyasına bağlanmalı`,
    );
  }
  for (const cmd of ["oyun-testi.md", "gelistir.md"])
    assert.ok(fs.existsSync(path.join(root, ".claude/commands", cmd)));
  const kurallar = fs.readFileSync(
    path.join(root, "docs/NOVA-KURALLARI.md"),
    "utf8",
  );
  for (const karar of ["Sonsuz oyun", "Seçim yok", "Yalnız iki hız"])
    assert.ok(kurallar.includes(karar), `kural eksik: ${karar}`);
});

test("denge aracı ölçer ve rapor yazar", async () => {
  const { oyna } = await import("../../tools/oyuncu/surucu.mjs");
  const { personalar } = await import("../../tools/oyuncu/personalar.mjs");
  const { ESIKLER, raporYaz } = await import("../../tools/oyuncu/denge.mjs");
  assert.ok(ESIKLER.kolayHayatta >= 1095);
  // Sürücünün ölçüm kancası 30 günde bir çağrılır.
  const r = oyna(personalar.acemi, {
    gun: 61,
    tohum: 3,
    kayitAraligi: 0,
    olc: (sim) => ({ gelir: sim.read("Math.max(0, ratesFor(state).money)") }),
  });
  assert.deepEqual(
    r.olcumler.map((o) => o.gun),
    [30, 60],
  );
  assert.ok(r.olcumler.every((o) => Number.isFinite(o.gelir)));
  const md = raporYaz({
    surum: "0.0.0",
    tarih: "2026-12-29",
    savas: {
      ucPay: 1,
      kutular: [
        { aralik: "0–10", n: 4, kazanilan: 0, oran: 0, beklenen: 0.05 },
      ],
      bulgular: [{ onem: "B", baslik: "Uçta", ayrinti: "hepsi %5" }],
    },
  });
  assert.match(md, /\[B\] Uçta/);
  assert.match(md, /\| %0–10 \| 4 \| 0 \|/);
});

test("her ajanın bir adı var ve adlar belgede yazılı", () => {
  const doc = fs.readFileSync(path.join(root, "docs/AJANLAR.md"), "utf8");
  const adlar = new Set();
  for (const file of fs
    .readdirSync(agentsDir)
    .filter((f) => f.endsWith(".md"))) {
    const text = fs.readFileSync(path.join(agentsDir, file), "utf8");
    const m = text.match(/Ekipteki adın \*\*([^*]+)\*\*/);
    assert.ok(m, `${file}: ad yok`);
    assert.ok(!adlar.has(m[1]), `${m[1]} iki kez kullanılmış`);
    adlar.add(m[1]);
    const id = file.replace(/\.md$/, "");
    assert.match(doc, new RegExp(`\\| \`${id}\` \\| ${m[1]} \\|`));
  }
});
