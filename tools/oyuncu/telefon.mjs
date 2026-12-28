#!/usr/bin/env node
/* global document, window, getComputedStyle, advanceDay, render, state -- page.evaluate geri çağrıları tarayıcıda çalışır */
// Telefon (ve dar ekran) oyuncusu: oyunu gerçek bir tarayıcıda açar,
// her sekmeyi gezer, ekran görüntüsü alır ve şunları denetler:
// sayfa/konsol hataları, yatay taşma, 44 px'ten küçük dokunma hedefleri,
// ekran dışında kalan düğmeler, boş panel. Oyunu birkaç gün hızlı oynatır.
//
//   node tools/oyuncu/telefon.mjs [--cikti klasör] [--genislik 360,412,1366]
// Tarayıcı: Playwright Chromium; başka bir Chromium için NOVA_CHROMIUM=yol.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const kok = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const arg = Object.fromEntries(
  process.argv
    .slice(2)
    .join(" ")
    .split("--")
    .filter(Boolean)
    .map((p) => {
      const [k, ...v] = p.trim().split(" ");
      return [k, v.join(" ") || true];
    }),
);
const tarih = new Date().toISOString().slice(0, 10);
const cikti = path.resolve(
  typeof arg.cikti === "string"
    ? arg.cikti
    : path.join("ajan-ciktilari", tarih, "telefon"),
);
fs.mkdirSync(cikti, { recursive: true });
const genislikler = String(arg.genislik || "360,412,1366")
  .split(",")
  .map(Number);
const SEKMELER = [
  "harita",
  "ekonomi",
  "devlet",
  "ordu",
  "diplomasi",
  "arastirma",
  "kayitlar",
];
const TURLER = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
};

