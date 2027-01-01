"use strict";

const {
  STARTING_TREASURY,
  TICK_DURATION,
  DAY_MILESTONES,
  EVENT_SEVERITY_DAY_FACTOR,
  SAVE_KEY,
  difficultySettings,
  DEFAULT_MODE,
  LEGACY_MODE,
  isMode,
  dayLimitFor,
} = globalThis.YeniUfuklarData.config;

// İstikrar 0'a inebilir (yenilgi koşulları actions.js'te).
function clampStability(value) {
  return Math.max(0, Math.min(100, value));
}
const { countries, projects, researchTopics, regions, randomEvents } =
  globalThis.YeniUfuklarData;
const { createHistoryEntry, pushHistory, historySeries, sparklinePoints } =
  globalThis.YeniUfuklarData.history;
const { achievements } = globalThis.YeniUfuklarData;
const { evaluateAchievements, achievementById } =
  globalThis.YeniUfuklarData.achievementEngine;
const { resolveShortcut } = globalThis.YeniUfuklarData.shortcuts;
const { getAdvisorTip } = globalThis.YeniUfuklarData.advisor;
const {
  play: playSfx,
  isEnabled: sfxEnabled,
  setEnabled: setSfxEnabled,
  startMusic,
  isMusicEnabled,
  setMusicEnabled,
} = globalThis.YeniUfuklarData.sfx;
const war = globalThis.YeniUfuklarData.war;

const elements = {
  day: document.querySelector("#day-count"),
  mapDate: document.querySelector("#map-date"),
  pauseButton: document.querySelector("#pause-button"),
  pauseIcon: document.querySelector("#pause-icon"),
  saveButton: document.querySelector("#save-button"),
  loadButton: document.querySelector("#load-button"),
  saveIndicator: document.querySelector("#save-indicator"),
  muteButton: document.querySelector("#mute-button"),
  musicButton: document.querySelector("#music-button"),
  muteIcon: document.querySelector("#mute-icon"),
  exportButton: document.querySelector("#export-button"),
  importButton: document.querySelector("#import-button"),
  importFile: document.querySelector("#import-file"),
  speed: document.querySelector("#speed-select"),
  difficulty: document.querySelector("#difficulty-select"),
  taxPolicy: document.querySelector("#tax-policy"),
  exportFood: document.querySelector("#export-food"),
  kronikType: document.querySelector("#kronik-type"),
  kronikDay: document.querySelector("#kronik-day"),
  kronikClear: document.querySelector("#kronik-clear"),
  kronikList: document.querySelector("#chronicle-list"),
  kronikEmpty: document.querySelector("#chronicle-empty"),
  kronikCount: document.querySelector("#kronik-count"),
  kronikMore: document.querySelector("#kronik-more"),
  alertsMutes: document.querySelector("#alerts-mutes"),
  alertsList: document.querySelector("#alerts-list"),
  alertsEmpty: document.querySelector("#alerts-empty"),
  alertsClear: document.querySelector("#alerts-clear"),
  spyCounterLevel: document.querySelector("#spy-counter-level"),
  spyCounterBuy: document.querySelector("#spy-counter-buy"),
  spyPending: document.querySelector("#spy-pending"),
  factionsList: document.querySelector("#factions-list"),
  taxList: document.querySelector("#tax-list"),
  taxSummary: document.querySelector("#tax-summary"),
  taxEffects: document.querySelector("#tax-effects"),
  taxChain: document.querySelector("#tax-chain"),
  taxApply: document.querySelector("#tax-apply"),
  taxReset: document.querySelector("#tax-reset"),
  taxNote: document.querySelector("#tax-note"),
  taxHistoryList: document.querySelector("#tax-history-list"),
  ministryList: document.querySelector("#ministry-list"),
  ministryHistoryList: document.querySelector("#ministry-history-list"),
  proposalBlock: document.querySelector("#proposal-block"),
  proposalList: document.querySelector("#proposal-list"),
  routesList: document.querySelector("#routes-list"),
  themeButton: document.querySelector("#theme-button"),
  tutPanel: document.querySelector("#tutorial-panel"),
  tutStrip: document.querySelector("#tut-strip"),
  tutStripText: document.querySelector("#tut-strip-text"),
  profileButton: document.querySelector("#profile-button"),
  scenarioPicker: document.querySelector("#scenario-picker"),
  profileDialog: document.querySelector("#profile-dialog"),
  profileClose: document.querySelector("#profile-close"),
  profileDone: document.querySelector("#profile-done"),
  profileStats: document.querySelector("#profile-stats"),
  tutProgress: document.querySelector("#tut-progress"),
  tutIcon: document.querySelector("#tut-icon"),
  tutStepTitle: document.querySelector("#tut-step-title"),
  tutStepDetail: document.querySelector("#tut-step-detail"),
  tutPrimary: document.querySelector("#tut-primary"),
  tutSkip: document.querySelector("#tut-skip"),
  themeIcon: document.querySelector("#theme-icon"),
  policyDescription: document.querySelector("#policy-description"),
  newGame: document.querySelector("#new-game-button"),
  countryPill: document.querySelector("#country-pill"),
  countryFlag: document.querySelector("#country-flag"),
  countryName: document.querySelector("#country-name"),
  countryCapital: document.querySelector("#country-capital"),
  money: document.querySelector("#money-value"),
  food: document.querySelector("#food-value"),
  science: document.querySelector("#science-value"),
  moneyNote: document.querySelector("#money-note"),
  foodNote: document.querySelector("#food-note"),
  scienceNote: document.querySelector("#science-note"),
  moneyTrend: document.querySelector("#money-trend"),
  foodTrend: document.querySelector("#food-trend"),
  scienceTrend: document.querySelector("#science-trend"),
  profileFlag: document.querySelector("#profile-flag"),
  profileCountry: document.querySelector("#profile-country"),
  profileCapital: document.querySelector("#profile-capital"),
  population: document.querySelector("#population-value"),
  stability: document.querySelector("#stability-value"),
  stabilityMeter: document.querySelector("#stability-meter"),
  tech: document.querySelector("#tech-value"),
  status: document.querySelector("#status-badge"),
  historyList: document.querySelector("#history-list"),
  historyCount: document.querySelector("#history-count"),
  achievementList: document.querySelector("#achievement-list"),
  achievementCount: document.querySelector("#achievement-count"),
  advisorTip: document.querySelector("#advisor-tip"),
  eventList: document.querySelector("#event-list"),
  eventCount: document.querySelector("#event-count"),
  regionList: document.querySelector("#region-list"),
  regionSelection: document.querySelector("#region-selection"),
  researchLevel: document.querySelector("#research-level"),
  researchList: document.querySelector("#research-list"),
  diplomacyList: document.querySelector("#diplomacy-list"),
  toast: document.querySelector("#toast"),
  setup: document.querySelector("#setup-dialog"),
  eventDialog: document.querySelector("#event-dialog"),
  eventTitle: document.querySelector("#event-title"),
  eventDescription: document.querySelector("#event-description"),
  eventChoices: document.querySelector("#event-choices"),
  countryPicker: document.querySelector("#country-picker"),
  startButton: document.querySelector("#start-button"),
  dialogClose: document.querySelector("#dialog-close"),
  resultDialog: document.querySelector("#result-dialog"),
  resultKicker: document.querySelector("#result-kicker"),
  resultTitle: document.querySelector("#result-title"),
  resultSummary: document.querySelector("#result-summary"),
  resultStats: document.querySelector("#result-stats"),
  resultNewGame: document.querySelector("#result-new-game"),
  resultClose: document.querySelector("#result-close"),
  mapCard: document.querySelector("#map-country-card"),
  mapCardFlag: document.querySelector("#map-card-flag"),
  mapCardName: document.querySelector("#map-card-name"),
  mapCardDetail: document.querySelector("#map-card-detail"),
};

