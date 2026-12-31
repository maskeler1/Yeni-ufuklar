// Ölçüm betiklerinin ortak yardımcıları (ek tur, Tufan ve Ada; aşama 5'te
// `ajan-ciktilari/2026-12-30/ek/betikler/` altından taşındı). Oyun koduna
// dokunmaz: başsız oyunu `tests/helpers/simulate.js` ile kurar.
//
// Her betik sonucu JSON olarak yazdırır; `--cikti dosya` verilirse dosyaya
// da yazar. Örnek: node tools/oyuncu/olcum/maden.mjs --cikti /tmp/maden.json
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const sim = require("../../../tests/helpers/simulate.js");
export const { loadGame, root, strategies } = sim;
export const D = "globalThis.YeniUfuklarData";

export const ISO = Object.fromEntries(
  [
    ...fs
      .readFileSync(`${root}/index.html`, "utf8")
      .matchAll(/data-country="(\w+)"\s+data-iso="(\w+)"/g),
  ].map((m) => [m[1], m[2]]),
);

const SESSIZ = [
  "render = function () {};",
  "renderTutorial = function () {};",
  "globalThis.__toasts = []; showToast = function (m) { globalThis.__toasts.push(String(m)); };",
  `${D}.sfx.play = function () {};`,
  `${D}.sfx.startMusic = function () {};`,
  `${D}.sfx.stopMusic = function () {};`,
].join(" ");

// Yeni bir başsız oyun. `kurulum(s)` startGame'den önce koşar (senaryo vb.).
export function yeniOyun({
  ulke = "turkiye",
  zorluk = "normal",
  tohum = 1,
  sessizKayit = true,
  kurulum = null,
} = {}) {
  const s = loadGame({ seed: tohum });
  // Kayıt kodunun sıkıştırma akışları ve dosya nesneleri Node'dan.
  Object.assign(s.ctx, {
    DecompressionStream: globalThis.DecompressionStream,
    CompressionStream: globalThis.CompressionStream,
    Response: globalThis.Response,
    TextEncoder,
    TextDecoder,
    Blob: globalThis.Blob,
    ReadableStream: globalThis.ReadableStream,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
  });
  s.run(`selectedCountryId = ${JSON.stringify(ulke)};`);
  s.run(
    `elements.difficulty.value = ${JSON.stringify({ kolay: "easy", zor: "hard" }[zorluk] ?? (zorluk || "normal"))};`,
  );
  s.run(
    `${D}.worldMap.playerIsoFor = (id) => (${JSON.stringify(ISO)})[id] ?? null;`,
  );
  if (kurulum) kurulum(s);
  s.run("startGame();");
  s.run(SESSIZ);
  if (sessizKayit)
    s.run("persistGame = function () { return Promise.resolve(true); };");
  const hatalar = [];
  s.ctx.console = {
    ...console,
    log() {},
    info() {},
    error: (...a) =>
      hatalar.push(["error", a.map(String).join(" ").slice(0, 300)]),
    warn: (...a) =>
      hatalar.push(["warn", a.map(String).join(" ").slice(0, 300)]),
  };
  s.hatalar = hatalar;
  s.j = (expr) => JSON.parse(s.read(`JSON.stringify(${expr})`));
  // n gün: olayda ilk seçenek.
  s.gun = (n = 1) => {
    for (let i = 0; i < n; i += 1) {
      if (s.read("state.ended")) break;
      s.run("currentEvent && resolveEvent(0); advanceDay();");
    }
  };
  // İyi oyuncu (simulate.js) ile hedef güne kadar oynar.
  s.iyiOyna = (hedef, secenek = {}) => {
    while (s.read("state.day") < hedef && !s.read("state.ended")) {
      strategies.good(s, secenek);
      s.gun(1);
    }
  };
  // Oyun içinde eşzamansız ifadeyi bekler.
  s.bekle = async (expr) => {
    const r = await s.read(`(async () => (${expr}))()`);
    return r === undefined ? null : JSON.parse(JSON.stringify(r));
  };
  return s;
}

// Bütün durumu tarar: NaN/Infinity, eksi stok, 0–100 dışı istikrar/ilişki.
export function tara(s) {
  const sorun = [];
  const nan = s.j(`(() => {
    const out = [];
    const seen = new Set();
    (function walk(v, p, d) {
      if (d > 9 || out.length > 30) return;
      if (typeof v === "number") { if (!Number.isFinite(v)) out.push(p + "=" + v); return; }
      if (!v || typeof v !== "object" || seen.has(v)) return;
      seen.add(v);
      for (const k of Object.keys(v)) walk(v[k], p + "." + k, d + 1);
    })(state, "state", 0);
    return out;
  })()`);
  for (const n of nan) sorun.push("sayı-değil " + n);
  const st = s.j(
    "({ money: state.money, food: state.food, science: state.science, industry: state.industry, power: state.power, farms: state.farms, labs: state.labs, tech: state.tech, stability: state.stability, diplomacy: state.diplomacy, stock: state.goods && state.goods.stock, factions: state.factions })",
  );
  for (const k of [
    "money",
    "food",
    "science",
    "industry",
    "power",
    "farms",
    "labs",
    "tech",
  ])
    if (st[k] < 0) sorun.push(`eksi ${k}=${st[k]}`);
  if (!(st.stability >= 0 && st.stability <= 100))
    sorun.push(`istikrar=${st.stability}`);
  for (const d of st.diplomacy || [])
    if (!(d.relation >= 0 && d.relation <= 100))
      sorun.push(`ilişki ${d.countryId}=${d.relation}`);
  for (const [k, v] of Object.entries(st.stock || {}))
    if (v < 0) sorun.push(`eksi mal ${k}=${v}`);
  for (const [k, v] of Object.entries(st.factions || {}))
    if (typeof v === "number" && (v < 0 || v > 100))
      sorun.push(`hizip ${k}=${v}`);
  return sorun;
}

// Komut satırı: `--anahtar değer` çiftleri; konumsal değerler `_` içinde.
export function argumanlar(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) {
      out._.push(a);
      continue;
    }
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[a.slice(2)] = true;
    else {
      out[a.slice(2)] = next;
      i += 1;
    }
  }
  return out;
}

// Sonucu yazdırır; `--cikti` verildiyse dosyaya da yazar.
export function yaz(sonuc, arg = argumanlar()) {
  const metin = JSON.stringify(sonuc, null, 1);
  if (typeof arg.cikti === "string") fs.writeFileSync(arg.cikti, metin + "\n");
  console.log(metin);
}
