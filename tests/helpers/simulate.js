"use strict";

// Başsız (headless) oyun simülasyonu — denge testleri için.
// Tarayıcı DOM'unu ince bir stub ile taklit eder, gerçek oyun kodunu
// (data + core + app) Node vm içinde yükler ve günleri stratejiyle oynar.

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");

const SCRIPTS = [
  "src/data/countries.js",
  "src/data/world.js",
  "src/data/leader-names.js",
  "src/data/projects.js",
  "src/data/research.js",
  "src/data/regions.js",
  "src/data/random-events.js",
  "src/data/achievements.js",
  "src/core/game-config.js",
  "src/core/rival-ai.js",
  "src/core/history.js",
  "src/core/achievements.js",
  "src/core/shortcuts.js",
  "src/core/advisor.js",
  "src/core/sfx.js",
  "src/core/war.js",
  "src/core/diplomacy.js",
  "src/core/faith.js",
  "src/core/unrest.js",
  "src/core/disaster.js",
  "src/core/daily.js",
  "src/core/resource-trade.js",
  "src/core/markets.js",
  "src/core/central-bank.js",
  "src/core/goods.js",
  "src/core/seasons.js",
  "src/core/mines.js",
  "src/core/army.js",
  "src/core/society.js",
  "src/core/council.js",
  "src/core/yearbook.js",
  "src/core/postmortem.js",
  "src/core/politics.js",
  "src/core/stories.js",
  "src/core/leaders.js",
  "src/core/trade-deals.js",
  "src/core/congress.js",
  "src/core/goals.js",
  "src/core/ambitions.js",
  "src/core/quests.js",
  "src/core/summits.js",
  "src/core/rival-wars.js",
  "src/core/ai-goals.js",
  "src/core/news.js",
  "src/core/chronicle.js",
  "src/core/alerts.js",
  "src/core/espionage.js",
  "src/core/factions.js",
  "src/core/taxes.js",
  "src/core/laws.js",
  "src/core/return-decisions.js",
  "src/core/ministers.js",
  "src/core/routes.js",
  "src/core/crises.js",
  "src/core/world-economy.js",
  "src/core/currency.js",
  "src/core/world-military.js",
  "src/core/save-validation.js",
  "src/core/save-integrity.js",
  "src/core/save-code.js",
  "src/core/theme.js",
  "src/core/tutorial.js",
  "src/core/records.js",
  "src/core/scenarios.js",
  "src/core/telemetry.js",
  "src/core/i18n.js",
  "src/app/core.js",
  "src/app/worldmap.js",
  "src/app/render.js",
  "src/app/actions.js",
];

function makeEl(tag) {
  const el = {
    tagName: String(tag || "div").toUpperCase(),
    id: "",
    textContent: "",
    innerHTML: "",
    value: "",
    hidden: false,
    disabled: false,
    open: false,
    checked: false,
    type: "",
    name: "",
    placeholder: "",
    options: [],
    selectedIndex: 0,
    style: {},
    dataset: {},
    attributes: {},
    children: [],
    childNodes: [],
    classList: {
      add() {},
      remove() {},
      toggle() {},
      contains() {
        return false;
      },
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    prepend() {},
    append() {},
    removeChild(child) {
      return child;
    },
    remove() {},
    insertBefore(child) {
      return child;
    },
    replaceChildren() {},
    setAttribute(key, value) {
      this.attributes[key] = value;
    },
    getAttribute(key) {
      return key in this.attributes ? this.attributes[key] : null;
    },
    removeAttribute(key) {
      delete this.attributes[key];
    },
    hasAttribute(key) {
      return key in this.attributes;
    },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return true;
    },
    querySelector() {
      return makeEl("div");
    },
    querySelectorAll() {
      return [];
    },
    getElementsByTagName() {
      return [];
    },
    getElementsByClassName() {
      return [];
    },
    closest() {
      return null;
    },
    contains() {
      return false;
    },
    cloneNode() {
      return makeEl(this.tagName);
    },
    focus() {},
    blur() {},
    click() {},
    scrollIntoView() {},
    setSelectionRange() {},
    reportValidity() {
      return true;
    },
    checkValidity() {
      return true;
    },
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
    insertAdjacentHTML() {},
    insertAdjacentElement() {},
    insertAdjacentText() {},
    animate() {
      return { finished: Promise.resolve(), cancel() {} };
    },
    getBoundingClientRect() {
      return {
        x: 0,
        y: 0,
        top: 0,
        left: 0,
        right: 100,
        bottom: 40,
        width: 100,
        height: 40,
      };
    },
  };
  Object.defineProperty(el, "firstChild", { get: () => null });
  Object.defineProperty(el, "lastChild", { get: () => null });
  Object.defineProperty(el, "parentNode", { get: () => null });
  Object.defineProperty(el, "nextSibling", { get: () => null });
  return el;
}

