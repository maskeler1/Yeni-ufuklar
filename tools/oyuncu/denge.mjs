// Denge ölçümü: uzun oyunları ve savaşları sayılarla izler, eşik dışı
// değerleri bulgu olarak yazar. Oyun koduna dokunmaz; denge ajanı
// (`.claude/agents/oyuncu-denge.md`) bu çıktıyı okuyup nedenini kodda arar.
//
//   node tools/oyuncu/denge.mjs [--bolum savas,kalibrasyon,ekonomi,hayatta]
//     [--gun 1500] [--tohum 1,2] [--ulke almanya,abd] [--cikti klasör] [--hizli]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { oyna } from "./surucu.mjs";
import { personalar, olayCoz } from "./personalar.mjs";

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
  // V2: hiçbir şey yapmayan oyuncunun medyanı Normal'de ≥1 yıl, Zor'da ≥6 ay.
  normalHicMedyan: 365,
  zorHicMedyan: 180,
  // V2: dikkatli acemi Normal'de oyunların ≥%50'si 3 yıl; Zor'da medyan
  // 1,5–2 yıl ve her zaman Normal'den kısa.
  normalDikkatliPay: 0.5,
  zorDikkatliMedyan: [547, 730],
  // Eşit orduda gösterilen kazanma şansı (karar: ~%31) ve izin verilen sapma.
  esitSans: 0.31,
  esitSansSapma: 0.06,
  // V15: 1. yıldan sonra maden keşfinin geri dönüşü (gün) ve ömür boyu
  // getirinin bedele oranı.
  madenGeriDonus: [60, 150],
  madenOmur: [1.5, 4],
  // Kabine kartının parası geç oyunda en az bu kadar günlük gelir etsin.
  kartBedelGun: 1,
  // Akıllı oyuncular (ekonomist, tüccar) bu günden önce düşmesin.
  akilliHayatta: 1095,
  // 0.0.0-a26 — kalibrasyon bulgusu için kat başına en az bu kadar biten
  // savaş (10 savaşla ±15 puan gürültü yanlış bulgu yazıyordu).
  kalibrasyonEnAz: 30,
};
// 0.0.0-a26 — hayatta kalma tohumları: 3 tohumla medyan ±60 gün oynuyordu
// (Normal 332 / 397, Zor 176 / 187); V2 eşikleri 7 tohumla ölçülür.
export const HAYATTA_TOHUMLAR = [1, 2, 3, 4, 5, 6, 7];
// Kalibrasyonda kat başına savaş sayısı (en az 40).
export const KALIBRASYON_N = 40;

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

