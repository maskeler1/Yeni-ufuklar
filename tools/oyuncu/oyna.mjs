#!/usr/bin/env node
// Oyuncu ajanlarının komut satırı. Örnekler:
//   node tools/oyuncu/oyna.mjs --hepsi
//   node tools/oyuncu/oyna.mjs --persona savasci --ulke almanya --gun 730
//   node tools/oyuncu/oyna.mjs --persona ekonomist --tohum 1,2,3 --cikti ajan-ciktilari/deneme
// Çıktı klasörüne her oyun için <persona>-<ülke>-<zorluk>-t<tohum>.json ve
// hepsinin özeti ozet.md yazılır. Oyun koduna dokunmaz.
import fs from "node:fs";
import path from "node:path";
import { oynaAsenkron } from "./surucu.mjs";
import { personalar } from "./personalar.mjs";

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

const arg = argumanlar(process.argv.slice(2));
if (arg.yardim || arg.help) {
  console.log(
    [
      "Kullanım: node tools/oyuncu/oyna.mjs [--hepsi | --persona ad[,ad]]",
      "  --ulke turkiye|abd|almanya|japonya|brezilya|hindistan",
      "  --zorluk kolay|normal|zor   --gun N   --tohum 1[,2,3]",
      "  --cikti klasör (varsayılan ajan-ciktilari/<tarih>)",
      `Personalar: ${Object.keys(personalar).join(", ")}`,
    ].join("\n"),
  );
  process.exit(0);
}

const secilen = arg.hepsi
  ? Object.keys(personalar)
  : String(arg.persona || "savasci")
      .split(",")
      .map((s) => s.trim());
for (const id of secilen) {
  if (!personalar[id]) {
    console.error(`Bilinmeyen persona: ${id}`);
    process.exit(2);
  }
}
const tohumlar = String(arg.tohum || "1")
  .split(",")
  .map((s) => Number(s.trim()))
  .filter(Number.isFinite);
const tarih = new Date().toISOString().slice(0, 10);
const cikti = path.resolve(arg.cikti || path.join("ajan-ciktilari", tarih));
fs.mkdirSync(cikti, { recursive: true });

const sonuclar = [];
for (const id of secilen) {
  for (const tohum of tohumlar) {
    const persona = personalar[id];
    const secenek = { tohum };
    if (arg.ulke) secenek.ulke = arg.ulke;
    if (arg.zorluk) secenek.zorluk = arg.zorluk;
    if (arg.gun) secenek.gun = Number(arg.gun);
    process.stdout.write(`▶ ${persona.ad} (tohum ${tohum}) … `);
    // Eşzamansız sürücü: kaotik personanın kayıt kodu ve yuva turu da koşar.
    const sonuc = await oynaAsenkron(persona, secenek);
    sonuclar.push(sonuc);
    const dosya = `${id}-${sonuc.ulke}-${sonuc.zorluk}-t${tohum}.json`;
    fs.writeFileSync(
      path.join(cikti, dosya),
      JSON.stringify(sonuc, null, 2) + "\n",
    );
    console.log(
      `${sonuc.oynananGun} gün, ${sonuc.bulgular.length} bulgu, ${Math.round(sonuc.sureMs / 1000)} sn`,
    );
  }
}

// Aynı klasörü kullanan ajanlar birbirinin özetini ezmesin.
const ozetAdi = arg.hepsi ? "ozet.md" : `ozet-${secilen.join("-")}.md`;
fs.writeFileSync(path.join(cikti, ozetAdi), ozetYaz(sonuclar));
console.log(`\nÖzet: ${path.join(cikti, ozetAdi)}`);

function ozetYaz(liste) {
  const satir = [];
  satir.push(`# Oyuncu ajanları — otomatik özet (${tarih})`, "");
  satir.push(
    "Bu dosyayı `tools/oyuncu/oyna.mjs` yazdı. Bulgular otomatik denetimden gelir;",
    "ajanlar bunları oyunu kendileri inceleyerek doğrular ve tam listeye taşır.",
    "",
  );
  satir.push(
    "| Persona | Ülke | Zorluk | Gün | Son | Para | İstikrar | Savaş (başl./bitti/savunma) | Farklı olay | Bulgu |",
    "|---|---|---|---|---|---|---|---|---|---|",
  );
  for (const s of liste) {
    satir.push(
      `| ${s.persona} | ${s.ulke} | ${s.zorluk} | ${s.oynananGun}/${s.hedefGun} | ${s.son.bitti ? `yenilgi: ${s.son.neden}` : "sürüyor"} | ${s.son.para} | ${s.son.istikrar} | ${s.sayac.savasBasladi}/${s.sayac.savasBitti}/${s.sayac.savunmaSavasi} | ${s.sayac.farkliOlaylar} | ${s.bulgular.length} |`,
    );
  }
  satir.push("", "## Bulgular", "");
  const tum = new Map();
  for (const s of liste) {
    for (const b of s.bulgular) {
      const k = b.kod;
      if (!tum.has(k)) tum.set(k, { ...b, kimde: [] });
      tum.get(k).kimde.push(`${s.persona}/${s.ulke}/t${s.tohum}@${b.gun}`);
    }
  }
  const sirali = [...tum.values()].sort((a, b) => a.onem.localeCompare(b.onem));
  if (!sirali.length) satir.push("Otomatik denetim bir şey bulmadı.");
  for (const b of sirali) {
    satir.push(
      `- **[${b.onem}] ${b.baslik}**${b.ayrinti ? ` — ${b.ayrinti}` : ""} (${b.kimde.join(", ")})`,
    );
  }
  const notlar = liste.flatMap((s) =>
    s.gunluk.map((n) => `${s.persona}@${n.gun} ${n.tur}: ${n.mesaj}`),
  );
  if (notlar.length) {
    satir.push("", "## Persona notları (son 40)", "");
    for (const n of notlar.slice(-40)) satir.push(`- ${n}`);
  }
  satir.push("");
  return satir.join("\n");
}
