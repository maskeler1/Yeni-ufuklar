"use strict";

// FAZ C6 — Diplomasi:6 ilişki seviyesi, tüm diplomatik işlemler ve
// İZİNSİZ YARDIM / SAVAŞ İLANI YOK koruması.
//
// Seviyeler işlemleri kapılar (gate) — her işlemin minimum seviyesi var.
// Yardım ve savaş ilanı yalnız oyuncunun AÇIK ONAYI ile yapılabilir.

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const t = (key) => (data.i18n ? data.i18n.t(key) : key);
  // Tutarı oyuncunun parasıyla yazar (currency.js yoksa düz sayı).
  const money = (state, n) =>
    typeof data.currency?.format === "function"
      ? data.currency.format(state, n)
      : String(Math.round(n));

  // ----6 ilişki seviyesi (düşükten yükseğe) -------------------------------
  const LEVELS = [
    { id: "war", key: "dip.lvlWar", min: -Infinity, color: "#ff6b60" },
    { id: "hostile", key: "dip.lvlHostile", min: 0, color: "#ff8f6b" },
    { id: "tense", key: "dip.lvlTense", min: 15, color: "#ffc46e" },
    { id: "neutral", key: "dip.lvlNeutral", min: 35, color: "#e8dcae" },
    { id: "friendly", key: "dip.lvlFriendly", min: 55, color: "#9fe6bc" },
    { id: "ally", key: "dip.lvlAlly", min: 75, color: "#7fd4ff" },
  ];

  // Başlangıç ilişkileri ülke çiftine göre (0–100). Eskiden hangi ülkeyle
  // başlanırsa başlansın sıra numarasına göre 5/10/15/20 veriliyordu ve
  // Türkiye için 1. günde herkes "Düşman" görünüyordu. Değerler bugünkü
  // ittifak ve ticaret bağlarına göre seçilmiş oyun varsayımlarıdır
  // (NATO, G7, BRICS); kaynaklı ölçüm değildir.
  const STARTING_RELATIONS = {
    "abd|almanya": 60,
    "abd|japonya": 65,
    "abd|turkiye": 35,
    "abd|brezilya": 40,
    "abd|hindistan": 45,
    "almanya|turkiye": 40,
    "almanya|japonya": 50,
    "almanya|brezilya": 40,
    "almanya|hindistan": 40,
    "brezilya|turkiye": 35,
    "hindistan|turkiye": 25,
    "japonya|turkiye": 40,
    "brezilya|hindistan": 45,
    "brezilya|japonya": 35,
    "hindistan|japonya": 50,
  };
  const STARTING_RELATION_DEFAULT = 30;
  function startingRelation(a, b) {
    const key = [String(a), String(b)].sort().join("|");
    return STARTING_RELATIONS[key] ?? STARTING_RELATION_DEFAULT;
  }

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);

  function relationOf(state, countryId) {
    return state?.diplomacy?.find((d) => d.countryId === countryId) || null;
  }

  function atWar(state, countryId) {
    return Boolean(data.war?.warWith?.(state, countryId));
  }

  // ---- Seviye -------------------------------------------------------------

  // Aktif savaş varsa "war"; değilse ilişki skoruna göre6 seviyeden biri.
  function levelOf(state, countryId) {
    if (atWar(state, countryId)) return LEVELS[0];
    const rel = relationOf(state, countryId);
    const score = Number.isFinite(rel?.relation) ? rel.relation : 0;
    let found = LEVELS[1];
    for (const lvl of LEVELS.slice(1)) {
      if (score >= lvl.min) found = lvl;
    }
    return found;
  }

  function levelIndex(state, countryId) {
    return LEVELS.indexOf(levelOf(state, countryId));
  }

  function levelLabel(state, countryId) {
    return t(levelOf(state, countryId).key);
  }

  // ---- İşlem kapıları -----------------------------------------------------
  // Her işlemin gereken minimum seviyesi. "hostile" her zaman açıktır
  // (düşmanca işlemler seviye beklemez); barışçıl işlemler seviye ister.
  const OPS = {
    trade: { min: 3, key: "dip.opTrade" }, // ≥Nötr
    pact: { min: 3, key: "dip.opPact" }, // ≥Nötr
    alliance: { min: 4, key: "dip.opAlliance" }, // ≥Dost
    aid: { min: 4, key: "dip.opAid" }, // ≥Dost
    ambassador: { min: 3, key: "dip.opAmbassador" }, // ≥Nötr
    sanction: { min: 1, key: "dip.opSanction" }, // ≥Düşman (savaş dışı)
    normalize: { min: 0, key: "dip.opNormalize" }, // her zaman (savaş sonrası)
    spy: { min: 0, key: "dip.opSpy" },
    attack: { min: 0, key: "dip.opAttack" },
    "declare-war": { min: 0, key: "dip.opDeclare" },
  };

  // İşlem mümkün mü? Değilse neden (i18n anahtarı).
  const NORMALIZE_COOLDOWN = 60;
  // 0.88.0 — madde 17, Ö19: aynı ülkeye büyükelçi 30 günde bir; ambargo
  // 90 gün yürürlükte kalır, sürerken yeniden uygulanamaz ve ticaret
  // anlaşması imzalanamaz. Eskiden aynı gün 20 büyükelçi ilişkiyi 36'dan
  // 100'e çıkarıyor, 20 ambargo 0'a indiriyordu. Kalan gün `left` ile döner.
  const AMBASSADOR_COOLDOWN = 30;
  const SANCTION_DAYS = 90;
  function waitLeft(rel, field, span, day) {
    if (!Number.isFinite(rel?.[field])) return 0;
    return Math.max(0, Math.ceil(rel[field] + span - day));
  }
  function ambassadorWait(state, countryId) {
    return waitLeft(
      relationOf(state, countryId),
      "ambassadorDay",
      AMBASSADOR_COOLDOWN,
      Number(state?.day) || 0,
    );
  }
  function sanctionLeft(state, countryId) {
    return waitLeft(
      relationOf(state, countryId),
      "sanctionUntil",
      0,
      Number(state?.day) || 0,
    );
  }
  function canOperate(state, countryId, action) {
    if (!state || state.ended) return { ok: false, error: "ended" };
    const op = OPS[action];
    if (!op) return { ok: false, error: "unknown" };

    const rel = relationOf(state, countryId);
    if (!rel) return { ok: false, error: "no-relation" };

    const idx = levelIndex(state, countryId);
    const war = atWar(state, countryId);

    // Savaş halinde barışçıl işlemler kapalı (yalnız normalize/barış).
    if (war && !["normalize", "spy", "attack", "declare-war"].includes(action))
      return { ok: false, error: "at-war" };

    if (action === "alliance" && !rel.pact)
      return { ok: false, error: "need-pact" };
    if (action === "alliance" && rel.relation < 55)
      return { ok: false, error: "need-relation" };
    // 0.87.0 — güveni sarsılan ülke güven 50'ye dolmadan ittifak kurmaz.
    if (action === "alliance" && trustOf(rel) < TRUST.ALLY_MIN)
      return { ok: false, error: "low-trust" };

    // Ambargo müttefike uygulanamaz.
    if (action === "sanction" && idx >= LEVELS.length - 1)
      return { ok: false, error: "too-close" };
    if (action === "sanction" || action === "trade") {
      const left = sanctionLeft(state, countryId);
      if (left > 0) return { ok: false, error: "embargo-active", left };
    }
    if (action === "ambassador") {
      const left = ambassadorWait(state, countryId);
      if (left > 0) return { ok: false, error: "ambassador-wait", left };
    }

    // Normalizasyon yalnız gerçekten bozuk ilişkide anlamlı.
    if (action === "normalize" && idx >= 4 && !war)
      return { ok: false, error: "already-good" };
    // 0.35.0 — normalizasyon aynı ülkeyle 60 günde bir.
    if (
      action === "normalize" &&
      Number.isFinite(rel.normalizeDay) &&
      Number(state.day) - rel.normalizeDay < NORMALIZE_COOLDOWN
    )
      return { ok: false, error: "cooldown" };

    if (idx < op.min) return { ok: false, error: "level" };
    return { ok: true };
  }

  // Tüm işlemlerin seviye durumu (UI için).
  function operations(state, countryId) {
    return Object.keys(OPS).map((action) => {
      const check = canOperate(state, countryId, action);
      return {
        action,
        key: OPS[action].key,
        min: OPS[action].min,
        ok: check.ok,
        error: check.ok ? null : check.error,
      };
    });
  }

  // ---- İZİNSİZ YARDIM / SAVAŞ İLANI YOK ----------------------------------
  // Yalnız bu iki işlem açık onay ister. Onaysız çağrı hiçbir etki
  // uygulamadan reddedilir (unauthorized: true).
  // Dahili hata kodu döner (canOperate ile tutarlı); UI dipError ile
  // i18n anahtarına çevirir.
  function requireApproval(opts) {
    if (opts && opts.approved === true) return null;
    return { ok: false, error: "not-approved", unauthorized: true };
  }

  // ---- Yardım -------------------------------------------------------------
  // Oyuncu seçer, onaylar. Onaysız ise REDDEDİLİR (izinsiz yardım YOK).
  const AID_TYPES = {
    money: { field: "money", key: "dip.aidMoney", scale: 1 },
    food: { field: "food", key: "dip.aidFood", scale: 1 },
  };
  // 0.83.0 — kademeler fiyat ölçeğiyle (config.price) büyür: tutar
  // günlük gelirle aynı oranda artar, ilişki kazancı kademeye bağlıdır.
  // Eskiden sabit 50/150/300 idi; geç oyunda Büyük yardım 0,57 günlük
  // gelire +12 ilişki veriyordu (büyükelçiden 24 kat ucuz). Gıda yardımı
  // gıda biriminde kalır (gıda fiyat ölçeğine bağlı değil).
  const AID_TIERS = [
    { id: "small", amount: 50, gain: 2, key: "dip.aidSmall" },
    { id: "medium", amount: 150, gain: 6, key: "dip.aidMedium" },
    { id: "large", amount: 300, gain: 12, key: "dip.aidLarge" },
  ];
  // Aynı ülkeye bu kadar gün içinde gelen ikinci yardım yarı etkilidir.
  const AID_REPEAT_DAYS = 30;

  function priced(state, base) {
    const fn = data.config?.price;
    const n = typeof fn === "function" ? Number(fn(state, base)) : base;
    return Number.isFinite(n) && n > 0 ? n : base;
  }

  // Seçilen tür ve kademenin bedeli ve ilişki kazancı (pencere ve işlem aynı
  // sayıyı kullanır). `halved`: son 30 günde bu ülkeye yardım gitti.
  function aidPreview(state, countryId, type, tierId) {
    const kind = AID_TYPES[type] ? type : "money";
    const tier = AID_TIERS.find((x) => x.id === tierId) || AID_TIERS[0];
    const amount =
      kind === "money" ? priced(state, tier.amount) : Math.round(tier.amount);
    const rel = relationOf(state, countryId);
    const day = Number(state?.day) || 0;
    const halved = Boolean(
      rel &&
      Number.isFinite(rel.aidDay) &&
      day - rel.aidDay < AID_REPEAT_DAYS &&
      day >= rel.aidDay,
    );
    const gain = halved ? Math.max(1, Math.round(tier.gain / 2)) : tier.gain;
    return { type: kind, tier: tier.id, amount, gain, halved };
  }

  function aid(state, countryId, options = {}) {
    const denied = requireApproval(options);
    if (denied) return denied;

    const gate = canOperate(state, countryId, "aid");
    if (!gate.ok) return gate;

    const preview = aidPreview(state, countryId, options.type, options.tier);
    const type = preview.type;
    const amount = preview.amount;

    const field = AID_TYPES[type].field;
    if (!Number.isFinite(state[field]) || state[field] < amount)
      return { ok: false, error: "insufficient" };

    state[field] -= amount;

    // İlişki artışı kademeye göre; 30 gün içinde ikinci yardım yarı etkili.
    const rel = relationOf(state, countryId);
    const gain = preview.gain;
    if (rel) {
      rel.relation = clamp(rel.relation + gain, 0, 100);
      rel.aidDay = Number(state.day) || 0;
    }

    // Hedef ülke refahı (rakip) — para/gıda doğrudan gider.
    const rival = state.rivals?.find((r) => r.id === countryId);
    if (rival) {
      if (type === "money") rival.money = (rival.money || 0) + amount;
      if (type === "food")
        rival.food = Math.min(999, (rival.food || 0) + amount);
      rival.stability = Math.min(100, (rival.stability || 50) + 1);
    }

    return {
      ok: true,
      approved: true,
      type,
      amount,
      gain,
      halved: preview.halved,
      field,
      toast: t("dip.aidDone")
        .replace(
          "{n}",
          type === "money" ? money(state, amount) : String(amount),
        )
        .replace("{t}", t(AID_TYPES[type].key))
        .replace("{g}", String(gain)),
    };
  }

  // ---- Ambargo ------------------------------------------------------------
  function sanction(state, countryId, options = {}) {
    // Onay koruması yalnız yardım ve savaş ilanında zorunlu (FAZ C6 şartı).
    const gate = canOperate(state, countryId, "sanction");
    if (!gate.ok) return gate;
    if (Number.isFinite(options.cost) && state.money < options.cost)
      return { ok: false, error: "insufficient" };

    const cost = Number.isFinite(options.cost) ? options.cost : 100;
    state.money -= cost;

    const rel = relationOf(state, countryId);
    const drop = 15;
    if (rel) {
      rel.relation = clamp(rel.relation - drop, 0, 100);
      rel.trade = false;
      rel.sanctionUntil = Math.round(Number(state.day) || 0) + SANCTION_DAYS;
    }

    const rival = state.rivals?.find((r) => r.id === countryId);
    if (rival) {
      // 0.83.0 — rakibin kaybı da fiyat ölçeğiyle (eskiden sabit 120).
      rival.money = Math.max(0, (rival.money || 0) - priced(state, 120));
      rival.stability = Math.max(20, (rival.stability || 50) - 3);
    }

    return {
      ok: true,
      approved: true,
      cost,
      drop,
      days: SANCTION_DAYS,
      toast: t("dip.sanctionDone").replace("{n}", countryId),
    };
  }

  // ---- Büyükelçi ----------------------------------------------------------
  // 0.22.0: büyükelçinin katkısı ilişki yükseldikçe azalır (50'ye kadar +12,
  // 90 ve üstünde +3). Eskiden 20 günde bir büyükelçi beş ülkeyi de ~180.
  // günde 85+'ya taşıyıp diplomasiyi bitiriyordu.
  function ambassadorGain(relation) {
    const r = Number.isFinite(relation) ? relation : 0;
    return Math.max(3, Math.round(12 - Math.max(0, r - 50) * 0.225));
  }

  // Kalıcı ilişki yatırımı: hazine karşılığı +her gün küçük artış.
  function ambassador(state, countryId, options = {}) {
    // Onay koruması yalnız yardım ve savaş ilanında zorunlu (FAZ C6 şartı).
    const gate = canOperate(state, countryId, "ambassador");
    if (!gate.ok) return gate;

    const cost = Number.isFinite(options.cost) ? options.cost : 200;
    if (state.money < cost) return { ok: false, error: "insufficient" };
    state.money -= cost;

    const rel = relationOf(state, countryId);
    const full = ambassadorGain(rel?.relation);
    // 0.25.0: olaydan sonraki gergin dönemde büyükelçi yarı etkili.
    const gain = isTense(rel, state.day) ? Math.ceil(full / 2) : full;
    if (rel) {
      rel.relation = clamp(rel.relation + gain, 0, 100);
      rel.embassy = true;
      rel.embassyDay = state.day;
      rel.ambassadorDay = Math.round(Number(state.day) || 0);
    }

    return {
      ok: true,
      approved: true,
      cost,
      gain,
      toast: t("dip.ambassadorDone"),
    };
  }

  // ---- Normalizasyon ------------------------------------------------------
  // Savaş sonrası/bozuk ilişkiyi onaran işlem (toparlanma köprüsü).
  function normalize(state, countryId, options = {}) {
    // Onay koruması yalnız yardım ve savaş ilanında zorunlu (FAZ C6 şartı).
    const gate = canOperate(state, countryId, "normalize");
    if (!gate.ok) return gate;

    const cost = Number.isFinite(options.cost) ? options.cost : 150;
    if (state.money < cost) return { ok: false, error: "insufficient" };
    state.money -= cost;

    const rel = relationOf(state, countryId);
    const gain = 25;
    if (rel) {
      rel.relation = clamp(rel.relation + gain, 0, 100);
      // 0.35.0 — anlaşmalar korunur; eskiden normalizasyon hiçbir uyarı
      // vermeden ticareti, paktı ve ittifakı iptal ediyordu.
      rel.lastAttackDay = undefined;
      rel.normalizeDay = state.day;
    }

    return {
      ok: true,
      approved: true,
      cost,
      gain,
      toast: t("dip.normalizeDone"),
    };
  }

  // ---- 0.35.0 — Güçlenene karşı koalisyon -------------------------------
  // Oyuncu ötekilerden çok güçlenince (puanı en güçlü rakibin 1,5 katı) ya
  // da son bir yılda savaş açtıysa, ittifakı olmayan ülkeler birleşir:
  // ilişkileri soğur, ültimatom ihtimali artar (army.js). Güç farkı
  // kapanınca koalisyon dağılır. NOVA Harita ve Civilization VI'dan.
  // 0.45.0 — koalisyon daha seyrek kurulur ve dağılabilir: eşik 1,8 kat
  // (çözülme 1,5), dost (ilişki 65+) ülke katılmaz, en çok 540 gün sürer ve
  // dağıldıktan sonra 365 gün yeniden kurulmaz. İlişkisi 60'a çıkan ya da
  // seninle pakt imzalayan üye koalisyondan ayrılır; iki üyenin altına
  // düşen koalisyon dağılır. Eskiden 365. günde ittifak kurmayan herkese
  // karşı kuruluyor, hiç dağılmıyor ve ilişkileri 0'a indiriyordu.
  const COALITION = {
    minDay: 365,
    dominance: 1.8,
    release: 1.5,
    warWindow: 365,
    maxDays: 540,
    rest: 365,
    friendly: 65,
    leave: 60,
    floor: 20,
  };
  function inCoalition(state, countryId) {
    return Boolean(
      state?.coalition &&
      Array.isArray(state.coalition.members) &&
      state.coalition.members.includes(countryId),
    );
  }
  function balanceTick(state, playerScore) {
    if (!state || state.ended || !Array.isArray(state.rivals)) return null;
    const day = Number(state.day) || 0;
    if (day < COALITION.minDay) return null;
    const rivals = state.rivals.filter((r) => r?.id);
    const best = Math.max(1, ...rivals.map((r) => Number(r.score) || 0));
    const ratio = (Number(playerScore) || 0) / best;
    const warMonger = (state.wars ?? []).some(
      (w) =>
        w?.attacker?.countryId === state.countryId &&
        day - (Number(w.startDay) || -9999) <= COALITION.warWindow,
    );
    const current = state.coalition;
    const resting = day < (Number(state.coalitionRest) || 0);
    const wanted =
      warMonger || ratio >= (current ? COALITION.release : COALITION.dominance);
    const dissolve = (why, left = []) => {
      state.coalition = null;
      state.coalitionRest = day + COALITION.rest;
      return { kind: "dissolved", why, left };
    };
    if (wanted && !current && !resting) {
      const members = rivals
        .filter((r) => {
          const rel = relationOf(state, r.id);
          return (
            rel &&
            !rel.alliance &&
            !rel.pact &&
            rel.relation < COALITION.friendly
          );
        })
        .map((r) => r.id);
      if (members.length < 2) return null;
      state.coalition = {
        since: day,
        members,
        reason: warMonger ? "war" : "power",
      };
      return { kind: "formed", members, reason: state.coalition.reason };
    }
    if (!current) return null;
    if (!wanted) return dissolve("balance");
    if (day - (Number(current.since) || day) >= COALITION.maxDays)
      return dissolve("time");
    // Üye ayrılığı: pakt, ittifak ya da ısınan ilişki.
    const left = [];
    current.members = (current.members ?? []).filter((id) => {
      const rel = relationOf(state, id);
      const out =
        !rel ||
        rel.pact ||
        rel.alliance ||
        Number(rel.relation) >= COALITION.leave;
      if (out) left.push(id);
      return !out;
    });
    if (current.members.length < 2) return dissolve("members", left);
    if (left.length) return { kind: "left", left };
    return null;
  }

  // ---- Günlük ilişki sürüklemesi -----------------------------------------
  // Seviye ilişkisi belirler, ilişki da seviyeyi — pozitif döngü.
  function driftDaily(state, rng = Math.random) {
    if (!state || !Array.isArray(state.diplomacy)) return [];
    const changes = [];
    const DRIFT = {
      war: -0.3,
      hostile: -0.12,
      // 0.20.0: gergin ilişki kendiliğinden kötüleşmez. Eskiden hiçbir şey
      // yapmayan oyuncunun komşuları yıl içinde sessizce "Düşman"a dönüyordu.
      tense: 0,
      neutral: 0,
      friendly: 0.05,
      ally: 0.12,
    };
    // Büyükelçilik varsa ilişkisi ısıtır. 0.21.0: ısı 90 gün sürer;
    // eskiden sonsuz +0,25/gün beş ülkeyi de ~230. günde 100'e çıkarıyordu.
    const EMBASSY = 0.25;
    const EMBASSY_DAYS = 90;
    // 0.21.0: tavandaki ilişki kendiliğinden soğur (ittifakta daha yavaş);
    // tavanda kalmak için diplomasi sürmeli.
    // 0.22.0: soğuma 80'de başlar ve yükseldikçe artar (80: −0,15,
    // 100: −0,35; ittifakta %40'ı). Tavanda kalmak sürekli emek ister.
    const TOP_BAND = 80;
    const today = Number.isFinite(state.day) ? state.day : 0;

    for (const rel of state.diplomacy) {
      const before = rel.relation;
      const lvl = levelOf(state, rel.countryId);
      let delta = DRIFT[lvl.id] ?? 0;
      const embassyAge = Number.isFinite(rel.embassyDay)
        ? today - rel.embassyDay
        : 0;
      // 0.57.0 — ısısı biten büyükelçinin bayrağı düşer (kartta sürüyordu).
      if (rel.embassy && embassyAge >= EMBASSY_DAYS) rel.embassy = false;
      const warm =
        rel.embassy && embassyAge < EMBASSY_DAYS && !isTense(rel, today);
      if (warm) delta += EMBASSY;
      // 0.22.0: sıcak büyükelçilik yoksa dostluk/müttefiklik kendiliğinden
      // yükselmez, müttefiklik yavaşça söner; ilişkiyi korumak emek ister.
      else if (lvl.id === "friendly") delta = 0;
      else if (lvl.id === "ally") delta = rel.alliance ? 0 : -0.05;
      if (before > TOP_BAND) {
        const cool = 0.15 + (before - TOP_BAND) * 0.01;
        delta = -(rel.alliance ? cool * 0.4 : cool);
      }
      // 0.27.0: olay geçince ilişki yavaşça olay öncesi düzeyine döner
      // (günde 0,15). Eskiden her olay kalıcı düşüş bırakıyor, 2. yılda
      // beş ilişki de 24–56'ya iniyordu.
      if (
        Number.isFinite(rel.recoverTo) &&
        !isTense(rel, today) &&
        !isHostile(rel, today) &&
        !atWar(state, rel.countryId)
      ) {
        if (before < rel.recoverTo) delta = Math.max(delta, RECOVER);
        else delete rel.recoverTo;
      }
      // 0.35.0 — liderin tavrı: saldırgan lider kendiliğinden soğur,
      // diplomat lider yavaşça ısınır. Eskiden diplomasiye hiç dokunmayan
      // oyuncunun bile ilişkileri 50–75'e çıkıyordu.
      const persona = (state.rivals ?? []).find(
        (r) => r?.id === rel.countryId,
      )?.personality;
      if (persona === "aggressive" && before > 35 && !rel.alliance)
        delta -= 0.04;
      else if (persona === "diplomatic" && before < 60) delta += 0.02;
      // 0.35.0 — güç dengesi: koalisyondaki ülkeler soğur.
      // 0.45.0 — soğuma yarıya indi ve 20'nin altına itmez.
      if (inCoalition(state, rel.countryId) && before > COALITION.floor)
        delta -= rel.alliance ? 0.01 : 0.03;
      // 0.87.0 — V1: müttefikle ilişki 70'in üstünde ayda −1 sürüklenir;
      // ittifak kendiliğinden tavanda durmaz (Deniz'in oyunlarında 92–97).
      if (rel.alliance && before > ALLY.DRIFT_FLOOR)
        delta -= ALLY.DRIFT_MONTH / 30;
      // Rastgele küçük diplomatik gürültü.
      delta += (rng() - 0.5) * 0.2;
      // 0.25.0: gergin dönemde ilişki kendiliğinden ısınmaz.
      if (isTense(rel, today)) delta = Math.min(0, delta);
      rel.relation = clamp(before + delta, 0, 100);
      if (Math.abs(rel.relation - before) > 0.01)
        changes.push({
          countryId: rel.countryId,
          from: before,
          to: rel.relation,
          level: lvl.id,
        });
    }
    return changes;
  }

  // ---- 0.65.0 — Mehmet'in 4. kararı: barışçı oyunda hafif risk ----------
  // İttifak artık kalıcı değil: ilişki 60 gün boyunca 40'ın altında kalırsa
  // ittifak çözülür (pakt sürer). Savaştaki müttefik ara sıra yardım ister;
  // reddetmek ya da cevapsız bırakmak ilişkiyi düşürür. Eskiden ittifakı
  // yalnız oyuncunun savaş ilanı siliyordu.
  // 0.87.0 — V1: risk gerçekten görülür. Savaştaki müttefik her savaşta
  // ilk günlerde ister (reddedilirse 30 gün sonra yeniden); iki tarafı da
  // müttefikin olan savaşta "Tarafsız kal" iki tarafla −4 ilişki bırakır ve
  // o savaşta istek bitirir. Eskiden 3 yılda 0–3 istek geliyordu.
  const ALLY = {
    BREAK_RELATION: 40,
    BREAK_DAYS: 60,
    ASK_CHANCE: 0.25, // savaştaki müttefik her gün bu olasılıkla yardım ister
    REASK_DAYS: 30, // ret ya da cevapsızlıktan sonra aynı savaşta yeniden
    ANSWER_DAYS: 14,
    REFUSE_COST: 12,
    IGNORE_COST: 8,
    NEUTRAL_COST: 4, // tarafsız kal: iki müttefikle de
    MEDIATE_COST: 4, // isteğe karşı arabuluculuk: isteyen müttefikle
    DRIFT_FLOOR: 70, // müttefikle ilişki bunun üstünde ayda −1 sürüklenir
    DRIFT_MONTH: 1,
  };
  // 0.87.0 — Ö9/V1: ittifakta güven (0–100), ilişkiden ayrı ve yavaş.
  // Ret −25, cevapsızlık −15, isteğe karşı arabuluculuk −10, yardım +15,
  // yüksek gümrük müttefikte ayda −3 (trade-deals.js); 70'in altındaysa
  // ayda +2 kendiliğinden dolar. Güven 90 gün 30'un altında kalırsa ilişki ne olursa olsun ittifak
  // çözülür; güven 50'ye çıkmadan yeniden ittifak kurulmaz. Eski kayıtta 70.
  const TRUST = {
    START: 70,
    MAX: 100,
    REFUSE: 25,
    IGNORE: 15,
    MEDIATE: 10,
    BETRAY: 25, // isteyen müttefikin rakibini desteklemek
    HELP: 15,
    REGEN_MONTH: 2,
    LOW: 30,
    LOW_DAYS: 90,
    ALLY_MIN: 50,
    // Kırgınlık: ret, cevapsızlık, isteğe karşı arabuluculuk ya da rakibi
    // desteklemekten sonra güven 180 gün kendiliğinden dolmaz. Yoksa yılda
    // bir gelen istekler arasında güven hep 70'e dönüyor, her şeyi reddeden
    // oyuncu bile hiç ittifak kaybetmiyordu. Yardım kırgınlığı siler.
    GRUDGE_DAYS: 180,
  };

  // 0.0.0-a19 — zorluk tablosu (V5): ret ve cevapsızlığın ilişki bedeli
  // Kolay ×0,7, Zor ×1,3 (0.88.0 aşama 16'nın güven bedeline de); diplomatik olay sıklığı Zor'da ×1,3. Bilinmeyen
  // zorluk Normal (×1).
  function difficultyFactor(state, key) {
    const v = data.config?.difficultyOf?.(state)?.[key];
    return Number.isFinite(v) && v > 0 ? v : 1;
  }
  function refuseCost(state, base) {
    return Math.round(base * difficultyFactor(state, "refusalCost"));
  }

  function trustOf(rel) {
    return Number.isFinite(rel?.trust)
      ? clamp(rel.trust, 0, TRUST.MAX)
      : TRUST.START;
  }

  function adjustTrust(state, countryId, delta) {
    const rel = relationOf(state, countryId);
    if (!rel || !Number.isFinite(delta)) return null;
    rel.trust = clamp(trustOf(rel) + delta, 0, TRUST.MAX);
    return rel.trust;
  }

  // Güven kaybı ve kırgınlık (bu süre içinde güven kendiliğinden dolmaz).
  function hurtTrust(state, countryId, amount) {
    const rel = relationOf(state, countryId);
    if (!rel) return null;
    adjustTrust(state, countryId, -Math.abs(amount));
    const day = Number.isInteger(state?.day) ? state.day : 0;
    rel.grudgeUntil = day + TRUST.GRUDGE_DAYS;
    return rel.trust;
  }

  function adjustRelation(rel, delta) {
    if (rel) rel.relation = clamp(rel.relation + delta, 0, 100);
  }

  // Günlük: güvenin dolması ve ittifakın iki yoldan çözülmesi. Dönüş:
  // { kind: "broken", countryId, cause: "relation"|"trust" } ya da
  // { kind: "trust-low", countryId, days } (güven eşiğin altına ilk indiğinde).
  function allianceTick(state) {
    if (!state || !Array.isArray(state.diplomacy)) return [];
    const day = Number.isInteger(state.day) ? state.day : 0;
    const out = [];
    for (const rel of state.diplomacy) {
      if (!isRecord(rel)) continue;
      // Güven ayda +2 ile başlangıç düzeyine (70) dolar; üstüne yalnız
      // yardımla çıkar (yoksa 70'ten 100'e kendiliğinden yükselip retleri
      // emiyordu).
      const now = trustOf(rel);
      if (Number.isInteger(rel.grudgeUntil) && day >= rel.grudgeUntil)
        delete rel.grudgeUntil;
      rel.trust =
        now < TRUST.START && !Number.isInteger(rel.grudgeUntil)
          ? Math.min(TRUST.START, now + TRUST.REGEN_MONTH / 30)
          : now;
      if (!rel.alliance) {
        delete rel.allyLowSince;
        delete rel.trustLowSince;
        continue;
      }
      if (rel.trust >= TRUST.LOW) delete rel.trustLowSince;
      else if (!Number.isInteger(rel.trustLowSince)) {
        rel.trustLowSince = day;
        out.push({
          kind: "trust-low",
          countryId: rel.countryId,
          days: TRUST.LOW_DAYS,
        });
      } else if (day - rel.trustLowSince >= TRUST.LOW_DAYS) {
        rel.alliance = false;
        delete rel.trustLowSince;
        delete rel.allyLowSince;
        out.push({ kind: "broken", countryId: rel.countryId, cause: "trust" });
        continue;
      }
      if (rel.relation >= ALLY.BREAK_RELATION) {
        delete rel.allyLowSince;
        continue;
      }
      if (!Number.isInteger(rel.allyLowSince)) rel.allyLowSince = day;
      else if (day - rel.allyLowSince >= ALLY.BREAK_DAYS) {
        rel.alliance = false;
        delete rel.allyLowSince;
        delete rel.trustLowSince;
        out.push({
          kind: "broken",
          countryId: rel.countryId,
          cause: "relation",
        });
      }
    }
    return out;
  }

  // Bekleyen yardım isteği: { warId, countryId, enemy, day, until }.
  function allyRequest(state) {
    const req = state?.allyRequest;
    if (!req || typeof req !== "object") return null;
    return req;
  }

  // İsteğin karşı tarafı da müttefik mi (tarafsız kalma seçeneği)?
  function requestBothAllies(state, req = allyRequest(state)) {
    return Boolean(req && relationOf(state, req.enemy)?.alliance);
  }

  // Bu savaşta bu müttefik en son hangi gün istedi? Eski kayıtta
  // askedPlayer yalnız "istendi" der; savaşın ilk günü sayılır.
  function askedDay(war, side) {
    if (isRecord(war.asks) && Number.isInteger(war.asks[side]))
      return war.asks[side];
    if (war.askedPlayer === true && !isRecord(war.asks))
      return Number.isInteger(war.start) ? war.start : 0;
    return null;
  }

  function allyRequestTick(state, rng = Math.random) {
    if (!state || !Array.isArray(state.diplomacy)) return null;
    const day = Number.isInteger(state.day) ? state.day : 0;
    const rw = data.rivalWars;
    const req = allyRequest(state);
    if (req) {
      const war = rw?.active?.(state).find((w) => w.id === req.warId);
      if (!war) {
        state.allyRequest = null;
        return null;
      }
      if (day > req.until) {
        state.allyRequest = null;
        const rel = relationOf(state, req.countryId);
        adjustRelation(rel, -refuseCost(state, ALLY.IGNORE_COST));
        hurtTrust(state, req.countryId, refuseCost(state, TRUST.IGNORE));
        return { kind: "ignored", countryId: req.countryId };
      }
      return null;
    }
    for (const war of rw?.active?.(state) ?? []) {
      if (war.support || war.neutral) continue;
      // Geride kalan taraf önce ister (cephe 50'nin üstü a'nın lehine).
      const sides = Number(war.front) > 50 ? [war.b, war.a] : [war.a, war.b];
      for (const side of sides) {
        const rel = relationOf(state, side);
        if (!rel?.alliance) continue;
        const last = askedDay(war, side);
        if (last !== null && day - last < ALLY.REASK_DAYS) continue;
        if (rng() >= ALLY.ASK_CHANCE) continue;
        if (!isRecord(war.asks)) {
          war.asks = {};
          // Eski kayıt: önceki istek savaşın ilk günü sayılır.
          if (war.askedPlayer === true)
            for (const id of [war.a, war.b])
              war.asks[id] = Number.isInteger(war.start) ? war.start : 0;
        }
        war.asks[side] = day;
        war.askedPlayer = true;
        state.allyRequest = {
          warId: war.id,
          countryId: side,
          enemy: side === war.a ? war.b : war.a,
          day,
          until: day + ALLY.ANSWER_DAYS,
        };
        return { kind: "asked", countryId: side, request: state.allyRequest };
      }
    }
    return null;
  }

  // Oyuncunun cevabı: true/"help" → rakipler arası savaşta müttefiki
  // destekler (bedeli ve etkisi Destek düğmesiyle aynı, güven +15);
  // false/"refuse" → ilişki −12, güven −25; "neutral" → iki taraf da
  // müttefikse ikisiyle −4 ilişki, güven değişmez, o savaşta istek biter.
  function answerAlly(state, help) {
    const req = allyRequest(state);
    if (!req) return { ok: false, error: "none" };
    const choice = help === "neutral" ? "neutral" : help ? "help" : "refuse";
    if (choice === "help") {
      const res = data.rivalWars?.support?.(state, req.warId, req.countryId);
      if (!res?.ok) return res ?? { ok: false, error: "war" };
      state.allyRequest = null;
      return { ok: true, help: true, cost: res.cost, countryId: req.countryId };
    }
    if (choice === "neutral") {
      if (!requestBothAllies(state, req))
        return { ok: false, error: "not-both" };
      const war = data.rivalWars
        ?.active?.(state)
        .find((w) => w.id === req.warId);
      if (war) war.neutral = true;
      state.allyRequest = null;
      for (const id of [req.countryId, req.enemy])
        adjustRelation(relationOf(state, id), -ALLY.NEUTRAL_COST);
      return {
        ok: true,
        neutral: true,
        countryId: req.countryId,
        enemy: req.enemy,
      };
    }
    state.allyRequest = null;
    adjustRelation(
      relationOf(state, req.countryId),
      -refuseCost(state, ALLY.REFUSE_COST),
    );
    hurtTrust(state, req.countryId, refuseCost(state, TRUST.REFUSE));
    return { ok: true, help: false, countryId: req.countryId };
  }

  // Destek düğmesi (rival-wars.support) çağırır. Müttefiki desteklemek
  // güveni artırır; o savaşta bekleyen istek de kapanır: isteyeni
  // desteklemek yardım sayılır, rakibini desteklemek güveni −25 düşürür.
  // Eskiden öteki tarafı destekleyince istek açık kalıyor, "Yardım et"
  // düğmesi çalışmıyordu.
  function settleSupport(state, warId, sideId) {
    const ally = relationOf(state, sideId);
    if (ally?.alliance) {
      adjustTrust(state, sideId, TRUST.HELP);
      delete ally.grudgeUntil;
    }
    const req = allyRequest(state);
    if (!req || req.warId !== warId) return null;
    state.allyRequest = null;
    if (sideId === req.countryId)
      return { kind: "helped", countryId: req.countryId };
    hurtTrust(state, req.countryId, TRUST.BETRAY);
    return { kind: "betrayed", countryId: req.countryId };
  }

  // Kabul edilen arabuluculuk (rival-wars.mediate) çağırır: o savaşta
  // bekleyen istek kapanır, isteyen müttefik kırgın kalır (−4 ilişki,
  // −10 güven). Eskiden istek cezasız siliniyordu (madde 16).
  function settleMediation(state, warId) {
    const req = allyRequest(state);
    if (!req || req.warId !== warId) return null;
    state.allyRequest = null;
    adjustRelation(relationOf(state, req.countryId), -ALLY.MEDIATE_COST);
    hurtTrust(state, req.countryId, TRUST.MEDIATE);
    return { kind: "resented", countryId: req.countryId };
  }

  // ---- Seviye değişimi bildirimi (0.20.0) ---------------------------------
  // Her ilişki son bildirilen seviyesini (notedLevel) tutar. Seviye
  // değişince bir kez döner; arayüz kötüleşmeyi bildirim ve kronikle
  // duyurur. İlk görüşte (eski kayıt, yeni oyun) sessizce kaydedilir.
  const NOTICE_BAND = 4;
  function levelChanges(state) {
    if (!state || !Array.isArray(state.diplomacy)) return [];
    const out = [];
    for (const rel of state.diplomacy) {
      if (!isRecord(rel)) continue;
      const lvl = levelOf(state, rel.countryId);
      const before = rel.notedLevel;
      const fromIdx = LEVELS.findIndex((l) => l.id === before);
      const toIdx = LEVELS.indexOf(lvl);
      // 0.44.0 — eşikte tampon: ilişki sınırı NOTICE_BAND puan geçmeden
      // seviye değişmiş sayılmaz. 30–35 arasında gidip gelen ilişki
      // "kötüleşti: Gergin" bildirimini 7 günde 3 kez çıkarıyordu.
      if (
        fromIdx > 0 &&
        toIdx > 0 &&
        fromIdx !== toIdx &&
        Number.isFinite(rel.relation)
      ) {
        const edge =
          toIdx < fromIdx
            ? LEVELS[fromIdx].min - NOTICE_BAND
            : lvl.min + NOTICE_BAND;
        if (toIdx < fromIdx ? rel.relation > edge : rel.relation < edge)
          continue;
      }
      rel.notedLevel = lvl.id;
      if (typeof before !== "string" || before === lvl.id) continue;
      if (fromIdx < 0) continue;
      out.push({
        countryId: rel.countryId,
        from: before,
        to: lvl.id,
        worse: toIdx < fromIdx,
        relation: Math.round(rel.relation),
      });
    }
    return out;
  }

  // ---- Diplomatik olaylar (0.24.0) -----------------------------------------
  // İlk yılın ortasından sonra 70–130 günde bir, iyi ilişkideki bir ülkeyle
  // sorun çıkar: ilişki düşer, sınır gerginliğinde istikrar da azalır.
  // Eskiden 200. günden sonra beş ülke de 80'de kalıyor, diplomasi
  // ve ordu ikinci yılda hiçbir şey istemiyordu.
  const INCIDENT_START = 180;
  // 0.27.0: düşüşler küçüldü, olaylar 70–130 günde bir (kodda 40–75'ti),
  // müttefikle yalnız ticaret anlaşmazlığı çıkar ve sınır çatışmasına
  // dönmez; geçen olaydan sonra ilişki yavaşça eski düzeyine döner.
  const INCIDENTS = [
    { kind: "border", drop: 18, stability: -3 },
    { kind: "trade", drop: 12, stability: 0 },
    { kind: "spy", drop: 10, stability: -1 },
  ];
  const RECOVER = 0.15;
  // 0.25.0 — olaydan sonra ilişki 45 gün "gergin": büyükelçi yarı etkili,
  // kendiliğinden ısınma yok. Aynı ülkeyle 150 gün içinde ikinci olay sınır
  // çatışmasına döner ve o ülke 60 gün düşmanca davranır (sabotaj, gösteri,
  // sınır saldırısı). Önceden 20 günlük büyükelçi her olayı hemen kapatıyor,
  // 200. günden sonra ilişkilerin %96'sı 80–89'da kalıyordu.
  const TENSE_DAYS = 45;
  const ESCALATE_WINDOW = 150;
  const HOSTILE_DAYS = 60;
  const CLASH = { drop: 8, stability: -3 };
  function isTense(rel, day) {
    return Number.isFinite(rel?.tenseUntil) && day < rel.tenseUntil;
  }
  function isHostile(rel, day) {
    return Number.isFinite(rel?.hostileUntil) && day < rel.hostileUntil;
  }

  function incidentTick(state, rng = Math.random) {
    if (!isRecord(state) || state.ended || !Array.isArray(state.diplomacy))
      return null;
    const day = Number.isFinite(state.day) ? state.day : 0;
    if (!isRecord(state.dipIncidents)) state.dipIncidents = {};
    const meta = state.dipIncidents;
    if (!Number.isFinite(meta.nextDay))
      meta.nextDay =
        Math.max(INCIDENT_START, day) + 30 + Math.floor(rng() * 60);
    if (day < meta.nextDay) return null;
    // 0.0.0-a19 — Zor'da aralık 54–100 gün (sıklık ×1,3); Kolay ve Normal
    // 70–130.
    meta.nextDay =
      day +
      Math.round(
        (70 + Math.floor(rng() * 60)) / difficultyFactor(state, "incidentRate"),
      );
    const pool = state.diplomacy.filter(
      (rel) =>
        isRecord(rel) && rel.relation >= 55 && !atWar(state, rel.countryId),
    );
    if (!pool.length) return null;
    const rel = pool[Math.floor(rng() * pool.length)];
    const rolled = INCIDENTS[Math.floor(rng() * INCIDENTS.length)];
    // Müttefikle yalnız ticaret anlaşmazlığı çıkar, çatışmaya dönmez.
    const pick = rel.alliance ? INCIDENTS[1] : rolled;
    // İttifak darbeyi yumuşatır ama yok etmez.
    const escalated =
      !rel.alliance &&
      Number.isFinite(rel.lastIncidentDay) &&
      day - rel.lastIncidentDay <= ESCALATE_WINDOW;
    const baseDrop = pick.drop + (escalated ? CLASH.drop : 0);
    const drop = Math.round(baseDrop * (rel.alliance ? 0.8 : 1));
    const stability = pick.stability + (escalated ? CLASH.stability : 0);
    const before = rel.relation;
    rel.relation = clamp(before - drop, 0, 100);
    // Dönüş hedefi: ilk olaydan önceki düzey (üst üste olayda yükselmez).
    rel.recoverTo = Math.max(
      Number.isFinite(rel.recoverTo) ? rel.recoverTo : 0,
      Math.min(80, before),
    );
    if (escalated) rel.recoverTo = Math.min(rel.recoverTo, before - 10);
    // Büyükelçiliğin ısısı söner; ilişkiyi yeniden kurmak emek ister.
    rel.embassyDay = -1e6;
    rel.tenseUntil = day + TENSE_DAYS;
    rel.lastIncidentDay = day;
    if (escalated) rel.hostileUntil = day + HOSTILE_DAYS;
    if (stability && Number.isFinite(state.stability))
      state.stability = clamp(state.stability + stability, 0, 100);
    meta.count = (Number(meta.count) || 0) + 1;
    meta.last = { day, countryId: rel.countryId, kind: pick.kind, escalated };
    return {
      countryId: rel.countryId,
      kind: escalated ? "clash" : pick.kind,
      cause: pick.kind,
      escalated,
      drop: Math.round(before - rel.relation),
      stability,
      tenseDays: TENSE_DAYS,
    };
  }

  // ---- Kayıt uyumu --------------------------------------------------------
  function normalizeState(state) {
    if (!isRecord(state)) return state;
    if (!Array.isArray(state.diplomacy)) state.diplomacy = [];
    for (const rel of state.diplomacy) {
      if (!isRecord(rel)) continue;
      if (!Number.isFinite(rel.relation))
        rel.relation = clamp(Math.round(rel.relation) || 10, 0, 100);
      rel.relation = clamp(rel.relation, 0, 100);
      if (rel.embassy !== true) rel.embassy = false;
      // 0.83.0 — son yardımın günü (eski kayıtta yok; bozuk değer düşer).
      if (rel.aidDay !== undefined && !Number.isInteger(rel.aidDay))
        delete rel.aidDay;
      // 0.87.0 — ittifak güveni (eski kayıtta yok: 70); sayaçlar tam gün.
      // 0.88.0 — son büyükelçinin günü ve ambargonun bitişi (eski kayıtta
      // yok: bekleme yok; bozuk değer düşer).
      rel.trust = trustOf(rel);
      for (const key of [
        "trustLowSince",
        "allyLowSince",
        "grudgeUntil",
        "ambassadorDay",
        "sanctionUntil",
      ])
        if (rel[key] !== undefined && !Number.isInteger(rel[key]))
          delete rel[key];
      for (const flag of ["trade", "pact", "alliance"]) {
        if (rel[flag] !== true) rel[flag] = false;
      }
    }
    return state;
  }

  data.diplomacy = {
    startingRelation,
    STARTING_RELATIONS,
    LEVELS,
    OPS,
    AID_TYPES,
    AID_TIERS,
    AID_REPEAT_DAYS,
    aidPreview,
    levelOf,
    isTense,
    isHostile,
    levelChanges,
    levelIndex,
    levelLabel,
    relationOf,
    atWar,
    canOperate,
    operations,
    requireApproval,
    aid,
    sanction,
    SANCTION_DAYS,
    sanctionLeft,
    ambassador,
    AMBASSADOR_COOLDOWN,
    ambassadorWait,
    ambassadorGain,
    balanceTick,
    inCoalition,
    COALITION,
    normalize,
    driftDaily,
    ALLY,
    TRUST,
    trustOf,
    adjustTrust,
    hurtTrust,
    refuseCost,
    allianceTick,
    allyRequest,
    requestBothAllies,
    allyRequestTick,
    answerAlly,
    settleSupport,
    settleMediation,
    incidentTick,
    INCIDENTS,
    normalizeState,
  };
})(globalThis);
