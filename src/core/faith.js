"use strict";

// FAZ C7 — Din / Kültür ve din görevlisi gönderimi.
//
// - Oyuncunun din + kültür profili (gerçek dünya verisinden).
// - Din görevlisi havuzu (aday havuzu desenine benzer) — OYUNCU SEÇER.
// - Gönderim yalnız oyuncunun AÇIK ONAYI ile yapılır.
// - UYUMLULUK ŞARTI: hedef ülkenin din dağılımı ile görevlinin dini
//   uyumlu değilse gönderim yapılamaz (düşük uyum = engel).

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const t = (key) => (data.i18n ? data.i18n.t(key) : key);

  const POOL_SIZE = 5;
  const SEND_COST = 120;
  // 0.36.0 — görevli bedeli gelirle büyür (config.price).
  const priced = (state, base) =>
    data.config?.price ? data.config.price(state, base) : base;
  // 0.0.0-a18 — aynı ülkeye 60 günde bir (eskiden 30). İlişki kazancı
  // uygunluğun 1/16'sı (1–6); aynı ülkeye son 365 günde n görevli gittiyse
  // kazanç 1/(n + 1)'ine iner. 1.100 günde görevlilerden toplam ilişki
  // katkısı +150'yi geçmez (V16); eskiden +640–950 ile ilişkiyi tavana
  // taşıyan ikinci pompaydı.
  const COOLDOWN_DAYS = 60;
  const GAIN_DIVISOR = 16;
  const GAIN_MAX = 6;
  const REPEAT_WINDOW = 365;
  const MIN_SUITABILITY = 35; // uygunluk şartı: eşik
  // 0.0.0-a18 — kültürel uyum 65 ve üstündeyken ayda +1 istikrar (Ö52).
  const HARMONY_BONUS_AT = 65;
  const HARMONY_BONUS_EVERY = 30;
  const HARMONY_BONUS = 1;
  // 0.0.0-a18 — havuz oyunun tohumuyla kurulur, her yıl iki aday değişir.
  const POOL_YEAR_DAYS = 365;
  const POOL_SWAP = 2;
  const TOLERANCE_START = 50;
  const HARMONY_START = 50;
  const HARMONY_REGRESS = 0.15; // günlük geri dönüş
  const TOLERANCE_STEP = 0.08;

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const r0 = (n) => Math.round(n);
  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);

  // Oynanabilir6 ülkenin kültürel etiketi (gerçek dünya verisiyle tutarlı).
  const CULTURE_BY_COUNTRY = {
    turkiye: "Anadolu / Türk kültürü",
    abd: "Kuzey Amerika kültürü",
    almanya: "Orta Avrupa kültürü",
    hindistan: "Güney Asya kültürü",
    japonya: "Doğu Asya kültürü",
    brezilya: "Latin Amerika kültürü",
  };

  // 0.24.0 — görevli adı dinine uyar (eskiden ad ve din ayrı ayrı rastgele
  // seçiliyordu: "Rabbi Eliyahu · Hristiyan", "Peder Andreas · İslam").
  const CLERICS_BY_RELIGION = {
    İslam: ["İmam Yusuf", "Hoca Selim", "Molla Kerim", "Hafız Ömer"],
    Hristiyan: ["Peder Andreas", "Peder Marko", "Vaiz Helena", "Rahip Thomas"],
    Yahudi: ["Rabbi Eliyahu", "Haham Miriam", "Rabbi David"],
    Hindu: ["Pandit Raghav", "Swami Anand", "Pandit Meera"],
    Budizm: ["Keşiş Tenzin", "Keşiş Ananda", "Rahibe Sumi"],
    Diğer: ["Bilge Arin", "Danışman Lea", "Bilge Taro"],
  };
  function namesFor(religion) {
    return CLERICS_BY_RELIGION[religion] ?? CLERICS_BY_RELIGION.Diğer;
  }

  function nameFor(religion, used, rng) {
    const list = namesFor(religion);
    const start = Math.floor(rng() * list.length);
    for (let i = 0; i < list.length; i += 1) {
      const name = list[(start + i) % list.length];
      if (!used.has(name)) return name;
    }
    return null;
  }

  const RELIGIONS = [
    "İslam",
    "Hristiyan",
    "Yahudi",
    "Hindu",
    "Budizm",
    "Diğer",
  ];

  function countryName(id) {
    return (
      data.countries?.find((c) => c.id === id)?.shortName ??
      data.world?.COUNTRIES?.find((c) => c.id === id)?.shortName ??
      id
    );
  }

  function isoOf(countryId) {
    if (!countryId) return null;
    if (data.war?.isoFor) return data.war.isoFor(countryId);
    return /^[A-Z]{3}$/.test(countryId) ? countryId : null;
  }

  // ---- Profil ---------------------------------------------------------------

  function worldCountry(countryId) {
    const iso = isoOf(countryId);
    if (!iso) return null;
    return data.world?.COUNTRIES?.find((c) => c.id === iso) || null;
  }

  // Oyuncunun din dağılımı (gerçek dünya verisi).
  function religionOf(countryId) {
    const c = worldCountry(countryId);
    if (!c || !isRecord(c.religion)) return null;
    const entries = Object.entries(c.religion).filter(
      ([, v]) => Number.isFinite(v) && v > 0,
    );
    if (!entries.length) return null;
    entries.sort((a, b) => b[1] - a[1]);
    return {
      dominant: entries[0][0],
      share: entries[0][1],
      distribution: Object.fromEntries(entries),
    };
  }

  function profile(state) {
    if (!state) return null;
    const faith = ensure(state);
    const rel = religionOf(state.countryId);
    return {
      religion: faith.religion,
      culture: faith.culture,
      tolerance: faith.tolerance,
      harmony: faith.harmony,
      distribution: rel ? rel.distribution : {},
      dominantShare: rel ? rel.share : 0,
      envoyDay: faith.envoyDay,
      sentCount: faith.sentCount,
    };
  }

  // ---- Havuzu ---------------------------------------------------------------

  // Tohumlu sayı üreteci (kayıtta yalnız tohum saklanır).
  function seededRng(seed) {
    let x = Number(seed) >>> 0;
    return () => {
      x = (x * 1664525 + 1013904223) >>> 0;
      return x / 4294967296;
    };
  }
  function yearRng(seed, year) {
    return seededRng((Number(seed) ^ Math.imul(year + 1, 0x9e3779b1)) >>> 0);
  }

  // Hedeflerin (diplomasi listesindeki ülkelerin) baskın dinleri.
  function targetDominants(state) {
    const out = [];
    for (const d of Array.isArray(state?.diplomacy) ? state.diplomacy : []) {
      const dom = religionOf(d?.countryId)?.dominant;
      if (dom && !out.includes(dom)) out.push(dom);
    }
    return out;
  }

  // Havuzun kapsaması gereken dinler: oyuncunun baskın dini ve her hedefin
  // baskın dini (0.0.0-a18: eskiden Japonya'nın Şinto'su hiç yoktu).
  function requiredReligions(state) {
    const own = religionOf(state?.countryId)?.dominant ?? "Diğer";
    const list = [own];
    for (const r of targetDominants(state)) if (!list.includes(r)) list.push(r);
    return list;
  }

  // Seçilebilecek öteki dinler: hedeflerde en az %1 topluluğu olanlar,
  // sonra genel liste.
  function optionalReligions(state) {
    const out = [];
    for (const d of Array.isArray(state?.diplomacy) ? state.diplomacy : []) {
      const dist = religionOf(d?.countryId)?.distribution ?? {};
      for (const [r, v] of Object.entries(dist))
        if (v >= 1 && RELIGIONS.includes(r) && !out.includes(r)) out.push(r);
    }
    for (const r of RELIGIONS) if (!out.includes(r)) out.push(r);
    return out;
  }

  function makeCleric(religion, own, used, rng, id) {
    const name = nameFor(religion, used, rng);
    if (!name) return null;
    used.add(name);
    return {
      id,
      name,
      religion,
      skill: religion === own ? r0(55 + rng() * 40) : r0(40 + rng() * 50),
      cost: SEND_COST,
    };
  }

  function generatePool(state, rng = Math.random) {
    const own = religionOf(state.countryId)?.dominant ?? "Diğer";
    const pool = [];
    const used = new Set();
    const add = (religion) => {
      if (pool.length >= POOL_SIZE) return;
      const c = makeCleric(
        religion,
        own,
        used,
        rng,
        `cleric-${pool.length + 1}`,
      );
      if (c) pool.push(c);
    };
    // Çoğunluk dininden görevli (yerel kökenli), sonra her hedefin baskın
    // dininden biri; yer kalırsa çoğunluk dininden ikincisi.
    const required = requiredReligions(state);
    for (const religion of required) add(religion);
    add(own);
    // Kalan yerler: öteki dinlerden TEKRARSIZ, karışık sırayla.
    const rest = optionalReligions(state).filter(
      (r) => !pool.some((e) => e.religion === r),
    );
    for (let i = rest.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    for (const religion of rest) add(religion);
    // İlk iki aday çoğunluk dininden olsun (eski düzen: yerel köken önde).
    return pool
      .sort((a, b) => (b.religion === own) - (a.religion === own))
      .map((e, i) => ({ ...e, id: `cleric-${i + 1}` }));
  }

  // Yıl dönümünde havuzdan iki aday ayrılır, yerine iki yeni aday gelir.
  // Kapsanması gereken bir dinin tek temsilcisi giderse yeni aday aynı
  // dinden olur. Dönen: katılanların adları (değişmediyse boş).
  function refreshPool(state, year) {
    const f = state.faith;
    if (!Array.isArray(f.pool) || !f.pool.length) return [];
    const rng = yearRng(f.seed, year);
    const own = religionOf(state.countryId)?.dominant ?? "Diğer";
    const required = requiredReligions(state);
    const optional = optionalReligions(state);
    const slots = f.pool.map((_, i) => i);
    const picked = [];
    while (picked.length < Math.min(POOL_SWAP, slots.length)) {
      const k = Math.floor(rng() * slots.length);
      picked.push(slots.splice(k, 1)[0]);
    }
    const joined = [];
    for (const index of picked) {
      const leaving = f.pool[index];
      const others = f.pool.filter((_, i) => i !== index);
      const mustKeep =
        required.includes(leaving.religion) &&
        !others.some((e) => e.religion === leaving.religion);
      const religion = mustKeep
        ? leaving.religion
        : optional[Math.floor(rng() * optional.length)];
      const used = new Set(f.pool.map((e) => e.name));
      const id = `cleric-y${year}-${index + 1}`;
      const fresh =
        makeCleric(religion, own, used, rng, id) ??
        makeCleric(leaving.religion, own, used, rng, id);
      if (!fresh) continue;
      f.pool[index] = fresh;
      joined.push(fresh.name);
    }
    return joined;
  }

  function yearOf(day) {
    return Math.max(0, Math.floor(((Number(day) || 1) - 1) / POOL_YEAR_DAYS));
  }

  function ensure(state) {
    if (!state) return null;
    if (!isRecord(state.faith)) state.faith = {};
    const f = state.faith;
    const rel = religionOf(state.countryId);
    if (typeof f.religion !== "string" || !f.religion)
      f.religion = rel ? rel.dominant : "Diğer";
    if (typeof f.culture !== "string" || !f.culture)
      f.culture =
        CULTURE_BY_COUNTRY[state.countryId] ||
        worldCountry(state.countryId)?.region ||
        "Yerel kültür";
    if (!Number.isFinite(f.tolerance)) f.tolerance = TOLERANCE_START;
    if (!Number.isFinite(f.harmony)) f.harmony = HARMONY_START;
    // 0.0.0-a18 — havuz oyunun tohumuyla kurulur (eskiden her oyunda aynı
    // sabit tohum: aynı beş görevli). Eski kayıtta tohum yoksa yeni tohum
    // alınır ama mevcut havuz korunur; ilk yıl dönümünde yenilenir.
    if (!Number.isInteger(f.seed) || f.seed < 0)
      f.seed = Math.floor(Math.random() * 4294967296) >>> 0;
    if (!Array.isArray(f.pool) || !f.pool.length)
      f.pool = generatePool(state, seededRng(f.seed));
    if (!Number.isInteger(f.poolYear)) f.poolYear = yearOf(state.day);
    if (!Number.isFinite(f.envoyDay)) f.envoyDay = 0;
    if (!Number.isFinite(f.sentCount)) f.sentCount = 0;
    if (!isRecord(f.sentLog)) f.sentLog = {};
    if (!isRecord(f.sentDays)) {
      // Eski kayıt: yalnız son gönderim günü biliniyor.
      f.sentDays = {};
      for (const [k, v] of Object.entries(f.sentLog))
        if (Number.isFinite(v) && v > 0) f.sentDays[k] = [v];
    }
    f.tolerance = clamp(f.tolerance, 0, 100);
    f.harmony = clamp(f.harmony, 0, 100);
    return f;
  }

  // ---- Uygunluk (UYUMLULUK ŞARTI) ------------------------------------------

  //0-100: hedefin din dağılımıyla görevlinin dini uyumu, beceri ve hoşgörü.
  function suitability(state, envoyId, countryId) {
    const faith = ensure(state);
    const envoy = faith?.pool?.find((e) => e.id === envoyId);
    if (!envoy) return { ok: false, score: 0, error: "no-envoy" };

    const target = worldCountry(countryId);
    const dist = target && isRecord(target.religion) ? target.religion : null;
    // Hedefin o dini taşıma oranı (%60+ tam uyum sayılır).
    const share = dist ? Number(dist[envoy.religion]) || 0 : 0;
    const match = clamp(share / 60, 0, 1);
    const skill = clamp((Number(envoy.skill) || 0) / 100, 0, 1);
    const tolerance = clamp((Number(faith.tolerance) || 0) / 100, 0, 1);

    const score = r0(100 * (0.4 * match + 0.4 * skill + 0.2 * tolerance));
    return {
      ok: true,
      score,
      match: r0(match * 100),
      // 0.0.0-a18 — hedefte bu dinden topluluk yoksa (uyum 0) gönderilemez.
      community: r0(match * 100) > 0,
      skill: envoy.skill,
      religion: envoy.religion,
      targetDominant: dist
        ? Object.entries(dist).sort((a, b) => b[1] - a[1])[0]?.[0] || "—"
        : "—",
      targetShare: share,
    };
  }

  // Gönderilebilir mi? Uygunluk şartı + kaynak + bekleme.
  function canSend(state, envoyId, countryId) {
    if (!state || state.ended) return { ok: false, error: "ended" };
    const faith = ensure(state);
    if (!faith) return { ok: false, error: "no-faith" };
    if (!faith.pool.some((e) => e.id === envoyId))
      return { ok: false, error: "no-envoy" };
    if (!state.diplomacy?.some((d) => d.countryId === countryId))
      return { ok: false, error: "no-relation" };

    const s = suitability(state, envoyId, countryId);
    if (!s.ok) return s;
    // UYUMLULUK ŞARTI: önce hedefte o dinden topluluk olmalı (dosya başının
    // dediği gibi), sonra puan eşiği.
    if (!s.community)
      return { ok: false, error: "no-community", score: s.score };
    if (s.score < MIN_SUITABILITY)
      return { ok: false, error: "unsuitable", score: s.score };

    const envoy = faith.pool.find((e) => e.id === envoyId);
    if (state.money < priced(state, envoy?.cost ?? SEND_COST))
      return { ok: false, error: "insufficient" };

    const last = Number(faith.sentLog[countryId]) || 0;
    const day = Number(state.day) || 1;
    if (last && day - last < COOLDOWN_DAYS)
      return {
        ok: false,
        error: "cooldown",
        remaining: COOLDOWN_DAYS - (day - last),
      };

    return { ok: true, score: s.score, suitability: s };
  }

  // Son REPEAT_WINDOW günde bu ülkeye giden görevli sayısı.
  function recentSends(state, countryId) {
    const f = ensure(state);
    const day = Number(state?.day) || 1;
    const list = Array.isArray(f?.sentDays?.[countryId])
      ? f.sentDays[countryId]
      : [];
    return list.filter((d) => day - d < REPEAT_WINDOW).length;
  }

  // Gönderimin beklenen etkisi (pencerede gönderimden önce yazılır).
  function preview(state, envoyId, countryId) {
    const s = suitability(state, envoyId, countryId);
    if (!s.ok) return { ok: false, gain: 0, harmonyGain: 0, cost: 0 };
    const envoy = ensure(state).pool.find((e) => e.id === envoyId);
    const repeat = recentSends(state, countryId);
    const base = clamp(r0(s.score / GAIN_DIVISOR), 1, GAIN_MAX);
    return {
      ok: true,
      score: s.score,
      gain: r0(base / (1 + repeat)),
      base,
      repeat,
      harmonyGain: clamp(r0(s.score / 25), 1, 5),
      cost: priced(state, envoy?.cost ?? SEND_COST),
    };
  }

  // ---- Gönderim (OYUNCU SEÇER / ONAYLAR) -----------------------------------

  // Onaysız çağrı REDDEDİLİR — izinsiz gönderim yok.
  function send(state, envoyId, countryId, options = {}) {
    if (!(options && options.approved === true))
      return { ok: false, error: "not-approved", unauthorized: true };

    const gate = canSend(state, envoyId, countryId);
    if (!gate.ok) return gate;

    const faith = ensure(state);
    const envoy = faith.pool.find((e) => e.id === envoyId);
    const fx = preview(state, envoyId, countryId);
    const cost = fx.cost;
    state.money -= cost;
    // 0.82.0 — madde 89: defterde "Casusluk ve din" satırı.
    data.centralBank?.record?.(state, "casusluk", -cost);

    const score = gate.score;
    const rel = state.diplomacy.find((d) => d.countryId === countryId);
    const gain = fx.gain;
    if (rel) rel.relation = clamp(rel.relation + gain, 0, 100);

    // Kültür/din uyumu: başarılı görevli hoşgörü ve uyumu büyütür.
    const harmonyGain = fx.harmonyGain;
    faith.harmony = clamp(faith.harmony + harmonyGain, 0, 100);
    faith.tolerance = clamp(faith.tolerance + harmonyGain * 0.6, 0, 100);
    faith.envoyDay = state.day;
    faith.sentCount += 1;
    faith.sentLog[countryId] = state.day;
    const day = Number(state.day) || 1;
    faith.sentDays[countryId] = [
      ...(faith.sentDays[countryId] ?? []).filter(
        (d) => day - d < REPEAT_WINDOW,
      ),
      day,
    ];

    return {
      ok: true,
      approved: true,
      envoy: { id: envoy.id, name: envoy.name, religion: envoy.religion },
      target: countryId,
      targetName: countryName(countryId),
      score,
      gain,
      harmonyGain,
      cost,
      toast: t("faith.sentDone")
        .replace("{n}", envoy.name)
        .replace("{c}", countryName(countryId))
        .replace("{s}", String(score)),
    };
  }

  // ---- Günlük tik -----------------------------------------------------------

  // Hoşgörü/uyum yavaşça ortalamaya döner; eşik aşımında kültür bonusu.
  function targetsOf(state) {
    const n = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
    const stability = n(state.stability, 50);
    const food = n(state.food, 100);
    const fac = state.factions ?? {};
    const atWar = (state.wars ?? []).some((w) => w?.phase === "active");
    const unrest = Boolean(state.unrest?.active);
    const labs = n(state.labs, 0);
    const harmony =
      HARMONY_START +
      (stability - 50) * 0.35 +
      (food <= 40 ? -8 : 0) +
      (unrest ? -10 : 0) +
      (atWar ? -4 : 0);
    const tolerance =
      HARMONY_START +
      (n(fac.aydinlar, 50) - 50) * 0.45 +
      Math.min(8, labs * 0.4) +
      (atWar ? -10 : 0) +
      (unrest ? -5 : 0);
    return {
      harmony: clamp(harmony, 10, 95),
      tolerance: clamp(tolerance, 10, 95),
    };
  }

  function tickDaily(state, rng = Math.random) {
    if (!state || state.ended) return null;
    const faith = ensure(state);
    if (!faith) return null;

    const before = { harmony: faith.harmony, tolerance: faith.tolerance };
    // 0.36.0 — uyum ve hoşgörü ülkenin gidişatına bağlı: eskiden ikisi de
    // 50'ye dönüyor ve 3 yılda hiç kıpırdamıyordu. Uyum istikrarla, gıdayla
    // ve huzursuzlukla; hoşgörü Aydınlar hizbiyle, laboratuvarlarla ve
    // savaşla değişir.
    const targets = targetsOf(state);
    faith.harmony = clamp(
      faith.harmony +
        (targets.harmony - faith.harmony) * HARMONY_REGRESS +
        (rng() - 0.5) * 0.3,
      0,
      100,
    );
    faith.tolerance = clamp(
      faith.tolerance +
        (targets.tolerance - faith.tolerance) * TOLERANCE_STEP +
        (rng() - 0.5) * 0.2,
      0,
      100,
    );

    let event = null;
    // Yüksek uyum → istikrar bonusu; düşük uyum → gerilim.
    if (before.harmony < 40 && faith.harmony >= 40)
      event = { type: "harmony-up", text: t("faith.harmonyUp") };
    else if (before.harmony >= 65 && faith.harmony < 65)
      event = { type: "harmony-down", text: t("faith.harmonyDown") };

    // 0.0.0-a18 — uyum 65+ iken ayda +1 istikrar (eskiden yorumda vardı,
    // kodda yoktu).
    const day = Number(state.day) || 1;
    let bonus = 0;
    if (
      day % HARMONY_BONUS_EVERY === 0 &&
      faith.harmony >= HARMONY_BONUS_AT &&
      Number.isFinite(Number(state.stability))
    ) {
      const prev = Number(state.stability);
      state.stability = clamp(prev + HARMONY_BONUS, 0, 100);
      bonus = state.stability - prev;
    }

    // 0.0.0-a18 — yıl dönümünde havuzun iki adayı değişir.
    let joined = [];
    const year = yearOf(day);
    if (year > faith.poolYear) {
      joined = refreshPool(state, year);
      faith.poolYear = year;
    }

    return {
      harmony: faith.harmony,
      tolerance: faith.tolerance,
      event,
      bonus,
      joined,
    };
  }

  // ---- Kayıt uyumu ----------------------------------------------------------

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    ensure(state);
    const f = state.faith;
    // Havuzdaki kayıtları temizle.
    f.pool = (Array.isArray(f.pool) ? f.pool : [])
      .filter(
        (e) =>
          isRecord(e) &&
          typeof e.id === "string" &&
          typeof e.name === "string" &&
          typeof e.religion === "string" &&
          Number.isFinite(e.skill),
      )
      .slice(0, POOL_SIZE);
    // 0.24.0 — eski kayıttaki dinine uymayan adlar düzeltilir (id ve beceri
    // aynı kalır; yalnız ad değişir).
    const usedNames = new Set(
      f.pool
        .filter((e) => namesFor(e.religion).includes(e.name))
        .map((e) => e.name),
    );
    let fixSeed = 7;
    const fixRng = () => {
      fixSeed = (fixSeed * 1664525 + 1013904223) >>> 0;
      return fixSeed / 4294967296;
    };
    for (const e of f.pool) {
      if (namesFor(e.religion).includes(e.name)) continue;
      const name = nameFor(e.religion, usedNames, fixRng);
      if (!name) continue;
      usedNames.add(name);
      e.name = name;
    }
    if (!f.pool.length) f.pool = generatePool(state, seededRng(f.seed));
    if (!isRecord(f.sentLog)) f.sentLog = {};
    for (const k of Object.keys(f.sentLog)) {
      if (!Number.isFinite(f.sentLog[k])) delete f.sentLog[k];
    }
    // 0.0.0-a18 — ülke başına son gönderim günleri (en çok 365 gün geriye).
    const day = Number(state.day) || 1;
    for (const k of Object.keys(f.sentDays)) {
      const list = Array.isArray(f.sentDays[k])
        ? f.sentDays[k]
            .filter(
              (d) => Number.isFinite(d) && d > 0 && day - d < REPEAT_WINDOW,
            )
            .slice(-12)
        : [];
      if (list.length) f.sentDays[k] = list;
      else delete f.sentDays[k];
    }
    // Not: `Number(x) || başlangıç` deseni0'ı geçersiz sayar — Number.isFinite.
    f.tolerance = Number.isFinite(Number(f.tolerance))
      ? clamp(Number(f.tolerance), 0, 100)
      : TOLERANCE_START;
    f.harmony = Number.isFinite(Number(f.harmony))
      ? clamp(Number(f.harmony), 0, 100)
      : HARMONY_START;
    f.envoyDay = Number.isFinite(f.envoyDay) ? f.envoyDay : 0;
    f.sentCount = Number.isFinite(f.sentCount) ? f.sentCount : 0;
    f.poolYear = clamp(f.poolYear, 0, yearOf(day));
    return state;
  }

  data.faith = {
    POOL_SIZE,
    SEND_COST,
    COOLDOWN_DAYS,
    GAIN_DIVISOR,
    GAIN_MAX,
    REPEAT_WINDOW,
    HARMONY_BONUS_AT,
    HARMONY_BONUS_EVERY,
    POOL_SWAP,
    MIN_SUITABILITY,
    RELIGIONS,
    CLERICS_BY_RELIGION,
    CULTURE_BY_COUNTRY,
    religionOf,
    profile,
    generatePool,
    requiredReligions,
    refreshPool,
    ensure,
    suitability,
    preview,
    recentSends,
    canSend,
    send,
    tickDaily,
    normalizeState,
  };
})(globalThis);