let state = null;
let selectedCountryId = null;
let ticker = null;
let toastTimer = null;
let events = [];
let currentEvent = null;
let currentChoices = [];
let saveWarningShown = false;
let resultShown = false;
let activeSideTab = "ekonomi";
// Kronik sayfada en son CHRONICLE_PAGE kaydı gösterir; "daha eski" düğmesi
// sınırı bir sayfa artırır. Hepsi birden çizilince uzun oyunda Kayıtlar
// grubu 1.800+ öğeye çıkıyor, sayfa 2.100 sınırını aşıyordu.
// 0.28.0: 20 → 12 (Kayıtlar 2. yılda 2.100 öğe sınırını aşıyordu).
const CHRONICLE_PAGE = 12;
let chronicleFilter = { type: "all", day: "", limit: CHRONICLE_PAGE };
// FAZ B1 — vergi taslağı: onaylanana kadar değişiklikler burada durur.
let taxDraft = null;
// FAZ B3 — açık bakanlık satırı (aday listesi hangisi açıksa).
let openMinistry = null;
// 0.25.0 — maden tablosu: keşfedilmemiş yatakların tamamı gösteriliyor mu.
let minesShowAll = false;
// 0.25.0 — üst çubuktaki düzenli günlük hazine hızı (defterde de gösterilir).
let lastMoneyRate = NaN;
// 0.25.0 — mega proje ilk basış uyarısı ({ id, text }); kartta gösterilir.
let megaWarning = null;

