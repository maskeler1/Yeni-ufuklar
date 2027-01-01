// Oyuncu ajanlarının sürücüsü: gerçek oyun kodunu (tests/helpers/simulate.js
// ile aynı başsız yükleyici) Node içinde açar, bir personaya gün gün
// oynatır ve her gün değişmezleri denetler. Oyun koduna dokunmaz.
import fs from "node:fs";
import { createRequire } from "node:module";
import { denetciKur } from "./denetim.mjs";

const require = createRequire(import.meta.url);
const { loadGame, root } = require("../../tests/helpers/simulate.js");

// Başsız ortamda harita işaretçisi yok; oyuncu ülkesinin ISO kodu (ve
// dolayısıyla gerçek ordu büyüklüğü) index.html'deki işaretçilerden okunur.
// Bu olmadan her ülke 60.000 kişilik varsayılan orduyla başlıyordu.
const ISO = Object.fromEntries(
  [
    ...fs
      .readFileSync(`${root}/index.html`, "utf8")
      .matchAll(/data-country="(\w+)"\s+data-iso="(\w+)"/g),
  ].map((m) => [m[1], m[2]]),
);

const SESSIZ = [
  "render = function () {};",
  "renderTutorial = function () {};",
  "globalThis.__tost = []; showToast = function (m) { globalThis.__tost.push(String(m)); if (globalThis.__tost.length > 40) globalThis.__tost.splice(0, 20); };",
  "globalThis.YeniUfuklarData.sfx.play = function () {};",
  "globalThis.YeniUfuklarData.sfx.startMusic = function () {};",
  "globalThis.YeniUfuklarData.sfx.stopMusic = function () {};",
  "persistGame = function () { return Promise.resolve(); };",
].join(" ");

// Günlük tek okuma: denetim ve metrikler için gereken her şey bir JSON'da.
const DURUM = `JSON.stringify({
  day: state.day,
  money: state.money,
  food: state.food,
  science: state.science,
  stability: state.stability,
  tech: state.tech,
  industry: state.industry,
  power: state.power,
  farms: state.farms,
  labs: state.labs,
  era: state.era,
  ended: state.ended,
  endReason: state.endReason,
  treasuryZeroDays: state.treasuryZeroDays,
  researched: (state.researched || []).length,
  researchDone: typeof researchTreeDone === "function" ? researchTreeDone() : false,
  unrest: Boolean(state.unrest && state.unrest.active),
  disaster: Boolean(state.disaster && state.disaster.active),
  coalition: Boolean(
    state.coalition &&
      Array.isArray(state.coalition.members) &&
      state.coalition.members.length,
  ),
  event: currentEvent ? currentEvent.title.tr : null,
  relations: (state.diplomacy || []).map((d) => ({
    id: d.countryId,
    r: d.relation,
    trade: d.trade,
    pact: d.pact,
    alliance: d.alliance,
  })),
  wars: (state.wars || []).map((w) => ({
    id: w.id,
    phase: w.phase,
    start: w.startDay ?? w.day ?? null,
    a: w.attacker && w.attacker.countryId,
    d: w.defender && w.defender.countryId,
    front: w.front,
  })),
  rivalWars: ((state.rivalWars && state.rivalWars.wars) || []).map(
    (w) => w.a + ">" + w.b + "@" + w.start,
  ),
  achievements: Object.keys(state.achievements || {}).length,
})`;

