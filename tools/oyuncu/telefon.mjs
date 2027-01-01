#!/usr/bin/env node
/* global document, window, getComputedStyle, innerHeight, advanceDay, render, state, applySaveText -- page.evaluate geri çağrıları tarayıcıda çalışır */
// Telefon (ve dar ekran, yatay telefon, tablet) oyuncusu: oyunu gerçek bir
// tarayıcıda açar, her sekmeyi bütün kartları açık gezer, pencereleri açar,
// ekran görüntüsü alır ve şunları denetler: sayfa/konsol hataları, yatay
// taşma, dokunmatikte 44 px'ten küçük hedefler, ekran dışında kalan
// düğmeler, açılamayan kart, boş panel, yatay telefonda içeriğe kalan alan.
// Yeni oyunda ve 1.100. günlük bir kayıtla, koyu ve açık temada ölçer.
//
//   node tools/oyuncu/telefon.mjs [--cikti klasör]
//     [--genislik 360,412,430,1366,800x360,640x360,768x1024] [--gun 1100]
//     [--tema koyu,acik]
// Tarayıcı: Playwright Chromium; başka bir Chromium için NOVA_CHROMIUM=yol.
//
// Ölçüm notları: taşma `visualViewport.width` ile ölçülür (mobil
// benzetimde içerik taşınca `innerWidth` da büyüyor, eski ölçüm hep 0
// buluyordu). Playwright'ın dokunmatik benzetimi `(hover: none)` eşlemediği
// için gerçek telefonda gizli olan öğeler (Kısayollar kartı) elle gizlenir.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { oyna } from "./surucu.mjs";
import { personalar } from "./personalar.mjs";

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
// "360" dikey telefon (780 yükseklik), "800x360" gibi açık boyut da olur.
const GORUNUMLER = String(
  typeof arg.genislik === "string"
    ? arg.genislik
    : // 0.0.0-a26 — Y2: 430 px (büyük Android/iPhone) da taranır; 412 ve
      // 430 px'te taşma yalnız 1.100. gün kaydında görünüyordu.
      "360,412,430,1366,800x360,640x360,768x1024",
)
  .split(",")
  .map((g) => {
    const [w, h] = g.split("x").map(Number);
    return { genislik: w, yukseklik: h || (w < 600 ? 780 : 768) };
  });
const GEC_GUN = arg.gun === undefined ? 1100 : Number(arg.gun) || 0;
const TEMALAR = String(typeof arg.tema === "string" ? arg.tema : "koyu,acik")
  .split(",")
  .filter(Boolean);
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
  ".woff2": "font/woff2",
};