// Hiçbir karar karşılanamıyorsa pencerenin kilitlenmemesi için her zaman
// seçilebilir bir yedek seçenek sunulur (soft-lock önlemi).
const eventFallbackChoice = {
  title: { tr: "Beklemeyi seç", en: "Choose to wait" },
  detail: {
    tr: "Olayı izle; karar bir sonraki güne ertelenir.",
    en: "Watch the event; the decision is postponed to the next day.",
  },
  effect: {},
};

function countryById(id) {
  return countries.find((country) => country.id === id);
}

// 0.26.0: yüzde Türkçede "%45", İngilizcede "45%" yazılır (oyunda iki biçim
// karışıktı: istikrar "80%", enflasyon "%35").
// 0.28.0: kilitli başarımlar yalnız istenince çizilir.
let achievementsShowLocked = false;

// 0.28.0: sabit Türkçe metinlerin İngilizce karşılığı (dil İngilizceyse).
function tl(tr, en) {
  return globalThis.YeniUfuklarData?.i18n?.getLang?.() === "en" ? en : tr;
}

// 0.27.0: akın iki tıkla onaylanır; ilk tık burada bekler (6 saniye).
let pendingRaid = null;

// 0.95.0 — madde 55–56: sayı dilin biçimiyle yazılır (EN "185,705",
// TR "185.705"); yüzdede eksi işareti başa gelir ("−%23", EN "−23%"),
// ondalık sayı dilin ayırıcısıyla ("%1,8", EN "1.8%").
function numberLocale() {
  return globalThis.YeniUfuklarData?.i18n?.getLang?.() === "en"
    ? "en-US"
    : "tr-TR";
}

function formatPercent(value) {
  const lang = globalThis.YeniUfuklarData?.i18n?.getLang?.() ?? "tr";
  let text;
  let negative = false;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "—";
    text = Math.abs(value).toLocaleString(numberLocale(), {
      maximumFractionDigits: 1,
    });
    negative = value < 0 && /[1-9]/.test(text);
  } else {
    text = String(value ?? "");
    if (text === "—" || text === "") return text || "—";
    const sign = /^\s*[-−]\s*/.exec(text);
    if (sign) {
      text = text.slice(sign[0].length);
      negative = /[1-9]/.test(text);
    }
  }
  const minus = negative ? "−" : "";
  return lang === "en" ? `${minus}${text}%` : `${minus}%${text}`;
}

function formatNumber(value) {
  return new Intl.NumberFormat(numberLocale(), {
    maximumFractionDigits: 0,
  }).format(Math.floor(value));
}

// Hazine tutarlarını oyuncunun ülkesinin parasıyla (piyasa kuruyla) yazar:
// "₺16,6 milyar", "$790,0 milyon". Oyun içi değer (birim) her ülkede aynıdır.
globalThis.YeniUfuklarData.i18n?.setMoneyFormatter?.((value) =>
  formatMoney(value),
);
// 0.35.0 — sabit bedeller gelirle büyür; sözlükteki "¤150" yazıları da.
// 0.80.0 — madde 20: ölçeğin kaynağı brüt yapısal gelir (yasa parası
// hariç); config 30 günlük kayan ortalamasını alır.
globalThis.YeniUfuklarData.config.setIncomeProvider?.((game) =>
  Math.max(0, grossRates(game).money),
);
globalThis.YeniUfuklarData.i18n?.setPriceScale?.(
  () => globalThis.YeniUfuklarData.config.costScale?.(state) ?? 1,
);
function price(base) {
  return globalThis.YeniUfuklarData.config.price?.(state, base) ?? base;
}

function formatMoney(value, options = {}) {
  const currency = globalThis.YeniUfuklarData.currency;
  if (!currency) return formatNumber(value);
  return currency.format(
    state ?? { countryId: selectedCountryId },
    value,
    options,
  );
}

const fiscalPolicies = {
  balanced: {
    income: 1,
    stability: 0,
    get description() {
      return tl(
        "Gelir ve istikrar arasında dengeli yaklaşım; ek bonus veya ceza yok.",
        "A balanced approach between income and stability; no extra bonus or penalty.",
      );
    },
  },
  growth: {
    income: 1.15,
    stability: -0.1,
    get description() {
      return tl(
        "Gelir %15 artar; büyümenin istikrar üzerindeki günlük baskısı hafiftir.",
        "Income +15%; growth puts light daily pressure on stability.",
      );
    },
  },
  austerity: {
    income: 0.95,
    stability: 0.15,
    get description() {
      return tl(
        "Gelir yalnızca %5 azalır; tasarruf istikrarı kademeli olarak güçlendirir.",
        "Income falls only 5%; saving slowly strengthens stability.",
      );
    },
  },
  welfare: {
    income: 0.9,
    stability: 0.3,
    get description() {
      return tl(
        "Gelir %10 azalır; sosyal refah istikrarı daha güçlü biçimde artırır.",
        "Income −10%; social welfare raises stability more strongly.",
      );
    },
  },
};