// Personaların kullandığı oyun yüzü. Mümkün olan her yerde oyuncunun
// tıkladığı fonksiyon çağrılır (invest, research, conductDiplomacy...).
function oyunYuzu(sim, gunluk, konsol, denetci) {
  const data = "globalThis.YeniUfuklarData";
  const json = (expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
  const yuz = {
    sim,
    read: (expr) => sim.read(expr),
    run: (code) => sim.run(code),
    json,
    durum: () => JSON.parse(sim.read(DURUM)),
    not(tur, mesaj) {
      gunluk.push({ gun: sim.read("state.day"), tur, mesaj });
    },
    // Personanın kendi gördüğü sorun (ör. kayıt yüklenince senaryo kayboldu)
    // denetimin bulgusu olur.
    bulgu(kod, onem, baslik, gun, ayrinti = "") {
      denetci.bulgu(kod, onem, baslik, gun, ayrinti);
    },
    // — olaylar —
    olay() {
      if (!sim.read("Boolean(currentEvent)")) return null;
      return json(
        "{ title: currentEvent.title.tr, choices: currentChoices.map((c) => c.effect || {}) }",
      );
    },
    olayCoz(index) {
      sim.run(`resolveEvent(${Number(index)});`);
    },
    // — ekonomi —
    yatirim(id) {
      const once = sim.read("state.money");
      sim.call("invest", id);
      return sim.read("state.money") < once;
    },
    projeler: () => json(`Object.keys(${data}.projects)`),
    // Alınabilir konular: çağ konularında bedel gelirle büyür
    // (researchCostOf), sabit bedele bakmak yanlış "alınabilir" der.
    arastirmalar: () =>
      json(
        `${data}.researchTopics.filter((t) => { const c = researchCostOf(state, t); return !state.researched.includes(t.id) && (!t.prerequisite || state.researched.includes(t.prerequisite)) && !${data}.research.branchLocked(t.id, state.researched) && (typeof researchEraOpen !== "function" || researchEraOpen(state, t)) && state.science >= c.science && state.money >= c.money; }).map((t) => t.id)`,
      ),
    // Bilimi hazır bir çağ konusunun para bedeli; alınabilir konu yoksa
    // null (eskiden `Math.min(Infinity)` → Infinity, `|| 0` ile 0 sanılıyordu).
    // Akıllı oyuncu bu kadar parayı yatırıma harcamaz.
    cagParasi() {
      const bedeller = json(
        `${data}.researchTopics.filter((t) => t.era && !state.researched.includes(t.id) && (!t.prerequisite || state.researched.includes(t.prerequisite)) && !${data}.research.branchLocked(t.id, state.researched) && (typeof researchEraOpen !== "function" || researchEraOpen(state, t)) && state.science >= researchCostOf(state, t).science).map((t) => researchCostOf(state, t).money)`,
      ).filter(Number.isFinite);
      return bedeller.length ? Math.min(...bedeller) : null;
    },
    agacBitti: () => sim.read("researchTreeDone()"),
    // Ağaç bitince sürekli araştırmalar (seviye seviye).
    tekrarArastir(id) {
      const once = JSON.stringify(json("state.researchLevels || {}"));
      sim.call("researchRepeat", id);
      return JSON.stringify(json("state.researchLevels || {}")) !== once;
    },
    tekrarlar: () =>
      json(`(${data}.researchRepeatables || []).map((x) => x.id)`),
    arastir(id) {
      const once = sim.read("state.researched.length");
      sim.call("research", id);
      return sim.read("state.researched.length") > once;
    },
    // Ekonomi politikası arayüzdeki seçicinin yolundan değişir: 30 günlük
    // bekleme ve olay kaydı işler. Dönüş: politika gerçekten değişti mi.
    vergiPolitikasi(policy) {
      const once = sim.read("state.taxPolicy");
      sim.call("changeTaxPolicy", policy);
      return sim.read("state.taxPolicy") !== once;
    },
    // Politika değişikliğine kalan gün (0: değiştirilebilir).
    politikaBekleme: () => Number(sim.read("policyDaysLeft()")) || 0,
    // Oyunun fiyat ölçeği: bir oyun birimi bugün kaç birim para eder
    // (geç oyunda 30–100). Personalar para tutarlarını buna böler.
    fiyat: () =>
      Math.max(1, Number(sim.read(`${data}.config.price(state, 1)`)) || 1),
    gelir: () => Number(sim.read("ratesFor(state).money")) || 0,
    vergiOranlari: () => json("state.taxRates || {}"),
    vergiUygula(rates) {
      return json(`${data}.taxes.apply(state, ${JSON.stringify(rates)})`);
    },
    yasalar: () =>
      json(
        `${data}.laws.LAWS.map((l) => ({ id: l.id, current: state.laws[l.id], options: l.options.map((o) => ({ id: o.id, effects: o.effects || {} })) }))`,
      ),
    yasaBedeli: () => sim.read(`${data}.laws.costOf(state)`),
    yasaDegistir(lawId, optionId) {
      return json(
        `${data}.laws.change(state, ${JSON.stringify(lawId)}, ${JSON.stringify(optionId)})`,
      );
    },
    silahlar: () => json(`(${data}.army.ARMS || []).map((a) => a.id)`),
    silahAl(id, adet = 1) {
      return json(`${data}.army.buy(state, ${JSON.stringify(id)}, ${adet})`);
    },
    isyanCoz(yol = "negotiate") {
      sim.run(
        `${data}.unrest.resolve(state, ${JSON.stringify(yol)}, Math.random);`,
      );
    },
    // — diplomasi ve savaş —
    diplomasi(countryId, action) {
      sim.call("conductDiplomacy", countryId, action);
    },
    akin(countryId) {
      // Akın iki tıkla onaylanır (ilk tık şansı gösterir).
      sim.call("conductDiplomacy", countryId, "attack");
      sim.call("conductDiplomacy", countryId, "attack");
    },
    // Savaş ilanı. Varsayılan iç işlev (onaylı); `{ arayuz: true }` ile
    // oyuncunun yolu: istihbarat penceresi açılır, "Savaşı Başlat"a basılır
    // (dokunmatikte iki basış). Arayüz yolu hata kodu yerine bildirimi döndürür.
    savasIlan(countryId, { arayuz = false } = {}) {
      const id = JSON.stringify(countryId);
      if (!arayuz)
        return json(
          `${data}.war.declareWar(state, ${id}, Math.random, state.day, { approved: true })`,
        );
      return json(`(() => {
        const once = (state.wars || []).length;
        const tost = [];
        const asil = showToast;
        showToast = (m) => tost.push(String(m));
        // 0.0.0-a26 — oyuncu gibi: "Savaşı Başlat" kapalıysa (ilan bedeli
        // yetmiyor) basılmaz, pencere kapanır ve notu döner. Eskiden kapalı
        // düğmeye programla basılıyor, 90'ı aşkın "reddedildi" yazılıyordu.
        let kapali = null;
        try {
          openWarIntel(${id});
          const btn = document.getElementById("war-intel-confirm");
          if (btn && btn.disabled) {
            kapali = document.getElementById("war-intel-note")?.textContent || "kapali";
            closeWarIntel();
          } else {
            confirmDeclareWar();
            confirmDeclareWar();
          }
        } finally {
          showToast = asil;
        }
        if (kapali !== null) return { ok: false, error: "kapali", not: kapali, arayuz: true };
        const w = (state.wars || []).slice(once).find((x) => x.defender && x.defender.countryId === ${id});
        return w ? { ok: true, warId: w.id, arayuz: true } : { ok: false, error: tost.at(-1) || "arayuz", arayuz: true };
      })()`);
    },
    savaslar: () =>
      json(
        `${data}.war.activeWars(state).map((w) => ({ id: w.id, front: w.front, a: w.attacker.countryId, d: w.defender.countryId, mobilized: Boolean(w.mobilized) }))`,
      ),
    // İstihbarat penceresinin gösterdiği kazanma şansı (0–1).
    kazanmaSansi: (countryId) =>
      Number(
        sim.read(
          `(${data}.war.intel(state, ${JSON.stringify(countryId)}).winChance) || 0`,
        ),
      ),
    barisSecenekleri: (warId) =>
      json(`${data}.war.peaceOptions(state, ${JSON.stringify(warId)})`),
    baris(warId, terms = {}) {
      return json(
        `${data}.war.makePeace(state, ${JSON.stringify(warId)}, ${JSON.stringify(terms)})`,
      );
    },
    teslim(warId) {
      return json(
        `${data}.war.surrender(state, ${JSON.stringify(warId)}, state.countryId)`,
      );
    },
    seferberlik(warId) {
      return json(`${data}.war.mobilize(state, ${JSON.stringify(warId)})`);
    },
    tahkim(warId) {
      return json(`${data}.war.fortify(state, ${JSON.stringify(warId)})`);
    },
    // — kayıt —
    kayitTuru() {
      const raw = sim.read("buildSavePayload()");
      const parsed = json(`parseSave(${JSON.stringify(raw)})`);
      return { boyut: raw.length, raw, hata: parsed.error || null };
    },
    kayittanYukle(raw) {
      sim.run(
        `(() => { const p = parseSave(${JSON.stringify(raw)}); if (p.saved) applyLoadedGame(p.saved); })();`,
      );
    },
    bozukKayit(raw) {
      // Bozuk kaydın konsola düşürdüğü hata beklenen bir hatadır.
      konsol.bekleniyor = true;
      try {
        return json(`parseSave(${JSON.stringify(raw)})`);
      } finally {
        konsol.bekleniyor = false;
      }
    },
    // — kayıt, arayüz yolu (eşzamansız; yalnız oynaAsenkron'da) —
    // Oyunun son bildirimleri (showToast), en yeni sonda.
    bildirimler: () => json("globalThis.__tost.slice(-5)"),
    // Oyun içinde bir eşzamansız ifadeyi bekler, sonucu JSON olarak döndürür.
    async bekle(expr) {
      const sonuc = await sim.read(`(async () => (${expr}))()`);
      return sonuc === undefined ? null : JSON.parse(JSON.stringify(sonuc));
    },
    kayitKodu() {
      return yuz.bekle(`${data}.saveCode.encode(buildCodePayload())`);
    },
    dosyaKaydi: () => sim.read("buildExportPayload(false)"),
    // Kod kutusuna yapıştırma ya da dosya seçme (origin: "code" | "file").
    // Bozuk metnin konsol hatası beklenen bir hatadır.
    async metinAc(raw, origin = "code") {
      konsol.bekleniyor = true;
      try {
        return Boolean(
          await yuz.bekle(
            `applySaveText(${JSON.stringify(raw)}, ${JSON.stringify(origin)})`,
          ),
        );
      } finally {
        konsol.bekleniyor = false;
      }
    },
    // A/B/C yuvaları: dolu yuvaya kayıt ve yükleme iki basış ister.
    async yuvayaKaydet(yuva) {
      await yuz.bekle(`saveToSlot(${JSON.stringify(yuva)})`);
      await yuz.bekle(`saveToSlot(${JSON.stringify(yuva)})`);
    },
    async yuvadanYukle(yuva) {
      konsol.bekleniyor = true;
      try {
        await yuz.bekle(`loadFromSlot(${JSON.stringify(yuva)})`);
        if (sim.read("slotConfirm") === `load-${yuva}`)
          await yuz.bekle(`loadFromSlot(${JSON.stringify(yuva)})`);
      } finally {
        konsol.bekleniyor = false;
      }
    },
    yuvaYaz(yuva, raw) {
      sim.run(
        `localStorage.setItem(SAVE_KEY + "-slot-" + ${JSON.stringify(yuva)}, ${JSON.stringify(raw)});`,
      );
    },
    // Başka bir cihaz: yerel imza anahtarı değişir (kod "foreign" olur).
    baskaCihaz() {
      sim.run(
        `localStorage.setItem(${data}.saveIntegrity.SECRET_STORAGE_KEY, "baska-cihaz-" + state.day);`,
      );
    },
  };
  return yuz;
}

// Kayıt kodu sıkıştırma akışlarıyla çalışır; başsız örnekte Node'unkiler.
const AKISLAR = {
  CompressionStream: globalThis.CompressionStream,
  DecompressionStream: globalThis.DecompressionStream,
  Response: globalThis.Response,
  Blob: globalThis.Blob,
  ReadableStream: globalThis.ReadableStream,
  TextEncoder,
  TextDecoder,
  btoa: globalThis.btoa,
  atob: globalThis.atob,
};

// Bir oyunu kurar; `oyna` ve `oynaAsenkron` aynı gün döngüsünü kullanır.
function kur(persona, secenek = {}) {
  const {
    ulke = persona.ulke ?? "turkiye",
    zorluk = persona.zorluk ?? "normal",
    gun = persona.gun ?? 1095,
    tohum = 1,
    kayitAraligi = 180,
    // Denge ajanı için: 30 günde bir sim'den ek sayılar okuyan işlev.
    olc = null,
    // true: sonuçta oyunun son günkü kayıt dosyası (telefon denetimi geç
    // oyunu tarayıcıda bununla açar).
    kayitMetni = false,
  } = secenek;
  // Başsız yükleyicide zorluk boş kalırsa startGame fırlatıyordu; arayüzde
  // seçicinin varsayılanı "normal".
  const zorlukKodu =
    { kolay: "easy", zor: "hard" }[zorluk] ?? (zorluk || "normal");
  const baslangic = Date.now();
  const sim = loadGame({ seed: tohum });
  Object.assign(sim.ctx, AKISLAR);
  sim.run(`selectedCountryId = ${JSON.stringify(ulke)};`);
  sim.run(`elements.difficulty.value = ${JSON.stringify(zorlukKodu)};`);
  sim.run(
    `globalThis.YeniUfuklarData.worldMap.playerIsoFor = (id) => (${JSON.stringify(ISO)})[id] ?? null;`,
  );
  if (typeof persona.kurulum === "function")
    persona.kurulum(sim, { ulke, zorluk, tohum });
  sim.run("startGame();");
  sim.run(SESSIZ);

  const gunluk = [];
  const denetci = denetciKur({
    persona: persona.id,
    tarz: persona.tarz ?? persona.id,
    ulke,
    zorluk,
    tohum,
  });
  // Oyunun console.error/warn çağrıları bulgu olur (tarayıcıdaki gibi).
  const konsol = { bekleniyor: false };
  const yaz = (tur) =>
    function (...args) {
      if (konsol.bekleniyor) return;
      denetci.konsol(tur, sim.read("state ? state.day : 0"), args);
    };
  sim.ctx.console = { ...console, error: yaz("error"), warn: yaz("warn") };
  const oyun = oyunYuzu(sim, gunluk, konsol, denetci);
  const ornekler = [];
  const olcumler = [];
  const k = {
    sim,
    oyun,
    denetci,
    son: oyun.durum(),
    devam: () => k.son.day < gun && !k.son.ended,
    // Gün sonu: gün ilerler, denetim, örnek ve kayıt turu.
    ilerle() {
      try {
        sim.run("advanceDay();");
      } catch (error) {
        denetci.hata("advanceDay", k.son.day, error);
        return false;
      }
      const son = (k.son = oyun.durum());
      denetci.gun(son);
      if (son.day % 30 === 0) {
        ornekler.push(ozetSatiri(son));
        if (olc && !son.ended) {
          try {
            olcumler.push({ gun: son.day, ...olc(sim) });
          } catch (error) {
            denetci.hata("olcum", son.day, error);
          }
        }
      }
      // Kayıt turu: 30. günde, sonra her `kayitAraligi` günde bir.
      if (
        kayitAraligi &&
        (son.day === 30 || son.day % kayitAraligi === 0) &&
        !son.ended
      ) {
        try {
          denetci.kayit(son.day, oyun.kayitTuru());
        } catch (error) {
          denetci.hata("kayit", son.day, error);
        }
      }
      return true;
    },
    sonuc() {
      const son = k.son;
      return {
        persona: persona.id,
        ulke,
        zorluk,
        tohum,
        hedefGun: gun,
        oynananGun: son.day,
        sureMs: Date.now() - baslangic,
        son: ozetSatiri(son),
        ornekler,
        ...(olc ? { olcumler } : {}),
        gunluk: gunluk.slice(-200),
        ...(kayitMetni ? { kayitMetni: oyun.dosyaKaydi() } : {}),
        ...denetci.bitir(son),
      };
    },
  };
  denetci.gun(k.son);
  return k;
}

// Bir personayı tek oyunda oynatır. Dönüş: metrikler + bulgular.
// Eşzamanlıdır; personanın eşzamansız adımı (`ara`, ör. kayıt kodu ve
// yuvalar) yalnız `oynaAsenkron`'da koşar.
export function oyna(persona, secenek = {}) {
  const k = kur(persona, secenek);
  while (k.devam()) {
    try {
      persona.oyna(k.oyun, k.son);
    } catch (error) {
      k.denetci.hata("persona-eylemi", k.son.day, error);
    }
    if (!k.ilerle()) break;
  }
  return k.sonuc();
}

// `oyna` ile aynı; her gün personanın `ara(oyun, durum)` adımını da bekler.
export async function oynaAsenkron(persona, secenek = {}) {
  const k = kur(persona, secenek);
  while (k.devam()) {
    try {
      persona.oyna(k.oyun, k.son);
      if (typeof persona.ara === "function")
        await persona.ara(k.oyun, k.oyun.durum());
    } catch (error) {
      k.denetci.hata("persona-eylemi", k.son.day, error);
    }
    // Kayıt yüklemesi günü ya da oyunu değiştirmiş olabilir: denetçi gün
    // atlamasını bulgu saymasın.
    const yeni = k.oyun.durum();
    if (yeni.day !== k.son.day) k.denetci.yuklendi(yeni);
    k.son = yeni;
    if (!k.devam()) break;
    if (!k.ilerle()) break;
  }
  return k.sonuc();
}

function ozetSatiri(d) {
  return {
    gun: d.day,
    para: Math.round(d.money),
    gida: Math.round(d.food),
    bilim: Math.round(d.science),
    istikrar: Math.round(d.stability),
    sanayi: d.industry,
    arastirma: d.researched,
    cag: d.era,
    savas: d.wars.filter((w) => w.phase === "active").length,
    bitti: d.ended,
    neden: d.endReason ?? null,
  };
}
