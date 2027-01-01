// Oyuncu personaları: her biri NOVA'yı başka bir tarzda oynar.
// `oyna(oyun, durum)` her gün başında bir kez çağrılır; `oyun` sürücünün
// sunduğu yüzdür (surucu.mjs → oyunYuzu). Personalar oyunu yalnız oyuncunun
// da yapabildiği eylemlerle oynar; state'i elle değiştirmez.
//
// `tarz` denetimin muafiyetlerini seçer (persona adına değil tarza bağlı):
// barışçı tarz rakipler arası savaşları arabuluculukla bitirir.
// `ara(oyun, durum)` (isteğe bağlı, eşzamansız) yalnız `oynaAsenkron`'da
// koşar: kayıt kodu, dosya ve A/B/C yuvaları gibi arayüzün eşzamansız yolları.
// `kurulum(sim, { ulke, zorluk, tohum })` (isteğe bağlı) oyun başlamadan
// kurulum ekranındaki seçimleri yapar (ör. senaryo).

const D = "globalThis.YeniUfuklarData";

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
// Politika arayüzün yolundan değişir; 30 günlük beklemede denenmez.
function istikrarKoru(oyun, d, { buyume = "growth", ust = 65, alt = 45 } = {}) {
  if (d.unrest) oyun.isyanCoz("negotiate");
  const policy =
    d.stability >= ust ? buyume : d.stability < alt ? "austerity" : "balanced";
  if (oyun.read("state.taxPolicy") !== policy && oyun.politikaBekleme() === 0)
    oyun.vergiPolitikasi(policy);
  return d.stability < 50 ? 12 : d.stability < 70 ? 4 : 1;
}

