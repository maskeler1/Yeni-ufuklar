"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  // Enerji kaynağı kalktı; eski 40 enerjilik bedel paraya eklendi.
  const ATTACK_COST = { money: 175 };
  // 0.35.0 — bedeller gelirle büyür (bkz. config.price).
  const price = (state, base) =>
    data.config?.price ? data.config.price(state, base) : base;
  // 0.41.0 — kongrenin silah ambargosu kararı savaşı %30 pahalılaştırır.
  const embargo = (state) => data.congress?.warFactor?.(state) ?? 1;
  function attackCost(state) {
    return Math.round(price(state, ATTACK_COST.money) * embargo(state));
  }
  function declareCost(state) {
    return Math.round(
      price(state, WAR_CFG.DECLARE_COST.money) * embargo(state),
    );
  }
  const COOLDOWN_DAYS = 5;
  const GAIN_RATIO = 0.25;
  const MAX_GAIN = 300;

  function militaryStrength(entity) {
    if (!entity || typeof entity !== "object") return 0;
    const power = Number.isFinite(entity.power) ? entity.power : 0;
    const tech = Number.isFinite(entity.tech) ? entity.tech : 0;
    const industry = Number.isFinite(entity.industry) ? entity.industry : 0;
    return power * 10 + tech * 5 + industry * 3;
  }

  function attackChance(attacker, defender) {
    const attack = militaryStrength(attacker);
    const defense = militaryStrength(defender);
    const total = attack + defense;
    if (total <= 0) return 0.5;
    return Math.min(0.85, Math.max(0.15, attack / total));
  }

  // 0.27.0: pakt ya da ittifak kurulan ülkeye akın yapılamaz (eskiden
  // akın paktı bozmadan geçiyordu).
  function attackBlockedByTreaty(relation) {
    return Boolean(relation && (relation.pact || relation.alliance));
  }

  function canAttack(player, relation, currentDay) {
    if (!player || !relation || !Number.isFinite(currentDay)) return false;
    if (attackBlockedByTreaty(relation)) return false;
    // 0.86.0 — ateşkeste akın yok (madde 45). Eskiden barıştan 6 gün
    // sonra aynı ülkeye akın yapılabiliyordu.
    if (raidTruce(player, relation)) return false;
    if (!Number.isFinite(player.money) || player.money < attackCost(player))
      return false;
    if (
      Number.isFinite(relation.lastAttackDay) &&
      currentDay - relation.lastAttackDay < COOLDOWN_DAYS
    )
      return false;
    return true;
  }

  function raidTruce(state, relation) {
    if (!relation?.countryId || !Array.isArray(state?.wars)) return 0;
    return ceasefireRemaining(state, relation.countryId);
  }

  function cooldownRemaining(relation, currentDay) {
    if (
      !relation ||
      !Number.isFinite(relation.lastAttackDay) ||
      !Number.isFinite(currentDay)
    )
      return 0;
    return Math.max(0, COOLDOWN_DAYS - (currentDay - relation.lastAttackDay));
  }

  function resolveAttack(
    player,
    rival,
    relation,
    currentDay,
    random = Math.random,
    chanceOverride = null,
  ) {
    if (!canAttack(player, relation, currentDay)) return null;
    const chance = Number.isFinite(chanceOverride)
      ? chanceOverride
      : attackChance(player, rival);
    const success = random() < chance;

    player.money -= attackCost(player);
    relation.lastAttackDay = currentDay;
    // 0.75.0 — oyuncunun kendi akını da altını oynatmaz (V14).
    data.markets?.shock?.(player, "attack", {
      countries: [player.countryId, rival?.id],
      metals: false,
    });

    if (success) {
      const rivalMoney = Number.isFinite(rival.money)
        ? Math.max(0, rival.money)
        : 0;
      // 0.56.0 — akın kazancının tavanı da gelirle büyür (bedel gibi);
      // eskiden 46. günde 1.718'lik akın en çok 300 getiriyordu.
      const gain = Math.min(
        Math.round(price(player, MAX_GAIN)),
        Math.round(rivalMoney * GAIN_RATIO),
      );
      rival.money = rivalMoney - gain;
      rival.stability = Math.max(
        0,
        (Number.isFinite(rival.stability) ? rival.stability : 50) - 5,
      );
      player.money += gain;
      player.stability = Math.min(
        100,
        Math.max(
          20,
          (Number.isFinite(player.stability) ? player.stability : 50) - 2,
        ),
      );
      relation.relation = Math.max(0, relation.relation - 25);
      return { success: true, gain, chance };
    }

    player.stability = Math.max(
      20,
      (Number.isFinite(player.stability) ? player.stability : 50) - 5,
    );
    relation.relation = Math.max(0, relation.relation - 30);
    return { success: false, gain: 0, chance };
  }

  // ==================================================================
  // FAZ C4 — Savaş / Barış simülasyonu
  // Mevcut `resolveAttack` (akın) API'sine DOKUNULMAZ; savaş ayrı katman.
  // ==================================================================

  // Eski oyun ülke kimliği (ör. "abd") → ISO3 ("USA"). Önce gerçek harita
  // işaretçisine bakılır, DOM yoksa (birim test) sabit eşleşmeye düşülür.
  const ISO_BY_COUNTRY = {
    abd: "USA",
    brezilya: "BRA",
    almanya: "DEU",
    turkiye: "TUR",
    hindistan: "IND",
    japonya: "JPN",
  };

  function isoFor(countryId) {
    // 0.79.0 — yalnız kendi alanı ("__proto__" savaş açıyordu, madde 75).
    if (typeof countryId !== "string" || !countryId) return null;
    if (Object.hasOwn(Object.prototype, countryId)) return null;
    const fromMap = data.worldMap?.playerIsoFor?.(countryId);
    if (typeof fromMap === "string" && fromMap) return fromMap;
    if (Object.hasOwn(ISO_BY_COUNTRY, countryId))
      return ISO_BY_COUNTRY[countryId];
    // Zaten bir ISO3 koduysa (ör. "USA") olduğu gibi döndür.
    if (/^[A-Z]{3}$/.test(countryId)) return countryId;
    return null;
  }

  const WAR_CFG = {
    DECLARE_COST: { money: 290 }, // savaş ilanı / seferberlik
    DAILY_COST_BASE: 6, // günlük taban harp gideri (oyun parası)
    DAILY_COST_PER_10K: 0.35, // her10.000 asker için ek gider
    COMMIT_SHARE: 0.75, // cepheye sürülen kuvvet oranı
    CASUALTY_BASE: 0.006, // günlük kayıp oranı (temel)
    CASUALTY_CAP: 0.05, // günlük üst kayıp sınırı
    LOGISTICS_START: 80,
    LOGISTICS_DECAY: 3, // ödeme yapılmazsa lojistik erimesi
    LOGISTICS_RECOVER: 1.2, // ödeme varsa toparlanma
    MORALE_START: 70,
    POW_RATIO: 0.05, // teslim olanların oranı
    RECOVERY_DAYS: 30, // toparlanma süresi (barış sonrası)
    MAX_DURATION: 120, // savaş yorgunluğu eşiği
    REACTION_DROP: 1.2, // uluslararası tepki: ilişki kaybı / gün
    REACTION_DECAY: 0.5, // tepkinin zamanla sönümlenmesi
    MAX_ACTIVE_WARS: 2,
    SURRENDER_FORCE_RATIO: 0.3, // kuvvetin %30'u altındaysa teslimiyet
    SURRENDER_MORALE: 15,
    FRONT_STEP: 9, // cephe kayması katsayısı (%)
    // 0.45.0 — savunan kendi toprağında güçlüdür; müttefikler cepheye
    // kuvvet yollar; seferberlik ve tahkimat savaş başına birer kez.
    // Eskiden savunulan 63 savaşın 63'ü kaybediliyordu.
    DEFENSE_BONUS: 1.3,
    ALLY_SHARE: 0.25, // müttefikin kuvvetinden cepheye gelen pay
    ALLY_CAP: 1, // müttefik desteği en çok oyuncunun kendi kuvveti kadar
    MOBILIZE_SHARE: 0.35, // yedeklerden cepheye çağrılan pay
    MOBILIZE_COST: { money: 220 },
    MOBILIZE_STABILITY: 4,
    FORTIFY_BONUS: 0.2,
    FORTIFY_COST: { money: 160 },
    // Oyuncuya saldıran yapay zekâ bütün ordusunu değil, işi görecek bir
    // sefer kuvvetini yollar: cephe gücü en çok savunanınkinin 1,4 katı.
    // ABD 939 bin askeri Türkiye'nin 38 bin askerine sürüyordu.
    AI_EXPEDITION: 1.4,
    // 0.52.0 — barış kuralları. Eskiden savaş ilan edip aynı gün barış
    // imzalamak (5.000'lik tazminatla) bedava para basıyordu.
    PEACE_MIN_DAYS: 14, // bu süreden önce rakip barış masasına oturmaz
    CEASEFIRE_DAYS: 180, // barış ya da teslimiyetten sonra yeniden savaş yok
    // 0.55.0 — savaşın talihi: her savaşta saldıranın gücü bir kez çekilen
    // [1/LUCK, LUCK] aralığındaki bir çarpanla değişir (hava, komuta, şans).
    // Eskiden sonuç baştan belliydi: "%50" gösterilen savaşlar hep
    // kaybediliyor, "%70" gösterilenler hep kazanılıyordu.
    // 0.60.0 — 1,35'ten 2'ye (Mehmet, 29 Aralık: "Evet, büyüt"): eşit
    // ordularda saldıranın şansı ~%6 iken ~%31 oldu; denge ajanı gösterilen
    // şansların hepsini %10 altında ya da %90 üstünde ölçmüştü.
    LUCK: 2,
    // 0.86.0 — tazminat iki yönde aynı ölçekte (madde 9): barışta kazanan
    // tarafın harp harcaması × pay + price(200); teslimiyette bunun 1,25
    // katı. Eskiden teslimiyet kaybedenin harcamasının 1,5 katı + 150'ydi:
    // yapay zekânın harcaması ölçeksiz kaldığı için tam zafer 14. gün
    // barışının yirmide biri ediyordu, oyuncunun teslimiyeti hazineyi
    // boşaltıyordu.
    REP_WIN: 1.2, // oyuncu kazanınca: oyuncunun harcaması × 1,2
    REP_LOSE: 0.8, // rakip kazanınca: rakibin harcaması × 0,8
    REP_BASE: 200,
    SURRENDER_REP: 1.25,
    // 0.86.0 — cephe uca dayanınca (madde 11, Ö3): geride kalan barış
    // şartı önerir (oyuncu geride kalıyorsa kazanan şart koyar); cephe 10
    // gün uçta kalırsa geride kalan teslim olur. Eskiden cephe 0'da 65–75
    // gün beklenip yorgunluk istikrarı eritiyordu.
    EDGE: 5, // cephe ≤5 ya da ≥95 → uçta
    EDGE_RESET: 15, // cephe 15–85 arasına dönünce uç sayacı sıfırlanır
    EDGE_DAYS: 10,
    HAGGLE: 0.25, // pazarlık: tazminat %25 lehine
    HAGGLE_CHANCE: 0.5,
  };

  // 0.97.0 — Ö4: savaş içi haftalık duruş. Yalnız oyuncunun tarafına
  // uygulanır; rakip ve müttefikler hep dengelidir. power: cephe gücü,
  // ownLoss: kendi kaybı, foeLoss: karşı tarafın kaybı, shift: cephe kayması
  // (iki yönde), cost: günlük harp gideri, morale: günlük moral değişimi.
  // Dengeli bugünkü formülün aynısıdır (eşit orduda ~%31 kararı korunur).
  const STANCES = {
    balanced: {
      power: 1,
      ownLoss: 1,
      foeLoss: 1,
      shift: 1,
      cost: 1,
      morale: 0,
    },
    offense: {
      power: 1.15,
      ownLoss: 1.3,
      foeLoss: 1,
      shift: 1,
      cost: 1.25,
      morale: 0,
    },
    defense: {
      power: 1,
      ownLoss: 0.7,
      foeLoss: 1,
      shift: 0.85,
      cost: 0.9,
      morale: 0,
    },
    delay: {
      power: 1,
      ownLoss: 0.6,
      foeLoss: 0.6,
      shift: 0.4,
      cost: 0.8,
      morale: -0.15,
    },
  };
  const STANCE_IDS = Object.keys(STANCES);
  const STANCE_DAYS = 7; // ilk seçimden sonra duruş haftada bir değişir

  // 0.97.0 — Ö8: savaş hedefi. Kazanan oyuncunun alabileceği barış
  // şartını ve dünyanın tepkisini belirler; kazanma şansına dokunmaz.
  // peace: barışta azami tazminatın payı, surrender: teslimiyet tazminatı
  // (ham barış tazminatının katı), land / landSurrender: alınabilen bölge,
  // reaction: saldırganın günlük tepki kaybı çarpanı, declareDrop: ilanda
  // hedefle ilişki kaybı, bonusSpoil: ≥2 bölge alınınca ek bölge geliri,
  // stability: teslim alınınca ek istikrar. "Toprak" haritaya dokunmaz:
  // bölge yalnız gelirdir (warSpoils). Hedefsiz (eski) savaş bugünkü gibi.
  const WAR_GOALS = {
    reparations: {
      peace: 1,
      surrender: 1.25,
      land: 1,
      landSurrender: 1,
      reaction: 1,
      declareDrop: 40,
      bonusSpoil: 0,
      stability: 0,
    },
    territory: {
      peace: 0.5,
      surrender: 0.625,
      land: 4,
      landSurrender: 4,
      reaction: 1.3,
      declareDrop: 45,
      bonusSpoil: 1,
      stability: 0,
    },
    surrender: {
      peace: 0.6,
      surrender: 1.6,
      land: 2,
      landSurrender: 4,
      reaction: 1.5,
      declareDrop: 50,
      bonusSpoil: 0,
      stability: 4,
    },
  };
  const GOAL_IDS = Object.keys(WAR_GOALS);

  // 0.97.0 — Ö5: koalisyon, oyuncunun saldırdığı savaşta savunanın
  // yanında. Üye başına kuvvetinin ALLY_SHARE × 0,5'i; toplam savunanın
  // cephe kuvvetinin %50'si. Yalnız ilandan önce kurulmuş koalisyon.
  const COALITION_SHARE = 0.5;
  const COALITION_CAP = 0.5;

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function stanceOf(war, side) {
    if (!side?.isPlayer) return STANCES.balanced;
    return STANCES[war?.stance] ?? STANCES.balanced;
  }

  function goalOf(war) {
    return Object.hasOwn(WAR_GOALS, war?.goal ?? "")
      ? WAR_GOALS[war.goal]
      : null;
  }

  // Kazanan oyuncunun bu savaşta alabileceği bölge sayısı (hedefsizde sınır
  // yok).
  function landCap(state, war, winnerIso, kind = "peace") {
    const goal = goalOf(war);
    if (!goal || winnerIso !== isoFor(state?.countryId)) return Infinity;
    return kind === "surrender" ? goal.landSurrender : goal.land;
  }

  function r0(n) {
    return Math.round(n);
  }

  // ---- Kuvvet okuma ------------------------------------------------------
  // Oyuncu: state.military (C3). Rakip: state.worldMil.countries[ISO] (C3).
  // ISO bulunamazsa rakibin eski alanlarından (power/tech) türetilir.
  function forcesOf(state, iso, countryId) {
    const isPlayer = Boolean(
      state && countryId && state.countryId === countryId,
    );
    if (isPlayer) {
      const mil = data.worldMil?.ensure?.(state);
      if (mil) {
        // 4. aşama: paralı askerler karaya, alınan teçhizat ayrı güç olarak
        // eklenir.
        const army = data.army;
        const mercs = Number(state.army?.mercs?.count) || 0;
        return {
          ground: mil.ground + mercs * (army?.MERC_QUALITY ?? 1),
          air: mil.air,
          navy: mil.navy,
          active: mil.active,
          tech: mil.techLevel,
          morale: mil.morale,
          equip: Number(army?.equipPower?.(state)) || 0,
          // 0.84.0 — oyuncunun kendi ordusu (paralı asker ve müttefik
          // hariç): barışta kayıplar bundan düşer.
          own: { ground: mil.ground, air: mil.air, navy: mil.navy },
          isPlayer: true,
          iso,
        };
      }
    }
    const wm = state?.worldMil?.countries?.[iso];
    if (wm) {
      return {
        ground: wm.ground,
        air: wm.air,
        navy: wm.navy,
        active: wm.active,
        tech: wm.techLevel,
        morale: wm.morale,
        isPlayer: false,
        iso,
      };
    }
    // Yedek: eski rakip alanlarından kuvvet türet (kayıt uyumu).
    const rival =
      state?.rivals?.find((r) => isoFor(r.id) === iso) ||
      state?.rivals?.find((r) => r.id === countryId) ||
      null;
    const power = Number(rival?.power) || 3;
    const tech = Number(rival?.tech) || 3;
    const active = r0(power * 25000 + tech * 8000);
    return {
      ground: r0(active * 0.62),
      air: r0(active * 0.2),
      navy: Math.max(0, active - r0(active * 0.62) - r0(active * 0.2)),
      active,
      tech,
      morale: Number(rival?.stability) || 60,
      isPlayer: false,
      iso,
    };
  }

  function sidePower(side) {
    if (!side) return 0;
    // Personel + envanter ağırlığı, teknoloji ve hazır olma çarpanı.
    // 4. aşama: alınan teçhizat (tank, uçak, SİHA) asker eşdeğeri eklenir.
    const branch =
      side.ground * 1 + side.air * 3.2 + side.navy * 3.8 + (side.equip || 0);
    return (
      branch *
      (0.6 + (side.tech || 0) * 0.05) *
      (0.5 + (side.morale || 0) / 200) *
      // 0.45.0 — savunma avantajı ve tahkimat (cephede yalnız).
      (Number.isFinite(side.bonus) && side.bonus > 0 ? side.bonus : 1)
    );
  }

  // Cephedeki güç: saldıran tarafa savaşın talihi uygulanır (eski kayıtlarda
  // talih yok → 1).
  // 0.97.0 — oyuncunun duruşu cephe gücünü çarpar (Ö4).
  function luckyPower(war, side, attackerSide) {
    const luck =
      Number.isFinite(war?.luck) && war.luck > 0 && side === attackerSide
        ? war.luck
        : 1;
    return sidePower(side) * luck * stanceOf(war, side).power;
  }

  // 0.55.0 — kazanma şansı: saldıranın gücü (talih çarpanıyla) savunanın
  // savunma avantajlı gücünü geçerse savaş kazanılır. Talih log-düzgün
  // dağıldığı için şans doğrudan bu oranın logaritmasından gelir.
  function winChanceOf(attackPow, defendPow) {
    if (!(attackPow > 0)) return 0.05;
    if (!(defendPow > 0)) return 0.95;
    const L = Math.log(WAR_CFG.LUCK);
    const need = Math.log((defendPow * WAR_CFG.DEFENSE_BONUS) / attackPow);
    return clamp((L - need) / (2 * L), 0.05, 0.95);
  }

  // 0.27.0: akın şansı savaş istihbaratıyla aynı kuvvet hesabından gelir
  // (eskiden ayrı bir formül vardı: istihbarat %11 derken akın kazanıyordu).
  // Akın kısa bir baskın olduğu için şans %10–%85 arasında tutulur.
  function raidChance(state, countryId) {
    const iso = isoFor(countryId);
    const playerIso = isoFor(state?.countryId);
    if (!iso || !playerIso) return null;
    const mine = sidePower(forcesOf(state, playerIso, state.countryId));
    const theirs = sidePower(forcesOf(state, iso, countryId));
    if (!(mine + theirs > 0)) return 0.5;
    return clamp(winChanceOf(mine, theirs), 0.1, 0.85);
  }

  // ---- Savaş öncesi istihbarat ------------------------------------------
  // Açık kaynak tahmini: gerçek kuvvetler gürültüyle bulanlaştırılır.
  // Güven yüzkesi düşükse bant genişler. C5'te casus raporu bunu daraltır.
  function intel(state, countryId, rng = Math.random) {
    if (
      !state ||
      typeof countryId !== "string" ||
      !countryId ||
      Object.hasOwn(Object.prototype, countryId)
    )
      return { ok: false, error: "bad-target" };
    const iso = isoFor(countryId);
    if (!iso) return { ok: false, error: "no-iso" };
    const real = forcesOf(state, iso, countryId);
    const playerIso = isoFor(state.countryId);

    // Casus raporu varsa güven artar — ama raporun doğruluğu ve yanlış bilgi
    // riski belirleyici (FAZ C5 köprüsü).
    const spyIntel = state.intel?.[iso] || state.intel?.[countryId] || null;
    let confidence;
    // 0.84.0 — raporun güveni yaşla düşer (madde 87, V16): taze değerden
    // 180 günde raporsuz değere doğrusal iner. Eskiden 900 günlük rapor da
    // taze kadar güven veriyordu.
    const reportAge = spyIntel ? spyReportAge(state, spyIntel) : null;
    if (spyIntel) {
      const acc = Number(spyIntel.accuracy);
      const dis = Number(spyIntel.disinfo);
      const fresh = Number.isFinite(acc)
        ? 0.55 +
          Math.min(0.95, acc) * 0.35 -
          (Number.isFinite(dis) ? dis : 0) * 0.5
        : 0.8; // eski kayıt: doğruluk alanı yok → sabit yüksek güven
      const t = clamp(reportAge / SPY_STALE_DAYS, 0, 1);
      confidence = fresh + (OPEN_CONFIDENCE - fresh) * t;
    } else {
      confidence = OPEN_CONFIDENCE;
    }
    // İlişki ne kadar iyiyse açık kaynak o kadar net.
    const rel = state.diplomacy?.find((d) => d.countryId === countryId);
    if (rel && rel.relation > 50) confidence += 0.08;
    confidence = clamp(confidence, 0.3, 0.9);

    const noise = (1 - confidence) * 0.7; // ±%70'e kadar belirsizlik
    const jitter = (v) => r0(v * (1 + (rng() * 2 - 1) * noise));
    const estimate = {
      ground: Math.max(0, jitter(real.ground)),
      air: Math.max(0, jitter(real.air)),
      navy: Math.max(0, jitter(real.navy)),
    };
    estimate.total = estimate.ground + estimate.air + estimate.navy;

    const low = r0(estimate.total * (1 - noise));
    const high = r0(estimate.total * (1 + noise));

    // Kazanma şansı: taraf kuvvetlerinin oranından (tahmini).
    // 0.55.0 — savunanın cephedeki avantajı ve savaşın talihi hesaba katılır.
    const mine = forcesOf(state, playerIso, state.countryId);
    const bareChance = winChanceOf(sidePower(mine), sidePower(real));
    // 0.84.0 — pencere müttefikleri ve seferberliği de sayar (madde 8,
    // Ö1): ilan edilince gelecek müttefik kuvveti hep sayılır, seferberlik
    // ayrı satırda; "%31 için +N asker" eşit güce eksik kara askeri.
    const outlook = attackOutlook(state, countryId);
    const winChance = outlook ? outlook.allyChance : bareChance;

    const risk =
      winChance >= 0.65 ? "low" : winChance >= 0.45 ? "medium" : "high";
    const logisticsEstimate =
      real.tech >= 7 ? "strong" : real.tech >= 4 ? "adequate" : "strained";

    return {
      ok: true,
      iso,
      countryId,
      name:
        data.world?.COUNTRIES?.find((c) => c.id === iso)?.shortName ||
        countryId,
      flag: data.world?.COUNTRIES?.find((c) => c.id === iso)?.flag || "🏳",
      estimate,
      confidence,
      low,
      high,
      winChance,
      bareChance,
      allyChance: outlook ? outlook.allyChance : bareChance,
      mobChance: outlook ? outlook.mobChance : bareChance,
      allies: outlook ? outlook.allies : [],
      coalition: outlook ? outlook.coalition : [],
      troopsFor31: outlook ? outlook.troopsFor31 : null,
      recruitRoom: outlook ? outlook.recruitRoom : null,
      risk,
      logistics: logisticsEstimate,
      source: spyIntel ? "spy" : "open",
      hasSpyIntel: Boolean(spyIntel),
      reportAge,
      reportStale: reportAge !== null && reportAge >= SPY_STALE_DAYS,
      realForces: real, // yalnız test/ iç amaç; UI asla göstermez
      cost: { money: declareCost(state) },
    };
  }

  // 0.84.0 — casus raporunun yaşı (gün). Gün alanı olmayan eski rapor
  // taze sayılır.
  const SPY_STALE_DAYS = 180;
  const OPEN_CONFIDENCE = 0.45;
  function spyReportAge(state, report) {
    const d = Number(report?.day);
    if (!Number.isFinite(d)) return 0;
    return Math.max(0, day0(state) - d);
  }

  // Seferberliğin cepheye katacağı (yedeğin %35'i, moral +6).
  function withMobilization(state, side) {
    const mil = data.worldMil?.ensure?.(state);
    const reserve = Math.max(0, Number(mil?.reserve) || 0);
    return {
      ...side,
      ground: side.ground + r0(reserve * WAR_CFG.MOBILIZE_SHARE),
      morale: clamp((side.morale || 0) + 6, 0, 100),
    };
  }

  // Savunma payı bir kez sayılsın: cephedeki savunanın gücü ×1,3 içerir,
  // winChanceOf da ×1,3 uygular.
  function noDefense(side) {
    return {
      ...side,
      bonus: (Number(side?.bonus) || 1) / WAR_CFG.DEFENSE_BONUS,
    };
  }

  // 0.84.0 — oyuncu bu ülkeye saldırsa cephe nasıl kurulur (Ö1, madde 8):
  // savaş kaydı denemeyle kurulur (state'e eklenmez), müttefikler
  // addAllies'in kuralıyla gelir.
  function attackOutlook(state, countryId) {
    const playerIso = isoFor(state?.countryId);
    const iso = isoFor(countryId);
    if (!playerIso || !iso || playerIso === iso) return null;
    const war = buildWar(
      state,
      state.countryId,
      countryId,
      day0(state),
      () => 0.5,
    );
    const mine = war.sides[playerIso];
    const foe = war.sides[iso];
    if (!mine || !foe) return null;
    const foePow = sidePower(noDefense(foe));
    const allyChance = winChanceOf(sidePower(mine), foePow);
    const mob = withMobilization(state, mine);
    const mobPow = sidePower(mob);
    const mobChance = winChanceOf(mobPow, foePow);
    // Eşit güç (×1 → %31) için eksik kara askeri: alınan askerin cepheye
    // sürülen payı (×0,75) ve kol başına güç çarpanı.
    const perSoldier =
      sidePower({ ...mob, ground: 1, air: 0, navy: 0, equip: 0 }) *
      WAR_CFG.COMMIT_SHARE;
    const gap = foePow - mobPow;
    const troopsFor31 =
      gap > 0 && perSoldier > 0 ? Math.ceil(gap / perSoldier / 100) * 100 : 0;
    return {
      allyChance,
      mobChance,
      troopsFor31,
      recruitRoom: data.worldMil?.recruitRoom?.(state, "ground") ?? null,
      allies: war.allies.map((a) => ({ ...a })),
      // 0.97.0 — Ö5: savunanın yanına gelecek koalisyon üyeleri (şans
      // bunları sayar).
      coalition: (war.coalition ?? []).map((c) => ({ ...c })),
    };
  }

  // 0.84.0 — savunma penceresi (Ö2): rakip ilan edince sefer kuvveti,
  // bugünkü savunma şansı ve kalan seferberlik + tahkimle şans.
  function defenseOutlook(state, warId) {
    const war = state?.wars?.find(
      (w) => w.id === warId && w.phase === "active",
    );
    const playerIso = isoFor(state?.countryId);
    if (!war || war.defender.iso !== playerIso) return null;
    const att = war.sides[war.attacker.iso];
    const def = war.sides[playerIso];
    if (!att || !def) return null;
    const attPow = sidePower(att);
    const chance = 1 - winChanceOf(attPow, sidePower(noDefense(def)));
    let prep = { ...def };
    if (!war.mobilized) prep = withMobilization(state, prep);
    if (!war.fortified)
      prep.bonus = (Number(prep.bonus) || 1) + WAR_CFG.FORTIFY_BONUS;
    const prepChance = 1 - winChanceOf(attPow, sidePower(noDefense(prep)));
    const full = forcesOf(state, war.attacker.iso, war.attacker.countryId);
    return {
      warId: war.id,
      expedition: r0(att.ground + att.air + att.navy),
      expeditionShare: Number.isFinite(war.expedition) ? war.expedition : 100,
      foeTotal: r0((full.ground || 0) + (full.air || 0) + (full.navy || 0)),
      chance,
      prepChance,
      canPrep: !war.mobilized || !war.fortified,
    };
  }

  // ---- Savaş ilanı -------------------------------------------------------
  // 0.26.0: savaş kartında oyuncu "Oyuncu", rakip İngilizce adıyla
  // ("United States") yazıyordu. Ad oyunun kendi ülke verisinden alınır.
  function sideName(state, countryId, iso) {
    if (countryId && countryId === state?.countryId && state?.countryName)
      return state.countryName;
    const own = (data.countries ?? []).find((c) => c.id === countryId);
    if (own) return own.shortName || own.name;
    const world = data.world?.COUNTRIES?.find((c) => c.id === iso);
    if (data.i18n?.getLang?.() === "en")
      return world?.shortName || world?.name || countryId;
    return world?.shortNameTR || world?.nameTR || world?.shortName || countryId;
  }

  function activeWars(state) {
    if (!state || !Array.isArray(state.wars)) return [];
    return state.wars.filter((w) => w.phase === "active");
  }

  function warWith(state, countryId) {
    if (!state || !countryId) return null;
    const iso = isoFor(countryId);
    return (
      activeWars(state).find(
        (w) =>
          w.attacker.countryId === countryId ||
          w.defender.countryId === countryId ||
          (iso && (w.attacker.iso === iso || w.defender.iso === iso)),
      ) || null
    );
  }

  // Savaş kaydını kurar (oyuncu ya da rakip saldırgan olabilir).
  function buildWar(state, attackerId, defenderId, day, rng) {
    const attackerIso = isoFor(attackerId);
    const defenderIso = isoFor(defenderId);

    // Seferberlik: cepheye COMMIT_SHARE kadar kuvvet sürülür.
    const commit = (f) => ({
      ground: r0(f.ground * WAR_CFG.COMMIT_SHARE),
      air: r0(f.air * WAR_CFG.COMMIT_SHARE),
      navy: r0(f.navy * WAR_CFG.COMMIT_SHARE),
      initial: r0(f.active * WAR_CFG.COMMIT_SHARE),
      casualties: 0,
      morale: clamp(
        Number.isFinite(f.morale) ? f.morale : WAR_CFG.MORALE_START,
        0,
        100,
      ),
      logistics: WAR_CFG.LOGISTICS_START,
      spent: 0,
      tech: f.tech || 0,
      // 4. aşama: alınan teçhizatın cepheye sürülen payı.
      equip: r0((f.equip || 0) * WAR_CFG.COMMIT_SHARE),
      equipStart: r0((f.equip || 0) * WAR_CFG.COMMIT_SHARE),
      // 0.84.0 — cepheye sürülen kendi kuvveti (kayıp payı için).
      start: {
        ground: r0((f.own ?? f).ground * WAR_CFG.COMMIT_SHARE),
        air: r0((f.own ?? f).air * WAR_CFG.COMMIT_SHARE),
        navy: r0((f.own ?? f).navy * WAR_CFG.COMMIT_SHARE),
      },
      isPlayer: f.isPlayer,
      bonus: 1,
    });

    const atkForces = forcesOf(state, attackerIso, attackerId);
    const defForces = forcesOf(state, defenderIso, defenderId);

    const war = {
      id: `war-${day}-${Math.floor(rng() * 1e6)}`,
      // 0.68.0 — B5: savaş raporu için başlangıçtaki istikrar.
      stabilityStart: Number.isFinite(state.stability) ? state.stability : null,
      luck: Math.exp((rng() * 2 - 1) * Math.log(WAR_CFG.LUCK)),
      startDay: day,
      lastDay: day,
      phase: "active",
      attacker: {
        iso: attackerIso,
        countryId: attackerId,
        name: sideName(state, attackerId, attackerIso),
      },
      defender: {
        iso: defenderIso,
        countryId: defenderId,
        name: sideName(state, defenderId, defenderIso),
      },
      sides: {
        [attackerIso]: commit(atkForces),
        [defenderIso]: { ...commit(defForces), bonus: WAR_CFG.DEFENSE_BONUS },
      },
      allies: [],
      front: 50, // 50 = denge; >50 saldırgan ilerliyor
      pow: { [attackerIso]: 0, [defenderIso]: 0 }, // tutulan esirler
      occupied: [], // işgal edilen topraklar (defender'a ait)
      ceded: [],
      reaction: 0, // birikmiş uluslararası tepki
      log: [],
      terms: null,
      endedDay: null,
      result: null,
    };
    capExpedition(state, war);
    addAllies(state, war, attackerId, defenderId);
    addCoalition(state, war, attackerId, defenderId, day);
    return war;
  }

  // 0.97.0 — Ö5: oyuncu saldırırken ilandan önce kurulmuş koalisyonun
  // üyeleri (hedef hariç) savunanın cephesine kuvvet yollar. İlk savaş
  // koalisyonu kurar ama kendisi etkilenmez (eşit orduda ~%31 korunur).
  function addCoalition(state, war, attackerId, defenderId, day) {
    war.coalition = [];
    const c = state?.coalition;
    if (!state?.countryId || attackerId !== state.countryId) return;
    if (!c || !Array.isArray(c.members) || !c.members.length) return;
    if (!(Number.isFinite(c.since) && c.since < day)) return;
    const defIso = isoFor(defenderId);
    const def = war.sides[defIso];
    if (!def) return;
    const room0 = (def.ground + def.air + def.navy) * COALITION_CAP;
    let added = 0;
    const share = WAR_CFG.ALLY_SHARE * COALITION_SHARE;
    for (const id of c.members) {
      if (typeof id !== "string" || id === defenderId || id === attackerId)
        continue;
      const iso = isoFor(id);
      if (!iso || iso === defIso || iso === isoFor(attackerId)) continue;
      if (warWith(state, id)) continue;
      const f = forcesOf(state, iso, id);
      let g = r0(f.ground * share);
      let a = r0(f.air * share);
      let n = r0(f.navy * share);
      const room = room0 - added;
      if (room <= 0) break;
      const sum = g + a + n;
      if (!(sum > 0)) continue;
      if (sum > room) {
        const k = room / sum;
        g = r0(g * k);
        a = r0(a * k);
        n = r0(n * k);
      }
      def.ground += g;
      def.air += a;
      def.navy += n;
      def.initial += g + a + n;
      added += g + a + n;
      war.coalition.push({
        countryId: id,
        name: sideName(state, id, iso),
        troops: g + a + n,
      });
    }
  }

  // 0.97.0 — Ö5: oyuncu bir savaşta saldıran taraftayken koalisyon
  // üyeleri oyuncuyla ürün ticareti yapmaz (goods.offerFrom / sell).
  function coalitionEmbargo(state, countryId) {
    if (!data.diplomacy?.inCoalition?.(state, countryId)) return false;
    return activeWars(state).some(
      (w) => w.attacker?.countryId === state.countryId,
    );
  }

  // 0.90.0 — sefer kuvveti tavanı zorluğa göre (V5, Ö7): Kolay 1,2,
  // Normal 1,4 (WAR_CFG.AI_EXPEDITION), Zor 1,6.
  function aiExpedition(state) {
    return (
      data.config?.difficultyOf?.(state)?.expedition ?? WAR_CFG.AI_EXPEDITION
    );
  }

  // 0.84.0 — sefer kuvveti oyuncunun bonussuz gücüne ayarlanır (madde 7).
  // Eskiden savunma payı da (×1,3) çarpana giriyordu: rakip her zaman
  // savunanın 1,82 katıyla geliyor, ordu büyütmek savunmada işe yaramıyordu.
  function capExpedition(state, war) {
    if (war.defender.countryId !== state?.countryId) return;
    const att = war.sides[war.attacker.iso];
    const def = war.sides[war.defender.iso];
    if (!att || !def || att.isPlayer) return;
    const limit = sidePower({ ...def, bonus: 1 }) * aiExpedition(state);
    const now = sidePower(att);
    if (!(now > limit) || !(limit > 0)) return;
    const k = limit / now;
    for (const key of [
      "ground",
      "air",
      "navy",
      "initial",
      "equip",
      "equipStart",
    ])
      if (Number.isFinite(att[key])) att[key] = r0(att[key] * k);
    if (att.start)
      for (const b of ["ground", "air", "navy"])
        att.start[b] = r0((Number(att.start[b]) || 0) * k);
    war.expedition = Math.round(k * 100);
  }

  // 0.45.0 — B1: oyuncunun müttefikleri (ittifak) cepheye kuvvet yollar.
  // Düşmanla ittifakı olan ülke gelmez. Destek en çok oyuncunun kendi
  // cephe kuvveti kadardır.
  function addAllies(state, war, attackerId, defenderId) {
    const playerId = state?.countryId;
    if (!playerId || (attackerId !== playerId && defenderId !== playerId))
      return;
    const foeId = attackerId === playerId ? defenderId : attackerId;
    const myIso = isoFor(playerId);
    const mine = war.sides[myIso];
    if (!mine) return;
    const ownTroops = mine.ground + mine.air + mine.navy;
    let added = 0;
    for (const rel of state.diplomacy ?? []) {
      if (!rel?.alliance || rel.countryId === foeId) continue;
      const iso = isoFor(rel.countryId);
      if (!iso || iso === myIso) continue;
      const f = forcesOf(state, iso, rel.countryId);
      const share = WAR_CFG.ALLY_SHARE;
      let g = r0(f.ground * share);
      let a = r0(f.air * share);
      let n = r0(f.navy * share);
      const room = ownTroops * WAR_CFG.ALLY_CAP - added;
      if (room <= 0) break;
      const sum = g + a + n;
      if (sum > room) {
        const k = room / sum;
        g = r0(g * k);
        a = r0(a * k);
        n = r0(n * k);
      }
      mine.ground += g;
      mine.air += a;
      mine.navy += n;
      mine.initial += g + a + n;
      added += g + a + n;
      war.allies.push({
        countryId: rel.countryId,
        name: sideName(state, rel.countryId, iso),
        troops: g + a + n,
      });
    }
  }

  function mobilizeCost(state) {
    return Math.round(price(state, WAR_CFG.MOBILIZE_COST.money));
  }
  function fortifyCost(state) {
    return Math.round(price(state, WAR_CFG.FORTIFY_COST.money));
  }

  // 0.45.0 — B1: seferberlik. Yedeklerin bir kısmı cepheye çağrılır;
  // savaş başına bir kez, istikrar −4.
  function mobilize(state, warId) {
    const war = state?.wars?.find(
      (w) => w.id === warId && w.phase === "active",
    );
    if (!war) return { ok: false, error: "no-war" };
    if (war.mobilized) return { ok: false, error: "done" };
    const side = war.sides[isoFor(state.countryId)];
    if (!side) return { ok: false, error: "no-side" };
    const cost = mobilizeCost(state);
    if (!(Number(state.money) >= cost)) return { ok: false, error: "no-money" };
    const mil = data.worldMil?.ensure?.(state);
    const reserve = Math.max(0, Number(mil?.reserve) || 0);
    const troops = r0(reserve * WAR_CFG.MOBILIZE_SHARE);
    if (troops <= 0) return { ok: false, error: "no-reserve" };
    state.money -= cost;
    if (mil) mil.reserve = reserve - troops;
    side.ground += troops;
    // Barışta sağ kalan yedekler evlerine (yedeğe) döner.
    war.mobilizedTroops = troops;
    side.morale = clamp((side.morale || 0) + 6, 0, 100);
    state.stability = Math.max(
      0,
      (Number(state.stability) || 0) - WAR_CFG.MOBILIZE_STABILITY,
    );
    war.mobilized = true;
    war.log.push({
      day: day0(state),
      type: "mobilize",
      text: `Seferberlik: ${troops} yedek cepheye çağrıldı.`,
    });
    return { ok: true, troops, cost };
  }

  // 0.45.0 — B1: tahkimat. Yalnız savunan oyuncu, savaş başına bir kez:
  // cephe gücü +%20.
  function fortify(state, warId) {
    const war = state?.wars?.find(
      (w) => w.id === warId && w.phase === "active",
    );
    if (!war) return { ok: false, error: "no-war" };
    if (war.defender.countryId !== state.countryId)
      return { ok: false, error: "not-defender" };
    if (war.fortified) return { ok: false, error: "done" };
    const side = war.sides[isoFor(state.countryId)];
    if (!side) return { ok: false, error: "no-side" };
    const cost = fortifyCost(state);
    if (!(Number(state.money) >= cost)) return { ok: false, error: "no-money" };
    state.money -= cost;
    side.bonus = (Number(side.bonus) || 1) + WAR_CFG.FORTIFY_BONUS;
    war.fortified = true;
    war.log.push({
      day: day0(state),
      type: "fortify",
      text: "Tahkimat kuruldu; savunma gücü arttı.",
    });
    return { ok: true, cost };
  }

  // 0.52.0 — ateşkes: oyuncuyla bu ülke arasında biten son savaştan beri
  // CEASEFIRE_DAYS geçmediyse kalan gün sayısı (yoksa 0).
  function ceasefireRemaining(state, countryId) {
    if (!state || !countryId || !Array.isArray(state.wars)) return 0;
    const today = day0(state);
    let left = 0;
    for (const w of state.wars) {
      if (w?.phase !== "ended" || !Number.isFinite(w.endedDay)) continue;
      const ids = [w.attacker?.countryId, w.defender?.countryId];
      if (!ids.includes(countryId) || !ids.includes(state.countryId)) continue;
      left = Math.max(left, w.endedDay + WAR_CFG.CEASEFIRE_DAYS - today);
    }
    return Math.max(0, left);
  }

  function declareWar(
    state,
    countryId,
    rng = Math.random,
    day = state?.day,
    opts = {},
  ) {
    // FAZ C6 — İZİNSİZ SAVAŞ İLANI YOK: oyuncunun açık onayı olmadan
    // hiçbir kod yolu savaş açamaz (UI onay dialogundan `approved:true` gelir).
    if (opts && opts.approved !== true)
      return { ok: false, error: "not-approved", unauthorized: true };
    if (
      !state ||
      typeof countryId !== "string" ||
      !countryId ||
      Object.hasOwn(Object.prototype, countryId)
    )
      return { ok: false, error: "bad-target" };
    if (state.countryId === countryId) return { ok: false, error: "self" };
    if (state.ended) return { ok: false, error: "ended" };

    const existing = warWith(state, countryId);
    if (existing) return { ok: false, error: "already-at-war" };
    if (activeWars(state).length >= WAR_CFG.MAX_ACTIVE_WARS)
      return { ok: false, error: "too-many-wars" };
    const truce = ceasefireRemaining(state, countryId);
    if (truce > 0) return { ok: false, error: "ceasefire", days: truce };

    const cost = { money: declareCost(state) };
    // 0.0.0-a26 — Y5: bildirim gerçek ilan bedelini yazsın diye bedel de
    // döner (arayüz eskiden yedek 250 birimi gösteriyordu).
    if (!Number.isFinite(state.money) || state.money < cost.money)
      return { ok: false, error: "no-money", cost };

    const attackerIso = isoFor(state.countryId);
    const defenderIso = isoFor(countryId);
    if (!attackerIso || !defenderIso) return { ok: false, error: "no-iso" };

    // 0.97.0 — Ö8: savaş hedefi (arayüz her zaman birini yollar;
    // hedefsiz çağrı eski kurallarla açar).
    const goal =
      opts.goal === undefined || opts.goal === null ? null : opts.goal;
    if (goal !== null && !GOAL_IDS.includes(goal))
      return { ok: false, error: "bad-goal" };

    const rival = state.rivals?.find((r) => r.id === countryId) || null;
    const relation = state.diplomacy?.find((d) => d.countryId === countryId);
    const war = buildWar(state, state.countryId, countryId, day, rng);
    if (goal) war.goal = goal;

    state.money -= cost.money;

    // İlişki çöker; `lastAttackDay` bekleme süresini de yönetir.
    if (relation) {
      relation.relation = Math.max(
        0,
        relation.relation - (goalOf(war)?.declareDrop ?? 40),
      );
      relation.lastAttackDay = day;
      relation.trade = false;
      relation.pact = false;
      relation.alliance = false;
    }

    if (rival) rival.stability = Math.max(20, (rival.stability ?? 50) - 8);

    if (!Array.isArray(state.wars)) state.wars = [];
    state.wars.push(war);

    war.log.push({
      day,
      type: "declare",
      text: "Savaş ilan edildi; seferberlik tamamlandı.",
    });

    syncMapWar(state);
    // 1. aşama: savaş ilanı piyasaları oynatır (altın, dolar, euro) ve
    // tahıl/yağ fiyatlarını yükseltir; bedel merkez bankası defterine yazılır.
    data.centralBank?.record?.(state, "savas", -cost.money);
    // 0.75.0 — V14: oyuncunun kendi ilanı altın ve gümüşü oynatmaz
    // (altına geçip ilan edip satmak ilan bedelini çıkarıyordu); rakiplerin
    // ilanı oynatmaya devam eder.
    data.markets?.shock?.(state, "war", {
      countries: [attackerIso, defenderIso, state.countryId, countryId],
      metals: false,
    });
    data.goods?.shock?.(state, 0.05);
    return { ok: true, war, cost };
  }

  // 0.27.0 — Yapay zekâ savaş ilanı. Eskiden savaş yalnız oyuncunun
  // ilanıyla başlıyordu. Ültimatom süresi dolduğunda (army.js) rakip
  // oyuncuya savaş açar; oyuncu bedel ödemez, savunan taraftır.
  function rivalDeclaresWar(
    state,
    rivalId,
    rng = Math.random,
    day = state?.day,
  ) {
    if (!state || !rivalId || state.ended) return { ok: false, error: "bad" };
    if (rivalId === state.countryId) return { ok: false, error: "self" };
    if (warWith(state, rivalId)) return { ok: false, error: "already-at-war" };
    if (activeWars(state).length >= WAR_CFG.MAX_ACTIVE_WARS)
      return { ok: false, error: "too-many-wars" };
    const relation = state.diplomacy?.find((d) => d.countryId === rivalId);
    if (relation && (relation.pact || relation.alliance))
      return { ok: false, error: "treaty" };
    if (ceasefireRemaining(state, rivalId) > 0)
      return { ok: false, error: "ceasefire" };
    if (!isoFor(rivalId) || !isoFor(state.countryId))
      return { ok: false, error: "no-iso" };
    const war = buildWar(state, rivalId, state.countryId, day, rng);
    war.aiDeclared = true;
    if (relation) {
      relation.relation = Math.max(0, relation.relation - 20);
      relation.lastAttackDay = day;
      relation.trade = false;
    }
    if (!Array.isArray(state.wars)) state.wars = [];
    state.wars.push(war);
    war.log.push({
      day,
      type: "declare",
      text: "Rakip savaş ilan etti; seferberlik tamamlandı.",
    });
    state.stability = Math.max(
      0,
      (Number.isFinite(state.stability) ? state.stability : 50) - 4,
    );
    syncMapWar(state);
    data.markets?.shock?.(state, "war", {
      countries: [war.attacker.iso, war.defender.iso],
    });
    data.goods?.shock?.(state, 0.05);
    return { ok: true, war };
  }

  // ---- Harita vurgusu ----------------------------------------------------
  function syncMapWar(state) {
    const wm = data.worldMap;
    if (!wm || typeof wm.setWarCountries !== "function") return;
    const wars = activeWars(state);
    const warSet = [];
    const occSet = [];
    for (const w of wars) {
      warSet.push(w.attacker.iso, w.defender.iso);
      for (const o of w.occupied) occSet.push(o);
      for (const c of w.ceded) {
        const i = warSet.indexOf(c);
        if (i >= 0) warSet.splice(i, 1);
      }
    }
    wm.setWarCountries([...new Set(warSet)]);
    wm.setOccupiedCountries([...new Set(occSet)]);
  }

  // ---- Günlük savaş turu -------------------------------------------------
  // Kayıp · maliyet · moral · lojistik · cephe · uluslararası tepki ·
  // teslimiyet · savaş yorgunluğu. Her gün yalnız aktif savaşlar için.
  function tickWar(state, rng = Math.random, day = state?.day) {
    const events = [];
    if (!state || !Array.isArray(state.wars)) return { events, wars: [] };

    for (const war of state.wars) {
      if (war.phase !== "active") continue;
      war.lastDay = day;

      const aIso = war.attacker.iso;
      const dIso = war.defender.iso;
      const aSide = war.sides[aIso];
      const dSide = war.sides[dIso];
      if (!aSide || !dSide) continue;

      const sides = [
        { iso: aIso, side: aSide, enemy: dSide, isAggressor: true },
        { iso: dIso, side: dSide, enemy: aSide, isAggressor: false },
      ];

      // 1) Maliyet + lojistik
      for (const s of sides) {
        const forces = s.side.ground + s.side.air + s.side.navy;
        // 0.86.0 — yapay zekânın (hazineden düşülmeyen) harp gideri de
        // gelir ölçeğiyle sayılır: tazminat iki yönde aynı ölçekte (madde 9).
        // 0.97.0 — oyuncunun duruşu gideri çarpar (Ö4).
        const cost =
          (WAR_CFG.DAILY_COST_BASE +
            (forces / 10000) * WAR_CFG.DAILY_COST_PER_10K) *
          (data.config?.costScale?.(state) ?? 1) *
          stanceOf(war, s.side).cost;
        let paid = false;
        if (s.side.isPlayer) {
          if (state.money >= cost) {
            state.money -= cost;
            paid = true;
          }
        } else {
          // YZ ülkeleri de harp giderini karşılar (basitleştirilmiş hazine).
          paid = true;
        }
        s.side.spent = (s.side.spent || 0) + (paid ? cost : 0);
        s.side.logistics = clamp(
          s.side.logistics +
            (paid ? WAR_CFG.LOGISTICS_RECOVER : -WAR_CFG.LOGISTICS_DECAY * 2),
          0,
          100,
        );
        s.side.dailyCost = cost;
        s.side.paidToday = paid;
      }

      // 2) Kayıplar — göreli güç, moral ve lojistiğe bağlı
      for (const s of sides) {
        const forces = s.side.ground + s.side.air + s.side.navy;
        if (forces <= 0) continue;
        const myPow = luckyPower(war, s.side, aSide);
        const enPow = luckyPower(war, s.enemy, aSide);
        const total = myPow + enPow || 1;
        const exposure = enPow / total; // ne kadar baskı yiyor
        const rate =
          WAR_CFG.CASUALTY_BASE *
          (0.55 + exposure) *
          (0.6 + (100 - s.side.logistics) / 200) *
          (1.35 - s.side.morale / 200) *
          (0.7 + rng() * 0.6) *
          // 0.97.0 — duruş: kendi kaybı ve karşı tarafın oyalaması (Ö4).
          stanceOf(war, s.side).ownLoss *
          stanceOf(war, s.enemy).foeLoss;
        const loss = Math.min(forces * WAR_CFG.CASUALTY_CAP, r0(forces * rate));
        // Şubelere dağıtım: kara ağır, hava/deniz hafif.
        const gLoss = r0(loss * 0.7);
        const aLoss = r0(loss * 0.2);
        const nLoss = Math.max(0, loss - gLoss - aLoss);
        s.side.ground = Math.max(0, s.side.ground - gLoss);
        s.side.air = Math.max(0, s.side.air - aLoss);
        s.side.navy = Math.max(0, s.side.navy - nLoss);
        s.side.casualties = (s.side.casualties || 0) + loss;
        // 0.84.0 — kol başına kayıp (barışta ordudan düşer).
        const lost =
          s.side.lost || (s.side.lost = { ground: 0, air: 0, navy: 0 });
        lost.ground += gLoss;
        lost.air += aLoss;
        lost.navy += nLoss;
        // Teçhizat da kayıp oranıyla aşınır.
        if (s.side.equip > 0)
          s.side.equip = Math.max(
            0,
            s.side.equip * (1 - (loss / Math.max(1, forces)) * 0.6),
          );
        s.side.lastLoss = loss;

        // Teslim olanlar esir sayılır (ASKER DEVRALMA YOK — yalnız esir).
        if (loss > 0 && rng() < WAR_CFG.POW_RATIO) {
          const taken = Math.max(1, r0(loss * 0.5));
          const captorIso = s.enemy === aSide ? aIso : dIso;
          war.pow[captorIso] = (war.pow[captorIso] || 0) + taken;
        }

        // 3) Moral: kayıp oranı düşürür, kazanan taraf toparlanır.
        const lossRatio = loss / Math.max(1, forces);
        const winning =
          luckyPower(war, s.side, aSide) >= luckyPower(war, s.enemy, aSide);
        s.side.morale = clamp(
          s.side.morale +
            (winning ? 0.6 : -0.6) -
            lossRatio * 100 * 0.8 +
            (s.side.logistics < 30 ? -1 : 0) +
            stanceOf(war, s.side).morale,
          0,
          100,
        );
      }

      // 4) Cephe kayması
      const aPow = luckyPower(war, aSide, aSide);
      const dPow = luckyPower(war, dSide, aSide);
      const pTotal = aPow + dPow || 1;
      const balance = (aPow - dPow) / pTotal;
      const shift =
        balance *
        WAR_CFG.FRONT_STEP *
        (0.5 + aSide.logistics / 200) *
        (0.6 + dSide.logistics / 200) *
        (0.6 + rng() * 0.8) *
        // 0.97.0 — savunma ve oyalama cepheyi iki yönde yavaşlatır (Ö4).
        stanceOf(war, aSide).shift *
        stanceOf(war, dSide).shift;
      war.front = clamp(war.front + shift, 0, 100);
      const edge = trackEdge(state, war, day);

      // Cephe ilerledikçe toprak işgal edilir (167 ülkenin sınırı yok —
      // burada soyut "cephe" ilerlemesi var; işgal yalnız barışta tescil edilir).
      // 0.35.0 — önde olan taraf karşı tarafın toprağını işgal eder;
      // eskiden yalnız saldıran ilerleyince işgal oluyordu.
      const attackerAhead = war.front >= 50;
      const loserIso = attackerAhead ? dIso : aIso;
      const advance = Math.floor(Math.abs(war.front - 50) / 10);
      const maxOcc = clamp(advance, 0, 4);
      if (war.occupied.some((t) => !String(t).startsWith(`${loserIso}-`)))
        war.occupied = [];
      while (war.occupied.length > maxOcc) war.occupied.pop();
      while (war.occupied.length < maxOcc) {
        const cand = `${loserIso}-${war.occupied.length + 1}`;
        if (war.occupied.includes(cand)) break;
        war.occupied.push(cand);
      }

      // 5) Uluslararası tepki: saldırganın diğer ülkelerle ilişkileri erir.
      const daysInWar = day - war.startDay;
      const decay = Math.max(0.2, 1 - daysInWar / WAR_CFG.MAX_DURATION);
      // 0.97.0 — savaş hedefi tepkiyi büyütür (Ö8: toprak ×1,3,
      // teslimiyet ×1,5).
      const drop = WAR_CFG.REACTION_DROP * decay * (goalOf(war)?.reaction ?? 1);
      war.reaction = (war.reaction || 0) + drop;
      if (state.diplomacy && Array.isArray(state.diplomacy)) {
        for (const rel of state.diplomacy) {
          if (
            rel.countryId === war.attacker.countryId ||
            rel.countryId === war.defender.countryId
          )
            continue;
          // Yalnız saldırgan cezalandırılır (savaş karşıtı kamuoyu).
          if (state.countryId === war.attacker.countryId) {
            rel.relation = Math.max(0, rel.relation - drop);
          }
        }
      }

      // 6) Teslimiyet kontrolü
      const check = (side) => {
        const ratio =
          side.initial > 0
            ? (side.ground + side.air + side.navy) / side.initial
            : 1;
        return (
          ratio < WAR_CFG.SURRENDER_FORCE_RATIO ||
          side.morale < WAR_CFG.SURRENDER_MORALE
        );
      };
      const aBreak = check(aSide);
      const dBreak = check(dSide);

      // 7) Savaş yorgunluğu
      const weariness = daysInWar >= WAR_CFG.MAX_DURATION;

      // Kayıt
      if (day % 5 === 0 || aBreak || dBreak || weariness) {
        war.log.push({
          day,
          type: "tick",
          text: `Cephe ${Math.round(war.front)} · kayıp A:${aSide.casualties} D:${dSide.casualties} · esir A:${war.pow[aIso] || 0} D:${war.pow[dIso] || 0}`,
        });
      }

      events.push({
        day,
        warId: war.id,
        aBreak,
        dBreak,
        weariness,
        front: war.front,
        aLoss: aSide.lastLoss || 0,
        dLoss: dSide.lastLoss || 0,
        aMorale: aSide.morale,
        dMorale: dSide.morale,
        cost: aSide.dailyCost || 0,
        // 0.86.0 — cephe uçta: kaç gündür, geride kalan, yeni teklif.
        edgeDays: edge.days,
        edgeLoser: edge.loser,
        edgeEnd: edge.end,
        offerNew: edge.offerNew,
      });
    }

    syncMapWar(state);
    return { events, wars: state.wars };
  }

  // ---- Teslimiyet --------------------------------------------------------
  // Otomatik ASKER DEVRALMA YOK: teslimiyette yalnız toprak, tazminat ve
  // esir hükümleri uygulanır; ordular kendi ülkelerinde kalır.
  function surrender(state, warId, byCountryId, rng = Math.random) {
    const war = state?.wars?.find(
      (w) => w.id === warId && w.phase === "active",
    );
    if (!war) return { ok: false, error: "no-war" };
    const byIso = isoFor(byCountryId);
    if (!byIso) return { ok: false, error: "no-iso" };
    const loserIso =
      byIso === war.attacker.iso ? war.attacker.iso : war.defender.iso;
    const winnerIso =
      loserIso === war.attacker.iso ? war.defender.iso : war.attacker.iso;
    const loserSide = war.sides[loserIso];
    const winnerSide = war.sides[winnerIso];
    if (!loserSide || !winnerSide) return { ok: false, error: "bad-sides" };

    // Varsayılan ağır teslimiyet şartları: barış tazminatının 1,25 katı
    // (0.86.0, madde 9).
    const maxRep = surrenderReparations(state, war, winnerIso);
    const terms = {
      kind: "surrender",
      reparations: maxRep,
      // 0.97.0 — Ö8: kazanan oyuncunun hedefi bölge sayısını sınırlar.
      territory: war.occupied.slice(
        0,
        landCap(state, war, winnerIso, "surrender"),
      ),
      powExchange: true,
      recoveryDays: WAR_CFG.RECOVERY_DAYS,
      loser: loserIso,
      winner: winnerIso,
    };
    const res = settlePeace(state, war, terms, rng, day0(state));
    return { ok: true, ...res, terms };
  }

  // 0.75.0 — savaşı oyuncu mu açtı (rakibin ilanı değil)?
  function playerDeclared(state, war) {
    return Boolean(
      war &&
      !war.aiDeclared &&
      state?.countryId &&
      war.attacker?.countryId === state.countryId,
    );
  }

  function day0(state) {
    return Number.isFinite(state?.day) ? state.day : 1;
  }

  // 0.86.0 — barış tazminatı: kazanan tarafın harp harcaması × pay +
  // price(200). Oyuncu kazanınca pay 1,2, rakip kazanınca 0,8. Harcama iki
  // tarafta da gelir ölçeğiyle birikir (tickWar).
  function rawPeaceReparations(state, war, winnerIso) {
    const side = war?.sides?.[winnerIso];
    if (!side) return 0;
    const k = side.isPlayer ? WAR_CFG.REP_WIN : WAR_CFG.REP_LOSE;
    return Math.max(
      0,
      r0((Number(side.spent) || 0) * k + price(state, WAR_CFG.REP_BASE)),
    );
  }

  // 0.97.0 — Ö8: kazanan oyuncunun hedefi barış tazminatını çarpar
  // (tazminat ×1, toprak ×0,5, teslimiyet ×0,6).
  function peaceReparations(state, war, winnerIso) {
    const raw = rawPeaceReparations(state, war, winnerIso);
    const goal = war?.sides?.[winnerIso]?.isPlayer ? goalOf(war) : null;
    return goal ? r0(raw * goal.peace) : raw;
  }

  // Teslimiyette barış tazminatının 1,25 katı (iki yönde de). 0.97.0 —
  // kazanan oyuncunun hedefi katı belirler (toprak 0,625, teslimiyet 1,6).
  function surrenderReparations(state, war, winnerIso) {
    const goal = war?.sides?.[winnerIso]?.isPlayer ? goalOf(war) : null;
    return r0(
      rawPeaceReparations(state, war, winnerIso) *
        (goal ? goal.surrender : WAR_CFG.SURRENDER_REP),
    );
  }

  // Oyuncu teslim olursa ödeyeceği (hazine yetmezse hazine kadar).
  function surrenderCost(state, warId) {
    const war = state?.wars?.find((w) => w.id === warId);
    const playerIso = isoFor(state?.countryId);
    if (!war || !playerIso) return 0;
    const winnerIso =
      playerIso === war.attacker.iso ? war.defender.iso : war.attacker.iso;
    const due = surrenderReparations(state, war, winnerIso);
    // 0.75.0 — V14: hazine yetmezse kalanı rezervden ödenir.
    const can =
      Number(data.centralBank?.wealth?.(state)) ||
      Math.max(0, Number(state.money) || 0);
    return Math.min(due, can);
  }

  // 0.86.0 — toparlanma günü: 0 da geçerli bir seçim (madde 43). Eskiden
  // `Number(0) || 30` 0'ı 30 yapıyordu.
  function recoveryDaysOf(value) {
    const n =
      value === null || value === undefined || value === ""
        ? NaN
        : Number(value);
    return clamp(r0(Number.isFinite(n) ? n : WAR_CFG.RECOVERY_DAYS), 0, 180);
  }

  // 0.86.0 — işgal bölgesinin adı (madde 43). Eskiden pencerede
  // "DEU-1, DEU-2" gibi iç kodlar yazıyordu. Adı olmayan ülkede
  // "<ülke> · N. bölge".
  const TERRITORY_NAMES = {
    TUR: [
      ["Trakya", "Thrace"],
      ["Doğu Karadeniz", "Eastern Black Sea"],
      ["Kars ve Ardahan", "Kars and Ardahan"],
      ["Ege kıyısı", "Aegean coast"],
    ],
    DEU: [
      ["Schleswig-Holstein", "Schleswig-Holstein"],
      ["Saarland", "Saarland"],
      ["Saksonya", "Saxony"],
      ["Bavyera Ormanı", "Bavarian Forest"],
    ],
    JPN: [
      ["Okinawa", "Okinawa"],
      ["Tsushima", "Tsushima"],
      ["Hokkaido", "Hokkaido"],
      ["Kyushu", "Kyushu"],
    ],
    USA: [
      ["Alaska", "Alaska"],
      ["Hawaii", "Hawaii"],
      ["Guam", "Guam"],
      ["Porto Riko", "Puerto Rico"],
    ],
    BRA: [
      ["Roraima", "Roraima"],
      ["Acre", "Acre"],
      ["Amapá", "Amapá"],
      ["Fernando de Noronha", "Fernando de Noronha"],
    ],
    IND: [
      ["Andaman ve Nikobar", "Andaman and Nicobar"],
      ["Lakşadvip", "Lakshadweep"],
      ["Goa", "Goa"],
      ["Gujarat kıyısı", "Gujarat coast"],
    ],
  };
  function territoryName(state, code) {
    const m = /^([A-Z]{3})-(\d+)$/.exec(String(code ?? ""));
    if (!m) return String(code ?? "");
    const en = data.i18n?.getLang?.() === "en";
    const named = TERRITORY_NAMES[m[1]]?.[Number(m[2]) - 1];
    if (named) return en ? named[1] : named[0];
    const owner =
      state?.countryId && isoFor(state.countryId) === m[1]
        ? state.countryId
        : (data.countries ?? []).find((c) => isoFor(c.id) === m[1])?.id;
    const name = sideName(state, owner || m[1], m[1]);
    return en ? `${name} · region ${m[2]}` : `${name} · ${m[2]}. bölge`;
  }

  // 0.86.0 — cephe uç sayacı (madde 11, Ö3). Cephe ≤5 ya da ≥95'e
  // dayanınca sayaç başlar, 15–85 arasına dönünce sıfırlanır. Uçtaki savaşta
  // geride kalan barış şartı önerir (oyuncu geride kalıyorsa kazanan şart
  // koyar); 10 gün uçta kalınca geride kalan teslim olur (actions.js).
  function trackEdge(state, war, day) {
    const out = { days: null, loser: null, end: false, offerNew: false };
    const f = Number(war.front);
    const atEdge = f <= WAR_CFG.EDGE || f >= 100 - WAR_CFG.EDGE;
    if (f > WAR_CFG.EDGE_RESET && f < 100 - WAR_CFG.EDGE_RESET) {
      war.edgeSince = null;
      war.offer = null;
      war.offerClosed = false;
      return out;
    }
    if (atEdge && !Number.isFinite(war.edgeSince)) war.edgeSince = day;
    if (!Number.isFinite(war.edgeSince)) return out;
    out.days = Math.max(0, day - war.edgeSince);
    out.loser = f < 50 ? war.attacker.iso : war.defender.iso;
    out.end = out.days >= WAR_CFG.EDGE_DAYS;
    const playerIso = isoFor(state?.countryId);
    const mine =
      playerIso &&
      (war.attacker.iso === playerIso || war.defender.iso === playerIso);
    // Teklif 14 gün kuralını beklemez: tutarı harp harcamasından geldiği
    // için erken teklif ilan bedelini karşılamaz (ilan–barış hilesi yok).
    if (mine && !out.end && !war.offer && !war.offerClosed) {
      const winner =
        out.loser === war.attacker.iso ? war.defender.iso : war.attacker.iso;
      war.offer = {
        day,
        from: out.loser,
        winner,
        playerWinning: winner === playerIso,
        reparations: peaceReparations(state, war, winner),
        territory: war.occupied.slice(0, landCap(state, war, winner)),
        haggled: false,
      };
      out.offerNew = true;
    }
    return out;
  }

  function activeOffer(state, warId) {
    const war = state?.wars?.find(
      (w) => w.id === warId && w.phase === "active",
    );
    if (!war) return { error: "no-war" };
    if (!war.offer) return { war, error: "no-offer" };
    return { war, offer: war.offer };
  }

  // Teklifi kabul et: teklifteki tazminat ve bütün işgal edilen toprak.
  function acceptOffer(state, warId, rng = Math.random) {
    const { war, offer, error } = activeOffer(state, warId);
    if (error) return { ok: false, error };
    // Kayıttan gelen teklif adil tutarın %25 üstüne çıkamaz.
    const cap = r0(
      peaceReparations(state, war, offer.winner) * (1 + WAR_CFG.HAGGLE),
    );
    const terms = {
      kind: "peace",
      reparations: clamp(r0(Number(offer.reparations) || 0), 0, cap),
      territory: war.occupied.slice(0, landCap(state, war, offer.winner)),
      powExchange: true,
      recoveryDays: WAR_CFG.RECOVERY_DAYS,
      winner: offer.winner,
      offer: true,
    };
    const result = settlePeace(state, war, terms, rng, day0(state));
    data.markets?.shock?.(state, "peace", {});
    return result;
  }

  // Pazarlık: %50 şansla tazminat oyuncunun lehine %25 değişir ve barış
  // imzalanır; tutmazsa teklif geri çekilir (savaş sürer, cephe uçta
  // kalırsa 10 gün dolunca geride kalan yine teslim olur).
  function haggleOffer(state, warId, rng = Math.random) {
    const { war, offer, error } = activeOffer(state, warId);
    if (error) return { ok: false, error };
    if (offer.haggled) return { ok: false, error: "haggled" };
    if (!(rng() < WAR_CFG.HAGGLE_CHANCE)) {
      war.offer = null;
      war.offerClosed = true;
      return { ok: true, accepted: false };
    }
    offer.haggled = true;
    offer.reparations = r0(
      (Number(offer.reparations) || 0) *
        (offer.playerWinning ? 1 + WAR_CFG.HAGGLE : 1 - WAR_CFG.HAGGLE),
    );
    const res = acceptOffer(state, warId, rng);
    return { ...res, accepted: Boolean(res.ok) };
  }

  function rejectOffer(state, warId) {
    const { war, error } = activeOffer(state, warId);
    if (error) return { ok: false, error };
    war.offer = null;
    war.offerClosed = true;
    return { ok: true };
  }

  // ---- Barış -------------------------------------------------------------
  // Şartlar: tazminat + toprak + esir değişimi + toparlanma.
  function peaceOptions(state, warId) {
    const war = state?.wars?.find((w) => w.id === warId);
    if (!war) return { ok: false, error: "no-war" };
    const aIso = war.attacker.iso;
    const dIso = war.defender.iso;
    const aSide = war.sides[aIso];
    const dSide = war.sides[dIso];
    const playerIso = isoFor(state.countryId);
    const playerSide = war.sides[playerIso];
    const isPlayerAttacker = playerIso === aIso;

    // 0.52.0 — cephe tam 50'deyse kimse kazanmıyor: tazminatsız barış.
    const winnerIso = war.front > 50 ? aIso : war.front < 50 ? dIso : null;
    const tie = winnerIso === null;
    const playerWinning = winnerIso === playerIso;
    const duration = day0(state) - war.startDay;
    const earlyDays = Math.max(0, WAR_CFG.PEACE_MIN_DAYS - duration);
    return {
      ok: true,
      warId,
      isPlayerAttacker,
      // 0.26.0: kaybeden taraf tazminat öder. Eskiden oyuncu ezilse bile
      // tazminat alanı "isteyeceğin" gibi duruyordu ve bedeli oyuncu ödüyordu.
      playerWinning,
      tie,
      // 0.52.0 — rakip ilk PEACE_MIN_DAYS gün barışa yanaşmaz (teslim olmak
      // her zaman mümkün). Tazminatın taban payı gelirle büyür.
      earlyDays,
      reparationsDue:
        playerWinning || tie ? 0 : peaceReparations(state, war, winnerIso),
      front: war.front,
      duration,
      powHeld: war.pow[playerIso] || 0, // oyuncunun tuttuğu esir
      powAgainst: war.pow[isPlayerAttacker ? dIso : aIso] || 0,
      occupied: [...war.occupied],
      canOffer: Boolean(playerSide),
      maxReparations: playerWinning
        ? peaceReparations(state, war, winnerIso)
        : 0,
      // 0.86.0 — kaybeden toprak seçemez (madde 10): işgal edilen
      // bölgelerin hepsi gider; kazanan hangilerini alacağını seçer.
      territoryChoice: playerWinning,
      // 0.97.0 — Ö8: hedef ve kazanan oyuncunun alabileceği bölge.
      goal: goalOf(war) ? war.goal : null,
      landCap: playerWinning ? landCap(state, war, winnerIso) : null,
      offer: war.offer ? { ...war.offer } : null,
      sides: {
        [aIso]: {
          ground: aSide.ground,
          air: aSide.air,
          navy: aSide.navy,
          casualties: aSide.casualties || 0,
          morale: aSide.morale,
          logistics: aSide.logistics,
        },
        [dIso]: {
          ground: dSide.ground,
          air: dSide.air,
          navy: dSide.navy,
          casualties: dSide.casualties || 0,
          morale: dSide.morale,
          logistics: dSide.logistics,
        },
      },
      defaults: {
        reparations: 0,
        territory: [],
        powExchange: true,
        recoveryDays: WAR_CFG.RECOVERY_DAYS,
      },
    };
  }

  function makePeace(state, warId, termsIn = {}, rng = Math.random) {
    const war = state?.wars?.find(
      (w) => w.id === warId && w.phase === "active",
    );
    if (!war) return { ok: false, error: "no-war" };
    const opts = peaceOptions(state, warId);
    if (!opts.ok) return opts;
    if (opts.earlyDays > 0)
      return { ok: false, error: "too-early", days: opts.earlyDays };
    const terms = {
      kind: "peace",
      // 0.52.0 — tazminat pencerede gösterilen azamiyle sınırlı.
      reparations: clamp(
        r0(Number(termsIn.reparations) || 0),
        0,
        opts.maxReparations,
      ),
      // 0.97.0 — Ö8: hedefin bölge sınırı (hedefsizde sınır yok).
      territory: Array.isArray(termsIn.territory)
        ? [...new Set(termsIn.territory)]
            .filter((t) => war.occupied.includes(t))
            .slice(0, opts.landCap ?? Infinity)
        : [],
      powExchange: termsIn.powExchange !== false,
      recoveryDays: recoveryDaysOf(termsIn.recoveryDays),
    };
    if (!opts.playerWinning) {
      terms.reparations = opts.reparationsDue;
      // 0.86.0 — kaybeden toprak seçemez (madde 10): eskiden kutular
      // kaldırılınca hiç toprak gitmiyordu.
      terms.territory = [...war.occupied];
    }
    if (opts.tie) {
      // Beyaz barış: kimse tazminat ödemez, toprak el değiştirmez.
      terms.reparations = 0;
      terms.territory = [];
      terms.white = true;
    }
    const result = settlePeace(state, war, terms, rng, day0(state));
    // 0.75.0 — oyuncunun açtığı savaşın barışı da altını oynatmaz.
    data.markets?.shock?.(state, "peace", {
      metals: !playerDeclared(state, war),
    });
    return result;
  }

  // Barışın uygulanması — TÜM hükümler burada.
  function settlePeace(state, war, terms, rng, day) {
    const aIso = war.attacker.iso;
    const dIso = war.defender.iso;
    const playerIso = isoFor(state.countryId);
    const winnerIso = terms.winner || (war.front > 50 ? aIso : dIso);
    const loserIso = winnerIso === aIso ? dIso : aIso;

    // --- Tazminat -------------------------------------------------------
    const rep = terms.reparations || 0;
    let repPaid = 0;
    if (rep > 0) {
      if (loserIso === playerIso) {
        // 0.75.0 — V14: hazine yetmezse kalanı rezervden satılarak
        // ödenir (eskiden hazineyi rezerve park eden tazminatı atlatıyordu).
        const short = rep - Math.max(0, state.money);
        if (short > 0) data.centralBank?.liquidate?.(state, short);
        repPaid = Math.min(rep, Math.max(0, state.money));
        state.money -= repPaid;
      } else if (winnerIso === playerIso) {
        repPaid = rep;
        state.money += rep;
      }
      // YZ tarafı için parasal hareket yok (oyun parası yalnız oyuncuda).
    }

    // --- Toprak ---------------------------------------------------------
    // İşgal edilen bölgeler tescil edilir; ASKER DEVRALMA YOK.
    // 0.35.0 — yalnız kaybedenin işgal edilen toprağı devredilir ve
    // oyuncunun gelirini her bölge için %2 değiştirir (en çok ±%10).
    const ceded = [...(terms.territory || [])].filter((t) =>
      String(t).startsWith(`${loserIso}-`),
    );
    war.occupied = war.occupied.filter((t) => !ceded.includes(t));
    for (const t of ceded) if (!war.ceded.includes(t)) war.ceded.push(t);
    const spoilsBefore = Number(state.warSpoils) || 0;
    if (ceded.length && (winnerIso === playerIso || loserIso === playerIso)) {
      const sign = winnerIso === playerIso ? 1 : -1;
      // 0.97.0 — Ö8: toprak hedefiyle ≥2 bölge alan oyuncuya +1 bölge
      // geliri (yalnız gelir; harita değişmez).
      const goal = winnerIso === playerIso ? goalOf(war) : null;
      const bonus = goal?.bonusSpoil && ceded.length >= 2 ? goal.bonusSpoil : 0;
      state.warSpoils = clamp(
        (Number(state.warSpoils) || 0) + sign * ceded.length + bonus,
        -SPOILS_MAX,
        SPOILS_MAX,
      );
    }
    // 0.97.0 — Ö8: teslimiyet hedefinde rakip teslim olunca istikrar +4.
    if (
      terms.kind === "surrender" &&
      winnerIso === playerIso &&
      goalOf(war)?.stability &&
      Number.isFinite(state.stability)
    )
      state.stability = clamp(state.stability + goalOf(war).stability, 0, 100);

    // --- Esir -----------------------------------------------------------
    // Esirler serbest bırakılır / değiş tokuş edilir. Asker kuvveti
    // DEVRALINMAZ; yalnız tutulan esir sayısı sıfırlanır.
    const powReleased = { ...war.pow };
    if (terms.powExchange !== false) {
      war.pow[aIso] = 0;
      war.pow[dIso] = 0;
    }

    // --- Toparlanma -----------------------------------------------------
    const recoveryEndDay = day + (terms.recoveryDays || 0);
    for (const iso of [aIso, dIso]) {
      const side = war.sides[iso];
      if (side) {
        // Barış sonrası moral/lojistik yavaş toparlanır (tickWar'da da
        // sürer; burada anında kısmi iyileşme).
        side.morale = clamp(side.morale + 8, 0, 100);
        side.logistics = clamp(side.logistics + 15, 0, 100);
      }
      if (!state.warRecovery) state.warRecovery = {};
      state.warRecovery[iso] = recoveryEndDay;
    }

    // Oyuncunun kendi ordusu: cephedeki moral orduya geçer; seferberlikle
    // çağrılan yedeklerin sağ kalanları yedeğe döner, kayıpların yarısı
    // yedekten karşılanır. 0.56.0 — eskiden yedek bir daha dönmüyordu;
    // yedek ve moral yaklaşık bir yılda toparlanır (worldMil.tickPlayer).
    // 0.84.0 — kayıplar iki tarafın ordusundan düşer (madde 6). Eskiden
    // dünya ordusuna hiç dokunulmuyor, oyuncuda yalnız yedekten kaybın yarısı
    // düşülüyordu. Cephedeki kayıp payı (kayıp ÷ sürülen kuvvet) sürülen
    // kendi kuvvetine uygulanır; müttefik ve paralı asker payı oyuncunun
    // ordusundan düşmez. Rakip kaybını bir yılda geri alır (worldMil).
    const losses = applyLosses(state, war, day);
    if (playerIso === aIso || playerIso === dIso) {
      const pSide = war.sides[playerIso];
      const mil = data.worldMil?.ensure?.(state);
      if (pSide && mil) {
        const frac = lossFraction(war, pSide);
        const home = r0((Number(war.mobilizedTroops) || 0) * (1 - frac));
        mil.reserve = Math.max(0, (Number(mil.reserve) || 0) + home);
        mil.morale = clamp(pSide.morale, 0, 100);
      }
      // 0.68.0 — B5: barıştan sonra Kayıtlar'a "bu savaş sana neye mal
      // oldu" kartı düşer (actions.js warReports).
      war.report = {
        days: Math.max(1, day - (Number(war.startDay) || day)),
        won: winnerIso === playerIso,
        casualties: r0(Number(pSide?.casualties) || 0),
        initial: r0(Number(pSide?.initial) || 0),
        repPaid: loserIso === playerIso ? repPaid : 0,
        repGot: winnerIso === playerIso ? repPaid : 0,
        territory: ceded.length * (winnerIso === playerIso ? 1 : -1),
        // 0.86.0 — gelire gerçekten yansıyan bölge sayısı (madde 46):
        // ganimet tavandayken (+5) rapor "+2 bölge" deyip etkisiz kalıyordu.
        spoils: (Number(state.warSpoils) || 0) - spoilsBefore,
        morale: mil ? r0(mil.morale) : null,
        reserve: mil ? r0(mil.reserve) : null,
        armyLost: losses?.[playerIso] ?? null,
        stability: Number.isFinite(war.stabilityStart)
          ? Math.round(state.stability - war.stabilityStart)
          : null,
        // 0.97.0 — Ö8: savaşın hedefi (hedefsiz eski savaşta null).
        goal: goalOf(war) ? war.goal : null,
        shown: false,
      };
    }

    war.phase = "ended";
    war.offer = null;
    war.edgeSince = null;
    war.endedDay = day;
    war.terms = terms;
    war.result = terms.kind === "surrender" ? "surrender" : "peace";
    war.winner = winnerIso;
    war.loser = loserIso;
    war.powReleased = powReleased;
    war.log.push({
      day,
      type: "peace",
      text:
        terms.kind === "surrender"
          ? "Teslimiyet kabul edildi; barış sağlandı."
          : "Barış anlaşması imzalandı.",
    });

    // İlişkiler: barış sonrası kısmi normalleşme.
    // 0.52.0 — karşı taraf her zaman oyuncu olmayan ülkedir. Eskiden
    // kaybeden tarafa göre seçiliyordu; oyuncu saldırıp kaybedince kendi
    // ülkesini arıyor ve ilişki hiç düzelmiyordu.
    const foeId =
      war.attacker.countryId === state.countryId
        ? war.defender.countryId
        : war.attacker.countryId;
    const rel = state.diplomacy?.find((d) => d.countryId === foeId);
    if (rel) {
      rel.relation = clamp(rel.relation + 25, 0, 100);
      rel.lastAttackDay = undefined;
    }

    syncMapWar(state);
    return {
      ok: true,
      warId: war.id,
      terms,
      winner: winnerIso,
      loser: loserIso,
      reparations: repPaid,
      ceded,
      powReleased,
      recoveryEndDay,
      noTroopTakeover: true, // asker devralınmadı — sözleşme gereği
    };
  }

  // Cephedeki kayıp payı: kayıp ÷ (sürülen kuvvet + seferberlik).
  function lossFraction(war, side) {
    const isPlayer = Boolean(side?.isPlayer);
    const base =
      (Number(side?.initial) || 0) +
      (isPlayer ? Number(war?.mobilizedTroops) || 0 : 0);
    if (!(base > 0)) return 0;
    return clamp((Number(side.casualties) || 0) / base, 0, 1);
  }

  // Sürülen kendi kuvveti (eski kayıttaki savaşta `start` yok: bugünkü
  // ordunun sürülen payı sayılır).
  function committedOwn(state, war, iso) {
    const side = war.sides[iso];
    if (side?.start) return side.start;
    const f = forcesOf(
      state,
      iso,
      iso === war.attacker.iso
        ? war.attacker.countryId
        : war.defender.countryId,
    );
    const src = f.own ?? f;
    return {
      ground: r0((Number(src.ground) || 0) * WAR_CFG.COMMIT_SHARE),
      air: r0((Number(src.air) || 0) * WAR_CFG.COMMIT_SHARE),
      navy: r0((Number(src.navy) || 0) * WAR_CFG.COMMIT_SHARE),
    };
  }

  function applyLosses(state, war, day) {
    const mil = data.worldMil;
    if (!mil) return null;
    const playerIso = isoFor(state.countryId);
    const out = {};
    for (const iso of [war.attacker.iso, war.defender.iso]) {
      const side = war.sides[iso];
      if (!side) continue;
      const frac = lossFraction(war, side);
      if (!(frac > 0)) continue;
      const own = committedOwn(state, war, iso);
      const loss = {
        ground: own.ground * frac,
        air: own.air * frac,
        navy: own.navy * frac,
      };
      out[iso] =
        iso === playerIso
          ? mil.applyPlayerLosses?.(state, loss)
          : mil.applyWorldLosses?.(state, iso, loss, day);
    }
    return out;
  }

  const SPOILS_MAX = 5;
  const SPOILS_DECAY_DAYS = 180;
  // 0.56.0 — toprak kaybının gelir cezası kalıcı değil: savaşsız geçen her
  // 180 günde bir adım (%2) geri gelir. Eskiden −5'te (gelir −%10) sonsuza
  // dek kalıyordu. Kazanılan toprağın getirisi kalır.
  function decaySpoils(state) {
    const n = Number(state?.warSpoils) || 0;
    if (n >= 0 || activeWars(state).length) return false;
    let last = 0;
    for (const w of state.wars || [])
      if (w?.phase === "ended" && Number.isFinite(w.endedDay))
        last = Math.max(last, w.endedDay);
    const since = day0(state) - last;
    if (since <= 0 || since % SPOILS_DECAY_DAYS !== 0) return false;
    state.warSpoils = n + 1;
    return true;
  }
  const SPOILS_STEP = 0.02;
  function spoilsFactor(state) {
    const n = clamp(Number(state?.warSpoils) || 0, -SPOILS_MAX, SPOILS_MAX);
    return 1 + n * SPOILS_STEP;
  }

  // Oyuncunun toparlanma durumu (barış sonrası savaş yorgunluğu).
  // Kayıt uyumu: eski v1/v2/v3 kayıtlarında savaş alanı yok.
  function normalizeState(state) {
    if (!state) return state;
    if (!Array.isArray(state.wars)) state.wars = [];
    // Bozuk/eksik savaş kayıtlarını temizle, aktif olanları koru.
    state.wars = state.wars.filter(
      (w) =>
        w &&
        typeof w === "object" &&
        typeof w.id === "string" &&
        w.attacker &&
        w.defender &&
        w.sides &&
        (w.phase === "active" || w.phase === "ended"),
    );
    // 0.86.0 — cephe uç sayacı ve barış teklifi (eski kayıtta yok).
    for (const w of state.wars) {
      if (!Number.isFinite(w.edgeSince)) w.edgeSince = null;
      const o = w.offer;
      const okOffer =
        w.phase === "active" &&
        o &&
        typeof o === "object" &&
        typeof o.winner === "string" &&
        w.sides[o.winner] &&
        Number.isFinite(Number(o.reparations));
      w.offer = okOffer
        ? {
            ...o,
            reparations: Math.max(0, r0(Number(o.reparations))),
            playerWinning: Boolean(o.playerWinning),
            haggled: Boolean(o.haggled),
            territory: Array.isArray(o.territory)
              ? o.territory.filter((t) => typeof t === "string")
              : [],
          }
        : null;
      w.offerClosed = Boolean(w.offerClosed);
      // 0.97.0 — duruş (Ö4), hedef (Ö8) ve koalisyon desteği (Ö5); eski
      // kayıtta yok: dengeli, hedefsiz, boş.
      if (!Object.hasOwn(STANCES, w.stance ?? "")) w.stance = "balanced";
      if (!Number.isInteger(w.stanceDay)) w.stanceDay = null;
      w.stanceChanges = Math.max(0, Math.floor(Number(w.stanceChanges) || 0));
      if (!Object.hasOwn(WAR_GOALS, w.goal ?? "")) w.goal = null;
      w.coalition = Array.isArray(w.coalition)
        ? w.coalition
            .filter(
              (c) =>
                c &&
                typeof c === "object" &&
                typeof c.countryId === "string" &&
                Number.isFinite(Number(c.troops)),
            )
            .map((c) => ({
              countryId: c.countryId,
              name: typeof c.name === "string" ? c.name : c.countryId,
              troops: Math.max(0, Math.round(Number(c.troops))),
            }))
        : [];
    }
    if (!state.warRecovery || typeof state.warRecovery !== "object")
      state.warRecovery = {};
    return state;
  }

  // 0.97.0 — Ö4: duruşun yeniden seçilmesine kalan gün (ilk seçim
  // hemen; sonra 7 günde bir).
  function stanceWait(state, warId) {
    const war = state?.wars?.find((w) => w.id === warId);
    if (!war || !Number.isInteger(war.stanceDay)) return 0;
    return Math.max(0, war.stanceDay + STANCE_DAYS - day0(state));
  }

  function setStance(state, warId, stance) {
    const war = state?.wars?.find(
      (w) => w.id === warId && w.phase === "active",
    );
    if (!war) return { ok: false, error: "no-war" };
    const playerIso = isoFor(state.countryId);
    if (war.attacker.iso !== playerIso && war.defender.iso !== playerIso)
      return { ok: false, error: "no-side" };
    if (!Object.hasOwn(STANCES, stance ?? ""))
      return { ok: false, error: "bad-stance" };
    if ((war.stance ?? "balanced") === stance)
      return { ok: false, error: "same" };
    const wait = stanceWait(state, warId);
    if (wait > 0) return { ok: false, error: "wait", days: wait };
    war.stance = stance;
    war.stanceDay = day0(state);
    war.stanceChanges = (Number(war.stanceChanges) || 0) + 1;
    war.log.push({ day: day0(state), type: "stance", text: stance });
    return { ok: true, stance, days: STANCE_DAYS };
  }

  function inRecovery(state, countryId) {
    if (!state?.warRecovery) return false;
    const iso = isoFor(countryId || state.countryId);
    const end = state.warRecovery[iso];
    return Number.isFinite(end) && (state.day ?? 0) < end;
  }

  function recoveryRemaining(state, countryId) {
    if (!state?.warRecovery) return 0;
    const iso = isoFor(countryId || state.countryId);
    const end = state.warRecovery[iso];
    if (!Number.isFinite(end)) return 0;
    return Math.max(0, end - (state.day ?? 0));
  }

  data.war = {
    ATTACK_COST,
    spoilsFactor,
    attackCost,
    declareCost,
    COOLDOWN_DAYS,
    GAIN_RATIO,
    MAX_GAIN,
    WAR_CFG,
    ISO_BY_COUNTRY,
    winChanceOf,
    militaryStrength,
    attackChance,
    canAttack,
    attackBlockedByTreaty,
    rivalDeclaresWar,
    raidChance,
    cooldownRemaining,
    resolveAttack,
    // FAZ C4
    isoFor,
    forcesOf,
    sidePower,
    intel,
    activeWars,
    sideName,
    warWith,
    declareWar,
    mobilize,
    fortify,
    attackOutlook,
    defenseOutlook,
    spyReportAge,
    SPY_STALE_DAYS,
    mobilizeCost,
    fortifyCost,
    syncMapWar,
    tickWar,
    decaySpoils,
    surrender,
    peaceOptions,
    makePeace,
    playerDeclared,
    normalizeState,
    inRecovery,
    recoveryRemaining,
    ceasefireRemaining,
    raidTruce,
    peaceReparations,
    surrenderReparations,
    surrenderCost,
    recoveryDaysOf,
    territoryName,
    acceptOffer,
    haggleOffer,
    rejectOffer,
    // 0.97.0 — aşama 24: duruş, hedef, koalisyon.
    STANCES,
    STANCE_IDS,
    STANCE_DAYS,
    stanceWait,
    setStance,
    WAR_GOALS,
    GOAL_IDS,
    landCap,
    COALITION_SHARE,
    COALITION_CAP,
    coalitionEmbargo,
  };
})(globalThis);
