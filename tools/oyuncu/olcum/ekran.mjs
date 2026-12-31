#!/usr/bin/env node
/* global document, innerWidth, innerHeight, getComputedStyle, window, state, render, advanceDay, currentEvent, resolveEvent, openEnvoy, NodeFilter -- page.evaluate geri çağrıları tarayıcıda çalışır */
// Ada (ek tur): kartları zorla açılmış 400 günlük oyunda (madenler, kabine
// kartı, toplum, din, casus) Ekonomi, Harita, Devlet, Diplomasi sekmeleri,
// elçi penceresi, sabit çubuklar ve axe; yatay telefon ve tablet için
// (madde 86). telefon.mjs'in ayrıntılı tek görünüm ölçümü.
//   NOVA_CHROMIUM=/tmp/chromium node tools/oyuncu/olcum/ekran.mjs 800 360 tr [koyu|acik] [--cikti klasör]
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { argumanlar } from "./ortak.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const kok = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const arg = argumanlar();
const [w = 800, h = 360] = arg._.slice(0, 2).map(Number);
const dil = arg._[2] || "tr";
const tema = arg._[3] || "koyu";
const ad = `${w}x${h}-${dil}-${tema}`;
const cikti = path.resolve(
  typeof arg.cikti === "string"
    ? arg.cikti
    : path.join("ajan-ciktilari", "ekran"),
  ad,
);
fs.mkdirSync(cikti, { recursive: true });
const TURLER = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
const server = await new Promise((ok) => {
  const sv = http.createServer((req, res) => {
    const yol = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const dosya = path.join(kok, yol === "/" ? "index.html" : yol);
    if (
      !dosya.startsWith(kok) ||
      !fs.existsSync(dosya) ||
      fs.statSync(dosya).isDirectory()
    ) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, {
      "content-type": TURLER[path.extname(dosya)] || "application/octet-stream",
    });
    fs.createReadStream(dosya).pipe(res);
  });
  sv.listen(0, "127.0.0.1", () => ok(sv));
});
const url = `http://127.0.0.1:${server.address().port}/index.html`;
const TOHUM =
  "(() => { let a = 7 >>> 0; Math.random = function () { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();";
const browser = await chromium.launch({
  headless: true,
  ...(process.env.NOVA_CHROMIUM
    ? { executablePath: process.env.NOVA_CHROMIUM, args: ["--no-sandbox"] }
    : {}),
});
const dokunma = w <= 1024;
const ctx = await browser.newContext({
  viewport: { width: w, height: h },
  isMobile: w < 900,
  hasTouch: dokunma,
  deviceScaleFactor: 2,
});
await ctx.addInitScript(TOHUM);
const page = await ctx.newPage();
const hatalar = [];
page.on("pageerror", (e) => hatalar.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error") hatalar.push(`console.error: ${m.text()}`);
});
await page.goto(url, { waitUntil: "load" });
await page.waitForTimeout(300);
if (dil === "en") {
  await page.evaluate(() => document.getElementById("lang-button")?.click());
  await page.waitForTimeout(150);
}
const kurulum = await page.evaluate(() => {
  const r = document.getElementById("start-button").getBoundingClientRect();
  return {
    genislik: innerWidth,
    yukseklik: innerHeight,
    tasma: document.documentElement.scrollWidth - innerWidth,
    basla: { ust: Math.round(r.top), alt: Math.round(r.bottom) },
  };
});
await page.screenshot({ path: path.join(cikti, "00-kurulum.png") });
await page.click('.country-option[data-country="turkiye"]');
await page.selectOption("#difficulty-select", "normal");
await page.click("#start-button");
await page.waitForTimeout(400);
await page.evaluate(() => {
  globalThis.YeniUfuklarData.tutorial.skip(state);
  render();
});
if (tema === "acik")
  await page.evaluate(() => document.getElementById("theme-button")?.click());