// 30 günde bir okunacak ekonomi sayıları. Geri dönüşler oyunun bir
// kopyasında ölçülür: yatırım, maden keşfi ve kabine kartı seçilir, gelir
// farkı bedelle karşılaştırılır (asıl oyun değişmez).
const EKONOMI_OLC = (sim) =>
  JSON.parse(
    sim.read(`JSON.stringify((() => {
      const D = ${D};
      const kopya = () => JSON.parse(JSON.stringify(state));
      const gelir = Math.max(0, ratesFor(state).money);
      const levels = state.researchLevels || {};
      // Bütün yatırım türleri (mizan/yatirim.mjs): bedel, gelir farkı, gün.
      const yatirim = {};
      for (const [id, p] of Object.entries(D.projects)) {
        if (p.era && D.config.eraReached && !D.config.eraReached(state.day, p.era)) continue;
        const bedel = projectCost(state, id);
        const k = kopya();
        try { p.apply(k); } catch { continue; }
        const ek = Math.max(0, ratesFor(k).money) - gelir;
        yatirim[id] = { bedel, ek: Math.round(ek * 100) / 100, gun: ek > 0 ? Math.round(bedel / ek) : null };
      }
      // Maden keşfi (V15): bedel / (ihtimal × ortalama günlük maden geliri).
      let maden = null;
      const M = D.mines;
      if (M) {
        const yerler = M.sitesOf(state.countryId);
        if (yerler.length) {
          const bedel = M.costOf(state, "kesif");
          const sans = M.chance(state, "kesif");
          // 0.0.0-a26 — ömür oranı temel ihtimalle (kuru kuyu serisinin
          // yükselttiği ihtimal, önceki boş sondajların bedelini saymadan
          // oranı 5–7'ye çıkarıyordu; Y13).
          const taban = Number(M.BASE_CHANCE) || sans;
          const gunluk = yerler.reduce((t, x) => t + M.dailyValue(state, x), 0) / yerler.length;
          const omur = yerler.reduce((t, x) => t + M.dailyValue(state, x) * (x.life || 0), 0) / yerler.length;
          maden = {
            bedel,
            gun: gunluk > 0 && sans > 0 ? Math.round(bedel / sans / gunluk) : null,
            omurOran: bedel > 0 ? Math.round(((omur * taban) / bedel) * 100) / 100 : null,
            omurOranSeriyle: bedel > 0 ? Math.round(((omur * sans) / bedel) * 100) / 100 : null,
          };
        }
      }
      // Kabine kartları: parası olan her seçeneğin bedeli (günlük gelir
      // cinsinden) ve sanayi getirenlerin geri dönüşü.
      const kart = {};
      const C = D.council;
      if (C) {
        for (const issue of C.ISSUES) {
          for (const o of issue.options) {
            if (!(Number(o.effects.money) < 0)) continue;
            const k = kopya();
            k.money = Math.max(k.money, -Number(o.effects.money) * 1000 + 1);
            const once = k.money;
            const g0 = Math.max(0, ratesFor(k).money);
            k.council = { ...(k.council || {}), card: { issue: issue.id, day: k.day, until: k.day + 15 } };
            const r = C.choose(k, o.id);
            if (!r.ok) continue;
            const bedel = once - k.money;
            const ek = Math.max(0, ratesFor(k).money) - g0;
            kart[issue.id + "/" + o.id] = {
              bedel: Math.round(bedel),
              bedelGun: gelir > 0 ? Math.round((bedel / gelir) * 100) / 100 : null,
              gun: o.effects.industry && ek > 0 ? Math.round(bedel / ek) : null,
            };
          }
        }
      }
      return {
        gelir,
        olcek: D.config.costScale ? D.config.costScale(state) : 1,
        sanayiBedel: yatirim.industry ? yatirim.industry.bedel : null,
        geriDonus: yatirim.industry ? yatirim.industry.gun : null,
        yatirim,
        maden,
        kart,
        tekrar: Object.values(levels).reduce((t, v) => t + (Number(v) || 0), 0),
        cagKonu: (state.researched || []).filter((id) => (D.researchTopics.find((t) => t.id === id) || {}).era).length,
        istikrar: Math.round(state.stability),
      };
    })())`),
  );