function sunucu() {
  const server = http.createServer((req, res) => {
    const yol = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const dosya = path.join(kok, yol === "/" ? "index.html" : yol);
    if (!dosya.startsWith(kok) || !fs.existsSync(dosya)) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, {
      "content-type": TURLER[path.extname(dosya)] || "application/octet-stream",
    });
    fs.createReadStream(dosya).pipe(res);
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

const server = await sunucu();
const url = `http://127.0.0.1:${server.address().port}/index.html`;
const browser = await chromium.launch({
  headless: true,
  ...(process.env.NOVA_CHROMIUM
    ? { executablePath: process.env.NOVA_CHROMIUM, args: ["--no-sandbox"] }
    : {}),
});

const bulgular = [];
const ekle = (onem, genislik, sekme, baslik, ayrinti = "") =>
  bulgular.push({ onem, genislik, sekme, baslik, ayrinti });

for (const genislik of genislikler) {
  const telefon = genislik < 600;
  const page = await browser.newPage({
    viewport: { width: genislik, height: telefon ? 780 : 768 },
    isMobile: telefon,
    hasTouch: telefon,
    deviceScaleFactor: telefon ? 2 : 1,
  });
  const hatalar = [];
  page.on("pageerror", (e) => hatalar.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") hatalar.push(`console.error: ${m.text()}`);
  });
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(cikti, `${genislik}-acilis.png`) });
  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(500);
  // İlk ekran öğreticiyle birlikte görülür; sonra öğretici atlanır ki
  // sekme görüntüleri içeriği göstersin.
  await page.screenshot({
    path: path.join(cikti, `${genislik}-baslangic.png`),
  });
  await page.evaluate(() => {
    globalThis.YeniUfuklarData.tutorial.skip(state);
    render();
  });
  await page.keyboard.press("Escape");

  // Menü: açılınca bütün düğmeler ekranda ve dokunulabilir olmalı.
  const menu = await page.evaluate(() => {
    document.getElementById("tools-button")?.click();
    const panel = document.getElementById("tools-panel");
    if (!panel || panel.hidden) return { acik: false, gizli: [] };
    const gizli = [];
    for (const b of panel.querySelectorAll("button, a[href], select")) {
      const r = b.getBoundingClientRect();
      const ust = document.elementFromPoint(
        Math.min(window.innerWidth - 1, Math.max(0, r.left + r.width / 2)),
        Math.min(window.innerHeight - 1, Math.max(0, r.top + r.height / 2)),
      );
      const ad = (b.getAttribute("aria-label") || b.textContent || b.id)
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 30);
      if (
        r.width === 0 ||
        r.bottom > window.innerHeight ||
        r.top < 0 ||
        !(ust === b || b.contains(ust))
      )
        gizli.push(ad);
    }
    return {
      acik: true,
      toplam: panel.querySelectorAll("button").length,
      gizli,
    };
  });
  await page.screenshot({ path: path.join(cikti, `${genislik}-menu.png`) });
  if (!menu.acik) ekle("B", genislik, "menü", "☰ Menü açılmadı");
  else if (menu.gizli.length)
    ekle(
      "B",
      genislik,
      "menü",
      `Menüde ${menu.gizli.length} düğme görünmüyor ya da dokunulamıyor`,
      menu.gizli.join(", "),
    );
  await page.evaluate(() => document.getElementById("tools-button")?.click());

  // Aynı küçük düğme her sekmede görünür: bir kez, sekmeleriyle yazılır.
  const kucukler = new Map();
  for (const sekme of SEKMELER) {
    await page.evaluate((t) => {
      document.querySelector(`.side-tab[data-tab="${t}"]`)?.click();
    }, sekme);
    await page.waitForTimeout(250);
    const olcum = await page.evaluate((telefonMu) => {
      const gorunur = (el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return (
          r.width > 0 &&
          r.height > 0 &&
          s.visibility !== "hidden" &&
          s.display !== "none"
        );
      };
      const kucuk = [];
      const disarida = [];
      for (const el of document.querySelectorAll(
        "button, a[href], select, input:not([type=hidden]), [role=tab]",
      )) {
        if (
          !gorunur(el) ||
          el.closest("dialog:not([open])") ||
          el.classList.contains("skip-link")
        )
          continue;
        const r = el.getBoundingClientRect();
        const ad = (
          el.getAttribute("aria-label") ||
          el.textContent.trim() ||
          (el.id ? `#${el.id}` : "") ||
          `${el.tagName.toLowerCase()}.${el.className}`
        )
          .trim()
          .replace(/\s+/g, " ")
          .slice(0, 40);
        if (telefonMu && (r.width < 44 || r.height < 44))
          kucuk.push(`${ad} (${Math.round(r.width)}×${Math.round(r.height)})`);
        if (r.right > window.innerWidth + 1 || r.left < -1) disarida.push(ad);
      }
      const panel = document.querySelector(
        ".tab-panel.active, [role=tabpanel]:not([hidden])",
      );
      return {
        tasma:
          document.documentElement.scrollWidth > window.innerWidth + 1
            ? document.documentElement.scrollWidth - window.innerWidth
            : 0,
        kucuk: kucuk.slice(0, 30),
        kucukSayi: kucuk.length,
        disarida: disarida.slice(0, 15),
        panelMetni: panel ? panel.innerText.trim().length : null,
      };
    }, telefon);
    await page.screenshot({
      path: path.join(cikti, `${genislik}-${sekme}.png`),
    });
    if (olcum.tasma)
      ekle("B", genislik, sekme, `Sayfa yatay taşıyor (${olcum.tasma} px)`);
    if (olcum.disarida.length)
      ekle(
        "B",
        genislik,
        sekme,
        "Ekran dışında kalan düğmeler",
        olcum.disarida.join(", "),
      );
    for (const k of olcum.kucuk) {
      if (!kucukler.has(k)) kucukler.set(k, []);
      kucukler.get(k).push(sekme);
    }
    if (olcum.panelMetni === 0)
      ekle("B", genislik, sekme, "Sekme paneli boş görünüyor");
  }

  if (kucukler.size)
    ekle(
      "C",
      genislik,
      "-",
      `${kucukler.size} dokunma hedefi 44 px'ten küçük`,
      [...kucukler]
        .map(([ad, sekmeler]) =>
          sekmeler.length === SEKMELER.length
            ? `${ad} [her sekme]`
            : `${ad} [${sekmeler.join(", ")}]`,
        )
        .join("; "),
    );

  // Birkaç günü hızlı geçir: oyun döngüsü telefonda da hatasız sürmeli.
  await page.evaluate(() => {
    for (let i = 0; i < 30; i += 1) advanceDay();
    render();
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(cikti, `${genislik}-30gun.png`) });
  for (const h of [...new Set(hatalar)])
    ekle("A", genislik, "-", "Tarayıcı hatası", h.slice(0, 300));
  await page.close();
}

await browser.close();
server.close();

const satir = [
  `# Telefon oyuncusu — ${tarih}`,
  "",
  `Genişlikler: ${genislikler.join(", ")} px. Ekran görüntüleri bu klasörde.`,
  "",
];
if (!bulgular.length) satir.push("Otomatik ekran denetimi bir şey bulmadı.");
for (const b of bulgular.sort((a, b) => a.onem.localeCompare(b.onem)))
  satir.push(
    `- **[${b.onem}] ${b.genislik} px / ${b.sekme}: ${b.baslik}**${b.ayrinti ? ` — ${b.ayrinti}` : ""}`,
  );
fs.writeFileSync(path.join(cikti, "telefon.md"), satir.join("\n") + "\n");
fs.writeFileSync(
  path.join(cikti, "telefon.json"),
  JSON.stringify(bulgular, null, 2) + "\n",
);
console.log(`${bulgular.length} bulgu → ${path.join(cikti, "telefon.md")}`);
