"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { readGameBundle, gameFiles } = require("../helpers/source");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/data/countries.js",
  "src/data/world.js",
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
  "src/core/ai-goals.js",
  "src/core/news.js",
  "src/core/chronicle.js",
  "src/core/alerts.js",
  "src/core/espionage.js",
  "src/core/factions.js",
  "src/core/taxes.js",
  "src/core/ministers.js",
  "src/core/routes.js",
  "src/core/crises.js",
  "src/core/world-economy.js",
  "src/core/world-military.js",
  "src/core/save-validation.js",
  "src/core/save-integrity.js",
  "src/core/save-code.js",
  "src/core/theme.js",
  "src/core/tutorial.js",
  "src/core/challenge.js",
  "src/core/records.js",
  "src/core/scenarios.js",
  "src/core/telemetry.js",
  "src/core/i18n.js",
];

function readProjectFile(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function seqRng(values) {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)];
}

function loadData() {
  const context = vm.createContext({});
  for (const file of dataFiles) {
    vm.runInContext(readProjectFile(file), context, { filename: file });
  }
  return context.YeniUfuklarData;
}

const data = loadData();

test("oyun yapılandırması mevcut değerleri korur", () => {
  assert.equal(data.config.DAY_LIMIT, 60);
  assert.equal(data.config.WINNING_SCORE, 1000);
  assert.equal(data.config.TICK_DURATION, 60_000);
  assert.equal(data.config.TICK_DURATION * data.config.DAY_LIMIT, 60 * 60_000);
  assert.equal(data.config.TICK_DURATION * 30, 30 * 60_000);
  assert.equal(data.config.SAVE_KEY, "yeni-ufuklar-save-v1");
  assert.deepEqual(Object.keys(data.config.difficultySettings).sort(), [
    "easy",
    "hard",
    "normal",
  ]);
});

test("altı ülkenin kimlikleri benzersiz ve kaynakları sayısaldır", () => {
  assert.equal(data.countries.length, 6);
  assert.equal(new Set(data.countries.map((country) => country.id)).size, 6);

  for (const country of data.countries) {
    for (const key of [
      "money",
      "energy",
      "food",
      "science",
      "industry",
      "power",
      "farms",
      "labs",
      "stability",
      "tech",
    ]) {
      assert.equal(
        Number.isFinite(country[key]),
        true,
        `${country.id}.${key} sayısal olmalı`,
      );
    }
  }
});

test("dört yatırımın maliyetleri ve etkileri geçerlidir", () => {
  assert.deepEqual(Object.keys(data.projects).sort(), [
    "farm",
    "industry",
    "lab",
    "port",
    "power",
    "tech",
  ]);

  for (const project of Object.values(data.projects)) {
    assert.equal(Number.isFinite(project.money), true);
    assert.equal(Number.isFinite(project.energy), true);
    assert.equal(typeof project.apply, "function");
  }

  const state = { industry: 0, power: 0, farms: 0, labs: 0 };
  for (const project of Object.values(data.projects)) project.apply(state);
  assert.deepEqual(
    { ...state },
    {
      industry: 1,
      power: 1,
      farms: 1,
      labs: 1,
      tech: 1,
      money: 90,
      stability: 4,
    },
  );
});

test("araştırma kimlikleri benzersiz ve ön koşulları tanımlıdır", () => {
  assert.equal(data.researchTopics.length, 12);
  const ids = new Set(data.researchTopics.map((topic) => topic.id));
  assert.equal(ids.size, data.researchTopics.length);

  for (const topic of data.researchTopics) {
    assert.equal(Number.isFinite(topic.cost), true);
    assert.equal(Number.isFinite(topic.money), true);
    assert.equal(
      topic.prerequisite === null || ids.has(topic.prerequisite),
      true,
    );
  }
});

test("üç bölge ve rastgele olay seçenekleri eksiksizdir", () => {
  assert.equal(data.regions.length, 3);
  assert.equal(data.randomEvents.length, 32);

  for (const event of data.randomEvents) {
    assert.equal(typeof event.title, "object");
    assert.equal(typeof event.description, "object");
    assert.equal(event.choices.length > 0, true);

    for (const choice of event.choices) {
      assert.equal(typeof choice.effect, "object");
      assert.notEqual(choice.effect, null);
    }
  }
});

test("v1 kayıt örneği mevcut yükleyici doğrulamasını karşılar", () => {
  const saved = JSON.parse(readProjectFile("tests/fixtures/save-v1.json"));
  const state = saved.state;

  assert.equal(saved.version, 1);
  assert.equal(
    data.countries.some((country) => country.id === state.countryId),
    true,
  );

  for (const key of [
    "money",
    "energy",
    "food",
    "science",
    "day",
    "stability",
  ]) {
    assert.equal(
      Number.isFinite(state[key]),
      true,
      `state.${key} geçerli olmalı`,
    );
  }

  assert.equal(Boolean(data.config.difficultySettings[state.difficulty]), true);
  for (const key of ["rivals", "diplomacy", "regions", "researched"]) {
    assert.equal(Array.isArray(state[key]), true, `state.${key} dizi olmalı`);
  }
  assert.equal(typeof state.multipliers, "object");
  assert.notEqual(state.multipliers, null);
  assert.equal(Array.isArray(saved.events), true);
  assert.equal(data.validateSave(saved), true);
  assert.equal(saved.state.rivals.length, 1);
  assert.equal(saved.state.rivals[0].id, "brezilya");
  assert.equal(Number.isFinite(saved.state.rivals[0].score), true);
  assert.equal(saved.state.diplomacy.length, 1);
  assert.equal(typeof saved.state.diplomacy[0].trade, "boolean");
  assert.equal(saved.events[0].title, "ABD yönetimi başladı");
});

test("tarayıcı betikleri veri dosyalarını oyun kodundan önce yükler", () => {
  const html = readProjectFile("index.html");
  const scriptPaths = [
    ...html.matchAll(/<script\s+src="([^"]+)"\s+defer><\/script>/g),
  ].map((match) => match[1]);

  // worldmap.js tarayıcı DOM'u kullanır; vm paketine (readGameBundle) girmez,
  // yalnız tarayıcı betik sırasında core.js'den hemen sonra yer alır.
  const orderedGameFiles = gameFiles.flatMap((file) =>
    file === "src/app/core.js" ? [file, "src/app/worldmap.js"] : [file],
  );
  assert.deepEqual(scriptPaths, [...dataFiles, ...orderedGameFiles, "pwa.js"]);
  for (const file of scriptPaths) {
    assert.equal(
      fs.existsSync(path.join(root, file)),
      true,
      `${file} bulunamadı`,
    );
  }
});

test("rakip yapay zekâsı kaynak açığını önceliklendirir ve zorluğa göre karar verir", () => {
  const rival = {
    energy: 20,
    food: 100,
    power: 2,
    farms: 3,
    industry: 3,
    labs: 2,
    science: 50,
    tech: 2,
    money: 1000,
  };
  assert.equal(data.rivalAI.chooseProject(rival, "normal").id, "power");
  rival.energy = 120;
  rival.food = 20;
  assert.equal(data.rivalAI.chooseProject(rival, "normal").id, "farm");
  assert.equal(data.rivalAI.profiles.easy.decisionInterval, 5);
  assert.equal(data.rivalAI.profiles.normal.decisionInterval, 3);
  assert.equal(data.rivalAI.profiles.hard.decisionInterval, 2);
  assert.equal(
    data.rivalAI.profiles.hard.reserve > data.rivalAI.profiles.easy.reserve,
    true,
  );

  const limited = {
    energy: 20,
    food: 20,
    power: 2,
    farms: 3,
    industry: 3,
    labs: 2,
    science: 50,
    tech: 2,
    money: 170,
  };
  assert.equal(data.rivalAI.chooseProject(limited, "normal").id, "farm");
  limited.money = 100;
  assert.equal(data.rivalAI.chooseProject(limited, "normal"), null);
});

test("rakip kişilikleri tanımlı, döngüsel ve yanlısı vardır", () => {
  assert.deepEqual(
    [...data.rivalAI.personalities],
    ["aggressive", "diplomatic", "tech"],
  );
  assert.equal(data.rivalAI.personalityFor(0), "aggressive");
  assert.equal(data.rivalAI.personalityFor(1), "diplomatic");
  assert.equal(data.rivalAI.personalityFor(2), "tech");
  assert.equal(data.rivalAI.personalityFor(3), "aggressive");

  // Bilim dolu ama laboratuvarsız bir rakip: varsayılan sanayiyi seçer
  const base = {
    energy: 200,
    food: 200,
    power: 1,
    farms: 3,
    industry: 0,
    labs: 0,
    science: 90,
    tech: 6,
    money: 1000,
  };
  assert.equal(
    data.rivalAI.chooseProject({ ...base }, "normal").id,
    "industry",
  );
  assert.equal(
    data.rivalAI.chooseProject({ ...base, personality: "tech" }, "normal").id,
    "lab",
    "teknoloji kişiliği laboratuvarı birincil yapar",
  );
  assert.equal(
    data.rivalAI.chooseProject({ ...base, personality: "aggressive" }, "normal")
      .id,
    "industry",
    "saldırgan kişilik sanayide kalır",
  );
  assert.equal(
    data.rivalAI.applyPersonalityBias({ personality: "aggressive" }, [
      { id: "power", priority: 12 },
    ])[0].priority,
    30,
  );
  assert.equal(typeof data.rivalAI.personalityLabels.aggressive, "string");
  assert.equal(typeof data.rivalAI.personalityIcons.tech, "string");
});

test("kayıt doğrulaması geçersiz rakip kişiliğini reddeder", () => {
  const saved = JSON.parse(readProjectFile("tests/fixtures/save-v1.json"));
  const valid = structuredClone(saved);
  valid.state.rivals[0].personality = "aggressive";
  assert.equal(data.validateSave(valid), true);

  const invalid = structuredClone(saved);
  invalid.state.rivals[0].personality = "anarşist";
  assert.equal(data.validateSave(invalid), false);
});

test("rakip yapay zekâsı uzun vadede sanayi ve araştırmayı da seçebilir", () => {
  const rival = {
    energy: 200,
    food: 200,
    power: 4,
    farms: 4,
    industry: 1,
    labs: 3,
    science: 80,
    tech: 2,
    money: 1000,
  };
  assert.equal(data.rivalAI.chooseProject(rival, "normal").id, "industry");
  rival.industry = 8;
  rival.labs = 0;
  rival.science = 5;
  assert.equal(data.rivalAI.chooseProject(rival, "normal").id, "lab");
});

test("oyun ve veri betikleri JavaScript sözdizimi açısından geçerlidir", () => {
  for (const file of [...dataFiles, ...gameFiles]) {
    assert.doesNotThrow(
      () => new vm.Script(readProjectFile(file), { filename: file }),
      `${file} sözdizimi hatası içeriyor`,
    );
  }
});

test("Electron paket yapılandırması ayrıştırılmış veri dosyalarını içerir", () => {
  const packageJson = JSON.parse(readProjectFile("package.json"));
  assert.equal(packageJson.scripts.test, "node --test");
  assert.equal(packageJson.build.files.includes("src/**/*"), true);
  assert.equal(packageJson.build.files.includes("manifest.webmanifest"), true);
  assert.equal(packageJson.build.files.includes("service-worker.js"), true);
  assert.equal(packageJson.build.files.includes("pwa.js"), true);
});

test("kayıttan gelen metinler HTML içine yazılmadan önce kaçışlanır", () => {
  const game = readGameBundle();
  assert.match(game, /data-region="\$\{escapeHtml\(region\.id\)\}"/);
  assert.match(game, /escapeHtml\(selected\?\.name \?\? "Başkent bölgesi"\)/);
  assert.match(game, /escapeHtml\(entry\.flag\)/);
  assert.match(game, /escapeHtml\(entry\.name\)/);
});

test("kayıt doğrulaması geçerli v1 kayıtlarını kabul eder ve bozuk iç içe alanları reddeder", () => {
  const saved = JSON.parse(readProjectFile("tests/fixtures/save-v1.json"));
  assert.equal(data.validateSave(saved), true);

  const badMultiplier = structuredClone(saved);
  badMultiplier.state.multipliers.money = -1;
  assert.equal(data.validateSave(badMultiplier), false);

  const badRegion = structuredClone(saved);
  badRegion.state.regions = [{ id: "capital", buildings: null }];
  assert.equal(data.validateSave(badRegion), false);

  const badDiplomacy = structuredClone(saved);
  badDiplomacy.state.diplomacy = [{ countryId: "olmayan", relation: "yüksek" }];
  assert.equal(data.validateSave(badDiplomacy), false);

  const badRival = structuredClone(saved);
  badRival.state.rivals = [{ id: "abd", money: NaN }];
  assert.equal(data.validateSave(badRival), false);

  const badResearch = structuredClone(saved);
  badResearch.state.researched = ["olmayan-arastirma"];
  assert.equal(data.validateSave(badResearch), false);
});

