// Denge ölçümü: uzun oyunları ve savaşları sayılarla izler, eşik dışı
// değerleri bulgu olarak yazar. Oyun koduna dokunmaz; denge ajanı
// (`.claude/agents/oyuncu-denge.md`) bu çıktıyı okuyup nedenini kodda arar.
//
//   node tools/oyuncu/denge.mjs [--bolum savas,ekonomi,hayatta] [--gun 1500]
//     [--tohum 1,2] [--ulke almanya,abd] [--cikti klasör] [--hizli]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { oyna } from "./surucu.mjs";
import { personalar } from "./personalar.mjs";

const require = createRequire(import.meta.url);
const { loadGame } = require("../../tests/helpers/simulate.js");

const ULKELER = [
  "turkiye",
  "almanya",
  "japonya",
  "brezilya",
  "hindistan",
  "abd",
];
const D = "globalThis.YeniUfuklarData";

// Eşikler: aşılınca bulgu yazılır. Sayılar oyunun kendi hedeflerinden
// (docs/NOVA-KURALLARI.md, Mehmet'in kararları) ve incelemelerden gelir.
export const ESIKLER = {
  // Gösterilen şansların en çok bu kadarı %10 altı ya da %90 üstü olabilir.
  savasUcPay: 0.5,
  // Gösterilen şans ile gerçekleşen oran arasındaki en büyük fark (puan).
  savasSapma: 0.15,
  // Yatırımın geri dönüşü bu kadar günü geçmesin.
  geriDonusGun: 365,
  // 2. yıldan sonra yıllık gelir büyümesi en az bu kadar olsun.
  gelirBuyume: 0.05,
  // Sürekli araştırmada iki seviye arası en çok bu kadar gün.
  tekrarAraligi: 120,
  // Kolay'da hiçbir şey yapmayan oyuncu en az bu kadar gün yaşasın (karar 5).
  kolayHayatta: 1095,
  // Akıllı oyuncular (ekonomist, tüccar) bu günden önce düşmesin.
  akilliHayatta: 1095,
};