function makeCallableEl(name) {
  const el = makeEl(name);
  const fn = function () {
    return makeEl(name);
  };
  return new Proxy(fn, {
    get(target, key) {
      if (key in target) return target[key];
      if (key in el) return el[key];
      return undefined;
    },
    set(target, key, value) {
      if (key in el) {
        el[key] = value;
        return true;
      }
      target[key] = value;
      return true;
    },
    apply() {
      return makeEl(name);
    },
  });
}

function createDocumentStub() {
  const registry = new Map();
  const base = {
    querySelector(selector) {
      if (!registry.has(selector)) registry.set(selector, makeEl("div"));
      return registry.get(selector);
    },
    querySelectorAll() {
      return [];
    },
    getElementById(id) {
      return this.querySelector(`#${id}`);
    },
    createElement(tag) {
      return makeEl(tag);
    },
    createElementNS(_ns, tag) {
      return makeEl(tag);
    },
    createDocumentFragment() {
      return makeEl("#fragment");
    },
    createTextNode(text) {
      const node = makeEl("#text");
      node.textContent = text;
      return node;
    },
    importNode(node) {
      return node;
    },
    addEventListener() {},
    removeEventListener() {},
    body: makeEl("body"),
    head: makeEl("head"),
    documentElement: makeEl("html"),
    hidden: false,
    visibilityState: "visible",
    title: "NOVA",
  };
  return new Proxy(base, {
    get(target, key) {
      if (key in target) return target[key];
      if (typeof key === "string") {
        target[key] = makeCallableEl(key);
        return target[key];
      }
      return undefined;
    },
  });
}

function makeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => void map.set(key, String(value)),
    removeItem: (key) => void map.delete(key),
    clear: () => map.clear(),
    key: (index) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
    _dump: () => Object.fromEntries(map),
  };
}

// Deterministik RNG: aynı tohum → aynı oyun. Simülasyon testleri tekrar
// edilebilir olmalı (aksi halde olay rastgeleliği skoru100'lerce puan oynatıyor).
function mulberry32(seed) {
  let value = seed >>> 0;
  return function random() {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function loadGame(options = {}) {
  const { seed = 20261212 } = options;
  const documentStub = createDocumentStub();
  const localStorage = makeStorage();
  const MathShim = Object.create(Math);
  MathShim.random = mulberry32(seed);
  const ctx = {
    console,
    Math: MathShim,
    document: documentStub,
    localStorage,
    setTimeout,
    clearTimeout,
    // Simülasyon olay döngüsünü canlı tutmamalı:
    setInterval: () => 0,
    clearInterval: () => {},
    performance: { now: () => Date.now() },
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
    cancelAnimationFrame: () => {},
    navigator: { userAgent: "node", language: "tr", languages: ["tr"] },
    location: { href: "http://localhost/index.html", reload() {} },
    matchMedia: () => ({
      matches: true,
      addEventListener() {},
      addListener() {},
    }),
    Audio: function Audio() {
      return { play() {}, pause() {}, load() {}, addEventListener() {} };
    },
    Option: function Option(text, value) {
      const el = makeEl("option");
      el.text = text ?? "";
      el.value = value ?? "";
      return el;
    },
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    crypto: {
      getRandomValues: (array) => {
        for (let i = 0; i < array.length; i += 1) {
          array[i] = Math.floor(Math.random() * 256);
        }
        return array;
      },
    },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return true;
    },
    innerWidth: 1440,
    innerHeight: 960,
    scrollX: 0,
    scrollY: 0,
    alert() {},
    confirm() {
      return false;
    },
    prompt() {
      return null;
    },
    fetch: () => Promise.reject(new Error("no network")),
    URL,
    Blob: function Blob() {},
    FileReader: function FileReader() {},
    queueMicrotask,
    structuredClone,
    HTMLElement: function HTMLElement() {},
    Node: function Node() {},
  };
  ctx.window = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);

  for (const file of SCRIPTS) {
    const code = fs.readFileSync(path.join(root, file), "utf8");
    vm.runInContext(code, ctx, { filename: file });
  }

  const run = (code) => vm.runInContext(code, ctx);
  // Arayüzde zorluk seçicisinin varsayılanı "normal"; başsız örnekte seçici
  // boş kalınca startGame fırlatıyordu.
  run('if (!elements.difficulty.value) elements.difficulty.value = "normal";');
  return {
    ctx,
    run,
    localStorage,
    document: documentStub,
    // Sözdizimi yardımcıları — testlerin kısa yazması için
    evaluate: run,
    read: (expr) => run(expr),
    call: (fn, ...args) =>
      run(`${fn}(${args.map((a) => JSON.stringify(a)).join(",")})`),
  };
}

