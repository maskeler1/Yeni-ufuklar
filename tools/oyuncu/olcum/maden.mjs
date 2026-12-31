// Tufan (ek tur): sondaj bedeli fiyat ölçeğiyle büyüyor, maden geliri
// büyümüyor mu (madde 78)? Her ülkede keşif bedeli, ihtimal, bir madenin
// günlük geliri, beklenen geri dönüş (gün) ve ömür boyu getiri/bedel.
//   node tools/oyuncu/olcum/maden.mjs [--cikti dosya]
import { D, argumanlar, yaz, yeniOyun } from "./ortak.mjs";

const out = [];
for (const ulke of [
  "turkiye",
  "abd",
  "almanya",
  "brezilya",
  "japonya",
  "hindistan",
]) {
  const s = yeniOyun({ ulke, tohum: 5 });
  for (const hedef of [1, 30, 180, 365, 730, 1100]) {
    s.iyiOyna(hedef);
    out.push({
      ulke,
      ...s.j(`(() => {
        const M = ${D}.mines;
        const yerler = M.sitesOf(state.countryId);
        const deger = yerler.map((x) => ({ v: M.dailyValue(state, x), life: x.life }));
        const omur = deger.reduce((a, x) => a + x.v * x.life, 0) / deger.length;
        const gunluk = deger.reduce((a, x) => a + x.v, 0) / deger.length;
        const ihtimal = M.chance(state, "kesif");
        const kesif = M.costOf(state, "kesif");
        const gelir = ratesFor(state).money;
        return {
          gun: state.day, gelir: Math.round(gelir), kesif, ileri: M.costOf(state, "ileri"), ihtimal,
          madenGunluk: Math.round(gunluk * 10) / 10,
          geriDonusGun: Math.round(kesif / ihtimal / gunluk),
          omurGetiriOrani: Math.round(((omur * ihtimal) / kesif) * 100) / 100,
          madenGelirPayi: Math.round((gunluk / Math.max(1, gelir)) * 10000) / 100,
        };
      })()`),
    });
  }
}
yaz(out, argumanlar());
