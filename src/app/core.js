"use strict";

const {
  DAY_LIMIT,
  WINNING_SCORE,
  TICK_DURATION,
  DAY_MILESTONES,
  RIVAL_SPEED_DAY_FACTOR,
  EVENT_SEVERITY_DAY_FACTOR,
  SAVE_KEY,
  difficultySettings,
  MODES,
  STORY_DAY_LIMIT,
  SURVIVAL_PRESSURE_START,
  SURVIVAL_PRESSURE_EVERY,
  SURVIVAL_PRESSURE_HIT,
  DEFAULT_MODE,
  LEGACY_MODE,
  isMode,
  resolveMode,
  dayLimitFor,
} = globalThis.YeniUfuklarData.config;

// İstikrar tabanı: yenilgi olan modlarda (endless) 0'a inebilir;
// challenge/sandbox eski 20 tabanını korur.
function stabilityFloor() {
  const mode = resolveMode(state?.mode);
  return MODES[mode].allowsDefeat ? 0 : 20;
}
function clampStability(value) {
  return Math.max(stabilityFloor(), Math.min(100, value));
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
  modeSelect: document.querySelector("#mode-select"),
  taxPolicy: document.querySelector("#tax-policy"),
  exportEnergy: document.querySelector("#export-energy"),
  exportFood: document.querySelector("#export-food"),
  kronikType: document.querySelector("#kronik-type"),
  kronikDay: document.querySelector("#kronik-day"),
  kronikClear: document.querySelector("#kronik-clear"),
  kronikList: document.querySelector("#chronicle-list"),
  kronikEmpty: document.querySelector("#chronicle-empty"),
  kronikCount: document.querySelector("#kronik-count"),
  alertsMutes: document.querySelector("#alerts-mutes"),
  alertsList: document.querySelector("#alerts-list"),
  alertsEmpty: document.querySelector("#alerts-empty"),
  alertsClear: document.querySelector("#alerts-clear"),
  spyCounterLevel: document.querySelector("#spy-counter-level"),
  spyCounterBuy: document.querySelector("#spy-counter-buy"),
  spyPending: document.querySelector("#spy-pending"),
  factionsList: document.querySelector("#factions-list"),
  facMinister: document.querySelector("#fac-minister"),
  facAppoint: document.querySelector("#fac-appoint"),
  facAppointNote: document.querySelector("#fac-appoint-note"),
  taxList: document.querySelector("#tax-list"),
  taxSummary: document.querySelector("#tax-summary"),
  taxEffects: document.querySelector("#tax-effects"),
  taxApply: document.querySelector("#tax-apply"),
  taxReset: document.querySelector("#tax-reset"),
  taxNote: document.querySelector("#tax-note"),
  taxHistoryList: document.querySelector("#tax-history-list"),
  ministryList: document.querySelector("#ministry-list"),
  ministryHistoryList: document.querySelector("#ministry-history-list"),
  proposalBlock: document.querySelector("#proposal-block"),
  proposalList: document.querySelector("#proposal-list"),
  routesList: document.querySelector("#routes-list"),
  dashPeriods: document.querySelector(".dash-periods"),
  themeButton: document.querySelector("#theme-button"),
  tutPanel: document.querySelector("#tutorial-panel"),
  chalDailyScenario: document.querySelector("#chal-daily-scenario"),
  profileButton: document.querySelector("#profile-button"),
  scenarioPicker: document.querySelector("#scenario-picker"),
  profileDialog: document.querySelector("#profile-dialog"),
  profileClose: document.querySelector("#profile-close"),
  profileDone: document.querySelector("#profile-done"),
  profileStats: document.querySelector("#profile-stats"),
  chalDailyBest: document.querySelector("#chal-daily-best"),
  chalDailyStart: document.querySelector("#chal-daily-start"),
  chalWeeklyScenario: document.querySelector("#chal-weekly-scenario"),
  chalWeeklyBest: document.querySelector("#chal-weekly-best"),
  chalWeeklyStart: document.querySelector("#chal-weekly-start"),
  tutProgress: document.querySelector("#tut-progress"),
  tutIcon: document.querySelector("#tut-icon"),
  tutStepTitle: document.querySelector("#tut-step-title"),
  tutStepDetail: document.querySelector("#tut-step-detail"),
  tutPrimary: document.querySelector("#tut-primary"),
  tutSkip: document.querySelector("#tut-skip"),
  themeIcon: document.querySelector("#theme-icon"),
  dashTrends: document.querySelector("#dash-trends"),
  dashFactionsList: document.querySelector("#dash-factions-list"),
  dashRivalsList: document.querySelector("#dash-rivals-list"),
  policyDescription: document.querySelector("#policy-description"),
  newGame: document.querySelector("#new-game-button"),
  countryPill: document.querySelector("#country-pill"),
  countryFlag: document.querySelector("#country-flag"),
  countryName: document.querySelector("#country-name"),
  countryCapital: document.querySelector("#country-capital"),
  money: document.querySelector("#money-value"),
  energy: document.querySelector("#energy-value"),
  food: document.querySelector("#food-value"),
  science: document.querySelector("#science-value"),
  moneyRate: document.querySelector("#money-rate"),
  energyRate: document.querySelector("#energy-rate"),
  foodRate: document.querySelector("#food-rate"),
  scienceRate: document.querySelector("#science-rate"),
  moneyTrend: document.querySelector("#money-trend"),
  energyTrend: document.querySelector("#energy-trend"),
  foodTrend: document.querySelector("#food-trend"),
  scienceTrend: document.querySelector("#science-trend"),
  moneyMeter: document.querySelector("#money-meter"),
  energyMeter: document.querySelector("#energy-meter"),
  foodMeter: document.querySelector("#food-meter"),
  scienceMeter: document.querySelector("#science-meter"),
  profileFlag: document.querySelector("#profile-flag"),
  profileCountry: document.querySelector("#profile-country"),
  profileCapital: document.querySelector("#profile-capital"),
  population: document.querySelector("#population-value"),
  stability: document.querySelector("#stability-value"),
  stabilityMeter: document.querySelector("#stability-meter"),
  tech: document.querySelector("#tech-value"),
  status: document.querySelector("#status-badge"),
  score: document.querySelector("#player-score"),
  goalProgress: document.querySelector("#goal-progress-bar"),
  goalSub: document.querySelector("#goal-sub"),
  goalTarget: document.querySelector("#goal-target"),
  goalRank: document.querySelector("#goal-rank"),
  leaderboard: document.querySelector("#leaderboard-list"),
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
let chronicleFilter = { type: "all", day: "" };
// FAZ B1 — vergi taslağı: onaylanana kadar değişiklikler burada durur.
let taxDraft = null;
// FAZ B3 — açık bakanlık satırı (aday listesi hangisi açıksa).
let openMinistry = null;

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

function formatNumber(value) {
  return new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(
    Math.floor(value),
  );
}

const fiscalPolicies = {
  balanced: {
    income: 1,
    stability: 0,
    description:
      "Gelir ve istikrar arasında dengeli yaklaşım; ek bonus veya ceza yok.",
  },
  growth: {
    income: 1.15,
    stability: -0.1,
    description:
      "Gelir %15 artar; büyümenin istikrar üzerindeki günlük baskısı hafiftir.",
  },
  austerity: {
    income: 0.95,
    stability: 0.15,
    description:
      "Gelir yalnızca %5 azalır; tasarruf istikrarı kademeli olarak güçlendirir.",
  },
  welfare: {
    income: 0.9,
    stability: 0.3,
    description:
      "Gelir %10 azalır; sosyal refah istikrarı daha güçlü biçimde artırır.",
  },
};

// FAZ5: rota bazlı ticaret akışı — kesik rota0, koruma savaşta0.5.
function routeIncome(game, treaties) {
  const routesApi = globalThis.YeniUfuklarData?.routes;
  if (!routesApi) return treaties.filter((entry) => entry.trade).length;
  return treaties.reduce(
    (sum, entry) =>
      entry.trade ? sum + routesApi.flowFactor(game, entry.countryId) : sum,
    0,
  );
}

function ratesFor(game) {
  const treaties = game.diplomacy ?? [];
  const incomeMultiplier = game.multipliers?.money ?? 1;
  const energyMultiplier = game.multipliers?.energy ?? 1;
  const foodMultiplier = game.multipliers?.food ?? 1;
  const scienceMultiplier = game.multipliers?.science ?? 1;
  // Denge (sonsuz mod): oyuncu geliri ve bilimi de rakiplerle aynı gün
  // hızlanmasıyla büyür (1 + gün/300); yoksa ileri oyunda liderlik
  // hiçbir stratejiyle ulaşılamaz (simülasyonla doğrulandı).
  const daySpeed =
    1 + (Number.isFinite(game.day) ? game.day : 1) / RIVAL_SPEED_DAY_FACTOR;
  // FAZ4: memnun hizip bonusları (sanayiciler gelir, çiftçiler gıda,
  // aydınlar bilim).
  const factionBonus = globalThis.YeniUfuklarData.factions?.incomeBonus
    ? globalThis.YeniUfuklarData.factions.incomeBonus(game)
    : { money: 1, food: 1, science: 1 };
  return {
    money: Math.floor(
      (20 + game.industry * 13 + routeIncome(game, treaties) * 5) *
        incomeMultiplier *
        daySpeed *
        factionBonus.money *
        (difficultySettings[game.difficulty]?.playerIncome ?? 1) *
        (fiscalPolicies[game.taxPolicy]?.income ?? 1) *
        // FAZ B1 — vergi oranları geliri çarpanla (taban oranlarda1.0)
        (globalThis.YeniUfuklarData.taxes?.incomeMultiplier(game) ?? 1),
    ),
    energy: Math.floor(
      (game.power * 9 - game.industry * 2 - game.labs * 2) * energyMultiplier,
    ),
    food: Math.floor((game.farms * 8 - 7) * foodMultiplier * factionBonus.food),
    science: Math.floor(
      (game.labs * 2 +
        game.tech +
        treaties.filter((entry) => entry.alliance).length * 3) *
        scienceMultiplier *
        daySpeed *
        factionBonus.science,
    ),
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

function createRivals(playerId, difficulty) {
  return countries
    .filter((country) => country.id !== playerId)
    .map((country, index) => {
      const rival = {
        id: country.id,
        name: country.shortName,
        flag: country.flag,
        money: country.money,
        energy: country.energy,
        food: country.food,
        science: country.science,
        industry: country.industry,
        power: country.power,
        farms: country.farms,
        labs: country.labs,
        tech: country.tech,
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