// FAZ5: rota bazlı ticaret akışı — kesik rota0, koruma savaşta0.5.
function routeIncome(game, treaties) {
  const routesApi = globalThis.YeniUfuklarData?.routes;
  if (!routesApi) return treaties.filter((entry) => entry.trade).length;
  // 0.50.0 — anlaşmanın gümrüğü ve süresi akışı değiştirir.
  const deals = globalThis.YeniUfuklarData?.tradeDeals;
  return treaties.reduce(
    (sum, entry) =>
      entry.trade
        ? sum +
          routesApi.flowFactor(game, entry.countryId) *
            (deals?.flowFactor?.(game, entry.countryId) ?? 1)
        : sum,
    0,
  );
}

// Sanayiye bağlı ek gıda talebi (ilk 9 sanayide 0 ile 4 arası).
function foodDemand(game) {
  const industry = Math.max(0, Number(game?.industry) || 0);
  return Math.floor(Math.sqrt(industry) * 1.5);
}

// Yatırım fiyatı: taban × hizip çarpanı × aynı türden ayakta olan tesis
// sayısı. Deprem ya da darbe tesisleri yıkınca fiyat da geri düşer.
const PROJECT_STAT = {
  industry: "industry",
  power: "power",
  farm: "farms",
  lab: "labs",
};
const PROJECT_FREE_COUNT = 10; // ilk 10 tesis taban fiyattan

function builtCount(game, projectId) {
  const stat = PROJECT_STAT[projectId];
  if (stat)
    return Math.max(0, (Number(game?.[stat]) || 0) - PROJECT_FREE_COUNT);
  let total = 0;
  for (const region of game?.regions ?? []) {
    total += Number(region?.buildings?.[projectId]) || 0;
  }
  return total;
}

// 0.27.0 — geç oyunda yatırım ekonomiyle birlikte pahalanır: bedel en az
// birkaç günlük gelir kadar (180. günden sonra 180 gün içinde yavaşça devreye
// girer). Eskiden Türkiye 2. yıl sonunda ₺8,8 trilyon hazineyle ₺8–20
// milyarlık (binde 2) yatırımlar yapıyor, para anlamını yitiriyordu.
const incomeCostCache = new WeakMap();
function dailyIncomeForCost(game) {
  const hit = incomeCostCache.get(game);
  if (hit && hit.day === game.day) return hit.value;
  let value;
  try {
    value = Math.max(0, Number(ratesFor(game).money) || 0);
  } catch {
    value = 0;
  }
  incomeCostCache.set(game, { day: game.day, value });
  return value;
}

// 0.0.0-a26 — madde 30: yatırım tabanı yasaların getirdiği parayı saymaz
// (ekonominin kendi gelirine bakar). Para yasalarıyla net gelir brütün
// ~1,5 katına çıkan ekonomistte sanayi tabanı o kadar pahalıydı: 90. günde
// sanayi 54–75 günde ödüyordu (kabul 40–60). Bedeli olan (eksi) yasalar
// düşülmez; refah yasası seçen oyuncunun bedeli değişmez.
function investIncomeForCost(game) {
  const net = dailyIncomeForCost(game);
  let law;
  try {
    law = Number(globalThis.YeniUfuklarData.laws?.dailyEffects?.(game)?.money);
  } catch {
    law = 0;
  }
  return Math.max(0, net - (Number.isFinite(law) && law > 0 ? law : 0));
}

// 0.62.0 — bir sanayi bölgesi daha kurulursa günlük gelir ne kadar artar.
// Gün başına bir kez hesaplanır (yatırım kartı ve bedel aynı sayıyı kullanır).
const industryReturnCache = new WeakMap();
function industryReturn(game) {
  if (!game || typeof game !== "object") return 0;
  const hit = industryReturnCache.get(game);
  if (hit && hit.day === game.day && hit.industry === game.industry)
    return hit.value;
  const industry = Number(game.industry) || 0;
  let value;
  try {
    const before = Math.max(0, Number(ratesFor(game).money) || 0);
    game.industry = industry + 1;
    value = Math.max(0, (Number(ratesFor(game).money) || 0) - before);
  } catch {
    value = 0;
  } finally {
    game.industry = industry;
  }
  industryReturnCache.set(game, { day: game.day, industry, value });
  return value;
}