test("v1 kayıt örneği oyun arayüzünün ihtiyaç duyduğu alanları içerir", () => {
  const state = JSON.parse(
    readProjectFile("tests/fixtures/save-v1.json"),
  ).state;
  for (const key of ["industry", "power", "farms", "labs", "tech"]) {
    assert.equal(Number.isFinite(state[key]), true);
  }
  assert.equal(
    state.regions.some((region) => region.id === state.selectedRegion),
    true,
  );
  assert.deepEqual(Object.keys(state.regions[0].buildings).sort(), [
    "farm",
    "industry",
    "lab",
    "power",
  ]);
});

test("kayıt doğrulaması aşırı büyük, yinelenen ve bozuk girdileri reddeder", () => {
  const saved = JSON.parse(readProjectFile("tests/fixtures/save-v1.json"));

  const duplicateRival = structuredClone(saved);
  duplicateRival.state.rivals.push(
    structuredClone(duplicateRival.state.rivals[0]),
  );
  assert.equal(data.validateSave(duplicateRival), false);

  const malformedRival = structuredClone(saved);
  malformedRival.state.rivals[0] = null;
  assert.equal(data.validateSave(malformedRival), false);

  const invalidStability = structuredClone(saved);
  invalidStability.state.stability = 101;
  assert.equal(data.validateSave(invalidStability), false);

  const invalidBuilding = structuredClone(saved);
  invalidBuilding.state.regions[0].buildings.lab = 1.5;
  assert.equal(data.validateSave(invalidBuilding), false);

  const futureEvent = structuredClone(saved);
  futureEvent.events[0].day = futureEvent.state.day + 1;
  assert.equal(data.validateSave(futureEvent), false);

  const tooManyEvents = structuredClone(saved);
  tooManyEvents.events = Array.from({ length: 5 }, () =>
    structuredClone(saved.events[0]),
  );
  assert.equal(data.validateSave(tooManyEvents), false);
});

test("Electron ve tarayıcı katmanı temel güvenlik politikalarını uygular", () => {
  const html = readProjectFile("index.html");
  const electron = readProjectFile("main.cjs");

  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /script-src 'self'/);
  assert.match(html, /object-src 'none'/);
  assert.match(electron, /contextIsolation: true/);
  assert.match(electron, /nodeIntegration: false/);
  assert.match(electron, /sandbox: true/);
  assert.match(electron, /webSecurity: true/);
  assert.match(electron, /allowRunningInsecureContent: false/);
  assert.match(electron, /webviewTag: false/);
  assert.match(electron, /setWindowOpenHandler/);
  assert.match(electron, /will-navigate/);
  assert.match(electron, /will-attach-webview/);
});

test("kayıt içindeki ülke kimliği ve görünen bilgiler güvenilir veriyle eşleşir", () => {
  const fixture = JSON.parse(readProjectFile("tests/fixtures/save-v1.json"));
  assert.equal(data.validateSave(fixture), true);

  for (const [key, value] of [
    ["name", "<img src=x onerror=alert(1)>"],
    ["shortName", "Sahte ülke"],
    ["flag", "çok uzun bayrak metni"],
    ["capital", "Sahte başkent"],
    ["population", "999 katrilyon"],
  ]) {
    const tampered = structuredClone(fixture);
    tampered.state[key] = value;
    assert.equal(
      data.validateSave(tampered),
      false,
      `state.${key} değiştirilmesi reddedilmeli`,
    );
  }
});

test("oyun yükleyici JSON ayrıştırmadan önce aşırı büyük kayıtları sınırlar", () => {
  const game = readGameBundle();
  assert.match(game, /raw\.length > SAVE_INPUT_LIMIT/);
  assert.ok(
    game.indexOf("raw.length > SAVE_INPUT_LIMIT") <
      game.indexOf("saved = JSON.parse(raw)"),
  );
});

test("tek kayıt yuvası ve dosya aktarımı arayüzü tanımlıdır", () => {
  const html = readProjectFile("index.html");
  const game = readGameBundle();
  // FAZ C14: yuva seçici kaldırıldı — oyun tek yuvaya yazar.
  assert.ok(!html.includes('id="save-slot"'), "yuva seçici hâlâ duruyor");
  assert.match(game, /const SINGLE_SLOT = "1"/);
  assert.match(game, /const BACKUP_SLOT = "auto"/);
  assert.match(html, /id="export-button"/);
  assert.match(html, /id="import-button"/);
  assert.match(html, /id="import-file"/);
  assert.match(game, /function currentSaveKey\(\)/);
  assert.match(game, /function exportGame\(\)/);
  assert.match(game, /async function importGame\(file\)/);
  assert.match(game, /file\.size > SAVE_INPUT_LIMIT/);
  assert.match(game, /validateSave\(saved\)/);
  assert.match(game, /getItem\(SAVE_KEY\)/);
});

