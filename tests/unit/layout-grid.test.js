"use strict";

// v0.6 sade ekran düzeni: sabit üst çubuk, sol grup çubuğu, orta alan
// (seçili grup, iki sütun kart), sağ haber sütunu. Harita kendi grubudur.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "../..");
// Windows checkout CRLF getirir; çok satırlı kalıplar için LF'ye indir.
const css = fs
  .readFileSync(path.join(root, "styles.css"), "utf8")
  .replace(/\r\n/g, "\n");
const html = fs
  .readFileSync(path.join(root, "index.html"), "utf8")
  .replace(/\r\n/g, "\n");

function block(source, open) {
  const start = source.indexOf(open);
  assert.ok(start >= 0, `${open} bulunamadı`);
  let depth = 0;
  for (let i = source.indexOf("{", start); i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error("kapanmayan blok");
}

test("düzen · üç sütun: grup çubuğu + orta alan + haber sütunu", () => {
  assert.match(
    css,
    /\.dashboard \{\s*display: grid;\s*grid-template-columns: 84px minmax\(0, 1fr\) 320px;/,
  );
  assert.match(html, /<nav class="side-tabs" role="tablist"/);
  assert.match(html, /<section class="stage"/);
  assert.match(html, /<aside class="news-column"/);
  // Eski sütunlar ve kahraman başlık kalktı
  assert.doesNotMatch(html, /class="main-column"/);
  assert.doesNotMatch(html, /class="side-column"/);
  assert.doesNotMatch(html, /data-i18n="hero\.title"/);
});

test("düzen · orta alan iki sütun ve yalnız seçili grup görünür", () => {
  assert.match(
    block(css, ".stage {"),
    /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/,
  );
  assert.match(
    css,
    /\.stage > \[data-group\]:not\(\.side-visible\) \{ display: none; \}/,
  );
  // Harita yalnız kendi grubunda ve tüm satırı kaplar
  assert.match(html, /class="panel map-panel" data-group="harita"/);
  assert.match(css, /\.stage > \.map-panel,/);
  // Savaş cephesi yalnız Ordu grubunda (diğer sekmelerde görünmez)
  assert.match(
    html,
    /class="panel war-panel" data-group="ordu" id="war-panel"/,
  );
  // Her kart bir gruba bağlı: grubu olmayan kart orta alanda kalmaz
  const stage = html.slice(
    html.indexOf('<section class="stage"'),
    html.indexOf('<aside class="news-column"'),
  );
  const panels = [
    ...stage.matchAll(
      /<(section|article) role="tabpanel" class="panel ([\w-]+)"([^>]*)>/g,
    ),
  ];
  assert.ok(panels.length >= 18, `kart sayısı ${panels.length}`);
  for (const [, , cls, rest] of panels)
    assert.match(rest, /data-group="[a-z]+"/, `${cls} grubu yok`);
});

test("düzen · sabit üst çubuk: ülke, gün, duraklat, hız, 4 kaynak, tek menü", () => {
  assert.match(block(css, ".topbar {\n  position: sticky;"), /top: 0;/);
  const header = html.slice(
    html.indexOf('<header class="topbar">'),
    html.indexOf("</header>"),
  );
  for (const id of [
    "country-pill",
    "day-count",
    "pause-button",
    "speed-select",
    "money-value",
    "inflation-value",
    "food-value",
    "science-value",
    "tools-button",
  ])
    assert.match(header, new RegExp(`id="${id}"`), id);
  // Kaydet/Yükle tek yerde: menünün içinde (çift düğme yok)
  assert.equal((html.match(/id="save-button"/g) || []).length, 1);
  assert.equal((html.match(/id="load-button"/g) || []).length, 1);
  const menu = header.slice(header.indexOf('id="tools-panel"'));
  for (const id of [
    "save-button",
    "load-button",
    "new-game-button",
    "export-button",
    "import-button",
    "lang-button",
    "theme-button",
    "mute-button",
    "music-button",
  ])
    assert.match(menu, new RegExp(`id="${id}"`), `${id} menüde`);
  // Ölü ok işareti ve "Sonraki olaya atla" kalktı
  assert.doesNotMatch(html, /pill-chevron/);
  assert.doesNotMatch(html, /skip-event-button/);
});

test("düzen · sağda tek haber kartı: Ülkem / Dünya sekmeleri", () => {
  const news = html.slice(
    html.indexOf('<aside class="news-column"'),
    html.indexOf("</aside>", html.indexOf('<aside class="news-column"')),
  );
  assert.match(news, /data-news="ulkem"/);
  assert.match(news, /data-news="dunya"/);
  assert.match(news, /id="event-list"/);
  assert.match(news, /id="news-body"/);
  assert.equal((html.match(/id="event-list"/g) || []).length, 1);
});

test("düzen · vergi kartı sabit yükseklikte satırlar kullanır", () => {
  assert.match(block(css, ".tax-row { min-height"), /min-height: 58px/);
  assert.match(
    block(css, ".tax-value {\n  min-width"),
    /font-variant-numeric: tabular-nums/,
  );
  assert.match(
    block(css, ".tax-summary {\n  min-height"),
    /white-space: pre-line/,
  );
  // İki vergi ayarı tek kartta: politika seçici + oranlar
  const tax = html.slice(
    html.indexOf('class="panel tax-panel"'),
    html.indexOf("</section>", html.indexOf('class="panel tax-panel"')),
  );
  assert.match(tax, /id="tax-policy"/);
  assert.match(tax, /id="tax-list"/);
  assert.equal((html.match(/id="tax-policy"/g) || []).length, 1);
});

test("düzen · dar ekranlarda haber sütunu alta iner, telefonda gruplar yatay", () => {
  assert.match(
    block(css, "@media (max-width: 1050px)"),
    /\.news-column \{ position: static; grid-column: 2;/,
  );
  const phone = css.slice(css.indexOf("/* Telefon: gruplar yatay şerit"));
  assert.match(
    block(phone, "@media (max-width: 700px)"),
    /\.side-tabs \{ position: static; flex-direction: row;/,
  );
});
