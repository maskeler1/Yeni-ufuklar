// Oyuncu personaları: her biri NOVA'yı başka bir tarzda oynar.
// `oyna(oyun, durum)` her gün başında bir kez çağrılır; `oyun` sürücünün
// sunduğu yüzdür (surucu.mjs → oyunYuzu). Personalar oyunu yalnız oyuncunun
// da yapabildiği eylemlerle oynar; state'i elle değiştirmez.

// Olay seçeneğini bir puanlama fonksiyonuyla seçer.
function olayCoz(oyun, puan) {
  const olay = oyun.olay();
  if (!olay || !olay.choices.length) return;
  let enIyi = 0;
  let enIyiPuan = -Infinity;
  olay.choices.forEach((etki, i) => {
    const p = puan(etki);
    if (p > enIyiPuan) {
      enIyiPuan = p;
      enIyi = i;
    }
  });
  oyun.olayCoz(enIyi);
  // Kaynak yetmediyse pencere açık kalır: kalan ilk seçeneği dene.
  if (oyun.olay()?.title === olay.title) {
    for (let i = 0; i < olay.choices.length; i += 1) {
      oyun.olayCoz(i);
      if (!oyun.olay() || oyun.olay().title !== olay.title) break;
    }
  }
}

// İstikrar bekçisi: iyi bir oyuncunun yaptığı gibi istikrarı izler.
// Düşükken vergi politikasını gevşetir, isyanı müzakereyle çözer; dönüş
// değeri olay seçerken istikrarın ne kadar ağır basacağını söyler.
function istikrarKoru(oyun, d, { buyume = "growth" } = {}) {
  if (d.unrest) oyun.isyanCoz("negotiate");
  const policy =
    d.stability >= 65 ? buyume : d.stability < 45 ? "austerity" : "balanced";
  if (oyun.read("state.taxPolicy") !== policy) oyun.vergiPolitikasi(policy);
  return d.stability < 50 ? 12 : d.stability < 70 ? 4 : 1;
}

// Hizbi 45'in altındaysa onu küstüren yatırımı yapma (iyi oyuncu kuralı).
function kustururMu(oyun, id) {
  const etki = oyun.json(
    `(globalThis.YeniUfuklarData.factions.INVESTMENT_EFFECTS || {})[${JSON.stringify(id)}] || {}`,
  );
  const ruh = oyun.json("state.factions || {}");
  return Object.entries(etki).some(([h, v]) => v < 0 && (ruh[h] ?? 50) < 45);
}

function arastirHepsini(oyun, limit = 3) {
  let n = 0;
  for (const id of oyun.arastirmalar()) {
    if (n >= limit) break;
    if (oyun.arastir(id)) n += 1;
  }
  // Ağaç bitince bilim sürekli araştırmalara gider (boşa birikmesin).
  // Bilimi hazır çağ konusu para bekliyorsa para sürekli araştırmaya gitmez.
  const cag = oyun.cagParasi?.() ?? 0;
  const cagBekliyor = Number.isFinite(cag) && cag > 0;
  if (n === 0 && oyun.agacBitti() && !cagBekliyor) {
    for (const id of oyun.tekrarlar()) {
      if (n >= limit) break;
      if (oyun.tekrarArastir(id)) n += 1;
    }
  }
}

// En yüksek kazanma şansı gösterilen ülke (istihbarat penceresindeki gibi).
function enZayif(oyun, d) {
  let hedef = null;
  for (const rel of d.relations) {
    if (rel.alliance || rel.pact) continue;
    const sans = oyun.kazanmaSansi(rel.id);
    if (!hedef || sans > hedef.sans) hedef = { id: rel.id, sans };
  }
  return hedef;
}

function yatir(oyun, sira, tampon, enFazla = 3) {
  let n = 0;
  // Bilimi hazır çağ araştırması varsa parası ayrılır.
  const cag = oyun.cagParasi?.() ?? 0;
  if (Number.isFinite(cag) && cag > 0) tampon = Math.max(tampon, cag);
  for (const id of sira) {
    if (n >= enFazla) break;
    if (oyun.read("state.money") < tampon) break;
    if (kustururMu(oyun, id)) continue;
    if (oyun.yatirim(id)) n += 1;
  }
}