test("ekonomi politikaları gelir ve istikrar üzerinde farklı etkiler tanımlar", () => {
  const game = readGameBundle();
  const html = readProjectFile("index.html");
  assert.match(game, /balanced:\s*\{\s*income: 1,\s*stability: 0,?/);
  assert.match(game, /growth:\s*\{\s*income: 1\.15,\s*stability: -0\.1,?/);
  assert.match(game, /austerity:\s*\{\s*income: 0\.95,\s*stability: 0\.15,?/);
  assert.match(game, /welfare:\s*\{\s*income: 0\.9,\s*stability: 0\.3,?/);
  assert.match(game, /fiscalPolicies\[game\.taxPolicy\]/);
  assert.match(game, /state\.taxPolicy = "balanced"/);
  assert.match(html, /id="tax-policy"/);
  assert.match(html, /value="growth"/);
  assert.match(html, /value="austerity"/);
  assert.match(html, /value="welfare"/);
});

test("PWA manifestı ve çevrimdışı önbellek temel oyun dosyalarını kapsar", () => {
  const manifest = JSON.parse(readProjectFile("manifest.webmanifest"));
  const worker = readProjectFile("service-worker.js");
  const registration = readProjectFile("pwa.js");

  assert.equal(manifest.name, "NOVA");
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.display, "standalone");
  for (const asset of [
    "./",
    "./index.html",
    "./styles.css",
    "./src/app/core.js",
    "./src/app/render.js",
    "./src/app/actions.js",
    "./pwa.js",
  ]) {
    assert.match(
      worker,
      new RegExp(asset.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );
  }
  assert.match(registration, /"serviceWorker" in navigator/);
  assert.match(registration, /register\(["']\.\/service-worker\.js["']/);
  // Güncelleme stratejisi: çevrimiçi önce ağ, önbellek adı HTML'den türetilir
  assert.match(worker, /await fetch\(request\)/);
  assert.match(worker, /computeCacheName/);
  assert.match(worker, /"\.\/src\/core\/save-integrity\.js"/);
});

test("klavye erişilebilirliği için atlama bağlantısı ve görünür odak stilleri vardır", () => {
  const html = readProjectFile("index.html");
  const css = readProjectFile("styles.css");

  assert.match(html, /class="skip-link" href="#main-content"/);
  assert.match(
    html,
    /<main class="dashboard" id="main-content" tabindex="-1">/,
  );
  assert.match(
    css,
    /:where\(a, button, input, select, textarea, \[tabindex\]\):focus-visible/,
  );
  assert.match(css, /\.skip-link:focus/);
});

test("mobil etkileşimli öğeler en az 44px dokunma yüksekliğine sahiptir", () => {
  const css = readProjectFile("styles.css");
  assert.match(
    css,
    /@media \(max-width: 600px\)[\s\S]*?\.project-card, \.region-card, \.country-option, \.event-choice/,
  );
  assert.match(css, /min-height: 44px;/);
  assert.match(css, /touch-action: manipulation;/);
});

test("başarılı kayıt, yükle düğmesini aynı anda etkinleştirir", () => {
  const game = readGameBundle();
  const persist = game.slice(
    game.indexOf("function persistGame("),
    game.indexOf("function loadGame("),
  );
  assert.match(persist, /writeSave\(SINGLE_SLOT, payload\)/);
  assert.match(persist, /elements\.loadButton\.disabled = false/);
});

test("uygulama açılışında kayıt varsa başlangıç penceresi yüklemeyi engellemez", () => {
  const game = readGameBundle();
  const startup = game.slice(game.lastIndexOf("renderCountryPicker();"));

  assert.match(startup, /const savedGameAvailable = hasSavedGame\(\)/);
  assert.match(startup, /elements\.loadButton\.disabled = !savedGameAvailable/);
  assert.match(startup, /setDialog\(!savedGameAvailable\)/);
  assert.doesNotMatch(startup, /setDialog\(true\)/);
});

test("sanitizeState imkânsız değerleri güvenli aralıklara zorlar", () => {
  assert.equal(typeof data.sanitizeState, "function");

  const state = {
    day: 999,
    money: 999999999,
    energy: -50,
    food: NaN,
    science: 1e12,
    stability: 500,
    industry: -3,
    power: 1.7,
    farms: Infinity,
    labs: 0,
    tech: -1,
    rivals: [
      {
        money: NaN,
        energy: 99999,
        stability: -10,
        score: -5,
        industry: 2.2,
        power: 1,
        farms: 1,
        labs: 1,
        tech: 1,
        food: 50,
        science: 50,
      },
    ],
    multipliers: { money: -4, energy: 5000, food: 1, science: NaN },
    history: [
      {
        day: 1,
        money: 1,
        energy: 1,
        food: 1,
        science: 1,
        stability: 1,
        score: 1,
      },
      { day: "x" },
      null,
    ],
    achievements: ["mimar", "olmayan", "mimar"],
  };
  data.sanitizeState(state);

  assert.equal(state.day, 60);
  assert.equal(state.money, data.SANITIZE.MONEY_CAP);
  assert.equal(state.energy, 0);
  assert.equal(state.food, 0);
  assert.equal(state.science, 999);
  assert.equal(state.stability, 100);
  assert.equal(state.industry, 0);
  assert.equal(state.power, 2);
  assert.equal(state.farms, 0);
  assert.equal(state.tech, 0);
  assert.equal(state.rivals[0].money, 0);
  assert.equal(state.rivals[0].energy, 999);
  assert.equal(state.rivals[0].stability, 0);
  assert.equal(state.rivals[0].score, 0);
  assert.equal(state.rivals[0].industry, 2);
  assert.equal(state.multipliers.money, 0.01);
  assert.equal(state.multipliers.energy, 1000);
  assert.equal(state.multipliers.science, 1);
  assert.equal(state.history.length, 1);
  assert.deepEqual([...state.achievements], ["mimar"]);
});

test("oyun akışı ve kayıt yazımı sanitizeState çağırır", () => {
  const game = readGameBundle();
  assert.match(game, /globalThis\.YeniUfuklarData\.sanitizeState\(state\)/);
  const advanceCount = (game.match(/sanitizeState\(state\)/g) || []).length;
  assert.ok(
    advanceCount >= 3,
    `en az 3 çağrı bekleniyordu, ${advanceCount} bulundu`,
  );
});

test("sanitizeState bilinmeyen anahtarları ve çöp veriyi ayıklar", () => {
  const state = {
    countryId: "turkiye",
    day: 3,
    money: 100,
    energy: 1,
    food: 1,
    science: 1,
    stability: 60,
    taxPolicy: "balanced",
    industry: 1,
    power: 0,
    farms: 0,
    labs: 0,
    tech: 0,
    multipliers: { money: 1, energy: 1, food: 1, science: 1 },
    researchQueue: [],
    diplomacy: [],
    rivals: [],
    history: [],
    achievements: [],
    paused: false,
    difficulty: "normal",
    ended: false,
    endMessage: null,
    hilePara: 999,
    __proto__x: 1,
    anotherGarbage: { a: 1 },
  };
  data.sanitizeState(state);
  assert.equal(state.hilePara, undefined);
  assert.equal(state.anotherGarbage, undefined);
  assert.equal(state.taxPolicy, "balanced");
  assert.equal(state.paused, false);
  assert.equal(state.difficulty, "normal");
  assert.equal(state.countryId, "turkiye");

  const rival = {
    id: "r1",
    name: "Rakip",
    flag: "🏳",
    relations: 0,
    stance: "neutral",
    personality: "diplomatic",
    money: 1,
    energy: 1,
    food: 1,
    science: 1,
    stability: 60,
    tech: 0,
    industry: 0,
    power: 0,
    farms: 0,
    labs: 0,
    score: 0,
    hileGuc: 5000,
  };
  state.rivals = [rival];
  data.sanitizeState(state);
  assert.equal(rival.hileGuc, undefined);
  assert.equal(rival.personality, "diplomatic");
  assert.equal(rival.score, 0);
});

test("startGame state anahtarları ile sanitizeState izin listesi eşleşir", () => {
  // STATE_KEYS save-validation.js'te, state literal actions.js'te: ikisi birlikte
  const game = ["src/app/actions.js", "src/core/save-validation.js"]
    .map((file) => fs.readFileSync(path.join(root, file), "utf8"))
    .join("\n");
  const block = game.slice(
    game.indexOf("function startGame"),
    game.indexOf("function startTicker"),
  );
  assert.ok(block.length > 100, "startGame bloğu okunamadı");
  const stateLiteral = block.slice(
    block.indexOf("state = {"),
    block.indexOf("createRival("),
  );
  const keys = [
    ...stateLiteral.matchAll(/^\s{4}([a-zA-Z][a-zA-Z0-9]*):/gm),
  ].map((m) => m[1]);
  assert.ok(
    keys.length >= 18,
    `state anahtarları okunamadı (${keys.length}): ${keys.join(",")}`,
  );

  const stateKeysBlock = game.slice(
    game.indexOf("const STATE_KEYS"),
    game.indexOf("const RIVAL_KEYS"),
  );
  const listed = [...stateKeysBlock.matchAll(/"([a-zA-Z][a-zA-Z0-9]*)"/g)].map(
    (m) => m[1],
  );

  // Ülke spread'i (...country) hangi anahtarları katıyor?
  const countriesSrc = fs.readFileSync(
    path.join(root, "src/data/countries.js"),
    "utf8",
  );
  const countryMatch = countriesSrc.match(/\{\s*id:\s*"/); // ilk ülke nesnesi
  assert.ok(countryMatch, "ilk ülke nesnesi bulunamadı");
  const countryStart = countryMatch.index;
  const countryEnd = countriesSrc.indexOf("}", countryStart); // ülke nesneleri iç içe değil
  const firstCountry = countriesSrc.slice(countryStart, countryEnd + 1);
  const spreadKeys = [...firstCountry.matchAll(/([a-zA-Z][a-zA-Z0-9]*):/g)].map(
    (m) => m[1],
  );
  assert.ok(
    spreadKeys.includes("id") && spreadKeys.includes("stability"),
    `ülke alanları okunamadı: ${spreadKeys.join(",")}`,
  );
  const runtimeKeys = ["eventWasPaused"];
  const allowed = new Set([...keys, ...spreadKeys, ...runtimeKeys]);

  // 1) Literal anahtarları izin listesinde olmalı (silinme riski)
  for (const key of keys) {
    assert.ok(listed.includes(key), `STATE_KEYS eksik: ${key}`);
  }
  // 2) İzinsiz fazladan anahtar olmamalı (yanlışlıkla silme riski)
  for (const key of listed) {
    assert.ok(allowed.has(key), `STATE_KEYS'de gereksiz anahtar: ${key}`);
  }
});

test("Yedek yuva tüm katmanlarda tanınıyor ve tek yuvaya yazılıyor", () => {
  // 1) Electron kayıt köprüsü: birincil ("1") ve yedek ("auto") izinli
  const bridgeSrc = fs.readFileSync(
    path.join(root, "electron/save-bridge.cjs"),
    "utf8",
  );
  assert.match(
    bridgeSrc,
    /\["1", "2", "3", "auto"\]/,
    "save-bridge.cjs slot listesinde birincil/yedek yok",
  );
  const mainSrc = fs.readFileSync(path.join(root, "main.cjs"), "utf8");
  assert.match(mainSrc, /save-bridge\.cjs/, "main.cjs save-bridge kullanmıyor");

  // 2) Arayüz: yuva seçici kaldırıldı (FAZ C14 — tek yuva)
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(!html.includes('id="save-slot"'), "yuva seçici kaldırılmamış");
  assert.ok(!html.includes('value="auto"'), "yuva seçeneği hâlâ HTML'de");

  // 3) Oyun: her persistGame yedek yuvaya da güvenlik kopyası yazar
  const game = readGameBundle();
  assert.match(
    game,
    /writeSave\(BACKUP_SLOT, payload\)/,
    "persistGame yedek kopyası yazmıyor",
  );
  assert.ok(
    !game.includes("elements.saveSlot"),
    "yuva seçici referansı kalmış",
  );

  // 4) FAZ C14: dakikalık otomatik kayıt zamanlayıcısı var
  assert.match(
    game,
    /const AUTO_SAVE_MS = 60_000/,
    "dakikalık otomatik kayıt tanımlı değil",
  );
  assert.match(game, /function startAutoSave\(\)/, "startAutoSave yok");
});

test("mod altyapısı: endless varsayılan, challenge eski 60 günlük davranış", () => {
  const { config } = data;
  assert.equal(config.DEFAULT_MODE, "endless");
  assert.equal(config.LEGACY_MODE, "challenge");
  assert.deepEqual(Object.keys(config.MODES).sort(), [
    "challenge",
    "endless",
    "sandbox",
    "story",
    "survival",
  ]);
  assert.equal(config.MODES.challenge.endsByScore, true);
  assert.equal(config.MODES.challenge.endsByDay, true);
  assert.equal(config.MODES.endless.endsByScore, false);
  assert.equal(config.MODES.endless.endsByDay, false);
  assert.equal(config.MODES.endless.allowsDefeat, true);
  assert.equal(config.MODES.sandbox.allowsDefeat, false);
  assert.equal(config.isMode("endless"), true);
  assert.equal(config.isMode("hile-modu"), false);
  assert.equal(config.resolveMode(undefined), "challenge");
  assert.equal(config.dayLimitFor("challenge"), 60);
  assert.equal(config.dayLimitFor("endless"), config.ENDLESS_DAY_CAP);
  assert.equal(config.dayLimitFor("sandbox"), config.ENDLESS_DAY_CAP);
  assert.equal(config.dayLimitFor(undefined), 60);
  // FAZ20 — hikâye + hayatta kalma
  assert.equal(config.MODES.story.endsByDay, true);
  assert.equal(config.MODES.story.allowsDefeat, true);
  assert.equal(config.MODES.story.endsByScore, false);
  assert.equal(config.MODES.survival.endsByDay, false);
  assert.equal(config.MODES.survival.allowsDefeat, true);
  assert.equal(config.isMode("story"), true);
  assert.equal(config.isMode("survival"), true);
  assert.equal(config.dayLimitFor("story"), config.STORY_DAY_LIMIT);
  assert.equal(config.dayLimitFor("story"), 30);
  assert.equal(config.dayLimitFor("survival"), config.ENDLESS_DAY_CAP);
  assert.equal(config.SURVIVAL_PRESSURE_START, 15);
  assert.equal(config.SURVIVAL_PRESSURE_EVERY, 3);
  assert.equal(config.SURVIVAL_PRESSURE_HIT, 2);
});

test("kayıt doğrulaması mod alanını ve moda göre gün sınırını uygular", () => {
  const saved = JSON.parse(readProjectFile("tests/fixtures/save-v1.json"));
  assert.equal(data.validateSave(saved), true, "geçerli eski kayıt reddedildi");

  const endless = JSON.parse(JSON.stringify(saved));
  endless.state.mode = "endless";
  endless.state.day = 120; // challenge dışı modda 60 gün üzeri gün geçerli
  assert.equal(
    data.validateSave(endless),
    true,
    "sonsuz modda gün 120 reddedildi",
  );

  const challenge = JSON.parse(JSON.stringify(saved));
  challenge.state.mode = "challenge";
  challenge.state.day = 61;
  assert.equal(
    data.validateSave(challenge),
    false,
    "challenge modunda gün 61 kabul edildi",
  );

  const tampered = JSON.parse(JSON.stringify(saved));
  tampered.state.mode = "god-mode";
  assert.equal(
    data.validateSave(tampered),
    false,
    "bilinmeyen mod kabul edildi",
  );

  // sanitize sonsuz modda günü 60'a kırpmez
  const state = {
    ...endless.state,
    history: [],
    achievements: [],
    rivals: [],
    regions: [],
    diplomacy: [],
    multipliers: { money: 1, energy: 1, food: 1, science: 1 },
    researched: [],
  };
  data.sanitizeState(state);
  assert.equal(
    state.day,
    120,
    "sanitize sonsuz modda günü kırpıp " + state.day + " yaptı",
  );
});

test("sonsuz mod yenilgi koşulları ve rekorlar kodda tanımlı", () => {
  const game = readGameBundle();
  assert.match(
    game,
    /MODES\[mode\]\.allowsDefeat && mode !== "challenge" && !state\.ended/,
  );
  assert.match(game, /endDefeat\(\s*"collapse"/);
  assert.match(game, /endDefeat\(\s*"bankruptcy"/);
  assert.match(game, /endDefeat\(\s*"uprising"/);
  assert.match(game, /state\.treasuryZeroDays >= 7/);
  assert.match(game, /state\.unrestDays >= 7/);
  assert.match(game, /state\.recordScore = Math\.max/);
  assert.match(
    game,
    /state\.leadershipDays = \(state\.leadershipDays \?\? 0\) \+ 1/,
  );
  assert.match(game, /result\.kickerRecords/);
  assert.match(game, /result\.bestScore/);
  assert.match(game, /result\.bestLeadership/);
  assert.match(game, /DEFEAT_KEYS/);
  // Denetim P1-1: yenilgi/durum metinleri i18n'de TR+EN
  for (const key of [
    "defeat.collapse.title",
    "defeat.collapse.summary",
    "defeat.bankruptcy.title",
    "defeat.uprising.title",
    "status.live",
    "status.paused",
    "status.ended",
    "result.kickerWin",
    "result.winTitle",
  ]) {
    assert.equal(typeof data.i18n.DICT.tr[key], "string", key);
    assert.equal(typeof data.i18n.DICT.en[key], "string", key);
  }
  assert.match(game, /moneyAtStart = state\.money/);
});

test("kayıt doğrulaması yenilgi nedenini ve rekor alanlarını denetler", () => {
  const saved = JSON.parse(readProjectFile("tests/fixtures/save-v1.json"));
  assert.equal(data.validateSave(saved), true);

  const valid = JSON.parse(JSON.stringify(saved));
  valid.state.endReason = "uprising";
  valid.state.recordScore = 250;
  valid.state.leadershipDays = 12;
  assert.equal(data.validateSave(valid), true);

  const badReason = JSON.parse(JSON.stringify(saved));
  badReason.state.endReason = "god-mode";
  assert.equal(data.validateSave(badReason), false);

  const badRecord = JSON.parse(JSON.stringify(saved));
  badRecord.state.recordScore = -5;
  assert.equal(data.validateSave(badRecord), false);
});

test("dönüm noktaları ve zorluk ölçekleri tanımlı", () => {
  const config = data.config;
  assert.deepEqual(
    Object.keys(config.DAY_MILESTONES)
      .map(Number)
      .sort((a, b) => a - b),
    [30, 60, 100, 150, 200],
  );
  for (const key of Object.keys(config.DAY_MILESTONES)) {
    const milestone = config.DAY_MILESTONES[key];
    assert.ok(
      typeof milestone.message === "string" && milestone.message.length > 0,
    );
    assert.ok(
      typeof milestone.money === "number" ||
        typeof milestone.stability === "number" ||
        typeof milestone.science === "number",
    );
  }
  assert.ok(config.RIVAL_SPEED_DAY_FACTOR > 0);
  assert.ok(config.EVENT_SEVERITY_DAY_FACTOR > 0);
  // Madde2 — rakip büyümesi yavaşlayan eğriye çevrildi: doygunlaşan tempo,
  // oyuncunun ordusuna/diplomasisine bağlı fren ve eski doğrusal çarpanın
  // artık yalnız oyuncu gelirinde kullanıldığı doğrulanır.
  assert.ok(config.RIVAL_GROWTH_CAP > 0);
  assert.ok(config.RIVAL_GROWTH_HALFWAY > 0);
  assert.ok(config.RIVAL_PRESSURE_CAP > 0);
  for (const fn of ["rivalTempo", "rivalPressure", "rivalGrowthFactor"]) {
    assert.equal(typeof config[fn], "function", `${fn} tanımlı değil`);
  }
  // Yavaşlayan eğri: artış her gün azalır (ikinci fark negatif).
  const t = config.rivalTempo;
  assert.ok(t(60) < 1 + 60 / 300, "60. günde tempo eski doğrusaldan düşük");
  assert.ok(t(120) < 1 + 120 / 300, "120. günde tempo eski doğrusaldan düşük");
  assert.ok(t(300) < 1 + 300 / 300, "300. günde tempo eski doğrusaldan düşük");
  const step = (d) => t(d + 60) - t(d);
  assert.ok(step(120) < step(0), "eğri yavaşlıyor (artış azalıyor)");
  // Oyuncu baskısı: güç ve diplomasi arttıkça rakip çarpanı düşer.
  const weak = config.rivalGrowthFactor({ power: 0, diplomacy: [] }, 60);
  const armed = config.rivalGrowthFactor({ power: 40, diplomacy: [] }, 60);
  const allied = config.rivalGrowthFactor(
    { power: 10, diplomacy: [{}, {}, { alliance: true }] },
    60,
  );
  assert.ok(armed < weak, "ordu gücü rakipleri frenliyor");
  assert.ok(allied < weak, "diplomasi rakipleri frenliyor");
  assert.ok(
    config.rivalPressure({ power: 999, diplomacy: [] }) <=
      config.RIVAL_PRESSURE_CAP,
  );
  const game = readGameBundle();
  assert.match(game, /DAY_MILESTONES\[state\.day\]/);
  // Oyuncu geliri hâlâ doğrusal tempo kullanır (rakip değil).
  assert.match(
    game,
    /1 \+ \(Number\.isFinite\(game\.day\) \? game\.day : 1\) \/ RIVAL_SPEED_DAY_FACTOR/,
  );
  assert.match(game, /rivalGrowthFactor\(\s*state,\s*state\.day,?\s*\)/);
  assert.match(game, /1 \+ state\.day \/ EVENT_SEVERITY_DAY_FACTOR/);
  assert.match(game, /function scaleEventEffect\(effect, severity\)/);
  assert.match(game, /function describeEffect\(effect\)/);
  assert.match(game, /Math\.max\(1, Math\.round\(interval \/ growthFactor\)\)/);
});

test("kayıt imzası: tur, bozulma, eski kayıt ve validate kuralları", () => {
  const integrity = data.saveIntegrity;
  assert.ok(integrity, "saveIntegrity yüklenmedi");

  const base = {
    version: 2,
    savedAt: "2026-01-01T00:00:00.000Z",
    state: { id: "x", day: 3 },
    events: [],
    speed: "1",
  };
  const signed = integrity.signPayload(base);
  assert.equal(typeof signed.checksum, "string");
  assert.equal(signed.checksum.length, 16);
  assert.equal(integrity.verifyPayload(signed), true);

  // Alan değiştirilirse imza düşer
  const tampered = { ...signed, state: { ...signed.state, day: 99 } };
  assert.equal(integrity.verifyPayload(tampered), false);

  // İmza kendi alanını dışlar: aynı gövde → aynı imza
  const resigned = integrity.signPayload({ ...base, checksum: "eski-imza" });
  assert.equal(resigned.checksum, signed.checksum);

  // Eski (v1, imzasız) kayıt kabul; imzasız v2 reddedilir
  assert.equal(
    integrity.verifyPayload({ version: 1, state: {}, events: [] }),
    true,
  );
  assert.equal(
    integrity.verifyPayload({ version: 2, state: {}, events: [] }),
    false,
  );
  assert.equal(integrity.verifyPayload(null), false);

  // validate: fixture (v1) geçer; imzalı v2 geçer; imzasız v2 reddedilir
  const fixture = JSON.parse(readProjectFile("tests/fixtures/save-v1.json"));
  assert.equal(data.validateSave(fixture), true);
  const signedFixture = integrity.signPayload({ ...fixture, version: 2 });
  assert.equal(data.validateSave(signedFixture), true);
  const stripped = { ...signedFixture };
  delete stripped.checksum;
  assert.equal(data.validateSave(stripped), false);
});

test("performans: tarihçe çizim throttling ve ölçüm sayaçları", () => {
  const game = readGameBundle();
  assert.match(game, /const perfStats = \{/);
  assert.match(game, /YeniUfuklarData\.perf = perfStats/);
  assert.match(game, /historySignature/);
  assert.match(
    game,
    /Number\(elements\.speed\.value\) === 2 && state\.day >= 200/,
  );
  assert.match(game, /now - historyDrawAt < 2000/);
  assert.match(
    game,
    /perfStats\.lastHistoryMs = performance\.now\(\) - historyStartedAt/,
  );
  assert.match(
    game,
    /perfStats\.lastRenderMs = performance\.now\(\) - renderStartedAt/,
  );
  assert.match(game, /perfStats\.historyDraws \+= 1/);
  // Tarihçe halkası120 gün (FAZ3 teyidi)
  assert.equal(data.history.HISTORY_LIMIT, 120);
  // Denge P2: oyuncu money+science gününe daySpeed;200+ mini-dönüm
  assert.match(
    game,
    /daySpeed =\s*1 \+ \(Number\.isFinite\(game\.day\) \? game\.day : 1\) \/ RIVAL_SPEED_DAY_FACTOR/,
  );
  assert.match(game, /state\.day > 200 && state\.day % 50 === 0/);
  // Denge: oyuncu bilim→teknoloji dönüşümü toplu (rakip while ile simetrik)
  assert.match(
    game,
    /const techGain = Math\.floor\(state\.science \/ 100\);\s*state\.science -= techGain \* 100;\s*state\.tech \+= techGain;/,
  );
  // Denge: oyuncu bilim birikimi sınırsız (rakip gibi) — 999 tavanı yok
  assert.match(game, /state\.science \+= rates\.science;/);
});

test("kısayollar form alanlarını ve contenteditable'ı kapsar", () => {
  const game = readGameBundle();
  assert.match(game, /function isFormFieldTarget\(target\)/);
  assert.match(game, /target\.matches\("input, select, textarea, button"\)/);
  assert.match(game, /target\.isContentEditable === true/);
  assert.match(game, /if \(isFormFieldTarget\(event\.target\)\) return;/);
});

test("FAZ1 — Kronik modülü: sanitize/append/valid", () => {
  const data = loadData();
  const clean = data.chronicle.sanitize(
    [
      {
        day: 3,
        type: "savas",
        title: "Sınır çatışması",
        detail: "d",
        result: "r",
      },
      { day: "x", type: "olay", title: "bozuk gün" },
      { day: 999999, type: "olay", title: "gelecek gün" },
      { day: 5, type: "uydurma", title: "bilinmeyen tür" },
    ],
    10,
  );
  assert.equal(clean.length, 2);
  assert.equal(clean[0].type, "savas");
  assert.equal(clean[1].type, "olay", "bilinmeyen tür olay'a düşer");

  const state = { day: 7, chronicle: [] };
  assert.equal(
    data.chronicle.append(state, {
      type: "ekonomi",
      title: "Vergi değişti",
      detail: "growth",
    }),
    true,
  );
  assert.equal(state.chronicle.length, 1);
  assert.equal(state.chronicle[0].day, 7);
  assert.equal(data.chronicle.append(null, { title: "x" }), false);
  assert.equal(
    data.chronicle.append({ day: 7 }, { day: 9, title: "gelecek" }),
    false,
    "gelecek günlü kayıt eklenmez",
  );
  assert.equal(data.chronicle.valid(state.chronicle), true);
  assert.equal(data.chronicle.valid([{ day: 0, title: "x" }]), false);
  assert.equal(data.chronicle.valid("bozuk"), false);
});

test("FAZ1 — v1 kaydı v3'e migrate olur, kronik olaylardan tohumlanır", () => {
  const data = loadData();
  const saved = JSON.parse(readProjectFile("tests/fixtures/save-v1.json"));
  assert.equal(data.validateSave(saved), true);

  const migrated = data.chronicle.migrate(structuredClone(saved));
  assert.equal(migrated.version, 3);
  assert.equal(Array.isArray(migrated.chronicle), true);
  assert.equal(migrated.chronicle.length, saved.events.length);
  if (saved.events.length > 0)
    assert.equal(migrated.chronicle[0].title, saved.events[0].title);

  const signed = data.saveIntegrity.signPayload(migrated);
  assert.equal(signed.version, 3);
  assert.equal(data.validateSave(signed), true);

  const unsigned = { ...signed };
  delete unsigned.checksum;
  assert.equal(data.validateSave(unsigned), false, "imzasız v3 reddedilir");

  const tampered = data.saveIntegrity.signPayload({
    ...signed,
    chronicle: [{ day: "nope", title: 1 }],
  });
  assert.equal(data.validateSave(tampered), false, "bozuk kronik reddedilir");
});

test("FAZ1 — arayüz sözleşmeleri: sekme, i18n, SW, kayıt yükü", () => {
  const html = readProjectFile("index.html");
  assert.match(html, /data-tab="kayitlar"/);
  assert.match(html, /data-group="kayitlar"/);
  assert.ok(
    !/data-group="kronik"/.test(html),
    "eski kronik grup anahtarı kaldırıldı",
  );
  assert.match(html, /src="src\/core\/chronicle\.js"/);
  const worker = readProjectFile("service-worker.js");
  assert.match(worker, /chronicle\.js/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"tab\.kronik": "Kronik"/);
  assert.match(i18n, /"tab\.kronik": "Chronicle"/);
  const game = readGameBundle();
  assert.match(game, /chronicle\.append/);
  assert.match(game, /version: 3/);
  assert.match(game, /chronicle\.migrate\(saved\)/);
  assert.match(game, /function renderChronicle\(\)/);
});

test("FAZ2 — Uyarı modülü: eşik, cooldown, susturma, geçmiş", () => {
  const data = loadData();
  const base = {
    day: 5,
    money: 40,
    energy: 500,
    food: 500,
    stability: 80,
    power: 0,
    industry: 0,
    rivals: [],
    ended: false,
  };

  const fired = data.alerts.check(base);
  assert.equal(fired.length, 1, "yalnız hazine tetiklenir");
  assert.equal(fired[0].type, "hazine");
  assert.equal(typeof fired[0].text, "string");
  assert.ok(fired[0].text.includes("40"), "metin gün/parametre içerir");
  assert.equal(data.alerts.getHistory().length, 1);

  // Aynı gün tekrar tetiklenmez (cooldown)
  assert.equal(data.alerts.check(base).length, 0);

  // Susturma: susunca ateşlenmez, geçmişe düşmez
  data.alerts.setMuted("hazine", true);
  assert.equal(data.alerts.isMuted("hazine"), true);
  const later = { ...base, day: 100 };
  assert.equal(data.alerts.check(later).length, 0);
  assert.equal(data.alerts.getHistory().length, 1);

  // Susturma kaldırılınca cooldown dolmuşsa ateşlenir
  data.alerts.setMuted("hazine", false);
  const refired = data.alerts.check(later);
  assert.equal(refired.length, 1);
  assert.equal(data.alerts.getHistory().length, 2);

  // İstikrar eşiği
  const unstable = { ...later, day: 200, money: 5000, stability: 30 };
  assert.ok(
    data.alerts.check(unstable).some((entry) => entry.type === "istikrar"),
  );

  // Savaş riski kuralı: saldırgan rakip, güçlü rakip
  const warRisk = {
    ...later,
    day: 300,
    money: 5000,
    stability: 80,
    power: 1,
    industry: 1,
    rivals: [{ stance: "aggressive", power: 9999 }],
  };
  assert.ok(data.alerts.check(warRisk).some((entry) => entry.type === "savas"));

  // Geçmiş temizliği
  data.alerts.clearHistory();
  assert.equal(data.alerts.getHistory().length, 0);
});

test("FAZ2 — arayüz sözleşmeleri: bildirim paneli, i18n, SW, günlük kontrol", () => {
  const html = readProjectFile("index.html");
  assert.match(html, /id="alerts-list"/);
  assert.match(html, /id="alerts-mutes"/);
  assert.match(html, /src="src\/core\/alerts\.js"/);
  const worker = readProjectFile("service-worker.js");
  assert.match(worker, /alerts\.js/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"alerts\.hazine": "Hazine kritik/);
  assert.match(i18n, /"alerts\.hazine": "Treasury critical/);
  assert.match(i18n, /"alerts\.savas": "Rakip saldırı/);
  const game = readGameBundle();
  assert.match(game, /alerts\.check\(state\)/);
  assert.match(game, /function renderAlerts\(\)/);
  assert.match(game, /alerts\.setMuted\(\s*box\.dataset\.alertType/);
});

test("FAZ3 — Casusluk: gönderme, sonuçlar, karşı istihbarat", () => {
  const data = loadData();
  const esp = data.espionage;
  const seq = (values) => {
    let index = 0;
    return () => values[index++];
  };
  const makeState = () => ({
    day: 10,
    money: 1000,
    tech: 10,
    ended: false,
    rivals: [
      {
        id: "abd",
        money: 5000,
        industry: 3,
        power: 2,
        labs: 1,
        tech: 4,
        science: 10,
      },
    ],
    diplomacy: [{ countryId: "abd", relation: 50 }],
    spyOps: [],
    intel: {},
    counterIntel: 0,
  });

  const state = makeState();
  const sent = esp.send(state, "abd");
  assert.equal(sent.ok, true);
  assert.equal(state.money, 850, "casus ücreti düşülür");
  assert.equal(state.spyOps.length, 1);
  assert.equal(state.spyOps[0].returnDay, 15);
  assert.equal(esp.send(state, "abd").ok, false, "bekleyen hedefe tekrar yok");
  assert.equal(esp.send(state, "turkiye").ok, false, "rakip olmayan hedef yok");
  assert.equal(
    esp.resolveDue(state, seq([0.1, 0.9])).length,
    0,
    "süre dolmadı",
  );

  state.day = 15;
  const [won] = esp.resolveDue(state, seq([0.1, 0.9]));
  assert.equal(won.success, true);
  assert.equal(won.caught, false);
  assert.equal(state.spyOps.length, 0, "işlem çözüldü");
  assert.equal(state.intel.abd.money, 5000, "istihbarat anlık görüntüsü");
  assert.equal(state.intel.abd.tech, 4);

  // Başarısız + yakalanma
  const state2 = makeState();
  esp.send(state2, "abd");
  state2.day = 15;
  const [caught] = esp.resolveDue(state2, seq([0.99, 0.1]));
  assert.equal(caught.success, false);
  assert.equal(caught.caught, true);
  assert.equal(state2.intel.abd, undefined, "yakalanınca istihbarat yok");

  // Başarısız + kaçış
  const state3 = makeState();
  esp.send(state3, "abd");
  state3.day = 15;
  const [escaped] = esp.resolveDue(state3, seq([0.99, 0.99]));
  assert.equal(escaped.success, false);
  assert.equal(escaped.caught, false);

  // Karşı istihbarat: yakalanma olasılığını düşürür, üst sınır korunur
  assert.ok(
    esp.catchChance(makeState()) >
      esp.catchChance({ ...makeState(), counterIntel: 3 }),
  );
  const buyer = makeState();
  const bought = esp.buyCounter(buyer);
  assert.equal(bought.ok, true);
  assert.equal(buyer.counterIntel, 1);
  assert.equal(buyer.money, 800, "yatırım ücreti düşülür");
  buyer.counterIntel = 3;
  assert.equal(esp.buyCounter(buyer).ok, false, "üst sınır");
  const poor = makeState();
  poor.money = 100;
  assert.equal(esp.buyCounter(poor).ok, false, "yetersiz hazine");

  // normalizeState bozuk alanları onarır
  const broken = esp.normalizeState({
    day: 3,
    spyOps: "bozuk",
    intel: null,
    counterIntel: "çok",
  });
  assert.equal(
    Array.isArray(broken.spyOps) && broken.spyOps.length === 0,
    true,
    "spyOps onarıldı",
  );
  assert.equal(
    broken.intel !== null &&
      typeof broken.intel === "object" &&
      !Array.isArray(broken.intel),
    true,
    "intel onarıldı",
  );
  assert.equal(broken.counterIntel, 0);
});

test("FAZ3 — arayüz sözleşmeleri: casusluk paneli, i18n, SW, günlük çözüm", () => {
  const html = readProjectFile("index.html");
  assert.match(html, /id="spy-counter-buy"/);
  assert.match(html, /src="src\/core\/espionage\.js"/);
  const worker = readProjectFile("service-worker.js");
  assert.match(worker, /espionage\.js/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"spy\.sentTitle": "Casus gönderildi"/);
  assert.match(i18n, /"spy\.sentTitle": "Spy deployed"/);
  assert.match(i18n, /"kronik\.type\.casusluk": "Casusluk"/);
  const game = readGameBundle();
  assert.match(game, /resolveDue\(\s*state/);
  assert.match(game, /action === "spy"/);
  assert.match(game, /data-action="spy"/);
  assert.match(game, /counterIntel: 0/);
  assert.match(game, /espionage\.normalizeState/);
  const chronicle = readProjectFile("src/core/chronicle.js");
  assert.match(chronicle, /"casusluk",/);
});

test("FAZ4 — Hizipler: yatırım etkileri, bonuslar, krizler, bakan atama", () => {
  const data = loadData();
  const fac = data.factions;
  const seq = (values) => {
    let index = 0;
    return () => values[index++];
  };
  const makeState = () => ({
    day: 1,
    ended: false,
    stability: 80,
    money: 1000,
    factions: {
      sanayiciler: 50,
      ciftciler: 50,
      ordu: 50,
      aydinlar: 50,
    },
    ministerDay: 0,
  });

  const state = makeState();
  // Yatırım etkileri
  assert.equal(fac.applyInvestment(state, "farm"), true);
  assert.equal(state.factions.ciftciler, 58, "çiftçi yatırımı +8");
  assert.equal(state.factions.sanayiciler, 49, "sanayiciler -1");
  fac.applyInvestment(state, "lab");
  assert.equal(state.factions.aydinlar, 57, "lab → aydınlar +7");
  assert.equal(fac.applyInvestment(state, "bogus"), false);

  // Araştırma etkisi
  fac.applyResearch(state);
  assert.equal(state.factions.aydinlar, 62);

  // Bonus eşikleri
  const rich = makeState();
  rich.factions.sanayiciler = 70;
  rich.factions.ciftciler = 70;
  rich.factions.aydinlar = 70;
  const bonus = fac.incomeBonus(rich);
  assert.equal(bonus.money, 1.1);
  assert.equal(bonus.food, 1.15);
  assert.equal(bonus.science, 1.15);
  assert.equal(fac.costFactor(rich), 0.9);
  assert.equal(fac.costFactor(makeState()), 1);
  assert.equal(fac.incomeBonus(makeState()).money, 1);

  // Savunma bonusu kriz hasarını azaltır
  const guarded = makeState();
  guarded.factions.ordu = 70;
  const base = fac.advance(makeState(), () => 0.5); // 50 → risk yok
  assert.equal(base.length, 0, "50 memnuniyette kriz yok");

  // Kriz: hizip (drift sonrası50'ye kayar →5 kullanılır) → darbe
  const crisisState = makeState();
  crisisState.factions.ciftciler = 5;
  const [crisis] = fac.advance(crisisState, seq([0.1]));
  assert.equal(crisis.kind, "darbe");
  assert.equal(crisis.stabilityDelta, -18);
  const guardedCrisis = makeState();
  guardedCrisis.factions.ciftciler = 5;
  guardedCrisis.factions.ordu = 70;
  const [guardedOutcome] = fac.advance(guardedCrisis, seq([0.1]));
  assert.equal(guardedOutcome.stabilityDelta, -14, "ordu bonusu %20 indirim");

  // Grev eşiği30 (drift sonrası da eşik altında kalmalı)
  const strikeState = makeState();
  strikeState.factions.aydinlar = 29;
  const [strike] = fac.advance(strikeState, seq([0.05]));
  assert.equal(strike.kind, "grev");

  // Rejim kayması50'ye
  const drift = makeState();
  drift.factions.ordu = 40;
  fac.advance(drift, () => 0.99);
  assert.equal(drift.factions.ordu, 40.5, "düşük memnuniyet yavaşça artar");

  // Bakan atama:30 gün kuralı + etkileri
  const appointState = makeState();
  assert.equal(
    fac.canAppoint(appointState),
    false,
    "gün1'de ilk atama henüz yok (ministerDay0 → gün30)",
  );
  appointState.day = 30;
  assert.equal(fac.canAppoint(appointState), true, "gün30'da ilk atama");
  const bad = fac.appoint(appointState, "yok");
  assert.equal(bad.ok, false);
  const ok = fac.appoint(appointState, "ordu");
  assert.equal(ok.ok, true);
  assert.equal(appointState.ministerDay, 30);
  assert.equal(appointState.factions.ordu, 65, "+15");
  assert.equal(appointState.factions.sanayiciler, 47, "diğerleri -3");
  appointState.day = 40;
  assert.equal(fac.canAppoint(appointState), false, "30 gün dolmadı");
  assert.equal(fac.appoint(appointState, "ordu").ok, false);
  appointState.day = 60;
  assert.equal(fac.canAppoint(appointState), true);

  // normalizeState onarımı
  const broken = fac.normalizeState({ day: 3, factions: "bozuk" });
  assert.equal(broken.factions.sanayiciler, 50);
  assert.equal(broken.ministerDay, 0);
});

test("FAZ4 — arayüz sözleşmeleri: hizip paneli, i18n, SW, oranlar", () => {
  const html = readProjectFile("index.html");
  assert.match(html, /id="factions-list"/);
  assert.match(html, /id="fac-appoint"/);
  assert.match(html, /src="src\/core\/factions\.js"/);
  const worker = readProjectFile("service-worker.js");
  assert.match(worker, /factions\.js/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"fac\.title": "Hizipler"/);
  assert.match(i18n, /"fac\.title": "Factions"/);
  assert.match(i18n, /"kronik\.type\.hizip": "İç siyaset"/);
  const game = readGameBundle();
  assert.match(game, /factions\.applyInvestment/);
  assert.match(game, /factions\.advance\(state\)/);
  assert.match(game, /factionBonus\.money/);
  assert.match(game, /ministerDay: 0/);
  assert.match(game, /function renderFactions\(\)/);
  const chronicle = readProjectFile("src/core/chronicle.js");
  assert.match(chronicle, /"hizip",/);
});

test("FAZ5 — Ticaret rotaları: kur/kes/aç/koru, savaş, akış", () => {
  const data = loadData();
  const routes = data.routes;
  const makeState = () => ({
    day: 10,
    money: 1000,
    diplomacy: [
      { countryId: "abd", relation: 40, trade: true },
      { countryId: "brezilya", relation: 40, trade: false },
    ],
    routes: [],
  });

  const state = makeState();

  // Eski kayıt benzeri: ticaret var, rota yok → normalize tam akış kurar
  routes.normalizeState(state);
  assert.equal(state.routes.length, 1);
  assert.equal(routes.flowFactor(state, "abd"), 1);
  assert.equal(
    routes.findRoute(state, "brezilya"),
    null,
    "anlaşmasız ülkede rota yok (ratesFor hiç çağırmaz)",
  );

  // Kes → akış0; Aç →1
  assert.equal(routes.cut(state, "abd").ok, true);
  assert.equal(routes.flowFactor(state, "abd"), 0);
  assert.equal(routes.open(state, "abd").ok, true);
  assert.equal(routes.flowFactor(state, "abd"), 1);

  // Savaşta otomatik kesim (warCut) + açma kapalı, koruma açık
  data.war; // war modülü yüklü
  const relation = state.diplomacy[0];
  relation.lastAttackDay = state.day; // savaş soğuma penceresi
  assert.equal(routes.atWar(state, "abd"), true);
  const cut = routes.cut(state, "abd", { warCut: true });
  assert.equal(cut.ok, true);
  assert.equal(cut.route.warCut, true);
  assert.equal(routes.flowFactor(state, "abd"), 0);
  const openWar = routes.open(state, "abd");
  assert.equal(openWar.ok, false, "savaşta açma yok");
  assert.ok(openWar.error);

  // Koruma: ¤100 → yarı akış
  const before = state.money;
  const protectedResult = routes.protect(state, "abd");
  assert.equal(protectedResult.ok, true);
  assert.equal(state.money, before - 100);
  assert.equal(routes.flowFactor(state, "abd"), 0.5);

  // Koruma sadece savaşta
  relation.lastAttackDay = state.day - 99;
  assert.equal(routes.atWar(state, "abd"), false);
  assert.equal(routes.protect(state, "abd").ok, false);

  // Yetersiz hazine
  const poor = makeState();
  poor.money = 50;
  poor.diplomacy[0].lastAttackDay = poor.day;
  routes.normalizeState(poor);
  assert.equal(routes.protect(poor, "abd").ok, false);

  // ensure tekrar tam akışa döner
  routes.ensure(state, "abd");
  assert.equal(routes.flowFactor(state, "abd"), 1);

  // sanitize: bozuk kayıtlar elenir
  const dirty = routes.sanitizeRoutes(
    [
      { countryId: "abd", active: "evet" },
      "cop",
      { countryId: "brezilya", active: true },
    ],
    state,
  );
  assert.equal(dirty.length, 1, "yalnız geçerli + ticaretli");
  assert.equal(dirty[0].countryId, "abd", "ticaretsiz brezilya elenir");
  assert.equal(dirty[0].active, true, "bozuk active boolean'e çevrilir");
});

test("FAZ5 — arayüz sözleşmeleri: rota paneli, i18n, SW, oranlar", () => {
  const html = readProjectFile("index.html");
  assert.match(html, /id="routes-list"/);
  assert.match(html, /src="src\/core\/routes\.js"/);
  const worker = readProjectFile("service-worker.js");
  assert.match(worker, /routes\.js/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"route\.cutToast": "Ticaret rotası kesildi/);
  assert.match(i18n, /"route\.cutToast": "Trade route cut/);
  const game = readGameBundle();
  assert.match(game, /routeIncome\(game, treaties\)/);
  assert.match(game, /routes\.ensure\(state, countryId\)/);
  assert.match(game, /routes\.cut\(state, countryId, \{/);
  assert.match(game, /routes: \[\]/);
  assert.match(game, /function renderRoutes\(\)/);
});

test("FAZ6 — araştırma dal seçimi: çiftler, kilit, sözleşme", () => {
  const branches = data.researchBranches;
  assert.ok(Array.isArray(branches) && branches.length >= 2, "en az2 dal");
  const byId = new Map(data.researchTopics.map((topic) => [topic.id, topic]));
  for (const pair of branches) {
    assert.equal(pair.length, 2, "çift2 üye");
    const a = byId.get(pair[0]);
    const b = byId.get(pair[1]);
    assert.ok(a && b, "dal üyeleri araştırma listesinde");
    assert.ok(a.prerequisite, "dal ebeveynli");
    assert.equal(a.prerequisite, b.prerequisite, "aynı ebeveyni paylaşır");
  }
  // Simetri
  assert.equal(data.research.branchPartner("automation"), "renewables");
  assert.equal(data.research.branchPartner("renewables"), "automation");
  assert.equal(data.research.branchPartner("greenhouse"), "open-science");
  assert.equal(data.research.branchPartner("smart-grid"), null);
  // Geri dönüşsüz kilit
  assert.equal(data.research.branchLocked("automation", ["renewables"]), true);
  assert.equal(
    data.research.branchLocked("renewables", ["automation"]),
    true,
    "simetrik kilit",
  );
  assert.equal(data.research.branchLocked("automation", ["smart-grid"]), false);
  assert.equal(data.research.branchLocked("smart-grid", ["renewables"]), false);
  assert.equal(
    data.research.branchLocked("automation", ["renewables", "automation"]),
    false,
    "tamamlanan konu kilitli sayılmaz",
  );
  // Sözleşmeler (veri modülü src/data'da — bundle değil dosyadan)
  const researchFile = readProjectFile("src/data/research.js");
  assert.match(researchFile, /researchBranches/);
  assert.match(researchFile, /branchPartner/);
  assert.match(researchFile, /branchLocked/);
  const game = readGameBundle();
  assert.match(game, /research-tree/);
  assert.match(game, /branch-group/);
  assert.match(game, /sci\.errBranch/);
  assert.match(game, /tier-label/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"sci\.branchLabel": "DAL SEÇİMİ/);
  assert.match(i18n, /"sci\.branchLabel": "BRANCH CHOICE/);
  assert.match(i18n, /"sci\.tier1": "KATMAN 1 · BRANŞ"/);
  const css = readProjectFile("styles.css");
  assert.match(css, /\.research-tree/);
  assert.match(css, /\.branch-group/);
  assert.match(css, /\.research-card\.branch-locked/);
});

test("FAZ7 — büyük krizler: tetik, bekleme, etkiler, sözleşme", () => {
  const crises = data.crises;
  const makeState = () => ({
    day: 20,
    ended: false,
    stability: 50,
    money: 300,
    food: 100,
    science: 60,
    industry: 3,
    power: 2,
    farms: 4,
    labs: 1,
    crisisLastDay: 0,
  });

  // 15. günden önce tetik yok
  const early = makeState();
  early.day = 14;
  assert.equal(
    crises.advance(early, () => 0),
    null,
  );

  // Olasılık kapısı: rng >= CHANCE → tetik yok
  const gated = makeState();
  assert.equal(
    crises.advance(gated, () => 0.5),
    null,
  );
  assert.equal(gated.crisisLastDay, 0);

  // Deprem (rng sırası: şans0.01, tip0.0 → index0)
  const quake = makeState();
  const outcome = crises.advance(quake, () => 0.01);
  assert.ok(outcome, "deprem tetiklenir");
  assert.equal(outcome.kind, "deprem");
  assert.equal(quake.stability, 38, "50-12");
  assert.equal(quake.money, 150, "300-150");
  assert.equal(quake.food, 60, "100-40");
  assert.equal(quake.industry, 2, "yatırım azaldı3→2");
  assert.equal(quake.power, 1, "enerji azaldı2→1");
  assert.equal(quake.crisisLastDay, 20);
  assert.equal(outcome.buildings.industry, -1);

  // Bekleme: aynı gün ikinci tetik yok (rng0 bile)
  assert.equal(
    crises.advance(quake, () => 0),
    null,
  );

  // Ekonomik kriz: %15 hazine erimesi (tip index2)
  const econ = makeState();
  econ.money = 1000;
  econ.crisisLastDay = 0;
  const econOutcome = crises.advance(econ, () => 0.01);
  // ikinci rng0.01 → index floor(0.01*3)=0 → deprem olur; kriz için0.99 gerek
  const econ2 = makeState();
  econ2.money = 1000;
  const econOutcome2 = crises.advance(econ2, seqRng([0.01, 0.99]));
  assert.equal(econOutcome2.kind, "kriz");
  assert.equal(econ2.money, 850, "1000-150");
  assert.equal(econ2.stability, 35);
  assert.ok(econOutcome, "ilk çağırım da çalışır");

  // Salgın: bilim/gıda + laboratuvar
  const plague = makeState();
  const plagueOutcome = crises.advance(plague, seqRng([0.01, 0.5]));
  assert.equal(plagueOutcome.kind, "salgin");
  assert.equal(plague.science, 20, "60-40");
  assert.equal(plague.farms, 3);
  assert.equal(plague.labs, 0);

  // normalize
  const bad = { crisisLastDay: "yok" };
  crises.normalizeState(bad);
  assert.equal(bad.crisisLastDay, 0);

  // Sözleşmeler
  const game = readGameBundle();
  assert.match(game, /crises\.advance\(state\)/);
  assert.match(
    game,
    /addEvent\(crisis\.icon, crisis\.title, crisis\.detail, "kriz"\)/,
  );
  const chronicle = readProjectFile("src/core/chronicle.js");
  assert.match(chronicle, /"kriz",/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"kronik\.type\.kriz": "Büyük kriz"/);
  assert.match(i18n, /"kronik\.type\.kriz": "Major crisis"/);
  const worker = readProjectFile("service-worker.js");
  assert.match(worker, /crises\.js/);
  const validation = readProjectFile("src/core/save-validation.js");
  assert.match(validation, /"crisisLastDay"/);
  const html = readProjectFile("index.html");
  assert.match(html, /src="src\/core\/crises\.js"/);
});

test("FAZ8 — gösterge paneli: sekme, dönem, trend/hizip/rakip sözleşmeleri", () => {
  const html = readProjectFile("index.html");
  assert.match(html, /data-tab="kayitlar"/);
  assert.match(html, /id="dash-trends"/);
  assert.match(html, /id="dash-factions-list"/);
  assert.match(html, /id="dash-rivals-list"/);
  assert.match(html, /data-period="30"/);
  assert.match(html, /data-period="60"/);
  assert.match(html, /data-period="120"/);
  assert.match(html, /data-group="kayitlar"/);
  const game = readGameBundle();
  assert.match(game, /function renderDashboard\(\)/);
  assert.match(game, /dashboardPeriod = Number\(button\.dataset\.period\)/);
  assert.match(
    game,
    /next === "kayitlar"\) \{[\s\S]{0,160}?renderDashboard\(\)/,
    "gösterge paneli grubu açıldığında renderDashboard çağrılır",
  );
  assert.match(game, /historySeries\(state\.history, trend\.key\)/);
  assert.match(game, /sparklinePoints\(series, 150, 36\)/);
  assert.match(game, /scoreFor\(state\)/);
  assert.match(game, /dashRivalsList/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"tab\.panel": "Panel"/);
  assert.match(i18n, /"tab\.panel": "Dashboard"/);
  assert.match(i18n, /"dash\.d120": "120 gün"/);
  assert.match(i18n, /"dash\.d120": "120 days"/);
  const css = readProjectFile("styles.css");
  assert.match(css, /\.dash-trends/);
  assert.match(css, /\.dash-rival-row\.you/);
  // Tarihçe penceresi120 gün ile dönem üst sınırını karşılar
  const history = readProjectFile("src/core/history.js");
  assert.match(history, /HISTORY_LIMIT = 120/);
});

test("FAZ9 — tema: açık/koyu, ülke paletleri, tarayıcı saklama", () => {
  const theme = data.theme;
  assert.ok(Array.isArray(theme.THEMES) && theme.THEMES.length === 2);
  assert.equal(theme.THEMES[0], "dark");
  assert.equal(theme.THEMES[1], "light");
  assert.equal(theme.PALETTES.length, 6);
  assert.ok(theme.PALETTES.includes("turkiye"));
  // sanitizePrefs doğrulaması
  const clean = theme.sanitizePrefs(
    JSON.stringify({ theme: "light", palette: "japonya" }),
  );
  assert.equal(clean.theme, "light");
  assert.equal(clean.palette, "japonya");
  const bogus = theme.sanitizePrefs("bozuk-json");
  assert.equal(bogus.theme, "dark");
  assert.equal(bogus.palette, "turkiye");
  const invalid = theme.sanitizePrefs(
    JSON.stringify({ theme: "neon", palette: "mars" }),
  );
  assert.equal(invalid.theme, "dark");
  assert.equal(invalid.palette, "turkiye");
  // Ülke kimlikleri palet listesiyle birebir
  const countries = readProjectFile("src/data/countries.js");
  for (const palette of theme.PALETTES) {
    assert.ok(countries.includes(`id: "${palette}"`), `ülke ${palette} mevcut`);
  }
  // Sözleşmeler
  const html = readProjectFile("index.html");
  assert.match(html, /src="src\/core\/theme\.js"/);
  assert.match(html, /id="theme-button"/);
  assert.match(html, /id="theme-icon"/);
  const worker = readProjectFile("service-worker.js");
  assert.match(worker, /theme\.js/);
  const game = readGameBundle();
  assert.match(game, /theme\.toggleTheme\(\)/);
  assert.match(game, /theme\??\.setPalette\(id\)/);
  assert.match(game, /syncThemeButton/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"theme\.ariaDark": "Tema: koyu/);
  assert.match(i18n, /"theme\.ariaLight": "Theme: light/);
  const css = readProjectFile("styles.css");
  assert.match(css, /:root\[data-theme="light"\]/);
  assert.match(css, /:root\[data-palette="turkiye"\]/);
  assert.match(css, /:root\[data-theme="light"\]\[data-palette="brezilya"\]/);
  // Kök palet tüm vurgu değişkenlerini içerir (değer yenilenbilir)
  for (const token of ["--orange", "--green", "--mint", "--amber", "--red"]) {
    assert.match(css, new RegExp(`${token}: #[0-9a-f]{6}`), `${token} hex`);
  }
  // storage anahtarı tutarlı
  assert.equal(theme.STORAGE_KEY, "yeni-ufuklar-theme");
});

test("FAZ10 — öğretici: adımlar, tetikler, süre, sözleşme", () => {
  const tut = data.tutorial;
  assert.ok(
    Array.isArray(tut.STEPS) && tut.STEPS.length >= 3 && tut.STEPS.length <= 5,
  );
  assert.equal(tut.DEADLINE_DAY, 10);
  assert.equal(tut.STEPS[0].trigger, "start");
  assert.equal(tut.STEPS[tut.STEPS.length - 1].trigger, "save");

  const makeState = () => ({
    day: 1,
    tutorialStep: 0,
    tutorialDone: false,
    tutorialSkipped: false,
  });

  // Yanlış tetik ilerletmez
  const s1 = makeState();
  assert.equal(tut.advance(s1, "research"), false);
  assert.equal(s1.tutorialStep, 0);
  // Doğru tetik ilerletir
  assert.equal(tut.advance(s1, "start"), true);
  assert.equal(s1.tutorialStep, 1);
  // Sıra dışı tetik tutulmaz (adım1 invest)
  assert.equal(tut.advance(s1, "invest"), true);
  assert.equal(s1.tutorialStep, 2);
  // Tamamlanınca done
  assert.equal(tut.advance(s1, "research"), true);
  assert.equal(tut.advance(s1, "diplomacy"), true);
  assert.equal(tut.advance(s1, "save"), "done");
  assert.equal(s1.tutorialDone, true);
  assert.equal(s1.tutorialStep, tut.STEPS.length);
  // Bitmiş öğretime ilerleme yok
  assert.equal(tut.advance(s1, "start"), false);

  // Atlama
  const s2 = makeState();
  assert.equal(tut.skip(s2), true);
  assert.equal(s2.tutorialSkipped, true);
  assert.equal(tut.isFinished(s2), true);
  assert.equal(tut.advance(s2, "start"), false);

  //10 günlük süre
  const s3 = makeState();
  assert.equal(tut.expire(s3), false, "gün10'dan önce kapanmaz");
  s3.day = 10;
  assert.equal(tut.expire(s3), true);
  assert.equal(s3.tutorialDone, true);
  assert.equal(tut.expire(s3), false, "bitince tekrar kapanmaz");

  // normalize
  const bad = { tutorialStep: 99, tutorialDone: "evet", tutorialSkipped: 0 };
  tut.normalizeState(bad);
  assert.equal(bad.tutorialStep, 0);
  assert.equal(bad.tutorialDone, false);
  assert.equal(bad.tutorialSkipped, false);

  // Sözleşmeler
  const html = readProjectFile("index.html");
  assert.match(html, /src="src\/core\/tutorial\.js"/);
  assert.match(html, /id="tutorial-panel"/);
  assert.match(html, /id="tut-primary"/);
  assert.match(html, /id="tut-skip"/);
  const worker = readProjectFile("service-worker.js");
  assert.match(worker, /tutorial\.js/);
  const game = readGameBundle();
  assert.match(game, /tutorial\.advance\(state, "invest"\)/);
  assert.match(game, /tutorial\.advance\(state, "save"\)/);
  assert.match(game, /tutorial\.expire\(state\)/);
  assert.match(game, /function renderTutorial\(\)/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"tut\.skip": "Atla"/);
  assert.match(i18n, /"tut\.skip": "Skip"/);
  assert.match(i18n, /"tut\.s4\.title"/);
  const validation = readProjectFile("src/core/save-validation.js");
  assert.match(validation, /"tutorialStep"/);
  assert.match(validation, /"tutorialSkipped"/);
  const css = readProjectFile("styles.css");
  assert.match(css, /\.tutorial-panel/);
});

test("FAZ11 — gizli başarım arayüzü ve sayaç sözleşmesi", () => {
  const game = readGameBundle();
  assert.match(game, /achievement\.hidden\) && !owned/);
  assert.match(game, /ach\.hiddenTitle/);
  assert.match(game, /hidden-achievement/);
  assert.match(game, /\$\{unlocked\.length\}\/\$\{achievements\.length\}/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"ach\.hiddenTitle": "\?\?\?"/);
  assert.match(i18n, /"ach\.hiddenDesc": "Gizli başarım/);
  assert.match(i18n, /"ach\.hiddenDesc": "Hidden achievement/);
  const css = readProjectFile("styles.css");
  assert.match(css, /\.achievement-chip\.hidden-achievement/);
  // Mod/zorluk anahtarları veriyle tutarlı
  const config = readProjectFile("src/core/game-config.js");
  assert.match(config, /endless:/);
  assert.match(config, /challenge:/);
  assert.match(config, /sandbox:/);
  assert.match(config, /easy:/);
  assert.match(config, /hard:/);
  for (const achievement of data.achievements) {
    if (achievement.category === "mod")
      assert.ok(
        /state\.mode === "(endless|challenge|sandbox)"/.test(
          achievement.check.toString(),
        ),
        `${achievement.id} mode kontrolü`,
      );
    if (achievement.category === "zorluk")
      assert.ok(
        /state\.difficulty === "(easy|normal|hard)"/.test(
          achievement.check.toString(),
        ),
        `${achievement.id} difficulty kontrolü`,
      );
  }
});

test("FAZ12 — günlük/haftalık meydan okuma: kimlik, senaryo, yerel skor", () => {
  const chal = data.challenge;
  // Kimlik biçimleri
  const fixed = new Date(2026, 11, 12); // 2026-12-12 (Cumartesi)
  assert.equal(chal.dailyId(fixed), "2026-12-12");
  assert.match(chal.weeklyId(fixed), /^2026-W\d{2}$/);
  assert.equal(chal.idFor("daily", fixed), "2026-12-12");
  // Deterministik senaryo: aynı gün → aynı ülke/zorluk/düzenleme
  const a = chal.scenarioFor("daily", fixed);
  const b = chal.scenarioFor("daily", fixed);
  assert.deepEqual({ ...a }, { ...b });
  const weekScenario = chal.scenarioFor("weekly", fixed);
  assert.ok(weekScenario.countryId);
  assert.ok(["easy", "normal", "hard"].includes(weekScenario.difficulty));
  assert.ok(Number.isFinite(weekScenario.moneyMod));
  assert.ok(Number.isFinite(weekScenario.stabilityMod));
  // Farklı gün → (neredeyse kesin) farklı senaryo (tohum değişir)
  const other = chal.scenarioFor("daily", new Date(2026, 11, 13));
  assert.notEqual(chal.dailyId(new Date(2026, 11, 13)), chal.dailyId(fixed));
  assert.ok(other.countryId);
  // Ülke kimliği gerçek listede
  const countryIds = new Set(data.countries.map((country) => country.id));
  assert.ok(countryIds.has(a.countryId));
  assert.ok(countryIds.has(weekScenario.countryId));

  // Yerel skor: saf çekirdek
  const store = {};
  assert.equal(chal.betterScore(store, "daily", "2026-12-12", 120), true);
  assert.equal(
    chal.betterScore(store, "daily", "2026-12-12", 120),
    false,
    "eşit skor yazılmaz",
  );
  assert.equal(chal.betterScore(store, "daily", "2026-12-12", 150), true);
  assert.equal(
    chal.betterScore(store, "daily", "2026-12-12", 140),
    false,
    "düşük skor yazılmaz",
  );
  assert.equal(chal.bestFor(store, "daily", "2026-12-12"), 150);
  assert.equal(
    chal.bestFor(store, "daily", "2026-12-13"),
    null,
    "eski güne ait skor yok",
  );
  assert.equal(chal.bestFor(store, "weekly", "2026-W50"), null);
  // Bozuk kayıt
  assert.equal(Object.keys(chal.parseStore("bozuk")).length, 0);
  const parsedStore = chal.parseStore('{"daily":{"id":"x","score":10}}');
  assert.equal(parsedStore.daily.id, "x");
  assert.equal(parsedStore.daily.score, 10);
  // Geçersiz girişler
  assert.equal(chal.betterScore(store, "yok", "x", 99), false);
  assert.equal(chal.betterScore(store, "daily", "x", NaN), false);

  // Sözleşmeler
  const html = readProjectFile("index.html");
  assert.match(html, /src="src\/core\/challenge\.js"/);
  assert.match(html, /id="chal-daily-start"/);
  assert.match(html, /id="chal-weekly-start"/);
  assert.match(html, /id="challenge-box"/);
  const worker = readProjectFile("service-worker.js");
  assert.match(worker, /challenge\.js/);
  const game = readGameBundle();
  assert.match(game, /function startChallenge\(kind\)/);
  assert.match(game, /chalDailyStart\.addEventListener/);
  assert.match(game, /state\.challenge = \{ kind, id \}/);
  assert.match(game, /chal\.submit\(state\.challenge\.kind/);
  assert.match(game, /renderChallengeBox\(\)/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"chal\.dailyToast": "Günlük meydan okuma başladı!"/);
  assert.match(i18n, /"chal\.best": "Best: \{n\}"/);
  const validation = readProjectFile("src/core/save-validation.js");
  assert.match(validation, /"challenge"/);
  const css = readProjectFile("styles.css");
  assert.match(css, /\.challenge-box/);
});

test("FAZ13 — kalıcı rekorlar: sanitize, oyun özeti, sözleşme", () => {
  const rec = data.records;
  // Bozuk/eksik kayıt → varsayılanlar
  const clean = rec.sanitize("bozuk-json");
  assert.equal(clean.games, 0);
  assert.equal(clean.bestScore, 0);
  const fromObj = rec.sanitize({
    games: 3,
    wins: 1,
    bestScore: 250,
    bestDay: "yok",
  });
  assert.equal(fromObj.games, 3);
  assert.equal(fromObj.wins, 1);
  assert.equal(fromObj.bestScore, 250);
  assert.equal(fromObj.bestDay, 0, "bozuk gün →0");
  // recordGame: sayaç + en iyi değerler + iyileşme listesi
  const base = rec.emptyRecords();
  const first = rec.recordGame(base, {
    score: 120,
    day: 30,
    money: 900,
    tech: 4,
    achievements: 6,
    won: true,
  });
  assert.equal(first.records.games, 1);
  assert.equal(first.records.wins, 1);
  assert.equal(first.records.bestScore, 120);
  assert.equal(first.records.bestDay, 30);
  assert.equal(first.records.bestMoney, 900);
  assert.equal(first.records.bestTech, 4);
  assert.equal(first.records.bestAchievements, 6);
  assert.ok(first.improved.includes("bestScore"));
  // İkinci oyun: daha düşük skor rekoru bozmaz, gün/artışlar işler
  const second = rec.recordGame(first.records, {
    score: 80,
    day: 45,
    money: 500,
    tech: 7,
    achievements: 5,
    won: false,
  });
  assert.equal(second.records.games, 2);
  assert.equal(second.records.wins, 1, "yenilgi zaferi artırmaz");
  assert.equal(second.records.bestScore, 120, "düşük skor yazılmaz");
  assert.equal(second.records.bestDay, 45, "yüksek gün güncellenir");
  assert.equal(second.records.bestTech, 7);
  assert.equal(second.records.bestAchievements, 6, "düşük başarım yazılmaz");
  assert.ok(!second.improved.includes("bestScore"));
  // Özet yok/bozuk → sadece oyun sayacı
  const third = rec.recordGame(second.records, null);
  assert.equal(third.records.games, 3);
  assert.equal(third.records.bestScore, 120);

  // Sözleşmeler
  const html = readProjectFile("index.html");
  assert.match(html, /src="src\/core\/records\.js"/);
  assert.match(html, /id="profile-button"/);
  assert.match(html, /id="profile-dialog"/);
  assert.match(html, /id="profile-stats"/);
  const worker = readProjectFile("service-worker.js");
  assert.match(worker, /records\.js/);
  const game = readGameBundle();
  assert.match(game, /records\.submit\(\{/);
  assert.match(game, /function renderProfile\(\)/);
  assert.match(game, /openProfile/);
  assert.match(game, /recordOutcome\.improved/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"prof\.openAria": "Profili aç"/);
  assert.match(i18n, /"prof\.bestScore": "Best power score"/);
  assert.match(i18n, /"prof\.trophy"/);
  const css = readProjectFile("styles.css");
  assert.match(css, /\.profile-dialog/);
  assert.match(css, /\.profile-row/);
});

test("FAZ14 — başlangıç senaryoları: etkiler, menü, sözleşme", () => {
  const scen = data.scenarios;
  assert.equal(scen.SCENARIOS.length, 3);
  assert.ok(scen.findScenario("none"));
  assert.ok(scen.findScenario("kriz"));
  assert.ok(scen.findScenario("zengin"));
  assert.equal(scen.findScenario("yok"), null);

  // None → değişiklik yok, null döner
  const plain = {
    stability: 50,
    money: 700,
    food: 150,
    energy: 60,
    scenario: "none",
  };
  assert.equal(scen.apply(plain, "none"), null);
  assert.equal(plain.money, 700);
  assert.equal(plain.scenario, "none");

  // Krizde Ülke: −25 istikrar, −200 hazine, −60 gıda, hizipler −10
  const crisis = {
    stability: 50,
    money: 700,
    food: 150,
    energy: 60,
    factions: { sanayiciler: 50, ciftciler: 40, ordu: 60, aydinlar: 55 },
  };
  const crisisOutcome = scen.apply(crisis, "kriz");
  assert.equal(crisisOutcome.id, "kriz");
  assert.equal(crisis.stability, 25);
  assert.equal(crisis.money, 500);
  assert.equal(crisis.food, 90);
  assert.equal(crisis.factions.ciftciler, 30);
  assert.equal(crisis.factions.ordu, 50);
  assert.equal(crisis.scenario, "kriz");
  assert.ok(crisisOutcome.detail.includes("25"));

  // Krizde tabanlar sıfırı geçmez
  const poor = {
    stability: 10,
    money: 50,
    food: 20,
    energy: 10,
    factions: { ordu: 5 },
  };
  scen.apply(poor, "kriz");
  assert.equal(poor.stability, 0);
  assert.equal(poor.money, 0);
  assert.equal(poor.food, 0);
  assert.equal(poor.factions.ordu, 0);

  // Zengin İstikrarsız: +1000 hazine, −30 istikrar, −30 enerji
  const rich = { stability: 55, money: 700, food: 150, energy: 60 };
  const richOutcome = scen.apply(rich, "zengin");
  assert.equal(richOutcome.id, "zengin");
  assert.equal(rich.money, 1700);
  assert.equal(rich.stability, 25);
  assert.equal(rich.energy, 30);
  assert.equal(rich.scenario, "zengin");

  // Geçersiz id → null, state bozulmaz
  const safe = { stability: 40, money: 100 };
  assert.equal(scen.apply(safe, "mars"), null);
  assert.equal(safe.stability, 40);
  assert.equal(scen.apply(null, "kriz"), null);

  // Sözleşmeler
  const html = readProjectFile("index.html");
  assert.match(html, /src="src\/core\/scenarios\.js"/);
  assert.match(html, /id="scenario-picker"/);
  assert.match(html, /data-scenario="kriz"/);
  assert.match(html, /data-scenario="zengin"/);
  const worker = readProjectFile("service-worker.js");
  assert.match(worker, /scenarios\.js/);
  const game = readGameBundle();
  assert.match(game, /scenarios\.apply\(\s*state,\s*selectedScenarioId/);
  assert.match(game, /selectedScenarioId = "none"/);
  assert.match(game, /scenarioPicker\.addEventListener/);
  assert.match(game, /scenario: "none"/);
  const i18n = readProjectFile("src/core/i18n.js");
  assert.match(i18n, /"scen\.kriz": "Krizde Ülke"/);
  assert.match(i18n, /"scen\.zengin": "Rich but Unstable"/);
  assert.match(i18n, /"scen\.toast"/);
  const validation = readProjectFile("src/core/save-validation.js");
  assert.match(validation, /"scenario"/);
  const css = readProjectFile("styles.css");
  assert.match(css, /\.scenario-chip\.active/);
});

test("FAZ16 — v1/v2 kayıtları sorunsuz v3'e göç eder ve tüm sistemler ayağa kalkar", () => {
  const fixture = JSON.parse(readProjectFile("tests/fixtures/save-v1.json"));
  // 1) v1 doğrulamadan geçer (imzasız v1 kabul)
  assert.equal(data.saveIntegrity.verifyPayload(fixture), true);
  assert.equal(data.validateSave(fixture), true);
  // 2) migrate → v3 + kronik tohumu (olaylardan)
  const migrated = data.chronicle.migrate(fixture);
  assert.equal(migrated.version, 3);
  assert.ok(Array.isArray(migrated.chronicle));
  assert.ok(migrated.chronicle.length >= 1, "olaylardan kronik doğdu");
  assert.ok(
    migrated.chronicle.every((entry) => entry.type === "olay"),
    "tohum kayıtları olay türünde",
  );
  // 3) v3 şeması doğrulamayı korur
  const signed = data.saveIntegrity.signPayload({ ...migrated });
  assert.equal(data.validateSave(signed), true);

  // 4) applyLoadedGame normalizasyon zinciri (state üzerinde birebir)
  const state = { ...migrated.state };
  data.sanitizeState(state);
  if (!Array.isArray(state.history)) state.history = [];
  if (!Array.isArray(state.achievements)) state.achievements = [];
  state.chronicle = data.chronicle.sanitize(
    Array.isArray(migrated.chronicle) ? migrated.chronicle : state.chronicle,
    state.day,
  );
  data.espionage.normalizeState(state);
  data.factions.normalizeState(state);
  data.routes.normalizeState(state);
  data.crises.normalizeState(state);
  data.tutorial.normalizeState(state);
  // challenge/scenario sanitizasyonu (applyLoaded karşılığı)
  if (state.challenge === undefined) state.challenge = null;
  if (
    typeof state.scenario !== "string" ||
    !data.scenarios.findScenario(state.scenario)
  )
    state.scenario = "none";

  // Tüm yeni sistemler ayağa kalktı mı?
  assert.ok(Array.isArray(state.chronicle) && state.chronicle.length >= 1);
  for (const id of data.factions.FACTIONS.map((f) => f.id))
    assert.equal(state.factions[id], 50, `hizip ${id} varsayılan`);
  assert.equal(Array.isArray(state.routes), true);
  assert.equal(state.counterIntel, data.espionage.COUNTER_MIN ?? 0);
  assert.ok(state.intel && typeof state.intel === "object");
  assert.equal(state.crisisLastDay, 0);
  assert.equal(state.tutorialStep, 0);
  assert.equal(state.tutorialDone, false);
  assert.equal(state.tutorialSkipped, false);
  assert.equal(state.challenge, null);
  assert.equal(state.scenario, "none");

  // 5) v2 = imzalı modern kayıt; migrate aynısını yapar
  const v2 = data.saveIntegrity.signPayload({ ...fixture, version: 2 });
  assert.equal(data.validateSave(v2), true);
  const migratedV2 = data.chronicle.migrate(v2);
  assert.equal(migratedV2.version, 3);
  assert.ok(Array.isArray(migratedV2.chronicle));

  // 6) Rekorlar (tarayıcı düzeyi) kayıt şemasından bağımsızdır
  const records = data.records.sanitize(null);
  assert.equal(records.games, 0);

  // Sözleşmeler
  const game = readGameBundle();
  assert.match(game, /state\.scenario = "none"/);
  assert.match(game, /state\.challenge = null/);
  assert.match(game, /chronicle\.migrate\(saved\)/);
});

test("FAZ17 — telemetri: varsayılan kapalı, yerel kayıt,100 sınırı, dışa aktarma", () => {
  const telemetry = data.telemetry;
  assert.ok(telemetry, "telemetry modülü");
  // Varsayılan kapalı: kayıt reddedilir
  telemetry.setEnabled(false);
  telemetry.clear();
  assert.equal(telemetry.isEnabled(), false);
  assert.equal(telemetry.record("error", "deneme"), false);
  assert.equal(telemetry.log().length, 0);

  // Aç → kayıt çalışır + localStorage'a düşer (yerel)
  telemetry.setEnabled(true);
  assert.equal(telemetry.isEnabled(), true);
  assert.equal(telemetry.record("error", "birinci hata"), true);
  assert.equal(telemetry.log().length, 1);
  assert.equal(telemetry.log()[0].source, "error");
  assert.equal(telemetry.log()[0].message, "birinci hata");
  // Boş VM'de localStorage yoktur; persist yan etkisiz düşer (sözleşme).
  assert.equal(typeof telemetry.STORAGE_KEY, "string");

  // Sınır:100 giriş
  for (let i = 0; i < 130; i += 1) telemetry.record("error", `h${i}`);
  assert.equal(telemetry.log().length, 100);
  assert.equal(telemetry.log()[99].message, "h129");

  // Dışa aktarma şekli
  const exported = telemetry.exportLog();
  assert.equal(exported.enabled, true);
  assert.equal(exported.entries.length, 100);

  // Kapat → yeniden kayıt reddi
  telemetry.setEnabled(false);
  assert.equal(telemetry.record("error", "artık yok"), false);

  // Temizle + sözleşme
  telemetry.clear();
  assert.equal(telemetry.log().length, 0);
  const game = readGameBundle();
  assert.match(game, /telemetry\?*\.exportLog\(\)/);
  const html = readProjectFile("index.html");
  assert.ok(html.includes('id="telemetry-toggle"'), "profil anahtarı");
  assert.ok(html.includes('id="telemetry-export"'), "günlük indirme");
});

test("FAZ18 — içerik çift dilli, pick aktif dil verir, EN uyarısı kaldırıldı", () => {
  const pick = data.i18n.pick;
  const bilingual = (value) =>
    value &&
    typeof value === "object" &&
    typeof value.tr === "string" &&
    value.tr.length > 0 &&
    typeof value.en === "string" &&
    value.en.length > 0;

  // Rastgele olaylar: title/description + seçimler
  for (const event of data.randomEvents) {
    assert.ok(bilingual(event.title), `olay başlığı: ${event.id ?? ""}`);
    assert.ok(bilingual(event.description));
    for (const choice of event.choices) {
      assert.ok(bilingual(choice.title));
      assert.ok(bilingual(choice.detail));
    }
  }
  // Başarımlar
  for (const achievement of data.achievements) {
    assert.ok(bilingual(achievement.title));
    assert.ok(bilingual(achievement.description));
  }
  // Araştırma + projeler
  for (const topic of data.researchTopics) {
    assert.ok(bilingual(topic.name));
    assert.ok(bilingual(topic.description));
  }
  for (const project of Object.values(data.projects))
    assert.ok(bilingual(project.name));
  // Danışman ipuçları (getAdvisorTip TR pick döner — VM'de i18n yükli)
  const tip = data.advisor.getAdvisorTip({
    ended: false,
    food: 50,
    energy: 50,
    money: 500,
    science: 10,
    stability: 70,
    day: 1,
    diplomacy: [],
  });
  assert.ok(tip && typeof tip.title === "string" && tip.title.length > 0);

  // pick davranışı: varsayılan dil TR; düz metin aynen döner
  assert.equal(pick({ tr: "merhaba", en: "hello" }), "merhaba");
  assert.equal(pick("düz metin"), "düz metin");
  assert.equal(pick(null), null);
  // EN sözlüğü de çift dilli içerik anahtarlarını taşır (uyarı anahtarı yok)
  assert.equal(typeof data.i18n.DICT.en["proj.industry.name"], "string");
  assert.equal(typeof data.i18n.DICT.en["sci.complete"], "string");

  // EN uyarısı kaldırıldı: anahtar + eleman yok
  assert.equal(data.i18n.DICT.tr["lang.contentNotice"], undefined);
  assert.equal(data.i18n.DICT.en["lang.contentNotice"], undefined);
  const html = readProjectFile("index.html");
  assert.equal(html.includes("lang-notice"), false);
});

test("FAZ20 — hikâye ve hayatta kalma modları entegre", () => {
  // Mod seçici beş mod sunuyor
  const html = readProjectFile("index.html");
  for (const mode of ["endless", "challenge", "sandbox", "story", "survival"])
    assert.ok(html.includes(`value="${mode}"`), `seçicide ${mode}`);
  // i18n etiketleri TR+EN
  for (const key of ["mode.story", "mode.survival"])
    assert.equal(typeof data.i18n.DICT.tr[key], "string");
  for (const key of ["mode.story", "mode.survival"])
    assert.equal(typeof data.i18n.DICT.en[key], "string");
  // Hikâye sonu metinleri + baskı metinleri çift dilli
  for (const key of [
    "story.kicker",
    "story.doneTitle",
    "story.doneDetail",
    "surv.pressureTitle",
    "surv.pressureDetail",
  ]) {
    assert.equal(typeof data.i18n.DICT.tr[key], "string");
    assert.equal(typeof data.i18n.DICT.en[key], "string");
  }
  // Oyun kodu: hikâye sonu + baskı + hikâye sonuç ekranı
  const game = readGameBundle();
  assert.match(game, /mode === "story" && state\.day >= STORY_DAY_LIMIT/);
  assert.match(game, /state\.storyCompleted = true/);
  assert.match(game, /mode === "survival" &&/);
  assert.match(game, /SURVIVAL_PRESSURE_HIT/);
  assert.match(game, /state\.storyCompleted\)/);
  // startGame + sanitizeState yeni anahtarları biliyor
  const actions = fs.readFileSync(
    path.join(root, "src/app/actions.js"),
    "utf8",
  );
  assert.match(actions, /storyCompleted: false/);
  assert.match(actions, /survivalPressureNoted: false/);
  const validation = fs.readFileSync(
    path.join(root, "src/core/save-validation.js"),
    "utf8",
  );
  assert.match(validation, /"storyCompleted"/);
  assert.match(validation, /"survivalPressureNoted"/);
});
