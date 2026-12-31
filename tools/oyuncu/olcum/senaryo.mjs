// Tufan (ek tur): senaryolu uzun oyunlar ve senaryo kaydı (madde 83).
// 1) "Özel" senaryo (kriz sıklığı ×2) kaydedilip açılınca çarpan korunuyor mu?
// 2) Krizde ülke / Zengin ama istikrarsız / Özel ile 1.100 gün (--hizli: 200).
// 3) Senaryo olay metni İngilizcede.
//   node tools/oyuncu/olcum/senaryo.mjs [--hizli] [--cikti dosya]
import { D, argumanlar, strategies, yaz, yeniOyun } from "./ortak.mjs";

const arg = argumanlar();
function basla({
  ulke,
  zorluk = "normal",
  tohum = 1,
  senaryo = "none",
  ozel = null,
  dil = "tr",
}) {
  return yeniOyun({
    ulke,
    zorluk,
    tohum,
    kurulum: (s) => {
      if (dil === "en") s.run(`${D}.i18n.setLang && ${D}.i18n.setLang("en");`);
      s.run(`selectedScenarioId = ${JSON.stringify(senaryo)};`);
      if (ozel)
        s.run(
          `readCustomScenario = () => ${D}.scenarios.cleanCustom(${JSON.stringify(ozel)});`,
        );
    },
  });
}
const durum = (s) =>
  s.j(
    `({ senaryo: state.scenario ?? null, kriz: ${D}.config.crisisScale(state), ozel: state.customScenario ?? null, gelirCarpani: ${D}.scenarios.incomeFactor(state) })`,
  );
const kaydetAc = (s) => {
  const raw = s.read("buildSavePayload()");
  const p = s.j(`parseSave(${JSON.stringify(raw)})`);
  if (!p.saved) return { hata: p.error ?? "parse" };
  s.run(`applyLoadedGame(parseSave(${JSON.stringify(raw)}).saved);`);
  return durum(s);
};
const out = {};
{
  const s = basla({
    ulke: "almanya",
    senaryo: "ozel",
    ozel: {
      treasury: 1,
      stability: 70,
      food: 150,
      factions: 50,
      rivals: 1,
      crisis: 2,
    },
  });
  out.kayitOzel = { once: durum(s), sonra: kaydetAc(s) };
  const k = basla({ ulke: "almanya", senaryo: "kriz" });
  k.gun(100);
  out.kayitKriz = { once: durum(k), sonra: kaydetAc(k) };
}
out.uzun = [];
const gun = arg.hizli ? 200 : 1100;
for (const ulke of ["turkiye", "japonya", "brezilya"])
  for (const [senaryo, ozel] of [
    ["none", null],
    ["kriz", null],
    ["zengin", null],
    [
      "ozel",
      {
        treasury: 0.25,
        stability: 35,
        food: 50,
        factions: 35,
        rivals: 1.6,
        crisis: 2,
      },
    ],
  ])
    for (const zorluk of ["normal", "zor"]) {
      const s = basla({ ulke, zorluk, tohum: 31, senaryo, ozel });
      const ist = [];
      for (let g = 1; g <= gun && !s.read("state.ended"); g += 1) {
        strategies.good(s);
        s.gun(1);
        if (g % 100 === 0) ist.push(Math.round(s.read("state.stability")));
      }
      out.uzun.push({
        ulke,
        senaryo,
        zorluk,
        gun: s.read("state.day"),
        bitti: s.read("state.ended"),
        neden: s.read("state.endReason") ?? null,
        istikrar100: ist.join(","),
        gelir: Math.round(s.read("ratesFor(state).money")),
        krizOlcek: s.read(`${D}.config.crisisScale(state)`),
      });
    }
{
  const s = basla({ ulke: "japonya", senaryo: "kriz", dil: "en" });
  out.enMetin = s.j(
    'events.filter((e) => e.icon === "🎬").map((e) => [e.title, e.detail])',
  );
  const z = basla({ ulke: "japonya", senaryo: "zengin", dil: "en" });
  out.enMetinZengin = z.j(
    'events.filter((e) => e.icon === "🎬").map((e) => [e.title, e.detail])',
  );
}
yaz(out, arg);
