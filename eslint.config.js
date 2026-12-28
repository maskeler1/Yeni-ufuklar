"use strict";

const fs = require("node:fs");
const path = require("node:path");
const js = require("@eslint/js");
const globals = require("globals");

// Klasik scriptler paylaşılan üst düzey isimleri başka dosyalarda tanımlar;
// ESLint'in çapraz dosya bilgisi olmadığı için bu listeyi dosyalardan üretiriz.
function collectAppGlobals() {
  const appDir = path.join(__dirname, "src/app");
  const names = new Set();
  for (const file of fs
    .readdirSync(appDir)
    .filter((name) => name.endsWith(".js"))) {
    const source = fs.readFileSync(path.join(appDir, file), "utf8");
    for (const match of source.matchAll(
      /^(?:const|let|function|async\s+function)\s+([A-Za-z_$][\w$]*)/gm,
    )) {
      names.add(match[1]);
    }
    for (const match of source.matchAll(/^const\s*\{([^}]+)\}\s*=/gm)) {
      match[1].split(",").forEach((part) => {
        const name = part.split(":").pop().trim();
        if (/^[A-Za-z_$][\w$]*$/.test(name)) names.add(name);
      });
    }
  }
  const globalsMap = {};
  for (const name of names) globalsMap[name] = "readonly";
  return globalsMap;
}

const appGlobals = collectAppGlobals();

const noUnusedVars = [
  "error",
  {
    args: "after-used",
    argsIgnorePattern: "^_",
    caughtErrors: "none",
  },
];

module.exports = [
  {
    ignores: [
      "node_modules/**",
      "dist/**",
      "icons/**",
      "coverage/**",
      "tauri-web/**",
      "src-tauri/**",
      // Oyuncu ajanlarının yerel çıktıları ve geçici betikleri (git dışı)
      "ajan-ciktilari/**",
    ],
  },
  js.configs.recommended,
  {
    files: ["src/**/*.js", "pwa.js", "service-worker.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: {
        ...globals.browser,
        ...globals.serviceworker,
        ...appGlobals,
        globalThis: "readonly",
      },
    },
    rules: {
      "no-var": "error",
      "prefer-const": "error",
      eqeqeq: ["error", "smart"],
      "no-unused-vars": noUnusedVars,
    },
  },
  {
    // Uygulama iskeleti: üst düzey değişkenler ve fonksiyonlar klasik script
    // olarak dosyalar arasında paylaşılır; tek dosyalık analiz bunu göremez.
    files: ["src/app/*.js"],
    rules: {
      "prefer-const": "off",
      "no-redeclare": ["error", { builtinGlobals: false }],
      "no-global-assign": "off",
      "no-unused-vars": "off",
    },
  },
  {
    files: [
      "tests/**/*.js",
      "eslint.config.js",
      "*.cjs",
      "main.cjs",
      "preload.cjs",
    ],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs",
      globals: {
        ...globals.node,
      },
    },
    rules: {
      "no-unused-vars": noUnusedVars,
    },
  },
  {
    // Geliştirme araçları (veri üretici betikleri) Node ortamında çalışır
    files: ["tools/**/*.mjs", "tools/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.node,
      },
    },
    rules: {
      "no-unused-vars": noUnusedVars,
    },
  },
  {
    // E2E dosyalarındaki evaluate geri çağrıları tarayıcı bağlamında çalışır
    files: ["tests/e2e/**/*.js"],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
        ...appGlobals,
      },
    },
  },
];
