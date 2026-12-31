"use strict";

// 1. AŞAMA — MERKEZ BANKASI
//
// Hazineye giren ve çıkan her birim kaynağına göre deftere yazılır: vergiler
// (KDV, gelir, kurumlar, ÖTV, gümrük, emlak), trafik ve vergi cezaları, dış
// ticaret, para basımı; giderde ordu, savaş, yatırım, araştırma, ithalat,
// afet ve olaylar. Deftere yazılmayan her değişiklik "diğer" satırına düşer,
// böylece toplam her zaman hazinedeki gerçek değişime eşittir.
//
// Para basma: hazineye hemen para girer ama karşılığında
//   - yıllık enflasyon basılan miktarın para tabanına oranıyla yükselir
//     (printBoost, basmayı bırakınca yavaş yavaş söner),
//   - ülke parası diğer paralara göre aynı oranda değer kaybeder (kur),
//   - vergi gelirinin gerçek değeri erir (incomeFactor),
//   - enflasyon yüksek kaldıkça halk huzursuzlanır (istikrar),
//   - ithalat pahalılaşır (importFactor).
// Altın, dolar ve euro rezervi basımın kura etkisini yumuşatır.
//
// Erişim: globalThis.YeniUfuklarData.centralBank
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const LEDGER_DAYS = 30; // aylık görünüm: son 30 gün
  const PRINT_STEPS = [50, 100, 250, 500]; // oyun birimi
  const PRINT_INFLATION = 80; // para tabanının %100'ü basılırsa +80 puan
  const PRINT_BOOST_CAP = 300;
  const PRINT_DECAY = 0.98; // günlük sönme (~34 günde yarıya)
  const MIN_MONEY_BASE = 400;
  const UNREST_THRESHOLD = 15; // bu puanın üstündeki basım enflasyonu huzursuzluk yaratır
  const UNREST_DIVISOR = 300;
  const RESERVE_SHIELD_MAX = 0.5; // rezerv kur kaybını en çok yarıya indirir
  // 0.36.0 — para basma tutarları gelirle büyür (config.price); eskiden
  // 3. yılda 500 birim hazinenin milyonda biriydi.
  const scaled = (state, step) =>
    data.config?.price ? data.config.price(state, step) : step;
  // 0.36.0 — şişen hazine: bir yıllık gelirden fazla para hazinede yatarsa
  // "sıcak para" enflasyonu çıkar (en çok +25 puan). Yatırım yapmak ya da
  // vergiyi indirmek hazineyi eritir (0.75.0 — rezerv almak artık saymaz:
  // rezerv de varlığa girer). Eskiden trilyonlar hazinede hiçbir şey
  // yapmadan bekliyordu.
  const HOARD_DAYS = 365;
  const HOARD_STEP = 5; // her fazladan yıl için +5 puan
  const HOARD_CAP = 25;
  const HOARD_UNREST = 10; // bu puanın üstü halkı huzursuz eder
  // 0.82.0 — Ö21, madde 24: faiz kararı. Oyuncu politika faizini taban
  // üstüne 0–5 puan yükseltebilir. Her puan enflasyonu 1 puan düşürür (etki
  // günde %5 yaklaşır: ~14 günde yarısı, 60 günde %95'i) ve vergi gelirini
  // %3 azaltır (pahalı kredi ekonomiyi yavaşlatır). Enflasyon faizle 0'ın
  // altına inmez. Faiz 30 günde bir değiştirilebilir; meclisten geçmez
  // (merkez bankası kararı). Eskiden enflasyonu düşürmenin tek yolu %25
  // üstünde gelen danışman kartıydı.
  const RATE_MAX = 5;
  const RATE_INFLATION = 1; // puan başına enflasyon düşüşü
  const RATE_INCOME = 0.03; // puan başına vergi geliri kaybı
  const RATE_APPROACH = 0.05; // etkinin hedefe günlük yaklaşma payı
  const RATE_WAIT = 30; // iki karar arası gün

  // Gelir kalemleri (sıra arayüzdeki sıradır)
  const INCOME = [
    "kdv",
    "gelir",
    "kurumlar",
    "tuketim",
    "gumruk",
    "emlak",
    "ithalatVergisi",
    "ihracatVergisi",
    "trafikCezasi",
    "vergiCezasi",
    "yasalar",
    "ticaret",
    "ihracat",
    // Kabine kararlarıyla gelen para (kemer sıkma, vergi, borç, bono)
    "kabine",
    // 0.25.0: ulusal hedef ödülleri
    "hedef",
    // 5. aşama: başka ülkelerden gelen yardım
    "yardim",
    // 3. aşama: işletmedeki madenlerin geliri
    "maden",
    // 0.91.0 — Ö29: bilim kurumunun gelire çevirdiği fazla bilim
    "bilim",
    "basim",
    "rezerv",
    // 0.82.0 — madde 89: olay ve kriz parası. Eskiden yalnız gider
    // listesindeydi; olumlu olay parası "Diğer gelir"e düşüyordu (son 30
    // günde gelirin %3–17'si).
    "olaylar",
    "diger",
  ];
  const EXPENSE = [
    "ordu",
    "savas",
    "yatirim",
    // 0.25.0: mega proje taksitleri, bakan önerileri ve kabine kararları
    // ayrı satır; önceden en büyük gider "Diğer"de kalıyordu.
    "mega",
    "oneri",
    "kabine",
    "arastirma",
    // 3. aşama: sondaj bedeli
    "sondaj",
    // 5. aşama: doğum teşvikleri, yaşlanmanın sosyal güvenlik yükü, yardım
    "tesvik",
    "sosyal",
    // Kabine kararıyla alınan borcun taksitleri
    "borc",
    "yardim",
    "ithalat",
    "yasalar",
    "enflasyon",
    "afet",
    "olaylar",
    // 0.82.0 — madde 89: casus, karşı istihbarat, sabotaj ve din
    // görevlisi. Eskiden sabotaj "Ordu bakımı"na, ötekiler "Diğer gider"e
    // yazılıyordu.
    "casusluk",
    "rezerv",
    "diger",
  ];
  // Vergi gelirinin vergi türlerine dağılımı için gelir ağırlıkları
  // (taxes.js'teki revenue değerleri ile aynı; modül yoksa yedek).
  const TAX_KEYS = {
    kdv: "kdv",
    gelir: "gelir",
    kurumlar: "kurumlar",
    tuketim: "tuketim",
    gumruk: "gumruk",
    emlak: "emlak",
    ithalat: "ithalatVergisi",
    ihracat: "ihracatVergisi",
  };
  // Cezalar vergi gelirine oranla: trafik cezası sabit, vergi cezası
  // ortalama vergi oranı yükseldikçe (kayıt dışılık) artar.
  const TRAFFIC_FINE_SHARE = 0.015;
  const TAX_FINE_BASE = 0.01;

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const num = (value, fallback = 0) =>
    Number.isFinite(value) ? value : fallback;
  const round2 = (value) => Math.round(value * 100) / 100;

  function emptyDay(day) {
    return { day: Number.isInteger(day) ? day : 1, income: {}, expense: {} };
  }

  function cleanBook(book, keys) {
    const out = {};
    if (!isRecord(book)) return out;
    for (const key of keys) {
      const value = Number(book[key]);
      if (Number.isFinite(value) && value > 0) out[key] = round2(value);
    }
    return out;
  }

  function cleanDay(entry, fallbackDay) {
    const day =
      isRecord(entry) && Number.isInteger(entry.day) ? entry.day : fallbackDay;
    return {
      day,
      income: cleanBook(entry?.income, INCOME),
      expense: cleanBook(entry?.expense, EXPENSE),
    };
  }

  function cleanReserves(value) {
    const src = isRecord(value) ? value : {};
    const positive = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
    return {
      gold: positive(Number(src.gold)), // ons
      usd: positive(Number(src.usd)), // oyun birimi (1 birim = 1.000 $)
      eur: positive(Number(src.eur)), // 1.000 € cinsinden
    };
  }

  // Kayıttan/eski kayıttan gelen alanı tamamlar ve temizler.
  function normalizeState(state) {
    if (!isRecord(state)) return null;
    const src = isRecord(state.centralBank) ? state.centralBank : {};
    const day = Number.isInteger(state.day) ? state.day : 1;
    const days = Array.isArray(src.days)
      ? src.days
          .filter((entry) => isRecord(entry) && Number.isInteger(entry.day))
          .slice(-LEDGER_DAYS)
          .map((entry) => cleanDay(entry, day))
      : [];
    state.centralBank = {
      printed: Math.max(0, num(Number(src.printed))),
      printBoost: Math.min(
        PRINT_BOOST_CAP,
        Math.max(0, num(Number(src.printBoost))),
      ),
      unrestCarry: Math.min(0, Math.max(-1, num(Number(src.unrestCarry)))),
      seen: Number.isFinite(src.seen) ? src.seen : num(state.money),
      today: cleanDay(isRecord(src.today) ? src.today : emptyDay(day), day),
      days,
      reserves: cleanReserves(src.reserves),
      // 0.82.0 — Ö21: eski kayıtta faiz 0, etki 0, karar günü yok.
      rate: cleanRate(src.rate),
      rateEffect: Math.min(RATE_MAX, Math.max(0, num(Number(src.rateEffect)))),
      rateDay:
        Number.isInteger(src.rateDay) && src.rateDay >= 0 ? src.rateDay : null,
    };
    return state.centralBank;
  }

  function cleanRate(value) {
    const n = Number(value);
    return Number.isInteger(n) ? Math.min(RATE_MAX, Math.max(0, n)) : 0;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.centralBank) || !isRecord(state.centralBank.today))
      return normalizeState(state);
    return state.centralBank;
  }

  function add(book, key, amount) {
    book[key] = round2((book[key] ?? 0) + amount);
  }

  function put(cb, kind, amount) {
    if (!Number.isFinite(amount) || amount === 0) return;
    if (amount > 0)
      add(cb.today.income, INCOME.includes(kind) ? kind : "diger", amount);
    else
      add(cb.today.expense, EXPENSE.includes(kind) ? kind : "diger", -amount);
  }

  // Deftere yazılmamış hazine değişimini "diğer" satırına alır.
  function reconcile(state) {
    const cb = ensure(state);
    if (!cb) return 0;
    const money = num(state.money);
    const residual = round2(money - cb.seen);
    if (Math.abs(residual) >= 0.01) put(cb, "diger", residual);
    cb.seen = money;
    return residual;
  }

  // Hazine `amount` kadar değişti (çağrıdan önce uygulanmış olmalı).
  function record(state, kind, amount) {
    const cb = ensure(state);
    if (!cb || !Number.isFinite(amount)) return;
    const money = num(state.money);
    const residual = round2(money - cb.seen - amount);
    if (Math.abs(residual) >= 0.01) put(cb, "diger", residual);
    put(cb, kind, amount);
    cb.seen = money;
  }

  // Bir işlemin hazineye etkisini ölçüp deftere yazar.
  // 0.82.0 — madde 89: işlem kendisi deftere yazdıysa (ör. kabine kararı
  // `council.apply` içinde) yalnız yazılmamış kalan fark `kind` satırına
  // gider. Eskiden aynı tutar iki kez yazılıyor, fark "Diğer"de
  // düzeltiliyordu: Hastane −600 "Yatırımlar −600 · Kabine −600 · Diğer gelir
  // +600" görünüyordu.
  function track(state, kind, fn) {
    const before = num(state?.money);
    const seenBefore = state?.centralBank?.seen;
    const result = fn();
    if (!isRecord(state)) return result;
    const cb = state.centralBank;
    if (isRecord(cb) && cb.seen !== seenBefore)
      record(state, kind, round2(num(state.money) - num(cb.seen)));
    else record(state, kind, num(state.money) - before);
    return result;
  }

  // Yeni günün başında: dünü kapatır, son 30 güne ekler.
  function beginDay(state) {
    const cb = ensure(state);
    if (!cb) return;
    reconcile(state);
    const hasData =
      Object.keys(cb.today.income).length ||
      Object.keys(cb.today.expense).length;
    if (hasData) {
      cb.days.push(cb.today);
      if (cb.days.length > LEDGER_DAYS)
        cb.days.splice(0, cb.days.length - LEDGER_DAYS);
    }
    cb.today = emptyDay(state.day);
  }

  // Günlük vergi gelirini vergi türlerine ve cezalara böler.
  function splitTaxIncome(state, amount) {
    const out = {};
    if (!(amount > 0)) return out;
    const taxes = data.taxes;
    const rates = isRecord(state?.taxRates)
      ? state.taxRates
      : (taxes?.defaultRates?.() ?? {});
    const list = Array.isArray(taxes?.TAXES) ? taxes.TAXES : [];
    const avgRate =
      (num(rates.kdv, 20) + num(rates.gelir, 20) + num(rates.kurumlar, 20)) / 3;
    const fineShare =
      TRAFFIC_FINE_SHARE + Math.max(0, TAX_FINE_BASE + (avgRate - 20) * 0.0005);
    const fines = amount * fineShare;
    const taxPart = amount - fines;
    let weightTotal = 0;
    const weights = {};
    for (const tax of list) {
      const key = TAX_KEYS[tax.id];
      if (!key) continue;
      const weight =
        Math.max(0, num(tax.revenue, 1)) * Math.max(0, num(rates[tax.id], 0));
      weights[key] = weight;
      weightTotal += weight;
    }
    if (weightTotal <= 0) {
      out.kdv = round2(taxPart);
    } else {
      for (const [key, weight] of Object.entries(weights))
        if (weight > 0) out[key] = round2((taxPart * weight) / weightTotal);
    }
    const traffic = amount * TRAFFIC_FINE_SHARE;
    out.trafikCezasi = round2(traffic);
    out.vergiCezasi = round2(fines - traffic);
    return out;
  }

  // advanceDay: rates.money hazineye eklendikten sonra çağrılır.
  // `before` eklemeden önceki hazine, `total` günlük net gelir (rates.money),
  // `lawMoney` bunun yasalardan gelen kısmı.
  function recordTaxIncome(state, before, total, lawMoney) {
    const cb = ensure(state);
    if (!cb) return;
    const start = num(before);
    // Önceki deftere yazılmamış değişim
    const residual = round2(start - cb.seen);
    if (Math.abs(residual) >= 0.01) put(cb, "diger", residual);
    const law = num(lawMoney);
    const tax = num(total) - law;
    let written = 0;
    if (tax > 0) {
      for (const [key, value] of Object.entries(splitTaxIncome(state, tax))) {
        put(cb, key, value);
        written += value;
      }
    } else if (tax < 0) {
      put(cb, "diger", tax);
      written += tax;
    }
    put(cb, "yasalar", law);
    written += law;
    cb.seen = round2(start + written);
    // Hazine tabana vurduysa fark "diğer" satırında düzelir.
    reconcile(state);
  }

  // ---- Para basma ----------------------------------------------------------
  function printBoost(state) {
    const value = Number(state?.centralBank?.printBoost);
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  }

  // Son günlerin ortalama vergi geliri (para tabanı tahmini için).
  function averageDailyTax(state) {
    const days = Array.isArray(state?.centralBank?.days)
      ? state.centralBank.days
      : [];
    if (!days.length) return 60;
    let total = 0;
    for (const entry of days) {
      for (const key of Object.values(TAX_KEYS))
        total += num(entry.income?.[key]);
    }
    return Math.max(10, total / days.length);
  }

  // Para tabanı: hazine + rezervler + bir aylık vergi geliri. Rezerve
  // çevrilen para tabandan çıkmaz (yalnız biçim değiştirir).
  function moneyBase(state) {
    return Math.max(
      MIN_MONEY_BASE,
      num(state?.money) + reserveValue(state) + averageDailyTax(state) * 30,
    );
  }

  function reserveValue(state) {
    const cb = state?.centralBank;
    if (!isRecord(cb?.reserves)) return 0;
    const markets = data.markets;
    const gold = num(markets?.price?.(state, "gold"), 0);
    const eurusd = num(markets?.price?.(state, "eurusd"), 1);
    const unitUsd = data.currency?.UNIT_USD ?? 1000;
    return (
      (cb.reserves.gold * gold) / unitUsd +
      cb.reserves.usd +
      cb.reserves.eur * eurusd
    );
  }

  // Rezervin para tabanına oranı kadar kur kaybı yumuşar (en çok yarı).
  function reserveShield(state) {
    const ratio = reserveValue(state) / moneyBase(state);
    return Math.min(RESERVE_SHIELD_MAX, Math.max(0, ratio * 0.5));
  }

  // Basmadan önce etkisini tahmin eder (arayüz önizlemesi).
  function previewPrint(state, amount) {
    const units = Math.max(0, num(scaled(state, Number(amount))));
    const base = moneyBase(state);
    const ratio = units / base;
    const boost = Math.min(
      PRINT_BOOST_CAP - printBoost(state),
      ratio * PRINT_INFLATION,
    );
    const depreciation = ratio * (1 - reserveShield(state));
    return {
      amount: units,
      ratio,
      inflationRise: Math.max(0, boost),
      depreciation,
      stabilityHit: ratio > 0.3 ? 1 : 0,
    };
  }

  function print(state, amount) {
    if (!isRecord(state) || state.ended) return { ok: false, error: "ended" };
    const step = Number(amount);
    if (!PRINT_STEPS.includes(step)) return { ok: false, error: "amount" };
    const units = scaled(state, step);
    const cb = ensure(state);
    // 0.52.0 — önizleme tutarı kendisi ölçekler; ona ölçeklenmiş tutarı
    // vermek etkiyi bir kez daha büyütüyordu (geç oyunda onlarca kat).
    const effect = previewPrint(state, step);
    const cap = data.SANITIZE?.MONEY_CAP ?? 1e15;
    const before = num(state.money);
    state.money = Math.min(cap, before + units);
    record(state, "basim", state.money - before);
    cb.printed = round2(cb.printed + units);
    cb.printBoost = Math.min(
      PRINT_BOOST_CAP,
      cb.printBoost + effect.inflationRise,
    );
    // Kur ve fiyat seviyesi hemen tepki verir.
    data.currency?.normalizeState?.(state);
    if (isRecord(state.currency)) {
      state.currency.fxDrift =
        num(state.currency.fxDrift, 1) * (1 + effect.depreciation);
      state.currency.priceLevel =
        num(state.currency.priceLevel, 1) * (1 + effect.ratio * 0.5);
      data.currency?.clampLevels?.(state);
    }
    if (effect.stabilityHit && Number.isFinite(state.stability))
      state.stability = Math.max(0, state.stability - effect.stabilityHit);
    return { ok: true, ...effect, units };
  }

  // 0.0.0-a25 — Ö22: basım onayı için önce/sonra tablosu. Basım gerçek
  // durumun sığ bir kopyasında (hazine, merkez bankası defteri, kur kaydı,
  // istikrar) aynı `print` ile denenir; sonuç oyuncunun göreceği değerlerdir
  // (sıcak para ve kur kaybı dâhil). Gerçek durum değişmez.
  function snapshotFor(state) {
    return {
      money: num(state.money),
      inflation: num(data.currency?.inflationOf?.(state)),
      usdRate: num(data.currency?.usdRate?.(state), 1),
      stability: num(state.stability),
    };
  }

  function printOutlook(state, amount) {
    if (!isRecord(state) || state.ended) return null;
    if (!PRINT_STEPS.includes(Number(amount))) return null;
    const cb = ensure(state);
    if (!cb) return null;
    const trial = {
      ...state,
      centralBank: {
        ...cb,
        reserves: { ...cb.reserves },
        today: {
          ...cb.today,
          income: { ...cb.today.income },
          expense: { ...cb.today.expense },
        },
      },
      currency: isRecord(state.currency) ? { ...state.currency } : undefined,
    };
    const result = print(trial, Number(amount));
    if (!result.ok) return null;
    return {
      units: result.units,
      before: snapshotFor(state),
      after: snapshotFor(trial),
      trial,
    };
  }

  // Hazinenin kaç günlük gelire denk geldiği (gelir config.costScale ile
  // tahmin edilir: 60 birim/gün tabanı).
  // 0.75.0 — rezervler de sayılır (wealth): hazineyi dolara park etmek
  // sıcak parayı sıfırlıyordu.
  function hoardDays(state) {
    const scale = Number(data.config?.costScale?.(state)) || 1;
    const income = Math.max(60, scale * 60);
    return wealth(state) / income;
  }

  function hoardInflation(state) {
    if (!isRecord(state) || (Number(state.day) || 1) < 180) return 0;
    const extra = hoardDays(state) / HOARD_DAYS - 1;
    if (extra <= 0) return 0;
    return round2(Math.min(HOARD_CAP, extra * HOARD_STEP));
  }

  // ---- Faiz kararı (Ö21) ---------------------------------------------------
  function rateOf(state) {
    return cleanRate(state?.centralBank?.rate);
  }

  // Faizin o anki enflasyon etkisi (puan, ≥ 0; enflasyondan düşülür).
  function rateInflation(state) {
    const v = Number(state?.centralBank?.rateEffect);
    return Number.isFinite(v)
      ? Math.min(RATE_MAX, Math.max(0, v)) * RATE_INFLATION
      : 0;
  }

  // Faizin vergi gelirine çarpanı (1 = taban faiz).
  function rateIncomeFactor(state) {
    return 1 - rateOf(state) * RATE_INCOME;
  }

  // Sonraki faiz kararına kalan gün (0 = şimdi değiştirilebilir).
  function rateWaitDays(state) {
    const last = state?.centralBank?.rateDay;
    if (!Number.isInteger(last)) return 0;
    return Math.max(0, last + RATE_WAIT - (Number(state?.day) || 0));
  }

  // Seçilen faizin önizlemesi: tam etki, gelir kaybı payı, bekleme.
  function previewRate(state, value) {
    const rate = cleanRate(value);
    const current = rateOf(state);
    return {
      rate,
      current,
      inflation: rate * RATE_INFLATION,
      effectNow: Math.round(rateInflation(state) * 10) / 10,
      incomeShare: rate * RATE_INCOME,
      incomeChange: (rate - current) * RATE_INCOME,
      wait: rateWaitDays(state),
      changed: rate !== current,
    };
  }

  function setRate(state, value) {
    if (!isRecord(state) || state.ended) return { ok: false, error: "ended" };
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0 || n > RATE_MAX)
      return { ok: false, error: "rate" };
    const cb = ensure(state);
    const from = cleanRate(cb.rate);
    if (n === from) return { ok: false, error: "same" };
    const wait = rateWaitDays(state);
    if (wait > 0) return { ok: false, error: "wait", wait };
    cb.rate = n;
    cb.rateDay = Number.isInteger(state.day) ? state.day : 0;
    return { ok: true, from, rate: n };
  }

  // Basım enflasyonu sönerken halkı huzursuz eder; günlük çağrılır.
  function tickDaily(state) {
    const cb = ensure(state);
    if (!cb) return { stability: 0 };
    // Faiz etkisi seçilen faize yavaşça yaklaşır (iki yönde de).
    const target = cleanRate(cb.rate);
    const gap = target - num(cb.rateEffect);
    cb.rateEffect =
      Math.abs(gap) < 0.01
        ? target
        : Math.round((num(cb.rateEffect) + gap * RATE_APPROACH) * 1e4) / 1e4;
    let stability = 0;
    const excess =
      Math.max(0, cb.printBoost - UNREST_THRESHOLD) +
      Math.max(0, hoardInflation(state) - HOARD_UNREST) * 2;
    if (excess > 0) {
      cb.unrestCarry -= excess / UNREST_DIVISOR;
      while (cb.unrestCarry <= -1) {
        cb.unrestCarry += 1;
        stability -= 1;
      }
    } else {
      cb.unrestCarry = 0;
    }
    if (stability && Number.isFinite(state.stability))
      state.stability = Math.max(0, state.stability + stability);
    cb.printBoost = round2(cb.printBoost * PRINT_DECAY);
    if (cb.printBoost < 0.05) cb.printBoost = 0;
    return { stability };
  }

  // Vergi gelirinin gerçek değeri basım enflasyonuyla erir; yüksek faiz
  // (Ö21) geliri puan başına %3 azaltır.
  function incomeFactor(state) {
    return (
      rateIncomeFactor(state) /
      (1 + (printBoost(state) + hoardInflation(state)) / 200)
    );
  }

  // Değer kaybeden para ithalatı pahalılaştırır.
  function importFactor(state) {
    return 1 + printBoost(state) / 200;
  }

  // ---- Rezervler -----------------------------------------------------------
  const RESERVE_SPREAD = 0.01; // alış-satış farkı
  const RESERVE_ASSETS = ["gold", "usd", "eur"];
  // 0.75.0 — zorunlu satışta önce dolar, sonra euro, en son altın.
  const LIQUIDATE_ORDER = ["usd", "eur", "gold"];
  // 0.75.0 — rezerv tutar seçicisinin ek seçenekleri (Ö46): "Hepsi",
  // "%50" ve "30 günlük gelir". Para basma yalnız PRINT_STEPS'i kabul eder.
  const RESERVE_CHOICES = ["all", "half", "income30"];
  const RESERVE_INCOME_DAYS = 30;

  // Bir varlığın 1 birimi kaç oyun birimi (orta fiyat).
  function unitPrice(state, asset) {
    const unitUsd = data.currency?.UNIT_USD ?? 1000;
    if (asset === "gold")
      return num(data.markets?.price?.(state, "gold"), 3700) / unitUsd;
    if (asset === "eur")
      return num(data.markets?.price?.(state, "eurusd"), 1.08);
    return 1;
  }

  // Rezervin bugün satılınca hazineye getireceği tutar (alış-satış farkı
  // düşülmüş). asset verilmezse bütün rezervler.
  function saleValue(state, asset) {
    const cb = state?.centralBank;
    if (!isRecord(cb?.reserves)) return 0;
    const list = asset ? [asset] : RESERVE_ASSETS;
    let total = 0;
    for (const a of list) {
      const qty = num(cb.reserves[a]);
      if (qty > 0) total += qty * unitPrice(state, a) * (1 - RESERVE_SPREAD);
    }
    return total;
  }

  // 0.75.0 — madde 77 / V14: hazinenin payıyla fiyatlanan bedellerin
  // (mega proje, zirve, bakan önerisi, krizin yüzdeli kaybı) ve sıcak
  // paranın baktığı "varlık": hazine + rezervlerin satış değeri. Hazineyi
  // rezerve park edip bedelleri ~60 kat düşürmek böylece işe yaramaz.
  function wealth(state) {
    return Math.max(0, num(state?.money)) + saleValue(state);
  }

  // Hazine yetmeyince rezervden satarak en çok `units` toplar (önce dolar,
  // sonra euro, en son altın). Toplanan tutar hazineye girer ve deftere
  // "rezerv" geliri olarak yazılır; dönen değer toplanan tutardır.
  function liquidate(state, units) {
    let need = num(units);
    if (!isRecord(state) || !(need > 0)) return 0;
    const cb = state.centralBank;
    if (!isRecord(cb?.reserves)) return 0;
    let raised = 0;
    for (const asset of LIQUIDATE_ORDER) {
      if (need <= 0.005) break;
      if (!(num(cb.reserves[asset]) > 0)) continue;
      const res = tradeReserve(state, asset, -need);
      if (!res.ok) continue;
      const got = -num(res.units);
      raised += got;
      need -= got;
    }
    return raised;
  }

  // Tutar seçicinin değerini işlem tutarına çevirir. direction 1 = al,
  // −1 = sat; dönen değer tradeReserve'e verilecek işaretli tutardır.
  // Sayısal seçim (50/100/250/500) eskisi gibi price() ile ölçeklenir.
  function reserveTradeUnits(state, asset, direction, choice) {
    const dir = direction < 0 ? -1 : 1;
    const have =
      dir > 0 ? Math.max(0, num(state?.money)) : saleValue(state, asset);
    let units;
    if (choice === "all") units = have;
    else if (choice === "half") units = have / 2;
    else if (choice === "income30")
      units = Math.min(have, scaled(state, 60 * RESERVE_INCOME_DAYS));
    else units = scaled(state, Number(choice));
    units = num(units);
    return units > 0 ? dir * units : 0;
  }

  // `units` oyun birimi karşılığı varlık alır (negatifse satar).
  function tradeReserve(state, asset, units) {
    if (!isRecord(state) || state.ended) return { ok: false, error: "ended" };
    if (!RESERVE_ASSETS.includes(asset)) return { ok: false, error: "asset" };
    const amount = Number(units);
    if (!Number.isFinite(amount) || amount === 0)
      return { ok: false, error: "amount" };
    const cb = ensure(state);
    // 1 ons altın ya da 1.000 € / $ kaç oyun birimi
    const priceUnits = unitPrice(state, asset);
    if (amount > 0) {
      if (num(state.money) < amount) return { ok: false, error: "money" };
      const qty = amount / (priceUnits * (1 + RESERVE_SPREAD));
      state.money -= amount;
      cb.reserves[asset] = cb.reserves[asset] + qty;
      record(state, "rezerv", -amount);
      return { ok: true, asset, qty, units: amount };
    }
    const wanted = -amount;
    const maxUnits = cb.reserves[asset] * priceUnits * (1 - RESERVE_SPREAD);
    const units2 = Math.min(wanted, maxUnits);
    if (!(units2 > 0)) return { ok: false, error: "reserve" };
    const qty = units2 / (priceUnits * (1 - RESERVE_SPREAD));
    cb.reserves[asset] = Math.max(0, cb.reserves[asset] - qty);
    const cap = data.SANITIZE?.MONEY_CAP ?? 1e15;
    const before = num(state.money);
    state.money = Math.min(cap, before + units2);
    record(state, "rezerv", state.money - before);
    return { ok: true, asset, qty: -qty, units: -units2 };
  }

  // ---- Arayüz özeti --------------------------------------------------------
  function sumBooks(entries) {
    const income = {};
    const expense = {};
    for (const entry of entries) {
      for (const [k, v] of Object.entries(entry.income ?? {}))
        income[k] = round2((income[k] ?? 0) + v);
      for (const [k, v] of Object.entries(entry.expense ?? {}))
        expense[k] = round2((expense[k] ?? 0) + v);
    }
    const total = (book) =>
      round2(Object.values(book).reduce((a, b) => a + b, 0));
    return {
      income,
      expense,
      totalIncome: total(income),
      totalExpense: total(expense),
    };
  }

  // Arayüz için: bugünün defteri (henüz yazılmamış değişim "diğer"e
  // eklenmiş kopya) ve bugün dahil son 30 gün. Durumu değiştirmez.
  function summary(state) {
    const cb = state?.centralBank;
    if (!isRecord(cb) || !isRecord(cb.today)) return null;
    const today = {
      day: cb.today.day,
      income: { ...cb.today.income },
      expense: { ...cb.today.expense },
    };
    const residual = round2(num(state.money) - num(cb.seen));
    if (residual > 0)
      today.income.diger = round2((today.income.diger ?? 0) + residual);
    else if (residual < 0)
      today.expense.diger = round2((today.expense.diger ?? 0) - residual);
    const daily = sumBooks([today]);
    const window = [...cb.days, today].slice(-LEDGER_DAYS);
    const monthly = sumBooks(window);
    return {
      day: today.day,
      daily: { ...daily, net: round2(daily.totalIncome - daily.totalExpense) },
      monthly: {
        ...monthly,
        net: round2(monthly.totalIncome - monthly.totalExpense),
        days: window.length,
      },
      printed: cb.printed,
      printBoost: cb.printBoost,
      reserves: { ...cb.reserves },
      reserveValue: reserveValue(state),
      // 0.82.0 — madde 24: sıcak para Ekonomi sekmesinde yazar.
      hoardDays: Math.floor(hoardDays(state)),
      hoardInflation: hoardInflation(state),
      rate: rateOf(state),
      rateEffect: Math.round(rateInflation(state) * 100) / 100,
    };
  }

  // 0.22.0 — üst çubuk için her gün kendiliğinden işleyen kalemler
  // (vergi dışında): dış ticaret, maden, ordu bakımı, savaş, ithalat,
  // sosyal yük, teşvik, borç taksiti ve enflasyon erimesi. Son 7 günün
  // ortalaması; tek seferlik kalemler (afet, olay, yatırım…) sayılmaz.
  const RECURRING_INCOME = ["ticaret", "ihracat", "maden"];
  const RECURRING_EXPENSE = [
    "ordu",
    "savas",
    "ithalat",
    "sosyal",
    "tesvik",
    "borc",
    "enflasyon",
  ];
  const RECURRING_DAYS = 7;
  function recurringDaily(state) {
    const cb = state?.centralBank;
    if (!isRecord(cb)) return 0;
    const window = [...(Array.isArray(cb.days) ? cb.days : []), cb.today]
      .filter((d) => isRecord(d) && isRecord(d.income) && isRecord(d.expense))
      .slice(-RECURRING_DAYS);
    if (!window.length) return 0;
    let total = 0;
    for (const d of window) {
      for (const k of RECURRING_INCOME) total += num(d.income[k]);
      for (const k of RECURRING_EXPENSE) total -= num(d.expense[k]);
    }
    return round2(total / window.length);
  }

  // 0.85.0 — madde 85 (V15): düşük hazine uyarıları günlük gidere göre.
  // Günlük gider: defterin son 30 gününün ortalama toplam gideri (rezerv
  // alımı varlık değişimi olduğu için sayılmaz). Eskiden uyarılar ham 100
  // birime bakıyordu: geç oyunda hazine bir günlük giderin altına inse de
  // iflas sayacından önce hiçbir uyarı gelmiyordu.
  const LOW_TREASURY_DAYS = 3;
  function dailyExpense(state) {
    const cb = state?.centralBank;
    if (!isRecord(cb) || !Array.isArray(cb.days)) return 0;
    const window = cb.days
      .filter((d) => isRecord(d) && isRecord(d.expense))
      .slice(-LEDGER_DAYS);
    if (!window.length) return 0;
    let total = 0;
    for (const d of window)
      for (const [k, v] of Object.entries(d.expense))
        if (k !== "rezerv") total += num(v);
    return round2(total / window.length);
  }
  // Hazine bu çizginin altındaysa "hazine azaldı" sayılır. floor eski ham
  // eşiktir (oyun başı aynı kalır).
  function lowTreasuryLine(state, floor = 100) {
    return Math.max(num(floor, 100), LOW_TREASURY_DAYS * dailyExpense(state));
  }

  data.centralBank = {
    RATE_MAX,
    RATE_INFLATION,
    RATE_INCOME,
    RATE_WAIT,
    rateOf,
    rateInflation,
    rateIncomeFactor,
    rateWaitDays,
    previewRate,
    setRate,
    dailyExpense,
    lowTreasuryLine,
    LOW_TREASURY_DAYS,
    hoardDays,
    hoardInflation,
    HOARD_DAYS,
    HOARD_CAP,
    recurringDaily,
    LEDGER_DAYS,
    PRINT_STEPS,
    PRINT_INFLATION,
    PRINT_DECAY,
    INCOME,
    EXPENSE,
    RESERVE_ASSETS,
    normalizeState,
    ensure,
    record,
    track,
    reconcile,
    beginDay,
    splitTaxIncome,
    recordTaxIncome,
    printBoost,
    moneyBase,
    previewPrint,
    print,
    printOutlook,
    tickDaily,
    incomeFactor,
    importFactor,
    reserveValue,
    reserveShield,
    tradeReserve,
    RESERVE_CHOICES,
    saleValue,
    wealth,
    liquidate,
    reserveTradeUnits,
    summary,
  };
})(globalThis);
