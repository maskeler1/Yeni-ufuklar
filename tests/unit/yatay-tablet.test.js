"use strict";

// 0.93.0 — Aşama 22: yatay telefon, tablet ve Tauri kabuğu (madde 86,
// 97, 98; Ö40, Ö53, Ö56). Tarayıcı ölçümleri tests/e2e/yatay-tablet.js'te.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { readProjectFile } = require("../helpers/source.js");

function loadBackButton() {
  const context = vm.createContext({});
  vm.runInContext(readProjectFile("src/core/back-button.js"), context, {
    filename: "src/core/back-button.js",
  });
  return context.YeniUfuklarData.backButton;
}

// Tarayıcı geçmişinin küçük bir benzeri: pushState kayıt ekler, back()
// bir kaydı geri alır ve popstate olayını (eşzamansız yerine hemen) yollar.
function fakeWindow() {
  const listeners = [];
  const entries = [{ state: null }];
  const win = {
    history: {
      get state() {
        return entries[entries.length - 1].state;
      },
      get length() {
        return entries.length;
      },
      pushState(state) {
        entries.push({ state });
      },
      back() {
        if (entries.length > 1) entries.pop();
        for (const fn of listeners) fn({ state: win.history.state });
      },
    },
    addEventListener(type, fn) {
      if (type === "popstate") listeners.push(fn);
    },
  };
  return win;
}

function layer(kind, closes = true, list) {
  const item = {
    kind,
    dismiss: () => {
      if (!closes) return false;
      list.splice(list.indexOf(item), 1);
      return true;
    },
  };
  return item;
}

test("geri tuşu kararı: en üstteki katman kapanır, altta kalan varsa yeniden kurulur", () => {
  const BB = loadBackButton();
  assert.deepEqual({ ...BB.handleBack([]) }, { closed: null, rearm: false });
  const list = [];
  list.push(layer("menu", true, list), layer("envoy-dialog", true, list));
  const r = BB.handleBack(list);
  assert.equal(r.closed, "envoy-dialog");
  assert.equal(r.rearm, true);
  assert.equal(list.length, 1);
  const r2 = BB.handleBack(list);
  assert.equal(r2.closed, "menu");
  assert.equal(r2.rearm, false);
  // Zorunlu pencere (cancel engellendi): açık kalır, kayıt yeniden kurulur.
  const must = [];
  must.push(layer("event-dialog", false, must));
  const r3 = BB.handleBack(must);
  assert.equal(r3.closed, null);
  assert.equal(r3.rearm, true);
});

test("geri tuşu: pencere açılınca tek kayıt eklenir, geri tuşu pencereyi kapatır", () => {
  const BB = loadBackButton();
  const win = fakeWindow();
  const layers = [];
  const bb = BB.create({ win, getLayers: () => layers });
  bb.sync();
  assert.equal(win.history.length, 1, "katman yokken geçmişe dokunulmaz");
  layers.push(layer("aid-dialog", true, layers));
  bb.sync();
  bb.sync();
  assert.equal(win.history.length, 2, "aynı katman için tek kayıt");
  assert.equal(win.history.state[BB.STATE_KEY], true);
  win.history.back(); // Android geri tuşu
  assert.equal(layers.length, 0, "pencere kapandı");
  bb.sync();
  assert.equal(win.history.length, 1);
  assert.equal(bb.isArmed(), false);
});

test("geri tuşu: pencere düğmeyle kapanınca eklenen kayıt sessizce geri alınır", () => {
  const BB = loadBackButton();
  const win = fakeWindow();
  const layers = [];
  const bb = BB.create({ win, getLayers: () => layers });
  let closedByBack = 0;
  const item = {
    kind: "profile-dialog",
    dismiss: () => {
      closedByBack += 1;
      return true;
    },
  };
  layers.push(item);
  bb.sync();
  assert.equal(win.history.length, 2);
  layers.length = 0; // "Kapat" düğmesi
  bb.sync();
  assert.equal(win.history.length, 1, "kayıt geri alındı");
  assert.equal(closedByBack, 0, "geri alma bir pencereyi kapatmaz");
  // Sonraki pencere yine tek kayıtla çalışır.
  layers.push(item);
  bb.sync();
  assert.equal(win.history.length, 2);
});