function argumanlar(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[key] = true;
    else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

const liste = (v, varsayilan) =>
  v
    ? String(v)
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
    : varsayilan;

// 1) Savaş: her ülke çifti için gösterilen kazanma şansı ve gerçek sonuç.
export function savasOlc({
  ulkeler = ULKELER,
  tohumlar = [1, 2],
  gun = 3,
} = {}) {
  const satirlar = [];
  for (const oyuncu of ulkeler) {
    const rakipler = ULKELER.filter((u) => u !== oyuncu);
    for (const tohum of tohumlar) {
      for (const rakip of rakipler) {
        const sim = loadGame({ seed: tohum * 100 + rakipler.indexOf(rakip) });
        sim.run(
          `selectedCountryId = ${JSON.stringify(oyuncu)}; elements.difficulty.value = "normal"; startGame();
           render = () => {}; showToast = () => {}; persistGame = () => Promise.resolve();
           endDefeat = () => {}; ${D}.sfx.play = () => {};`,
        );
        for (let i = 0; i < gun; i += 1)
          sim.run("advanceDay(); currentEvent = null;");
        sim.run("state.money = 1e9;");
        const sans = Number(
          sim.read(`${D}.war.intel(state, ${JSON.stringify(rakip)}).winChance`),
        );
        const ilan = JSON.parse(
          sim.read(
            `JSON.stringify(${D}.war.declareWar(state, ${JSON.stringify(rakip)}, Math.random, state.day, { approved: true }))`,
          ),
        );
        if (!ilan.ok) {
          satirlar.push({
            oyuncu,
            rakip,
            tohum,
            sans,
            sonuc: null,
            neden: ilan.error,
          });
          continue;
        }
        let sonuc = null;
        for (let g = 0; g < 400; g += 1) {
          sim.run(
            "state.money = Math.max(state.money, 1e9); state.stability = Math.max(state.stability, 60); advanceDay(); currentEvent = null;",
          );
          const w = JSON.parse(
            sim.read(
              "JSON.stringify((state.wars || []).find((w) => w.attacker.countryId === state.countryId) || null)",
            ),
          );
          if (w && w.phase === "ended") {
            sonuc = w.winner === w.attacker.iso ? 1 : 0;
            break;
          }
        }
        satirlar.push({
          oyuncu,
          rakip,
          tohum,
          sans: Math.round(sans * 100) / 100,
          sonuc,
        });
      }
    }
  }
  const olculen = satirlar.filter((s) => Number.isFinite(s.sans));
  const uc = olculen.filter((s) => s.sans <= 0.1 || s.sans >= 0.9).length;
  const kutular = [];
  for (let b = 0; b < 10; b += 1) {
    const icinde = olculen.filter(
      (s) => Math.min(9, Math.floor(s.sans * 10)) === b && s.sonuc !== null,
    );
    if (!icinde.length) continue;
    const kazanilan = icinde.filter((s) => s.sonuc === 1).length;
    kutular.push({
      aralik: `${b * 10}–${b * 10 + 10}`,
      n: icinde.length,
      kazanilan,
      oran: kazanilan / icinde.length,
      beklenen: icinde.reduce((t, s) => t + s.sans, 0) / icinde.length,
    });
  }
  const bulgular = [];
  const ucPay = olculen.length ? uc / olculen.length : 0;
  if (ucPay > ESIKLER.savasUcPay)
    bulgular.push({
      onem: "B",
      kod: "savas-uc-sans",
      baslik: "Gösterilen kazanma şansı çoğunlukla uçta",
      ayrinti: `${olculen.length} savaşın %${Math.round(ucPay * 100)}'i %10 altı ya da %90 üstü; savaş seçimi anlamsızlaşıyor.`,
    });
  for (const k of kutular) {
    if (k.n >= 5 && Math.abs(k.oran - k.beklenen) > ESIKLER.savasSapma)
      bulgular.push({
        onem: "B",
        kod: `savas-sapma-${k.aralik}`,
        baslik: `%${k.aralik} gösterilen savaşlar tutmuyor`,
        ayrinti: `${k.n} savaşta kazanılan %${Math.round(k.oran * 100)}, gösterilen ortalama %${Math.round(k.beklenen * 100)}.`,
      });
  }
  return { satirlar, kutular, ucPay, bulgular };
}

// 30 günde bir okunacak ekonomi sayıları.
const EKONOMI_OLC = (sim) =>
  JSON.parse(
    sim.read(`JSON.stringify((() => {
      const gelir = Math.max(0, ratesFor(state).money);
      state.industry += 1;
      const ek = Math.max(0, ratesFor(state).money) - gelir;
      state.industry -= 1;
      const bedel = projectCost(state, "industry");
      const levels = state.researchLevels || {};
      return {
        gelir,
        olcek: ${D}.config.costScale ? ${D}.config.costScale(state) : 1,
        sanayiBedel: bedel,
        geriDonus: ek > 0 ? Math.round(bedel / ek) : null,
        tekrar: Object.values(levels).reduce((t, v) => t + (Number(v) || 0), 0),
        cagKonu: (state.researched || []).filter((id) => (${D}.researchTopics.find((t) => t.id === id) || {}).era).length,
        istikrar: Math.round(state.stability),
      };
    })())`),
  );

// 2) Ekonomi: uzun oyunda gelir, geri dönüş, sürekli araştırma, çağlar.
export function ekonomiOlc({
  ulkeler = ["almanya", "abd"],
  tohumlar = [1],
  gun = 1500,
} = {}) {
  const oyunlar = [];
  const bulgular = [];
  for (const id of ["ekonomist", "tuccar"]) {
    for (const ulke of ulkeler) {
      for (const tohum of tohumlar) {
        const r = oyna(personalar[id], {
          ulke,
          gun,
          tohum,
          kayitAraligi: 0,
          olc: EKONOMI_OLC,
        });
        const o = r.olcumler || [];
        const etiket = `${id}/${ulke}/t${tohum}`;
        oyunlar.push({
          etiket,
          oynanan: r.oynananGun,
          son: r.son,
          olcumler: o,
        });
        if (r.son.bitti && r.oynananGun < ESIKLER.akilliHayatta)
          bulgular.push({
            onem: "B",
            kod: `akilli-dustu-${id}`,
            baslik: `${personalar[id].ad} ${ESIKLER.akilliHayatta}. günden önce düştü`,
            ayrinti: `${etiket}: ${r.oynananGun}. gün, ${r.son.neden}.`,
          });
        const gec = o.filter(
          (x) => x.gun >= 365 && Number.isFinite(x.geriDonus),
        );
        const kotu = gec.filter((x) => x.geriDonus > ESIKLER.geriDonusGun);
        if (gec.length && kotu.length > gec.length / 2)
          bulgular.push({
            onem: "B",
            kod: "geri-donus",
            baslik: "Yatırım geç oyunda kendini ödemiyor",
            ayrinti: `${etiket}: 1. yıldan sonra ölçümlerin ${kotu.length}/${gec.length}'inde sanayinin geri dönüşü ${ESIKLER.geriDonusGun} günü geçiyor (en kötü ${Math.max(...kotu.map((x) => x.geriDonus))} gün).`,
          });
        for (let yil = 2; yil * 365 + 365 <= r.oynananGun; yil += 1) {
          const a = o.find((x) => x.gun >= yil * 365);
          const b = o.find((x) => x.gun >= (yil + 1) * 365);
          if (!a || !b || !a.gelir) continue;
          const buyume = b.gelir / a.gelir - 1;
          if (buyume < ESIKLER.gelirBuyume)
            bulgular.push({
              onem: "C",
              kod: "gelir-durgun",
              baslik: "Geç oyunda gelir duruyor",
              ayrinti: `${etiket}: ${yil + 1}. yılda gelir %${Math.round(buyume * 100)} değişti.`,
            });
        }
        let enUzun = 0;
        let sonArtis = null;
        for (let i = 1; i < o.length; i += 1) {
          if (o[i].tekrar > o[i - 1].tekrar) sonArtis = o[i].gun;
          else if (sonArtis !== null)
            enUzun = Math.max(enUzun, o[i].gun - sonArtis);
        }
        if (enUzun > ESIKLER.tekrarAraligi)
          bulgular.push({
            onem: "C",
            kod: "tekrar-durdu",
            baslik: "Sürekli araştırma uzun süre ilerlemiyor",
            ayrinti: `${etiket}: iki seviye arası en çok ${enUzun} gün.`,
          });
        if (r.oynananGun > 1200 && !(o.at(-1)?.cagKonu > 0))
          bulgular.push({
            onem: "B",
            kod: "cag-ulasilamaz",
            baslik: "Çağ araştırmasına hiç ulaşılmıyor",
            ayrinti: `${etiket}: ${r.oynananGun} günde çağ konusu araştırılmadı.`,
          });
      }
    }
  }
  return { oyunlar, bulgular };
}

// 3) Hayatta kalma: hiçbir şey yapmayan oyuncu her zorlukta kaç gün yaşıyor.
export function hayattaOlc({
  ulkeler = ULKELER,
  tohumlar = [1],
  gun = 1200,
} = {}) {
  const satirlar = [];
  const bulgular = [];
  for (const zorluk of ["kolay", "normal", "zor"]) {
    for (const ulke of ulkeler) {
      for (const tohum of tohumlar) {
        const hedef =
          zorluk === "kolay" ? Math.max(gun, ESIKLER.kolayHayatta) : gun;
        const r = oyna(personalar.acemi, {
          ulke,
          zorluk,
          gun: hedef,
          tohum,
          kayitAraligi: 0,
        });
        satirlar.push({
          zorluk,
          ulke,
          tohum,
          gun: r.oynananGun,
          neden: r.son.bitti ? r.son.neden : null,
        });
        if (
          zorluk === "kolay" &&
          r.son.bitti &&
          r.oynananGun < ESIKLER.kolayHayatta
        )
          bulgular.push({
            onem: "B",
            kod: `kolay-erken-${ulke}`,
            baslik:
              "Kolay'da hiçbir şey yapmayan oyuncu 3 yıl dolmadan düşüyor",
            ayrinti: `${ulke}/t${tohum}: ${r.oynananGun}. gün, ${r.son.neden}.`,
          });
      }
    }
  }
  return { satirlar, bulgular };
}

const yuzde = (x) => `%${Math.round(x * 100)}`;

export function raporYaz({ savas, ekonomi, hayatta, surum, tarih }) {
  const s = [`# Denge ölçümü (NOVA ${surum}, ${tarih})`, ""];
  s.push(
    "Bu dosyayı `tools/oyuncu/denge.mjs` yazdı. Eşikler dosyanın başındaki",
    "`ESIKLER` içinde. Denge ajanı her bulgunun nedenini kodda doğrular.",
    "",
  );
  const bulgular = [
    ...(savas?.bulgular ?? []),
    ...(ekonomi?.bulgular ?? []),
    ...(hayatta?.bulgular ?? []),
  ];
  s.push("## Bulgular", "");
  if (!bulgular.length) s.push("Eşik dışı değer yok.");
  for (const b of bulgular)
    s.push(`- **[${b.onem}] ${b.baslik}** — ${b.ayrinti}`);
  if (savas) {
    s.push("", "## Savaş: gösterilen şans ve sonuç", "");
    s.push(
      `Uçta (%10 altı ya da %90 üstü) gösterilen savaş payı: ${yuzde(savas.ucPay)}.`,
      "",
    );
    s.push(
      "| Gösterilen | Savaş | Kazanılan | Gerçek oran | Gösterilen ort. |",
      "|---|---|---|---|---|",
    );
    for (const k of savas.kutular)
      s.push(
        `| %${k.aralik} | ${k.n} | ${k.kazanilan} | ${yuzde(k.oran)} | ${yuzde(k.beklenen)} |`,
      );
  }
  if (ekonomi) {
    s.push("", "## Ekonomi: yıllara göre", "");
    s.push(
      "| Oyun | Gün | Gelir/gün | Ölçek | Sanayi geri dönüşü (gün) | Sürekli araştırma | Çağ konusu | İstikrar |",
      "|---|---|---|---|---|---|---|---|",
    );
    for (const o of ekonomi.oyunlar) {
      for (const x of o.olcumler.filter(
        (m) => m.gun % 360 === 0 || m.gun === 90,
      ))
        s.push(
          `| ${o.etiket} | ${x.gun} | ${x.gelir} | ${x.olcek.toFixed(1)} | ${x.geriDonus ?? "—"} | ${x.tekrar} | ${x.cagKonu} | ${x.istikrar} |`,
        );
      s.push(
        `| ${o.etiket} | son | ${o.oynanan}. gün ${o.son.bitti ? `düştü (${o.son.neden})` : "sürüyor"} | | | | | |`,
      );
    }
  }
  if (hayatta) {
    s.push("", "## Hiçbir şey yapmayan oyuncu kaç gün yaşıyor", "");
    s.push("| Zorluk | Ülke | Gün | Neden |", "|---|---|---|---|");
    for (const h of hayatta.satirlar)
      s.push(
        `| ${h.zorluk} | ${h.ulke} | ${h.gun} | ${h.neden ?? "sürüyor"} |`,
      );
  }
  s.push("");
  return s.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = argumanlar(process.argv.slice(2));
  if (arg.yardim || arg.help) {
    console.log(`Kullanım: node tools/oyuncu/denge.mjs [seçenekler]
  --bolum savas,ekonomi,hayatta   (varsayılan: hepsi)
  --gun N        ekonomi oyunlarının uzunluğu (varsayılan 1500)
  --tohum 1,2    --ulke almanya,abd (ekonomi ve hayatta kalma için)
  --hizli        az tohum, kısa oyun (deneme için)
  --cikti klasör (varsayılan ajan-ciktilari/<tarih>)`);
    process.exit(0);
  }
  const tarih = new Date().toISOString().slice(0, 10);
  const cikti = arg.cikti || path.join("ajan-ciktilari", tarih);
  fs.mkdirSync(cikti, { recursive: true });
  const bolum = liste(arg.bolum, ["savas", "ekonomi", "hayatta"]);
  const tohumlar = liste(arg.tohum, arg.hizli ? ["1"] : ["1", "2"]).map(Number);
  const ulkeler = liste(arg.ulke, null);
  const gun = Number(arg.gun) || (arg.hizli ? 400 : 1500);
  const surum = JSON.parse(
    fs.readFileSync(new URL("../../package.json", import.meta.url)),
  ).version;
  const sonuc = { surum, tarih };
  if (bolum.includes("savas")) {
    process.stdout.write("▶ Savaş şansı … ");
    sonuc.savas = savasOlc({
      ulkeler: ulkeler ?? (arg.hizli ? ["almanya", "turkiye"] : ULKELER),
      tohumlar: arg.hizli ? [1] : tohumlar,
    });
    console.log(`${sonuc.savas.satirlar.length} savaş`);
  }
  if (bolum.includes("ekonomi")) {
    process.stdout.write("▶ Uzun ekonomi … ");
    sonuc.ekonomi = ekonomiOlc({
      ulkeler: ulkeler ?? ["almanya", "abd"],
      tohumlar: tohumlar.slice(0, arg.hizli ? 1 : 2),
      gun,
    });
    console.log(`${sonuc.ekonomi.oyunlar.length} oyun`);
  }
  if (bolum.includes("hayatta")) {
    process.stdout.write("▶ Hayatta kalma … ");
    sonuc.hayatta = hayattaOlc({
      ulkeler: ulkeler ?? (arg.hizli ? ["turkiye"] : ULKELER),
      tohumlar: tohumlar.slice(0, 1),
      gun: arg.hizli ? 400 : 1200,
    });
    console.log(`${sonuc.hayatta.satirlar.length} oyun`);
  }
  fs.writeFileSync(
    path.join(cikti, "denge.json"),
    JSON.stringify(sonuc, null, 2) + "\n",
  );
  fs.writeFileSync(path.join(cikti, "denge.md"), raporYaz(sonuc));
  console.log(`\nRapor: ${path.join(cikti, "denge.md")}`);
}
