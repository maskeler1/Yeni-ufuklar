// Tufan (ek tur): kabine.mjs'in taban koşusu — her bakan önerisi reddedilir.
// Onaylayan oyuncunun gelirini bununla karşılaştır (V13 hedefi: ≤ 1,4 kat).
//   node tools/oyuncu/olcum/kabine-taban.mjs [--cikti dosya]
import { argumanlar, yaz } from "./ortak.mjs";
import { kabineOlc } from "./kabine.mjs";

const arg = argumanlar();
yaz(kabineOlc({ reddet: true }), arg);
