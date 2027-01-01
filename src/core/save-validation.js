"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const numeric = (value) => Number.isFinite(value);
  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  // 0.34.0 — üst sınır 1 milyardan 10^18'e çıktı: hazine artık 10 milyon
  // birimde durmuyor (tavan 10^15), skor ve geçmiş de büyüyebilir.
  const VALUE_LIMIT = 1e18;
  const boundedNumber = (value, min = 0, max = VALUE_LIMIT) =>
    numeric(value) && value >= min && value <= max;
  const shortText = (value, maxLength = 500) =>
    typeof value === "string" && value.length <= maxLength;

  // Kayıttaki son gelişmeler: sağdaki haber kartının "Ülkem" sekmesi.
  const EVENT_LIST_LIMIT = 12;

  function hasUniqueIds(items, key) {
    if (!items.every(isRecord)) return false;
    const ids = items.map((item) => item[key]);
    return new Set(ids).size === ids.length;
  }

  function validateSave(saved) {
    if (
      !isRecord(saved) ||
      (saved.version !== 1 && saved.version !== 2 && saved.version !== 3) ||
      !Array.isArray(saved.events) ||
      saved.events.length > EVENT_LIST_LIMIT
    )
      return false;
    // Modern (v2/v3) kayıtlar imzalıdır; imzasız modern kayıt reddedilir.
    if (saved.version !== 1 && typeof saved.checksum !== "string") return false;
    // v3 kronik alanı şekil denetimi (bozuk/manüpile kayıt reddi).
    if (
      saved.version === 3 &&
      saved.chronicle != null &&
      !data.chronicle.valid(saved.chronicle)
    )
      return false;
    if (
      saved.savedAt !== undefined &&
      (!shortText(saved.savedAt, 40) ||
        !Number.isFinite(Date.parse(saved.savedAt)))
    )
      return false;

    const state = saved.state;
    if (!isRecord(state)) return false;
    const country = data.countries?.find(
      (entry) => entry.id === state.countryId,
    );
    if (
      !country ||
      ["name", "shortName", "flag", "capital", "population"].some(
        (key) => state[key] !== undefined && state[key] !== country[key],
      )
    )
      return false;
    if (!data.config?.difficultySettings?.[state.difficulty]) return false;
    // Kaldırılmış modlar (challenge/story/sandbox/survival) eski kayıtlarda geçerlidir;
    // yüklenince sonsuz moda çevrilir.
    if (
      state.mode !== undefined &&
      !data.config?.isMode(state.mode) &&
      !data.config?.isLegacyMode?.(state.mode)
    )
      return false;
    const dayLimit =
      data.config?.dayLimitFor?.(state.mode) ?? data.config.ENDLESS_DAY_CAP;

    const numericFields = [
      "day",
      "money",
      "food",
      "science",
      "stability",
      "industry",
      "power",
      "farms",
      "labs",
      "tech",
    ];
    if (!numericFields.every((key) => boundedNumber(state[key]))) return false;
    if (
      !Number.isInteger(state.day) ||
      state.day < 1 ||
      state.day > dayLimit ||
      state.stability > 100
    )
      return false;

    if (
      !Array.isArray(state.rivals) ||
      state.rivals.length > data.countries.length - 1 ||
      !Array.isArray(state.diplomacy) ||
      state.diplomacy.length > data.countries.length - 1 ||
      !Array.isArray(state.regions) ||
      !Array.isArray(state.researched) ||
      !isRecord(state.multipliers)
    )
      return false;

    // Eski kayıtlarda energy çarpanı da bulunur; yüklenince atılır.
    const resourceKeys = ["money", "food", "science"];
    if (
      !resourceKeys.every((key) =>
        boundedNumber(state.multipliers[key], Number.MIN_VALUE, 1000),
      )
    )
      return false;

    const countryIds = new Set(data.countries.map((country) => country.id));
    if (
      !hasUniqueIds(state.rivals, "id") ||
      state.rivals.some(
        (rival) =>
          !isRecord(rival) ||
          !countryIds.has(rival.id) ||
          rival.id === state.countryId ||
          !shortText(rival.name, 80) ||
          !shortText(rival.flag, 16) ||
          ![
            "money",
            "food",
            "science",
            "industry",
            "power",
            "farms",
            "labs",
            "tech",
            "stability",
            "score",
            "growth",
            "nextDecisionDay",
          ].every((key) => boundedNumber(rival[key])) ||
          rival.stability > 100 ||
          rival.growth > 10 ||
          (rival.personality !== undefined &&
            !(
              Array.isArray(data.rivalAI?.personalities) &&
              data.rivalAI.personalities.includes(rival.personality)
            )) ||
          !Number.isInteger(rival.nextDecisionDay),
      )
    )
      return false;

    if (
      !hasUniqueIds(state.diplomacy, "countryId") ||
      state.diplomacy.some(
        (relation) =>
          !isRecord(relation) ||
          !countryIds.has(relation.countryId) ||
          relation.countryId === state.countryId ||
          !boundedNumber(relation.relation, 0, 100) ||
          (relation.lastAttackDay !== undefined &&
            (!Number.isInteger(relation.lastAttackDay) ||
              relation.lastAttackDay < 1 ||
              relation.lastAttackDay > dayLimit)) ||
          !["trade", "pact", "alliance"].every(
            (key) => typeof relation[key] === "boolean",
          ),
      )
    )
      return false;

    const regionIds = new Set(data.regions.map((region) => region.id));
    if (
      !hasUniqueIds(state.regions, "id") ||
      state.regions.length !== data.regions.length ||
      state.regions.some(
        (region) =>
          !isRecord(region) ||
          !regionIds.has(region.id) ||
          !isRecord(region.buildings) ||
          !["industry", "power", "farm", "lab"].every(
            (key) =>
              Number.isInteger(region.buildings[key]) &&
              boundedNumber(region.buildings[key], 0, 1_000_000),
          ),
      )
    )
      return false;
    if (
      state.selectedRegion !== undefined &&
      !state.regions.some((region) => region.id === state.selectedRegion)
    )
      return false;

    const researchIds = new Set(data.researchTopics.map((topic) => topic.id));
    if (
      new Set(state.researched).size !== state.researched.length ||
      state.researched.some(
        (id) => typeof id !== "string" || !researchIds.has(id),
      )
    )
      return false;

    if (
      saved.events.some(
        (event) =>
          !isRecord(event) ||
          !shortText(event.symbol, 16) ||
          !shortText(event.title, 160) ||
          !shortText(event.detail, 500) ||
          !Number.isInteger(event.day) ||
          event.day < 1 ||
          event.day > state.day,
      )
    )
      return false;
    if (
      saved.speed !== undefined &&
      // 0.43.0 — kaldırılan 3×–64× kademeleri hâlâ geçerli sayılır
      // (yüklenince 2× olur).
      !["1", "2", "3", "4", "8", "16", "32", "64"].includes(saved.speed)
    )
      return false;
    if (state.history !== undefined) {
      const historyKeys = data.history?.HISTORY_RESOURCE_KEYS ?? [
        "money",
        "food",
        "science",
        "stability",
        "score",
      ];
      const historyLimit = data.history?.HISTORY_LIMIT ?? 120;
      if (!Array.isArray(state.history) || state.history.length > historyLimit)
        return false;
      if (
        state.history.some(
          (entry) =>
            !isRecord(entry) ||
            !Number.isInteger(entry.day) ||
            entry.day < 1 ||
            entry.day > dayLimit ||
            !historyKeys.every((key) =>
              boundedNumber(entry[key], 0, VALUE_LIMIT),
            ) ||
            entry.stability > 100,
        )
      )
        return false;
    }
    if (state.achievements !== undefined) {
      const definitions = Array.isArray(data.achievements)
        ? data.achievements
        : [];
      const retired = Array.isArray(data.retiredAchievements)
        ? data.retiredAchievements
        : [];
      if (
        !Array.isArray(state.achievements) ||
        state.achievements.length > definitions.length + retired.length ||
        new Set(state.achievements).size !== state.achievements.length ||
        state.achievements.some(
          (id) =>
            typeof id !== "string" ||
            (!retired.includes(id) &&
              !definitions.some(
                (achievement) => achievement && achievement.id === id,
              )),
        )
      )
        return false;
    }
    if (state.paused !== undefined && typeof state.paused !== "boolean")
      return false;
    if (state.ended !== undefined && typeof state.ended !== "boolean")
      return false;
    // 0.0.0-a26 — Y8: "election" seçimli sürümlerden kalma (0.46.0'da
    // kaldırıldı); böyle biten eski kayıt da açılır, genel sonuç metniyle.
    const defeatReasons = ["collapse", "bankruptcy", "uprising", "election"];
    if (
      state.endReason !== undefined &&
      state.endReason !== null &&
      !defeatReasons.includes(state.endReason)
    )
      return false;
    for (const key of ["recordScore", "treasuryZeroDays", "unrestDays"]) {
      if (
        state[key] !== undefined &&
        !boundedNumber(state[key], 0, VALUE_LIMIT)
      )
        return false;
    }
    return true;
  }

  // Kayda girecek olay listesi: yalnızca şekil + gün tutarlı kayıtlar
  // (en çok EVENT_LIST_LIMIT).
  // Oyun gününün geriye sarıldığı durumlarda "gelecek günlü" olaylar elenir.
  function sanitizeEventList(list, day) {
    if (!Array.isArray(list)) return [];
    const maxDay = Number.isInteger(day) ? day : Number.POSITIVE_INFINITY;
    return list
      .filter(
        (event) =>
          isRecord(event) &&
          shortText(event.symbol, 16) &&
          shortText(event.title, 160) &&
          shortText(event.detail, 500) &&
          Number.isInteger(event.day) &&
          event.day >= 1 &&
          event.day <= maxDay,
      )
      .slice(0, EVENT_LIST_LIMIT);
  }

  data.validateSave = validateSave;
  data.sanitizeEventList = sanitizeEventList;
})(globalThis);

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  // 0.34.0 — hazine tavanı 10 milyon birimden 1 katrilyon birime çıktı.
  // Eski tavan 5. yıl civarında doluyordu; gelir sessizce kayboluyor,
  // gelire bağlı yatırım fiyatları tavanı aşıyor ve ülke 6–8. yılda
  // çöküyordu.
  const MONEY_CAP = 1e15;
  // Bilim stoğu da her gün 999'a kırpılıyordu; teknoloji fiyatı artık
  // seviyeyle katlanarak büyüdüğü için stok bu fiyatı karşılayabilmeli.
  const SCIENCE_CAP = 1e12;
  const BUILDING_CAP = 10_000;
  // 0.34.0 — teknoloji eğrisi: eski kayıtlarda binlere çıkmış seviye, yeni
  // fiyat eğrisinde karşılığı olan seviyeye bir kez indirilir.
  const TECH_CURVE = 2;
  function rescaleTech(entity) {
    if (!isRecord(entity) || entity.techCurve === TECH_CURVE) return;
    const tech = Number(entity.tech);
    if (Number.isFinite(tech) && tech > 200)
      entity.tech = Math.round(200 + 40 * Math.log(tech / 200));
    entity.techCurve = TECH_CURVE;
  }
  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);

  // startGame state literal'ı + ülke spread'i (...country) + çalışma zamanı alanları
  const STATE_KEYS = new Set([
    "customScenario",
    // 0.44.0 — bir kez bildirilen teşvik önerileri
    "proposalToasts",
    // 0.46.0 — yatırımın haftalık istikrar katkısı
    "investCalmDay",
    // 0.83.0 — limanın haftalık istikrar katkısının son günü.
    "portCalmDay",
    // 0.0.0-a26 — madde 27: son limanlardan kalan istikrar yükü.
    "portCalmLoad",
    "congress",
    "goal",
    "stories",
    // 0.50.0 — liderler, ticaret anlaşmaları, ajan ağı
    "leaders",
    "tradeDeals",
    "spyNetwork",
    // 0.51.0
    "longHistory",
    "factionObstruct",
    "politics",
    "recentEvents",
    "techCurve",
    "warSpoils",
    "rivalWars",
    "coalition",
    "coalitionRest",
    "id",
    "name",
    "shortName",
    "flag",
    "capital",
    "population",
    "x",
    "y",
    "countryId",
    "day",
    "mode",
    "money",
    "food",
    "science",
    "stability",
    "taxPolicy",
    // 0.64.0 — ekonomi politikasının son değiştiği gün (30 gün bekleme).
    "taxPolicyDay",
    // 0.66.0 — Kolay'da son kendiliğinden gıda ithalatının günü.
    "autoFoodDay",
    // 0.90.0 — Normal'de danışmanın acil gıda önerisi ({ day, open }).
    "foodOffer",
    // 0.65.0 — müttefikin bekleyen yardım isteği.
    "allyRequest",
    // 0.69.0 — istikrar defteri: son 30 günün istikrar değişimi, kaynağına göre.
    "stabilityLedger",
    // 0.70.0 — ülke başına son 30 günün ilişki değişimi, kaynağına göre.
    "relationLedger",
    // 0.80.0 — fiyat ölçeği: son 30 günün brüt gelir örnekleri.
    "incomeSamples",
    "taxRates",
    "taxHistory",
    "cabinet",
    "ministerHistory",
    "cabinetProposals",
    "industry",
    "power",
    "farms",
    "labs",
    "tech",
    "multipliers",
    "researchLevels",
    "dipIncidents",
    "diplomacy",
    "rivals",
    "regions",
    "selectedRegion",
    // 0.29.0: geç oyun çağı ve hizip talepleri.
    "era",
    "factionDemand",
    "factionDemandNext",
    "factionLoyal",
    // 0.29.0: yıllık ülke karşılaştırması.
    "yearStats",
    // 0.30.0: ülke görevi ve zirveler.
    "quest",
    "summits",
    "researched",
    "history",
    "achievements",
    "chronicle",
    "spyOps",
    "intel",
    "counterIntel",
    "factions",
    "worldEcon",
    "military",
    "worldMil",
    "wars",
    "warRecovery",
    "faith",
    "unrest",
    "disaster",
    "dailyNewsSlot",
    "aiGoals",
    "news",
    "newsLastDay",
    "newsFillerDay",
    "routes",
    "crisisLastDay",
    "crisisLastType",
    // 0.91.0 — krizde yıkılan tesisin yarı fiyat hakkı (Ö30),
    // yatırımdan gelen son teknoloji günü (V7), araştırma kuyruğu (Ö43) ve
    // fazla bilimin kullanımı (Ö29).
    "crisisRebuild",
    "investTechDay",
    "autoResearch",
    "scienceUse",
    "tutorialStep",
    "tutorialDone",
    "tutorialSkipped",
    "scenario",
    "nextEventDay",
    "paused",
    "difficulty",
    "ended",
    "eventWasPaused",
    "pendingEvent",
    "endReason",
    "recordScore",
    "treasuryZeroDays",
    "unrestDays",
    "exportShare",
    "resourceExportNoted",
    "currency",
    "laws",
    "lawChangedDay",
    "pendingDecisions",
    "decisionsBuiltDay",
    // 1. aşama: merkez bankası, piyasalar, ürün ticareti
    "centralBank",
    "markets",
    "goods",
    // 2. aşama: takvim ve mevsim olayları
    "seasons",
    // 3. aşama: maden yatakları ve sondaj
    "mines",
    "army",
    "society",
    "council",
    "yearbook",
    // 0.19.0 — ulusal hedefler ve mega projeler
    "ambitions",
    // Oyuncunun düşman ülkelere sabotajı
    "sabotage",
    // 0.21.0 — otomatik duraklatma için görülen tehlike sayaçları
    "dangerSeen",
  ]);
  const RIVAL_KEYS = new Set([
    "id",
    "name",
    "flag",
    "relations",
    "stance",
    "personality",
    "money",
    "food",
    "science",
    "stability",
    "tech",
    "industry",
    "power",
    "farms",
    "labs",
    "score",
    "growth",
    "nextDecisionDay",
    "techCurve",
  ]);

  // Enerji araştırmalarının yeni (sanayi geliri) çarpanları.
  const ENERGY_RESEARCH_MONEY = {
    "smart-grid": 1.06,
    renewables: 1.08,
    nuclear: 1.1,
  };

  function migrateEnergy(state) {
    const multipliers = isRecord(state.multipliers) ? state.multipliers : null;
    if (multipliers && "energy" in multipliers) {
      delete multipliers.energy;
      const researched = Array.isArray(state.researched)
        ? state.researched
        : [];
      let factor = 1;
      for (const id of researched) factor *= ENERGY_RESEARCH_MONEY[id] ?? 1;
      if (factor !== 1 && Number.isFinite(multipliers.money))
        multipliers.money *= factor;
    }
    delete state.energy;
    if (Array.isArray(state.rivals)) {
      for (const rival of state.rivals)
        if (isRecord(rival)) delete rival.energy;
    }
    if (isRecord(state.exportShare)) delete state.exportShare.energy;
  }

  function clampNumber(value, min, max, fallback = min) {
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, value));
  }

  // 0.79.0 — kayıttaki gelir tahmini: merkez bankası defterinin son
  // günlerindeki ortalama toplam gelir, en az oyunun başlangıç geliri (60
  // birim/gün, config.PRICE_BASE_INCOME). Saf veri okur; config.costScale'i
  // çağırmaz (yükleme sırasında yarım kurulmuş durumla önbelleği bozardı).
  const BASE_DAILY_INCOME = 60;
  function ledgerIncome(state) {
    const days = state?.centralBank?.days;
    let total = 0;
    let count = 0;
    if (Array.isArray(days))
      for (const entry of days) {
        if (!isRecord(entry) || !isRecord(entry.income)) continue;
        let sum = 0;
        for (const v of Object.values(entry.income))
          if (Number.isFinite(v) && v > 0) sum += v;
        total += sum;
        count += 1;
      }
    const avg = count ? total / count : 0;
    return Math.max(BASE_DAILY_INCOME, Number.isFinite(avg) ? avg : 0);
  }

  // Rezerv varlığının bir biriminin oyun birimi cinsinden değeri. Kayıttaki
  // piyasa fiyatı kullanılır ama piyasanın kendi alt sınırının altına
  // inmez (fiyatı düşürülmüş bir kayıt tavanı şişiremesin).
  const RESERVE_FLOOR = { gold: 1500, eur: 0.7, usd: 1 };
  function reserveUnitValue(state, asset) {
    if (asset === "usd") return 1;
    const id = asset === "gold" ? "gold" : "eurusd";
    const fromState = Number(state?.markets?.prices?.[id]);
    const market = Number(data.markets?.price?.(state, id));
    const raw = Number.isFinite(fromState)
      ? fromState
      : Number.isFinite(market)
        ? market
        : RESERVE_FLOOR[asset];
    const price = Math.max(RESERVE_FLOOR[asset], raw);
    if (asset === "eur") return price;
    const unitUsd = data.currency?.UNIT_USD ?? 1000;
    return price / unitUsd;
  }

  // Dolar, euro ve altın rezervini kırpar. `income` verilmezse genel tavan
  // (her varlık en çok hazine tavanı kadar değer; oyunda bundan fazlası
  // satın alınamaz). `income` verilirse V3 tavanı: rezervlerin toplam
  // değeri en çok 365 günlük gelir (güvenilmeyen kayıtta). Genel kayıtta
  // 365 gün tavanı uygulanmaz: oyun, şişen hazineyi rezerve çevirmeyi
  // öğütlüyor; dürüst oyuncunun rezervi bir yıllık geliri geçebilir.
  function clampReserves(state, income) {
    const reserves = state?.centralBank?.reserves;
    if (!isRecord(reserves)) return false;
    let changed = false;
    const assets = ["gold", "usd", "eur"];
    for (const asset of assets) {
      const qty = Number(reserves[asset]);
      const clean = Number.isFinite(qty) && qty > 0 ? qty : 0;
      const maxQty = MONEY_CAP / reserveUnitValue(state, asset);
      const next = Math.min(clean, maxQty);
      if (next !== reserves[asset]) {
        reserves[asset] = next;
        changed = true;
      }
    }
    if (Number.isFinite(income) && income > 0) {
      const cap = income * UNTRUSTED_RESERVE_DAYS;
      const value = assets.reduce(
        (sum, a) => sum + reserves[a] * reserveUnitValue(state, a),
        0,
      );
      if (value > cap) {
        const ratio = cap / value;
        for (const asset of assets) reserves[asset] *= ratio;
        changed = true;
      }
    }
    return changed;
  }

  // Kabine borcunun günlük taksiti: kalan süre en çok 3.650 gün, kalan
  // toplam borç en çok 365 günlük gelir. Oyunun verdiği borçlar (en çok
  // 500 birim, 200 gün) bu sınırların çok altında kalır.
  const LOAN_MAX_DAYS = 3650;
  const LOAN_INCOME_DAYS = 365;
  function clampTimedLoans(state) {
    const timed = state?.council?.timed;
    if (!Array.isArray(timed)) return false;
    const day = Number.isFinite(state.day) ? state.day : 1;
    const cap = ledgerIncome(state) * LOAN_INCOME_DAYS;
    let changed = false;
    for (const t of timed) {
      if (!isRecord(t) || t.kind !== "loan") continue;
      if (!Number.isFinite(t.until) || !Number.isFinite(t.value)) continue;
      if (t.until > day + LOAN_MAX_DAYS) {
        t.until = day + LOAN_MAX_DAYS;
        changed = true;
      }
      if (t.value < 0) {
        t.value = 0;
        changed = true;
      }
      const left = Math.max(1, t.until - day);
      if (t.value * left > cap) {
        t.value = Math.round((cap / left) * 100) / 100;
        changed = true;
      }
    }
    return changed;
  }

  // Konsoldan veya bozuk kaynaktan gelen imkânsız değerleri oyun akışında zorlar.
  function sanitizeState(state) {
    if (!state || typeof state !== "object" || Array.isArray(state))
      return state;
    const dayLimit =
      data.config?.dayLimitFor?.(state.mode) ??
      data.config?.ENDLESS_DAY_CAP ??
      100_000;

    // Enerji kaynağı oyundan kalktı (1. aşama). Eski kayıtlar taşınır:
    // enerji stoğu atılır, enerji araştırmalarının çarpanı sanayi gelirine
    // dönüşür (araştırma kartlarının yeni etkisiyle aynı oran).
    migrateEnergy(state);
    state.money = clampNumber(state.money, 0, MONEY_CAP);
    state.food = clampNumber(state.food, 0, 999);
    // 0.58.0 — açık olayın adı (yüklemede pencere yeniden açılır).
    if (
      state.pendingEvent !== undefined &&
      !(
        state.pendingEvent === null ||
        (typeof state.pendingEvent === "string" &&
          state.pendingEvent.length <= 200)
      )
    )
      state.pendingEvent = null;
    if (
      state.taxPolicyDay !== undefined &&
      state.taxPolicyDay !== null &&
      !(Number.isInteger(state.taxPolicyDay) && state.taxPolicyDay >= 0)
    )
      state.taxPolicyDay = null;
    if (
      state.autoFoodDay !== undefined &&
      state.autoFoodDay !== null &&
      !(Number.isInteger(state.autoFoodDay) && state.autoFoodDay >= 0)
    )
      state.autoFoodDay = null;
    // 0.90.0 — eski kayıtta yok (öneri yok); bozuk değer düşer.
    if (state.foodOffer !== undefined && state.foodOffer !== null) {
      state.foodOffer =
        isRecord(state.foodOffer) &&
        Number.isInteger(state.foodOffer.day) &&
        state.foodOffer.day >= 0
          ? { day: state.foodOffer.day, open: state.foodOffer.open === true }
          : null;
    }
    if (
      state.allyRequest !== undefined &&
      state.allyRequest !== null &&
      !(
        isRecord(state.allyRequest) &&
        typeof state.allyRequest.warId === "string" &&
        typeof state.allyRequest.countryId === "string" &&
        Number.isInteger(state.allyRequest.until)
      )
    )
      state.allyRequest = null;
    // 0.80.0 — fiyat ölçeğinin gelir örnekleri: [gün, gelir] çiftleri,
    // en çok 30, gelir hazine tavanıyla sınırlı. Eski kayıtta alan yoktur;
    // ölçek o günün brüt gelirinden başlar.
    if (state.incomeSamples !== undefined)
      state.incomeSamples = data.config?.normalizeIncomeSamples
        ? data.config.normalizeIncomeSamples(state.incomeSamples, MONEY_CAP)
        : [];
    // 0.87.0 — ittifak güveni (Ö9): eski kayıtta yok (diplomacy.js 70
    // sayar); bozuk değer düşer, aralık dışı 0–100'e kırpılır.
    if (Array.isArray(state.diplomacy))
      for (const rel of state.diplomacy) {
        if (!rel || typeof rel !== "object" || rel.trust === undefined)
          continue;
        if (!Number.isFinite(rel.trust)) delete rel.trust;
        else rel.trust = clampNumber(rel.trust, 0, 100);
      }
    if (state.relationLedger !== undefined) {
      const list = Array.isArray(state.relationLedger)
        ? state.relationLedger
        : [];
      state.relationLedger = list
        .filter(
          (e) =>
            isRecord(e) &&
            Number.isInteger(e.day) &&
            e.day >= 0 &&
            isRecord(e.by),
        )
        .slice(-30)
        .map((e) => {
          const by = {};
          for (const [id, row] of Object.entries(e.by)) {
            if (!/^[a-z0-9-]{2,24}$/.test(id) || !isRecord(row)) continue;
            const clean = {};
            for (const [k, v] of Object.entries(row))
              if (/^[a-z]{2,16}$/.test(k) && Number.isFinite(v))
                clean[k] = Math.max(-100, Math.min(100, v));
            by[id] = clean;
          }
          return { day: e.day, by };
        });
    }
    if (state.stabilityLedger !== undefined) {
      const list = Array.isArray(state.stabilityLedger)
        ? state.stabilityLedger
        : [];
      state.stabilityLedger = list
        .filter(
          (e) =>
            isRecord(e) &&
            Number.isInteger(e.day) &&
            e.day >= 0 &&
            isRecord(e.by),
        )
        .slice(-30)
        .map((e) => {
          const by = {};
          for (const [k, v] of Object.entries(e.by))
            if (/^[a-z]{2,16}$/.test(k) && Number.isFinite(v))
              by[k] = Math.max(-100, Math.min(100, v));
          return { day: e.day, by };
        });
    }
    state.science = clampNumber(state.science, 0, SCIENCE_CAP);
    rescaleTech(state);
    if (
      state.coalition !== undefined &&
      state.coalition !== null &&
      !(
        isRecord(state.coalition) &&
        Array.isArray(state.coalition.members) &&
        state.coalition.members.every((m) => typeof m === "string")
      )
    )
      state.coalition = null;
    if (state.warSpoils !== undefined)
      state.warSpoils = Math.round(clampNumber(state.warSpoils, -5, 5, 0));
    if (state.customScenario !== undefined && state.customScenario !== null)
      state.customScenario =
        data.scenarios?.cleanCustom?.(state.customScenario) ?? null;
    if (
      state.congress !== undefined &&
      !(state.congress && typeof state.congress === "object")
    )
      delete state.congress;
    if (
      state.goal !== undefined &&
      state.goal !== null &&
      typeof state.goal !== "object"
    )
      state.goal = null;
    if (
      state.stories !== undefined &&
      !(state.stories && typeof state.stories === "object")
    )
      delete state.stories;
    if (state.longHistory !== undefined && !Array.isArray(state.longHistory))
      delete state.longHistory;
    else if (Array.isArray(state.longHistory) && state.longHistory.length > 240)
      state.longHistory = state.longHistory.slice(-240);
    for (const key of ["leaders", "tradeDeals", "spyNetwork"])
      if (
        state[key] !== undefined &&
        !(
          state[key] &&
          typeof state[key] === "object" &&
          !Array.isArray(state[key])
        )
      )
        delete state[key];
    if (
      state.politics !== undefined &&
      !(state.politics && typeof state.politics === "object")
    )
      delete state.politics;
    if (state.recentEvents !== undefined)
      state.recentEvents = Array.isArray(state.recentEvents)
        ? state.recentEvents
            .filter((t) => typeof t === "string" && t.length <= 120)
            .slice(0, 40)
        : [];
    state.stability = clampNumber(state.stability, 0, 100, 50);
    state.day = Math.round(clampNumber(state.day, 1, dayLimit, 1));
    for (const key of ["industry", "power", "farms", "labs", "tech"]) {
      state[key] = Math.round(clampNumber(state[key], 0, BUILDING_CAP));
    }

    if (Array.isArray(state.rivals)) {
      for (const rival of state.rivals) {
        if (!rival || typeof rival !== "object") continue;
        rival.money = clampNumber(rival.money, 0, MONEY_CAP);
        rival.food = clampNumber(rival.food, 0, 999);
        rival.science = clampNumber(rival.science, 0, SCIENCE_CAP);
        rescaleTech(rival);
        rival.stability = clampNumber(rival.stability, 0, 100, 50);
        rival.score = clampNumber(rival.score, 0, MONEY_CAP);
        for (const key of ["industry", "power", "farms", "labs", "tech"]) {
          rival[key] = Math.round(clampNumber(rival[key], 0, BUILDING_CAP));
        }
      }
    }

    for (const key of [
      "recordScore",
      "leadershipDays",
      "treasuryZeroDays",
      "unrestDays",
    ]) {
      if (state[key] !== undefined)
        state[key] = Math.round(clampNumber(state[key], 0, 1e18));
    }

    if (Array.isArray(state.regions)) {
      for (const region of state.regions) {
        const buildings = region?.buildings;
        if (!buildings || typeof buildings !== "object") continue;
        for (const key of ["industry", "power", "farm", "lab"]) {
          buildings[key] = Math.round(
            clampNumber(buildings[key], 0, BUILDING_CAP),
          );
        }
      }
    }

    if (state.multipliers && typeof state.multipliers === "object") {
      for (const key of ["money", "food", "science"]) {
        if (key in state.multipliers) {
          state.multipliers[key] = clampNumber(
            state.multipliers[key],
            0.01,
            1000,
            1,
          );
        }
      }
    }

    if (Array.isArray(state.history)) {
      const limit = data.history?.HISTORY_LIMIT ?? dayLimit;
      state.history = state.history
        .filter(
          (entry) =>
            entry &&
            typeof entry === "object" &&
            Number.isInteger(entry.day) &&
            entry.day >= 1 &&
            entry.day <= dayLimit,
        )
        .slice(-limit);
    }

    // FAZ B1 — vergi oranları/geçmişi: eski kayıtlarda eksik ya da bozuk
    // olabilir; modül normalizeState ile tamamlar (kayıt sürümü geçişi).
    if (data.taxes?.normalizeState) data.taxes.normalizeState(state);

    // Madde-B — ihracat payı (gıda): yalnız bilinen adımlar kalır;
    // eski kayıtlarda alan yoktur → varsayılan %100 (eski davranış).
    if (state.exportShare !== undefined) {
      if (data.resourceTrade?.normalizeExportShare) {
        state.exportShare = data.resourceTrade.normalizeExportShare(
          state.exportShare,
        );
      } else {
        delete state.exportShare;
      }
    }
    if (state.resourceExportNoted !== undefined)
      state.resourceExportNoted = state.resourceExportNoted === true;

    if (Array.isArray(state.achievements)) {
      const known = new Set(
        (data.achievements ?? []).map((achievement) => achievement.id),
      );
      state.achievements = [
        ...new Set(state.achievements.filter((id) => known.has(id))),
      ];
    }

    // 0.79.0 — elle değiştirilmiş (ama imzası tutan) kayıtta merkez
    // bankası rezervi ve kabine borcunun taksiti de kırpılır (madde 96).
    clampReserves(state, null);
    clampTimedLoans(state);

    // Bilinmeyen anahtarlar çöp olarak atılır.
    for (const key of Object.keys(state)) {
      if (!STATE_KEYS.has(key)) delete state[key];
    }
    if (Array.isArray(state.rivals)) {
      for (const rival of state.rivals) {
        if (!rival || typeof rival !== "object") continue;
        for (const key of Object.keys(rival)) {
          if (!RIVAL_KEYS.has(key)) delete rival[key];
        }
      }
    }

    return state;
  }

  data.sanitizeState = sanitizeState;
  data.SANITIZE = { MONEY_CAP, SCIENCE_CAP, BUILDING_CAP, TECH_CURVE };

  // 0.58.0 — imzasız eski (version 1) kayıt açılmaya devam eder, ama o
  // sürümün sınırlarına kırpılır (o dönemde hazine 9.999'da duruyordu).
  // Mehmet'in kararı: eski kayıtlar açılsın, uç değerleri kırpılsın; eskiden
  // checksum'u olmayan bir dosya `money: 5e8` ile kabul ediliyordu.
  const LEGACY_V1_CAPS = {
    money: 9999,
    food: 999,
    science: 9999,
    tech: 999,
    industry: 500,
    power: 500,
    farms: 500,
    labs: 500,
  };
  // 0.79.0 — v1 kaydında bulunabilecek alanlar (imza 0.5.0'da geldi).
  // Bunların dışındaki her alan (merkez bankası, ordu, madenler, kabine…)
  // atılır ve yüklemede varsayılanından kurulur (madde 32). Eskiden modern
  // bir kaydın sürümü 1 yapılıp imzası silinince çarpan 1000 ve rezerv
  // 10^12 onaysız açılıyordu.
  const LEGACY_V1_KEYS = new Set([
    "id",
    "name",
    "shortName",
    "flag",
    "capital",
    "population",
    "x",
    "y",
    "countryId",
    "day",
    "mode",
    "difficulty",
    "money",
    "food",
    "science",
    "stability",
    "energy",
    "industry",
    "power",
    "farms",
    "labs",
    "tech",
    "techCurve",
    "multipliers",
    "researched",
    "regions",
    "selectedRegion",
    "diplomacy",
    "rivals",
    "history",
    "achievements",
    "paused",
    "ended",
    "endReason",
    "recordScore",
    "leadershipDays",
    "treasuryZeroDays",
    "unrestDays",
    "storyCompleted",
    "taxPolicy",
    "taxRates",
    "nextEventDay",
    "eventWasPaused",
    "tutorialStep",
    "tutorialDone",
    "tutorialSkipped",
    "scenario",
    "ministerDay",
    "military",
    "wars",
    "spyOps",
    "intel",
    "counterIntel",
    "factions",
    "faith",
    "unrest",
    "disaster",
    "aiGoals",
    "news",
    "newsLastDay",
    "routes",
    "crisisLastDay",
  ]);

  // 0.79.0 — V3: güvenilmeyen kayıtta (imzası tutmayan kod ya da imzasız
  // v1 kaydı) gelir, gıda ve bilim çarpanı 1–3 arasında, rezervlerin
  // toplamı en çok 365 günlük gelir, araştırma listesi ağaçta gerçekten
  // açılabilecek konular.
  const UNTRUSTED_MULT_MIN = 1;
  const UNTRUSTED_MULT_MAX = 3;
  const UNTRUSTED_RESERVE_DAYS = 365;
  // 0.0.0-a26 — Y6: güvenilmeyen kayıtta hazine ve bilim tavanı (gün).
  const UNTRUSTED_TREASURY_DAYS = 3650;
  const BASE_DAILY_SCIENCE = 10;

  // Araştırma listesini ağaçla tutarlı yapar: ön koşulu listede olmayan,
  // çağına gelinmemiş ya da seçilmiş dalın karşı dalı olan konu düşer.
  function cleanResearched(state) {
    if (!Array.isArray(state.researched)) return false;
    const topics = new Map(
      (data.researchTopics ?? []).map((topic) => [topic.id, topic]),
    );
    const before = state.researched.length;
    let list = state.researched.filter(
      (id) =>
        typeof id === "string" &&
        topics.has(id) &&
        (data.config?.eraReached?.(state.day, topics.get(id).era) ?? true),
    );
    list = [...new Set(list)];
    const branchPartner = data.research?.branchPartner;
    const kept = [];
    for (const id of list) {
      const partner = branchPartner?.(id);
      if (partner && kept.includes(partner)) continue;
      kept.push(id);
    }
    let changed = true;
    let out = kept;
    while (changed) {
      changed = false;
      const set = new Set(out);
      const next = out.filter((id) => {
        const pre = topics.get(id).prerequisite;
        return !pre || set.has(pre);
      });
      if (next.length !== out.length) {
        out = next;
        changed = true;
      }
    }
    state.researched = out;
    return out.length !== before;
  }

  // Kayıt yüklenmeden önce (imza denetiminden sonra) güvenilmeyen kaydın
  // çarpanlarını ve araştırma listesini kırpar. `resetOutOfRange` true ise
  // (v1) aralık dışı çarpan kenara değil varsayılan 1'e döner.
  function clampUntrusted(saved, { resetOutOfRange = false } = {}) {
    const st = isRecord(saved?.state) ? saved.state : saved;
    if (!isRecord(st)) return false;
    let changed = false;
    if (isRecord(st.multipliers)) {
      for (const key of ["money", "food", "science"]) {
        if (!(key in st.multipliers)) continue;
        const v = Number(st.multipliers[key]);
        let next;
        if (!Number.isFinite(v)) next = 1;
        else if (v >= UNTRUSTED_MULT_MIN && v <= UNTRUSTED_MULT_MAX) next = v;
        else if (resetOutOfRange) next = 1;
        else next = clampNumber(v, UNTRUSTED_MULT_MIN, UNTRUSTED_MULT_MAX);
        if (next !== st.multipliers[key]) {
          st.multipliers[key] = next;
          changed = true;
        }
      }
    }
    if (cleanResearched(st)) changed = true;
    return changed;
  }

  // Yükleme bittikten sonra (gelir hesabı kurulmuşken) rezervleri V3
  // tavanına indirir. `income` günlük gelirdir (oyun birimi).
  // 0.0.0-a26 — Y6: hazine ve bilim de kırpılır: hazine en çok
  // UNTRUSTED_TREASURY_DAYS günlük gelir, bilim aynı sürenin günlük üretimi
  // (`science`). Eskiden imzası tutmayan koda yazılan 1e15 hazine ve 1e12
  // bilim onaydan sonra olduğu gibi açılıyordu.
  function clampUntrustedReserves(state, income, science) {
    const daily = Math.max(
      BASE_DAILY_INCOME,
      Number.isFinite(income) ? income : 0,
    );
    let changed = clampReserves(state, daily);
    if (!isRecord(state)) return changed;
    const moneyCap = daily * UNTRUSTED_TREASURY_DAYS;
    if (Number.isFinite(state.money) && state.money > moneyCap) {
      state.money = moneyCap;
      changed = true;
    }
    const sciDaily = Math.max(
      BASE_DAILY_SCIENCE,
      Number.isFinite(science) ? science : 0,
    );
    const sciCap = sciDaily * UNTRUSTED_TREASURY_DAYS;
    if (Number.isFinite(state.science) && state.science > sciCap) {
      state.science = sciCap;
      changed = true;
    }
    return changed;
  }

  // Dönüş: kırpılan bir şey varsa true. İmzalı kayda dokunmaz.
  function clampLegacyV1(saved) {
    if (!isRecord(saved) || saved.version !== 1 || saved.checksum !== undefined)
      return false;
    const st = isRecord(saved.state) ? saved.state : saved;
    let changed = false;
    for (const [key, cap] of Object.entries(LEGACY_V1_CAPS))
      if (Number.isFinite(st[key])) {
        const next = clampNumber(st[key], 0, cap);
        if (next !== st[key]) {
          st[key] = next;
          changed = true;
        }
      }
    for (const key of Object.keys(st))
      if (!LEGACY_V1_KEYS.has(key)) {
        delete st[key];
        changed = true;
      }
    if (clampUntrusted(saved, { resetOutOfRange: true })) changed = true;
    return changed;
  }
  data.clampLegacyV1 = clampLegacyV1;
  data.clampUntrusted = clampUntrusted;
  data.clampUntrustedReserves = clampUntrustedReserves;
  data.LEGACY_V1_CAPS = LEGACY_V1_CAPS;
  data.LEGACY_V1_KEYS = LEGACY_V1_KEYS;
  data.UNTRUSTED_LIMITS = {
    multMin: UNTRUSTED_MULT_MIN,
    multMax: UNTRUSTED_MULT_MAX,
    reserveDays: UNTRUSTED_RESERVE_DAYS,
    treasuryDays: UNTRUSTED_TREASURY_DAYS,
    loanMaxDays: LOAN_MAX_DAYS,
    loanIncomeDays: LOAN_INCOME_DAYS,
  };
})(globalThis);
