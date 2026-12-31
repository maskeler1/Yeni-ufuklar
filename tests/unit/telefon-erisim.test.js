"use strict";

// 0.0.0-a21 — telefon dokunma ve erişilebilirlik (madde 40, 41, 42, 67, 68,
// 73; Ö41). Tarayıcı ölçümleri tests/e2e/telefon-dokunma.js ve a11y.js'te.

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadGame } = require("../helpers/simulate.js");
const { readProjectFile } = require("../helpers/source.js");

function startedGame() {
  const sim = loadGame({ seed: 7 });
  sim.run('selectedCountryId = "turkiye";');
  sim.run('elements.difficulty.value = "easy";');
  sim.run("startGame();");
  sim.run("persistGame = function () { return Promise.resolve(); };");
  return sim;
}

test("sekme çubuğu: Home ilk, End son sekme; oklar döner", () => {
  const sim = startedGame();
  const groups = sim.read("PANEL_GROUPS");
  const first = groups[0];
  const last = groups[groups.length - 1];
  const key = (k, current) =>
    sim.read(`sideTabForKey(${JSON.stringify(k)}, ${JSON.stringify(current)})`);
  assert.equal(key("Home", groups[3]), first);
  assert.equal(key("End", groups[3]), last);
  assert.equal(key("ArrowRight", first), groups[1]);
  assert.equal(key("ArrowDown", last), first);
  assert.equal(key("ArrowLeft", first), last);
  assert.equal(key("ArrowUp", groups[2]), groups[1]);
  assert.equal(key("Enter", first), null);
  assert.equal(key("a", first), null);
});

test("bölge haritasında erişilebilir ad görünen yazıyı içeriyor", () => {
  const sim = startedGame();
  sim.run("renderRegionMap();");
  const html = sim.read('document.getElementById("region-map").innerHTML');
  const zones = [
    ...html.matchAll(
      /<g [^>]*aria-label="([^"]+)"[^>]*>.*?<text[^>]*>([^<]+)<\/text>/g,
    ),
  ];
  assert.ok(zones.length >= 3, html.slice(0, 200));
  for (const [, label, text] of zones)
    assert.ok(label.includes(text), `${label} / ${text}`);
});

test("öğretici şeridi kendi kapsayıcısını değil açılan içeriği gösteriyor", () => {
  const html = readProjectFile("index.html");
  const strip = html.match(/id="tut-strip"[^>]*aria-controls="([^"]+)"/);
  assert.ok(strip, "tut-strip aria-controls yok");
  const ids = strip[1].split(/\s+/);
  assert.ok(!ids.includes("tutorial-panel"));
  for (const id of ids) assert.match(html, new RegExp(`id="${id}"`));
});

test("klavyeyle kaydırılan listeler odaklanabiliyor", () => {
  const html = readProjectFile("index.html");
  assert.match(html, /id="alerts-list"[^>]*tabindex="0"/);
  assert.match(html, /id="news-pane-ulkem"[^>]*tabindex="0"/);
  assert.match(html, /id="news-pane-dunya"[^>]*tabindex="0"/);
});

test("ürün tablosundaki otomatik kutusu etiketle 44 px hedef alıyor", () => {
  const render = readProjectFile("src/app/render.js");
  assert.match(
    render,
    /<label class="goods-auto-hit"><input type="checkbox" class="goods-auto"/,
  );
  const css = readProjectFile("styles.css");
  assert.match(css, /\.goods-auto-hit\s*\{[^}]*min-height:\s*44px/);
});

test("başlık telefonda da ekran okuyucuya açık; olay başlığı açıklamadan büyük", () => {
  const css = readProjectFile("styles.css");
  // 700 px altındaki `.brand { display: none }` görünmez başlığı silmesin.
  assert.match(
    css,
    /\.topbar h1\.brand\.visually-hidden\s*\{\s*display:\s*block;?\s*\}/,
  );
  const size = (sel) => {
    const re = new RegExp(
      `${sel.replace(/[.*]/g, "\\$&")}\\s*\\{[^}]*font-size:\\s*(\\d+)px`,
      "g",
    );
    const all = [...css.matchAll(re)].map((m) => Number(m[1]));
    return all[all.length - 1];
  };
  assert.ok(size(".event-choice strong") > size(".event-choice small"));
  assert.ok(size(".option-copy strong") > size(".option-copy small"));
  assert.ok(size(".event-choice strong") >= 11);
});

test("bölge uzmanlığı ve oyuncu satırı tanımsız --accent yerine --mint kullanıyor", () => {
  const css = readProjectFile("styles.css");
  assert.doesNotMatch(css, /--accent\s*:/);
  assert.match(
    css,
    /\.region-card \.region-specialty,\s*\.compare-table tr\.is-player th\s*\{\s*color:\s*var\(--mint\);?\s*\}/,
  );
});