const savasci = {
  id: "savasci",
  ad: "Savaşçı",
  anlatim:
    "Ordusunu büyütür, en zayıf komşuya savaş açar, akın yapar, kazanınca ağır barış şartı ister, kaybedince seferberlik ve tahkimle direnir.",
  ulke: "turkiye",
  gun: 1460,
  oyna(oyun, d) {
    const agirlik = istikrarKoru(oyun, d);
    olayCoz(oyun, (e) => (e.money ?? 0) / 50 + (e.stability ?? 0) * agirlik);
    yatir(oyun, ["industry", "power", "farm"], 400, 2);
    if (d.day % 7 === 0) arastirHepsini(oyun, 2);
    // Savaşacak gücü yoksa yatırımla ve orduyla büyür.
    // Ordu: haftada bir silah alımı.
    if (d.day % 7 === 3 && d.money > 1500) {
      for (const id of oyun.silahlar().slice(0, 3)) {
        if (oyun.silahAl(id, 1).ok) break;
      }
    }
    const savaslar = oyun.savaslar();
    const benimId = oyun.read("state.countryId");
    for (const w of savaslar) {
      const ben = w.a === benimId;
      // Savunmada ilk gün seferberlik ve tahkim.
      if (!ben && !w.mobilized) {
        oyun.seferberlik(w.id);
        oyun.tahkim(w.id);
      }
      const kazaniyorum = ben ? w.front >= 70 : w.front <= 30;
      const kaybediyorum = ben ? w.front <= 25 : w.front >= 75;
      if (kazaniyorum) {
        const sec = oyun.barisSecenekleri(w.id);
        const toprak = (sec.occupied || sec.territory || []).slice(0, 2);
        oyun.baris(w.id, {
          reparations: 3000,
          territory: toprak,
          recoveryDays: 30,
        });
      } else if (kaybediyorum) {
        oyun.seferberlik(w.id);
        oyun.tahkim(w.id);
      }
    }
    // Barıştaysa her 90 günde bir kazanma şansı en yüksek ülkeye savaş aç.
    if (!savaslar.length && d.day > 60 && d.day % 90 === 0) {
      const hedef = enZayif(oyun, d);
      // Savaşçı da gözü kara değil: istihbarat yarıdan azsa savaş açmaz.
      if (hedef && hedef.sans >= 0.5) {
        const sonuc = oyun.savasIlan(hedef.id);
        if (!sonuc.ok) oyun.not("savas", `İlan reddedildi: ${sonuc.error}`);
      }
    }
    if (d.day % 20 === 0) {
      const hedef = enZayif(oyun, d);
      if (hedef && hedef.sans >= 0.5 && d.stability > 50) oyun.akin(hedef.id);
    }
  },
};

const tuccar = {
  id: "tuccar",
  ad: "Barışçı tüccar",
  anlatim:
    "Asla savaş açmaz; herkesle ticaret, saldırmazlık paktı ve ittifak kurar, elçi ve yardım gönderir, olaylarda istikrarı seçer.",
  ulke: "japonya",
  gun: 1460,
  oyna(oyun, d) {
    const agirlik = istikrarKoru(oyun, d, { buyume: "balanced" });
    olayCoz(
      oyun,
      (e) => (e.stability ?? 0) * 3 * agirlik + (e.money ?? 0) / 200,
    );
    yatir(oyun, ["port", "farm", "industry", "lab"], 300, 2);
    if (d.day % 5 === 0) arastirHepsini(oyun, 2);
    if (d.day % 10 === 0) {
      for (const rel of d.relations) {
        if (!rel.trade) oyun.diplomasi(rel.id, "trade");
        else if (!rel.pact) oyun.diplomasi(rel.id, "pact");
        else if (!rel.alliance) oyun.diplomasi(rel.id, "alliance");
        else if (d.day % 60 === 0) oyun.diplomasi(rel.id, "renew");
      }
    }
    if (d.day % 45 === 0) {
      const enKotu = [...d.relations].sort((a, b) => a.r - b.r)[0];
      if (enKotu) oyun.diplomasi(enKotu.id, "ambassador");
    }
    // Saldırıya uğrarsa: önce direnir, cephe kötüyse barış ister.
    for (const w of oyun.savaslar()) {
      oyun.tahkim(w.id);
      const r = oyun.baris(w.id, { reparations: 0, recoveryDays: 30 });
      if (!r.ok && d.day % 30 === 0)
        oyun.not("savas", `Barış olmadı: ${r.error}`);
    }
  },
};

const ekonomist = {
  id: "ekonomist",
  ad: "Ekonomi ustası",
  anlatim:
    "Her kuruşu hesaplar: en yüksek getirili yatırımı alır, vergi oranlarını ve yasaları ayarlar, araştırmayı hiç bekletmez; uzun oyunda tavanları ve enflasyonu zorlar.",
  ulke: "almanya",
  gun: 3650,
  oyna(oyun, d) {
    const agirlik = istikrarKoru(oyun, d);
    olayCoz(
      oyun,
      (e) =>
        (e.money ?? 0) / 20 +
        (e.science ?? 0) +
        (e.stability ?? 0) * agirlik * 5,
    );
    arastirHepsini(oyun, 4);
    // Yasa için para bırak: tampon yasa bedelinin iki katı.
    const tampon = Math.max(120, 2 * Number(oyun.yasaBedeli()) || 0);
    yatir(
      oyun,
      ["industry", "lab", "power", "datacenter", "satellite", "farm", "tech"],
      tampon,
      6,
    );
    // Yılda bir vergi oranlarını yokla: istikrar iyiyse oranları biraz artır.
    if (d.day % 365 === 200) {
      const oranlar = oyun.vergiOranlari();
      const yeni = {};
      for (const [k, v] of Object.entries(oranlar))
        yeni[k] = d.stability > 60 ? v + 1 : Math.max(0, v - 1);
      const r = oyun.vergiUygula(yeni);
      if (!r.ok) oyun.not("vergi", `Oran değişmedi: ${r.error}`);
    }
    // Çeyrekte bir: istikrar düşükse istikrarı en çok artıran yasa
    // seçeneğine, yüksekse en çok para getirene geç.
    if (d.day % 90 === 45) {
      const anahtar = d.stability < 60 ? "stability" : "money";
      for (const yasa of oyun.yasalar()) {
        const enIyi = [...yasa.options].sort(
          (a, b) => (b.effects[anahtar] ?? 0) - (a.effects[anahtar] ?? 0),
        )[0];
        if (!enIyi || enIyi.id === yasa.current) continue;
        const r = oyun.yasaDegistir(yasa.id, enIyi.id);
        if (r.ok) break;
        if (r.error !== "cooldown")
          oyun.not("yasa", `${yasa.id} değişmedi: ${r.error}`);
      }
    }
  },
};