// Hizbi 45'in altındaysa onu küstüren yatırımı yapma (iyi oyuncu kuralı).
function kustururMu(oyun, id) {
  const etki = oyun.json(
    `(${D}.factions.INVESTMENT_EFFECTS || {})[${JSON.stringify(id)}] || {}`,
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
  if (n === 0 && oyun.agacBitti() && oyun.cagParasi() === null) {
    for (const id of oyun.tekrarlar()) {
      if (n >= limit) break;
      if (oyun.tekrarArastir(id)) n += 1;
    }
  }
}

// En yüksek kazanma şansı gösterilen ülke (istihbarat penceresindeki gibi).
// 0.0.0-a26 — ateşkesteki ve savaştaki ülke atlanır: savaşçı ateşkesteki
// ülkeyi 60 günde bir yeniden deniyordu (4 yılda 321 boş deneme).
function enZayif(oyun, d) {
  let hedef = null;
  for (const rel of d.relations) {
    if (rel.alliance || rel.pact) continue;
    const engel = oyun.json(
      `({ a: ${D}.war.ceasefireRemaining(state, ${JSON.stringify(rel.id)}) > 0, s: Boolean(${D}.war.warWith(state, ${JSON.stringify(rel.id)})) })`,
    );
    if (engel.a || engel.s) continue;
    const sans = oyun.kazanmaSansi(rel.id);
    if (!hedef || sans > hedef.sans) hedef = { id: rel.id, sans };
  }
  return hedef;
}

function yatir(oyun, sira, tampon, enFazla = 3) {
  let n = 0;
  // Bilimi hazır çağ araştırması varsa parası ayrılır.
  const cag = oyun.cagParasi();
  if (cag !== null) tampon = Math.max(tampon, cag);
  for (const id of sira) {
    if (n >= enFazla) break;
    if (oyun.read("state.money") < tampon) break;
    if (kustururMu(oyun, id)) continue;
    if (oyun.yatirim(id)) n += 1;
  }
}

// İlişkisi en düşük ülke (eşikten düşükse), yoksa null.
function enKotuIliski(d, esik = 101) {
  const aday = [...d.relations].sort((a, b) => a.r - b.r)[0];
  return aday && aday.r < esik ? aday : null;
}

// Müttefik yardım isteği: yardım eder (hazine yetmezse arabulucu olur).
function muttefikIstegi(oyun) {
  const istek = oyun.json("state.allyRequest || null");
  if (!istek) return;
  const once = oyun.read("state.money");
  oyun.sim.call("answerAllyRequest", true);
  if (oyun.json("state.allyRequest || null") === null) {
    oyun.not(
      "muttefik",
      `${istek.countryId} desteklendi (${Math.round(once - oyun.read("state.money"))})`,
    );
    return;
  }
  const r = oyun.json(
    `${D}.rivalWars.mediate(state, ${JSON.stringify(istek.warId)})`,
  );
  oyun.not(
    "muttefik",
    `destek olmadı, arabuluculuk: ${r.ok ? "oldu" : r.error}`,
  );
}

// Asker alımı: bütçenin yettiği kadar (en çok 100 bin). Birim bedel oyunun
// kendi cevabından okunur; fiyat ölçeği değişse de doğru kalır.
function askerAl(oyun, butce) {
  if (!(butce > 0)) return null;
  const al = (n) =>
    oyun.json(`${D}.worldMil.recruit(state, "ground", ${Math.floor(n)})`);
  let n = 100000;
  let r = al(n);
  if (!r.ok && r.error === "no-money" && r.cost > 0) {
    n = Math.min(100000, Math.floor(butce / (r.cost / n)));
    if (n < 1000) return null;
    r = al(n);
  }
  return r.ok ? r : null;
}

const savasci = {
  id: "savasci",
  tarz: "savasci",
  ad: "Savaşçı",
  anlatim:
    "Barışta ordusunu büyütür, en zayıf komşuya savaş açar, akın yapar, kazanınca barış penceresinin azami tazminatını ister, kaybederken direnir ve 14. günden sonra barış imzalar, müttefikine yardım eder, casus ve sabotajı az ve yalnız düşmanına kullanır.",
  ulke: "turkiye",
  gun: 1460,
  oyna(oyun, d) {
    const agirlik = istikrarKoru(oyun, d);
    const olcek = oyun.fiyat();
    // Para fiyat ölçeğine bölünür: geç oyunda 11.000'lik para ödülü
    // istikrarı ezmesin (eskiden savaşçı istikrarı satıp isyanla düşüyordu).
    olayCoz(
      oyun,
      (e) => (e.money ?? 0) / 50 / olcek + (e.stability ?? 0) * agirlik,
    );
    yatir(oyun, ["industry", "power", "farm"], 400 * olcek, 2);
    if (d.day % 7 === 0) arastirHepsini(oyun, 2);
    const savaslar = oyun.savaslar();
    const benimId = oyun.read("state.countryId");
    // Asker: barışta, istikrar iyiyse 30 günde bir; bir ilan ve seferberlik
    // bedelinin 1,5 katı hazinede kalır, artanın %40'ı askere gider.
    if (!savaslar.length && d.day % 30 === 15 && d.stability > 55) {
      const ilan = Number(
        oyun.read(`${D}.war.declareCost(state) + ${D}.war.mobilizeCost(state)`),
      );
      const r = askerAl(oyun, (d.money - ilan * 1.5) * 0.4);
      if (r) oyun.not("asker", `${r.count} asker (${r.cost})`);
    }
    for (const w of savaslar) {
      const ben = w.a === benimId;
      if (!w.mobilized) {
        oyun.seferberlik(w.id);
        if (!ben) oyun.tahkim(w.id);
      }
      const sec = oyun.barisSecenekleri(w.id);
      if (!sec.ok || sec.earlyDays > 0) continue;
      const kazaniyorum = ben ? w.front >= 70 : w.front <= 30;
      const kaybediyorum = ben ? w.front <= 30 : w.front >= 70;
      if (kazaniyorum) {
        const r = oyun.baris(w.id, {
          reparations: sec.maxReparations,
          territory: sec.occupied || [],
          recoveryDays: 30,
        });
        if (r.ok) oyun.not("baris", `kazandım: ${r.reparations} tazminat`);
      } else if (kaybediyorum) {
        oyun.tahkim(w.id);
        const r = oyun.baris(w.id, { reparations: 0, recoveryDays: 30 });
        if (r.ok) oyun.not("baris", `kaybettim: ${r.reparations} ödedim`);
      }
    }
    // Barıştaysa 60 günde bir kazanma şansı en yüksek ülkeye savaş aç
    // (arayüzün yolundan: istihbarat penceresi ve iki basış).
    if (
      !savaslar.length &&
      d.day > 60 &&
      d.day % 60 === 0 &&
      d.stability > 55
    ) {
      const hedef = enZayif(oyun, d);
      // Savaşçı da gözü kara değil: istihbarat yarıdan azsa savaş açmaz.
      if (hedef && hedef.sans >= 0.5) {
        const sonuc = oyun.savasIlan(hedef.id, { arayuz: true });
        oyun.not(
          "savas",
          sonuc.ok
            ? `ilan: ${hedef.id} %${Math.round(hedef.sans * 100)}`
            : sonuc.error === "kapali"
              ? `ilan düğmesi kapalı: ${sonuc.not}`
              : `ilan reddedildi: ${sonuc.error}`,
        );
      }
    }
    if (d.day % 20 === 0) {
      const hedef = enZayif(oyun, d);
      if (hedef && hedef.sans >= 0.6 && d.stability > 60) oyun.akin(hedef.id);
    }
    // Casus ve sabotaj: her biri 60 günde bir, yalnız ilişkisi 40'ın
    // altındaki ülkeye (her rakibe 5 günde bir casus ilişkileri 0'a
    // indirip oyunu ayaklanmayla bitiriyordu).
    if (d.day % 60 === 30 || d.day % 60 === 50) {
      const hedef = enKotuIliski(d, 40);
      if (hedef) {
        const eylem = d.day % 60 === 30 ? "spy" : "sabotage";
        const once = oyun.read("state.money");
        oyun.diplomasi(hedef.id, eylem);
        if (oyun.read("state.money") < once)
          oyun.not(
            "casus",
            `${eylem} → ${hedef.id} (ilişki ${Math.round(hedef.r)})`,
          );
      }
    }
    muttefikIstegi(oyun);
  },
};

// Kongre kararlarının barışçı tüccar için değeri.
const KARAR_DEGERI = {
  "serbest-ticaret": 6,
  "bilim-fonu": 5,
  "kalkinma-yardimi": 4,
  "gida-guvencesi": 3,
  "karbon-vergisi": 2,
  "silah-ambargosu": 1,
};

// Tüccarın olayları: zirveye katılır (tampon kalıyorsa), kongrede en
// değerli kararı destekler, ötekilerde istikrar ağır, para hafif.
function tuccarOlay(oyun, d, agirlik, olcek, tampon) {
  const olay = oyun.olay();
  if (!olay) return;
  const zirve = oyun.read(
    `${D}.summits.SUMMITS.some((s) => currentEvent.title.tr.includes(s.name.tr))`,
  );
  if (zirve) {
    const bedel = -(olay.choices[0]?.money ?? 0);
    const katil = d.money - bedel >= tampon;
    oyun.olayCoz(katil ? 0 : 1);
    if (oyun.olay()?.title === olay.title) oyun.olayCoz(1);
    oyun.not("zirve", katil ? `katıldı (${bedel})` : "katılamadı");
    return;
  }
  const kararlar = oyun.json(
    `currentChoices.map((c) => (${D}.congress.RESOLUTIONS.find((r) => c.title && c.title.tr.includes(r.name.tr)) || {}).id || null)`,
  );
  if (kararlar.some(Boolean)) {
    const deger = kararlar.map((id) => KARAR_DEGERI[id] ?? 0);
    oyun.olayCoz(deger.indexOf(Math.max(...deger)));
    if (oyun.olay()?.title === olay.title) oyun.olayCoz(0);
    return;
  }
  olayCoz(
    oyun,
    (e) => (e.stability ?? 0) * 3 * agirlik + (e.money ?? 0) / 200 / olcek,
  );
}

// Din görevlisi: ilişkisi en düşük ülkeye uyumu en yüksek görevli.
function dinGorevlisi(oyun, d) {
  const aday = enKotuIliski(d);
  if (!aday) return;
  const secim = oyun.json(`(() => {
    const F = ${D}.faith;
    F.ensure(state);
    let en = null;
    for (const e of state.faith.pool) {
      const g = F.canSend(state, e.id, ${JSON.stringify(aday.id)});
      if (g.ok && (!en || g.score > en.score)) en = { id: e.id, score: g.score };
    }
    return en;
  })()`);
  if (!secim) return;
  const r = oyun.json(
    `${D}.faith.send(state, ${JSON.stringify(secim.id)}, ${JSON.stringify(aday.id)}, { approved: true })`,
  );
  if (r.ok) oyun.not("din", `${aday.id}: +${r.gain} ilişki`);
}

// Ürün ticareti: stoğu hedefin çok üstünde olan üründen bir parti satar;
// fazlası yoksa stoğu en düşük üründen 10 günlük yedek alır (ticaret
// ortağından, yoksa en ucuz satıcıdan).
function urunTicareti(oyun, d, tampon) {
  const plan = oyun.json(`(() => {
    const G = ${D}.goods;
    G.ensure(state);
    const sat = [];
    let al = null;
    for (const id of G.IDS) {
      const stok = Number(state.goods.stock[id]) || 0;
      const tuketim = Number(G.consumption(state.countryId, id)) || 0;
      if (!(tuketim > 0)) continue;
      if (stok > tuketim * G.HIGH_DAYS)
        sat.push({ id, qty: Math.floor(stok - tuketim * G.TARGET_DAYS) });
      const gun = stok / tuketim;
      if (!al || gun < al.gun) al = { id, gun, qty: Math.ceil(tuketim * 10) };
    }
    if (al) {
      const ortaklar = new Set(state.diplomacy.filter((r) => r.trade).map((r) => r.countryId));
      const satici = G.sellers(state, al.id).filter((x) => x.ok !== false && ortaklar.has(x.id)).sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))[0];
      al.seller = satici ? satici.id : null;
    }
    return { sat, al };
  })()`);
  for (const s of plan.sat.slice(0, 2)) {
    if (s.qty < 1) continue;
    const r = oyun.json(
      `${D}.goods.sell(state, ${JSON.stringify(s.id)}, ${s.qty})`,
    );
    if (r.ok) oyun.not("urun", `${s.id} × ${s.qty} satıldı`);
  }
  if (plan.sat.length || !plan.al || d.money < tampon * 2) return;
  const { id, qty, seller } = plan.al;
  const r = oyun.json(
    `${D}.goods.buy(state, ${JSON.stringify(id)}, ${qty}${seller ? `, ${JSON.stringify(seller)}` : ""})`,
  );
  if (r.ok) oyun.not("urun", `${id} × ${qty} alındı (${seller ?? "en ucuz"})`);
}

const tuccar = {
  id: "tuccar",
  tarz: "barisci",
  ad: "Barışçı tüccar",
  anlatim:
    "Asla savaş açmaz; ticaret, pakt ve ittifak kurar, zirvelere katılır, kongrede oy verir, elçi, yardım ve din görevlisi gönderir, rakipler arası savaşta arabulucu olur, gümrük ve ürün ticaretini kullanır, anlaşmayı süresi dolunca yeniler.",
  ulke: "japonya",
  gun: 1460,
  oyna(oyun, d) {
    const agirlik = istikrarKoru(oyun, d, { buyume: "balanced" });
    const olcek = oyun.fiyat();
    // Diplomasi için iki büyükelçi bedeli hazinede kalır.
    const tampon = Math.max(300 * olcek, 2 * Number(oyun.read("price(200)")));
    tuccarOlay(oyun, d, agirlik, olcek, tampon);
    // 0.0.0-a26 — liman en çok 90 günde bir ve sanayiden sonra. Eskiden her
    // gün önce liman ve çiftlik alınıyordu: 4 yılda 222 liman, sanayi 3 → 0,
    // gelir 4 yıl 250–350/gün düz kaldı (Deniz D2).
    const limanGunu =
      d.day - (Number(oyun.json("globalThis.__tuccarLiman ?? -999")) || -999) >=
      90;
    const sira = limanGunu
      ? ["industry", "port", "farm", "lab"]
      : ["industry", "farm", "lab"];
    const limanOnce = oyun.read("builtCount(state, 'port')");
    yatir(oyun, sira, tampon, 2);
    if (oyun.read("builtCount(state, 'port')") > limanOnce)
      oyun.run(`globalThis.__tuccarLiman = ${d.day};`);
    if (d.day % 5 === 0) arastirHepsini(oyun, 2);
    const kapi = (id, eylem) =>
      oyun.json(
        `${D}.diplomacy.canOperate(state, ${JSON.stringify(id)}, ${JSON.stringify(eylem)})`,
      );
    if (d.day % 10 === 0) {
      for (const rel of d.relations) {
        const adim = !rel.trade
          ? "trade"
          : !rel.pact
            ? "pact"
            : !rel.alliance
              ? "alliance"
              : null;
        if (!adim || !kapi(rel.id, adim).ok) continue;
        oyun.diplomasi(rel.id, adim);
        // Yeni ticaret anlaşmasında düşük gümrük (ilişki dostu).
        if (
          adim === "trade" &&
          oyun.read(
            `Boolean((state.diplomacy.find((r) => r.countryId === ${JSON.stringify(rel.id)}) || {}).trade)`,
          )
        )
          oyun.sim.call("conductDiplomacy", rel.id, "tariff", {
            tariff: "dusuk",
          });
      }
    }
    // Süresi dolan anlaşmayı yenile (erken değil).
    if (d.day % 5 === 0) {
      const dolan = oyun.json(
        `Object.keys(state.tradeDeals || {}).filter((id) => ${D}.tradeDeals.expired(state, state.tradeDeals[id]))`,
      );
      for (const id of dolan) oyun.diplomasi(id, "renew");
    }
    if (d.day % 45 === 0) {
      const enKotu = enKotuIliski(d);
      if (enKotu && kapi(enKotu.id, "ambassador").ok)
        oyun.diplomasi(enKotu.id, "ambassador");
    }
    for (const rel of d.relations)
      if (rel.r < 35 && kapi(rel.id, "normalize").ok)
        oyun.diplomasi(rel.id, "normalize");
    // Yardım: 30 günde bir, ilişkisi en düşük uygun ülkeye.
    if (d.day % 30 === 15 && d.money > tampon * 2) {
      const aday = [...d.relations]
        .filter((r) => kapi(r.id, "aid").ok)
        .sort((a, b) => a.r - b.r)[0];
      if (aday) {
        const r = oyun.json(
          `${D}.diplomacy.aid(state, ${JSON.stringify(aday.id)}, { type: "money", tier: "medium", approved: true })`,
        );
        if (!r.ok) oyun.not("yardim", `${aday.id}: ${r.error}`);
      }
    }
    // Din görevlisi: 60 günde bir.
    if (d.day % 60 === 40) dinGorevlisi(oyun, d);
    // Ürün ticareti: 30 günde bir.
    if (d.day % 30 === 20) urunTicareti(oyun, d, tampon);
    muttefikIstegi(oyun);
    // Rakipler arası savaş: 10 günden uzun sürüyorsa arabulucu ol.
    for (const w of oyun.json(
      `${D}.rivalWars.active(state).map((w) => ({ id: w.id, start: w.start }))`,
    )) {
      if (d.day - w.start < 10) continue;
      const bedel = Number(oyun.read(`${D}.rivalWars.mediateCost(state)`));
      if (oyun.read("state.money") < bedel + tampon) continue;
      const r = oyun.json(
        `${D}.rivalWars.mediate(state, ${JSON.stringify(w.id)})`,
      );
      if (r.ok) oyun.not("arabulucu", `${w.id} (${r.cost})`);
    }
    // Saldırıya uğrarsa direnir, 14. günden sonra barış ister.
    for (const w of oyun.savaslar()) {
      if (!w.mobilized) {
        oyun.seferberlik(w.id);
        oyun.tahkim(w.id);
      }
      const sec = oyun.barisSecenekleri(w.id);
      if (!sec.ok || sec.earlyDays > 0) continue;
      const r = oyun.baris(w.id, { reparations: 0, recoveryDays: 30 });
      if (!r.ok && d.day % 30 === 0)
        oyun.not("savas", `Barış olmadı: ${r.error}`);
    }
  },
};

// Ekonomistin mega proje, maden ve merkez bankası rezervi adımları.
function ekonomistSistemler(oyun, d, tampon, gelir) {
  // Maden: sondaj yoksa ve tampon kalıyorsa keşif sondajı.
  const maden = oyun.json(`(() => {
    const M = ${D}.mines;
    const s = M.snapshot(state);
    if (!s || s.drill) return null;
    const yer = s.sites.find((x) => x.status === "unknown");
    return yer ? { id: yer.id, bedel: M.costOf(state, "kesif") } : null;
  })()`);
  if (maden && d.money - maden.bedel >= tampon) {
    const r = oyun.json(
      `${D}.mines.startDrill(state, ${JSON.stringify(maden.id)}, "kesif")`,
    );
    if (r.ok) oyun.not("maden", `${maden.id} sondajı`);
  }
  // Mega proje: yürüyen yoksa, bedelin tamamı tamponun üstünde kalıyorsa.
  const mega = oyun.json(`(() => {
    const A = ${D}.ambitions;
    A.ensure(state);
    if ((state.ambitions.megas || []).length) return null;
    const m = A.MEGA.find((x) => A.megaOpen(state, x.id));
    return m ? { id: m.id, bedel: A.costFor(state, m) } : null;
  })()`);
  if (mega && d.money - mega.bedel >= tampon) {
    const r = oyun.json(
      `${D}.ambitions.startMega(state, ${JSON.stringify(mega.id)})`,
    );
    if (r.ok) oyun.not("mega", `${mega.id} başladı (${r.cost})`);
  }
  // Merkez bankası: hazine 120 günlük geliri aşarsa fazlanın dörtte biri
  // dolar rezervine; 20 günlük gelirin altına inerse rezerv satılır.
  const rezerv = Number(oyun.read(`${D}.centralBank.reserveValue(state)`)) || 0;
  if (d.money > 120 * gelir) {
    const tutar = Math.round((d.money - 120 * gelir) * 0.25);
    const r = oyun.json(
      `${D}.centralBank.tradeReserve(state, "usd", ${tutar})`,
    );
    if (r.ok) oyun.not("rezerv", `${tutar} dolar rezervine`);
  } else if (d.money < 20 * gelir && rezerv > 1) {
    const tutar = Math.round(Math.min(rezerv, 20 * gelir));
    const r = oyun.json(
      `${D}.centralBank.tradeReserve(state, "usd", -${tutar})`,
    );
    if (r.ok) oyun.not("rezerv", "dolar rezervi satıldı");
  }
}

const ekonomist = {
  id: "ekonomist",
  tarz: "ekonomist",
  ad: "Ekonomi ustası",
  anlatim:
    "Her kuruşu hesaplar: en yüksek getirili yatırımı alır, istikrar düşükse liman kurar, mega proje, maden ve merkez bankası rezervini kullanır, olaylar için tampon bırakır, para yasasına istikrar 85'te geçip 65'te döner, vergiyi önizlemeye bakarak ayarlar.",
  ulke: "almanya",
  gun: 3650,
  oyna(oyun, d) {
    istikrarKoru(oyun, d, { ust: 75, alt: 55 });
    const olcek = oyun.fiyat();
    const gelir = Math.max(1, oyun.gelir());
    // Olay: istikrar 80'in altındaysa en çok istikrar, üstündeyse istikrarı
    // 2'den fazla düşürmeyen en kârlı seçenek (para ölçeğe bölünür).
    olayCoz(oyun, (e) => {
      const s = e.stability ?? 0;
      const m = (e.money ?? 0) / olcek;
      if (d.money + (e.money ?? 0) < 0) return -1e12 + s;
      if (d.stability < 80) return s * 1e6 + m;
      return s >= -2 ? m + s * 1e-3 : -1e9 + s;
    });
    arastirHepsini(oyun, 4);
    // Tampon: yasa bedelinin iki katı ve olaylar için 10 günlük gelir.
    const tampon = Math.max(
      120 * olcek,
      2 * Number(oyun.yasaBedeli()) || 0,
      10 * gelir,
    );
    const sira =
      d.stability < 70
        ? ["port", "industry", "lab", "datacenter", "satellite", "tech"]
        : [
            "industry",
            "lab",
            "power",
            "datacenter",
            "satellite",
            "farm",
            "tech",
          ];
    if (d.food < 150) sira.unshift("farm");
    yatir(oyun, sira, tampon, 6);
    // Çeyrekte bir vergi: istikrar yüksekse ve önizleme meclis uyarısı
    // vermiyorsa bir puan artır, istikrar düşükse bir puan indir.
    if (d.day % 90 === 60) {
      const oranlar = oyun.vergiOranlari();
      const yon = d.stability > 85 ? 1 : d.stability < 60 ? -1 : 0;
      if (yon) {
        const yeni = {};
        for (const [k, v] of Object.entries(oranlar))
          yeni[k] = Math.max(0, Math.min(40, v + yon));
        const on = oyun.json(
          `${D}.taxes.causeEffect ? ${D}.taxes.causeEffect(state, ${JSON.stringify(yeni)}) : {}`,
        );
        if (yon > 0 && on.supportDropDays)
          oyun.not(
            "vergi",
            `önizleme uyarısı (${on.supportDropDays} gün), vazgeçildi`,
          );
        else {
          const r = oyun.vergiUygula(yeni);
          if (!r.ok) oyun.not("vergi", `Oran değişmedi: ${r.error}`);
        }
      }
    }
    // Ayda bir yasa: istikrar 85'in üstünde para yasası, 65'in altında
    // istikrar yasasına dönüş (meclis izin verirse).
    if (d.day % 30 === 15) {
      const anahtar =
        d.stability < 65 ? "stability" : d.stability > 85 ? "money" : null;
      for (const yasa of anahtar ? oyun.yasalar() : []) {
        const enIyi = [...yasa.options].sort(
          (a, b) => (b.effects[anahtar] ?? 0) - (a.effects[anahtar] ?? 0),
        )[0];
        if (!enIyi || enIyi.id === yasa.current) continue;
        if (anahtar === "money" && (enIyi.effects.stability ?? 0) < -1)
          continue;
        const r = oyun.yasaDegistir(yasa.id, enIyi.id);
        if (r.ok) {
          oyun.not("yasa", `${yasa.id} → ${enIyi.id}`);
          break;
        }
        if (r.error !== "cooldown") {
          oyun.not("yasa", `${yasa.id} değişmedi: ${r.error}`);
          break;
        }
      }
    }
    if (d.day % 10 === 5) ekonomistSistemler(oyun, d, tampon, gelir);
  },
};

// Kaotik oyuncunun bozuk kodları (24 tür): hiçbiri açılmamalı, oyun
// çökmemeli. `kod` kayıt kodu (NOVA1:…), `json` imzalı kod gövdesi.
function bozukKodlar(kod, json) {
  const p = JSON.parse(json);
  const imzasiz = { ...p };
  delete imzasiz.checksum;
  delete imzasiz.portable;
  return {
    bos: "",
    bosluk: "   \n ",
    yarimKod: kod.slice(0, kod.length / 2),
    sonuKesik: kod.slice(0, -3),
    onekYok: kod.slice(6),
    yanlisOnek: "NOVA9:" + kod.slice(6),
    harfDegisti:
      kod.slice(0, 200) + (kod[200] === "A" ? "B" : "A") + kod.slice(201),
    sadeceOnek: "NOVA1:",
    copBase64: "NOVA1:!!!!@@@@",
    sayi: "5",
    nul: "null",
    dizi: "[]",
    obje: "{}",
    yarimJson: json.slice(0, json.length / 2),
    paraNaNMetin: json.replace(/"money":[0-9.e+-]+/, '"money":"NaN"'),
    paraEksi: json.replace(/"money":[0-9.e+-]+/, '"money":-500'),
    istikrar101: json.replace(/"stability":[0-9.e+-]+/, '"stability":101'),
    gun0: json.replace(/"day":\d+/, '"day":0'),
    gunKesir: json.replace(/"day":\d+/, '"day":1.5'),
    ulkeYok: json.replace(/"countryId":"\w+"/, '"countryId":"atlantis"'),
    surum4: json.replace(/"version":3/, '"version":4'),
    dev: "NOVA1:" + "A".repeat(4_100_000),
    olay13: JSON.stringify({
      ...p,
      events: Array(13).fill((p.events || [])[0] || {}),
    }),
    imzasizV3: JSON.stringify(imzasiz),
  };
}

// Kaotik oyuncu: rastgele düğmelere basar, uç değerler dener, kaydı sık
// sık kaydedip geri yükler ve bozuk kayıt kodu verir. Oyunun kayıt modeli:
// tek ana kayıt (otomatik kayıt) + yedek + A/B/C yuvaları; bunlara kayıt
// kodu, dosya, başka cihazın kodu ve imzasız eski (v1) kayıt eklenir.
// Çift tohumda Özel senaryoyla başlar ve senaryonun kayıtta kalıp
// kalmadığına bakar.
const OZEL = {
  treasury: 0.5,
  stability: 50,
  food: 80,
  factions: 45,
  rivals: 1.3,
  crisis: 2,
};
const KAYIT_ARALIGI = 97;

const kaotik = {
  id: "kaotik",
  tarz: "kaotik",
  ad: "Kaotik tıklayıcı",
  anlatim:
    "Rastgele eylemler, uç vergi oranları (arada geri indirir), ardı ardına yasa değişikliği, savaş açıp hemen teslim olma, A/B/C yuvaları, kayıt kodu, dosya, başka cihazın kodu, imzasız eski kayıt, 24 tür bozuk kod ve Özel senaryoyla kaydet-aç dener.",
  ulke: "brezilya",
  gun: 1095,
  kurulum(sim, { tohum = 1 } = {}) {
    if (tohum % 2 !== 0) return;
    sim.run(
      `selectedScenarioId = "ozel"; readCustomScenario = () => ${D}.scenarios.cleanCustom(${JSON.stringify(OZEL)});`,
    );
  },
  oyna(oyun, d) {
    const r = () => Number(oyun.read("Math.random()"));
    if (!oyun.read("Boolean(globalThis.__kaotikVergi)"))
      oyun.run("globalThis.__kaotikVergi = { ...state.taxRates };");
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
    } else if (zar < 0.36) {
      // Uç vergiyi arada geri indirir: başlangıç oranlarına döner.
      const ilk = oyun.json("globalThis.__kaotikVergi");
      if (JSON.stringify(ilk) !== JSON.stringify(oyun.vergiOranlari()))
        oyun.vergiUygula(ilk);
    }
    // Kaydet → yükle döngüsü (eşzamanlı ana kayıt yolu): aynı yerden sürmeli.
    if (d.day % KAYIT_ARALIGI === 0) {
      const tur = oyun.kayitTuru();
      if (!tur.hata) {
        const para = oyun.read("state.money");
        oyun.kayittanYukle(tur.raw);
        if (oyun.read("state.day") !== d.day)
          oyun.not("kayit", "Yüklemeden sonra gün değişti");
        if (Math.abs(oyun.read("state.money") - para) > 1)
          oyun.not("kayit", "Yüklemeden sonra hazine değişti");
        const bozuk = oyun.bozukKayit(tur.raw.slice(0, tur.raw.length / 2));
        if (!bozuk.error) oyun.not("kayit", "Yarım kayıt kabul edildi");
      }
    }
  },
  // Arayüzün eşzamansız kayıt yolları (yalnız oynaAsenkron).
  async ara(oyun, d) {
    if (d.ended || d.day % KAYIT_ARALIGI !== 50) return;
    const gun = d.day;
    const ayni = (ne) => {
      if (oyun.read("state.day") !== gun)
        oyun.bulgu(
          `kaotik-gun:${ne}`,
          "B",
          `${ne} açıldıktan sonra gün değişti`,
          gun,
          `${gun} → ${oyun.read("state.day")}`,
        );
    };
    const senaryo = () =>
      JSON.stringify(
        oyun.json(
          `({ s: state.scenario ?? null, k: ${D}.config.crisisScale ? ${D}.config.crisisScale(state) : null })`,
        ),
      );
    const senaryoOnce = senaryo();
    // A/B/C yuvaları sırayla: kaydet, aynı gün yükle.
    const yuva = ["a", "b", "c"][Math.floor(gun / KAYIT_ARALIGI) % 3];
    await oyun.yuvayaKaydet(yuva);
    await oyun.yuvadanYukle(yuva);
    ayni(`Yuva ${yuva.toUpperCase()}`);
    // Kayıt kodu ve dosya.
    if (!(await oyun.metinAc(await oyun.kayitKodu(), "code")))
      oyun.bulgu("kaotik-kod", "A", "Oyunun kendi kayıt kodu açılmadı", gun);
    ayni("Kayıt kodu");
    if (!(await oyun.metinAc(oyun.dosyaKaydi(), "file")))
      oyun.bulgu(
        "kaotik-dosya",
        "A",
        "Oyunun kendi kayıt dosyası açılmadı",
        gun,
      );
    ayni("Kayıt dosyası");
    if (senaryo() !== senaryoOnce)
      oyun.bulgu(
        "kaotik-senaryo",
        "B",
        "Senaryo kaydedip açınca değişti",
        gun,
        `${senaryoOnce} → ${senaryo()}`,
      );
    // Başka cihazın kodu: ilk basış sorar, ikinci basış açar (karar 3).
    const yabanci = await oyun.kayitKodu();
    oyun.baskaCihaz();
    const ilk = await oyun.metinAc(yabanci, "code");
    const ikinci = ilk || (await oyun.metinAc(yabanci, "code"));
    if (ilk)
      oyun.bulgu(
        "kaotik-yabanci-onaysiz",
        "B",
        "Başka cihazın kodu onay sormadan açıldı",
        gun,
      );
    else if (!ikinci)
      oyun.bulgu(
        "kaotik-yabanci-acilmadi",
        "B",
        "Başka cihazın kodu onaydan sonra da açılmadı",
        gun,
      );
    ayni("Başka cihazın kodu");
    // İmzasız eski (v1) kayıt: açılmalı (gerekirse onayla).
    // 0.0.0-a26 — deneme bitince persona asıl kaydına döner. Eskiden oyuna
    // v1 kopyasıyla devam ediyordu: v1 kırpması merkez bankası, ordu, maden
    // ve koalisyon alanlarını sıfırladığı için ikinci yarı sıfırlanmış bir
    // kopyada geçiyor, "koalisyon 540 günden uzun açık" uyarısı yanlış çıkıyordu.
    const asil = oyun.dosyaKaydi();
    const v1 = JSON.parse(asil);
    delete v1.checksum;
    delete v1.portable;
    v1.version = 1;
    const v1Metin = JSON.stringify(v1);
    const v1Acik =
      (await oyun.metinAc(v1Metin, "file")) ||
      (await oyun.metinAc(v1Metin, "file"));
    if (!v1Acik)
      oyun.bulgu("kaotik-v1", "B", "İmzasız eski (v1) kayıt açılmadı", gun);
    ayni("Eski (v1) kayıt");
    const geri =
      (await oyun.metinAc(asil, "file")) || (await oyun.metinAc(asil, "file"));
    if (!geri)
      oyun.bulgu(
        "kaotik-asil",
        "A",
        "v1 denemesinden sonra asıl kayıt açılmadı",
        gun,
      );
    ayni("Asıl kayıt");
    // Bozuk kodlar: ilk turda 24 türün hepsi, sonra her turda rastgele üçü.
    const turler = Object.entries(
      bozukKodlar(await oyun.kayitKodu(), oyun.read("buildCodePayload()")),
    );
    const r = () => Number(oyun.read("Math.random()"));
    const secilen =
      gun < KAYIT_ARALIGI
        ? turler
        : [0, 1, 2].map(() => turler[Math.floor(r() * turler.length)]);
    for (const [ad, metin] of secilen) {
      const acildi =
        (await oyun.metinAc(metin, "code")) ||
        (await oyun.metinAc(metin, "code"));
      if (acildi) oyun.not("kayit", `Bozuk kod (${ad}) iki basışta açıldı`);
      else if (oyun.read("state.day") !== gun)
        oyun.bulgu(
          `kaotik-bozuk:${ad}`,
          "A",
          `Bozuk kod (${ad}) reddedildi ama oyun değişti`,
          gun,
        );
    }
    oyun.not(
      "kayit",
      `tur: yuva ${yuva.toUpperCase()}, kod, dosya, başka cihaz, v1, ${secilen.length} bozuk kod`,
    );
  },
};

// Acemi oyuncu: olaylara ilk seçeneği verir, başka hiçbir şey yapmaz.
// Oyunun kendi kendine çöküp çökmediğini ve cezaların adil olup olmadığını
// ölçer.
const acemi = {
  id: "acemi",
  tarz: "pasif",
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
// Ölçüm betiklerinin kullandığı ortak yardımcılar.
export { olayCoz, istikrarKoru, arastirHepsini, enZayif, yatir, bozukKodlar };
