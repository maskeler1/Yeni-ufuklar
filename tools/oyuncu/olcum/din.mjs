// Tufan (ek tur): din görevlisi uygunluğu (madde 84). Hedefte hiç olmayan
// dinden görevli "uygun" sayılıyor mu; havuz her oyunda aynı mı?
//   node tools/oyuncu/olcum/din.mjs [--cikti dosya]
import { D, argumanlar, yaz, yeniOyun } from "./ortak.mjs";

const out = { uyum0Gecen: [], havuz: {} };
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
    for (const hedef of s.j("state.diplomacy.map((d) => d.countryId)"))
      for (const e of s.j("state.faith.pool")) {
        const x = s.j(
          `${D}.faith.suitability(state, ${JSON.stringify(e.id)}, ${JSON.stringify(hedef)})`,
        );
        if (x.match === 0 && x.score >= 35)
          out.uyum0Gecen.push(
            `${ulke}→${hedef}: ${e.name} (${e.religion}, hedefte %${x.targetShare}) puan ${x.score}`,
          );
      }
  }
}
yaz(out, argumanlar());
