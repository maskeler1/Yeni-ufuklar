// Tufan (ek tur): casus, sabotaj ve eski rapor (madde 80, 87, 88).
// 1) 400 casus görevi (oyunun kendi resolveDue'su): ilişki bedeli, başarı.
// 2) 900 gün önceki casus raporu savaş istihbaratında hâlâ güven veriyor mu?
// 3) Sabotaj: bedel/hasar oranı ve bildirimdeki tutar.
//   node tools/oyuncu/olcum/casus.mjs [--cikti dosya]
import { D, argumanlar, yaz, yeniOyun } from "./ortak.mjs";

const out = {};
const s = yeniOyun({ ulke: "turkiye", tohum: 9 });
s.iyiOyna(30);
const anlik = s.read("JSON.stringify(state)");
const geri = (ek = "") =>
  s.run(`state = JSON.parse(${JSON.stringify(anlik)}); ${ek}`);
{
  let iliski = 0;
  let basari = 0;
  let yakalanma = 0;
  let dunya = 0;
  for (let i = 0; i < 400; i += 1) {
    geri("state.money = 1e9;");
    s.j(`${D}.espionage.send(state, "almanya")`);
    s.run("state.day += 5;");
    const o = s.j(`${D}.espionage.resolveDue(state, Math.random)`)[0];
    iliski += o.relationPenalty;
    dunya += o.globalPenalty * 4;
    if (o.success) basari += 1;
    if (o.caught) yakalanma += 1;
  }
  out.casus400 = {
    basari,
    yakalanma,
    ortHedefIliskiKaybi: iliski / 400,
    ortDunyaIliskiKaybi: dunya / 400,
  };
}
{
  geri("state.money = 1e9;");
  const raporsuz = s.j(`${D}.war.intel(state, "almanya").confidence`);
  s.run(
    "state.intel = state.intel || {}; state.intel.almanya = { day: state.day, accuracy: 0.9, disinfo: 0.05 };",
  );
  const taze = s.j(`${D}.war.intel(state, "almanya").confidence`);
  s.run("state.day += 900;");
  out.eskiRapor = {
    raporsuz,
    taze,
    gun900Sonra: s.j(`${D}.war.intel(state, "almanya").confidence`),
  };
}
{
  geri();
  s.iyiOyna(365);
  // 0.0.0-a26 — bedel oyunun kendi hesabıyla (0.89.0'dan beri hedefin
  // günlük gelirine oranlı, `sabotageCost`); eski SAB_COST yalnız gelir
  // bilinmezse kullanılan yedek taban.
  const bedel = s.read(`${D}.espionage.sabotageCost(state, "almanya")`);
  const rakipHazine = s.read(
    'state.rivals.find((r) => r.id === "almanya").money',
  );
  s.run(`state.money = Math.max(state.money, ${bedel * 3});`);
  const paraOnce = s.read("state.money");
  const r = s.j(`${D}.espionage.startSabotage(state, "almanya")`);
  const odenen = paraOnce - s.read("state.money");
  s.run("state.day += 4;");
  let o = null;
  for (let i = 0; i < 30 && !o; i += 1)
    o = s.j(`${D}.espionage.resolveSabotage(state, () => 0.01)`)[0] ?? null;
  out.sabotaj = {
    bedel,
    bedelYazi: s.read(`formatMoney(${bedel})`),
    basladi: r.ok,
    odenen: Math.round(odenen),
    rakipHazine: Math.round(rakipHazine),
    hasar: o && o.damage,
    metin: o && o.detail,
    gercekKayipYazi:
      o && o.damage ? s.read(`formatMoney(${o.damage.loss})`) : null,
    olcek: s.read(`${D}.config.costScale(state)`),
  };
}
yaz(out, argumanlar());
