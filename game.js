"use strict";

const { DAY_LIMIT, WINNING_SCORE, TICK_DURATION, SAVE_KEY, difficultySettings } = globalThis.YeniUfuklarData.config;
const { countries, projects, researchTopics, regions, randomEvents } = globalThis.YeniUfuklarData;
const { createHistoryEntry, pushHistory, historySeries, sparklinePoints } = globalThis.YeniUfuklarData.history;
const { achievements } = globalThis.YeniUfuklarData;
const { evaluateAchievements, achievementById } = globalThis.YeniUfuklarData.achievementEngine;
const { resolveShortcut } = globalThis.YeniUfuklarData.shortcuts;
const { getAdvisorTip } = globalThis.YeniUfuklarData.advisor;
const { play: playSfx, isEnabled: sfxEnabled, setEnabled: setSfxEnabled } = globalThis.YeniUfuklarData.sfx;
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
  muteIcon: document.querySelector("#mute-icon"),
  saveSlot: document.querySelector("#save-slot"),
  exportButton: document.querySelector("#export-button"),
  importButton: document.querySelector("#import-button"),
  importFile: document.querySelector("#import-file"),
  speed: document.querySelector("#speed-select"),
  difficulty: document.querySelector("#difficulty-select"),
  taxPolicy: document.querySelector("#tax-policy"),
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
  mapCardDetail: document.querySelector("#map-card-detail")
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

// Hiçbir karar karşılanamıyorsa pencerenin kilitlenmemesi için her zaman
// seçilebilir bir yedek seçenek sunulur (soft-lock önlemi).
const eventFallbackChoice = {
  title: "Beklemeyi seç",
  detail: "Olayı izle; karar bir sonraki güne ertelenir.",
  effect: {}
};

function countryById(id) {
  return countries.find((country) => country.id === id);
}

function formatNumber(value) {
  return new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(Math.floor(value));
}

const fiscalPolicies = {
  balanced: { income: 1, stability: 0, description: "Gelir ve istikrar arasında dengeli yaklaşım; ek bonus veya ceza yok." },
  growth: { income: 1.15, stability: -0.1, description: "Gelir %15 artar; büyümenin istikrar üzerindeki günlük baskısı hafiftir." },
  austerity: { income: 0.95, stability: 0.15, description: "Gelir yalnızca %5 azalır; tasarruf istikrarı kademeli olarak güçlendirir." },
  welfare: { income: 0.9, stability: 0.3, description: "Gelir %10 azalır; sosyal refah istikrarı daha güçlü biçimde artırır." }
};

function ratesFor(game) {
  const treaties = game.diplomacy ?? [];
  const incomeMultiplier = game.multipliers?.money ?? 1;
  const energyMultiplier = game.multipliers?.energy ?? 1;
  const foodMultiplier = game.multipliers?.food ?? 1;
  const scienceMultiplier = game.multipliers?.science ?? 1;
  return {
    money: Math.floor((20 + game.industry * 13 + treaties.filter((entry) => entry.trade).length * 5) * incomeMultiplier * (difficultySettings[game.difficulty]?.playerIncome ?? 1) * (fiscalPolicies[game.taxPolicy]?.income ?? 1)),
    energy: Math.floor((game.power * 9 - game.industry * 2 - game.labs * 2) * energyMultiplier),
    food: Math.floor((game.farms * 8 - 7) * foodMultiplier),
    science: Math.floor((game.labs * 2 + game.tech + treaties.filter((entry) => entry.alliance).length * 3) * scienceMultiplier)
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
    game.stability * 0.1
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
      growth: (0.85 + (index % 3) * 0.13) * difficultySettings[difficulty].rivalGrowth,
      nextDecisionDay: 3 + (index % 3)
      };
      rival.score = scoreFor(rival);
      return rival;
    });
}

function renderCountryPicker() {
  elements.countryPicker.innerHTML = countries.map((country) => `
    <button class="country-option" type="button" data-country="${country.id}" aria-pressed="false">
      <span class="option-flag" aria-hidden="true">${escapeHtml(country.flag)}</span>
      <span class="option-copy"><strong>${escapeHtml(country.shortName)}</strong><small>${escapeHtml(country.capital)}</small></span>
      <span class="option-dot" aria-hidden="true"></span>
    </button>
  `).join("");
}