// İyi oyuncunun kabinesi (bakan ataması ve öneri kararı).
function cabinet(sim) {
  sim.run(`(() => {
    const M = globalThis.YeniUfuklarData.ministers;
    if (!M || !state || state.ended) return;
    for (const m of M.MINISTRIES) {
      if (M.ministerOf(state, m.id)) continue;
      const best = M.candidatesFor(state, m.id)
        .slice()
        .sort((a, b) => M.fitScore(b, m.id) - M.fitScore(a, m.id))[0];
      if (best) M.appoint(state, m.id, best.id);
    }
    for (const p of M.pendingProposals(state)) {
      const cost = Number(p.cost) || 0;
      const money = Number(state.money) || 0;
      if (cost <= money * 0.2 && money - cost >= 200) M.approveProposal(state, p.id);
      else M.rejectProposal(state, p.id);
    }
  })();`);
}

// ——— Stratejiler ————————————————————————————————————————
// Her strateji `sim` nesnesini alır ve gün başı kararlarını verir.

const strategies = {
  // İYİ OYUNCU: isyanları çözer, istikrarı korur, geliri en üstte tutar,
  // bileşik getirisi olan yatırımlara (sanayi → gelir, laboratuvar → bilim)
  // öncelik verir ve bütün açılabilir araştırmaları satın alır.
  // Not: skaler okumalar kullanılır — tam state'i JSON ile taşımak
  //60 günlük koşuyu ~8× yavaşlatıyordu.
  // `kabine: false`: bakan ataması ve öneri kararı ölçüm betiğine kalır
  // (tools/oyuncu/olcum/kabine.mjs onaylayanla reddedeni karşılaştırır).
  good(sim, { kabine = true } = {}) {
    //1) Aktif isyan varsa barışçıl yolla çöz (istikrar çökmesin).
    if (sim.read("state.unrest && state.unrest.active")) {
      sim.run(
        'globalThis.YeniUfuklarData.unrest.resolve(state, "negotiate", Math.random);',
      );
    }

    //1b) Kabine: boş bakanlığa uyumu en yüksek adayı bir kez atar; bekleyen
    // önerilerden bedeli hazinenin %20'sini aşmayan ve ≥200 tampon bırakanı
    // onaylar, ötekini reddeder (önceden bakan atanmadığı için toplu
    // oyunlarda öneri hiç gelmiyordu).
    if (kabine) cabinet(sim);

    //2) Vergi politikası: istikrar yüksekse büyümeye, düşükse tasarrufa geç.
    const stability = sim.read("state.stability");
    const policy =
      stability >= 65 ? "growth" : stability < 40 ? "austerity" : "balanced";
    if (sim.read("state.taxPolicy") !== policy) {
      sim.run(`state.taxPolicy = ${JSON.stringify(policy)};`);
    }

    //3) Araştırma: uygun olanları ucuzdan pahalıya satın al.
    const topics = sim.read("globalThis.YeniUfuklarData.researchTopics");
    const researched = new Set(sim.read("state.researched"));
    const science = sim.read("state.science");
    let money = sim.read("state.money");
    for (const topic of [...topics].sort((a, b) => a.cost - b.cost)) {
      if (researched.has(topic.id)) continue;
      if (topic.prerequisite && !researched.has(topic.prerequisite)) continue;
      if (
        sim.read(
          `globalThis.YeniUfuklarData.research.branchLocked(${JSON.stringify(topic.id)}, state.researched)`,
        )
      )
        continue;
      if (science >= topic.cost && money >= topic.money) {
        const before = money;
        sim.call("research", topic.id);
        const after = sim.read("state.money");
        if (after < before) {
          researched.add(topic.id);
          money = after;
        }
      }
    }

    //4) Yatırım: bileşik getirisi yüksek olanı seç, tamponları koru.
    const projects = sim.read("globalThis.YeniUfuklarData.projects");
    const costFactor = sim.read(
      "globalThis.YeniUfuklarData.factions.costFactor(state)",
    );
    const read = (expr) => sim.read(expr);
    money = read("state.money");
    let food = read("state.food");
    // İyi oyuncu hizipleri de gözetir: memnuniyeti 45'in altına inen hizbi
    // küstüren yatırımı yapmaz (sanayi çiftçi ve aydınları biraz küstürür).
    const effects = JSON.parse(
      read(
        "JSON.stringify(globalThis.YeniUfuklarData.factions.INVESTMENT_EFFECTS ?? {})",
      ),
    );
    const angers = (id) => {
      const mood = JSON.parse(read("JSON.stringify(state.factions ?? {})"));
      return Object.entries(effects[id] ?? {}).some(
        ([faction, delta]) => delta < 0 && (mood[faction] ?? 50) < 45,
      );
    };
    let guard = 0;
    while (guard < 16) {
      guard += 1;
      if (read("state.ended")) break;
      let best = null;
      for (const [id, project] of Object.entries(projects)) {
        const cost = Math.floor(project.money * costFactor);
        if (money < cost + 60) continue;
        if (id !== "farm" && food < 60) continue;
        if (angers(id)) continue;
        const dInd = id === "industry" ? 1 : 0;
        const dPow = id === "power" ? 1 : 0;
        const dFarm = id === "farm" ? 1 : 0;
        const dLab = id === "lab" ? 1 : 0;
        const scoreGain = dInd * 10 + dPow * 7 + dFarm * 5 + dLab * 7;
        // Bileşik pay: sanayi geliri ve laboratuvar bilimi kalıcı değer taşır.
        const value = scoreGain + dInd * 13 * 0.9 + dLab * 2 * 6;
        const ratio = value / cost;
        if (!best || ratio > best.ratio) best = { id, ratio };
      }
      if (!best) break;
      const before = money;
      sim.call("invest", best.id);
      money = read("state.money");
      food = read("state.food");
      if (money >= before) break; // yatırım tutmadı → dur
    }
  },

  // ORTA OYUNCU: ara sıra yatırım yapar, ucuz araştırmaları alır, istikrarı
  // fazla yönetmez. İyi oyuncunun belirgin şekilde altında, pasifin üzerinde.
  average(sim) {
    const day = sim.read("state.day");
    const stability = sim.read("state.stability");
    // İsyancıları ancak istikrar gerçekten düşerse çözer (geç kalır).
    if (
      sim.read("state.unrest && state.unrest.active") &&
      stability < 45 &&
      day % 2 === 0
    ) {
      sim.run(
        'globalThis.YeniUfuklarData.unrest.resolve(state, "negotiate", Math.random);',
      );
    }
    // Politikayı kendiliğinden değiştirmez; ancak krizde tasarrufa geçer.
    const policy = stability < 35 ? "austerity" : "balanced";
    if (sim.read("state.taxPolicy") !== policy) {
      sim.run(`state.taxPolicy = ${JSON.stringify(policy)};`);
    }

    const topics = sim.read("globalThis.YeniUfuklarData.researchTopics");
    const researched = new Set(sim.read("state.researched"));
    const science = sim.read("state.science");
    const money = sim.read("state.money");
    for (const topic of [...topics].sort((a, b) => a.cost - b.cost)) {
      if (researched.has(topic.id)) continue;
      if (topic.prerequisite && !researched.has(topic.prerequisite)) continue;
      // Ucuz olanı bile ara sıra alır; parasının bir kısmını hep tutar.
      if (science >= topic.cost && money >= topic.money + 520) {
        const before = sim.read("state.money");
        sim.call("research", topic.id);
        if (sim.read("state.money") < before) {
          researched.add(topic.id);
        }
        break;
      }
    }

    // Yatırım: altı günde bir, tek proje, ciddi nakit tamponuyla.
    if (day % 6 !== 0) return;
    const projects = sim.read("globalThis.YeniUfuklarData.projects");
    const costFactor = sim.read(
      "globalThis.YeniUfuklarData.factions.costFactor(state)",
    );
    const sMoney = sim.read("state.money");
    for (const id of ["industry", "power", "farm", "lab"]) {
      const project = projects[id];
      const cost = Math.floor(project.money * costFactor);
      if (sMoney >= cost + 320) {
        sim.call("invest", id);
        break;
      }
    }
  },

  // PASİF OYUNCU: hiçbir yatırım/araştırma yapmaz, yalnız gün ilerler.
  passive() {},
};

