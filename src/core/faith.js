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
  const COOLDOWN_DAYS = 30;
  const MIN_SUITABILITY = 35; // uygunluk şartı: eşik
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

  function generatePool(state, rng = Math.random) {
    const rel = religionOf(state.countryId);
    const dominant = rel ? rel.dominant : "Diğer";
    const pool = [];
    const used = new Set();

    // Çoğunluk dininden 2 görevli (yerel kökenli).
    for (let i = 0; i < 2 && pool.length < POOL_SIZE; i++) {
      const name = nameFor(dominant, used, rng);
      if (!name) continue;
      used.add(name);
      pool.push({
        id: `cleric-${pool.length + 1}`,
        name,
        religion: dominant,
        skill: r0(55 + rng() * 40),
        cost: SEND_COST,
      });
    }
    // Diğer dinlerden TEKRARSIZ katkı — her hedef için uygun seçenek olsun.
    const others = RELIGIONS.filter((r) => r !== dominant);
    for (const religion of others) {
      if (pool.length >= POOL_SIZE) break;
      const name = nameFor(religion, used, rng);
      if (!name) continue;
      used.add(name);
      pool.push({
        id: `cleric-${pool.length + 1}`,
        name,
        religion,
        skill: r0(40 + rng() * 50),
        cost: SEND_COST,
      });
    }
    return pool;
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
    if (!Array.isArray(f.pool) || !f.pool.length) {
      // Havuz deterministik üretilir (kayıt uyumu için sabit tohum).
      let seed = 20260712;
      const rng = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      f.pool = generatePool(state, rng);
    }
    if (!Number.isFinite(f.envoyDay)) f.envoyDay = 0;
    if (!Number.isFinite(f.sentCount)) f.sentCount = 0;
    if (!isRecord(f.sentLog)) f.sentLog = {};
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
    // UYUMLULUK ŞARTI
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

  // ---- Gönderim (OYUNCU SEÇER / ONAYLAR) -----------------------------------

  // Onaysız çağrı REDDEDİLİR — izinsiz gönderim yok.
  function send(state, envoyId, countryId, options = {}) {
    if (!(options && options.approved === true))
      return { ok: false, error: "not-approved", unauthorized: true };

    const gate = canSend(state, envoyId, countryId);
    if (!gate.ok) return gate;

    const faith = ensure(state);
    const envoy = faith.pool.find((e) => e.id === envoyId);
    const cost = priced(state, envoy?.cost ?? SEND_COST);
    state.money -= cost;
    // 0.0.0-a11 — madde 89: defterde "Casusluk ve din" satırı.
    data.centralBank?.record?.(state, "casusluk", -cost);

    const score = gate.score;
    const rel = state.diplomacy.find((d) => d.countryId === countryId);
    const gain = clamp(r0(score / 8), 2, 14);
    if (rel) rel.relation = clamp(rel.relation + gain, 0, 100);

    // Kültür/din uyumu: başarılı görevli hoşgörü ve uyumu büyütür.
    const harmonyGain = clamp(r0(score / 25), 1, 5);
    faith.harmony = clamp(faith.harmony + harmonyGain, 0, 100);
    faith.tolerance = clamp(faith.tolerance + harmonyGain * 0.6, 0, 100);
    faith.envoyDay = state.day;
    faith.sentCount += 1;
    faith.sentLog[countryId] = state.day;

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

    return { harmony: faith.harmony, tolerance: faith.tolerance, event };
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
    if (!f.pool.length) {
      let seed = 20260712;
      const rng = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      f.pool = generatePool(state, rng);
    }
    if (!isRecord(f.sentLog)) f.sentLog = {};
    for (const k of Object.keys(f.sentLog)) {
      if (!Number.isFinite(f.sentLog[k])) delete f.sentLog[k];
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
    return state;
  }

  data.faith = {
    POOL_SIZE,
    SEND_COST,
    COOLDOWN_DAYS,
    MIN_SUITABILITY,
    RELIGIONS,
    CLERICS_BY_RELIGION,
    CULTURE_BY_COUNTRY,
    religionOf,
    profile,
    generatePool,
    ensure,
    suitability,
    canSend,
    send,
    tickDaily,
    normalizeState,
  };
})(globalThis);
