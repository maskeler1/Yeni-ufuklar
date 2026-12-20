"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

// Bilinen gerçek kişi adları — bunlardan hiçbiri içerikte kalmamalı.
const REAL_NAMES = [
  "Recep Tayyip Erdoğan",
  "Donald Trump",
  "Keir Starmer",
  "Emmanuel Macron",
  "Frank-Walter Steinmeier",
  "Vladimir Putin",
  "Xi Jinping",
  "Droupadi Murmu",
  "Asif Ali Zardari",
  "Bola Tinubu",
  "Prabowo Subianto",
  "Shigeru Ishiba",
  "Olaf Scholz",
  "Pedro Sánchez",
  "Giorgia Meloni",
  "Narendra Modi",
  "Luiz Inácio Lula da Silva",
  "Claudia Sheinbaum",
  "Anthony Albanese",
  "Mark Carney",
  "Mahmoud Abbas",
  "Abdel Fattah el-Sisi",
  "Mohammed bin Salman",
  "Ali Khamenei",
  "Nicolás Maduro",
  "Bashar al-Assad",
  "Kim Jong-un",
  "Fumio Kishida",
  "Yoon Suk-yeol",
  "Lee Jae-myung",
];

const worldJs = read("src/data/world.js");
const governed = JSON.parse(read("tools/data/govern.json"));
const curated = read("tools/curated.mjs");

test("madde9 · ülke yönetim/leader verisi koddan ayrı bir veri dosyasında", () => {
  assert.equal(typeof governed, "object");
  const entries = Object.entries(governed);
  assert.equal(entries.length, 104, "GOVERN kayıt sayısı");
  for (const [iso, value] of entries) {
    assert.ok(Array.isArray(value) && value.length === 2, iso);
    assert.ok(value[0].length > 0, `${iso} yönetim metni`);
    assert.ok(value[1].length > 0, `${iso} lider metni`);
  }
  const leaders = entries.map(([, value]) => value[1]);
  assert.equal(
    new Set(leaders).size,
    leaders.length,
    "kurgusal liderler benzersiz",
  );
  // curated.mjs artık kendi içinde ülke tablosu tutmuyor
  assert.equal(
    /export const GOVERN = \{/.test(curated),
    false,
    "satır içi GOVERN yok",
  );
  assert.match(curated, /data\/govern\.json/);
});

test("madde9 · gerçek kişi adları hiçbir yerde kalmadı", () => {
  const sources = {
    "tools/data/govern.json": JSON.stringify(governed),
    "src/data/world.js": worldJs,
    "tools/curated.mjs": curated,
  };
  for (const [file, text] of Object.entries(sources)) {
    for (const name of REAL_NAMES) {
      assert.equal(
        text.includes(name),
        false,
        `${file} içinde gerçek isim: ${name}`,
      );
    }
  }
});

test("madde9 · dünya kartındaki167 ülkenin tamamında kurgusal lider var", () => {
  const leaders = [...worldJs.matchAll(/"leader":"([^"]*)"/g)].map((m) => m[1]);
  assert.equal(leaders.length, 167, "lider sayısı");
  assert.equal(
    leaders.every((l) => l && l.trim().length > 0),
    true,
    "boş lider yok",
  );
  // Kalan ülkeler `REGION_DEFAULT_GOVERN` unvanları kullanır (gerçek kişi değil).
  const titled =
    /Cumhurbaşkanlığı|Başbakanlık|Devlet Başkanlığı|Federal Konsey/.test(
      leaders.join(" "),
    );
  assert.equal(titled, true, "kalan ülkeler unvan kullanır");
});
