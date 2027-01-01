// Tufan (ek tur): din görevlisi uygunluğu (madde 84). Hedefte hiç olmayan
// dinden görevli "uygun" sayılıyor mu; havuz her oyunda aynı mı?
//   node tools/oyuncu/olcum/din.mjs [--cikti dosya]
import { D, argumanlar, yaz, yeniOyun } from "./ortak.mjs";

// 0.0.0-a26 — ölçü oyunun gönderim kapısıyla (`faith.canSend`): topluluğu
// olmayan hedefe gönderim açılıyor mu? Eskiden eski puan eşiği (35)
// sayılıyordu; kapı 0.89.0'dan beri önce topluluğa bakıyor.
const out = { uyum0Gecen: [], kapali: 0, acik: 0, havuz: {} };
for (const ulke of ["turkiye", "abd", "japonya", "hindistan"]) {
  for (const tohum of [1, 2]) {
    const s = yeniOyun({ ulke, tohum });
    s.run(`${D}.faith.ensure(state);`);
    out.havuz[`${ulke}-t${tohum}`] = s
      .j(
        'state.faith.pool.map((e) => e.name + "/" + e.religion + "/" + e.skill)',
      )
      .join(", ");
    if (tohum !== 1) continue;
    // Para ve bekleme kapıyı kapatmasın: yalnız uygunluk ölçülür.
    s.run("state.money = 1e12;");
    for (const hedef of s.j("state.diplomacy.map((d) => d.countryId)"))
      for (const e of s.j("state.faith.pool")) {
        const args = `state, ${JSON.stringify(e.id)}, ${JSON.stringify(hedef)}`;
        const x = s.j(`${D}.faith.suitability(${args})`);
        const kapi = s.j(`${D}.faith.canSend(${args})`);
        if (kapi.ok) out.acik += 1;
        if (kapi.error === "no-community") out.kapali += 1;
        if (!x.community && kapi.ok)
          out.uyum0Gecen.push(
            `${ulke}→${hedef}: ${e.name} (${e.religion}, hedefte %${x.targetShare}) puan ${x.score}`,
          );
      }
  }
}
yaz(out, argumanlar());
