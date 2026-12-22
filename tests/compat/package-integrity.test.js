"use strict";

// NOVA — Dağıtılan paket bütünlüğü testleri.
//
// Kök neden sınıfı: main.cjs `./electron/save-bridge.cjs` dosyasını
// require ediyordu ama package.json build.files listesinde `electron/**`
// yoktu → paketlenmiş uygulama (AppImage / NSIS) açılışta
// "Cannot find module" ile çöküyordu. Daha önce hiçbir test paketi
// çalıştırmadığı için hata yakalanmamıştı.
//
// Bu dosya, paketleme listesinin yerel require'ları kapsadığını ve
// Electron güvenlik ayarlarının korunduğunu doğrular.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "../..");
const pkg = JSON.parse(
  fs.readFileSync(path.join(root, "package.json"), "utf8"),
);

function readProjectFile(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

// build.files girdilerini basit glob'a çevirir:
//   "main.cjs"            → tam eşleşme
//   "src/**/*"            → src/ altındaki her şey
//   "electron/**/*"       → electron/ altındaki her şey
function matches(entry, relPath) {
  const norm = relPath.split(path.sep).join("/");
  if (entry.endsWith("/**/*")) {
    const prefix = entry.slice(0, -"/**/*".length);
    return norm === prefix || norm.startsWith(`${prefix}/`);
  }
  if (entry.includes("*")) {
    const rx = new RegExp(
      `^${entry
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*\*/g, ".*")
        .replace(/(?<!\.)\*/g, "[^/]*")}$`,
    );
    return rx.test(norm);
  }
  return entry === norm;
}

function isPackaged(relPath) {
  return pkg.build.files.some((entry) => matches(entry, relPath));
}

// main.cjs içindeki göreli require'ları çıkar.
function relativeRequires(file) {
  const src = readProjectFile(file);
  const out = [];
  const rx = /require\(\s*["'](\.[^"']+)["']\s*\)/g;
  let m;
  while ((m = rx.exec(src)) !== null) out.push(m[1]);
  return out;
}

// ── 1. Paketleme listesi yerel require'ları kapsamalı ──────────────────────

test("main.cjs tüm göreli require'ları build.files tarafından paketlenir", () => {
  const missing = [];
  for (const req of relativeRequires("main.cjs")) {
    const rel = path.posix.normalize(path.posix.join(".", req));
    if (!isPackaged(rel)) missing.push(rel);
  }
  assert.deepEqual(
    missing,
    [],
    `Paketlenmeyen dosyalar (uygulama açılışta çöker): ${missing.join(", ")}`,
  );
});

test("preload.cjs tüm göreli require'ları build.files tarafından paketlenir", () => {
  const missing = [];
  for (const req of relativeRequires("preload.cjs")) {
    const rel = path.posix.normalize(path.posix.join(".", req));
    if (!isPackaged(rel)) missing.push(rel);
  }
  assert.deepEqual(missing, [], `Paketlenmeyen: ${missing.join(", ")}`);
});

test("main.cjs'in require ettiği electron/ köprüsü pakette mevcut", () => {
  // Regresyon: bu dosya paket dışında kaldığında AppImage/NSIS açılışta
  // "Cannot find module './electron/save-bridge.cjs'" ile çöküyordu.
  const bridge = "electron/save-bridge.cjs";
  assert.ok(
    fs.existsSync(path.join(root, bridge)),
    `${bridge} depoda bulunmalı`,
  );
  assert.equal(
    isPackaged(bridge),
    true,
    `${bridge} build.files tarafından paketlenmeli`,
  );
});

test("electron köprüsü gerçekten require ediliyor (uydurma test değil)", () => {
  const main = readProjectFile("main.cjs");
  assert.match(main, /require\(\s*["']\.\/electron\/save-bridge\.cjs["']\s*\)/);
});

// ── 2. build.files temel girdileri korunuyor ───────────────────────────────

test("build.files dağıtım için temel girdileri içeriyor", () => {
  for (const entry of [
    "index.html",
    "styles.css",
    "main.cjs",
    "src/**/*",
    "icons/**/*",
    "manifest.webmanifest",
    "service-worker.js",
    "pwa.js",
    "preload.cjs",
    "electron/**/*",
  ]) {
    assert.ok(
      pkg.build.files.includes(entry),
      `build.files içinde ${entry} yok`,
    );
  }
});

// ── 3. Electron güvenlik ayarları korunuyor ────────────────────────────────

test("Electron güvenlik ayarları değiştirilmemiş", () => {
  const main = readProjectFile("main.cjs");
  assert.match(main, /contextIsolation:\s*true/);
  assert.match(main, /sandbox:\s*true/);
  assert.match(main, /webSecurity:\s*true/);
  assert.match(main, /allowRunningInsecureContent:\s*false/);
  assert.match(main, /webviewTag:\s*false/);
  assert.match(main, /allowRunningInsecureContent:\s*false/);
});

test("Electron pencere başlığı ve uygulama kimliği NOVA", () => {
  const main = readProjectFile("main.cjs");
  assert.match(main, /title:\s*"NOVA —/);
  assert.match(main, /setAppUserModelId\("com\.nova\.strategy"\)/);
  assert.equal(pkg.build.productName, "NOVA");
  assert.equal(pkg.build.appId, "com.nova.strategy");
  assert.equal(pkg.name, "nova");
  assert.equal(pkg.version, "0.19.0");
});

// ── 4. NSIS kurulum ve kısayol yapılandırması ──────────────────────────────

test("NSIS kurulumu kısayolları oluşturur ve NOVA adını taşır", () => {
  const nsis = pkg.build.nsis;
  assert.ok(nsis, "build.nsis tanımlı olmalı");
  assert.equal(nsis.createDesktopShortcut, true);
  assert.equal(nsis.createStartMenuShortcut, true);
  // Windows hedefi nsis + portable olmalı (kurulum + taşınabilir).
  const targets = pkg.build.win.target;
  assert.ok(targets.includes("nsis"), "win.target nsis içermeli");
  assert.ok(targets.includes("portable"), "win.target portable içermeli");
});

test("paket sürümü ile lock sürümü eşleşir", () => {
  const lock = JSON.parse(
    fs.readFileSync(path.join(root, "package-lock.json"), "utf8"),
  );
  assert.equal(lock.name, pkg.name);
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[""].name, pkg.name);
  assert.equal(lock.packages[""].version, pkg.version);
});