function chooseCountry(id) {
  const country = countryById(id);
  if (!country) return;
  selectedCountryId = id;
  elements.countryPicker.querySelectorAll(".country-option").forEach((button) => {
    const selected = button.dataset.country === id;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  elements.startButton.disabled = false;
  elements.startButton.innerHTML = `${escapeHtml(country.shortName)} ile başla <span aria-hidden="true">→</span>`;
  document.querySelectorAll(".map-marker").forEach((marker) => {
    marker.classList.toggle("selected", marker.dataset.country === id);
  });
}

function setDialog(open) {
  if (open) {
    if (state) elements.dialogClose.hidden = false;
    selectedCountryId = state?.countryId ?? null;
    if (selectedCountryId) chooseCountry(selectedCountryId);
    else {
      elements.startButton.disabled = true;
      elements.startButton.textContent = "Ülkeni seç";
      document.querySelectorAll(".country-option").forEach((button) => {
        button.classList.remove("selected");
        button.setAttribute("aria-pressed", "false");
      });
    }
    elements.setup.showModal();
  } else if (elements.setup.open) {
    elements.setup.close();
  }
}

function startGame() {
  if (!selectedCountryId) return;
  const country = countryById(selectedCountryId);
  state = {
    ...country,
    countryId: country.id,
    day: 1,
    money: country.money,
    energy: country.energy,
    food: country.food,
    science: country.science,
    difficulty: elements.difficulty.value,
    taxPolicy: "balanced",
    rivals: createRivals(country.id, elements.difficulty.value),
    diplomacy: countries.filter((other) => other.id !== country.id).map((other, index) => ({
      countryId: other.id,
      relation: 5 + (index % 4) * 5,
      trade: false,
      pact: false,
      alliance: false
    })),
    regions: regions.map((region, index) => ({
      id: region.id,
      name: region.name,
      description: region.description,
      buildings: { industry: index === 1 ? 1 : 0, power: 0, farm: index === 2 ? 1 : 0, lab: index === 0 ? 1 : 0 }
    })),
    selectedRegion: "capital",
    researched: [],
    history: [],
    achievements: [],
    multipliers: { money: 1, energy: 1, food: 1, science: 1 },
    nextEventDay: 6 + Math.floor(Math.random() * 4),
    paused: false,
    ended: false
  };
  events = [];
  resultShown = false;
  if (elements.resultDialog.open) elements.resultDialog.close();
  addEvent("✦", `${country.shortName} yönetimi başladı`, "Geleceğini şekillendirecek ilk gün.");
  state.history = pushHistory(state.history, createHistoryEntry(state, scoreFor(state)));
  setDialog(false);
  render();
  persistGame(false);
  startTicker();
  showToast(`${country.flag} ${country.shortName} için yeni bir dönem başlıyor.`);
}

function startTicker() {
  if (ticker) window.clearInterval(ticker);
  ticker = window.setInterval(() => {
    if (!state || state.paused || state.ended) return;
    const speed = Number(elements.speed.value);
    for (let step = 0; step < speed && !state.paused && !state.ended; step += 1) advanceDay();
    render();
    persistGame(false);
  }, TICK_DURATION);
}

function advanceDay() {
  if (!state || state.ended) return;
  state.day += 1;
  const rates = ratesFor(state);
  state.money = Math.max(0, state.money + rates.money);
  state.energy = Math.max(0, Math.min(999, state.energy + rates.energy));
  state.food = Math.max(0, Math.min(999, state.food + rates.food));
  state.science = Math.max(0, Math.min(999, state.science + rates.science));
  advanceRivals();
  advanceRivalRelations();
  state.stability = Math.max(20, Math.min(100, state.stability + (fiscalPolicies[state.taxPolicy]?.stability ?? 0)));

  if (state.science >= 100) {
    state.science -= 100;
    state.tech += 1;
    addEvent("⌬", "Teknolojik atılım", `Bilim yatırımları teknoloji seviyeni ${state.tech} yaptı.`);
  }

  if (state.food <= 0) {
    state.stability = Math.max(20, state.stability - 2);
    addEvent("!", "Gıda stokları kritik", "Gıda üretimini artırmak istikrarı korur.");
  } else if (state.energy <= 0) {
    state.stability = Math.max(20, state.stability - 1);
    addEvent("ϟ", "Enerji açığı", "Yeni bir santral kurarak açığı kapat.");
  } else if (state.day % 12 === 0) {
    state.stability = Math.min(100, state.stability + 1);
    addEvent("✦", "Ulusal istikrar yükseldi", "Düzenli kaynak akışı halkın güvenini artırıyor.");
  }

  if (!state.ended && state.day >= state.nextEventDay) triggerRandomEvent();

  const ranking = getRanking();
  const playerRank = ranking.findIndex((entry) => entry.isPlayer) + 1;
  if (scoreFor(state) >= WINNING_SCORE && playerRank === 1) {
    state.ended = true;
    addEvent("★", "Küresel liderlik sağlandı", "Ekonomik ve teknolojik hedefe ulaştın.");
    showToast("Tebrikler! Dünya lideri oldun.");
  } else if (state.day >= DAY_LIMIT) {
    state.ended = true;
    const winner = ranking[0];
    if (winner?.isPlayer) {
      addEvent("★", "60 günlük dönem tamamlandı", "Ülken dünya liderliğini korudu.");
      showToast("Dönem tamamlandı — dünya lideri sensin.");
    } else {
      addEvent("⌁", "60 günlük dönem tamamlandı", `${winner?.name ?? "Bir rakip"} liderliği aldı. Yeni stratejiyle tekrar dene.`);
      showToast("Dönem tamamlandı. Yeni bir strateji deneyebilirsin.", true);
    }
  }
  state.history = pushHistory(state.history, createHistoryEntry(state, scoreFor(state)));
  syncAchievements();
  if (state.ended) showResultScreen();
}

function advanceRivals() {
  state.rivals.forEach((rival) => {
    const growth = Number.isFinite(rival.growth) ? rival.growth : 1;
    rival.money += Math.floor((20 + rival.industry * 13) * growth);
    rival.energy = Math.max(0, Math.min(999, rival.energy + Math.floor((rival.power * 9 - rival.industry * 2 - rival.labs * 2) * growth)));
    rival.food = Math.max(0, Math.min(999, rival.food + Math.floor((rival.farms * 8 - 7) * growth)));
    rival.science += Math.floor((rival.labs * 2 + rival.tech) * growth);
    while (rival.science >= 100) {
      rival.science -= 100;
      rival.tech += 1;
    }
    if (state.day >= rival.nextDecisionDay) {
      const project = globalThis.YeniUfuklarData.rivalAI.chooseProject(rival, state.difficulty);
      if (project) {
        rival.money -= project.money;
        rival.energy -= project.energy;
        if (project.id === "power") rival.power += 1;
        else if (project.id === "farm") rival.farms += 1;
        else if (project.id === "industry") rival.industry += 1;
        else if (project.id === "lab") rival.labs += 1;
      }
      const interval = globalThis.YeniUfuklarData.rivalAI.profiles[state.difficulty]?.decisionInterval ?? 3;
      rival.nextDecisionDay = state.day + interval;
    }
    rival.score = scoreFor(rival);
  });
}
// Rakipler kendi aralarında ticaret, gerilim ve bilim paylaşır: dünya canlı hissedilsin.
function advanceRivalRelations() {
  if (state.day % 6 !== 0) return;
  const rivals = state.rivals;
  const count = rivals.length;
  if (count < 2) return;
  const first = rivals[state.day % count];
  const second = rivals[(state.day * 7 + 3) % count];
  if (!first || !second || first.id === second.id) return;
  const roll = (state.day * 13) % 100;
  if (roll < 50 && first.money >= 40) {
    const amount = 40 + (state.day % 5) * 10;
    first.money -= amount;
    second.money += amount;
    second.energy = Math.min(999, second.energy + 15);
    addEvent("⇄", `${first.name}–${second.name} ticareti`,
      `İki rakip ülke ${amount} hazinelik ticaret anlaşması imzaladı.`);
  } else if (roll < 80) {
    first.stability = Math.max(20, first.stability - 2);
    second.stability = Math.max(20, second.stability - 2);
    addEvent("⚠", `${first.name}–${second.name} gerginliği`,
      "Sınır anlaşmazlığı iki ülkenin istikrarını zayıflattı.");
  } else {
    second.science = Math.min(999, second.science + 20);
    addEvent("⌬", `${first.name} bilim paylaştı`, `${second.name} laboratuvarları 20 bilim kazandı.`);
  }
}

function triggerRandomEvent() {
  const event = randomEvents[Math.floor(Math.random() * randomEvents.length)];
  currentEvent = event;
  state.eventWasPaused = state.paused;
  state.paused = true;
  state.nextEventDay = state.day + 6 + Math.floor(Math.random() * 4);
  elements.eventTitle.textContent = event.title;
  elements.eventDescription.textContent = event.description;
  const anyAffordable = event.choices.some((choice) => canAffordEffects(choice.effect));
  currentChoices = anyAffordable ? event.choices : [...event.choices, eventFallbackChoice];
  elements.eventChoices.innerHTML = currentChoices.map((choice, index) => `
    <button class="event-choice" type="button" data-choice="${index}" ${canAffordEffects(choice.effect) ? "" : "disabled"}>
      <strong>${escapeHtml(choice.title)}</strong><small>${escapeHtml(choice.detail)}</small>
    </button>
  `).join("");
  elements.eventDialog.showModal();
  playSfx("event");
}

function canAffordEffects(effect) {
  return ["money", "energy", "food", "science"].every((resource) =>
    typeof effect[resource] !== "number" || effect[resource] >= 0 || state[resource] >= Math.abs(effect[resource])
  );
}

function resolveEvent(choiceIndex) {
  if (!state || !currentEvent) return;
  const choice = currentChoices[choiceIndex];
  if (!choice) return;
  const effect = choice.effect;
  if (!canAffordEffects(effect)) return showToast("Bu karar için yeterli kaynak yok.", true);
  for (const resource of ["money", "energy", "food", "science"]) {
    if (typeof effect[resource] === "number") state[resource] = Math.max(0, Math.min(9999, state[resource] + effect[resource]));
  }
  if (typeof effect.stability === "number") state.stability = Math.max(20, Math.min(100, state.stability + effect.stability));
  addEvent("✦", currentEvent.title, choice.title);
  currentEvent = null;
  elements.eventDialog.close();
  state.paused = state.eventWasPaused;
  syncAchievements();
  render();
  persistGame(false);
  showToast("Kararın ulusal gündeme yansıdı.");
}

function getRanking() {
  if (!state) return [];
  return [
    { id: state.countryId, name: state.shortName, flag: state.flag, score: scoreFor(state), isPlayer: true },
    ...state.rivals.map((rival) => ({ ...rival, isPlayer: false }))
  ].sort((a, b) => b.score - a.score);
}

function invest(projectId) {
  if (!state || state.ended) {
    showToast("Önce bir ülke seçip oyuna başlamalısın.", true);
    return;
  }
  const project = projects[projectId];
  if (!project) return;
  if (state.money < project.money || state.energy < project.energy) {
    const missing = state.money < project.money ? "hazine" : "enerji";
    showToast(`Bu yatırım için yeterli ${missing} yok.`, true);
    return;
  }
  state.money -= project.money;
  state.energy -= project.energy;
  project.apply(state);
  const region = state.regions.find((entry) => entry.id === state.selectedRegion);
  if (region) region.buildings[projectId] += 1;
  state.stability = Math.min(100, state.stability + 1);
  addEvent(project.symbol, `${project.name} tamamlandı`, `${project.money} hazine ve ${project.energy} enerji kullanıldı.`);
  syncAchievements();
  render();
  persistGame(false);
  showToast(`${project.name} yatırımı üretime başladı.`);
  playSfx("click");
}

function research(topicId) {
  if (!state || state.ended) {
    showToast("Araştırma yapmak için önce oyuna başlamalısın.", true);
    return;
  }
  const topic = researchTopics.find((entry) => entry.id === topicId);
  if (!topic || state.researched.includes(topicId)) return;
  if (topic.prerequisite && !state.researched.includes(topic.prerequisite)) {
    showToast("Önce bu araştırmanın ön koşulunu tamamla.", true);
    return;
  }
  if (state.science < topic.cost || state.money < topic.money) {
    showToast("Bu araştırma için yeterli bilim veya hazine yok.", true);
    return;
  }
  state.science -= topic.cost;
  state.money -= topic.money;
  state.researched.push(topicId);
  const multiplierKey = topic.effect.replace("Multiplier", "");
  state.multipliers[multiplierKey] *= Number.isFinite(topic.factor) ? topic.factor : 1.2;
  state.tech += 1;
  addEvent(topic.icon, `Araştırma tamamlandı: ${topic.name}`, topic.description);
  syncAchievements();
  render();
  persistGame(false);
  showToast(`${topic.name} teknolojisi araştırıldı.`);
  playSfx("click");
}

function conductDiplomacy(countryId, action) {
  if (!state || state.ended) {
    showToast("Diplomasi için önce oyuna başlamalısın.", true);
    return;
  }
  const relation = state.diplomacy.find((entry) => entry.countryId === countryId);
  const country = countryById(countryId);
  if (!relation || !country) return;
  if (action === "trade") {
    if (relation.trade) return;
    if (state.energy < 15) return showToast("Ticaret anlaşması için 15 enerji gerekli.", true);
    state.energy -= 15;
    state.money += 80;
    relation.trade = true;
    relation.relation = Math.min(100, relation.relation + 10);
  } else if (action === "pact") {
    if (relation.pact) return;
    if (state.money < 100) return showToast("Saldırmazlık paktı için 100 hazine gerekli.", true);
    state.money -= 100;
    relation.pact = true;
    relation.relation = Math.min(100, relation.relation + 15);
    state.stability = Math.min(100, state.stability + 2);
  } else if (action === "alliance") {
    if (relation.alliance) return;
    if (!relation.pact || relation.relation < 30) return showToast("İttifak için önce pakt kurup ilişkileri geliştirmelisin.", true);
    if (state.money < 180 || state.science < 20) return showToast("İttifak için 180 hazine ve 20 bilim gerekli.", true);
    state.money -= 180;
    state.science -= 20;
    relation.alliance = true;
    relation.relation = Math.min(100, relation.relation + 20);
  } else if (action === "attack") {
    const rival = state.rivals.find((entry) => entry.id === countryId);
    if (!rival) return;
    if (!war.canAttack(state, relation, state.day)) {
      const remaining = war.cooldownRemaining(relation, state.day);
      const reason = state.money < war.ATTACK_COST.money ? "hazine" :
        state.energy < war.ATTACK_COST.energy ? "enerji" :
        remaining > 0 ? `hazırlık (${remaining} gün)` : "hazırlık";
      return showToast(`Saldırı için yeterli ${reason} yok.`, true);
    }
    const outcome = war.resolveAttack(state, rival, relation, state.day);
    if (!outcome) return;
    if (outcome.success) {
      addEvent("⚔", `${country.shortName} üzerine saldırı`, `Harekât başarılı; ${outcome.gain} hazine ganimet olarak alındı.`);
      playSfx("success");
      showToast(`Zafer! ${outcome.gain} hazine ganimet alındı.`);
    } else {
      addEvent("✕", `${country.shortName} üzerine saldırı`, "Harekât başarısız oldu; birlikler geri çekildi.");
      showToast("Saldırı başarısız oldu.", true);
    }
    syncAchievements();
    render();
    persistGame(false);
    return;
  }
  addEvent("⇄", `${country.shortName} ile diplomasi`, action === "trade" ? "Ticaret anlaşması yürürlüğe girdi." : action === "pact" ? "Saldırmazlık paktı imzalandı." : "Bilim ortaklığı içeren ittifak kuruldu.");
  syncAchievements();
  render();
  persistGame(false);
  showToast(`${country.shortName} ile diplomatik adım tamamlandı.`);
}

function selectRegion(regionId) {
  if (!state) return;
  const region = state.regions.find((entry) => entry.id === regionId);
  if (!region) return;
  state.selectedRegion = region.id;
  renderRegions();
}

function renderRegions() {
  if (!state) {
    elements.regionList.innerHTML = '<div class="leaderboard-empty">Bölgeleri yönetmek için ülkeni seç.</div>';
    return;
  }
  elements.regionList.innerHTML = state.regions.map((region) => {
    const count = Object.values(region.buildings).reduce((total, buildings) => total + buildings, 0);
    return `<button type="button" class="region-card${region.id === state.selectedRegion ? " active" : ""}" data-region="${escapeHtml(region.id)}" aria-pressed="${region.id === state.selectedRegion}">
      <span class="region-symbol" aria-hidden="true">${escapeHtml(regions.find((entry) => entry.id === region.id)?.icon ?? "⌖")}</span>
      <span><strong>${escapeHtml(region.name)}</strong><small>${escapeHtml(region.description)}</small></span>
      <span class="region-buildings">${count} yatırım</span>
    </button>`;
  }).join("");
  const selected = state.regions.find((region) => region.id === state.selectedRegion);
  elements.regionSelection.innerHTML = `Seçili bölge: <strong>${escapeHtml(selected?.name ?? "Başkent bölgesi")}</strong>`;
}

function renderResearch() {
  if (!state) {
    elements.researchList.innerHTML = '<div class="leaderboard-empty">Araştırmalar oyuna başladıktan sonra açılır.</div>';
    elements.researchLevel.textContent = "SEVİYE 0";
    return;
  }
  elements.researchLevel.textContent = `SEVİYE ${state.researched.length}/${researchTopics.length}`;
  elements.researchList.innerHTML = researchTopics.map((topic) => {
    const complete = state.researched.includes(topic.id);
    const unlocked = !topic.prerequisite || state.researched.includes(topic.prerequisite);
    const affordable = state.science >= topic.cost && state.money >= topic.money;
    return `<div class="research-card${complete ? " complete" : ""}">
      <span class="research-icon" aria-hidden="true">${escapeHtml(topic.icon)}</span>
      <span><strong>${escapeHtml(topic.name)}</strong><small>${escapeHtml(topic.description)} · ${topic.cost} bilim / ¤ ${topic.money}</small></span>
      <button type="button" data-research="${escapeHtml(topic.id)}" ${complete || !unlocked || !affordable || state.ended ? "disabled" : ""}>${complete ? "Tamam" : unlocked ? "Araştır" : "Kilitli"}</button>
    </div>`;
  }).join("");
}

function renderDiplomacy() {
  if (!state) {
    elements.diplomacyList.innerHTML = '<div class="leaderboard-empty">Diplomasi için önce ülkeni seç.</div>';
    return;
  }
  elements.diplomacyList.innerHTML = state.diplomacy.map((relation) => {
    const country = countryById(relation.countryId);
    const status = relation.alliance ? "İttifak" : relation.pact ? "Saldırmazlık paktı" : relation.trade ? "Ticaret ortağı" : "Bağımsız ilişki";
    return `<article class="diplomacy-card">
      <span class="diplomacy-icon" aria-hidden="true">${escapeHtml(country.flag)}</span>
      <span><strong>${escapeHtml(country.shortName)} <small>· ${relation.relation}/100</small></strong><small class="diplomacy-status">${status}</small></span>
      <div class="diplomacy-actions">
        <button type="button" data-diplomacy="${escapeHtml(country.id)}" data-action="trade" ${relation.trade || state.energy < 15 || state.ended ? "disabled" : ""}>${relation.trade ? "Ticaret ✓" : "Ticaret"}</button>
        <button type="button" data-diplomacy="${escapeHtml(country.id)}" data-action="pact" ${relation.pact || state.money < 100 || state.ended ? "disabled" : ""}>${relation.pact ? "Pakt ✓" : "Pakt"}</button>
        <button type="button" data-diplomacy="${escapeHtml(country.id)}" data-action="alliance" ${relation.alliance || !relation.pact || relation.relation < 30 || state.money < 180 || state.science < 20 || state.ended ? "disabled" : ""}>${relation.alliance ? "İttifak ✓" : "İttifak"}</button>
        <button type="button" class="attack-button" data-diplomacy="${escapeHtml(country.id)}" data-action="attack" ${!war.canAttack(state, relation, state.day) || state.ended ? "disabled" : ""} title="Savaş başlat (¤150 · ⚡40)">${war.cooldownRemaining(relation, state.day) > 0 ? `Bekle ${war.cooldownRemaining(relation, state.day)}` : "⚔ Saldır"}</button>
      </div>
    </article>`;
  }).join("");
}

function addEvent(symbol, title, detail) {
  events.unshift({ symbol, title, detail, day: state?.day ?? 1 });
  events = events.slice(0, 4);
  renderEvents();
}

function renderEvents() {
  elements.eventCount.textContent = String(Math.max(events.length, 1)).padStart(2, "0");
  if (!events.length) {
    elements.eventList.innerHTML = '<div class="empty-event"><span class="event-symbol">✦</span><span>Ülkeni seç ve ilk kararını ver.</span></div>';
    return;
  }
  elements.eventList.innerHTML = events.slice(0, 3).map((event) => `
    <div class="event-item">
      <span class="event-type" aria-hidden="true">${escapeHtml(event.symbol)}</span>
      <span><strong>${escapeHtml(event.title)}</strong><small>${escapeHtml(event.detail)}</small></span>
      <time>GÜN ${String(event.day).padStart(2, "0")}</time>
    </div>
  `).join("");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function renderHistory() {
  if (!state || !Array.isArray(state.history) || !state.history.length) {
    elements.historyCount.textContent = "00";
    elements.historyList.innerHTML = '<div class="leaderboard-empty">Tarihçe için oyuna başla.</div>';
    return;
  }
  elements.historyCount.textContent = String(state.history.length).padStart(2, "0");
  const resources = [
    { key: "money", label: "HAZİNE", icon: "$" },
    { key: "energy", label: "ENERJİ", icon: "ϟ" },
    { key: "food", label: "GIDA", icon: "✳" },
    { key: "science", label: "BİLİM", icon: "⌬" }
  ];
  elements.historyList.innerHTML = resources.map((resource) => {
    const series = historySeries(state.history, resource.key);
    const latest = series.length ? series[series.length - 1] : 0;
    const rising = series.length < 2 || latest >= series[0];
    const points = sparklinePoints(series, 220, 54);
    return `<div class="history-row">
      <span class="history-label"><i aria-hidden="true">${resource.icon}</i>${resource.label}</span>
      <svg class="history-spark ${rising ? "up" : "down"}" viewBox="0 0 220 54" preserveAspectRatio="none" role="img" aria-label="${resource.label} eğilimi, ${series.length} günlük">
        <polyline points="${points}" vector-effect="non-scaling-stroke"></polyline>
      </svg>
      <strong class="history-value">${formatNumber(latest)}</strong>
    </div>`;
  }).join("");
}

function syncAchievements() {
  if (!state) return;
  const fresh = evaluateAchievements(state, { score: scoreFor(state) });
  if (!fresh.length) return;
  state.achievements = [...(state.achievements ?? []), ...fresh];
  fresh.forEach((id) => {
    const achievement = achievementById(id);
    if (achievement) addEvent(achievement.icon, `Başarım: ${achievement.title}`, achievement.description);
  });
  const latest = achievementById(fresh[fresh.length - 1]);
  if (latest) {
    showToast(`Yeni başarım açıldı: ${latest.icon} ${latest.title}`);
    playSfx("achievement");
  }
  renderAchievements();
}

function renderAchievements() {
  const unlocked = Array.isArray(state?.achievements) ? state.achievements : [];
  elements.achievementCount.textContent = `${unlocked.length}/${achievements.length}`;
  elements.achievementList.innerHTML = achievements.map((achievement) => {
    const owned = unlocked.includes(achievement.id);
    return `<div class="achievement-chip${owned ? " unlocked" : ""}" title="${escapeHtml(achievement.description)}">
      <span class="achievement-icon" aria-hidden="true">${owned ? achievement.icon : "🔒"}</span>
      <span class="achievement-copy"><strong>${escapeHtml(achievement.title)}</strong><small>${escapeHtml(achievement.description)}</small></span>
    </div>`;
  }).join("");
}

function renderAdvisor() {
  const tip = state ? getAdvisorTip(state, { score: scoreFor(state) }) : null;
  if (!tip) {
    elements.advisorTip.innerHTML = '<div class="leaderboard-empty">Danışman önerileri için oyuna başla.</div>';
    return;
  }
  elements.advisorTip.innerHTML = `<div class="advisor-card">
    <span class="advisor-icon" aria-hidden="true">${tip.icon}</span>
    <span class="advisor-copy"><strong>${escapeHtml(tip.title)}</strong><small>${escapeHtml(tip.detail)}</small></span>
  </div>`;
}

function setResource(id, value, rate, capacity = 1000) {
  const valueElement = elements[id];
  valueElement.textContent = formatNumber(value);
  elements[`${id}Rate`].textContent = `${rate >= 0 ? "+" : ""}${formatNumber(rate)}`;
  const trend = elements[`${id}Trend`];
  trend.textContent = `${rate >= 0 ? "↗" : "↘"} ${rate >= 0 ? "+" : ""}${formatNumber(rate)}`;
  trend.classList.toggle("positive", rate >= 0);
  trend.classList.toggle("negative", rate < 0);
  elements[`${id}Meter`].style.width = `${Math.max(3, Math.min(100, value / capacity * 100))}%`;
}

function renderMap(country) {
  document.querySelectorAll(".map-marker").forEach((marker) => {
    marker.classList.toggle("home", marker.dataset.country === country.id);
    marker.classList.remove("selected");
  });
  elements.mapCardFlag.textContent = country.flag;
  elements.mapCardName.textContent = country.name;
  elements.mapCardDetail.textContent = `${country.capital} · Başkent`;
  elements.mapCard.hidden = false;
  elements.mapDate.textContent = `GÜN ${String(state.day).padStart(2, "0")}`;
  elements.countryPill.hidden = false;
  elements.countryFlag.textContent = country.flag;
  elements.countryName.textContent = country.shortName;
  elements.countryCapital.textContent = country.capital;
}

function renderLeaderboard() {
  const ranking = getRanking();
  elements.leaderboard.innerHTML = ranking.map((entry, index) => `
    <div class="leader-row${entry.isPlayer ? " is-player" : ""}">
      <span class="leader-rank">${String(index + 1).padStart(2, "0")}</span>
      <span class="leader-flag" aria-hidden="true">${escapeHtml(entry.flag)}</span>
      <span class="leader-country">${escapeHtml(entry.name)}${entry.isPlayer ? " · SEN" : ""}</span>
      <strong class="leader-score">${formatNumber(entry.score)}</strong>
    </div>
  `).join("");
}

function render() {
  if (!state) {
    renderRegions();
    renderResearch();
    renderDiplomacy();
    renderHistory();
    renderAchievements();
    renderAdvisor();
    return;
  }
  const country = countryById(state.countryId);
  const rates = ratesFor(state);
  const score = scoreFor(state);
  elements.day.textContent = String(state.day).padStart(2, "0");
  elements.mapDate.textContent = `GÜN ${String(state.day).padStart(2, "0")}`;
  elements.pauseIcon.textContent = state.paused ? "▶" : "Ⅱ";
  elements.pauseButton.setAttribute("aria-label", state.paused ? "Oyuna devam et" : "Oyunu duraklat");
  elements.pauseButton.title = state.paused ? "Devam et" : "Duraklat";
  elements.status.classList.toggle("live", !state.paused && !state.ended);
  elements.status.innerHTML = `<i></i> ${state.ended ? "DÖNEM BİTTİ" : state.paused ? "DURAKLATILDI" : "CANLI"}`;
  elements.profileFlag.textContent = country.flag;
  elements.profileCountry.textContent = country.shortName;
  elements.profileCapital.textContent = country.capital;
  elements.population.textContent = country.population;
  elements.stability.textContent = `${state.stability}%`;
  elements.stabilityMeter.style.width = `${state.stability}%`;
  elements.tech.textContent = `Seviye ${state.tech} · ${state.labs} araştırma merkezi`;
  elements.taxPolicy.value = fiscalPolicies[state.taxPolicy] ? state.taxPolicy : "balanced";
  elements.policyDescription.textContent = fiscalPolicies[elements.taxPolicy.value].description;
  elements.score.textContent = formatNumber(score);
  elements.goalProgress.style.width = `${Math.min(100, score / WINNING_SCORE * 100)}%`;
  setResource("money", state.money, rates.money, 1800);
  setResource("energy", state.energy, rates.energy, 350);
  setResource("food", state.food, rates.food, 350);
  setResource("science", state.science, rates.science, 350);
  renderMap(country);
  renderLeaderboard();
  renderRegions();
  renderResearch();
  renderDiplomacy();
  renderHistory();
  renderAchievements();
  renderAdvisor();
  elements.saveButton.disabled = false;
  elements.loadButton.disabled = !hasSavedGame();
  document.querySelectorAll(".project-card").forEach((button) => {
    const project = projects[button.dataset.project];
    button.disabled = state.ended || state.money < project.money || state.energy < project.energy;
  });
}

function desktopSaveAvailable() {
  return Boolean(window.yeniUfuklarStorage);
}

function readSave(slot) {
  if (desktopSaveAvailable()) return window.yeniUfuklarStorage.load(slot);
  return window.localStorage.getItem(`${SAVE_KEY}-slot-${slot}`) ||
    (slot === "1" ? window.localStorage.getItem(SAVE_KEY) : null);
}

function writeSave(slot, raw) {
  if (desktopSaveAvailable()) {
    const result = window.yeniUfuklarStorage.save(slot, raw);
    if (!result || !result.ok) throw new Error(result && result.error ? result.error : "Dosyaya yazılamadı");
    return;
  }
  window.localStorage.setItem(`${SAVE_KEY}-slot-${slot}`, raw);
}

function currentSaveKey() {
  return `${SAVE_KEY}-slot-${elements.saveSlot.value}`;
}

function hasSavedGame() {
  try {
    return Boolean(readSave(elements.saveSlot.value));
  } catch (error) {
    return false;
  }
}

function persistGame(showNotice = true) {
  if (!state) {
    if (showNotice) showToast("Kaydedilecek bir oyun bulunamadı.", true);
    return false;
  }
  try {
    writeSave(elements.saveSlot.value, JSON.stringify({
      version: 1,
      savedAt: new Date().toISOString(),
      state,
      events,
      speed: elements.speed.value
    }));
    saveWarningShown = false;
    elements.loadButton.disabled = false;
    elements.saveIndicator.textContent = `✓ GÜN ${String(state.day).padStart(2, "0")}`;
    if (showNotice) {
      playSfx("success");
      showToast("Oyunun bu cihazda kaydedildi.");
    }
    return true;
  } catch (error) {
    console.error("Oyun kaydedilemedi.", error);
    elements.saveIndicator.textContent = "Kayıt hatası";
    if (!saveWarningShown || showNotice) showToast("Kayıt başarısız. Tarayıcı depolama alanı kullanılamıyor.", true);
    saveWarningShown = true;
    return false;
  }
}

function loadGame() {
  let saved;
  try {
    const raw = readSave(elements.saveSlot.value);
    if (!raw) return showToast("Bu cihazda kayıtlı oyun bulunamadı.", true);
    if (raw.length > 256_000) {
      return showToast("Kayıt dosyası güvenli boyut sınırını aşıyor.", true);
    }
    saved = JSON.parse(raw);
  } catch (error) {
    console.error("Kayıt okunamadı.", error);
    return showToast("Kayıt dosyası okunamadı veya bozulmuş.", true);
  }
  const game = saved?.state;
  if (!globalThis.YeniUfuklarData.validateSave(saved)) {
    return showToast("Kayıt uyumsuz veya bozuk; yeni oyun başlat.", true);
  }

  state = game;
  if (!Array.isArray(state.history)) state.history = [];
  if (!Array.isArray(state.achievements)) state.achievements = [];
  if (!fiscalPolicies[state.taxPolicy]) state.taxPolicy = "balanced";
  state.paused = true;
  events = saved.events.filter((event) =>
    event && typeof event.symbol === "string" &&
    typeof event.title === "string" && typeof event.detail === "string" &&
    Number.isFinite(event.day)
  ).slice(0, 4);
  elements.speed.value = ["1", "2", "4"].includes(saved.speed) ? saved.speed : "1";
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
  showToast("Kayıt yüklendi. Devam etmek için oynat düğmesine bas.");
}

function exportGame() {
  if (!state) return showToast("Dışa aktarmak için önce oyuna başlamalısın.", true);
  const payload = JSON.stringify({ version: 1, savedAt: new Date().toISOString(), state, events, speed: elements.speed.value }, null, 2);
  const url = URL.createObjectURL(new Blob([payload], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `yeni-ufuklar-kayit-${elements.saveSlot.value}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showToast("Kayıt dosyası dışa aktarıldı.");
}

async function importGame(file) {
  if (!file) return;
  if (file.size > 256_000) return showToast("Dosya 256 KB sınırını aşıyor.", true);
  try {
    const raw = await file.text();
    const saved = JSON.parse(raw);
    if (!globalThis.YeniUfuklarData.validateSave(saved)) {
      return showToast("Dosya geçersiz veya bu oyun sürümüyle uyumsuz.", true);
    }
    writeSave(elements.saveSlot.value, raw);
    loadGame();
    showToast("Kayıt içe aktarıldı.");
  } catch (error) {
    console.error("Kayıt içe aktarılamadı.", error);
    showToast("Dosya okunamadı veya tarayıcı depolamasına yazılamadı.", true);
  } finally {
    elements.importFile.value = "";
  }
}

function showResultScreen() {
  if (!state || !state.ended || resultShown || elements.resultDialog.open) return;
  resultShown = true;
  const ranking = getRanking();
  const playerRank = ranking.findIndex((entry) => entry.isPlayer) + 1;
  const won = Boolean(ranking[0]?.isPlayer);
  elements.resultKicker.textContent = won ? "ZAFER" : "DÖNEM BİTTİ";
  elements.resultTitle.textContent = won ? "Dünya lideri sensin" : "Dönem tamamlandı";
  elements.resultSummary.textContent = won
    ? `${state.shortName} 60 günlük dönemde rakiplerini geride bıraktı.`
    : `${ranking[0]?.name ?? "Bir rakip"} liderliği aldı. Yeni bir stratejiyle tekrar dene.`;
  const unlocked = Array.isArray(state.achievements) ? state.achievements.length : 0;
  elements.resultStats.innerHTML = `
    <div><span>Sıralama</span><strong>${playerRank}. / ${ranking.length}</strong></div>
    <div><span>Güç puanı</span><strong>${formatNumber(scoreFor(state))}</strong></div>
    <div><span>Gün</span><strong>${state.day}</strong></div>
    <div><span>Başarım</span><strong>${unlocked}/${achievements.length}</strong></div>
  `;
  elements.resultDialog.showModal();
  playSfx(won ? "achievement" : "event");
}

function showToast(message, isError = false) {
  if (isError) playSfx("error");
  elements.toast.textContent = message;
  elements.toast.classList.toggle("error", isError);
  elements.toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => elements.toast.classList.remove("show"), 2600);
}

elements.countryPicker.addEventListener("click", (event) => {
  const button = event.target.closest("[data-country]");
  if (button) chooseCountry(button.dataset.country);
});

document.querySelectorAll(".map-marker").forEach((marker) => {
  marker.addEventListener("click", () => {
    if (state) {
      const country = countryById(marker.dataset.country);
      if (country.id === state.countryId) showToast(`${country.flag} Başkent: ${country.capital}`);
      else showToast(`${country.flag} ${country.shortName} — rakip ülke`);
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
elements.saveButton.addEventListener("click", () => persistGame(true));
elements.loadButton.addEventListener("click", loadGame);
elements.saveSlot.addEventListener("change", () => { elements.loadButton.disabled = !hasSavedGame(); });
elements.exportButton.addEventListener("click", exportGame);
elements.importButton.addEventListener("click", () => elements.importFile.click());
elements.importFile.addEventListener("change", () => importGame(elements.importFile.files[0]));
elements.eventChoices.addEventListener("click", (event) => {
  const button = event.target.closest("[data-choice]");
  if (button) resolveEvent(Number(button.dataset.choice));
});
elements.regionList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-region]");
  if (button) selectRegion(button.dataset.region);
});
elements.researchList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-research]");
  if (button) research(button.dataset.research);
});
elements.diplomacyList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-diplomacy]");
  if (button) conductDiplomacy(button.dataset.diplomacy, button.dataset.action);
});
elements.taxPolicy.addEventListener("change", () => {
  if (!state || state.ended) { elements.taxPolicy.value = state?.taxPolicy ?? "balanced"; return; }
  state.taxPolicy = fiscalPolicies[elements.taxPolicy.value] ? elements.taxPolicy.value : "balanced";
  elements.policyDescription.textContent = fiscalPolicies[state.taxPolicy].description;
  addEvent("¤", "Ekonomi politikası değişti", fiscalPolicies[state.taxPolicy].description);
  syncAchievements();
  render();
  persistGame(false);
});

elements.pauseButton.addEventListener("click", () => {
  if (!state || state.ended) {
    showToast("Önce yeni bir oyun başlatmalısın.", true);
    return;
  }
  state.paused = !state.paused;
  render();
});

function applyShortcut(action) {
  if (!action) return;
  if (action === "toggle-pause") {
    if (!state || state.ended) {
      showToast("Önce yeni bir oyun başlatmalısın.", true);
      return;
    }
    state.paused = !state.paused;
    render();
    return;
  }
  if (action.startsWith("speed-")) {
    elements.speed.value = action.slice("speed-".length);
    showToast(`Oyun hızı ${elements.speed.value}× olarak ayarlandı.`);
    return;
  }
  if (action === "save") {
    persistGame(true);
    return;
  }
  if (action === "load") {
    loadGame();
  }
}

function handleShortcut(event) {
  const target = event.target;
  if (target && typeof target.matches === "function" &&
      target.matches("input, select, textarea, button")) return;
  if (document.querySelector("dialog[open]")) return;
  const action = resolveShortcut(event);
  if (!action) return;
  event.preventDefault();
  applyShortcut(action);
}

document.addEventListener("keydown", handleShortcut);

function updateMuteUI() {
  const on = sfxEnabled();
  elements.muteIcon.textContent = on ? "🔊" : "🔇";
  elements.muteButton.setAttribute("aria-label", on ? "Sesi kapat" : "Sesi aç");
  elements.muteButton.title = on ? "Sesi kapat" : "Sesi aç";
}

elements.muteButton.addEventListener("click", () => {
  const next = !sfxEnabled();
  setSfxEnabled(next);
  updateMuteUI();
  if (next) playSfx("click");
});

elements.resultNewGame.addEventListener("click", () => {
  if (elements.resultDialog.open) elements.resultDialog.close();
  setDialog(true);
});

elements.resultClose.addEventListener("click", () => {
  if (elements.resultDialog.open) elements.resultDialog.close();
});

renderCountryPicker();
renderEvents();
render();
updateMuteUI();
const savedGameAvailable = hasSavedGame();
elements.loadButton.disabled = !savedGameAvailable;
elements.saveButton.disabled = true;
setDialog(!savedGameAvailable);
