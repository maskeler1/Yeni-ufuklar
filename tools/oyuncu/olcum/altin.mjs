// Tufan (ek tur): altın rezerviyle savaş şoku kârı (madde 90). Hazine altına
// çevrilir, savaş ilan edilir (altın şoku), aynı gün satılır; ilan bedeli
// düşülünce kazanç kalıyor mu? Ayrıca 500 günlük altın fiyat yolu.
//   node tools/oyuncu/olcum/altin.mjs [--cikti dosya]
import { D, argumanlar, strategies, yaz, yeniOyun } from "./ortak.mjs";

const s = yeniOyun({ ulke: "turkiye", tohum: 21 });
const yol = [];
while (s.read("state.day") < 500) {
  strategies.good(s);
  s.gun(1);
  if (s.read("state.day") % 50 === 0)
    yol.push([
      s.read("state.day"),
      Math.round(s.read(`${D}.markets.price(state, "gold")`)),
    ]);
}
const gelir = s.read("ratesFor(state).money");
s.run(`state.money = ${Math.round(gelir * 400)};`);
const h0 = s.read("state.money");
const adim = s.read(`${D}.config.price(state, 500)`);
let n = 0;
while (s.read("state.money") > adim && n < 1000) {
  s.j(`${D}.centralBank.tradeReserve(state, "gold", ${adim})`);
  n += 1;
}
const altin0 = s.read(`${D}.markets.price(state, "gold")`);
const hedef = s.j(
  "state.diplomacy.slice().sort((a, b) => a.relation - b.relation)[0].countryId",
);
const ilan = s.j(
  `${D}.war.declareWar(state, ${JSON.stringify(hedef)}, Math.random, state.day, { approved: true })`,
);
const altin1 = s.read(`${D}.markets.price(state, "gold")`);
let m = 0;
while (s.read("state.centralBank.reserves.gold") > 1e-6 && m < 2000) {
  if (!s.j(`${D}.centralBank.tradeReserve(state, "gold", -${adim})`).ok) break;
  m += 1;
}
const h1 = s.read("state.money");
yaz(
  {
    gun: s.read("state.day"),
    gunlukGelir: Math.round(gelir),
    hazineOnce: h0,
    altinOnce: altin0,
    altinSonra: altin1,
    savasIlani: ilan.ok,
    ilanBedeli: ilan.cost ? ilan.cost.money : null,
    hazineSonra: Math.round(h1),
    // Hazine farkı ilan bedelini de içerir: ≤ 0 ise hile kâr bırakmıyor.
    netKazanc: Math.round(h1 - h0),
    netKazancGunlukGelir: Math.round(((h1 - h0) / gelir) * 10) / 10,
    tiklama: n + m,
    altinYolu: yol,
  },
  argumanlar(),
);
