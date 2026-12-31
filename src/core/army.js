"use strict";

// 4. aşama — Savaş ve ordu.
//
// · Silah pazarı: gerçek tank, zırhlı araç, savaş uçağı ve SİHA modelleri
//   gerçek referans fiyatlarıyla listelenir. Oyun fiyatı bu fiyattan ölçekle
//   türetilir (1 milyon dolar = 2 oyun birimi), böylece pahalı model pahalı
//   kalır ama hazine ölçeğine sığar. Alınan her birim savaş gücüne sayılır ve
//   her gün bakım gideri yazar (merkez bankası defterinde "Ordu").
// · Paralı askerler: hemen gelir, peşin bedeli düşüktür ama günlük ücreti
//   düzenli askerin yaklaşık 25 katıdır. Ücret ödenmezse ya da moral düşerse
//   kaçarlar.
// · Savaşın ekonomiye etkisi: savaş sürerken enflasyon yükselir, kur zayıflar,
//   ihracat geliri düşer; altın ve gümüş yükselir, dolar güçlenir, euro
//   (Avrupa ülkesi savaştaysa) zayıflar.
// · Diğer ülkeler: ilişkisi kötü ya da savaştaki ülkeler oyuncuya karşı
//   protesto, sabotaj ve sınır saldırısı yapar; rakipler de silah alır.
// · Olay zincirleri: uzun saldırı savaşında yaptırım, savaş yorgunluğu
//   protestoları, cephe tıkanınca barış görüşmesi önerisi, barıştan sonra esir
//   değişimi.
//
// Fiyat kaynakları (birim fiyat, ABD doları):
// · F-35A: 92,0 milyon (Lot 18–19 uçuşa hazır fiyat, Air & Space Forces, 2026)
// · F-16 Block 70: ~64 milyon (Bulgaristan, 8 uçak 512 milyon $ üretim
//   sözleşmesi)
// · Leopard 2A8: ~33 milyon (Çekya 2025, 44 tank 1,34 milyar €, destek dahil)
// · K2 Black Panther: ~36 milyon (Polonya 2025, 180 tank 6,5 milyar $, destek
//   dahil)
// · Boxer 8x8: ~5,6 milyon (Birleşik Krallık, 500'ü aşkın araç 2,6 milyar €)
// · Bayraktar TB2: ~16,7 milyon (Romanya, 18 SİHA ~300 milyon $, destek dahil)
//
// Bu modülün kendi zar dizisi vardır (gün ve ülkeden türetilir); oyunun genel
// zar sırasını tüketmez, böylece diğer sistemlerin sonuçları kaymaz.
//
// Erişim: globalThis.YeniUfuklarData.army
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const num = (v, fallback = 0) =>
    Number.isFinite(Number(v)) ? Number(v) : fallback;
  const r2 = (v) => Math.round(v * 100) / 100;

  // Oyun fiyatı: 1 milyon dolar = 2 oyun birimi.
  // 0.84.0 — bu oran yalnız eski kayıt ve gerçek fiyat referansı için
  // kalır; oyundaki fiyat güç başına asker bedelinden türetilir (madde 13).
  const PRICE_PER_MUSD = 2;
  // 0.84.0 — silah ve paralı asker güç başına askerden %10–20 iyi:
  // eskiden güç başına asker 0,015, silah 0,23–0,31 (15–21 kat pahalı),
  // paralı asker 90 günde 0,48 (32 kat) tutuyordu ve fiyatlar oyun boyu
  // sabitti. Fiyat artık asker bedeli gibi fiyat ölçeğiyle (config.price'ın
  // ölçeği) büyür. Modelin gerçek dolar/güç oranı sırası korunur: en ucuzu
  // askerin ×0,85'i, en pahalısı ×0,89'u; yerli üretim ×0,95.
  const ARMS_VALUE_MIN = 0.85;
  const ARMS_VALUE_MAX = 0.89;
  // 0.84.0 — teçhizat tavanı: alınan silahların toplam gücü en çok gerçek
  // ordunun %30'u. Ucuzlayan silah, asker tavanını (0.74.0) dolanmasın.
  const EQUIP_CAP_SHARE = 0.3;
  // Günlük işletme gideri (yakıt, mühimmat, mürettebat, yedek parça):
  // oyun fiyatının binde 0,8'i.
  const UPKEEP_RATE = 0.0008;
  // Ülkenin kendi ürettiği silah daha ucuzdur (ithalat yok).
  // 0.84.0 — 0,85'ten 0,95'e: yerli silah da askerden en çok %20 iyi.
  const DOMESTIC_DISCOUNT = 0.95;
  // Rakiplerin silah alımı eski ölçekte kalır (rakip hazinesi soyut).
  const RIVAL_DOMESTIC_DISCOUNT = 0.85;

  // power: savaşta bir birimin asker eşdeğeri katkısı.
  // supplier: üretici ülke (ISO3). restricted: satılmayan ülkeler.
  const ARMS = [
    {
      id: "leopard2a8",
      kind: "tank",
      icon: "🛡",
      name: "Leopard 2A8",
      maker: { tr: "KNDS · Almanya", en: "KNDS · Germany" },
      supplier: "DEU",
      usdM: 33,
      ref: {
        tr: "Çekya 2025: 44 tank 1,34 milyar €, destek dahil",
        en: "Czechia 2025: 44 tanks for €1.34bn incl. support",
      },
      power: 220,
      batch: 10,
    },
    {
      id: "k2",
      kind: "tank",
      icon: "🛡",
      name: "K2 Black Panther",
      maker: { tr: "Hyundai Rotem · G. Kore", en: "Hyundai Rotem · S. Korea" },
      supplier: "KOR",
      usdM: 36,
      ref: {
        tr: "Polonya 2025: 180 tank 6,5 milyar $, destek dahil",
        en: "Poland 2025: 180 tanks for $6.5bn incl. support",
      },
      power: 230,
      batch: 10,
    },
    {
      id: "boxer",
      kind: "armor",
      icon: "🚙",
      name: "Boxer 8x8",
      maker: { tr: "ARTEC · Almanya", en: "ARTEC · Germany" },
      supplier: "DEU",
      usdM: 5.6,
      ref: {
        tr: "Birleşik Krallık: 500'ü aşkın araç 2,6 milyar €",
        en: "UK: over 500 vehicles for €2.6bn",
      },
      power: 45,
      batch: 12,
    },
    {
      id: "f16b70",
      kind: "jet",
      icon: "✈",
      name: "F-16 Block 70",
      maker: { tr: "Lockheed Martin · ABD", en: "Lockheed Martin · USA" },
      supplier: "USA",
      usdM: 64,
      ref: {
        tr: "Bulgaristan: 8 uçak 512 milyon $",
        en: "Bulgaria: 8 jets for $512m",
      },
      power: 520,
      batch: 4,
    },
    {
      id: "f35a",
      kind: "jet",
      icon: "✈",
      name: "F-35A",
      maker: { tr: "Lockheed Martin · ABD", en: "Lockheed Martin · USA" },
      supplier: "USA",
      usdM: 92,
      ref: {
        tr: "Lot 18–19 uçuşa hazır fiyat, 2026",
        en: "Lots 18–19 flyaway price, 2026",
      },
      power: 800,
      batch: 4,
      // Türkiye 2019'da S-400 alımı nedeniyle F-35 programından çıkarıldı.
      restricted: ["TUR"],
    },
    {
      id: "tb2",
      kind: "drone",
      icon: "🛩",
      name: "Bayraktar TB2",
      maker: { tr: "Baykar · Türkiye", en: "Baykar · Türkiye" },
      supplier: "TUR",
      usdM: 16.7,
      ref: {
        tr: "Romanya: 18 SİHA ~300 milyon $, destek dahil",
        en: "Romania: 18 drones for ~$300m incl. support",
      },
      power: 110,
      batch: 6,
    },
  ];

  const KIND_NAME = {
    tank: { tr: "Tank", en: "Tank" },
    armor: { tr: "Zırhlı araç", en: "Armoured vehicle" },
    jet: { tr: "Savaş uçağı", en: "Fighter jet" },
    drone: { tr: "SİHA", en: "Armed drone" },
  };

  // Paralı asker paketleri. upfront ve daily oyun birimi.
  const MERC_PACKS = [
    { id: "boluk", size: 500, name: { tr: "Bölük", en: "Company" } },
    { id: "tabur", size: 2000, name: { tr: "Tabur", en: "Battalion" } },
    { id: "tugay", size: 5000, name: { tr: "Tugay", en: "Brigade" } },
  ];
  // 0.84.0 — paralı asker de fiyat ölçeğiyle; 90 günlük sözleşme (peşin
  // + 90 günlük ücret) güç başına askerin ×0,85'i: bedelin %30'u peşin,
  // %70'i günlük ücret. 90 günden uzun tutulan paralı asker askerden
  // pahalıya gelir. Eskiden peşin 110 ve günde 5,5 (1000 kişi) sabitti.
  const MERC_QUALITY = 1.25; // tecrübeli: savaşta asker eşdeğeri çarpanı
  const MERC_VALUE = 0.85;
  const MERC_CONTRACT_DAYS = 90;
  const MERC_UPFRONT_SHARE = 0.3;
  const SOLDIER_COST = 0.015; // worldMil.RECRUIT_COST.ground yoksa
  const MERC_UPFRONT_PER_1000 = r2(
    1000 * SOLDIER_COST * MERC_QUALITY * MERC_VALUE * MERC_UPFRONT_SHARE,
  );
  const MERC_PAY_PER_1000 =
    Math.round(
      ((1000 *
        SOLDIER_COST *
        MERC_QUALITY *
        MERC_VALUE *
        (1 - MERC_UPFRONT_SHARE)) /
        MERC_CONTRACT_DAYS) *
        10000,
    ) / 10000;
  const MERC_MAX = 30000;
  const MERC_START_MORALE = 70;

  // Düşman eylemleri (günlük ihtimal, rakip başına).
  const HOSTILE = {
    protest: 0.012,
    protestWar: 0.02,
    sabotage: 0.006,
    sabotageWar: 0.03,
    attack: 0.004,
    cooldown: 10,
  };
  // 0.27.0 — Ültimatom: çok kötü ilişkide (ham ilişki < 15) saldırgan ya da
  // oyuncudan güçlü rakip ültimatom verir; 20 gün içinde ilişki 25'e
  // çıkmazsa (ya da pakt imzalanmazsa) savaş ilan eder. İlk 240 gün ve son
  // yapay zekâ savaşından sonraki 300 gün ültimatom gelmez.
  // 0.35.0 — 88 oyunda yalnız bir savaş çıkmıştı: eşik 15'ten 30'a
  // (saldırgan lider 40), pakt artık engel değil (yalnız ittifak), ilk
  // 200 gün ve son savaştan sonra 240 gün bekler; koalisyon üyesi iki kat.
  // 0.45.0 — ültimatom yağmuru (Kolay'da 10 yılda 26 kez): ihtimal
  // 0,006'dan 0,004'e (Kolay'da yarısı), iki ültimatom arası en az 120 gün,
  // koalisyon çarpanı 2'den 1,5'e.
  const ULTIMATUM = {
    chance: 0.004,
    days: 20,
    goal: 35,
    trigger: 30,
    triggerAggressive: 40,
    minDay: 200,
    gap: 240,
    spacing: 120,
    coalition: 1.5,
  };
  // Saldırgan oyuncuya karşı dünyada savaş karşıtı gösteri (günlük).
  const WORLD_PROTEST = 0.03;
  // Rakiplerin silah alımı (günlük ihtimal).
  const RIVAL_BUY = { aggressive: 0.015, tech: 0.01, diplomatic: 0.006 };

  // Olay zincirleri.
  const CHAIN = {
    sanctionDay: 15, // saldırı savaşı bu kadar sürerse yaptırım
    sanctionLength: 45,
    wearyDay: 20, // bu günden sonra savaş yorgunluğu protestoları
    wearyEvery: 12,
    talksDay: 30, // cephe tıkanırsa barış görüşmesi önerisi
  };

  const LOG_LIMIT = 20;

  // ------------------------------------------------------------ ZAR
  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Günün zarı: ülke, gün ve oyunun kendi tohumundan. Genel Math.random
  // dizisinden çekmez.
  function dayRng(state) {
    const a = ensure(state);
    return mulberry32(
      hash(`${state.countryId}|${num(state.day)}|${a.seed}`) ^ 0x9e3779b9,
    );
  }

  function lang() {
    try {
      return data.i18n?.getLang?.() === "en" ? "en" : "tr";
    } catch {
      return "tr";
    }
  }
  const pick = (obj) => (isRecord(obj) ? (obj[lang()] ?? obj.tr) : obj);

  // ------------------------------------------------------------ DURUM
  function fresh(seed) {
    return {
      // 0.86.0 — tohum oyun başında bir kez rastgele çekilir ve kayıtta
      // kalır (madde 12); eski kayıttaki tohum korunur (normalizeState).
      // Eskiden başlangıç durumundan türetiliyordu, ama rakiplerin başlangıç
      // parası ve istikrarı sabit olduğu için her oyunda aynı çıkıyor: aynı
      // ülkede aynı gün aynı savaş, aynı talih.
      seed: Number.isInteger(seed) ? seed : Math.floor(Math.random() * 1e9),
      arms: {},
      powerCarry: 0,
      mercs: { count: 0, morale: MERC_START_MORALE, unpaid: 0 },
      lastHostile: {},
      sanctions: null,
      chain: { sanctioned: [], talks: [], weary: 0, done: [] },
      log: [],
      stats: { bought: 0, spent: 0, sabotage: 0, attacks: 0, protests: 0 },
    };
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const a = isRecord(state.army) ? state.army : {};
    const base = fresh(a.seed);
    const out = {
      seed: base.seed,
      arms: {},
      powerCarry: Math.max(0, num(a.powerCarry)),
      mercs: {
        count: clamp(Math.round(num(a.mercs?.count)), 0, MERC_MAX),
        morale: clamp(num(a.mercs?.morale, MERC_START_MORALE), 0, 100),
        unpaid: clamp(Math.round(num(a.mercs?.unpaid)), 0, 99),
      },
      lastHostile: {},
      sanctions: null,
      chain: {
        sanctioned: Array.isArray(a.chain?.sanctioned)
          ? a.chain.sanctioned.filter((x) => typeof x === "string")
          : [],
        talks: Array.isArray(a.chain?.talks)
          ? a.chain.talks.filter((x) => typeof x === "string")
          : [],
        weary: Math.max(0, num(a.chain?.weary)),
        done: Array.isArray(a.chain?.done)
          ? a.chain.done.filter((x) => typeof x === "string")
          : [],
      },
      log: Array.isArray(a.log)
        ? a.log.filter((x) => isRecord(x)).slice(-LOG_LIMIT)
        : [],
      stats: { ...base.stats },
    };
    for (const model of ARMS) {
      const n = Math.round(num(a.arms?.[model.id]));
      if (n > 0) out.arms[model.id] = Math.min(n, 100000);
    }
    if (isRecord(a.lastHostile))
      for (const [k, v] of Object.entries(a.lastHostile))
        if (Number.isFinite(v)) out.lastHostile[k] = v;
    if (isRecord(a.sanctions) && Number.isFinite(a.sanctions.until))
      out.sanctions = {
        until: a.sanctions.until,
        by: Array.isArray(a.sanctions.by)
          ? a.sanctions.by.filter((x) => typeof x === "string")
          : [],
        cut: Array.isArray(a.sanctions.cut)
          ? a.sanctions.cut.filter((x) => typeof x === "string")
          : [],
      };
    if (isRecord(a.stats))
      for (const k of Object.keys(out.stats))
        out.stats[k] = Math.max(0, num(a.stats[k]));
    // 0.27.0: rakibin ültimatomu ve son yapay zekâ savaşı günü.
    if (
      isRecord(a.ultimatum) &&
      typeof a.ultimatum.rid === "string" &&
      Number.isFinite(a.ultimatum.deadline)
    )
      out.ultimatum = {
        rid: a.ultimatum.rid,
        day: num(a.ultimatum.day),
        deadline: a.ultimatum.deadline,
        hadPact: a.ultimatum.hadPact === true,
      };
    if (Number.isFinite(a.lastAiWar)) out.lastAiWar = a.lastAiWar;
    if (Number.isFinite(a.lastUltimatum)) out.lastUltimatum = a.lastUltimatum;
    state.army = out;
    return state;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.army)) normalizeState(state);
    return state.army;
  }

  function note(state, kind, extra = {}) {
    const a = ensure(state);
    a.log.push({ day: num(state.day, 1), kind, ...extra });
    if (a.log.length > LOG_LIMIT) a.log.splice(0, a.log.length - LOG_LIMIT);
  }

  // ------------------------------------------------------------ SAVAŞ
  function playerIso(state) {
    return data.war?.isoFor?.(state?.countryId) ?? null;
  }

  function playerWars(state) {
    const iso = playerIso(state);
    if (!iso) return [];
    return (data.war?.activeWars?.(state) ?? []).filter((w) => w.sides?.[iso]);
  }

  function atWar(state) {
    return playerWars(state).length > 0;
  }

  // Oyuncunun en uzun süren aktif savaşının günü.
  function warDays(state) {
    const day = num(state?.day, 1);
    let best = 0;
    for (const w of playerWars(state))
      best = Math.max(best, day - num(w.startDay, day));
    return best;
  }

  // Yeni alınan birlik ya da teçhizat süren savaşlardaki cepheye eklenir
  // (birden çok savaş varsa eşit bölünür). Eksi değer kaçanları düşer.
  function reinforce(state, add = {}) {
    const iso = playerIso(state);
    const wars = playerWars(state);
    if (!iso || !wars.length) return 0;
    const ground = num(add.ground) / wars.length;
    const equip = num(add.equip) / wars.length;
    for (const w of wars) {
      const side = w.sides[iso];
      side.ground = Math.max(0, num(side.ground) + ground);
      side.equip = Math.max(0, num(side.equip) + equip);
      if (equip > 0) side.equipStart = num(side.equipStart) + equip;
    }
    return wars.length;
  }

  // ------------------------------------------------------------ SİLAH
  function modelById(id) {
    return ARMS.find((m) => m.id === id) ?? null;
  }

  // Fiyat ölçeği (asker alımı, savaş ilanı ile aynı).
  function scaleOf(state) {
    const s = Number(data.config?.costScale?.(state));
    return Number.isFinite(s) && s > 0 ? s : 1;
  }

  function soldierCost() {
    const c = Number(data.worldMil?.RECRUIT_COST?.ground);
    return Number.isFinite(c) && c > 0 ? c : SOLDIER_COST;
  }

  // Modelin değer çarpanı: gerçek dolar/güç oranı en düşük olan ×0,85,
  // en yüksek olan ×0,90 (arası doğrusal).
  function valueOf(model) {
    const pp = ARMS.map((m) => m.usdM / m.power);
    const lo = Math.min(...pp);
    const hi = Math.max(...pp);
    const x = model.usdM / model.power;
    const t = hi > lo ? (x - lo) / (hi - lo) : 0.5;
    return ARMS_VALUE_MIN + (ARMS_VALUE_MAX - ARMS_VALUE_MIN) * t;
  }

  function priceOf(state, model) {
    const m = typeof model === "string" ? modelById(model) : model;
    if (!m) return 0;
    const own = playerIso(state) === m.supplier;
    return r2(
      m.power *
        soldierCost() *
        valueOf(m) *
        (own ? DOMESTIC_DISCOUNT : 1) *
        scaleOf(state),
    );
  }

  // Teçhizat tavanı (güç): gerçek ordunun EQUIP_CAP_SHARE'i.
  function equipCap(state) {
    const real = data.worldMil?.realForces?.(state);
    if (!real) return Infinity;
    return Math.round(
      ((Number(real.ground) || 0) +
        (Number(real.air) || 0) +
        (Number(real.navy) || 0)) *
        EQUIP_CAP_SHARE,
    );
  }

  function rivalIdOfIso(state, iso) {
    return (
      (state?.rivals ?? []).find((r) => data.war?.isoFor?.(r.id) === iso)?.id ??
      null
    );
  }

  // Satın alma engeli: satış yasağı, üreticiyle savaş, üreticinin yaptırımı.
  function blockOf(state, model) {
    const iso = playerIso(state);
    if (model.restricted?.includes(iso)) return "restricted";
    if (model.supplier === iso) return null;
    const wars = playerWars(state);
    if (
      wars.some(
        (w) =>
          w.attacker.iso === model.supplier ||
          w.defender.iso === model.supplier,
      )
    )
      return "war";
    const a = ensure(state);
    const supplierRival = rivalIdOfIso(state, model.supplier);
    if (
      a.sanctions &&
      num(state.day) < a.sanctions.until &&
      supplierRival &&
      a.sanctions.by.includes(supplierRival)
    )
      return "sanction";
    return null;
  }

  function equipPower(state) {
    const a = ensure(state);
    let total = 0;
    for (const m of ARMS) total += num(a.arms[m.id]) * m.power;
    return total;
  }

  function addCounts(state, model, n) {
    const mil = data.worldMil?.ensure?.(state);
    if (!mil) return;
    if (model.kind === "tank") mil.tanks = Math.max(0, num(mil.tanks) + n);
    if (model.kind === "jet") mil.aircraft = Math.max(0, num(mil.aircraft) + n);
  }

  // batches: kaç paket (her paket model.batch adet).
  function buy(state, id, batches = 1) {
    const a = ensure(state);
    const model = modelById(id);
    if (!a || !model) return { ok: false, error: "model" };
    if (state.ended) return { ok: false, error: "ended" };
    const k = Math.floor(num(batches));
    if (!(k >= 1 && k <= 20)) return { ok: false, error: "amount" };
    const block = blockOf(state, model);
    if (block) return { ok: false, error: block, model };
    const n = model.batch * k;
    const room = equipCap(state) - equipPower(state);
    if (n * model.power > room)
      return {
        ok: false,
        error: "cap",
        model,
        cap: equipCap(state),
        room: Math.max(0, Math.floor(room / model.power)),
      };
    const cost = r2(priceOf(state, model) * n);
    if (!(num(state.money) >= cost))
      return { ok: false, error: "money", cost, model };
    state.money = r2(num(state.money) - cost);
    data.centralBank?.record?.(state, "ordu", -cost);
    a.arms[model.id] = num(a.arms[model.id]) + n;
    addCounts(state, model, n);
    const pts = n * model.power;
    a.powerCarry += pts;
    const step = Math.floor(a.powerCarry / 5000);
    if (step > 0) {
      a.powerCarry -= step * 5000;
      state.power = Math.min(999, num(state.power) + step);
    }
    reinforce(state, { equip: pts });
    a.stats.bought += n;
    a.stats.spent = r2(a.stats.spent + cost);
    note(state, "buy", { id: model.id, n, cost });
    return { ok: true, model, n, cost, power: pts };
  }

  // ------------------------------------------------------------ PARALI ASKER
  function packOf(id) {
    return MERC_PACKS.find((p) => p.id === id) ?? null;
  }

  function mercUpfront(pack, state) {
    return r2(
      (pack.size / 1000) *
        MERC_UPFRONT_PER_1000 *
        (soldierCost() / SOLDIER_COST) *
        scaleOf(state),
    );
  }

  function mercDaily(count, state) {
    return r2(
      (num(count) / 1000) *
        MERC_PAY_PER_1000 *
        (soldierCost() / SOLDIER_COST) *
        scaleOf(state),
    );
  }

  function hireMercs(state, packId) {
    const a = ensure(state);
    const pack = packOf(packId);
    if (!a || !pack) return { ok: false, error: "pack" };
    if (state.ended) return { ok: false, error: "ended" };
    if (a.mercs.count + pack.size > MERC_MAX)
      return { ok: false, error: "max", pack };
    const cost = mercUpfront(pack, state);
    if (!(num(state.money) >= cost))
      return { ok: false, error: "money", cost, pack };
    state.money = r2(num(state.money) - cost);
    data.centralBank?.record?.(state, "ordu", -cost);
    const before = a.mercs.count;
    a.mercs.morale = r2(
      (a.mercs.morale * before + MERC_START_MORALE * pack.size) /
        (before + pack.size),
    );
    a.mercs.count = before + pack.size;
    a.mercs.unpaid = 0;
    reinforce(state, { ground: pack.size * MERC_QUALITY });
    note(state, "hire", { id: pack.id, n: pack.size, cost });
    return {
      ok: true,
      pack,
      cost,
      count: a.mercs.count,
      daily: mercDaily(a.mercs.count, state),
    };
  }

  function dismissMercs(state) {
    const a = ensure(state);
    const n = a?.mercs.count ?? 0;
    if (!(n > 0)) return { ok: false, error: "none" };
    reinforce(state, { ground: -n * MERC_QUALITY });
    a.mercs.count = 0;
    a.mercs.unpaid = 0;
    note(state, "dismiss", { n });
    return { ok: true, count: n };
  }

  // Savaşın kazanılıp kazanılmadığı (moral için).
  function winning(state) {
    const iso = playerIso(state);
    return playerWars(state).some((w) => {
      const front = num(w.front, 50);
      return w.attacker.iso === iso ? front >= 55 : front <= 45;
    });
  }

  function tickMercs(state, rng, out) {
    const a = ensure(state);
    const m = a.mercs;
    if (!(m.count > 0)) return;
    const pay = mercDaily(m.count, state);
    if (num(state.money) >= pay) {
      state.money = r2(num(state.money) - pay);
      out.mercPay = pay;
      m.unpaid = 0;
      const target = 72 + (atWar(state) ? (winning(state) ? 6 : -6) : 0);
      m.morale = clamp(m.morale + (target - m.morale) * 0.05, 0, 100);
    } else {
      m.unpaid += 1;
      m.morale = clamp(m.morale - 12, 0, 100);
    }
    let left = 0;
    if (m.unpaid >= 2) {
      left = Math.ceil(m.count * 0.5);
    } else if (m.morale < 35) {
      left = Math.ceil(m.count * (0.04 + rng() * 0.06));
    }
    if (left > 0) {
      left = Math.min(m.count, left);
      m.count -= left;
      if (m.count < 50) {
        left += m.count;
        m.count = 0;
      }
      reinforce(state, { ground: -left * MERC_QUALITY });
      out.events.push({
        kind: "desert",
        n: left,
        unpaid: m.unpaid >= 2,
      });
      note(state, "desert", { n: left });
      if (m.count === 0) m.unpaid = 0;
    }
  }

  // ------------------------------------------------------------ SAVAŞ EKONOMİSİ
  // Enflasyona eklenen puan (yıllık %): savaş sürerken artar, yaptırım ekler.
  function warInflation(state) {
    let add = 0;
    if (atWar(state)) add += 3 + Math.min(3, warDays(state) / 20);
    const a = state?.army;
    if (a?.sanctions && num(state.day) < a.sanctions.until) add += 2;
    return r2(add);
  }

  // İhracat gelirine çarpan: savaşta %20, yaptırımda %15 düşer.
  function tradeFactor(state) {
    let f = 1;
    if (atWar(state)) f *= 0.8;
    const a = state?.army;
    if (a?.sanctions && num(state.day) < a.sanctions.until) f *= 0.85;
    return r2(f);
  }

  function sanctionedBy(state, rivalId) {
    const a = state?.army;
    return Boolean(
      a?.sanctions &&
      num(state.day) < a.sanctions.until &&
      a.sanctions.by.includes(rivalId),
    );
  }

  function tickWarEconomy(state, out) {
    const wars = playerWars(state);
    if (!wars.length) return;
    // Kur: savaş sürerken ayrıca zayıflar.
    // 0.0.0-a20 — doların dolara karşı kuru 1 kalır (0.59.0 kuralı); savaş
    // günü ABD'de kaymayı 1,0004 yapıyor, oyun o gün biterse öyle kalıyordu.
    if (isRecord(state.currency) && state.currency.code !== "USD") {
      state.currency.fxDrift = num(state.currency.fxDrift, 1) * 1.0004;
      data.currency?.clampLevels?.(state);
    }
    // Piyasalar: altın ve gümüş yükselir, dolar güçlenir.
    const countries = [];
    for (const w of wars) countries.push(w.attacker.iso, w.defender.iso);
    // 0.75.0 — V14: yalnız oyuncunun kendi açtığı savaşlar sürüyorsa
    // altın ve gümüş oynamaz (altını tutup savaşı uzatmak kazanç bırakmaz).
    const metals = wars.some((w) => !data.war?.playerDeclared?.(state, w));
    data.markets?.shock?.(state, "war", { power: 0.03, countries, metals });
    out.warDays = warDays(state);
  }

  // ------------------------------------------------------------ HABER
  function countryName(state, rid) {
    const r = (state.rivals ?? []).find((x) => x.id === rid);
    return r?.name ?? r?.shortName ?? rid;
  }

  function postNews(state, id, category, icon, rid, text) {
    if (!Array.isArray(state.news)) state.news = [];
    const day = num(state.day, 1);
    state.news.unshift({
      id: `n-ordu-${day}-${id}`,
      category,
      icon,
      day,
      countryId: rid ?? state.countryId,
      countryName: rid ? countryName(state, rid) : (state.countryName ?? ""),
      text,
    });
    state.news = state.news.slice(0, 60);
  }

  const NEWS = {
    protest: {
      tr: (c, p) => `${c}: ${p} karşıtı gösteri düzenlendi.`,
      en: (c, p) => `Protest against ${p} held in ${c}.`,
    },
    worldProtest: {
      tr: (c, p) =>
        `${c}: ${p} yönetiminin açtığı savaşa karşı gösteri yapıldı.`,
      en: (c, p) => `Anti-war protest in ${c} against ${p}'s war.`,
    },
    sabotage: {
      tr: (c, p) => `${p} altyapısına sabotaj; şüpheler ${c} üzerinde.`,
      en: (c, p) => `${p}: sabotage on infrastructure; ${c} suspected.`,
    },
    foiled: {
      tr: (c, p) => `${p} istihbaratı, ${c} bağlantılı bir sabotajı önledi.`,
      en: (c, p) => `${p} intelligence foiled a ${c}-linked sabotage.`,
    },
    attack: {
      tr: (c, p) => `${c} birlikleri ${p} sınırına saldırdı.`,
      en: (c, p) => `${c} troops attacked the ${p} border.`,
    },
    ultimatum: {
      tr: (c, p) => `${c}, ${p} yönetimine ültimatom verdi.`,
      en: (c, p) => `${c} issued an ultimatum to ${p}.`,
    },
    ultimatumEnd: {
      tr: (c, p) =>
        `${c}, ${p} ile gerginliği yumuşattı; ültimatom geri çekildi.`,
      en: (c, p) =>
        `${c} eased tension with ${p}; the ultimatum was withdrawn.`,
    },
    pactBroken: {
      tr: (c, p) =>
        `${c}, ültimatom dolunca ${p} ile saldırmazlık paktını bozdu.`,
      en: (c, p) =>
        `${c} broke its non-aggression pact with ${p} as the ultimatum ran out.`,
    },
    declared: {
      tr: (c, p) => `${c} savaş ilan etti; ${p} saldırı altında.`,
      en: (c, p) => `${c} declared war on ${p}.`,
    },
    rivalBuy: {
      tr: (c, p, n, m) => `${c}, ${n} adet ${m} satın aldı.`,
      en: (c, p, n, m) => `${c} bought ${n} ${m}.`,
    },
    sanctions: {
      tr: (c, p) => `${c}, ${p} yönetimine yaptırım uyguladı.`,
      en: (c, p) => `${c} imposed sanctions on ${p}.`,
    },
  };
  function newsText(kind, c, p, ...rest) {
    return NEWS[kind][lang()](c, p, ...rest);
  }

  // ------------------------------------------------------------ DÜŞMAN EYLEMLERİ
  function relationOf(state, rid) {
    return state.diplomacy?.find((d) => d.countryId === rid) ?? null;
  }

  function atWarWithRival(state, rid) {
    const iso = data.war?.isoFor?.(rid);
    return playerWars(state).some(
      (w) =>
        w.attacker.countryId === rid ||
        w.defender.countryId === rid ||
        (iso && (w.attacker.iso === iso || w.defender.iso === iso)),
    );
  }

  // Haberde ülke kimliği ("turkiye") değil, kısa adı ("Türkiye") yazılır.
  function playerName(state) {
    if (state.countryName) return state.countryName;
    const country = (data.countries ?? []).find(
      (c) => c.id === state.countryId,
    );
    return country?.shortName ?? country?.name ?? state.countryId;
  }

  function tickHostile(state, rng, out) {
    const a = ensure(state);
    const day = num(state.day, 1);
    const me = playerName(state);
    const myPower = Math.max(0, num(state.power));
    // Ültimatomun süresi doldu mu?
    if (a.ultimatum && day >= a.ultimatum.deadline) {
      const { rid, hadPact } = a.ultimatum;
      a.ultimatum = null;
      const rel = relationOf(state, rid);
      const name = countryName(state, rid);
      const met =
        !rel ||
        num(rel.relation) >= ULTIMATUM.goal ||
        rel.alliance ||
        // Ültimatomdan sonra imzalanan pakt yeter (önceden olan pakt yetmez).
        (rel.pact && !hadPact) ||
        atWarWithRival(state, rid);
      if (met) {
        postNews(
          state,
          `u-${rid}`,
          "siyaset",
          "🕊",
          rid,
          newsText("ultimatumEnd", name, me),
        );
        out.events.push({ kind: "ultimatumEnd", rid, name });
      } else {
        // 0.57.0 — ültimatom "pakt varsa ittifak, yoksa savaş" diyor; eski
        // pakt korumuyor: rakip paktı bozup savaş açar. Eskiden paktı gören
        // savaş ilanı reddediliyor ve ültimatom sessizce kayboluyordu.
        if (rel?.pact && !rel.alliance) {
          rel.pact = false;
          postNews(
            state,
            `p-${rid}`,
            "diplomasi",
            "📜",
            rid,
            newsText("pactBroken", name, me),
          );
        }
        const res = data.war?.rivalDeclaresWar?.(state, rid, rng, day);
        if (!res?.ok) {
          // Savaş açılamadıysa (ateşkes, iki savaş sınırı) ültimatom geri
          // çekilir ve bu söylenir.
          postNews(
            state,
            `u-${rid}`,
            "siyaset",
            "🕊",
            rid,
            newsText("ultimatumEnd", name, me),
          );
          out.events.push({ kind: "ultimatumEnd", rid, name });
        }
        if (res?.ok) {
          a.lastAiWar = day;
          postNews(
            state,
            `w-${rid}`,
            "savas",
            "⚔",
            rid,
            newsText("declared", name, me),
          );
          out.events.push({ kind: "declared", rid, name });
        }
      }
    }
    for (const rival of state.rivals ?? []) {
      const rid = rival?.id;
      if (!rid || rid === state.countryId) continue;
      if (day - num(a.lastHostile[rid], -999) < HOSTILE.cooldown) continue;
      const rel = relationOf(state, rid);
      // 0.25.0: sınır çatışmasından sonraki 60 gün ülke düşmanca davranır;
      // eylem eşikleri için ilişki 25 puan daha kötü sayılır.
      const hostile = Boolean(data.diplomacy?.isHostile?.(rel, day));
      const relation = num(rel?.relation, 50) - (hostile ? 25 : 0);
      const war = atWarWithRival(state, rid);
      const aggressive = rival.personality === "aggressive";
      // Zayıf ordu komşuları cesaretlendirir: rakibin gücü oyuncununkini
      // aştıkça sabotaj ve sınır saldırısı olasılığı artar (en çok ×3).
      const rivalPower = Math.max(0, num(rival.power));
      const weakness =
        rivalPower > 0 ? clamp((rivalPower - myPower) / rivalPower, 0, 1) : 0;
      const boldness = 1 + 2 * weakness;
      const roll = rng();
      let kind = null;
      const pProtest = war
        ? HOSTILE.protestWar
        : relation < 30
          ? HOSTILE.protest
          : 0;
      const pSabotage = war
        ? HOSTILE.sabotageWar
        : relation < 20
          ? HOSTILE.sabotage * (aggressive ? 1.5 : 1) * boldness
          : 0;
      const pAttack =
        !war &&
        ((aggressive && relation < 12) || (weakness >= 0.5 && relation < 25))
          ? HOSTILE.attack * boldness
          : 0;
      // Ültimatom adayı mı?
      const rawRel = num(rel?.relation, 50);
      if (
        !war &&
        !a.ultimatum &&
        day >= ULTIMATUM.minDay &&
        day - num(a.lastUltimatum, -9999) >= ULTIMATUM.spacing &&
        day - num(a.lastAiWar, -9999) >= ULTIMATUM.gap &&
        playerWars(state).length === 0 &&
        rel &&
        !rel.alliance &&
        rawRel - (hostile ? 10 : 0) <
          (aggressive ? ULTIMATUM.triggerAggressive : ULTIMATUM.trigger) +
            (data.diplomacy?.inCoalition?.(state, rid) ? 10 : 0) &&
        (aggressive ||
          weakness >= 0.3 ||
          data.diplomacy?.inCoalition?.(state, rid)) &&
        rng() <
          ULTIMATUM.chance *
            boldness *
            (data.diplomacy?.inCoalition?.(state, rid)
              ? ULTIMATUM.coalition
              : 1) *
            // 0.90.0 — zorluk tablosu (V5): Kolay ×0,5, Zor ×1,3.
            (data.config?.difficultyOf?.(state)?.ultimatumRate ?? 1) *
            // 0.30.0: ittifak bloğu ültimatom ihtimalini yarıya indirir.
            (data.summits?.threatFactor?.(state) ?? 1)
      ) {
        a.ultimatum = {
          rid,
          day,
          deadline: day + ULTIMATUM.days,
          hadPact: Boolean(rel.pact),
        };
        a.lastUltimatum = day;
        a.lastHostile[rid] = day;
        const name = countryName(state, rid);
        postNews(
          state,
          `u-${rid}`,
          "savas",
          "⚠",
          rid,
          newsText("ultimatum", name, me),
        );
        out.events.push({
          kind: "ultimatum",
          rid,
          name,
          days: ULTIMATUM.days,
          goal: ULTIMATUM.goal,
        });
        continue;
      }
      if (roll < pAttack) kind = "attack";
      else if (roll < pAttack + pSabotage) kind = "sabotage";
      else if (roll < pAttack + pSabotage + pProtest) kind = "protest";
      if (!kind) continue;
      a.lastHostile[rid] = day;
      const name = countryName(state, rid);
      if (kind === "protest") {
        if (rel) rel.relation = Math.max(0, rel.relation - 2);
        a.stats.protests += 1;
        postNews(
          state,
          `p-${rid}`,
          "siyaset",
          "📣",
          rid,
          newsText("protest", name, me),
        );
        out.events.push({ kind: "protest", rid, name });
      } else if (kind === "sabotage") {
        // Karşı istihbarat seviyesi sabotajı önleyebilir.
        const foil = clamp(num(state.counterIntel) * 0.2, 0, 0.6);
        if (rng() < foil) {
          if (rel) rel.relation = Math.max(0, rel.relation - 3);
          state.stability = clamp(num(state.stability, 50) + 1, 0, 100);
          postNews(
            state,
            `f-${rid}`,
            "savas",
            "🕵",
            rid,
            newsText("foiled", name, me),
          );
          out.events.push({ kind: "foiled", rid, name });
          continue;
        }
        a.stats.sabotage += 1;
        const open = Object.entries(state.mines?.sites ?? {}).filter(
          ([, s]) => s?.status === "open" && !(s.stopped > 0),
        );
        if (open.length && rng() < 0.5) {
          const [siteId, s] = open[Math.floor(rng() * open.length)];
          s.stopped = 5;
          const site = data.mines?.siteById?.(state.countryId, siteId);
          state.stability = clamp(num(state.stability, 50) - 1, 0, 100);
          out.events.push({
            kind: "sabotageMine",
            rid,
            name,
            place: site?.place ?? siteId,
            days: 5,
          });
        } else {
          const loss = r2(Math.min(num(state.money), 25 + rng() * 45));
          state.money = r2(num(state.money) - loss);
          data.centralBank?.record?.(state, "olaylar", -loss);
          state.stability = clamp(num(state.stability, 50) - 1, 0, 100);
          out.events.push({ kind: "sabotage", rid, name, loss });
        }
        postNews(
          state,
          `s-${rid}`,
          "savas",
          "💥",
          rid,
          newsText("sabotage", name, me),
        );
      } else if (kind === "attack") {
        a.stats.attacks += 1;
        const mil = data.worldMil?.ensure?.(state);
        const lost = mil
          ? Math.round(num(mil.ground) * (0.003 + rng() * 0.005))
          : 0;
        if (mil) {
          mil.ground = Math.max(0, num(mil.ground) - lost);
          mil.active = data.worldMil.totalForces(mil);
          mil.morale = clamp(num(mil.morale) - 2, 0, 100);
        }
        state.stability = clamp(num(state.stability, 50) - 2, 0, 100);
        if (rel) rel.relation = Math.max(0, rel.relation - 10);
        data.markets?.shock?.(state, "attack", {
          countries: [data.war?.isoFor?.(rid), playerIso(state)].filter(
            Boolean,
          ),
        });
        postNews(
          state,
          `a-${rid}`,
          "savas",
          "⚔",
          rid,
          newsText("attack", name, me),
        );
        out.events.push({ kind: "attack", rid, name, lost });
      }
    }
    // Saldırgan oyuncuya karşı dünyada gösteriler.
    const iso = playerIso(state);
    const aggressor = playerWars(state).some((w) => w.attacker.iso === iso);
    if (aggressor && rng() < WORLD_PROTEST) {
      const others = (state.rivals ?? []).filter(
        (r) => r.id !== state.countryId && !atWarWithRival(state, r.id),
      );
      if (others.length) {
        const r = others[Math.floor(rng() * others.length)];
        const rel = relationOf(state, r.id);
        if (rel) rel.relation = Math.max(0, rel.relation - 1);
        a.stats.protests += 1;
        const name = countryName(state, r.id);
        postNews(
          state,
          `w-${r.id}`,
          "siyaset",
          "📣",
          r.id,
          newsText("worldProtest", name, me),
        );
        out.events.push({ kind: "worldProtest", rid: r.id, name });
      }
    }
  }

  // ------------------------------------------------------------ RAKİP SİLAH ALIMI
  function tickRivalArms(state, rng, out) {
    for (const rival of state.rivals ?? []) {
      const rid = rival?.id;
      if (!rid || rid === state.countryId) continue;
      const want = RIVAL_BUY[rival.personality] ?? 0.008;
      if (!(rng() < want)) continue;
      const iso = data.war?.isoFor?.(rid);
      const options = ARMS.filter(
        (m) =>
          !m.restricted?.includes(iso) &&
          m.usdM * PRICE_PER_MUSD * m.batch * 3 <= num(rival.money),
      );
      if (!options.length) continue;
      const model = options[Math.floor(rng() * options.length)];
      const cost = r2(
        model.usdM *
          PRICE_PER_MUSD *
          model.batch *
          (iso === model.supplier ? RIVAL_DOMESTIC_DISCOUNT : 1),
      );
      rival.money = r2(num(rival.money) - cost);
      const wm = iso ? state.worldMil?.countries?.[iso] : null;
      if (wm) {
        if (model.kind === "tank") wm.tanks = num(wm.tanks) + model.batch;
        if (model.kind === "jet") wm.aircraft = num(wm.aircraft) + model.batch;
      }
      const name = countryName(state, rid);
      postNews(
        state,
        `b-${rid}`,
        "savas",
        model.icon,
        rid,
        newsText("rivalBuy", name, "", model.batch, model.name),
      );
      out.rivalBuys.push({ rid, name, model: model.id, n: model.batch, cost });
    }
  }

  // ------------------------------------------------------------ OLAY ZİNCİRLERİ
  function startSanctions(state, war, out) {
    const a = ensure(state);
    const day = num(state.day, 1);
    const enemy = war.defender.countryId;
    const candidates = (state.rivals ?? []).filter(
      (r) => r.id !== state.countryId && r.id !== enemy,
    );
    let by = candidates
      .filter((r) => r.personality === "diplomatic")
      .map((r) => r.id);
    if (!by.length)
      by = candidates
        .sort(
          (x, y) =>
            num(relationOf(state, y.id)?.relation) -
            num(relationOf(state, x.id)?.relation),
        )
        .slice(0, 2)
        .map((r) => r.id);
    const cut = [];
    for (const rid of by) {
      const rel = relationOf(state, rid);
      if (rel?.trade) {
        rel.trade = false;
        cut.push(rid);
      }
      if (rel) rel.relation = Math.max(0, rel.relation - 5);
    }
    const prev = a.sanctions;
    a.sanctions = {
      until: day + CHAIN.sanctionLength,
      by: [...new Set([...(prev?.by ?? []), ...by])],
      cut: [...new Set([...(prev?.cut ?? []), ...cut])],
    };
    a.chain.sanctioned.push(war.id);
    const me = playerName(state);
    for (const rid of by)
      postNews(
        state,
        `y-${rid}`,
        "siyaset",
        "⛔",
        rid,
        newsText("sanctions", countryName(state, rid), me),
      );
    out.events.push({
      kind: "sanctions",
      by: by.map((rid) => countryName(state, rid)),
      days: CHAIN.sanctionLength,
    });
  }

  function endSanctions(state, out) {
    const a = ensure(state);
    if (!a.sanctions || num(state.day) < a.sanctions.until) return;
    // Saldırı savaşı sürüyorsa yaptırım uzar.
    const iso = playerIso(state);
    if (playerWars(state).some((w) => w.attacker.iso === iso)) {
      a.sanctions.until = num(state.day) + 15;
      return;
    }
    for (const rid of a.sanctions.cut) {
      const rel = relationOf(state, rid);
      if (rel && num(rel.relation) >= 30) rel.trade = true;
    }
    out.events.push({
      kind: "sanctionsEnd",
      by: a.sanctions.by.map((rid) => countryName(state, rid)),
    });
    a.sanctions = null;
  }

  function tickChains(state, rng, out) {
    const a = ensure(state);
    const day = num(state.day, 1);
    const iso = playerIso(state);
    for (const war of playerWars(state)) {
      const days = day - num(war.startDay, day);
      const enemyName =
        war.attacker.iso === iso ? war.defender.name : war.attacker.name;
      // Yaptırım: oyuncu saldırgansa ve savaş uzadıysa.
      if (
        war.attacker.iso === iso &&
        days >= CHAIN.sanctionDay &&
        !a.chain.sanctioned.includes(war.id)
      )
        startSanctions(state, war, out);
      // Barış görüşmesi önerisi: cephe tıkandıysa bir kez.
      const front = num(war.front, 50);
      if (
        days >= CHAIN.talksDay &&
        front >= 35 &&
        front <= 65 &&
        !a.chain.talks.includes(war.id)
      ) {
        a.chain.talks.push(war.id);
        const enemyId =
          war.attacker.iso === iso
            ? war.defender.countryId
            : war.attacker.countryId;
        const rel = relationOf(state, enemyId);
        if (rel) rel.relation = clamp(num(rel.relation) + 5, 0, 100);
        out.events.push({ kind: "talks", name: enemyName, warId: war.id });
      }
    }
    // Savaş yorgunluğu protestoları.
    const days = warDays(state);
    if (
      days >= CHAIN.wearyDay &&
      day - a.chain.weary >= CHAIN.wearyEvery &&
      rng() < 0.6
    ) {
      a.chain.weary = day;
      const hit = days >= 60 ? 4 : 3;
      state.stability = clamp(num(state.stability, 50) - hit, 0, 100);
      const mil = data.worldMil?.ensure?.(state);
      if (mil) mil.morale = clamp(num(mil.morale) - 2, 0, 100);
      for (const w of playerWars(state)) {
        const side = w.sides[iso];
        if (side) side.morale = clamp(num(side.morale) - 2, 0, 100);
      }
      out.events.push({ kind: "weary", days, hit });
    }
    // Biten savaşlar: teçhizat ve paralı asker kaybı, esir değişimi.
    for (const war of state.wars ?? []) {
      if (war.phase !== "ended" || a.chain.done.includes(war.id)) continue;
      const side = war.sides?.[iso];
      if (!side) continue;
      a.chain.done.push(war.id);
      if (a.chain.done.length > 40) a.chain.done.shift();
      // Teçhizat kaybı: cephedeki teçhizatın eriyen payı envantere yansır.
      const start = num(side.equipStart);
      const kept = start > 0 ? clamp(num(side.equip) / start, 0, 1) : 1;
      const lostArms = [];
      if (kept < 1) {
        for (const m of ARMS) {
          const have = num(a.arms[m.id]);
          if (!have) continue;
          const lose = Math.min(have, Math.round(have * (1 - kept) * 0.75));
          if (lose > 0) {
            a.arms[m.id] = have - lose;
            if (!a.arms[m.id]) delete a.arms[m.id];
            addCounts(state, m, -lose);
            lostArms.push({ id: m.id, name: m.name, n: lose });
          }
        }
      }
      // Paralı asker kaybı: cephe kuvvetinin eriyen payı.
      const initial = num(side.initial);
      const now = num(side.ground) + num(side.air) + num(side.navy);
      const ratio = initial > 0 ? clamp(now / initial, 0, 1) : 1;
      let mercLost = 0;
      if (a.mercs.count > 0 && ratio < 1) {
        mercLost = Math.min(
          a.mercs.count,
          Math.round(a.mercs.count * (1 - ratio) * 0.75),
        );
        a.mercs.count -= mercLost;
      }
      if (lostArms.length || mercLost)
        out.events.push({ kind: "losses", arms: lostArms, mercs: mercLost });
      // Esir değişimi.
      const released = Object.values(war.powReleased ?? {}).reduce(
        (s, v) => s + num(v),
        0,
      );
      if (war.terms?.powExchange !== false && released > 0) {
        state.stability = clamp(num(state.stability, 50) + 2, 0, 100);
        const mil = data.worldMil?.ensure?.(state);
        if (mil) mil.morale = clamp(num(mil.morale) + 3, 0, 100);
        out.events.push({
          kind: "pow",
          n: Math.round(released),
          name:
            war.attacker.iso === iso ? war.defender.name : war.attacker.name,
        });
      }
    }
  }

  // ------------------------------------------------------------ GÜNLÜK
  function upkeepOf(state) {
    const a = ensure(state);
    let arms = 0;
    for (const m of ARMS)
      arms += num(a.arms[m.id]) * priceOf(state, m) * UPKEEP_RATE;
    return { arms: r2(arms), mercs: mercDaily(a.mercs.count, state) };
  }

  function tickDaily(state, rng) {
    if (!isRecord(state) || state.ended) return null;
    ensure(state);
    const rnd = typeof rng === "function" ? rng : dayRng(state);
    const out = {
      upkeep: 0,
      mercPay: 0,
      events: [],
      rivalBuys: [],
      warDays: 0,
    };
    // Teçhizat bakımı.
    const up = upkeepOf(state).arms;
    if (up > 0) {
      const paid = Math.min(up, Math.max(0, num(state.money)));
      state.money = r2(num(state.money) - paid);
      out.upkeep = r2(paid);
    }
    tickMercs(state, rnd, out);
    const spent = r2(out.upkeep + out.mercPay);
    if (spent > 0) data.centralBank?.record?.(state, "ordu", -spent);
    tickWarEconomy(state, out);
    tickChains(state, rnd, out);
    endSanctions(state, out);
    tickHostile(state, rnd, out);
    tickRivalArms(state, rnd, out);
    return out;
  }

  // ------------------------------------------------------------ GÖRÜNÜM
  function snapshot(state) {
    if (!isRecord(state)) return null;
    const a = ensure(state);
    const up = upkeepOf(state);
    const day = num(state.day, 1);
    return {
      arms: ARMS.map((m) => ({
        id: m.id,
        kind: m.kind,
        icon: m.icon,
        name: m.name,
        kindName: pick(KIND_NAME[m.kind]),
        maker: pick(m.maker),
        ref: pick(m.ref),
        usdM: m.usdM,
        batch: m.batch,
        power: m.power,
        price: priceOf(state, m),
        batchCost: r2(priceOf(state, m) * m.batch),
        upkeep: r2(priceOf(state, m) * UPKEEP_RATE),
        owned: num(a.arms[m.id]),
        domestic: playerIso(state) === m.supplier,
        block: blockOf(state, m),
      })),
      packs: MERC_PACKS.map((p) => ({
        id: p.id,
        size: p.size,
        name: pick(p.name),
        upfront: mercUpfront(p, state),
        daily: mercDaily(p.size, state),
      })),
      mercs: {
        count: a.mercs.count,
        morale: Math.round(a.mercs.morale),
        unpaid: a.mercs.unpaid,
        daily: up.mercs,
      },
      upkeep: up,
      equipPower: equipPower(state),
      equipCap: equipCap(state),
      atWar: atWar(state),
      warDays: warDays(state),
      warInflation: warInflation(state),
      tradeFactor: tradeFactor(state),
      sanctions:
        a.sanctions && day < a.sanctions.until
          ? {
              left: a.sanctions.until - day,
              by: a.sanctions.by.map((rid) => countryName(state, rid)),
            }
          : null,
      stats: { ...a.stats },
    };
  }

  function ultimatumOf(state) {
    const a = isRecord(state?.army) ? state.army : null;
    return a && isRecord(a.ultimatum) ? a.ultimatum : null;
  }

  data.army = {
    ULTIMATUM,
    ultimatumOf,
    ARMS,
    KIND_NAME,
    MERC_PACKS,
    PRICE_PER_MUSD,
    UPKEEP_RATE,
    DOMESTIC_DISCOUNT,
    MERC_UPFRONT_PER_1000,
    MERC_PAY_PER_1000,
    MERC_QUALITY,
    HOSTILE,
    CHAIN,
    normalizeState,
    ensure,
    modelById,
    priceOf,
    blockOf,
    buy,
    hireMercs,
    dismissMercs,
    mercDaily,
    mercUpfront,
    equipPower,
    equipCap,
    EQUIP_CAP_SHARE,
    reinforce,
    atWar,
    warDays,
    warInflation,
    tradeFactor,
    sanctionedBy,
    upkeepOf,
    tickDaily,
    snapshot,
  };
})(globalThis);
