// Tufan (ek tur): ürün ticareti ve toplum kartı uzun oyunda (madde 81, 82).
// - Otomatik ithalatın günlük gelire oranı (fiyatlar ölçeksiz mi?)
// - Teşvik onaylayan ile reddeden oyuncu: 1.100 günde emeklilik yükü,
//   doğurganlık, nüfus, istikrar, teşvik gideri.
//   node tools/oyuncu/olcum/toplum-urun.mjs [--gun 1100] [--cikti dosya]
import { D, argumanlar, strategies, yaz, yeniOyun } from "./ortak.mjs";

const arg = argumanlar();
const GUN = Number(arg.gun) || 1100;
const out = { urun: [], toplum: [] };
for (const ulke of ["japonya", "almanya", "turkiye"])
  for (const tesvik of [true, false]) {
    const s = yeniOyun({ ulke, tohum: 14 });
    let ithalat = 0;
    let ihracat = 0;
    let tesvikGider = 0;
    let sosyal = 0;
    let gelirTop = 0;
    let kitlik = 0;
    const ornek = [];
    for (let g = 1; g <= GUN && !s.read("state.ended"); g += 1) {
      if (s.j(`${D}.society.snapshot(state).proposal`))
        s.j(
          tesvik
            ? `${D}.society.approveIncentive(state)`
            : `${D}.society.rejectIncentive(state)`,
        );
      strategies.good(s);
      s.gun(1);
      const gunluk = s.j(`(() => {
        const t = state.centralBank.days[state.centralBank.days.length - 1] || { income: {}, expense: {} };
        return { i: t.expense.ithalat || 0, e: t.income.ihracat || 0, te: t.expense.tesvik || 0, so: t.expense.sosyal || 0,
          k: Object.values(state.goods.shortage).reduce((a, b) => a + (b > 0 ? 1 : 0), 0) };
      })()`);
      const gelir = s.read("ratesFor(state).money");
      ithalat += gunluk.i;
      ihracat += gunluk.e;
      tesvikGider += gunluk.te;
      sosyal += gunluk.so;
      gelirTop += gelir;
      kitlik += gunluk.k;
      if ([10, 60, 365, 1100].includes(g))
        ornek.push({
          g,
          gelir: Math.round(gelir),
          ithalatGunluk: gunluk.i,
          ithalatPayi:
            Math.round((gunluk.i / Math.max(1, gelir)) * 10000) / 100,
        });
    }
    const t = s.j(`${D}.society.snapshot(state)`);
    const ort = gelirTop / GUN;
    if (tesvik)
      out.urun.push({
        ulke,
        ornek,
        toplamIthalat: Math.round(ithalat),
        toplamIhracat: Math.round(ihracat),
        kitlikGunUrun: kitlik,
        fiyatlar: s.j("state.goods.prices"),
      });
    out.toplum.push({
      ulke,
      tesvik,
      gun: s.read("state.day"),
      bitti: s.read("state.ended"),
      dogurganlik: t.fertility,
      ortanca: t.median,
      yasam: t.life,
      yasli: t.elder,
      emekliGunluk: t.pension,
      nufus: Math.round(s.read(`${D}.society.populationNow(state)`) * 10) / 10,
      istikrar: Math.round(s.read("state.stability")),
      tesvikGider: Math.round(tesvikGider),
      sosyalGider: Math.round(sosyal),
      ortGunlukGelir: Math.round(ort),
      giderGelirGunu: Math.round(((tesvikGider + sosyal) / ort) * 100) / 100,
    });
  }
yaz(out, arg);