// 2) Ekonomi: uzun oyunda gelir, geri dönüş, sürekli araştırma, çağlar.
export function ekonomiOlc({
  ulkeler = ULKELER,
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
        bulgular.push(...geriDonusBulgulari(etiket, o));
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

// Geç oyunda (1. yıldan sonra) geri dönüş bulguları: yatırım türleri,
// maden keşfi ve kabine kartı.
export function geriDonusBulgulari(etiket, olcumler) {
  const out = [];
  const gec = olcumler.filter((x) => x.gun >= 365);
  if (!gec.length) return out;
  const cogu = (liste, kotu) =>
    liste.length > 0 && liste.filter(kotu).length > liste.length / 2;
  const turler = new Set(gec.flatMap((x) => Object.keys(x.yatirim ?? {})));
  for (const id of turler) {
    const gunler = gec.map((x) => x.yatirim?.[id]?.gun).filter(Number.isFinite);
    if (cogu(gunler, (g) => g > ESIKLER.geriDonusGun))
      out.push({
        onem: "B",
        kod: `geri-donus-${id}`,
        baslik: `Yatırım (${id}) geç oyunda kendini ödemiyor`,
        ayrinti: `${etiket}: 1. yıldan sonra ölçümlerin çoğunda geri dönüş ${ESIKLER.geriDonusGun} günü geçiyor (en kötü ${Math.max(...gunler)} gün).`,
      });
  }
  const maden = gec.map((x) => x.maden).filter(Boolean);
  const [mAlt, mUst] = ESIKLER.madenGeriDonus;
  const madenGun = maden.map((m) => m.gun).filter(Number.isFinite);
  if (cogu(madenGun, (g) => g < mAlt || g > mUst))
    out.push({
      onem: "B",
      kod: "maden-geri-donus",
      baslik: "Maden keşfinin geri dönüşü hedef bandın dışında",
      ayrinti: `${etiket}: 1. yıldan sonra ${madenGun.length} ölçümde ${Math.min(...madenGun)}–${Math.max(...madenGun)} gün (hedef ${mAlt}–${mUst}).`,
    });
  const [oAlt, oUst] = ESIKLER.madenOmur;
  const omur = maden.map((m) => m.omurOran).filter(Number.isFinite);
  if (cogu(omur, (v) => v < oAlt || v > oUst))
    out.push({
      onem: "B",
      kod: "maden-omur",
      baslik: "Madenin ömür boyu getirisi bedelle orantısız",
      ayrinti: `${etiket}: getiri bedelin ${Math.min(...omur)}–${Math.max(...omur)} katı (hedef ${oAlt}–${oUst}).`,
    });
  const kartlar = gec.flatMap((x) =>
    Object.entries(x.kart ?? {}).map(([id, v]) => ({ id, ...v })),
  );
  const ucuz = kartlar.filter(
    (k) => Number.isFinite(k.bedelGun) && k.bedelGun < ESIKLER.kartBedelGun,
  );
  if (kartlar.length && ucuz.length > kartlar.length / 2)
    out.push({
      onem: "B",
      kod: "kart-bedava",
      baslik: "Kabine kartlarının bedeli geç oyunda bir günlük gelirden az",
      ayrinti: `${etiket}: 1. yıldan sonra ${ucuz.length}/${kartlar.length} seçenek; en ucuz ${Math.min(...ucuz.map((k) => k.bedelGun))} günlük gelir (${[...new Set(ucuz.map((k) => k.id))].slice(0, 4).join(", ")}).`,
    });
  return out;
}

// Ordu ölçekli kalibrasyon (mizan/kalibrasyon.cjs): oyuncu ordusu rakibin
// dünya ordusunun k katına eşitlenir; gösterilen şans gerçek sonuçla ve
// eşit ordudaki %31 kararıyla karşılaştırılır.
export const KATLAR = [0.5, 0.7, 0.85, 1, 1.2, 1.45, 1.75, 2.1, 2.6];
export function kalibrasyonOlc({
  oyuncu = "turkiye",
  rakip = "almanya",
  n = KALIBRASYON_N,
  katlar = KATLAR,
} = {}) {
  const satirlar = [];
  for (const k of katlar) {
    let kazanilan = 0;
    let biten = 0;
    let sansToplam = 0;
    let bitmeyen = 0;
    for (let t = 1; t <= n; t += 1) {
      const sim = loadGame({ seed: 1000 + t * 17 });
      sim.run(
        `selectedCountryId = ${JSON.stringify(oyuncu)}; elements.difficulty.value = "normal"; startGame();
         render = () => {}; showToast = () => {}; persistGame = () => Promise.resolve();
         endDefeat = () => {}; ${D}.sfx.play = () => {};`,
      );
      for (let i = 0; i < 3; i += 1)
        sim.run("advanceDay(); currentEvent = null;");
      sim.run(`(() => {
        const r = state.worldMil.countries[${D}.war.isoFor(${JSON.stringify(rakip)})];
        const m = state.military;
        m.ground = r.ground * ${k}; m.air = r.air * ${k}; m.navy = r.navy * ${k};
        m.active = m.ground + m.air + m.navy; m.techLevel = r.techLevel; m.morale = r.morale;
        m.tanks = 0; m.aircraft = 0; m.ships = 0;
        if (state.army) state.army.equipment = {};
        state.money = 1e9;
      })();`);
      const sans = Number(
        sim.read(`${D}.war.intel(state, ${JSON.stringify(rakip)}).winChance`),
      );
      const ilan = JSON.parse(
        sim.read(
          `JSON.stringify(${D}.war.declareWar(state, ${JSON.stringify(rakip)}, Math.random, state.day, { approved: true }))`,
        ),
      );
      if (!ilan.ok) continue;
      let sonuc = null;
      for (let g = 0; g < 400 && sonuc === null; g += 1) {
        sim.run(
          "state.money = Math.max(state.money, 1e9); state.stability = Math.max(state.stability, 60); advanceDay(); currentEvent = null;",
        );
        const w = JSON.parse(
          sim.read(
            "JSON.stringify((state.wars || []).find((w) => w.attacker.countryId === state.countryId) || null)",
          ),
        );
        if (w && w.phase === "ended")
          sonuc = w.winner === w.attacker.iso ? 1 : 0;
      }
      if (sonuc === null) {
        bitmeyen += 1;
        continue;
      }
      biten += 1;
      kazanilan += sonuc;
      sansToplam += sans;
    }
    satirlar.push({
      kat: k,
      n: biten,
      gosterilen: biten ? sansToplam / biten : null,
      gercek: biten ? kazanilan / biten : null,
      bitmeyen,
    });
  }
  const bulgular = [];
  for (const s of satirlar) {
    if (
      s.n >= ESIKLER.kalibrasyonEnAz &&
      Math.abs(s.gercek - s.gosterilen) > ESIKLER.savasSapma
    )
      bulgular.push({
        onem: "B",
        kod: `kalibrasyon-${s.kat}`,
        baslik: `Ordu ×${s.kat}: gösterilen şans tutmuyor`,
        ayrinti: `${oyuncu}→${rakip}, ${s.n} savaş: gösterilen %${Math.round(s.gosterilen * 100)}, gerçek %${Math.round(s.gercek * 100)}.`,
      });
  }
  const esit = satirlar.find((s) => s.kat === 1);
  if (
    esit?.gosterilen !== null &&
    esit?.gosterilen !== undefined &&
    Math.abs(esit.gosterilen - ESIKLER.esitSans) > ESIKLER.esitSansSapma
  )
    bulgular.push({
      onem: "B",
      kod: "kalibrasyon-esit",
      baslik: "Eşit orduda gösterilen şans %31 kararından uzak",
      ayrinti: `${oyuncu}→${rakip}: gösterilen %${Math.round(esit.gosterilen * 100)}.`,
    });
  return { oyuncu, rakip, satirlar, bulgular };
}

// Dikkatli acemi (mizan/dikkatli.mjs): yatırım yapmaz, olayda istikrarı en
// çok artıranı seçer, protestoyu müzakereyle çözer.
export const dikkatliAcemi = {
  id: "dikkatli",
  tarz: "pasif",
  ad: "Dikkatli acemi",
  oyna(oyun, d) {
    if (d.unrest) oyun.isyanCoz("negotiate");
    const olcek = oyun.fiyat();
    olayCoz(
      oyun,
      (e) => (e.stability ?? 0) * 10 + (e.money ?? 0) / 500 / olcek,
    );
  },
};

const medyan = (dizi) => {
  const s = [...dizi].sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// 3) Hayatta kalma: hiçbir şey yapmayan oyuncu her zorlukta kaç gün yaşıyor.
export function hayattaOlc({
  ulkeler = ULKELER,
  tohumlar = HAYATTA_TOHUMLAR,
  gun = 1200,
} = {}) {
  const satirlar = [];
  const bulgular = [];
  for (const [oyuncu, persona] of [
    ["hicbir", personalar.acemi],
    ["dikkatli", dikkatliAcemi],
  ]) {
    for (const zorluk of ["kolay", "normal", "zor"]) {
      for (const ulke of ulkeler) {
        for (const tohum of tohumlar) {
          const hedef =
            zorluk === "kolay" ? Math.max(gun, ESIKLER.kolayHayatta) : gun;
          const r = oyna(persona, {
            ulke,
            zorluk,
            gun: hedef,
            tohum,
            kayitAraligi: 0,
          });
          satirlar.push({
            oyuncu,
            zorluk,
            ulke,
            tohum,
            gun: r.oynananGun,
            neden: r.son.bitti ? r.son.neden : null,
          });
          if (
            oyuncu === "hicbir" &&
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
  }
  bulgular.push(...hayattaBulgulari(satirlar));
  return { satirlar, bulgular };
}

// V2 eşikleri (Normal ve Zor). Oyun `gun`ü doldurduysa o gün sayılır.
export function hayattaBulgulari(satirlar) {
  const out = [];
  const gunler = (oyuncu, zorluk) =>
    satirlar
      .filter((s) => s.oyuncu === oyuncu && s.zorluk === zorluk)
      .map((s) => s.gun);
  const hn = medyan(gunler("hicbir", "normal"));
  const hz = medyan(gunler("hicbir", "zor"));
  if (hn !== null && hn < ESIKLER.normalHicMedyan)
    out.push({
      onem: "B",
      kod: "normal-hic-medyan",
      baslik: "Normal'de hiçbir şey yapmayan oyuncu 1 yıl dayanmıyor (V2)",
      ayrinti: `medyan ${hn} gün (hedef ≥ ${ESIKLER.normalHicMedyan}).`,
    });
  if (hz !== null && hz < ESIKLER.zorHicMedyan)
    out.push({
      onem: "B",
      kod: "zor-hic-medyan",
      baslik: "Zor'da hiçbir şey yapmayan oyuncu 6 ay dayanmıyor (V2)",
      ayrinti: `medyan ${hz} gün (hedef ≥ ${ESIKLER.zorHicMedyan}).`,
    });
  const dn = gunler("dikkatli", "normal");
  if (dn.length) {
    const pay = dn.filter((g) => g >= 1095).length / dn.length;
    if (pay < ESIKLER.normalDikkatliPay)
      out.push({
        onem: "B",
        kod: "normal-dikkatli",
        baslik:
          "Normal'de dikkatli acemi oyunların yarısında 3 yıla varmıyor (V2)",
        ayrinti: `3 yıla varan %${Math.round(pay * 100)} (${dn.length} oyun; hedef ≥ %${Math.round(ESIKLER.normalDikkatliPay * 100)}).`,
      });
  }
  const dz = medyan(gunler("dikkatli", "zor"));
  const [zAlt, zUst] = ESIKLER.zorDikkatliMedyan;
  if (dz !== null && (dz < zAlt || dz > zUst))
    out.push({
      onem: "B",
      kod: "zor-dikkatli",
      baslik: "Zor'da dikkatli acemi 1,5–2 yıl bandının dışında (V2)",
      ayrinti: `medyan ${dz} gün (hedef ${zAlt}–${zUst}).`,
    });
  const dnm = medyan(dn);
  if (dz !== null && dnm !== null && dz >= dnm)
    out.push({
      onem: "B",
      kod: "zor-normalden-uzun",
      baslik: "Zor'da dikkatli acemi Normal'den uzun ya da eşit yaşıyor (V2)",
      ayrinti: `Zor medyan ${dz}, Normal medyan ${dnm} gün.`,
    });
  return out;
}

const yuzde = (x) => `%${Math.round(x * 100)}`;

export function raporYaz({
  savas,
  kalibrasyon,
  ekonomi,
  hayatta,
  surum,
  tarih,
}) {
  const s = [`# Denge ölçümü (NOVA ${surum}, ${tarih})`, ""];
  s.push(
    "Bu dosyayı `tools/oyuncu/denge.mjs` yazdı. Eşikler dosyanın başındaki",
    "`ESIKLER` içinde. Denge ajanı her bulgunun nedenini kodda doğrular.",
    "",
  );
  const bulgular = [
    ...(savas?.bulgular ?? []),
    ...(kalibrasyon?.bulgular ?? []),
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
  if (kalibrasyon) {
    s.push(
      "",
      `## Ordu ölçekli kalibrasyon (${kalibrasyon.oyuncu} → ${kalibrasyon.rakip})`,
      "",
      "Oyuncu ordusu rakibin dünya ordusunun k katına eşitlenir (teknoloji ve moral aynı).",
      "",
      "| Ordu katı | Biten savaş | Gösterilen | Gerçek | Bitmeyen |",
      "|---|---|---|---|---|",
    );
    for (const k of kalibrasyon.satirlar)
      s.push(
        `| ×${k.kat} | ${k.n} | ${k.gosterilen === null ? "—" : yuzde(k.gosterilen)} | ${k.gercek === null ? "—" : yuzde(k.gercek)} | ${k.bitmeyen} |`,
      );
  }
  if (ekonomi) {
    s.push("", "## Ekonomi: yıllara göre", "");
    s.push(
      "| Oyun | Gün | Gelir/gün | Ölçek | Sanayi geri dönüşü (gün) | Sürekli araştırma | Çağ konusu | İstikrar |",
      "|---|---|---|---|---|---|---|---|",
    );
    const anlar = (o) =>
      o.olcumler.filter((m) => m.gun % 360 === 0 || m.gun === 90);
    for (const o of ekonomi.oyunlar) {
      for (const x of anlar(o))
        s.push(
          `| ${o.etiket} | ${x.gun} | ${x.gelir} | ${x.olcek.toFixed(1)} | ${x.geriDonus ?? "—"} | ${x.tekrar} | ${x.cagKonu} | ${x.istikrar} |`,
        );
      s.push(
        `| ${o.etiket} | son | ${o.oynanan}. gün ${o.son.bitti ? `düştü (${o.son.neden})` : "sürüyor"} | | | | | |`,
      );
    }
    s.push(
      "",
      "## Geri dönüş: yatırım türleri, maden keşfi, kabine kartı",
      "",
      "Gün: bedel ÷ günlük gelir farkı (— gelir getirmeyen tür). Maden: keşif bedeli ÷ (ihtimal × günlük maden geliri), ömür: getirinin bedele oranı. Kart: en ucuz parası olan seçeneğin bedeli (günlük gelir cinsinden).",
      "",
      "| Oyun | Gün | Yatırımlar (gün) | Maden (gün / ömür) | Kart bedeli (gün, en az–en çok) |",
      "|---|---|---|---|---|",
    );
    for (const o of ekonomi.oyunlar)
      for (const x of anlar(o)) {
        const yat = Object.entries(x.yatirim ?? {})
          .map(([id, v]) => `${id} ${v.gun ?? "—"}`)
          .join(", ");
        const m = x.maden
          ? `${x.maden.gun ?? "—"} / ${x.maden.omurOran ?? "—"}`
          : "—";
        const kg = Object.values(x.kart ?? {})
          .map((k) => k.bedelGun)
          .filter(Number.isFinite);
        const kart = kg.length ? `${Math.min(...kg)}–${Math.max(...kg)}` : "—";
        s.push(`| ${o.etiket} | ${x.gun} | ${yat} | ${m} | ${kart} |`);
      }
  }
  if (hayatta) {
    s.push("", "## Hayatta kalma: hiçbir şey yapmayan ve dikkatli acemi", "");
    const ozet = {};
    for (const h of hayatta.satirlar) {
      const k = `${h.oyuncu}/${h.zorluk}`;
      (ozet[k] ??= []).push(h.gun);
    }
    s.push("| Oyuncu | Zorluk | Oyun | Medyan gün | En kısa | 3 yıla varan |");
    s.push("|---|---|---|---|---|---|");
    for (const [k, g] of Object.entries(ozet)) {
      const [oy, z] = k.split("/");
      s.push(
        `| ${oy} | ${z} | ${g.length} | ${medyan(g)} | ${Math.min(...g)} | ${g.filter((x) => x >= 1095).length} |`,
      );
    }
    s.push("", "| Oyuncu | Zorluk | Ülke | Tohum | Gün | Neden |");
    s.push("|---|---|---|---|---|---|");
    for (const h of hayatta.satirlar)
      s.push(
        `| ${h.oyuncu ?? "hicbir"} | ${h.zorluk} | ${h.ulke} | ${h.tohum ?? ""} | ${h.gun} | ${h.neden ?? "sürüyor"} |`,
      );
  }
  s.push("");
  return s.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = argumanlar(process.argv.slice(2));
  if (arg.yardim || arg.help) {
    console.log(`Kullanım: node tools/oyuncu/denge.mjs [seçenekler]
  --bolum savas,kalibrasyon,ekonomi,hayatta   (varsayılan: hepsi)
  --gun N        ekonomi oyunlarının uzunluğu (varsayılan 1500)
  --tohum 1,2    ekonomi tohumları (hayatta kalma her zaman 1–7)
  --ulke almanya,abd (ekonomi ve hayatta kalma için; varsayılan 6 ülke)
  --kalibrasyon turkiye:almanya:40   oyuncu:rakip:tohum sayısı (en az 40)
  --hizli        az tohum, kısa oyun (deneme için)
  --cikti klasör (varsayılan ajan-ciktilari/<tarih>)`);
    process.exit(0);
  }
  const tarih = new Date().toISOString().slice(0, 10);
  const cikti = arg.cikti || path.join("ajan-ciktilari", tarih);
  fs.mkdirSync(cikti, { recursive: true });
  const bolum = liste(arg.bolum, [
    "savas",
    "kalibrasyon",
    "ekonomi",
    "hayatta",
  ]);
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
  if (bolum.includes("kalibrasyon")) {
    process.stdout.write("▶ Ordu ölçekli kalibrasyon … ");
    const [
      oyuncu = "turkiye",
      rakip = "almanya",
      n = arg.hizli ? "3" : String(KALIBRASYON_N),
    ] =
      String(typeof arg.kalibrasyon === "string" ? arg.kalibrasyon : "").split(
        ":",
      );
    sonuc.kalibrasyon = kalibrasyonOlc({
      oyuncu: oyuncu || "turkiye",
      rakip: rakip || "almanya",
      n: Number(n) || KALIBRASYON_N,
      katlar: arg.hizli ? [0.7, 1, 1.45] : KATLAR,
    });
    console.log(`${sonuc.kalibrasyon.satirlar.length} kat`);
  }
  if (bolum.includes("ekonomi")) {
    process.stdout.write("▶ Uzun ekonomi … ");
    sonuc.ekonomi = ekonomiOlc({
      ulkeler: ulkeler ?? (arg.hizli ? ["almanya", "abd"] : ULKELER),
      tohumlar: tohumlar.slice(0, arg.hizli ? 1 : 2),
      gun,
    });
    console.log(`${sonuc.ekonomi.oyunlar.length} oyun`);
  }
  if (bolum.includes("hayatta")) {
    process.stdout.write("▶ Hayatta kalma … ");
    sonuc.hayatta = hayattaOlc({
      ulkeler: ulkeler ?? (arg.hizli ? ["turkiye"] : ULKELER),
      tohumlar: arg.hizli ? [1] : HAYATTA_TOHUMLAR,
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