function sunucu() {
  const server = http.createServer((req, res) => {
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
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

// Geç oyun: başsız sürücüde acemi oyuncu (Kolay, Türkiye, tohum 7) 1.100
// gün oynar; kayıt dosyası tarayıcıda "başka cihazın kaydı" olarak açılır.
let gecKayit = null;
if (GEC_GUN > 0) {
  process.stdout.write(`▶ ${GEC_GUN} günlük kayıt hazırlanıyor … `);
  const r = oyna(personalar.acemi, {
    ulke: "turkiye",
    zorluk: "kolay",
    tohum: 7,
    gun: GEC_GUN,
    kayitAraligi: 0,
    kayitMetni: true,
  });
  gecKayit = r.kayitMetni;
  console.log(
    `${r.oynananGun}. gün${r.son.bitti ? ` (bitti: ${r.son.neden})` : ""}`,
  );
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
const gorulen = new Set();
const ekle = (onem, gorunum, sekme, baslik, ayrinti = "") => {
  const anahtar = `${onem}|${gorunum}|${sekme}|${baslik}|${ayrinti}`;
  if (gorulen.has(anahtar)) return;
  gorulen.add(anahtar);
  bulgular.push({ onem, gorunum, sekme, baslik, ayrinti });
};

// Sayfa içi ölçüm (bütün sekmeler ve pencereler için aynı).
function olcumSayfada({ genislik, dokunma, kapsam }) {
  const vw = Math.min(window.visualViewport?.width ?? genislik, genislik);
  const vh = Math.min(
    window.visualViewport?.height ?? innerHeight,
    innerHeight,
  );
  const kok = kapsam ? document.querySelector(kapsam) : document;
  // Gerçek dokunmatik ekranda `(hover: none)` bunları gizler (CSP satır içi
  // stil etiketine izin vermediği için öğe stiliyle gizlenir).
  if (dokunma)
    for (const el of document.querySelectorAll(
      ".shortcut-hint, .map-coordinates",
    ))
      el.style.setProperty("display", "none", "important");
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
      (el.id ? `#${el.id}` : "") ||
      `${el.tagName.toLowerCase()}.${el.className}`
    )
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 40);
  const kucuk = [];
  const disarida = [];
  for (const el of kok.querySelectorAll(
    "button, a[href], select, input:not([type=hidden]), summary, [role=tab]",
  )) {
    if (
      !gorunur(el) ||
      (!kapsam && el.closest("dialog:not([open])")) ||
      el.closest("[hidden]") ||
      el.classList.contains("skip-link")
    )
      continue;
    let r = el.getBoundingClientRect();
    // Etiketli seçim kutusunda etiket hedef sayılır.
    const etiket = el.closest("label");
    if (etiket && (el.type === "radio" || el.type === "checkbox"))
      r = etiket.getBoundingClientRect();
    if (dokunma && (r.width < 43.5 || r.height < 43.5))
      kucuk.push(`${ad(el)} (${Math.round(r.width)}×${Math.round(r.height)})`);
    if (r.right > vw + 1 || r.left < -1) disarida.push(ad(el));
  }
  const panel = document.querySelector(
    ".tab-panel.active, [role=tabpanel]:not([hidden])",
  );
  // Yapışkan üst çubuk ve sabit alt sekme çubuğu: içeriğe kalan yükseklik
  // (yalnız ekran boyu uzanan yatay çubuklar; yandaki sekme listesi
  // içeriği örtmez ama ekrandan uzunsa ayrıca yazılır).
  let kaplanan = 0;
  let uzunCubuk = null;
  for (const sec of [".topbar", ".side-tabs"]) {
    const el = document.querySelector(sec);
    if (!el || !gorunur(el)) continue;
    const s = getComputedStyle(el);
    if (s.position !== "fixed" && s.position !== "sticky") continue;
    const r = el.getBoundingClientRect();
    if (r.width >= vw * 0.6) kaplanan += r.height;
    else if (r.height > vh + 1) uzunCubuk = `${sec} ${Math.round(r.height)} px`;
  }
  return {
    tasma: Math.max(0, Math.round(document.documentElement.scrollWidth - vw)),
    kucuk: [...new Set(kucuk)],
    disarida: [...new Set(disarida)].slice(0, 15),
    panelMetni: panel ? panel.innerText.trim().length : null,
    icerikPayi: vh > 0 ? Math.max(0, vh - kaplanan) / vh : 1,
    icerikPx: Math.round(vh - kaplanan),
    uzunCubuk,
  };
}

// Bütün kapalı kartları açar; açma düğmesi olmayan ya da düğmesi kartı
// açmayan kartlar döner (ölçüm sürsün diye zorla açılırlar).
function kartlariAc() {
  const acilmayan = [];
  // Kapalı sınıfı geniş ekranda etkisiz (kartlar yalnız telefonda katlanır):
  // gövdesi gerçekten gizli olan kart kapalı sayılır.
  const kapali = (p) =>
    p.classList.contains("is-collapsed") &&
    [...p.children]
      .filter((c) => !c.classList.contains("collapse-head"))
      .every((c) => getComputedStyle(c).display === "none");
  for (const p of document.querySelectorAll(".panel.is-collapsed")) {
    if (p.getBoundingClientRect().width === 0 || !kapali(p)) continue;
    const btn = p.querySelector(".panel-collapse");
    if (btn && btn.getBoundingClientRect().width > 0) btn.click();
    if (kapali(p)) {
      const baslik = p.querySelector("h2, h3")?.textContent.trim() || p.id;
      acilmayan.push(
        `${baslik.slice(0, 40)}${btn ? "" : " (açma düğmesi yok)"}`,
      );
      p.classList.remove("is-collapsed");
    }
  }
  return acilmayan;
}

// Pencereler: oyunun kendi açıcılarıyla açılır, ölçülür, kapatılır.
const PENCERELER = [
  ["slots-dialog", "openSlots()"],
  ["envoy-dialog", "openEnvoy(state.diplomacy[0].countryId)"],
  ["war-intel-dialog", "openWarIntel(state.diplomacy[0].countryId)"],
  ["aid-dialog", "openAid(state.diplomacy[0].countryId)"],
  ["profile-dialog", "openProfile()"],
  ["event-dialog", "currentEvent || showEvent(randomEvents[0])"],
];
async function tara(page, g, evre, tema) {
  const { genislik } = g;
  const dokunma = genislik <= 1024;
  const etiket = `${genislik}x${g.yukseklik}`;
  const on = `${etiket}-${evre}-${tema}`;
  const kucukler = new Map();
  for (const sekme of SEKMELER) {
    await page.evaluate((t) => {
      document.querySelector(`.side-tab[data-tab="${t}"]`)?.click();
    }, sekme);
    await page.waitForTimeout(200);
    const acilmayan = await page.evaluate(kartlariAc);
    await page.waitForTimeout(120);
    for (const k of acilmayan)
      ekle("B", etiket, sekme, "Kart açılamıyor", `${k} [${evre}]`);
    const olcum = await page.evaluate(olcumSayfada, { genislik, dokunma });
    await page.screenshot({
      path: path.join(cikti, `${on}-${sekme}.png`),
      fullPage: true,
    });
    if (olcum.tasma)
      ekle(
        "B",
        etiket,
        sekme,
        `Sayfa yatay taşıyor (${olcum.tasma} px)`,
        `${evre}, ${tema} tema`,
      );
    if (olcum.disarida.length)
      ekle(
        "B",
        etiket,
        sekme,
        "Ekran dışında kalan düğmeler",
        olcum.disarida.join(", "),
      );
    if (olcum.panelMetni === 0)
      ekle("B", etiket, sekme, "Sekme paneli boş görünüyor", evre);
    if (olcum.icerikPayi < 0.6)
      ekle(
        "B",
        etiket,
        "-",
        `Sabit çubuklardan sonra içeriğe ${olcum.icerikPx} px kalıyor (%${Math.round(olcum.icerikPayi * 100)})`,
      );
    if (olcum.uzunCubuk)
      ekle(
        "B",
        etiket,
        "-",
        `Yapışkan sekme listesi ekrandan uzun (${olcum.uzunCubuk}, ekran ${g.yukseklik})`,
      );
    for (const k of olcum.kucuk) {
      if (!kucukler.has(k)) kucukler.set(k, []);
      kucukler.get(k).push(sekme);
    }
  }
  if (kucukler.size)
    ekle(
      // Yatay telefon ve tablette masaüstü boyutu (madde 86) daha ağır.
      dokunma && genislik >= 600 ? "B" : "C",
      etiket,
      "-",
      `${kucukler.size} dokunma hedefi 44 px'ten küçük (${evre}, ${tema})`,
      [...kucukler]
        .slice(0, 40)
        .map(([ad, sekmeler]) =>
          sekmeler.length === SEKMELER.length
            ? `${ad} [her sekme]`
            : `${ad} [${sekmeler.join(", ")}]`,
        )
        .join("; "),
    );
}

async function pencereler(page, g) {
  const { genislik } = g;
  const dokunma = genislik <= 1024;
  const etiket = `${genislik}x${g.yukseklik}`;
  // Taşan bir sekmede (ör. geç oyunda Kayıtlar) düzen görünümü genişler ve
  // pencere de kayar: pencereler taşmayan ilk sekmede açılır.
  await page.evaluate(() =>
    document.querySelector('.side-tab[data-tab="harita"]')?.click(),
  );
  await page.waitForTimeout(200);
  for (const [id, ac] of PENCERELER) {
    const acik = await page.evaluate(
      async ([pid, kod]) => {
        try {
          await new Function(`return (${kod});`)();
        } catch {
          return false;
        }
        await new Promise((r) => setTimeout(r, 600));
        return Boolean(document.getElementById(pid)?.open);
      },
      [id, ac],
    );
    if (!acik) continue;
    await page.screenshot({
      path: path.join(cikti, `${etiket}-pencere-${id}.png`),
    });
    const o = await page.evaluate(olcumSayfada, {
      genislik,
      dokunma,
      kapsam: `#${id}`,
    });
    const alt = await page.evaluate((pid) => {
      const d = document.getElementById(pid);
      const r = d.getBoundingClientRect();
      const kayar = d.scrollHeight > d.clientHeight + 2;
      return {
        tasiyor: r.bottom > innerHeight + 1 && !kayar,
        yukseklik: Math.round(r.height),
      };
    }, id);
    if (o.kucuk.length)
      ekle(
        "C",
        etiket,
        `pencere ${id}`,
        `${o.kucuk.length} dokunma hedefi 44 px'ten küçük`,
        o.kucuk.slice(0, 12).join("; "),
      );
    if (o.disarida.length || alt.tasiyor)
      ekle(
        "B",
        etiket,
        `pencere ${id}`,
        "Pencere ekrandan taşıyor",
        o.disarida.join(", ") || `${alt.yukseklik} px`,
      );
    await page.evaluate(() => {
      for (const d of document.querySelectorAll("dialog[open]")) d.close();
    });
  }
}

for (const g of GORUNUMLER) {
  const { genislik, yukseklik } = g;
  const etiket = `${genislik}x${yukseklik}`;
  const dokunma = genislik <= 1024;
  const context = await browser.newContext({
    viewport: { width: genislik, height: yukseklik },
    isMobile: genislik < 900,
    hasTouch: dokunma,
    deviceScaleFactor: dokunma ? 2 : 1,
  });
  const page = await context.newPage();
  const hatalar = [];
  page.on("pageerror", (e) => hatalar.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") hatalar.push(`console.error: ${m.text()}`);
  });
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(cikti, `${etiket}-acilis.png`) });
  const basla = await page.evaluate(() => {
    const r = document.getElementById("start-button").getBoundingClientRect();
    return { alt: Math.round(r.bottom), ekran: innerHeight };
  });
  if (basla.alt > basla.ekran)
    ekle(
      "C",
      etiket,
      "kurulum",
      `"Başla" düğmesi kaydırmadan görünmüyor (${basla.alt}. piksel, ekran ${basla.ekran})`,
    );
  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(500);
  // İlk ekran öğreticiyle birlikte görülür; sonra öğretici atlanır ki
  // sekme görüntüleri içeriği göstersin.
  await page.screenshot({ path: path.join(cikti, `${etiket}-baslangic.png`) });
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
      // 0.0.0-a26 — yatay telefonda menü kendi içinde kayar: düğme önce
      // menünün görünür alanına kaydırılır (sayfa yerinde kalır).
      const pr = panel.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      if (br.bottom > pr.bottom) panel.scrollTop += br.bottom - pr.bottom;
      if (br.top < pr.top) panel.scrollTop -= pr.top - br.top;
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
    return { acik: true, gizli };
  });
  await page.screenshot({ path: path.join(cikti, `${etiket}-menu.png`) });
  if (!menu.acik) ekle("B", etiket, "menü", "☰ Menü açılmadı");
  else if (menu.gizli.length)
    ekle(
      "B",
      etiket,
      "menü",
      `Menüde ${menu.gizli.length} düğme görünmüyor ya da dokunulamıyor`,
      menu.gizli.join(", "),
    );
  await page.evaluate(() => document.getElementById("tools-button")?.click());

  await tara(page, g, "yeni", "koyu");
  // Birkaç günü hızlı geçir: oyun döngüsü bu ekranda da hatasız sürmeli.
  await page.evaluate(() => {
    for (let i = 0; i < 30; i += 1) advanceDay();
    render();
  });

  if (gecKayit) {
    // Başka cihazın kaydı: ilk açış onay sorar, ikincisi açar.
    const acildi = await page.evaluate(async (raw) => {
      const ilk = await applySaveText(raw, "file");
      const ikinci = ilk || (await applySaveText(raw, "file"));
      for (const d of document.querySelectorAll("dialog[open]")) d.close();
      if (state) state.paused = true;
      render();
      return { ok: ikinci, gun: state?.day ?? null };
    }, gecKayit);
    if (!acildi.ok)
      ekle("A", etiket, "-", `${GEC_GUN}. gün kaydı tarayıcıda açılmadı`);
    else {
      for (const tema of TEMALAR) {
        const acik = await page.evaluate(
          () => document.documentElement.dataset.theme === "light",
        );
        if ((tema === "acik") !== acik)
          await page.evaluate(() =>
            document.getElementById("theme-button")?.click(),
          );
        await page.waitForTimeout(150);
        await tara(page, g, `gun${acildi.gun}`, tema);
      }
    }
  }
  await pencereler(page, g);

  await page.screenshot({ path: path.join(cikti, `${etiket}-son.png`) });
  for (const h of [...new Set(hatalar)])
    ekle("A", etiket, "-", "Tarayıcı hatası", h.slice(0, 300));
  await context.close();
  console.log(`  ${etiket} tamam`);
}

await browser.close();
server.close();

const satir = [
  `# Telefon oyuncusu — ${tarih}`,
  "",
  `Görünümler: ${GORUNUMLER.map((g) => `${g.genislik}×${g.yukseklik}`).join(", ")}. ` +
    `Evreler: yeni oyun${gecKayit ? ` ve ${GEC_GUN}. gün kaydı` : ""}; ` +
    `temalar: ${TEMALAR.join(", ")}. Ekran görüntüleri bu klasörde.`,
  "",
];
if (!bulgular.length) satir.push("Otomatik ekran denetimi bir şey bulmadı.");
for (const b of bulgular.sort((a, b) => a.onem.localeCompare(b.onem)))
  satir.push(
    `- **[${b.onem}] ${b.gorunum} / ${b.sekme}: ${b.baslik}**${b.ayrinti ? ` — ${b.ayrinti}` : ""}`,
  );
fs.writeFileSync(path.join(cikti, "telefon.md"), satir.join("\n") + "\n");
fs.writeFileSync(
  path.join(cikti, "telefon.json"),
  JSON.stringify(bulgular, null, 2) + "\n",
);
console.log(`${bulgular.length} bulgu → ${path.join(cikti, "telefon.md")}`);