// 0.83.0 — Ö15: ihracat limanı ticaret ortağı başına kalıcı gelir verir.
// Her liman, her ticaret akışı birimi (ortak; gümrük ve kesik rota akışı
// değiştirir) için gelire PORT_TRADE_SHARE kadar pay katar; liman çoğaldıkça
// katkı azalır (ports / (1 + ports / PORT_DIMINISH)), ortak başına toplam
// en çok PORT_TRADE_SHARE × PORT_DIMINISH (%4) olur, beş ortakla en çok %20.
// Ticaret anlaşması yoksa liman gelir vermez. Eskiden liman yalnız tek
// seferlik +90 ve +4 istikrar veriyordu; tüccar 10 yılda 500'ü aşkın liman
// kuruyordu. Pay gelirle büyüdüğü için geri dönüş her dönemde aynı ölçekte.
// 0.0.0-a26 — Y10: pay 0,004'ten 0,006'ya (ortak başına en çok %6, beş
// ortakla %30). Üç ticaret ortağıyla ilk liman 512 günde ödüyordu, tüccarın
// yatırımı ekonomiyi büyütmüyordu; şimdi ~345 gün.
const PORT_TRADE_SHARE = 0.006;
const PORT_DIMINISH = 10;
function portTradeFactor(game, flow) {
  const ports = builtCount(game, "port");
  const f = Number(flow) || 0;
  if (!(ports > 0) || !(f > 0)) return 1;
  return 1 + (PORT_TRADE_SHARE * f * ports) / (1 + ports / PORT_DIMINISH);
}

// 0.83.0 — bir liman daha kurulursa günlük gelir ne kadar artar (kartta
// geri dönüş). Liman payı gelirin çarpanı olduğundan fark çarpan oranından
// hesaplanır (gelir hesabının tam sayıya yuvarlaması erken oyunda küçük
// farkı sıfırlıyordu).
const portReturnCache = new WeakMap();
function portReturn(game) {
  if (!game || typeof game !== "object") return 0;
  const ports = builtCount(game, "port");
  const flow = routeIncome(game, game.diplomacy ?? []);
  const hit = portReturnCache.get(game);
  if (hit && hit.day === game.day && hit.ports === ports && hit.flow === flow)
    return hit.value;
  let value = 0;
  if (flow > 0) {
    try {
      const income = Math.max(0, Number(ratesFor(game).money) || 0);
      const f0 = portTradeFactor(game, flow);
      const f1 =
        1 +
        (PORT_TRADE_SHARE * flow * (ports + 1)) /
          (1 + (ports + 1) / PORT_DIMINISH);
      value = Math.max(0, income * (f1 / f0 - 1));
    } catch {
      value = 0;
    }
  }
  portReturnCache.set(game, { day: game.day, ports, flow, value });
  return value;
}

// 0.75.0 — Ö23: mega proje bitince günlük gelir ne kadar artar (yalnız
// gelir çarpanı; m.income). Gün ve çarpan değişmedikçe yeniden hesaplanmaz.
const megaReturnCache = new WeakMap();
function megaReturn(game, mega) {
  const factor = Number(mega?.income);
  if (!game || typeof game !== "object" || !(factor > 1)) return 0;
  const multipliers = game.multipliers;
  if (!multipliers || typeof multipliers !== "object") return 0;
  const mult = Number(multipliers.money) || 1;
  let byId = megaReturnCache.get(game);
  if (!byId || byId.day !== game.day || byId.mult !== mult) {
    byId = { day: game.day, mult, values: {} };
    megaReturnCache.set(game, byId);
  }
  if (Object.hasOwn(byId.values, mega.id)) return byId.values[mega.id];
  let value;
  try {
    const before = Math.max(0, Number(ratesFor(game).money) || 0);
    multipliers.money = mult * factor;
    value = Math.max(0, (Number(ratesFor(game).money) || 0) - before);
  } catch {
    value = 0;
  } finally {
    multipliers.money = mult;
  }
  byId.values[mega.id] = value;
  return value;
}

// 0.68.0 — B11: ticaret ve gümrük düğmelerinde gerçek günlük gelir farkı.
// Ticaret açılırsa (tariff boşsa) ya da gümrük değişirse günlük gelir ne
// kadar değişir; durum hesaptan sonra eski hâline döner.
function tradeGain(game, countryId, tariff) {
  const rel = game?.diplomacy?.find((d) => d.countryId === countryId);
  if (!rel) return 0;
  const hadDeals = game.tradeDeals && typeof game.tradeDeals === "object";
  const hadDeal = Boolean(hadDeals && game.tradeDeals[countryId]);
  const wasTrade = rel.trade;
  const oldTariff = hadDeal ? game.tradeDeals[countryId].tariff : null;
  if (tariff ? !hadDeal || !wasTrade : wasTrade) return 0;
  let value;
  try {
    const before = Number(ratesFor(game).money) || 0;
    if (tariff) game.tradeDeals[countryId].tariff = tariff;
    else rel.trade = true;
    value = (Number(ratesFor(game).money) || 0) - before;
  } catch {
    value = 0;
  } finally {
    rel.trade = wasTrade;
    if (hadDeal) game.tradeDeals[countryId].tariff = oldTariff;
    else if (game.tradeDeals?.[countryId] && !wasTrade)
      delete game.tradeDeals[countryId];
  }
  return value;
}

