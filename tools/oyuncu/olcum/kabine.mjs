// Tufan (ek tur): kabine kartları ve bakan önerileri (madde 76, 79).
// 1) Kart seçiminin Merkez Bankası defterinde nasıl göründüğü.
// 2) Kart bedellerinin günlük gelire oranı (12., 30., 365., 1.100. gün).
// 3) Bakan önerileri: her bakanlığa atama yapılır, 1.100 gün her öneri
//    onaylanır (`--reddet`: reddedilir); gelir çarpanı ve ödenen toplam.
//   node tools/oyuncu/olcum/kabine.mjs [--reddet] [--cikti dosya]
import { pathToFileURL } from "node:url";
import { D, argumanlar, yaz, yeniOyun } from "./ortak.mjs";

export function kabineOlc({ reddet = false, gun = 1100 } = {}) {
  const out = {};
  // İyi oyuncu bakan atamaz, öneriye karışmaz: kabineyi bu betik yönetir.
  const iyi = { kabine: false };
  {
    const s = yeniOyun({ ulke: "almanya", tohum: 4 });
    s.iyiOyna(200, iyi);
    s.run(`state.money = 50000; ${D}.centralBank.beginDay(state);`);
    s.run(
      `state.council.card = { issue: "yatirim", day: state.day, until: state.day + 15 };`,
    );
    const once = s.j(`${D}.centralBank.summary(state).daily`);
    const r = s.j(
      `${D}.centralBank.track(state, "kabine", () => ${D}.council.choose(state, "hastane"))`,
    );
    const sonra = s.j(`${D}.centralBank.summary(state).daily`);
    out.defter = {
      secim: r.ok,
      once: { gelir: once.income, gider: once.expense },
      sonra: { gelir: sonra.income, gider: sonra.expense, net: sonra.net },
    };
  }
  out.oran = [];
  for (const ulke of ["turkiye", "japonya"]) {
    const s = yeniOyun({ ulke, tohum: 6 });
    for (const hedef of [12, 30, 365, 1100]) {
      s.iyiOyna(hedef, iyi);
      const gelir = s.read("ratesFor(state).money");
      out.oran.push({
        ulke,
        gun: s.read("state.day"),
        gelir: Math.round(gelir),
        hastane600Gun: Math.round((600 / gelir) * 1000) / 1000,
        paket250Gun: Math.round((250 / gelir) * 1000) / 1000,
        butceTetik: s.read("state.money") < 300,
        yatirimTetik: s.read("state.money") >= 3000,
      });
    }
  }
  out.oneri = [];
  for (const ulke of ["almanya", "hindistan"]) {
    const s = yeniOyun({ ulke, tohum: 8 });
    let onay = 0;
    let odenen = 0;
    let enBuyuk = 0;
    let gelirTop = 0;
    const atandi = new Set();
    for (let g = 1; g <= gun && !s.read("state.ended"); g += 1) {
      for (const m of s.j(`${D}.ministers.MINISTRIES.map((x) => x.id)`)) {
        if (atandi.has(m)) continue;
        const c = s.j(
          `${D}.ministers.candidatesFor(state, ${JSON.stringify(m)}).map((c) => c.id)`,
        )[0];
        if (!c) continue;
        if (
          s.j(
            `${D}.ministers.appoint(state, ${JSON.stringify(m)}, ${JSON.stringify(c)})`,
          ).ok
        )
          atandi.add(m);
      }
      for (const p of s.j(
        `${D}.ministers.pendingProposals(state).map((p) => ({ id: p.id, cost: p.cost }))`,
      )) {
        if (reddet || p.cost > s.read("state.money")) continue;
        const r = s.j(
          `${D}.centralBank.track(state, "oneri", () => ${D}.ministers.approveProposal(state, ${JSON.stringify(p.id)}))`,
        );
        if (r.ok) {
          onay += 1;
          odenen += p.cost;
          enBuyuk = Math.max(enBuyuk, p.cost);
        }
      }
      s.iyiOyna(s.read("state.day") + 1, iyi);
      gelirTop += s.read("ratesFor(state).money");
    }
    const ort = gelirTop / gun;
    out.oneri.push({
      ulke,
      reddet,
      gun: s.read("state.day"),
      bitti: s.read("state.ended"),
      atanan: atandi.size,
      onay,
      odenen,
      enBuyukBedel: enBuyuk,
      ortGunlukGelir: Math.round(ort),
      odenenGunlukGelirKati: Math.round((odenen / ort) * 10) / 10,
      carpanPara: s.read("Math.round(state.multipliers.money * 1000) / 1000"),
      carpanBilim: s.read(
        "Math.round(state.multipliers.science * 1000) / 1000",
      ),
    });
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = argumanlar();
  yaz(kabineOlc({ reddet: Boolean(arg.reddet) }), arg);
}
