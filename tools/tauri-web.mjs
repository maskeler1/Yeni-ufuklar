// Tauri paketine girecek web dosyalarını tauri-web/ klasörüne kopyalar.
// Oyunun kendi dosyaları değişmez; Tauri yalnız bu kopyayı paketler, çünkü
// depo kökünde node_modules ve src-tauri gibi pakete girmemesi gereken
// klasörler var.
//
// Kullanım: node tools/tauri-web.mjs  (Tauri bunu derlemeden önce kendisi
// çalıştırır, bkz. src-tauri/tauri.conf.json → build.beforeBuildCommand)

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "tauri-web");

const files = ["index.html", "styles.css", "manifest.webmanifest"];
const dirs = ["src", "icons"];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

for (const name of [...files, ...dirs]) {
  const from = path.join(root, name);
  if (!existsSync(from)) {
    console.error(`tauri-web: ${name} bulunamadı`);
    process.exit(1);
  }
  cpSync(from, path.join(out, name), { recursive: true });
}

// Uygulama içinde service worker kaydedilmez: dosyalar zaten pakette ve
// güncellemeyi uygulama kurulumu getirir. Eski önbellek yeni sürümü
// gölgelemesin diye pwa.js yerine boş bir dosya konur.
writeFileSync(
  path.join(out, "pwa.js"),
  '"use strict";\n// Tauri paketinde service worker kullanılmaz.\n',
);

console.log(`tauri-web: ${files.length + dirs.length + 1} öğe hazır → ${out}`);