// 0.62.0 — sanayinin bedeli getirisinin en çok bu kadar günü olur. Eskiden
// bedel "4 günlük gelir" idi ama bir bölgenin getirisi sanayi çoğaldıkça
// payı küçülüyordu: ABD zor 750. günde geri dönüş ~1.050 gündü ve 300.
// günden sonra yatırım duruyordu.
const INDUSTRY_PAYBACK_MAX = 300;
// 0.94.0 — Ö27: Akıllı fabrika kendini en erken/en geç bu kadar günde
// öder (kalabalık bölge ve hizip çarpanı hariç).
const SMART_FACTORY_PAYBACK_MIN = 60;
const SMART_FACTORY_PAYBACK_MAX = 180;

function projectCost(game, projectId) {
  const project = globalThis.YeniUfuklarData.projects?.[projectId];
  if (!project) return Infinity;
  const config = globalThis.YeniUfuklarData.config;
  const factor = game
    ? (globalThis.YeniUfuklarData.factions?.costFactor?.(game) ?? 1)
    : 1;
  const regionFactor = game
    ? (globalThis.YeniUfuklarData.regionRules?.specialtyFactor?.(
        game,
        projectId,
      ) ?? 1)
    : 1;
  const base =
    project.money *
    factor *
    regionFactor *
    config.projectCostMultiplier(builtCount(game, projectId));
  const days = config.PROJECT_INCOME_DAYS?.[projectId] ?? 0;
  const ramp = game ? (config.projectIncomeRamp?.(game.day) ?? 0) : 0;
  const floor =
    days > 0 && ramp > 0
      ? days * ramp * investIncomeForCost(game) * factor * regionFactor
      : 0;
  let cost = Math.max(base, floor);
  // 0.83.0 — madde 60: tavan sonuca uygulanır. Eskiden yalnız gelir
  // tabanını kırpıyordu; taban bedel (240 × (1 + 0,03 × (n − 10))) tavanı
  // geçince ekonomistin sanayisi 412–476 günde kendini ödüyordu. Bölge ve
  // hizip indirimi tavanda da geçerli, pahalandırma tavanı aşamaz.
  if (projectId === "industry" && game) {
    const cap =
      industryReturn(game) *
      INDUSTRY_PAYBACK_MAX *
      Math.min(1, factor * regionFactor);
    if (cap > 0) cost = Math.min(cost, cap);
  }
  // 0.94.0 — Ö27: Akıllı fabrikanın (sanayi +2) tabanı getirisine
  // bağlı: bedel "günlük gelir artışı × 60–180 gün" bandında kalır. Sanayisi
  // az ülkede sanayi bölgesi daha kârlı kalır (fabrika gelişmiş ekonominin
  // yatırımıdır), sanayisi çok ülkede fabrika 180 günde kendini öder.
  if (project.industry > 0 && projectId !== "industry" && game) {
    const ret = industryReturn(game) * project.industry * factor * regionFactor;
    if (ret > 0)
      cost = Math.max(
        base,
        Math.min(
          Math.max(floor, ret * SMART_FACTORY_PAYBACK_MIN),
          ret * SMART_FACTORY_PAYBACK_MAX,
        ),
      );
  }
  // 0.91.0 — Ö30: krizde yıkılan tesis 30 gün yarı fiyatına kurulur.
  const rebuild = game
    ? (globalThis.YeniUfuklarData.crises?.rebuildFactor?.(game, projectId) ?? 1)
    : 1;
  return Math.floor(cost * rebuild);
}

// 0.47.0 — araştırma bedeli: çağ konularında bilim bedeli günlük bilim
// üretimiyle, hazine bedeli gelirle büyür.
function researchCostOf(game, topic) {
  if (!topic) return { science: 0, money: 0 };
  if (!topic.era) return { science: topic.cost, money: topic.money };
  const daily = game ? Math.max(0, Number(ratesFor(game).science) || 0) : 0;
  const price = globalThis.YeniUfuklarData.config?.price;
  return {
    science: Math.max(topic.cost, Math.round(daily * (topic.costDays || 0))),
    money: Math.round(price ? price(game, topic.money) : topic.money),
  };
}

