// Tufan (ek tur): hazineyi dolar rezervine park etmek hazineye göre
// fiyatlanan bedelleri (mega proje, zirve, bakan önerisi, kriz kaybı) ve
// sıcak parayı nasıl değiştiriyor; rezervin gidiş-dönüş bedeli (madde 77).
//   node tools/oyuncu/olcum/rezerv.mjs [--cikti dosya]
import { D, argumanlar, yaz, yeniOyun } from "./ortak.mjs";

const sonuc = {};
for (const ulke of ["almanya", "turkiye"]) {
  const s = yeniOyun({ ulke, tohum: 3 });
  s.iyiOyna(600);
  // Hazine 500 günlük gelir (geç oyun tasarrufçusu).
  const gelir = s.read("ratesFor(state).money");
  s.run(
    `state.money = ${Math.round(gelir * 500)}; ${D}.centralBank.beginDay(state);`,
  );
  const olc = () =>
    s.j(`(() => {
      const A = ${D}.ambitions;
      const zirve = ${D}.summits.SUMMITS[0];
      return {
        hazine: Math.round(state.money),
        rezervDegeri: Math.round(${D}.centralBank.reserveValue(state)),
        sicakPara: ${D}.centralBank.hoardInflation(state),
        gelirCarpani: Math.round(${D}.centralBank.incomeFactor(state) * 1000) / 1000,
        zirve: zirve ? ${D}.summits.costOf(state, zirve) : null,
        krizYuzde10: Math.round(state.money * 0.1),
        megaIlk: A.MEGA.length ? A.costFor(state, A.MEGA[0]) : null,
      };
    })()`);
  const once = olc();
  // Tutar seçicisindeki en büyük adım price(500).
  const adim = s.read(`${D}.config.price(state, 500)`);
  let al = 0;
  while (s.read("state.money") > adim * 1.01 && al < 100000) {
    s.j(`${D}.centralBank.tradeReserve(state, "usd", ${adim})`);
    al += 1;
  }
  const park = olc();
  let sat = 0;
  while (s.read("state.centralBank.reserves.usd") > 0.01 && sat < 100000) {
    if (!s.j(`${D}.centralBank.tradeReserve(state, "usd", -${adim})`).ok) break;
    sat += 1;
  }
  const geri = olc();
  sonuc[ulke] = {
    gun: s.read("state.day"),
    gunlukGelir: Math.round(gelir),
    tiklamaAl: al,
    tiklamaSat: sat,
    once,
    park,
    geri,
    gidisDonusKaybiYuzde:
      Math.round((1 - geri.hazine / once.hazine) * 10000) / 100,
  };
}
yaz(sonuc, argumanlar());
