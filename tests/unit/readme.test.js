"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "../..");
const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");

test("madde11 · README eski hız/iddia bilgilerini taşımıyor", () => {
  const stale = [
    "`1`/`2`/`3` → 1×/2×/4×", //3 tuşunun hız seçtiği yanlış iddiası
    "Hız seçeneği 2× veya 4× olduğunda", //3×/4× unutulmuş
    "hız seçimi kadar (1×/2×/4×)", // kademe listesi eksik
    "Yuva seçiciden", // yuva seçicisi kaldırıldı
    '"version": 2', // kayıt biçimi v3
  ];
  for (const text of stale) {
    assert.equal(readme.includes(text), false, `eski metin duruyor: ${text}`);
  }
});

test("madde11 · README hız kademelerini gerçek hâliyle yazıyor", () => {
  assert.match(readme, /1× ?\/ ?2× ?\/ ?3× ?\/ ?4×|1×\/2×\/3×\/4×/);
  assert.match(readme, /3× ve 4× yalnız hız seçiciden/);
  assert.match(readme, /`3` tuşu hız seçmez/);
});

test("madde11 · README klavye kısayollarını gerçek hâliyle yazıyor", () => {
  assert.match(readme, /`Boşluk` duraklat/);
  assert.match(readme, /`S` kaydet/);
  assert.match(readme, /`L` yükle/);
  assert.match(readme, /`Shift\+1`…`Shift\+6`/);
  assert.match(readme, /`ESC` da kapatır/);
  assert.match(readme, /Sonraki olaya atla/);
});

test("madde11 · README yeni arayüzü ve kayıt yollarını anlatıyor", () => {
  assert.match(readme, /Kayıt kodunu al/);
  assert.match(readme, /Koddan yükle/);
  assert.match(readme, /sunucu tarafı kayıt yoktur/i);
  assert.match(readme, /dikey simge çubuğunda altı grup/);
  assert.match(readme, /hiçbir genişlikte boş hücre kalmaz/);
});

test("madde11 · README içerik sayfalarının gerçek sayısıyla uyumlu", () => {
  assert.match(readme, /32 rastgele olay/);
  assert.match(readme, /12 araştırma/);
  assert.match(readme, /6 yatırım türü/);
  assert.match(readme, /eksik bilim\/hazine sayısını/);
});
