// Tufan (ek tur): Merkez Bankası defterinde "Diğer" satırına düşen
// tutarların kaynağı (madde 89). central-bank.js'in bir kopyası vm içinde
// yeniden yüklenir; put() "diger" yazınca yığının ilk oyun satırı
// kaydedilir. Depodaki dosya değişmez.
//   node tools/oyuncu/olcum/diger3.mjs [ülke] [--cikti dosya]
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { argumanlar, root, strategies, yaz, yeniOyun } from "./ortak.mjs";

const arg = argumanlar();
const s = yeniOyun({ ulke: arg._[0] || "turkiye", tohum: 1 });
for (let g = 1; g <= 360; g += 1) {
  strategies.good(s);
  s.gun(1);
}
let src = fs.readFileSync(path.join(root, "src/core/central-bank.js"), "utf8");
src = src.replace(
  "function put(cb, kind, amount) {",
  `function put(cb, kind, amount) {
    if (kind === "diger" || (!INCOME.includes(kind) && amount > 0) || (!EXPENSE.includes(kind) && amount < 0)) {
      const st = new Error().stack.split("\\n").slice(2).map((x) => x.trim()).filter((x) => !/central-bank/.test(x)).slice(0, 2).join(" | ");
      const k = (amount > 0 ? "+ " : "- ") + kind + " <- " + st;
      globalThis.__k = globalThis.__k || {};
      globalThis.__k[k] = (globalThis.__k[k] || 0) + amount;
    }`,
);
vm.runInContext(src, s.ctx, { filename: "central-bank-izli.js" });
for (let g = 1; g <= 30; g += 1) {
  strategies.good(s);
  s.gun(1);
}
const k = s.j("globalThis.__k || {}");
yaz(
  Object.entries(k)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 12)
    .map(([a, b]) => ({ tutar: Math.round(b), kaynak: a })),
  arg,
);