// 400 gün: madenler, toplum teşviki ve casus kullanılır.
await page.evaluate(() => {
  const D = globalThis.YeniUfuklarData;
  const r = globalThis.render;
  globalThis.render = function () {};
  for (let i = 0; i < 400 && !state.ended; i += 1) {
    if (currentEvent) resolveEvent(0);
    if (state.unrest?.active) D.unrest.resolve(state, "negotiate", Math.random);
    const m = D.mines.snapshot(state);
    if (!m.drill) {
      const f = m.sites.find((x) => x.status === "unknown");
      if (f) D.mines.startDrill(state, f.id, "kesif");
    }
    if (D.society.snapshot(state).proposal) D.society.approveIncentive(state);
    if (i % 40 === 0)
      for (const rv of state.rivals) D.espionage.send(state, rv.id);
    for (const d of document.querySelectorAll("dialog[open]")) d.close();
    state.paused = false;
    advanceDay();
  }
  state.council.card = {
    issue: "istikrar",
    day: state.day,
    until: state.day + 15,
  };
  D.society.addRequest(state, {
    from: state.rivals[0].id,
    kind: "afet",
    amount: 200,
    place: "İzmir",
  });
  globalThis.render = r;
  render();
});
const sonuc = { ad, kurulum, sekmeler: {} };
for (const t of ["ekonomi", "harita", "devlet", "diplomasi"]) {
  await page.evaluate(
    (x) => document.querySelector(`.side-tab[data-tab="${x}"]`)?.click(),
    t,
  );
  await page.waitForTimeout(200);
  // Bütün kartları aç (açma düğmesi olmayan kartın sınıfı kaldırılır).
  await page.evaluate(() => {
    for (const p of document.querySelectorAll(".panel.is-collapsed")) {
      const btn = p.querySelector(".panel-collapse");
      if (btn) btn.click();
      else p.classList.remove("is-collapsed");
    }
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(cikti, `${t}.png`), fullPage: true });
  sonuc.sekmeler[t] = await page.evaluate((telefonMu) => {
    const vw = Math.min(window.visualViewport?.width ?? innerWidth, innerWidth);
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
    const ad = (el) =>
      (
        el.getAttribute("aria-label") ||
        el.textContent.trim() ||
        (el.id ? `#${el.id}` : el.tagName.toLowerCase())
      )
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 50);
    const kucuk = [];
    const disari = [];
    for (const el of document.querySelectorAll(
      "button, a[href], select, input:not([type=hidden]), summary, [role=tab]",
    )) {
      if (
        !gorunur(el) ||
        el.closest("dialog:not([open])") ||
        el.closest("[hidden]")
      )
        continue;
      const r = el.getBoundingClientRect();
      if (telefonMu && (r.width < 44 || r.height < 44))
        kucuk.push(
          `${ad(el)} (${Math.round(r.width)}×${Math.round(r.height)})`,
        );
      if (r.right > vw + 1 || r.left < -1) disari.push(ad(el));
    }
    const minik = new Set();
    const yuruyucu = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    let dug;
    while ((dug = yuruyucu.nextNode())) {
      const el = dug.parentElement;
      if (
        !dug.textContent.trim() ||
        !el ||
        !gorunur(el) ||
        el.closest("dialog:not([open])")
      )
        continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 11)
        minik.add(`${fs}px "${dug.textContent.trim().slice(0, 30)}"`);
    }
    return {
      tasma: Math.max(0, document.documentElement.scrollWidth - vw),
      kucuk: [...new Set(kucuk)].slice(0, 40),
      disari: [...new Set(disari)].slice(0, 20),
      minikYazi: [...minik].slice(0, 30),
    };
  }, dokunma);
}
await page.evaluate(() =>
  document.querySelector('.side-tab[data-tab="diplomasi"]')?.click(),
);
await page.evaluate(() => openEnvoy("japonya"));
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(cikti, "elci.png") });
sonuc.elci = await page.evaluate(() => {
  const d = document.getElementById("envoy-dialog");
  const r = d.getBoundingClientRect();
  const btn = document.getElementById("envoy-confirm").getBoundingClientRect();
  return {
    ust: Math.round(r.top),
    alt: Math.round(r.bottom),
    ekranY: innerHeight,
    gonderAlt: Math.round(btn.bottom),
    gonderGorunur: btn.bottom <= innerHeight,
    kaydir: d.scrollHeight > d.clientHeight + 2,
  };
});
await page.evaluate(() =>
  document.querySelectorAll("dialog[open]").forEach((d) => d.close()),
);
sonuc.cubuk = await page.evaluate(() => {
  const olc = (sec) => {
    const el = document.querySelector(sec);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      yuk: Math.round(r.height),
      gen: Math.round(r.width),
      pos: getComputedStyle(el).position,
    };
  };
  return {
    sekmeCubugu: olc(".side-tabs"),
    ust: olc(".topbar"),
    ekranY: innerHeight,
  };
});
try {
  await page.addScriptTag({ url: "/node_modules/axe-core/axe.min.js" });
  sonuc.axe = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ["violations"] });
    return r.violations
      .filter((v) => ["serious", "critical"].includes(v.impact))
      .map((v) => ({ id: v.id, etki: v.impact, n: v.nodes.length }));
  });
} catch (e) {
  sonuc.axe = String(e).slice(0, 200);
}
sonuc.hatalar = hatalar;
fs.writeFileSync(
  path.join(cikti, "olcum.json"),
  JSON.stringify(sonuc, null, 1) + "\n",
);
console.log(
  ad,
  JSON.stringify({
    tasma: Object.fromEntries(
      Object.entries(sonuc.sekmeler).map(([k, v]) => [k, v.tasma]),
    ),
    kucuk: Object.fromEntries(
      Object.entries(sonuc.sekmeler).map(([k, v]) => [k, v.kucuk.length]),
    ),
    hata: hatalar.length,
    elci: sonuc.elci.gonderGorunur,
    cubuk: sonuc.cubuk,
  }),
);
await browser.close();
server.close();
