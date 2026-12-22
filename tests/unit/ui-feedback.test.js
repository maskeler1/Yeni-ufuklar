"use strict";

// v0.7 — Yeni görünüm: kaynak değişim işareti, sol menü rozetleri ve
// katmanlı renk düzeni için birim testleri.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

function loadFeedback() {
  const context = { globalThis: {} };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(read("src/core/ui-feedback.js"), context);
  return context.YeniUfuklarData.uiFeedback;
}

test("ui-feedback · değişim yönü artış, düşüş ve değişmeme", () => {
  const fb = loadFeedback();
  assert.equal(fb.changeDirection(100, 120), "up");
  assert.equal(fb.changeDirection(120, 100), "down");
  assert.equal(fb.changeDirection(100, 100), null);
  assert.equal(fb.changeDirection(100, 100 + 1e-9), null);
  assert.equal(fb.changeDirection(undefined, 5), null);
  assert.equal(fb.changeDirection(5, Number.NaN), null);
});

test("ui-feedback · rozet metni 0'da boş, 10 ve üstünde 9+", () => {
  const fb = loadFeedback();
  assert.equal(fb.badgeText(0), "");
  assert.equal(fb.badgeText(-3), "");
  assert.equal(fb.badgeText("x"), "");
  assert.equal(fb.badgeText(1), "1");
  assert.equal(fb.badgeText(9), "9");
  assert.equal(fb.badgeText(10), "9+");
  assert.equal(fb.badgeText(250), "9+");
});

test("ui-feedback · bekleyen kararlar ve görülmemiş uyarılar sayılır", () => {
  const fb = loadFeedback();
  const counts = (...args) => ({ ...fb.tabCounts(...args) });
  assert.deepEqual(counts(null, 0, 0), { devlet: 0, kayitlar: 0 });
  assert.deepEqual(counts({ pendingDecisions: [{}, {}] }, 5, 2), {
    devlet: 2,
    kayitlar: 3,
  });
  // Görülen sayı toplamdan büyükse (geçmiş silindi) eksiye düşmez.
  assert.deepEqual(counts({}, 1, 4), { devlet: 0, kayitlar: 0 });
});

test("görünüm · sol menü simgeleri çizgi SVG, sekme adı metni temiz", () => {
  const html = read("index.html");
  const tabs = html.match(/<button class="side-tab[^]*?<\/button>/g) || [];
  assert.equal(tabs.length, 7);
  for (const tab of tabs) {
    assert.match(tab, /<span class="side-tab-icon" aria-hidden="true"><svg /);
    // Simge metin taşımaz: textContent yalnız grup adıdır.
    const text = tab.replace(/<[^>]+>/g, "").trim();
    assert.match(text, /^[A-Za-zÇĞİÖŞÜçğıöşü]+$/);
  }
  assert.match(html, /src="src\/core\/ui-feedback\.js"/);
  assert.match(read("service-worker.js"), /"\.\/src\/core\/ui-feedback\.js"/);
});

test("görünüm · katmanlı yüzeyler ve altın yalnız önemli yerde", () => {
  const css = read("styles.css");
  for (const token of ["--surface-1", "--surface-2", "--surface-3", "--gold"])
    assert.match(css, new RegExp(`${token}: #`));
  // Eski altın vurgu (255, 200, 87) artık kullanılmıyor.
  assert.doesNotMatch(css, /rgba\(255, 200, 87,/);
  // Altın kullanılan yerler: hazine, ana düğme, seçili sekme simgesi, oyuncu ülkesi.
  assert.match(
    css,
    /\.money-card \.resource-value \{ color: var\(--gold-text\); \}/,
  );
  assert.match(
    css,
    /:is\(\.start-button, #tax-apply\) \{[^}]*background: var\(--gold\);/,
  );
  assert.match(
    css,
    /\.side-tab\.active \.side-tab-icon \{ color: var\(--gold\); \}/,
  );
  assert.match(css, /\.wc\.home \{ fill: var\(--gold\);/);
  // Rozet sayısı CSS ile çizilir (sekme metni değişmez).
  assert.match(
    css,
    /\.side-tab\[data-count\]::after \{[^}]*content: attr\(data-count\);/,
  );
});

test("görünüm · 7–9 px yazı kalmadı, geri bildirim hareket azaltmada kapalı", () => {
  const css = read("styles.css");
  assert.doesNotMatch(css, /font-size: [6-9]px/);
  const reduced = css.slice(
    css.lastIndexOf("@media (prefers-reduced-motion: reduce)"),
  );
  assert.match(reduced, /\.top-resource\.bump-up/);
  assert.match(reduced, /\.project-card\.just-bought/);
  assert.match(reduced, /animation: none;/);
  assert.match(
    css,
    /@media \(min-width: 1281px\) \{\s*\.dashboard \{ grid-template-columns: 196px minmax\(0, 1fr\) 320px; \}/,
  );
});

test("ui-feedback · 0.20.0: başka ülkelerin yardım istekleri Devlet'e sayılır", () => {
  const fb = loadFeedback();
  const counts = fb.tabCounts(
    { pendingDecisions: [], society: { requests: [{}, {}] } },
    0,
    0,
  );
  assert.equal(counts.devlet, 2);
});