// Kaotik oyuncu: rastgele düğmelere basar, uç değerler dener, kaydı sık
// sık kaydedip geri yükler ve bozuk kayıt kodu verir.
const kaotik = {
  id: "kaotik",
  ad: "Kaotik tıklayıcı",
  anlatim:
    "Rastgele eylemler, uç vergi oranları, ardı ardına yasa değişikliği, savaş açıp hemen teslim olma, sık kaydet/yükle ve bozuk kayıt kodu dener.",
  ulke: "brezilya",
  gun: 1095,
  oyna(oyun, d) {
    const r = () => Number(oyun.read("Math.random()"));
    if (oyun.olay()) oyun.olayCoz(Math.floor(r() * oyun.olay().choices.length));
    if (d.unrest && r() < 0.5)
      oyun.isyanCoz(r() < 0.5 ? "suppress" : "negotiate");
    const hedef = d.relations[Math.floor(r() * d.relations.length)];
    const zar = r();
    if (zar < 0.15) oyun.yatirim(oyun.projeler()[Math.floor(r() * 8)]);
    else if (zar < 0.2) arastirHepsini(oyun, 1);
    else if (zar < 0.25 && hedef)
      oyun.diplomasi(
        hedef.id,
        ["trade", "pact", "alliance", "sanction", "normalize", "spy", "aid"][
          Math.floor(r() * 7)
        ],
      );
    else if (zar < 0.27 && hedef) oyun.akin(hedef.id);
    else if (zar < 0.28 && hedef) {
      const s = oyun.savasIlan(hedef.id);
      if (s.ok) {
        // Az önce açılan savaşta teslim ol (eski bir savunma savaşında değil).
        const w = oyun.savaslar().find((x) => x.d === hedef.id);
        if (w) oyun.teslim(w.id);
      }
    } else if (zar < 0.3) {
      // Tek bir vergiye uç değer: oyun kırpmalı, çökmemeli.
      const oranlar = oyun.vergiOranlari();
      const anahtarlar = Object.keys(oranlar);
      const k = anahtarlar[Math.floor(r() * anahtarlar.length)];
      if (k)
        oyun.vergiUygula({
          ...oranlar,
          [k]: [0, 100, -5, 999][Math.floor(r() * 4)],
        });
    } else if (zar < 0.32) {
      const yasalar = oyun.yasalar();
      const y = yasalar[Math.floor(r() * yasalar.length)];
      if (y) oyun.yasaDegistir(y.id, y.options[Math.floor(r() * 3)]?.id);
    } else if (zar < 0.33) {
      oyun.vergiPolitikasi(["growth", "austerity", "balanced"][d.day % 3]);
    }
    // Kaydet → yükle döngüsü: oyun aynı yerden sürmeli.
    if (d.day % 97 === 0) {
      const tur = oyun.kayitTuru();
      if (!tur.hata) {
        const para = oyun.read("state.money");
        oyun.kayittanYukle(tur.raw);
        if (oyun.read("state.day") !== d.day)
          oyun.not("kayit", "Yüklemeden sonra gün değişti");
        if (Math.abs(oyun.read("state.money") - para) > 1)
          oyun.not("kayit", "Yüklemeden sonra hazine değişti");
        // Bozuk kayıt: oyun hata vermeli, çökmemeli.
        const bozuk = oyun.bozukKayit(tur.raw.slice(0, tur.raw.length / 2));
        if (!bozuk.error) oyun.not("kayit", "Yarım kayıt kabul edildi");
      }
    }
  },
};

// Acemi oyuncu: olaylara ilk seçeneği verir, başka hiçbir şey yapmaz.
// Oyunun kendi kendine çöküp çökmediğini ve cezaların adil olup olmadığını
// ölçer.
const acemi = {
  id: "acemi",
  ad: "Acemi",
  anlatim:
    "Neredeyse hiçbir şey yapmaz; yalnız olaylarda ilk seçeneğe basar. Oyunun yardımsız oyuncuyu ne kadar affettiğini ölçer.",
  ulke: "turkiye",
  zorluk: "kolay",
  gun: 1095,
  oyna(oyun) {
    if (oyun.olay()) oyun.olayCoz(0);
  },
};

export const personalar = { savasci, tuccar, ekonomist, kaotik, acemi };