function createSimulation(options = {}) {
  const {
    countryId = "turkiye",
    difficulty = "normal",
    strategy = "passive",
    days = 60,
    // false: yenilgi koşulları devre dışı (oyun bitmeden uzun koşu ölçümü).
    defeat = true,
    seed = 20261212,
  } = options;

  const sim = loadGame({ seed });
  sim.run(`selectedCountryId = ${JSON.stringify(countryId)};`);
  sim.run(
    `elements.difficulty.value = ${JSON.stringify(difficulty || "normal")};`,
  );
  sim.run("startGame();");
  if (!defeat) sim.run("endDefeat = function () {};");
  // Denge simülasyonunda çizim gerekmez: `render`/`showToast`/`playSfx`
  // yine çağrılır ama boş çalışır →60-120 günlük koşular ~4× hızlanır.
  sim.run(
    [
      "render = function () {};",
      "renderTutorial = function () {};",
      "showToast = function () {};",
      "globalThis.YeniUfuklarData.sfx.play = function () {};",
      "globalThis.YeniUfuklarData.sfx.startMusic = function () {};",
      "globalThis.YeniUfuklarData.sfx.stopMusic = function () {};",
      // Kayıt/imza ve başarıma taraması denge koşusunda gerekmez.
      "persistGame = function () { return Promise.resolve(); };",
      "syncAchievements = function () {};",
    ].join(" "),
  );

  const play = strategies[strategy];
  if (typeof play !== "function") {
    throw new Error(`Bilinmeyen strateji: ${strategy}`);
  }

  const samples = [];
  const snapshot = () => {
    const raw = sim.read(
      "JSON.stringify({ day: state.day, score: scoreFor(state), money: state.money, science: state.science, tech: state.tech, industry: state.industry, power: state.power, farms: state.farms, labs: state.labs, food: state.food, stability: state.stability, ended: state.ended })",
    );
    return JSON.parse(raw);
  };

  samples.push(snapshot());
  // `days` = ulaşılacak oyun günü (ör.60 →60. günde durur).
  while (sim.read("state.day") < days) {
    if (sim.read("state.ended")) break;
    play(sim);
    sim.run("advanceDay();");
    samples.push(snapshot());
  }

  return {
    sim,
    samples,
    final: samples[samples.length - 1],
    at(day) {
      return samples.find((entry) => entry.day === day) ?? null;
    },
  };
}

module.exports = {
  loadGame,
  createSimulation,
  strategies,
  root,
  SCRIPTS,
};