// 0.62.0 — açık bir çağ konusu varsa bilim onun bedeline kadar birikir,
// teknolojiye çevrilmez. Eskiden stok her gün yedek + seviye bedelinin
// üstünde teknolojiye çevriliyordu; çağ konusu (45–80 günlük bilim) hiçbir
// oyunda alınamadı. En ucuz açık çağ konusunun bilim bedeli döner, yoksa 0.
function eraScienceTarget(game) {
  if (!game || !Array.isArray(game.researched)) return 0;
  const researchApi = globalThis.YeniUfuklarData.research;
  let best = 0;
  for (const topic of researchTopics) {
    if (!topic.era || game.researched.includes(topic.id)) continue;
    if (!researchEraOpen(game, topic)) continue;
    if (topic.prerequisite && !game.researched.includes(topic.prerequisite))
      continue;
    if (researchApi?.branchLocked?.(topic.id, game.researched)) continue;
    const need = researchCostOf(game, topic).science;
    if (need > 0 && (best === 0 || need < best)) best = need;
  }
  return best;
}

function researchEraOpen(game, topic) {
  return (
    !topic?.era ||
    Boolean(
      globalThis.YeniUfuklarData.config?.eraReached?.(game?.day, topic.era),
    )
  );
}

// 0.80.0 — madde 20: yasa etkisi hariç günlük üretim (brüt yapısal
// gelir). Fiyat ölçeği bundan beslenir; ratesFor yasa etkisini üstüne ekler.
function grossRates(game) {
  const treaties = game.diplomacy ?? [];
  // 0.41.0 — dünya kongresi kararları da çarpana katılır.
  const congress = globalThis.YeniUfuklarData.congress;
  const leadersApi = globalThis.YeniUfuklarData.leaders;
  const incomeMultiplier =
    (game.multipliers?.money ?? 1) *
    (congress?.moneyFactor?.(game) ?? 1) *
    (leadersApi?.factor?.(game, "money") ?? 1);
  const foodMultiplier =
    (game.multipliers?.food ?? 1) *
    (congress?.foodFactor?.(game) ?? 1) *
    (leadersApi?.factor?.(game, "food") ?? 1);
  const scienceMultiplier =
    (game.multipliers?.science ?? 1) *
    (congress?.scienceFactor?.(game) ?? 1) *
    (leadersApi?.factor?.(game, "science") ?? 1);
  // Denge (sonsuz mod): oyuncu geliri ve bilimi de rakiplerle aynı gün
  // hızlanmasıyla büyür (1 + gün/300); yoksa ileri oyunda liderlik
  // hiçbir stratejiyle ulaşılamaz (simülasyonla doğrulandı).
  // Tempo doygunlaşır (playerTempo); eski doğrusal 1 + gün/300 5. yılda
  // geliri ×7 yapıyordu.
  const daySpeed = globalThis.YeniUfuklarData.config.playerTempo(
    Number.isFinite(game.day) ? game.day : 1,
  );
  // FAZ4: memnun hizip bonusları (sanayiciler gelir, çiftçiler gıda,
  // aydınlar bilim).
  const factionBonus = globalThis.YeniUfuklarData.factions?.incomeBonus
    ? globalThis.YeniUfuklarData.factions.incomeBonus(game)
    : { money: 1, food: 1, science: 1 };
  const routeFlow = routeIncome(game, treaties);
  return {
    money: Math.floor(
      (20 + game.industry * 13 + routeFlow * 5) *
        portTradeFactor(game, routeFlow) *
        incomeMultiplier *
        daySpeed *
        factionBonus.money *
        (difficultySettings[game.difficulty]?.playerIncome ?? 1) *
        (fiscalPolicies[game.taxPolicy]?.income ?? 1) *
        // FAZ B1 — vergi oranları geliri çarpanla (taban oranlarda1.0)
        (globalThis.YeniUfuklarData.taxes?.incomeMultiplier(game) ?? 1) *
        // Merkez bankası: basılan para enflasyonu yükseltir, vergi
        // gelirinin gerçek değeri erir (basılmadıkça 1.0).
        (globalThis.YeniUfuklarData.centralBank?.incomeFactor?.(game) ?? 1) *
        // 0.28.0: üç bölgede de en az 10 yatırım → gelir +%5.
        (globalThis.YeniUfuklarData.regionRules?.balanceFactor?.(game) ?? 1) *
        // 0.35.0: savaşta kazanılan/kaybedilen toprak (±%2, en çok ±%10).
        (globalThis.YeniUfuklarData.war?.spoilsFactor?.(game) ?? 1) *
        // 0.36.0: senaryonun 3 yılda sönen gelir etkisi.
        (globalThis.YeniUfuklarData.scenarios?.incomeFactor?.(game) ?? 1),
    ),
    // Sanayileşme şehir nüfusunu, şehir nüfusu da gıda talebini büyütür:
    // tüketim sanayinin kareköküyle artar (fabrika çoğaldıkça tarım da gerekir).
    food:
      Math.floor((game.farms * 8 - 7) * foodMultiplier * factionBonus.food) -
      foodDemand(game),
    science: Math.floor(
      (game.labs * 2 +
        globalThis.YeniUfuklarData.config.techScience(game.tech) +
        treaties.filter((entry) => entry.alliance).length * 3) *
        scienceMultiplier *
        daySpeed *
        factionBonus.science,
    ),
  };
}

