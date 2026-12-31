// Oyuncu ajanlarının değişmez denetimi. Her gün tek bir durum okumasıyla
// çalışır; bulduğu her sorunu bir kez (ilk görüldüğü günle) kaydeder.
// Eşikler NOVA'nın sabit kararlarına göre seçildi (docs/NOVA-KURALLARI.md).

const SAYISAL = [
  "money",
  "food",
  "science",
  "stability",
  "tech",
  "industry",
  "power",
  "farms",
  "labs",
];

// Bulgu önemi: A = oyunu bozan, B = oyunu kötüleştiren, C = küçük/cila.
export function denetciKur(baglam) {
  const bulgular = new Map();
  const sayac = {
    savasBasladi: 0,
    savunmaSavasi: 0,
    savasBitti: 0,
    olaylar: 0,
    farkliOlaylar: new Set(),
    isyanGunu: 0,
    koalisyonGunu: 0,
    // Kesintisiz en uzun koalisyon (toplam gün değil; 10 yıllık oyunda
    // 540 + 540 + 150 gün üç ayrı koalisyondur).
    koalisyonEnUzun: 0,
    rakipSavasi: 0,
    kayitBoyutlari: [],
  };
  // Muafiyet persona adına değil tarza bağlıdır: barışçı tarz rakipler
  // arası savaşları arabuluculukla bitirir.
  const tarz = baglam.tarz ?? baglam.persona;
  const gorulenRakipSavasi = new Set();
  let koalisyonSeri = 0;
  const gorulenSavas = new Map();
  let onceki = null;
  let paraAyniGun = 0;
  let istikrarTavanGun = 0;
  let olayAcikGun = 0;
  let sonOlay = null;
  let treeDoneDay = null;

  function bulgu(kod, onem, baslik, gun, ayrinti = "") {
    if (bulgular.has(kod)) {
      bulgular.get(kod).tekrar += 1;
      return;
    }
    bulgular.set(kod, { kod, onem, baslik, gun, ayrinti, tekrar: 1 });
  }

  return {
    bulgu,
    hata(yer, gun, error) {
      const mesaj = String(error?.message || error).slice(0, 300);
      bulgu(
        `hata:${yer}:${mesaj.slice(0, 60)}`,
        "A",
        `${yer} sırasında hata fırlatıldı`,
        gun,
        mesaj,
      );
    },
    konsol(tur, gun, args) {
      const mesaj = args
        .map((a) => (a instanceof Error ? a.message : String(a)))
        .join(" ")
        .slice(0, 300);
      bulgu(
        `konsol:${tur}:${mesaj.slice(0, 50)}`,
        tur === "error" ? "B" : "C",
        `Oyun konsola ${tur === "error" ? "hata" : "uyarı"} yazdı`,
        gun,
        mesaj,
      );
    },
    gun(d) {
      for (const key of SAYISAL) {
        if (!Number.isFinite(d[key]))
          bulgu(
            `sayi:${key}`,
            "A",
            `state.${key} sayı değil (${d[key]})`,
            d.day,
          );
      }
      if (d.stability < 0 || d.stability > 100)
        bulgu(
          "istikrar-aralik",
          "A",
          "İstikrar 0–100 dışına çıktı",
          d.day,
          String(d.stability),
        );
      if (d.food < 0 || d.science < 0)
        bulgu("negatif-stok", "A", "Gıda ya da bilim eksiye düştü", d.day);
      for (const rel of d.relations) {
        if (!Number.isFinite(rel.r) || rel.r < 0 || rel.r > 100)
          bulgu(
            `iliski:${rel.id}`,
            "A",
            "İlişki değeri 0–100 dışında",
            d.day,
            `${rel.id}: ${rel.r}`,
          );
      }

      // Savaşlar: kim açtı, ne kadar sürdü.
      for (const w of d.wars) {
        if (!gorulenSavas.has(w.id)) {
          gorulenSavas.set(w.id, { ...w, ilk: d.day });
          sayac.savasBasladi += 1;
          if (w.d && w.a !== w.d && w.d === baglam.ulke)
            sayac.savunmaSavasi += 1;
        }
        const kayit = gorulenSavas.get(w.id);
        if (w.phase !== "active" && !kayit.bitti) {
          kayit.bitti = d.day;
          sayac.savasBitti += 1;
        }
        if (w.phase === "active" && d.day - (w.start ?? kayit.ilk) > 720)
          bulgu(
            "bitmeyen-savas",
            "B",
            "Bir savaş 2 yıldan uzun sürdü ve kendiliğinden bitmedi",
            d.day,
            `${w.a} → ${w.d}`,
          );
      }

      // Olay penceresi açık kalıyor mu (persona olayları çözüyorsa)?
      if (d.event) {
        if (d.event !== sonOlay) {
          sayac.olaylar += 1;
          sayac.farkliOlaylar.add(d.event);
          olayAcikGun = 0;
        }
        olayAcikGun += 1;
        // Her tarz olayları çözer; açık kalan olay seçilemeyen bir seçenektir.
        if (olayAcikGun >= 30)
          bulgu(
            "olay-kapanmiyor",
            "B",
            "Bir olay penceresi 30 gün açık kaldı (hiçbir seçenek seçilemedi)",
            d.day,
            d.event,
          );
      } else olayAcikGun = 0;
      sonOlay = d.event;
      for (const key of d.rivalWars ?? []) {
        if (gorulenRakipSavasi.has(key)) continue;
        gorulenRakipSavasi.add(key);
        sayac.rakipSavasi += 1;
      }
      if (d.unrest) sayac.isyanGunu += 1;
      if (d.coalition) {
        sayac.koalisyonGunu += 1;
        koalisyonSeri += 1;
        sayac.koalisyonEnUzun = Math.max(sayac.koalisyonEnUzun, koalisyonSeri);
      } else koalisyonSeri = 0;

      // Hazine takılı kalıyor mu (tavan ya da donma)?
      if (onceki && d.money === onceki.money && d.money > 0) paraAyniGun += 1;
      else paraAyniGun = 0;
      if (paraAyniGun >= 60)
        bulgu(
          "hazine-donuk",
          "B",
          "Hazine 60 gün boyunca kuruşu kuruşuna aynı kaldı (tavan ya da donma)",
          d.day,
          String(d.money),
        );

      if (d.stability >= 99.5) istikrarTavanGun += 1;
      else istikrarTavanGun = 0;
      if (istikrarTavanGun >= 365)
        bulgu(
          "istikrar-tavan",
          "B",
          "İstikrar bir yıl boyunca 100'de kaldı; risk kalmıyor",
          d.day,
        );

      if (treeDoneDay === null && d.researchDone) treeDoneDay = d.day;
      if (onceki && d.day !== onceki.day + 1 && !d.ended)
        bulgu(
          "gun-atladi",
          "A",
          "Bir advanceDay çağrısı günü 1'den farklı ilerletti",
          d.day,
          `${onceki.day} → ${d.day}`,
        );
      onceki = d;
    },
    // Kayıt yüklendi: gün geriye ya da ileri gidebilir, atlama bulgusu
    // ve donma sayaçları bu güne göre yeniden başlar.
    yuklendi(d) {
      onceki = d;
      paraAyniGun = 0;
      olayAcikGun = 0;
      sonOlay = d?.event ?? null;
    },
    kayit(gun, tur) {
      sayac.kayitBoyutlari.push(tur.boyut);
      if (tur.hata)
        bulgu(
          "kayit-okunamadi",
          "A",
          "Oyunun kendi kaydı geri okunamadı",
          gun,
          tur.hata,
        );
      if (tur.boyut > 900_000)
        bulgu(
          "kayit-buyuk",
          "B",
          "Kayıt 900 KB'ı geçti (yükleme sınırına yaklaşıyor)",
          gun,
          `${Math.round(tur.boyut / 1024)} KB`,
        );
    },
    bitir(son) {
      if (son.ended && son.endReason)
        bulgu(
          `yenilgi:${son.endReason}`,
          "C",
          `Oyun yenilgiyle bitti (${son.endReason})`,
          son.day,
        );
      // Dünyada savaş: oyuncunun savaşları ve rakipler arası savaşlar.
      if (
        gorulenSavas.size + gorulenRakipSavasi.size === 0 &&
        son.day >= 1095 &&
        tarz !== "barisci"
      )
        bulgu(
          "savassiz-dunya",
          "B",
          "Üç yıl boyunca dünyada hiç savaş çıkmadı",
          son.day,
        );
      if (sayac.koalisyonEnUzun > 540)
        bulgu(
          "koalisyon-uzun",
          "B",
          "Koalisyon 540 günden uzun kesintisiz açık kaldı",
          son.day,
          `en uzun ${sayac.koalisyonEnUzun} gün, toplam ${sayac.koalisyonGunu} gün`,
        );
      return {
        bulgular: [...bulgular.values()].sort((a, b) =>
          a.onem === b.onem ? a.gun - b.gun : a.onem.localeCompare(b.onem),
        ),
        sayac: {
          ...sayac,
          farkliOlaylar: sayac.farkliOlaylar.size,
          agacBittiGun: treeDoneDay,
          enBuyukKayitKB: Math.round(
            Math.max(0, ...sayac.kayitBoyutlari) / 1024,
          ),
          kayitBoyutlari: undefined,
        },
      };
    },
  };
}