test("geri tuşu: kapanmayan pencerede kayıt yeniden kurulur (uygulamadan çıkmaz)", () => {
  const BB = loadBackButton();
  const win = fakeWindow();
  const layers = [];
  const bb = BB.create({ win, getLayers: () => layers });
  layers.push(layer("event-dialog", false, layers));
  bb.sync();
  win.history.back();
  assert.equal(layers.length, 1);
  assert.equal(win.history.length, 2, "geri tuşu tekrar yakalanır");
  assert.equal(bb.isArmed(), true);
});

test("geri tuşu: geçmiş yoksa (pushState yok) sessiz kalır", () => {
  const BB = loadBackButton();
  const layers = [{ kind: "x", dismiss: () => true }];
  const bb = BB.create({ win: {}, getLayers: () => layers });
  assert.doesNotThrow(() => bb.sync());
  assert.equal(bb.isArmed(), false);
});

test("oyun kodu: geri tuşu pencere ve Menü katmanlarını kullanır; kurulum oyun yokken sayılmaz", () => {
  const actions = readProjectFile("src/app/actions.js");
  assert.match(actions, /function openBackLayers\(\)/);
  assert.match(actions, /dialog === elements\.setup && !state/);
  assert.match(actions, /new Event\("cancel", \{ cancelable: true \}\)/);
  assert.match(actions, /backButton\?\.create\(/);
  const html = readProjectFile("index.html");
  const order = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(
    order.indexOf("src/core/back-button.js") <
      order.indexOf("src/app/actions.js"),
  );
  assert.match(readProjectFile("service-worker.js"), /back-button\.js/);
});

test("madde 97: viewport-fit=cover ve üst çubukta güvenli alan", () => {
  const html = readProjectFile("index.html");
  assert.match(
    html,
    /<meta name="viewport" content="[^"]*viewport-fit=cover[^"]*">/,
  );
  const css = readProjectFile("styles.css");
  assert.match(css, /\.topbar\s*\{[^}]*env\(safe-area-inset-top/);
});

test("madde 86 / Ö53: dokunmatik 44 px ve yatay telefon düzeni", () => {
  const css = readProjectFile("styles.css");
  const coarse = css.indexOf("@media (pointer: coarse) {");
  assert.ok(coarse > 0, "pointer: coarse bloğu var");
  assert.match(
    css.slice(coarse, coarse + 1500),
    /min-height:\s*44px\s*!important/,
  );
  assert.match(
    css,
    /@media \(orientation: landscape\) and \(max-height: 500px\)/,
  );
  assert.match(
    css,
    /@media \(max-width: 700px\) and \(orientation: landscape\) and \(max-height: 500px\)/,
  );
});

test("madde 98: dışa aktarma bildirimi kayıt koduna yönlendirir (TR ve EN)", () => {
  // Windows'ta depo CRLF ile açılır; işlev sonu "\n}\n" ile bulunur.
  const actions = readProjectFile("src/app/actions.js").replace(/\r\n/g, "\n");
  const fn = actions.slice(actions.indexOf("function exportGame()"));
  const body = fn.slice(0, fn.indexOf("\n}\n"));
  assert.match(body, /i18n\.t\("save\.exported"\)/);
  assert.doesNotMatch(body, /\n\s*URL\.revokeObjectURL\(url\);/);
  const context = vm.createContext({});
  vm.runInContext(readProjectFile("src/core/i18n.js"), context);
  const { DICT } = context.YeniUfuklarData.i18n;
  const tr = DICT.tr["save.exported"];
  const en = DICT.en["save.exported"];
  assert.match(tr, /Kayıt kodunu al/);
  assert.match(en, /Get save code/);
  assert.notEqual(tr, en);
});

test("Ö56: Tauri duman testi oyun kodu PR'larında koşar", () => {
  const yml = readProjectFile(".github/workflows/tauri.yml");
  const pr = yml.slice(
    yml.indexOf("pull_request:"),
    yml.indexOf("workflow_dispatch:"),
  );
  for (const p of [
    '"src/**"',
    '"index.html"',
    '"styles.css"',
    '"src-tauri/**"',
  ])
    assert.ok(pr.includes(p), `PR yolu: ${p}`);
  assert.match(yml, /NOVA_SMOKE=1/);
  assert.match(yml, /xvfb-run/);
  assert.match(yml, /grep -q "NOVA_SMOKE_OK"/);
  const rs = fs.readFileSync(
    path.join(__dirname, "../../src-tauri/src/lib.rs"),
    "utf8",
  );
  assert.match(rs, /std::env::var_os\("NOVA_SMOKE"\)/);
  assert.match(rs, /setup-dialog/);
  assert.match(rs, /NOVA_SMOKE_OK/);
});
