"use strict";

// 0.0.0-a7 — görünür telefon ve arayüz hataları (madde 34–39; Ö36–Ö38).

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

test("istikrar ekranda tam sayı yazılır (TR ve EN)", () => {
  const sim = startedGame();
  sim.run("state.stability = 81.39999999999988; render();");
  assert.equal(sim.read("elements.stability.textContent"), "%81");
  sim.run('globalThis.YeniUfuklarData.i18n.setLang("en"); render();');
  assert.equal(sim.read("elements.stability.textContent"), "81%");
  sim.run("state.stability = 57.99999999999985; render();");
  assert.equal(sim.read("elements.stability.textContent"), "58%");
});

test("pencere açıkken bildirim pencerenin alt çubuğuna tek satır olarak yazılır", () => {
  const sim = startedGame();
  const out = JSON.parse(
    sim.run(`(() => {
      const added = [];
      const footer = { prepend(el) { added.push(el); }, scrollIntoView() {} };
      const dlg = {
        matches: () => true,
        querySelectorAll: (s) => (s === ".setup-footer" ? [footer] : []),
        addEventListener() {},
        firstElementChild: null,
      };
      const orig = document.querySelectorAll;
      document.querySelectorAll = (s) => (s === "dialog[open]" ? [dlg] : []);
      showToast("Onay metni", true);
      document.querySelectorAll = orig;
      showToast("Sayfada");
      removeDialogToast();
      return JSON.stringify({
        n: added.length,
        text: added[0]?.textContent,
        cls: added[0]?.className,
        role: added[0]?.attributes?.role,
        toast: elements.toast.textContent,
      });
    })()`),
  );
  assert.equal(out.n, 1);
  assert.equal(out.text, "Onay metni");
  assert.match(out.cls, /dialog-toast/);
  assert.match(out.cls, /error/);
  assert.equal(out.role, "alert");
  // Sayfadaki kutu da son metni taşır (testler ve pencere kapanınca).
  assert.equal(out.toast, "Sayfada");
});

test("teslimin ilk basışı düğmeyi 'Emin misin?' yapar, ikinci basış teslim eder", () => {
  const sim = startedGame();
  sim.run(
    'globalThis.YeniUfuklarData.war.declareWar(state, "almanya", Math.random, state.day, { approved: true });',
  );
  const warId = sim.read("state.wars.find((w) => w.phase !== 'ended').id");
  assert.equal(sim.run(`surrenderWar(${JSON.stringify(warId)})`), false);
  const btn = 'document.getElementById("peace-surrender")';
  assert.equal(sim.read(`${btn}.dataset.i18n`), "war.confirmAgain");
  assert.match(sim.read(`${btn}.textContent`), /Emin misin/);
  assert.equal(sim.run(`surrenderWar(${JSON.stringify(warId)})`), true);
  assert.equal(sim.read(`${btn}.dataset.i18n`), "war.surrenderBtn");
  assert.equal(sim.read("state.wars.some((w) => w.phase !== 'ended')"), false);
});

test("diplomasi kartının bedel satırı yapılmamış işleri yerel parayla yazar", () => {
  const sim = startedGame();
  const line = sim.read(
    "dipCostLine({ pact: false, alliance: false, relation: 40 })",
  );
  assert.match(line, /^Bedel: Pakt /);
  assert.match(line, /İttifak/);
  assert.ok(
    line.includes(sim.read("formatMoney(price(100), { short: true })")),
  );
  const done = sim.read("dipCostLine({ pact: true, alliance: true })");
  assert.doesNotMatch(done, /Pakt|İttifak/);
  assert.match(done, /Büyükelçi/);
  sim.run('globalThis.YeniUfuklarData.i18n.setLang("en");');
  assert.match(
    sim.read("dipCostLine({ pact: false })"),
    /^Cost: Pakt .*Alliance/,
  );
});

test("koyu temada pasif ana düğme kuralı kimlik özgüllüğünü taşır", () => {
  const css = readProjectFile("styles.css");
  assert.match(
    css,
    /:root:not\(\[data-theme="light"\]\)\s*:is\(\.start-button,\s*#tax-apply\):disabled\s*\{[^}]*background:\s*var\(--surface-2\)/,
  );
});

test("katlanan kart başlıkları metni span[data-i18n] içinde taşır", () => {
  const html = readProjectFile("index.html");
  assert.match(
    html,
    /<h2 id="society-title" class="society-title"><span data-i18n="soc.title">/,
  );
  // Doğrudan başlığı h2 olan sekme kartlarında h2'nin kendisi data-i18n
  // taşımamalı: i18n.apply() textContent yazınca aç/kapat düğmesi silinir.
  const direct = [
    ...html.matchAll(
      /<section role="tabpanel" class="panel[^"]*"[^>]*>\s*<h2[^>]*data-i18n=/g,
    ),
  ];
  assert.equal(direct.length, 0, direct.map((m) => m[0]).join("\n"));
});

test("geniş tablolar kaydırma kabında", () => {
  const css = readProjectFile("styles.css");
  assert.match(
    css,
    /\.table-scroll,\s*\.compare-body\s*\{[^}]*overflow-x:\s*auto/,
  );
  const render = readProjectFile("src/app/render.js");
  const actions = readProjectFile("src/app/actions.js");
  assert.match(
    render,
    /<div class="table-scroll"><table class="goods-table yearbook-table">/,
  );
  assert.match(
    actions,
    /<div class="table-scroll"><table class="result-years">/,
  );
  assert.match(
    readProjectFile("index.html"),
    /class="compare-body" id="compare-body"/,
  );
});