function ratesFor(game) {
  const rates = grossRates(game);
  // Yasa kartları: kalıcı günlük bütçe ve üretim etkisi (asgari ücret, …).
  const law = globalThis.YeniUfuklarData.laws?.dailyEffects
    ? globalThis.YeniUfuklarData.laws.dailyEffects(game)
    : { money: 0, food: 0, science: 0 };
  rates.money += law.money;
  rates.food += law.food;
  rates.science += law.science;
  return rates;
}

// 0.59.0 — vergi ekranı gerçek geliri gösterir: aynı hesap, yalnız vergi
// oranları taslakla değişir (yasa ve diğer eklemeler iki tarafta da aynı).
if (globalThis.YeniUfuklarData.taxes) {
  globalThis.YeniUfuklarData.taxes.realIncome = (game, taxRates) => {
    if (!game || typeof game !== "object") return 0;
    const copy = { ...game, taxRates: { ...(taxRates ?? game.taxRates) } };
    return Math.max(0, Number(ratesFor(copy).money) || 0);
  };
}

// 0.76.0 — madde 3: "Büyüyen ekonomi" hedefinin ölçüsü. Aynı gelir hesabı;
// vergi oranları, politika ve oyuncu temposu hedefin seçildiği günkü gibi,
// yasa parası hariç. Böylece vergi artırmak, politika değiştirmek ya da yasa çıkarmak
// hedefi getirmez; yalnız gerçek büyüme (sanayi, ticaret, çarpanlar) sayılır.
if (globalThis.YeniUfuklarData.goals) {
  globalThis.YeniUfuklarData.goals.structuralIncome = (game, frozen) => {
    if (!game || typeof game !== "object") return 0;
    const copy = {
      ...game,
      taxRates: { ...(frozen?.taxRates ?? game.taxRates) },
      taxPolicy: fiscalPolicies[frozen?.taxPolicy]
        ? frozen.taxPolicy
        : game.taxPolicy,
    };
    const law =
      Number(
        globalThis.YeniUfuklarData.laws?.dailyEffects?.(copy)?.money ?? 0,
      ) || 0;
    // Oyuncu temposunun (gün geçtikçe kendiliğinden büyüyen gelir çarpanı)
    // seçilen günden sonraki payı sayılmaz: hedef gerçek büyümeyi ister.
    const cfg = globalThis.YeniUfuklarData.config;
    const day = Number.isFinite(game.day) ? game.day : 1;
    const tempo = Number.isFinite(frozen?.since)
      ? cfg.playerTempo(Math.min(day, frozen.since)) / cfg.playerTempo(day)
      : 1;
    return Math.max(0, ((Number(ratesFor(copy).money) || 0) - law) * tempo);
  };
}

function scoreFor(game) {
  return Math.floor(
    game.industry * 10 +
      game.power * 7 +
      game.farms * 5 +
      game.tech * 12 +
      game.labs * 7 +
      game.science * 0.3 +
      game.money * 0.01 +
      game.stability * 0.1,
  );
}

// 0.44.0 — rakip adı dile göre okunur. Eskiden başlangıçtaki Türkçe ad
// kayda yazılıyordu ve İngilizce oyunda "Almanya asks for food aid" çıkıyordu.
function localizeRivals(list) {
  if (!Array.isArray(list)) return list;
  for (const rival of list) {
    if (!rival || typeof rival !== "object") continue;
    const stored = rival.name;
    Object.defineProperty(rival, "name", {
      enumerable: true,
      configurable: true,
      get: () => countries.find((c) => c.id === rival.id)?.shortName ?? stored,
      set: () => {},
    });
  }
  return list;
}

function createRivals(playerId, difficulty) {
  return localizeRivals(createRivalList(playerId, difficulty));
}

function createRivalList(playerId, difficulty) {
  return countries
    .filter((country) => country.id !== playerId)
    .map((country, index) => {
      const rival = {
        id: country.id,
        name: country.shortName,
        flag: country.flag,
        money: STARTING_TREASURY,
        food: country.food,
        science: country.science,
        industry: country.industry,
        power: country.power,
        farms: country.farms,
        labs: country.labs,
        tech: country.tech,
        techCurve: 2,
        stability: country.stability,
        growth:
          (0.85 + (index % 3) * 0.13) *
          difficultySettings[difficulty].rivalGrowth,
        nextDecisionDay: 3 + (index % 3),
        personality: globalThis.YeniUfuklarData.rivalAI.personalityFor(index),
      };
      rival.score = scoreFor(rival);
      return rival;
    });
}
