// Tufan (ek tur): madenler, casus, sabotaj, rezerv, kabine, toplum, ürün,
// din alanları kaydet → aç sonrası aynı mı; imzası doğru ama içi uç
// değerli kayıt açılışta temizleniyor mu (madde 96)?
//   node tools/oyuncu/olcum/kayit-sistem.mjs [--cikti dosya]
import { D, argumanlar, tara, yaz, yeniOyun } from "./ortak.mjs";

const s = yeniOyun({ ulke: "brezilya", tohum: 17 });
s.iyiOyna(200);
s.run("state.money = 1e9;");
// Her sistemde yarım kalmış iş bırak.
s.j(
  `${D}.mines.startDrill(state, ${D}.mines.snapshot(state).sites.find((x) => x.status === "unknown").id, "ileri")`,
);
s.j(`${D}.espionage.send(state, "abd")`);
s.j(`${D}.espionage.startSabotage(state, "japonya")`);
s.j(`${D}.centralBank.tradeReserve(state, "gold", 5000)`);
s.run(
  `state.council.card = { issue: "butce", day: state.day, until: state.day + 15 }; ${D}.council.choose(state, "borc"); state.council.card = { issue: "istikrar", day: state.day, until: state.day + 15 };`,
);
s.run(
  `${D}.society.addRequest(state, { from: "abd", kind: "afet", amount: 200, place: "X" });`,
);
s.j(`${D}.goods.buy(state, "rice", 20, "dunya")`);
const ALAN =
  "JSON.stringify({ mines: state.mines.drill, spy: state.spyOps, sab: state.sabotage.ops, res: state.centralBank.reserves, council: [state.council.card, state.council.timed], soc: state.society.requests.length, goods: state.goods.stock, faith: [state.faith.harmony, state.faith.pool.length], net: state.spyNetwork, cust: state.customScenario ?? null })";
const once = s.read(ALAN);
const raw = s.read("buildSavePayload()");
s.run(`applyLoadedGame(parseSave(${JSON.stringify(raw)}).saved);`);
const sonra = s.read(ALAN);
const out = { ayni: once === sonra };
if (once !== sonra)
  out.fark = { once: JSON.parse(once), sonra: JSON.parse(sonra) };
// Uç değerler (oyunun kendi imzalama yoluyla imzalı).
s.run(
  'state.centralBank.reserves = { gold: -5, usd: 1e300, eur: NaN }; state.counterIntel = 99; state.spyOps = Array.from({ length: 50 }, () => ({ targetId: "abd", sendDay: 1, returnDay: 2 })); state.mines.streak = 999; state.goods.stock.wheat = -50; state.council.timed = [{ kind: "loan", value: 1e12, until: 1e9 }]; state.faith.harmony = 1e9; state.society.fertility = -3; state.spyNetwork = { abd: 99 }; state.sabotage.stats.damage = "x";',
);
const raw2 = s.read("buildSavePayload()");
const p = s.j(`({ hata: parseSave(${JSON.stringify(raw2)}).error ?? null })`);
let temiz = null;
if (!p.hata) {
  s.run(`applyLoadedGame(parseSave(${JSON.stringify(raw2)}).saved);`);
  temiz = s.j(
    `({ res: state.centralBank.reserves, rezervDegeri: ${D}.centralBank.reserveValue(state), counter: state.counterIntel, spyOps: state.spyOps.length, streak: state.mines.streak, wheat: state.goods.stock.wheat, loan: state.council.timed, harmony: state.faith.harmony, fert: state.society.fertility, net: state.spyNetwork })`,
  );
  s.gun(30);
  temiz.sonra30 = { hazine: s.read("state.money"), sorun: tara(s) };
}
out.ucDeger = { parse: p, temiz };
yaz(out, argumanlar());
