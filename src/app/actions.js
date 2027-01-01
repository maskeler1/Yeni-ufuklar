"use strict";

let selectedScenarioId = "none";

// Dönüş kararları oturum başına bir kez (ilk yüklemede) gösterilir.
let returnCheckDone = false;

function startGame() {
  returnCheckDone = true;
  resetRecentEvents();
  if (!selectedCountryId) return;
  // Yeni oyun her zaman1× hızda başlar (ekgeçici: kullanıcı hızı sonra seçer).
  elements.speed.value = "1";
  taxDraft = null;
  openMinistry = null;
  // 0.79.0 — yeni oyunun ilk kaydında yedek de bu oyuna yazılır (eski
  // oyunun kaydı yedek olarak kalmaz).
  lastPersistedPayload = null;
  const country = countryById(selectedCountryId);
  state = {
    ...country,
    countryId: country.id,
    day: 1,
    money: STARTING_TREASURY,
    food: country.food,
    science: country.science,
    // 0.34.0 — teknoloji fiyatı katlanarak artan eğride (yeni oyun).
    techCurve: 2,
    // 0.36.0 — son çıkan olaylar (kayıtta kalır; aynı olay az tekrar eder).
    recentEvents: [],
    // 0.39.0 — seçimler, meclis ve muhalefet.
    politics: null,
    // 0.39.0 — yasa talebi karşılanmayan hizip meclisi tıkar.
    factionObstruct: null,
    // 0.40.0 — uzun hikâyeli karar zincirleri.
    stories: null,
    // 0.50.0 — liderler, ülkeyle ayrı ticaret anlaşmaları, ajan ağı.
    leaders: null,
    tradeDeals: {},
    spyNetwork: {},
    // 0.51.0 — uzun dönem grafiği (30 günde bir kayıt).
    longHistory: [],
    // 0.41.0 — dünya kongresi kararları ve kişisel zafer hedefi.
    congress: null,
    goal: null,
    // 0.42.0 — özel senaryo ayarları (yalnız "Özel" seçilirse dolar).
    customScenario: null,
    // 0.35.0 — savaşta kazanılan (+) ya da kaybedilen (−) toprak sayısı.
    warSpoils: 0,
    // 0.35.0 — rakipler arası savaşlar ve sana karşı koalisyon.
    rivalWars: { wars: [], lastEnd: -9999 },
    coalition: null,
    coalitionRest: 0,
    difficulty: elements.difficulty.value,
    // Tek mod: sonsuz (mod seçimi yok).
    mode: DEFAULT_MODE,
    taxPolicy: "balanced",
    taxPolicyDay: null,
    autoFoodDay: null,
    foodOffer: null,
    allyRequest: null,
    stabilityLedger: [],
    relationLedger: [],
    // FAZ B1 — vergi sistemi başlangıç değerleri
    taxRates: globalThis.YeniUfuklarData.taxes.defaultRates(),
    taxHistory: [],
    // Madde-B — gıda fazlasının ihracat payı (%; varsayılan hepsi)
    exportShare: { food: 100 },
    // Yasa kartları (varsayılan seçenekler) ve dönüşte bekleyen kararlar
    laws: globalThis.YeniUfuklarData.laws.defaults(),
    lawChangedDay: {},
    pendingDecisions: [],
    decisionsBuiltDay: 0,
    // 0.58.0 — açık olayın adı (yüklemede pencere yeniden açılır).
    pendingEvent: null,
    // 0.80.0 — fiyat ölçeğinin 30 günlük brüt gelir örnekleri.
    incomeSamples: [],
    // Ülke parası (fiyat seviyesi + kur kayması); normalizeState kurar
    currency: null,
    // 1. aşama — merkez bankası defteri, piyasalar, ürün stokları
    centralBank: null,
    markets: null,
    goods: null,
    // 2. aşama — takvim, rüzgar, yağış ve mevsim olayları
    seasons: null,
    // 3. aşama — maden yatakları ve sondaj
    mines: null,
    // 4. aşama — silah pazarı, paralı asker, yaptırım ve olay zincirleri
    army: null,
    // 5. aşama — nüfus yapısı, teşvikler, ülkeler arası yardım, grev
    society: null,
    // Danışman kartları — kabine toplantısı
    council: null,
    // Yıl sonu karnesi
    yearbook: null,
    // 0.19.0 — ulusal hedefler ve mega projeler
    ambitions: null,
    // 0.24.0 — sürekli araştırma seviyeleri ve diplomatik olay sayacı
    researchLevels: {},
    dipIncidents: {},
    resourceExportNoted: false,
    cabinet: {
      pool: [],
      appointed: {},
      factionGainDay: {},
      proposalGain: { money: 0, science: 0 },
    },
    ministerHistory: [],
    cabinetProposals: [],
    // FAZ C2 — dünya ekonomileri (ensure() ile kurulur)
    worldEcon: null,
    // FAZ C3 — ordu (ensure() ile kurulur)
    military: null,
    worldMil: null,
    // FAZ C4 — savaşlar (eski kayıtlarda normalizeState tamamlar)
    wars: [],
    warRecovery: {},
    // FAZ C7 — din/kültür (ensure() ile kurulur)
    faith: null,
    unrest: null,
    disaster: null,
    dailyNewsSlot: 0,
    aiGoals: null,
    news: [],
    newsLastDay: 0,
    newsFillerDay: 0,
    proposalToasts: [],
    investCalmDay: 0,
    portCalmDay: 0,
    portCalmLoad: 0,
    rivals: createRivals(country.id, elements.difficulty.value),
    diplomacy: countries
      .filter((other) => other.id !== country.id)
      .map((other) => ({
        countryId: other.id,
        relation: globalThis.YeniUfuklarData.diplomacy.startingRelation(
          country.id,
          other.id,
        ),
        trade: false,
        pact: false,
        alliance: false,
      })),
    regions: regions.map((region, index) => ({
      id: region.id,
      name: region.name,
      description: region.description,
      buildings: {
        industry: index === 1 ? 1 : 0,
        power: 0,
        farm: index === 2 ? 1 : 0,
        lab: index === 0 ? 1 : 0,
        // Madde6 — yeni yatırım türleri (eski kayıtlarda0'dan başlar)
        tech: 0,
        port: 0,
      },
    })),
    selectedRegion: "capital",
    era: "sanayi",
    factionDemand: null,
    factionDemandNext: null,
    factionLoyal: {},
    yearStats: [],
    quest: { step: 0, doneDays: [], chapter: 0, chapterDays: [] },
    summits: { next: 200, held: 0, joined: 0, last: null },
    researched: [],
    history: [],
    achievements: [],
    chronicle: [],
    spyOps: [],
    intel: {},
    counterIntel: 0,
    sabotage: { ops: [], last: {}, stats: {} },
    // 0.36.0 — hizipler ülkenin kendi siyasi yapısıyla başlar.
    factions: {
      sanayiciler: globalThis.YeniUfuklarData.factions.homeOf(
        { countryId: country.id },
        "sanayiciler",
      ),
      ciftciler: globalThis.YeniUfuklarData.factions.homeOf(
        { countryId: country.id },
        "ciftciler",
      ),
      ordu: globalThis.YeniUfuklarData.factions.homeOf(
        { countryId: country.id },
        "ordu",
      ),
      aydinlar: globalThis.YeniUfuklarData.factions.homeOf(
        { countryId: country.id },
        "aydinlar",
      ),
    },
    routes: [],
    crisisLastDay: 0,
    crisisLastType: null,
    // 0.91.0 — Ö30 yarı fiyat hakkı, Yazılım vadisi beklemesi, Ö43
    // araştırma kuyruğu, Ö29 fazla bilimin kullanımı.
    crisisRebuild: null,
    investTechDay: null,
    autoResearch: false,
    scienceUse: "tech",
    tutorialStep: 0,
    tutorialDone: false,
    tutorialSkipped: false,
    scenario: "none",
    multipliers: { money: 1, food: 1, science: 1 },
    // 0.36.0 — ilk olay 15. günden önce gelmez (ilk ay çok yoğundu).
    nextEventDay: 15 + Math.floor(Math.random() * 5),
    paused: false,
    ended: false,
    endReason: null,
    recordScore: 0,
    treasuryZeroDays: 0,
    unrestDays: 0,
    dangerSeen: [],
  };
  globalThis.YeniUfuklarData.currency?.normalizeState(state);
  globalThis.YeniUfuklarData.markets?.normalizeState(state);
  globalThis.YeniUfuklarData.centralBank?.normalizeState(state);
  globalThis.YeniUfuklarData.goods?.normalizeState(state);
  globalThis.YeniUfuklarData.seasons?.normalizeState(state);
  globalThis.YeniUfuklarData.mines?.normalizeState(state);
  globalThis.YeniUfuklarData.army?.normalizeState(state);
  // 0.55.0 — dünya orduları ilk günden kurulur. Eskiden ilk advanceDay'e
  // kadar boştu; 1. günde açılan savaşta ABD 74 bin askerle savaşıyordu.
  globalThis.YeniUfuklarData.worldMil?.ensure?.(state);
  globalThis.YeniUfuklarData.worldMil?.ensureWorld?.(state);
  globalThis.YeniUfuklarData.society?.normalizeState(state);
  globalThis.YeniUfuklarData.council?.normalizeState(state);
  globalThis.YeniUfuklarData.yearbook?.normalizeState(state);
  globalThis.YeniUfuklarData.ambitions?.normalizeState(state);
  globalThis.YeniUfuklarData.ambitions?.ensureYear(state);
  events = [];
  globalThis.YeniUfuklarData.chronicle.logSystem(
    state,
    tl(
      `${country.shortName} yönetimi başladı`,
      `${country.shortName} administration begins`,
    ),
    `Zorluk: ${state.difficulty}`,
  );
  resultShown = false;
  if (elements.resultDialog.open) elements.resultDialog.close();
  addEvent(
    "✦",
    tl(
      `${country.shortName} yönetimi başladı`,
      `${country.shortName} administration begins`,
    ),
    tl(
      "Geleceğini şekillendirecek ilk gün.",
      "The first day that will shape your future.",
    ),
    // 0.44.0 — kronikte bir kez (yukarıdaki sistem satırı); iki kez
    // yazılıyordu.
    "olay",
    { chronicle: false },
  );
  // 0.44.0 — senaryo önce uygulanır, ilk geçmiş kaydı sonra yazılır; oyun
  // sonu penceresi istikrarı ülkenin olağan başlangıç değerinden ölçüp
  // "84 puandan 10 puana indi" diyordu.
  const scenarioOutcome = globalThis.YeniUfuklarData.scenarios.apply(
    state,
    selectedScenarioId,
    selectedScenarioId === "ozel" ? readCustomScenario() : undefined,
  );
  state.history = pushHistory(
    state.history,
    createHistoryEntry(state, scoreFor(state)),
  );
  if (scenarioOutcome) {
    addEvent(
      "🎬",
      globalThis.YeniUfuklarData.i18n.t(
        selectedScenarioId === "zengin"
          ? "scen.zenginEvent"
          : selectedScenarioId === "ozel"
            ? "scen.ozelEvent"
            : "scen.krizEvent",
      ),
      scenarioOutcome.detail,
      "sistem",
    );
  }
  // FAZ C7/C8 — yeni oyunda din/kültür ve isyan kayıtlarını kur
  // (loadGame aynı kancağı çağırır; startGame de çağırmalı — yoksa
  // state.faith/state.unrest null kalır ve ilk render/petkaller çöker).
  globalThis.YeniUfuklarData.faith?.normalizeState(state);
  globalThis.YeniUfuklarData.unrest?.normalizeState(state);
  globalThis.YeniUfuklarData.disaster?.normalizeState(state);
  globalThis.YeniUfuklarData.daily?.normalizeState(state);
  globalThis.YeniUfuklarData.aiGoals?.normalizeState(state);
  globalThis.YeniUfuklarData.news?.normalizeState(state);
  globalThis.YeniUfuklarData.politics?.normalizeState(state);
  globalThis.YeniUfuklarData.stories?.normalizeState(state);
  globalThis.YeniUfuklarData.leaders?.normalizeState(state);
  globalThis.YeniUfuklarData.tradeDeals?.normalizeState(state);
  globalThis.YeniUfuklarData.congress?.normalizeState(state);
  globalThis.YeniUfuklarData.goals?.normalizeState(state);
  setDialog(false);
  render();
  persistGame(false);
  startTicker();
  showToast(
    scenarioOutcome
      ? globalThis.YeniUfuklarData.i18n
          .t("scen.toast")
          .replace(
            "{n}",
            globalThis.YeniUfuklarData.i18n.t(
              selectedScenarioId === "zengin"
                ? "scen.zengin"
                : selectedScenarioId === "ozel"
                  ? "scen.ozel"
                  : "scen.kriz",
            ),
          )
      : tl(
          `${country.flag} ${country.shortName} için yeni bir dönem başlıyor.`,
          `${country.flag} A new era begins for ${country.shortName}.`,
        ),
  );
}

function startTicker() {
  if (ticker) window.clearInterval(ticker);
  // FAZ C10 — GÜVENİLİR TIMER: setInterval drifte ve arka sekme
  // kısıtlamasına açıktır. Zaman damgası hedefi tutulur; her kontrolde
  // geçen süre ölçülür ve gerekiyorsa günler telafi edilir (sınırlı).
  // Saniyelik kontrol,60 saniyelik kaba aralıktan çok daha güvenilirdir.
  let lastDayAt = Date.now();
  const CHECK_MS = Math.min(1000, TICK_DURATION);
  ticker = window.setInterval(() => {
    const now = Date.now();
    // 0.77.0 — Ö32: bekleyen karar varken gün ilerlemez.
    if (!state || state.paused || state.ended || currentEvent) {
      // Duraklatırken bekleyen süre birikmesin.
      lastDayAt = now;
      return;
    }
    const speed = Math.max(1, Number(elements.speed.value) || 1);
    const perDay = TICK_DURATION / speed;
    const elapsed = now - lastDayAt;
    if (elapsed < perDay) return; // henüz gün dolmadı
    // Telafi: geçen sürede kaç gün düşmeli (en fazla speed*2 — ani sıçramayı
    // önle, ama gecikmeyi de tamamen yut).
    const due = Math.floor(elapsed / perDay);
    const steps = Math.min(speed * 2, Math.max(1, due));
    lastDayAt += steps * perDay;
    // Çok geride kaldıysa (uzun kısıtlama sonrası) sıfırla.
    if (now - lastDayAt > perDay * speed * 2) lastDayAt = now - perDay;
    for (let step = 0; step < steps && !state.paused && !state.ended; step += 1)
      advanceDay();
    render();
    queueSave();
  }, CHECK_MS);
}

// 0.51.0 — müziğin ruh hali: savaşta savaş, son 20 günde kendi ülkende
// afet ya da büyük kriz olduysa afet, yoksa çağın parçası.
function musicMoodFor(game) {
  if (!game || game.ended) return "sanayi";
  const D = globalThis.YeniUfuklarData;
  if ((D.war?.activeWars?.(game) ?? []).length > 0) return "savas";
  const day = Number(game.day) || 1;
  const report = D.disaster?.latestReport?.(game);
  if (
    (report?.domestic && day - (Number(report.day) || -999) < 20) ||
    (Number(game.crisisLastDay) > 0 && day - Number(game.crisisLastDay) < 20)
  )
    return "afet";
  // 0.94.0 — kendi parçası olmayan çağ (Yapay zekâ) `mood` çalar.
  const era = D.config?.eraOf?.(day);
  return era?.mood ?? era?.id ?? "sanayi";
}

function updateMusicMood() {
  globalThis.YeniUfuklarData.sfx?.setMusicMood?.(musicMoodFor(state));
}

// 0.66.0 — Kolay: istikrar kaybı yumuşar (Mehmet'in 5. kararı: hiçbir şey
// yapmayan oyuncu en az 3 yıl dayanır). Eskiden zorluk yalnız huzursuzluğun
// sıklığını değiştiriyordu; Kolay'da oyuncu 159–567. günde düşüyordu.
// 0.90.0 — oran zorluk tablosundan: Kolay ×0,35, Normal ×0,55, Zor ×1,2
// (Zor'da kayıp büyür).
function softenStabilityLoss(before) {
  const loss = difficultySettings[state.difficulty]?.stabilityLoss ?? 1;
  if (loss !== 1 && Number.isFinite(before) && state.stability < before)
    state.stability = clampStability(
      before - (before - state.stability) * loss,
    );
}

// Kabine 30 günlük açığı (en az 80 gıda) getirtir; bedel 80 gıda için 150.
// 0.0.0-a26 — Y1: teklif 12 günlük açık (10–15 gün bandı); hazine tam
// tutara yetmezse alınabildiği kadar alınır, ama en az 10 günlük açık
// (`minDays`). Eskiden teklif 30 günlük açığı istiyor, tam tutar yetmeyince
// hiçbir şey alınmıyordu: Kolay'da 77 bin hazineli oyuncu açlıktan düştü.
// İthalat 10 günde bir (en az 10 günlük açık gelir, arada açlık olmaz).
const AUTO_FOOD = {
  food: 80,
  money: 150,
  days: 12,
  minDays: 10,
  minFood: 40,
  everyDays: 10,
};
// 0.90.0 — acil ithalatın miktarı ve bedeli (Kolay'ın kendiliğinden
// ithalatı ve Normal'in elle onaylanan önerisi aynı hesabı kullanır).
// Dönüş: `amount`/`cost` hazinenin alabildiği miktar ve bedeli, `full`
// tam teklif, `ok` en az `minDays` günlük açığın alınabildiği.
function foodImportQuote() {
  const deficit = Math.max(0, -(Number(ratesFor(state).food) || 0));
  const full = Math.min(
    999,
    Math.max(AUTO_FOOD.food, Math.ceil(deficit * AUTO_FOOD.days)),
  );
  const min = Math.min(
    full,
    Math.max(AUTO_FOOD.minFood, Math.ceil(deficit * AUTO_FOOD.minDays)),
  );
  const unitBase = AUTO_FOOD.money / AUTO_FOOD.food;
  const unit =
    (globalThis.YeniUfuklarData.config.price?.(state, AUTO_FOOD.money) ??
      AUTO_FOOD.money) / AUTO_FOOD.food || unitBase;
  const fullCost = Math.round(unit * full);
  const money = Math.max(0, Number(state.money) || 0);
  const amount =
    fullCost <= money ? full : Math.min(full, Math.floor(money / unit));
  const cost = Math.min(money, Math.round(unit * amount));
  return {
    amount,
    cost,
    deficit,
    full,
    fullCost,
    min,
    ok: amount >= min && amount > 0,
    partial: amount < full,
  };
}
function foodImportReady() {
  return !(
    Number.isFinite(state.autoFoodDay) &&
    state.day - state.autoFoodDay < AUTO_FOOD.everyDays
  );
}
function applyFoodImport(quote) {
  state.money -= quote.cost;
  state.food = Math.min(999, (Number(state.food) || 0) + quote.amount);
  state.autoFoodDay = state.day;
}
function emergencyFoodImport() {
  if (!difficultySettings[state.difficulty]?.autoFoodImport) return false;
  if (!foodImportReady()) return false;
  const quote = foodImportQuote();
  const { amount, cost } = quote;
  if (!quote.ok) return false;
  applyFoodImport(quote);
  addEvent(
    "🌾",
    tl("Acil gıda ithalatı yapıldı", "Emergency food imported"),
    tl(
      `Stoklar bitti; kabine ${formatMoney(cost)}${incomeDaysText(cost)} ödeyip ${amount} gıda getirtti${quote.partial ? " (hazinenin yettiği kadar)" : ""}. Çiftlik yatırımı bunu önler.`,
      `Stocks ran out; the cabinet paid ${formatMoney(cost)}${incomeDaysText(cost)} for ${amount} food${quote.partial ? " (as much as the treasury allowed)" : ""}. Investing in farms prevents this.`,
    ),
  );
  return true;
}

// 0.90.0 — Ö31: Normal'de acil gıda ithalatı önerisi. Gıda en çok
// FOOD_OFFER.days gün yetecekse (ya da bittiyse) ve hazine bedeli
// karşılıyorsa danışman ithalat önerir; oyuncu Devlet › Bekleyen kararlar'da
// elle onaylar ya da erteler. Ertelenen öneri 20 gün sonra yeniden gelir.
// Kolay'da kabine bunu kendiliğinden yapar; Zor'da öneri yok.
// `state.foodOffer`: null | { day, open }.
// 0.0.0-a26 — ertelenen ya da açılan öneri 20 gün sonra yeniden gelir
// (ithalatın kendisi artık 10 günde bir yapılabilir).
const FOOD_OFFER = { days: 10, retryDays: 20 };
function foodDaysLeft() {
  const food = Number(state?.food) || 0;
  if (food <= 0) return 0;
  const rate = Number(ratesFor(state).food) || 0;
  return rate < 0 ? Math.floor(food / -rate) : Infinity;
}
function foodOfferOpen() {
  return Boolean(
    state &&
    !state.ended &&
    difficultySettings[state.difficulty]?.foodOffer &&
    state.foodOffer?.open,
  );
}
function updateFoodOffer() {
  if (!difficultySettings[state.difficulty]?.foodOffer) {
    if (state.foodOffer) state.foodOffer = null;
    return;
  }
  const low = foodDaysLeft() <= FOOD_OFFER.days;
  const offer = state.foodOffer;
  if (offer?.open) {
    if (!low) offer.open = false;
    return;
  }
  if (!low || !foodImportReady()) return;
  if (offer && state.day - offer.day < FOOD_OFFER.retryDays) return;
  const quote = foodImportQuote();
  if (!quote.ok) return;
  state.foodOffer = { day: state.day, open: true };
  addEvent(
    "🌾",
    tl("Danışman: acil gıda ithalatı", "Advisor: emergency food import"),
    tl(
      `Hazine yetiyor ama gıda bitiyor. ${quote.amount} gıda ${formatMoney(quote.cost)}${incomeDaysText(quote.cost)}; onay Devlet › Bekleyen kararlar'da.`,
      `The treasury can pay but food is running out. ${quote.amount} food for ${formatMoney(quote.cost)}${incomeDaysText(quote.cost)}; approve it under State › Pending decisions.`,
    ),
    "sistem",
  );
  showToast(
    tl(
      "Danışman: hazinen dolu ama gıda bitiyor. Acil ithalatı Devlet › Bekleyen kararlar'dan onaylayabilirsin.",
      "Advisor: your treasury is full but food is running out. You can approve an emergency import under State › Pending decisions.",
    ),
    true,
  );
}
function acceptFoodOffer() {
  if (!foodOfferOpen()) return false;
  const quote = foodImportQuote();
  if (!quote.ok) {
    const need = Math.round((quote.fullCost * quote.min) / quote.full);
    showToast(
      tl(
        `Acil ithalat için en az ${formatMoney(need)} gerekli.`,
        `The emergency import needs at least ${formatMoney(need)}.`,
      ),
      true,
    );
    return false;
  }
  applyFoodImport(quote);
  state.foodOffer.open = false;
  addEvent(
    "🌾",
    tl("Acil gıda ithalatı yapıldı", "Emergency food imported"),
    tl(
      `Onayınla kabine ${formatMoney(quote.cost)}${incomeDaysText(quote.cost)} ödeyip ${quote.amount} gıda getirtti. Çiftlik yatırımı bunu önler.`,
      `With your approval the cabinet paid ${formatMoney(quote.cost)}${incomeDaysText(quote.cost)} for ${quote.amount} food. Investing in farms prevents this.`,
    ),
  );
  return true;
}
function dismissFoodOffer() {
  if (!foodOfferOpen()) return false;
  state.foodOffer.open = false;
  return true;
}

// 0.68.0 — B5: barıştan sonra Kayıtlar'a savaş raporu düşer: süre, kayıp,
// ödenen ya da alınan tazminat, toprak, moral, yedek ve istikrar.
function showWarReports() {
  for (const war of state.wars ?? []) {
    const r = war.report;
    if (!r || r.shown) continue;
    r.shown = true;
    const foe =
      war.attacker?.countryId === state.countryId ? war.defender : war.attacker;
    const name = countryById(foe?.countryId)?.shortName ?? foe?.name ?? "";
    const num = (v) => Number(v).toLocaleString(tl("tr-TR", "en-US"));
    const parts = [
      tl(`${r.days} gün sürdü`, `lasted ${r.days} days`),
      tl(
        `kayıp ${num(r.casualties)} asker (%${r.initial > 0 ? Math.round((r.casualties / r.initial) * 100) : 0})`,
        `lost ${num(r.casualties)} troops (${r.initial > 0 ? Math.round((r.casualties / r.initial) * 100) : 0}%)`,
      ),
    ];
    if (r.repPaid > 0)
      parts.push(
        tl(
          `ödenen tazminat ${formatMoney(r.repPaid)}`,
          `reparations paid ${formatMoney(r.repPaid)}`,
        ),
      );
    if (r.repGot > 0)
      parts.push(
        tl(
          `alınan tazminat ${formatMoney(r.repGot)}`,
          `reparations received ${formatMoney(r.repGot)}`,
        ),
      );
    // 0.86.0 — toprak satırı gelire yansıyanı yazar (madde 46): ganimet
    // tavandaysa bölgeler el değiştirir ama gelir değişmez.
    if (r.territory) {
      const sign = r.territory > 0 ? "+" : "−";
      const n = Math.abs(r.territory);
      const capped = Number.isFinite(r.spoils) && r.spoils !== r.territory;
      parts.push(
        capped
          ? tl(
              `toprak ${sign}${n} bölge (gelire etkisi ${r.spoils ? `${r.spoils > 0 ? "+" : "−"}%${Math.abs(r.spoils) * 2}` : "yok, sınırda"})`,
              `territory ${sign}${n} regions (income effect ${r.spoils ? `${r.spoils > 0 ? "+" : "−"}${Math.abs(r.spoils) * 2}%` : "none, at the limit"})`,
            )
          : tl(`toprak ${sign}${n} bölge`, `territory ${sign}${n} regions`),
      );
    }
    if (Number.isFinite(r.morale))
      parts.push(tl(`ordu morali ${r.morale}`, `army morale ${r.morale}`));
    if (Number.isFinite(r.reserve))
      parts.push(tl(`yedek ${num(r.reserve)}`, `reserve ${num(r.reserve)}`));
    if (Number.isFinite(r.stability) && r.stability !== 0)
      parts.push(
        tl(
          `istikrar ${r.stability >= 0 ? "+" : "−"}${Math.abs(r.stability)}`,
          `stability ${r.stability >= 0 ? "+" : "−"}${Math.abs(r.stability)}`,
        ),
      );
    addEvent(
      "📜",
      r.won
        ? tl(`Savaş raporu: ${name} (kazanıldı)`, `War report: ${name} (won)`)
        : tl(
            `Savaş raporu: ${name} (kaybedildi)`,
            `War report: ${name} (lost)`,
          ),
      `${parts.join(" · ")}.`,
      "savas",
    );
  }
}

// 0.86.0 — teslimiyetten sonra eklenen ±8 istikrar savaş raporuna da
// girer (madde 46; rapor settlePeace içinde yazılıyordu).
function refreshWarReport(war) {
  const r = war?.report;
  if (!r || r.shown || !Number.isFinite(war.stabilityStart)) return;
  r.stability = Math.round(state.stability - war.stabilityStart);
}

// 0.86.0 — Ö3: cephe uca dayanınca rakibin barış teklifi ya da şartı.
function announceWarOffer(war, foe, i18nWar) {
  const o = war.offer;
  const lands = o.territory.length
    ? o.territory
        .map((t) => globalThis.YeniUfuklarData.war.territoryName(state, t))
        .join(", ")
    : "—";
  const title = i18nWar
    .t(o.playerWinning ? "war.offerTitle" : "war.demandTitle")
    .replace("{n}", foe.name);
  addEvent(
    "🕊",
    title,
    i18nWar
      .t(o.playerWinning ? "war.offerDetail" : "war.demandDetail")
      .replace("{m}", formatMoney(o.reparations))
      .replace("{t}", lands)
      .replace("{d}", String(globalThis.YeniUfuklarData.war.WAR_CFG.EDGE_DAYS)),
    "savas",
  );
  showToast(title, !o.playerWinning);
}

function answerWarOffer(warId, kind) {
  const warApi = globalThis.YeniUfuklarData.war;
  const i18n = globalThis.YeniUfuklarData.i18n;
  if (!warApi || !state) return;
  const war = state.wars?.find((w) => w.id === warId);
  const winning = Boolean(war?.offer?.playerWinning);
  const res =
    kind === "accept"
      ? warApi.acceptOffer(state, warId)
      : kind === "haggle"
        ? warApi.haggleOffer(state, warId)
        : warApi.rejectOffer(state, warId);
  if (!res?.ok) return showToast(i18n.t("war.noTerms"), true);
  if (kind === "reject" || res.accepted === false) {
    const text = i18n.t(
      kind === "reject" ? "war.offerRejected" : "war.haggleFailed",
    );
    addEvent("⚔", text, "", "savas");
    showToast(text, true);
  } else {
    const text = i18n
      .t(winning ? "war.offerAccepted" : "war.demandAccepted")
      .replace("{m}", formatMoney(res.reparations));
    addEvent("☮", text, warSpoilsLine(i18n), "savas");
    showToast(text);
    playSfx("success");
    showWarReports();
  }
  render();
  persistGame(false);
}

// 0.69.0 — B18: istikrar defteri. Gün içinde istikrarın her değişimi
// kaynağına yazılır (son 30 gün); Devlet sekmesinde "nereden geldi, nereye
// gitti" dökümü. ledgerMark(label) bir önceki işaretten bu yana olan farkı
// o kaynağa yazar.
const LEDGER_DAYS = 30;
let ledgerOwner = null;
let ledgerLast = 0;
// 0.70.0 — B9: aynı işaretlerle ülke başına ilişki değişimi de yazılır.
let relationLast = new Map();
function relationSnapshot() {
  const out = new Map();
  for (const rel of state.diplomacy ?? [])
    if (rel && Number.isFinite(rel.relation))
      out.set(rel.countryId, rel.relation);
  return out;
}
function relationMark(label) {
  const now = relationSnapshot();
  const day = Number(state.day) || 1;
  for (const [id, value] of now) {
    const before = relationLast.get(id);
    if (!Number.isFinite(before)) continue;
    const delta = value - before;
    if (Math.abs(delta) < 1e-6) continue;
    if (!Array.isArray(state.relationLedger)) state.relationLedger = [];
    const list = state.relationLedger;
    let entry = list[list.length - 1];
    if (!entry || entry.day !== day) {
      entry = { day, by: {} };
      list.push(entry);
    }
    const row = entry.by[id] ?? (entry.by[id] = {});
    row[label] = Math.round(((row[label] || 0) + delta) * 100) / 100;
  }
  relationLast = now;
  const list = state.relationLedger;
  while (list?.length && list[0].day <= day - LEDGER_DAYS) list.shift();
}
// 0.88.0 — Ö14: ilişki defterine diplomasiye özel kaynak. relationTag
// yalnız ilişki farkını yazar (istikrar defteri kendi etiketleriyle kalır);
// withRelationTag bir oyuncu kararını öncesi ve sonrasıyla ayırır. Eskiden
// sınır olayı günlük sürüklenmeyle, büyükelçi yardımla aynı satırdaydı.
function relationTag(label) {
  if (!state) return;
  if (ledgerOwner !== state) {
    ledgerMark("decision");
    return;
  }
  relationMark(label);
}
function withRelationTag(label, fn) {
  relationTag("decision");
  try {
    return fn();
  } finally {
    relationTag(label);
  }
}
function ledgerMark(label) {
  if (!state) return;
  const s = Number(state.stability);
  if (!Number.isFinite(s)) return;
  if (ledgerOwner !== state) {
    ledgerOwner = state;
    ledgerLast = s;
    relationLast = relationSnapshot();
    return;
  }
  relationMark(label);
  const delta = s - ledgerLast;
  ledgerLast = s;
  if (Math.abs(delta) < 1e-6) return;
  // 0.98.0 — Ö44: yılın kayıpları karnede "en büyük üç kayıp" olur.
  globalThis.YeniUfuklarData.yearbook?.noteStability?.(state, label, delta);
  if (!Array.isArray(state.stabilityLedger)) state.stabilityLedger = [];
  const list = state.stabilityLedger;
  const day = Number(state.day) || 1;
  let entry = list[list.length - 1];
  if (!entry || entry.day !== day) {
    entry = { day, by: {} };
    list.push(entry);
  }
  entry.by[label] = Math.round(((entry.by[label] || 0) + delta) * 100) / 100;
  while (list.length && list[0].day <= day - LEDGER_DAYS) list.shift();
}

function advanceDay() {
  if (!state || state.ended) return;
  ledgerMark("decision");
  globalThis.YeniUfuklarData.sanitizeState(state);
  const moneyAtStart = state.money;
  const stabilityAtStart = state.stability;
  state.day += 1;
  updateMusicMood();
  flushDigest();
  // 0.29.0 — yeni çağ: haber, bildirim ve oyun durur.
  const eraNow = globalThis.YeniUfuklarData.config.eraOf?.(state.day);
  if (eraNow) {
    if (!state.era) state.era = eraNow.id;
    else if (state.era !== eraNow.id) {
      state.era = eraNow.id;
      const pick = globalThis.YeniUfuklarData.i18n.pick;
      const title = tl(
        `Yeni çağ: ${pick(eraNow.name)}`,
        `New era: ${pick(eraNow.name)}`,
      );
      addEvent(
        "✦",
        title,
        pick(eraNow.unlocks ?? { tr: "", en: "" }),
        "sistem",
      );
      // 0.33.0 — çağ haberi yıl karnesiyle aynı güne düşerse karnenin
      // içinde yazılır; ayrı bildirim karnenin üstüne binmez.
      lastEraNews = {
        day: state.day,
        text: `${title} · ${pick(eraNow.unlocks ?? { tr: "", en: "" })}`,
      };
      if ((state.day - 1) % 365 !== 0) showToast(lastEraNews.text);
      state.paused = true;
      playSfx("achievement");
    }
  }
  // Merkez bankası: dünkü defteri kapat, bugünün defterini aç.
  const bank = globalThis.YeniUfuklarData.centralBank;
  bank?.beginDay(state);
  // 0.80.0 — madde 20: fiyat ölçeğinin 30 günlük ortalaması için bugünün
  // brüt geliri (günün bütün bedelleri bu ölçekle hesaplanır).
  globalThis.YeniUfuklarData.config.recordIncomeSample?.(state);

  // FAZ10 — öğretici 30 günlük hedefi: süre dolarsa kapat.
  if (globalThis.YeniUfuklarData.tutorial.expire(state)) {
    addEvent(
      "📖",
      tl("Öğretici tamamlandı", "Tutorial finished"),
      tl("30 günlük hedef süresi doldu.", "The 30-day goal period ended."),
      "sistem",
    );
    showToast(
      tl(
        "Öğretici süresi doldu — 30 günlük hedef kapandı.",
        "Tutorial time is up — the 30-day goal closed.",
      ),
    );
  }

  // Dönüm noktası ödülleri (30/60/100/150/200 — tüm modlar);
  // 200. günden sonra her50 günde bir tekrarlayan mini-dönüm (denge P2).
  const milestone =
    DAY_MILESTONES[state.day] ??
    // 0.33.0 — 200. günden sonra her 100 günde bir küçük dönüm noktası.
    // Eskiden her 50 günde sahte çağ haberi veriyordu (gerçek çağlarla
    // karışıyordu) ve parası sabit 3.000 birimdi. Ödül artık üç günlük gelir.
    (state.day > 200 && state.day % 100 === 0
      ? {
          money: Math.max(
            3000,
            Math.round(Math.max(0, ratesFor(state).money) * 3),
          ),
          science: 25,
        }
      : null);
  if (milestone) {
    if (typeof milestone.money === "number")
      state.money = Math.min(
        globalThis.YeniUfuklarData.SANITIZE.MONEY_CAP,
        state.money + milestone.money,
      );
    if (typeof milestone.stability === "number")
      state.stability = clampStability(state.stability + milestone.stability);
    if (typeof milestone.science === "number")
      // 0.33.0 — ödül bilimi hiçbir zaman azaltmaz (eskiden 999'a kırpıyordu).
      state.science += milestone.science;
    // 0.24.0 — ödül metni oyun birimiyle değil, ülkenin parasıyla yazılır
    // ("+3000 hazine" yerine "Hazine +₺15,4 milyar").
    const milestoneText = milestoneMessage(milestone);
    addEvent(
      "◆",
      tl(`${state.day}. gün dönüm noktası`, `Day ${state.day} milestone`),
      milestoneText,
      "sistem",
    );
    showToast(
      tl(
        `${state.day}. gün: ${milestoneText}`,
        `Day ${state.day}: ${milestoneText}`,
      ),
    );
    playSfx("achievement");
  }
  const rates = ratesFor(state);
  const moneyBeforeTax = state.money;
  state.money = Math.max(0, state.money + rates.money);
  bank?.recordTaxIncome(
    state,
    moneyBeforeTax,
    rates.money,
    globalThis.YeniUfuklarData.laws?.dailyEffects?.(state)?.money ?? 0,
  );
  state.food = Math.max(0, Math.min(999, state.food + rates.food));
  ledgerMark("milestone");
  // Denge: bilim tavanı yok (rakiplerde de yok) — 999 tavanı toplu
  // teknoloji dönüşümünü her gün 999'a sıkıştırıp yarışı kırıyordu.
  state.science += rates.science;
  // Madde3 — gıda fazlası artık tavana yığılmaz: ordu bakımı
  // stok fazlasından harcar, kalanı ihracata dönüşür (hazineye nakit).
  const resourceSettle =
    globalThis.YeniUfuklarData.resourceTrade?.settle?.(state);
  if (resourceSettle && resourceSettle.money > 0) {
    const beforeExport = state.money;
    // 4. aşama: savaşta ve yaptırımda ihracat geliri düşer.
    // 5. aşama: ticaret ortaklarının istikrarı da ihracata yansır.
    const tradeFactor =
      (globalThis.YeniUfuklarData.army?.tradeFactor?.(state) ?? 1) *
      (globalThis.YeniUfuklarData.society?.partnerFactor?.(state) ?? 1);
    state.money = Math.min(
      globalThis.YeniUfuklarData.SANITIZE.MONEY_CAP,
      state.money + resourceSettle.money * tradeFactor,
    );
    bank?.record(state, "ticaret", state.money - beforeExport);
    if (!state.resourceExportNoted) {
      state.resourceExportNoted = true;
      addEvent(
        "⇄",
        globalThis.YeniUfuklarData.i18n.t("res.exportTitle"),
        globalThis.YeniUfuklarData.i18n
          .t("res.exportDetail")
          .replace("{m}", formatMoney(resourceSettle.money)),
        "ekonomi",
      );
    }
  }
  advanceRivals();
  advanceRivalRelations();
  state.stability = clampStability(
    state.stability + (fiscalPolicies[state.taxPolicy]?.stability ?? 0),
  );

  // FAZ B1 — vergi göstergelerinin günlük etkileri: enflasyon geliri
  // eritir, işsizlik istikrarı düşürür, büyüme destek verir.
  const taxImpact = globalThis.YeniUfuklarData.taxes.advanceImpact(state);
  if (taxImpact.money) {
    const beforeImpact = state.money;
    state.money = Math.max(0, state.money + taxImpact.money);
    bank?.record(state, "enflasyon", state.money - beforeImpact);
  }
  if (taxImpact.stability)
    state.stability = clampStability(state.stability + taxImpact.stability);

  ledgerMark("tax");
  // FAZ B3 — bakan performansı: günlük rapor, itibar kayması ve büyük
  // proje/önemli politika önerileri (oyuncu onayına sunulur).
  const cabinetOutcome =
    globalThis.YeniUfuklarData.ministers.advanceDaily(state);
  for (const proposal of cabinetOutcome.proposals) {
    const i18n = globalThis.YeniUfuklarData.i18n;
    const ministryName = i18n.t(`ministry.${proposal.ministryId}`);
    addEvent(
      "\u{1f4cb}",
      i18n.t("proposal.label"),
      i18n.t(`proposal.title.${proposal.kind}`).replace("{n}", ministryName),
      "sistem",
      { chronicle: false },
    );
  }

  // FAZ C2 — dünya ekonomileri:167 ülkenin günlük simülasyonu
  // (petrol, büyüme, enflasyon, işsizlik, bütçe, borç, ticaret, üretim).
  globalThis.YeniUfuklarData.worldEcon.tickDaily(state);
  globalThis.YeniUfuklarData.worldEcon.syncPlayer(state);
  // Ülke parası: fiyat seviyesi enflasyonla, piyasa kuru enflasyon farkıyla kayar.
  globalThis.YeniUfuklarData.currency?.tickDaily(state);
  // Yasaların istikrar etkisi 10 günde bir uygulanır.
  globalThis.YeniUfuklarData.laws?.tickDaily(state);
  // FAZ C3 — askeri güçler: oyuncu bakımı +167 ülkenin kuvvet değişimi
  const trackMoney = (kind, fn) => (bank ? bank.track(state, kind, fn) : fn());
  trackMoney("ordu", () =>
    globalThis.YeniUfuklarData.worldMil.tickPlayer(state),
  );
  globalThis.YeniUfuklarData.worldMil.tickWorld(state);

  // 1. aşama — merkez bankası (basım enflasyonu söner), piyasalar
  // (altın/gümüş/dolar/euro) ve ürün ticareti (otomatik ithalat/ihracat).
  bank?.tickDaily(state);
  advanceEconomyCore();

  ledgerMark("economy");
  // FAZ C4 — savaş turu: kayıp · maliyet · moral · lojistik · cephe ·
  // uluslararası tepki · teslimiyet · savaş yorgunluğu.
  const warTick = trackMoney("savas", () =>
    globalThis.YeniUfuklarData.war?.tickWar?.(state, Math.random, state.day),
  );
  if (warTick?.events?.length) {
    const warApi = globalThis.YeniUfuklarData.war;
    const i18nWar = globalThis.YeniUfuklarData.i18n;
    const playerIso = warApi.isoFor(state.countryId);
    for (const ev of warTick.events) {
      const war = state.wars.find((w) => w.id === ev.warId);
      if (!war || war.phase !== "active") continue;
      const playerAttacks = war.attacker.iso === playerIso;
      const foe = playerAttacks ? war.defender : war.attacker;
      // 0.27.0: cephe haberi her gün değil 5 günde bir (kronik doluyordu).
      if (
        (ev.aLoss > 0 || ev.dLoss > 0) &&
        (state.day - war.startDay) % 5 === 0
      ) {
        addEvent(
          "⚔",
          i18nWar
            .t("war.frontTitle")
            .replace("{n}", foe.name)
            .replace("{d}", String(state.day - war.startDay)),
          i18nWar
            .t("war.frontDetail")
            .replace("{a}", String(ev.aLoss))
            .replace("{b}", String(ev.dLoss))
            .replace("{f}", String(Math.round(ev.front))),
          "savas",
        );
      }
      // Yorgunluk ve teslimiyet eşiği savaş başına bir kez duyurulur.
      if (ev.weariness && !war.wearyNoted) {
        war.wearyNoted = true;
        addEvent(
          "⏳",
          i18nWar.t("war.wearyTitle"),
          i18nWar.t("war.wearyDetail"),
          "savas",
        );
        showToast(i18nWar.t("war.wearyToast"), true);
      }
      // 0.27.0: kuvveti ya da morali çöken rakip teslim olur; oyuncunun
      // kendi ordusu çökerse bir kez uyarılır (teslim olmak oyuncunun kararı).
      const foeBroke = playerAttacks ? ev.dBreak : ev.aBreak;
      const meBroke = playerAttacks ? ev.aBreak : ev.dBreak;
      // 0.86.0 — cephe 10 gün uçta kalınca geride kalan teslim olur
      // (madde 11); eskiden cephe 0'da 65–75 gün bekleniyordu.
      const foeIso = playerAttacks ? war.defender.iso : war.attacker.iso;
      const edgeFoe = ev.edgeEnd && ev.edgeLoser === foeIso;
      const edgeMe = ev.edgeEnd && ev.edgeLoser === playerIso;
      if (ev.offerNew && war.offer) announceWarOffer(war, foe, i18nWar);
      if (foeBroke || edgeFoe) {
        const res = warApi.surrender(state, war.id, foe.countryId);
        if (res?.ok) {
          const text = i18nWar
            .t("war.foeSurrender")
            .replace("{n}", foe.name)
            .replace("{m}", formatMoney(res.reparations));
          addEvent("🏳", text, warSpoilsLine(i18nWar), "savas");
          showToast(text);
          // 0.35.0 — zafer ülkeyi toparlar (eskiden kazanılan savaş bile
          // istikrarı 91'den 48'e indirip öyle bırakıyordu).
          state.stability = Math.min(100, state.stability + 8);
          refreshWarReport(war);
          if (state.factions)
            state.factions.ordu = Math.min(
              100,
              (Number(state.factions.ordu) || 50) + 6,
            );
          playSfx("achievement");
          continue;
        }
      }
      // 0.35.0 — oyuncunun ordusu 10 gün çökük kalırsa teslimiyet imzalanır;
      // eskiden kaybedilen savaşın bir sonu yoktu.
      if (!meBroke) war.brokenSince = null;
      else if (!Number.isFinite(war.brokenSince)) war.brokenSince = state.day;
      if ((meBroke && state.day - war.brokenSince >= 10) || edgeMe) {
        const res = warApi.surrender(state, war.id, state.countryId);
        if (res?.ok) {
          const text = i18nWar
            .t(edgeMe ? "war.edgeSurrender" : "war.meSurrender")
            .replace("{n}", foe.name)
            .replace("{m}", formatMoney(res.reparations));
          addEvent(
            "🏳",
            text,
            `${i18nWar.t(edgeMe ? "war.edgeSurrenderDetail" : "war.meSurrenderDetail")} ${warSpoilsLine(i18nWar)}`,
            "savas",
          );
          showToast(text, true);
          state.stability = Math.max(0, state.stability - 8);
          refreshWarReport(war);
          continue;
        }
      }
      if (meBroke && !war.breakNoted) {
        war.breakNoted = true;
        addEvent(
          "🏳",
          i18nWar.t("war.breakTitle"),
          i18nWar.t("war.breakDetail"),
          "savas",
        );
        showToast(i18nWar.t("war.breakTitle"), true);
      }
      // 180 günü geçen savaş barışla biter. 0.35.0: oyuncunun açtığı savaş
      // da (eskiden yalnız rakibin açtığı savaş bitiyordu).
      if (state.day - war.startDay >= 180) {
        // 0.86.0 — kendiliğinden barışta kazanan oyuncu azami tazminatı
        // ve işgal edilen toprağı alır (eskiden tazminat 0 kalıyordu).
        const res = warApi.makePeace(state, war.id, {
          reparations: Number.MAX_SAFE_INTEGER,
          territory: [...war.occupied],
        });
        if (res?.ok) {
          const text = war.aiDeclared
            ? i18nWar
                .t("war.aiPeace")
                .replace("{n}", foe.name)
                .replace("{m}", formatMoney(res.reparations))
            : i18nWar.t("war.longPeace").replace("{n}", foe.name);
          addEvent("☮", text, warSpoilsLine(i18nWar), "savas");
          showToast(text);
        }
      }
    }
  }

  showWarReports();

  ledgerMark("war");
  // 0.56.0 — savaşsız geçen her 180 günde ganimet ya da toprak kaybının
  // gelir etkisi bir adım (%2) sıfıra yaklaşır.
  if (globalThis.YeniUfuklarData.war?.decaySpoils?.(state)) {
    const i18nSp = globalThis.YeniUfuklarData.i18n;
    addEvent("🕊", i18nSp.t("war.spoilsFade"), warSpoilsLine(i18nSp), "savas");
  }

  // FAZ C6 —6 seviyeli günlük ilişki sürüklemesi (seviye ↔ ilişki döngüsü).
  globalThis.YeniUfuklarData.diplomacy?.driftDaily?.(state, Math.random);
  relationTag("drift");
  // 0.65.0 — ittifak ilişki uzun süre düşük kalırsa çözülür; savaştaki
  // müttefik yardım ister (Mehmet'in 4. kararı).
  allyNews();
  relationTag("alliance");
  // 0.97.0 — Ö17 özel sipariş, Ö49 ürün sözleşmesi.
  partnerTradeNews();
  relationTag("trade");
  // 0.35.0 — güç dengesi (koalisyon) ve rakipler arası savaşlar.
  const balance = globalThis.YeniUfuklarData.diplomacy?.balanceTick?.(
    state,
    scoreFor(state),
  );
  if (balance) announceCoalition(balance);
  relationTag("coalition");
  for (const ev of globalThis.YeniUfuklarData.rivalWars?.tick?.(
    state,
    Math.random,
  ) ?? []) {
    addEvent(ev.kind === "start" ? "⚔" : "☮", ev.title, ev.detail, "savas");
    if (ev.kind === "start") showToast(ev.title);
  }
  relationTag("rivalwar");
  // 0.24.0 — ara sıra diplomatik sorun (sınır, ticaret, casusluk).
  const incident = globalThis.YeniUfuklarData.diplomacy?.incidentTick?.(
    state,
    Math.random,
  );
  if (incident) announceIncident(incident);
  relationTag("incident");
  announceRelationChanges();

  ledgerMark("diplomacy");
  // FAZ C7 — din/kültür: hoşgörü ve uyum günlük sürüklenir.
  const faithTick = globalThis.YeniUfuklarData.faith?.tickDaily?.(
    state,
    Math.random,
  );
  if (faithTick?.event) {
    addEvent(
      faithTick.event.type === "harmony-up" ? "🕌" : "⚠",
      faithTick.event.type === "harmony-up"
        ? tl("Kültürel uyum yükseldi", "Cultural harmony rose")
        : tl("Kültürel uyum düştü", "Cultural harmony fell"),
      faithTick.event.text,
      "kultur",
    );
  }
  // 0.89.0 — yıl dönümünde iki yeni din görevlisi havuza katılır.
  if (faithTick?.joined?.length) {
    const i18n = globalThis.YeniUfuklarData.i18n;
    addEvent(
      "🕊",
      i18n.t("faith.poolTitle"),
      i18n.t("faith.poolJoined").replace("{n}", faithTick.joined.join(", ")),
      "kultur",
    );
  }

  ledgerMark("culture");
  // FAZ C8 — İsyan/protesto: çözülmeyen hareket günlük büyür, yenisi tetiklenir.
  const unrestTick = globalThis.YeniUfuklarData.unrest?.tickDaily?.(
    state,
    Math.random,
  );
  if (unrestTick?.forced) {
    const sol = unrestTick.solution;
    addEvent(
      sol.icon,
      sol.id === "army"
        ? tl("İsyan kontrol edilemedi", "The unrest got out of control")
        : tl("Protesto müzakereyle kapandı", "The protest ended in talks"),
      `${unrestTick.outcome.text ?? ""} ${tl("İstikrar", "Stability")} ${unrestTick.outcome.stabilityDelta}.`.trim(),
      "isyan",
    );
    showToast(
      sol.id === "army"
        ? tl(
            "İsyan büyüdü: sert müdahale uygulandı.",
            "The unrest grew: a hard crackdown was used.",
          )
        : tl(
            "Protesto cevapsız kaldı: hükümet müzakereye oturdu.",
            "The protest went unanswered: the government opened talks.",
          ),
      true,
    );
    playSfx("error");
  } else if (unrestTick && !unrestTick.forced) {
    const limit = globalThis.YeniUfuklarData.unrest.daysLimit?.(state) ?? 7;
    addEvent(
      "⚠",
      tl("Protesto sürüyor", "Protest continues"),
      tl(
        `Çözülmedi: istikrar ${unrestTick.stabilityHit}. Gün ${unrestTick.days}/${limit}.`,
        `Unresolved: stability ${unrestTick.stabilityHit}. Day ${unrestTick.days}/${limit}.`,
      ),
      "isyan",
    );
    // 0.66.0 — B25: Kolay'da istikrar 40'ın altındayken protesto cevapsızsa
    // danışman bir kez uyarır.
    const active = state.unrest?.active;
    if (
      difficultySettings[state.difficulty]?.advisorWarnings &&
      active &&
      !active.warned &&
      state.stability < 40
    ) {
      active.warned = true;
      showToast(
        tl(
          "Danışman: protesto sürüyor ve istikrar düşük. Üst çubuktaki protesto uyarısına dokunup bir çözüm seç.",
          "Advisor: a protest is going on and stability is low. Tap the protest warning in the top bar and pick a solution.",
        ),
        true,
      );
    }
  }
  const unrestNew = globalThis.YeniUfuklarData.unrest?.advance?.(
    state,
    Math.random,
  );
  if (unrestNew) {
    const type = globalThis.YeniUfuklarData.unrest.TYPES.find(
      (x) => x.id === unrestNew.kind,
    );
    addEvent(
      unrestNew.icon,
      `${type?.title ?? tl("Halk hareketi", "Popular movement")} (${tl("Şiddet", "Severity")} ${unrestNew.severity})`,
      unrestNew.cause,
      "isyan",
    );
    showToast(
      globalThis.YeniUfuklarData.i18n
        .t("danger.started")
        .replace("{t}", type?.title ?? "Halk hareketi"),
      true,
    );
    playSfx("error");
    // Modal AÇILMAZ (kriz/hizip sistemiyle tutarlı): panel + bildirim yeter,
    // oyuncu "Çözüm Seç" ile dialogu açar. Rastgele modal günlük ilerlemeyi
    // ve testleri kilitleyebilirdi.
  }

  ledgerMark("unrest");
  // FAZ C9 — doğal afet: yeniden yapılanma ilerler, yeni afet tetiklenir.
  const disasterTick = trackMoney("afet", () =>
    globalThis.YeniUfuklarData.disaster?.tickDaily?.(state, Math.random),
  );
  if (disasterTick?.reconstructed) {
    addEvent(
      "🏗",
      tl("Yeniden yapılanma tamamlandı", "Reconstruction complete"),
      tl(
        `${disasterTick.report.city} ayağa kalktı; istikrar toparlandı.`,
        `${disasterTick.report.city} is back on its feet; stability recovered.`,
      ),
      "afet",
    );
    showToast(tl("Yeniden yapılanma tamamlandı.", "Reconstruction complete."));
  }
  const disasterNew = trackMoney("afet", () =>
    globalThis.YeniUfuklarData.disaster?.advance?.(state, Math.random),
  );
  if (disasterNew) {
    globalThis.YeniUfuklarData.markets?.shock(state, "disaster", {
      countries: [disasterNew.iso, disasterNew.countryId].filter(Boolean),
    });
    addEvent(
      disasterNew.icon,
      `${disasterNew.title} · ${disasterNew.city}`,
      tl(
        `${disasterNew.countryName} · Ölüm ${disasterNew.deaths} · Hasar ${formatMoney(disasterNew.damage)} · Yeniden yapılanma ${disasterNew.reconstructionDays} gün · Müdahale ${formatPercent(disasterNew.responseScore)}`,
        `${disasterNew.countryName} · Deaths ${disasterNew.deaths} · Damage ${formatMoney(disasterNew.damage)} · Reconstruction ${disasterNew.reconstructionDays} days · Response ${formatPercent(disasterNew.responseScore)}`,
      ),
      "afet",
    );
    // 0.24.0 — kırmızı bildirim yalnız kendi ülkende; oyundaki rakip
    // ülkedeki afet sade bildirim, oyunda olmayan ülkeninki yalnız haberde.
    const rivalHit = state.rivals?.some(
      (rival) => rival.id === disasterNew.countryId,
    );
    if (disasterNew.domestic) {
      showToast(`${disasterNew.title} — ${disasterNew.city}`, true);
      playSfx("disaster");
      // 0.77.0 — madde 18: afet raporu açık bir pencerenin üstüne
      // açılmaz; o pencere kapanınca sırası gelir.
      whenNoDialogOpen(openDisaster);
    } else if (rivalHit) {
      showToast(`${disasterNew.title} — ${disasterNew.countryName}`);
    }
    // 5. aşama: afet bir rakibi vurduysa yardım ister.
    const aidAsk = globalThis.YeniUfuklarData.society?.onDisaster?.(
      state,
      disasterNew,
    );
    if (aidAsk) announceSocietyEvent(aidAsk);
  }

  // 2. aşama — günün havası ve mevsim olayı (yangın, sıcak, kar, sel...).
  const seasonal = trackMoney("afet", () =>
    globalThis.YeniUfuklarData.seasons?.advance?.(state, Math.random),
  );
  if (seasonal) {
    addEvent(seasonal.icon, seasonal.title, seasonal.detail, "afet");
    if (seasonal.severity >= 2) showToast(seasonal.title, true);
  }

  ledgerMark("disaster");
  // 3. aşama — madenler: sondaj sonucu, günlük üretim ve maden olayları.
  advanceMines();
  // 0.81.0 — madde 28: maden kazası ve grevi "Yasalar, ekonomi,
  // madenler" satırına, ordu ve düşman eylemleri kendi satırına yazılır.
  // Eskiden hepsi "Kabine, nüfus, hedefler" diye görünüyordu; o satır artık
  // yalnız kabine, nüfus ve hedef olaylarını taşır.
  ledgerMark("economy");

  // 4. aşama — teçhizat bakımı, paralı asker ücreti, savaş ekonomisi,
  // düşman eylemleri ve olay zincirleri.
  advanceArmy();
  ledgerMark("army");

  // 5. aşama — nüfus yapısı, teşvik önerileri, yardım istekleri, grev.
  advanceSociety();

  // Danışman kartları: zamana yayılan kabine kararları ve yeni kart.
  advanceCouncil();

  // Yıl sonu karnesi: yıl bittiyse karneyi kapat, bugünü yıla ekle.
  advanceYearbook(Boolean(disasterNew?.domestic));

  // 0.19.0 — yıllık ulusal hedefler ve mega proje taksiti.
  advanceAmbitions();

  // Barış sonrası toparlanma: moral/lojistik yavaşça düzelir.
  if (state.warRecovery && typeof state.warRecovery === "object") {
    const wm = globalThis.YeniUfuklarData.worldMil;
    for (const iso of Object.keys(state.warRecovery)) {
      if (state.day >= state.warRecovery[iso]) {
        delete state.warRecovery[iso];
        continue;
      }
      const c = state.worldMil?.countries?.[iso];
      if (c) {
        c.morale = Math.min(100, c.morale + 0.4);
        c.readiness = Math.min(100, c.readiness + 0.3);
      }
      if (iso === globalThis.YeniUfuklarData.war?.isoFor?.(state.countryId)) {
        const mil = wm?.ensure?.(state);
        if (mil) mil.morale = Math.min(100, mil.morale + 0.4);
      }
    }
  }

  // Denge: fazla bilim teknolojiye çevrilir, ama araştırma ağacı bitmeden
  // SCIENCE_RESERVE kadar stok korunur; yoksa stok 100'ü hiç geçemiyor ve
  // Nükleer enerji (120), Mavi ekonomi (170), Kuantum (180) alınamıyordu.
  // 0.24.0 — ağaç bitince de yedek korunur: sürekli araştırmalar bilim ister.
  // 0.62.0 — açık çağ konusu varsa yedek onun bilim bedeline yükselir.
  // 0.91.0 — Ö43 araştırma kuyruğu ve Ö29 bilim kurumu teknolojiye
  // çevrimden önce çalışır.
  autoResearchTick();
  scienceInstitutionTick();
  const scienceReserve = Math.max(
    globalThis.YeniUfuklarData.config.SCIENCE_RESERVE,
    eraScienceTarget(state),
  );
  // Her teknoloji seviyesi bir öncekinden pahalı (100 + seviye bilim):
  // teknoloji yıllar içinde yüzlerde kalır, 10.000 sınırına dayanmaz.
  if (state.science >= scienceReserve + techLevelCost(state.tech)) {
    const techBefore = state.tech;
    while (state.science >= scienceReserve + techLevelCost(state.tech)) {
      state.science -= techLevelCost(state.tech);
      state.tech += 1;
    }
    // Haber akışı her gün dolmasın: yalnız her 10 seviyede bir haber.
    if (Math.floor(state.tech / 10) > Math.floor(techBefore / 10)) {
      addEvent(
        "⌬",
        tl("Teknolojik atılım", "Technological breakthrough"),
        tl(
          `Bilim yatırımları teknoloji seviyeni ${state.tech} yaptı.`,
          `Science investment raised your technology level to ${state.tech}.`,
        ),
        "arastirma",
      );
    }
  }

  ledgerMark("admin");
  // 0.66.0 — Kolay: gıda biterse kabine kendiliğinden acil ithalat yapar
  // (hazine yetiyorsa, 30 günde bir). Eskiden hiçbir şey yapmayan oyuncu
  // hazinesi dolu olsa da aç kalıp düşüyordu (karar 5).
  if (state.food <= 0) emergencyFoodImport();
  updateFoodOffer();
  if (state.food <= 0) {
    state.stability = clampStability(state.stability - 2);
    ledgerMark("food");
    addEvent(
      "!",
      tl("Gıda stokları kritik", "Food stocks critical"),
      tl(
        "Gıda üretimini artırmak istikrarı korur.",
        "Raising food output protects stability.",
      ),
    );
  } else if (
    state.day % (difficultySettings[state.difficulty]?.recoveryEvery ?? 12) ===
      0 &&
    state.stability < 70
  ) {
    // 0.36.0 — sessiz: "Ulusal istikrar yükseldi" haberi 12 günde bir, çöküş
    // günlerinde bile çıkıyordu.
    // 0.47.0 — kendiliğinden toparlanma yalnız 70'in altında (eskiden
    // istikrarı her 12 günde bir 100'e doğru itiyordu).
    state.stability = Math.min(100, state.stability + 1);
  }
  ledgerMark("recovery");
  // 0.36.0 — senaryo ilk 3 yıl istikrara günlük baskı yapar.
  const scenarioPressure =
    globalThis.YeniUfuklarData.scenarios?.stabilityPressure?.(state) ?? 0;
  if (scenarioPressure)
    state.stability = clampStability(state.stability + scenarioPressure);

  ledgerMark("scenario");
  // Oyun düz ve sonsuzdur: zafer puanı, sıralama ya da gün sınırıyla biten
  // dönem yoktur. Yalnız yenilgi koşulları (iflas, çöküş, isyan) oyunu bitirir.
  // Rekor: ulaşılan en yüksek ulusal güç.
  state.recordScore = Math.max(state.recordScore ?? 0, scoreFor(state));
  softenStabilityLoss(stabilityAtStart);
  ledgerMark("easy");
  state.treasuryZeroDays =
    moneyAtStart <= 0 ? (state.treasuryZeroDays ?? 0) + 1 : 0;
  state.unrestDays = state.stability <= 20 ? (state.unrestDays ?? 0) + 1 : 0;
  if (!state.ended) {
    // Yenilgi koşulları
    if (state.stability <= 0) {
      endDefeat("collapse");
    } else if (state.treasuryZeroDays >= 7) {
      endDefeat("bankruptcy");
    } else if (state.unrestDays >= 7) {
      endDefeat("uprising");
    }
  }

  if (!state.ended) {
    for (const route of state.routes ?? []) {
      if (
        route.protected &&
        !globalThis.YeniUfuklarData.routes.atWar(state, route.countryId)
      ) {
        route.protected = false;
        route.warCut = false;
        route.active = true;
      }
    }
  }
  ledgerMark("other");
  if (!state.ended) {
    for (const crisis of globalThis.YeniUfuklarData.factions.advance(state)) {
      const beforeFaction = state.stability;
      state.stability = clampStability(state.stability + crisis.stabilityDelta);
      softenStabilityLoss(beforeFaction);
      state.money = Math.max(0, state.money + crisis.moneyDelta);
      addEvent("⚠", crisis.title, crisis.detail, "hizip");
      showToast(crisis.toast, true);
      playSfx("error");
      renderFactions();
    }
  }
  ledgerMark("factions");
  // 0.29.0 — hizip talepleri.
  if (!state.ended) {
    const demandEvent = globalThis.YeniUfuklarData.factions.tickDemand?.(
      state,
      Math.random,
    );
    if (demandEvent) announceFactionDemand(demandEvent);
  }
  // 0.41.0 — zirvede kongre oylaması, kongre kararlarının etkisi ve
  // kişisel hedef.
  if (!state.ended && pendingCongress && !currentEvent && !anyDialogOpen())
    offerCongress();
  relationTag("other");
  if (!state.ended) globalThis.YeniUfuklarData.congress?.tickDaily(state);
  relationTag("congress");
  if (!state.ended) handleGoal();
  // 0.40.0 — hikâye zincirleri (seçim kampanyası ve öteki pencereler
  // açıkken bekler).
  if (!state.ended && !currentEvent && !anyDialogOpen()) handleStory();
  // 0.50.0 — rakiplerde lider değişimi ve ticaret anlaşmalarının süresi.
  if (!state.ended) {
    const D = globalThis.YeniUfuklarData;
    relationTag("other");
    for (const change of D.leaders?.tickDaily(state, Math.random) ?? []) {
      const rival = state.rivals.find((r) => r.id === change.rivalId);
      const label = D.rivalAI.personalityLabels[change.personality] ?? "";
      const title =
        change.how === "coup"
          ? tl(
              `${D.leaders.locative(rival?.name)} darbe`,
              `Coup in ${rival?.name ?? ""}`,
            )
          : tl(
              `${D.leaders.locative(rival?.name)} yeni lider`,
              `New leader in ${rival?.name ?? ""}`,
            );
      const shift = change.shift
        ? tl(
            ` Seninle ilişki ${change.shift > 0 ? "+" : ""}${change.shift}.`,
            ` Relations with you ${change.shift > 0 ? "+" : ""}${change.shift}.`,
          )
        : "";
      const detail =
        tl(
          `${change.name} yönetimi aldı (${label}).`,
          `${change.name} took power (${label}).`,
        ) + shift;
      addEvent(change.how === "coup" ? "⚠" : "🗳", title, detail, "diplomasi");
      showToast(`${rival?.flag ?? ""} ${title}: ${detail}`);
    }
    relationTag("leader");
    for (const id of D.tradeDeals?.tickDaily(state) ?? []) {
      const rival = state.rivals.find((r) => r.id === id);
      const text = tl(
        `${rival?.name ?? ""} ile ticaret anlaşmasının süresi doldu; yenilenene kadar akış yarıda. Diplomasi sekmesinden yenileyebilirsin.`,
        `The trade deal with ${rival?.name ?? ""} has expired; flow is halved until it is renewed. You can renew it in Diplomacy.`,
      );
      addEvent(
        "📦",
        tl("Anlaşma süresi doldu", "Trade deal expired"),
        text,
        "diplomasi",
      );
      showToast(text);
    }
    relationTag("tariff");
  }
  // 0.30.0 — ülke görevi ve zirveler.
  if (!state.ended) {
    const questDone = globalThis.YeniUfuklarData.quests?.tick(state);
    if (questDone) announceQuest(questDone);
  }
  if (!state.ended && !currentEvent && !anyDialogOpen()) {
    const offer = globalThis.YeniUfuklarData.summits?.tick(state, Math.random);
    if (offer) offerSummit(offer);
  }
  ledgerMark("other");
  if (!state.ended) {
    const beforeCrisis = state.stability;
    const crisis = globalThis.YeniUfuklarData.crises.advance(state);
    softenStabilityLoss(beforeCrisis);
    if (crisis) {
      // Ö30: yıkılan tesis varsa haberde "Yeniden kur" düğmesi çıkar.
      const rebuildNote = crisis.rebuild
        ? ` ${globalThis.YeniUfuklarData.i18n
            .t("crisis.rebuildNote")
            .replace(
              "{n}",
              String(globalThis.YeniUfuklarData.crises.REBUILD_DAYS),
            )}`
        : "";
      addEvent(crisis.icon, crisis.title, crisis.detail + rebuildNote, "kriz", {
        rebuild: Boolean(crisis.rebuild),
      });
      showToast(crisis.toast, true);
      playSfx("error");
    }
  }
  ledgerMark("crisis");
  relationTag("other");
  if (!state.ended) {
    for (const outcome of globalThis.YeniUfuklarData.espionage.resolveDue(
      state,
    )) {
      const relation = state.diplomacy.find(
        (entry) => entry.countryId === outcome.targetId,
      );
      // FAZ C5 — başarısızlığın diplomatik sonucu:
      //  yakalanma → hedef −20 + tüm dünya −3 (skandal)
      //  kaçış    → hedef −5 (şüphe, ispatlanmadı)
      const espApi = globalThis.YeniUfuklarData.espionage;
      if (relation && Number.isFinite(outcome.relationPenalty))
        relation.relation = Math.max(
          0,
          relation.relation - outcome.relationPenalty,
        );
      if (outcome.globalPenalty > 0 && Array.isArray(state.diplomacy)) {
        for (const other of state.diplomacy) {
          if (other.countryId === outcome.targetId) continue;
          other.relation = Math.max(0, other.relation - outcome.globalPenalty);
        }
      }
      void espApi;
      addEvent(
        outcome.caught ? "⚠" : outcome.success ? "🔍" : "✖",
        outcome.title,
        outcome.detail,
        "casusluk",
      );
      showToast(outcome.toast, outcome.caught || !outcome.success);
      playSfx(outcome.success && !outcome.caught ? "success" : "error");
      renderAlerts();
    }
  }
  if (!state.ended) {
    // Oyuncunun düşman ülkelere sabotajı: hazırlık süresi dolanlar.
    for (const outcome of globalThis.YeniUfuklarData.espionage.resolveSabotage(
      state,
    )) {
      addEvent(
        outcome.caught ? "⚠" : outcome.success ? "🧨" : "✖",
        outcome.title,
        outcome.detail,
        "casusluk",
      );
      showToast(outcome.toast, outcome.caught || !outcome.success);
      playSfx(outcome.success && !outcome.caught ? "success" : "error");
      renderAlerts();
    }
  }
  relationTag("spy");
  if (!state.ended) {
    for (const alert of globalThis.YeniUfuklarData.alerts.check(state)) {
      showToast(alert.text, true);
      renderAlerts();
    }
  }
  // 0.21.0 — isyan, iflas ya da ayaklanma sayacı yeni başladıysa oyun durur;
  // yüksek hızda 7 günlük süre birkaç saniyede geçiyordu.
  if (!state.ended) checkDangerPause();
  // 0.77.0 — Ö16 pencere kuyruğu: zirve, kongre, hikâye, hedef ya da
  // başka bir pencere açıkken (ya da Esc ile kapatılmış bir karar
  // beklerken) olay onun üstüne yazılmaz, ertesi güne kalır. Eskiden aynı
  // gün çıkan olay zirve davetini ve kongreyi sessizce siliyordu.
  if (!state.ended && state.day >= state.nextEventDay) {
    if (eventSlotBusy()) state.nextEventDay = state.day + 1;
    else triggerRandomEvent();
  }
  // FAZ C10 — gün sonu yuvası: C12'de dünya haberleri buradan çağrılacak.
  globalThis.YeniUfuklarData.daily?.tick(state);
  state.history = pushHistory(
    state.history,
    createHistoryEntry(state, scoreFor(state)),
  );
  globalThis.YeniUfuklarData.history.pushLong?.(state);
  ledgerMark("other");
  syncAchievements();
  if (state.ended) showResultScreen();
}

/** Yeni başlayan tehlike sayacında (isyan, iflas, ayaklanma) oyunu durdurur. */
function checkDangerPause() {
  const data = globalThis.YeniUfuklarData;
  const list = data.unrest?.countdowns?.(state) ?? [];
  const seen = Array.isArray(state.dangerSeen) ? state.dangerSeen : [];
  // İsyan hemen durdurur; iflas ve ayaklanma sayacı ancak 4 gün kalınca
  // (hazine bir günlüğüne sıfıra değince her seferinde durmasın).
  const urgent = (x) =>
    x.kind !== "collapse" &&
    (x.kind === "unrest" || (x.days !== null && x.days <= 4));
  const fresh = list.find((x) => urgent(x) && !seen.includes(x.kind));
  state.dangerSeen = list
    .filter((x) => seen.includes(x.kind) || urgent(x))
    .map((x) => String(x.kind));
  if (!fresh || state.paused) return;
  state.paused = true;
  const n = fresh.days === null ? fresh.value : fresh.days;
  const what = data.i18n.t(`danger.${fresh.kind}`).replace("{n}", String(n));
  showToast(data.i18n.t("danger.autoPause").replace("{t}", what), true);
  // 0.44.0 — isyan başlayınca çözüm penceresi kendiliğinden açılır (eskiden
  // yalnız tehlike rozetine basınca açılıyordu; oyuncular hiç bulamıyordu).
  if (fresh.kind === "unrest" && !document.querySelector("dialog[open]"))
    openUnrest();
}

const RIVAL_RESERVE_DAYS = 120;
const RIVAL_RESERVE_MIN = 3000;

function advanceRivals() {
  // Madde2 — Zorluk: rakip geliri ve karar sıklığı YAVAŞLAYAN bir eğriyle
  // artar (doygunlaşan tempo) ve oyuncunun ordusuna/diplomasisine göre
  // frenlenir. Eski doğrusal `1 + gün/300` katlanan bir avantaj üretiyordu.
  const growthFactor = globalThis.YeniUfuklarData.config.rivalGrowthFactor(
    state,
    state.day,
  );
  state.rivals.forEach((rival) => {
    const growth =
      (Number.isFinite(rival.growth) ? rival.growth : 1) * growthFactor;
    const rivalIncome = globalThis.YeniUfuklarData.config.rivalDailyIncome(
      state,
      rival,
    );
    rival.money += rivalIncome;
    rival.food = Math.max(
      0,
      Math.min(999, rival.food + Math.floor((rival.farms * 8 - 7) * growth)),
    );
    rival.science += Math.floor(
      (rival.labs * 2 +
        globalThis.YeniUfuklarData.config.techScience(rival.tech)) *
        growth,
    );
    while (rival.science >= techLevelCost(rival.tech)) {
      rival.science -= techLevelCost(rival.tech);
      rival.tech += 1;
    }
    if (state.day >= rival.nextDecisionDay) {
      // Rakip de oyuncu gibi artan tesis fiyatı öder (ilk 10'dan sonra
      // aynı türden her tesis %3 pahalı); sabit fiyatta hazinesi uzun
      // oyunda milyonlara çıkıyordu.
      const project = globalThis.YeniUfuklarData.rivalAI.chooseProject(
        rival,
        state.difficulty,
        (id, base) =>
          Math.floor(
            base *
              globalThis.YeniUfuklarData.config.projectCostMultiplier(
                builtCount(rival, id),
              ),
          ),
      );
      if (project) {
        rival.money -= project.money;
        if (project.id === "power") rival.power += 1;
        else if (project.id === "farm") rival.farms += 1;
        else if (project.id === "industry") rival.industry += 1;
        else if (project.id === "lab") rival.labs += 1;
      }
      const interval =
        globalThis.YeniUfuklarData.rivalAI.profiles[state.difficulty]
          ?.decisionInterval ?? 3;
      const slowdown =
        globalThis.YeniUfuklarData.rivalAI.decisionSlowdown?.(rival) ?? 1;
      rival.nextDecisionDay =
        state.day +
        Math.max(1, Math.round((interval * slowdown) / growthFactor));
    }
    // Rakip hazinesi sınırsız birikmez: günlük gelirinin RIVAL_RESERVE_DAYS
    // katını aşan kısım kamu harcamasına gider (oyuncunun maaş, ordu ve
    // sosyal giderlerinin rakipteki karşılığı).
    const reserveCap = Math.max(
      RIVAL_RESERVE_MIN,
      rivalIncome * RIVAL_RESERVE_DAYS,
    );
    if (rival.money > reserveCap) rival.money = reserveCap;
    rival.score = scoreFor(rival);
    // FAZ C11 — AI hedefleri + memnuniyet (rakip).
    globalThis.YeniUfuklarData.aiGoals?.tickDaily?.(
      state,
      rival.id,
      Math.random,
    );
  });
  // FAZ C11 — OYUNCUYA AYRICALIK YOK: oyuncunun ülkesi de aynı modül,
  // aynı formül ve aynı günlük tik ile ölçülür.
  globalThis.YeniUfuklarData.aiGoals?.tickDaily?.(
    state,
    state.countryId,
    Math.random,
  );
}
// 1. aşama — piyasalar ve ürün ticaretinin günlük adımı. Dünyada çıkan
// çatışma ve oyuncunun yaşadığı kıtlık haber akışına düşer.
function advanceEconomyCore() {
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  const marketTick = data.markets?.tickDaily?.(state, Math.random);
  const conflict = marketTick?.conflict;
  if (conflict) {
    data.goods?.shock?.(state, 0.04);
    const pick = i18n.pick;
    const gold = (conflict.change?.gold ?? 0) * 100;
    addEvent(
      "⚔",
      i18n
        .t("mkt.conflictTitle")
        .replace("{a}", pick(conflict.a))
        .replace("{b}", pick(conflict.b)),
      i18n.t("mkt.conflictDetail").replace("{g}", gold.toFixed(1)),
      "ekonomi",
    );
  }
  const goodsTick = data.goods?.tickDaily?.(state, Math.random);
  if (goodsTick) {
    // 0.0.0-a26 — madde 82: dünya piyasasında arz kesintisi haberi.
    for (const d of goodsTick.disrupted ?? []) {
      const good = data.goods.goodById(d.id);
      if (!good) continue;
      addEvent(
        good.icon,
        i18n.t("goods.disruptTitle").replace("{g}", i18n.pick(good.name)),
        i18n.t("goods.disruptDetail").replace("{n}", String(d.days)),
        "ekonomi",
      );
    }
    for (const id of goodsTick.shortage) {
      if (state.goods?.shortage?.[id] !== 1) continue;
      const good = data.goods.goodById(id);
      addEvent(
        good.icon,
        i18n.t("goods.shortageTitle").replace("{g}", i18n.pick(good.name)),
        i18n.t("goods.shortageDetail"),
        "ekonomi",
      );
    }
  }
}

// Rakipler kendi aralarında ticaret, gerilim ve bilim paylaşır: dünya canlı hissedilsin.
// 0.20.0 — ilişki seviyesi değişince haber ver: kötüleşme bildirim + kronik,
// iyileşme yalnız kronik. Savaş seviyesini savaş modülü zaten duyurur.
function announceRelationChanges() {
  const data = globalThis.YeniUfuklarData;
  const changes = data.diplomacy?.levelChanges?.(state) ?? [];
  const t = data.i18n.t;
  for (const ch of changes) {
    if (ch.to === "war" || ch.from === "war") continue;
    const name = countryById(ch.countryId)?.shortName ?? ch.countryId;
    const level = t(`dip.lvl${ch.to.charAt(0).toUpperCase()}${ch.to.slice(1)}`);
    const title = t(ch.worse ? "dip.ev.worse" : "dip.ev.better")
      .replace("{c}", name)
      .replace("{l}", level);
    addEvent(
      ch.worse ? "⚠" : "⇧",
      title,
      t(ch.worse ? "dip.ev.worseDetail" : "dip.ev.betterDetail").replace(
        "{n}",
        String(ch.relation),
      ),
      "diplomasi",
    );
    if (ch.worse) showToast(title, ch.to === "hostile");
  }
}

function advanceRivalRelations() {
  // 0.26.0: eşleşme ve sonuç güne bağlıydı; aynı "X–Y gerginliği" tam 30
  // günde bir aynı metinle dönüyordu. Artık rastgele, metin çeşitli ve
  // Dünya haberi olarak yazılır.
  if (state.day % 8 !== 0) return;
  const rivals = state.rivals;
  const count = rivals.length;
  if (count < 2) return;
  const first = rivals[Math.floor(Math.random() * count)];
  let second = rivals[Math.floor(Math.random() * count)];
  if (!first || !second) return;
  if (first.id === second.id)
    second = rivals[(rivals.indexOf(first) + 1) % count];
  const i18n = globalThis.YeniUfuklarData.i18n;
  const variant = Math.random() < 0.5 ? 1 : 2;
  const fill = (key, amount) =>
    i18n
      .t(key)
      .replace("{a}", first.name)
      .replace("{b}", second.name)
      .replace("{m}", amount == null ? "" : formatMoney(amount));
  const roll = Math.random();
  if (roll < 0.5 && first.money >= 40) {
    const amount = 40 + Math.floor(Math.random() * 5) * 10;
    first.money -= amount;
    second.money += amount;
    addEvent(
      "⇄",
      fill(`rivalrel.trade${variant}.title`),
      fill(`rivalrel.trade${variant}.detail`, amount),
      "haber",
      { home: false },
    );
  } else if (roll < 0.8) {
    first.stability = Math.max(20, first.stability - 2);
    second.stability = Math.max(20, second.stability - 2);
    addEvent(
      "⚠",
      fill(`rivalrel.tension${variant}.title`),
      fill(`rivalrel.tension${variant}.detail`),
      "haber",
      { home: false },
    );
  } else {
    second.science = Math.min(999, second.science + 20);
    addEvent(
      "⌬",
      fill(`rivalrel.science${variant}.title`),
      fill(`rivalrel.science${variant}.detail`),
      "haber",
      { home: false },
    );
  }
}

const EVENT_EFFECT_LABELS = {
  tr: {
    money: "hazine",
    food: "gıda",
    science: "bilim",
    stability: "istikrar",
  },
  en: {
    money: "treasury",
    food: "food",
    science: "science",
    stability: "stability",
  },
};

// Olay etkisini gün şiddetiyle ölçekler; sayılar değişirse detay metnini de
// etki değerinden yeniden üretir (metin ile sayı asla çelişmesin).
const EVENT_STABILITY_FLOOR = -12;
// 0.46.0 — olayın verdiği istikrar en çok +10, 0.47.0 — +6 (afetler seyrekleşti). Eskiden geç oyunda
// seçenekler +20…+45 istikrar veriyordu ve istikrar bedavaya 100'de
// kalıyordu (29 uzun oyunda ortalama %87–95).
const EVENT_STABILITY_CEIL = 6;
// 0.80.0 — madde 22: olay parası yalnız gelir ölçeğiyle (`moneyScale`)
// büyür; gün şiddeti (`severity` = 1 + gün/400) yalnız istikrara uygulanır
// (kayıp en çok −12, ödül en çok +6). Eskiden bütün etkiler (para dahil)
// `(1 + gün/400) × zorluk` ile çarpılıyordu: 5. yılda aynı olay günlük
// gelire oranla 5,5 kat pahalıydı ve geç oyunda istikrarı koruyan seçenek
// alınamıyordu. Ödülden de gün çarpanı kalkınca Kolay'da hiçbir şey
// yapmayan oyuncu 3 yılı dolduramıyordu (Almanya 770., Japonya 1.037. gün;
// Mehmet'in 5. kararı), bu yüzden ödül tavanlı hâliyle gün çarpanını
// korur. Zorluk çarpanı (`difficulty`) para dışındaki etkilerde kalır.
function scaleEventEffect(effect, severity, moneyScale = 1, difficulty = 1) {
  if (!effect || typeof effect !== "object") return effect;
  const scaled = { ...effect };
  for (const key of Object.keys(scaled)) {
    const value = scaled[key];
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    if (key === "money") scaled[key] = Math.round(value * moneyScale);
    else if (key === "stability" && value > 0)
      scaled[key] = Math.min(
        EVENT_STABILITY_CEIL,
        Math.round(value * severity * difficulty),
      );
    else if (key === "stability")
      scaled[key] = Math.round(value * severity * difficulty);
    else scaled[key] = Math.round(value * difficulty);
  }
  if (typeof scaled.stability === "number")
    scaled.stability = Math.max(EVENT_STABILITY_FLOOR, scaled.stability);
  return scaled;
}

// 0.24.0 — para içeren seçenek metni her zaman etkiden üretilir, böylece
// tutar ülkenin parasıyla görünür (içerik metnindeki "120 hazine" yerine).
function choiceDetail(choice) {
  const effect = choice?.effect;
  if (effect && typeof effect.money === "number" && effect.money !== 0) {
    const text = describeEffect(effect);
    if (text) return text;
  }
  return globalThis.YeniUfuklarData.i18n.pick(choice?.detail ?? "");
}

// 0.24.0 — dönüm noktası ödülünü ülkenin parasıyla yazar.
function milestoneMessage(milestone) {
  const parts = [];
  if (typeof milestone.money === "number")
    parts.push(
      `${tl("Hazine", "Treasury")} ${formatMoney(milestone.money, { signed: true })}`,
    );
  if (typeof milestone.stability === "number")
    parts.push(`${tl("istikrar", "stability")} +${milestone.stability}`);
  if (typeof milestone.science === "number")
    parts.push(`${tl("bilim", "science")} +${milestone.science}`);
  return parts.join(", ");
}

// 0.83.0 — Ö24: bir tutarın günlük gelir karşılığı (" (≈2,3 günlük
// gelir)"); gelir yoksa ya da tutar günün onda birinden küçükse boş.
function incomeDaysText(amount) {
  if (!state) return "";
  const daily = dailyIncomeForCost(state);
  const days = daily > 0 ? Number(amount) / daily : 0;
  if (!(days >= 0.1) || !Number.isFinite(days)) return "";
  const lang = globalThis.YeniUfuklarData.i18n.getLang();
  const n = new Intl.NumberFormat(lang === "en" ? "en-US" : "tr-TR", {
    maximumFractionDigits: days < 10 ? 1 : 0,
  }).format(days);
  if (lang !== "en") return ` (≈${n} günlük gelir)`;
  return ` (≈${n} ${n === "1" ? "day" : "days"} of income)`;
}

function describeEffect(effect) {
  const lang = globalThis.YeniUfuklarData.i18n.getLang();
  const labels = EVENT_EFFECT_LABELS[lang] ?? EVENT_EFFECT_LABELS.tr;
  const parts = [];
  for (const [key, value] of Object.entries(effect)) {
    const label = labels[key];
    if (!label || typeof value !== "number" || value === 0) continue;
    // 0.24.0 — para oyun birimiyle ("120 hazine") değil, ülkenin parasıyla
    // yazılır ("₺615 milyon harca"); üst çubukla aynı ölçek.
    if (key === "money") {
      // 0.83.0 — Ö24: tutarın kaç günlük gelir olduğu da yazar
      // ("₺615 milyon (≈2,3 günlük gelir) harca"); geç oyunda büyüklük
      // anlaşılır.
      const amount = `${formatMoney(Math.abs(value))}${incomeDaysText(Math.abs(value))}`;
      parts.push(
        lang === "en"
          ? `${value > 0 ? "gain" : "spend"} ${amount}`
          : `${amount} ${value > 0 ? "kazan" : "harca"}`,
      );
      continue;
    }
    if (lang === "en")
      parts.push(
        value > 0
          ? `gain ${value} ${label}`
          : `${key === "money" || key === "science" ? "spend" : "lose"} ${-value} ${label}`,
      );
    else
      parts.push(
        value > 0
          ? `${value} ${label} kazan`
          : // Para ve bilim harcanır; gıda ve istikrar kaybedilir.
            `${-value} ${label} ${key === "money" || key === "science" ? "harca" : "kaybet"}`,
      );
  }
  return parts.length ? `${parts.join(", ")}.` : "";
}

// Madde6 — aynı olay kısa aralıkta tekrar etmesin: son RECENT_EVENT_MEMORY
// olay havuzdan çıkarılır. 0.36.0: hafıza 12'den havuzun %70'ine çıktı ve
// kayıtta kalıyor (state.recentEvents); eskiden 3 yılda 50 farklı olay
// 3–7 kez çıkıyordu, kayıt yükleyince hafıza da siliniyordu.
const RECENT_EVENT_SHARE = 0.7;
const RECENT_EVENT_MEMORY = 12;
const EVENT_RESOURCE_CAP = 9999; // olay kararı gıda/bilimi bu tavanın üstüne çıkaramaz
let recentEventTitles = [];

function resetRecentEvents() {
  minorDigest = [];
  recentEventTitles = [];
}

function triggerRandomEvent() {
  // 2. aşama: mevsime bağlı olaylar (ör. kuraklık) yalnız kendi
  // mevsiminde çıkar.
  const season =
    globalThis.YeniUfuklarData.seasons?.calendar?.(state)?.season?.id;
  const inSeason = (entry) =>
    !Array.isArray(entry.seasons) || !season || entry.seasons.includes(season);
  if (Array.isArray(state.recentEvents) && state.recentEvents.length)
    recentEventTitles = state.recentEvents.slice();
  // 0.49.0 — ülkeye özel olay yalnız o ülkede, çağ olayı çağı gelince çıkar.
  const eligible = randomEvents.filter(
    (entry) =>
      (!Array.isArray(entry.countries) ||
        entry.countries.includes(state.countryId)) &&
      (globalThis.YeniUfuklarData.config.eraReached?.(state.day, entry.era) ??
        !entry.era),
  );
  const pool = eligible.filter(
    (entry) => !recentEventTitles.includes(entry.title.tr),
  );
  const seasonal = pool.filter(inSeason);
  const source =
    seasonal.length > 0
      ? seasonal
      : pool.length > 0
        ? pool
        : eligible.filter(inSeason).length
          ? eligible.filter(inSeason)
          : eligible;
  const picked = source[Math.floor(Math.random() * source.length)];
  const memory = Math.max(
    RECENT_EVENT_MEMORY,
    Math.min(40, Math.floor(eligible.length * RECENT_EVENT_SHARE)),
  );
  recentEventTitles = [picked.title.tr, ...recentEventTitles].slice(0, memory);
  state.recentEvents = recentEventTitles.slice();
  state.eventWasPaused = state.paused;
  // 0.36.0 — olay penceresi 10–15 günde bir (eskiden 6–9; yüksek hızda bile
  // oyun birkaç günde bir duruyordu).
  state.nextEventDay = state.day + 10 + Math.floor(Math.random() * 6);
  showEvent(picked);
}

// 0.58.0 — açık olay kayda yazılır (`state.pendingEvent`), yüklemede pencere
// yeniden açılır. Eskiden sayfayı yenilemek ya da L'ye basmak açık olayı
// bedelsiz siliyordu.
function showEvent(picked) {
  state.pendingEvent = picked.title.tr;
  const dayFactor = 1 + state.day / EVENT_SEVERITY_DAY_FACTOR;
  const difficultyFactor =
    difficultySettings[state.difficulty]?.eventSeverity ?? 1;
  // 0.35.0 — olay parası gelirle büyür (config.price ölçeği); eskiden 3.
  // yılda "₺9,5 milyar harca, 26 bilim kazan" hazinenin on binde üçüydü ve
  // her seçimin doğru cevabı belliydi. Tek olayın istikrar kaybı en çok
  // EVENT_STABILITY_FLOOR (bir günde 16–19 puanlık düşüşler vardı).
  const moneyScale = globalThis.YeniUfuklarData.config.costScale?.(state) ?? 1;
  const event =
    dayFactor === 1 &&
    difficultyFactor === 1 &&
    moneyScale === 1 &&
    !picked.choices.some(
      (c) => Number(c.effect?.stability) > EVENT_STABILITY_CEIL,
    )
      ? picked
      : {
          ...picked,
          choices: picked.choices.map((choice) => {
            const scaledEffect = scaleEventEffect(
              choice.effect,
              dayFactor,
              moneyScale,
              difficultyFactor,
            );
            const changed =
              JSON.stringify(scaledEffect) !== JSON.stringify(choice.effect);
            return changed
              ? {
                  ...choice,
                  effect: scaledEffect,
                  detail: describeEffect(scaledEffect),
                }
              : choice;
          }),
        };
  currentEvent = event;
  state.paused = true;
  const pick = globalThis.YeniUfuklarData.i18n.pick;
  elements.eventTitle.textContent = pick(event.title);
  elements.eventDescription.textContent = pick(event.description);
  const anyAffordable = event.choices.some((choice) =>
    canAffordEffects(choice.effect),
  );
  currentChoices = anyAffordable
    ? event.choices
    : [...event.choices, eventFallbackChoice];
  elements.eventChoices.innerHTML = currentChoices
    .map(
      (choice, index) => `
    <button class="event-choice" type="button" data-choice="${index}" ${canAffordEffects(choice.effect) ? "" : "disabled"}>
      <strong>${escapeHtml(pick(choice.title))}</strong><small>${escapeHtml(choiceDetail(choice))}</small>
    </button>
  `,
    )
    .join("");
  elements.eventDialog.showModal();
  playSfx("event");
}

function canAffordEffects(effect) {
  return ["money", "food", "science"].every(
    (resource) =>
      typeof effect[resource] !== "number" ||
      effect[resource] >= 0 ||
      state[resource] >= Math.abs(effect[resource]),
  );
}

function resolveEvent(choiceIndex) {
  if (!state || !currentEvent) return;
  ledgerMark("decision");
  // 0.79.0 — yalnız gerçek seçenek sırası ("__proto__" fırlatıyordu).
  if (!Object.hasOwn(currentChoices, choiceIndex)) return;
  const choice = currentChoices[choiceIndex];
  if (!choice) return;
  const effect = choice.effect;
  if (!canAffordEffects(effect))
    return showToast(
      tl(
        "Bu karar için yeterli kaynak yok.",
        "Not enough resources for this decision.",
      ),
      true,
    );
  const moneyBeforeEvent = state.money;
  // Olay kararı kaynağı yalnız kendi etkisi kadar değiştirir. Eski kod
  // sonucu 9.999'a kırpıyordu: hazine 9.999'u geçince harcama seçeneği bile
  // hazineyi 9.999'a indiriyordu. Hazinede üst sınır yok; gıda ve bilimde
  // tavan yalnız artışı keser, mevcut stoğu asla düşürmez.
  for (const resource of ["money", "food", "science"]) {
    if (typeof effect[resource] !== "number") continue;
    const next = state[resource] + effect[resource];
    const capped =
      resource === "money" || effect[resource] <= 0
        ? next
        : Math.min(Math.max(EVENT_RESOURCE_CAP, state[resource]), next);
    state[resource] = Math.max(0, capped);
  }
  globalThis.YeniUfuklarData.centralBank?.record(
    state,
    "olaylar",
    state.money - moneyBeforeEvent,
  );
  // 0.30.0: zirve gibi özel kararların kendi etkisi.
  if (typeof choice.apply === "function") choice.apply(state);
  if (typeof effect.stability === "number")
    state.stability = clampStability(state.stability + effect.stability);
  addEvent(
    "✦",
    globalThis.YeniUfuklarData.i18n.pick(currentEvent.title),
    globalThis.YeniUfuklarData.i18n.pick(choice.title),
  );
  // 0.88.0 — Ö14: zirve ve kongre kararı ilişki defterinde kendi adıyla.
  relationTag(currentEvent.relationLabel ?? "event");
  currentEvent = null;
  state.pendingEvent = null;
  elements.eventDialog.close();
  state.paused = state.eventWasPaused;
  ledgerMark("event");
  syncAchievements();
  render();
  persistGame(false);
  // 0.26.0: her olayda aynı "Kararın ulusal gündeme yansıdı" yerine
  // seçilen kararın kendisi yazılır.
  showToast(
    `${globalThis.YeniUfuklarData.i18n.pick(choice.title)} · ${globalThis.YeniUfuklarData.i18n.t("evt.decided")}`,
  );
}

// Bir sonraki teknoloji seviyesinin bilim bedeli (oyuncu ve rakip aynı).
// 0.34.0 — her seviye bir öncekinden %2,5 pahalı. Eskiden fiyat 100 +
// seviye idi; bilim geliri büyüdükçe teknoloji 3. yılda 1.500'e, 7. yılda
// 10.000 tavanına çıkıyordu. Şimdi 10 yılda birkaç yüzde kalır.
// 0.91.0 — madde 31, V7: büyüme 1,025'ten 1,014'e indi. 420. seviyenin
// bedeli 3,19 milyondan ~34 bine düştü; "Teknoloji öncüsü" bilimle de
// alınabilir, geç oyunda bilim teknolojiye akmaya devam eder. V7'nin
// önerdiği 1,012'de laboratuvara yatıran oyuncu 420'ye 5,2–5,7 yılda
// varıyordu (hedef 6–9 yıl); 1,014'te 6,7–7,5 yıl.
const TECH_COST_GROWTH = 1.014;
function techLevelCost(tech) {
  const t = Math.max(0, Math.floor(Number(tech) || 0));
  return Math.round(100 * TECH_COST_GROWTH ** t);
}

// Açılabilecek araştırma kaldı mı? Dal seçimiyle kilitlenenler ve ön koşulu
// kilitli dalda kalanlar (ör. Yenilenebilir seçilmeyince Nükleer) sayılmaz.
function researchTreeDone() {
  const done = Array.isArray(state.researched) ? state.researched : [];
  const api = globalThis.YeniUfuklarData.research;
  // 0.47.0 — çağ konuları "ağaç bitti" hesabına girmez; sürekli araştırma
  // ana ağaç bitince açılır.
  const topics = (globalThis.YeniUfuklarData.researchTopics ?? []).filter(
    (topic) => !topic.era,
  );
  const byId = new Map(topics.map((topic) => [topic.id, topic]));
  const closed = (topic, depth = 0) => {
    if (!topic || depth > topics.length) return true;
    if (done.includes(topic.id)) return false;
    if (api?.branchLocked?.(topic.id, done)) return true;
    return topic.prerequisite
      ? closed(byId.get(topic.prerequisite), depth + 1)
      : false;
  };
  return topics.every((topic) => done.includes(topic.id) || closed(topic));
}

// 0.83.0 — limanın haftalık istikrar katkısı (önceki liman sayısıyla).
// 0.0.0-a26 — madde 27: son limanlardan kalan "yük" (`load`) katkıyı da
// böler: her istikrar veren liman yükü 1 artırır, yük 60 günlük sabitle
// söner (haftada %11). Haftada bir liman kuran 10 haftada +43 istikrar
// alıyordu (≈57 günlük gelire); artık ~+21 (+10'u her yatırımın haftalık
// +1'i), süren haftalık limanda katkı 0,5'in altına iner. 90 günde bir
// kurulan liman neredeyse tam etki verir.
const PORT_CALM_BASE = 4;
const PORT_CALM_FADE_DAYS = 60;
function portCalm(ports, load = 0) {
  const n = Math.max(0, Number(ports) || 0);
  const l = Math.max(0, Number(load) || 0);
  return Math.round((PORT_CALM_BASE / (1 + n / 20) / (1 + l)) * 10) / 10;
}
// Son istikrar veren limandan bu yana sönmüş yük (bozuk değer 0).
function portCalmLoad(game, day) {
  const raw = Number(game?.portCalmLoad);
  const load = Number.isFinite(raw) ? Math.min(50, Math.max(0, raw)) : 0;
  const last = Number(game?.portCalmDay);
  const since = Number.isFinite(last) ? Math.max(0, day - last) : Infinity;
  return since === Infinity ? 0 : load * Math.exp(-since / PORT_CALM_FADE_DAYS);
}

function invest(projectId) {
  if (!state || state.ended) {
    showToast(
      tl(
        "Önce bir ülke seçip oyuna başlamalısın.",
        "Pick a country and start a game first.",
      ),
      true,
    );
    return;
  }
  // 0.79.0 — yalnız gerçek proje kimliği ("__proto__" hazineyi NaN
  // yapıyordu, madde 75).
  if (typeof projectId !== "string" || !Object.hasOwn(projects, projectId))
    return;
  const project = projects[projectId];
  // 0.44.0 — çağ yatırımı çağa gelmeden yapılamaz (Veri merkezi Dijital,
  // Uydu üssü Uzay çağında açılır). Eskiden kart görünüyor ve 2. günde
  // uydu üssü kurulabiliyordu.
  if (
    project.era &&
    !globalThis.YeniUfuklarData.config.eraReached?.(state.day, project.era)
  ) {
    showToast(
      tl(
        "Bu yatırım kendi çağına gelince açılır.",
        "This investment opens when its era arrives.",
      ),
      true,
    );
    return;
  }
  // 0.91.0 — madde 31, V7: yatırımların teknoloji katkısı 90 günde
  // en çok +1; yalnız teknoloji veren Yazılım vadisi beklemede kurulmaz.
  const wait = globalThis.YeniUfuklarData.projectRules?.waitLeft?.(
    state,
    projectId,
  );
  if (wait > 0) {
    showToast(
      globalThis.YeniUfuklarData.i18n
        .t("proj.waitToast")
        .replace("{n}", String(wait)),
      true,
    );
    return;
  }
  const cost = projectCost(state, projectId);
  if (state.money < cost) {
    showToast(
      tl(
        "Bu yatırım için yeterli hazine yok.",
        "Not enough treasury for this investment.",
      ),
      true,
    );
    return;
  }
  state.money -= cost;
  globalThis.YeniUfuklarData.centralBank?.record?.(state, "yatirim", -cost);
  // Ö30: krizde yıkılanın yerine kurulduysa yarı fiyat hakkı kullanılır.
  globalThis.YeniUfuklarData.crises?.useRebuild?.(state, projectId);
  project.apply(state, cost, builtCount(state, projectId));
  globalThis.YeniUfuklarData.factions.applyInvestment(state, projectId);
  const region = state.regions.find(
    (entry) => entry.id === state.selectedRegion,
  );
  if (region) {
    // Eski kayıtlarda yeni yatırım anahtarı olmayabilir →0'dan say.
    region.buildings[projectId] = (region.buildings[projectId] || 0) + 1;
  }
  // 0.46.0 — yatırımın istikrar katkısı haftada bir (2 yılda +219
  // istikrarın kaynağıydı; istikrar bedavaya 100'de kalıyordu).
  if (state.day - (Number(state.investCalmDay) || -99) >= 7) {
    state.investCalmDay = state.day;
    state.stability = Math.min(100, state.stability + 1);
  }
  // 0.83.0 — limanın istikrarı da haftada bir ve liman sayısıyla azalır:
  // 4 / (1 + liman / 20). Eskiden her liman +4 veriyordu; 600. günde 10
  // liman istikrarı 40'tan 80'e çıkarıyordu.
  if (projectId === "port") {
    const last = Number(state.portCalmDay) || -99;
    const since = Number.isFinite(last) ? state.day - last : Infinity;
    const load = portCalmLoad(state, state.day);
    const calm = portCalm(Math.max(0, builtCount(state, "port") - 1), load);
    if ((since >= 7 || since < 0) && calm > 0) {
      state.portCalmDay = state.day;
      state.portCalmLoad = Math.round((load + 1) * 1000) / 1000;
      state.stability = Math.min(100, state.stability + calm);
    }
  }
  addEvent(
    project.symbol,
    `${globalThis.YeniUfuklarData.i18n.pick(project.name)} ${globalThis.YeniUfuklarData.i18n.t("proj.doneSuffix")}`,
    tl(`${formatMoney(cost)} harcandı.`, `${formatMoney(cost)} spent.`),
    "ekonomi",
  );
  syncAchievements();
  render();
  // v0.7 — satın alınan yatırım kartında kısa bir işaret.
  const boughtCard = document.querySelector(
    `.project-card[data-project="${projectId}"]`,
  );
  if (boughtCard) {
    boughtCard.classList.remove("just-bought");
    void boughtCard.offsetWidth;
    boughtCard.classList.add("just-bought");
  }
  persistGame(false);
  showToast(
    `${globalThis.YeniUfuklarData.i18n.pick(project.name)} ${globalThis.YeniUfuklarData.i18n.t("proj.startSuffix")}`,
  );
  playSfx("click");
  globalThis.YeniUfuklarData.ambitions?.note(state, "invest");
  globalThis.YeniUfuklarData.tutorial.advance(state, "invest");
  renderTutorial();
}

// 0.91.0 — Ö30: krizde yıkılan tesisleri yarı fiyatına, seçili bölgeye
// yeniden kurar (hazine yettiği kadar). Kurulan sayıyı döndürür.
function rebuildAfterCrisis() {
  if (!state || state.ended) return 0;
  const crises = globalThis.YeniUfuklarData.crises;
  const items = crises?.rebuildItems?.(state) ?? {};
  let built = 0;
  let short = false;
  for (const [id, count] of Object.entries(items)) {
    for (let i = 0; i < count; i += 1) {
      if (state.money < projectCost(state, id)) {
        short = true;
        break;
      }
      const before = state.money;
      invest(id);
      if (state.money < before) built += 1;
      else break;
    }
  }
  if (!built && (short || !Object.keys(items).length))
    showToast(
      globalThis.YeniUfuklarData.i18n.t(
        Object.keys(items).length
          ? "crisis.rebuildShort"
          : "crisis.rebuildGone",
      ),
      true,
    );
  return built;
}

function research(topicId) {
  if (!state || state.ended) {
    showToast(
      tl(
        "Araştırma yapmak için önce oyuna başlamalısın.",
        "Start a game before researching.",
      ),
      true,
    );
    return;
  }
  const topic = researchTopics.find((entry) => entry.id === topicId);
  if (!topic || state.researched.includes(topicId)) return;
  const researchApi = globalThis.YeniUfuklarData.research;
  if (researchApi.branchLocked(topicId, state.researched)) {
    const partner = researchTopics.find(
      (entry) => entry.id === researchApi.branchPartner(topicId),
    );
    showToast(
      globalThis.YeniUfuklarData.i18n
        .t("sci.errBranch")
        .replace("{n}", partner?.name ?? researchApi.branchPartner(topicId)),
      true,
    );
    return;
  }
  if (topic.prerequisite && !state.researched.includes(topic.prerequisite)) {
    showToast(
      tl(
        "Önce bu araştırmanın ön koşulunu tamamla.",
        "Complete this research's prerequisite first.",
      ),
      true,
    );
    return;
  }
  if (!researchEraOpen(state, topic)) {
    showToast(globalThis.YeniUfuklarData.i18n.t(`sci.era.${topic.era}`), true);
    return;
  }
  const price = researchCostOf(state, topic);
  if (state.science < price.science || state.money < price.money) {
    showToast(globalThis.YeniUfuklarData.i18n.t("sci.repeatShort"), true);
    return;
  }
  completeResearch(topic, price);
  syncAchievements();
  render();
  persistGame(false);
  showToast(
    `${globalThis.YeniUfuklarData.i18n.pick(topic.name)} ${globalThis.YeniUfuklarData.i18n.t("res.researchedSuffix")}`,
  );
  playSfx("click");
  globalThis.YeniUfuklarData.ambitions?.note(state, "research");
  globalThis.YeniUfuklarData.tutorial.advance(state, "research");
  renderTutorial();
}

// Araştırmanın kendisi (düğme ve araştırma kuyruğu aynı yolu kullanır).
function completeResearch(topic, price, queued = false) {
  state.science -= price.science;
  state.money -= price.money;
  globalThis.YeniUfuklarData.centralBank?.record(
    state,
    "arastirma",
    -price.money,
  );
  state.researched.push(topic.id);
  const multiplierKey = topic.effect.replace("Multiplier", "");
  state.multipliers[multiplierKey] *= Number.isFinite(topic.factor)
    ? topic.factor
    : 1.2;
  state.tech += 1;
  globalThis.YeniUfuklarData.factions.applyResearch(state);
  const name = globalThis.YeniUfuklarData.i18n.pick(topic.name);
  addEvent(
    topic.icon,
    queued
      ? globalThis.YeniUfuklarData.i18n.t("sci.queueDone").replace("{n}", name)
      : tl(`Araştırma tamamlandı: ${name}`, `Research complete: ${name}`),
    globalThis.YeniUfuklarData.i18n.pick(topic.description),
    "arastirma",
  );
}

// 0.91.0 — Ö43: araştırma kuyruğu. Açıkken bilim ve hazine yetince
// sıradaki konu kendiliğinden alınır (günde en çok bir konu): önce ağacın
// sırası, sonra çağ konuları, ağaç bitince en düşük seviyeli sürekli
// araştırma. Dal seçimi oyuncuda kalır: iki yollu konu kuyruktan geçmez.
// Hazinede en az AUTO_RESEARCH_BUFFER_DAYS günlük gelir kalır.
const AUTO_RESEARCH_BUFFER_DAYS = 5;
function autoResearchPick(game) {
  const researchApi = globalThis.YeniUfuklarData.research;
  const done = Array.isArray(game.researched) ? game.researched : [];
  for (const topic of researchTopics) {
    if (done.includes(topic.id)) continue;
    if (researchApi.branchPartner(topic.id) !== null) continue;
    if (researchApi.branchLocked(topic.id, done)) continue;
    if (topic.prerequisite && !done.includes(topic.prerequisite)) continue;
    if (!researchEraOpen(game, topic)) continue;
    return { topic, price: researchCostOf(game, topic) };
  }
  if (!researchTreeDone()) return null;
  const data = globalThis.YeniUfuklarData;
  const levels =
    game.researchLevels && typeof game.researchLevels === "object"
      ? game.researchLevels
      : {};
  let best = null;
  for (const item of data.researchRepeatables ?? []) {
    const level = Math.max(0, Math.floor(Number(levels[item.id]) || 0));
    if (!best || level < best.level) best = { item, level };
  }
  if (!best) return null;
  return {
    item: best.item,
    level: best.level,
    price: data.research.repeatCost(best.item, best.level, game),
  };
}
function autoResearchTick() {
  if (!state || state.ended || state.autoResearch !== true) return null;
  const pick = autoResearchPick(state);
  if (!pick) return null;
  const buffer =
    AUTO_RESEARCH_BUFFER_DAYS * Math.max(0, Number(grossRates(state).money));
  if (state.science < pick.price.science) return null;
  if (state.money - pick.price.money < buffer) return null;
  if (pick.topic) {
    completeResearch(pick.topic, pick.price, true);
    globalThis.YeniUfuklarData.ambitions?.note(state, "research");
    return pick.topic.id;
  }
  if (!state.researchLevels || typeof state.researchLevels !== "object")
    state.researchLevels = {};
  completeRepeat(pick.item, pick.level, pick.price);
  return pick.item.id;
}
function setAutoResearch(on) {
  if (!state || state.ended) return;
  state.autoResearch = Boolean(on);
  showToast(
    globalThis.YeniUfuklarData.i18n.t(on ? "sci.queueOn" : "sci.queueOff"),
  );
  render();
  persistGame(false);
}

// 0.91.0 — Ö29: bilim kurumu. Ağaç (çağ konuları dahil) bitince fazla
// bilim teknolojiye (varsayılan), gelire ya da istikrara gider. Yedeğin
// (SCIENCE_RESERVE) üstündeki bilim her gün çevrilir; gelir ve istikrar
// seçilince teknoloji yalnız yatırımlardan ve araştırmadan gelir.
// Gelir: her bilim fiyat ölçeğiyle SCIENCE_MONEY_RATE para. İstikrar: 15
// günlük bilim üretimi +1 istikrar.
const SCIENCE_USES = ["tech", "money", "stability"];
const SCIENCE_MONEY_RATE = 0.005;
const SCIENCE_STABILITY_DAYS = 15;
function scienceUseOf(game) {
  return SCIENCE_USES.includes(game?.scienceUse) ? game.scienceUse : "tech";
}
function scienceUseYield(game, use, amount) {
  const sci = Math.max(0, Number(amount) || 0);
  if (use === "money")
    return Math.round(
      globalThis.YeniUfuklarData.config.price(game, sci * SCIENCE_MONEY_RATE),
    );
  if (use === "stability") {
    const daily = Math.max(1, Number(ratesFor(game).science) || 0);
    return sci / (SCIENCE_STABILITY_DAYS * daily);
  }
  return 0;
}
function scienceInstitutionTick() {
  if (!state || state.ended) return;
  const use = scienceUseOf(state);
  if (use === "tech" || !researchTreeDone()) return;
  // 0.94.0 — açık bir çağ konusu varsa (Yapay zekâ çağı ağaç bittikten
  // sonra açılır) kurum, teknoloji çevrimi gibi, konunun bilim bedelini
  // korur; yoksa gelire/istikrara çeviren oyuncu çağ konusunu hiç alamazdı.
  const reserve = Math.max(
    globalThis.YeniUfuklarData.config.SCIENCE_RESERVE,
    eraScienceTarget(state),
  );
  const excess = Math.floor(state.science - reserve);
  if (excess <= 0) return;
  const gain = scienceUseYield(state, use, excess);
  state.science -= excess;
  if (use === "money") {
    state.money += gain;
    globalThis.YeniUfuklarData.centralBank?.record?.(state, "bilim", gain);
  } else {
    state.stability = Math.min(100, state.stability + gain);
  }
}
function setScienceUse(use) {
  if (!state || state.ended || !SCIENCE_USES.includes(use)) return;
  state.scienceUse = use;
  showToast(globalThis.YeniUfuklarData.i18n.t(`sci.use.${use}.toast`));
  render();
  persistGame(false);
}

// 0.24.0 — sürekli araştırma: her seviye kalıcı çarpan verir.
function researchRepeat(itemId) {
  if (!state || state.ended) return;
  const data = globalThis.YeniUfuklarData;
  const item = (data.researchRepeatables ?? []).find((x) => x.id === itemId);
  if (!item || !researchTreeDone()) return;
  if (!state.researchLevels || typeof state.researchLevels !== "object")
    state.researchLevels = {};
  const level = Math.max(
    0,
    Math.floor(Number(state.researchLevels[itemId]) || 0),
  );
  const cost = data.research.repeatCost(item, level, state);
  if (state.science < cost.science || state.money < cost.money) {
    showToast(data.i18n.t("sci.repeatShort"), true);
    return;
  }
  const text = completeRepeat(item, level, cost);
  showToast(text);
  render();
  persistGame(false);
}

function completeRepeat(item, level, cost) {
  const data = globalThis.YeniUfuklarData;
  state.science -= cost.science;
  state.money -= cost.money;
  data.centralBank?.record(state, "arastirma", -cost.money);
  state.researchLevels[item.id] = level + 1;
  const key = item.effect.replace("Multiplier", "");
  if (Number.isFinite(state.multipliers?.[key]))
    state.multipliers[key] *= data.research.repeatFactor
      ? data.research.repeatFactor(item, level)
      : item.factor;
  if (level < (data.research.REPEAT_TECH_LEVELS ?? Infinity)) state.tech += 1;
  const text = data.i18n
    .t("sci.repeatDone")
    .replace("{n}", data.i18n.pick(item.name))
    .replace("{l}", String(level + 1));
  addEvent(item.icon, text, data.i18n.pick(item.description), "arastirma");
  data.ambitions?.note(state, "research");
  // 0.44.0 — ağaç bitince sürekli araştırma da hizbin "araştırma tamamla"
  // talebine sayılır. Eskiden Aydınlar'ın bu talebi yerine getirilemiyordu.
  data.factions?.noteDemand?.(state, "research", null);
  return text;
}

// 0.88.0 — Ö14: diplomasi kararının ilişki defterindeki adı.
const DIPLOMACY_LEDGER = {
  trade: "treaty",
  pact: "treaty",
  alliance: "treaty",
  tariff: "tariff",
  quota: "tariff",
  renew: "tariff",
  sanction: "embargo",
  ambassador: "ambassador",
  normalize: "normalize",
  attack: "raid",
  spy: "spy",
  sabotage: "spy",
};
function conductDiplomacy(countryId, action, extra = {}) {
  return withRelationTag(DIPLOMACY_LEDGER[action] ?? "decision", () =>
    runDiplomacy(countryId, action, extra),
  );
}
function runDiplomacy(countryId, action, extra = {}) {
  if (!state || state.ended) {
    showToast(
      tl(
        "Diplomasi için önce oyuna başlamalısın.",
        "Start a game before using diplomacy.",
      ),
      true,
    );
    return;
  }
  const relation = state.diplomacy.find(
    (entry) => entry.countryId === countryId,
  );
  const country = countryById(countryId);
  if (!relation || !country) return;
  if (action === "sabotage") {
    const outcome = globalThis.YeniUfuklarData.espionage.startSabotage(
      state,
      countryId,
    );
    if (!outcome.ok) return showToast(outcome.error, true);
    addEvent(
      "🧨",
      globalThis.YeniUfuklarData.i18n.t("sab.sentTitle"),
      outcome.toast,
      "casusluk",
    );
    showToast(outcome.toast);
    render();
    persistGame(false);
    return;
  }
  if (action === "spy") {
    const outcome = globalThis.YeniUfuklarData.espionage.send(state, countryId);
    if (!outcome.ok) return showToast(outcome.error, true);
    addEvent(
      "🔍",
      globalThis.YeniUfuklarData.i18n.t("spy.sentTitle"),
      outcome.toast,
      "casusluk",
    );
    showToast(outcome.toast);
    render();
    // 0.79.0 — casusun bedeli ödendi: hemen kaydedilir (madde 95).
    persistGame(false);
    return;
  }
  // 0.50.0 — ticaret anlaşmasının gümrüğü, kotası ve yenilenmesi.
  if (action === "tariff" || action === "quota" || action === "renew") {
    const deals = globalThis.YeniUfuklarData.tradeDeals;
    const out =
      action === "tariff"
        ? deals.setTariff(state, countryId, extra.tariff)
        : action === "quota"
          ? deals.toggleQuota(state, countryId)
          : deals.renew(state, countryId);
    if (!out.ok)
      return showToast(
        out.error === "refuse"
          ? tl(
              "Ortak, ilişki 30'un altındayken anlaşmayı yenilemek istemiyor.",
              "The partner refuses to renew while relations are below 30.",
            )
          : out.error === "money"
            ? tl("Hazine yetmiyor.", "Not enough treasury.")
            : tl(
                "Bu anlaşma değiştirilemedi.",
                "This deal could not be changed.",
              ),
        true,
      );
    if (action === "renew")
      showToast(
        tl(
          `Ticaret anlaşması 2 yıl uzatıldı${out.cost ? ` (${formatMoney(out.cost)})` : ""}.`,
          `Trade deal extended for 2 years${out.cost ? ` (${formatMoney(out.cost)})` : ""}.`,
        ),
      );
    render();
    return;
  }
  // 0.57.0 — ticaret, pakt ve ittifak da diplomasi kapısından geçer
  // (savaştaki ülkeyle pakt imzalanabiliyordu); ödül ve bedeller gelirle
  // büyür, ittifak eşiği her yerde aynı (ilişki 55+).
  if (["trade", "pact", "alliance"].includes(action)) {
    const gate = globalThis.YeniUfuklarData.diplomacy?.canOperate?.(
      state,
      countryId,
      action,
    );
    if (gate && !gate.ok) return showToast(dipError(gate.error, gate), true);
  }
  if (action === "trade") {
    if (relation.trade) return;
    state.money += price(70);
    relation.trade = true;
    relation.relation = Math.min(100, relation.relation + 10);
    globalThis.YeniUfuklarData.routes.ensure(state, countryId);
  } else if (action === "pact") {
    if (relation.pact) return;
    if (state.money < price(100))
      return showToast(
        tl(
          `Saldırmazlık paktı için ${formatMoney(price(100))} gerekli.`,
          `A non-aggression pact needs ${formatMoney(price(100))}.`,
        ),
        true,
      );
    state.money -= price(100);
    relation.pact = true;
    relation.relation = Math.min(100, relation.relation + 15);
    state.stability = Math.min(100, state.stability + 2);
  } else if (action === "alliance") {
    if (relation.alliance) return;
    if (!relation.pact || relation.relation < 55)
      return showToast(
        tl(
          "İttifak için önce pakt kurup ilişkileri geliştirmelisin.",
          "For an alliance, first sign a pact and improve relations.",
        ),
        true,
      );
    if (state.money < price(180) || state.science < 20)
      return showToast(
        tl(
          `İttifak için ${formatMoney(price(180))} ve 20 bilim gerekli.`,
          `An alliance needs ${formatMoney(price(180))} and 20 science.`,
        ),
        true,
      );
    state.money -= price(180);
    state.science -= 20;
    relation.alliance = true;
    relation.relation = Math.min(100, relation.relation + 20);
  } else if (action === "declare-war") {
    // FAZ C4 — savaş öncesi istihbarat raporu açılır; savaş onayla başlar.
    openWarIntel(countryId);
    return;
  } else if (action === "envoy") {
    // FAZ C7 — din görevlisi: oyuncu seçer ve onaylar.
    openEnvoy(countryId);
    return;
  } else if (action === "aid") {
    // FAZ C6 — yardım yalnız açık onay dialogundan gönderilir.
    openAid(countryId);
    return;
  } else if (action === "sanction") {
    const dip = globalThis.YeniUfuklarData.diplomacy;
    const res = dip.sanction(state, countryId, { cost: price(100) });
    if (!res.ok) return showToast(dipError(res.error, res), true);
    addEvent(
      "⛨",
      `${country.shortName} ambargosu`,
      tl(
        `Ambargo uygulandı; −${res.drop} ilişki. ${res.days} gün sürer; bu sürede ticaret anlaşması imzalanamaz.`,
        `Embargo applied; −${res.drop} relations. It lasts ${res.days} days; no trade deal can be signed meanwhile.`,
      ),
      "diplomasi",
    );
    // 0.86.0 — ambargo bir başarı değil: başarı sesi çalmaz (madde 44).
    playSfx("event");
    showToast(res.toast);
    syncAchievements();
    render();
    persistGame(false);
    return;
  } else if (action === "ambassador") {
    const dip = globalThis.YeniUfuklarData.diplomacy;
    const res = dip.ambassador(state, countryId, { cost: price(200) });
    if (!res.ok) return showToast(dipError(res.error, res), true);
    addEvent(
      "🏛",
      tl(
        `${country.shortName} büyükelçisi`,
        `Ambassador to ${country.shortName}`,
      ),
      tl(
        `Büyükelçi atandı; +${res.gain} ilişki. Bu ülkeye bir sonraki büyükelçi ${dip.AMBASSADOR_COOLDOWN} gün sonra.`,
        `Ambassador appointed; +${res.gain} relations. The next ambassador to this country in ${dip.AMBASSADOR_COOLDOWN} days.`,
      ),
      "diplomasi",
    );
    playSfx("success");
    showToast(res.toast);
    // 0.24.0 — öğreticinin diplomasi adımı her iyileştirici işlemle geçer.
    globalThis.YeniUfuklarData.tutorial.advance(state, "diplomacy");
    syncAchievements();
    render();
    persistGame(false);
    return;
  } else if (action === "normalize") {
    const dip = globalThis.YeniUfuklarData.diplomacy;
    const res = dip.normalize(state, countryId, { cost: price(150) });
    if (!res.ok) return showToast(dipError(res.error, res), true);
    addEvent(
      "☮",
      `${country.shortName} ile normalizasyon`,
      tl(
        `İlişkiler onarıldı; +${res.gain} ilişki.`,
        `Relations repaired; +${res.gain} relations.`,
      ),
      "diplomasi",
    );
    playSfx("success");
    showToast(res.toast);
    // 0.24.0 — öğreticinin diplomasi adımı her iyileştirici işlemle geçer.
    globalThis.YeniUfuklarData.tutorial.advance(state, "diplomacy");
    syncAchievements();
    render();
    persistGame(false);
    return;
  } else if (action === "attack") {
    const rival = state.rivals.find((entry) => entry.id === countryId);
    if (!rival) return;
    const i18nRaid = globalThis.YeniUfuklarData.i18n;
    if (!war.canAttack(state, relation, state.day)) {
      pendingRaid = null;
      if (war.attackBlockedByTreaty?.(relation))
        return showToast(i18nRaid.t("raid.treaty"), true);
      const truce = war.raidTruce?.(state, relation) ?? 0;
      if (truce > 0)
        return showToast(
          i18nRaid.t("raid.ceasefire").replace("{n}", String(truce)),
          true,
        );
      const remaining = war.cooldownRemaining(relation, state.day);
      return showToast(
        state.money < war.attackCost(state)
          ? i18nRaid.t("raid.noMoney")
          : i18nRaid.t("raid.wait").replace("{n}", remaining),
        true,
      );
    }
    // 0.27.0: akın iki tıkla onaylanır; ilk tık şansı ve bedeli gösterir.
    const chance = war.raidChance?.(state, countryId);
    const pct = Number.isFinite(chance) ? Math.round(chance * 100) : null;
    if (
      !pendingRaid ||
      pendingRaid.countryId !== countryId ||
      Date.now() - pendingRaid.at >= 6000
    ) {
      pendingRaid = { countryId, at: Date.now() };
      render();
      return showToast(
        i18nRaid
          .t("raid.armed")
          .replace("{n}", country.shortName)
          .replace("{p}", pct === null ? "?" : formatPercent(pct))
          .replace("{c}", formatMoney(war.attackCost(state))),
      );
    }
    pendingRaid = null;
    const outcome = war.resolveAttack(
      state,
      rival,
      relation,
      state.day,
      Math.random,
      Number.isFinite(chance) ? chance : null,
    );
    if (!outcome) return;
    if (outcome.success) {
      addEvent(
        "⚔",
        i18nRaid.t("raid.eventTitle").replace("{n}", country.shortName),
        i18nRaid.t("raid.won").replace("{g}", formatMoney(outcome.gain)),
        "savas",
      );
      playSfx("success");
      showToast(
        i18nRaid.t("raid.wonToast").replace("{g}", formatMoney(outcome.gain)),
      );
    } else {
      addEvent(
        "✕",
        i18nRaid.t("raid.eventTitle").replace("{n}", country.shortName),
        i18nRaid.t("raid.lost"),
        "savas",
      );
      showToast(i18nRaid.t("raid.lostToast"), true);
    }
    const cutResult = globalThis.YeniUfuklarData.routes.cut(state, countryId, {
      warCut: true,
    });
    if (cutResult.ok) {
      const i18n = globalThis.YeniUfuklarData.i18n;
      addEvent(
        "⇄",
        i18n.t("route.warCutTitle"),
        i18n.t("route.warCutDetail").replace("{n}", country.shortName),
        "ekonomi",
      );
    }
    syncAchievements();
    render();
    persistGame(false);
    return;
  }
  addEvent(
    "⇄",
    `${country.shortName} ile diplomasi`,
    action === "trade"
      ? tl("Ticaret anlaşması yürürlüğe girdi.", "Trade agreement in force.")
      : action === "pact"
        ? tl("Saldırmazlık paktı imzalandı.", "Non-aggression pact signed.")
        : tl(
            "Bilim ortaklığı içeren ittifak kuruldu.",
            "Alliance with a science partnership formed.",
          ),
    "diplomasi",
  );
  globalThis.YeniUfuklarData.tutorial.advance(state, "diplomacy");
  syncAchievements();
  render();
  persistGame(false);
  showToast(
    tl(
      `${country.shortName} ile diplomatik adım tamamlandı.`,
      `Diplomatic step with ${country.shortName} complete.`,
    ),
  );
}

// ---- FAZ C4 — savaş ilanı / barış akışı ----------------------------------
let warIntelTarget = null;
let peaceTargetWarId = null;

function openWarIntel(countryId) {
  pendingWarConfirm = null;
  setWarConfirmLabel(false);
  const warApi = globalThis.YeniUfuklarData.war;
  const i18n = globalThis.YeniUfuklarData.i18n;
  if (!warApi || !state) return;

  const report = warApi.intel(state, countryId);
  const dialog = document.getElementById("war-intel-dialog");
  if (!dialog) return;
  if (!report.ok) {
    showToast(
      report.error === "already-at-war"
        ? i18n.t("war.already")
        : i18n.t("war.self"),
      true,
    );
    return;
  }
  warIntelTarget = countryId;

  const title = document.getElementById("war-intel-title");
  const grid = document.getElementById("war-intel-grid");
  const note = document.getElementById("war-intel-note");
  const confirm = document.getElementById("war-intel-confirm");
  // Başlık, tıklanan diplomasi kartıyla aynı adı gösterir (ABD gibi).
  const cardCountry = countryById(countryId);
  if (title)
    title.textContent = `${cardCountry?.flag || report.flag} ${cardCountry?.shortName || report.name}`;

  const pct = (v) => formatPercent(Math.round(v * 100));
  const fmt = (n) => Number(n || 0).toLocaleString(numberLocale());
  const riskKey = {
    low: "war.riskLow",
    medium: "war.riskMedium",
    high: "war.riskHigh",
  }[report.risk];
  const logiKey = {
    strong: "war.logiStrong",
    adequate: "war.logiAdequate",
    strained: "war.logiStrained",
  }[report.logistics];

  if (grid) {
    const rows = [
      [
        "war.estimate",
        `${fmt(report.estimate.total)} (${fmt(report.estimate.ground)} / ${fmt(report.estimate.air)} / ${fmt(report.estimate.navy)})`,
      ],
      ["war.band", `${fmt(report.low)} – ${fmt(report.high)}`],
      [
        "war.confidence",
        // 0.84.0 — casus raporunun yaşı (Ö50).
        report.hasSpyIntel && Number.isFinite(report.reportAge)
          ? `${pct(report.confidence)} · ${i18n
              .t(report.reportStale ? "spy.stale" : "spy.age")
              .replace("{n}", String(report.reportAge))}`
          : pct(report.confidence),
      ],
      ["war.winChance", pct(report.winChance)],
      // 0.84.0 — müttefik, seferberlik ve %31 için gereken asker (Ö1).
      [
        "war.chanceRow",
        i18n
          .t("war.chanceLine")
          .replace(
            "{a}",
            report.allies?.length
              ? i18n
                  .t("war.chanceAllies")
                  .replace("{a}", String(Math.round(report.allyChance * 100)))
              : "",
          )
          .replace("{m}", String(Math.round(report.mobChance * 100)))
          .replace(
            "{t}",
            report.troopsFor31 > 0
              ? i18n
                  .t(
                    Number.isFinite(report.recruitRoom) &&
                      report.recruitRoom < report.troopsFor31
                      ? "war.chanceTroopsCap"
                      : "war.chanceTroops",
                  )
                  .replace("{n}", fmt(report.troopsFor31))
                  .replace("{r}", fmt(report.recruitRoom))
              : i18n.t("war.chanceEven"),
          ),
      ],
      // 0.97.0 — Ö5: ilandan önce kurulmuş koalisyon savunanın yanında
      // (şans bunu zaten sayar).
      ...(report.coalition?.length
        ? [
            [
              "war.coalitionRow",
              report.coalition
                .map((c) =>
                  i18n
                    .t("war.coalitionLine")
                    .replace("{n}", c.name)
                    .replace("{k}", fmt(c.troops)),
                )
                .join(" · "),
            ],
          ]
        : []),
      ["war.risk", i18n.t(riskKey)],
      ["war.logi", i18n.t(logiKey)],
      ["war.source", i18n.t(report.hasSpyIntel ? "war.srcSpy" : "war.srcOpen")],
      ["war.mob", formatMoney(report.cost.money)],
    ];
    // 0.97.0 — Ö8: savaş hedefi seçici (pencere açılınca kurulur).
    const goals = globalThis.YeniUfuklarData.war.GOAL_IDS ?? [];
    const goalRow = goals.length
      ? `<div class="war-goal-row"><dt><label for="war-goal">${escapeHtml(i18n.t("war.goal"))}</label></dt><dd><select id="war-goal">${goals
          .map(
            (g) =>
              `<option value="${g}"${g === lastWarGoal ? " selected" : ""}>${escapeHtml(i18n.t(`war.goal.${g}`))}</option>`,
          )
          .join("")}</select></dd></div>`
      : "";
    grid.innerHTML =
      rows
        .map(
          ([k, v]) =>
            `<div><dt>${escapeHtml(i18n.t(k))}</dt><dd>${escapeHtml(String(v))}</dd></div>`,
        )
        .join("") + goalRow;
  }

  const canAfford = state.money >= report.cost.money;
  if (confirm) confirm.disabled = !canAfford;
  if (note) {
    note.textContent = !canAfford
      ? i18n.t("war.noMoney").replace("{m}", formatMoney(report.cost.money))
      : "";
    note.className = "war-intel-note" + (!canAfford ? " err" : "");
  }

  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

function closeWarIntel() {
  const dialog = document.getElementById("war-intel-dialog");
  if (!dialog) return;
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
  warIntelTarget = null;
}

// 0.63.0 — dokunmatik ekranda savaş ilanı iki basış ister (B6): ilk basış
// düğmeyi "Emin misin?" yapar, 8 saniye içinde ikinci basış ilan eder.
// Başparmak "Savaşı Başlat"ın üstündeyken yanlışlıkla savaş açılıyordu.
let pendingWarConfirm = null;
// 0.97.0 — Ö8: son seçilen savaş hedefi (pencere yeniden açılınca).
let lastWarGoal = "reparations";
function chosenWarGoal() {
  const goals = globalThis.YeniUfuklarData.war?.GOAL_IDS ?? [];
  const value = document.getElementById("war-goal")?.value;
  return goals.includes(value) ? value : "reparations";
}
function coarsePointer() {
  return Boolean(globalThis.matchMedia?.("(pointer: coarse)")?.matches);
}
function setWarConfirmLabel(asking) {
  const label = document.querySelector(
    '#war-intel-confirm [data-i18n="war.confirm"], #war-intel-confirm [data-i18n="war.confirmAgain"]',
  );
  if (!label) return;
  const key = asking ? "war.confirmAgain" : "war.confirm";
  label.dataset.i18n = key;
  label.textContent = globalThis.YeniUfuklarData.i18n.t(key);
}

function confirmDeclareWar() {
  const warApi = globalThis.YeniUfuklarData.war;
  const i18n = globalThis.YeniUfuklarData.i18n;
  if (!warApi || !state || !warIntelTarget) return;
  const target = warIntelTarget;
  if (coarsePointer()) {
    const fresh =
      pendingWarConfirm &&
      pendingWarConfirm.target === target &&
      Date.now() - pendingWarConfirm.at < 8000;
    if (!fresh) {
      pendingWarConfirm = { target, at: Date.now() };
      setWarConfirmLabel(true);
      return;
    }
  }
  pendingWarConfirm = null;
  setWarConfirmLabel(false);
  // FAZ C6 — İZİNSİZ SAVAŞ İLANI YOK: yalnız bu onaydialogu onaylı çağırır.
  const goal = chosenWarGoal();
  lastWarGoal = goal;
  const result = warApi.declareWar(state, target, Math.random, state.day, {
    approved: true,
    goal,
  });
  if (result?.ok) {
    globalThis.YeniUfuklarData.goals?.noteWar(state);
    playSfx("war");
  }
  if (!result.ok) {
    const msgKey = {
      "already-at-war": "war.already",
      "too-many-wars": "war.tooMany",
      "no-money": "war.noMoney",
      ceasefire: "war.ceasefire",
      self: "war.self",
    }[result.error];
    showToast(
      i18n
        .t(msgKey || "war.self")
        .replace(
          "{m}",
          formatMoney(result.cost?.money ?? warApi.declareCost?.(state) ?? 250),
        )
        .replace("{n}", String(result.days ?? 0)),
      true,
    );
    if (
      result.error === "already-at-war" ||
      result.error === "too-many-wars" ||
      result.error === "ceasefire"
    )
      closeWarIntel();
    return;
  }
  const country = countryById(target);
  closeWarIntel();
  // 0.86.0 — kronik "İlan bedeli" der (seferberlik ayrı bir karar) ve
  // ilanda yalnız savaş sesi çalar (madde 44).
  addEvent(
    "🏳",
    i18n.t("war.declared").replace("{n}", country?.shortName || target),
    tl(
      `İlan bedeli: −${formatMoney(result.cost.money)}. Cephe açıldı.`,
      `Declaration cost: −${formatMoney(result.cost.money)}. The front is open.`,
    ),
    "savas",
  );
  showToast(
    i18n.t("war.declared").replace("{n}", country?.shortName || target),
  );
  render();
  persistGame(false);
}

function openPeace(warId) {
  const warApi = globalThis.YeniUfuklarData.war;
  const i18n = globalThis.YeniUfuklarData.i18n;
  if (!warApi || !state) return;
  const opts = warApi.peaceOptions(state, warId);
  if (!opts.ok) return showToast(i18n.t("war.noTerms"), true);
  peaceTargetWarId = warId;

  const dialog = document.getElementById("peace-dialog");
  const title = document.getElementById("peace-title");
  const terr = document.getElementById("peace-territory");
  const maxRep = document.getElementById("peace-max-rep");
  const repInput = document.getElementById("peace-reparations");
  const note = document.getElementById("peace-note");
  const war = state.wars.find((w) => w.id === warId);
  if (!dialog || !war) return;

  if (title)
    title.textContent = `${warSideLabel(war.attacker)} × ${warSideLabel(war.defender)}`;
  // 0.26.0: kazanan tazminat ister, kaybeden öder. 0.52.0 — tazminat
  // pencerede gösterilen azamiyi geçemez; cephe tam 50'deyse kimse kazanmaz.
  // 0.86.0 — tutar ülke parasıyla seçilir (madde 43): eskiden kutuda iç
  // birim ("433"), altında "₺13,6 milyar" yazıyordu.
  if (repInput) {
    const amounts = opts.playerWinning
      ? [1, 0.75, 0.5, 0.25, 0].map((k) => Math.round(opts.maxReparations * k))
      : [opts.reparationsDue];
    repInput.replaceChildren(
      ...[...new Set(amounts)].map((m) => {
        const o = document.createElement("option");
        o.value = String(m);
        o.textContent = formatMoney(m);
        return o;
      }),
    );
    repInput.disabled = !opts.playerWinning;
    repInput.value = String(amounts[0]);
  }
  const showRep = () => {
    if (!maxRep) return;
    const asked = Math.max(
      0,
      Math.min(opts.maxReparations, Number(repInput?.value) || 0),
    );
    maxRep.textContent = opts.tie
      ? i18n.t("war.repTie")
      : opts.playerWinning
        ? `${i18n.t("war.repYouGet").replace("{m}", formatMoney(asked))} · ${i18n.t("war.maxRep")}: ${formatMoney(opts.maxReparations)}`
        : i18n
            .t("war.repYouPay")
            .replace("{m}", formatMoney(opts.reparationsDue));
  };
  showRep();
  if (repInput) repInput.onchange = showRep;

  // 0.86.0 — bölgeler adıyla (madde 43); kaybeden toprak seçemez
  // (madde 10): işgal edilen bölgelerin hepsi gider, kutu yok.
  if (terr) {
    const name = (t) => escapeHtml(warApi.territoryName(state, t));
    terr.innerHTML = !opts.occupied.length
      ? `<small>${escapeHtml(i18n.t("war.noTerritory"))}</small>`
      : opts.territoryChoice
        ? opts.occupied
            .map(
              // 0.97.0 — Ö8: hedefin sınırı kadar kutu işaretli gelir.
              (t, i) =>
                `<label class="peace-check"><input type="checkbox" class="peace-terr" value="${escapeHtml(t)}" ${i < (opts.landCap ?? Infinity) ? "checked" : ""} /> <span>${name(t)}</span></label>`,
            )
            .join("") +
          (opts.goal && Number.isFinite(opts.landCap)
            ? `<small>${escapeHtml(
                i18n
                  .t("war.goalLand")
                  .replace("{g}", i18n.t(`war.goalShort.${opts.goal}`))
                  .replace("{n}", String(opts.landCap)),
              )}</small>`
            : "")
        : `<small>${escapeHtml(i18n.t(opts.tie ? "war.territoryTie" : "war.territoryLose"))}: ${opts.occupied.map(name).join(", ")}</small>`;
  }
  const recInput = document.getElementById("peace-recovery");
  const recNote = document.getElementById("peace-recovery-note");
  const showRec = () => {
    if (!recNote) return;
    const days = warApi.recoveryDaysOf(recInput?.value);
    recNote.textContent = days
      ? i18n
          .t("war.recoveryNote")
          .replace("{n}", String(days))
          .replace("{m}", formatNumber(Math.round(days * 0.4)))
      : i18n.t("war.recoveryNone");
  };
  if (recInput) {
    recInput.value = String(warApi.WAR_CFG.RECOVERY_DAYS);
    recInput.oninput = showRec;
  }
  showRec();
  if (note) {
    const early =
      opts.earlyDays > 0
        ? ` · ${i18n.t("war.peaceEarly").replace("{n}", String(opts.earlyDays))}`
        : "";
    // 0.86.0 — rakibin teklifi varsa cephe kartında hemen kabul edilir.
    const offer = opts.offer ? ` · ${i18n.t("war.offerOnCard")}` : "";
    note.textContent = `${i18n.t("war.powHeld")}: ${opts.powHeld} · ${i18n.t("war.powAgainst")}: ${opts.powAgainst}${early}${offer}`;
    note.className = "war-intel-note";
  }
  // 0.86.0 — cephe lehineyken (ya da dengedeyken) Teslim Ol görünmez.
  const surrenderBtn = document.getElementById("peace-surrender");
  if (surrenderBtn) surrenderBtn.hidden = opts.playerWinning || opts.tie;
  const sign = document.getElementById("peace-confirm");
  if (sign) sign.disabled = opts.earlyDays > 0;
  pendingSurrender = null;
  setSurrenderLabel(false);

  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

function closePeace() {
  const dialog = document.getElementById("peace-dialog");
  if (!dialog) return;
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
  peaceTargetWarId = null;
}

function collectPeaceTerms() {
  const rep = Number(document.getElementById("peace-reparations")?.value || 0);
  const recovery = document.getElementById("peace-recovery")?.value;
  const powExchange = Boolean(document.getElementById("peace-pow")?.checked);
  const territory = [...document.querySelectorAll(".peace-terr:checked")].map(
    (el) => el.value,
  );
  return { reparations: rep, recoveryDays: recovery, powExchange, territory };
}

function confirmPeace() {
  const warApi = globalThis.YeniUfuklarData.war;
  const i18n = globalThis.YeniUfuklarData.i18n;
  if (!warApi || !state || !peaceTargetWarId) return;
  const res = warApi.makePeace(state, peaceTargetWarId, collectPeaceTerms());
  if (!res.ok)
    return showToast(
      res.error === "too-early"
        ? i18n.t("war.peaceEarly").replace("{n}", String(res.days))
        : i18n.t("war.noTerms"),
      true,
    );
  closePeace();
  addEvent(
    "☮",
    res.terms?.white
      ? i18n.t("war.whitePeace")
      : i18n.t("war.peaceDone").replace("{n}", formatMoney(res.reparations)),
    `${i18n.t("war.noTroop")} ${i18n.t("war.recoveryLeft").replace("{n}", String(res.terms.recoveryDays))}`,
    "savas",
  );
  playSfx("success");
  showToast(
    i18n.t("war.peaceDone").replace("{n}", formatMoney(res.reparations)),
  );
  showWarReports();
  render();
  persistGame(false);
}

// 0.52.0 — teslim olmak iki basışla onaylanır (ilk basış bedeli söyler),
// bildirim gerçekten ödenen tutarı yazar ve zafer sesi çalmaz.
let pendingSurrender = null;
// 0.78.0 — Ö37: ilk basışta düğmenin adı da "Emin misin? Bir daha bas"
// olur (savaş ilanındaki gibi); 8 saniye sonra eski adına döner.
let surrenderLabelTimer = null;
function setSurrenderLabel(asking) {
  const button = document.getElementById("peace-surrender");
  window.clearTimeout(surrenderLabelTimer);
  surrenderLabelTimer = null;
  if (!button) return;
  const key = asking ? "war.confirmAgain" : "war.surrenderBtn";
  button.dataset.i18n = key;
  button.textContent = globalThis.YeniUfuklarData.i18n.t(key);
  button.classList.toggle("is-armed", asking);
  if (asking)
    surrenderLabelTimer = window.setTimeout(
      () => setSurrenderLabel(false),
      8000,
    );
}
function surrenderWar(warId) {
  const warApi = globalThis.YeniUfuklarData.war;
  const i18n = globalThis.YeniUfuklarData.i18n;
  if (!warApi || !state || !warId) return false;
  if (
    !pendingSurrender ||
    pendingSurrender.warId !== warId ||
    Date.now() - pendingSurrender.at >= 8000
  ) {
    pendingSurrender = { warId, at: Date.now() };
    setSurrenderLabel(true);
    // 0.86.0 — gösterilen tutar teslimiyetin gerçek formülünden; 0.75.0 —
    // hazine yetmezse kalan rezervden ödenir (V14).
    const can =
      Number(globalThis.YeniUfuklarData.centralBank?.wealth?.(state)) ||
      Math.max(0, state.money);
    showToast(
      i18n
        .t("war.surrenderConfirm")
        .replace(
          "{m}",
          formatMoney(Math.min(warApi.surrenderCost(state, warId), can)),
        ),
      true,
    );
    return false;
  }
  pendingSurrender = null;
  setSurrenderLabel(false);
  const res = warApi.surrender(state, warId, state.countryId);
  if (!res.ok) {
    showToast(i18n.t("war.noTerms"), true);
    return false;
  }
  const text = i18n
    .t("war.surrenderDone")
    .replace("{n}", formatMoney(res.reparations));
  addEvent("🏳", text, i18n.t("war.noTroop"), "savas");
  showToast(text);
  showWarReports();
  render();
  persistGame(false);
  return true;
}

function confirmSurrender() {
  if (!peaceTargetWarId) return;
  if (surrenderWar(peaceTargetWarId)) closePeace();
}

// ---- FAZ C7 — din görevlisi dialogu ---------------------------------------
let envoyTargetCountryId = null;

function openEnvoy(countryId) {
  const faith = globalThis.YeniUfuklarData.faith;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const t = (key) => i18n.t(key);
  if (!faith || !state) return;
  faith.ensure(state);
  envoyTargetCountryId = countryId;

  const dialog = document.getElementById("envoy-dialog");
  const title = document.getElementById("envoy-title");
  const targetBox = document.getElementById("envoy-target");
  const list = document.getElementById("envoy-list");
  const note = document.getElementById("envoy-note");
  const confirm = document.getElementById("envoy-confirm");
  const country = countryById(countryId);

  if (title)
    title.textContent = `${country?.flag || "🕊"} ${country?.shortName || countryId}`;

  // Hedefin din profili + uygunluk sıralaması
  const entries = state.faith.pool.map((envoy) => {
    const s = faith.suitability(state, envoy.id, countryId);
    const gate = faith.canSend(state, envoy.id, countryId);
    const fx = faith.preview(state, envoy.id, countryId);
    return { envoy, s, gate, fx };
  });
  entries.sort((a, b) => (b.s.score || 0) - (a.s.score || 0));
  const cost = entries[0]?.fx.cost ?? 0;
  const repeat = faith.recentSends(state, countryId);

  // 0.89.0 — bedel, beklenen ilişki ve tekrar notu gönderimden önce.
  if (targetBox) {
    const top = entries[0];
    targetBox.innerHTML = `${escapeHtml(t("faith.targetDominant"))}: <strong>${escapeHtml(top?.s.targetDominant ? faithWord(top.s.targetDominant) : "—")}</strong> · ${escapeHtml(t("faith.minSuit"))}: <strong>${faith.MIN_SUITABILITY}</strong> · ${escapeHtml(t("faith.cost"))}: <strong>${escapeHtml(formatMoney(cost))}</strong>${
      repeat
        ? ` · ${escapeHtml(
            i18n.fixSuffixes(
              t("faith.repeat")
                .replace("{n}", String(repeat))
                .replace("{k}", String(repeat + 1)),
            ),
          )}`
        : ""
    }`;
  }

  if (list) {
    list.innerHTML = entries
      .map(({ envoy, s, gate, fx }) => {
        const ok = gate.ok;
        const expect = t("faith.expect")
          .replace("{g}", String(fx.gain))
          .replace("{h}", String(fx.harmonyGain));
        return `<label class="envoy-option${ok ? "" : " bad"}">
          <input type="radio" name="envoy-pick" value="${escapeHtml(envoy.id)}" ${ok ? "" : "disabled"} ${ok && entries.find((e) => e.gate.ok)?.envoy.id === envoy.id ? "checked" : ""} />
          <span class="envoy-main">
            <strong>${escapeHtml(clericName(envoy.name))}</strong>
            <small>${escapeHtml(faithWord(envoy.religion))} · ${escapeHtml(t("faith.inTarget").replace("{p}", formatPercent(s.targetShare ?? 0)))} · ${escapeHtml(t("faith.skill"))} ${envoy.skill}</small>
          </span>
          <span class="envoy-score${ok ? "" : " low"}">${escapeHtml(formatPercent(s.score))}</span>
          <small class="envoy-why">${escapeHtml(
            ok
              ? `${t("faith.suitable")} · ${expect}`
              : gate.error === "no-community"
                ? t("faith.noCommunity")
                : gate.error === "unsuitable"
                  ? t("faith.unsuitable")
                  : gate.error === "cooldown"
                    ? t("faith.cooldown").replace("{n}", String(gate.remaining))
                    : gate.error === "insufficient"
                      ? t("dip.errInsufficient")
                      : t("faith.unsuitable"),
          )}</small>
        </label>`;
      })
      .join("");
    list.onchange = () => updateEnvoyNote(entries);
  }

  const anyOk = entries.some((e) => e.gate.ok);
  if (confirm) confirm.disabled = !anyOk;
  updateEnvoyNote(entries);

  if (typeof dialog?.showModal === "function") dialog.showModal();
  else dialog?.setAttribute("open", "");
}

// 0.89.0 — alt not başlıktaki notu tekrarlamaz: seçilen görevlinin
// beklenen etkisini ve bedelini yazar (uygun görevli yoksa uyarı).
function updateEnvoyNote(entries) {
  const t = (key) => globalThis.YeniUfuklarData.i18n.t(key);
  const note = document.getElementById("envoy-note");
  if (!note) return;
  const picked = document.querySelector('input[name="envoy-pick"]:checked');
  const entry = entries.find((e) => e.envoy.id === picked?.value);
  const anyOk = entries.some((e) => e.gate.ok);
  note.textContent = entry
    ? t("faith.picked")
        // 0.0.0-a26 — madde 56: unvan İngilizcede çevrilir ("Preacher
        // Helena").
        .replace("{n}", clericName(entry.envoy.name))
        .replace("{g}", String(entry.fx.gain))
        .replace("{h}", String(entry.fx.harmonyGain))
        .replace("{c}", formatMoney(entry.fx.cost))
    : anyOk
      ? ""
      : t("faith.noSuitable");
  note.className = "war-intel-note" + (anyOk ? "" : " err");
}

function closeEnvoy() {
  const dialog = document.getElementById("envoy-dialog");
  if (!dialog) return;
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
  envoyTargetCountryId = null;
}

function confirmEnvoy() {
  const faith = globalThis.YeniUfuklarData.faith;
  const i18n = globalThis.YeniUfuklarData.i18n;
  if (!faith || !state || !envoyTargetCountryId) return;
  const picked = document.querySelector('input[name="envoy-pick"]:checked');
  if (!picked) return showToast(i18n.t("faith.pickOne"), true);
  const target = envoyTargetCountryId;

  // FAZ C7 — oyuncu seçti ve onayladı: yalnız bu çağrı approved:true verir.
  const res = faith.send(state, picked.value, target, { approved: true });
  if (!res.ok) {
    const note = document.getElementById("envoy-note");
    const msg = i18n.t(
      res.error === "no-community"
        ? "faith.noCommunity"
        : res.error === "unsuitable"
          ? "faith.unsuitable"
          : res.error === "cooldown"
            ? "faith.cooldown"
            : res.error === "insufficient"
              ? "dip.errInsufficient"
              : "faith.noSuitable",
    );
    if (note) {
      note.textContent = msg;
      note.className = "war-intel-note err";
    }
    showToast(msg, true);
    return;
  }
  closeEnvoy();
  addEvent(
    "🕊",
    `${clericName(res.envoy.name)} → ${res.targetName}`,
    `${i18n.t("faith.envoyEvent").replace("{s}", String(res.score)).replace("{g}", String(res.gain))}`,
    "kultur",
  );
  playSfx("success");
  showToast(
    String(res.toast ?? "").replace(res.envoy.name, clericName(res.envoy.name)),
  );
  syncAchievements();
  render();
  persistGame(false);
}

// ---- FAZ C8 — isyan / protesto çözüm dialogu ------------------------------
function openUnrest() {
  const U = globalThis.YeniUfuklarData.unrest;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const t = (key) => i18n.t(key);
  if (!U || !state) return;
  U.normalizeState(state);
  const active = state.unrest?.active;
  const dialog = document.getElementById("unrest-dialog");
  if (!dialog || !active) return;
  const type = U.TYPES.find((x) => x.id === active.type);
  const target = document.getElementById("unrest-target");
  const list = document.getElementById("unrest-solutions");
  const note = document.getElementById("unrest-note");
  if (!type || !list) return;

  if (target) {
    target.textContent =
      `${t("unrest.cause")}: ${type.cause(state)} · ` +
      `${t("unrest.demands")}: ${type.demands} · ` +
      `${t("unrest.severity")}: ${active.severity}/3 · ` +
      `${t("unrest.dayCount")}: ${active.days ?? 0}/${U.daysLimit?.(state) ?? U.ESCALATION_DAYS}`;
  }
  const canPay = (cost) => (state.money ?? 0) >= cost;
  list.innerHTML = U.SOLUTIONS.map((sol) => {
    const affordable = canPay(sol.money);
    const stability =
      sol.stability > 0 ? `+${sol.stability}` : `${sol.stability}`;
    const factionSummary = Object.entries(sol.factions)
      .map(([id, d]) => `${t("fac." + id)} ${d > 0 ? "+" : ""}${d}`)
      .join(" · ");
    return `<label class="envoy-option${affordable ? "" : " bad"}">
      <input type="radio" name="unrest-pick" value="${sol.id}"${
        affordable ? "" : " disabled"
      }>
      <span class="envoy-main">
        <strong>${sol.icon} ${escapeHtml(t("unrest.sol." + sol.id))}</strong>
        <small>${escapeHtml(
          sol.money > 0
            ? `${t("unrest.cost")}: −${formatMoney(sol.money)} · ${t("unrest.stability")}: ${stability}`
            : `${t("unrest.cost")}: ${formatMoney(0)} · ${t("unrest.stability")}: ${stability}`,
        )}</small>
        <small>${escapeHtml(factionSummary)}</small>
      </span>
      <span class="envoy-score${sol.stability >= 0 ? "" : " low"}">${stability}</span>
      ${
        affordable
          ? ""
          : `<span class="envoy-why">${escapeHtml(t("unrest.noMoney"))}</span>`
      }
    </label>`;
  }).join("");
  const anyOk = U.SOLUTIONS.some((sol) => canPay(sol.money));
  if (note) {
    note.textContent = anyOk ? t("unrest.note") : t("unrest.noSolution");
    note.className = "choice-note";
  }
  if (!dialog.open) dialog.showModal();
}

function closeUnrest() {
  const dialog = document.getElementById("unrest-dialog");
  if (dialog?.open) dialog.close();
}

function resolveUnrest() {
  const U = globalThis.YeniUfuklarData.unrest;
  const i18n = globalThis.YeniUfuklarData.i18n;
  if (!U || !state) return;
  const picked = document.querySelector('input[name="unrest-pick"]:checked');
  if (!picked) return showToast(i18n.t("unrest.pickOne"), true);
  const res = U.resolve(state, picked.value, Math.random);
  if (!res.ok) {
    showToast(i18n.t("unrest.errResolve"), true);
    return;
  }
  const type = U.TYPES.find((x) => x.id === res.kind);
  const sol = U.SOLUTIONS.find((x) => x.id === res.solution);
  closeUnrest();
  addEvent(
    res.failed ? "⚠" : "✓",
    `${type?.title ?? tl("İsyan", "Unrest")} → ${sol?.icon ?? ""} ${i18n.t(
      "unrest.sol." + res.solution,
    )}`,
    res.failed
      ? (res.text ?? i18n.t("unrest.resolvedFailed"))
      : i18n.t("unrest.resolvedOk"),
    "isyan",
  );
  playSfx(res.failed ? "error" : "success");
  showToast(
    res.failed
      ? (res.text ?? i18n.t("unrest.resolvedFailed"))
      : i18n.t("unrest.resolvedOk"),
    res.failed,
  );
  render();
  persistGame(false);
}

// ---- FAZ C9 — doğal afet raporu ve yardım dialogu -------------------------
function openDisaster() {
  const D = globalThis.YeniUfuklarData.disaster;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const t = (key) => i18n.t(key);
  if (!D || !state) return;
  D.normalizeState(state);
  const report = D.latestReport(state);
  const dialog = document.getElementById("disaster-dialog");
  const box = document.getElementById("disaster-report");
  const note = document.getElementById("disaster-note");
  const aidBtn = document.getElementById("disaster-aid");
  if (!dialog || !report) return;

  const active = state.disaster.active;
  const rows = [
    ["disaster.country", report.countryName],
    ["disaster.city", report.city],
    ["disaster.deaths", String(report.deaths)],
    ["disaster.damage", formatMoney(report.damage)],
    [
      "disaster.reconstruction",
      active
        ? t("disaster.daysLeft")
            .replace("{l}", String(active.left))
            .replace("{t}", String(active.reconstructionDays))
        : `${report.reconstructionDays} ${t("disaster.days")}`,
    ],
    ["disaster.ministries", disasterMinistryNames(report)],
    [
      "disaster.response",
      `${formatPercent(report.responseScore)} · ${t("disaster.appointedN").replace("{n}", String(report.appointed))}`,
    ],
  ];
  if (box) {
    box.innerHTML = rows
      .map(
        ([key, value]) =>
          `<dt>${escapeHtml(t(key))}</dt><dd>${escapeHtml(value)}</dd>`,
      )
      .join("");
  }
  const sent = state.disaster.aidSent?.[report.countryId];
  const day = state.day ?? 1;
  const cooling = sent && day - sent < D.AID_COOLDOWN;
  const afford = (state.money ?? 0) >= price(D.AID_COST);
  if (aidBtn) {
    aidBtn.disabled = Boolean(cooling || !afford || !report);
    const label = aidBtn.querySelector("span");
    // 0.25.0 — sabit çeviri (data-i18n) her çizimde bu metni eski "Yardım
    // Gönder" ve genel nota geri yazıyordu; metin burada belirlenir.
    label?.removeAttribute("data-i18n");
    note?.removeAttribute("data-i18n");
    if (label) {
      label.textContent = cooling
        ? t("disaster.cooldown").replace(
            "{n}",
            String(D.AID_COOLDOWN - (day - sent)),
          )
        : afford
          ? t(report?.domestic ? "disaster.sendAidLocal" : "disaster.sendAid")
          : t("disaster.noMoney");
    }
  }
  if (note) {
    note.textContent = report.domestic
      ? t("disaster.noteLocal")
      : t("disaster.noteForeign");
    note.className = "choice-note";
  }
  if (!dialog.open) dialog.showModal();
}

function closeDisaster() {
  const dialog = document.getElementById("disaster-dialog");
  if (dialog?.open) dialog.close();
}

function sendDisasterAid() {
  const D = globalThis.YeniUfuklarData.disaster;
  const i18n = globalThis.YeniUfuklarData.i18n;
  if (!D || !state) return;
  // FAZ C9 — oyuncu onayı: yalnız bu açık onay çağrısı approved:true verir.
  const res = D.sendAid(state, { approved: true });
  if (!res.ok) {
    const note = document.getElementById("disaster-note");
    const msg =
      res.error === "insufficient"
        ? "dip.errInsufficient"
        : res.error === "cooldown"
          ? "disaster.cooldown"
          : res.error === "no-disaster"
            ? "disaster.noReport"
            : "disaster.errAid";
    const text = i18n
      .t(msg)
      .replace("{n}", String(res.remaining ?? D.AID_COOLDOWN));
    if (note) {
      note.textContent = text;
      note.className = "choice-note err";
    }
    showToast(text, true);
    return;
  }
  const report = D.latestReport(state);
  closeDisaster();
  addEvent(
    "🤝",
    res.domestic
      ? i18n.t("disaster.aidLocalTitle")
      : i18n.t("disaster.aidForeignTitle"),
    res.domestic
      ? i18n
          .t("disaster.aidLocalDetail")
          .replace("{n}", formatMoney(res.amount))
      : i18n
          .t("disaster.aidForeignDetail")
          .replace("{c}", report?.countryName ?? "")
          .replace("{n}", formatMoney(res.amount))
          .replace("{g}", String(res.gain ?? 0)),
    "afet",
  );
  playSfx("success");
  showToast(res.toast);
  syncAchievements();
  render();
  persistGame(false);
}

// ---- FAZ C6 — diplomasi yardımcıları ve yardım dialogu -------------------
// 0.88.0 — info.left: bekleme ya da ambargonun kalan günü ({n}).
function dipError(errorKey, info = null) {
  const i18n = globalThis.YeniUfuklarData.i18n;
  const map = {
    ended: "dip.errEnded",
    "no-relation": "dip.errNoRelation",
    "at-war": "dip.errAtWar",
    "need-pact": "dip.errNeedPact",
    "need-relation": "dip.errNeedRelation",
    "low-trust": "dip.errLowTrust",
    "too-close": "dip.errTooClose",
    "already-good": "dip.errAlreadyGood",
    cooldown: "dip.errCooldown",
    "ambassador-wait": "dip.errAmbassadorWait",
    "embargo-active": "dip.errEmbargo",
    level: "dip.errLevel",
    insufficient: "dip.errInsufficient",
    "not-approved": "dip.errNotApproved",
    unknown: "dip.errUnknown",
  };
  return i18n
    .t(map[errorKey] || "dip.errUnknown")
    .replace("{n}", String(info?.left ?? ""));
}

let aidTargetCountryId = null;

function openAid(countryId) {
  const dip = globalThis.YeniUfuklarData.diplomacy;
  if (!dip || !state) return;
  const gate = dip.canOperate(state, countryId, "aid");
  if (!gate.ok) return showToast(dipError(gate.error), true);
  aidTargetCountryId = countryId;

  const dialog = document.getElementById("aid-dialog");
  const title = document.getElementById("aid-title");
  const note = document.getElementById("aid-note");
  const country = countryById(countryId);
  if (title)
    title.textContent = `${country?.flag || "🤝"} ${country?.shortName || countryId}`;
  if (note) note.className = "war-intel-note";
  refreshAid();
  if (typeof dialog?.showModal === "function") dialog.showModal();
  else dialog?.setAttribute("open", "");
}

// 0.83.0 — yardım penceresi tutarı ülkenin parasıyla ve ilişki etkisiyle
// yazar ("₺3,2 milyar · +12"). Eskiden kademeler birimsiz "50 / 150 / 300"
// idi ve onay uyarısı iki kez görünüyordu.
function aidAmountText(preview) {
  const i18n = globalThis.YeniUfuklarData.i18n;
  return preview.type === "money"
    ? formatMoney(preview.amount)
    : `${formatNumber(preview.amount)} ${i18n.t("dip.aidFoodUnit")}`;
}

function refreshAid() {
  const dip = globalThis.YeniUfuklarData.diplomacy;
  const i18n = globalThis.YeniUfuklarData.i18n;
  if (!dip?.aidPreview || !state || !aidTargetCountryId) return;
  const type =
    document.querySelector('input[name="aid-type"]:checked')?.value || "money";
  document.querySelectorAll('input[name="aid-tier"]').forEach((input) => {
    const span = input.nextElementSibling;
    if (!span) return;
    const p = dip.aidPreview(state, aidTargetCountryId, type, input.value);
    const text = `${aidAmountText(p)} · +${p.gain}`;
    if (span.textContent !== text) span.textContent = text;
  });
  const tier =
    document.querySelector('input[name="aid-tier"]:checked')?.value || "small";
  const picked = dip.aidPreview(state, aidTargetCountryId, type, tier);
  const note = document.getElementById("aid-note");
  if (note && !note.classList.contains("err")) {
    const text = `${i18n
      .t("dip.aidPick")
      .replace("{n}", aidAmountText(picked))
      .replace(
        "{g}",
        String(picked.gain),
      )}${picked.halved ? ` · ${i18n.t("dip.aidHalf")}` : ""}`;
    if (note.textContent !== text) note.textContent = text;
  }
}

function closeAid() {
  const dialog = document.getElementById("aid-dialog");
  if (!dialog) return;
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
  aidTargetCountryId = null;
}

function confirmAid() {
  const dip = globalThis.YeniUfuklarData.diplomacy;
  if (!dip || !state || !aidTargetCountryId) return;
  const type =
    document.querySelector('input[name="aid-type"]:checked')?.value || "money";
  const tier =
    document.querySelector('input[name="aid-tier"]:checked')?.value || "small";
  const target = aidTargetCountryId;
  // FAZ C6 — İZİNSIZ YARDIM YOK: yalnız bu açık onay çağrısı approved:true verir.
  const res = withRelationTag("aid", () =>
    dip.aid(state, target, { type, tier, approved: true }),
  );
  if (!res.ok) {
    const note = document.getElementById("aid-note");
    if (note) {
      note.textContent = dipError(res.error);
      note.className = "war-intel-note err";
    }
    showToast(dipError(res.error), true);
    return;
  }
  const country = countryById(target);
  closeAid();
  addEvent(
    "🤝",
    tl(
      `${country?.shortName || target} yardımı`,
      `Aid to ${country?.shortName || target}`,
    ),
    tl(
      `${aidAmountText(res)} ${res.type === "money" ? "hazine yardımı" : "yardımı"} gönderildi; +${res.gain} ilişki${res.halved ? " (30 gün içinde ikinci yardım, etki yarıda)" : ""}.`,
      `${aidAmountText(res)} ${res.type === "money" ? "in treasury aid" : "in aid"} sent; +${res.gain} relations${res.halved ? " (second aid within 30 days, half effect)" : ""}.`,
    ),
    "diplomasi",
  );
  playSfx("success");
  showToast(res.toast);
  syncAchievements();
  render();
  persistGame(false);
}

// FAZ C14 — Tek yuva + dakikalık yedek kayıt.
// Arayüzde yuva seçici yoktur: oyun her zaman birincil yuvaya yazılır ve
// her kayıtta yedek yuva da güncellenir. Eski çoklu yuvalar (2/3/auto)
// açılışta birinciye göç ettirilir.
const SINGLE_SLOT = "1";
const BACKUP_SLOT = "auto";
// Madde-D — kayıt/dosya/kod için üst sınır. Eski 256 bin sınırı, ~20. günden
// sonra oyunun kendi otomatik kaydını bile reddediyordu (60. gün kaydı
// ~320 bin, dışa aktarılan dosya ~500 bin karakter).
const SAVE_INPUT_LIMIT =
  globalThis.YeniUfuklarData.saveCode?.MAX_INPUT_LENGTH ?? 4_000_000;
const LEGACY_SLOTS = ["2", "3", "auto"];
// 0.32.0 — oyuncunun kendi kayıt yuvaları. Süren oyun yine tek yuvaya ("1")
// her dakika yazılır; bu yuvalar ayrı oyunları saklar. Eski 2/3 yuvalarıyla
// karışmasın diye harfle adlandırılır.
const USER_SLOTS = ["a", "b", "c"];
let slotConfirm = null;

// 0.98.0 — Ö35: A/B/C yuvaları sıkıştırılmış kayıt kodunu ("NOVA1:…")
// küçük bir JSON zarfında tutar: { version: 3, kind: "slot-code", savedAt,
// state: { countryId, day, ended }, code }. Zarftaki özet yuva listesini
// kodu açmadan yazar; Electron köprüsü zarfı kayıt gibi kabul eder
// (version + state). 10. yılda yuva ~470 KB'tan kod boyuna (~70 KB) iner.
// Eski açık JSON yuvalar aynen okunur; tarayıcı sıkıştırmayı
// desteklemiyorsa yuvaya eski biçim yazılır.
const SLOT_CODE_KIND = "slot-code";
function isSlotEnvelope(parsed) {
  return (
    parsed?.kind === SLOT_CODE_KIND &&
    globalThis.YeniUfuklarData.saveCode?.isCode?.(parsed.code) === true
  );
}
async function buildSlotPayload() {
  const saveCode = globalThis.YeniUfuklarData.saveCode;
  const json = saveCode?.supported?.() ? buildCodePayload() : null;
  const code = json ? await saveCode.encode(json) : null;
  if (!code) return buildExportPayload(false);
  return JSON.stringify({
    version: 3,
    kind: SLOT_CODE_KIND,
    savedAt: new Date().toISOString(),
    state: {
      countryId: state.countryId,
      day: state.day,
      ended: Boolean(state.ended),
    },
    code,
  });
}
// Zarftaki kodu açar, imzayı denetler, dünya bloklarını açıp bu cihazın
// anahtarıyla yeniden imzalar. Bu cihazda yazılmamış (imzası tutmayan) kod
// null döner; çağıran onu kayıt kodu yolundan (onaylı) açar.
async function slotEnvelopeToSave(parsed) {
  const data = globalThis.YeniUfuklarData;
  const saved = JSON.parse(await data.saveCode.decode(parsed.code));
  if (data.saveIntegrity.verifyDetail?.(saved) !== "ok") return null;
  const body = data.saveCode.isPacked?.(saved)
    ? data.saveCode.unpackWorld(saved)
    : saved;
  if (!data.validateSave(body)) throw new Error("şekil");
  return JSON.stringify(data.saveIntegrity.signPayload(body));
}

// 0.79.0 — boş yuva null; içinde bir şey olan ama okunamayan yuva
// { broken: true } (madde 66): "Boş" görünüp sormadan üstüne yazılıyordu.
function slotMeta(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const s = parsed?.state;
    if (parsed?.kind === SLOT_CODE_KIND && !isSlotEnvelope(parsed))
      return { broken: true };
    if (!s?.countryId || !countryById(s.countryId)) return { broken: true };
    return {
      countryId: s.countryId,
      day: Math.max(1, Number(s.day) || 1),
      ended: Boolean(s.ended),
      savedAt: String(parsed.savedAt || ""),
    };
  } catch {
    return { broken: true };
  }
}

async function renderSlots() {
  const list = document.getElementById("slots-list");
  if (!list) return;
  const rows = [];
  for (const slot of USER_SLOTS) {
    const meta = slotMeta(await readSave(slot));
    const label = tl(
      `Yuva ${slot.toUpperCase()}`,
      `Slot ${slot.toUpperCase()}`,
    );
    let info = tl("Boş", "Empty");
    if (meta?.broken)
      info = tl("Okunamadı: kayıt bozuk", "Unreadable: the save is damaged");
    else if (meta) {
      const c = countryById(meta.countryId);
      const year = Math.floor((meta.day - 1) / 365) + 1;
      const when = meta.savedAt
        ? new Date(meta.savedAt).toLocaleString(
            globalThis.YeniUfuklarData.i18n.getLang?.() === "en"
              ? "en-GB"
              : "tr-TR",
            {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            },
          )
        : "";
      info = `${c?.flag ?? ""} ${c?.shortName ?? meta.countryId} · ${tl("Gün", "Day")} ${meta.day} · ${tl(`${year}. yıl`, `year ${year}`)}${when ? ` · ${when}` : ""}`;
    }
    const saveLabel =
      slotConfirm === `save-${slot}`
        ? tl("Üzerine yaz?", "Overwrite?")
        : tl("Buraya kaydet", "Save here");
    const loadLabel =
      slotConfirm === `load-${slot}`
        ? tl("Süren oyunun yerine geçsin mi?", "Replace the running game?")
        : tl("Yükle", "Load");
    rows.push(
      `<div class="slot-row"><span><strong>${escapeHtml(label)}</strong><small>${escapeHtml(info)}</small></span><span class="slot-actions">${state && !state.ended ? `<button type="button" class="small-action" data-slot-save="${slot}">${escapeHtml(saveLabel)}</button>` : ""}${meta && !meta.broken ? `<button type="button" class="small-action" data-slot-load="${slot}">${escapeHtml(loadLabel)}</button>` : ""}</span></div>`,
    );
  }
  list.innerHTML = rows.join("");
}

async function openSlots() {
  slotConfirm = null;
  const dialog = document.getElementById("slots-dialog");
  if (!dialog) return;
  await renderSlots();
  if (!dialog.open) dialog.showModal();
}

async function saveToSlot(slot) {
  if (!state || state.ended) return;
  const filled = Boolean(slotMeta(await readSave(slot)));
  if (filled && slotConfirm !== `save-${slot}`) {
    slotConfirm = `save-${slot}`;
    return renderSlots();
  }
  slotConfirm = null;
  if (!state) return;
  const payload = await buildSlotPayload();
  if (!payload) return;
  await writeSave(slot, payload);
  showToast(
    tl(
      `Oyun ${trSuffix(`Yuva ${slot.toUpperCase()}`, "dat")} kaydedildi.`,
      `Game saved to slot ${slot.toUpperCase()}.`,
    ),
  );
  await renderSlots();
}

async function loadFromSlot(slot) {
  const raw = await readSave(slot);
  const meta = slotMeta(raw);
  if (!meta || meta.broken) return;
  if (state && !state.ended && slotConfirm !== `load-${slot}`) {
    slotConfirm = `load-${slot}`;
    return renderSlots();
  }
  slotConfirm = null;
  let json = raw;
  try {
    const parsed = JSON.parse(raw);
    if (isSlotEnvelope(parsed)) {
      json = await slotEnvelopeToSave(parsed);
      // Başka cihazdan gelmiş kod: kayıt kodu gibi onayla açılır (karar 3).
      if (json === null) {
        if (await applySaveText(parsed.code, "slot"))
          document.getElementById("slots-dialog")?.close();
        return;
      }
    }
  } catch {
    showToast(globalThis.YeniUfuklarData.i18n.t("save.codeInvalid"), true);
    return;
  }
  const outcome = parseSave(json);
  if (outcome.error) {
    showToast(globalThis.YeniUfuklarData.i18n.t("save.codeInvalid"), true);
    return;
  }
  await writeSave(SINGLE_SLOT, json);
  document.getElementById("slots-dialog")?.close();
  await loadGame({
    text: tl(
      `Yuva ${slot.toUpperCase()} yüklendi.`,
      `Slot ${slot.toUpperCase()} loaded.`,
    ),
  });
}

document.getElementById("slots-list")?.addEventListener("click", (event) => {
  const save = event.target.closest("[data-slot-save]");
  if (save) return void saveToSlot(save.dataset.slotSave);
  const load = event.target.closest("[data-slot-load]");
  if (load) return void loadFromSlot(load.dataset.slotLoad);
});
document.getElementById("slots-button")?.addEventListener("click", () => {
  void openSlots();
});
document
  .getElementById("setup-slots-button")
  ?.addEventListener("click", () => void openSlots());
document.getElementById("slots-close")?.addEventListener("click", () => {
  document.getElementById("slots-dialog")?.close();
});
const AUTO_SAVE_MS = 60_000;

function desktopSaveAvailable() {
  return Boolean(window.yeniUfuklarStorage);
}

async function readSave(slot) {
  if (desktopSaveAvailable()) return window.yeniUfuklarStorage.load(slot);
  return (
    window.localStorage.getItem(`${SAVE_KEY}-slot-${slot}`) ||
    (slot === "1" ? window.localStorage.getItem(SAVE_KEY) : null)
  );
}

async function writeSave(slot, raw) {
  if (desktopSaveAvailable()) {
    const result = await window.yeniUfuklarStorage.save(slot, raw);
    if (!result || !result.ok)
      throw new Error(
        result && result.error ? result.error : "Dosyaya yazılamadı",
      );
    return;
  }
  window.localStorage.setItem(`${SAVE_KEY}-slot-${slot}`, raw);
}

function currentSaveKey() {
  return `${SAVE_KEY}-slot-${SINGLE_SLOT}`;
}

function hasSavedGame() {
  try {
    // Senkron ucuz yoklama (existsSync); içerik doğrulaması yüklemede.
    if (desktopSaveAvailable())
      return window.yeniUfuklarStorage.hasSync(SINGLE_SLOT);
    return Boolean(
      window.localStorage.getItem(`${SAVE_KEY}-slot-${SINGLE_SLOT}`) ||
      // Eski (yuvasız) kayıt anahtarı da birincil sayılır.
      window.localStorage.getItem(SAVE_KEY),
    );
  } catch (error) {
    return false;
  }
}

// 0.38.0 — kayıt boyutu (madde 33): kronik kayıtta iki kez yazılıyordu
// (state.chronicle ve üst düzey chronicle; yüklerken üstteki kullanılır) ve
// dünya ekonomisi ile ordusu 16 basamaklı ondalıklarla saklanıyordu. Kayıt
// ~430 KB'tan yaklaşık yarısına iner.
function compactNumbers(value) {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || Number.isInteger(value)) return value;
    return Math.abs(value) >= 1000
      ? Math.round(value)
      : Math.round(value * 1e4) / 1e4;
  }
  if (Array.isArray(value)) return value.map(compactNumbers);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = compactNumbers(v);
    return out;
  }
  return value;
}
const COMPACT_STATE_KEYS = ["worldEcon", "worldMil"];
function stateForSave(game) {
  const copy = { ...game };
  delete copy.chronicle;
  const world = globalThis.YeniUfuklarData.worldEcon;
  if (copy.worldEcon && world?.compactForSave)
    copy.worldEcon = world.compactForSave(copy.worldEcon);
  for (const key of COMPACT_STATE_KEYS)
    if (copy[key] !== undefined) copy[key] = compactNumbers(copy[key]);
  return copy;
}

function buildSavePayload() {
  globalThis.YeniUfuklarData.sanitizeState(state);
  return JSON.stringify(
    globalThis.YeniUfuklarData.saveIntegrity.signPayload({
      version: 3,
      savedAt: new Date().toISOString(),
      state: stateForSave(state),
      events: globalThis.YeniUfuklarData.sanitizeEventList(events, state.day),
      chronicle: globalThis.YeniUfuklarData.chronicle.sanitize(
        state.chronicle,
        state.day,
      ),
      speed: elements.speed.value,
    }),
  );
}

// Gösterge için saat damgası (dakikalık otomatik kaydın ne zaman
// tazelendiğini görür).
function saveClock() {
  const d = new Date();
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

// Eski çoklu yuvaları (2/3/auto) tek yuvaya göç ettirir. Birincil doluysa
// hiçbir şey yapmaz; yalnız boşsa en güncel eski kaydı birinciye taşır.
async function migrateLegacySaves() {
  try {
    if (await readSave(SINGLE_SLOT)) return;
    let best = null;
    let bestAt = "";
    for (const slot of LEGACY_SLOTS) {
      const raw = await readSave(slot);
      if (!raw) continue;
      let at = "";
      try {
        at = String(JSON.parse(raw).savedAt || "");
      } catch {
        at = "";
      }
      if (at >= bestAt) {
        bestAt = at;
        best = raw;
      }
    }
    if (best) await writeSave(SINGLE_SLOT, best);
  } catch (error) {
    console.error("Kayıt göçü yapılamadı.", error);
  }
}

// FAZ C14 — Her60 saniyede sessiz kayıt (yedekleme). Yalnız oyun
// başlamışsa çalışır; sayfa kapanışı için ayrı pagehide kaydı vardır.
let autoSaveTimer = null;
function startAutoSave() {
  if (autoSaveTimer) return;
  autoSaveTimer = setInterval(() => {
    if (!state) return;
    persistGame(false);
  }, AUTO_SAVE_MS);
}

// 0.67.0 — gün dönümündeki kayıt boşta kalan zamana ertelenir (madde 41).
// Eskiden hesap, çizim ve kayıt tek görevde yapılıyordu; orta sınıf telefonda
// gün dönümü 150–250 ms takılıyordu. Arka arkaya istekler tek kayda iner.
let saveQueued = false;
function queueSave() {
  if (saveQueued) return;
  saveQueued = true;
  const run = () => {
    saveQueued = false;
    persistGame(false);
  };
  if (typeof window.requestIdleCallback === "function")
    window.requestIdleCallback(run, { timeout: 1500 });
  else setTimeout(run, 0);
}

// Bu oturumda son başarıyla yazılan kayıt (yeni oyun ve yüklemede sıfırlanır).
let lastPersistedPayload = null;
async function persistGame(showNotice = true) {
  if (!state) {
    if (showNotice)
      showToast(
        tl("Kaydedilecek bir oyun bulunamadı.", "No game to save."),
        true,
      );
    return false;
  }
  try {
    const payload = buildSavePayload();
    // 0.79.0 — yedek yuva bir kayıt geride (Ö33): birincile bu kayıt,
    // yedeğe bir önceki başarılı kayıt yazılır. Kayıt bozuk üretilirse ikisi
    // birden gitmez; oturumun ilk kaydında ikisi aynıdır.
    const previous = lastPersistedPayload;
    await writeSave(SINGLE_SLOT, payload);
    await writeSave(BACKUP_SLOT, previous || payload);
    lastPersistedPayload = payload;
    saveWarningShown = false;
    elements.loadButton.disabled = false;
    elements.saveIndicator.textContent = `✓ ${tl("GÜN", "DAY")} ${String(state.day).padStart(2, "0")} · ${saveClock()}`;
    if (showNotice) {
      playSfx("success");
      showToast(globalThis.YeniUfuklarData.i18n.t("save.savedHere"));
    }
    return true;
  } catch (error) {
    console.error("Oyun kaydedilemedi.", error);
    elements.saveIndicator.textContent =
      globalThis.YeniUfuklarData.i18n.t("save.errorLabel");
    if (!saveWarningShown || showNotice)
      showToast(globalThis.YeniUfuklarData.i18n.t("save.errorToast"), true);
    saveWarningShown = true;
    return false;
  }
}

// Ham kayıt dizesini çözümler: imza + şema doğrulaması.
function parseSave(raw) {
  if (!raw) return { error: "missing" };
  if (raw.length > SAVE_INPUT_LIMIT) return { error: "size" };
  let saved;
  try {
    saved = JSON.parse(raw);
  } catch (error) {
    console.error("Kayıt okunamadı.", error);
    return { error: "parse" };
  }
  if (!globalThis.YeniUfuklarData.saveIntegrity.verifyPayload(saved))
    return { error: "verify" };
  if (!globalThis.YeniUfuklarData.validateSave(saved))
    return { error: "shape" };
  // 0.79.0 — imzasız v1 kaydı: v1'de olmayan alanlar atılır, çarpan ve
  // araştırma kırpılır; yükleme bunu oyuncuya bildirir (Ö34).
  const legacy = saved.version === 1 && saved.checksum === undefined;
  const clamped = globalThis.YeniUfuklarData.clampLegacyV1?.(saved) === true;
  // v1/v2 kayıtlarını v3'e dönüştür (kronik tohumu dâhil).
  saved = globalThis.YeniUfuklarData.chronicle.migrate(saved);
  return { saved, notice: legacy ? { kind: "legacy", clamped } : null };
}

// 0.77.0 — madde 65: `note` yüklemenin nereden yapıldığını söyler (yuva,
// kod, yedek); "oynat'a bas" ile tek bildirimde birleşir. Eskiden iki
// bildirim üst üste çıkıyor, ikincisi "oynat'a bas"ı örtüyordu.
// 0.79.0 — `notice`: { kind: "legacy" | "untrusted", clamped } ya da
// null. Güvenilmeyen kayıtta rezerv, gelir hesabı kurulduktan sonra V3
// tavanına (365 günlük gelir) indirilir ve oyuncuya bildirilir.
let lastLoadNotice = null;
function applyLoadedGame(saved, notice = null, note = null) {
  const game = saved?.state;
  state = game;
  lastPersistedPayload = null;
  lastLoadNotice = null;
  // Kaldırılan modlar (challenge/story/sandbox/survival) ve modsuz eski
  // kayıtlar sonsuz moda geçer. O modlarda zaferle/gün sınırıyla biten oyun
  // yeniden açılır; yenilgiyle bitmiş oyun (endReason dolu) bitmiş kalır.
  if (!isMode(state.mode)) {
    state.mode = LEGACY_MODE;
    if (state.ended && !state.endReason) state.ended = false;
  }
  delete state.storyCompleted;
  delete state.leadershipDays;
  globalThis.YeniUfuklarData.sanitizeState(state);
  localizeRivals(state.rivals);
  if (!Array.isArray(state.history)) state.history = [];
  if (!Array.isArray(state.achievements)) state.achievements = [];
  // v1/v2 → migrate sırasında doğan kronik (üst alan) state'e taşınır;
  // v3 kayıtlarında zaten state.chronicle vardır.
  state.chronicle = globalThis.YeniUfuklarData.chronicle.sanitize(
    Array.isArray(saved.chronicle) ? saved.chronicle : state.chronicle,
    state.day,
  );
  globalThis.YeniUfuklarData.espionage.normalizeState(state);
  globalThis.YeniUfuklarData.factions.normalizeState(state);
  globalThis.YeniUfuklarData.routes.normalizeState(state);
  globalThis.YeniUfuklarData.crises.normalizeState(state);
  globalThis.YeniUfuklarData.projectRules?.normalizeState?.(state);
  // Eski kayıtta yok: kuyruk kapalı, fazla bilim teknolojiye.
  state.autoResearch = state.autoResearch === true;
  state.scienceUse = scienceUseOf(state);
  globalThis.YeniUfuklarData.theme?.setPalette(state.countryId);
  globalThis.YeniUfuklarData.tutorial.normalizeState(state);
  globalThis.YeniUfuklarData.ministers.normalizeState(state);
  // FAZ C2 — dünya ekonomisi kaydı yoksa statik veriden kur (eski v1/v2/v3
  // kayıtları bozulmadan yüklenir; alan STATE_KEYS'te).
  globalThis.YeniUfuklarData.worldEcon?.ensure(state);
  // Ülke parası kaydı (eski kayıtlarda yoksa başlangıç seviyesinden kurulur)
  globalThis.YeniUfuklarData.currency?.normalizeState(state);
  // 1. aşama — eski kayıtlarda yoksa kurulur (enerji kaydı sanitizeState'te
  // atıldı).
  globalThis.YeniUfuklarData.markets?.normalizeState(state);
  globalThis.YeniUfuklarData.centralBank?.normalizeState(state);
  globalThis.YeniUfuklarData.goods?.normalizeState(state);
  // 2. aşama — mevsim kaydı yoksa kurulur; tarih oyun gününden hesaplanır.
  globalThis.YeniUfuklarData.seasons?.normalizeState(state);
  // 3. aşama — maden kaydı yoksa kurulur (hiçbir yatak işletmede değil).
  globalThis.YeniUfuklarData.mines?.normalizeState(state);
  // 4. aşama — ordu kaydı yoksa kurulur (silah ve paralı asker yok).
  globalThis.YeniUfuklarData.army?.normalizeState(state);
  // 5. aşama — toplum kaydı yoksa kurulur (gerçek nüfus verisiyle).
  globalThis.YeniUfuklarData.society?.normalizeState(state);
  globalThis.YeniUfuklarData.council?.normalizeState(state);
  globalThis.YeniUfuklarData.yearbook?.normalizeState(state);
  globalThis.YeniUfuklarData.ambitions?.normalizeState(state);
  globalThis.YeniUfuklarData.quests?.normalizeState(state);
  globalThis.YeniUfuklarData.summits?.normalizeState(state);
  globalThis.YeniUfuklarData.laws?.normalizeState(state);
  globalThis.YeniUfuklarData.returnDecisions?.normalizeState(state);
  // FAZ C3 — ordu kaydı yoksa kur (eski kayıtlar bozulmadan yüklenir)
  globalThis.YeniUfuklarData.worldMil?.normalizeState(state);
  // FAZ C4 — savaş kaydı yoksa kur (eski kayıtlar bozulmadan yüklenir)
  globalThis.YeniUfuklarData.war?.normalizeState(state);
  // FAZ C6 — diplomasi alanları (ilişki0-100, bayraklar)
  globalThis.YeniUfuklarData.diplomacy?.normalizeState(state);
  // FAZ C7 — din/kültür profili ve görevli havuzu
  globalThis.YeniUfuklarData.faith?.normalizeState(state);
  globalThis.YeniUfuklarData.unrest?.normalizeState(state);
  globalThis.YeniUfuklarData.disaster?.normalizeState(state);
  globalThis.YeniUfuklarData.daily?.normalizeState(state);
  globalThis.YeniUfuklarData.aiGoals?.normalizeState(state);
  globalThis.YeniUfuklarData.news?.normalizeState(state);
  globalThis.YeniUfuklarData.politics?.normalizeState(state);
  globalThis.YeniUfuklarData.stories?.normalizeState(state);
  globalThis.YeniUfuklarData.leaders?.normalizeState(state);
  globalThis.YeniUfuklarData.tradeDeals?.normalizeState(state);
  globalThis.YeniUfuklarData.congress?.normalizeState(state);
  globalThis.YeniUfuklarData.goals?.normalizeState(state);
  // Günlük/haftalık meydan okumalar kaldırıldı; eski kayıttaki alan atılır.
  delete state.challenge;
  // 0.79.0 — "Özel" senaryo da tanınır (madde 83): eskiden listede
  // olmadığı için yüklemede "Yok"a dönüyor, kriz sıklığı ×2 → ×1 oluyordu.
  if (!globalThis.YeniUfuklarData.scenarios.isKnown(state))
    state.scenario = "none";
  if (notice && (notice.kind === "legacy" || notice.kind === "untrusted")) {
    let income;
    let science;
    try {
      const rates = ratesFor(state);
      income = Number(rates.money) || 0;
      science = Number(rates.science) || 0;
    } catch {
      income = 0;
      science = 0;
    }
    const cut = globalThis.YeniUfuklarData.clampUntrustedReserves?.(
      state,
      income,
      science,
    );
    if (notice.clamped || cut) lastLoadNotice = notice.kind;
  }
  if (!fiscalPolicies[state.taxPolicy]) state.taxPolicy = "balanced";
  state.paused = true;
  events = globalThis.YeniUfuklarData.sanitizeEventList(
    saved.events,
    state.day,
  );
  // 0.43.0 — yalnız 1× ve 2×; kaldırılan 3×–64× ile kaydedilen oyun 2×
  // açılır.
  elements.speed.value = globalThis.YeniUfuklarData.config.normalizeSpeed(
    saved.speed,
  );
  elements.difficulty.value = state.difficulty;
  selectedCountryId = state.countryId;
  currentEvent = null;
  currentChoices = [];
  resultShown = false;
  if (elements.eventDialog.open) elements.eventDialog.close();
  if (elements.resultDialog.open) elements.resultDialog.close();
  if (elements.setup.open) elements.setup.close();
  renderEvents();
  render();
  startTicker();
  persistGame(false);
  if (state.ended) showResultScreen();
  // 0.58.0 — kayıtta açık bir olay varsa pencere yeniden açılır.
  const pendingEvent =
    !state.ended && typeof state.pendingEvent === "string"
      ? randomEvents.find((entry) => entry.title.tr === state.pendingEvent)
      : null;
  if (pendingEvent) showEvent(pendingEvent);
  else state.pendingEvent = null;
  if (lastLoadNotice) {
    const i18n = globalThis.YeniUfuklarData.i18n;
    const key =
      lastLoadNotice === "legacy" ? "save.legacyNotice" : "save.clampNotice";
    addEvent("ℹ", i18n.t(`${key}Title`), i18n.t(key), "sistem");
    showToast(i18n.t(key), true);
  } else {
    const i18nLoad = globalThis.YeniUfuklarData.i18n;
    const lead =
      typeof note?.text === "string" && note.text
        ? note.text
        : tl("Kayıt yüklendi.", "Save loaded.");
    showToast(`${lead} ${i18nLoad.t("save.pressPlay")}`, Boolean(note?.error));
  }
  // Dönüşte bekleyen kararlar: ülkenin şu anki durumundan en çok 3 kart;
  // bir kez belirgin pencerede gösterilir (zaman akmaz, yalnız karar bekler).
  // Yalnız oturumun ilk yüklemesinde (oyuna dönüşte) çıkar; oyun içinde
  // menüden yapılan yeniden yüklemeler pencereyi tekrar açmaz.
  if (returnCheckDone) return;
  returnCheckDone = true;
  const fresh = globalThis.YeniUfuklarData.returnDecisions?.build(state) ?? [];
  if (fresh.length && !state.ended) {
    renderDecisions();
    persistGame(false);
    const dialog = document.getElementById("return-dialog");
    if (dialog && !dialog.open) dialog.showModal();
  }
}

// ---- Yasa kartları ve bekleyen kararlar: olaylar ---------------------------
function closeReturnDialog() {
  const dialog = document.getElementById("return-dialog");
  if (dialog?.open) dialog.close();
}
document
  .getElementById("return-close")
  ?.addEventListener("click", closeReturnDialog);
document
  .getElementById("return-later")
  ?.addEventListener("click", closeReturnDialog);

function handleDecisionClick(event) {
  const button = event.target.closest("[data-card][data-choice]");
  if (!button || !state) return;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const outcome = globalThis.YeniUfuklarData.returnDecisions.resolve(
    state,
    button.dataset.card,
    button.dataset.choice,
  );
  if (!outcome.ok) {
    showToast(i18n.t(`decisions.err.${outcome.error}`), true);
    return;
  }
  const { card, choice } = outcome;
  const target = card.target
    ? card.kind === "faction"
      ? i18n.t(`fac.${card.target}`)
      : (countryById(card.target)?.shortName ?? card.target)
    : "";
  addEvent(
    "📌",
    i18n.t(`decisions.${card.kind}.title`).replace("{x}", target),
    i18n.t(`decisions.${card.kind}.${choice.id}`),
    "sistem",
  );
  showToast(i18n.t("decisions.done"));
  if (!state.pendingDecisions.length) closeReturnDialog();
  render();
  persistGame(false);
}
document
  .getElementById("decisions-list")
  ?.addEventListener("click", handleDecisionClick);
// 0.90.0 — Ö31: acil gıda önerisi kartı (Normal).
document
  .getElementById("decisions-list")
  ?.addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-food-offer]");
    if (!button || !state) return;
    const done =
      button.dataset.foodOffer === "accept"
        ? acceptFoodOffer()
        : dismissFoodOffer();
    if (!done) return;
    playSfx("click");
    render();
    persistGame(false);
  });
document
  .getElementById("return-list")
  ?.addEventListener("click", handleDecisionClick);

document.getElementById("laws-list")?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-law][data-option]");
  if (!button || !state) return;
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  const outcome = data.laws.change(
    state,
    button.dataset.law,
    button.dataset.option,
  );
  if (!outcome.ok) {
    showToast(i18n.t(`laws.err.${outcome.error}`), true);
    return;
  }
  const lawName = i18n.t(`laws.${outcome.law.id}`);
  const optionName = i18n.t(`laws.${outcome.law.id}.${outcome.after.id}`);
  addEvent(
    outcome.law.icon,
    i18n.t("laws.changedTitle").replace("{l}", lawName),
    `${optionName} · ${lawEffectText(outcome.after)} · ${formatMoney(-outcome.cost, { signed: true })}`,
    "sistem",
  );
  // 0.81.0 — Ö20: geçiş meclisi tehlikeye atıyorsa bildirim uyarır.
  const view = data.laws.outlook(state);
  const warn = view.supportDropDays ? lawOutlookText(view) : "";
  const toast = i18n
    .t("laws.changedToast")
    .replace("{l}", lawName)
    .replace("{o}", optionName);
  showToast(warn ? `${toast} ${warn}.` : toast, Boolean(warn));
  playSfx("click");
  render();
  persistGame(false);
});

async function loadGame(note = null) {
  resetRecentEvents();
  taxDraft = null;
  openMinistry = null;
  let outcome;
  try {
    outcome = parseSave(await readSave(SINGLE_SLOT));
  } catch (error) {
    console.error("Kayıt okunamadı.", error);
    outcome = { error: "parse" };
  }
  const pending = pendingUntrustedLoad;
  pendingUntrustedLoad = null;
  if (outcome.saved)
    return applyLoadedGame(outcome.saved, outcome.notice ?? pending, note);

  // Birincil yok ya da doğrulanamadı → yedek yuvaya düş.
  let backupOutcome;
  try {
    backupOutcome = parseSave(await readSave(BACKUP_SLOT));
  } catch (error) {
    backupOutcome = { error: "parse" };
  }
  if (backupOutcome.saved) {
    applyLoadedGame(backupOutcome.saved, backupOutcome.notice, {
      text: tl(
        "Kayıt doğrulanamadı veya bozuk; yedek kaydı yükleniyor.",
        "Save could not be verified or is damaged; loading the backup.",
      ),
      error: true,
    });
    return;
  }
  if (outcome.error === "size")
    return showToast(
      tl(
        "Kayıt dosyası güvenli boyut sınırını aşıyor.",
        "The save file is over the safe size limit.",
      ),
      true,
    );
  if (outcome.error === "parse")
    return showToast(
      tl(
        "Kayıt dosyası okunamadı veya bozulmuş.",
        "The save file could not be read or is damaged.",
      ),
      true,
    );
  if (outcome.error === "shape")
    return showToast(
      tl(
        "Kayıt uyumsuz veya bozuk; yeni oyun başlat.",
        "The save is incompatible or damaged; start a new game.",
      ),
      true,
    );
  return showToast(
    tl(
      "Kayıt doğrulanamadı veya bozuk; yeni oyun başlat.",
      "The save could not be verified or is damaged; start a new game.",
    ),
    true,
  );
}

// Madde10 — aynı imzalı yük hem dosya indirme hem de "kayıt kodu" olarak
// kullanılır; sunucuya hiçbir şey gönderilmez.
function exportBody() {
  return {
    version: 3,
    savedAt: new Date().toISOString(),
    state,
    events,
    chronicle: globalThis.YeniUfuklarData.chronicle.sanitize(
      state.chronicle,
      state.day,
    ),
    speed: elements.speed.value,
    telemetry: globalThis.YeniUfuklarData.telemetry?.exportLog(),
  };
}

function buildExportPayload(pretty = true) {
  if (!state) return null;
  return JSON.stringify(
    globalThis.YeniUfuklarData.saveIntegrity.signPayload(exportBody()),
    null,
    pretty ? 2 : undefined,
  );
}

// Madde-D — kayıt kodu için tek satır yük: ondalıklar kısaltılır ve kayıt
// bu hâliyle imzalanır (imza doğrulaması aynen çalışır).
function buildCodePayload() {
  if (!state) return null;
  const saveCode = globalThis.YeniUfuklarData.saveCode;
  const trimmed = saveCode ? saveCode.trimNumbers(exportBody()) : exportBody();
  // 0.31.0: dünya blokları kodda yalnız başlangıçtan farkıyla yazılır.
  const packed = saveCode?.packWorld ? saveCode.packWorld(trimmed) : trimmed;
  // 0.44.0 — kronik kodda iki kez yazılıyordu (kayıtta ve dışında); yükleme
  // dıştakini kullanır. Tanılama günlüğü de kodda gerekmez.
  const body = { ...packed, state: { ...packed.state } };
  if (Array.isArray(body.chronicle)) delete body.state.chronicle;
  delete body.telemetry;
  return JSON.stringify(
    globalThis.YeniUfuklarData.saveIntegrity.signPayload(body),
  );
}

function exportGame() {
  const payload = buildExportPayload();
  if (!payload)
    return showToast(
      tl(
        "Dışa aktarmak için önce oyuna başlamalısın.",
        "Start a game before exporting.",
      ),
      true,
    );
  const url = URL.createObjectURL(
    new Blob([payload], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "nova-kayit.json";
  link.click();
  // 0.93.0 — madde 98: adres hemen geri alınınca bazı web görünümleri
  // indirmeyi başlatamıyordu; biraz sonra geri alınır. Android uygulamasında
  // indirme sessiz kalabilir (kural 6: oyun kodu Tauri'ye özel değişmez),
  // bu yüzden bildirim kayıt koduna da yönlendirir.
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  showToast(globalThis.YeniUfuklarData.i18n.t("save.exported"));
}

// Madde10 — dosya ve yapıştırılan kod aynı doğrulama yolundan geçer.
let pendingForeignSave = null;
// 0.79.0 — onaylanan "unknown" kodun bildirimi loadGame'e taşınır.
let pendingUntrustedLoad = null;
async function applySaveText(raw, origin) {
  const i18n = globalThis.YeniUfuklarData.i18n;
  if (typeof raw !== "string" || !raw.trim()) {
    showToast(i18n.t("save.codeEmpty"), true);
    return false;
  }
  if (raw.length > SAVE_INPUT_LIMIT) {
    showToast(i18n.t("save.codeTooLong"), true);
    return false;
  }
  try {
    // Madde-D — kısa kod ("NOVA1:…") önce açılır; eski JSON kodu/dosya aynen.
    const saveCode = globalThis.YeniUfuklarData.saveCode;
    let json = saveCode ? await saveCode.toJson(raw) : raw;
    let saved = JSON.parse(json);
    const integrity = globalThis.YeniUfuklarData.saveIntegrity;
    // 0.58.0 — başka cihazdan gelen kod: imza bu cihazın anahtarıyla
    // tutmaz. Mehmet'in kararı: onay sorusuyla açılsın (ikinci basış).
    const trust = integrity.verifyDetail?.(saved) ?? "bad";
    if (trust === "bad") {
      showToast(i18n.t("save.codeInvalid"), true);
      return false;
    }
    globalThis.YeniUfuklarData.clampLegacyV1?.(saved);
    // 0.31.0: sıkıştırılmış dünya blokları açılır (imza yukarıda paketli
    // gövdeyle denetlendi; açılan kayıt aşağıda yeniden imzalanır).
    const packed = Boolean(saveCode?.isPacked?.(saved));
    const body = packed ? saveCode.unpackWorld(saved) : saved;
    // 0.79.0 — şekil denetimi onaydan önce (madde 63): açılmayacak bir
    // kod için "bir kez daha bas" denmez.
    if (!globalThis.YeniUfuklarData.validateSave(body)) {
      showToast(i18n.t("save.codeInvalid"), true);
      return false;
    }
    let untrusted = null;
    if (trust === "foreign" || trust === "unknown") {
      const key = `${raw.length}:${raw.slice(0, 40)}:${raw.slice(-40)}`;
      if (
        !pendingForeignSave ||
        pendingForeignSave.key !== key ||
        Date.now() - pendingForeignSave.at > 20000
      ) {
        pendingForeignSave = { key, at: Date.now() };
        showToast(
          i18n.t(trust === "foreign" ? "save.foreignAsk" : "save.unknownAsk"),
          true,
        );
        return false;
      }
      pendingForeignSave = null;
      // 0.79.0 — V3: imzası hiç tutmayan ("unknown") kod oyun içi makul
      // sınırlara kırpılır (çarpan 1–3, araştırma ağaçla tutarlı; rezerv
      // yüklemeden sonra 365 günlük gelire). "foreign" kod tam açılır.
      if (trust === "unknown")
        untrusted = {
          kind: "untrusted",
          clamped: globalThis.YeniUfuklarData.clampUntrusted(body) === true,
        };
    }
    if (packed || trust === "foreign" || trust === "unknown") {
      // Onaylanan ya da açılan kod bu cihazın anahtarıyla yeniden imzalanır.
      saved = integrity.signPayload(body);
      json = JSON.stringify(saved);
    }
    await writeSave(SINGLE_SLOT, json);
    pendingUntrustedLoad = untrusted;
    await loadGame({ text: i18n.t("save.codeLoaded") });
    return true;
  } catch {
    // Kullanıcı kodu/JSON'u bozuksa beklenen durum — yalnız uyarı göster.
    pendingUntrustedLoad = null;
    showToast(i18n.t("save.codeInvalid"), true);
    return false;
  } finally {
    if (origin === "file") elements.importFile.value = "";
  }
}

async function importGame(file) {
  if (!file) return;
  // Erken uyarı: çok büyük dosyayı hiç okuma.
  if (file.size > SAVE_INPUT_LIMIT) {
    showToast(globalThis.YeniUfuklarData.i18n.t("save.codeTooLong"), true);
    elements.importFile.value = "";
    return;
  }
  await applySaveText(await file.text(), "file");
}

// Madde10 — kayıt kodu: kopyala / yapıştır (sunucu yok, yerel imza aynen).
function getSaveCodeArea() {
  return document.getElementById("save-code-area");
}

async function showSaveCode() {
  const i18n = globalThis.YeniUfuklarData.i18n;
  // Madde-D — kod tek satır ve sıkıştırılmış ("NOVA1:…"); tarayıcı
  // sıkıştırmayı desteklemiyorsa eski tek satır JSON verilir.
  const json = buildCodePayload();
  if (!json) return showToast(i18n.t("save.codeNoGame"), true);
  let payload;
  try {
    payload = (await globalThis.YeniUfuklarData.saveCode?.encode(json)) || json;
  } catch {
    payload = json;
  }
  const area = getSaveCodeArea();
  if (area) {
    area.hidden = false;
    area.value = payload;
    area.focus();
    area.select();
    showCopyButton();
  }
  if (
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    navigator.clipboard.writeText(payload).then(
      () => showToast(i18n.t("save.codeCopied")),
      () => showToast(i18n.t("save.codeShown")),
    );
  } else {
    showToast(i18n.t("save.codeShown"));
  }
}

// 0.31.0 — telefonda kayıt paylaşma: kod küçük bir dosya olarak paylaşım
// menüsüne (mesaj, e-posta, AirDrop…) verilir. Dosya paylaşımı yoksa kod
// metin olarak paylaşılır; paylaşım hiç yoksa kod kopyalanır.
async function shareSaveCode() {
  const i18n = globalThis.YeniUfuklarData.i18n;
  const json = buildCodePayload();
  if (!json) return showToast(i18n.t("save.codeNoGame"), true);
  let code;
  try {
    code = (await globalThis.YeniUfuklarData.saveCode?.encode(json)) || json;
  } catch {
    code = json;
  }
  const day = state?.day ?? 0;
  const name = `nova-${state?.countryId ?? "kayit"}-gun${day}.txt`;
  try {
    if (typeof File === "function" && navigator.canShare) {
      const file = new File([code], name, { type: "text/plain" });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "NOVA" });
        return showToast(i18n.t("save.shared"));
      }
    }
    if (typeof navigator.share === "function") {
      await navigator.share({ text: code, title: "NOVA" });
      return showToast(i18n.t("save.shared"));
    }
  } catch (error) {
    // Kullanıcı paylaşımı kapattıysa sessizce dur.
    if (error?.name === "AbortError") return;
  }
  return showSaveCode();
}

async function loadSaveCode() {
  const area = getSaveCodeArea();
  // 0.58.0 — kutu gizliyse önce açılır ("Önce bir kod yapıştır" diyip
  // yapıştıracak yer göstermiyordu).
  if (area?.hidden) {
    area.hidden = false;
    showCopyButton();
    area.focus();
    showToast(globalThis.YeniUfuklarData.i18n.t("save.codePasteHere"));
    return;
  }
  const raw = area ? area.value : "";
  const ok = await applySaveText(raw, "code");
  if (ok && area) area.value = "";
}

document.getElementById("save-code-get")?.addEventListener("click", () => {
  void showSaveCode();
});
document.getElementById("save-code-load")?.addEventListener("click", () => {
  void loadSaveCode();
});
// 0.58.0 — yeni bir cihazda ilk iş: kurulum ekranından koddan yükleme.
document.getElementById("setup-code-load")?.addEventListener("click", () => {
  const area = document.getElementById("setup-code-area");
  void applySaveText(area ? area.value : "", "code").then((ok) => {
    if (ok && area) area.value = "";
  });
});
document.getElementById("save-code-share")?.addEventListener("click", () => {
  void shareSaveCode();
});

// 0.68.0 — B24: kod kutusu açıkken "Kopyala" düğmesi. Tauri kabuğunda
// paylaşım sayfası olmayabilir; pano yoksa eski seç-kopyala yolu denenir.
// 0.69.0 — düğme kutu ilk açıldığında kurulur (kapalıyken sayfaya düğüm
// eklemez).
function showCopyButton() {
  if (document.getElementById("save-code-copy")) return;
  const share = document.getElementById("save-code-share");
  if (!share) return;
  const button = document.createElement("button");
  button.className = "small-action";
  button.id = "save-code-copy";
  button.type = "button";
  button.dataset.i18n = "save.copy";
  button.textContent = globalThis.YeniUfuklarData.i18n.t("save.copy");
  button.addEventListener("click", () => {
    void copySaveCode();
  });
  share.after(button);
}
async function copySaveCode() {
  const i18n = globalThis.YeniUfuklarData.i18n;
  const area = getSaveCodeArea();
  const text = area?.value ?? "";
  // 0.79.0 — boş kutu: oyun sürerken "önce oyuna başla" demez (madde 64).
  if (!text.trim()) return showToast(i18n.t("save.copyEmpty"), true);
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return showToast(i18n.t("save.copyDone"));
    }
  } catch {
    /* pano izni yok: aşağıdaki yol denenir */
  }
  area.focus();
  area.select();
  const ok =
    typeof document.execCommand === "function" && document.execCommand("copy");
  showToast(i18n.t(ok ? "save.copyDone" : "save.copyFail"), !ok);
}

// Denetim P1-1: yenilgi metinleri i18n'den okunur (TR/EN).
// 0.0.0-a26 — Y8: seçim yenilgisi (0.46.0'da kaldırıldı) anahtarı ve
// metni silindi. Seçimle bitmiş eski bir kayıt genel sonuç başlığıyla açılır.
const DEFEAT_KEYS = {
  collapse: "defeat.collapse",
  bankruptcy: "defeat.bankruptcy",
  uprising: "defeat.uprising",
};

function endDefeat(reason) {
  const i18n = globalThis.YeniUfuklarData.i18n;
  const base = DEFEAT_KEYS[reason] ?? reason;
  const title = i18n.t(`${base}.title`);
  const summary = i18n.t(`${base}.summary`);
  state.ended = true;
  state.endReason = reason;
  addEvent("✖", title, summary, "sistem");
  showToast(summary, true);
}

function showResultScreen() {
  if (!state || !state.ended || resultShown || elements.resultDialog.open)
    return;
  resultShown = true;
  // Oyun yalnız yenilgiyle biter (iflas, çöküş, isyan); zafer ekranı yoktur.
  const unlocked = Array.isArray(state.achievements)
    ? state.achievements.length
    : 0;
  const recordOutcome = globalThis.YeniUfuklarData.records.submit({
    day: state.day,
    money: state.money,
    tech: state.tech,
    achievements: unlocked,
  });
  const i18n = globalThis.YeniUfuklarData.i18n;
  const statRow = (labelKey, value) =>
    `<div><span>${escapeHtml(i18n.t(labelKey))}</span><strong>${value}</strong></div>`;
  const base = state.endReason ? (DEFEAT_KEYS[state.endReason] ?? null) : null;
  elements.resultKicker.textContent = i18n.t("result.kickerRecords");
  elements.resultTitle.textContent = base
    ? i18n.t(`${base}.title`)
    : i18n.t("result.title");
  elements.resultSummary.textContent = base ? i18n.t(`${base}.summary`) : "";
  elements.resultStats.innerHTML = `
      ${statRow("result.statDay", String(state.day))}
      ${statRow("result.statMoney", formatMoney(state.money))}
      ${statRow(
        "result.statAchievements",
        `${unlocked}/${achievements.length}`,
      )}
    `;
  // 0.44.0 — ilk oyunda ve 30 günden kısa oyunda "rekor" yazılmaz (8 günlük
  // ilk oyunda dört rekor birden çıkıyordu); rekor yine kaydedilir.
  const firstGame = (recordOutcome.records?.games ?? 1) <= 1;
  if (recordOutcome.improved.length && !firstGame && state.day >= 30) {
    elements.resultStats.insertAdjacentHTML(
      "beforeend",
      // 0.26.0: kaç rekor değil, hangi rekorlar kırıldı ("Yeni kariyer
      // rekoru 4" neyin rekoru olduğunu söylemiyordu).
      `<div><span>🏆 ${escapeHtml(i18n.t("prof.trophy"))}</span><strong>${escapeHtml(
        recordOutcome.improved
          .filter((key) => key !== "bestScore")
          .map((key) => i18n.t(`prof.${key}`))
          .join(" · ") || String(recordOutcome.improved.length),
      )}</strong></div>`,
    );
  }
  renderPostmortem();
  elements.resultDialog.showModal();
  playSfx("error");
}

// 0.38.0 — oyun sonu çözümlemesi (madde 26) ve tekrar izleme (B15): neden
// bittiği, son günlerin istikrar çizgisi, son ağır gelişmeler, yıl yıl
// karne ve dönüm noktaları. Eskiden yalnız "İstikrar sıfıra düştü"
// yazıyordu.
function stabilitySparkline(series) {
  if (!series.length) return "";
  const w = 280;
  const h = 56;
  const first = series[0].day;
  const last = series[series.length - 1].day;
  const span = Math.max(1, last - first);
  const points = series
    .map(
      (p) =>
        `${Math.round(((p.day - first) / span) * w)},${Math.round(h - (p.value / 100) * h)}`,
    )
    .join(" ");
  return `<svg class="result-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${escapeHtml(
    globalThis.YeniUfuklarData.i18n.t("result.stabilityLine"),
  )}"><line x1="0" y1="${h * 0.65}" x2="${w}" y2="${h * 0.65}" class="spark-guide"/><polyline points="${points}" fill="none"/></svg>`;
}

function renderPostmortem() {
  const pm = globalThis.YeniUfuklarData.postmortem;
  const why = document.getElementById("result-why");
  const replay = document.getElementById("result-replay");
  const body = document.getElementById("result-replay-body");
  if (!pm || !why || !replay || !body || !state) return;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const pick = (x) => i18n.pick(x);
  const report = pm.build(state);
  const causes = report.causes.length
    ? `<ul>${report.causes
        .slice(0, 4)
        .map((c) => `<li>${escapeHtml(pick(c.text))}</li>`)
        .join("")}</ul>`
    : `<p>${escapeHtml(i18n.t("result.noCause"))}</p>`;
  const recent = report.recent.length
    ? `<h3>${escapeHtml(i18n.t("result.recent"))}</h3><ul>${report.recent
        .map(
          (e) =>
            `<li><span class="result-day">${escapeHtml(i18n.t("result.statDay"))} ${e.day}</span> ${escapeHtml(e.title)}</li>`,
        )
        .join("")}</ul>`
    : "";
  why.innerHTML = `<h3>${escapeHtml(i18n.t("result.why"))}</h3>${causes}${
    report.series.length > 1
      ? `<p class="result-spark-label">${escapeHtml(i18n.t("result.stabilityLine"))}</p>${stabilitySparkline(report.series)}`
      : ""
  }${recent}`;
  why.hidden = false;
  const pct = (v) =>
    Number.isFinite(v) ? `${v > 0 ? "+" : ""}${Math.round(v * 10) / 10}%` : "—";
  const rows = report.years
    .map(
      (y) =>
        `<tr><td>${y.year}</td><td>${escapeHtml(pct(y.growth))}</td><td>${
          Number.isFinite(y.happiness) ? Math.round(y.happiness) : "—"
        }</td><td>${Number.isFinite(y.overall) ? y.overall : "—"}</td></tr>`,
    )
    .join("");
  const table = rows
    ? `<h3>${escapeHtml(i18n.t("result.years"))}</h3><div class="table-scroll"><table class="result-years"><thead><tr><th>${escapeHtml(
        i18n.t("result.colYear"),
      )}</th><th>${escapeHtml(i18n.t("result.colGrowth"))}</th><th>${escapeHtml(
        i18n.t("result.colHappy"),
      )}</th><th>${escapeHtml(i18n.t("result.colGrade"))}</th></tr></thead><tbody>${rows}</tbody></table></div>`
    : "";
  const turning = report.turning.length
    ? `<h3>${escapeHtml(i18n.t("result.turning"))}</h3><ul>${report.turning
        .map(
          (e) =>
            `<li><span class="result-day">${escapeHtml(i18n.t("result.statDay"))} ${e.day}</span> ${escapeHtml(e.title)}</li>`,
        )
        .join("")}</ul>`
    : "";
  body.innerHTML = table + turning;
  replay.hidden = !(table || turning);
}

// Oyun bittikten sonra pencere kapansa da ekranın üstünde bir şerit kalır:
// sonucu yeniden açar ya da yeni oyun başlatır (eskiden ölü ekranda
// kalınıyordu).
function syncEndedBanner() {
  const banner = document.getElementById("ended-banner");
  if (!banner) return;
  const show = Boolean(state?.ended) && !elements.resultDialog.open;
  if (banner.hidden === show) banner.hidden = !show;
}
document.getElementById("ended-open")?.addEventListener("click", () => {
  if (!state?.ended) return;
  resultShown = false;
  showResultScreen();
  syncEndedBanner();
});
document.getElementById("ended-new")?.addEventListener("click", () => {
  setDialog(true);
});

// FAZ19 — PWA: yeni sürüm indirildiğinde kullanıcıya bilgi ver.
window.addEventListener("yeni-ufuklar:update-ready", () => {
  showToast(globalThis.YeniUfuklarData.i18n.t("pwa.updateReady"));
});

// 0.36.0 — bildirim süzgeci (B16): "Yalnız önemli" seçiliyken sık ve
// önemsiz bildirimler (yatırım üretime başladı, öneri onaylandı, verimlilik
// seviyesi, karar uygulandı…) ekrana çıkmaz; kronikte yine yazar. 3 yılda
// ~980 bildirim çıkıyordu ve önemli uyarılar aralarında kayboluyordu.
const TOAST_FILTER_KEY = "nova-toast-filter";
const MINOR_TOAST = [
  /üretime başladı|started production|came online/i,
  /^Öneri onaylandı|^Proposal approved/i,
  /Verimlilik programı seviye|Efficiency programme (reached )?level/i,
  // 0.44.0 — bütün sürekli araştırmaların "seviye N oldu" bildirimi
  // ("Tarım verimi", "Bilim altyapısı" 10 yılda 50–70'er kez çıkıyordu).
  / seviye \d+ oldu\.$| reached level \d+\.$/i,
  /· karar uygulandı$|· decision applied$/i,
  /^Bakan atandı|^Minister appointed/i,
  /^Büyükelçi atandı|^Ambassador appointed/i,
  /teknolojisi araştırıldı\.?$|research(ed)? complete/i,
  /^Kabine (toplandı|kararı)|^Cabinet (met|decision)/i,
  /ile diplomatik adım tamamlandı|diplomatic step with .* complete/i,
];
function toastFilter() {
  try {
    return window.localStorage.getItem(TOAST_FILTER_KEY) === "all"
      ? "all"
      : "important";
  } catch {
    return "important";
  }
}
function isMinorToast(message) {
  return MINOR_TOAST.some((re) => re.test(String(message ?? "")));
}
function syncToastFilterButton() {
  const button = document.getElementById("toast-filter-button");
  if (!button) return;
  const all = toastFilter() === "all";
  button.textContent = all
    ? tl("Bildirimler: hepsi", "Notifications: all")
    : tl("Bildirimler: önemli", "Notifications: important");
  button.setAttribute("aria-pressed", String(!all));
  button.title = all
    ? tl(
        "Her bildirim ekranda görünür. Basınca yalnız önemliler görünür.",
        "Every notification shows. Press to show only important ones.",
      )
    : tl(
        "Yatırım, öneri ve karar gibi sık bildirimler yalnız kronikte. Basınca hepsi görünür.",
        "Frequent notices (investments, proposals, decisions) stay in the chronicle. Press to show all.",
      );
}
document
  .getElementById("toast-filter-button")
  ?.addEventListener("click", () => {
    try {
      window.localStorage.setItem(
        TOAST_FILTER_KEY,
        toastFilter() === "all" ? "important" : "all",
      );
    } catch {
      /* özel mod: ayar kalıcı olmaz */
    }
    syncToastFilterButton();
  });
syncToastFilterButton();

// 0.51.0 — haftalık özet (B11): "önemli" süzgecinde gizlenen küçük
// bildirimler toplanır, haftada bir tek bildirimde özetlenir ("Bu hafta:
// 4× yatırım üretime başladı · 2× araştırma …"). Ayrıntı kronikte kalır.
const DIGEST_DAYS = 7;
let minorDigest = [];
function digestKey(message) {
  return String(message ?? "")
    .replace(/[\d.,]+/g, "#")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}
function noteMinorToast(message) {
  const key = digestKey(message);
  const found = minorDigest.find((item) => item.key === key);
  if (found) found.count += 1;
  else if (minorDigest.length < 40)
    minorDigest.push({ key, text: String(message), count: 1 });
}
function flushDigest(force = false) {
  if (!state || !minorDigest.length) return null;
  if (!force && state.day % DIGEST_DAYS !== 0) return null;
  const total = minorDigest.reduce((sum, item) => sum + item.count, 0);
  const top = minorDigest
    .slice()
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((item) => {
      const text = item.text.replace(/[.!]+$/, "");
      return item.count > 1 ? `${item.count}× ${text}` : text;
    });
  const shown = top.length;
  const rest = minorDigest.length - shown;
  const text =
    tl("Bu hafta: ", "This week: ") +
    top.join(" · ") +
    (rest > 0 ? tl(` · ${rest} bildirim daha`, ` · ${rest} more`) : "");
  minorDigest = [];
  elements.toast.textContent = text;
  elements.toast.classList.remove("error");
  elements.toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(
    () => elements.toast.classList.remove("show"),
    4200,
  );
  return { text, total };
}

// 0.78.0 — madde 34 / Ö37: pencereler `showModal()` ile üst katmanda
// açıldığı için sayfadaki bildirim pencerenin ve örtüsünün altında kalıyordu
// (teslim onayı, barış ve savaş hataları telefonda görünmüyordu). Açık bir
// pencere varsa bildirim o pencerenin içindeki tek satıra da yazılır. Satır
// yalnız gerektiğinde kurulur, süresi dolunca ya da pencere kapanınca
// kaldırılır (DOM bütçesi).
const DIALOG_TOAST_MS = 8000;
let dialogToastTimer = null;
function topModalDialog() {
  const open = [...document.querySelectorAll("dialog[open]")].filter((d) => {
    try {
      return d.matches(":modal");
    } catch {
      return true;
    }
  });
  return open.at(-1) ?? null;
}
function showPageToast(ms = 2600) {
  elements.toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(
    () => elements.toast.classList.remove("show"),
    ms,
  );
}
function removeDialogToast() {
  window.clearTimeout(dialogToastTimer);
  dialogToastTimer = null;
  document.querySelectorAll(".dialog-toast").forEach((el) => el.remove());
}
function showDialogToast(dialog, message, isError) {
  removeDialogToast();
  const line = document.createElement("p");
  line.className = `dialog-toast${isError ? " error" : ""}`;
  line.setAttribute("role", isError ? "alert" : "status");
  line.textContent = message;
  // Düğmelerin hemen üstüne: alt çubuk yapışkansa satır da onunla görünür.
  const footers = dialog.querySelectorAll(".setup-footer");
  const footer = footers[footers.length - 1];
  if (footer) footer.prepend(line);
  else (dialog.firstElementChild ?? dialog).append(line);
  (footer ?? line).scrollIntoView?.({ block: "nearest" });
  // Pencere satır sürerken kapanırsa bildirim sayfada görünmeye devam eder.
  dialog.addEventListener(
    "close",
    () => {
      if (!line.isConnected) return;
      removeDialogToast();
      if (elements.toast.textContent === message) showPageToast();
    },
    { once: true },
  );
  dialogToastTimer = window.setTimeout(removeDialogToast, DIALOG_TOAST_MS);
  return line;
}

function showToast(message, isError = false) {
  if (!isError && toastFilter() === "important" && isMinorToast(message)) {
    noteMinorToast(message);
    return;
  }
  if (isError) playSfx("error");
  elements.toast.textContent = message;
  elements.toast.classList.toggle("error", isError);
  const dialog = topModalDialog();
  // Pencere açıkken sayfadaki kutu örtünün altında soluk kalırdı; yalnız
  // pencere içindeki satır görünür (metin kutuda da durur).
  if (dialog) {
    window.clearTimeout(toastTimer);
    elements.toast.classList.remove("show");
    showDialogToast(dialog, message, isError);
  } else showPageToast();
}

// FAZ C3 — asker alımı: seçili kol ve sayıya göre maliyet düşülür,
// kuvvet büyür, `state.power` yükselir (war.militaryStrength bunu kullanır).
document
  .getElementById("mil-recruit-form")
  ?.addEventListener("submit", (event) => {
    event.preventDefault();
    const api = globalThis.YeniUfuklarData.worldMil;
    if (!api || !state || state.ended) return;
    const branch = document.getElementById("mil-branch").value;
    const count = Number(document.getElementById("mil-count").value);
    const outcome = api.recruit(state, branch, count);
    // 0.29.0: asker alımı ordunun talebine sayılır.
    if (outcome.ok)
      globalThis.YeniUfuklarData.factions.noteDemand?.(
        state,
        "recruit",
        null,
        Math.floor(count) || 0,
      );
    const dict = globalThis.YeniUfuklarData.i18n;
    const note = document.getElementById("mil-note");
    if (!outcome.ok) {
      if (note) {
        // 0.74.0 — kolun tavanı (gerçek ordunun %130'u) aşılıyorsa kalan yer.
        const fmtInt = (v) =>
          new Intl.NumberFormat(dict.getLang?.() === "en" ? "en-US" : "tr-TR", {
            maximumFractionDigits: 0,
          }).format(Math.max(0, Math.round(Number(v) || 0)));
        note.textContent =
          outcome.error === "no-money"
            ? dict.t("mil.noMoney")
            : outcome.error === "cap"
              ? dict
                  .t("mil.capReached")
                  .replace("{n}", fmtInt(outcome.room))
                  .replace("{cap}", fmtInt(outcome.cap))
              : dict.t("mil.badCount");
        note.className = "mil-note err";
        note.dataset.sticky = "1";
      }
      return;
    }
    const message = dict
      .t("mil.recruited")
      .replace("{n}", String(outcome.count))
      .replace("{total}", String(outcome.active))
      .replace("{cost}", formatMoney(outcome.cost));
    if (note) {
      note.textContent = message;
      note.className = "mil-note ok";
      note.dataset.sticky = "1";
    }
    showToast(message);
    render();
  });

// Maliyet rozetini seçim değişince tazele
["mil-branch", "mil-count"].forEach((id) =>
  document.getElementById(id)?.addEventListener("input", () => {
    const note = document.getElementById("mil-note");
    if (note) {
      delete note.dataset.sticky;
      note.textContent = "";
      note.className = "mil-note";
    }
    renderMilitary();
  }),
);

elements.countryPicker.addEventListener("click", (event) => {
  const button = event.target.closest("[data-country]");
  if (button) chooseCountry(button.dataset.country);
});

document.querySelectorAll(".map-marker").forEach((marker) => {
  marker.addEventListener("click", () => {
    if (state) {
      const country = countryById(marker.dataset.country);
      if (country.id === state.countryId)
        showToast(
          `${country.flag} ${tl("Başkent", "Capital")}: ${country.capital}`,
        );
      else
        showToast(
          `${country.flag} ${country.shortName} — ${tl("rakip ülke", "rival country")}`,
        );
      return;
    }
    chooseCountry(marker.dataset.country);
    if (!elements.setup.open) setDialog(true);
  });
});

document.querySelectorAll(".project-card").forEach((button) => {
  button.addEventListener("click", () => invest(button.dataset.project));
});

elements.startButton.addEventListener("click", startGame);
elements.newGame.addEventListener("click", () => setDialog(true));
elements.dialogClose.addEventListener("click", () => setDialog(false));
// 0.25.0 — oyun başlamadan Esc ile kapatınca boş bir ekran kalıyordu.
elements.setup.addEventListener("cancel", (event) => {
  if (!state) event.preventDefault();
});
elements.saveButton.addEventListener("click", () => {
  if (state) {
    globalThis.YeniUfuklarData.tutorial.advance(state, "save");
    renderTutorial();
  }
  persistGame(true);
});
elements.loadButton.addEventListener("click", () => loadGame());
elements.exportButton.addEventListener("click", exportGame);
elements.importButton.addEventListener("click", () =>
  elements.importFile.click(),
);
elements.importFile.addEventListener("change", () =>
  importGame(elements.importFile.files[0]),
);
elements.eventChoices.addEventListener("click", (event) => {
  const button = event.target.closest("[data-choice]");
  if (button) resolveEvent(Number(button.dataset.choice));
});
// 0.77.0 — madde 19: Esc yalnız bilgi penceresini ("Anladım", "Devam et")
// onaylar; seçimli olay, zirve, kongre ve hikâye kapanır ama kararı
// bekler (üst çubukta rozet, oyun durur).
elements.eventDialog.addEventListener("cancel", (event) => {
  if (!currentEvent) return;
  const only = currentChoices.length === 1 ? currentChoices[0] : null;
  const infoOnly =
    only &&
    typeof only.apply !== "function" &&
    Object.keys(only.effect ?? {}).length === 0;
  if (infoOnly) {
    event.preventDefault();
    resolveEvent(0);
    return;
  }
  state.paused = true;
});
elements.eventDialog.addEventListener("close", () => {
  if (decisionHidden()) state.paused = true;
  renderDecisionBadge();
  if (decisionHidden()) {
    render();
    showToast(i18nApiT("decision.toast"));
  }
});
document
  .getElementById("decision-badge")
  ?.addEventListener("click", () => reopenPendingDecision());
elements.regionList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-region]");
  if (button) selectRegion(button.dataset.region);
});
// 0.31.0 — bölge haritasından seçim (fare ve klavye).
const regionMapBox = document.getElementById("region-map");
regionMapBox?.addEventListener("click", (event) => {
  const zone = event.target.closest("[data-region]");
  if (zone) selectRegion(zone.dataset.region);
});
regionMapBox?.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const zone = event.target.closest("[data-region]");
  if (!zone) return;
  event.preventDefault();
  selectRegion(zone.dataset.region);
});
elements.researchList.addEventListener("click", (event) => {
  const repeat = event.target.closest("[data-repeat]");
  if (repeat) return researchRepeat(repeat.dataset.repeat);
  const button = event.target.closest("[data-research]");
  if (button) research(button.dataset.research);
});
// 0.91.0 — Ö43 araştırma kuyruğu ve Ö29 bilim kurumu seçimi.
elements.researchList.addEventListener("change", (event) => {
  const queue = event.target.closest?.("[data-auto-research]");
  if (queue) return setAutoResearch(Boolean(queue.checked));
  const use = event.target.closest?.("[data-science-use]");
  if (use) setScienceUse(use.value);
});
// 0.91.0 — Ö30: kriz haberindeki "Yeniden kur" düğmesi.
elements.eventList.addEventListener("click", (event) => {
  if (event.target.closest?.("[data-rebuild]")) rebuildAfterCrisis();
});
elements.diplomacyList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-diplomacy]");
  if (button)
    conductDiplomacy(button.dataset.diplomacy, button.dataset.action, {
      tariff: button.dataset.tariff,
    });
});
// 0.64.0 — Mehmet'in 2. kararı: ekonomi politikası meclise gitmez ama her
// değişiklikten sonra 30 gün beklenir. Eskiden her gün bedelsiz
// değiştirilebiliyordu.
const POLICY_COOLDOWN_DAYS = 30;
function policyDaysLeft() {
  if (!state || !Number.isInteger(state.taxPolicyDay)) return 0;
  return Math.max(0, state.taxPolicyDay + POLICY_COOLDOWN_DAYS - state.day);
}
elements.taxPolicy.addEventListener("change", () =>
  changeTaxPolicy(elements.taxPolicy.value),
);
function changeTaxPolicy(value) {
  if (!state || state.ended) {
    elements.taxPolicy.value = state?.taxPolicy ?? "balanced";
    return;
  }
  elements.taxPolicy.value = value;
  const left = policyDaysLeft();
  if (left > 0) {
    elements.taxPolicy.value = state.taxPolicy;
    showToast(
      globalThis.YeniUfuklarData.i18n
        .t("policy.wait")
        .replace("{n}", String(left)),
      true,
    );
    return;
  }
  const next = fiscalPolicies[elements.taxPolicy.value]
    ? elements.taxPolicy.value
    : "balanced";
  if (next === state.taxPolicy) return;
  state.taxPolicy = next;
  state.taxPolicyDay = state.day;
  elements.policyDescription.textContent =
    fiscalPolicies[state.taxPolicy].description;
  addEvent(
    "%",
    tl("Ekonomi politikası değişti", "Economic policy changed"),
    fiscalPolicies[state.taxPolicy].description,
    "ekonomi",
  );
  syncAchievements();
  render();
  persistGame(false);
}

// Madde-B — oyuncu gıda fazlasının ne kadarını satacağını seçer.
function changeExportShare(resource, select) {
  const trade = globalThis.YeniUfuklarData.resourceTrade;
  if (!state || state.ended || !trade) {
    select.value = String(trade ? trade.exportShare(state, resource) : 100);
    return;
  }
  if (!trade.setExportShare(state, resource, Number(select.value))) {
    select.value = String(trade.exportShare(state, resource));
    return;
  }
  const i18n = globalThis.YeniUfuklarData.i18n;
  showToast(
    i18n
      .t("exp.toast")
      .replace("{r}", i18n.t("exp.food"))
      .replace("{v}", String(state.exportShare[resource])),
  );
  render();
  persistGame(false);
}
elements.exportFood?.addEventListener("change", () =>
  changeExportShare("food", elements.exportFood),
);

elements.pauseButton.addEventListener("click", () => {
  if (!state || state.ended) {
    showToast(
      tl("Önce yeni bir oyun başlatmalısın.", "Start a new game first."),
      true,
    );
    return;
  }
  // 0.77.0 — Ö32: bekleyen karar varken oynat düğmesi kararı yeniden açar.
  if (reopenPendingDecision()) return;
  state.paused = !state.paused;
  render();
});

let pendingLoadKey = 0;
function applyShortcut(action) {
  // 0.79.0 — yalnız kısayol adı (madde 75).
  if (!action || typeof action !== "string") return;
  if (action === "toggle-pause") {
    if (!state || state.ended) {
      showToast(
        tl("Önce yeni bir oyun başlatmalısın.", "Start a new game first."),
        true,
      );
      return;
    }
    if (reopenPendingDecision()) return;
    state.paused = !state.paused;
    render();
    return;
  }
  if (action === "help") {
    openShortcutHelp();
    return;
  }
  if (action.startsWith("speed-")) {
    const steps = globalThis.YeniUfuklarData.shortcuts.SPEED_STEPS;
    let nextSpeed = action.slice("speed-".length);
    const at = Math.max(0, steps.indexOf(elements.speed.value));
    if (nextSpeed === "up")
      nextSpeed = steps[Math.min(steps.length - 1, at + 1)];
    if (nextSpeed === "down") nextSpeed = steps[Math.max(0, at - 1)];
    // Yalnızca select'te var olan kademe yazılır (geçersiz değer
    // select.value'ı "" yapar ve ticker'ı durdururdu).
    if (!steps.includes(nextSpeed)) return;
    elements.speed.value = nextSpeed;
    elements.speed.dispatchEvent(new Event("change", { bubbles: true }));
    showToast(
      `${globalThis.YeniUfuklarData.i18n.t("speed.set")} ${elements.speed.value}×`,
    );
    return;
  }
  if (action === "save") {
    persistGame(true);
    return;
  }
  if (action === "load") {
    // 0.58.0 — L kısayolu iki basışla onaylanır (son kayda geri sarar).
    if (!pendingLoadKey || Date.now() - pendingLoadKey > 6000) {
      pendingLoadKey = Date.now();
      showToast(globalThis.YeniUfuklarData.i18n.t("save.loadAsk"), true);
      return;
    }
    pendingLoadKey = 0;
    loadGame();
  }
}

document
  .getElementById("mega-select")
  ?.addEventListener("change", () => syncMegaDetail());

// 0.35.0 — rakipler arası savaşta arabuluculuk ve destek.
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-rw-action]");
  if (!button || !state || state.ended) return;
  const rw = globalThis.YeniUfuklarData.rivalWars;
  const warId = button.dataset.rwWar;
  // Destekten önce bekleyen isteğin sahibi (ihanet bildirimi için).
  const pendingAsk = globalThis.YeniUfuklarData.diplomacy?.allyRequest?.(state);
  const askerId = pendingAsk?.warId === warId ? pendingAsk.countryId : null;
  const res =
    button.dataset.rwAction === "mediate"
      ? withRelationTag("mediation", () => rw.mediate(state, warId))
      : withRelationTag("support", () =>
          rw.support(state, warId, button.dataset.rwSide),
        );
  if (!res.ok) {
    showToast(
      res.error === "money"
        ? tl(
            `Hazine yetmiyor (${formatMoney(res.cost)}).`,
            `Not enough treasury (${formatMoney(res.cost)}).`,
          )
        : res.error === "wait"
          ? tl(
              `Arabuluculuk reddedildi; ${res.days} gün sonra yeniden dene.`,
              `Mediation was turned down; try again in ${res.days} days.`,
            )
          : tl("Bu adım şimdi yapılamıyor.", "This step is not possible now."),
      true,
    );
    return;
  }
  if (button.dataset.rwAction === "mediate" && res.accepted === false) {
    // 0.87.0 — V11: ret bedel almaz, itibar vermez; 30 gün sonra yeniden.
    addEvent(
      "☮",
      res.title,
      tl(
        `Kabul şansı ${formatPercent(Math.round(res.chance * 100))} idi. Para harcanmadı; bu savaşta ${res.days} gün sonra yeniden deneyebilirsin.`,
        `The chance of acceptance was ${formatPercent(Math.round(res.chance * 100))}. Nothing was spent; you can try again in this war in ${res.days} days.`,
      ),
      "diplomasi",
    );
    showToast(res.title, true);
  } else if (button.dataset.rwAction === "mediate") {
    const resented = res.resented
      ? (countryById(res.resented)?.shortName ?? res.resented)
      : null;
    addEvent(
      "☮",
      res.title,
      tl(
        "Arabuluculuğunla savaş bitti; iki ülkeyle de ilişkin ısındı.",
        "Your mediation ended the war; relations with both warmed.",
      ) +
        (resented
          ? tl(
              ` Yardım isteyen müttefikin ${resented} kırgın: ilişki −${globalThis.YeniUfuklarData.diplomacy.ALLY.MEDIATE_COST}, güven −${globalThis.YeniUfuklarData.diplomacy.TRUST.MEDIATE}.`,
              ` Your ally ${resented}, who asked for help, is hurt: relations −${globalThis.YeniUfuklarData.diplomacy.ALLY.MEDIATE_COST}, trust −${globalThis.YeniUfuklarData.diplomacy.TRUST.MEDIATE}.`,
            )
          : ""),
      "diplomasi",
    );
    showToast(res.title);
  } else {
    const name = rw.nameOf(state, button.dataset.rwSide);
    const dip = globalThis.YeniUfuklarData.diplomacy;
    const asker =
      res.settled === "betrayed"
        ? (countryById(askerId)?.shortName ?? null)
        : null;
    addEvent(
      "🤝",
      tl(`${name} destekleniyor`, `Backing ${name}`),
      tl(
        "Desteğin cepheyi itti; öteki tarafla ilişkin soğudu.",
        "Your support pushed the front; relations with the other side cooled.",
      ) +
        (res.settled === "betrayed"
          ? tl(
              ` Yardım isteyen müttefikinin güveni −${dip.TRUST.BETRAY}${asker ? ` (${asker})` : ""}.`,
              ` The ally who asked for help loses trust −${dip.TRUST.BETRAY}${asker ? ` (${asker})` : ""}.`,
            )
          : ""),
      "diplomasi",
    );
    showToast(tl(`${name} destekleniyor`, `Backing ${name}`));
  }
  render();
  persistGame(false);
});

function allyNews() {
  const dip = globalThis.YeniUfuklarData.diplomacy;
  if (!dip?.allianceTick) return;
  const name = (id) => countryById(id)?.shortName ?? id;
  for (const ev of dip.allianceTick(state)) {
    // 0.87.0 — Ö9: güven 30'un altına inince bir kez uyarı.
    if (ev.kind === "trust-low") {
      const title = tl(
        `${name(ev.countryId)} sana güvenmiyor`,
        `${name(ev.countryId)} no longer trusts you`,
      );
      addEvent(
        "⚠",
        title,
        tl(
          `Müttefik güveni ${dip.TRUST.LOW}'un altında. ${ev.days} gün içinde düzelmezse ittifak çözülür. Yardım isteğine destek vermek güveni +${dip.TRUST.HELP} artırır; son kırgınlıktan ${dip.TRUST.GRUDGE_DAYS} gün sonra güven ayda +${dip.TRUST.REGEN_MONTH} kendiliğinden dolar; yüksek gümrük ayda −${Math.abs(globalThis.YeniUfuklarData.tradeDeals?.TARIFFS?.yuksek?.trust ?? 3)} düşürür.`,
          `Ally trust is below ${dip.TRUST.LOW}. If it does not recover within ${ev.days} days, the alliance ends. Backing it when it asks for help adds +${dip.TRUST.HELP} trust; ${dip.TRUST.GRUDGE_DAYS} days after the last grievance trust recovers +${dip.TRUST.REGEN_MONTH} a month on its own; a high tariff takes −${Math.abs(globalThis.YeniUfuklarData.tradeDeals?.TARIFFS?.yuksek?.trust ?? 3)} a month.`,
        ),
        "diplomasi",
      );
      showToast(title, true);
      continue;
    }
    const title = tl(
      `${name(ev.countryId)} ile ittifak çözüldü`,
      `The alliance with ${name(ev.countryId)} has ended`,
    );
    addEvent(
      "💔",
      title,
      ev.cause === "trust"
        ? tl(
            `Güven ${dip.TRUST.LOW_DAYS} gün boyunca ${dip.TRUST.LOW}'un altında kaldı. Pakt sürüyor; güven ${dip.TRUST.ALLY_MIN}'ye dolmadan yeniden ittifak kurulmaz.`,
            `Trust stayed below ${dip.TRUST.LOW} for ${dip.TRUST.LOW_DAYS} days. The pact remains; no new alliance until trust is back to ${dip.TRUST.ALLY_MIN}.`,
          )
        : tl(
            `İlişki ${dip.ALLY.BREAK_DAYS} gün boyunca ${dip.ALLY.BREAK_RELATION}'ın altında kaldı. Pakt sürüyor; ittifak için ilişkiyi yeniden ısıtman gerekir.`,
            `Relations stayed below ${dip.ALLY.BREAK_RELATION} for ${dip.ALLY.BREAK_DAYS} days. The pact remains; warm relations again to renew the alliance.`,
          ),
      "diplomasi",
    );
    showToast(title, true);
  }
  // Cevapsız kalan istek ilişkiyi düşürür: defterde "Ret" satırına yazılır
  // (çözülen ittifaklar ve güven "İttifak" satırında kalır).
  relationTag("alliance");
  const ev = dip.allyRequestTick(state, Math.random);
  relationTag("refusal");
  if (ev?.kind === "asked") {
    const title = tl(
      `Müttefikin ${name(ev.countryId)} yardım istiyor`,
      `Your ally ${name(ev.countryId)} asks for help`,
    );
    addEvent(
      "🆘",
      title,
      tl(
        `${name(ev.request.enemy)} ile savaşta. ${dip.ALLY.ANSWER_DAYS} gün içinde Diplomasi'den cevap ver; reddetmek ya da cevapsız bırakmak ilişkiyi ve müttefik güvenini düşürür.`,
        `It is at war with ${name(ev.request.enemy)}. Answer in Diplomacy within ${dip.ALLY.ANSWER_DAYS} days; refusing or not answering lowers relations and ally trust.`,
      ),
      "diplomasi",
    );
    showToast(title);
  } else if (ev?.kind === "ignored") {
    addEvent(
      "😠",
      tl(
        `${name(ev.countryId)} cevapsız kalan yardım isteğine kırgın`,
        `${name(ev.countryId)} resents its unanswered request`,
      ),
      tl(
        `İlişki −${dip.refuseCost(state, dip.ALLY.IGNORE_COST)}, güven −${dip.refuseCost(state, dip.TRUST.IGNORE)}.`,
        `Relations −${dip.refuseCost(state, dip.ALLY.IGNORE_COST)}, trust −${dip.refuseCost(state, dip.TRUST.IGNORE)}.`,
      ),
      "diplomasi",
    );
  }
}

function answerAllyRequest(help) {
  const dip = globalThis.YeniUfuklarData.diplomacy;
  if (!state || state.ended || !dip?.answerAlly) return;
  const res = dip.answerAlly(state, help);
  const name = countryById(res.countryId)?.shortName ?? res.countryId;
  if (!res.ok) {
    showToast(
      res.error === "money"
        ? tl(
            `Hazine yetmiyor (${formatMoney(res.cost)}).`,
            `Not enough treasury (${formatMoney(res.cost)}).`,
          )
        : tl("Bu adım şimdi yapılamıyor.", "This step is not possible now."),
      true,
    );
    return;
  }
  if (res.help)
    addEvent(
      "🤝",
      tl(`${name} destekleniyor`, `Backing ${name}`),
      tl(
        `Müttefikine yardım ettin (−${formatMoney(res.cost)}); ilişkin ısındı, güveni +${dip.TRUST.HELP}; öteki tarafla soğudu.`,
        `You helped your ally (−${formatMoney(res.cost)}); relations warmed and trust +${dip.TRUST.HELP}; relations with the other side cooled.`,
      ),
      "diplomasi",
    );
  else if (res.neutral) {
    // 0.87.0 — madde 47: iki müttefik birbiriyle savaşırken tarafsızlık.
    const other = countryById(res.enemy)?.shortName ?? res.enemy;
    addEvent(
      "⚖",
      tl(
        `Tarafsız kaldın: ${name} ve ${other}`,
        `You stayed neutral: ${name} and ${other}`,
      ),
      tl(
        `İki müttefikinle de ilişki −${dip.ALLY.NEUTRAL_COST}; güvenleri değişmedi. Bu savaşta yeni istek gelmez.`,
        `Relations −${dip.ALLY.NEUTRAL_COST} with both allies; their trust is unchanged. No more requests in this war.`,
      ),
      "diplomasi",
    );
  } else
    addEvent(
      "✋",
      tl(`Yardım isteği reddedildi: ${name}`, `You turned down ${name}`),
      tl(
        `İlişki −${dip.refuseCost(state, dip.ALLY.REFUSE_COST)}, güven −${dip.refuseCost(state, dip.TRUST.REFUSE)}.`,
        `Relations −${dip.refuseCost(state, dip.ALLY.REFUSE_COST)}, trust −${dip.refuseCost(state, dip.TRUST.REFUSE)}.`,
      ),
      "diplomasi",
    );
  render();
  persistGame(false);
}
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-ally-answer]");
  if (button) answerAllyButton(button.dataset.allyAnswer);
});
// 0.97.0 — Ö17 özel sipariş ve Ö49 ürün sözleşmesi düğmeleri.
document.addEventListener("click", (event) => {
  const order = event.target.closest?.("[data-order-answer]");
  if (order) {
    withRelationTag("trade", () => answerOrder(order.dataset.orderAnswer));
    return;
  }
  const deal = event.target.closest?.("[data-contract-answer]");
  if (deal)
    withRelationTag("trade", () => answerContract(deal.dataset.contractAnswer));
});

function partnerName(id) {
  return countryById(id)?.shortName ?? id;
}
function goodName(id) {
  const D = globalThis.YeniUfuklarData;
  return D.i18n.pick(D.goods.goodById(id)?.name ?? { tr: id, en: id });
}

function answerOrder(kind) {
  const G = globalThis.YeniUfuklarData.goods;
  if (!state || state.ended || !G?.orderOf) return;
  const res = kind === "deliver" ? G.deliverOrder(state) : G.refuseOrder(state);
  if (!res.ok) {
    showToast(
      res.error === "stock"
        ? tl(
            "Stok yetmiyor; ürünü Ekonomi'den alıp teslim edebilirsin.",
            "Not enough stock; you can buy the goods in Economy and deliver.",
          )
        : tl("Bu adım şimdi yapılamıyor.", "This step is not possible now."),
      true,
    );
    return;
  }
  const who = partnerName(res.countryId);
  const what = `${formatNumber(Math.round(res.qty))} ${tl("parti", "lots of")} ${goodName(res.good)}`;
  const title =
    kind === "deliver"
      ? tl(`Sipariş teslim edildi: ${who}`, `Order delivered: ${who}`)
      : tl(`Sipariş reddedildi: ${who}`, `Order refused: ${who}`);
  addEvent(
    kind === "deliver" ? "📦" : "✋",
    title,
    kind === "deliver"
      ? tl(
          `${what} gitti; ödeme ${formatMoney(res.pay)}, ilişki +${G.ORDER.REL_GAIN}.`,
          `${what} shipped; payment ${formatMoney(res.pay)}, relations +${G.ORDER.REL_GAIN}.`,
        )
      : tl(`İlişki −${res.cost}.`, `Relations −${res.cost}.`),
    "diplomasi",
  );
  showToast(title, kind !== "deliver");
  render();
  persistGame(false);
}

function answerContract(kind) {
  const G = globalThis.YeniUfuklarData.goods;
  if (!state || state.ended || !G?.contractOf) return;
  const res =
    kind === "accept"
      ? G.acceptContract(state)
      : kind === "break"
        ? G.breakContract(state)
        : G.declineContract(state);
  if (!res.ok) {
    showToast(
      tl("Bu adım şimdi yapılamıyor.", "This step is not possible now."),
      true,
    );
    return;
  }
  const c = res.contract ?? res;
  const who = partnerName(c.countryId);
  if (kind === "decline") {
    render();
    persistGame(false);
    return;
  }
  const title =
    kind === "accept"
      ? tl(`Sözleşme imzalandı: ${who}`, `Contract signed: ${who}`)
      : tl(`Sözleşme bozuldu: ${who}`, `Contract broken: ${who}`);
  addEvent(
    "📜",
    title,
    kind === "accept"
      ? tl(
          `180 gün, 30 günde bir ${formatNumber(Math.round(c.qty))} parti ${goodName(c.good)} ${c.side === "sell" ? "satış" : "alım"}, parti başı ${formatMoney(c.price)}.`,
          `180 days: ${c.side === "sell" ? "sell" : "buy"} ${formatNumber(Math.round(c.qty))} lots of ${goodName(c.good)} every 30 days at ${formatMoney(c.price)} a lot.`,
        )
      : tl(
          `İlişki −${res.relation}${res.trust && globalThis.YeniUfuklarData.diplomacy?.relationOf?.(state, c.countryId)?.alliance ? `, güven −${res.trust}` : ""}.`,
          `Relations −${res.relation}${res.trust && globalThis.YeniUfuklarData.diplomacy?.relationOf?.(state, c.countryId)?.alliance ? `, trust −${res.trust}` : ""}.`,
        ),
    "diplomasi",
  );
  showToast(title, kind === "break");
  render();
  persistGame(false);
}

// Günlük: siparişin ve sözleşmenin akışı, haberleri.
function partnerTradeNews() {
  const G = globalThis.YeniUfuklarData.goods;
  if (!G?.partnerTick) return;
  for (const ev of G.partnerTick(state, Math.random)) {
    if (ev.kind === "order") {
      const o = ev.order;
      const title = tl(
        `${partnerName(o.countryId)} özel sipariş verdi`,
        `${partnerName(o.countryId)} placed a special order`,
      );
      addEvent(
        "📦",
        title,
        tl(
          `${G.ORDER.DAYS} gün içinde ${formatNumber(Math.round(o.qty))} parti ${goodName(o.good)} istiyor; ödeme ${formatMoney(o.pay)}. Diplomasi'den cevap ver.`,
          `It wants ${formatNumber(Math.round(o.qty))} lots of ${goodName(o.good)} within ${G.ORDER.DAYS} days; payment ${formatMoney(o.pay)}. Answer in Diplomacy.`,
        ),
        "diplomasi",
      );
      showToast(title);
    } else if (ev.kind === "order-lapsed") {
      addEvent(
        "😠",
        tl(
          `Sipariş süresi doldu: ${partnerName(ev.order.countryId)}`,
          `The order lapsed: ${partnerName(ev.order.countryId)}`,
        ),
        tl(`İlişki −${ev.relation}.`, `Relations −${ev.relation}.`),
        "diplomasi",
      );
    } else if (ev.kind === "contract-offer") {
      const o = ev.offer;
      const title = tl(
        `${partnerName(o.countryId)} ürün sözleşmesi öneriyor`,
        `${partnerName(o.countryId)} offers a goods contract`,
      );
      addEvent(
        "📜",
        title,
        tl(
          `180 gün, 30 günde bir ${formatNumber(Math.round(o.qty))} parti ${goodName(o.good)} ${o.side === "sell" ? "satış" : "alım"}. Diplomasi'den kabul et ya da geç.`,
          `180 days: ${o.side === "sell" ? "sell" : "buy"} ${formatNumber(Math.round(o.qty))} lots of ${goodName(o.good)} every 30 days. Accept or pass in Diplomacy.`,
        ),
        "diplomasi",
      );
    } else if (ev.kind === "contract-short") {
      const c = ev.contract;
      addEvent(
        "⚠",
        tl(
          `Eksik teslim: ${partnerName(c.countryId)}`,
          `Short delivery: ${partnerName(c.countryId)}`,
        ),
        tl(
          `Sözleşmenin bu ayki teslimi yapılamadı: ilişki −${ev.relation}${ev.stability ? `, istikrar ${ev.stability} (kıtlık)` : ""}.${ev.broken ? ` İkinci eksik: sözleşme bozuldu, ilişki −${ev.broken.relation}.` : ""}`,
          `This month's delivery could not be made: relations −${ev.relation}${ev.stability ? `, stability ${ev.stability} (shortage)` : ""}.${ev.broken ? ` Second shortfall: the contract is broken, relations −${ev.broken.relation}.` : ""}`,
        ),
        "diplomasi",
      );
      if (ev.broken)
        showToast(
          tl(
            `Sözleşme bozuldu: ${partnerName(c.countryId)}`,
            `Contract broken: ${partnerName(c.countryId)}`,
          ),
          true,
        );
    } else if (ev.kind === "contract-delivery" && ev.completed) {
      addEvent(
        "📜",
        tl(
          `Sözleşme tamamlandı: ${partnerName(ev.contract.countryId)}`,
          `Contract completed: ${partnerName(ev.contract.countryId)}`,
        ),
        tl(`Altı teslimin hepsi yapıldı.`, `All six deliveries were made.`),
        "diplomasi",
      );
    } else if (ev.kind === "contract-ended") {
      addEvent(
        "📜",
        tl(
          `Sözleşme sona erdi: ${partnerName(ev.contract.countryId)}`,
          `Contract ended: ${partnerName(ev.contract.countryId)}`,
        ),
        tl(
          "Ticaret anlaşması bitti ya da aranızda savaş çıktı; bedel yok.",
          "The trade agreement ended or war broke out between you; no cost.",
        ),
        "diplomasi",
      );
    }
  }
}

// 0.87.0 — üç cevap: yardım, tarafsız kal (iki taraf da müttefikse), ret.
// İlişki farkı defterde cevabın kendi satırına yazılır (Ö14).
function answerAllyButton(kind) {
  const answer = kind === "neutral" ? "neutral" : kind === "help";
  const tag =
    answer === "neutral" ? "neutral" : answer ? "allyhelp" : "refusal";
  withRelationTag(tag, () => answerAllyRequest(answer));
}

function announceCoalition(balance) {
  const rw = globalThis.YeniUfuklarData.rivalWars;
  if (balance.kind === "formed") {
    const names = balance.members.map((id) => rw?.nameOf?.(state, id) ?? id);
    const title = tl(
      "Sana karşı koalisyon kuruldu",
      "A coalition formed against you",
    );
    const detail =
      balance.reason === "war"
        ? tl(
            `Savaş açman komşuları birleştirdi: ${names.join(", ")}. İlişkiler soğuyor, ültimatom ihtimali arttı. Koalisyon sürerken yeniden savaş açarsan üyeler savunanın yanına asker yollar ve ürün ticaretini keser.`,
            `Your war united your neighbours: ${names.join(", ")}. Relations are cooling and an ultimatum is more likely. If you start another war while it lasts, members send troops to the defender and cut goods trade.`,
          )
        : tl(
            `Çok güçlendin; ${names.join(", ")} birlikte hareket ediyor. İlişkiler soğuyor, ültimatom ihtimali arttı. Koalisyon sürerken savaş açarsan üyeler savunanın yanına asker yollar ve ürün ticaretini keser.`,
            `You grew very strong; ${names.join(", ")} now act together. Relations are cooling and an ultimatum is more likely. If you start a war while it lasts, members send troops to the defender and cut goods trade.`,
          );
    addEvent("⚖", title, detail, "diplomasi");
    showToast(title, true);
  } else if (balance.kind === "dissolved") {
    const title = tl(
      "Sana karşı koalisyon dağıldı",
      "The coalition against you broke up",
    );
    const why =
      balance.why === "time"
        ? tl(
            "Üyeler birlikte hareket etmekten yoruldu. Bir yıl yeniden kurulmaz.",
            "The members grew tired of acting together. It cannot form again for a year.",
          )
        : balance.why === "members"
          ? tl(
              "Üyelerin çoğu seninle uzlaştı. Bir yıl yeniden kurulmaz.",
              "Most members made peace with you. It cannot form again for a year.",
            )
          : tl(
              "Güç dengesi yeniden kuruldu. Bir yıl yeniden kurulmaz.",
              "The balance of power is back. It cannot form again for a year.",
            );
    addEvent("⚖", title, why, "diplomasi");
    showToast(title);
  } else if (balance.kind === "left") {
    const names = balance.left
      .map((id) => rw?.nameOf?.(state, id) ?? id)
      .join(", ");
    const title = tl(
      `${names} koalisyondan ayrıldı`,
      `${names} left the coalition`,
    );
    addEvent(
      "⚖",
      title,
      tl(
        "Pakt ya da ısınan ilişki üyeyi koalisyondan çıkardı.",
        "A pact or warmer relations took the member out of the coalition.",
      ),
      "diplomasi",
    );
    showToast(title);
  }
}

// 0.35.0 — savaşta kazanılan/kaybedilen toprağın gelire etkisi.
function warSpoilsLine(i18nWar) {
  const pct = Math.round(
    (globalThis.YeniUfuklarData.war.spoilsFactor?.(state) - 1) * 100,
  );
  if (!Number.isFinite(pct) || pct === 0) return i18nWar.t("war.noTroop");
  return pct > 0
    ? i18nWar.t("war.spoils").replace("{p}", String(pct))
    : i18nWar.t("war.spoilsLost").replace("{p}", String(-pct));
}

// 0.33.0 — "?" ile açılan kısayol yardımı.
function openShortcutHelp() {
  let dialog = document.getElementById("shortcut-help");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "shortcut-help";
    dialog.className = "shortcut-help-dialog";
    document.body.append(dialog);
  }
  const rows = [
    [tl("Boşluk", "Space"), tl("Duraklat / sürdür", "Pause / resume")],
    [
      "1 / 2",
      tl(
        "Hız: 1× (1 gün = 1 dakika), 2× (1 gün = 30 saniye)",
        "Speed: 1× (1 day = 1 minute), 2× (1 day = 30 seconds)",
      ),
    ],
    ["+ / −", tl("Hızı artır / azalt", "Speed up / down")],
    [
      "Shift + 1 … 7",
      tl(
        "Sekmeler: Harita, Ekonomi, Devlet, Ordu, Diplomasi, Araştırma, Kayıtlar",
        "Tabs: Map, Economy, State, Army, Diplomacy, Research, Records",
      ),
    ],
    ["S", tl("Kaydet", "Save")],
    ["L", tl("Yükle", "Load")],
    [
      "Esc",
      tl("Menüyü kapat, haritaya dön", "Close the menu, back to the map"),
    ],
    ["?", tl("Bu yardım", "This help")],
  ];
  dialog.innerHTML = `<form method="dialog" class="shortcut-help-shell">
    <h2>${escapeHtml(tl("Klavye kısayolları", "Keyboard shortcuts"))}</h2>
    <dl>${rows.map(([k, v]) => `<dt><kbd>${escapeHtml(k)}</kbd></dt><dd>${escapeHtml(v)}</dd>`).join("")}</dl>
    <button type="submit" class="start-button">${escapeHtml(tl("Kapat", "Close"))}</button>
  </form>`;
  if (!dialog.open) dialog.showModal();
}

// Kısayollar yazı alanlarında (input/textarea/select) ve düzenlenebilir
// metin alanlarında (contenteditable) devre dışıdır. 0.77.0 — madde 33:
// düğme artık sayılmaz. Tıklanan düğmede odak kalınca Boşluk oyunu
// durdurmuyor, aynı düğmeye yeniden basıp para harcatıyordu; S, L, 1, 2,
// +, − de çalışmıyordu.
function isFormFieldTarget(target) {
  if (!target || typeof target.matches !== "function") return false;
  if (target.matches("input, select, textarea")) return true;
  return target.isContentEditable === true;
}

// Boşluk bir düğmede kısayol olarak kullanıldıysa bırakışta (keyup) da
// tarayıcının düğmeye tıklaması engellenir.
let spaceShortcutDown = false;
function handleShortcutKeyup(event) {
  if (!spaceShortcutDown) return;
  if (event.key !== " " && event.key !== "Spacebar") return;
  spaceShortcutDown = false;
  event.preventDefault();
}

function handleShortcut(event) {
  if (isFormFieldTarget(event.target)) return;
  if (document.querySelector("dialog[open]")) return;

  // ESC: açık menüyü kapatır; menü kapalıyken haritaya döner.
  if (event.key === "Escape") {
    if (toolsPanel && !toolsPanel.hidden) {
      setToolsMenuOpen(false);
      toolsButton.focus();
      return;
    }
    if (activeSideTab !== DEFAULT_PANEL_GROUP) {
      event.preventDefault();
      setSideTab(DEFAULT_PANEL_GROUP);
    }
    return;
  }

  // Shift+1…7: yedi ekran grubuna erişim (1 = Harita).
  // event.code kullanılır; böylece klavye düzeninden bağımsızdır ve
  // shortcuts.js içindeki "1"/"2" hız kısayollarıyla çakışmaz.
  if (event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const digit = /^Digit([1-7])$/.exec(event.code || "");
    if (digit) {
      event.preventDefault();
      setSideTab(PANEL_GROUPS[Number(digit[1]) - 1]);
      return;
    }
  }

  const action = resolveShortcut(event);
  if (!action) return;
  event.preventDefault();
  if (event.key === " " || event.key === "Spacebar") spaceShortcutDown = true;
  applyShortcut(action);
}

document.addEventListener("keydown", handleShortcut);
document.addEventListener("keyup", handleShortcutKeyup);
// 0.48.0 — telefon genişliğine geçince (≤700 px) üst çubuk kısa birime,
// geri dönünce uzun birime geçsin; oyun duraklatılmışken de.
if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  const phoneQuery = window.matchMedia("(max-width: 700px)");
  const rerender = () => {
    if (state && typeof render === "function") render();
  };
  if (typeof phoneQuery.addEventListener === "function")
    phoneQuery.addEventListener("change", rerender);
}

// Sayfa kapanırken/tazelenirken son dakika kaydı (en fazla60 sn kayıp).
window.addEventListener("pagehide", () => {
  // Acil senkron yol: invoke sayfa kapanışına yetişmez; imzalı payloadı
  // senkron olarak senkron yola yazar (tarayıcıda localStorage).
  if (!state) return;
  try {
    const payload = buildSavePayload();
    // 0.79.0 — yedek bir kayıt geride (persistGame ile aynı kural).
    const backup = lastPersistedPayload || payload;
    if (desktopSaveAvailable()) {
      window.yeniUfuklarStorage.saveSync(SINGLE_SLOT, payload);
      window.yeniUfuklarStorage.saveSync(BACKUP_SLOT, backup);
    } else {
      window.localStorage.setItem(`${SAVE_KEY}-slot-${SINGLE_SLOT}`, payload);
      window.localStorage.setItem(`${SAVE_KEY}-slot-${BACKUP_SLOT}`, backup);
    }
    lastPersistedPayload = payload;
  } catch {
    // Kapanışta sessiz geç; bir sonraki açılışta son kayıt kullanılır.
  }
});

function updateMuteUI() {
  const on = sfxEnabled();
  elements.muteIcon.textContent = on ? "🔊" : "🔇";
  const muteText = globalThis.YeniUfuklarData.i18n;
  elements.muteButton.setAttribute(
    "aria-label",
    on ? muteText.t("mute.on") : muteText.t("mute.off"),
  );
  elements.muteButton.title = on
    ? tl("Sesi kapat", "Mute sound")
    : tl("Sesi aç", "Unmute sound");
}

elements.muteButton.addEventListener("click", () => {
  const next = !sfxEnabled();
  setSfxEnabled(next);
  updateMuteUI();
  if (next) playSfx("click");
});

function updateMusicUI() {
  const on = isMusicEnabled();
  elements.musicButton.setAttribute("aria-pressed", String(on));
  const musicText = globalThis.YeniUfuklarData.i18n;
  elements.musicButton.setAttribute(
    "aria-label",
    on ? musicText.t("music.on") : musicText.t("music.off"),
  );
  elements.musicButton.title = on
    ? tl("Müziği kapat", "Stop music")
    : tl("Müziği aç", "Play music");
}

elements.musicButton.addEventListener("click", () => {
  setMusicEnabled(!isMusicEnabled());
  updateMusicUI();
  if (isMusicEnabled()) playSfx("click");
});

// Müzik tercihi açıksa ilk etkileşimde başlar (tarayıcı otomatik oynatma kuralı)
window.addEventListener(
  "pointerdown",
  () => {
    if (isMusicEnabled()) startMusic();
  },
  { once: true },
);

elements.resultNewGame.addEventListener("click", () => {
  if (elements.resultDialog.open) elements.resultDialog.close();
  setDialog(true);
});

elements.resultClose.addEventListener("click", () => {
  if (elements.resultDialog.open) elements.resultDialog.close();
  syncEndedBanner();
});
elements.resultDialog.addEventListener("close", () => syncEndedBanner());

// ---- Ekran grupları (7 grup) --------------------------------------------
// Grup anahtarları data-tab / data-group değerleriyle birebir aynıdır.
// Orta alanda her an tam olarak bir grup görünür; harita da kendi grubudur.
// Geçersiz/eksik bir grup istendiğinde güvenli varsayılana (harita) dönülür.
const PANEL_GROUPS = [
  "harita",
  "ekonomi",
  "devlet",
  "ordu",
  "diplomasi",
  "arastirma",
  "kayitlar",
];
// Kayıt dosyasına dokunmadan son açık grubu hatırlar.
const PANEL_UI_KEY = "yeni-ufuklar-ui-panel";
const DEFAULT_PANEL_GROUP = PANEL_GROUPS[0];

function isPanelGroup(tab) {
  return typeof tab === "string" && PANEL_GROUPS.includes(tab);
}

function readSavedPanelGroup() {
  try {
    const stored = window.localStorage.getItem(PANEL_UI_KEY);
    return isPanelGroup(stored) ? stored : null;
  } catch {
    return null;
  }
}

function writeSavedPanelGroup(tab) {
  try {
    window.localStorage.setItem(PANEL_UI_KEY, tab);
  } catch {
    /* özel mod / dolu kota: kalıcılık sessizce atlanır */
  }
}

function setSideTab(tab, options = {}) {
  const { persist = true, focus = false } = options;
  const next = isPanelGroup(tab) ? tab : DEFAULT_PANEL_GROUP;
  activeSideTab = next;

  document.querySelectorAll(".side-tab").forEach((button) => {
    const active = button.dataset.tab === next;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
    button.setAttribute("tabindex", active ? "0" : "-1");
    if (active && focus) button.focus();
  });

  document.querySelectorAll(".stage [data-group]").forEach((panel) => {
    panel.classList.toggle("side-visible", panel.dataset.group === next);
  });
  // 0.25.0 — Devlet'ten çıkınca açık bakanlık satırı kapanır; dönünce açık
  // kalan bakan ve dört aday kartı sekmeyi bir ekran uzatıyordu.
  if (next !== "devlet" && openMinistry) {
    openMinistry = null;
    if (typeof syncMinistryPanel === "function") syncMinistryPanel();
  }
  document.body.dataset.group = next;

  // Kronik, bakanlıklar ve yasalar grup gizliyken boşalır, açılınca çizilir.
  renderChronicle();
  if (state && typeof renderMinistries === "function") renderMinistries();
  if (state && typeof renderLaws === "function") renderLaws();
  if (next === "kayitlar") {
    renderAlerts();
  } else if (next === "ekonomi") {
    if (typeof renderHistory === "function") renderHistory();
  }
  // Ekonomi panelleri yalnız açıkken çizilir; grup değişince güncellenir.
  if (state && typeof renderCentralBank === "function") {
    renderCentralBank();
    renderGoods();
    renderMarkets();
  }
  if (state && typeof renderMines === "function") renderMines();
  if (state && typeof renderArmy === "function") renderArmy();
  if (state && typeof renderSociety === "function") renderSociety();
  if (state && typeof renderAdvisor === "function") renderAdvisor();
  // 0.33.0 — karşılaştırma tablosu, ülke görevi ve zirve satırı da çizilir;
  // eskiden duraklatılmışken sekmeye geçince boş ya da eski kalıyorlardı.
  if (state && typeof renderCompare === "function") renderCompare();
  if (state && typeof renderQuest === "function") renderQuest();
  if (state && typeof renderSummitLine === "function") renderSummitLine();
  // Yıl sonu karnesi Ulusal karnesi panelinde, yalnız Kayıtlar açıkken.
  if (state && typeof renderAchievements === "function") renderAchievements();
  // 0.0.0-a26 — Y9: açık ülke kartının satırları harita gizlenince boşalır,
  // haritaya dönünce yeniden kurulur.
  globalThis.YeniUfuklarData.worldMap?.refreshSelected?.();

  if (persist) writeSavedPanelGroup(next);
}

// 0.92.0 — sekme çubuğu tuşları: oklar bir yana, Home/End uçlara.
function sideTabForKey(key, current) {
  const count = PANEL_GROUPS.length;
  if (key === "Home") return PANEL_GROUPS[0];
  if (key === "End") return PANEL_GROUPS[count - 1];
  const step =
    key === "ArrowDown" || key === "ArrowRight"
      ? 1
      : key === "ArrowUp" || key === "ArrowLeft"
        ? -1
        : 0;
  if (!step) return null;
  const index = PANEL_GROUPS.indexOf(current);
  return PANEL_GROUPS[(index + step + count) % count];
}

document.querySelectorAll(".side-tab").forEach((button) => {
  button.addEventListener("click", () => setSideTab(button.dataset.tab));
  // Ok tuşlarıyla gruplar arasında gezinme (ARIA tablist deseni);
  // 0.92.0 — Home ilk, End son sekmeye gider.
  button.addEventListener("keydown", (event) => {
    const next = sideTabForKey(event.key, activeSideTab);
    if (!next) return;
    event.preventDefault();
    setSideTab(next, { focus: true });
  });
});

// Üst çubuktaki ülke düğmesi: haritayı açar ve kendi ülkenin kartını gösterir.
document.getElementById("country-pill")?.addEventListener("click", () => {
  setSideTab("harita");
  const worldMap = globalThis.YeniUfuklarData?.worldMap;
  const iso = state && worldMap?.playerIsoFor?.(state.countryId);
  if (iso && worldMap?.selectCountry) worldMap.selectCountry(iso);
});

// ---- Haber kartı: Ülkem / Dünya sekmeleri --------------------------------
function setNewsTab(tab) {
  const next = tab === "dunya" ? "dunya" : "ulkem";
  document.querySelectorAll(".news-tab").forEach((button) => {
    const active = button.dataset.news === next;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
    button.setAttribute("tabindex", active ? "0" : "-1");
  });
  document.querySelectorAll(".news-pane").forEach((pane) => {
    pane.hidden = pane.dataset.news !== next;
  });
}

document.querySelectorAll(".news-tab").forEach((button) => {
  button.addEventListener("click", () => setNewsTab(button.dataset.news));
});

// ---- Araçlar menüsü (Madde6) -------------------------------------------
// Düğmelerin kimliği ve olay bağlantıları değişmez; yalnızca görsel olarak
// tek menüde toplanır. Üzerine gelinince/fokuslanınca açılır (erişilebilirlik).
const toolsMenu = document.getElementById("tools-menu");
const toolsButton = document.getElementById("tools-button");
const toolsPanel = document.getElementById("tools-panel");

// 0.52.0 — telefonda (≤600 px) üst çubuk yatay kaydığı için içindeki kutu
// kırpılıyordu. Açılınca kutu <body>'ye taşınıp alt sayfa olur, kapanınca
// yerine döner (düğmelerin olayları kimliğe bağlı, taşımak onları bozmaz).
function toolsSheetMode() {
  return Boolean(window.matchMedia?.("(max-width: 600px)")?.matches);
}

function setToolsMenuOpen(open) {
  if (!toolsPanel || !toolsButton) return;
  const sheet = open && toolsSheetMode();
  if (sheet && toolsPanel.parentElement !== document.body)
    document.body.appendChild(toolsPanel);
  if (!sheet && toolsMenu && toolsPanel.parentElement !== toolsMenu)
    toolsMenu.appendChild(toolsPanel);
  toolsPanel.classList.toggle("tools-sheet", sheet);
  if (open) renderToolsScenario();
  toolsPanel.hidden = !open;
  toolsButton.setAttribute("aria-expanded", String(open));
  if (open && !sheet) keepToolsPanelOnScreen();
  else toolsPanel.style.right = "";
}

// 0.79.0 — Ö54: menüde süren oyunun senaryosu ("Senaryo: Özel (kriz ×2,
// rakip ×1,6)"). Satır yalnız senaryolu oyunda ve menü açılınca kurulur
// (kapalı menüde ya da senaryosuz oyunda sayfaya düğüm eklemez).
function renderToolsScenario() {
  if (!toolsPanel) return;
  const data = globalThis.YeniUfuklarData;
  const info = state ? (data.scenarios.summary?.(state) ?? null) : null;
  let row = document.getElementById("tools-scenario");
  if (!info) {
    row?.remove();
    return;
  }
  if (!row) {
    row = document.createElement("p");
    row.id = "tools-scenario";
    row.className = "tools-scenario";
    toolsPanel.prepend(row);
  }
  const i18n = data.i18n;
  const locale = i18n.getLang?.() === "en" ? "en-GB" : "tr-TR";
  const num = (v) =>
    Number(v).toLocaleString(locale, { maximumFractionDigits: 2 });
  const name =
    info.id === "ozel"
      ? i18n
          .t("scen.menuOzel")
          .replace("{c}", num(info.crisis))
          .replace("{r}", num(info.rivals))
      : i18n.t(`scen.${info.id}`);
  row.textContent = i18n.t("scen.menuRow").replace("{n}", name);
}

// 0.26.0: telefonda Menü düğmesi solda; sağa hizalı kutu ekranın soluna
// taşıyor, Kaydet/Yükle/Yeni oyun görünmüyordu. Kutu ekrana sığacak kadar
// kaydırılır.
function keepToolsPanelOnScreen() {
  toolsPanel.style.right = "";
  const margin = 8;
  const rect = toolsPanel.getBoundingClientRect();
  const viewport = window.innerWidth || document.documentElement.clientWidth;
  let shift = 0;
  if (rect.left < margin) shift = margin - rect.left;
  else if (rect.right > viewport - margin)
    shift = viewport - margin - rect.right;
  if (shift !== 0) toolsPanel.style.right = `${-shift}px`;
}

if (toolsButton && toolsPanel) {
  toolsButton.addEventListener("click", (event) => {
    event.stopPropagation();
    setToolsMenuOpen(toolsPanel.hidden);
  });
  // Not: hover/focus ile açılma bilinçli olarak yoktur — Playwright ve
  // klavye odağı menüyü açar, hemen ardından gelen click onu tekrar kapatırdı.
  document.addEventListener("click", (event) => {
    if (event.target.closest?.("#tools-menu, #tools-panel")) return;
    setToolsMenuOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !toolsPanel.hidden) {
      setToolsMenuOpen(false);
      toolsButton.focus();
    }
  });
}

// 0.93.0 — Ö40: Android geri tuşu açık pencereyi ya da Menü'yü kapatır
// (src/core/back-button.js). Kurulum ekranı oyun başlamadan katman sayılmaz:
// ilk ekranda geri tuşu uygulamadan çıkar.
function openBackLayers() {
  const layers = [];
  if (toolsPanel && !toolsPanel.hidden)
    layers.push({
      kind: "menu",
      dismiss: () => {
        setToolsMenuOpen(false);
        return true;
      },
    });
  for (const dialog of document.querySelectorAll("dialog[open]")) {
    if (dialog === elements.setup && !state) continue;
    let modal;
    try {
      modal = dialog.matches(":modal");
    } catch {
      modal = true;
    }
    if (!modal) continue;
    layers.push({
      kind: dialog.id || "dialog",
      dismiss: () => {
        const cancel = new Event("cancel", { cancelable: true });
        dialog.dispatchEvent(cancel);
        if (cancel.defaultPrevented) return false;
        dialog.close();
        return true;
      },
    });
  }
  return layers;
}
const backButton = globalThis.YeniUfuklarData.backButton?.create({
  win: window,
  getLayers: openBackLayers,
});
if (backButton && typeof MutationObserver === "function") {
  let backSyncQueued = false;
  new MutationObserver(() => {
    if (backSyncQueued) return;
    backSyncQueued = true;
    queueMicrotask(() => {
      backSyncQueued = false;
      backButton.sync();
    });
  }).observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ["open", "hidden"],
  });
  backButton.sync();
}

function syncThemeButton() {
  const prefs = globalThis.YeniUfuklarData.theme.getPrefs();
  const i18n = globalThis.YeniUfuklarData.i18n;
  const key = prefs.theme === "dark" ? "theme.ariaDark" : "theme.ariaLight";
  const label = i18n.t(key);
  if (elements.themeIcon)
    elements.themeIcon.textContent = prefs.theme === "dark" ? "☀" : "🌙";
  if (elements.themeButton) {
    elements.themeButton.setAttribute("aria-label", label);
    elements.themeButton.setAttribute("title", label);
  }
}

elements.themeButton.addEventListener("click", () => {
  globalThis.YeniUfuklarData.theme.toggleTheme();
  syncThemeButton();
  playSfx("click");
});

syncThemeButton();

// 0.64.0 — telefonda öğretici şeridi açılır/kapanır.
elements.tutStrip?.addEventListener("click", () => {
  const open = !elements.tutPanel.classList.contains("is-open");
  elements.tutPanel.classList.toggle("is-open", open);
  elements.tutStrip.setAttribute("aria-expanded", String(open));
});
elements.tutPrimary.addEventListener("click", () => {
  if (!state) return;
  const tut = globalThis.YeniUfuklarData.tutorial;
  const step = tut.STEPS[state.tutorialStep];
  // 0.19.0: ilk adım başlatır; sonrakiler oyuncuyu ilgili sekmeye götürür,
  // son adım doğrudan kaydeder.
  if (step?.trigger === "save") {
    elements.saveButton.click();
    return;
  }
  if (step?.tab) {
    setSideTab(step.tab, { focus: true });
    return;
  }
  tut.advance(state, "start");
  renderTutorial();
});

elements.tutSkip.addEventListener("click", () => {
  if (!state) return;
  globalThis.YeniUfuklarData.tutorial.skip(state);
  renderTutorial();
  showToast(globalThis.YeniUfuklarData.i18n.t("tut.skippedToast"), true);
});

elements.scenarioPicker.addEventListener("click", (event) => {
  const button = event.target.closest("[data-scenario]");
  if (!button) return;
  selectedScenarioId = button.dataset.scenario;
  elements.scenarioPicker.querySelectorAll(".scenario-chip").forEach((chip) => {
    const active = chip === button;
    chip.classList.toggle("active", active);
    chip.setAttribute("aria-pressed", String(active));
  });
  const editor = document.getElementById("scenario-editor");
  if (editor) editor.hidden = selectedScenarioId !== "ozel";
});

// 0.42.0 — senaryo düzenleyici: alanlar, kod üret / kodu uygula.
const CUSTOM_FIELDS = [
  "treasury",
  "stability",
  "food",
  "factions",
  "rivals",
  "crisis",
];
function readCustomScenario() {
  const out = {};
  for (const key of CUSTOM_FIELDS) {
    const input = document.getElementById(`scen-${key}`);
    if (input) out[key] = Number(input.value);
  }
  return globalThis.YeniUfuklarData.scenarios.cleanCustom(out);
}
function writeCustomScenario(params) {
  for (const key of CUSTOM_FIELDS) {
    const input = document.getElementById(`scen-${key}`);
    if (input) input.value = String(params[key]);
    const out = document.getElementById(`scen-${key}-out`);
    if (out) out.textContent = String(params[key]).replace(".", ",");
  }
}
document
  .getElementById("scenario-editor")
  ?.addEventListener("input", (event) => {
    const key = event.target?.id?.replace(/^scen-/, "");
    const out = document.getElementById(`scen-${key}-out`);
    if (out) out.textContent = String(event.target.value).replace(".", ",");
  });
document.getElementById("scen-code-make")?.addEventListener("click", () => {
  const box = document.getElementById("scen-code");
  if (box)
    box.value =
      globalThis.YeniUfuklarData.scenarios.encode(readCustomScenario());
});
document.getElementById("scen-code-use")?.addEventListener("click", () => {
  const box = document.getElementById("scen-code");
  const params = globalThis.YeniUfuklarData.scenarios.decode(box?.value);
  if (!params)
    return showToast(
      tl("Senaryo kodu okunamadı.", "The scenario code could not be read."),
      true,
    );
  writeCustomScenario(params);
  showToast(tl("Senaryo kodu uygulandı.", "Scenario code applied."));
});

function openProfile() {
  renderProfile();
  if (!elements.profileDialog.open) elements.profileDialog.showModal();
}

elements.profileButton.addEventListener("click", openProfile);
// FAZ17 — telemetri: varsayılan kapalı; aç/kapa + günlük indirme.
const telemetryToggleEl = document.getElementById("telemetry-toggle");
telemetryToggleEl?.addEventListener("change", () => {
  const telemetry = globalThis.YeniUfuklarData.telemetry;
  telemetry?.setEnabled(telemetryToggleEl.checked);
  const exportButton = document.getElementById("telemetry-export");
  if (exportButton) exportButton.disabled = !telemetry?.isEnabled();
  if (telemetry?.isEnabled())
    showToast(
      tl(
        "Hata günlüğü açıldı — yalnızca bu cihazda saklanır.",
        "Error log on — kept only on this device.",
      ),
    );
});
document.getElementById("telemetry-export")?.addEventListener("click", () => {
  const telemetry = globalThis.YeniUfuklarData.telemetry;
  if (!telemetry?.isEnabled()) return;
  const payload = JSON.stringify(telemetry.exportLog(), null, 2);
  const url = URL.createObjectURL(
    new Blob([payload], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "nova-hata-gunlugu.json";
  link.click();
  URL.revokeObjectURL(url);
});
elements.profileClose.addEventListener("click", () =>
  elements.profileDialog.close(),
);
elements.profileDone.addEventListener("click", () =>
  elements.profileDialog.close(),
);

elements.kronikType.addEventListener("change", () => {
  chronicleFilter.type = elements.kronikType.value || "all";
  chronicleFilter.limit = CHRONICLE_PAGE;
  renderChronicle();
});
elements.kronikDay.addEventListener("input", () => {
  chronicleFilter.day = elements.kronikDay.value;
  chronicleFilter.limit = CHRONICLE_PAGE;
  renderChronicle();
});
elements.kronikClear.addEventListener("click", () => {
  chronicleFilter = { type: "all", day: "", limit: CHRONICLE_PAGE };
  elements.kronikType.value = "all";
  elements.kronikDay.value = "";
  renderChronicle();
});
elements.kronikMore?.addEventListener("click", () => {
  chronicleFilter.limit =
    (Number(chronicleFilter.limit) || CHRONICLE_PAGE) + CHRONICLE_PAGE;
  renderChronicle();
});

elements.alertsMutes.addEventListener("change", (event) => {
  const box = event.target;
  if (!(box instanceof HTMLInputElement) || !box.dataset.alertType) return;
  globalThis.YeniUfuklarData.alerts.setMuted(
    box.dataset.alertType,
    box.checked,
  );
  renderAlerts();
});
elements.alertsClear.addEventListener("click", () => {
  globalThis.YeniUfuklarData.alerts.clearHistory();
  renderAlerts();
});

// ---- FAZ C7 — din görevlisi dinleyicileri ---------------------------------
document
  .getElementById("envoy-confirm")
  ?.addEventListener("click", confirmEnvoy);
document.getElementById("envoy-cancel")?.addEventListener("click", closeEnvoy);
document.getElementById("envoy-close")?.addEventListener("click", closeEnvoy);

// ---- FAZ C8 — isyan dialogu dinleyicileri --------------------------------
document
  .getElementById("unrest-dismiss")
  ?.addEventListener("click", closeUnrest);
document.getElementById("unrest-close")?.addEventListener("click", closeUnrest);
// Üst çubuktaki kırmızı uyarı: isyan varsa çözüm penceresi, yoksa Devlet
// grubu (istikrar ve hazine kararları orada).
document.getElementById("danger-badge")?.addEventListener("click", () => {
  if (state?.unrest?.active) {
    openUnrest();
    return;
  }
  setSideTab("devlet", { focus: false });
});
document.getElementById("unrest-solutions")?.addEventListener("change", () => {
  document.getElementById("unrest-note")?.classList.remove("err");
});
document
  .getElementById("unrest-confirm")
  ?.addEventListener("click", resolveUnrest);
document.getElementById("unrest-body")?.addEventListener("click", (event) => {
  const btn = event.target.closest('[data-action="unrest-open"]');
  if (btn) openUnrest();
});

// ---- FAZ C9 — afet dialogu dinleyicileri ---------------------------------
document
  .getElementById("disaster-dismiss")
  ?.addEventListener("click", closeDisaster);
document
  .getElementById("disaster-close")
  ?.addEventListener("click", closeDisaster);
document
  .getElementById("disaster-aid")
  ?.addEventListener("click", sendDisasterAid);
document.getElementById("disaster-body")?.addEventListener("click", (event) => {
  const btn = event.target.closest('[data-action="disaster-open"]');
  if (btn) openDisaster();
});

// ---- FAZ C6 — yardım dialogu dinleyicileri -------------------------------
document.getElementById("aid-confirm")?.addEventListener("click", confirmAid);
document.getElementById("aid-form")?.addEventListener("change", () => {
  document.getElementById("aid-note")?.classList.remove("err");
  refreshAid();
});
document.getElementById("aid-cancel")?.addEventListener("click", closeAid);
document.getElementById("aid-close")?.addEventListener("click", closeAid);

// ---- FAZ C4 — savaş/barış dinleyicileri ---------------------------------
document
  .getElementById("war-intel-confirm")
  ?.addEventListener("click", confirmDeclareWar);
document
  .getElementById("war-intel-cancel")
  ?.addEventListener("click", closeWarIntel);
document
  .getElementById("war-intel-close")
  ?.addEventListener("click", closeWarIntel);
document
  .getElementById("peace-confirm")
  ?.addEventListener("click", confirmPeace);
document
  .getElementById("peace-surrender")
  ?.addEventListener("click", confirmSurrender);
document.getElementById("peace-close")?.addEventListener("click", closePeace);
// Cephe paneli: Barış / Teslim düğmeleri (olay delegation)
document.getElementById("war-list")?.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-war-action]");
  if (!btn) return;
  const warId = btn.dataset.warId;
  // 0.45.0 — B1: seferberlik ve tahkimat.
  if (
    btn.dataset.warAction === "mobilize" ||
    btn.dataset.warAction === "fortify"
  ) {
    const warApi = globalThis.YeniUfuklarData.war;
    const i18n = globalThis.YeniUfuklarData.i18n;
    const mob = btn.dataset.warAction === "mobilize";
    const res = mob
      ? warApi?.mobilize?.(state, warId)
      : warApi?.fortify?.(state, warId);
    if (!res?.ok) {
      showToast(
        i18n.t(
          res?.error === "no-reserve" ? "war.noReserve" : "war.noMoneyAction",
        ),
        true,
      );
      return;
    }
    const text = mob
      ? i18n.t("war.mobilizeDone").replace("{n}", formatNumber(res.troops))
      : i18n.t("war.fortifyDone");
    addEvent(mob ? "📯" : "🛡", text, "", "savas");
    showToast(text);
    render();
    persistGame(false);
    return;
  }
  // 0.97.0 — Ö4: haftalık duruş.
  if (btn.dataset.warAction?.startsWith("stance-")) {
    const warApi = globalThis.YeniUfuklarData.war;
    const i18n = globalThis.YeniUfuklarData.i18n;
    const stance = btn.dataset.warAction.slice(7);
    const res = warApi?.setStance?.(state, warId, stance);
    if (!res?.ok) {
      if (res?.error === "wait")
        showToast(
          i18n.t("war.stanceWait").replace("{n}", String(res.days)),
          true,
        );
      return;
    }
    const text = i18n
      .t("war.stanceDone")
      .replace("{s}", i18n.t(`war.stance.${stance}`));
    addEvent("⚔", text, i18n.t(`war.stanceNote.${stance}`), "savas", {
      chronicle: false,
    });
    showToast(text);
    render();
    persistGame(false);
    return;
  }
  if (btn.dataset.warAction === "peace") openPeace(warId);
  else if (btn.dataset.warAction === "surrender") {
    surrenderWar(warId);
  } else if (btn.dataset.warAction?.startsWith("offer-")) {
    answerWarOffer(warId, btn.dataset.warAction.slice(6));
  }
});

elements.spyCounterBuy.addEventListener("click", () => buyCounterIntel());
function buyCounterIntel() {
  if (!state) return;
  const outcome = globalThis.YeniUfuklarData.espionage.buyCounter(state);
  showToast(outcome.toast ?? outcome.error, !outcome.ok);
  if (!outcome.ok) return;
  // 0.79.0 — karşı istihbaratın olay satırı ve kaydı (madde 95).
  addEvent(
    "🛡",
    globalThis.YeniUfuklarData.i18n.t("spy.counterTitle"),
    outcome.toast,
    "casusluk",
  );
  render();
  persistGame(false);
}

// FAZ B1 — vergi paneli: taslağı uygula / sıfırla.
elements.taxApply.addEventListener("click", () => {
  if (!state) return;
  const taxes = globalThis.YeniUfuklarData.taxes;
  const outcome = taxes.apply(state, taxDraft ?? state.taxRates);
  showToast(outcome.toast ?? outcome.error, !outcome.ok);
  if (outcome.ok) {
    taxDraft = { ...state.taxRates };
    addEvent(
      "%",
      tl("Vergi politikası değişti", "Tax policy changed"),
      tl(
        `${outcome.changes.length} oran güncellendi (günlük ${outcome.dailyDelta >= 0 ? "+" : ""}${outcome.dailyDelta} gelir).`,
        `${outcome.changes.length} rates updated (daily income ${outcome.dailyDelta >= 0 ? "+" : ""}${outcome.dailyDelta}).`,
      ),
      "ekonomi",
    );
    render();
  }
});

elements.taxReset.addEventListener("click", () => {
  if (!state) return;
  taxDraft = { ...globalThis.YeniUfuklarData.taxes.defaultRates() };
  syncTaxPanel();
  showToast(globalThis.YeniUfuklarData.i18n.t("taxrate.resetDone"));
});

// FAZ B3 — bakanlık paneli: satırı aç/kapat, adayı ata, bakanı al.
elements.ministryList?.addEventListener("click", (event) => {
  if (!state) return;
  const ministers = globalThis.YeniUfuklarData.ministers;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const actionEl = event.target.closest("[data-action]");
  if (!actionEl) return;
  const row = actionEl.closest(".ministry-row");
  const ministryId = row?.dataset.ministry;
  const action = actionEl.dataset.action;

  if (action === "toggle" && ministryId) {
    openMinistry = openMinistry === ministryId ? null : ministryId;
    syncMinistryPanel();
    return;
  }
  if (!ministryId) return;

  if (action === "appoint") {
    const card = actionEl.closest("[data-candidate]");
    const candidateId = card?.dataset.candidate;
    if (!candidateId) return;
    const outcome = ministers.appoint(state, ministryId, candidateId);
    if (!outcome.ok) {
      showToast(outcome.toast ?? i18n.t(outcome.error ?? ""), true);
      return;
    }
    // Tek bakan sistemi: atama, bakanlığın bağlı olduğu hizbi memnun eder.
    // 0.73.0 — bakanlık başına 60 günde bir; dolmadıysa kaç gün kaldığı
    // bildirimde yazar.
    const factions = globalThis.YeniUfuklarData.factions;
    const faction = factions.applyAppointment(state, ministryId);
    const wait = faction ? 0 : factions.appointmentWait(state, ministryId);
    const waitText = wait
      ? i18n.t("ministry.factionWait").replace("{d}", String(wait))
      : "";
    showToast(waitText ? `${outcome.toast} ${waitText}.` : outcome.toast);
    addEvent(
      "\u{1f3db}\ufe0f",
      i18n.t("ministry.appoint"),
      `${outcome.name} — ${i18n.t(`ministry.${ministryId}`)}${faction ? ` · ${i18n.t(`fac.${faction}`)} +${factions.APPOINT_GAIN}` : waitText ? ` · ${waitText}` : ""}`,
      "sistem",
    );
    render();
    return;
  }

  if (action === "dismiss") {
    const outcome = ministers.dismiss(state, ministryId);
    showToast(outcome.toast ?? i18n.t(outcome.error ?? ""), !outcome.ok);
    if (outcome.ok) {
      addEvent(
        "\u{1f3db}\ufe0f",
        i18n.t("ministry.dismiss"),
        `${outcome.name} — ${i18n.t(`ministry.${ministryId}`)}`,
        "sistem",
      );
      render();
    }
  }
});

// FAZ B3 — bekleyen öneriyi onayla / reddet.
elements.proposalList?.addEventListener("click", (event) => {
  if (!state) return;
  const ministers = globalThis.YeniUfuklarData.ministers;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const card = button.closest("[data-proposal]");
  const proposalId = card?.dataset.proposal;
  if (!proposalId) return;

  // 0.21.0 — hazinenin yarısından fazlasını harcayan öneri iki adımda
  // onaylanır: ilk tık uyarır, ikinci tık onaylar.
  if (button.dataset.action === "approve" && button.dataset.confirm !== "1") {
    const pendingOne = ministers
      .pendingProposals(state)
      .find((entry) => entry.id === proposalId);
    const money = Number(state.money) || 0;
    const cost = Number(pendingOne?.cost) || 0;
    if (cost > 0 && money >= cost && cost > money * 0.5) {
      const share = String(Math.round((cost / money) * 100));
      button.dataset.confirm = "1";
      button.textContent = i18n.fixSuffixes(
        i18n.t("proposal.confirm").replace("{p}", share),
      );
      showToast(
        i18n.fixSuffixes(i18n.t("proposal.confirmToast").replace("{p}", share)),
        true,
      );
      return;
    }
  }
  const bank = globalThis.YeniUfuklarData.centralBank;
  const outcome =
    button.dataset.action === "approve"
      ? bank
        ? bank.track(state, "oneri", () =>
            ministers.approveProposal(state, proposalId),
          )
        : ministers.approveProposal(state, proposalId)
      : ministers.rejectProposal(state, proposalId);

  if (!outcome.ok && outcome.error === "money") {
    const proposal = ministers
      .pendingProposals(state)
      .find((entry) => entry.id === proposalId);
    showToast(
      i18n
        .t("proposal.errMoney")
        .replace("{n}", formatMoney(proposal?.cost ?? 0)),
      true,
    );
    return;
  }
  showToast(outcome.toast ?? i18n.t(outcome.error ?? ""), !outcome.ok);
  if (outcome.ok) {
    const ministryName = i18n.t(`ministry.${outcome.proposal.ministryId}`);
    const titleKey =
      outcome.proposal.status === "approved"
        ? "proposal.approved"
        : "proposal.rejected";
    addEvent(
      "\u{1f4cb}",
      i18n.t(titleKey),
      `${ministryName} — ${i18n
        .t(`proposal.title.${outcome.proposal.kind}`)
        .replace("{n}", ministryName)}`,
      "sistem",
    );
    render();
  }
});

elements.routesList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-route-action]");
  if (!button || !state) return;
  const countryId = button.dataset.route;
  const routeAction = button.dataset.routeAction;
  const routesApi = globalThis.YeniUfuklarData.routes;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const name = countryById(countryId)?.shortName ?? countryId;
  if (routeAction === "cut") {
    const outcome = routesApi.cut(state, countryId);
    if (outcome.ok) {
      addEvent(
        "⇄",
        i18n.t("route.cutTitle"),
        i18n.t("route.cutDetail").replace("{n}", name),
        "ekonomi",
      );
      showToast(i18n.t("route.cutToast"), true);
    } else showToast(i18n.t("route.errNone"), true);
  } else if (routeAction === "open") {
    const outcome = routesApi.open(state, countryId);
    showToast(
      outcome.ok ? i18n.t("route.openToast") : outcome.error,
      !outcome.ok,
    );
    if (outcome.ok)
      addEvent(
        "⇄",
        i18n.t("route.openTitle"),
        i18n.t("route.openDetail").replace("{n}", name),
        "ekonomi",
      );
  } else if (routeAction === "protect") {
    const outcome = routesApi.protect(state, countryId);
    showToast(outcome.ok ? outcome.toast : outcome.error, !outcome.ok);
    if (outcome.ok)
      addEvent(
        "🛡",
        i18n.t("route.protectTitle"),
        i18n.t("route.protectDetail").replace("{n}", name),
        "ekonomi",
      );
  }
  render();
});

// Mod seçimi kaldırıldı: eski sürümün sakladığı mod tercihini sil.
try {
  localStorage.removeItem("yeni-ufuklar-mode");
} catch (_) {
  /* depolama kapalıysa yoksay */
}

// 0.24.0 — sadeleştirme: kartlardaki uzun sabit açıklamalar "Nasıl çalışır?"
// düğmesinin arkasına alınır; kart ilk bakışta yalnız sayıları ve düğmeleri
// gösterir. Canlı bilgi satırları (aria-live) olduğu gibi kalır.
function setupHelpToggles() {
  const t = globalThis.YeniUfuklarData.i18n.t;
  const selector =
    ".stage :is(.panel-intro, .bank-note)[data-i18n]:not([aria-live])";
  document.querySelectorAll(selector).forEach((text, index) => {
    if (text.dataset.helpReady) return;
    if ((text.textContent || "").trim().length < 60) return;
    text.dataset.helpReady = "1";
    text.classList.add("help-text");
    if (!text.id) text.id = `help-text-${index}`;
    text.hidden = true;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "help-toggle";
    button.dataset.i18n = "ui.howItWorks";
    button.textContent = t("ui.howItWorks");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", text.id);
    button.addEventListener("click", () => {
      const open = text.hidden;
      text.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
    });
    text.before(button);
  });
}

setupHelpToggles();
renderCountryPicker();
renderEvents();
render();
updateMuteUI();
updateMusicUI();
// Son açık panel grubunu geri yükle; geçersiz/artık olmayan grup
// setSideTab içinde güvenli varsayılana döner.
setSideTab(readSavedPanelGroup() || DEFAULT_PANEL_GROUP);
startAutoSave();
const savedGameAvailable = hasSavedGame();
elements.loadButton.disabled = !savedGameAvailable;
elements.saveButton.disabled = true;
// 0.26.0: kayıt varsa açılışta kendiliğinden yüklenir (eskiden boş bir
// harita kalıyor, oyun ancak Menü → Yükle ile geliyordu). Yükleme olmazsa
// ülke seçimi açılır.
function resumeSavedGameOnStart() {
  return loadGame()
    .catch(() => {})
    .then(() => {
      if (!state) setDialog(true);
    });
}
if (savedGameAvailable) void resumeSavedGameOnStart();
else setDialog(true);
// Göç asenkron tamamlandığında yükleme düğmesi ve kurulum ekranı yeniden
// değerlendirilir. Aksi halde hasSavedGame() göçten önce çalışır: eski yuva
// (slot-2/3/auto) kaydı olan kullanıcı kaydını yükleyemez ve kurulum ekranı
// yeni oyun açar.
void migrateLegacySaves().then(() => {
  if (!hasSavedGame()) return;
  elements.loadButton.disabled = false;
  if (!state && elements.setup.open) {
    setDialog(false);
    void resumeSavedGameOnStart();
  }
});

// ---- 1. aşama: merkez bankası ve ürün ticareti -----------------------------
function economyToast(key, replacements = {}, isError = false) {
  let text = globalThis.YeniUfuklarData.i18n.t(key);
  for (const [k, v] of Object.entries(replacements))
    text = text.replace(`{${k}}`, v);
  showToast(text, isError);
}

// 0.98.0 — Ö22: para basma iki basış ister. İlk basış önce/sonra
// tablosunu açar ve düğme "Basımı onayla" olur; ikinci basış basar. Tutar
// değişince ya da başka bir oyun açılınca onay düşer.
let printConfirm = null;
function printConfirmFor(amount) {
  return Boolean(
    printConfirm &&
    printConfirm.state === state &&
    printConfirm.amount === Number(amount),
  );
}
document.getElementById("bank-print-amount")?.addEventListener("change", () => {
  printConfirm = null;
  render();
});
document.getElementById("bank-print-button")?.addEventListener("click", () => {
  const bank = globalThis.YeniUfuklarData.centralBank;
  if (!bank || !state || state.ended) return;
  const amount = Number(document.getElementById("bank-print-amount").value);
  // 0.75.0 — "Hepsi/%50/30 günlük gelir" yalnız rezerv içindir.
  if (!bank.PRINT_STEPS.includes(amount))
    return economyToast("bank.printStepsOnly", {}, true);
  if (!printConfirmFor(amount)) {
    printConfirm = { state, amount };
    playSfx("click");
    render();
    return;
  }
  printConfirm = null;
  const result = bank.print(state, amount);
  if (!result.ok) return economyToast("bank.printFail", {}, true);
  const i18n = globalThis.YeniUfuklarData.i18n;
  addEvent(
    "⌂",
    i18n.t("bank.printedTitle").replace("{m}", formatMoney(result.units)),
    i18n
      .t("bank.printedDetail")
      .replace("{i}", formatPercent(Math.round(result.inflationRise * 10) / 10))
      .replace(
        "{d}",
        formatPercent(Math.round(result.depreciation * 1000) / 10),
      ),
    "ekonomi",
  );
  economyToast("bank.printedToast", { m: formatMoney(result.units) });
  playSfx("click");
  render();
  persistGame(false);
});

// 0.82.0 — Ö21: faiz kararı (meclisten geçmez, 30 günde bir).
document
  .getElementById("bank-rate")
  ?.addEventListener("change", () => render());
document.getElementById("bank-rate-button")?.addEventListener("click", () => {
  const bank = globalThis.YeniUfuklarData.centralBank;
  if (!bank?.setRate || !state || state.ended) return;
  const select = document.getElementById("bank-rate");
  const result = bank.setRate(state, Number(select?.value));
  if (!result.ok) {
    if (result.error === "wait")
      return economyToast("bank.rateWait", { n: String(result.wait) }, true);
    if (result.error === "same") return economyToast("bank.rateSame", {}, true);
    return;
  }
  const i18n = globalThis.YeniUfuklarData.i18n;
  const text = i18n
    .t("bank.rateSet")
    .replace("{r}", String(result.rate))
    .replace("{i}", String(result.rate * bank.RATE_INFLATION))
    .replace("{g}", String(Math.round(result.rate * bank.RATE_INCOME * 100)));
  addEvent("%", i18n.t("bank.rateTitle"), text, "ekonomi");
  showToast(text);
  playSfx("click");
  render();
  persistGame(false);
});

function changeReserve(direction) {
  const bank = globalThis.YeniUfuklarData.centralBank;
  if (!bank || !state || state.ended) return;
  const asset = document.getElementById("bank-reserve-asset").value;
  // Para basma ve rezerv işlemleri aynı tutar seçicisini kullanır.
  // 0.75.0 — Ö46: "Hepsi", "%50" ve "30 günlük gelir" seçenekleri;
  // 400 günlük hazine iki basışta rezerve geçer (eskiden ~48 basış).
  const choice = document.getElementById("bank-print-amount").value;
  const units = bank.reserveTradeUnits(state, asset, direction, choice);
  const result = units
    ? bank.tradeReserve(state, asset, units)
    : { ok: false, error: direction > 0 ? "money" : "reserve" };
  const name = globalThis.YeniUfuklarData.i18n.t(`bank.${asset}`);
  if (!result.ok)
    return economyToast(
      result.error === "money" ? "bank.reserveNoMoney" : "bank.reserveEmpty",
      { a: name },
      true,
    );
  economyToast(direction > 0 ? "bank.reserveBought" : "bank.reserveSold", {
    a: name,
    m: formatMoney(Math.abs(result.units)),
  });
  render();
  persistGame(false);
}
document
  .getElementById("bank-reserve-buy")
  ?.addEventListener("click", () => changeReserve(1));
document
  .getElementById("bank-reserve-sell")
  ?.addEventListener("click", () => changeReserve(-1));

document
  .getElementById("goods-good")
  ?.addEventListener("change", () => render());
// 0.85.0 — satıcı değişince miktar seçicisindeki tutarlar yenilenir.
document
  .getElementById("goods-seller")
  ?.addEventListener("change", () => render());
document.getElementById("goods-body")?.addEventListener("change", (event) => {
  const box = event.target.closest?.(".goods-auto");
  const goods = globalThis.YeniUfuklarData.goods;
  if (!box || !goods || !state || state.ended) return;
  goods.setAuto(state, box.dataset.good, box.checked);
  render();
  persistGame(false);
});

function tradeGoods(kind) {
  const data = globalThis.YeniUfuklarData;
  const goods = data.goods;
  if (!goods || !state || state.ended) return;
  const goodId = document.getElementById("goods-good").value;
  const qty = Number(document.getElementById("goods-qty").value);
  const good = goods.goodById(goodId);
  if (!good) return;
  const name = data.i18n.pick(good.name);
  if (kind === "buy") {
    const seller = document.getElementById("goods-seller").value;
    const result = goods.buy(state, goodId, qty, seller);
    if (!result.ok)
      return economyToast(
        result.error === "money"
          ? "goods.noMoney"
          : result.error === "full"
            ? "goods.full"
            : "goods.noSeller",
        { g: name },
        true,
      );
    const country =
      seller === goods.WORLD
        ? data.i18n.t("goods.world")
        : (countryById(seller)?.shortName ?? seller);
    addEvent(
      good.icon,
      data.i18n.t("goods.boughtTitle").replace("{g}", name),
      // 0.95.0 — madde 94: dünya piyasası "ülkesinden" yazılmaz.
      data.i18n
        .t(
          seller === goods.WORLD
            ? "goods.boughtWorldDetail"
            : "goods.boughtDetail",
        )
        .replace("{q}", String(result.qty))
        .replace("{c}", country)
        .replace("{m}", formatMoney(result.cost)),
      "ekonomi",
    );
    economyToast("goods.boughtToast", {
      g: name,
      q: String(result.qty),
      m: formatMoney(result.cost),
    });
  } else {
    const result = goods.sell(state, goodId, qty);
    if (!result.ok) return economyToast("goods.noStock", { g: name }, true);
    economyToast("goods.soldToast", {
      g: name,
      q: String(result.qty),
      m: formatMoney(result.earned),
    });
  }
  render();
  persistGame(false);
}
document
  .getElementById("goods-buy")
  ?.addEventListener("click", () => tradeGoods("buy"));
document
  .getElementById("goods-sell")
  ?.addEventListener("click", () => tradeGoods("sell"));

// 3. aşama — günlük maden adımı ve sondaj düğmesi.
function advanceMines() {
  const data = globalThis.YeniUfuklarData;
  const mines = data.mines;
  if (!mines || !state) return;
  const i18n = data.i18n;
  const res = mines.tickDaily(state, Math.random);
  if (!res) return;
  const nameOf = (site) => i18n.pick(mines.MINERALS[site.mineral].name);
  const pct = (p) => formatPercent(Math.round(p * 100));
  if (res.drill) {
    const { site } = res.drill;
    if (res.drill.kind === "deep") {
      // 0.97.0 — Ö47: derin yatak açıldı.
      const title = i18n
        .t("mines.deepTitle")
        .replace("{m}", nameOf(site))
        .replace("{p}", site.place);
      addEvent(
        mines.MINERALS[site.mineral].icon,
        title,
        i18n.t("mines.deepDetail").replace("{d}", formatNumber(res.drill.life)),
        "ekonomi",
      );
      showToast(title);
    } else if (res.drill.kind === "found") {
      addEvent(
        mines.MINERALS[site.mineral].icon,
        i18n
          .t("mines.foundTitle")
          .replace("{m}", nameOf(site))
          .replace("{p}", site.place),
        i18n.t("mines.foundDetail").replace("{c}", pct(res.drill.chance)),
        "ekonomi",
      );
      showToast(
        i18n
          .t("mines.foundTitle")
          .replace("{m}", nameOf(site))
          .replace("{p}", site.place),
      );
    } else {
      addEvent(
        "⛏",
        i18n
          .t("mines.dryTitle")
          .replace("{m}", nameOf(site))
          .replace("{p}", site.place),
        i18n.t("mines.dryDetail").replace("{c}", pct(res.drill.nextChance)),
        "ekonomi",
      );
    }
  }
  for (const ev of res.events) {
    const key = `mines.ev.${ev.kind}`;
    addEvent(
      ev.kind === "damar" ? "✦" : "⚠",
      i18n
        .t(`${key}Title`)
        .replace("{m}", nameOf(ev.site))
        .replace("{p}", ev.site.place),
      i18n
        .t(`${key}Detail`)
        .replace("{d}", String(ev.days))
        .replace("{n}", String(ev.deaths ?? 0)),
      ev.kind === "damar" ? "ekonomi" : "isyan",
    );
  }
  for (const site of res.depleted) {
    addEvent(
      "⛏",
      i18n
        .t("mines.depletedTitle")
        .replace("{m}", nameOf(site))
        .replace("{p}", site.place),
      i18n.t("mines.depletedDetail"),
      "ekonomi",
    );
  }
}

// 0.25.0 — maden tablosunda "daha göster / yalnız bilinenler".
document.getElementById("mines-body")?.addEventListener("click", (event) => {
  const act = event.target.closest("[data-mine-upgrade], [data-mine-deep]");
  if (act) {
    mineAction(act);
    return;
  }
  const btn = event.target.closest("[data-mines-more]");
  if (!btn) return;
  minesShowAll = btn.dataset.minesMore === "1";
  renderMines();
});

// 0.97.0 — Ö47: verim yükseltme ve derin yatak.
function mineAction(btn) {
  const data = globalThis.YeniUfuklarData;
  const mines = data.mines;
  if (!mines || !state || state.ended) return;
  const i18n = data.i18n;
  const deep = Boolean(btn.dataset.mineDeep);
  const siteId = deep ? btn.dataset.mineDeep : btn.dataset.mineUpgrade;
  const res = deep
    ? mines.startDeep(state, siteId)
    : mines.upgrade(state, siteId);
  if (!res.ok) {
    const key =
      res.error === "money"
        ? "mines.noMoney"
        : res.error === "busy"
          ? "mines.busy"
          : deep
            ? "mines.deepCannot"
            : "mines.cannot";
    return economyToast(key, { m: formatMoney(res.cost ?? 0) }, true);
  }
  const name = i18n.pick(mines.MINERALS[res.site.mineral].name);
  const title = i18n
    .t(deep ? "mines.deepStartTitle" : "mines.upgradeTitle")
    .replace("{m}", name)
    .replace("{p}", res.site.place);
  addEvent(
    deep ? "⛏" : mines.MINERALS[res.site.mineral].icon,
    title,
    i18n
      .t(deep ? "mines.deepStartDetail" : "mines.upgradeDetail")
      .replace("{c}", formatMoney(res.cost))
      .replace("{d}", String(res.days ?? 0)),
    "ekonomi",
  );
  showToast(title);
  render();
  persistGame(false);
}

document.getElementById("mine-drill")?.addEventListener("click", () => {
  const data = globalThis.YeniUfuklarData;
  const mines = data.mines;
  if (!mines || !state || state.ended) return;
  const siteId = document.getElementById("mine-site")?.value;
  const tierId = document.getElementById("mine-tier")?.value;
  const result = mines.startDrill(state, siteId, tierId);
  if (!result.ok) {
    const key =
      result.error === "money"
        ? "mines.noMoney"
        : result.error === "busy"
          ? "mines.busy"
          : "mines.cannot";
    return economyToast(key, { m: formatMoney(result.cost ?? 0) }, true);
  }
  const i18n = data.i18n;
  const name = i18n.pick(mines.MINERALS[result.site.mineral].name);
  addEvent(
    "⛏",
    i18n
      .t("mines.startTitle")
      .replace("{m}", name)
      .replace("{p}", result.site.place),
    i18n
      .t("mines.startDetail")
      .replace("{c}", formatMoney(result.cost))
      .replace("{d}", String(result.days)),
    "ekonomi",
  );
  render();
  persistGame(false);
});
document
  .getElementById("mine-tier")
  ?.addEventListener("change", () => render());

// 4. aşama — ordu günlük adımı: bakım, paralı asker, savaş ekonomisi,
// düşman eylemleri ve olay zincirleri.
function advanceArmy() {
  const data = globalThis.YeniUfuklarData;
  const army = data.army;
  if (!army || !state) return;
  const res = army.tickDaily(state);
  if (!res) return;
  const t = data.i18n.t;
  const fill = (text, values) =>
    Object.entries(values).reduce(
      (out, [k, v]) => out.replaceAll(`{${k}}`, String(v)),
      text,
    );
  const fmtInt = (n) =>
    new Intl.NumberFormat(data.i18n.getLang?.() === "en" ? "en-US" : "tr-TR", {
      maximumFractionDigits: 0,
    }).format(Math.round(n));
  const ICON = {
    desert: "🏃",
    protest: "📣",
    worldProtest: "📣",
    foiled: "🕵",
    sabotage: "💥",
    sabotageMine: "💥",
    attack: "⚔",
    ultimatum: "⚠",
    ultimatumEnd: "🕊",
    declared: "⚔",
    sanctions: "⛔",
    sanctionsEnd: "✓",
    talks: "🕊",
    weary: "📣",
    losses: "⚔",
    pow: "🕊",
  };
  const TYPE = {
    desert: "savas",
    protest: "diplomasi",
    worldProtest: "diplomasi",
    foiled: "savas",
    sabotage: "savas",
    sabotageMine: "savas",
    attack: "savas",
    ultimatum: "savas",
    ultimatumEnd: "diplomasi",
    declared: "savas",
    sanctions: "diplomasi",
    sanctionsEnd: "diplomasi",
    talks: "diplomasi",
    weary: "isyan",
    losses: "savas",
    pow: "savas",
  };
  for (const ev of res.events) {
    const values = {
      c: Array.isArray(ev.by) ? ev.by.join(", ") : (ev.name ?? ""),
      n: fmtInt(ev.n ?? ev.lost ?? 0),
      m: formatMoney(ev.loss ?? 0),
      p: ev.place ?? "",
      d: ev.days ?? 0,
      h: ev.hit ?? 0,
      g: ev.goal ?? 0,
      l: [
        ...(ev.arms ?? []).map((x) => `${x.name} ${fmtInt(x.n)}`),
        ...(ev.mercs
          ? [fill(t("army.ev.lossesMercs"), { n: fmtInt(ev.mercs) })]
          : []),
      ].join(", "),
    };
    const detailKey =
      ev.kind === "desert" && ev.unpaid
        ? "army.ev.desertUnpaidDetail"
        : `army.ev.${ev.kind}Detail`;
    const title = fill(t(`army.ev.${ev.kind}Title`), values);
    // 0.84.0 — rakip ilan edince sefer kuvveti ve savunma şansı (Ö2).
    const declaredWar =
      ev.kind === "declared"
        ? globalThis.YeniUfuklarData.war
            ?.activeWars?.(state)
            ?.find((w) => w.attacker.countryId === ev.rid)
        : null;
    addEvent(
      ICON[ev.kind] ?? "⚔",
      title,
      fill(t(detailKey), values) +
        (declaredWar ? ` ${defenseLine(declaredWar)}` : ""),
      TYPE[ev.kind] ?? "savas",
    );
    if (
      ["attack", "sanctions", "talks", "desert", "ultimatumEnd"].includes(
        ev.kind,
      )
    )
      showToast(title, ev.kind !== "talks" && ev.kind !== "ultimatumEnd");
    // 0.27.0: ültimatom ve savaş ilanı oyunu durdurur ki oyuncu görsün.
    if (ev.kind === "ultimatum" || ev.kind === "declared") {
      state.paused = true;
      showToast(
        ev.kind === "ultimatum" ? fill(t("army.ultimatumNow"), values) : title,
        true,
      );
      playSfx("error");
    }
  }
}

// 0.84.0 — ikmal anahtarı (Ö6).
document.getElementById("mil-supply-toggle")?.addEventListener("click", () => {
  const api = globalThis.YeniUfuklarData.worldMil;
  if (!api?.setSupply || !state || state.ended) return;
  const on = api.setSupply(state, !(state.military?.supply !== false));
  showToast(
    on
      ? tl(
          "İkmal açıldı: eriyen asker yerine konacak.",
          "Supply on: worn-down soldiers will be replaced.",
        )
      : tl(
          "İkmal kapandı: ordu yılda ~%14 eriyecek.",
          "Supply off: the army will wear down ~14% a year.",
        ),
  );
  render();
  persistGame(false);
});

document.getElementById("arms-buy")?.addEventListener("click", () => {
  const data = globalThis.YeniUfuklarData;
  const army = data.army;
  if (!army || !state || state.ended) return;
  const id = document.getElementById("arms-model")?.value;
  const result = army.buy(state, id, 1);
  if (!result.ok) {
    if (result.error === "money")
      return economyToast(
        "army.noMoney",
        { m: formatMoney(result.cost) },
        true,
      );
    if (["restricted", "war", "sanction"].includes(result.error))
      return economyToast(`army.blocked.${result.error}`, {}, true);
    if (result.error === "cap")
      return economyToast(
        "army.blocked.cap",
        {
          cap: new Intl.NumberFormat(numberLocale()).format(result.cap),
          n: String(result.room),
        },
        true,
      );
    return;
  }
  const t = data.i18n.t;
  const upkeep =
    army.priceOf(state, result.model) * army.UPKEEP_RATE * result.n;
  addEvent(
    result.model.icon,
    t("army.boughtTitle")
      .replace("{n}", String(result.n))
      .replace("{m}", result.model.name),
    t("army.boughtDetail")
      .replace("{c}", formatMoney(result.cost))
      .replace(
        "{p}",
        new Intl.NumberFormat(numberLocale()).format(Math.round(result.power)),
      )
      .replace("{u}", formatMoney(upkeep)),
    "savas",
  );
  playSfx("click");
  render();
  persistGame(false);
});

document.getElementById("merc-hire")?.addEventListener("click", () => {
  const data = globalThis.YeniUfuklarData;
  const army = data.army;
  if (!army || !state || state.ended) return;
  const id = document.getElementById("merc-pack")?.value;
  const result = army.hireMercs(state, id);
  if (!result.ok) {
    if (result.error === "money")
      return economyToast(
        "army.noMoney",
        { m: formatMoney(result.cost) },
        true,
      );
    if (result.error === "max") return economyToast("army.mercMax", {}, true);
    return;
  }
  const t = data.i18n.t;
  const fmt = (n) =>
    new Intl.NumberFormat(numberLocale()).format(Math.round(n));
  addEvent(
    "🪖",
    t("army.hiredTitle").replace("{n}", fmt(result.pack.size)),
    t("army.hiredDetail")
      .replace("{c}", formatMoney(result.cost))
      .replace("{t}", fmt(result.count))
      .replace("{d}", formatMoney(result.daily)),
    "savas",
  );
  // 0.26.0: kiralama sessizce para düşüyordu.
  showToast(
    `${t("army.hiredTitle").replace("{n}", fmt(result.pack.size))} · −${formatMoney(result.cost)}`,
  );
  render();
  persistGame(false);
});

document.getElementById("merc-dismiss")?.addEventListener("click", () => {
  const data = globalThis.YeniUfuklarData;
  const army = data.army;
  if (!army || !state || state.ended) return;
  const result = army.dismissMercs(state);
  if (!result.ok) return economyToast("army.noMercs", {}, true);
  addEvent(
    "🪖",
    data.i18n.t("army.dismissedTitle"),
    data.i18n
      .t("army.dismissedDetail")
      .replace(
        "{n}",
        new Intl.NumberFormat(numberLocale()).format(result.count),
      ),
    "savas",
  );
  render();
  persistGame(false);
});
document
  .getElementById("arms-model")
  ?.addEventListener("change", () => render());

// Yıl sonu karnesi: takvim yılı bitince karne hazırlanır.
function advanceYearbook(domesticDisaster) {
  const data = globalThis.YeniUfuklarData;
  const yb = data.yearbook;
  if (!yb || !state) return;
  const res = yb.tickDaily(state, { domesticDisaster });
  if (!res?.report) return;
  const t = data.i18n.t;
  const r = res.report;
  const grade = r.overall
    ? `${r.overall} · ${t(`yb.grade.${r.overall}`)}`
    : "—";
  const title = t("yb.ev.title").replace("{y}", String(r.year));
  addEvent("📋", title, t("yb.ev.detail").replace("{g}", grade), "sistem");
  showToast(`${title} · ${grade}`);
  // 0.29.0 — yıl sonu: ülke karşılaştırması için kayıt ve özet penceresi.
  recordYearStats(r.year);
  showYearDialog(r);
}

// Altı ülkenin yıl sonu değerleri (GSYİH, ordu, teknoloji, istikrar).
function countryStats(id) {
  const data = globalThis.YeniUfuklarData;
  const iso = data.war?.isoFor?.(id);
  const isPlayer = id === state.countryId;
  const rival = (state.rivals ?? []).find((r) => r.id === id);
  const gdp = Number(state.worldEcon?.countries?.[iso]?.gdp) || null;
  const army = isPlayer
    ? (data.worldMil?.totalForces?.(state.military) ?? null)
    : Number(state.worldMil?.countries?.[iso]?.active) || null;
  return {
    gdp,
    army,
    tech: isPlayer ? Number(state.tech) || 0 : Number(rival?.tech) || 0,
    stability: Math.round(
      isPlayer ? Number(state.stability) || 0 : Number(rival?.stability) || 0,
    ),
  };
}

function recordYearStats(year) {
  if (!Array.isArray(state.yearStats)) state.yearStats = [];
  const ids = [state.countryId, ...(state.rivals ?? []).map((r) => r.id)];
  const countries = {};
  for (const id of ids) countries[id] = countryStats(id);
  state.yearStats = [
    ...state.yearStats.filter((x) => x && x.year !== year),
    { year, countries },
  ].slice(-10);
}

// 0.33.0 — başka bir pencere açıkken yeni pencere onun üstüne açılmaz;
// açık olan kapanınca sırası gelir.
function whenNoDialogOpen(open) {
  const busy = [...document.querySelectorAll("dialog[open]")];
  if (!busy.length) {
    open();
    return;
  }
  busy[0].addEventListener(
    "close",
    () => setTimeout(() => whenNoDialogOpen(open), 0),
    {
      once: true,
    },
  );
}

let lastEraNews = null;

function showYearDialog(report) {
  const dialog = document.getElementById("year-dialog");
  if (!dialog || typeof dialog.showModal !== "function") return;
  const others = [...document.querySelectorAll("dialog[open]")].filter(
    (d) => d !== dialog,
  );
  if (others.length) {
    state.paused = true;
    whenNoDialogOpen(() => showYearDialog(report));
    return;
  }
  const data = globalThis.YeniUfuklarData;
  const t = data.i18n.t;
  const reports = data.yearbook.snapshot(state)?.reports ?? [];
  const prev = reports.length >= 2 ? reports[reports.length - 2] : null;
  const en = data.i18n.getLang?.() === "en";
  const dec = (v, d = 1) =>
    Number.isFinite(v)
      ? new Intl.NumberFormat(en ? "en-US" : "tr-TR", {
          minimumFractionDigits: d,
          maximumFractionDigits: d,
        }).format(v)
      : "—";
  const gradeOf = (r) =>
    r?.overall ? `${r.overall} · ${t(`yb.grade.${r.overall}`)}` : "—";
  const rows = [
    [t("yb.growth"), (r) => formatPercent(dec(r.growth))],
    [t("yb.inflation"), (r) => formatPercent(dec(r.inflation))],
    [t("yb.happiness"), (r) => `${dec(r.happiness, 0)}/100`],
    [t("yb.fertility"), (r) => dec(r.fertilityEnd, 2)],
    [t("yb.treasury"), (r) => formatMoney(r.money, { signed: true })],
    [t("yd.overall"), (r) => gradeOf(r)],
  ];
  const head = `<tr><th></th><th>${escapeHtml(t("yd.thisYear").replace("{y}", String(report.year)))}</th>${prev ? `<th>${escapeHtml(t("yd.thisYear").replace("{y}", String(prev.year)))}</th>` : ""}</tr>`;
  const body = rows
    .map(
      ([label, fn]) =>
        `<tr><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(fn(report))}</td>${prev ? `<td>${escapeHtml(fn(prev))}</td>` : ""}</tr>`,
    )
    .join("");
  document.getElementById("year-title").textContent = t("yd.title").replace(
    "{y}",
    String(report.year),
  );
  // 0.95.0 — madde 71: metin zaten noktayla bitiyorsa ikinci nokta
  // eklenmez ("… açıldı..").
  const eraText = String(lastEraNews?.text ?? "").trim();
  const eraLine =
    lastEraNews && Math.abs(lastEraNews.day - state.day) <= 1
      ? `${eraText}${/[.!?…]$/.test(eraText) ? "" : "."} `
      : "";
  document.getElementById("year-summary").textContent =
    eraLine + t(prev ? "yd.summaryCompare" : "yd.summaryFirst");
  // 0.98.0 — Ö44: yılın en büyük üç istikrar kaybı tablonun altında.
  const losses = yearLossLine(report);
  document.getElementById("year-body").innerHTML =
    `<table class="year-table">${head}${body}</table>${losses ? `<p class="year-losses">${escapeHtml(losses)}</p>` : ""}`;
  state.paused = true;
  if (!dialog.open) dialog.showModal();
}

document.getElementById("year-close")?.addEventListener("click", () => {
  document.getElementById("year-dialog")?.close();
  render();
});
document
  .getElementById("compare-metric")
  ?.addEventListener("change", () => renderCompare());

// 0.19.0 — ulusal hedefler ve mega projeler: günlük adım.
function advanceAmbitions() {
  const data = globalThis.YeniUfuklarData;
  const amb = data.ambitions;
  if (!amb || !state) return;
  const t = data.i18n.t;
  const res = amb.tickDaily(state);
  if (res.newYear) {
    addEvent(
      "🎯",
      t("amb.ev.newYear").replace("{y}", String(res.newYear)),
      state.ambitions.goals.map((g) => goalLabel(g)).join(" · "),
      "sistem",
    );
  }
  for (const g of res.goalsDone) {
    const label = goalLabel(g);
    const reward = g.reward
      ? t("amb.reward")
          .replace("{m}", formatMoney(g.reward.money))
          .replace("{s}", String(g.reward.science))
      : "";
    addEvent(
      "🎯",
      t("amb.ev.goalDone"),
      reward ? `${label} · ${reward}` : label,
      "sistem",
    );
    showToast(`${t("amb.ev.goalDone")}: ${label}`);
  }
  for (const g of res.refilled ?? [])
    addEvent("🎯", t("amb.ev.newGoal"), goalLabel(g), "sistem");
  if (res.allDone) showToast(t("amb.ev.allDone"));
  for (const done of res.megasDone ?? (res.megaDone ? [res.megaDone] : [])) {
    const name = data.i18n.pick(done.name);
    addEvent(
      done.icon,
      t("amb.ev.megaDone").replace("{n}", name),
      data.i18n.pick(done.effect),
      "ekonomi",
    );
    showToast(t("amb.ev.megaDone").replace("{n}", name));
  }
  // Boş kabine hatırlatması: 3. günde bir kez.
  if (state.day === 3 && amb.emptyMinistries(state) > 0) {
    addEvent(
      "🏛",
      t("amb.ev.emptyCabinet"),
      t("amb.ev.emptyCabinetDetail"),
      "sistem",
    );
    showToast(t("amb.ev.emptyCabinet"));
  }
}

function goalLabel(goal) {
  const data = globalThis.YeniUfuklarData;
  const n =
    goal.kind === "treasury" ? formatMoney(goal.target) : String(goal.target);
  return data.i18n.fixSuffixes(
    data.i18n.t(`amb.g.${goal.kind}`).replace("{n}", n),
  );
}

function announceIncident(incident) {
  const i18n = globalThis.YeniUfuklarData.i18n;
  const country = countryById(incident.countryId);
  const name = country?.shortName ?? incident.countryId;
  const title = i18n.t(`dip.inc.${incident.kind}.title`).replace("{n}", name);
  const detail = `${i18n
    .t(`dip.inc.${incident.kind}.detail`)
    .replace("{n}", name)
    .replace("{d}", String(incident.drop))} ${i18n
    .t("dip.inc.tense")
    .replace("{t}", String(incident.tenseDays ?? 45))}`.trim();
  addEvent("⚠", title, detail, "diplomasi");
  showToast(title, true);
}

function startMegaProject() {
  const data = globalThis.YeniUfuklarData;
  if (!state || state.ended) return;
  const select = document.getElementById("mega-select");
  const button = document.getElementById("mega-start");
  const id = select?.value;
  const t = data.i18n.t;
  // 0.24.0 — taksit günlük net gelirden büyükse önce uyar, ikinci basışta
  // başlat (ABD 60. günde Olimpiyat'ı başlatınca hazine 3 haftada bitiyordu).
  const planned = data.ambitions.megaById(id);
  if (planned && button && button.dataset.confirm !== id) {
    const daily = data.ambitions.costFor(state, planned) / planned.days;
    const net = megaNetDaily();
    if (daily > net) {
      button.dataset.confirm = id;
      const warning = t("amb.warnDaily")
        .replace("{d}", formatMoney(daily))
        .replace("{n}", formatMoney(net, { signed: true }))
        .replace("{l}", formatMoney(net - daily, { signed: true }));
      // 0.25.0 — uyarı kısa bir bildirimde kaybolmasın: kartta kalır ve
      // düğme "Yine de başlat" olur; başka proje seçilince temizlenir.
      megaWarning = { id, text: warning };
      showToast(warning, true);
      renderAmbitions();
      return;
    }
  }
  if (button) delete button.dataset.confirm;
  megaWarning = null;
  const res = data.ambitions.startMega(state, id);
  if (!res.ok) {
    showToast(t(`amb.err.${res.reason}`), true);
    return;
  }
  const mega = data.ambitions.megaById(id);
  addEvent(
    mega.icon,
    t("amb.ev.megaStart").replace("{n}", data.i18n.pick(mega.name)),
    t("amb.ev.megaStartDetail")
      .replace("{d}", formatMoney(res.daily))
      .replace("{c}", formatMoney(res.cost ?? 0)),
    "ekonomi",
  );
  showToast(t("amb.ev.megaStart").replace("{n}", data.i18n.pick(mega.name)));
  playSfx("click");
  render();
  persistGame(false);
}

// Üst çubuktaki gibi: vergi, süren taksitler ve her gün işleyen kalemler.
function megaNetDaily() {
  const data = globalThis.YeniUfuklarData;
  const rates = ratesFor(state);
  const megaDaily = Number(data.ambitions?.megaDailyTotal?.(state)) || 0;
  const otherDaily = Number(data.centralBank?.recurringDaily?.(state)) || 0;
  return rates.money - megaDaily + otherDaily;
}

document
  .getElementById("mega-start")
  ?.addEventListener("click", startMegaProject);
document.getElementById("mega-select")?.addEventListener("change", () => {
  const button = document.getElementById("mega-start");
  if (button) delete button.dataset.confirm;
  megaWarning = null;
  renderAmbitions();
});

// Danışman kartları — kabine toplantısı: günlük adım ve seçim.
function advanceCouncil() {
  const data = globalThis.YeniUfuklarData;
  const council = data.council;
  if (!council || !state) return;
  const res = council.tickDaily(state);
  if (!res) return;
  const t = data.i18n.t;
  for (const ev of res.events) {
    const name = t(`council.issue.${ev.issue}`);
    if (ev.kind === "card") {
      const title = t("council.ev.cardTitle").replace("{n}", name);
      addEvent(
        council.issueById(ev.issue)?.icon ?? "⚖",
        title,
        t("council.ev.cardDetail"),
        "sistem",
      );
      showToast(title);
    } else if (ev.kind === "lapsed") {
      addEvent(
        "⌛",
        t("council.ev.lapsedTitle").replace("{n}", name),
        t("council.ev.lapsedDetail").replace(
          "{p}",
          councilPenaltyText(council.lapsePenaltyOf?.(state) ?? 0),
        ),
        "sistem",
      );
    }
  }
}

document.getElementById("advisor-tip")?.addEventListener("click", (event) => {
  const button = event.target.closest?.("button[data-council]");
  if (!button) return;
  const data = globalThis.YeniUfuklarData;
  const council = data.council;
  if (!council || !state || state.ended) return;
  const result = data.centralBank
    ? data.centralBank.track(state, "kabine", () =>
        council.choose(state, button.dataset.council),
      )
    : council.choose(state, button.dataset.council);
  if (!result.ok) {
    if (result.error === "money")
      economyToast("council.noMoney", { m: formatMoney(result.cost) }, true);
    return;
  }
  const t = data.i18n.t;
  addEvent(
    result.issue.icon,
    t("council.ev.chosenTitle").replace(
      "{o}",
      t(`council.opt.${result.option.id}`),
    ),
    t("council.ev.chosenDetail")
      .replace("{b}", councilByText({ ...result.by }))
      .replace(
        "{e}",
        councilEffectsText(result.effects ?? result.option.effects),
      ),
    "sistem",
  );
  showToast(
    t("council.ev.chosenTitle").replace(
      "{o}",
      t(`council.opt.${result.option.id}`),
    ),
  );
  playSfx("click");
  render();
  persistGame(false);
});

// 5. aşama — toplum: günlük nüfus adımı, teşvik önerisi, yardım istekleri.
function societyText(key, values = {}) {
  return Object.entries(values).reduce(
    (out, [k, v]) => out.replaceAll(`{${k}}`, String(v)),
    globalThis.YeniUfuklarData.i18n.t(key),
  );
}

function announceSocietyEvent(ev) {
  const data = globalThis.YeniUfuklarData;
  const soc = data.society;
  if (!soc || !ev) return;
  const name = (id) => data.i18n.pick(soc.incentiveById(id)?.name ?? "");
  if (ev.kind === "proposal") {
    const inc = soc.incentiveById(ev.id);
    const title = societyText("soc.ev.proposalTitle", { n: name(ev.id) });
    addEvent(
      inc?.icon ?? "👶",
      title,
      societyText("soc.ev.proposalDetail", {
        c: formatMoney(soc.costOf?.(state, inc).upfront ?? inc?.upfront ?? 0),
        d: formatMoney(soc.costOf?.(state, inc).daily ?? inc?.daily ?? 0),
      }),
      "ekonomi",
    );
    // 0.44.0 — aynı teşvik önerisinin bildirimi oyunda bir kez çıkar (10
    // yılda 40'ar kez tekrar ediyordu); sonrakiler kronikte ve Toplum
    // kartında.
    const seen = Array.isArray(state.proposalToasts)
      ? state.proposalToasts
      : [];
    if (!seen.includes(ev.id)) {
      state.proposalToasts = [...seen, String(ev.id)].slice(-20);
      showToast(title);
    }
  } else if (ev.kind === "proposalLapsed") {
    addEvent(
      "⌛",
      societyText("soc.ev.lapsedTitle", { n: name(ev.id) }),
      societyText("soc.ev.lapsedDetail"),
      "ekonomi",
    );
  } else if (ev.kind === "request") {
    const title = societyText(`soc.ev.request.${ev.req.kind}`, {
      c: ev.name,
      p: ev.req.place,
    });
    addEvent(
      ev.req.kind === "afet" ? "🆘" : "🌾",
      title,
      societyText("soc.ev.requestDetail", { d: ev.req.until - ev.req.day }),
      "diplomasi",
    );
    showToast(title);
  } else if (ev.kind === "requestExpired") {
    addEvent(
      "⌛",
      societyText("soc.ev.expiredTitle", { c: ev.name }),
      societyText("soc.ev.expiredDetail"),
      "diplomasi",
    );
  } else if (ev.kind === "strike") {
    const title = societyText("soc.ev.strikeTitle");
    addEvent(
      "✊",
      title,
      societyText("soc.ev.strikeDetail", {
        r: new Intl.NumberFormat(numberLocale(), {
          maximumFractionDigits: 1,
        }).format(ev.rate),
        m: formatMoney(ev.loss),
      }),
      "isyan",
    );
    showToast(title, true);
  }
}

function advanceSociety() {
  const soc = globalThis.YeniUfuklarData.society;
  if (!soc || !state) return;
  const res = soc.tickDaily(state);
  if (!res) return;
  for (const ev of res.events) announceSocietyEvent(ev);
}

document.getElementById("society-body")?.addEventListener("click", (event) => {
  const button = event.target.closest?.("button[data-soc]");
  if (!button) return;
  const data = globalThis.YeniUfuklarData;
  const soc = data.society;
  if (!soc || !state || state.ended) return;
  const action = button.dataset.soc;
  const id = button.dataset.id;
  const incName = (inc) => data.i18n.pick(inc?.name ?? "");
  let result;
  if (action === "approve") {
    result = soc.approveIncentive(state);
    if (!result.ok)
      return result.error === "money"
        ? economyToast("soc.noMoney", { m: formatMoney(result.cost) }, true)
        : undefined;
    addEvent(
      result.incentive.icon,
      societyText("soc.ev.approvedTitle", { n: incName(result.incentive) }),
      societyText("soc.ev.approvedDetail", {
        c: formatMoney(result.cost),
        d: formatMoney(result.daily ?? result.incentive.daily),
      }),
      "ekonomi",
    );
    showToast(
      societyText("soc.ev.approvedTitle", { n: incName(result.incentive) }),
    );
  } else if (action === "reject") {
    result = soc.rejectIncentive(state);
    if (!result.ok) return;
    addEvent(
      "✕",
      societyText("soc.ev.rejectedTitle", { n: incName(result.incentive) }),
      societyText("soc.ev.rejectedDetail"),
      "ekonomi",
    );
  } else if (action === "cancel") {
    result = soc.cancelIncentive(state, id);
    if (!result.ok) return;
    addEvent(
      "✕",
      societyText("soc.ev.cancelledTitle", { n: incName(result.incentive) }),
      societyText("soc.ev.cancelledDetail"),
      "ekonomi",
    );
  } else if (action === "help") {
    result = soc.helpRequest(state, id);
    if (!result.ok)
      return economyToast(
        result.error === "food" ? "soc.noFood" : "soc.noMoney",
        { m: formatMoney(result.cost ?? 0), n: String(result.cost ?? 0) },
        true,
      );
    addEvent(
      result.req.kind === "afet" ? "🆘" : "🌾",
      societyText("soc.ev.helpedTitle", { c: result.name }),
      societyText("soc.ev.helpedDetail", { g: result.gain }),
      "diplomasi",
    );
  } else if (action === "decline") {
    result = soc.declineRequest(state, id);
    if (!result.ok) return;
    addEvent(
      "✕",
      societyText("soc.ev.declinedTitle", { c: result.name }),
      societyText("soc.ev.declinedDetail"),
      "diplomasi",
    );
  } else if (action === "ask") {
    const kind = button.dataset.kind;
    result = soc.askAid(state, kind);
    if (!result.ok) {
      const key =
        result.error === "cooldown"
          ? "soc.askWait"
          : result.error === "noNeed"
            ? `soc.noNeed.${kind}`
            : "soc.nobody";
      return economyToast(key, { d: String(result.left ?? 0) }, true);
    }
    addEvent(
      kind === "afet" ? "🆘" : "🌾",
      societyText("soc.ev.receivedTitle", { c: result.name }),
      kind === "afet"
        ? societyText("soc.ev.receivedMoney", { m: formatMoney(result.amount) })
        : societyText("soc.ev.receivedFood", { n: result.amount }),
      "diplomasi",
    );
  } else return;
  playSfx("click");
  render();
  persistGame(false);
});

// 0.29.0 — hizip talebi duyurusu.
function demandText(d) {
  const i18n = globalThis.YeniUfuklarData.i18n;
  const fac = i18n.t(`fac.${d.faction}`);
  const proj = d.target
    ? i18n.pick(
        globalThis.YeniUfuklarData.projects?.[d.target]?.name ?? {
          tr: d.target,
          en: d.target,
        },
      )
    : "";
  const what = i18n
    .t(`facd.${d.kind}`)
    .replace("{n}", String(d.count))
    .replace("{p}", d.kind === "law" ? "" : proj)
    .replace("{t}", i18n.t(`tax.${d.target}`))
    .replace("{l}", d.kind === "law" ? i18n.t(`laws.${d.target}`) : "")
    .replace(
      "{o}",
      d.kind === "law" ? i18n.t(`laws.${d.target}.${d.option}`) : "",
    );
  return { fac, what };
}

// 0.30.0 — ülke görevi adımı tutuldu.
function announceQuest(done) {
  const data = globalThis.YeniUfuklarData;
  const t = data.i18n.t;
  const en = data.i18n.getLang?.() === "en";
  const lang = en ? "en" : "tr";
  const name = en ? done.chain.name.en : done.chain.name.tr;
  // 0.36.0 — yeni görev bölümü açıldı.
  if (done.opened) {
    const title = tl(
      `Yeni görev bölümü: ${name}`,
      `New quest chapter: ${name}`,
    );
    addEvent(
      done.chain.icon,
      title,
      en ? done.chain.intro.en : done.chain.intro.tr,
      "sistem",
    );
    showToast(title);
    return;
  }
  const title = (done.finished ? t("quest.finishTitle") : t("quest.stepTitle"))
    .replace("{q}", name)
    .replace("{n}", String(done.index + 1));
  const detail = `${data.quests.stepText(done.step, lang)} · ${data.quests.rewardText(done.step.reward, lang)}`;
  addEvent(done.chain.icon, title, detail, "sistem");
  showToast(`${title} · ${data.quests.rewardText(done.step.reward, lang)}`);
  playSfx("success");
}

function anyDialogOpen() {
  return [...document.querySelectorAll("dialog")].some((d) => d.open === true);
}

// 0.77.0 — Ö16: olay penceresi doluysa (açık ya da Esc ile kapatılmış
// ama kararı verilmemiş) ya da başka bir pencere açıksa yeni olay beklemeli.
function eventSlotBusy() {
  return Boolean(currentEvent) || anyDialogOpen();
}

// 0.77.0 — madde 19 / Ö32: Esc olay, zirve, kongre ya da hikâye
// penceresini kapatır ama karar silinmez; üst çubukta "1 karar bekliyor"
// rozeti kalır ve karar verilene kadar oyun ilerlemez.
function decisionPending() {
  return Boolean(state && !state.ended && currentEvent);
}

function decisionHidden() {
  return decisionPending() && !elements.eventDialog.open;
}

function reopenPendingDecision() {
  if (!decisionHidden()) return false;
  state.paused = true;
  whenNoDialogOpen(() => {
    if (decisionHidden()) elements.eventDialog.showModal();
    renderDecisionBadge();
  });
  renderDecisionBadge();
  return true;
}

// 0.30.0 — zirve daveti olay penceresinde sorulur.
function offerSummit(offer) {
  const data = globalThis.YeniUfuklarData;
  const t = data.i18n.t;
  const pick = data.i18n.pick;
  const names = offer.guests
    .map((id) => countryById(id)?.shortName ?? id)
    .join(", ");
  const s = offer.summit;
  currentEvent = {
    title: { tr: `${s.icon} ${s.name.tr}`, en: `${s.icon} ${s.name.en}` },
    description: s.text,
    relationLabel: "summit",
  };
  currentChoices = [
    {
      title: { tr: "Katıl", en: "Attend" },
      effect: { money: -offer.cost },
      detail: t("sum.joinDetail")
        .replace("{c}", formatMoney(offer.cost))
        .replace("{g}", String(s.gain))
        .replace("{e}", pick(s.effectText)),
      apply: (st) => {
        data.summits.join(st, offer);
        // 0.41.0 — katılınca dünya kongresi iki kararı oylar.
        pendingCongress = { guests: offer.guests.slice() };
      },
    },
    {
      title: { tr: "Katılma", en: "Stay away" },
      effect: {},
      detail: t("sum.skipDetail").replace(
        "{d}",
        String(data.summits.SKIP_DROP),
      ),
      apply: (st) => data.summits.skip(st, offer),
    },
  ];
  state.eventWasPaused = state.paused;
  state.paused = true;
  elements.eventTitle.textContent = pick(currentEvent.title);
  elements.eventDescription.textContent = `${pick(s.text)} ${t("sum.guests").replace("{g}", names)}${offer.bloc ? ` ${t("sum.bloc")}` : ""}`;
  elements.eventChoices.innerHTML = currentChoices
    .map(
      (choice, index) => `
    <button class="event-choice" type="button" data-choice="${index}" ${canAffordEffects(choice.effect) ? "" : "disabled"}>
      <strong>${escapeHtml(pick(choice.title))}</strong><small>${escapeHtml(choice.detail)}</small>
    </button>
  `,
    )
    .join("");
  elements.eventDialog.showModal();
  playSfx("event");
}

// 0.39.0 — seçimler (B3), muhalefet (B17).
function openInfoDialog(title, text, button = { tr: "Anladım", en: "Got it" }) {
  const pick = globalThis.YeniUfuklarData.i18n.pick;
  currentEvent = { title, description: text };
  currentChoices = [{ title: button, effect: {}, detail: "" }];
  state.eventWasPaused = state.paused;
  state.paused = true;
  elements.eventTitle.textContent = pick(title);
  elements.eventDescription.textContent = pick(text);
  elements.eventChoices.innerHTML = `<button class="event-choice" type="button" data-choice="0"><strong>${escapeHtml(pick(button))}</strong></button>`;
  elements.eventDialog.showModal();
  playSfx("event");
}

// 0.41.0 — dünya kongresi (B10).
let pendingCongress = null;
function offerCongress() {
  const C = globalThis.YeniUfuklarData.congress;
  if (!C || !pendingCongress) return;
  const pick = globalThis.YeniUfuklarData.i18n.pick;
  const guests = pendingCongress.guests;
  pendingCongress = null;
  const [a, b] = C.propose(state, Math.random);
  // 0.88.0 — Ö12, madde 15: pencere iki tarafı yazar (senin tarafın:
  // ülkeler + arabuluculuk itibarı; karşı taraf: ülkeler + saldırgan
  // liderlerin lobisi). Payda bütün oylardır; pay paydayı aşmaz.
  const rep = globalThis.YeniUfuklarData.rivalWars?.reputation?.(state);
  const tally = C.tally(state);
  const one = (v, tr) => {
    const text = v.toFixed(1);
    return tr ? text.replace(".", ",") : text;
  };
  const capPct = Math.round(C.voteCap(state) * 100);
  const repText = tally.reputation
    ? {
        tr: ` Arabuluculuk itibarın (son 3 yılda ${rep.count} arabuluculuk) senin tarafına +${tally.reputation} oy ekliyor.`,
        en: ` Your mediation reputation (${rep.count} mediations in the last 3 years) adds +${tally.reputation} votes to your side.`,
      }
    : { tr: "", en: "" };
  const lobbyText = tally.lobbyists
    ? {
        tr: ` Saldırgan liderli ${tally.lobbyists} ülke öteki kararı destekliyor; seninle oy vermeyen her biri karşı tarafa +1 lobi oyu getirir (en çok ${C.LOBBY_MAX}).`,
        en: ` ${tally.lobbyists} countries with aggressive leaders back the other resolution; each one that does not vote with you brings +1 lobby vote to the other side (at most ${C.LOBBY_MAX}).`,
      }
    : { tr: "", en: "" };
  const sideText = {
    tr: ` Beklenen: senin tarafın ${one(tally.yours, true)}, karşı taraf ${one(tally.theirs, true)} (toplam ${one(tally.total, true)} oy).`,
    en: ` Expected: your side ${one(tally.yours)}, the other side ${one(tally.theirs)} (${one(tally.total)} votes in all).`,
  };
  const resultLine = (res, tr) => {
    const head = tr
      ? res.won
        ? "Desteklediğin karar geçti"
        : "Desteklediğin karar geçmedi"
      : res.won
        ? "Your pick passed"
        : "Your pick failed";
    const mine = tr
      ? `${res.yes} ülke${res.reputation ? ` + ${res.reputation} itibar` : ""}`
      : `${res.yes} countries${res.reputation ? ` + ${res.reputation} reputation` : ""}`;
    const theirs = tr
      ? `${res.no} ülke${res.lobby ? ` + ${res.lobby} lobi` : ""}`
      : `${res.no} countries${res.lobby ? ` + ${res.lobby} lobby` : ""}`;
    return tr
      ? `${head}: ${res.votes}–${res.against} (senin tarafın ${mine}; karşı taraf ${theirs}).`
      : `${head}: ${res.votes}–${res.against} (your side ${mine}; the other side ${theirs}).`;
  };
  currentEvent = {
    title: { tr: "🏛 Dünya kongresi oylaması", en: "🏛 World congress vote" },
    description: {
      tr: `Zirvede iki karar oylanıyor; birini destekle. Destek diplomatik itibar ister: katılımcılarla ilişki −2. Her ülke bir oy verir; ilişkin ne kadar iyiyse seninle oy verme olasılığı o kadar yüksek (ilişki ${C.VOTE_RELATION}'ta yarı yarıya, en çok %${capPct}); seninle savaşta ya da sana karşı koalisyonda olan ülke karşı oy verir.${lobbyText.tr}${repText.tr}${sideText.tr} Çoğunluğu alan karar geçer; eşitlikte öteki karar geçer. Karar ${C.DURATION} gün geçerli.`,
      en: `Two resolutions are on the table; back one. Backing costs diplomatic standing: relations with attendees −2. Every country casts one vote; the better your relations, the likelier it votes with you (even odds at ${C.VOTE_RELATION}, at most ${capPct}%); countries at war with you or in a coalition against you vote against.${lobbyText.en}${repText.en}${sideText.en} The resolution with the majority passes; on a tie the other one passes. It lasts ${C.DURATION} days.`,
    },
    relationLabel: "congress",
  };
  currentChoices = [a, b].map((r, i) => {
    const other = i === 0 ? b : a;
    return {
      title: { tr: `${r.icon} ${r.name.tr}`, en: `${r.icon} ${r.name.en}` },
      effect: {},
      detail: pick(r.text),
      apply: (st) => {
        const res = C.vote(st, r.id, other.id, guests);
        if (res.ok)
          addEvent(
            "🏛",
            tl(
              `Kongre kararı: ${res.passed.name.tr}`,
              `Congress resolution: ${res.passed.name.en}`,
            ),
            `${pick(res.passed.text)} ${tl(resultLine(res, true), resultLine(res, false))}`,
            "diplomasi",
          );
      },
    };
  });
  state.eventWasPaused = state.paused;
  state.paused = true;
  elements.eventTitle.textContent = pick(currentEvent.title);
  elements.eventDescription.textContent = pick(currentEvent.description);
  elements.eventChoices.innerHTML = currentChoices
    .map(
      (choice, index) => `
    <button class="event-choice" type="button" data-choice="${index}">
      <strong>${escapeHtml(pick(choice.title))}</strong><small>${escapeHtml(choice.detail)}</small>
    </button>
  `,
    )
    .join("");
  elements.eventDialog.showModal();
  playSfx("event");
}

// 0.41.0 — kişisel zafer hedefi (B13).
function handleGoal() {
  const G = globalThis.YeniUfuklarData.goals;
  if (!G) return;
  const ev = G.tickDaily(state);
  if (!ev) return;
  const pick = globalThis.YeniUfuklarData.i18n.pick;
  if (ev.type === "won") {
    const title = {
      tr: `🏆 Hedefine ulaştın: ${ev.goal.name.tr}`,
      en: `🏆 Goal reached: ${ev.goal.name.en}`,
    };
    const goalText = G.textOf?.(state.goal) ?? ev.goal.text;
    const text = {
      tr: `${goalText.tr} Bunu ${state.day}. günde başardın. Oyun sürüyor; Kayıtlar sekmesinden yeni bir hedef seçebilirsin.`,
      en: `${goalText.en} You did it on day ${state.day}. The game goes on; pick a new goal in the Records tab.`,
    };
    addEvent("🏆", pick(title), pick(text), "sistem");
    if (!currentEvent && !anyDialogOpen())
      openInfoDialog(title, text, { tr: "Devam et", en: "Carry on" });
    playSfx("success");
  } else {
    const title = tl(
      `Hedefe ulaşılamadı: ${ev.goal.name.tr}`,
      `Goal missed: ${ev.goal.name.en}`,
    );
    addEvent(
      "⌛",
      title,
      tl(
        "Kayıtlar sekmesinden yeni bir hedef seçebilirsin.",
        "You can pick a new goal in the Records tab.",
      ),
      "sistem",
    );
    showToast(title, true);
  }
  render();
}

document.getElementById("goal-body")?.addEventListener("click", (event) => {
  const G = globalThis.YeniUfuklarData.goals;
  if (!G || !state) return;
  const chooseBtn = event.target.closest("[data-goal-choose]");
  if (chooseBtn) {
    const res = G.choose(state, chooseBtn.dataset.goalChoose);
    if (res.ok) {
      addEvent(
        res.goal.icon,
        tl(`Yeni hedef: ${res.goal.name.tr}`, `New goal: ${res.goal.name.en}`),
        globalThis.YeniUfuklarData.i18n.pick(
          G.textOf?.(state.goal) ?? res.goal.text,
        ),
        "sistem",
      );
      render();
    } else if (res.error === "early") {
      // 0.76.0 — madde 3: büyüme hedefi 180. günden önce seçilemez.
      showToast(
        tl(
          `Bu hedef ${G.BUYUME_MIN_DAY}. günden önce seçilemez (${res.days} gün kaldı).`,
          `This goal cannot be chosen before day ${G.BUYUME_MIN_DAY} (${res.days} days left).`,
        ),
        true,
      );
    } else if (res.error === "era") {
      // 0.94.0 — Ö27: "Akıllı ülke" Yapay zekâ çağında seçilir.
      showToast(
        globalThis.YeniUfuklarData.i18n
          .t("goal.eraToast")
          .replace("{n}", String(res.days)),
        true,
      );
    }
    return;
  }
  if (event.target.closest("[data-goal-drop]")) {
    G.drop(state);
    render();
  }
});

// 0.40.0 — hikâye zinciri adımı: seçimli pencere ya da son sonucu.
function handleStory() {
  const S = globalThis.YeniUfuklarData.stories;
  if (!S) return;
  const due = S.due(state);
  if (!due) return;
  if (due.start) S.begin(state, Math.random);
  const cur = S.current(state);
  if (!cur) return;
  const pick = globalThis.YeniUfuklarData.i18n.pick;
  const stepNo = cur.index + 1;
  const title = {
    tr: `${cur.story.icon} ${cur.story.name.tr} · ${stepNo}/3`,
    en: `${cur.story.icon} ${cur.story.name.en} · ${stepNo}/3`,
  };
  if (cur.final) {
    currentEvent = { title, description: cur.text };
    currentChoices = [
      {
        title: { tr: "Sonucu gör", en: "See the outcome" },
        effect: {},
        detail: storyEffectText(cur.effect),
        apply: (st) => S.choose(st),
      },
    ];
  } else {
    currentEvent = { title, description: cur.text };
    currentChoices = cur.choices.map((choice) => ({
      title: choice.title,
      effect: {},
      detail: `${pick(choice.detail)} ${tl(`Devamı yaklaşık ${choice.wait} gün sonra.`, `It continues in about ${choice.wait} days.`)}`,
      apply: (st) => S.choose(st, choice.id),
    }));
  }
  state.eventWasPaused = state.paused;
  state.paused = true;
  elements.eventTitle.textContent = pick(title);
  elements.eventDescription.textContent = pick(cur.text);
  elements.eventChoices.innerHTML = currentChoices
    .map(
      (choice, index) => `
    <button class="event-choice" type="button" data-choice="${index}">
      <strong>${escapeHtml(pick(choice.title))}</strong><small>${escapeHtml(choice.detail)}</small>
    </button>
  `,
    )
    .join("");
  elements.eventDialog.showModal();
  playSfx("event");
}

function storyEffectText(effect) {
  if (!effect) return "";
  const parts = [];
  const price = (v) => globalThis.YeniUfuklarData.config.price(state, v);
  if (effect.money)
    parts.push(
      `${tl("Hazine", "Treasury")} ${formatMoney(price(effect.money), { signed: true })}`,
    );
  if (effect.stability)
    parts.push(
      `${tl("İstikrar", "Stability")} ${effect.stability > 0 ? "+" : ""}${effect.stability}`,
    );
  if (effect.science)
    parts.push(
      `${tl("Bilim", "Science")} ${effect.science > 0 ? "+" : ""}${effect.science}`,
    );
  if (effect.relations)
    parts.push(
      `${tl("İlişkiler", "Relations")} ${effect.relations > 0 ? "+" : ""}${effect.relations}`,
    );
  for (const [id, v] of Object.entries(effect.factions ?? {}))
    parts.push(
      `${globalThis.YeniUfuklarData.i18n.t(`fac.${id}`)} ${v > 0 ? "+" : ""}${v}`,
    );
  return parts.join(" · ");
}

function announceFactionDemand(ev) {
  const i18n = globalThis.YeniUfuklarData.i18n;
  const { fac, what } = demandText(ev.demand);
  if (ev.type === "new") {
    const title = i18n.t("facd.newTitle").replace("{f}", fac);
    const detail = i18n
      .t("facd.newDetail")
      .replace("{w}", what)
      .replace("{d}", String(ev.demand.until - ev.demand.day));
    addEvent("✋", title, detail, "hizip");
    showToast(`${title}: ${what}`);
  } else if (ev.type === "met") {
    const title = i18n.t("facd.metTitle").replace("{f}", fac);
    addEvent("✓", title, i18n.t("facd.metDetail"), "hizip");
    showToast(title);
    playSfx("success");
  } else {
    const title = i18n.t("facd.failTitle").replace("{f}", fac);
    addEvent(
      "✕",
      title,
      i18n.t(ev.demand.kind === "law" ? "facd.failLaw" : "facd.failDetail"),
      "hizip",
    );
    showToast(title, true);
  }
  renderFactions();
}

// 0.29.0 — açılış ekranındaki "Devam et".
document.getElementById("continue-button")?.addEventListener("click", () => {
  const box = document.getElementById("setup-continue");
  if (box?.dataset.live === "1" && state) {
    setDialog(false);
    render();
    return;
  }
  void loadGame().then(() => {
    if (state) setDialog(false);
  });
});

// 0.28.0 — kilitli başarımları göster/gizle.
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-ach-locked]");
  if (!button) return;
  achievementsShowLocked = button.dataset.achLocked === "show";
  renderAchievements();
});

// 0.37.0 — telefon: uzun sekmelerde kartlar başlığından açılıp kapanır
// (her grubun ilk kartı açık başlar; seçim tarayıcıda saklanır). Geniş
// ekranda düğmeler gizli ve kapatma kuralı uygulanmaz.
const PANEL_COLLAPSE_KEY = "nova-panel-collapse";
// Her grubun en çok kullanılan kartı açık başlar.
const PANEL_OPEN_BY_DEFAULT = [
  "map-panel",
  "projects-panel",
  "nation-panel",
  "military-panel",
  "diplomacy-panel",
  "research-panel",
  "chronicle-panel",
];
function panelCollapseStore() {
  try {
    const raw = window.localStorage.getItem(PANEL_COLLAPSE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
function panelKey(panel) {
  return (
    panel.id ||
    [...panel.classList].find((c) => c.endsWith("-panel")) ||
    panel.dataset.group
  );
}
function setupPanelCollapse() {
  const i18n = globalThis.YeniUfuklarData.i18n;
  const store = panelCollapseStore();
  const firstOfGroup = new Set();
  document.querySelectorAll(".stage > .panel[data-group]").forEach((panel) => {
    if (panel.id === "tutorial-panel" || panel.querySelector(".panel-collapse"))
      return;
    const head = panel.querySelector(
      ":scope > .panel-heading, :scope > h2, :scope > header",
    );
    if (!head) return;
    head.classList.add("collapse-head");
    const key = panelKey(panel);
    const group = panel.dataset.group;
    const isFirst =
      !firstOfGroup.has(group) &&
      !PANEL_OPEN_BY_DEFAULT.some((c) =>
        document.querySelector(`.stage > .${c}[data-group="${group}"]`),
      );
    firstOfGroup.add(group);
    const openByDefault = PANEL_OPEN_BY_DEFAULT.some((c) =>
      panel.classList.contains(c),
    );
    const collapsed =
      key in store ? Boolean(store[key]) : !(openByDefault || isFirst);
    panel.classList.toggle("is-collapsed", collapsed);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "panel-collapse";
    const sync = () => {
      const closed = panel.classList.contains("is-collapsed");
      button.textContent = closed ? "▸" : "▾";
      button.setAttribute("aria-expanded", String(!closed));
      // 0.95.0 — dil değişince i18n.apply() etiketi yeniler (madde 56).
      const labelKey = closed ? "panel.expand" : "panel.collapse";
      button.dataset.i18nAttr = `aria-label:${labelKey}`;
      button.setAttribute("aria-label", i18n.t(labelKey));
    };
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      panel.classList.toggle("is-collapsed");
      const next = panelCollapseStore();
      next[key] = panel.classList.contains("is-collapsed");
      try {
        window.localStorage.setItem(PANEL_COLLAPSE_KEY, JSON.stringify(next));
      } catch {
        // Depolama kapalıysa yalnız bu oturumda geçerli.
      }
      sync();
    });
    sync();
    head.appendChild(button);
  });
}
setupPanelCollapse();

// 0.37.0 — telefonda ülke kartı önce 6 ana bilgiyi gösterir.
// 0.0.0-a26 — Y9: bilgi satırları kart açılınca kurulur (worldmap.js
// CARD_ROWS); ana bilgiler orada `key-stat` alır.
document.getElementById("map-card-more")?.addEventListener("click", (event) => {
  event.stopPropagation();
  const card = document.getElementById("map-country-card");
  if (!card) return;
  const open = card.classList.toggle("is-expanded");
  const button = event.currentTarget;
  button.setAttribute("aria-expanded", String(open));
  button.textContent = globalThis.YeniUfuklarData.i18n.t(
    open ? "world.lessStats" : "world.moreStats",
  );
});
