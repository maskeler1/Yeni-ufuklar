"use strict";

// Ekran grupları: grup değiştirmek orta alanı gerçekten değiştirir; her an
// yalnız bir grup görünür; harita kendi grubudur; haber kartı iki sekmelidir.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const GROUPS = [
  "harita",
  "ekonomi",
  "devlet",
  "ordu",
  "diplomasi",
  "arastirma",
  "kayitlar",
];

// Gerçek classList/dataset/hidden davranışı olan küçük sahte DOM.
function installFakeDom(sim) {
  sim.run(`
    (() => {
      const makeClassList = () => {
        const set = new Set();
        return {
          add: (c) => set.add(c),
          remove: (c) => set.delete(c),
          contains: (c) => set.has(c),
          toggle: (c, force) => {
            const on = force === undefined ? !set.has(c) : Boolean(force);
            if (on) set.add(c); else set.delete(c);
            return on;
          },
        };
      };
      const fake = (data) => ({
        dataset: { ...data },
        classList: makeClassList(),
        attrs: {},
        hidden: false,
        focused: false,
        setAttribute(k, v) { this.attrs[k] = String(v); },
        getAttribute(k) { return this.attrs[k] ?? null; },
        focus() { this.focused = true; },
        addEventListener() {},
      });
      const groups = ${JSON.stringify(GROUPS)};
      globalThis.__tabs = groups.map((g) => fake({ tab: g }));
      globalThis.__panels = groups.flatMap((g) => [fake({ group: g }), fake({ group: g })]);
      globalThis.__newsTabs = ["ulkem", "dunya"].map((n) => fake({ news: n }));
      globalThis.__newsPanes = ["ulkem", "dunya"].map((n) => fake({ news: n }));
      const original = document.querySelectorAll;
      document.querySelectorAll = (selector) => {
        if (selector === ".side-tab") return globalThis.__tabs;
        if (selector === ".stage [data-group]") return globalThis.__panels;
        if (selector === ".news-tab") return globalThis.__newsTabs;
        if (selector === ".news-pane") return globalThis.__newsPanes;
        return original.call(document, selector);
      };
      if (!document.body) document.body = {};
      document.body.dataset = document.body.dataset || {};
    })();
  `);
}

function visibleGroups(sim) {
  return JSON.parse(
    sim.read(
      "JSON.stringify([...new Set(globalThis.__panels.filter(p => p.classList.contains('side-visible')).map(p => p.dataset.group))])",
    ),
  );
}

test("yedi grup tanımlı, varsayılan harita", () => {
  const { sim } = createSimulation({ days: 1 });
  assert.deepEqual(
    JSON.parse(sim.read("JSON.stringify(PANEL_GROUPS)")),
    GROUPS,
  );
  assert.equal(sim.read("DEFAULT_PANEL_GROUP"), "harita");
});

test("grup değiştirmek orta alanı değiştirir: yalnız seçili grubun kartları görünür", () => {
  const { sim } = createSimulation({ days: 1 });
  installFakeDom(sim);
  for (const group of GROUPS) {
    sim.run(`setSideTab(${JSON.stringify(group)});`);
    assert.deepEqual(visibleGroups(sim), [group], `${group} açıkken`);
    assert.equal(sim.read("activeSideTab"), group);
    assert.equal(sim.read("document.body.dataset.group"), group);
    const selected = JSON.parse(
      sim.read(
        "JSON.stringify(globalThis.__tabs.map(t => [t.dataset.tab, t.getAttribute('aria-selected'), t.classList.contains('active')]))",
      ),
    );
    for (const [tab, aria, active] of selected) {
      assert.equal(aria, String(tab === group));
      assert.equal(active, tab === group);
    }
  }
});

test("aynı gruba tekrar basmak ekranı boşaltmaz; geçersiz grup haritaya döner", () => {
  const { sim } = createSimulation({ days: 1 });
  installFakeDom(sim);
  sim.run('setSideTab("ordu"); setSideTab("ordu");');
  assert.deepEqual(visibleGroups(sim), ["ordu"]);
  sim.run('setSideTab("yok");');
  assert.deepEqual(visibleGroups(sim), ["harita"]);
  sim.run("setSideTab(null);");
  assert.deepEqual(visibleGroups(sim), ["harita"]);
});

test("seçilen grup hatırlanır, bozuk kayıt yok sayılır", () => {
  const { sim } = createSimulation({ days: 1 });
  installFakeDom(sim);
  sim.run('setSideTab("diplomasi");');
  assert.equal(sim.read("readSavedPanelGroup()"), "diplomasi");
  sim.run('localStorage.setItem(PANEL_UI_KEY, "bozuk");');
  assert.equal(sim.read("readSavedPanelGroup()"), null);
});

test("haber kartı: Ülkem ve Dünya sekmeleri birbirinin yerine geçer", () => {
  const { sim } = createSimulation({ days: 1 });
  installFakeDom(sim);
  const hidden = () =>
    JSON.parse(
      sim.read(
        "JSON.stringify(globalThis.__newsPanes.map(p => [p.dataset.news, p.hidden]))",
      ),
    );
  sim.run('setNewsTab("dunya");');
  assert.deepEqual(hidden(), [
    ["ulkem", true],
    ["dunya", false],
  ]);
  sim.run('setNewsTab("ulkem");');
  assert.deepEqual(hidden(), [
    ["ulkem", false],
    ["dunya", true],
  ]);
  sim.run('setNewsTab("bozuk");');
  assert.deepEqual(hidden(), [
    ["ulkem", false],
    ["dunya", true],
  ]);
});
